/* Boring Hub central bug-report client.
   Sends every game's Report Bug submission to the central inbox, keeps localStorage
   'boringHub_bugReports' as the on-device fallback, queues unsent reports when offline,
   and flushes the queue automatically when back online. */
(function () {
  if (window.BoringHubFeedback) return;
  var ENDPOINT = "https://feedback.boring-hub.workers.dev/api/bug-report";
  var QUEUE_KEY = "boringHub_bugReportQueue";
  var MAX_QUEUE = 100;
  var flushing = false;

  function readQueue() {
    try { var q = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); return Array.isArray(q) ? q : []; } catch (e) { return []; }
  }
  function writeQueue(q) {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE))); } catch (e) {}
  }
  function enqueue(p) {
    var q = readQueue();
    if (!q.some(function (x) { return x && x._qid === p._qid; })) q.push(p);
    writeQueue(q);
  }

  // Where was this opened from? Kids' study sites live under /study-uwgf6wk3/ (owen/, eli/, kathryn/).
  function detectOrigin() {
    var kid = null, kids = false;
    var path = String(location.pathname || "");
    var ref = String(document.referrer || "");
    if (/\/study-uwgf6wk3(\/|$)/.test(path)) kids = true;
    var store = [];
    try { store.push(sessionStorage.getItem("kidsGameBack")); } catch (e) {}
    try { store.push(sessionStorage.getItem("kidsBackPage")); } catch (e) {}
    for (var i = 0; i < store.length && !kid; i++) {
      var s = String(store[i] || "");
      var m = s.match(/(?:^|\/)(owen|eli|kathryn)(?:\/|$)/);
      if (m) kid = m[1];
    }
    var rm = ref.match(/\/(owen|eli|kathryn)\/(?:index\.html)?(?:[?#].*)?$/);
    if (!kid && rm) kid = rm[1];
    if (/\/study-uwgf6wk3\//.test(ref)) kids = true;
    if (kid) kids = true;
    return { source: kids ? "kids-site" : "boring-hub", kid: kids ? kid : null };
  }

  function deviceInfo() {
    var ua = navigator.userAgent || "";
    var touch = (navigator.maxTouchPoints || 0) > 0;
    var kind = /Mobi|Android|iPhone/i.test(ua) ? "phone" : (/iPad|Tablet/i.test(ua) || (touch && /Macintosh/.test(ua)) ? "tablet" : "desktop");
    return kind + " " + window.innerWidth + "x" + window.innerHeight + " dpr" + (window.devicePixelRatio || 1) + (touch ? " touch" : "");
  }

  function normalize(raw) {
    raw = raw || {};
    var msg = raw.message || raw.note || raw.text || "";
    var o = detectOrigin();
    var meta = {};
    var skip = { message: 1, note: 1, text: 1, gameId: 1, game: 1, target: 1, version: 1, category: 1, type: 1, source: 1, kid: 1, url: 1, userAgent: 1, device: 1, meta: 1, _qid: 1 };
    for (var k in raw) { if (Object.prototype.hasOwnProperty.call(raw, k) && !skip[k]) meta[k] = raw[k]; }
    if (raw.meta && typeof raw.meta === "object") { for (var m in raw.meta) meta[m] = raw.meta[m]; }
    if (raw.source) meta.localSource = raw.source;
    meta.page = location.pathname;
    if (document.referrer) meta.referrer = document.referrer;
    var p = {
      gameId: raw.gameId || raw.game || raw.target || (window.BoringHubHooks && window.BoringHubHooks.gameId) || "hub",
      version: raw.version != null ? String(raw.version) : ((window.BoringHubHooks && window.BoringHubHooks.version) || null),
      category: raw.category || raw.type || "bug",
      message: String(msg).slice(0, 2000),
      source: o.source,
      kid: o.kid,
      url: location.href,
      userAgent: navigator.userAgent,
      device: deviceInfo(),
      meta: meta
    };
    p._qid = raw._qid || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    return p;
  }

  function post(p) {
    var body = {};
    for (var k in p) { if (k !== "_qid") body[k] = p[k]; }
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
      mode: "cors",
      credentials: "omit"
    }).then(function (r) {
      if (r.ok) return r.json().catch(function () { return { ok: true }; });
      var err = new Error("HTTP " + r.status);
      err.status = r.status;
      throw err;
    });
  }

  function send(raw) {
    var p = normalize(raw);
    if (!p.message.trim()) return Promise.resolve(null);
    if (!window.fetch || navigator.onLine === false) { enqueue(p); return Promise.resolve({ queued: true }); }
    return post(p).then(function (res) {
      return res;
    }).catch(function (err) {
      // Network failure or server hiccup: keep it queued and retry later. Drop only if rejected as invalid (4xx except 408/429).
      if (!(err && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429)) enqueue(p);
      return { queued: true };
    });
  }

  function flush() {
    if (flushing || !window.fetch || navigator.onLine === false) return Promise.resolve();
    var q = readQueue();
    if (!q.length) return Promise.resolve();
    flushing = true;
    var remaining = [];
    var chain = Promise.resolve();
    q.forEach(function (p) {
      chain = chain.then(function () {
        return post(p).catch(function (err) {
          if (!(err && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429)) remaining.push(p);
        });
      });
    });
    return chain.then(function () {
      // merge with anything enqueued while flushing
      var now = readQueue();
      var ids = {};
      q.forEach(function (p) { ids[p._qid] = 1; });
      var added = now.filter(function (p) { return !ids[p._qid]; });
      writeQueue(remaining.concat(added));
      flushing = false;
    });
  }

  // Install endpoint on hooks (games read window.BoringHubHooks.bugReportEndpoint at submit time).
  try {
    var h = window.BoringHubHooks;
    if (!h || typeof h !== "object") { h = {}; window.BoringHubHooks = h; }
    h.bugReportEndpoint = ENDPOINT;
  } catch (e) {}

  window.BoringHubFeedback = {
    endpoint: ENDPOINT,
    send: send,
    flush: flush,
    detectOrigin: detectOrigin,
    queued: readQueue
  };

  window.addEventListener("online", function () { flush(); });
  window.addEventListener("load", function () { setTimeout(flush, 1500); });
  setInterval(function () { if (readQueue().length) flush(); }, 60000);
})();
