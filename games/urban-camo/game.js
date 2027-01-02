// Urban Camo v1.2.2 — gameplay, bots, UI, networking, WebGPU ULTRA+ tier
import { THREE, GLTFLoader, RGBELoader, MATS, MAT_BY_ID, TEX, BAKED_MAPS, loadTextures, upgradeTexturesHD, loadBakedMaps, makeTriplanarMaterial, applyPaint, triplanarColor, createPost, resizePost, renderPost, POSES, POSE_BY_ID, rigFromScene, applyPose, AudioMan, setRenderBackend, getRenderBackend, createWebGLVolumetricShafts, createWebGLAmbientLife } from "./render.js";
import { MAPS, buildMap } from "./maps.js";

const VERSION = "1.3.0";
const MP_BASE = "https://urban-camo-mp.boring-hub.workers.dev";
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const params = new URLSearchParams(location.search);
const FAST = params.get("fast") === "1";
const HIDE_MS = FAST ? 8000 : 45000;
const SEEK_MS = FAST ? 25000 : 150000;
const DASH_MS = FAST ? 6000 : 15000;

const MODES = [
  { id: "classic", name: "Classic", desc: "Seekers hunt hiders. Found hiders spectate." },
  { id: "infection", name: "Infection", desc: "Found hiders join the seekers!" },
  { id: "buddy", name: "Buddy Hide", desc: "Hiders in pairs — both must survive for the pair bonus." },
  { id: "dare", name: "Dare Zone", desc: "Hide close to the seeker spawn for bonus points, then dash to the exit." },
];
const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));

// ---------------- settings ----------------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const isMobile = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
if (isMobile) document.body.classList.add("touch");
let webgpuSupported = false;
let webgpuSoftware = false;
let gpuMod = null;
// v1.2.1: new storage key. v1.2.0 saved "ULTRA+" automatically for desktop players, and ULTRA+ can render
// a black screen on some real GPUs, so a saved v1.2.0 value is only carried over when it is STD or ULTRA.
const GFX_KEY = "urbanCamo_gfx_v121";
const ULTRAPLUS_FAIL_KEY = "urbanCamo_ultraplus_black_v121";
let gfx = store.get(GFX_KEY, null);
if (gfx == null) {
  const legacy = store.get("urbanCamo_gfx", "");
  gfx = legacy === "STD" || legacy === "ULTRA" ? legacy : "";
}
if (gfx !== "STD" && gfx !== "ULTRA" && gfx !== "ULTRA+") gfx = "";
const desktopDefaultGfx = () => (!isMobile && window.innerWidth >= 900) ? "ULTRA" : "STD";
let zoom = store.get("urbanCamo_zoom", 1);

const DEFAULT_KEYS = { forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", sample: "KeyE", dropper: "KeyQ", pose: "KeyR", lock: "KeyF", scan: "KeyE", pulse: "KeyT", view: "KeyV", jump: "Space", zoomin: "Equal", zoomout: "Minus" };
const KEY_LABELS = { forward: "Move forward", back: "Move back", left: "Strafe left", right: "Strafe right", sample: "Sample surface (hider)", dropper: "Eyedropper color (hider)", pose: "Pose wheel (hider)", lock: "Lock / unlock pose (hider)", scan: "Scan (seeker)", pulse: "Pulse ping (seeker)", view: "Toggle first / third person", jump: "Hop", zoomin: "Zoom in", zoomout: "Zoom out" };
let keys = { ...DEFAULT_KEYS, ...store.get("urbanCamo_keys", {}) };
const keyName = (code) => code.replace(/^Key/, "").replace(/^Digit/, "").replace("Space", "Space").replace("Equal", "+").replace("Minus", "−");

const settings = {
  mode: store.get("urbanCamo_mode", "classic"),
  map: store.get("urbanCamo_map", "alley"),
  role: store.get("urbanCamo_role", "random"),
  diff: store.get("urbanCamo_diff", "normal"),
  name: store.get("urbanCamo_name", "Player"),
};

const audio = new AudioMan();

// ---------------- renderer / scene (WebGL + WebGPU ULTRA+ tier) ----------------
let canvas = $("gameCanvas");
let renderer = null;
let activeBackend = null; // "webgpu" | "webgl"
let hdrTex = null;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xa66c46, 0.014);
const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 300);
let post = null;
let webgpuPost = null;
let ambientLife = null;
let volumetricShafts = null;
let dynResScale = 1.0;
// v1.2.2 ULTRA+ pipeline state: "full" (all enabled post effects), "reduced" (some effects off), "plain" (no post)
const GPUDEBUG = params.get("gpudebug") === "1";
const ultraPlusFx = { mrt: true, ao: true, ssr: true, bloom: true, grade: true, fxaa: true };
let ultraPlusStage = "full";
let ultraPlusPlain = false; // plain WebGPU render, no post-processing
let gpuAdapterInfo = null;
let gfxBusy = false;
let sun = null, hemi = null;

function bindCanvasListeners(el) {
  el.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && e.clientX < window.innerWidth * 0.4) return; dragging = true; lastPX = e.clientX; lastPY = e.clientY; audio.ensure(); });
  el.addEventListener("wheel", (e) => { setZoom(zoom * (e.deltaY > 0 ? 1.08 : 0.92)); e.preventDefault(); }, { passive: false });
}

function replaceCanvas() {
  const old = $("gameCanvas");
  const fresh = document.createElement("canvas");
  fresh.id = "gameCanvas";
  old.replaceWith(fresh);
  canvas = fresh;
  bindCanvasListeners(canvas);
  return canvas;
}

async function detectWebGPU() {
  try {
    if (typeof navigator === "undefined" || !navigator.gpu) return false;
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return false;
    try {
      const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : null);
      gpuAdapterInfo = info ? { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description, fallback: !!adapter.isFallbackAdapter } : { fallback: !!adapter.isFallbackAdapter };
      gpuAdapterInfo.features = [...adapter.features].join(", ");
      gpuAdapterInfo.maxColorAttachmentBytesPerSample = adapter.limits && adapter.limits.maxColorAttachmentBytesPerSample;
    } catch (_) {}
    const forceWgpu = new URLSearchParams(location.search).get("forceWebGPU") === "1";
    webgpuSoftware = !!(adapter.isFallbackAdapter || (adapter.info && /swiftshader|llvmpipe|software/i.test((adapter.info.architecture || "") + " " + (adapter.info.description || ""))));
    // Reject software/fallback WebGPU adapters automatically so browsers without hardware WebGPU stay fast on WebGL
    if (webgpuSoftware && !forceWgpu) {
      console.info("Software WebGPU adapter detected; falling back to WebGL.");
      return false;
    }
    gpuMod = await import("./webgpu.js");
    return true;
  } catch (e) {
    console.warn("WebGPU unavailable, falling back to WebGL:", e && e.message);
    gpuMod = null;
    return false;
  }
}

function updateEnvForRenderer() {
  if (!hdrTex || !renderer) return;
  try {
    if (activeBackend === "webgpu" && gpuMod) {
      const skyTex = gpuMod.createGoldenHourSkyTexture(G.mapId || "alley");
      const pmrem = new gpuMod.THREE_GPU.PMREMGenerator(renderer);
      scene.environment = pmrem.fromEquirectangular(skyTex).texture;
      pmrem.dispose();
      scene.background = skyTex;
      scene.backgroundBlurriness = 0.02;
    } else {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromEquirectangular(hdrTex).texture;
      scene.background = hdrTex;
      scene.backgroundBlurriness = 0.02;
      pmrem.dispose();
    }
  } catch (e) {
    scene.background = hdrTex;
  }
}

function disposeWebGPUExtras() {
  if (webgpuPost) { try { webgpuPost.dispose(); } catch (_) {} webgpuPost = null; }
  if (ambientLife) { try { ambientLife.dispose(); } catch (_) {} ambientLife = null; }
  if (volumetricShafts) { try { volumetricShafts.dispose(); } catch (_) {} volumetricShafts = null; }
}

function attachWebGPUExtras(mapId) {
  disposeWebGPUExtras();
  if (activeBackend === "webgpu" && gpuMod && renderer) {
    if (ultraPlusPlain) webgpuPost = null;
    else {
      try { webgpuPost = gpuMod.createWebGPUPost(renderer, scene, camera, { effects: ultraPlusFx }); }
      catch (e) {
        console.warn("WebGPU PostProcessing setup failed, using plain WebGPU:", e);
        gpuErrors.push("post setup: " + (e && e.message));
        webgpuPost = null;
        ultraPlusPlain = true;
        ultraPlusStage = "plain";
      }
    }
    try { volumetricShafts = gpuMod.createVolumetricShafts(scene, mapId); } catch (_) { volumetricShafts = null; }
    try { ambientLife = gpuMod.createAmbientLife(scene, mapId); } catch (_) { ambientLife = null; }
  } else if (gfx === "ULTRA") {
    try { volumetricShafts = createWebGLVolumetricShafts(scene, mapId); } catch (_) { volumetricShafts = null; }
    try { ambientLife = createWebGLAmbientLife(scene, mapId); } catch (_) { ambientLife = null; }
  }
}

async function initRendererForBackend(wantWebGPU) {
  const targetBackend = wantWebGPU && webgpuSupported && gpuMod ? "webgpu" : "webgl";
  if (renderer && activeBackend === targetBackend) return;

  disposeWebGPUExtras();
  if (post) {
    try { post.sceneRT.dispose(); post.bloomRT1.dispose(); post.bloomRT2.dispose(); } catch (_) {}
    post = null;
  }
  if (renderer) {
    try { renderer.dispose(); } catch (_) {}
    renderer = null;
    replaceCanvas();
  }

  if (targetBackend === "webgpu") {
    try {
      renderer = await gpuMod.createWebGPURenderer(canvas, {
        onDeviceLost: () => {
          console.warn("WebGPU device lost; falling back to WebGL ULTRA.");
          fallbackFromUltraPlus("device lost");
        }
      });
      activeBackend = "webgpu";
      setRenderBackend("webgpu", gpuMod);
    } catch (e) {
      console.warn("WebGPURenderer init failed, falling back to WebGL:", e);
      webgpuSupported = false;
      gfx = window.innerWidth >= 900 && !isMobile ? "ULTRA" : "STD";
      replaceCanvas();
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      activeBackend = "webgl";
      setRenderBackend("webgl", null);
    }
  } else {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    activeBackend = "webgl";
    setRenderBackend("webgl", null);
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  updateEnvForRenderer();
}

async function applyGfx() {
  if (gfxBusy) return;
  gfxBusy = true;
  try {
    if (gfx === "ULTRA+" && !webgpuSupported) gfx = desktopDefaultGfx();
    const wantWebGPU = gfx === "ULTRA+";
    const prevBackend = activeBackend;
    await initRendererForBackend(wantWebGPU);
    const backendChanged = prevBackend && prevBackend !== activeBackend;

    const ultraPlus = activeBackend === "webgpu" && gfx === "ULTRA+";
    const ultra = gfx === "ULTRA";
    dynResScale = 1.0;
    const baseDpr = ultraPlus ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, ultra ? 1.75 : 1.25);
    renderer.setPixelRatio(baseDpr);
    renderer.setSize(window.innerWidth, window.innerHeight);

    if (sun) {
      const s = ultraPlus ? (webgpuSoftware ? 2048 : 4096) : ultra ? 2048 : 1024;
      sun.shadow.mapSize.set(s, s);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      sun.shadow.radius = ultraPlus ? 3.5 : 2.0;
    }

    let hdJustLoaded = false;
    if ((ultra || ultraPlus) && !hdPackLoaded && assetsReady) {
      toast("Loading HD art pack & 2K baked lighting…");
      hdJustLoaded = await ensureHDPack();
    }
    if ((backendChanged || hdJustLoaded) && assetsReady && G.mapId) {
      // Rebuild map & rigs so all triplanar materials match the new backend
      const savedPlayers = G.players.slice();
      loadMap(G.mapId);
      for (const p of savedPlayers) {
        p.rig = null;
        ensureRig(p);
      }
    } else if (ultraPlus && assetsReady) {
      if (!webgpuPost) attachWebGPUExtras(G.mapId || "alley");
    } else {
      if (ultra) {
        if (!post) { try { post = createPost(renderer); } catch (e) { post = null; } }
        if (assetsReady && !ambientLife) attachWebGPUExtras(G.mapId || "alley");
      } else {
        disposeWebGPUExtras();
      }
      resizePost(post, gfx);
    }

    if (G.mapId) setLighting(G.mapId);
    document.querySelectorAll("#gfxLabel, .gfxName").forEach((e) => (e.textContent = gfx));
    store.set(GFX_KEY, gfx);
    if (activeBackend === "webgpu" && gfx === "ULTRA+") armUltraPlusWatchdog();
    else ultraPlusWatch.active = false;
  } finally {
    gfxBusy = false;
  }
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(window.innerWidth, window.innerHeight);
  if (activeBackend === "webgl") resizePost(post, gfx);
}
window.addEventListener("resize", resize);

// ---------------- ULTRA+ black-frame watchdog (v1.2.1) ----------------
const ultraPlusWatch = { active: false, startedAt: 0, frames: 0, samples: [], done: false, fallbackBusy: false };
const gpuErrors = [];
let gpuHooksRenderer = null;

function hookGpuErrors(r) {
  if (!r || gpuHooksRenderer === r) return;
  gpuHooksRenderer = r;
  const prevErr = r.onError;
  r.onError = (info) => {
    const msg = (info && (info.message || info.type)) || "GPU error";
    gpuErrors.push(String(msg).slice(0, 300));
    if (typeof prevErr === "function") { try { prevErr.call(r, info); } catch (_) {} }
    if (activeBackend === "webgpu" && gfx === "ULTRA+") onUltraPlusGpuError("WebGPU error: " + msg);
  };
  try {
    const dev = r.backend && r.backend.device;
    if (dev && dev.addEventListener) dev.addEventListener("uncapturederror", (ev) => {
      const msg = (ev.error && ev.error.message) || "uncaptured GPU error";
      gpuErrors.push(String(msg).slice(0, 300));
      if (activeBackend === "webgpu" && gfx === "ULTRA+") onUltraPlusGpuError("WebGPU uncaptured error: " + msg);
    });
  } catch (_) {}
}

function armUltraPlusWatchdog() {
  ultraPlusWatch.active = true;
  ultraPlusWatch.startedAt = performance.now();
  ultraPlusWatch.frames = 0;
  ultraPlusWatch.samples = [];
  ultraPlusWatch.done = false;
  hookGpuErrors(renderer);
}

// Reads a small grid of the just-presented canvas. Must run inside the animation frame, right after rendering
// (outside the frame the drawing buffer may already be cleared).
function sampleCanvasBrightness() {
  try {
    const c2 = sampleCanvasBrightness.c || (sampleCanvasBrightness.c = document.createElement("canvas"));
    c2.width = 48; c2.height = 30;
    const g2 = c2.getContext("2d", { willReadFrequently: true });
    g2.clearRect(0, 0, 48, 30);
    g2.drawImage(canvas, 0, 0, 48, 30);
    const d = g2.getImageData(0, 0, 48, 30).data;
    let sum = 0, maxL = 0, visible = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) * (d[i + 3] / 255);
      sum += l; if (l > maxL) maxL = l; if (l > 6) visible++;
    }
    return { avg: sum / n, max: maxL, visibleFrac: visible / n };
  } catch (e) {
    return null; // unreadable canvas: don't judge
  }
}

function ultraPlusWatchdogAfterRender() {
  const w = ultraPlusWatch;
  if (!w.active || w.done || w.fallbackBusy) return;
  if (activeBackend !== "webgpu" || gfx !== "ULTRA+") { w.active = false; return; }
  w.frames++;
  const elapsed = performance.now() - w.startedAt;
  if (elapsed < 1500 || w.frames < 3) return;
  const s = sampleCanvasBrightness();
  if (!s) { w.done = true; return; }
  w.samples.push(s);
  if (w.samples.length < 3) return;
  w.done = true;
  const allBlack = w.samples.every((x) => x.max <= 6 || x.visibleFrac < 0.01);
  if (allBlack) degradeUltraPlus("black frame");
}

// v1.2.2: graceful degradation. full post -> reduced post (AO/SSR/Bloom off) -> plain WebGPU -> WebGL ULTRA.
function currentStageName() {
  if (ultraPlusPlain || !webgpuPost) return "plain";
  return Object.values(ultraPlusFx).every(Boolean) ? "full" : "reduced";
}

function rebuildUltraPlusPost() {
  if (webgpuPost) { try { webgpuPost.dispose(); } catch (_) {} webgpuPost = null; }
  if (activeBackend !== "webgpu" || !gpuMod || ultraPlusPlain) return;
  try { webgpuPost = gpuMod.createWebGPUPost(renderer, scene, camera, { effects: ultraPlusFx }); }
  catch (e) {
    gpuErrors.push("post setup: " + (e && e.message));
    webgpuPost = null;
    ultraPlusPlain = true;
  }
  ultraPlusStage = currentStageName();
  if (activeBackend === "webgpu" && gfx === "ULTRA+") armUltraPlusWatchdog();
  updateGpuDebug();
}

function onUltraPlusGpuError(reason) {
  if (GPUDEBUG) { updateGpuDebug(); return; } // debug mode: keep rendering so the failing pass can be inspected
  degradeUltraPlus(reason);
}

function degradeUltraPlus(reason) {
  if (activeBackend !== "webgpu" || ultraPlusWatch.fallbackBusy) return;
  if (GPUDEBUG) { gpuErrors.push("(debug, no auto-fallback) " + reason); updateGpuDebug(); return; }
  const stage = currentStageName();
  if (stage === "full") {
    console.warn("ULTRA+ full post failed (" + reason + "); trying reduced post (AO/SSR/Bloom off).");
    ultraPlusFx.ao = false; ultraPlusFx.ssr = false; ultraPlusFx.bloom = false;
    rebuildUltraPlusPost();
    toast("ULTRA+ effects reduced for this device");
    return;
  }
  if (stage === "reduced") {
    console.warn("ULTRA+ reduced post failed (" + reason + "); trying plain WebGPU.");
    ultraPlusPlain = true;
    rebuildUltraPlusPost();
    toast("ULTRA+ post-processing off for this device");
    return;
  }
  fallbackFromUltraPlus(reason);
}

async function fallbackFromUltraPlus(reason) {
  const w = ultraPlusWatch;
  if (w.fallbackBusy || activeBackend !== "webgpu") return;
  w.fallbackBusy = true;
  w.active = false;
  try {
    console.warn("ULTRA+ watchdog fallback (" + reason + "); switching to WebGL ULTRA.");
    store.set(ULTRAPLUS_FAIL_KEY, { reason: String(reason).slice(0, 200), at: Date.now(), version: VERSION });
    gfx = desktopDefaultGfx();
    ultraPlusJustFailed = gfx === "ULTRA";
    await applyGfx();
    if (typeof toast === "function") {
      toast("ULTRA+ isn't supported on this device yet — switched to ULTRA");
      const box = $("toasts");
      const el = box && box.lastElementChild;
      if (el) setTimeout(() => el.remove(), 6000);
    }
  } finally {
    w.fallbackBusy = false;
  }
}

// ---------------- ULTRA+ diagnostics overlay (?gpudebug=1) ----------------
let gpuDebugEl = null;
let gpuDebugFps = { n: 0, t: performance.now(), fps: 0 };

function gpuDebugLog(msg) {
  if (!GPUDEBUG) return;
  gpuErrors.push(String(msg).slice(0, 300));
  if (gpuErrors.length > 40) gpuErrors.shift();
}

if (GPUDEBUG) {
  window.addEventListener("error", (e) => gpuDebugLog("window error: " + (e.message || e.error)));
  window.addEventListener("unhandledrejection", (e) => gpuDebugLog("unhandled rejection: " + (e.reason && e.reason.message || e.reason)));
  const oe = console.error.bind(console);
  console.error = (...a) => { gpuDebugLog("console.error: " + a.map((x) => (x && x.message) || String(x)).join(" ")); oe(...a); };
}

function buildGpuDebug() {
  if (!GPUDEBUG || gpuDebugEl) return;
  const el = document.createElement("div");
  el.id = "gpuDebug";
  el.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:9999;max-width:min(460px,94vw);max-height:70vh;overflow:auto;background:rgba(8,10,16,.88);color:#e8f0ff;font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;padding:8px 10px;border:1px solid #4a5a80;border-radius:10px;pointer-events:auto";
  el.innerHTML = '<div style="font-weight:700;margin-bottom:4px">ULTRA+ GPU diagnostics (v' + VERSION + ')</div><pre id="gpuDebugInfo" style="margin:0 0 6px;white-space:pre-wrap"></pre><div id="gpuDebugBtns" style="display:flex;flex-wrap:wrap;gap:4px"></div>';
  document.body.appendChild(el);
  gpuDebugEl = el;
  const btns = el.querySelector("#gpuDebugBtns");
  const mk = (label, fn) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.style.cssText = "min-height:44px;min-width:44px;padding:4px 8px;border-radius:8px;border:1px solid #6a7aa0;background:#1c2540;color:#fff;font:inherit";
    b.onclick = fn;
    btns.appendChild(b);
    return b;
  };
  for (const k of ["mrt", "ao", "ssr", "bloom", "grade", "fxaa"]) {
    const b = mk(k, () => {
      ultraPlusFx[k] = !ultraPlusFx[k];
      if (k === "mrt" && !ultraPlusFx.mrt) { ultraPlusFx.ao = false; ultraPlusFx.ssr = false; }
      ultraPlusPlain = false;
      if (gfx !== "ULTRA+") { gfx = "ULTRA+"; }
      applyGfx().then(() => { rebuildUltraPlusPost(); updateGpuDebug(); });
    });
    b.dataset.fx = k;
  }
  mk("post OFF (plain WebGPU)", () => { ultraPlusPlain = !ultraPlusPlain; rebuildUltraPlusPost(); updateGpuDebug(); }).dataset.fx = "plain";
  mk("all effects ON", () => { for (const k in ultraPlusFx) ultraPlusFx[k] = true; ultraPlusPlain = false; rebuildUltraPlusPost(); updateGpuDebug(); });
  mk("use ULTRA+", () => { gfx = "ULTRA+"; applyGfx().then(updateGpuDebug); });
  mk("use ULTRA (WebGL)", () => { gfx = "ULTRA"; applyGfx().then(updateGpuDebug); });
  mk("clear errors", () => { gpuErrors.length = 0; updateGpuDebug(); });
}

function updateGpuDebug() {
  if (!GPUDEBUG) return;
  buildGpuDebug();
  if (!gpuDebugEl) return;
  const r = renderer;
  const backend = activeBackend === "webgpu" ? (r && r.backend && r.backend.isWebGPUBackend ? "WebGPU" : "WebGPURenderer (WebGL2 backend)") : "WebGLRenderer";
  const ai = gpuAdapterInfo || {};
  let canvasInfo = "";
  try { canvasInfo = canvas.width + "x" + canvas.height + " dpr=" + (r && r.getPixelRatio ? r.getPixelRatio().toFixed(2) : "?"); } catch (_) {}
  const lines = [
    "backend: " + backend + "   quality: " + gfx,
    "ULTRA+ pipeline: " + (activeBackend === "webgpu" ? (ultraPlusPlain || !webgpuPost ? "plain (no post)" : currentStageName()) : "n/a"),
    "adapter: " + [ai.vendor, ai.architecture, ai.device, ai.description].filter(Boolean).join(" / ") + (ai.fallback ? " (fallback adapter)" : ""),
    "maxColorAttachmentBytesPerSample: " + (ai.maxColorAttachmentBytesPerSample ?? "?") + "   software adapter: " + webgpuSoftware,
    "canvas: " + canvasInfo + "   FPS: " + gpuDebugFps.fps,
    "effects: " + Object.entries(ultraPlusFx).map(([k, v]) => k + "=" + (v ? "on" : "off")).join("  "),
    "remembered ULTRA+ failure: " + (store.get(ULTRAPLUS_FAIL_KEY, null) ? JSON.stringify(store.get(ULTRAPLUS_FAIL_KEY, null)) : "none"),
    "GPU errors (" + gpuErrors.length + "):" + (gpuErrors.length ? "\n  " + gpuErrors.slice(-12).join("\n  ") : " none"),
  ];
  gpuDebugEl.querySelector("#gpuDebugInfo").textContent = lines.join("\n");
  gpuDebugEl.querySelectorAll("button[data-fx]").forEach((b) => {
    const k = b.dataset.fx;
    const on = k === "plain" ? ultraPlusPlain : ultraPlusFx[k];
    b.style.background = on ? (k === "plain" ? "#7a4a1c" : "#1f5a34") : "#1c2540";
  });
}

function gpuDebugTick() {
  if (!GPUDEBUG) return;
  gpuDebugFps.n++;
  const now = performance.now();
  if (now - gpuDebugFps.t > 1000) {
    gpuDebugFps.fps = Math.round(gpuDebugFps.n * 1000 / (now - gpuDebugFps.t));
    gpuDebugFps.n = 0; gpuDebugFps.t = now;
    updateGpuDebug();
  }
}

// ---------------- assets ----------------
const models = {};
let assetsReady = false;
let hdPackLoaded = false;
let hdPackLoading = null;

const HD_MODEL_NAMES = [
  "ph_potted_plant_01", "ph_potted_plant_02", "ph_potted_plant_04",
  "ph_metal_trash_can", "ph_utility_box_01",
  "ph_utility_box_02", "ph_water_manhole_cover", "ph_barrel_01",
  "ph_cardboard_box_01", "ph_security_light", "ph_security_camera_01",
];

async function ensureHDPack(onProgress) {
  if (hdPackLoaded) return false;
  if (hdPackLoading) return hdPackLoading;
  hdPackLoading = (async () => {
    const gl = new GLTFLoader();
    let done = 0;
    const totalSteps = HD_MODEL_NAMES.length + 2;
    const bump = (msg) => { done++; onProgress && onProgress(done / totalSteps, msg); };
    // 1. Upgrade PBR textures to 2K + 2K Cycles baked lightmaps
    await Promise.all([
      upgradeTexturesHD(),
      loadBakedMaps("HD"),
    ]);
    bump("Loaded 2K PBR & baked lighting");
    // 2. Load 14 photo-scanned Poly Haven CC0 models
    await Promise.all(HD_MODEL_NAMES.map((nm) => new Promise((res) => {
      gl.load(`./assets/models_hd/${nm}.glb`, (g) => { models[nm] = g.scene; bump("Loading HD alley props"); res(); }, undefined, () => { bump(); res(); });
    })));
    hdPackLoaded = true;
    bump("HD art pack ready");
    return true;
  })();
  return hdPackLoading;
}

async function loadAll() {
  const setLoad = (p, t) => { $("loadBar").style.width = Math.round(p * 100) + "%"; if (t) $("loadText").textContent = t; };
  setLoad(0.03, "Checking graphics engine");
  webgpuSupported = await detectWebGPU();
  // v1.2.1+: never auto-select ULTRA+ (it stays available in the quality toggle).
  if (!gfx || (gfx === "ULTRA+" && !webgpuSupported)) gfx = desktopDefaultGfx();
  if (gfx === "ULTRA+" && store.get(ULTRAPLUS_FAIL_KEY, null) && !GPUDEBUG) gfx = desktopDefaultGfx();
  if (GPUDEBUG && params.get("gfx") === "ULTRA+") gfx = "ULTRA+";
  await initRendererForBackend(gfx === "ULTRA+");

  const wantHD = gfx === "ULTRA" || gfx === "ULTRA+";
  setLoad(0.06, wantHD ? "Loading 2K PBR textures" : "Loading mobile textures");
  await Promise.all([
    loadTextures((p) => setLoad(0.06 + p * 0.28), wantHD ? "HD" : "STD"),
    loadBakedMaps(wantHD ? "HD" : "STD"),
  ]);
  setLoad(0.36, "Loading golden-hour sky");
  hdrTex = await new Promise((res, rej) => new RGBELoader().load("./assets/hdri/venice_sunset.hdr", res, undefined, rej));
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  updateEnvForRenderer();

  setLoad(0.45, "Loading core 3D models & baked alley");
  const gl = new GLTFLoader();
  const coreNames = ["hider", "seeker", "vending_machine", "lantern", "plant_pot", "pipes", "crate", "ac_unit", "barrel", "stall", "bench", "washer", "trash_bin", "water_tank"];
  const bakedHeroNames = ["alley_static_baked", "vending_machine_hd", "lantern_hd", "pipes_hd"];
  let n = 0;
  const totalCore = coreNames.length + bakedHeroNames.length;
  await Promise.all([
    ...coreNames.map((nm) => new Promise((res, rej) => gl.load(`./assets/models/${nm}.glb`, (g) => { models[nm] = g.scene; n++; setLoad(0.45 + (n / totalCore) * 0.25); res(); }, undefined, rej))),
    ...bakedHeroNames.map((nm) => new Promise((res) => gl.load(`./assets/models_hd/${nm}.glb`, (g) => { models[nm] = g.scene; n++; setLoad(0.45 + (n / totalCore) * 0.25); res(); }, undefined, () => { n++; res(); }))),
  ]);

  if (wantHD) {
    setLoad(0.72, "Loading photo-scanned HD alley props");
    await ensureHDPack((p, msg) => setLoad(0.72 + p * 0.24, msg));
  }
  sun = new THREE.DirectionalLight(0xffb46b, 3.8);
  sun.position.set(9, 5.8, 24);
  sun.castShadow = true;
  sun.shadow.camera.left = -24; sun.shadow.camera.right = 24; sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 80;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025;
  sun.target.position.set(0, 0, 0);
  scene.add(sun); scene.add(sun.target);
  hemi = new THREE.HemisphereLight(0xffb878, 0x263858, 0.62); scene.add(hemi);
  await applyGfx();
  resize();
  assetsReady = true;
  setLoad(1, "Ready");
  setTimeout(() => $("loadScreen").classList.add("hidden"), 250);
}

// ---------------- game state ----------------
const G = {
  screen: "menu", // menu | lobby | overview | play | reveal | results
  online: false,
  mode: "classic",
  mapId: "alley",
  round: 1,
  phase: "lobby", // hide | seek | dash | reveal | results
  phaseEnd: 0,
  map: null,
  players: [],
  me: null,
  scores: {},
  roundLog: [],
  pulses: 2,
  scanReadyAt: 0,
  firstPerson: false,
  spectateIdx: 0,
  revealT: 0,
  results: null,
  botAuthority: true,
};

function paintWhite() { return { mat: "white", rough: 0.42, metal: 0 }; }

function makePlayer(id, name, opts = {}) {
  return {
    id, name, bot: !!opts.bot, role: "hider", team: null, buddy: null,
    pos: new THREE.Vector3(), ry: 0, pose: "stand", locked: false, moving: false,
    paint: { upper: paintWhite(), lower: paintWhite() },
    found: false, foundAt: 0, escaped: false, score: 0, alive: true, connected: true,
    rig: null, kind: null, vy: 0, onGround: true,
    ai: {}, shimmer: 0, stepT: 0, pulses: 2, scanCd: 0, finds: 0, survivedMs: 0, dareScore: 0,
    netBuf: [], isMe: false, outline: null,
  };
}

function clearMap() {
  if (G.map) { G.map.builder.dispose(); G.map = null; }
  for (const p of G.players) if (p.rig) scene.remove(p.rig.root);
}

function setLighting(mapId) {
  if (mapId === "alley") {
    const up = activeBackend === "webgpu";
    sun.color.set(up ? 0xffa652 : 0xffa24c); sun.intensity = up ? 3.1 : 2.75; sun.position.set(9.0, 5.8, 24.0);
    if (hemi) { hemi.color.set(0xffb470); hemi.groundColor.set(0x1b2640); hemi.intensity = up ? 0.28 : 0.30; }
    scene.environmentIntensity = 0.58;
    scene.fog.color.set(0x9a5f3e); scene.fog.density = up ? 0.012 : 0.011;
    if (renderer) renderer.toneMappingExposure = up ? 1.02 : 1.00;
  } else if (mapId === "market") {
    sun.color.set(0x8fa4ff); sun.intensity = 0.75; sun.position.set(-10, 18, -10);
    if (hemi) { hemi.color.set(0x8fa8ff); hemi.groundColor.set(0x1f182c); hemi.intensity = 0.55; }
    scene.fog.color.set(0x2a2438); scene.fog.density = 0.016; renderer.toneMappingExposure = 1.15;
  } else {
    sun.color.set(0xc8d4ff); sun.intensity = 1.15; sun.position.set(8, 20, 6);
    if (hemi) { hemi.color.set(0xd0dcff); hemi.groundColor.set(0x2d3244); hemi.intensity = 0.65; }
    scene.fog.color.set(0x3a3f55); scene.fog.density = 0.012; renderer.toneMappingExposure = 1.1;
  }
}

function loadMap(mapId) {
  clearMap();
  G.mapId = mapId;
  G.map = buildMap(mapId, scene, models);
  setLighting(mapId);
  if (activeBackend === "webgpu") updateEnvForRenderer();
  attachWebGPUExtras(mapId);
}

// ---------------- character visuals ----------------
function ensureRig(p) {
  const kind = p.role === "seeker" ? "seeker" : "hider";
  if (p.rig && p.kind === kind) return;
  if (p.rig) scene.remove(p.rig.root);
  const rig = rigFromScene(models[kind].clone(true), kind);
  rig.root.traverse((o) => { if (o.isMesh) o.userData.player = p; });
  scene.add(rig.root);
  p.rig = rig; p.kind = kind;
  p.appliedPaint = null;
  if (kind === "hider") applyPlayerPaint(p, true);
}
function applyPlayerPaint(p, force) {
  if (!p.rig || p.kind !== "hider") return;
  const key = JSON.stringify(p.paint);
  if (!force && p.appliedPaint === key) return;
  p.appliedPaint = key;
  for (const m of p.rig.parts) {
    if (m.userData.keepMat) continue;
    const region = m.userData.region === "lower" ? "lower" : "upper";
    applyPaint(m.material, p.paint[region]);
  }
}
function setShimmer(p, v, t) {
  if (!p.rig || p.kind !== "hider") return;
  for (const m of p.rig.parts) { const u = m.material.userData.ucUniforms; if (u) { u.uUcShimmer.value = v; u.uUcTime.value = t; } }
}
function setReveal(p, v) {
  if (!p.rig) return;
  p.rig.parts.forEach((m) => { const u = m.material.userData && m.material.userData.ucUniforms; if (u) u.uUcReveal.value = v; });
}

// ---------------- physics ----------------
function floorHeight(x, z, curY) {
  let best = -100;
  for (const f of G.map.floors) {
    if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
    let y = f.y;
    if (f.ramp) { const t = clamp((z - f.ramp.z0) / (f.ramp.z1 - f.ramp.z0), 0, 1); y = lerp(f.ramp.y0, f.ramp.y1, t); }
    if (y <= curY + 0.6 && y > best) best = y;
  }
  return best === -100 ? 0 : best;
}
const RADIUS = 0.3;
function moveWithCollision(p, dx, dz) {
  const tryMove = (nx, nz) => {
    for (const c of G.map.colliders) {
      if (p.pos.y + 1.6 < c.minY || p.pos.y + 0.35 > c.maxY) continue;
      if (nx + RADIUS > c.minX && nx - RADIUS < c.maxX && nz + RADIUS > c.minZ && nz - RADIUS < c.maxZ) return false;
    }
    const b = G.map.bounds;
    if (nx < b.minX || nx > b.maxX || nz < b.minZ || nz > b.maxZ) return false;
    return true;
  };
  if (tryMove(p.pos.x + dx, p.pos.z + dz)) { p.pos.x += dx; p.pos.z += dz; return; }
  if (tryMove(p.pos.x + dx, p.pos.z)) p.pos.x += dx;
  if (tryMove(p.pos.x, p.pos.z + dz)) p.pos.z += dz;
}
function lineOfSight(a, b) {
  // coarse ray vs colliders in XZ with height check
  const steps = Math.ceil(a.distanceTo(b) / 0.25);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t);
    for (const c of G.map.colliders) {
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && y > c.minY && y < c.maxY) return false;
    }
  }
  return true;
}

// ---------------- input ----------------
const input = { keys: {}, mx: 0, mz: 0, lookDX: 0, lookDY: 0, jump: false };
let camYaw = 0, camPitch = 0.22;
const pressed = new Set();
window.addEventListener("keydown", (e) => {
  if (rebinding) { finishRebind(e.code); e.preventDefault(); return; }
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  pressed.add(e.code);
  if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  handleAction(e.code);
});
window.addEventListener("keyup", (e) => pressed.delete(e.code));
let dragging = false, lastPX = 0, lastPY = 0;
bindCanvasListeners(canvas);
window.addEventListener("pointermove", (e) => { if (!dragging) return; camYaw -= (e.clientX - lastPX) * 0.005; camPitch = clamp(camPitch + (e.clientY - lastPY) * 0.004, -0.6, 1.1); lastPX = e.clientX; lastPY = e.clientY; });
window.addEventListener("pointerup", () => { dragging = false; });

function setZoom(z) { zoom = clamp(z, 0.55, 2.0); store.set("urbanCamo_zoom", zoom); }

// touch sticks
function setupStick(el, onMove) {
  let id = null, cx = 0, cy = 0;
  const knob = el.querySelector(".knob");
  el.addEventListener("pointerdown", (e) => { id = e.pointerId; const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; el.setPointerCapture(id); audio.ensure(); });
  el.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; const dx = clamp((e.clientX - cx) / 50, -1, 1), dy = clamp((e.clientY - cy) / 50, -1, 1); knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`; onMove(dx, dy); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ""; onMove(0, 0); };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}
setupStick($("stickMove"), (dx, dy) => { input.mx = dx; input.mz = dy; });
setupStick($("stickLook"), (dx, dy) => { input.lookDX = dx; input.lookDY = dy; });

function actionFor(code) {
  const me = G.me;
  const seeker = me && me.role === "seeker";
  const acts = [];
  for (const [a, c] of Object.entries(keys)) if (c === code) acts.push(a);
  if (acts.includes("sample") && acts.includes("scan")) return seeker ? "scan" : "sample";
  return acts[0];
}
function handleAction(code) {
  if (G.screen !== "play") return;
  const a = actionFor(code);
  if (!a) return;
  if (a === "sample") doSample(false);
  else if (a === "dropper") doSample(true);
  else if (a === "pose") togglePoseWheel();
  else if (a === "lock") toggleLock();
  else if (a === "scan") doScan();
  else if (a === "pulse") doPulse();
  else if (a === "view") toggleView();
  else if (a === "jump") input.jump = true;
  else if (a === "zoomin") setZoom(zoom * 0.9);
  else if (a === "zoomout") setZoom(zoom * 1.1);
}

// ---------------- paint sampler ----------------
const raycaster = new THREE.Raycaster();
let region = "all";
let swatches = [];
function aimRay() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = raycaster.intersectObjects(G.map.surfaces, false);
  const me = G.me;
  for (const h of hits) {
    if (h.object.userData.player === me && !G.firstPerson) continue;
    if (h.distance < 0.2) continue;
    return h;
  }
  return null;
}
function pushSwatch(s) {
  swatches = [s, ...swatches.filter((x) => JSON.stringify(x.paint) !== JSON.stringify(s.paint))].slice(0, 6);
  renderSwatches();
}
function renderSwatches() {
  const el = $("swatches");
  el.innerHTML = "";
  for (let i = 0; i < 6; i++) {
    const s = swatches[i];
    const b = document.createElement("button");
    b.className = "swatch" + (s ? "" : " empty") + (s && i === 0 ? " active" : "");
    if (s) {
      if (s.paint.mat === "solid") b.style.background = `rgb(${s.paint.color.join(",")})`;
      else { const def = MAT_BY_ID[s.paint.mat]; if (def) { b.style.backgroundImage = `url(./assets/textures_std/${def.set}_diff.jpg)`; if (def.tint) b.style.backgroundColor = "#" + def.tint.toString(16).padStart(6, "0"); b.style.backgroundBlendMode = "multiply"; } }
      b.innerHTML = `<span class="nm">${s.label}</span>`;
      b.setAttribute("aria-label", "Swatch " + s.label);
      b.onclick = () => applyToMe(s.paint, true);
    }
    el.appendChild(b);
  }
}
function currentPaintRegion() {
  const me = G.me;
  return me.paint[region === "lower" ? "lower" : "upper"];
}
function applyToMe(paint, fromSwatch) {
  const me = G.me;
  if (!me || me.role !== "hider" || me.found) return;
  const p = { ...paint };
  if (region === "all" || region === "upper") me.paint.upper = { ...p };
  if (region === "all" || region === "lower") me.paint.lower = { ...p };
  applyPlayerPaint(me);
  $("roughSlider").value = Math.round((p.rough ?? 0.8) * 100);
  $("shineSlider").value = Math.round((p.metal ?? 0) * 100);
  audio.spray();
  netSendPaint();
}
function doSample(dropper) {
  const me = G.me;
  if (!me || me.role !== "hider" || me.found || G.phase === "reveal") return;
  const h = aimRay();
  if (!h) { toast("Aim at a surface to sample"); return; }
  if (h.point.distanceTo(me.pos) > 8.5) { toast("Too far — move closer to sample"); return; }
  const sid = h.object.userData.surfId;
  if (!sid) { toast("Nothing to sample here"); return; }
  const def = MAT_BY_ID[sid];
  let paint;
  if (dropper) {
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    const col = triplanarColor(sid, h.point, n);
    paint = { mat: "solid", color: col, rough: def.rough, metal: def.metal };
    pushSwatch({ paint, label: "Color" });
  } else {
    paint = { mat: sid, rough: def.rough, metal: def.metal };
    pushSwatch({ paint, label: def.name });
  }
  applyToMe(paint);
  audio.sample();
  if (document.body.classList.contains("touch")) $("sampler").classList.remove("open");
  toast(dropper ? "💧 Picked up the exact color" : `🎯 Sampled ${def.name}`);
}
function onSlider() {
  const me = G.me;
  if (!me || me.role !== "hider") return;
  const rough = $("roughSlider").value / 100, metal = $("shineSlider").value / 100;
  for (const r of region === "all" ? ["upper", "lower"] : [region]) me.paint[r] = { ...me.paint[r], rough, metal };
  applyPlayerPaint(me);
  netSendPaint();
}
$("roughSlider").addEventListener("input", onSlider);
$("shineSlider").addEventListener("input", onSlider);
$("regionRow").querySelectorAll("button").forEach((b) => b.onclick = () => {
  region = b.dataset.region;
  $("regionRow").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  const p = currentPaintRegion();
  $("roughSlider").value = Math.round((p.rough ?? 0.8) * 100);
  $("shineSlider").value = Math.round((p.metal ?? 0) * 100);
});

// pose wheel
function buildPoseWheel() {
  const inner = $("poseWheelInner");
  POSES.forEach((p, i) => {
    const a = (i / POSES.length) * Math.PI * 2 - Math.PI / 2;
    const b = document.createElement("button");
    b.className = "poseOpt";
    b.style.left = 170 + Math.cos(a) * 125 + "px";
    b.style.top = 170 + Math.sin(a) * 125 + "px";
    b.innerHTML = `<span class="pi">${p.icon}</span>${p.name}`;
    b.dataset.pose = p.id;
    b.onclick = () => { setPose(p.id); togglePoseWheel(false); };
    inner.appendChild(b);
  });
}
buildPoseWheel();
function togglePoseWheel(force) {
  const me = G.me;
  if (!me || me.role !== "hider") return;
  const el = $("poseWheel");
  const show = force !== undefined ? force : el.classList.contains("hidden");
  el.classList.toggle("hidden", !show);
  el.querySelectorAll(".poseOpt").forEach((b) => b.classList.toggle("active", b.dataset.pose === me.pose));
}
$("poseCenter").onclick = () => togglePoseWheel(false);
$("poseBtn").onclick = () => togglePoseWheel();
$("samplerFab").onclick = () => $("sampler").classList.toggle("open");
function setPose(id) {
  const me = G.me;
  if (!me || me.role !== "hider" || me.found) return;
  me.pose = id;
  audio.tone(500, 0.1, "triangle", 0.1, 200);
  netSendState(true);
}
function toggleLock() {
  const me = G.me;
  if (!me || me.role !== "hider" || me.found) return;
  me.locked = !me.locked;
  $("btnLock").classList.toggle("on", me.locked);
  toast(me.locked ? "🔒 Pose locked — hold still!" : "🔓 Pose unlocked");
}
function toggleView() { G.firstPerson = !G.firstPerson; toast(G.firstPerson ? "🎥 First person" : "🎥 Third person"); }

// ---------------- seeker actions ----------------
function seekerTargets() { return G.players.filter((p) => p !== G.me && p.role === "hider" && !p.found && !p.escaped); }
function scanPick() {
  const me = G.me;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const objs = [];
  for (const p of G.players) if (p.rig && p !== me) objs.push(...p.rig.parts);
  const hits = raycaster.intersectObjects(objs, false);
  const surfHits = raycaster.intersectObjects(G.map.surfaces, false);
  const wallD = surfHits.length ? surfHits[0].distance : Infinity;
  for (const h of hits) {
    const p = h.object.userData.player;
    if (!p || p === me) continue;
    if (h.distance > wallD + 0.05) continue;
    return { player: p, dist: h.distance };
  }
  // forgiving aim assist: nearest visible character within ~7 degrees of the crosshair
  const origin = raycaster.ray.origin, dir = raycaster.ray.direction;
  let best = null, bestAng = 0.2;
  for (const p of G.players) {
    if (p === me || !p.rig || !p.rig.root.visible) continue;
    const c = p.pos.clone().add(new THREE.Vector3(0, p.pose === "lie" ? 0.4 : 1.0, 0));
    const v = c.clone().sub(origin);
    const d = v.length();
    if (p.pos.distanceTo(me.pos) > 8.5) continue;
    const ang = v.normalize().angleTo(dir);
    if (ang < bestAng && d < wallD + 0.6) {
      if (!lineOfSight(origin, c)) continue;
      bestAng = ang; best = { player: p, dist: d };
    }
  }
  if (best) return best;
  return { player: null, dist: wallD };
}
function doScan() {
  const me = G.me;
  if (!me || me.role !== "seeker" || G.phase !== "seek" && G.phase !== "dash") return;
  const now = performance.now();
  if (now < G.scanReadyAt) { toast("Scanner cooling down…"); return; }
  const pick = scanPick();
  audio.scan();
  if (me.rig) {
    const bm = me.rig.root.getObjectByName("scannerBeam");
    if (bm && bm.material) { bm.material.opacity = 0.58; setTimeout(() => { if (bm.material) bm.material.opacity = 0.16; }, 420); }
    const sl = me.rig.root.getObjectByName("scannerLight");
    if (sl) { sl.intensity = 8.5; setTimeout(() => { if (sl) sl.intensity = 1.2; }, 420); }
  }
  if (pick.player && pick.player.pos.distanceTo(me.pos) < 8.0 && pick.player.role === "hider" && !pick.player.found && !pick.player.escaped) {
    if (G.online) net.send({ type: "tag", target: pick.player.id });
    else tagPlayer(pick.player, me);
    G.scanReadyAt = now + 600;
  } else if (pick.player && pick.player.role === "seeker") {
    toast("That's a fellow seeker!");
    G.scanReadyAt = now + 500;
  } else {
    G.scanReadyAt = now + 1600;
    audio.miss();
    toast("📡 Nothing there — scanner cooling down");
  }
}
function doPulse() {
  const me = G.me;
  if (!me || me.role !== "seeker") return;
  if (me.pulses <= 0) { toast("No pulses left"); return; }
  me.pulses--;
  audio.pulse();
  let n = 0;
  for (const p of G.players) {
    if (p.role !== "hider" || p.found) continue;
    if (p.pos.distanceTo(me.pos) < 9 && (p.moving || p.shimmer > 0.05)) { flashReveal(p, 2.5); n++; }
  }
  toast(n ? `〰️ Pulse: ${n} moving hider${n > 1 ? "s" : ""} nearby!` : "〰️ Pulse: no movement nearby");
  updatePulseLabel();
}
function flashReveal(p, secs) { p.revealUntil = performance.now() + secs * 1000; }
function updatePulseLabel() { const me = G.me; if (me) $("btnPulse").querySelector("small").textContent = `${keyName(keys.pulse)} · ${me.pulses}`; }

function tagPlayer(target, seeker) {
  if (target.found || target.role !== "hider") return;
  target.found = true;
  target.foundAt = phaseElapsed();
  target.survivedMs = target.foundAt;
  target.locked = false;
  seeker.finds++;
  seeker.score += 100;
  audio.found();
  feed(`🔦 ${seeker.name} found ${target.name}!`);
  banner(`FOUND! ${target.name}`, 1400);
  if (G.mode === "infection") {
    target.role = "seeker";
    target.found = false;
    ensureRig(target);
    feed(`🧟 ${target.name} joined the seekers!`);
    if (target === G.me) { toast("You were found — now you're a seeker!"); updateRoleUI(); }
  } else {
    if (target === G.me) toast("You were found! Spectating…");
  }
  if (target.bot || !G.online) {}
  checkRoundEnd();
}

// ---------------- rounds ----------------
function phaseElapsed() {
  const total = G.phase === "hide" ? HIDE_MS : G.phase === "seek" ? SEEK_MS : G.phase === "dash" ? DASH_MS : 0;
  return Math.max(0, total - (G.phaseEnd - nowMs()));
}
function nowMs() { return G.online ? net.serverNow() : performance.now(); }

function assignRoles(players, mode, round) {
  const n = players.length;
  const seekerCount = n >= 7 ? 2 : 1;
  // rotate: shift who is seeker each round
  const order = players.slice().sort((a, b) => a.id.localeCompare(b.id));
  const seekers = new Set();
  for (let i = 0; i < seekerCount; i++) seekers.add(order[(round - 1 + i) % n].id);
  if (!G.online && settings.role !== "random" && G.me) {
    const meId = G.me.id;
    if (settings.role === "seeker" && !seekers.has(meId)) { const first = [...seekers][0]; seekers.delete(first); seekers.add(meId); }
    if (settings.role === "hider" && seekers.has(meId)) { seekers.delete(meId); const alt = order.find((p) => p.id !== meId && !seekers.has(p.id)); if (alt) seekers.add(alt.id); }
  }
  for (const p of players) {
    p.role = seekers.has(p.id) ? "seeker" : "hider";
    p.found = false; p.escaped = false; p.locked = false; p.pose = "stand"; p.finds = 0; p.survivedMs = 0; p.dareScore = 0; p.pulses = 2;
    p.paint = { upper: paintWhite(), lower: paintWhite() };
    p.buddy = null;
  }
  if (mode === "buddy") {
    const hiders = players.filter((p) => p.role === "hider");
    for (let i = 0; i + 1 < hiders.length; i += 2) { hiders[i].buddy = hiders[i + 1].id; hiders[i + 1].buddy = hiders[i].id; }
  }
}

function startRoundLocal(round) {
  G.round = round;
  loadMap(G.mapId);
  assignRoles(G.players, G.mode, round);
  beginRound();
}

function beginRound() {
  for (const p of G.players) {
    ensureRig(p);
    applyPlayerPaint(p, true);
    const sp = p.role === "seeker" ? G.map.seekerSpawn : G.map.hiderSpawns[G.players.indexOf(p) % G.map.hiderSpawns.length];
    p.pos.copy(sp);
    p.pos.x += (Math.random() - 0.5) * 0.6;
    p.ry = 0;
    p.ai = {};
    p.rig.root.visible = true;
  }
  swatches = [];
  renderSwatches();
  G.phase = "hide";
  G.phaseEnd = nowMs() + HIDE_MS;
  G.screen = "play";
  showScreen("play");
  const me = G.me;
  camYaw = me && me.role === "seeker" ? Math.PI : 0;
  camPitch = 0.22;
  updateRoleUI();
  banner(`ROUND ${G.round} · HIDE!`, 1800);
  audio.go();
  setupBots();
}

function startSeek() {
  G.phase = "seek";
  G.phaseEnd = nowMs() + SEEK_MS;
  banner("SEEKERS RELEASED!", 1800);
  audio.go();
  feed("Seek phase started");
}
function startDash() {
  G.phase = "dash";
  G.phaseEnd = nowMs() + DASH_MS;
  banner("DASH TO THE EXIT!", 2000);
  feed("Dare Zone dash: hiders run to the exit!");
  for (const p of G.players) if (p.bot && p.role === "hider" && !p.found) { p.locked = false; p.ai.dash = true; }
  if (G.me && G.me.role === "hider") G.me.locked = false;
}

function hidersRemaining() { return G.players.filter((p) => p.role === "hider" && !p.found && !p.escaped).length; }
function hidersTotal() { return G.players.filter((p) => p.role === "hider" || p.foundAt).length; }

function checkRoundEnd() {
  if (G.online && !net.isHost()) return;
  if (G.phase !== "seek" && G.phase !== "dash") return;
  if (G.mode !== "dare" && hidersRemaining() === 0) endRound("allfound");
}

function endRound(reason) {
  if (G.phase === "reveal" || G.phase === "results") return;
  // scoring
  const seekMs = SEEK_MS;
  for (const p of G.players) {
    if (p.role === "hider" || p.foundAt) {
      const survived = !p.found || p.escaped;
      if (survived) {
        p.survivedMs = seekMs;
        let pts = 150;
        if (G.mode === "dare") pts += Math.round(p.dareScore);
        if (p.escaped) pts += 100;
        p.score += pts;
      } else {
        p.score += Math.round((p.foundAt / seekMs) * 80);
      }
    }
  }
  if (G.mode === "buddy") {
    for (const p of G.players) {
      if (!p.buddy) continue;
      const b = G.players.find((q) => q.id === p.buddy);
      if (b && !p.found && !b.found) p.score += 75;
    }
  }
  const hiders = G.players.filter((p) => p.role === "hider" || p.foundAt);
  const seekers = G.players.filter((p) => p.finds > 0 || (p.role === "seeker" && !p.foundAt));
  const bestHider = hiders.slice().sort((a, b) => (b.survivedMs + b.dareScore * 100) - (a.survivedMs + a.dareScore * 100))[0] || null;
  const bestSeeker = seekers.slice().sort((a, b) => b.finds - a.finds)[0] || null;
  G.results = {
    reason, round: G.round, mode: G.mode, map: G.mapId,
    bestHider: bestHider && bestHider.id, bestSeeker: bestSeeker && bestSeeker.finds > 0 ? bestSeeker.id : null,
    players: G.players.map((p) => ({ id: p.id, name: p.name, role: p.foundAt ? "hider" : p.role, found: !!p.foundAt, survivedMs: p.survivedMs, finds: p.finds, score: p.score, escaped: p.escaped, pos: [p.pos.x, p.pos.y, p.pos.z] })),
  };
  startReveal();
}

function startReveal() {
  G.phase = "reveal";
  G.screen = "reveal";
  for (const p of G.players) { p.rig.root.visible = true; if (p.role === "seeker" || p.foundAt) {} }
  $("blindfold").classList.add("hidden");
  $("revealCaption").classList.remove("hidden");
  $("revealBar").classList.remove("hidden");
  $("sampler").classList.add("hidden"); $("samplerFab").classList.add("hidden");
  $("actions").classList.add("hidden");
  if (G.online && net.isHost() && G.results && G.resultsRoundSent !== G.results.round) { G.resultsRoundSent = G.results.round; net.send({ type: "endround", results: G.results }); }
  G.revealT = 0;
  G.revealList = G.players.filter((p) => p.role === "hider" || p.foundAt);
  audio.win();
}
$("btnRevealSkip").onclick = () => showResults();

function updateReveal(dt) {
  G.revealT += dt;
  const list = G.revealList || [];
  const per = 2.6;
  const idx = Math.floor(G.revealT / per);
  if (idx >= list.length) { showResults(); return; }
  const p = list[idx];
  const t = (G.revealT % per) / per;
  const a = t * Math.PI * 1.2 + p.ry;
  const r = 3.2;
  camera.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + 1.8, p.pos.z + Math.cos(a) * r);
  camera.lookAt(p.pos.x, p.pos.y + 0.8, p.pos.z);
  for (const q of list) setReveal(q, q === p && t > 0.35 ? 1 : 0);
  const status = p.foundAt ? `found at ${fmtTime(p.foundAt)}` : "survived undetected";
  $("revealCaption").textContent = `${p === list[0] ? "🏆 Best Disguise Reveal · " : ""}${p.name} — ${status}${p.pose !== "stand" ? " · " + (POSE_BY_ID[p.pose] || {}).name : ""}`;
}

function fmtTime(ms) { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

function showResults() {
  if (G.online) {
    if (!G.results) return;
    if (net.isHost() && G.resultsRoundSent !== G.results.round) { G.resultsRoundSent = G.results.round; net.send({ type: "endround", results: G.results }); }
  }
  G.screen = "results";
  G.phase = "results";
  for (const p of G.players) setReveal(p, 0);
  $("revealCaption").classList.add("hidden");
  $("revealBar").classList.add("hidden");
  const r = G.results;
  const bh = G.players.find((p) => p.id === r.bestHider), bs = G.players.find((p) => p.id === r.bestSeeker);
  $("resTitle").textContent = `Round ${r.round} Results · ${MODE_BY_ID[r.mode].name}`;
  $("resSub").textContent = MAPS.find((m) => m.id === r.map).name + (r.reason === "allfound" ? " · All hiders found!" : " · Time's up!");
  $("resMvp").innerHTML = `🏆 Best Hider: <b>${bh ? bh.name : "—"}</b> &nbsp; 🔦 Best Seeker: <b>${bs ? bs.name + " (" + bs.finds + " found)" : "—"}</b>`;
  const rows = r.players.slice().sort((a, b) => b.score - a.score).map((p) => `<tr><td>${p.name}</td><td>${p.role === "seeker" ? "🔦 Seeker" : "🫥 Hider"}</td><td>${p.role === "seeker" ? p.finds + " found" : p.found ? "Found at " + fmtTime(p.survivedMs) : "Survived"}</td><td>${p.score}</td></tr>`).join("");
  $("resTable").innerHTML = "<tr><th>Player</th><th>Role</th><th>Result</th><th>Score</th></tr>" + rows;
  $("shareText").textContent = shareCard();
  showOverlay("resultsOverlay");
}
function shareCard() {
  const me = G.me;
  const mapName = MAPS.find((m) => m.id === G.mapId).name;
  const rounds = G.roundLog.concat([G.results]).filter(Boolean);
  const squares = rounds.slice(-5).map((r) => { const mp = r.players.find((p) => p.id === me.id); if (!mp) return "⬜"; if (mp.role === "seeker") return mp.finds > 0 ? "🟢" : "🔴"; return mp.found ? "🔴" : "🟢"; }).join("");
  let line;
  const mp = G.results.players.find((p) => p.id === me.id);
  if (mp && mp.role === "seeker") line = `found ${mp.finds} hider${mp.finds === 1 ? "" : "s"}`;
  else if (mp && !mp.found) line = `survived ${fmtTime(SEEK_MS)} undetected`;
  else line = `hid for ${fmtTime(mp ? mp.survivedMs : 0)}`;
  const url = location.origin + location.pathname;
  return `🎨 Urban Camo: ${line} · ${mapName} · ${squares} ${url}`;
}
$("btnShare").onclick = async () => { try { await navigator.clipboard.writeText($("shareText").textContent); toast("Share card copied!"); } catch (e) { toast("Copy failed"); } };
$("btnRematch").onclick = () => {
  if (G.online) { net.send({ type: "rematch" }); $("btnRematch").disabled = true; $("btnRematch").textContent = "Waiting for others…"; return; }
  G.roundLog.push(G.results);
  startRoundLocal(G.round + 1);
};
$("btnResMenu").onclick = () => quitToMenu();

// ---------------- bots ----------------
function setupBots() {
  for (const p of G.players) {
    if (!p.bot) continue;
    p.ai = { state: "choose", t: 0, target: null, spot: null };
  }
  // assign spots
  const spots = G.map.spots.slice().sort(() => Math.random() - 0.5);
  let i = 0;
  for (const p of G.players) if (p.bot && p.role === "hider") { p.ai.spot = spots[i % spots.length]; i++; }
  const wps = [];
  const bnd = G.map.bounds;
  for (let k = 0; k < 14; k++) wps.push(new THREE.Vector3(lerp(bnd.minX + 1, bnd.maxX - 1, Math.random()), 0, lerp(bnd.minZ + 1, bnd.maxZ - 1, Math.random())));
  for (const s of G.map.spots) wps.push(new THREE.Vector3(s.x, s.y, s.z));
  G.waypoints = wps;
}
function botStep(p, dx, dz, dt, speed) {
  const len = Math.hypot(dx, dz);
  if (len < 0.001) { p.moving = false; return; }
  dx /= len; dz /= len;
  moveWithCollision(p, dx * speed * dt, dz * speed * dt);
  const targetRy = Math.atan2(dx, dz);
  let d = targetRy - p.ry; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  p.ry += d * Math.min(1, dt * 8);
  p.moving = true;
}
function updateBot(p, dt) {
  const ai = p.ai;
  if (G.online && !G.botAuthority) return;
  if (p.role === "hider") {
    if (p.found) { p.moving = false; return; }
    if (G.phase === "hide" || (G.phase === "seek" && ai.state !== "hidden")) {
      const s = ai.spot;
      if (!s) { p.moving = false; return; }
      const dx = s.x - p.pos.x, dz = s.z - p.pos.z;
      const dd = Math.hypot(dx, dz);
      if (dd > 0.12) { const bx = p.pos.x, bz = p.pos.z; botStep(p, dx, dz, dt, 3.4); p.pose = "stand"; if (Math.hypot(p.pos.x - bx, p.pos.z - bz) < 3.4 * dt * 0.3) ai.stuck = (ai.stuck || 0) + dt; else ai.stuck = 0; }
      if (dd <= 0.12 || (ai.stuck || 0) > 0.8 || dd < 0.75) {
        p.moving = false;
        p.pos.x = s.x; p.pos.z = s.z;
        p.ry = s.ry;
        p.pose = s.pose;
        p.locked = true;
        ai.state = "hidden";
        // disguise quality by difficulty
        const q = settings.diff === "easy" ? 0.45 : settings.diff === "hard" ? 0.97 : 0.8;
        const def = MAT_BY_ID[s.tag] || MATS[0];
        if (Math.random() < q) p.paint = { upper: { mat: s.tag, rough: def.rough, metal: def.metal }, lower: { mat: s.tag, rough: def.rough, metal: def.metal } };
        else { const other = MATS[Math.floor(Math.random() * MATS.length)]; p.paint = { upper: { mat: other.id, rough: other.rough, metal: other.metal }, lower: { mat: other.id, rough: other.rough, metal: other.metal } }; }
        applyPlayerPaint(p);
      }
    } else if (G.phase === "dash" && ai.dash) {
      const e = G.map.exit;
      botStep(p, e.x - p.pos.x, e.z - p.pos.z, dt, 4.2);
      p.pose = "stand";
    } else {
      p.moving = false;
    }
    if (G.mode === "dare" && G.phase === "hide" && ai.state === "choose" && settings.diff !== "easy") {
      // prefer spots closer to seeker spawn on higher difficulty
    }
  } else {
    // seeker bot
    if (G.phase === "hide") { p.moving = false; return; }
    if (G.phase !== "seek" && G.phase !== "dash") { p.moving = false; return; }
    ai.t = (ai.t || 0) - dt;
    // look for hiders
    const viewDist = settings.diff === "easy" ? 5 : settings.diff === "hard" ? 11 : 8;
    let best = null, bestD = Infinity;
    for (const h of G.players) {
      if (h.role !== "hider" || h.found || h.escaped) continue;
      const d = h.pos.distanceTo(p.pos);
      if (d > viewDist) continue;
      const painted = h.paint.upper.mat !== "white";
      let detect = settings.diff === "easy" ? 0.35 : settings.diff === "hard" ? 0.9 : 0.65;
      if (painted && !h.moving) detect *= 0.35;
      if (h.moving) detect = Math.min(1, detect + 0.4);
      if (d < 1.6) detect = Math.max(detect, 0.8);
      if (Math.random() > detect * dt * 1.2) continue;
      const eye = p.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
      const tgt = h.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
      if (!lineOfSight(eye, tgt)) continue;
      if (d < bestD) { best = h; bestD = d; }
    }
    if (best) { ai.chase = best; ai.chaseT = 3; }
    if (ai.chase && ai.chaseT > 0) {
      ai.chaseT -= dt;
      const h = ai.chase;
      if (h.found || h.role !== "hider") { ai.chase = null; }
      else {
        const d = h.pos.distanceTo(p.pos);
        if (d > 2.2) botStep(p, h.pos.x - p.pos.x, h.pos.z - p.pos.z, dt, 3.6);
        else {
          p.moving = false;
          p.ry = Math.atan2(h.pos.x - p.pos.x, h.pos.z - p.pos.z);
          ai.scanT = (ai.scanT || 0) + dt;
          if (ai.scanT > 0.6) { ai.scanT = 0; audio.scan(); if (G.online) net.send({ type: "tag", target: h.id, by: p.id }); else tagPlayer(h, p); }
        }
        return;
      }
    }
    if (!ai.target || ai.t <= 0 || p.pos.distanceTo(ai.target) < 0.6) {
      ai.target = G.waypoints[Math.floor(Math.random() * G.waypoints.length)].clone();
      ai.t = 6;
    }
    botStep(p, ai.target.x - p.pos.x, ai.target.z - p.pos.z, dt, 3.0);
  }
}

// ---------------- local player update ----------------
function updateMe(dt) {
  const me = G.me;
  if (!me) return;
  if (G.screen !== "play") return;
  let fx = 0, fz = 0;
  const frozen = me.role === "seeker" && G.phase === "hide";
  const spectating = me.role === "hider" && me.found && G.mode !== "infection";
  if (!frozen && !spectating && !(me.role === "hider" && me.locked)) {
    if (pressed.has(keys.forward) || pressed.has("ArrowUp")) fz += 1;
    if (pressed.has(keys.back) || pressed.has("ArrowDown")) fz -= 1;
    if (pressed.has(keys.left) || pressed.has("ArrowLeft")) fx -= 1;
    if (pressed.has(keys.right) || pressed.has("ArrowRight")) fx += 1;
    fx += input.mx; fz -= input.mz;
  }
  const len = Math.hypot(fx, fz);
  me.moving = false;
  if (len > 0.08) {
    fx /= Math.max(1, len); fz /= Math.max(1, len);
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    // camera looks along (-sin yaw, -cos yaw)
    const dx = fx * cy - fz * sy;
    const dz = -fx * sy - fz * cy;
    const speed = me.role === "seeker" ? 4.4 : 3.8;
    moveWithCollision(me, dx * speed * dt, dz * speed * dt);
    const targetRy = Math.atan2(dx, dz);
    let d = targetRy - me.ry; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    me.ry += d * Math.min(1, dt * 12);
    me.moving = true;
    if (me.pose !== "stand" && me.role === "hider") me.pose = "stand";
    me.stepT -= dt;
    if (me.stepT <= 0) { audio.step(); me.stepT = 0.34; }
  }
  if (input.jump && me.onGround) { me.vy = 4.2; me.onGround = false; }
  input.jump = false;
  const fy = floorHeight(me.pos.x, me.pos.z, me.pos.y);
  me.vy -= 12 * dt;
  me.pos.y += me.vy * dt;
  if (me.pos.y <= fy) { me.pos.y = fy; me.vy = 0; me.onGround = true; }
  if (input.lookDX || input.lookDY) { camYaw -= input.lookDX * dt * 2.4; camPitch = clamp(camPitch + input.lookDY * dt * 1.8, -0.6, 1.1); }
  // dare scoring
  if (G.mode === "dare" && me.role === "hider" && !me.found && (G.phase === "seek")) {
    const d = me.pos.distanceTo(G.map.dareCenter);
    me.dareScore = Math.max(me.dareScore, clamp(1 - d / 22, 0, 1) * 150 * dt * 0.5 + me.dareScore * 0); // accumulate slowly
  }
  if (G.mode === "dare" && G.phase === "dash" && me.role === "hider" && !me.found && !me.escaped && me.pos.distanceTo(G.map.exit) < 1.6) {
    me.escaped = true; me.score += 0; toast("🏁 You reached the exit!"); feed(`🏁 ${me.name} escaped!`);
  }
}

function updateCamera(dt) {
  const me = G.me;
  if (!me || !me.rig) return;
  if (G.screen === "reveal") return;
  let target = me;
  if (me.role === "hider" && me.found && G.mode !== "infection") {
    const others = G.players.filter((p) => p !== me && p.rig);
    if (others.length) target = others[G.spectateIdx % others.length];
  }
  const headY = target.pos.y + (target.pose === "lie" ? 0.5 : 1.5);
  if (G.firstPerson && target === me) {
    camera.position.set(me.pos.x, headY + 0.12, me.pos.z);
    const dir = new THREE.Vector3(-Math.sin(camYaw) * Math.cos(camPitch), -Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch));
    camera.lookAt(camera.position.clone().add(dir));
    me.rig.root.visible = false;
    return;
  }
  me.rig.root.visible = true;
  const dist = 4.6 * zoom * (camera.aspect < 0.8 ? 1.25 : 1);
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const desired = new THREE.Vector3(target.pos.x + Math.sin(camYaw) * cp * dist, headY + sp * dist + 0.4, target.pos.z + Math.cos(camYaw) * cp * dist);
  // avoid walls: shorten if blocked
  const from = new THREE.Vector3(target.pos.x, headY, target.pos.z);
  let bestT = 1;
  for (let t = 0.15; t <= 1; t += 0.05) {
    const x = lerp(from.x, desired.x, t), y = lerp(from.y, desired.y, t), z = lerp(from.z, desired.z, t);
    let blocked = false;
    for (const c of G.map.colliders) if (x > c.minX - 0.1 && x < c.maxX + 0.1 && z > c.minZ - 0.1 && z < c.maxZ + 0.1 && y > c.minY && y < c.maxY) { blocked = true; break; }
    if (y < 0.2) blocked = true;
    if (blocked) { bestT = Math.max(0.15, t - 0.05); break; }
  }
  let pos = from.clone().lerp(desired, bestT);
  // never let the camera end up inside the player's head
  const flat = Math.hypot(pos.x - from.x, pos.z - from.z);
  if (flat < 1.1 && pos.distanceTo(from) < 1.3) { pos.y = Math.max(pos.y, from.y + 1.0); }
  if (G.qaCam) { camera.position.copy(G.qaCam.pos); camera.lookAt(G.qaCam.look); return; }
  camera.position.lerp(pos, 1 - Math.exp(-dt * 12));
  // look past the player along the aim direction so the crosshair points where you aim, not at your own back
  const ahead = 6;
  camera.lookAt(target.pos.x - Math.sin(camYaw) * Math.cos(camPitch) * ahead, headY - 0.2 - Math.sin(camPitch) * ahead, target.pos.z - Math.cos(camYaw) * Math.cos(camPitch) * ahead);
}

// ---------------- HUD ----------------
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  $("toasts").appendChild(t);
  setTimeout(() => t.remove(), 2200);
}
function feed(msg) {
  const d = document.createElement("div");
  d.className = "feedItem"; d.textContent = msg;
  $("feed").appendChild(d);
  while ($("feed").children.length > 4) $("feed").firstChild.remove();
  setTimeout(() => d.remove(), 6000);
}
let bannerTimer = null;
function banner(msg, ms) {
  const b = $("banner");
  b.textContent = msg; b.classList.remove("hidden");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add("hidden"), ms);
}
function updateRoleUI() {
  const me = G.me;
  if (!me) return;
  const seeker = me.role === "seeker";
  $("roleBadge").textContent = seeker ? "🔦 SEEKER" : "🫥 HIDER" + (me.buddy ? " · BUDDY" : "");
  $("sampler").classList.toggle("hidden", seeker); $("samplerFab").classList.toggle("hidden", seeker);
  $("btnSample").classList.toggle("hidden", seeker);
  $("btnDrop").classList.toggle("hidden", seeker);
  $("btnLock").classList.toggle("hidden", seeker);
  $("btnScan").classList.toggle("hidden", !seeker);
  $("btnPulse").classList.toggle("hidden", !seeker);
  $("crosshair").classList.toggle("hidden", !seeker);
  $("sampleReticle").classList.toggle("hidden", seeker);
  updatePulseLabel();
}
function updateHUD() {
  if (G.screen !== "play" && G.screen !== "reveal") return;
  const rem = Math.max(0, G.phaseEnd - nowMs());
  const phaseName = { hide: "HIDING", seek: "SEEKING", dash: "DASH!", reveal: "REVEAL", results: "RESULTS" }[G.phase] || "";
  $("phaseText").textContent = `ROUND ${G.round} - ${phaseName}`;
  $("timerText").textContent = "⏱ " + fmtTime(rem + 999 * (G.phase === "reveal" ? 0 : 1) * 0 + (G.phase === "hide" || G.phase === "seek" || G.phase === "dash" ? 999 : 0));
  const total = G.players.filter((p) => p.role === "hider" || p.foundAt).length;
  $("hidersCount").textContent = `${hidersRemaining()}/${total}`;
  const me = G.me;
  const blind = me && me.role === "seeker" && G.phase === "hide";
  $("blindfold").classList.toggle("hidden", !blind);
  if (blind) $("blindCount").textContent = Math.ceil(rem / 1000);
  if (G.mode === "dare" && me && me.role === "hider" && G.phase !== "hide") {
    $("dareMeter").classList.remove("hidden");
    const d = me.pos.distanceTo(G.phase === "dash" ? G.map.exit : G.map.dareCenter);
    $("dareMeter").textContent = G.phase === "dash" ? `🏁 Exit: ${d.toFixed(1)} m` : `🔥 Dare bonus: ${Math.round(clamp(1 - d / 22, 0, 1) * 100)}%`;
  } else $("dareMeter").classList.add("hidden");
  if (me && me.role === "seeker") {
    const pick = G.map ? scanPick() : { player: null };
    $("crosshair").classList.toggle("hot", !!(pick.player && pick.player.role === "hider"));
    $("crosshair").classList.toggle("cool", performance.now() < G.scanReadyAt);
  }
}

// ---------------- screens ----------------
function showOverlay(id) {
  for (const o of ["menuOverlay", "lobbyOverlay", "overviewOverlay", "resultsOverlay", "howOverlay", "keysOverlay", "pauseOverlay", "bugOverlay"]) $(o).classList.toggle("hidden", o !== id);
}
function hideOverlays() { for (const o of ["menuOverlay", "lobbyOverlay", "overviewOverlay", "resultsOverlay", "howOverlay", "keysOverlay", "pauseOverlay", "bugOverlay"]) $(o).classList.add("hidden"); }
function showScreen(s) {
  const playing = s === "play" || s === "reveal";
  $("topbar").classList.toggle("hidden", !playing);
  $("roleBadge").classList.toggle("hidden", !playing);
  $("actions").classList.toggle("hidden", !playing);
  $("zoomCtl").classList.toggle("hidden", !playing);
  const touch = document.body.classList.contains("touch");
  $("stickMove").classList.toggle("hidden", !(playing && touch));
  $("stickLook").classList.toggle("hidden", !(playing && touch));
  if (playing) updateRoleUI();
  else { $("sampler").classList.add("hidden"); $("samplerFab").classList.add("hidden"); $("crosshair").classList.add("hidden"); $("sampleReticle").classList.add("hidden"); }
}
function buildOptionGrids() {
  for (const [mid, pid] of [["modeOpts", "lobbyModeOpts"], ["mapOpts", "lobbyMapOpts"]]) {
    const list = mid === "modeOpts" ? MODES : MAPS;
    for (const cid of [mid, pid]) {
      const el = $(cid);
      el.innerHTML = "";
      for (const o of list) {
        const b = document.createElement("button");
        b.className = "opt";
        b.dataset.id = o.id;
        b.innerHTML = `<b>${o.name}</b><span>${o.desc}</span>`;
        b.onclick = () => {
          if (cid.startsWith("lobby")) { if (net.isHost()) net.send({ type: "settings", [mid === "modeOpts" ? "mode" : "map"]: o.id }); return; }
          if (mid === "modeOpts") settings.mode = o.id; else settings.map = o.id;
          store.set(mid === "modeOpts" ? "urbanCamo_mode" : "urbanCamo_map", o.id);
          refreshOptions();
        };
        el.appendChild(b);
      }
    }
  }
}
function refreshOptions() {
  $("modeOpts").querySelectorAll(".opt").forEach((b) => b.classList.toggle("sel", b.dataset.id === settings.mode));
  $("mapOpts").querySelectorAll(".opt").forEach((b) => b.classList.toggle("sel", b.dataset.id === settings.map));
}
buildOptionGrids();
refreshOptions();
$("roleOpts").querySelectorAll("button").forEach((b) => { b.classList.toggle("sel", b.dataset.role === settings.role); b.onclick = () => { settings.role = b.dataset.role; store.set("urbanCamo_role", settings.role); $("roleOpts").querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b)); }; });
$("diffOpts").querySelectorAll("button").forEach((b) => { b.classList.toggle("sel", b.dataset.diff === settings.diff); b.onclick = () => { settings.diff = b.dataset.diff; store.set("urbanCamo_diff", settings.diff); $("diffOpts").querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b)); }; });
$("nameInput").value = settings.name;
$("nameInput").onchange = () => { settings.name = $("nameInput").value.trim().slice(0, 14) || "Player"; store.set("urbanCamo_name", settings.name); };

function showOverview() {
  const me = G.me;
  $("ovTitle").textContent = `Round ${G.round}`;
  $("ovSub").textContent = G.online ? "Online match" : "Solo vs CPU";
  $("ovMode").textContent = MODE_BY_ID[G.mode].name;
  $("ovMap").textContent = MAPS.find((m) => m.id === G.mapId).name;
  $("ovRole").textContent = me.role === "seeker" ? "🔦 Seeker" : "🫥 Hider";
  $("ovPlayers").textContent = G.players.length + (G.players.some((p) => p.bot) ? " (incl. CPU)" : "");
  const mapTip = MAPS.find((m) => m.id === G.mapId).tip;
  $("ovTip").textContent = (me.role === "seeker" ? "Tip: watch for shimmer and odd silhouettes; scan carefully — false scans cost a cooldown. " : "Tip: sample the surface right behind you, match roughness, and lock a pose. ") + mapTip;
  G.screen = "overview";
  showScreen("menu");
  showOverlay("overviewOverlay");
}
$("btnOvReady").onclick = () => {
  audio.ensure();
  if (G.online) { net.send({ type: "ready" }); $("btnOvReady").textContent = "Waiting for others…"; return; }
  hideOverlays();
  beginRound();
};
$("btnOvHow").onclick = () => showOverlay("howOverlay");

function startSolo() {
  G.online = false;
  G.mode = settings.mode;
  G.mapId = settings.map;
  G.round = 1;
  G.roundLog = [];
  loadMap(G.mapId);
  const count = 6;
  G.players = [];
  const me = makePlayer("p0", settings.name);
  me.isMe = true;
  G.players.push(me);
  const botNames = ["Mika", "Ren", "Sora", "Hana", "Kaito", "Yuki", "Aoi"];
  for (let i = 1; i < count; i++) G.players.push(makePlayer("b" + i, botNames[i - 1] + " (CPU)", { bot: true }));
  G.me = me;
  G.botAuthority = true;
  assignRoles(G.players, G.mode, G.round);
  for (const p of G.players) ensureRig(p);
  showOverview();
}
$("btnSolo").onclick = startSolo;

function quitToMenu() {
  if (G.online) net.close();
  G.online = false;
  G.screen = "menu";
  G.phase = "lobby";
  showScreen("menu");
  showOverlay("menuOverlay");
  $("btnRematch").disabled = false; $("btnRematch").textContent = "🔁 Rematch";
  $("btnOvReady").textContent = "Ready ▶";
}
$("btnQuit").onclick = quitToMenu;

// menu buttons
$("btnHow").onclick = () => showOverlay("howOverlay");
$("btnPauseHow").onclick = () => showOverlay("howOverlay");
let howReturn = "menuOverlay";
$("btnHowClose").onclick = () => showOverlay(G.screen === "play" ? "pauseOverlay" : G.screen === "overview" ? "overviewOverlay" : "menuOverlay");
$("btnKeys").onclick = () => { renderKeys(); showOverlay("keysOverlay"); };
$("btnPauseKeys").onclick = () => { renderKeys(); showOverlay("keysOverlay"); };
$("btnKeysClose").onclick = () => showOverlay(G.screen === "play" ? "pauseOverlay" : "menuOverlay");
$("btnMenu").onclick = () => showOverlay("pauseOverlay");
$("btnResume").onclick = hideOverlays;
$("btnBug").onclick = () => showOverlay("bugOverlay");
$("btnBugClose").onclick = () => showOverlay("pauseOverlay");
$("btnBugSend").onclick = () => {
  const note = $("bugNote").value.trim();
  if (!note) return;
  const payload = { game: "urban-camo", gameId: "urban-camo", version: VERSION, type: $("bugType").value, category: $("bugType").value, message: note };
  if (window.BoringHubFeedback && window.BoringHubFeedback.send) { try { window.BoringHubFeedback.send(payload); } catch (e) {} }
  $("bugThanks").classList.remove("hidden");
  setTimeout(() => { $("bugThanks").classList.add("hidden"); $("bugNote").value = ""; showOverlay("pauseOverlay"); }, 1200);
};
let ultraPlusJustFailed = false; // after an automatic ULTRA+ fallback, the next toggle continues the cycle (ULTRA -> STD)
function toggleGfx() {
  const order = webgpuSupported ? ["STD", "ULTRA", "ULTRA+"] : ["STD", "ULTRA"];
  const from = ultraPlusJustFailed && gfx !== "ULTRA+" ? "ULTRA+" : gfx;
  ultraPlusJustFailed = false;
  gfx = order[(order.indexOf(from) + 1) % order.length];
  applyGfx();
}
$("btnGfx").onclick = toggleGfx;
$("btnGfxMenu").onclick = toggleGfx;
$("btnMute").onclick = () => { audio.setMuted(!audio.muted); $("btnMute").textContent = audio.muted ? "🔇" : "🔊"; };
$("btnMute").textContent = audio.muted ? "🔇" : "🔊";
$("btnZoomIn").onclick = () => setZoom(zoom * 0.9);
$("btnZoomOut").onclick = () => setZoom(zoom * 1.1);
$("btnSample").onclick = () => doSample(false);
$("btnDrop").onclick = () => doSample(true);
$("btnLock").onclick = toggleLock;
$("btnScan").onclick = doScan;
$("btnPulse").onclick = doPulse;
$("btnView").onclick = toggleView;

// keybind UI
let rebinding = null;
function renderKeys() {
  const el = $("kbList");
  el.innerHTML = "";
  for (const a of Object.keys(DEFAULT_KEYS)) {
    const l = document.createElement("div"); l.textContent = KEY_LABELS[a];
    const b = document.createElement("button"); b.className = "btn"; b.textContent = keyName(keys[a]);
    b.onclick = () => { rebinding = a; b.textContent = "Press a key…"; };
    el.appendChild(l); el.appendChild(b); el.appendChild(document.createElement("span"));
  }
  document.querySelectorAll("[data-key]").forEach((e) => (e.textContent = keyName(keys[e.dataset.key])));
}
function finishRebind(code) {
  if (code !== "Escape") { keys[rebinding] = code; store.set("urbanCamo_keys", keys); }
  rebinding = null;
  renderKeys();
}
$("btnKeysReset").onclick = () => { keys = { ...DEFAULT_KEYS }; store.set("urbanCamo_keys", keys); renderKeys(); };
renderKeys();

// ad-free pill
function updateAdFree() {
  const until = parseInt(localStorage.getItem("boringHub_adFreeUntil") || "0", 10) || 0;
  const rem = until - Date.now(), pill = $("adFreePill");
  if (window.BoringHubHooks && window.BoringHubHooks.isHubPass) { pill.style.display = "inline-block"; pill.textContent = "★ Hub Pass"; return; }
  if (rem > 0) { pill.style.display = "inline-block"; pill.textContent = `✨ AD-FREE ${Math.ceil(rem / 60000)}m`; }
  else pill.style.display = "none";
}
updateAdFree(); setInterval(updateAdFree, 15000);

// ---------------- networking ----------------
const net = {
  ws: null, id: null, host: null, offset: 0, room: null, lastSend: 0, connected: false,
  serverNow() { return Date.now() + this.offset; },
  isHost() { return this.id && this.host === this.id; },
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); },
  close() { if (this.ws) { try { this.ws.close(); } catch (e) {} } this.ws = null; this.connected = false; },
  async connect(code) {
    this.close();
    const url = MP_BASE.replace(/^http/, "ws") + "/ws/room/" + code + "?name=" + encodeURIComponent(settings.name);
    const ws = new WebSocket(url);
    this.ws = ws;
    $("netStatus").textContent = "Connecting…";
    ws.onopen = () => { this.connected = true; this.send({ type: "ping", t: Date.now() }); };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onNet(m); };
    ws.onclose = () => { if (this.connected && G.online) { toast("Disconnected from the room"); quitToMenu(); } this.connected = false; };
    ws.onerror = () => { $("netStatus").textContent = "Connection failed"; };
  },
};
async function api(path, body) {
  const res = await fetch(MP_BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  return res.json();
}
$("btnQuick").onclick = async () => {
  try { settings.name = $("nameInput").value.trim().slice(0, 14) || "Player"; const r = await api("/api/quick", { mode: settings.mode, map: settings.map }); if (!r.ok) throw new Error(r.error); G.online = true; await net.connect(r.code); }
  catch (e) { $("netStatus").textContent = "Could not reach matchmaking"; }
};
$("btnCreate").onclick = async () => {
  try { settings.name = $("nameInput").value.trim().slice(0, 14) || "Player"; const r = await api("/api/room/create", { mode: settings.mode, map: settings.map }); if (!r.ok) throw new Error(r.error); G.online = true; await net.connect(r.code); }
  catch (e) { $("netStatus").textContent = "Could not create room"; }
};
$("btnJoin").onclick = async () => {
  const code = $("joinCode").value.trim().toUpperCase();
  if (code.length < 4) { $("netStatus").textContent = "Enter a room code"; return; }
  settings.name = $("nameInput").value.trim().slice(0, 14) || "Player";
  G.online = true;
  await net.connect(code);
};
$("btnLobbyLeave").onclick = quitToMenu;
$("btnLobbyReady").onclick = () => net.send({ type: "ready", ready: true });
$("btnLobbyStart").onclick = () => net.send({ type: "start" });

function syncRoomPlayers(room) {
  // merge server player list into G.players keeping rigs
  const old = new Map(G.players.map((p) => [p.id, p]));
  const next = [];
  for (const sp of room.players) {
    let p = old.get(sp.id);
    if (!p) { p = makePlayer(sp.id, sp.name); }
    p.name = sp.name; p.connected = sp.connected !== false;
    p.isMe = sp.id === net.id;
    if (sp.bot) p.bot = true;
    next.push(p);
    old.delete(sp.id);
  }
  for (const [id, p] of old) if (p.rig && !p.bot) scene.remove(p.rig.root);
  // keep bots
  for (const p of G.players) if (p.bot && !next.includes(p)) next.push(p);
  G.players = next;
  G.me = G.players.find((p) => p.id === net.id) || G.me;
}
function renderLobby(room) {
  $("lobbyInfo").textContent = `${room.isPublic ? "Quick Match" : "Private Room"} · ${room.players.length}/10 players · ${net.isHost() ? "You are the host" : "Waiting for host"}`;
  $("lobbyCode").textContent = room.code;
  $("lobbyCode").classList.toggle("hidden", room.isPublic);
  $("lobbyList").innerHTML = room.players.map((p) => `<div class="lobbyRow"><span>${p.name}${p.id === net.id ? " (you)" : ""}${p.id === room.host ? " 👑" : ""}</span><span>${p.ready ? "✅ Ready" : "…"}</span></div>`).join("");
  $("lobbyModeOpts").querySelectorAll(".opt").forEach((b) => b.classList.toggle("sel", b.dataset.id === room.mode));
  $("lobbyMapOpts").querySelectorAll(".opt").forEach((b) => b.classList.toggle("sel", b.dataset.id === room.map));
  $("btnLobbyStart").classList.toggle("hidden", !net.isHost());
}
function onNet(m) {
  switch (m.type) {
    case "pong": { const now = Date.now(); const rtt = now - m.t; net.offset = m.s + rtt / 2 - now; return; }
    case "rejected": { $("netStatus").textContent = "Room " + m.reason.replace("_", " "); G.online = false; return; }
    case "welcome": {
      net.id = m.selfId; net.offset = m.serverNow - Date.now();
      G.online = true;
      net.room = m.room; net.host = m.room.host;
      G.screen = "lobby";
      showOverlay("lobbyOverlay");
      syncRoomPlayers(m.room); renderLobby(m.room);
      $("netStatus").textContent = "";
      return;
    }
    case "room": {
      net.room = m.room; net.host = m.room.host;
      if (m.room.phase === "lobby") { syncRoomPlayers(m.room); renderLobby(m.room); if (G.screen !== "lobby") { G.screen = "lobby"; showOverlay("lobbyOverlay"); } }
      else syncRoomPlayers(m.room);
      G.botAuthority = net.isHost();
      return;
    }
    case "overview": {
      // server starts a round: roles assigned
      G.mode = m.mode; G.mapId = m.map; G.round = m.round;
      loadMap(G.mapId);
      G.players = G.players.filter((p) => !p.bot);
      for (const rp of m.players) { const p = G.players.find((q) => q.id === rp.id); if (p) { p.role = rp.role; p.buddy = rp.buddy || null; } }
      for (const b of m.bots || []) { const bp = makePlayer(b.id, b.name, { bot: true }); bp.role = b.role; bp.buddy = b.buddy || null; G.players.push(bp); }
      for (const p of G.players) { p.found = false; p.foundAt = 0; p.escaped = false; p.pose = "stand"; p.locked = false; p.score = p.score || 0; p.paint = { upper: paintWhite(), lower: paintWhite() }; ensureRig(p); }
      G.me = G.players.find((p) => p.id === net.id);
      G.botAuthority = net.isHost();
      showOverview();
      return;
    }
    case "begin": {
      hideOverlays();
      beginRound();
      G.phaseEnd = m.phaseEnd + 0; // server clock
      G.phaseEndLocal = m.phaseEnd;
      return;
    }
    case "phase": {
      const prev = G.phase;
      G.phase = m.phase; G.phaseEnd = m.phaseEnd;
      if (m.phase === "seek" && prev === "hide") { banner("SEEKERS RELEASED!", 1800); audio.go(); }
      if (m.phase === "dash") { banner("DASH TO THE EXIT!", 2000); }
      return;
    }
    case "state": {
      const p = G.players.find((q) => q.id === m.id);
      if (!p || p === G.me) return;
      p.netBuf.push({ t: m.t || Date.now(), x: m.x, y: m.y, z: m.z, ry: m.ry, pose: m.pose, moving: !!m.mv, locked: !!m.lk });
      if (p.netBuf.length > 12) p.netBuf.shift();
      if (m.role && p.role !== m.role) { p.role = m.role; ensureRig(p); }
      return;
    }
    case "paint": {
      const p = G.players.find((q) => q.id === m.id);
      if (p && p !== G.me) { p.paint = m.paint; applyPlayerPaint(p); }
      return;
    }
    case "tagged": {
      const t = G.players.find((q) => q.id === m.target), s = G.players.find((q) => q.id === m.by);
      if (t && s) {
        t.foundAt = m.elapsed || 1; t.survivedMs = t.foundAt; s.finds = (s.finds || 0) + 1; s.score += 100;
        audio.found(); feed(`🔦 ${s.name} found ${t.name}!`); banner(`FOUND! ${t.name}`, 1400);
        if (m.infected) { t.role = "seeker"; t.found = false; ensureRig(t); if (t === G.me) { toast("You were found — now you're a seeker!"); } }
        else t.found = true;
        if (t === G.me && !m.infected) toast("You were found! Spectating…");
        updateRoleUI();
      }
      return;
    }
    case "reveal": {
      if (!m.results) {
        if (net.isHost() && (G.phase === "seek" || G.phase === "dash")) endRound(m.reason || "time");
        return;
      }
      G.results = m.results;
      for (const rp of m.results.players) { const p = G.players.find((q) => q.id === rp.id); if (p) { p.score = rp.score; } }
      if (G.phase !== "reveal" && G.phase !== "results") startReveal();
      return;
    }
    case "results": {
      G.results = m.results;
      if (!net.isHost() && G.phase !== "reveal" && G.screen !== "results") startReveal();
      for (const rp of m.results.players) { const p = G.players.find((q) => q.id === rp.id); if (p) p.score = rp.score; }
      if (G.screen !== "results") showResults();
      return;
    }
    case "left": { feed(`${m.name} left`); return; }
    case "host": { net.host = m.host; G.botAuthority = net.isHost(); if (net.isHost()) toast("You are now the host"); return; }
  }
}
setInterval(() => { if (net.ws && net.ws.readyState === 1) net.send({ type: "ping", t: Date.now() }); }, 4000);

function netSendState(force) {
  if (!G.online || !G.me) return;
  const now = performance.now();
  if (!force && now - net.lastSend < 55) return;
  net.lastSend = now;
  const me = G.me;
  net.send({ type: "state", x: me.pos.x, y: me.pos.y, z: me.pos.z, ry: me.ry, pose: me.pose, mv: me.moving ? 1 : 0, lk: me.locked ? 1 : 0, t: Date.now() + net.offset });
  if (G.botAuthority) {
    for (const b of G.players) if (b.bot) net.send({ type: "botstate", id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, ry: b.ry, pose: b.pose, mv: b.moving ? 1 : 0, role: b.role, paint: b.paint, t: Date.now() + net.offset });
  }
}
let lastPaintSent = "";
function netSendPaint() {
  if (!G.online || !G.me) return;
  const s = JSON.stringify(G.me.paint);
  if (s === lastPaintSent) return;
  lastPaintSent = s;
  net.send({ type: "paint", paint: G.me.paint });
}
function interpolateRemote(p, dt) {
  if (p.netBuf.length === 0) return;
  const renderT = Date.now() + net.offset - 120;
  let a = p.netBuf[0], b = p.netBuf[p.netBuf.length - 1];
  for (let i = 0; i < p.netBuf.length - 1; i++) { if (p.netBuf[i].t <= renderT && p.netBuf[i + 1].t >= renderT) { a = p.netBuf[i]; b = p.netBuf[i + 1]; break; } }
  const span = Math.max(1, b.t - a.t);
  const t = clamp((renderT - a.t) / span, 0, 1);
  p.pos.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
  let d = b.ry - a.ry; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  p.ry = a.ry + d * t;
  p.pose = b.pose || "stand";
  p.moving = !!b.moving;
}

// ---------------- main loop ----------------
let last = performance.now();
let fpsAcc = 0, fpsN = 0;
function tick() {
  requestAnimationFrame(tick);
  gpuDebugTick();
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!assetsReady) return;
  const t = now / 1000;

  if (G.screen === "play") {
    // phase transitions (local authority)
    const authority = !G.online || net.isHost();
    if (!G.online) {
      if (G.phase === "hide" && nowMs() >= G.phaseEnd) startSeek();
      else if (G.phase === "seek" && nowMs() >= G.phaseEnd) { if (G.mode === "dare") startDash(); else endRound("time"); }
      else if (G.phase === "dash" && nowMs() >= G.phaseEnd) endRound("time");
    }
    updateMe(dt);
    for (const p of G.players) {
      if (p === G.me) continue;
      if (p.bot) { updateBot(p, dt); const fy = floorHeight(p.pos.x, p.pos.z, p.pos.y + 0.3); p.pos.y += (fy - p.pos.y) * Math.min(1, dt * 10); }
      else if (G.online) interpolateRemote(p, dt);
    }
    // bot dash escape
    for (const p of G.players) if (p.bot && p.role === "hider" && G.phase === "dash" && !p.escaped && !p.found && p.pos.distanceTo(G.map.exit) < 1.6) { p.escaped = true; feed(`🏁 ${p.name} escaped!`); }
    if (authority && G.mode === "dare" && G.phase === "dash" && G.players.filter((p) => p.role === "hider" && !p.found && !p.escaped).length === 0) endRound("escaped");
    netSendState();
    updateCamera(dt);
    updateHUD();
  } else if (G.screen === "reveal") {
    updateReveal(dt);
  } else if (G.map) {
    // idle camera orbit on menu
    const a = t * 0.05;
    camera.position.set(Math.sin(a) * 3, 2.2, -8 + Math.cos(a) * 2);
    camera.lookAt(0, 1.5, 6);
  }

  // update rigs
  for (const p of G.players) {
    if (!p.rig) continue;
    ensureRig(p);
    p.rig.root.position.copy(p.pos);
    p.rig.root.rotation.y = p.ry;
    const pose = p.role === "seeker" ? "stand" : p.pose;
    applyPose(p.rig, pose, p.moving, dt, t);
    if (p.kind === "hider") {
      applyPlayerPaint(p);
      const painted = p.paint.upper.mat !== "white" || p.paint.lower.mat !== "white";
      const target = painted && p.moving && !p.locked ? 0.6 : 0;
      p.shimmer += (target - p.shimmer) * Math.min(1, dt * 6);
      setShimmer(p, p.shimmer, t);
      if (p.revealUntil && performance.now() < p.revealUntil && G.screen !== "reveal") setReveal(p, 0.8);
      else if (G.screen !== "reveal") setReveal(p, 0);
      // spectators: found hiders in classic become translucent ghosts
      const ghost = p.found && G.mode !== "infection";
      p.rig.parts.forEach((m) => { m.material.transparent = ghost; m.material.opacity = ghost ? 0.35 : 1; });
      if (p.found && G.mode !== "infection" && p !== G.me) p.rig.root.visible = false; else if (!(G.firstPerson && p === G.me)) p.rig.root.visible = true;
    }
  }

  if (activeBackend === "webgpu") {
    try {
      if (volumetricShafts) volumetricShafts.update(t);
      if (ambientLife) ambientLife.update(renderer, dt, t, G.players);
      if (webgpuPost) webgpuPost.render();
      else renderer.render(scene, camera);
    } catch (e) {
      console.warn("ULTRA+ render failed:", e);
      degradeUltraPlus("render exception: " + (e && e.message));
      return;
    }
    ultraPlusWatchdogAfterRender();
  } else if (gfx === "ULTRA" && post) {
    if (volumetricShafts) volumetricShafts.update(t);
    if (ambientLife) ambientLife.update(renderer, dt, t, G.players);
    renderPost(renderer, scene, camera, post);
  } else if (renderer) {
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) {
    const fps = Math.round(fpsN / fpsAcc);
    $("fpsPill").textContent = fps + " FPS · " + gfx;
    // Dynamic resolution scale for ULTRA+ targeting 60 FPS on desktop GPUs (skip if software-rendered <12 FPS)
    if (activeBackend === "webgpu" && gfx === "ULTRA+" && fps >= 12) {
      const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (fps < 48 && dynResScale > 0.78) {
        dynResScale = Math.max(0.78, dynResScale - 0.08);
        renderer.setPixelRatio(baseDpr * dynResScale);
      } else if (fps > 58 && dynResScale < 1.0) {
        dynResScale = Math.min(1.0, dynResScale + 0.05);
        renderer.setPixelRatio(baseDpr * dynResScale);
      }
    }
    fpsAcc = 0; fpsN = 0;
  }
}

// ---------------- QA API ----------------
window.__URBAN_CAMO_QA__ = {
  get ready() { return assetsReady; },
  state() {
    return {
      screen: G.screen, phase: G.phase, round: G.round, mode: G.mode, map: G.mapId, online: G.online, gfx,
      phaseRemaining: Math.max(0, G.phaseEnd - nowMs()),
      me: G.me && { id: G.me.id, role: G.me.role, pose: G.me.pose, locked: G.me.locked, paint: G.me.paint, pos: G.me.pos.toArray(), found: G.me.found, buddy: G.me.buddy },
      players: G.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot, role: p.role, pose: p.pose, found: p.found, foundAt: p.foundAt, paint: p.paint, pos: p.pos.toArray(), ry: p.ry, score: p.score, finds: p.finds, buddy: p.buddy, escaped: p.escaped })),
      results: G.results, keys: { ...keys }, zoom, host: net.host, netId: net.id,
    };
  },
  startSolo(opts = {}) { Object.assign(settings, opts); startSolo(); $("btnOvReady").click(); },
  teleport(x, y, z, ry) { const me = G.me; me.pos.set(x, y, z); if (ry != null) me.ry = ry; },
  setCam(yaw, pitch) { camYaw = yaw; if (pitch != null) camPitch = pitch; },
  sample(dropper) { doSample(!!dropper); },
  pose(id) { setPose(id); },
  lock() { toggleLock(); },
  scan() { doScan(); },
  skipPhase() { G.phaseEnd = nowMs(); if (G.online) net.send({ type: "skip" }); },
  setPhaseEnd(ms) { G.phaseEnd = nowMs() + ms; },
  spots() { return G.map ? G.map.spots : []; },
  setCamPos(px, py, pz, lx, ly, lz) { G.qaCam = px == null ? null : { pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lx, ly, lz) }; },
  pick() { raycaster.setFromCamera(new THREE.Vector2(0, 0), camera); const o = raycaster.ray.origin, d = raycaster.ray.direction; const angs = G.players.filter(p => p !== G.me).map(p => { const c = p.pos.clone().add(new THREE.Vector3(0, 1, 0)); const v = c.sub(o); const dist = v.length(); return [p.name, +(v.normalize().angleTo(d)).toFixed(3), +dist.toFixed(2), lineOfSight(o, p.pos.clone().add(new THREE.Vector3(0, 1, 0)))]; }); const r = scanPick(); return { name: r.player && r.player.name, dist: r.dist, angs, origin: o.toArray().map(v=>+v.toFixed(2)), dir: d.toArray().map(v=>+v.toFixed(2)) }; },
  aimAt(x, y, z) {
    // point camera at a world position
    const me = G.me;
    const from = camera.position;
    const dx = x - from.x, dz = z - from.z;
    camYaw = Math.atan2(-dx, -dz);
    const dy = y - from.y;
    camPitch = -Math.atan2(dy, Math.hypot(dx, dz));
  },
  camera: () => camera,
  scene: () => scene,
  renderer: () => renderer,
  G: () => G,
  net: () => net,
  async setGfx(g) { gfx = g; await applyGfx(); },
  get webgpuSupported() { return webgpuSupported; },
  get backend() { return activeBackend; },
  birdsState() { return ambientLife ? ambientLife.qaState() : null; },
  endReveal() { showResults(); },
};

loadAll().then(() => {
  showOverlay("menuOverlay");
  loadMap("alley");
  tick();
}).catch((e) => { console.error("Load failed", e); $("loadText").textContent = "Failed to load: " + e.message; });
