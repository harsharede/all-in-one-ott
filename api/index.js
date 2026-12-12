// All-in-One OTT: a Stremio / Nuvio addon server.
//
//   /                          install page (choose languages, country, apps, stickers)
//   /manifest.json             addon with the default choices
//   /<config>/manifest.json    addon with the choices encoded in <config>
//   /<config>/catalog/<type>/<id>[/<extra>].json
//   /sticker/<logo>/<poster>   film poster with the streaming app's logo on it
//   /meta.json                 apps and counts per country, for the install page
//
// Data (built daily by scripts/build-data.mjs) is read from DATA_DIR (local files) or DATA_URL.

import { gunzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { configurePage } from "../lib/page.js";

const DATA_URL = process.env.DATA_URL || "https://harsharede.github.io/all-in-one-ott/data";
const DATA_DIR = process.env.DATA_DIR || "";
const TMDB_IMG = "https://image.tmdb.org/t/p";
const PAGE = 100;
const DATA_TTL = 60 * 60 * 1000;

export const LANGUAGES = {
  te: "Telugu", hi: "Hindi", ta: "Tamil", ml: "Malayalam", kn: "Kannada", bn: "Bengali", mr: "Marathi",
  gu: "Gujarati", pa: "Punjabi", or: "Odia", as: "Assamese", en: "English",
};
export const COUNTRIES = { IN: "India", GB: "United Kingdom", US: "United States", CA: "Canada", AE: "United Arab Emirates", AU: "Australia" };
export const DEFAULT_CONFIG = { c: "IN", l: ["te", "hi", "ta", "ml", "kn", "en"], a: [], t: "ms", o: "nt", s: 1, r: 0 };

// ---------------------------------------------------------------- data

const store = new Map();  // name -> {at, value, pending}
async function loadData(name, parse) {
  const hit = store.get(name);
  if (hit?.value && Date.now() - hit.at < DATA_TTL) return hit.value;
  if (hit?.pending) return hit.pending;
  const pending = (async () => {
    let buf;
    if (DATA_DIR) buf = await readFile(join(DATA_DIR, name));
    else {
      const res = await fetch(`${DATA_URL}/${name}`);
      if (!res.ok) throw new Error(`data ${name}: ${res.status}`);
      buf = Buffer.from(await res.arrayBuffer());
    }
    const value = parse(buf);
    store.set(name, { at: Date.now(), value });
    return value;
  })().catch((e) => {
    store.delete(name);
    if (hit?.value) return hit.value;  // keep serving the old copy if a refresh fails
    throw e;
  });
  store.set(name, { ...hit, pending });
  return pending;
}
// Friendlier app names than TMDB's.
const APP_NAMES = {
  "Amazon Prime Video": "Prime Video", "Zee5": "ZEE5", "Sony Liv": "SonyLIV", "aha": "Aha", "Sun Nxt": "Sun NXT",
  "VI movies and tv": "Vi Movies and TV", "Sonyliv Amazon Channel": "SonyLIV (Prime Video Channels)",
  "Amazon MX Player": "MX Player (Amazon)", "Apple TV Plus": "Apple TV+", "Disney Plus": "Disney+",
  "Paramount Plus": "Paramount+", "Paramount Plus Premium": "Paramount+ Premium", "Max": "HBO Max",
};
const meta = () => loadData("meta.json", (b) => {
  const m = JSON.parse(b);
  for (const c of Object.values(m.countries)) for (const a of c.apps) a.name = APP_NAMES[a.name] || a.name;
  return m;
});
const titles = (cc) => loadData(`${cc}.json.gz`, (b) => JSON.parse(gunzipSync(b)));

// ---------------------------------------------------------------- config

export function encodeConfig(cfg) {
  return Buffer.from(JSON.stringify(cfg)).toString("base64url");
}

function decodeConfig(s) {
  try {
    const c = JSON.parse(Buffer.from(s, "base64url").toString());
    const cfg = {
      c: COUNTRIES[c.c] ? c.c : "IN",
      l: (Array.isArray(c.l) ? c.l : []).filter((x) => LANGUAGES[x]),
      a: (Array.isArray(c.a) ? c.a : []).map(Number).filter(Number.isFinite).slice(0, 40),
      t: /^[ms]+$/.test(c.t || "") ? c.t : "ms",
      o: /^[nt]+$/.test(c.o || "") ? c.o : "n",
      s: c.s ? 1 : 0,
      r: c.r ? 1 : 0,
    };
    if (!cfg.l.length) cfg.l = DEFAULT_CONFIG.l;
    return cfg;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- manifest

function types(cfg) {
  return [...(cfg.t.includes("m") ? ["movie"] : []), ...(cfg.t.includes("s") ? ["series"] : [])];
}

async function manifest(cfg, origin, configured) {
  const m = await meta();
  const country = m.countries[cfg.c] || { apps: [] };
  const appName = Object.fromEntries(country.apps.map((p) => [p.id, p.name]));
  const catalogs = [];
  for (const type of types(cfg)) {
    const genreNames = Object.values(m.genres[type] || {}).sort();
    const extra = [{ name: "genre", options: genreNames, isRequired: false }, { name: "skip", isRequired: false }];
    const label = type === "movie" ? "Movies" : "Series";
    // "n": newest arrivals first; "t": trending (TMDB's daily popularity).
    for (const o of cfg.o) {
      const p = o === "t" ? "aio.trend" : "aio";
      const what = o === "t" ? "Trending" : "New on OTT";
      if (cfg.l.length > 1) catalogs.push({ type, id: `${p}.all`, name: `${what} · ${label}`, extra });
      for (const l of cfg.l) catalogs.push({ type, id: `${p}.lang.${l}`, name: `${LANGUAGES[l]} · ${what}`, extra });
      if (cfg.r) {
        for (const a of cfg.a.slice(0, 10)) {
          if (appName[a]) catalogs.push({ type, id: `${p}.app.${a}`, name: o === "t" ? `Trending on ${appName[a]}` : `New on ${appName[a]}`, extra });
        }
      }
    }
    catalogs.push({ type, id: "aio.search", name: "All-in-One OTT", extra: [{ name: "search", isRequired: true }, { name: "skip", isRequired: false }] });
  }
  const langs = cfg.l.map((l) => LANGUAGES[l]).join(", ");
  const apps = cfg.a.length ? cfg.a.map((a) => appName[a]).filter(Boolean).join(", ") : "every streaming app";
  return {
    id: "community.allinone.ott",
    version: "1.0." + (m.updated || "").slice(0, 10).replaceAll("-", ""),
    name: "All-in-One OTT",
    description: configured
      ? `${langs} titles on ${apps} in ${COUNTRIES[cfg.c]}, newest arrivals first. Streaming data from JustWatch via TMDB.`
      : "Every film and series streaming in India and abroad, in 11 Indian languages and English, newest OTT arrivals first, with the app it's on stamped on each poster. Filter by language, app and category. Updated daily. Streaming data from JustWatch via TMDB.",
    logo: `${origin}/logo.png`,
    background: `${origin}/background.jpg`,
    resources: ["catalog"],
    types: types(cfg),
    idPrefixes: ["tt"],
    catalogs,
    behaviorHints: { configurable: true, configurationRequired: false },
  };
}

// ---------------------------------------------------------------- catalogs

function parseExtra(s) {
  const out = {};
  if (!s) return out;
  for (const part of s.split("&")) {
    const i = part.indexOf("=");
    if (i > 0) out[decodeURIComponent(part.slice(0, i))] = decodeURIComponent(part.slice(i + 1).replace(/\+/g, " "));
  }
  return out;
}

const fold = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9ऀ-෿]+/g, " ").trim();

async function catalog(cfg, type, id, extraStr, origin) {
  const [m, rows] = await Promise.all([meta(), titles(cfg.c)]);
  const country = m.countries[cfg.c] || { apps: [] };
  const app = Object.fromEntries(country.apps.map((p) => [p.id, p]));
  const extra = parseExtra(extraStr);
  const skip = Math.max(0, parseInt(extra.skip, 10) || 0);
  const genreId = extra.genre ? Number(Object.entries(m.genres[type] || {}).find(([, n]) => n === extra.genre)?.[0]) : null;
  const wanted = new Set(cfg.a);
  const trending = id.startsWith("aio.trend.");
  if (trending) id = "aio." + id.slice(10);

  let pick;
  if (id === "aio.all" || id === "aio.search") pick = (r) => cfg.l.includes(r.lang);
  else if (id.startsWith("aio.lang.")) {
    const l = id.slice(9);
    pick = (r) => r.lang === l;
  } else if (id.startsWith("aio.app.")) {
    const a = Number(id.slice(8));
    pick = (r) => cfg.l.includes(r.lang) && r.apps.includes(a);
  } else return { metas: [] };

  let list = rows.filter((r) => r.type === type && r.poster && pick(r)
    && (!wanted.size || r.apps.some((a) => wanted.has(a)))
    && (!genreId || r.genres.includes(genreId)));

  if (trending) list = [...list].sort((a, b) => (b.pop || 0) - (a.pop || 0));
  if (id === "aio.search") {
    const q = fold(extra.search || "");
    if (!q) return { metas: [] };
    const words = q.split(" ");
    list = list.filter((r) => {
      const n = fold(r.name);
      return words.every((w) => n.includes(w));
    }).sort((a, b) => (fold(b.name) === q) - (fold(a.name) === q) || b.votes - a.votes);
  }

  const metas = list.slice(skip, skip + PAGE).map((r) => {
    const shown = (wanted.size ? r.apps.filter((a) => wanted.has(a)) : r.apps).filter((a) => app[a]);
    const names = shown.map((a) => app[a].name);
    const logo = shown[0] && app[shown[0]].logo;
    const posterFile = r.poster.slice(1);
    return {
      id: r.imdb,
      type: r.type,
      name: r.name,
      poster: cfg.s && logo ? `${origin}/sticker/${logo.slice(1)}/${posterFile}` : `${TMDB_IMG}/w342/${posterFile}`,
      posterShape: "poster",
      background: r.backdrop ? `${TMDB_IMG}/w1280${r.backdrop}` : undefined,
      description: `${names.length ? "On " + names.join(", ") : ""}${r.date ? (r.type === "series" ? " · latest episode " : " · since ") + niceDate(r.date) : ""}\n\n${r.overview || ""}`.trim(),
      releaseInfo: r.year || undefined,
      imdbRating: r.rating ? r.rating.toFixed(1) : undefined,
      genres: r.genres.map((g) => m.genres[type]?.[g]).filter(Boolean),
      ott: names,
      ottDate: r.date || undefined,
    };
  });
  return { metas };
}

function niceDate(d) {
  const t = new Date(d + "T00:00:00Z");
  return isNaN(t) ? d : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

// ---------------------------------------------------------------- sticker posters

const FILE = /^[A-Za-z0-9_-]{6,64}\.(jpg|png|svg)$/;
async function fetchImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`image ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function sticker(logoFile, posterFile) {
  const W = 342, H = 513, S = 78, R = 18, B = 4, M = 12;
  const [poster, logo] = await Promise.all([
    fetchImage(`${TMDB_IMG}/w342/${posterFile}`),
    fetchImage(`${TMDB_IMG}/w154/${logoFile}`),
  ]);
  const roundLogo = await sharp(logo)
    .resize(S, S, { fit: "cover" })
    .composite([{ input: Buffer.from(`<svg width="${S}" height="${S}"><rect width="${S}" height="${S}" rx="${R - B}" ry="${R - B}"/></svg>`), blend: "dest-in" }])
    .png()
    .toBuffer();
  const T = S + 2 * B;
  // White rim with a soft shadow, so the logo reads on any poster.
  const frame = Buffer.from(`<svg width="${T + 16}" height="${T + 16}">
    <defs><filter id="f" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-opacity="0.55"/></filter></defs>
    <rect x="8" y="8" width="${T}" height="${T}" rx="${R}" ry="${R}" fill="#fff" filter="url(#f)"/></svg>`);
  return sharp(poster)
    .resize(W, H, { fit: "cover" })
    .composite([
      { input: frame, left: M - 8, top: H - M - T - 8 },
      { input: roundLogo, left: M + B, top: H - M - T + B },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
}

// ---------------------------------------------------------------- http

function send(res, status, body, type, cache) {
  res.statusCode = status;
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Content-Type", type);
  if (cache) res.setHeader("Cache-Control", cache);
  res.end(body);
}
const json = (res, obj, cache = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400") =>
  send(res, 200, JSON.stringify(obj), "application/json; charset=utf-8", cache);

export default async function handler(req, res) {
  const url = new URL(req.url, "http://x");
  const path = decodeURIComponent(url.pathname);
  const proto = (req.headers["x-forwarded-proto"] || (req.socket?.encrypted ? "https" : "http")).split(",")[0];
  const origin = process.env.PUBLIC_URL || `${proto}://${req.headers["x-forwarded-host"] || req.headers.host}`;
  try {
    if (req.method === "OPTIONS") return send(res, 204, "", "text/plain");

    if (path === "/" || path === "/configure") {
      return send(res, 200, configurePage(origin, DEFAULT_CONFIG, null), "text/html; charset=utf-8", "public, max-age=600");
    }
    if (path === "/meta.json") return json(res, await meta());
    if (path === "/manifest.json") return json(res, await manifest(DEFAULT_CONFIG, origin, false));

    let mt = path.match(/^\/sticker\/([^/]+)\/([^/]+)$/);
    if (mt) {
      if (!FILE.test(mt[1]) || !FILE.test(mt[2])) return send(res, 400, "bad image", "text/plain");
      const img = await sticker(mt[1], mt[2]);
      return send(res, 200, img, "image/jpeg", "public, max-age=2592000, s-maxage=2592000, immutable");
    }

    mt = path.match(/^\/([A-Za-z0-9_-]{8,600})\/(manifest\.json|configure|catalog\/(movie|series)\/([^/]+?)(?:\/([^/]+))?\.json)$/);
    if (mt) {
      const cfg = decodeConfig(mt[1]);
      if (!cfg) return send(res, 400, "bad config", "text/plain");
      if (mt[2] === "manifest.json") return json(res, await manifest(cfg, origin, true));
      if (mt[2] === "configure") return send(res, 200, configurePage(origin, cfg, mt[1]), "text/html; charset=utf-8", "public, max-age=600");
      return json(res, await catalog(cfg, mt[3], mt[4], mt[5], origin));
    }
    mt = path.match(/^\/catalog\/(movie|series)\/([^/]+?)(?:\/([^/]+))?\.json$/);
    if (mt) return json(res, await catalog(DEFAULT_CONFIG, mt[1], mt[2], mt[3], origin));

    return send(res, 404, "not found", "text/plain");
  } catch (e) {
    console.error(e);
    return send(res, 502, "upstream error", "text/plain", "no-store");
  }
}
