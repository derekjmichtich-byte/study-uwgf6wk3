import * as THREE from './vendor/three.module.min.js';

const VERSION = '2.0.0';
const SAVE_KEY = 'boringHub_stadiumSprint_v1';
const AD_KEY = 'boringHub_adFreeUntil';
const BUG_KEY = 'boringHub_bugReports';

// ---------------- Storage & Helpers ----------------
function loadJSON(k, fallback) {
  try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fallback; }
  catch (e) { return fallback; }
}
function saveJSON(k, val) {
  try { localStorage.setItem(k, JSON.stringify(val)); } catch (e) {}
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec - Math.floor(sec)) * 100);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + (cs < 10 ? '0' : '') + cs;
}
function fmtDelta(d) {
  return (d <= 0 ? '-' : '+') + Math.abs(d).toFixed(2) + 's';
}

const isMobileDefault = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;
let saveData = loadJSON(SAVE_KEY, { muted: false, tracks: {}, adFreeUntil: 0, quality: isMobileDefault ? 'high' : 'ultra' });
if (!saveData || typeof saveData !== 'object') saveData = { muted: false, tracks: {}, adFreeUntil: 0, quality: isMobileDefault ? 'high' : 'ultra' };
if (!saveData.tracks) saveData.tracks = {};
if (!['ultra', 'high', 'performance'].includes(saveData.quality)) saveData.quality = isMobileDefault ? 'high' : 'ultra';

function getAdFreeUntil() {
  const hub = Number(localStorage.getItem(AD_KEY) || 0) || 0;
  const loc = Number(saveData.adFreeUntil || 0) || 0;
  return Math.max(hub, loc);
}
function isAdFreeActive() { return getAdFreeUntil() > Date.now(); }
function updateAdBadge() {
  const el = document.getElementById('menuAdBadge');
  const left = getAdFreeUntil() - Date.now();
  if (left > 0) {
    const s = Math.ceil(left / 1000), m = Math.floor(s / 60), ss = s % 60;
    el.textContent = 'Ad-Free: ' + m + ':' + (ss < 10 ? '0' : '') + ss;
    el.classList.add('active');
  } else {
    el.textContent = 'Ad-Free: Off';
    el.classList.remove('active');
  }
}
window.addEventListener('storage', updateAdBadge);

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
let bannerTimer = null;
function showBanner(msg, ms) {
  const el = document.getElementById('centerBanner');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), ms || 650);
}
let splitTimer = null;
function showSplit(text, cls) {
  const el = document.getElementById('splitPill');
  el.textContent = text;
  el.className = 'show ' + (cls || 'neutral');
  clearTimeout(splitTimer);
  splitTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------------- Web Audio Synth ----------------
const AudioSys = (function () {
  let ctx = null, engineOsc = null, engineGain = null, engineFilter = null;
  let muted = !!saveData.muted;
  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function startEngine() {
    const c = ensure();
    if (!c || engineOsc) return;
    try {
      engineOsc = c.createOscillator();
      engineOsc.type = 'sawtooth';
      engineFilter = c.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 340;
      engineGain = c.createGain();
      engineGain.gain.value = 0.0001;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(c.destination);
      engineOsc.start();
    } catch (e) {}
  }
  function updateEngine(speedRatio, boosting, active) {
    if (!engineGain || !engineOsc || !ctx) return;
    const now = ctx.currentTime;
    if (muted || !active) {
      engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }
    const freq = 64 + speedRatio * 150 + (boosting ? 48 : 0);
    engineOsc.frequency.setTargetAtTime(freq, now, 0.04);
    engineFilter.frequency.setTargetAtTime(300 + speedRatio * 950 + (boosting ? 650 : 0), now, 0.05);
    engineGain.gain.setTargetAtTime(0.03 + speedRatio * 0.025, now, 0.05);
  }
  function beep(freq, dur, type, vol) {
    const c = ensure(); if (!c) return;
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, c.currentTime);
      g.gain.setValueAtTime(vol || 0.12, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (dur || 0.16));
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + (dur || 0.16) + 0.02);
    } catch (e) {}
  }
  function boost() {
    const c = ensure(); if (!c) return;
    try {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(190, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(820, c.currentTime + 0.28);
      g.gain.setValueAtTime(0.09, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.30);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.32);
    } catch (e) {}
  }
  function checkpoint() {
    beep(660, 0.12, 'triangle', 0.13);
    setTimeout(() => beep(990, 0.18, 'triangle', 0.13), 75);
  }
  function land() { beep(92, 0.11, 'sine', 0.15); }
  function fanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.14), i * 90));
  }
  function setMuted(m) {
    muted = !!m;
    saveData.muted = muted;
    saveJSON(SAVE_KEY, saveData);
    if (muted && engineGain && ctx) {
      try { engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); } catch (e) {}
    }
    updateMuteUI();
  }
  return { startEngine, updateEngine, beep, boost, checkpoint, land, fanfare, isMuted: () => muted, setMuted, toggle: () => setMuted(!muted) };
})();

function updateMuteUI() {
  const m = AudioSys.isMuted();
  document.getElementById('btnMute').textContent = m ? '🔇' : '🔊';
  document.getElementById('menuMuteBtn').textContent = m ? '🔇 Sound Off' : '🔊 Sound On';
}

// ---------------- 5 Hand-Crafted Stadium Tracks ----------------
const TRACK_DEFS = [
  {
    id: 'stadium-warmup',
    num: '01',
    name: 'Stadium Warmup',
    diff: 'Starter',
    desc: 'Fast sweeping S-bends, twin boost strips, and a clean stadium crest jump.',
    sky: { zenith: 0x164a9e, horizon: 0xb8dcff, sunGlow: 0xffe4b8, sunDir: [0.55, 0.42, 0.72], fog: 0x9ec5ea, accent: 0x00d8ff },
    sections: [
      { len: 55, turn: 0, elev: 0, bank: 0, boost: false },
      { len: 50, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 70, turn: 28, elev: 2, bank: 8, boost: false },
      { len: 85, turn: -58, elev: 3, bank: -14, cp: true },
      { len: 75, turn: 54, elev: -2, bank: 13 },
      { len: 45, turn: 0, elev: 5.5, bank: 0, boost: true },
      { len: 22, turn: 0, elev: -1.5, bank: 0, gap: true },
      { len: 65, turn: 0, elev: -4, bank: 0, cp: true },
      { len: 85, turn: 46, elev: 1, bank: 12 },
      { len: 75, turn: -36, elev: 0, bank: -10, cp: true },
      { len: 65, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 55, turn: 0, elev: 0, bank: 0 }
    ]
  },
  {
    id: 'banked-chicane',
    num: '02',
    name: 'Banked Chicane',
    diff: 'Club',
    desc: 'High-speed 22° banked stadium sweepers, tight apex lines, and turbo chicanes.',
    sky: { zenith: 0x113e8a, horizon: 0xaad4fa, sunGlow: 0xffd7a3, sunDir: [-0.45, 0.48, 0.75], fog: 0x96bfe5, accent: 0xff7a22 },
    sections: [
      { len: 60, turn: 0, elev: 0, bank: 0 },
      { len: 45, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 105, turn: 82, elev: 4, bank: 22, cp: true },
      { len: 60, turn: -34, elev: 0, bank: -10 },
      { len: 60, turn: 38, elev: -2, bank: 12 },
      { len: 48, turn: 0, elev: 0, bank: 0, boost: true, cp: true },
      { len: 110, turn: -88, elev: 5, bank: -22 },
      { len: 70, turn: 0, elev: -4, bank: 0, cp: true },
      { len: 95, turn: 72, elev: 2, bank: 19 },
      { len: 65, turn: -48, elev: -3, bank: -14, cp: true },
      { len: 55, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 65, turn: 0, elev: 0, bank: 0 }
    ]
  },
  {
    id: 'skyway-gap',
    num: '03',
    name: 'Skyway Gap',
    diff: 'Pro',
    desc: 'Twin boost-fed launch ramps over stadium skyway gaps in golden sunset light.',
    sky: { zenith: 0x1a3678, horizon: 0xf7b988, sunGlow: 0xffb36b, sunDir: [0.35, 0.24, 0.90], fog: 0xdca98a, accent: 0x00f0c2 },
    sections: [
      { len: 55, turn: 0, elev: 0, bank: 0 },
      { len: 50, turn: 0, elev: 7.5, bank: 0, boost: true },
      { len: 26, turn: 0, elev: -1.5, bank: 0, gap: true },
      { len: 70, turn: 0, elev: -4.5, bank: 0, cp: true },
      { len: 95, turn: -68, elev: 3, bank: -18 },
      { len: 70, turn: 50, elev: 2, bank: 14, cp: true },
      { len: 55, turn: 0, elev: 8.5, bank: 0, boost: true },
      { len: 28, turn: 0, elev: -2.0, bank: 0, gap: true },
      { len: 75, turn: 0, elev: -5.5, bank: 0, cp: true },
      { len: 90, turn: 64, elev: 1, bank: 18 },
      { len: 75, turn: -40, elev: 0, bank: -11, cp: true },
      { len: 65, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 60, turn: 0, elev: 0, bank: 0 }
    ]
  },
  {
    id: 'apex-elevation',
    num: '04',
    name: 'Apex Elevation',
    diff: 'Expert',
    desc: 'Climb to an elevated stadium skydeck, carve a downhill banked hairpin, and chain boosts.',
    sky: { zenith: 0x13387d, horizon: 0x99cef5, sunGlow: 0xffe4c4, sunDir: [0.62, 0.36, 0.69], fog: 0x8cb8e0, accent: 0xb266ff },
    sections: [
      { len: 55, turn: 0, elev: 0, bank: 0 },
      { len: 55, turn: 0, elev: 7, bank: 0, boost: true },
      { len: 95, turn: 64, elev: 10, bank: 16, cp: true },
      { len: 85, turn: 0, elev: 4, bank: 0 },
      { len: 115, turn: 112, elev: -8, bank: 24, cp: true },
      { len: 70, turn: -30, elev: -7, bank: -10 },
      { len: 50, turn: 0, elev: 6.5, bank: 0, boost: true },
      { len: 24, turn: 0, elev: -2, bank: 0, gap: true },
      { len: 70, turn: 0, elev: -5, bank: 0, cp: true },
      { len: 100, turn: -76, elev: 1, bank: -20 },
      { len: 70, turn: 42, elev: 0, bank: 12, cp: true },
      { len: 60, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 65, turn: 0, elev: 0, bank: 0 }
    ]
  },
  {
    id: 'authors-gauntlet',
    num: '05',
    name: "Author's Gauntlet",
    diff: 'Master',
    desc: 'Technical stadium showcase: high-G banks, elevated jump, rapid chicane, and triple boost chain.',
    sky: { zenith: 0x172968, horizon: 0xf2a785, sunGlow: 0xffc07a, sunDir: [-0.38, 0.26, 0.89], fog: 0xd49b88, accent: 0x42f59b },
    sections: [
      { len: 50, turn: 0, elev: 0, bank: 0 },
      { len: 48, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 95, turn: -74, elev: 6, bank: -22, cp: true },
      { len: 80, turn: 68, elev: 5, bank: 20 },
      { len: 52, turn: 0, elev: 8.5, bank: 0, boost: true, cp: true },
      { len: 28, turn: 0, elev: -2.0, bank: 0, gap: true },
      { len: 68, turn: 0, elev: -6.5, bank: 0 },
      { len: 95, turn: 86, elev: -4, bank: 23, cp: true },
      { len: 62, turn: -44, elev: 0, bank: -13 },
      { len: 62, turn: 44, elev: 2, bank: 13, cp: true },
      { len: 46, turn: 0, elev: 6.0, bank: 0, boost: true },
      { len: 24, turn: 0, elev: -1.5, bank: 0, gap: true },
      { len: 65, turn: 0, elev: -4.5, bank: 0, cp: true },
      { len: 95, turn: -70, elev: 0, bank: -20 },
      { len: 60, turn: 0, elev: 0, bank: 0, boost: true },
      { len: 65, turn: 0, elev: 0, bank: 0 }
    ]
  }
];

function buildTrack(def) {
  const ds = 2.0;
  const pts = [];
  let x = 0, y = 2.0, z = 0, yaw = 0;
  let totalDist = 0;
  const cpList = [];
  let prevBank = 0;

  for (let si = 0; si < def.sections.length; si++) {
    const sec = def.sections[si];
    const steps = Math.max(4, Math.round(sec.len / ds));
    const dYaw = (sec.turn * Math.PI / 180) / steps;
    const targetBank = sec.bank * Math.PI / 180;
    const startY = y;
    const endY = y + sec.elev;

    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      const uNext = (k + 1) / steps;
      const curBank = sec.bank === 0
        ? lerp(prevBank, 0, smoothstep(Math.min(1, u * 2.5)))
        : lerp(prevBank, targetBank, smoothstep(Math.min(1, u * 2.5)));

      const cy = lerp(startY, endY, smoothstep(u));
      const ny = lerp(startY, endY, smoothstep(uNext));
      const dy = ny - cy;

      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const stepLen = Math.hypot(ds, dy);
      const tx = fx * (ds / stepLen), ty = dy / stepLen, tz = fz * (ds / stepLen);

      const rx0 = Math.cos(yaw), rz0 = -Math.sin(yaw);
      const ux0 = -ty * fx, uy0 = ds / stepLen, uz0 = -ty * fz;
      const cb = Math.cos(curBank), sb = Math.sin(curBank);
      const rx = rx0 * cb + ux0 * sb;
      const ry = uy0 * sb;
      const rz = rz0 * cb + uz0 * sb;

      const nx = ux0 * cb - rx0 * sb;
      const nyv = uy0 * cb;
      const nz = uz0 * cb - rz0 * sb;

      const halfW = sec.width || 9.2;
      const idx = pts.length;
      const isCp = !!(sec.cp && k === Math.floor(steps * 0.5));
      if (isCp) cpList.push(idx);

      pts.push({
        idx, s: totalDist, x, y: cy, z,
        tx, ty, tz, rx, ry, rz, nx, ny: nyv, nz,
        yaw, bank: curBank, pitch: Math.asin(clamp(ty, -0.7, 0.7)),
        halfW, boost: !!sec.boost && u > 0.15 && u < 0.85,
        gap: !!sec.gap, cpIndex: isCp ? cpList.length : 0, finish: false
      });

      x += fx * ds; z += fz * ds; y = ny; yaw += dYaw; totalDist += ds;
    }
    prevBank = targetBank;
  }

  const finishIdx = Math.max(10, pts.length - 14);
  pts[finishIdx].finish = true;

  let simT = 0, simV = 0;
  const idealFrames = [], idealCpTimes = [];
  for (let i = 4; i <= finishIdx; i++) {
    const p = pts[i];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const turnRate = Math.abs(next.yaw - p.yaw);
    const targetV = p.boost ? 114 : (turnRate > 0.025 ? 74 : 81);
    if (simV < targetV) simV = Math.min(targetV, simV + (p.boost ? 95 : 44) * (ds / Math.max(18, simV)));
    else simV = Math.max(targetV, simV - 18 * (ds / Math.max(18, simV)));
    if (i > 4) simT += ds / Math.max(15, simV);
    if (p.cpIndex > 0) idealCpTimes.push(simT);
    if (i % 3 === 0 || i === finishIdx) {
      idealFrames.push({ t: simT, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, roll: p.bank });
    }
  }

  const author = +(simT * 1.05).toFixed(2);
  const gold   = +(simT * 1.15).toFixed(2);
  const silver = +(simT * 1.32).toFixed(2);
  const bronze = +(simT * 1.58).toFixed(2);
  const goldScale = gold / Math.max(1, simT);

  return {
    def, pts, finishIdx, cpList, totalLength: pts[finishIdx].s,
    medals: { author, gold, silver, bronze },
    defaultGhost: {
      time: gold, source: 'Gold Ghost',
      cpTimes: idealCpTimes.map(t => +(t * goldScale).toFixed(2)),
      frames: idealFrames.map(f => ({
        t: +(f.t * goldScale).toFixed(3),
        x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch, roll: f.roll
      }))
    }
  };
}

const TRACKS = TRACK_DEFS.map(buildTrack);

function getMedalForTime(track, sec) {
  if (sec <= track.medals.author) return { id: 'author', label: 'AUTHOR MEDAL!', icon: '🏆', color: '#42f59b' };
  if (sec <= track.medals.gold)   return { id: 'gold',   label: 'GOLD MEDAL!',   icon: '🥇', color: '#ffd147' };
  if (sec <= track.medals.silver) return { id: 'silver', label: 'SILVER MEDAL!', icon: '🥈', color: '#d9e4f5' };
  if (sec <= track.medals.bronze) return { id: 'bronze', label: 'BRONZE MEDAL!', icon: '🥉', color: '#e08c50' };
  return { id: 'none', label: 'FINISHED!', icon: '🏁', color: '#00d8ff' };
}

// ---------------- Procedural PBR Texture Generator ----------------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function heightToNormalTexture(heightData, w, h, strength, aniso) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h, yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w, xp = (x + 1) % w;
      const hL = heightData[y * w + xm], hR = heightData[y * w + xp];
      const hU = heightData[ym * w + x], hD = heightData[yp * w + x];
      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const idx = (y * w + x) * 4;
      d[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createAsphaltMaps(aniso) {
  const w = 512, h = 512;
  const colC = makeCanvas(w, h), colCtx = colC.getContext('2d');
  const roughC = makeCanvas(w, h), roughCtx = roughC.getContext('2d');
  const colImg = colCtx.createImageData(w, h);
  const roughImg = roughCtx.createImageData(w, h);
  const height = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const seam = (y % 128 < 2) ? -0.18 : 0;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const g1 = Math.exp(-Math.pow((u - 0.34) / 0.11, 2));
      const g2 = Math.exp(-Math.pow((u - 0.66) / 0.11, 2));
      const groove = Math.min(1, g1 + g2);

      const n1 = hash2(x, y);
      const n2 = hash2(x >> 1, y >> 1);
      const n3 = hash2(x >> 3, y >> 3);
      const grain = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;

      const base = 46 + grain * 26 - groove * 13 + seam * 35;
      const edgeLine = (Math.abs(u - 0.045) < 0.012 || Math.abs(u - 0.955) < 0.012);
      const centerLine = (Math.abs(u - 0.5) < 0.011 && (y % 128) < 62);

      let r = base, g = base + 2, b = base + 6;
      let rough = 218 - groove * 68 + (n1 - 0.5) * 24;

      if (edgeLine || centerLine) {
        const wear = 0.82 + grain * 0.18;
        r = 232 * wear; g = 236 * wear; b = 242 * wear;
        rough = 175;
      }

      const idx = (y * w + x) * 4;
      colImg.data[idx]     = clamp(r, 0, 255);
      colImg.data[idx + 1] = clamp(g, 0, 255);
      colImg.data[idx + 2] = clamp(b, 0, 255);
      colImg.data[idx + 3] = 255;

      const rv = clamp(rough, 85, 245);
      roughImg.data[idx] = roughImg.data[idx + 1] = roughImg.data[idx + 2] = rv;
      roughImg.data[idx + 3] = 255;

      height[y * w + x] = grain * 0.75 + seam;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = aniso;

  const normalMap = heightToNormalTexture(height, w, h, 2.2, aniso);
  return { map, normalMap, roughnessMap };
}

function createCurbMaps(aniso) {
  const w = 256, h = 256;
  const colC = makeCanvas(w, h), ctx = colC.getContext('2d');
  const height = new Float32Array(w * h);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const isRed = (y % 128) < 64;
    const joint = (y % 64 < 3) ? -0.35 : 0;
    for (let x = 0; x < w; x++) {
      const n = hash2(x, y) * 0.6 + hash2(x >> 2, y >> 2) * 0.4;
      const scuff = (x < w * 0.35 && hash2(x >> 3, y >> 2) > 0.62) ? 0.68 : 1.0;
      const r = (isRed ? 222 : 238) * (0.86 + n * 0.14) * scuff;
      const g = (isRed ? 34  : 240) * (0.86 + n * 0.14) * scuff;
      const b = (isRed ? 40  : 244) * (0.86 + n * 0.14) * scuff;
      const idx = (y * w + x) * 4;
      img.data[idx] = clamp(r, 0, 255);
      img.data[idx + 1] = clamp(g, 0, 255);
      img.data[idx + 2] = clamp(b, 0, 255);
      img.data[idx + 3] = 255;
      height[y * w + x] = n * 0.45 + joint;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;
  const normalMap = heightToNormalTexture(height, w, h, 2.4, aniso);
  return { map, normalMap };
}

function createCarbonMaps(aniso) {
  const w = 128, h = 128;
  const colC = makeCanvas(w, h), ctx = colC.getContext('2d');
  const height = new Float32Array(w * h);
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cell = ((x >> 2) + (y >> 2)) & 1;
      const sub = cell ? ((x & 3) / 3) : ((y & 3) / 3);
      const v = cell ? (24 + sub * 28) : (18 + sub * 22);
      const idx = (y * w + x) * 4;
      img.data[idx] = v; img.data[idx + 1] = v + 2; img.data[idx + 2] = v + 5; img.data[idx + 3] = 255;
      height[y * w + x] = sub * 0.7 + cell * 0.25;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 8);
  map.anisotropy = aniso;
  const normalMap = heightToNormalTexture(height, w, h, 1.8, aniso);
  normalMap.repeat.set(8, 8);
  return { map, normalMap };
}

function createTurfTexture(aniso) {
  const w = 512, h = 512;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const stripeY = ((y >> 6) & 1) === 0;
    for (let x = 0; x < w; x++) {
      const stripeX = ((x >> 6) & 1) === 0;
      const n = hash2(x, y) * 0.65 + hash2(x >> 2, y >> 2) * 0.35;
      const bright = (stripeX === stripeY) ? 1.07 : 0.93;
      const idx = (y * w + x) * 4;
      img.data[idx]     = clamp((34 + n * 18) * bright, 0, 255);
      img.data[idx + 1] = clamp((118 + n * 34) * bright, 0, 255);
      img.data[idx + 2] = clamp((46 + n * 16) * bright, 0, 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = aniso;
  return tex;
}

function createBoostTexture(aniso) {
  const w = 256, h = 256;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  ctx.fillStyle = '#071428';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0d2240';
  ctx.fillRect(10, 0, w - 20, h);
  for (let k = 0; k < 2; k++) {
    const yBase = k * 128 + 20;
    const grad = ctx.createLinearGradient(0, yBase, 0, yBase + 95);
    grad.addColorStop(0, '#00f2ff');
    grad.addColorStop(0.55, '#42f5ff');
    grad.addColorStop(1, '#ff7b1c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(26, yBase + 86);
    ctx.lineTo(w / 2, yBase + 8);
    ctx.lineTo(w - 26, yBase + 86);
    ctx.lineTo(w - 58, yBase + 86);
    ctx.lineTo(w / 2, yBase + 42);
    ctx.lineTo(58, yBase + 86);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#00e5ff';
  ctx.fillRect(4, 0, 8, h);
  ctx.fillRect(w - 12, 0, 8, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createCrowdTexture(aniso) {
  const w = 512, h = 256;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  ctx.fillStyle = '#1e2838';
  ctx.fillRect(0, 0, w, h);
  const palette = ['#e63946', '#f1faee', '#457b9d', '#ffd166', '#06d6a0', '#ff9f1c', '#a8dadc', '#ffffff', '#3a86ff'];
  for (let row = 0; row < 28; row++) {
    const y = row * 9;
    ctx.fillStyle = (row % 2 === 0) ? '#253247' : '#1b2536';
    ctx.fillRect(0, y, w, 9);
    for (let x = 0; x < w; x += 6) {
      if (hash2(x, row) > 0.18) {
        const ci = Math.floor(hash2(x * 1.3, row * 3.1) * palette.length);
        ctx.fillStyle = palette[ci];
        ctx.fillRect(x + 1, y + 2, 4, 5);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 1);
  tex.anisotropy = aniso;
  return tex;
}

function createCheckerTexture(aniso) {
  const w = 256, h = 64;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const sq = 16;
  for (let y = 0; y < h; y += sq) {
    for (let x = 0; x < w; x += sq) {
      ctx.fillStyle = (((x / sq) + (y / sq)) & 1) ? '#111622' : '#f4f8ff';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

function createGlowSpriteTexture() {
  const c = makeCanvas(128, 128), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.25, 'rgba(255,244,215,0.85)');
  g.addColorStop(0.55, 'rgba(130,210,255,0.28)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------- Physical HDR Sky Dome + PMREM Reflections ----------------
function createSkyDome(skyCfg) {
  const sunDir = new THREE.Vector3(skyCfg.sunDir[0], skyCfg.sunDir[1], skyCfg.sunDir[2]).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith:  { value: new THREE.Color(skyCfg.zenith) },
      uHorizon: { value: new THREE.Color(skyCfg.horizon) },
      uSunGlow: { value: new THREE.Color(skyCfg.sunGlow) },
      uSunDir:  { value: sunDir }
    },
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying vec3 vDir;',
      'uniform vec3 uZenith;',
      'uniform vec3 uHorizon;',
      'uniform vec3 uSunGlow;',
      'uniform vec3 uSunDir;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float noise(vec2 p){',
      '  vec2 i = floor(p), f = fract(p);',
      '  f = f*f*(3.0-2.0*f);',
      '  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);',
      '}',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  float h = clamp(d.y, 0.0, 1.0);',
      '  vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));',
      '  float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);',
      '  col += uSunGlow * pow(sunAmt, 8.0) * 0.42;',
      '  col += vec3(1.0, 0.98, 0.92) * pow(sunAmt, 260.0) * 2.2;',
      '  if (d.y > 0.04) {',
      '    vec2 uv = d.xz / (d.y + 0.18) * 1.4;',
      '    float c = noise(uv * 2.2) * 0.6 + noise(uv * 5.0 + 3.1) * 0.4;',
      '    float cloud = smoothstep(0.56, 0.86, c) * smoothstep(0.04, 0.25, d.y) * 0.28;',
      '    col = mix(col, mix(vec3(1.0), uSunGlow, 0.35), cloud);',
      '  }',
      '  if (d.y < 0.0) {',
      '    col = mix(uHorizon, vec3(0.16, 0.36, 0.20), clamp(-d.y * 4.0, 0.0, 1.0));',
      '  }',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1650, 32, 20), mat);
}

function buildPMREMEnvironment(renderer, skyCfg) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.add(createSkyDome(skyCfg));

  const panelMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const warmMat = new THREE.MeshBasicMaterial({ color: skyCfg.sunGlow });
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), warmMat);
  p1.position.set(skyCfg.sunDir[0] * 60, Math.max(25, skyCfg.sunDir[1] * 60), skyCfg.sunDir[2] * 60);
  p1.lookAt(0, 0, 0);
  envScene.add(p1);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(18, 6), panelMat);
    lp.position.set(Math.cos(a) * 70, 34, Math.sin(a) * 70);
    lp.lookAt(0, 0, 0);
    envScene.add(lp);
  }
  const rt = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();
  return rt;
}

// ---------------- Hyper-Detailed 30+ Part PBR Formula Car ----------------
function buildFormulaCar(carbonMaps, isGhost) {
  const root = new THREE.Group();

  let paintMat, whiteMat, goldMat, carbonMat, darkMat, visorMat, rubberMat, rimMat, caliperMat, brakeMat, ledMat;
  if (isGhost) {
    const holoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0x00f0ff) }
      },
      vertexShader: [
        'varying vec3 vNormalW;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vNormalW = normalize(mat3(modelMatrix) * normal);',
        '  vViewDir = normalize(cameraPosition - wp.xyz);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vNormalW;',
        'varying vec3 vViewDir;',
        'uniform vec3 uColor;',
        'void main() {',
        '  float fres = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.1);',
        '  float alpha = 0.14 + fres * 0.72;',
        '  gl_FragColor = vec4(uColor * (0.75 + fres * 1.4), alpha);',
        '}'
      ].join('\n')
    });
    paintMat = whiteMat = goldMat = carbonMat = darkMat = visorMat = rubberMat = rimMat = caliperMat = brakeMat = ledMat = holoMat;
  } else {
    paintMat = new THREE.MeshPhysicalMaterial({
      color: 0xe81e2a, metalness: 0.58, roughness: 0.18,
      clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.75
    });
    whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f8ff, metalness: 0.25, roughness: 0.18,
      clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.2
    });
    goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xffb824, metalness: 0.78, roughness: 0.20,
      clearcoat: 0.9, clearcoatRoughness: 0.10, envMapIntensity: 1.35
    });
    carbonMat = new THREE.MeshStandardMaterial({
      map: carbonMaps.map, normalMap: carbonMaps.normalMap, normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.42, metalness: 0.35, envMapIntensity: 1.1
    });
    darkMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.7, metalness: 0.2 });
    visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1628, metalness: 0.92, roughness: 0.06, clearcoat: 1.0, envMapIntensity: 1.8
    });
    rubberMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.86, metalness: 0.05 });
    rimMat = new THREE.MeshStandardMaterial({ color: 0xdbe5f2, metalness: 0.90, roughness: 0.20, envMapIntensity: 1.5 });
    caliperMat = new THREE.MeshStandardMaterial({ color: 0xff3b1f, emissive: 0x440900, roughness: 0.35, metalness: 0.6 });
    brakeMat = new THREE.MeshStandardMaterial({ color: 0xff1e2e, emissive: 0xff1020, emissiveIntensity: 1.3, roughness: 0.2 });
    ledMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00e5ff, emissiveIntensity: 2.2 });
  }

  function addPart(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    if (!isGhost && cast) { m.castShadow = true; m.receiveShadow = true; }
    root.add(m);
    return m;
  }

  addPart(new THREE.BoxGeometry(1.78, 0.08, 3.65), carbonMat, 0, 0.22, -0.05);
  addPart(new THREE.BoxGeometry(1.36, 0.24, 0.55), carbonMat, 0, 0.28, -1.86, 0.24, 0, 0);

  addPart(new THREE.BoxGeometry(1.06, 0.40, 2.35), paintMat, 0, 0.48, -0.25);
  addPart(new THREE.BoxGeometry(0.68, 0.28, 1.55), paintMat, 0, 0.42, 1.52, 0.09, 0, 0);
  addPart(new THREE.BoxGeometry(0.46, 0.16, 0.68), paintMat, 0, 0.34, 2.38, 0.14, 0, 0);
  addPart(new THREE.BoxGeometry(0.24, 0.03, 2.15), whiteMat, 0, 0.685, 0.45, 0.04, 0, 0, false);
  addPart(new THREE.BoxGeometry(0.06, 0.032, 2.15), goldMat, -0.15, 0.685, 0.45, 0.04, 0, 0, false);
  addPart(new THREE.BoxGeometry(0.06, 0.032, 2.15), goldMat,  0.15, 0.685, 0.45, 0.04, 0, 0, false);

  for (const s of [-1, 1]) {
    addPart(new THREE.BoxGeometry(0.48, 0.36, 1.85), paintMat, s * 0.72, 0.45, -0.28);
    addPart(new THREE.BoxGeometry(0.36, 0.24, 0.12), darkMat, s * 0.72, 0.47, 0.64);
    addPart(new THREE.BoxGeometry(0.50, 0.06, 1.72), whiteMat, s * 0.72, 0.64, -0.28);
    addPart(new THREE.BoxGeometry(0.06, 0.22, 0.55), carbonMat, s * 0.94, 0.36, 0.45);
  }

  addPart(new THREE.BoxGeometry(0.48, 0.38, 1.15), paintMat, 0, 0.84, -0.92, -0.16, 0, 0);
  addPart(new THREE.BoxGeometry(0.34, 0.22, 0.14), darkMat, 0, 0.95, -0.34);
  addPart(new THREE.BoxGeometry(0.06, 0.34, 1.05), whiteMat, 0, 0.96, -1.25);

  addPart(new THREE.BoxGeometry(0.66, 0.24, 0.95), darkMat, 0, 0.64, -0.05);
  addPart(new THREE.SphereGeometry(0.22, 16, 14), whiteMat, 0, 0.84, -0.16);
  addPart(new THREE.SphereGeometry(0.20, 14, 10, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.28, Math.PI * 0.32), visorMat, 0, 0.85, -0.12, 0, Math.PI, 0, false);
  addPart(new THREE.TorusGeometry(0.35, 0.036, 8, 18, Math.PI), carbonMat, 0, 0.86, 0.02, Math.PI * 0.48, 0, 0);
  addPart(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 8), carbonMat, 0, 0.74, 0.34, -0.35, 0, 0);
  addPart(new THREE.BoxGeometry(0.22, 0.04, 0.03), ledMat, 0, 0.74, 0.22, 0, 0, 0, false);

  addPart(new THREE.BoxGeometry(2.04, 0.06, 0.44), carbonMat, 0, 0.24, 2.46);
  addPart(new THREE.BoxGeometry(1.94, 0.05, 0.26), goldMat, 0, 0.31, 2.34, 0.16, 0, 0);
  for (const s of [-1, 1]) {
    addPart(new THREE.BoxGeometry(0.06, 0.28, 0.56), whiteMat, s * 1.02, 0.33, 2.44);
  }

  addPart(new THREE.BoxGeometry(1.88, 0.07, 0.46), carbonMat, 0, 1.12, -1.78, 0.14, 0, 0);
  addPart(new THREE.BoxGeometry(1.84, 0.05, 0.24), goldMat, 0, 1.24, -1.86, 0.24, 0, 0);
  for (const s of [-1, 1]) {
    addPart(new THREE.BoxGeometry(0.07, 0.62, 0.58), whiteMat, s * 0.94, 0.96, -1.78);
    addPart(new THREE.BoxGeometry(0.08, 0.56, 0.28), carbonMat, s * 0.36, 0.82, -1.74);
  }

  addPart(new THREE.BoxGeometry(0.14, 0.18, 0.06), brakeMat, 0, 0.46, -2.06, 0, 0, 0, false);
  addPart(new THREE.BoxGeometry(0.32, 0.06, 0.06), brakeMat, -0.62, 0.54, -1.88, 0, 0, 0, false);
  addPart(new THREE.BoxGeometry(0.32, 0.06, 0.06), brakeMat,  0.62, 0.54, -1.88, 0, 0, 0, false);

  let flameGroup = null, brakeLight = null, boostLight = null;
  if (!isGhost) {
    flameGroup = new THREE.Group();
    const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xff7718, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0x00f6ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const s of [-0.26, 0.26]) {
      const fOut = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.35, 10), outerFlameMat);
      fOut.rotation.x = -Math.PI * 0.5;
      fOut.position.set(s, 0.42, -2.55);
      flameGroup.add(fOut);
      const fIn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.95, 10), innerFlameMat);
      fIn.rotation.x = -Math.PI * 0.5;
      fIn.position.set(s, 0.42, -2.35);
      flameGroup.add(fIn);
    }
    flameGroup.visible = false;
    root.add(flameGroup);

    brakeLight = new THREE.PointLight(0xff2030, 0, 6.5);
    brakeLight.position.set(0, 0.55, -2.35);
    root.add(brakeLight);

    boostLight = new THREE.PointLight(0x00e5ff, 0, 9.0);
    boostLight.position.set(0, 0.55, -2.55);
    root.add(boostLight);
  }

  const wheelPivots = [];
  const wheelSpinners = [];
  const wheelSpecs = [
    { x: -0.96, y: 0.36, z:  1.42, r: 0.36, w: 0.34, front: true },
    { x:  0.96, y: 0.36, z:  1.42, r: 0.36, w: 0.34, front: true },
    { x: -1.02, y: 0.39, z: -1.24, r: 0.39, w: 0.42, front: false },
    { x:  1.02, y: 0.39, z: -1.24, r: 0.39, w: 0.42, front: false }
  ];

  wheelSpecs.forEach((ws) => {
    const pivot = new THREE.Group();
    pivot.position.set(ws.x, ws.y, ws.z);
    root.add(pivot);

    if (!isGhost) {
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.14, ws.r * 0.52, ws.r * 0.42), caliperMat);
      cal.position.set(ws.x > 0 ? -0.05 : 0.05, 0.06, -0.09);
      pivot.add(cal);
    }

    const spinner = new THREE.Group();
    pivot.add(spinner);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(ws.r, ws.r, ws.w, 20), rubberMat);
    tire.rotation.z = Math.PI * 0.5;
    if (!isGhost) { tire.castShadow = true; tire.receiveShadow = true; }
    spinner.add(tire);

    if (!isGhost) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(ws.r * 0.72, 0.018, 6, 20), goldMat);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.x = ws.x > 0 ? ws.w * 0.5 + 0.005 : -(ws.w * 0.5 + 0.005);
      spinner.add(ring);
    }

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(ws.r * 0.54, ws.r * 0.54, ws.w + 0.02, 16), rimMat);
    hub.rotation.z = Math.PI * 0.5;
    spinner.add(hub);

    if (!isGhost) {
      for (let sp = 0; sp < 5; sp++) {
        const ang = (sp / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(ws.w + 0.04, ws.r * 0.46, 0.05), darkMat);
        spoke.position.set(0, Math.cos(ang) * ws.r * 0.24, Math.sin(ang) * ws.r * 0.24);
        spoke.rotation.x = ang;
        spinner.add(spoke);
      }
    }

    wheelPivots.push({ pivot, front: ws.front, baseY: ws.y });
    wheelSpinners.push(spinner);
  });

  return { root, wheelPivots, wheelSpinners, brakeMat, flameGroup, brakeLight, boostLight };
}

// ---------------- Ribbon BufferGeometry Helpers ----------------
function buildRibbonGeometry(pts, widthFnL, widthFnR, yOffFn, uScale, vScale, includeGapFn) {
  const pos = [], norm = [], uv = [], indices = [];
  let vertCount = 0;
  let prevValid = false;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const valid = includeGapFn ? includeGapFn(p) : !p.gap;
    if (!valid) { prevValid = false; continue; }

    const wL = widthFnL(p), wR = widthFnR(p), yOff = yOffFn(p);
    const lx = p.x + p.rx * wL + p.nx * yOff;
    const ly = p.y + p.ry * wL + p.ny * yOff;
    const lz = p.z + p.rz * wL + p.nz * yOff;

    const rx = p.x + p.rx * wR + p.nx * yOff;
    const ry = p.y + p.ry * wR + p.ny * yOff;
    const rz = p.z + p.rz * wR + p.nz * yOff;

    pos.push(lx, ly, lz, rx, ry, rz);
    norm.push(p.nx, p.ny, p.nz, p.nx, p.ny, p.nz);
    const vCoord = p.s * vScale;
    uv.push(0, vCoord, uScale, vCoord);

    if (prevValid) {
      const a = vertCount - 2, b = vertCount - 1, c = vertCount, d = vertCount + 1;
      indices.push(a, c, d, a, d, b);
    }
    vertCount += 2;
    prevValid = true;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return geo;
}

function buildWallRibbonGeometry(pts, sideSign, hBot, hTop) {
  const pos = [], norm = [], uv = [], indices = [];
  let vertCount = 0, prevValid = false;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.gap) { prevValid = false; continue; }
    const w = sideSign * (p.halfW + 1.08);
    const bx = p.x + p.rx * w + p.nx * hBot;
    const by = p.y + p.ry * w + p.ny * hBot;
    const bz = p.z + p.rz * w + p.nz * hBot;
    const tx = p.x + p.rx * w + p.nx * hTop;
    const ty = p.y + p.ry * w + p.ny * hTop;
    const tz = p.z + p.rz * w + p.nz * hTop;

    const nx = -sideSign * p.rx, ny = -sideSign * p.ry, nz = -sideSign * p.rz;
    pos.push(bx, by, bz, tx, ty, tz);
    norm.push(nx, ny, nz, nx, ny, nz);
    uv.push(p.s * 0.12, 0, p.s * 0.12, 1);

    if (prevValid) {
      const a = vertCount - 2, b = vertCount - 1, c = vertCount, d = vertCount + 1;
      if (sideSign < 0) indices.push(a, b, d, a, d, c);
      else indices.push(a, d, b, a, c, d);
    }
    vertCount += 2;
    prevValid = true;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return geo;
}

// ---------------- Main Three.js WebGL2 PBR Engine ----------------
const canvas = document.getElementById('glCanvas');
const speedCanvas = document.getElementById('speedLines');
const speedCtx = speedCanvas.getContext('2d');

let renderer = null, scene = null, camera = null;
let sunLight = null, hemiLight = null, envRT = null;
let trackGroup = null, skyMesh = null;
let playerCar = null, ghostCar = null;
let cpLedMeshes = [];
let boostTex = null, glowSpriteTex = null;
let asphaltMaps = null, curbMaps = null, carbonMaps = null, turfTex = null, crowdTex = null, checkerTex = null;
let webgl2Active = false;

const MAX_PARTICLES = 240;
const partPos = new Float32Array(MAX_PARTICLES * 3);
const partCol = new Float32Array(MAX_PARTICLES * 3);
const partVel = new Float32Array(MAX_PARTICLES * 3);
const partLife = new Float32Array(MAX_PARTICLES);
let partCursor = 0;
let partGeo = null, partPoints = null;

function spawnParticle(x, y, z, vx, vy, vz, r, g, b, life) {
  if (saveData.quality === 'performance' && Math.random() < 0.6) return;
  const i = partCursor;
  partCursor = (partCursor + 1) % MAX_PARTICLES;
  partPos[i * 3] = x; partPos[i * 3 + 1] = y; partPos[i * 3 + 2] = z;
  partVel[i * 3] = vx; partVel[i * 3 + 1] = vy; partVel[i * 3 + 2] = vz;
  partCol[i * 3] = r; partCol[i * 3 + 1] = g; partCol[i * 3 + 2] = b;
  partLife[i] = life;
}

function updateParticles(dt) {
  if (!partGeo) return;
  for (let i = 0; i < MAX_PARTICLES; i++) {
    if (partLife[i] > 0) {
      partLife[i] -= dt;
      partPos[i * 3]     += partVel[i * 3] * dt;
      partPos[i * 3 + 1] += partVel[i * 3 + 1] * dt;
      partPos[i * 3 + 2] += partVel[i * 3 + 2] * dt;
      partVel[i * 3 + 1] -= 4.5 * dt;
      if (partLife[i] <= 0) partPos[i * 3 + 1] = -9999;
    }
  }
  partGeo.attributes.position.needsUpdate = true;
  partGeo.attributes.color.needsUpdate = true;
}

function initRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  webgl2Active = renderer.capabilities.isWebGL2;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / Math.max(1, window.innerHeight), 0.4, 2400);

  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  asphaltMaps = createAsphaltMaps(maxAniso);
  curbMaps = createCurbMaps(maxAniso);
  carbonMaps = createCarbonMaps(maxAniso);
  turfTex = createTurfTexture(maxAniso);
  boostTex = createBoostTexture(maxAniso);
  crowdTex = createCrowdTexture(maxAniso);
  checkerTex = createCheckerTexture(maxAniso);
  glowSpriteTex = createGlowSpriteTexture();

  hemiLight = new THREE.HemisphereLight(0xc8e6ff, 0x355c3a, 0.92);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
  sunLight.castShadow = true;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 230;
  sunLight.shadow.camera.left = -52;
  sunLight.shadow.camera.right = 52;
  sunLight.shadow.camera.top = 52;
  sunLight.shadow.camera.bottom = -52;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);

  playerCar = buildFormulaCar(carbonMaps, false);
  scene.add(playerCar.root);

  ghostCar = buildFormulaCar(carbonMaps, true);
  scene.add(ghostCar.root);

  for (let i = 0; i < MAX_PARTICLES; i++) partPos[i * 3 + 1] = -9999;
  partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
  partGeo.setAttribute('color', new THREE.BufferAttribute(partCol, 3));
  const partMat = new THREE.PointsMaterial({
    size: 1.15, map: glowSpriteTex, vertexColors: true,
    transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
  });
  partPoints = new THREE.Points(partGeo, partMat);
  partPoints.frustumCulled = false;
  scene.add(partPoints);

  applyQuality(saveData.quality, false);
}

function applyQuality(mode, toast) {
  if (!['ultra', 'high', 'performance'].includes(mode)) mode = 'ultra';
  saveData.quality = mode;
  saveJSON(SAVE_KEY, saveData);

  if (renderer) {
    const dpr = mode === 'ultra' ? Math.min(window.devicePixelRatio || 1, 2.0)
      : mode === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5)
      : 1.0;
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    if (mode === 'performance') {
      renderer.shadowMap.enabled = false;
      sunLight.castShadow = false;
    } else {
      renderer.shadowMap.enabled = true;
      sunLight.castShadow = true;
      const sz = mode === 'ultra' ? 2048 : 1024;
      if (sunLight.shadow.mapSize.width !== sz) {
        sunLight.shadow.mapSize.set(sz, sz);
        if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
      }
    }
    renderer.shadowMap.needsUpdate = true;
  }

  const label = mode === 'ultra' ? 'Ultra' : (mode === 'high' ? 'High' : 'Perf');
  document.getElementById('btnQualityHud').textContent = '✨ ' + label;
  document.getElementById('btnPauseQuality').textContent = '✨ Graphics: ' + (mode === 'performance' ? 'Performance' : label);
  document.querySelectorAll('.qbtn').forEach(b => b.classList.toggle('active', b.dataset.qual === mode));
  if (toast) showToast('Graphics set to ' + (mode === 'performance' ? 'Performance' : label));
}

function buildTrackScene(track) {
  if (trackGroup) scene.remove(trackGroup);
  if (skyMesh) scene.remove(skyMesh);
  if (envRT) { envRT.dispose(); envRT = null; }

  const skyCfg = track.def.sky;
  skyMesh = createSkyDome(skyCfg);
  scene.add(skyMesh);
  scene.fog = new THREE.FogExp2(skyCfg.fog, 0.00088);

  envRT = buildPMREMEnvironment(renderer, skyCfg);
  scene.environment = envRT.texture;

  trackGroup = new THREE.Group();
  cpLedMeshes = [];
  const pts = track.pts;

  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x < minX) minX = pts[i].x;
    if (pts[i].x > maxX) maxX = pts[i].x;
    if (pts[i].z < minZ) minZ = pts[i].z;
    if (pts[i].z > maxZ) maxZ = pts[i].z;
  }
  const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5;
  const rad = Math.max(maxX - minX, maxZ - minZ) * 0.65 + 150;

  const turfMesh = new THREE.Mesh(
    new THREE.CircleGeometry(rad * 1.15, 64),
    new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.90, metalness: 0.0 })
  );
  turfMesh.rotation.x = -Math.PI * 0.5;
  turfMesh.position.set(cx, -0.15, cz);
  turfMesh.receiveShadow = true;
  trackGroup.add(turfMesh);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbac4d4, roughness: 0.78, metalness: 0.08, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd0d9e6, roughness: 0.28, metalness: 0.86, envMapIntensity: 1.35 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x202b3f, roughness: 0.48, metalness: 0.55, side: THREE.DoubleSide });
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
  const ledRibbonMat = new THREE.MeshStandardMaterial({ color: skyCfg.accent, emissive: skyCfg.accent, emissiveIntensity: 1.6, side: THREE.DoubleSide });

  const bowlWall = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.96, rad * 0.94, 14, 40, 1, true), concreteMat);
  bowlWall.position.set(cx, 7, cz);
  trackGroup.add(bowlWall);

  const ledRibbon = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.955, rad * 0.955, 2.8, 40, 1, true), ledRibbonMat);
  ledRibbon.position.set(cx, 15.2, cz);
  trackGroup.add(ledRibbon);

  const standTier = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.12, rad * 0.96, 36, 40, 1, true), crowdMat);
  standTier.position.set(cx, 34, cz);
  trackGroup.add(standTier);

  const roofRing = new THREE.Mesh(new THREE.RingGeometry(rad * 0.90, rad * 1.16, 40), roofMat);
  roofRing.rotation.x = Math.PI * 0.5;
  roofRing.position.set(cx, 54, cz);
  trackGroup.add(roofRing);

  const floodBankMat = new THREE.MeshBasicMaterial({ color: 0xfff8eb });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    const px = cx + Math.cos(a) * (rad * 0.98);
    const pz = cz + Math.sin(a) * (rad * 0.98);
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.8, 86, 8), steelMat);
    pylon.position.set(px, 43, pz);
    trackGroup.add(pylon);

    const bank = new THREE.Mesh(new THREE.BoxGeometry(18, 7, 4), floodBankMat);
    bank.position.set(px, 86, pz);
    bank.lookAt(cx, 6, cz);
    trackGroup.add(bank);

    const flare = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSpriteTex, color: 0xfff4dd, transparent: true, opacity: 0.78,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    flare.position.set(px, 86, pz);
    flare.scale.set(42, 42, 1);
    trackGroup.add(flare);
  }

  const asphaltGeo = buildRibbonGeometry(pts, p => -p.halfW, p => p.halfW, () => 0.0, 1.0, 0.065);
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltMaps.map,
    normalMap: asphaltMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: asphaltMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    envMapIntensity: 0.9
  });
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.receiveShadow = true;
  trackGroup.add(asphaltMesh);

  const curbMat = new THREE.MeshStandardMaterial({
    map: curbMaps.map, normalMap: curbMaps.normalMap, normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.72, metalness: 0.04
  });
  const curbL = new THREE.Mesh(buildRibbonGeometry(pts, p => -(p.halfW + 1.05), p => -p.halfW, () => 0.06, 1.0, 0.16), curbMat);
  const curbR = new THREE.Mesh(buildRibbonGeometry(pts, p => p.halfW, p => p.halfW + 1.05, () => 0.06, 1.0, 0.16), curbMat);
  curbL.receiveShadow = true; curbR.receiveShadow = true;
  trackGroup.add(curbL, curbR);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xd4dfee, roughness: 0.25, metalness: 0.86, envMapIntensity: 1.4, side: THREE.DoubleSide });
  const wallBaseMat = new THREE.MeshStandardMaterial({ color: 0x8f9cb0, roughness: 0.82, metalness: 0.10, side: THREE.DoubleSide });
  for (const sgn of [-1, 1]) {
    const baseWall = new THREE.Mesh(buildWallRibbonGeometry(pts, sgn, -1.1, 0.58), wallBaseMat);
    baseWall.castShadow = true; baseWall.receiveShadow = true;
    const topRail = new THREE.Mesh(buildWallRibbonGeometry(pts, sgn, 0.58, 1.12), railMat);
    topRail.castShadow = true; topRail.receiveShadow = true;
    trackGroup.add(baseWall, topRail);
  }

  const boostGeo = buildRibbonGeometry(pts, p => -p.halfW * 0.58, p => p.halfW * 0.58, () => 0.05, 1.0, 0.18, p => !p.gap && p.boost);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex, emissiveMap: boostTex, emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.9, roughness: 0.25, metalness: 0.2
  });
  trackGroup.add(new THREE.Mesh(boostGeo, boostMat));

  const pierGeo = new THREE.CylinderGeometry(1.1, 1.45, 1.0, 10);
  for (let i = 6; i < pts.length - 6; i += 14) {
    const p = pts[i];
    if (p.gap || p.y < 3.0) continue;
    const ph = p.y - 0.5;
    const pier = new THREE.Mesh(pierGeo, concreteMat);
    pier.scale.set(1, ph, 1);
    pier.position.set(p.x, ph * 0.5 - 0.2, p.z);
    pier.castShadow = true; pier.receiveShadow = true;
    trackGroup.add(pier);
  }

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x2a3446, roughness: 0.42, metalness: 0.78, envMapIntensity: 1.25 });
  const checkerMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.5, metalness: 0.1 });

  function addGantry(p, kind, cpIdx) {
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw;
    const w = p.halfW + 1.5;
    const h = kind === 'cp' ? 7.0 : 7.8;

    for (const s of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, h, 1.15), trussMat);
      col.position.set(s * w, h * 0.5, 0);
      col.castShadow = true; col.receiveShadow = true;
      g.add(col);
    }

    const span = w * 2 + 1.15;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 1.2, 1.0), trussMat);
    beam.position.set(0, h, 0);
    beam.castShadow = true;
    g.add(beam);

    if (kind === 'finish' || kind === 'start') {
      const banner = new THREE.Mesh(new THREE.BoxGeometry(span - 0.6, 1.5, 1.12), checkerMat);
      banner.position.set(0, h - 0.15, 0);
      g.add(banner);
    } else {
      const ledMat = new THREE.MeshStandardMaterial({
        color: 0x00e5ff, emissive: 0x00d8ff, emissiveIntensity: 2.2, roughness: 0.2
      });
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(span - 1.2, 0.55, 1.14), ledMat);
      ledBar.position.set(0, h - 0.2, 0);
      g.add(ledBar);
      cpLedMeshes.push({ cpIndex: cpIdx, mat: ledMat });
    }
    trackGroup.add(g);
  }

  addGantry(pts[7], 'start', 0);
  addGantry(pts[track.finishIdx], 'finish', 0);
  for (let i = 0; i < track.cpList.length; i++) {
    addGantry(pts[track.cpList[i]], 'cp', i + 1);
  }

  scene.add(trackGroup);
}

// ---------------- Game State & Trackmania Physics ----------------
let currentTrackIdx = 0;
let currentTrack = TRACKS[0];
let screen = 'menu';
let raceTimer = 0;
let wheelSpin = 0;
let steerVisual = 0;
let cameraFov = 62;
const camPos = new THREE.Vector3(0, 8, -14);
const camTarget = new THREE.Vector3(0, 3, 10);
let menuAngle = 0;
let lastMedal = null;

const car = {
  x: 0, y: 2.2, z: 0,
  vx: 0, vy: 0, vz: 0,
  yaw: 0, pitch: 0, roll: 0,
  speed: 0, grounded: true,
  segIdx: 4, lastCpIdx: 0, lastCpSeg: 4,
  cpTimes: [], boostTimer: 0, suspBounce: 0, airTime: 0,
  braking: false
};

let runFrames = [], lastFrameRec = 0, activeGhost = null, ghostPos = null;
const keys = { up: false, down: false, left: false, right: false };
const touchState = { up: false, down: false, left: false, right: false };
let forceTouch = false;

function loadTrack(idx) {
  currentTrackIdx = clamp(idx, 0, TRACKS.length - 1);
  currentTrack = TRACKS[currentTrackIdx];
  buildTrackScene(currentTrack);
  setupGhostForTrack();
  resetCarToStart(true);
  document.getElementById('hudTrackName').textContent = currentTrack.def.num + ' · ' + currentTrack.def.name;
  document.getElementById('pauseTrackInfo').textContent = currentTrack.def.num + ' · ' + currentTrack.def.name;
  renderTrackCards();
}

function setupGhostForTrack() {
  const saved = saveData.tracks[currentTrack.def.id];
  if (saved && saved.ghost && Array.isArray(saved.ghost.frames) && saved.ghost.frames.length > 2) {
    activeGhost = { time: saved.best, source: 'PB Ghost (' + fmtTime(saved.best) + ')', cpTimes: saved.cpTimes || [], frames: saved.ghost.frames };
  } else {
    activeGhost = currentTrack.defaultGhost;
  }
  document.getElementById('hudGhost').textContent = '👻 ' + activeGhost.source;
}

function resetCarToStart(withCountdown) {
  const p = currentTrack.pts[4];
  car.x = p.x; car.y = p.y; car.z = p.z;
  car.vx = 0; car.vy = 0; car.vz = 0;
  car.yaw = p.yaw; car.pitch = p.pitch; car.roll = p.bank;
  car.speed = 0; car.grounded = true; car.braking = false;
  car.segIdx = 4; car.lastCpIdx = 0; car.lastCpSeg = 4;
  car.cpTimes = []; car.boostTimer = 0; car.suspBounce = 0; car.airTime = 0;
  raceTimer = 0;
  runFrames = [{ t: 0, x: car.x, y: car.y, z: car.z, yaw: car.yaw, pitch: car.pitch, roll: car.roll }];
  lastFrameRec = 0;
  ghostPos = sampleGhost(0);

  for (const cp of cpLedMeshes) {
    cp.mat.color.setHex(0x00e5ff);
    cp.mat.emissive.setHex(0x00d8ff);
  }

  const bx = Math.sin(car.yaw), bz = Math.cos(car.yaw);
  camPos.set(car.x - bx * 10.8, car.y + 4.3, car.z - bz * 10.8);
  camTarget.set(car.x + bx * 10, car.y + 1.6, car.z + bz * 10);
  cameraFov = 62;
  document.getElementById('timerBox').textContent = '00:00.00';
  document.getElementById('hudCp').textContent = 'CP 0/' + currentTrack.cpList.length;
  document.getElementById('splitPill').classList.remove('show');
  if (withCountdown) {
    showBanner('GO!', 550);
    AudioSys.beep(880, 0.18, 'triangle', 0.14);
  }
}

function respawnAtCheckpoint() {
  if (screen !== 'racing') return;
  const p = currentTrack.pts[car.lastCpSeg];
  car.x = p.x; car.y = p.y + 0.1; car.z = p.z;
  car.vx = 0; car.vy = 0; car.vz = 0;
  car.yaw = p.yaw; car.pitch = p.pitch; car.roll = p.bank;
  car.speed = 0; car.grounded = true;
  car.segIdx = car.lastCpSeg; car.boostTimer = 0; car.airTime = 0;
  showToast(car.lastCpIdx > 0 ? ('Respawned at CP ' + car.lastCpIdx) : 'Respawned at Start');
  AudioSys.beep(420, 0.12, 'sine', 0.12);
}

function sampleGhost(t) {
  if (!activeGhost || !activeGhost.frames || !activeGhost.frames.length) return null;
  const fr = activeGhost.frames;
  if (t <= fr[0].t) return fr[0];
  const last = fr[fr.length - 1];
  if (t >= last.t) return last;
  let lo = 0, hi = fr.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (fr[mid].t <= t) lo = mid; else hi = mid;
  }
  const a = fr[lo], b = fr[hi];
  const u = (t - a.t) / Math.max(0.0001, b.t - a.t);
  let dy = b.yaw - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  return {
    x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u),
    yaw: a.yaw + dy * u, pitch: lerp(a.pitch, b.pitch, u), roll: lerp(a.roll, b.roll, u)
  };
}

function findNearestSegment(x, y, z, hintIdx) {
  const pts = currentTrack.pts;
  const lo = Math.max(0, hintIdx - 18), hi = Math.min(pts.length - 1, hintIdx + 28);
  let bestI = hintIdx, bestD2 = 1e18;
  for (let i = lo; i <= hi; i++) {
    const p = pts[i];
    const dx = x - p.x, dy = (y - p.y) * 0.45, dz = z - p.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) { bestD2 = d2; bestI = i; }
  }
  return bestI;
}

function stepPhysics(dt) {
  raceTimer += dt;
  const accelIn = (keys.up || touchState.up) ? 1 : 0;
  const brakeIn = (keys.down || touchState.down) ? 1 : 0;
  const steerIn = ((keys.left || touchState.left) ? 1 : 0) - ((keys.right || touchState.right) ? 1 : 0);
  car.braking = !!brakeIn;
  steerVisual = lerp(steerVisual, steerIn, Math.min(1, dt * 14));

  const segIdx = findNearestSegment(car.x, car.y, car.z, car.segIdx);
  const seg = currentTrack.pts[segIdx];
  car.segIdx = segIdx;

  if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);

  const MAX_SPEED = car.boostTimer > 0 ? 116 : 82;
  const ACCEL = 48, BRAKE = 68, DRAG = 8.5;

  if (car.grounded) {
    if (seg.gap) {
      car.grounded = false;
      car.airTime = 0;
      const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      const launchPitch = Math.max(0.16, seg.pitch + 0.14);
      car.vx = fx * car.speed * Math.cos(launchPitch);
      car.vz = fz * car.speed * Math.cos(launchPitch);
      car.vy = Math.max(9.5, car.speed * Math.sin(launchPitch) + 4.0);
    } else {
      if (seg.boost) {
        if (car.boostTimer <= 0.1) AudioSys.boost();
        car.boostTimer = 1.05;
        car.speed = Math.min(118, Math.max(car.speed + 95 * dt, 98));
      }

      if (accelIn) car.speed += ACCEL * dt;
      else if (brakeIn) {
        if (car.speed > 2) car.speed -= BRAKE * dt;
        else car.speed = Math.max(-22, car.speed - 32 * dt);
      } else {
        if (car.speed > 0) car.speed = Math.max(0, car.speed - DRAG * dt);
        else if (car.speed < 0) car.speed = Math.min(0, car.speed + DRAG * 2 * dt);
      }
      if (car.speed > MAX_SPEED) car.speed = Math.max(MAX_SPEED, car.speed - 28 * dt);

      const spdAbs = Math.abs(car.speed);
      const steerFactor = clamp(spdAbs / 14, 0, 1) * (1.85 - clamp(spdAbs / 150, 0, 0.55));
      const dirSign = car.speed >= -0.1 ? 1 : -1;
      car.yaw += steerIn * steerFactor * dirSign * dt;
      if (Math.abs(seg.bank) > 0.05 && car.speed > 20) car.yaw += Math.sin(seg.bank) * 0.24 * dt;

      const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      const grip = Math.min(1, dt * (spdAbs > 65 ? 9.5 : 14.0));
      car.vx = lerp(car.vx, fx * car.speed, grip);
      car.vz = lerp(car.vz, fz * car.speed, grip);
      car.x += car.vx * dt; car.z += car.vz * dt;

      const nIdx = findNearestSegment(car.x, car.y, car.z, car.segIdx);
      const nSeg = currentTrack.pts[nIdx];
      car.segIdx = nIdx;
      if (!nSeg.gap) {
        const ndx = car.x - nSeg.x, ndy = car.y - nSeg.y, ndz = car.z - nSeg.z;
        let nLat = ndx * nSeg.rx + ndy * nSeg.ry + ndz * nSeg.rz;
        const maxLat = nSeg.halfW - 0.95;
        if (Math.abs(nLat) > maxLat) {
          const sgn = nLat > 0 ? 1 : -1;
          nLat = sgn * maxLat;
          car.x = nSeg.x + nSeg.rx * nLat;
          car.z = nSeg.z + nSeg.rz * nLat;
          let diff = nSeg.yaw - car.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          car.yaw += diff * 0.35;
          car.speed *= 0.92;
          car.vx = Math.sin(car.yaw) * car.speed;
          car.vz = Math.cos(car.yaw) * car.speed;
          for (let sp = 0; sp < 4; sp++) {
            spawnParticle(car.x, car.y + 0.5, car.z, (Math.random() - 0.5) * 9, 3 + Math.random() * 5, (Math.random() - 0.5) * 9, 1.0, 0.72, 0.2, 0.38);
          }
        }
        car.y = nSeg.y + nSeg.ry * nLat;
        car.vy = 0;
        car.pitch = lerp(car.pitch, nSeg.pitch, Math.min(1, dt * 14));
        car.roll = lerp(car.roll, nSeg.bank - steerIn * 0.06, Math.min(1, dt * 12));
      }
    }
  } else {
    car.airTime += dt;
    car.vy -= 26.0 * dt;
    car.yaw += steerIn * 0.45 * dt;
    car.x += car.vx * dt; car.y += car.vy * dt; car.z += car.vz * dt;
    car.pitch = lerp(car.pitch, clamp(car.vy * 0.025, -0.35, 0.35), Math.min(1, dt * 6));
    car.roll = lerp(car.roll, 0, Math.min(1, dt * 4));

    const nIdx = findNearestSegment(car.x, car.y, car.z, car.segIdx);
    const nSeg = currentTrack.pts[nIdx];
    car.segIdx = nIdx;
    const ndx = car.x - nSeg.x, ndy = car.y - nSeg.y, ndz = car.z - nSeg.z;
    const nLat = ndx * nSeg.rx + ndy * nSeg.ry + ndz * nSeg.rz;
    const deckY = nSeg.y + nSeg.ry * nLat;

    if (!nSeg.gap && car.vy <= 0 && car.y <= deckY + 0.45 && car.y >= deckY - 3.5 && Math.abs(nLat) <= nSeg.halfW + 1.4) {
      car.y = deckY; car.vy = 0; car.grounded = true;
      car.suspBounce = 0.34;
      car.speed = Math.hypot(car.vx, car.vz);
      AudioSys.land();
      for (let d = 0; d < 10; d++) {
        spawnParticle(car.x + (Math.random() - 0.5) * 1.8, car.y + 0.25, car.z + (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 6, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 6, 0.85, 0.88, 0.92, 0.45);
      }
    } else if (car.y < deckY - 12 || car.y < -10) {
      respawnAtCheckpoint();
      return;
    }
  }

  if (car.boostTimer > 0) {
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    for (let k = 0; k < 2; k++) {
      spawnParticle(
        car.x - fx * 2.2 + (Math.random() - 0.5) * 0.7,
        car.y + 0.4 + Math.random() * 0.2,
        car.z - fz * 2.2 + (Math.random() - 0.5) * 0.7,
        -fx * 8 + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 1.5, -fz * 8 + (Math.random() - 0.5) * 2,
        0.05, 0.92, 1.0, 0.34
      );
    }
  }

  if (car.suspBounce > 0) car.suspBounce = Math.max(0, car.suspBounce - dt * 2.0);
  wheelSpin += car.speed * dt * 2.4;

  for (let c = car.lastCpIdx; c < currentTrack.cpList.length; c++) {
    const cpSeg = currentTrack.cpList[c];
    if (car.segIdx >= cpSeg) {
      car.lastCpIdx = c + 1;
      car.lastCpSeg = cpSeg;
      car.cpTimes.push(raceTimer);
      document.getElementById('hudCp').textContent = 'CP ' + car.lastCpIdx + '/' + currentTrack.cpList.length;
      AudioSys.checkpoint();
      for (const l of cpLedMeshes) {
        if (l.cpIndex === car.lastCpIdx) {
          l.mat.color.setHex(0x2ee68b);
          l.mat.emissive.setHex(0x22ff88);
        }
      }
      const gCp = activeGhost && activeGhost.cpTimes && activeGhost.cpTimes[c];
      if (typeof gCp === 'number') {
        const delta = raceTimer - gCp;
        showSplit('CP ' + car.lastCpIdx + '  ' + fmtDelta(delta), delta <= 0 ? 'ahead' : 'behind');
      } else {
        showSplit('CP ' + car.lastCpIdx + '  ' + fmtTime(raceTimer), 'neutral');
      }
    } else break;
  }

  if (raceTimer - lastFrameRec >= 0.08) {
    lastFrameRec = raceTimer;
    runFrames.push({
      t: +raceTimer.toFixed(3),
      x: +car.x.toFixed(2), y: +car.y.toFixed(2), z: +car.z.toFixed(2),
      yaw: +car.yaw.toFixed(3), pitch: +car.pitch.toFixed(3), roll: +car.roll.toFixed(3)
    });
  }

  ghostPos = sampleGhost(raceTimer);

  if (car.segIdx >= currentTrack.finishIdx && car.lastCpIdx >= currentTrack.cpList.length) {
    finishRace();
  }
}

function finishRace() {
  screen = 'finished';
  AudioSys.updateEngine(0, false, false);
  AudioSys.fanfare();
  for (let i = 0; i < 36; i++) {
    spawnParticle(car.x, car.y + 2.5, car.z, (Math.random() - 0.5) * 18, 6 + Math.random() * 12, (Math.random() - 0.5) * 18,
      Math.random() > 0.5 ? 1.0 : 0.2, 0.9, Math.random() > 0.5 ? 0.3 : 1.0, 1.1);
  }

  const finalTime = +raceTimer.toFixed(2);
  runFrames.push({
    t: finalTime, x: +car.x.toFixed(2), y: +car.y.toFixed(2), z: +car.z.toFixed(2),
    yaw: +car.yaw.toFixed(3), pitch: +car.pitch.toFixed(3), roll: +car.roll.toFixed(3)
  });

  const medal = getMedalForTime(currentTrack, finalTime);
  lastMedal = medal;
  const tid = currentTrack.def.id;
  const prev = saveData.tracks[tid];
  const prevBest = prev ? prev.best : null;
  const isPB = (prevBest === null || finalTime < prevBest);

  if (isPB) {
    saveData.tracks[tid] = {
      best: finalTime, medal: medal.id,
      cpTimes: car.cpTimes.map(t => +t.toFixed(2)),
      ghost: { frames: runFrames }
    };
    saveJSON(SAVE_KEY, saveData);
    setupGhostForTrack();
  }

  document.getElementById('finMedalIcon').textContent = medal.icon;
  const lbl = document.getElementById('finMedalLabel');
  lbl.textContent = medal.label;
  lbl.style.color = medal.color;
  document.getElementById('finTime').textContent = fmtTime(finalTime);

  const deltaEl = document.getElementById('finDelta');
  if (isPB) {
    deltaEl.textContent = prevBest !== null
      ? ('NEW PERSONAL BEST! (' + fmtDelta(finalTime - prevBest) + ') · Ghost Updated!')
      : 'FIRST PERSONAL BEST! · Your Ghost is Saved!';
    deltaEl.style.color = '#2ee68b';
  } else {
    deltaEl.textContent = fmtDelta(finalTime - prevBest) + ' vs Personal Best (' + fmtTime(prevBest) + ')';
    deltaEl.style.color = '#ff8b94';
  }

  const m = currentTrack.medals;
  document.getElementById('finTargets').innerHTML = [
    { k: '🥉 Bronze', v: m.bronze, ok: finalTime <= m.bronze },
    { k: '🥈 Silver', v: m.silver, ok: finalTime <= m.silver },
    { k: '🥇 Gold',   v: m.gold,   ok: finalTime <= m.gold },
    { k: '🏆 Author', v: m.author, ok: finalTime <= m.author }
  ].map(x => '<div class="fin-box ' + (x.ok ? 'earned' : '') + '"><strong>' + x.k + '</strong>' + fmtTime(x.v) + '</div>').join('');

  document.getElementById('btnFinNext').style.display = currentTrackIdx < TRACKS.length - 1 ? '' : 'none';
  document.getElementById('finishOverlay').classList.remove('hidden');
  renderTrackCards();
}

// ---------------- Screen-Space Speed Lines ----------------
function drawSpeedLines(kmh, boosting) {
  const active = screen === 'racing' && (kmh > 250 || boosting) && saveData.quality !== 'performance';
  speedCanvas.style.opacity = active ? String(clamp((kmh - 230) / 140, 0.25, 0.72)) : '0';
  if (!active) return;
  const w = speedCanvas.width, h = speedCanvas.height;
  speedCtx.clearRect(0, 0, w, h);
  const cx = w * 0.5, cy = h * 0.52;
  const maxR = Math.hypot(cx, cy);
  speedCtx.strokeStyle = boosting ? 'rgba(0, 235, 255, 0.38)' : 'rgba(255, 255, 255, 0.24)';
  speedCtx.lineWidth = 2;
  const t = performance.now() * 0.012;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + Math.sin(t + i) * 0.04;
    const r0 = maxR * (0.62 + ((i * 37 + t * 18) % 25) * 0.008);
    const r1 = maxR * 1.05;
    speedCtx.beginPath();
    speedCtx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    speedCtx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    speedCtx.stroke();
  }
}

// ---------------- Render Loop ----------------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  speedCanvas.width = w; speedCanvas.height = h;
  if (renderer && camera) {
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  updateTouchVisibility();
}
window.addEventListener('resize', resize);

function updateTouchVisibility() {
  const isTouch = forceTouch || ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;
  document.getElementById('touchControls').classList.toggle('active', isTouch && screen === 'racing');
}

const sunDirVec = new THREE.Vector3();
let lastTs = performance.now();

function loop(ts) {
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;

  if (boostTex) boostTex.offset.y -= dt * 2.4;

  let kmh = 0;
  if (screen === 'racing') {
    stepPhysics(dt);
    kmh = Math.round(Math.abs(car.speed) * 3.2);
    document.getElementById('timerBox').textContent = fmtTime(raceTimer);
    document.getElementById('spdNum').textContent = kmh;
    document.getElementById('spdBar').style.width = clamp((kmh / 365) * 100, 0, 100) + '%';
    const gear = kmh < 50 ? 1 : kmh < 105 ? 2 : kmh < 165 ? 3 : kmh < 230 ? 4 : kmh < 300 ? 5 : 6;
    document.getElementById('gearTxt').textContent = 'GEAR ' + gear;
    document.getElementById('boostTag').classList.toggle('on', car.boostTimer > 0);
    AudioSys.updateEngine(clamp(Math.abs(car.speed) / 110, 0, 1), car.boostTimer > 0, true);
  } else {
    AudioSys.updateEngine(0, false, false);
  }

  updateParticles(dt);
  drawSpeedLines(kmh, car.boostTimer > 0);

  const bounceY = -Math.sin(car.suspBounce * Math.PI) * 0.16;
  playerCar.root.position.set(car.x, car.y + bounceY, car.z);
  playerCar.root.rotation.order = 'YXZ';
  playerCar.root.rotation.set(-car.pitch, car.yaw, car.roll);

  for (let w = 0; w < 4; w++) {
    const wp = playerCar.wheelPivots[w];
    wp.pivot.rotation.y = wp.front ? steerVisual * 0.36 : 0;
    wp.pivot.position.y = wp.baseY - bounceY * 0.5;
    playerCar.wheelSpinners[w].rotation.x = wheelSpin;
  }
  playerCar.brakeMat.emissiveIntensity = car.braking ? 4.8 : 1.1;
  if (playerCar.brakeLight) playerCar.brakeLight.intensity = car.braking ? 4.2 : 0.4;
  const flaming = (car.boostTimer > 0 || car.speed > 76) && screen === 'racing';
  if (playerCar.flameGroup) {
    playerCar.flameGroup.visible = flaming;
    if (flaming) {
      const s = (car.boostTimer > 0 ? 1.35 : 0.68) + Math.sin(ts * 0.045) * 0.22;
      playerCar.flameGroup.scale.set(1, 1, s);
    }
  }
  if (playerCar.boostLight) playerCar.boostLight.intensity = car.boostTimer > 0 ? 5.5 : 0;

  if (ghostPos && screen !== 'menu') {
    ghostCar.root.visible = true;
    ghostCar.root.position.set(ghostPos.x, ghostPos.y, ghostPos.z);
    ghostCar.root.rotation.order = 'YXZ';
    ghostCar.root.rotation.set(-ghostPos.pitch, ghostPos.yaw, ghostPos.roll);
  } else {
    ghostCar.root.visible = false;
  }

  const sd = currentTrack.def.sky.sunDir;
  sunDirVec.set(sd[0], sd[1], sd[2]).normalize();
  const focusX = screen === 'menu' ? currentTrack.pts[24].x : car.x;
  const focusY = screen === 'menu' ? currentTrack.pts[24].y : car.y;
  const focusZ = screen === 'menu' ? currentTrack.pts[24].z : car.z;
  sunLight.target.position.set(focusX, focusY, focusZ);
  sunLight.position.set(focusX + sunDirVec.x * 95, focusY + sunDirVec.y * 95, focusZ + sunDirVec.z * 95);

  let targetFov = 62;
  if (screen === 'menu') {
    menuAngle += dt * 0.22;
    const p = currentTrack.pts[Math.min(currentTrack.pts.length - 1, 22)];
    camPos.set(p.x + Math.cos(menuAngle) * 24, p.y + 11.5, p.z + Math.sin(menuAngle) * 24);
    camTarget.set(p.x, p.y + 1.8, p.z);
  } else {
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    const dist = 9.8 + clamp(car.speed / 82, 0, 1.4) * 2.1;
    const height = 3.9 + (car.grounded ? 0 : 0.85);
    camPos.lerp(new THREE.Vector3(car.x - fx * dist, car.y + height, car.z - fz * dist), Math.min(1, dt * 10));
    camTarget.lerp(new THREE.Vector3(car.x + fx * 12, car.y + 1.5, car.z + fz * 12), Math.min(1, dt * 14));
    targetFov = 62 + clamp(car.speed / 115, 0, 1) * 14 + (car.boostTimer > 0 ? 7 : 0);
  }
  cameraFov = lerp(cameraFov, targetFov, Math.min(1, dt * 7));
  if (Math.abs(camera.fov - cameraFov) > 0.05) {
    camera.fov = cameraFov;
    camera.updateProjectionMatrix();
  }
  camera.position.copy(camPos);
  camera.lookAt(camTarget);

  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// ---------------- UI Wiring ----------------
function renderTrackCards() {
  const grid = document.getElementById('trackGrid');
  grid.innerHTML = '';
  TRACKS.forEach((tr, idx) => {
    const saved = saveData.tracks[tr.def.id];
    const bestStr = saved && saved.best ? fmtTime(saved.best) : '--:--.--';
    const medalObj = saved && saved.best ? getMedalForTime(tr, saved.best) : { icon: '⚪' };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tcard' + (idx === currentTrackIdx ? ' selected' : '');
    btn.setAttribute('data-track', idx);
    btn.innerHTML =
      '<div class="tcard-top"><span class="tnum">' + tr.def.num + ' · ' + tr.def.diff + '</span><span class="tmedal" title="Best Medal">' + medalObj.icon + '</span></div>' +
      '<div class="tname">' + tr.def.name + '</div>' +
      '<div class="tdesc">' + tr.def.desc + '</div>' +
      '<div class="tstats"><span>PB <span class="tbest">' + bestStr + '</span></span><span>🥇 ' + fmtTime(tr.medals.gold) + ' · 🏆 ' + fmtTime(tr.medals.author) + '</span></div>';
    btn.addEventListener('click', () => {
      if (currentTrackIdx === idx) startRace(idx);
      else loadTrack(idx);
    });
    grid.appendChild(btn);
  });
}

function openMenu() {
  screen = 'menu';
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('pauseOverlay').classList.add('hidden');
  document.getElementById('finishOverlay').classList.add('hidden');
  document.getElementById('menuOverlay').classList.remove('hidden');
  updateTouchVisibility();
  updateAdBadge();
  renderTrackCards();
}

function startRace(idx) {
  if (typeof idx === 'number' && idx !== currentTrackIdx) loadTrack(idx);
  AudioSys.startEngine();
  screen = 'racing';
  document.getElementById('menuOverlay').classList.add('hidden');
  document.getElementById('pauseOverlay').classList.add('hidden');
  document.getElementById('finishOverlay').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  resetCarToStart(true);
  updateTouchVisibility();
}

function instantRestart() {
  if (screen === 'menu') return;
  document.getElementById('pauseOverlay').classList.add('hidden');
  document.getElementById('finishOverlay').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  screen = 'racing';
  resetCarToStart(false);
  updateTouchVisibility();
}

function togglePause() {
  if (screen === 'racing') {
    screen = 'paused';
    document.getElementById('pauseOverlay').classList.remove('hidden');
    updateTouchVisibility();
  } else if (screen === 'paused') {
    screen = 'racing';
    document.getElementById('pauseOverlay').classList.add('hidden');
    updateTouchVisibility();
  }
}

function cycleQuality() {
  const order = ['ultra', 'high', 'performance'];
  const next = order[(order.indexOf(saveData.quality) + 1) % order.length];
  applyQuality(next, true);
}

window.addEventListener('keydown', (e) => {
  if (document.getElementById('bugOverlay').classList.contains('hidden') === false) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w') { keys.up = true; e.preventDefault(); }
  else if (k === 'arrowdown' || k === 's') { keys.down = true; e.preventDefault(); }
  else if (k === 'arrowleft' || k === 'a') { keys.left = true; e.preventDefault(); }
  else if (k === 'arrowright' || k === 'd') { keys.right = true; e.preventDefault(); }
  else if (k === 'r') { e.preventDefault(); instantRestart(); }
  else if (k === 'backspace') { if (screen === 'racing') { e.preventDefault(); respawnAtCheckpoint(); } }
  else if (k === 'm') { e.preventDefault(); AudioSys.toggle(); }
  else if (k === 'escape') { if (screen === 'racing' || screen === 'paused') { e.preventDefault(); togglePause(); } }
  else if ((k === 'enter' || k === ' ') && screen === 'menu') { e.preventDefault(); startRace(currentTrackIdx); }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w') keys.up = false;
  else if (k === 'arrowdown' || k === 's') keys.down = false;
  else if (k === 'arrowleft' || k === 'a') keys.left = false;
  else if (k === 'arrowright' || k === 'd') keys.right = false;
});

function bindTouchBtn(id, prop) {
  const el = document.getElementById(id);
  const activePointers = new Set();
  const set = (on) => { touchState[prop] = on; el.classList.toggle('pressed', on); el.classList.toggle('on', on); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (err) {} activePointers.add(e.pointerId); set(true); AudioSys.startEngine(); });
  const end = (e) => { activePointers.delete(e.pointerId); if (activePointers.size === 0) set(false); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
bindTouchBtn('tLeft', 'left');
bindTouchBtn('tRight', 'right');
bindTouchBtn('tGas', 'up');
bindTouchBtn('tBrake', 'down');

document.getElementById('btnStartRace').addEventListener('click', () => startRace(currentTrackIdx));
document.getElementById('btnTracks').addEventListener('click', openMenu);
document.getElementById('btnRestart').addEventListener('click', instantRestart);
document.getElementById('btnRespawn').addEventListener('click', respawnAtCheckpoint);
document.getElementById('btnMute').addEventListener('click', () => AudioSys.toggle());
document.getElementById('menuMuteBtn').addEventListener('click', () => AudioSys.toggle());
document.getElementById('btnPause').addEventListener('click', togglePause);
document.getElementById('btnResume').addEventListener('click', togglePause);
document.getElementById('btnResumeX').addEventListener('click', togglePause);
document.getElementById('btnPauseRestart').addEventListener('click', instantRestart);
document.getElementById('btnPauseTracks').addEventListener('click', openMenu);
document.getElementById('btnQualityHud').addEventListener('click', cycleQuality);
document.getElementById('btnPauseQuality').addEventListener('click', cycleQuality);
document.querySelectorAll('.qbtn').forEach(b => b.addEventListener('click', () => applyQuality(b.dataset.qual, true)));
document.getElementById('btnToggleTouch').addEventListener('click', () => { forceTouch = !forceTouch; updateTouchVisibility(); showToast(forceTouch ? 'Touch controls ON' : 'Touch controls Auto'); });
document.getElementById('btnFinAgain').addEventListener('click', instantRestart);
document.getElementById('btnFinNext').addEventListener('click', () => startRace(Math.min(TRACKS.length - 1, currentTrackIdx + 1)));
document.getElementById('btnFinTracks').addEventListener('click', openMenu);

document.getElementById('btnShare').addEventListener('click', () => {
  const t = +raceTimer.toFixed(2);
  const m = getMedalForTime(currentTrack, t);
  const diffA = t - currentTrack.medals.author;
  const text = '🏎️ Stadium Sprint v' + VERSION + '\nTrack ' + currentTrack.def.num + ': ' + currentTrack.def.name + '\n' + m.icon + ' ' + fmtTime(t) + ' (' + m.label.replace('!', '') + ')\nvs Author: ' + fmtDelta(diffA) + '\nPlay: https://boring-hub-preview-derekjmichtich-4268.vercel.app/games/stadium-sprint/';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('Share card copied!')).catch(() => showToast('Share text ready!'));
  } else showToast('Share card ready!');
  window.__LAST_SHARE_CARD__ = text;
});

let prevScreenBeforeBug = 'menu';
function openBugModal() {
  prevScreenBeforeBug = screen;
  if (screen === 'racing') screen = 'paused';
  document.getElementById('bugNote').value = '';
  document.getElementById('bugOverlay').classList.remove('hidden');
}
function closeBugModal() {
  document.getElementById('bugOverlay').classList.add('hidden');
  if (prevScreenBeforeBug === 'racing') screen = 'racing';
}
document.getElementById('btnBug').addEventListener('click', openBugModal);
document.getElementById('menuBugBtn').addEventListener('click', openBugModal);
document.getElementById('btnPauseBug').addEventListener('click', openBugModal);
document.getElementById('btnBugClose').addEventListener('click', closeBugModal);
document.getElementById('btnBugCancel').addEventListener('click', closeBugModal);
document.getElementById('bugForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const note = document.getElementById('bugNote').value.trim();
  if (!note) { showToast('Please enter a short note'); return; }
  const arr = loadJSON(BUG_KEY, []);
  const list = Array.isArray(arr) ? arr : [];
  list.push({
    gameId: 'stadium-sprint', version: VERSION, track: currentTrack.def.id,
    type: document.getElementById('bugType').value,
    viewport: window.innerWidth + 'x' + window.innerHeight,
    timestamp: new Date().toISOString(), note, source: 'game'
  });
  saveJSON(BUG_KEY, list);
  try { const sent = list[list.length - 1]; if (window.BoringHubFeedback) window.BoringHubFeedback.send(sent); else fetch('https://feedback.boring-hub.workers.dev/api/bug-report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent) }).catch(() => {}); } catch (_) {}
  closeBugModal();
  showToast('Report saved! Thank you.');
});

// ---------------- Hub & QA Hooks ----------------
const qaApi = {
  getState: () => ({
    version: VERSION,
    renderer: webgl2Active ? 'three-webgl2-pbr' : 'three-webgl1-pbr',
    webglActive: !!renderer,
    webgl2Active,
    quality: saveData.quality,
    shadowsEnabled: !!(renderer && renderer.shadowMap.enabled),
    screen,
    trackIndex: currentTrackIdx,
    trackId: currentTrack.def.id,
    trackName: currentTrack.def.name,
    timer: +raceTimer.toFixed(3),
    speed: +car.speed.toFixed(2),
    kmh: Math.round(Math.abs(car.speed) * 3.2),
    segIdx: car.segIdx,
    totalSegs: currentTrack.pts.length,
    cpPassed: car.lastCpIdx,
    totalCps: currentTrack.cpList.length,
    grounded: car.grounded,
    boostTimer: +car.boostTimer.toFixed(2),
    finished: screen === 'finished',
    lastMedal: lastMedal ? lastMedal.id : null,
    pbTime: (saveData.tracks[currentTrack.def.id] && saveData.tracks[currentTrack.def.id].best) || null,
    ghostActive: !!(ghostPos && activeGhost),
    ghostSource: activeGhost ? activeGhost.source : null,
    muted: AudioSys.isMuted(),
    adFreeActive: isAdFreeActive(),
    tracks: TRACKS.map(t => ({ id: t.def.id, name: t.def.name, medals: t.medals, cps: t.cpList.length }))
  }),
  setTrack: (idx) => { loadTrack(idx); },
  setQuality: (q) => { applyQuality(q, false); },
  startRace: (idx) => { startRace(typeof idx === 'number' ? idx : currentTrackIdx); },
  restart: () => { instantRestart(); },
  respawnCP: () => { respawnAtCheckpoint(); },
  stepToCheckpoint: (cpOneBased) => {
    const idx = clamp((cpOneBased || 1) - 1, 0, currentTrack.cpList.length - 1);
    const seg = currentTrack.cpList[idx];
    const p = currentTrack.pts[seg];
    car.x = p.x; car.y = p.y; car.z = p.z; car.yaw = p.yaw; car.pitch = p.pitch; car.roll = p.bank;
    car.segIdx = seg; car.speed = 65; car.vx = Math.sin(p.yaw) * 65; car.vz = Math.cos(p.yaw) * 65;
    stepPhysics(0.016);
  },
  teleportToFinish: (customTimeSec) => {
    for (let i = 0; i < currentTrack.cpList.length; i++) {
      if (car.cpTimes.length <= i) car.cpTimes.push(+((customTimeSec || 10) * ((i + 1) / (currentTrack.cpList.length + 1))).toFixed(2));
    }
    car.lastCpIdx = currentTrack.cpList.length;
    car.segIdx = currentTrack.finishIdx;
    const p = currentTrack.pts[currentTrack.finishIdx];
    car.x = p.x; car.y = p.y; car.z = p.z; car.yaw = p.yaw;
    if (typeof customTimeSec === 'number') raceTimer = customTimeSec;
    finishRace();
  }
};
window.__STADIUM_QA__ = qaApi;
window.BoringHubHooks = {
  gameId: 'stadium-sprint', version: VERSION, bugReportEndpoint: 'https://feedback.boring-hub.workers.dev/api/bug-report',
  getState: qaApi.getState, isAdFreeActive, syncAdFree: updateAdBadge
};

// ---------------- Boot ----------------
initRenderer();
resize();
updateMuteUI();
updateAdBadge();
setInterval(updateAdBadge, 2000);
loadTrack(0);
openMenu();
requestAnimationFrame(loop);
