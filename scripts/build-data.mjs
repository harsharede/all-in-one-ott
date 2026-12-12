// Builds the data behind the All-in-One OTT addon: every film and series in the chosen languages
// that is streaming (subscription, free or with ads) in each supported country, with the apps it
// is on there and when it arrived. Data: TMDB, streaming availability by JustWatch.
//
//   TMDB_API_KEY=... node scripts/build-data.mjs [previous-data-url]
//
// Writes out/data/meta.json, out/data/<COUNTRY>.json.gz and out/cache/details.json.gz.
// The details cache from the previous run (read from out/cache, or downloaded from the
// previous-data-url) means a daily run only looks up new titles, recent arrivals and anything
// not checked for two weeks. Environment overrides for quick tests: COUNTRIES=IN LANGS=te.
// No dependencies; Node 18 or newer.

import { gunzipSync, gzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "out");

export const COUNTRIES = (process.env.COUNTRIES || "IN,GB,US,CA,AE,AU").split(",");
export const LANGS = (process.env.LANGS || "te,hi,ta,ml,kn,bn,mr,gu,pa,or,as,en").split(",");
const MIN_VOTES = { en: 50 };          // English is huge: keep titles people have actually rated
const MONETIZATION = "flatrate|free|ads";
const RECENT_DAYS = 60;                // re-check titles that arrived this recently, every run
const STALE_DAYS = 14;                 // re-check everything else this often
const CONCURRENCY = 10;

const key = (process.env.TMDB_API_KEY || (await readFile(join(ROOT, ".tmdb_key"), "utf8").catch(() => ""))).trim();
if (!key) {
  console.error("No TMDB key: set TMDB_API_KEY or create .tmdb_key");
  process.exit(1);
}
const bearer = key.length > 40;

let calls = 0;
async function tmdb(path, params = {}) {
  const url = new URL("https://api.themoviedb.org/3" + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  if (!bearer) url.searchParams.set("api_key", key);
  for (let attempt = 0; ; attempt++) {
    calls++;
    let res;
    try {
      res = await fetch(url, { headers: bearer ? { Authorization: "Bearer " + key } : {} });
    } catch (e) {
      if (attempt < 5) { await sleep(1000 * 2 ** attempt); continue; }
      throw e;
    }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    throw new Error(`TMDB ${path}: ${res.status} ${await res.text()}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function mapLimit(items, n, fn) {
  let next = 0, done = 0;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i]).catch((e) => console.warn(String(e).slice(0, 200)));
      if (++done % 2000 === 0) console.log(`  ${done}/${items.length} (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }));
}

const day = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const daysAgo = (n) => day(new Date(today.getTime() - n * 864e5));

// ---------------------------------------------------------------- previous cache

const cachePath = join(OUT, "cache", "details.json.gz");
let cache = {};
try {
  cache = JSON.parse(gunzipSync(await readFile(cachePath)));
} catch {
  const prev = process.argv[2];
  if (prev) {
    try {
      const res = await fetch(prev.replace(/\/$/, "") + "/cache/details.json.gz");
      if (res.ok) cache = JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())));
    } catch (e) {
      console.warn("No previous cache:", String(e));
    }
  }
}
console.log("Cached titles:", Object.keys(cache).length);

// ---------------------------------------------------------------- apps per country

// One entry per app: variants such as "Amazon Prime Video with Ads" fold into "Amazon Prime Video".
const canonicalName = (n) => n.replace(/\s+(standard\s+)?(free\s+)?with\s+ads$/i, "").trim();
const providers = {};  // country -> {canonical id -> {id, name, logo, priority}}
const alias = {};      // country -> {any provider id -> canonical id}
for (const cc of COUNTRIES) {
  providers[cc] = {};
  alias[cc] = {};
  const byName = {};
  for (const type of ["movie", "tv"]) {
    const r = await tmdb(`/watch/providers/${type}`, { watch_region: cc });
    for (const p of r.results) {
      const name = canonicalName(p.provider_name);
      const k = name.toLowerCase();
      const prio = p.display_priorities?.[cc] ?? p.display_priority ?? 999;
      if (!byName[k] || (p.provider_name === name && byName[k].name !== name)) {
        byName[k] = { id: byName[k]?.id ?? p.provider_id, name, logo: p.logo_path, priority: Math.min(prio, byName[k]?.priority ?? 999) };
        if (p.provider_name === name) byName[k].id = p.provider_id;
      } else {
        byName[k].priority = Math.min(byName[k].priority, prio);
      }
      alias[cc][p.provider_id] = k;
    }
  }
  for (const [id, k] of Object.entries(alias[cc])) alias[cc][id] = byName[k].id;
  for (const p of Object.values(byName)) providers[cc][p.id] = p;
}

// ---------------------------------------------------------------- discover every title

// TMDB stops at 500 pages (10,000 results) per query, so big queries are split by date.
const found = new Map();  // "m123" / "s456" -> {type, id, pop}
async function discoverRange(type, params, from, to) {
  const dateKey = type === "movie" ? "primary_release_date" : "first_air_date";
  const q = { ...params, [dateKey + ".gte"]: from, [dateKey + ".lte"]: to, sort_by: dateKey + ".desc", include_adult: false };
  const first = await tmdb(`/discover/${type}`, { ...q, page: 1 });
  if (!first) return;
  if (first.total_results > 10000 && from < to) {
    const mid = day(new Date((Date.parse(from) + Date.parse(to)) / 2));
    const next = day(new Date(Date.parse(mid) + 864e5));
    await discoverRange(type, params, from, mid);
    await discoverRange(type, params, next, to);
    return;
  }
  // TMDB's popularity is recalculated daily from views, votes and watchlists: our "trending" score.
  const add = (r) => r.results.forEach((m) => found.set((type === "movie" ? "m" : "s") + m.id, { type, id: m.id, pop: Math.round((m.popularity || 0) * 10) / 10 }));
  add(first);
  const pages = Math.min(first.total_pages, 500);
  const rest = Array.from({ length: pages - 1 }, (_, i) => i + 2);
  await mapLimit(rest, CONCURRENCY, async (page) => add(await tmdb(`/discover/${type}`, { ...q, page })));
}

for (const type of ["movie", "tv"]) {
  for (const cc of COUNTRIES) {
    for (const lang of LANGS) {
      const before = found.size;
      const params = { with_original_language: lang, watch_region: cc, with_watch_monetization_types: MONETIZATION };
      if (MIN_VOTES[lang]) params["vote_count.gte"] = MIN_VOTES[lang];
      await discoverRange(type, params, "1900-01-01", day(today));
      console.log(`discover ${type} ${cc} ${lang}: +${found.size - before} (total ${found.size}, ${calls} calls)`);
    }
  }
}

// ---------------------------------------------------------------- details

function needsCheck(k) {
  const e = cache[k];
  if (!e) return true;
  if (e.checked < daysAgo(STALE_DAYS)) return true;
  return Boolean(e.rec && e.rec.date >= daysAgo(RECENT_DAYS));
}

async function details({ type, id }) {
  const k = (type === "movie" ? "m" : "s") + id;
  const extra = type === "movie" ? "external_ids,watch/providers,release_dates" : "external_ids,watch/providers";
  const d = await tmdb(`/${type}/${id}`, { append_to_response: extra });
  if (!d) {
    cache[k] = { checked: day(today), rec: null };
    return;
  }
  const imdb = d.external_ids?.imdb_id;
  const wp = d["watch/providers"]?.results || {};
  const apps = {};
  for (const cc of COUNTRIES) {
    const r = wp[cc];
    if (!r) continue;
    const ids = [...(r.flatrate || []), ...(r.free || []), ...(r.ads || [])].map((p) => p.provider_id);
    if (ids.length) apps[cc] = [...new Set(ids)];
  }
  let date, dates;
  if (type === "movie") {
    // When it reached streaming: the digital release date in each country if TMDB has it,
    // otherwise the cinema release there, otherwise the first release anywhere.
    dates = {};
    for (const r of d.release_dates?.results || []) {
      if (!COUNTRIES.includes(r.iso_3166_1)) continue;
      const digital = r.release_dates.filter((x) => x.type === 4).map((x) => x.release_date.slice(0, 10)).sort()[0];
      const cinema = r.release_dates.filter((x) => x.type === 2 || x.type === 3).map((x) => x.release_date.slice(0, 10)).sort()[0];
      if (digital || cinema) dates[r.iso_3166_1] = digital || cinema;
    }
    date = d.release_date || Object.values(dates).sort()[0];
  } else {
    // Series: when the latest episode aired, so new seasons come back to the top.
    date = d.last_air_date || d.first_air_date;
  }
  cache[k] = {
    checked: day(today),
    rec: imdb ? {
      k, imdb,
      type: type === "movie" ? "movie" : "series",
      name: type === "movie" ? d.title : d.name,
      year: (type === "movie" ? d.release_date : d.first_air_date || "").slice(0, 4),
      poster: d.poster_path || null,
      backdrop: d.backdrop_path || null,
      genres: (d.genres || []).map((g) => g.id),
      lang: d.original_language,
      rating: d.vote_count >= 5 ? Math.round(d.vote_average * 10) / 10 : null,
      votes: d.vote_count || 0,
      overview: (d.overview || "").length > 320 ? d.overview.slice(0, 317).replace(/\s+\S*$/, "") + "…" : d.overview || "",
      date: date || null,
      dates: dates && Object.keys(dates).length ? dates : undefined,
      apps,
      ongoing: type === "tv" ? d.in_production || undefined : undefined,
    } : null,
  };
}

const keys = [...found.keys()];
const toCheck = keys.filter(needsCheck).map((k) => found.get(k));
console.log(`Looking up ${toCheck.length} of ${keys.length} titles`);
await mapLimit(toCheck, CONCURRENCY, details);

// Forget titles no longer streaming anywhere we cover.
for (const k of Object.keys(cache)) if (!found.has(k)) delete cache[k];

// ---------------------------------------------------------------- per-country files

const genres = { movie: {}, series: {} };
for (const [type, key2] of [["movie", "movie"], ["tv", "series"]]) {
  const r = await tmdb(`/genre/${type}/list`, { language: "en" });
  for (const g of r.genres) genres[key2][g.id] = g.name;
}

await mkdir(join(OUT, "data"), { recursive: true });
await mkdir(join(OUT, "cache"), { recursive: true });
const meta = { updated: today.toISOString(), countries: {}, languages: LANGS, genres };
for (const cc of COUNTRIES) {
  const rows = [];
  const count = {};
  for (const k of keys) {
    const rec = cache[k]?.rec;
    const ids = rec?.apps?.[cc];
    if (!ids || !LANGS.includes(rec.lang)) continue;
    const apps = [...new Set(ids.map((id) => alias[cc][id] ?? id))].sort((a, b) => (providers[cc][a]?.priority ?? 999) - (providers[cc][b]?.priority ?? 999));
    apps.forEach((a) => (count[a] = (count[a] || 0) + 1));
    rows.push({
      imdb: rec.imdb, type: rec.type, name: rec.name, year: rec.year, poster: rec.poster, backdrop: rec.backdrop,
      genres: rec.genres, lang: rec.lang, rating: rec.rating, votes: rec.votes, overview: rec.overview,
      date: rec.dates?.[cc] || rec.date, apps, pop: found.get(k).pop,
    });
  }
  rows.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.votes - a.votes);
  meta.countries[cc] = {
    titles: rows.length,
    apps: Object.entries(count)
      .map(([id, n]) => ({ ...providers[cc][id], titles: n }))
      .filter((p) => p.name)
      .sort((a, b) => b.titles - a.titles),
  };
  await writeFile(join(OUT, "data", `${cc}.json.gz`), gzipSync(JSON.stringify(rows)));
  console.log(`${cc}: ${rows.length} titles, ${meta.countries[cc].apps.length} apps`);
}
await writeFile(join(OUT, "data", "meta.json"), JSON.stringify(meta));
await writeFile(cachePath, gzipSync(JSON.stringify(cache)));
await writeFile(join(OUT, ".nojekyll"), "");
console.log(`Done: ${calls} TMDB calls`);
