#!/usr/bin/env python3
"""Render index.html and <kid>/index.html from site.json."""
import json, os, html, datetime
ROOT = os.path.dirname(os.path.abspath(__file__))
KIDS = [("owen", "Owen", "#ff6b35", "🚀"), ("eli", "Eli", "#2a9d8f", "🦖"), ("kathryn", "Kathryn", "#9b5de5", "🦄"), ("aydan", "Aydan", "#1e407c", "")]
MATURE = {"aydan"}  # college-level: plain styling, no stars/reward/reporting scripts
SUBJ = {"math": "#f4a261", "spelling": "#4cc9f0", "chemistry": "#1e407c"}
CSS = """*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#fffaf0;color:#222}
main{max-width:720px;margin:0 auto;padding:20px 16px 48px}h1{font-size:2.2rem;text-align:center;margin:12px 0 24px}
.kids{display:grid;gap:18px}.kid{display:block;padding:34px 20px;border-radius:24px;color:#fff;text-decoration:none;font-size:2.4rem;font-weight:800;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.2)}
.kid:active{transform:translateY(4px);box-shadow:0 2px 0 rgba(0,0,0,.2)}
.card{background:#fff;border-radius:20px;padding:18px;margin:0 0 18px;box-shadow:0 3px 10px rgba(0,0,0,.08);border-left:10px solid var(--c)}
.tag{display:inline-block;padding:4px 12px;border-radius:999px;color:#fff;font-weight:700;font-size:.9rem}
.card h2{margin:10px 0 4px;font-size:1.5rem}.date{color:#666;margin:0 0 14px}
.btn{display:block;text-align:center;padding:18px;border-radius:16px;background:var(--c);color:#fff;font-size:1.4rem;font-weight:800;text-decoration:none;min-height:56px}
.pdf{display:inline-block;margin-top:12px;padding:10px 4px;font-size:1.1rem;color:#333}
.home{display:inline-block;padding:12px 6px;font-size:1.1rem;color:#333;text-decoration:none}"""
def page(title, body):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>{html.escape(title)}</title>
<style>{CSS}</style></head><body><main>{body}</main></body></html>\n"""
def stars_widget(k, n):
    """Star total + next prize for kids listed in prizes.json (total read from this device's localStorage '<kid>-stars')."""
    try: pr = json.load(open(os.path.join(ROOT, "prizes.json"))).get(k) or []
    except FileNotFoundError: pr = []
    if not pr: return ""
    # surprise prizes: the schedule (prize names / thresholds) is NOT shown or embedded here
    return (f'<div class="card" id="stars" style="--c:#ffd23f;text-align:center"><div style="font-size:2rem;font-weight:800">⭐ <span id="starTotal">0</span> stars</div>'
            f'<div id="starNext" style="font-size:1.2rem"></div><div style="color:#888;font-size:.85rem;margin-top:6px">Stars are saved on this device.</div></div>'
            f'<script>(function(){{var d={{}};try{{d=JSON.parse(localStorage.getItem("{k}-stars")||"null")||{{}};}}catch(e){{}}'
            f'var t=d.total||0,days=d.days||[],n=0,x=new Date(),f=function(x){{return x.getFullYear()+"-"+("0"+(x.getMonth()+1)).slice(-2)+"-"+("0"+x.getDate()).slice(-2);}};'
            f'if(days.indexOf(f(x))<0)x.setDate(x.getDate()-1);while(days.indexOf(f(x))>=0){{n++;x.setDate(x.getDate()-1);}}'
            f'document.getElementById("starTotal").textContent=t;'
            f'document.getElementById("starNext").textContent=(n>1?"🔥 "+n+" days in a row! ":"")+"Keep practicing. Surprises happen when you keep trying! 🎁";}})();</script>')
def learn_js(n):
    """report.js (Learn: #key= saving + parent-granted reward pop-up) with the live reporting config, like the practice pages."""
    import sys, contextlib, io
    sys.path.insert(0, "/workspace/practice/src")
    try:
        import build_common
        with contextlib.redirect_stdout(io.StringIO()):
            js = build_common.report_js("/workspace/practice/reporting/config.json")
    except Exception as e:
        print("  (no reward script on index pages:", e, ")"); return ""
    return f'<script>{js}</script><script>try{{Learn.init({{kid:{json.dumps(n)},page:"index",index:true}},__report.cfg,__report.testEnv);}}catch(e){{}}</script>'
MCSS = """*{box-sizing:border-box}body{margin:0;font-family:"Segoe UI",system-ui,-apple-system,Roboto,sans-serif;background:#f6f7f9;color:#1d2433;line-height:1.5}
header{background:#1e407c;color:#fff;padding:16px 18px}header a{color:#cfe0ff;text-decoration:none}header h1{font-family:Georgia,serif;font-weight:600;margin:4px 0 0;font-size:1.6rem}
main{max-width:760px;margin:0 auto;padding:18px 14px 48px}.it{background:#fff;border:1px solid #d9dee7;border-radius:10px;padding:16px 18px;margin:0 0 14px}
.it h2{font-family:Georgia,serif;font-weight:600;font-size:1.2rem;margin:4px 0}.sub{font-size:.8rem;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:#1e407c}
.date{color:#5b6475;margin:0 0 10px;font-size:.95rem}.b{display:inline-block;padding:10px 16px;border-radius:7px;background:#1e407c;color:#fff;text-decoration:none;font-weight:600;margin:0 8px 6px 0;min-height:44px}
.b.s{background:#fff;color:#1e407c;border:1px solid #1e407c}.note{color:#5b6475;font-size:.88rem}"""
def mature_index(k, n, c, items):
    items = sorted(items, key=lambda x: x["date"], reverse=True)
    body = ""
    for it in items:
        o = f'<a class="b" href="{html.escape(it["html"])}">Open</a>' if it.get("html") else ""
        p = f'<a class="b s" href="{html.escape(it["pdf"])}">Printable PDF</a>' if it.get("pdf") else ""
        body += f'<div class="it"><div class="sub">{html.escape(it["subject"])}</div><h2>{html.escape(it["title"])}</h2><p class="date">{fmt(it["date"])}</p>{o}{p}</div>'
    if not items: body = "<p>Nothing here yet.</p>"
    body += '<p class="note">Progress is saved in this browser only.</p>'
    ping = ""
    if k == "aydan":
        try:
            import sys
            sys.path.insert(0, "/workspace/practice/src")
            import build_common
            ping = "<script>" + build_common.open_ping_js("/workspace/practice/reporting/config.json", {
                "kid": "Aydan", "topic": "aydan-hub", "title": "Aydan's study hub",
                "subject": "Chemistry", "page": "Aydan's study hub"}) + "</script>"
        except Exception as e:
            print("  (no open-ping on aydan hub:", e, ")")
    os.makedirs(os.path.join(ROOT, k), exist_ok=True)
    open(os.path.join(ROOT, k, "index.html"), "w").write(f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>{html.escape(n)} — study hub</title>
<style>{MCSS}</style></head><body><header><a href="../">← Home</a><h1>{html.escape(n)}’s study hub</h1></header><main>{body}</main>{ping}</body></html>\n""")
GT_KIDS = ("owen", "eli", "kathryn")  # never aydan
GT_PREFIX = "kids-gametest-"
def gt_games(gt):
    """Normalized list of locally hosted games from gameTesting.games (enabled games only)."""
    import re
    out = []
    for g in (gt or {}).get("games") or []:
        if not isinstance(g, dict) or g.get("enabled") is False: continue
        slug = str(g.get("slug") or "").strip()
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug): print("  (gameTesting: skipping bad slug", repr(slug), ")"); continue
        lp = (g.get("localPath") or f"games/{slug}/index.html").lstrip("/")
        if not lp.startswith("games/") or ".." in lp or "://" in lp: print("  (gameTesting: skipping bad localPath", repr(lp), ")"); continue
        if not os.path.isfile(os.path.join(ROOT, lp)): print("  (gameTesting: missing local file", lp, "- skipping)"); continue
        out.append({"slug": slug, "title": g.get("title") or slug, "note": g.get("note") or "Try this new game and tell Dad what you think!", "localPath": lp})
        if "kids" in g:
            out[-1]["kids"] = [str(x).lower() for x in (g.get("kids") or [])]
    return out
def gt_kids(gt):
    return [x for x in GT_KIDS if x in [str(y).lower() for y in ((gt or {}).get("kids") or [])]]
def gt_active(gt):
    return bool(gt and gt.get("enabled") and gt_games(gt) and gt_kids(gt))
def game_testing_card(k, gt):
    """Optional parent-controlled Game Testing card for Owen, Eli, Kathryn (never Aydan).
    games[] -> same-origin local copies (../games/<slug>/index.html) that the service worker caches for offline play.
    Deliberately NO download / 'Save for Offline' link: Dad's enabled toggle must stay in full control.
    Legacy fallback: a single top-level 'url' (external link, as before) when no local games are listed."""
    if not gt or not gt.get("enabled"):
        return ""
    if k not in gt_kids(gt):
        return ""
    hub = ""
    if gt.get("hubUrl"):
        hub = f'<a class="pdf" href="{html.escape(gt["hubUrl"])}" target="_blank" rel="noopener">🕹️ Open Game Hub</a>'
    games = gt_games(gt)
    if games:
        blocks = []
        games = [g for g in games if "kids" not in g or k in g["kids"]]
        for i, g in enumerate(games):
            sep = ' style="margin-top:18px;padding-top:14px;border-top:2px dashed #cdeeff"' if i else ""
            blocks.append(
                f'<div class="gt-game"{sep}><h2>{html.escape(g["title"])}</h2><p class="date">{html.escape(g["note"])}</p>'
                f'<a class="btn" href="../{html.escape(g["localPath"])}">▶ Play &amp; Test</a>'
                f'<div class="gt-offline" data-gt-path="{html.escape(g["localPath"])}" hidden style="margin-top:8px;font-size:.9rem;color:#2a9d8f;font-weight:700">✓ Offline Ready</div></div>')
        return (f'<div class="card" id="game-testing" style="--c:#00bbf9">'
                f'<span class="tag" style="background:#00bbf9">🎮 Game Testing</span>' + "".join(blocks) + hub + '</div>')
    if gt.get("url"):  # legacy single external link
        title = html.escape(gt.get("title") or "New Game")
        note = html.escape(gt.get("note") or "Try this new game and tell Dad what you think!")
        return (f'<div class="card" id="game-testing" style="--c:#00bbf9">'
                f'<span class="tag" style="background:#00bbf9">🎮 Game Testing</span>'
                f'<h2>{title}</h2><p class="date">{note}</p>'
                f'<a class="btn" href="{html.escape(gt["url"])}" target="_blank" rel="noopener">▶ Play &amp; Test</a>'
                f'{hub}</div>')
    return ""
def gt_sw_register_js():
    """Register ../sw.js at the site-root scope from <kid>/index.html (relative, works under the GitHub Pages subpath).
    Registered even when game testing is off, so the next online visit lets the updated sw.js purge the game caches."""
    return ('<script>(function(){if(!("serviceWorker" in navigator))return;'
            'function show(){var els=document.querySelectorAll(".gt-offline");if(!els.length||!window.caches)return;'
            'caches.keys().then(function(ks){var mine=ks.filter(function(n){return n.indexOf("' + GT_PREFIX + '")===0;});'
            'return Promise.all(mine.map(function(n){return caches.open(n);}));}).then(function(cs){'
            'Array.prototype.forEach.call(els,function(el){var u=new URL("../"+el.getAttribute("data-gt-path"),location.href).href;'
            'Promise.all(cs.map(function(c){return c.match(u,{ignoreSearch:true});})).then(function(r){if(r.some(Boolean))el.hidden=false;});});}).catch(function(){});}'
            'window.addEventListener("load",function(){navigator.serviceWorker.register("../sw.js",{scope:"../"}).then(function(reg){'
            'show();if(reg.installing)reg.installing.addEventListener("statechange",show);if(reg.waiting)reg.waiting.addEventListener("statechange",show);'
            'return navigator.serviceWorker.ready;}).then(function(){show();setTimeout(show,1500);}).catch(function(){});'
            'navigator.serviceWorker.addEventListener("controllerchange",show);});})();</script>')
SW_TEMPLATE = r'''/* Generated by build_site.py from site.json (gameTesting). Do not edit by hand.
   Offline caching for the kids' Game Testing demos only. Never handles practice pages, PDFs, reporting, or aydan/. */
const ENABLED = __ENABLED__;
const CACHE = __CACHE__;
const PREFIX = __PREFIX__;
const HUBS = __HUBS__;
const GAMES = __GAMES__;
const PRECACHE = __PRECACHE__;
// All paths are relative to the registration scope (works at / and at /study-uwgf6wk3/).
const abs = (p) => new URL(p, self.registration.scope).href;
self.addEventListener("install", (event) => {
  self.skipWaiting();
  if (!ENABLED) return;
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((p) =>
    fetch(new Request(abs(p), { cache: "reload" })).then((r) => { if (r && r.ok) return c.put(abs(p), r); }).catch(() => {})
  ))));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((k) => k.startsWith(PREFIX) && (!ENABLED || k !== CACHE))
    .map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
async function networkFirst(request, keyPath) {
  const cache = await caches.open(CACHE);
  const key = abs(keyPath);
  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === "basic") { try { await cache.put(key, res.clone()); } catch (e) {} }
    return res;
  } catch (e) {
    let hit = await cache.match(key);
    if (!hit && keyPath.endsWith("/")) hit = await cache.match(abs(keyPath + "index.html"));
    if (!hit && keyPath.endsWith("/index.html")) hit = await cache.match(abs(keyPath.slice(0, -"index.html".length)));
    if (hit) return hit;
    return new Response("Offline and not saved on this device yet.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
self.addEventListener("fetch", (event) => {
  if (!ENABLED) return;                       // testing off: browser handles everything normally
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  let rel = url.pathname.slice(scope.pathname.length);
  if (HUBS.indexOf(rel) < 0 && HUBS.indexOf(rel + "/") >= 0 && req.mode === "navigate") rel = rel + "/";
  if (GAMES.indexOf(rel) < 0 && GAMES.indexOf(rel + "/") >= 0 && req.mode === "navigate") rel = rel + "/";
  if (HUBS.indexOf(rel) >= 0 || GAMES.indexOf(rel) >= 0) {
    // network-first: online visits always get the latest page/game/toggle; the cache is only the offline fallback
    event.respondWith(networkFirst(req, rel));
  }
  // anything else (practice pages, PDFs, audio, aydan/, other hosts) is left to the browser
});
'''
def game_asset_files(g):
    """Every file inside a local game's folder (index.html plus game.js, vendor modules, ...), relative to ROOT.
    Multi-file games (Stadium Sprint, Touchdown Pro) need these cached too so offline play works."""
    d = g["localPath"].rsplit("/", 1)[0]
    out = []
    for base, dirs, files in os.walk(os.path.join(ROOT, d)):
        dirs.sort()
        for fn in sorted(files):
            out.append(os.path.relpath(os.path.join(base, fn), ROOT).replace(os.sep, "/"))
    return out
def write_sw(gt):
    """Generate sw.js: caches enabled kid hubs + local game demos for offline play; purges everything when game testing is off."""
    import hashlib
    active = gt_active(gt)
    games = gt_games(gt) if active else []
    kids = gt_kids(gt) if active else []
    h = hashlib.sha256()
    h.update(json.dumps({"enabled": active, "kids": kids, "games": games}, sort_keys=True).encode())
    for g in games:
        for rel in game_asset_files(g):
            h.update(rel.encode()); h.update(open(os.path.join(ROOT, rel), "rb").read())
    for k in kids:
        p = os.path.join(ROOT, k, "index.html")
        if os.path.isfile(p): h.update(open(p, "rb").read())
    cache = GT_PREFIX + (h.hexdigest()[:12] if active else "off")
    hubs = [p for k in kids for p in (f"{k}/", f"{k}/index.html")]
    game_paths = []
    for g in games:
        lp = g["localPath"]; d = lp.rsplit("/", 1)[0] + "/"
        for p in [lp, d] + game_asset_files(g):
            if p not in game_paths: game_paths.append(p)
    precache = hubs + [p for p in game_paths if not p.endswith("/")]
    # Keep the separate Park Havoc test game light: automatically precache STD;
    # HD assets remain in GAMES and load from the network only when used.
    def is_park_test_hd(p):
        prefix = "games/park-havoc-test/assets/"
        if not p.startswith(prefix): return False
        rel = p[len(prefix):]
        return (rel.startswith("models_hd/") or rel.startswith("textures_hd/")
                or rel in ("env/park_golden_2k.hdr", "lightmaps/park_ao_hd.webp", "lightmaps/park_lightmap_hd.webp"))
    precache = [p for p in precache if not is_park_test_hd(p)]
    js = SW_TEMPLATE
    for key, val in (("__ENABLED__", active), ("__CACHE__", cache), ("__PREFIX__", GT_PREFIX), ("__HUBS__", hubs), ("__GAMES__", game_paths), ("__PRECACHE__", precache)):
        js = js.replace(key, json.dumps(val))
    open(os.path.join(ROOT, "sw.js"), "w").write(js)
def fmt(d):
    return datetime.date.fromisoformat(d).strftime("%a, %b %-d, %Y")
def main():
    data = json.load(open(os.path.join(ROOT, "site.json")))
    btns = "".join(f'<a class="kid" style="background:{c}" href="{k}/">{(e + " ") if e else ""}{n}</a>' for k, n, c, e in KIDS)
    open(os.path.join(ROOT, "index.html"), "w").write(page("Practice", f'<h1>Who\'s practicing? 📚</h1><div class="kids">{btns}</div>'))
    for k, n, c, e in KIDS:
        if k in MATURE:
            mature_index(k, n, c, data.get(k, [])); continue
        items = sorted(data.get(k, []), key=lambda x: x["date"], reverse=True)
        cards = game_testing_card(k, data.get("gameTesting"))
        for it in items:
            sc = SUBJ.get(it["subject"].lower(), "#888")
            pr = f'<a class="btn" href="{html.escape(it["html"])}">▶ Practice</a>' if it.get("html") else ""
            pdf = f'<a class="pdf" href="{html.escape(it["pdf"])}">🖨️ Printable (PDF)</a>' if it.get("pdf") else ""
            cards += (f'<div class="card" style="--c:{c}"><span class="tag" style="background:{sc}">{html.escape(it["subject"])}</span>'
                      f'<h2>{html.escape(it["title"])}</h2><p class="date">{fmt(it["date"])}</p>{pr}{pdf}</div>')
        if not items: cards = "<p>Nothing here yet!</p>"
        os.makedirs(os.path.join(ROOT, k), exist_ok=True)
        open(os.path.join(ROOT, k, "index.html"), "w").write(page(f"{n}'s practice", f'<a class="home" href="../">← Home</a><h1>{e} {n}\'s practice</h1>{stars_widget(k, n)}{cards}{learn_js(n)}{gt_sw_register_js()}'))
    write_sw(data.get("gameTesting"))
    print("built")
main()
