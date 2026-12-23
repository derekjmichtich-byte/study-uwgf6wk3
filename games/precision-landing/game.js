import * as THREE from "./vendor/three.module.min.js";
import { createSkyAndEnv } from "./textures.js";
import { AIRCRAFT_LIST, getAircraftSpec, buildAircraftModel } from "./aircraft.js";
import { MISSIONS, getMission, buildWorld } from "./worlds.js";
import { createFreeFlight } from "./freeflight.js";
import { FF_SPAWNS, FF_WEATHERS } from "./freeflight-world.js";

const GAME_VERSION = "3.0.0";
const STORAGE_OPTS = "touchdownPro_opts_v1";
const STORAGE_SCORES = "touchdownPro_scores_v1";

// Detect mobile/touch default
const IS_MOBILE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 720;

// Persistent options
const defaultOpts = {
  aircraft: "f18",
  mission: "carrier",
  daily: false,
  camera: "chase",
  weather: "default",
  wind: "default",
  assist: "assisted",
  invertPitch: false,
  quality: IS_MOBILE ? "high" : "ultra",
  muted: false,
  mode: "landing",
  ffSpawn: "coastal",
  ffWeather: "daylight",
  ffRings: true,
  ffShuttle: "glide",
  ffAutoTilt: true,
};

let opts = { ...defaultOpts };
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_OPTS) || "null");
  if (saved && typeof saved === "object") opts = { ...defaultOpts, ...saved };
} catch {}

let scores = {};
try {
  scores = JSON.parse(localStorage.getItem(STORAGE_SCORES) || "{}") || {};
} catch {}

function saveOpts() {
  try { localStorage.setItem(STORAGE_OPTS, JSON.stringify(opts)); } catch {}
}
function saveScores() {
  try { localStorage.setItem(STORAGE_SCORES, JSON.stringify(scores)); } catch {}
}

// Deterministic Daily Challenge from local date
function getDailyConfig() {
  const d = new Date();
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h = Math.abs(hash);
  const m = MISSIONS[h % MISSIONS.length];
  const a = AIRCRAFT_LIST[(h >> 3) % AIRCRAFT_LIST.length];
  const winds = [10, 14, 18, 22];
  const w = winds[(h >> 6) % winds.length];
  return { key, mission: m.id, aircraft: a.id, wind: w, label: `${m.short} · ${a.short} · ${w}kt` };
}
const DAILY = getDailyConfig();

// DOM refs
const $ = (id) => document.getElementById(id);
const glCanvas = $("glCanvas");
const hudCanvas = $("hudCanvas");
const hudCtx = hudCanvas.getContext("2d");

if (IS_MOBILE || "ontouchstart" in window || navigator.maxTouchPoints > 0) {
  document.body.classList.add("touch-ui");
}

// Web Audio Engine
const AudioSys = {
  ctx: null,
  osc: null,
  gain: null,
  noiseGain: null,
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.osc = this.ctx.createOscillator();
    this.osc.type = "sawtooth";
    this.osc.frequency.value = 90;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    this.osc.connect(filter);
    filter.connect(this.gain);
    this.gain.connect(this.ctx.destination);
    this.osc.start();
  },
  resume() {
    this.init();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  },
  updateEngine(throttle, speedKts, isHeli, isGlider, active) {
    if (!this.ctx || !this.gain) return;
    if (opts.muted || !active) {
      this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const baseF = isHeli ? 42 + throttle * 26 : isGlider ? 55 + speedKts * 0.25 : 75 + throttle * 145;
    const vol = isGlider ? 0.025 : 0.03 + throttle * 0.055;
    this.osc.frequency.setTargetAtTime(baseF, this.ctx.currentTime, 0.06);
    this.gain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.08);
  },
  beep(freq = 880, dur = 0.09, type = "sine", vol = 0.08) {
    if (opts.muted) return;
    this.init();
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start();
    o.stop(this.ctx.currentTime + dur);
  },
  touchdownSound(hard = false, wire = false) {
    if (wire) {
      this.beep(140, 0.28, "sawtooth", 0.14);
      this.beep(420, 0.14, "triangle", 0.09);
    } else if (hard) {
      this.beep(95, 0.35, "sawtooth", 0.16);
    } else {
      this.beep(520, 0.08, "triangle", 0.09);
      setTimeout(() => this.beep(780, 0.12, "sine", 0.08), 80);
    }
  },
};

// Three.js WebGL2 PBR Renderer
const renderer = new THREE.WebGLRenderer({
  canvas: glCanvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.4, 9000);

// Lights
const hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x3b4d3f, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5e0, 3.1);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 420;
sunLight.shadow.camera.left = -45;
sunLight.shadow.camera.right = 45;
sunLight.shadow.camera.top = 45;
sunLight.shadow.camera.bottom = -45;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

// Smoke particle pool for touchdown tires
const smokePool = [];
const smokeGeo = new THREE.SphereGeometry(1, 8, 8);
const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55, depthWrite: false });
function spawnSmoke(x, y, z, count = 8) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(smokeGeo, smokeMat.clone());
    m.position.set(x + (Math.random() - 0.5) * 4, y + 0.5, z + (Math.random() - 0.5) * 4);
    const sc = 0.9 + Math.random() * 1.1;
    m.scale.setScalar(sc);
    scene.add(m);
    smokePool.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 6,
      vy: 1.5 + Math.random() * 2.5,
      vz: 4 + Math.random() * 6,
      life: 1.0,
    });
  }
}

// Quality Settings
function applyQuality(q) {
  opts.quality = q;
  const maxDpr = q === "ultra" ? Math.min(window.devicePixelRatio || 1, 2) : q === "high" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
  renderer.setPixelRatio(maxDpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  if (q === "perf") {
    renderer.shadowMap.enabled = false;
    sunLight.castShadow = false;
  } else {
    renderer.shadowMap.enabled = true;
    sunLight.castShadow = true;
    const sz = q === "ultra" ? 2048 : 1024;
    if (sunLight.shadow.mapSize.x !== sz) {
      sunLight.shadow.mapSize.set(sz, sz);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
  }

  const lbl = q === "ultra" ? "ULTRA" : q === "high" ? "HIGH" : "PERF";
  const cls = q === "ultra" ? "qual-ultra" : q === "high" ? "qual-high" : "qual-perf";
  for (const btn of [$("btnQual"), $("btnMenuQual")]) {
    btn.classList.remove("qual-ultra", "qual-high", "qual-perf");
    btn.classList.add(cls);
    btn.textContent = btn.id === "btnMenuQual" ? lbl + " PBR" : lbl;
  }
  $("optQuality").value = q;
  saveOpts();
  if (FF && FF.isShown()) FF.rebuildForQuality();
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  applyQuality(opts.quality);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  hudCanvas.width = Math.round(w * dpr);
  hudCanvas.height = Math.round(h * dpr);
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);

// Scene state
let skyObj = null;
let worldObj = null;
let craftObj = null;
let activeMission = getMission(opts.mission);
let activeCraft = getAircraftSpec(opts.aircraft);
let activeWeather = "daylight";
let activeWindKts = 10;
let windDirSign = 1; // +1 blows right (+X), -1 blows left (-X)
let FF = null; // Free Flight Simulator runtime (v2.0.0)
let ffSession = false; // a Free Flight session is running or paused

// Flight Physics State
const sim = {
  phase: "menu", // menu | approach | rollout | debrief
  x: 0, y: 120, z: 950,
  vx: 0, vy: 0, vz: -70,
  pitch: 0, roll: 0, yaw: 0,
  speedKts: 140,
  throttle: 0.58,
  gearDown: true,
  gearAnim: 1.0,
  flapsStage: 1, // 0, 1, 2
  brakes: false,
  tiltTarget: 0, // Osprey: 0, 45, 90 deg
  tiltDeg: 0,
  onGround: false,
  touchdownRecorded: false,
  touchdownData: null,
  chuteDeployed: false,
  wireCaught: 0,
  time: 0,
  gpwsCalled: new Set(),
  calloutTimer: 0,
  deckHeave: 0,
  lightningTimer: 3.5,
  lightningFlash: 0,
  cameraShake: 0,
};

// Control inputs
const keys = {};
const touchCtrl = { pitch: 0, roll: 0, active: false };
let qaOverrideCtrl = null;

function showCallout(text, kind = "good", dur = 1.6) {
  const el = $("calloutText");
  el.textContent = text;
  el.classList.remove("warn", "danger");
  if (kind === "warn") el.classList.add("warn");
  if (kind === "danger") el.classList.add("danger");
  el.classList.add("show");
  sim.calloutTimer = dur;
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

// Load mission + aircraft into WebGL scene
function loadSession(launchImmediately = false) {
  if (opts.mode === "freeflight" && FF) {
    loadFreeFlightPreview();
    return;
  }
  const useDaily = opts.daily;
  activeMission = getMission(useDaily ? DAILY.mission : opts.mission);
  activeCraft = getAircraftSpec(useDaily ? DAILY.aircraft : opts.aircraft);
  activeWeather = opts.weather === "default" ? activeMission.defaultWeather : opts.weather;
  activeWindKts = useDaily
    ? DAILY.wind
    : opts.wind === "default"
    ? activeMission.defaultWind
    : Number(opts.wind);
  windDirSign = activeMission.id === "bush" || activeMission.id === "storm" ? -1 : 1;

  // Cleanup previous sky/world/craft
  if (skyObj) {
    scene.remove(skyObj.skyMesh);
    if (skyObj.envRT) skyObj.envRT.dispose();
  }
  if (worldObj) scene.remove(worldObj.group);
  if (craftObj) scene.remove(craftObj.root);
  for (const s of smokePool) scene.remove(s.mesh);
  smokePool.length = 0;

  // Sky + HDR PMREM Env
  skyObj = createSkyAndEnv(renderer, activeWeather);
  scene.add(skyObj.skyMesh);
  scene.environment = skyObj.envMap;
  scene.fog = new THREE.FogExp2(skyObj.cfg.fogColor, skyObj.cfg.fogDensity);
  renderer.toneMappingExposure = skyObj.cfg.exposure;

  hemiLight.color.setHex(skyObj.cfg.hemiSky);
  hemiLight.groundColor.setHex(skyObj.cfg.hemiGround);
  hemiLight.intensity = skyObj.cfg.hemiIntensity;
  sunLight.color.copy(skyObj.cfg.sunColor);
  sunLight.intensity = skyObj.cfg.sunIntensity;

  // World & Aircraft
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), opts.quality === "ultra" ? 8 : 4);
  worldObj = buildWorld(activeMission, activeWeather, maxAniso);
  scene.add(worldObj.group);

  craftObj = buildAircraftModel(activeCraft.id);
  scene.add(craftObj.root);

  resetFlight(launchImmediately);
  updateHudLabels();
}

function resetFlight(startFlying = true) {
  sim.phase = startFlying ? "approach" : "menu";
  sim.onGround = false;
  sim.touchdownRecorded = false;
  sim.touchdownData = null;
  sim.chuteDeployed = false;
  sim.wireCaught = 0;
  sim.brakes = false;
  sim.gearDown = true;
  sim.gearAnim = 1.0;
  sim.flapsStage = activeCraft.isGlider ? 0 : 1;
  sim.tiltTarget = activeCraft.isTiltrotor ? 45 : 0;
  sim.tiltDeg = sim.tiltTarget;
  sim.gpwsCalled.clear();
  sim.cameraShake = 0;

  if (activeCraft.isGlider) {
    // Space Shuttle: steep ~18 deg outer glideslope
    sim.x = 0;
    sim.z = 1150;
    sim.y = activeMission.deckElevation + 325;
    sim.speedKts = 215;
    sim.throttle = 0.0; // acts as speedbrake
    sim.pitch = -0.18;
  } else if (activeCraft.isHeli) {
    // Apache: closer tactical hover approach
    sim.x = 0;
    sim.z = 360;
    sim.y = activeMission.deckElevation + 68;
    sim.speedKts = 56;
    sim.throttle = 0.50; // collective hover midpoint
    sim.pitch = -0.05;
  } else {
    sim.x = 0;
    sim.z = activeMission.isCarrier ? 760 : 880;
    sim.y = activeMission.deckElevation + (activeMission.isCarrier ? 95 : 108);
    sim.speedKts = activeCraft.approachKts;
    sim.throttle = 0.56;
    sim.pitch = -0.04;
  }
  sim.roll = 0;
  sim.yaw = 0;
  const mps = sim.speedKts * 0.5144;
  sim.vx = 0;
  sim.vy = activeCraft.isGlider ? -24 : -3.5;
  sim.vz = -mps;

  if (craftObj && craftObj.anim.dragChute) {
    craftObj.anim.dragChute.visible = false;
  }

  $("debriefOverlay").classList.add("hidden");
  if (startFlying) {
    $("menuOverlay").classList.add("hidden");
    AudioSys.resume();
    showCallout(
      activeCraft.isGlider
        ? "SHUTTLE FINAL · STEEP GLIDE"
        : activeCraft.isHeli
        ? "APACHE VTOL · HOVER APPROACH"
        : activeMission.isCarrier
        ? "CALL THE BALL · USS HORIZON"
        : "CLEARED TO LAND · RWY 27",
      "good",
      2.2
    );
  }
  syncMobileSwitches();
}

function updateHudLabels() {
  if (opts.mode === "freeflight" && FF) { updateFFHudLabels(); syncMobileSwitches(); return; }
  $("btnRestart").textContent = "↻";
  $("btnRestart").title = "Instant Restart (R)";
  $("keysHint").textContent = "W/S Pitch · A/D Roll · Shift/Ctrl Throttle · F Flaps · G Gear · B Brake · T Osprey Tilt · C Cam · R Restart";
  const dailyTag = opts.daily ? "★ DAILY · " : "";
  $("hudMissionName").textContent = dailyTag + activeMission.name;
  $("hudCraftName").textContent = `${activeCraft.short} · ${opts.assist === "pro" ? "PRO +15%" : "ASSIST"}`;
  $("windText").textContent = `${activeWindKts} kt`;
  $("windArrow").textContent = activeWindKts === 0 ? "•" : windDirSign > 0 ? "→" : "←";
  $("btnCam").textContent = opts.camera === "cockpit" ? "HUD" : "CHASE";
  $("btnCam").classList.toggle("active", opts.camera === "cockpit");
  $("btnMute").textContent = opts.muted ? "🔇" : "🔊";
  $("thrTag").textContent = activeCraft.isHeli ? "COLL" : activeCraft.isGlider ? "SBRK" : "THR";
  $("swTilt").classList.toggle("hidden", !activeCraft.isTiltrotor);
  syncMobileSwitches();
}

function syncMobileSwitches() {
  if (FF && FF.isShown() && (FF.ff.active || FF.ff.preview)) {
    syncFFSwitches();
    return;
  }
  const gBtn = $("swGear");
  gBtn.classList.toggle("on", sim.gearDown);
  gBtn.classList.toggle("danger", !sim.gearDown);
  gBtn.firstElementChild.textContent = sim.gearDown ? "GEAR ↓" : "GEAR ↑";

  const fBtn = $("swFlaps");
  const fDeg = [0, 15, 30][sim.flapsStage];
  fBtn.classList.toggle("on", sim.flapsStage === 2);
  fBtn.classList.toggle("amber", sim.flapsStage === 1);
  fBtn.firstElementChild.textContent = activeCraft.isGlider ? `SBRK ${sim.flapsStage * 50}%` : `FLAP ${fDeg}`;

  const bBtn = $("swBrake");
  bBtn.classList.toggle("danger", sim.brakes);
  bBtn.firstElementChild.textContent = sim.brakes ? "BRK ON" : "BRAKE";

  const tBtn = $("swTilt");
  tBtn.classList.toggle("on", sim.tiltTarget === 90);
  tBtn.classList.toggle("amber", sim.tiltTarget === 45);
  tBtn.firstElementChild.textContent = `TILT ${sim.tiltTarget}°`;

  const cBtn = $("swCamMob");
  cBtn.classList.toggle("on", opts.camera === "cockpit");
  cBtn.firstElementChild.textContent = opts.camera === "cockpit" ? "HUD ON" : "COCKPIT";

  // Update throttle visual
  const pct = Math.round(sim.throttle * 100);
  $("thrFill").style.height = pct + "%";
  $("thrKnob").style.bottom = pct + "%";
  $("thrPct").textContent = pct + "%";
}

function syncFFSwitches() {
  const f = FF.ff;
  const c = getAircraftSpec(opts.aircraft);
  const gBtn = $("swGear");
  gBtn.classList.toggle("on", f.gearDown);
  gBtn.classList.toggle("danger", !f.gearDown);
  gBtn.firstElementChild.textContent = f.gearDown ? "GEAR ↓" : "GEAR ↑";
  const fBtn = $("swFlaps");
  fBtn.classList.toggle("on", f.flaps === 2);
  fBtn.classList.toggle("amber", f.flaps === 1);
  fBtn.firstElementChild.textContent = c.isGlider ? "SBRK " + f.flaps * 50 + "%" : "FLAP " + [0, 15, 30][f.flaps];
  const bBtn = $("swBrake");
  bBtn.classList.toggle("danger", f.brakes);
  bBtn.firstElementChild.textContent = f.brakes ? "BRK ON" : "BRAKE";
  const tBtn = $("swTilt");
  tBtn.classList.toggle("hidden", !(c.isTiltrotor || c.isGlider));
  tBtn.classList.toggle("on", c.isGlider ? f.rocket : f.tiltTarget === 90);
  tBtn.classList.toggle("amber", c.isTiltrotor && f.tiltTarget === 45);
  tBtn.firstElementChild.textContent = c.isGlider ? (f.rocket ? "ROCKET ON" : "ROCKET") : "TILT " + f.tiltTarget + "°";
  const pct = Math.round(f.throttle * 100);
  $("thrFill").style.height = pct + "%";
  $("thrKnob").style.bottom = pct + "%";
  $("thrPct").textContent = pct + "%";
}

// Actions
function toggleGear() {
  if (ffSession) { FF.toggleGear(); return; }
  if (sim.onGround) return;
  sim.gearDown = !sim.gearDown;
  AudioSys.beep(sim.gearDown ? 520 : 380, 0.1, "triangle", 0.08);
  showCallout(sim.gearDown ? "LANDING GEAR DOWN" : "LANDING GEAR UP", sim.gearDown ? "good" : "warn", 1.2);
  syncMobileSwitches();
}

function cycleFlaps() {
  if (ffSession) { FF.cycleFlaps(); return; }
  sim.flapsStage = (sim.flapsStage + 1) % 3;
  AudioSys.beep(440 + sim.flapsStage * 110, 0.08, "sine", 0.07);
  const lbl = activeCraft.isGlider
    ? `SPEEDBRAKE ${sim.flapsStage * 50}%`
    : `FLAPS ${[0, 15, 30][sim.flapsStage]}°`;
  showCallout(lbl, "good", 1.1);
  syncMobileSwitches();
}

function toggleTilt() {
  if (ffSession) { FF.toggleTiltOrRocket(); return; }
  if (!activeCraft.isTiltrotor) return;
  const steps = [0, 45, 90];
  const idx = (steps.indexOf(sim.tiltTarget) + 1) % steps.length;
  sim.tiltTarget = steps[idx];
  AudioSys.beep(320 + idx * 140, 0.12, "triangle", 0.08);
  const mode = sim.tiltTarget === 0 ? "AIRPLANE MODE" : sim.tiltTarget === 45 ? "CONVERSION" : "VTOL HOVER";
  showCallout(`NACELLES ${sim.tiltTarget}° · ${mode}`, "good", 1.4);
  syncMobileSwitches();
}

function toggleCamera() {
  if (ffSession) { FF.cycleCamera(); return; }
  opts.camera = opts.camera === "chase" ? "cockpit" : "chase";
  $("optCamera").value = opts.camera;
  saveOpts();
  updateHudLabels();
  showCallout(opts.camera === "cockpit" ? "COCKPIT HUD CAM" : "CHASE CAM", "good", 1.0);
}

// Scoring & Debrief
function finishLanding(outcome, reason = "") {
  if (sim.phase === "debrief") return;
  sim.phase = "debrief";
  AudioSys.updateEngine(0, 0, false, false, false);

  const td = sim.touchdownData || {
    sinkFpm: Math.round(Math.abs(sim.vy) * 196.85),
    centerErrM: Math.abs(sim.x),
    bankDeg: Math.abs((sim.roll * 180) / Math.PI),
    tdZ: sim.z,
    wire: sim.wireCaught,
    gearDown: sim.gearDown,
  };

  let total = 0;
  let grade = "CRASH";
  let gradeCls = "grade-fail";
  let medal = "💥";
  let title = reason || "CRASH LANDING";

  if (outcome === "success") {
    // 1. Smoothness (0..380)
    const sinkScore = Math.max(0, Math.round(380 - Math.max(0, td.sinkFpm - 90) * 0.72));
    // 2. Centerline (0..260)
    const centerScore = Math.max(0, Math.round(260 - td.centerErrM * 16));
    // 3. Touchdown Zone / Carrier Wire (0..220)
    let zoneScore = 180;
    if (activeMission.isCarrier) {
      zoneScore = td.wire === 3 ? 220 : td.wire === 2 || td.wire === 4 ? 190 : td.wire === 1 ? 160 : 175;
    } else {
      const idealZ = -Math.min(130, activeMission.runwayLength * 0.25);
      const zErr = Math.abs(td.tdZ - idealZ);
      zoneScore = Math.max(60, Math.round(220 - zErr * 0.85));
    }
    // 4. Bank & Attitude (0..140)
    const bankScore = Math.max(0, Math.round(140 - td.bankDeg * 9));

    total = Math.min(1000, sinkScore + centerScore + zoneScore + bankScore);
    if (opts.assist === "pro") total = Math.min(1000, Math.round(total * 1.15));

    if (total >= 900) { grade = "ACE LANDING"; gradeCls = "grade-ace"; medal = "🏆"; }
    else if (total >= 780) { grade = "GOLD MEDAL"; gradeCls = "grade-gold"; medal = "🥇"; }
    else if (total >= 620) { grade = "SILVER MEDAL"; gradeCls = "grade-silver"; medal = "🥈"; }
    else { grade = "BRONZE MEDAL"; gradeCls = "grade-bronze"; medal = "🥉"; }

    title = td.wire === 3 ? "OK-3 WIRE TRAP!" : td.sinkFpm <= 120 ? "BUTTER TOUCHDOWN!" : "SAFE TOUCHDOWN!";

    // Persist best score per mission & daily
    const key = opts.daily ? `daily_${DAILY.key}` : `${activeMission.id}`;
    if (!scores[key] || total > scores[key].score) {
      scores[key] = { score: total, medal, grade, craft: activeCraft.id };
      saveScores();
      renderMissionCards();
    }
  }

  $("dMedal").textContent = medal;
  $("debriefTitle").textContent = title;
  $("dScore").textContent = String(total);
  const gEl = $("dGrade");
  gEl.textContent = grade + (opts.assist === "pro" && outcome === "success" ? " · PRO +15%" : "");
  gEl.className = "grade-tag " + gradeCls;

  const sinkLabel = td.sinkFpm <= 120 ? `${td.sinkFpm} fpm · BUTTER!` : `${td.sinkFpm} fpm`;
  const zoneLabel = activeMission.isCarrier
    ? td.wire > 0
      ? `WIRE #${td.wire} ${td.wire === 3 ? "(OK-3!)" : ""}`
      : activeCraft.isHeli || (activeCraft.isTiltrotor && sim.tiltDeg > 60)
      ? "VTOL DECK LANDING"
      : "DECK ROLLOUT"
    : `${Math.round(Math.abs(td.tdZ))}m past threshold`;

  $("dRows").innerHTML = `
    <div class="s-row"><span>Aircraft &amp; Mission</span><strong>${activeCraft.short} · ${activeMission.short}</strong></div>
    <div class="s-row"><span>Touchdown Sink Rate</span><strong>${sinkLabel}</strong></div>
    <div class="s-row"><span>Centerline Offset</span><strong>${td.centerErrM.toFixed(1)} m</strong></div>
    <div class="s-row"><span>Touchdown Zone</span><strong>${zoneLabel}</strong></div>
    <div class="s-row"><span>Wing Bank Angle</span><strong>${td.bankDeg.toFixed(1)}°</strong></div>
    <div class="s-row"><span>Configuration</span><strong>${td.gearDown ? "Gear Down ✓" : "GEAR UP ✗"}</strong></div>
  `;

  sim.lastResult = { outcome, total, grade, medal, title, td };
  $("debriefOverlay").classList.remove("hidden");
}

// Physics Step
function stepPhysics(dt) {
  sim.time += dt;

  // Carrier deck wave heave
  sim.deckHeave = activeMission.isCarrier ? Math.sin(sim.time * 0.9) * 0.55 : 0;
  if (worldObj && worldObj.carrierGroup) {
    worldObj.carrierGroup.position.y = sim.deckHeave;
    worldObj.carrierGroup.rotation.x = Math.cos(sim.time * 0.9) * 0.008;
  }

  // Ocean & Sky animations
  if (worldObj && worldObj.oceanMat) {
    worldObj.oceanMat.uniforms.uTime.value = sim.time;
  }
  if (worldObj && worldObj.alsLights.length) {
    const idx = Math.floor(sim.time * 12) % worldObj.alsLights.length;
    for (let i = 0; i < worldObj.alsLights.length; i++) {
      worldObj.alsLights[i].scale.setScalar(i === worldObj.alsLights.length - 1 - idx ? 1.85 : 0.9);
    }
  }
  if (worldObj && worldObj.windsock) {
    const sway = Math.sin(sim.time * (2.5 + activeWindKts * 0.15)) * 0.14;
    const droop = Math.max(0.05, 0.75 - activeWindKts * 0.032);
    worldObj.windsock.sockPivot.rotation.y = (windDirSign > 0 ? 0 : Math.PI) + sway;
    worldObj.windsock.sockPivot.rotation.z = -droop;
  }

  // Storm lightning & rain
  if (activeWeather === "storm" && skyObj) {
    sim.lightningTimer -= dt;
    if (sim.lightningTimer <= 0) {
      sim.lightningFlash = 1.0;
      sim.lightningTimer = 4.5 + Math.random() * 6.5;
    }
    sim.lightningFlash = Math.max(0, sim.lightningFlash - dt * 3.8);
    skyObj.skyMat.uniforms.uLightning.value = sim.lightningFlash;
    if (worldObj && worldObj.rainPoints) {
      worldObj.rainPoints.position.set(sim.x, sim.y, sim.z);
      const p = worldObj.rainPoints.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let ry = p.getY(i) - dt * 95;
        if (ry < -55) ry = 55;
        p.setY(i, ry);
      }
      p.needsUpdate = true;
    }
  }

  // Smoke particles
  for (let i = smokePool.length - 1; i >= 0; i--) {
    const s = smokePool[i];
    s.life -= dt * 0.85;
    if (s.life <= 0) {
      scene.remove(s.mesh);
      smokePool.splice(i, 1);
      continue;
    }
    s.mesh.position.x += s.vx * dt;
    s.mesh.position.y += s.vy * dt;
    s.mesh.position.z += s.vz * dt;
    s.mesh.scale.addScalar(dt * 2.4);
    s.mesh.material.opacity = s.life * 0.5;
  }

  // Callout timer
  if (sim.calloutTimer > 0) {
    sim.calloutTimer -= dt;
    if (sim.calloutTimer <= 0) $("calloutText").classList.remove("show");
  }

  // Animate aircraft rotors/fans/gear/nacelles even on menu
  animateAircraftVisuals(dt);

  if (sim.phase === "menu" || sim.phase === "debrief") {
    AudioSys.updateEngine(0, 0, false, false, false);
    return;
  }

  // Read player inputs
  let inPitch = 0;
  let inRoll = 0;
  if (keys["KeyW"] || keys["ArrowUp"]) inPitch -= 1;
  if (keys["KeyS"] || keys["ArrowDown"]) inPitch += 1;
  if (keys["KeyA"] || keys["ArrowLeft"]) inRoll -= 1;
  if (keys["KeyD"] || keys["ArrowRight"]) inRoll += 1;
  if (touchCtrl.active) {
    inPitch = touchCtrl.pitch;
    inRoll = touchCtrl.roll;
  }
  if (qaOverrideCtrl) {
    if (typeof qaOverrideCtrl.pitch === "number") inPitch = qaOverrideCtrl.pitch;
    if (typeof qaOverrideCtrl.roll === "number") inRoll = qaOverrideCtrl.roll;
    if (typeof qaOverrideCtrl.throttle === "number") sim.throttle = qaOverrideCtrl.throttle;
    if (typeof qaOverrideCtrl.brake === "boolean") sim.brakes = qaOverrideCtrl.brake;
  }

  if (opts.invertPitch) inPitch = -inPitch;

  if (keys["ShiftLeft"] || keys["ShiftRight"] || keys["KeyE"]) {
    sim.throttle = Math.min(1, sim.throttle + dt * 0.55);
    syncMobileSwitches();
  }
  if (keys["ControlLeft"] || keys["ControlRight"] || keys["KeyQ"]) {
    sim.throttle = Math.max(0, sim.throttle - dt * 0.55);
    syncMobileSwitches();
  }

  // Smooth Osprey nacelle tilt
  const tiltDiff = sim.tiltTarget - sim.tiltDeg;
  sim.tiltDeg += Math.sign(tiltDiff) * Math.min(Math.abs(tiltDiff), dt * 42);
  const vtolBlend = activeCraft.isHeli ? 1.0 : activeCraft.isTiltrotor ? sim.tiltDeg / 90 : 0.0;

  const deckY = activeMission.deckElevation + sim.deckHeave;
  const agl = Math.max(0, sim.y - activeCraft.gearHeight - deckY);

  if (!sim.onGround) {
    // Pitch & Roll response
    const pRate = activeCraft.pitchRate;
    const rRate = activeCraft.rollRate;
    sim.pitch = THREE.MathUtils.clamp(sim.pitch + inPitch * pRate * dt * 0.85, -0.45, 0.42);
    sim.roll = THREE.MathUtils.clamp(sim.roll - inRoll * rRate * dt * 1.15, -0.82, 0.82);

    // Gentle self-leveling in Assisted mode when stick neutral
    if (opts.assist === "assisted" && Math.abs(inRoll) < 0.05) {
      sim.roll *= Math.pow(0.22, dt);
    }
    if (opts.assist === "assisted" && Math.abs(inPitch) < 0.05 && vtolBlend > 0.65) {
      sim.pitch *= Math.pow(0.3, dt);
    }

    // Crosswind + turbulence
    const gust = Math.sin(sim.time * 1.7) * 0.25 + Math.cos(sim.time * 3.1) * 0.15;
    const windMps = activeWindKts * 0.5144 * (1 + (opts.assist === "pro" ? gust * 1.35 : gust * 0.6));
    const crossForceX = windDirSign * windMps * 0.36;

    if (vtolBlend >= 0.55) {
      // Helicopter / Osprey VTOL Hover Physics
      const hoverLift = (sim.throttle - 0.5) * 28.0; // 0.50 = steady hover
      const fwdThrust = -Math.sin(sim.pitch) * 32.0;
      const latThrust = -Math.sin(sim.roll) * 26.0;

      sim.vz += (-Math.max(0, (1 - vtolBlend) * 14) + fwdThrust - sim.vz * 0.65) * dt;
      sim.vx += (latThrust + crossForceX * 0.45 - sim.vx * 0.85) * dt;
      sim.vy += (hoverLift - sim.vy * 1.65 - activeMission.downdraft * 0.5) * dt;
      sim.speedKts = Math.hypot(sim.vx, sim.vz) / 0.5144;
    } else {
      // Fixed-Wing / Space Shuttle Aerodynamics
      const flapDrag = sim.flapsStage * 0.008 + (activeCraft.isGlider ? sim.throttle * 0.025 : 0);
      const gearDrag = sim.gearDown ? 0.004 : 0;
      const totalDrag = activeCraft.drag + flapDrag + gearDrag;

      // Assisted autothrottle gently trims near approach speed if player isn't touching throttle
      let effThrottle = sim.throttle;
      if (opts.assist === "assisted" && !activeCraft.isGlider) {
        const targetKts = activeCraft.approachKts - sim.flapsStage * 7;
        effThrottle = THREE.MathUtils.clamp(sim.throttle + (targetKts - sim.speedKts) * 0.006, 0, 1);
      }

      const thrustAcc = activeCraft.isGlider ? 0 : effThrottle * activeCraft.accel;
      const gravityPitch = -Math.sin(sim.pitch) * 9.81 * 1.6;
      const speedMps = Math.max(25, sim.speedKts * 0.5144);
      const dragAcc = totalDrag * speedMps * 0.82;

      const newMps = THREE.MathUtils.clamp(
        speedMps + (thrustAcc + gravityPitch - dragAcc) * dt,
        activeCraft.minKts * 0.5144,
        activeCraft.maxKts * 0.5144
      );
      sim.speedKts = newMps / 0.5144;

      // Banking turns heading / lateral path
      sim.yaw += Math.sin(sim.roll) * 0.42 * dt;
      sim.yaw = THREE.MathUtils.clamp(sim.yaw, -0.55, 0.55);

      const flapLift = sim.flapsStage * 0.08;
      const effStall = activeCraft.stallKts - sim.flapsStage * 8;
      const stallPenalty = sim.speedKts < effStall ? (effStall - sim.speedKts) * 0.45 : 0;

      const targetVy =
        Math.sin(sim.pitch) * newMps * 0.72 +
        (flapLift * 14 - 3.6 - (activeCraft.isGlider ? 10.5 : 0)) -
        stallPenalty -
        activeMission.downdraft;

      sim.vy += (targetVy - sim.vy) * Math.min(1, dt * 3.2);
      sim.vz = -Math.cos(sim.yaw) * newMps;
      sim.vx = -Math.sin(sim.yaw) * newMps + crossForceX;
    }

    sim.x += sim.vx * dt;
    sim.y += sim.vy * dt;
    sim.z += sim.vz * dt;

    // GPWS Altitude Callouts & Warnings
    const altFt = Math.round(agl * 3.28084);
    for (const mark of [100, 50, 30, 10]) {
      if (altFt <= mark && altFt > mark - 8 && !sim.gpwsCalled.has(mark)) {
        sim.gpwsCalled.add(mark);
        AudioSys.beep(660 + (100 - mark) * 2.5, 0.07, "sine", 0.07);
        showCallout(String(mark), "good", 0.85);
      }
    }
    if (altFt < 150 && !sim.gearDown && sim.vy < -1.5 && !sim.gpwsCalled.has("gear")) {
      sim.gpwsCalled.add("gear");
      AudioSys.beep(980, 0.25, "sawtooth", 0.14);
      showCallout("TOO LOW — GEAR! (PRESS G)", "danger", 2.0);
    }

    // Check Ground / Water / Deck Contact
    const onStripZ = sim.z <= 12 && sim.z >= -activeMission.runwayLength - 14;
    const onStripX = Math.abs(sim.x) <= activeMission.runwayWidth * 0.5 + 3.5;
    const groundElev = onStripZ && onStripX ? deckY : activeMission.isCarrier ? 0 : 0;

    if (sim.y - activeCraft.gearHeight <= groundElev) {
      sim.y = groundElev + activeCraft.gearHeight;
      const sinkFpm = Math.round(Math.abs(Math.min(0, sim.vy)) * 196.85);
      const bankDeg = Math.abs((sim.roll * 180) / Math.PI);

      // Splashdown / Off-runway check
      if (!onStripZ || !onStripX) {
        AudioSys.touchdownSound(true, false);
        spawnSmoke(sim.x, groundElev, sim.z, 14);
        finishLanding("crash", activeMission.isCarrier ? "MISSED CARRIER DECK!" : "OFF-RUNWAY IMPACT!");
        return;
      }
      // Gear-up belly crash check
      if (!sim.gearDown) {
        AudioSys.touchdownSound(true, false);
        spawnSmoke(sim.x, deckY, sim.z, 16);
        finishLanding("crash", "BELLY LANDING — GEAR WAS UP!");
        return;
      }
      // Hard landing / wing strike check
      if (sinkFpm > 780 || bankDeg > 20) {
        AudioSys.touchdownSound(true, false);
        spawnSmoke(sim.x, deckY, sim.z, 16);
        finishLanding("crash", bankDeg > 20 ? "WING STRIKE ON TOUCHDOWN!" : `HARD IMPACT (${sinkFpm} FPM)!`);
        return;
      }

      // Valid Touchdown!
      sim.onGround = true;
      sim.vy = 0;
      sim.roll = 0;
      sim.pitch = Math.max(0, sim.pitch * 0.35);
      sim.cameraShake = Math.min(1.0, sinkFpm / 450);

      // Check Carrier Arresting Wires (#1: -38, #2: -52, #3: -66, #4: -80)
      let caughtWire = 0;
      if (activeMission.isCarrier && (activeCraft.hasTailhook || sim.z < -25 && sim.z > -95)) {
        const wires = [-38, -52, -66, -80];
        let bestD = 999;
        wires.forEach((wz, idx) => {
          const d = Math.abs(sim.z - wz);
          if (d < bestD && d < 14) { bestD = d; caughtWire = idx + 1; }
        });
      }
      sim.wireCaught = caughtWire;

      sim.touchdownData = {
        sinkFpm,
        centerErrM: Math.abs(sim.x),
        bankDeg,
        tdZ: sim.z,
        wire: caughtWire,
        gearDown: true,
      };

      // Space Shuttle drag chute!
      if (activeCraft.hasDragChute && craftObj.anim.dragChute) {
        sim.chuteDeployed = true;
        craftObj.anim.dragChute.visible = true;
      }

      spawnSmoke(sim.x, deckY, sim.z, 10);
      AudioSys.touchdownSound(false, caughtWire > 0);
      showCallout(
        caughtWire === 3
          ? "WIRE #3 · OK-3 TRAP!"
          : caughtWire > 0
          ? `WIRE #${caughtWire} TRAP!`
          : sim.chuteDeployed
          ? "TOUCHDOWN · DRAG CHUTE DEPLOYED!"
          : sinkFpm <= 120
          ? `BUTTER! ${sinkFpm} FPM — BRAKE (B)`
          : `TOUCHDOWN ${sinkFpm} FPM — BRAKE (B)`,
        "good",
        2.5
      );
      sim.phase = "rollout";
      sim.brakes = true; // Auto-arm autobrake assist on rollout for smooth feel
      syncMobileSwitches();
    }
  } else {
    // Ground Rollout & Braking
    sim.y = deckY + activeCraft.gearHeight;
    sim.pitch *= Math.pow(0.08, dt);
    sim.roll *= Math.pow(0.05, dt);

    const brakeDecel =
      (sim.wireCaught > 0 ? 68 : 14) +
      (sim.brakes ? 18 : 0) +
      (activeCraft.hasReversers ? 10 : 0) +
      (sim.chuteDeployed ? 22 : 0) +
      (vtolBlend > 0.6 ? 25 : 0);

    const spd = Math.max(0, -sim.vz - brakeDecel * dt);
    sim.vz = -spd;
    sim.speedKts = spd / 0.5144;
    sim.vx = (-inRoll * 8 - sim.x * 0.25) * Math.min(1, spd / 20);
    sim.x += sim.vx * dt;
    sim.z += sim.vz * dt;

    if (sim.z < -activeMission.runwayLength - 18) {
      finishLanding("crash", activeMission.isCarrier ? "BOLTERED OFF THE BOW!" : "OVERRAN END OF RUNWAY!");
      return;
    }
    if (sim.speedKts <= 4) {
      finishLanding("success");
      return;
    }
  }

  // Update PAPI & Carrier Meatball
  const distToAim = Math.max(10, sim.z + 85);
  const glideAngleDeg = (Math.atan2(agl, distToAim) * 180) / Math.PI;
  const idealGlide = activeCraft.isGlider ? 16 : 3.4;

  if (worldObj && worldObj.papi.length === 4) {
    const thresholds = [idealGlide - 1.2, idealGlide - 0.4, idealGlide + 0.4, idealGlide + 1.2];
    for (let i = 0; i < 4; i++) {
      worldObj.papi[i].color.setHex(glideAngleDeg > thresholds[i] ? 0xffffff : 0xff2b3a);
    }
  }
  if (worldObj && worldObj.meatball) {
    const err = THREE.MathUtils.clamp((glideAngleDeg - idealGlide) * 0.65, -2.0, 2.0);
    worldObj.meatball.mesh.position.y = worldObj.meatball.baseY + err;
    worldObj.meatball.mat.color.setHex(err < -1.1 ? 0xff2b3a : 0xffaa00);
  }

  // Audio update
  AudioSys.updateEngine(sim.throttle, sim.speedKts, activeCraft.isHeli || sim.tiltDeg > 55, activeCraft.isGlider, true);
}

function animateAircraftVisuals(dt) {
  if (!craftObj) return;
  const { root, anim } = craftObj;
  const inFF = !!(FF && FF.isShown());
  const gearDown = inFF ? FF.ff.gearDown : sim.gearDown;
  const flapsStage = inFF ? FF.ff.flaps : sim.flapsStage;
  const throttle = inFF ? FF.ff.throttle : sim.throttle;
  const onGround = inFF ? FF.ff.onGround : sim.onGround;
  const tiltDeg = inFF ? FF.ff.tiltDeg : sim.tiltDeg;
  if (!inFF) {
    root.position.set(sim.x, sim.y, sim.z);
    root.rotation.order = "YXZ";
    root.rotation.set(sim.pitch, sim.yaw, sim.roll);
  }

  // Gear retract/deploy animation
  const gTarget = gearDown ? 1 : 0;
  sim.gearAnim += (gTarget - sim.gearAnim) * Math.min(1, dt * 6);
  anim.gearGroup.scale.y = Math.max(0.01, sim.gearAnim);
  anim.gearGroup.visible = sim.gearAnim > 0.05;

  // Flaps deflection
  for (const fl of anim.flaps) {
    fl.rotation.x = flapsStage * 0.28;
  }

  // Shuttle split-rudder speedbrake
  if (anim.speedbrakeL && anim.speedbrakeR) {
    const open = (flapsStage * 0.35 + throttle * 0.65) * 0.45;
    anim.speedbrakeL.rotation.y = open;
    anim.speedbrakeR.rotation.y = -open;
  }

  // Rotors & turbofan blades
  for (const r of anim.rotors) {
    r.mesh.rotation[r.axis] += r.speed * dt;
  }
  for (const f of anim.fans) {
    f.rotation.z += (12 + throttle * 28) * dt;
  }

  // F/A-18 Afterburners
  for (const ab of anim.afterburners) {
    const active = throttle > 0.72 && (!onGround || inFF);
    ab.visible = active;
    if (active) {
      const pulse = 0.85 + Math.random() * 0.35;
      ab.scale.set(1, (throttle - 0.65) * 3.2 * pulse, 1);
    }
  }

  // F/A-18 Tailhook
  if (anim.tailhook) {
    const deploy = inFF ? (gearDown && !onGround ? 0.65 : FF.ff.hookDown ? 0.65 : 0.05) : activeMission.isCarrier && sim.gearDown ? 0.65 : 0.05;
    anim.tailhook.rotation.x += (deploy - anim.tailhook.rotation.x) * Math.min(1, dt * 5);
  }

  // V-22 Osprey Nacelles (0 deg = forward, 90 deg = upright VTOL)
  for (const nac of anim.nacelles) {
    nac.rotation.x = (tiltDeg * Math.PI) / 180;
  }

  // Strobe flash
  if (anim.strobe) {
    anim.strobe.visible = Math.floor(sim.time * 2.5) % 2 === 0;
  }

  // Sun shadow frustum tracks aircraft
  const skyRef = inFF && FF.ff.sky ? FF.ff.sky : skyObj;
  const px = inFF ? FF.ff.pos.x : sim.x, py = inFF ? FF.ff.pos.y : sim.y, pz = inFF ? FF.ff.pos.z : sim.z;
  const sunOff = skyRef ? skyRef.cfg.sunDir.clone().multiplyScalar(140) : new THREE.Vector3(60, 80, -90);
  sunLight.position.set(px + sunOff.x, py + sunOff.y, pz + sunOff.z);
  sunLight.target.position.set(px, py, pz);
  sunLight.target.updateMatrixWorld();
}

// Camera Rig
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();

function updateCamera(dt) {
  sim.cameraShake = Math.max(0, sim.cameraShake - dt * 2.4);
  const shakeX = (Math.random() - 0.5) * sim.cameraShake * 0.7;
  const shakeY = (Math.random() - 0.5) * sim.cameraShake * 0.7;

  if (sim.phase === "menu") {
    // Cinematic orbital showcase of selected aircraft approaching mission
    const a = sim.time * 0.28;
    const dist = activeCraft.chaseOffset[2] * 1.15;
    camera.position.set(
      sim.x + Math.sin(a) * dist,
      sim.y + activeCraft.chaseOffset[1] * 0.85,
      sim.z + Math.cos(a) * dist
    );
    camera.lookAt(sim.x, sim.y, sim.z - 20);
    return;
  }

  if (opts.camera === "cockpit") {
    const [cx, cy, cz] = activeCraft.cockpitOffset;
    const localPos = new THREE.Vector3(cx, cy, cz).applyEuler(new THREE.Euler(sim.pitch, sim.yaw, sim.roll, "YXZ"));
    camera.position.set(sim.x + localPos.x + shakeX * 0.3, sim.y + localPos.y + shakeY * 0.3, sim.z + localPos.z);
    const fwd = new THREE.Vector3(0, 0, -120).applyEuler(new THREE.Euler(sim.pitch, sim.yaw, sim.roll, "YXZ"));
    camera.lookAt(camera.position.x + fwd.x, camera.position.y + fwd.y, camera.position.z + fwd.z);
    camera.rotation.z = sim.roll;
  } else {
    const [ox, oy, oz] = activeCraft.chaseOffset;
    const targetPos = new THREE.Vector3(
      sim.x + Math.sin(sim.yaw) * oz + shakeX,
      sim.y + oy + shakeY,
      sim.z + Math.cos(sim.yaw) * oz
    );
    camPos.lerp(targetPos, Math.min(1, dt * 8));
    camera.position.copy(camPos);
    camLook.set(sim.x, sim.y + 1.0, sim.z - 42);
    camera.lookAt(camLook);
  }
}

// Cockpit Glass HUD & Telemetry Renderer
function drawHudOverlay() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  hudCtx.clearRect(0, 0, w, h);

  const deckY = activeMission.deckElevation + sim.deckHeave;
  const aglFt = Math.max(0, Math.round((sim.y - activeCraft.gearHeight - deckY) * 3.28084));
  const vsFpm = Math.round(sim.vy * 196.85);
  const distNm = Math.max(0, sim.z / 1852).toFixed(2);

  // Update DOM telemetry strip
  $("tSpd").textContent = Math.round(sim.speedKts);
  $("tAlt").textContent = aglFt;
  const vsEl = $("tVs");
  vsEl.textContent = (vsFpm > 0 ? "+" : "") + vsFpm;
  vsEl.className = "telem-val " + (vsFpm < -850 ? "danger" : vsFpm < -550 ? "warn" : "good");
  $("tDist").textContent = sim.z > 0 ? distNm + "nm" : "RWY";
  const cfgEl = $("tCfg");
  const fDeg = [0, 15, 30][sim.flapsStage];
  cfgEl.textContent = `${sim.gearDown ? "G↓" : "G↑"} ${activeCraft.isTiltrotor ? `T${Math.round(sim.tiltDeg)}°` : `F${fDeg}`}`;
  cfgEl.className = "telem-val " + (!sim.gearDown && aglFt < 180 ? "danger" : "good");

  if (opts.camera !== "cockpit" || sim.phase === "menu") return;

  // Draw crisp green fighter/airliner glass HUD
  const cx = w * 0.5;
  const cy = h * 0.48;
  hudCtx.save();
  hudCtx.strokeStyle = "rgba(56, 255, 140, 0.88)";
  hudCtx.fillStyle = "rgba(56, 255, 140, 0.92)";
  hudCtx.lineWidth = 1.8;
  hudCtx.font = "700 12px ui-monospace, monospace";

  // Artificial Horizon & Pitch Ladder
  hudCtx.save();
  hudCtx.translate(cx, cy);
  hudCtx.rotate(-sim.roll);
  const pitchPx = (sim.pitch * 180 / Math.PI) * 7.5;
  for (let deg = -20; deg <= 20; deg += 5) {
    const y = -deg * 7.5 + pitchPx;
    if (Math.abs(y) > h * 0.28) continue;
    const hw = deg === 0 ? 96 : 42;
    if (deg < 0) hudCtx.setLineDash([6, 4]);
    else hudCtx.setLineDash([]);
    hudCtx.beginPath();
    hudCtx.moveTo(-hw, y);
    hudCtx.lineTo(-18, y);
    hudCtx.moveTo(18, y);
    hudCtx.lineTo(hw, y);
    hudCtx.stroke();
    if (deg !== 0) {
      hudCtx.fillText(String(deg), hw + 6, y + 4);
    }
  }
  hudCtx.setLineDash([]);
  hudCtx.restore();

  // Flight Path Vector (Velocity Vector)
  const fpvY = cy - (sim.vy / Math.max(15, Math.abs(sim.vz))) * 180;
  const fpvX = cx + (sim.vx / Math.max(15, Math.abs(sim.vz))) * 160;
  hudCtx.beginPath();
  hudCtx.arc(fpvX, fpvY, 8, 0, Math.PI * 2);
  hudCtx.moveTo(fpvX - 18, fpvY); hudCtx.lineTo(fpvX - 8, fpvY);
  hudCtx.moveTo(fpvX + 8, fpvY); hudCtx.lineTo(fpvX + 18, fpvY);
  hudCtx.moveTo(fpvX, fpvY - 8); hudCtx.lineTo(fpvX, fpvY - 15);
  hudCtx.stroke();

  // Airspeed Tape (Left) & Altitude Tape (Right)
  const tapeOffset = Math.min(210, w * 0.32);
  hudCtx.strokeRect(cx - tapeOffset - 54, cy - 14, 54, 28);
  hudCtx.fillText(`${Math.round(sim.speedKts)} KT`, cx - tapeOffset - 48, cy + 4);

  hudCtx.strokeRect(cx + tapeOffset, cy - 14, 62, 28);
  hudCtx.fillText(`${aglFt} FT`, cx + tapeOffset + 6, cy + 4);

  // Localizer & Glideslope Diamonds
  const locErr = THREE.MathUtils.clamp(-sim.x / 60, -1, 1);
  hudCtx.beginPath();
  hudCtx.moveTo(cx - 70, cy + 125); hudCtx.lineTo(cx + 70, cy + 125);
  hudCtx.stroke();
  hudCtx.fillRect(cx + locErr * 66 - 4, cy + 121, 8, 8);

  hudCtx.restore();
}

// Menu Rendering
function renderCraftCards() {
  const grid = $("craftGrid");
  grid.innerHTML = "";
  for (const c of AIRCRAFT_LIST) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "craft-card" + (!opts.daily && opts.aircraft === c.id ? " selected" : "");
    btn.innerHTML = `
      <div class="craft-top"><span class="craft-name">${c.name}</span><span class="craft-ico">${c.icon}</span></div>
      <div class="craft-role">${c.role}</div>
      <span class="craft-tag">${c.tag}</span>
    `;
    btn.addEventListener("click", () => {
      opts.daily = false;
      opts.aircraft = c.id;
      saveOpts();
      renderCraftCards();
      renderMissionCards();
      loadSession(false);
    });
    grid.appendChild(btn);
  }
  $("craftSpecHint").textContent = getAircraftSpec(opts.aircraft).role;
}

function renderMissionCards() {
  const grid = $("missionGrid");
  grid.innerHTML = "";
  for (const m of MISSIONS) {
    const best = scores[m.id];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mission-card" + (!opts.daily && opts.mission === m.id ? " selected" : "");
    btn.innerHTML = `
      <div class="m-head"><span class="m-name">${m.name}</span><span class="m-medal">${best ? `${best.medal} ${best.score}` : ""}</span></div>
      <div class="m-desc">${m.desc}</div>
    `;
    btn.addEventListener("click", () => {
      opts.daily = false;
      opts.mission = m.id;
      saveOpts();
      renderMissionCards();
      renderCraftCards();
      loadSession(false);
    });
    grid.appendChild(btn);
  }

  // Daily Challenge Card
  const dBest = scores[`daily_${DAILY.key}`];
  const dBtn = document.createElement("button");
  dBtn.type = "button";
  dBtn.className = "mission-card daily" + (opts.daily ? " selected" : "");
  dBtn.innerHTML = `
    <div class="m-head"><span class="m-name">★ Daily Challenge</span><span class="m-medal">${dBest ? `${dBest.medal} ${dBest.score}` : "NEW"}</span></div>
    <div class="m-desc">${DAILY.label}</div>
  `;
  dBtn.addEventListener("click", () => {
    opts.daily = true;
    saveOpts();
    renderMissionCards();
    renderCraftCards();
    loadSession(false);
  });
  grid.appendChild(dBtn);
  $("dailyDateLbl").textContent = DAILY.key;
}

function syncOptionsUI() {
  $("optCamera").value = opts.camera;
  $("optWeather").value = opts.weather;
  $("optWind").value = opts.wind;
  $("optAssist").value = opts.assist;
  $("optQuality").value = opts.quality;
  const inv = $("optInvert");
  inv.classList.toggle("on", opts.invertPitch);
  inv.textContent = opts.invertPitch ? "ON (Inverted)" : "OFF (Standard)";
}

// Event Wiring
$("optCamera").addEventListener("change", (e) => { opts.camera = e.target.value; saveOpts(); updateHudLabels(); });
$("optWeather").addEventListener("change", (e) => { opts.weather = e.target.value; saveOpts(); loadSession(false); });
$("optWind").addEventListener("change", (e) => { opts.wind = e.target.value; saveOpts(); loadSession(false); });
$("optAssist").addEventListener("change", (e) => { opts.assist = e.target.value; saveOpts(); updateHudLabels(); });
$("optQuality").addEventListener("change", (e) => { applyQuality(e.target.value); });
$("optInvert").addEventListener("click", () => {
  opts.invertPitch = !opts.invertPitch;
  saveOpts();
  syncOptionsUI();
});

$("btnLaunch").addEventListener("click", () => {
  if (opts.mode === "freeflight") launchFreeFlight();
  else loadSession(true);
});
$("btnMenu").addEventListener("click", () => {
  if (ffSession) { FF.setPaused(true); return; }
  openHangar();
});
$("btnCam").addEventListener("click", toggleCamera);
$("swCamMob").addEventListener("click", toggleCamera);
$("swGear").addEventListener("click", toggleGear);
$("swFlaps").addEventListener("click", cycleFlaps);
$("swTilt").addEventListener("click", toggleTilt);
$("swBrake").addEventListener("click", () => {
  if (ffSession) { FF.toggleBrake(); return; }
  sim.brakes = !sim.brakes;
  syncMobileSwitches();
});
$("btnRestart").addEventListener("click", () => {
  if (ffSession) { FF.setPaused(!FF.ff.paused); return; }
  resetFlight(true);
});
$("btnRetry").addEventListener("click", () => resetFlight(true));
$("btnDebriefMenu").addEventListener("click", () => {
  $("debriefOverlay").classList.add("hidden");
  $("menuOverlay").classList.remove("hidden");
  sim.phase = "menu";
});
$("btnNextMission").addEventListener("click", () => {
  opts.daily = false;
  const idx = (MISSIONS.findIndex((m) => m.id === activeMission.id) + 1) % MISSIONS.length;
  opts.mission = MISSIONS[idx].id;
  saveOpts();
  renderMissionCards();
  loadSession(true);
});
$("btnMute").addEventListener("click", () => {
  opts.muted = !opts.muted;
  saveOpts();
  updateHudLabels();
});

function cycleQuality() {
  const order = ["ultra", "high", "perf"];
  applyQuality(order[(order.indexOf(opts.quality) + 1) % order.length]);
}
$("btnQual").addEventListener("click", cycleQuality);
$("btnMenuQual").addEventListener("click", cycleQuality);

// Share Card
$("btnShare").addEventListener("click", () => {
  const r = sim.lastResult;
  if (!r) return;
  const txt = `✈️ Touchdown Pro · ${opts.daily ? `Daily (${DAILY.key})` : activeMission.short}\n${activeCraft.name}: ${r.medal} ${r.total}/1000 (${r.grade})\nSink: ${r.td.sinkFpm} fpm · Centerline: ${r.td.centerErrM.toFixed(1)}m`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast("Share card copied!")).catch(() => showToast(txt));
  } else {
    showToast("Result ready!");
  }
});

// Bug Report Modal (shared Boring Hub schema)
$("btnOpenBug").addEventListener("click", () => $("bugOverlay").classList.remove("hidden"));
$("btnCloseBug").addEventListener("click", () => $("bugOverlay").classList.add("hidden"));
$("btnCancelBug").addEventListener("click", () => $("bugOverlay").classList.add("hidden"));
$("btnSubmitBug").addEventListener("click", () => {
  const note = $("bugText").value.trim();
  if (!note) return showToast("Please add a short description.");
  try {
    const list = JSON.parse(localStorage.getItem("boringHub_bugReports") || "[]");
    list.push({
      gameId: "precision-landing",
      version: GAME_VERSION,
      type: $("bugType").value,
      viewport: window.innerWidth + "x" + window.innerHeight,
      timestamp: new Date().toISOString(),
      note,
      source: "game",
    });
    localStorage.setItem("boringHub_bugReports", JSON.stringify(list));
    const sent = list[list.length - 1];
    const payload = { gameId: "precision-landing", version: GAME_VERSION, category: sent.type, message: sent.note, viewport: sent.viewport, timestamp: sent.timestamp };
    if (window.BoringHubFeedback) window.BoringHubFeedback.send(payload);
    else fetch("https://feedback.boring-hub.workers.dev/api/bug-report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => {});
  } catch {}
  $("bugText").value = "";
  $("bugOverlay").classList.add("hidden");
  showToast("Thanks! Bug report sent.");
});

// Ad-Free Session Sync
function syncAdFree() {
  try {
    const until = Number(localStorage.getItem("boringHub_adFreeUntil") || "0");
    const active = until > Date.now();
    const b = $("adFreeBadge");
    b.classList.toggle("show", active);
    if (active) {
      const mins = Math.max(1, Math.ceil((until - Date.now()) / 60000));
      b.textContent = `★ AD-FREE ${mins}m`;
    }
  } catch {}
}
syncAdFree();
setInterval(syncAdFree, 15000);
window.addEventListener("storage", syncAdFree);

// Keyboard
window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
  keys[e.code] = true;
  if (ffSession) {
    if (e.code === "Escape" || e.code === "KeyP") { FF.setPaused(!FF.ff.paused); return; }
    if (FF.ff.paused) return;
    if (e.code === "KeyG") toggleGear();
    if (e.code === "KeyF") cycleFlaps();
    if (e.code === "KeyT") toggleTilt();
    if (e.code === "KeyC") toggleCamera();
    if (e.code === "KeyB") FF.toggleBrake();
    if (e.code === "KeyM") { opts.muted = !opts.muted; saveOpts(); updateHudLabels(); }
    if (["Space", "ControlLeft", "ControlRight", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    return;
  }
  if (e.code === "KeyG") toggleGear();
  if (e.code === "KeyF") cycleFlaps();
  if (e.code === "KeyT") toggleTilt();
  if (e.code === "KeyC") toggleCamera();
  if (e.code === "KeyB") { sim.brakes = !sim.brakes; syncMobileSwitches(); }
  if (e.code === "KeyR" && sim.phase !== "menu") resetFlight(true);
  if (e.code === "KeyM") { opts.muted = !opts.muted; saveOpts(); updateHudLabels(); }
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });

// Touch Yoke Pad
const yokePad = $("yokePad");
const yokePuck = $("yokePuck");
let yokePid = null;
function updateYoke(clientX, clientY) {
  const r = yokePad.getBoundingClientRect();
  const dx = clientX - (r.left + r.width / 2);
  const dy = clientY - (r.top + r.height / 2);
  const maxR = r.width * 0.38;
  const dist = Math.hypot(dx, dy);
  const cl = dist > maxR ? maxR / dist : 1;
  const nx = (dx * cl) / maxR;
  const ny = (dy * cl) / maxR;
  yokePuck.style.transform = `translate(${(dx * cl).toFixed(1)}px, ${(dy * cl).toFixed(1)}px)`;
  touchCtrl.roll = nx;
  touchCtrl.pitch = ny;
}
yokePad.addEventListener("pointerdown", (e) => {
  yokePid = e.pointerId;
  yokePad.setPointerCapture(e.pointerId);
  touchCtrl.active = true;
  updateYoke(e.clientX, e.clientY);
});
yokePad.addEventListener("pointermove", (e) => {
  if (e.pointerId === yokePid) updateYoke(e.clientX, e.clientY);
});
function endYoke(e) {
  if (e.pointerId !== yokePid) return;
  yokePid = null;
  touchCtrl.active = false;
  touchCtrl.pitch = 0;
  touchCtrl.roll = 0;
  yokePuck.style.transform = "translate(0px, 0px)";
}
yokePad.addEventListener("pointerup", endYoke);
yokePad.addEventListener("pointercancel", endYoke);

// Touch Metallic Throttle Quadrant
const thrWrap = $("throttleWrap");
const thrTrack = $("thrTrack");
let thrPid = null;
function updateThrottlePointer(clientY) {
  const r = thrTrack.getBoundingClientRect();
  const norm = THREE.MathUtils.clamp(1 - (clientY - r.top) / r.height, 0, 1);
  if (ffSession) { FF.ff.throttle = norm; syncMobileSwitches(); return; }
  sim.throttle = norm;
  syncMobileSwitches();
}
thrWrap.addEventListener("pointerdown", (e) => {
  thrPid = e.pointerId;
  thrWrap.setPointerCapture(e.pointerId);
  updateThrottlePointer(e.clientY);
});
thrWrap.addEventListener("pointermove", (e) => {
  if (e.pointerId === thrPid) updateThrottlePointer(e.clientY);
});
thrWrap.addEventListener("pointerup", (e) => { if (e.pointerId === thrPid) thrPid = null; });
thrWrap.addEventListener("pointercancel", (e) => { if (e.pointerId === thrPid) thrPid = null; });

// BoringHubHooks & QA API
window.BoringHubHooks = {
  gameId: "precision-landing",
  version: GAME_VERSION,
  isAdFree: () => Number(localStorage.getItem("boringHub_adFreeUntil") || "0") > Date.now(),
};

window.__LANDING_QA__ = {
  getState: () => ({
    version: GAME_VERSION,
    phase: sim.phase,
    aircraft: activeCraft.id,
    mission: activeMission.id,
    weather: activeWeather,
    windKts: activeWindKts,
    camera: opts.camera,
    quality: opts.quality,
    webgl2: renderer.capabilities.isWebGL2,
    pos: { x: +sim.x.toFixed(2), y: +sim.y.toFixed(2), z: +sim.z.toFixed(2) },
    speedKts: Math.round(sim.speedKts),
    throttle: +sim.throttle.toFixed(2),
    gearDown: sim.gearDown,
    flapsStage: sim.flapsStage,
    tiltTarget: sim.tiltTarget,
    tiltDeg: Math.round(sim.tiltDeg),
    chuteDeployed: sim.chuteDeployed,
    lastResult: sim.lastResult || null,
  }),
  startMission: (missionId, aircraftId, extra = {}) => {
    opts.daily = false;
    if (missionId) opts.mission = missionId;
    if (aircraftId) opts.aircraft = aircraftId;
    if (extra.weather) opts.weather = extra.weather;
    if (extra.camera) opts.camera = extra.camera;
    if (extra.quality) applyQuality(extra.quality);
    saveOpts();
    renderCraftCards();
    renderMissionCards();
    syncOptionsUI();
    loadSession(true);
    return window.__LANDING_QA__.getState();
  },
  setPosition: (x, y, z, pitch = -0.04, roll = 0) => {
    sim.x = x; sim.y = y; sim.z = z; sim.pitch = pitch; sim.roll = roll;
  },
  setCamera: (mode) => {
    opts.camera = mode;
    $("optCamera").value = mode;
    updateHudLabels();
  },
  setQuality: (q) => applyQuality(q),
  toggleGear,
  cycleFlaps,
  toggleTilt,
  setControls: (c) => { qaOverrideCtrl = c; },
  simulateTouchdown: (preset = "ace") => {
    sim.touchdownData = {
      sinkFpm: preset === "ace" ? 84 : 260,
      centerErrM: preset === "ace" ? 0.8 : 4.2,
      bankDeg: preset === "ace" ? 0.9 : 3.5,
      tdZ: activeMission.isCarrier ? -66 : -115,
      wire: activeMission.isCarrier ? 3 : 0,
      gearDown: true,
    };
    finishLanding("success");
    return window.__LANDING_QA__.getState();
  },
};

// Main Loop
let lastT = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (FF && FF.isShown()) {
    FF.step(dt);
    animateAircraftVisuals(dt);
    if (sim.calloutTimer > 0 && (!FF.ff.active || FF.ff.paused)) {
      sim.calloutTimer -= dt;
      if (sim.calloutTimer <= 0) $("calloutText").classList.remove("show");
    }
    FF.tickFps(dt);
    FF.updateCamera(dt);
    renderer.render(scene, camera);
    hudCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    FF.drawHud(hudCtx, window.innerWidth, window.innerHeight);
    return;
  }
  stepPhysics(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
  drawHudOverlay();
}

// ============================================================================
// v2.0.0 Free Flight Simulator integration
// ============================================================================
function setLandingWorldVisible(v) {
  if (skyObj) skyObj.skyMesh.visible = v;
  if (worldObj) worldObj.group.visible = v;
}

function applySkyLights(cfg) {
  hemiLight.color.setHex(cfg.hemiSky);
  hemiLight.groundColor.setHex(cfg.hemiGround);
  hemiLight.intensity = cfg.hemiIntensity;
  sunLight.color.copy(cfg.sunColor);
  sunLight.intensity = cfg.sunIntensity;
}

function ensureCraft(id) {
  if (craftObj && craftObj.id === id) return;
  if (craftObj) scene.remove(craftObj.root);
  craftObj = buildAircraftModel(id);
  craftObj.id = id;
  scene.add(craftObj.root);
}

function loadFreeFlightPreview() {
  activeCraft = getAircraftSpec(opts.aircraft);
  setLandingWorldVisible(false);
  ensureCraft(activeCraft.id);
  if (craftObj.anim.dragChute) craftObj.anim.dragChute.visible = false;
  sim.phase = "menu";
  FF.enterPreview(opts.ffWeather || "daylight", opts.quality);
  $("debriefOverlay").classList.add("hidden");
  updateHudLabels();
}

function updateFFHudLabels() {
  const spawn = FF_SPAWNS.find((x) => x.id === opts.ffSpawn) || FF_SPAWNS[0];
  const wx = FF_WEATHERS.find((x) => x.id === opts.ffWeather) || FF_WEATHERS[0];
  $("hudMissionName").textContent = ffSession ? "✈️ FREE FLIGHT" : "✈️ Free Flight · " + spawn.name.replace(/ \(.*\)/, "");
  $("hudCraftName").textContent = activeCraft.short + " · " + (opts.assist === "pro" ? "PRO MANUAL" : "ASSIST") + " · " + wx.name;
  const wk = FF && FF.ff.active ? Math.round(FF.ff.windKts) : opts.ffWeather === "storm" ? 18 : 4;
  $("windText").textContent = wk + " kt";
  $("windArrow").textContent = "↙";
  if (FF) $("btnCam").textContent = FF.ff.cam === "cockpit" ? "HUD" : FF.ff.cam === "wing" ? "WING" : "CHASE";
  $("btnMute").textContent = opts.muted ? "🔇" : "🔊";
  $("thrTag").textContent = activeCraft.isHeli ? "COLL" : activeCraft.isGlider ? (FF && FF.ff.rocket ? "RKT" : "SBRK") : "THR";
  $("btnRestart").textContent = "⏸";
  $("btnRestart").title = "Pause / Teleport (Esc)";
  $("keysHint").textContent = "W/S Pitch · A/D Roll · Q/E Rudder · Shift/Ctrl or R Throttle · F Flaps · G Gear · B Brake · T Tilt/Rocket · C Cam · Esc Pause";
}

function launchFreeFlight(spawnId) {
  opts.mode = "freeflight";
  if (spawnId) opts.ffSpawn = spawnId;
  saveOpts();
  activeCraft = getAircraftSpec(opts.aircraft);
  setLandingWorldVisible(false);
  ensureCraft(activeCraft.id);
  $("menuOverlay").classList.add("hidden");
  $("debriefOverlay").classList.add("hidden");
  ffSession = true;
  AudioSys.resume();
  FF.start(opts.ffSpawn);
  if (activeCraft.isGlider && opts.ffShuttle === "rocket") FF.ff.rocket = true;
  updateHudLabels();
  syncMobileSwitches();
}

function openHangar() {
  $("debriefOverlay").classList.add("hidden");
  $("menuOverlay").classList.remove("hidden");
  if (ffSession) {
    ffSession = false;
    FF.setPausedSafe && FF.setPausedSafe(false);
  }
  if (opts.mode === "freeflight") {
    loadFreeFlightPreview();
  } else {
    sim.phase = "menu";
    if (FF && FF.isShown()) { FF.exit(); setLandingWorldVisible(true); loadSession(false); }
  }
  syncModeUI();
}

function renderFFCards() {
  const sg = $("ffSpawnGrid");
  sg.innerHTML = "";
  for (const sp of FF_SPAWNS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ff-card" + (opts.ffSpawn === sp.id ? " selected" : "");
    b.dataset.spawn = sp.id;
    b.innerHTML = '<div class="ff-name">' + sp.icon + " " + sp.name + '</div><div class="ff-desc">' + sp.desc + "</div>";
    b.addEventListener("click", () => { opts.ffSpawn = sp.id; saveOpts(); renderFFCards(); if (opts.mode === "freeflight") loadFreeFlightPreview(); });
    sg.appendChild(b);
  }
  const wg = $("ffWeatherGrid");
  wg.innerHTML = "";
  for (const w of FF_WEATHERS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ff-card" + (opts.ffWeather === w.id ? " selected" : "");
    b.dataset.weather = w.id;
    b.innerHTML = '<div class="ff-name">' + w.icon + " " + w.name + '</div><div class="ff-desc">' + ({ daylight: "Bright blue skies, calm air.", sunset: "Warm golden-hour light over the islands.", night: "Illuminated runway edge lights, carrier deck lights & beacons.", storm: "Dark storm clouds, rain, lightning & gusty crosswind." })[w.id] + "</div>";
    b.addEventListener("click", () => { opts.ffWeather = w.id; saveOpts(); renderFFCards(); if (opts.mode === "freeflight") loadFreeFlightPreview(); });
    wg.appendChild(b);
  }
  const rb = $("optFfRings");
  rb.classList.toggle("on", opts.ffRings !== false);
  rb.textContent = opts.ffRings !== false ? "ON · Golden Rings" : "OFF · Pure Free Flight";
  $("optFfShuttle").value = opts.ffShuttle || "glide";
  $("optFfTilt").value = opts.ffAutoTilt === false ? "manual" : "auto";
}

function syncModeUI() {
  const free = opts.mode === "freeflight";
  $("tabLanding").classList.toggle("active", !free);
  $("tabFree").classList.toggle("active", free);
  $("tabLanding").setAttribute("aria-selected", String(!free));
  $("tabFree").setAttribute("aria-selected", String(free));
  $("landingSection").classList.toggle("ff-hidden", free);
  $("freeSection").classList.toggle("ff-hidden", !free);
  $("optsTitle").textContent = free ? "4. Flight Options" : "3. Flight Options";
  $("optWeather").closest(".opt-box").classList.toggle("ff-hidden", free);
  $("optWind").closest(".opt-box").classList.toggle("ff-hidden", free);
  $("btnLaunch").textContent = free ? "✈ START FREE FLIGHT" : "▶ LAUNCH APPROACH";
  renderFFCards();
  updateHudLabels();
}

function switchMode(mode) {
  if (ffSession) ffSession = false;
  opts.mode = mode;
  opts.daily = mode === "freeflight" ? false : opts.daily;
  saveOpts();
  if (mode === "freeflight") {
    loadFreeFlightPreview();
  } else {
    if (FF && FF.isShown()) FF.exit();
    setLandingWorldVisible(true);
    if (craftObj) craftObj.root.visible = true;
    loadSession(false);
  }
  renderCraftCards();
  renderMissionCards();
  syncModeUI();
}

FF = createFreeFlight({
  scene, camera, renderer, opts, keys, touchCtrl, audio: AudioSys, $, showCallout, saveOpts,
  getCraft: () => activeCraft,
  getCraftObj: () => craftObj,
  syncSwitches: () => syncMobileSwitches(),
  spawnSmoke,
  getQaCtrl: () => qaOverrideCtrl,
  applySkyLights,
  isMobile: IS_MOBILE,
});
FF.isShown = () => FF.ff.loaded;

$("tabLanding").addEventListener("click", () => switchMode("landing"));
$("tabFree").addEventListener("click", () => switchMode("freeflight"));
$("optFfRings").addEventListener("click", () => { opts.ffRings = !(opts.ffRings !== false); saveOpts(); renderFFCards(); if (FF.ff.world) FF.ff.world.ringGroup.visible = opts.ffRings; });
$("optFfShuttle").addEventListener("change", (e) => { opts.ffShuttle = e.target.value; saveOpts(); });
$("optFfTilt").addEventListener("change", (e) => { opts.ffAutoTilt = e.target.value !== "manual"; saveOpts(); });

function ffResume() { FF.setPaused(false); }
$("btnFfResume").addEventListener("click", ffResume);
$("btnFfResumeX").addEventListener("click", ffResume);
$("btnFfHangar").addEventListener("click", () => { $("ffPauseOverlay").classList.add("hidden"); openHangar(); });
$("btnFfBug").addEventListener("click", () => $("bugOverlay").classList.remove("hidden"));
$("btnFfRings").addEventListener("click", () => FF.toggleRings());
document.querySelectorAll("[data-fftp]").forEach((b) => b.addEventListener("click", () => {
  FF.teleport(b.dataset.fftp);
  FF.setPaused(false);
}));

// Boot
renderCraftCards();
renderMissionCards();
syncOptionsUI();
resize();
if (opts.mode === "freeflight") loadFreeFlightPreview();
else loadSession(false);
syncModeUI();
requestAnimationFrame(loop);

// QA hooks for deterministic Free Flight testing
window.__TOUCHDOWN_PRO_QA__ = {
  version: GAME_VERSION,
  getMode: () => ({ menuMode: opts.mode, ffSession, landingPhase: sim.phase }),
  getState: () => FF.getState(),
  getLandingState: () => window.__LANDING_QA__.getState(),
  setMode: (m) => { switchMode(m === "freeflight" ? "freeflight" : "landing"); return opts.mode; },
  startFreeFlight: (o = {}) => {
    if (o.aircraft) { opts.aircraft = o.aircraft; }
    if (o.spawn) opts.ffSpawn = o.spawn;
    if (o.weather) opts.ffWeather = o.weather;
    if (o.assist) opts.assist = o.assist;
    if (typeof o.rings === "boolean") opts.ffRings = o.rings;
    if (o.quality) applyQuality(o.quality);
    saveOpts();
    renderCraftCards();
    syncModeUI();
    launchFreeFlight(opts.ffSpawn);
    if (o.camera) { while (FF.ff.cam !== o.camera) FF.cycleCamera(); }
    return FF.getState();
  },
  setControls: (c) => { qaOverrideCtrl = c; },
  advance: (seconds, step = 1 / 60, doRender = true) => {
    let t = 0;
    while (t < seconds - 1e-9) {
      const dt = Math.min(step, seconds - t);
      if (FF && FF.isShown()) { FF.step(dt); animateAircraftVisuals(dt); FF.updateCamera(dt); }
      else { stepPhysics(dt); updateCamera(dt); }
      t += dt;
    }
    if (doRender) {
      renderer.render(scene, camera);
      if (FF && FF.isShown()) { hudCtx.clearRect(0, 0, window.innerWidth, window.innerHeight); FF.drawHud(hudCtx, window.innerWidth, window.innerHeight); }
      else drawHudOverlay();
    }
    return FF && FF.isShown() ? FF.getState() : window.__LANDING_QA__.getState();
  },
  setThrottle: (t) => { FF.ff.throttle = t; FF.updateThrottleUI(); },
  teleport: (id) => { FF.teleport(id); return FF.getState(); },
  setPaused: (p) => FF.setPaused(p),
  setCamera: (m) => { while (FF.ff.cam !== m) FF.cycleCamera(); },
  setPose: (x, y, z, hdg = 0, pitchDeg = 0, kts = null) => {
    const f = FF.ff;
    f.pos.set(x, y, z);
    f.q.setFromEuler(new THREE.Euler(pitchDeg * Math.PI / 180, -hdg * Math.PI / 180, 0, "YXZ"));
    const sp = (kts == null ? f.speed / 0.514444 : kts) * 0.514444;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(f.q);
    f.vel.copy(fwd).multiplyScalar(sp);
    f.speed = sp;
    f.onGround = false;
    return FF.getState();
  },
  startLanding: (m, a, extra) => { if (ffSession || opts.mode === "freeflight") switchMode("landing"); $("menuOverlay").classList.add("hidden"); return window.__LANDING_QA__.startMission(m, a, extra); },
};
