// The install / configure page.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function configurePage(origin, cfg, current) {
  const LANGS = { te: "Telugu", hi: "Hindi", ta: "Tamil", ml: "Malayalam", kn: "Kannada", bn: "Bengali", mr: "Marathi", gu: "Gujarati", pa: "Punjabi", or: "Odia", as: "Assamese", en: "English" };
  const NATIVE = { te: "తెలుగు", hi: "हिन्दी", ta: "தமிழ்", ml: "മലയാളം", kn: "ಕನ್ನಡ", bn: "বাংলা", mr: "मराठी", gu: "ગુજરાતી", pa: "ਪੰਜਾਬੀ", or: "ଓଡ଼ିଆ", as: "অসমীয়া", en: "English" };
  const COUNTRIES = { IN: "India", GB: "United Kingdom", US: "United States", CA: "Canada", AE: "United Arab Emirates", AU: "Australia" };
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>All-in-One OTT · Stremio and Nuvio addon</title>
<meta name="description" content="Every film and series streaming in India and abroad, in 11 Indian languages and English, newest first, with the app stamped on each poster.">
<link rel="icon" href="${esc(origin)}/logo.png">
<style>
:root{--bg:#0b0b10;--panel:#15151d;--line:#262633;--text:#f3f3f7;--muted:#9a9aad;--accent:#ff7a18;--accent2:#c2179e}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:inherit}
.hero{position:relative;overflow:hidden;padding:56px 20px 28px;text-align:center;
 background:radial-gradient(1200px 500px at 50% -150px,#ff7a1833,transparent),radial-gradient(800px 400px at 90% 0,#c2179e30,transparent)}
.hero img.logo{width:84px;height:84px;border-radius:22px;box-shadow:0 10px 40px #ff7a1855}
h1{font-size:clamp(30px,5vw,46px);margin:16px 0 6px;letter-spacing:-.02em}
.tag{color:var(--muted);max-width:640px;margin:0 auto;font-size:17px}
.pills{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:16px}
.pills span{font-size:12px;padding:5px 10px;border:1px solid var(--line);border-radius:99px;color:var(--muted)}
.strip{display:flex;gap:12px;overflow-x:auto;padding:22px 20px 6px;scrollbar-width:none;max-width:1100px;margin:0 auto}
.strip::-webkit-scrollbar{display:none}
.strip img{width:122px;aspect-ratio:2/3;border-radius:12px;object-fit:cover;flex:none;background:#1c1c26;box-shadow:0 6px 24px #0008}
main{max-width:860px;margin:0 auto;padding:10px 20px 60px}
section{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:20px;margin-top:16px}
h2{font-size:16px;margin:0 0 4px}.hint{color:var(--muted);font-size:13px;margin:0 0 14px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{border:1px solid var(--line);background:#1b1b25;color:var(--text);border-radius:12px;padding:8px 12px;cursor:pointer;font:inherit;display:flex;align-items:center;gap:8px;user-select:none}
.chip small{color:var(--muted)}
.chip img{width:22px;height:22px;border-radius:6px}
.chip.on{border-color:transparent;background:linear-gradient(135deg,var(--accent),var(--accent2));}
.chip.on small{color:#fff9}
select{background:#1b1b25;color:var(--text);border:1px solid var(--line);border-radius:12px;padding:10px 12px;font:inherit;min-width:240px}
.row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 0}
.row+.row{border-top:1px solid var(--line)}
.switch{position:relative;width:46px;height:26px;flex:none}
.switch input{opacity:0;width:0;height:0}
.switch span{position:absolute;inset:0;background:#2a2a38;border-radius:99px;transition:.2s;cursor:pointer}
.switch span:before{content:"";position:absolute;width:20px;height:20px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s}
.switch input:checked+span{background:var(--accent)}
.switch input:checked+span:before{transform:translateX(20px)}
.link{font-size:13px;color:var(--muted);background:none;border:0;cursor:pointer;text-decoration:underline;padding:0;margin-top:10px}
.install{position:sticky;bottom:0;background:linear-gradient(transparent,var(--bg) 30%);padding:26px 0 18px;margin-top:6px}
.buttons{display:flex;gap:10px;flex-wrap:wrap}
.btn{flex:1;min-width:180px;text-align:center;text-decoration:none;font-weight:600;border-radius:14px;padding:14px 16px;border:1px solid var(--line);background:#1b1b25;cursor:pointer;font-size:15px;color:var(--text)}
.btn.primary{background:linear-gradient(135deg,var(--accent),var(--accent2));border:0}
.url{margin-top:10px;font:12px ui-monospace,Menlo,monospace;color:var(--muted);word-break:break-all;background:#111118;border:1px solid var(--line);border-radius:10px;padding:10px}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#fff;color:#000;padding:10px 16px;border-radius:10px;font-weight:600;opacity:0;transition:.2s;pointer-events:none}
.toast.show{opacity:1}
footer{color:var(--muted);font-size:12px;text-align:center;padding:0 20px 40px;max-width:760px;margin:0 auto}
</style></head><body>
<div class="hero">
  <img class="logo" src="${esc(origin)}/logo.png" alt="">
  <h1>All-in-One OTT</h1>
  <p class="tag">Every film and series streaming on your apps, in 11 Indian languages and English. Newest arrivals first, with the app stamped right on the poster.</p>
  <div class="pills"><span>Updated daily</span><span>Netflix · Prime Video · JioHotstar · Aha · ZEE5 · Sun NXT · SonyLIV and more</span><span>Stremio · Nuvio</span></div>
</div>
<div class="strip" id="strip"></div>
<main>
  <section>
    <h2>Country</h2><p class="hint">Which apps a title is on depends on where you watch.</p>
    <select id="country">${Object.entries(COUNTRIES).map(([k, v]) => `<option value="${k}"${k === cfg.c ? " selected" : ""}>${v}</option>`).join("")}</select>
  </section>
  <section>
    <h2>Languages</h2><p class="hint">Each language gets its own row. With more than one, you also get a combined “New on OTT” row.</p>
    <div class="chips" id="langs">${Object.entries(LANGS).map(([k, v]) => `<button class="chip${cfg.l.includes(k) ? " on" : ""}" data-v="${k}">${v} <small>${NATIVE[k] !== v ? NATIVE[k] : ""}</small></button>`).join("")}</div>
  </section>
  <section>
    <h2>Movies and series</h2>
    <div class="chips" id="types"><button class="chip${cfg.t.includes("m") ? " on" : ""}" data-v="m">Movies</button><button class="chip${cfg.t.includes("s") ? " on" : ""}" data-v="s">Series</button></div>
  </section>
  <section>
    <h2>Rows</h2><p class="hint">Newest arrivals on OTT, what people are watching right now, or both.</p>
    <div class="chips" id="orders"><button class="chip${cfg.o.includes("n") ? " on" : ""}" data-v="n">Newest on OTT</button><button class="chip${cfg.o.includes("t") ? " on" : ""}" data-v="t">Trending now</button></div>
  </section>
  <section>
    <h2>Apps</h2><p class="hint">Pick the apps you subscribe to, or none for every app. Counts are titles in that country.</p>
    <div class="chips" id="apps"></div>
    <button class="link" id="more">Show all apps</button>
  </section>
  <section>
    <div class="row"><div><h2>App sticker on posters</h2><p class="hint" style="margin:0">Shows which app each title is on, right on the poster.</p></div><label class="switch"><input type="checkbox" id="stickers"${cfg.s ? " checked" : ""}><span></span></label></div>
    <div class="row"><div><h2>A row for each app</h2><p class="hint" style="margin:0">Adds “New on Netflix”, “Trending on Aha” and so on for the apps you picked.</p></div><label class="switch"><input type="checkbox" id="approws"${cfg.r ? " checked" : ""}><span></span></label></div>
  </section>
  <div class="install">
    <div class="buttons">
      <a class="btn primary" id="install" href="#">Install in Stremio</a>
      <button class="btn" id="copy">Copy link for Nuvio and others</button>
      <a class="btn" id="web" href="#" target="_blank" rel="noopener">Stremio Web</a>
    </div>
    <div class="url" id="url"></div>
  </div>
</main>
<footer>Every category is available as a filter inside each row. Streaming data from JustWatch via TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Not affiliated with any streaming service; logos belong to their owners.
<br><a href="https://github.com/harsharede/all-in-one-ott">Source on GitHub</a></footer>
<div class="toast" id="toast">Link copied</div>
<script>
const ORIGIN = ${JSON.stringify(origin)};
const START = ${JSON.stringify(cfg)};
let meta = null, showAll = false;
const chosenApps = new Set(START.a);
const $ = (id) => document.getElementById(id);
const on = (box) => [...$(box).querySelectorAll(".chip.on")].map((b) => b.dataset.v);
function toggle(box, cb) {
  $(box).addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; b.classList.toggle("on"); cb && cb(b); update(); });
}
toggle("langs"); toggle("types"); toggle("orders");
toggle("apps", (b) => { const id = Number(b.dataset.v); b.classList.contains("on") ? chosenApps.add(id) : chosenApps.delete(id); });
$("country").onchange = () => { chosenApps.clear(); renderApps(); update(); preview(); };
$("stickers").onchange = () => { update(); preview(); };
$("approws").onchange = update;
$("more").onclick = () => { showAll = !showAll; renderApps(); };

function cfg() {
  return { c: $("country").value, l: on("langs"), a: [...chosenApps], t: on("types").join("") || "ms", o: on("orders").join("") || "n", s: $("stickers").checked ? 1 : 0, r: $("approws").checked ? 1 : 0 };
}
function enc(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, ""); }
function manifestUrl() { return ORIGIN + "/" + enc(cfg()) + "/manifest.json"; }
function update() {
  const u = manifestUrl();
  $("url").textContent = u;
  $("install").href = u.replace(/^https?:/, "stremio:");
  $("web").href = "https://web.stremio.com/#/addons?addon=" + encodeURIComponent(u);
}
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(manifestUrl()); } catch { prompt("Copy this link", manifestUrl()); return; }
  $("toast").classList.add("show"); setTimeout(() => $("toast").classList.remove("show"), 1600);
};
function renderApps() {
  if (!meta) return;
  const list = meta.countries[$("country").value]?.apps || [];
  const shown = showAll ? list : list.filter((p, i) => i < 18 || chosenApps.has(p.id));
  $("apps").innerHTML = shown.map((p) => '<button class="chip' + (chosenApps.has(p.id) ? " on" : "") + '" data-v="' + p.id + '"><img src="https://image.tmdb.org/t/p/w92' + p.logo + '" alt="" loading="lazy">' + p.name.replace(/[<&]/g, "") + " <small>" + p.titles.toLocaleString() + "</small></button>").join("");
  $("more").textContent = showAll ? "Show fewer apps" : "Show all " + list.length + " apps";
}
async function preview() {
  try {
    const c = { ...cfg(), t: "m", s: 1 };
    const r = await fetch(ORIGIN + "/" + enc(c) + "/catalog/movie/" + (c.l.length > 1 ? "aio.all" : "aio.lang." + (c.l[0] || "te")) + ".json");
    const d = await r.json();
    $("strip").innerHTML = d.metas.slice(0, 14).map((m) => '<img loading="lazy" alt="" title="' + m.name.replace(/"/g, "") + '" src="' + m.poster + '">').join("");
  } catch {}
}
fetch(ORIGIN + "/meta.json").then((r) => r.json()).then((m) => { meta = m; renderApps(); });
update(); preview();
</script>
</body></html>`;
}
