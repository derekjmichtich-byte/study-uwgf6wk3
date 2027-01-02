// Park Havoc 3D — Over-the-Shoulder Third-Person Destructible Park Arena Shooter
import * as THREE from "three";
import { SoundEngine } from "./audio.js";
import { ParkArena3D, ARENA_SIZE, ARENA_HALF, PLAY_LIMIT, getZoneName } from "./3d-arena.js";
import { ShipyardArena3D, SHIPYARD_PLAY_LIMIT, getShipyardZoneName } from "./3d-shipyard.js";
import { FIGHTERS, FIGHTER_ORDER, createFighterMesh, FirstPersonViewmodel } from "./3d-fighters.js";
import { Vfx3D } from "./3d-vfx.js";
import { ParkNet3DClient } from "./3d-net.js";
import { AssetManager3D } from "./3d-assets.js";
import { BodycamPostPipeline } from "./3d-post.js";

const $ = (id) => document.getElementById(id);

const canvas = $("gameCanvas");
const radarCanvas = $("radarCanvas");
const radarCtx = radarCanvas.getContext("2d");

const audio = new SoundEngine();

// ---- Kids' Study Site Back Link & Ad-Free Badge ----
function initHubConventions() {
  const path = location.pathname;
  if (path.includes("/study-uwgf6wk3/")) {
    let kid = null;
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      const m = ref && ref.origin === location.origin ? ref.pathname.match(/\/(owen|eli|kathryn)\/(index\.html)?$/) : null;
      kid = (m && m[1]) || sessionStorage.getItem("kidsGameBack") || sessionStorage.getItem("kidsHub") || "eli";
    } catch { kid = "eli"; }
    const backUrl = `../../${kid}/`;
    const kLink = $("kidsBackLink");
    const sLink = $("setupBackLink");
    if (kLink) { kLink.href = backUrl; kLink.innerHTML = '← <span class="hide-sm">Study</span>'; }
    if (sLink) { sLink.href = backUrl; sLink.textContent = "← Study"; }
  }
  try {
    const until = Number(localStorage.getItem("boringHub_adFreeUntil") || "0");
    if (until > Date.now()) $("adFreeBadge")?.classList.remove("hidden");
  } catch {}
}
initHubConventions();

// ---- Graphics Tier (STD / ULTRA), Camera Mode (FP / TP) & Bodycam FX Persistence ----
const TIER_KEY = "parkHavoc3d_tier";
const CAM_MODE_KEY = "parkHavoc3d_camMode";
const BODYCAM_FX_KEY = "parkHavoc3d_bodycamFx";
const MAP_KEY = "parkHavoc3d_map";
const urlParams = new URLSearchParams(location.search);
let selectedMap = urlParams.get("map") === "park" ? "park" : "shipyard";

let gfxTier = window.innerWidth >= 900 ? "ultra" : "std";
try {
  const savedTier = localStorage.getItem(TIER_KEY);
  if (savedTier === "std" || savedTier === "ultra") gfxTier = savedTier;
} catch {}

let camMode = "fp"; // Option A First-Person Bodycam default
try {
  const savedCam = localStorage.getItem(CAM_MODE_KEY);
  if (savedCam === "fp" || savedCam === "tp") camMode = savedCam;
} catch {}

let bodycamFxOn = false;
const MOTION_BLUR_KEY = "parkHavoc3d_motionBlur";
let motionBlurSetting = "off";
try {
  const savedMb = localStorage.getItem(MOTION_BLUR_KEY);
  if (savedMb === "low" || savedMb === "off") motionBlurSetting = savedMb;
} catch {}
const deathLog = [];
let lastDeathKiller = "";
let deathStartedAt = 0;
try {
  const savedFx = localStorage.getItem(BODYCAM_FX_KEY);
  if (savedFx === "1") bodycamFxOn = true; else if (savedFx === "0") bodycamFxOn = false;
} catch {}

// ---- Three.js WebGL2 Scene, Camera & Golden-Hour Lighting ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
const dprCap = gfxTier === "ultra" ? 1.75 : 1.25;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Tonemapping is performed inside BodycamPostPipeline (Lottes filmic)
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#c9a57b");
scene.fog = new THREE.FogExp2("#6f5f4a", 0.0052);

const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.12, 540);
scene.add(camera);
camera.layers.set(0);

const hemiLight = new THREE.HemisphereLight("#b7cbe0", "#3a4630", 0.72);
scene.add(hemiLight);

// Low-angle late-afternoon golden-hour sun casting rich long park shadows (Mockup A & B)
const SUN_OFFSET = new THREE.Vector3(-76, 44, -58);
const SUN_DIR = SUN_OFFSET.clone().normalize();
const sunLight = new THREE.DirectionalLight("#ffc27a", 3.15);
sunLight.position.copy(SUN_OFFSET);
sunLight.castShadow = true;
const shadowRes = gfxTier === "ultra" ? 2048 : 1024;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 230;
const dCam = gfxTier === "ultra" ? 72 : 52;
sunLight.shadow.camera.left = -dCam;
sunLight.shadow.camera.right = dCam;
sunLight.shadow.camera.top = dCam;
sunLight.shadow.camera.bottom = -dCam;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.035;
scene.add(sunLight);
scene.add(sunLight.target);
sunLight.layers.set(0);
hemiLight.layers.set(0);

const postPipeline = new BodycamPostPipeline(renderer, { tier: gfxTier });
postPipeline.bodycamEnabled = bodycamFxOn;

const assetMgr = new AssetManager3D(renderer, gfxTier);
function applyMapEnvironment(mapId) {
  const isShip = mapId === "shipyard";
  postPipeline.setMapPreset(mapId);
  if (isShip) {
    scene.background = assetMgr.shipyardBgTex || new THREE.Color("#111926");
    scene.backgroundIntensity = 0.28;
    scene.environmentIntensity = 0.65;
    scene.environment = assetMgr.shipyardEnvMap || null;
    scene.fog = new THREE.FogExp2("#1b2638", 0.0058);
    hemiLight.color.set("#6288b8");
    hemiLight.groundColor.set("#2c2824");
    hemiLight.intensity = 0.92;
    SUN_OFFSET.set(-85, 28, -42);
    SUN_DIR.copy(SUN_OFFSET).normalize();
    sunLight.position.copy(SUN_OFFSET);
    sunLight.color.set("#ff9448");
    sunLight.intensity = 2.15;
  } else {
    scene.background = assetMgr.parkBgTex || new THREE.Color("#c9a57b");
    scene.backgroundIntensity = 1.0;
    scene.environmentIntensity = 1.0;
    scene.environment = assetMgr.parkEnvMap || null;
    scene.fog = new THREE.FogExp2("#6f5f4a", 0.0052);
    hemiLight.color.set("#b7cbe0");
    hemiLight.groundColor.set("#3a4630");
    hemiLight.intensity = 0.72;
    SUN_OFFSET.set(-76, 44, -58);
    SUN_DIR.copy(SUN_OFFSET).normalize();
    sunLight.position.copy(SUN_OFFSET);
    sunLight.color.set("#ffc27a");
    sunLight.intensity = 3.15;
  }
}
function createArenaForMap(mapId) {
  applyMapEnvironment(mapId);
  return mapId === "shipyard"
    ? new ShipyardArena3D(scene, assetMgr, { tier: gfxTier })
    : new ParkArena3D(scene, assetMgr, { tier: gfxTier });
}
let assetsReady = false;
let arena = null;
let vfx = new Vfx3D(scene, assetMgr, { tier: gfxTier });
let fpView = null;
let lastYaw = 0;
let lastPitch = 0;
let motionX = 0;
let motionY = 0;
let mouseDX = 0;
let mouseDY = 0;
let damagePulse = 0;
let ammoCur = 30;
let ammoRes = 120;

const state = {
  running: false,
  mode: "ai_duel", // ai_duel | ai_ffa | online
  difficulty: "normal",
  selectedFighter: "arsenal",
  playerName: "Player",
  selfId: "local_self",
  roomCode: "",
  isOnline: false,
  roundEndsAt: Date.now() + 5 * 60 * 1000,
  killLimit: 10,
  scoped: false,
  shake: 0,
  time: 0,
  actors: new Map(),
  projectiles: [],
  pendingEvents: [],
  lastNetSend: 0,
  pointerLocked: false,
};

const keys = new Set();
const joy = { active: false, id: null, dx: 0, dy: 0, cx: 0, cy: 0 };
const dragLook = { active: false, id: null, x: 0, y: 0 };

// ---- Helpers ----
function showBanner(msg, ms = 2200) {
  const el = $("bannerToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => el.classList.remove("show"), ms);
}

function showToast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 2000);
}

function addKillFeed(text, borderColor = "#ff9f1c") {
  const feed = $("killFeed");
  if (!feed) return;
  const item = document.createElement("div");
  item.className = "kf-item";
  item.style.borderLeftColor = borderColor;
  item.textContent = text;
  feed.prepend(item);
  while (feed.children.length > 5) feed.lastChild.remove();
  setTimeout(() => item.remove(), 6500);
}

function flashScreen(color = "#ffffff", opacity = 0.75) {
  const el = $("screenFlash");
  if (!el) return;
  el.style.background = color;
  el.style.opacity = String(opacity);
  setTimeout(() => { el.style.opacity = "0"; }, 120);
}

function flashCrosshairHit() {
  const ch = $("crosshair");
  if (!ch) return;
  ch.classList.add("hit");
  clearTimeout(flashCrosshairHit._t);
  flashCrosshairHit._t = setTimeout(() => ch.classList.remove("hit"), 130);
}

function getForwardVector(yaw, pitch) {
  const cp = Math.cos(pitch);
  return new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).normalize();
}

function pickLocalSpawn(idx) {
  if (arena && typeof arena.getSpawnPoints === "function") {
    const list = arena.getSpawnPoints();
    const sp = list[Math.abs(idx) % list.length];
    return { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw };
  }
  if (idx === 0) {
    const x = 14, z = 20;
    return { x, y: arena ? arena.getGroundY(x, z) : 0, z, yaw: 0.62 };
  }
  const spots = [
    [-24, 34], [28, -32], [-44, -28], [46, 32],
    [0, 62], [0, -68], [-82, 18], [86, -18],
  ];
  const [x, z] = spots[idx % spots.length];
  return { x, y: arena.getGroundY(x, z) + 0.2, z, yaw: Math.atan2(-x, -z) };
}

// ---- Actor Creation ----
function createActor({ id, name, fighterId, color, isSelf = false, isBot = false, isRemote = false, x = 0, y = 0, z = 0, yaw = 0 }) {
  const def = FIGHTERS[fighterId] || FIGHTERS.deadeye;
  const meshCtrl = createFighterMesh(fighterId, color || def.color, name, isSelf, assetMgr);
  meshCtrl.root.position.set(x, y, z);
  meshCtrl.root.rotation.y = yaw;
  scene.add(meshCtrl.root);

  const actor = {
    id,
    name: name || def.name,
    fighterId,
    color: color || def.color,
    isSelf,
    isBot,
    isRemote,
    x,
    y,
    z,
    tx: x,
    ty: y,
    tz: z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    tyaw: yaw,
    tpitch: 0,
    hp: def.maxHp,
    maxHp: def.maxHp,
    isMech: false,
    alive: true,
    ult: 0,
    kills: 0,
    deaths: 0,
    cooldowns: [0, 0, 0, 0],
    recoil: 0,
    isGrounded: true,
    respawnTimer: 0,
    spawnProtectUntil: Date.now() + 3000,
    botTimer: 0.4 + Math.random() * 0.6,
    botStrafeDir: Math.random() < 0.5 ? -1 : 1,
    stompActive: false,
    meshCtrl,
  };
  state.actors.set(id, actor);
  return actor;
}

function removeActor(id) {
  const a = state.actors.get(id);
  if (!a) return;
  scene.remove(a.meshCtrl.root);
  state.actors.delete(id);
}

function clearWorld() {
  for (const id of Array.from(state.actors.keys())) removeActor(id);
  for (const pr of state.projectiles) releaseProjectileMesh(pr.mesh);
  state.projectiles = [];
  state.pendingEvents = [];
  const sameMap = arena && (Boolean(arena.isShipyard) === (selectedMap === "shipyard"));
  if (sameMap && typeof arena.reset === "function") {
    arena.reset();
    applyMapEnvironment(selectedMap);
  } else {
    if (arena) arena.dispose();
    arena = createArenaForMap(selectedMap);
  }
  if (vfx && typeof vfx.reset === "function") {
    vfx.reset();
  } else {
    if (vfx) vfx.dispose();
    vfx = new Vfx3D(scene, assetMgr, { tier: gfxTier });
  }
}

// ---- Networking (16P Online 3D FFA) ----
const net = new ParkNet3DClient({
  onOpen() {
    showBanner("🌐 Connected to 3D Park Server!");
  },
  onClose(_ev, wasConnected) {
    if (state.isOnline && wasConnected) {
      showBanner("⚠️ Disconnected from 3D server");
    }
  },
  onMessage(msg) {
    if (!state.isOnline) return;
    if (msg.type === "welcome") {
      state.selfId = msg.selfId;
      state.roomCode = msg.room.code;
      state.roundEndsAt = msg.room.roundEndsAt || Date.now() + 300000;
      state.killLimit = msg.room.killLimit || 15;

      // Replay existing 3D craters & destroyed props for late joiners
      if (Array.isArray(msg.craters)) {
        for (const c of msg.craters) {
          arena.carveCrater(c.x, c.z ?? 0, c.r || 4.5, c.depth || 1.8, true);
        }
      }
      if (Array.isArray(msg.destroyedProps)) {
        for (const pid of msg.destroyedProps) arena.destroyPropById(pid, null, null);
      }

      for (const p of msg.players || []) {
        const isSelf = p.id === state.selfId;
        const a = createActor({
          id: p.id,
          name: p.name,
          fighterId: p.fighterId,
          color: p.color,
          isSelf,
          isRemote: !isSelf,
          x: p.x || 0,
          y: p.y ?? arena.getGroundY(p.x || 0, p.z || 0),
          z: p.z || 0,
          yaw: p.yaw || 0,
        });
        a.hp = p.hp;
        a.maxHp = p.maxHp;
        a.alive = p.alive !== false;
        a.kills = p.kills || 0;
        a.deaths = p.deaths || 0;
        a.isMech = Boolean(p.isMech);
        a.meshCtrl.setMechMode(a.isMech);
        a.meshCtrl.updateHud(a.hp, a.maxHp, a.name, a.isMech);
      }
      refreshMoveBar();
      addKillFeed(`🌐 Joined 3D Room ${state.roomCode} (${state.actors.size}/16)`, "#38bdf8");
      return;
    }

    if (msg.type === "player_join") {
      const p = msg.player;
      if (!p || state.actors.has(p.id)) return;
      createActor({
        id: p.id,
        name: p.name,
        fighterId: p.fighterId,
        color: p.color,
        isRemote: true,
        x: p.x || 0,
        y: p.y || 0,
        z: p.z || 0,
        yaw: p.yaw || 0,
      });
      addKillFeed(`➕ ${p.name} joined the 3D park`, "#38d97c");
      return;
    }

    if (msg.type === "player_leave") {
      const a = state.actors.get(msg.id);
      if (a) addKillFeed(`➖ ${a.name} left`, "#94a3b8");
      removeActor(msg.id);
      return;
    }

    if (msg.type === "player_state") {
      const a = state.actors.get(msg.id);
      if (!a || a.isSelf) return;
      a.tx = msg.x;
      a.ty = msg.y;
      a.tz = msg.z ?? a.tz;
      a.tyaw = msg.yaw ?? a.tyaw;
      a.tpitch = msg.pitch ?? a.tpitch;
      a.hp = msg.hp;
      a.alive = msg.alive;
      a.meshCtrl.root.visible = a.alive;
      if (Boolean(msg.isMech) !== a.isMech) {
        a.isMech = Boolean(msg.isMech);
        a.meshCtrl.setMechMode(a.isMech);
        vfx.spawnMechTransformRing(a.x, a.y, a.z);
        addKillFeed(`🤖 ${a.name} ${a.isMech ? "transformed into Giant Mech!" : "exited Mech"}`, "#22d3ee");
      }
      a.meshCtrl.updateHud(a.hp, a.maxHp, a.name, a.isMech);
      return;
    }

    if (msg.type === "crater") {
      arena.carveCrater(msg.x, msg.z ?? 0, msg.r || 4.5, msg.depth || 1.8, true);
      return;
    }

    if (msg.type === "prop_destroy") {
      arena.destroyPropById(msg.propId, vfx, audio);
      return;
    }

    if (msg.type === "action") {
      const a = state.actors.get(msg.fromId);
      if (!a) return;
      executeMoveVisualAndProj(a, msg.moveId, {
        origin: new THREE.Vector3(msg.x, msg.y, msg.z || 0),
        dir: new THREE.Vector3(msg.dx || 0, msg.dy || 0, msg.dz || -1).normalize(),
        target: new THREE.Vector3(msg.targetX || msg.x, msg.targetY || 0, msg.targetZ || 0),
        remoteVisualOnly: true,
      });
      return;
    }

    if (msg.type === "damage") {
      const target = state.actors.get(msg.targetId);
      if (!target) return;
      target.hp = msg.hp;
      target.meshCtrl.updateHud(target.hp, target.maxHp, target.name, target.isMech);
      if (target.isSelf) {
        target.vx += (msg.kbX || 0) * 0.6;
        target.vy = Math.max(target.vy, msg.kbY || 5);
        target.vz += (msg.kbZ || 0) * 0.6;
        flashScreen("#ff4d6d", 0.35);
        state.shake = Math.max(state.shake, 0.45);
        audio.playHit(msg.dmg >= 25);
      }
      return;
    }

    if (msg.type === "ko") {
      const victim = state.actors.get(msg.victimId);
      const killer = state.actors.get(msg.killerId);
      if (victim) {
        victim.alive = false;
        victim.hp = 0;
        victim.deaths += 1;
        victim.meshCtrl.root.visible = false;
        vfx.spawnExplosion(victim.x, victim.y + 1, victim.z, 4.5, "#ff4d6d");
        if (victim.isSelf) {
          victim.respawnTimer = 3.0;
          lastDeathKiller = msg.killerName || "Unknown";
          deathStartedAt = performance.now();
          deathLog.push({ t: Date.now(), reason: "online_ko", killer: lastDeathKiller });
          showBanner(`💥 KO'd by ${msg.killerName}! Respawning in 3s...`, 2800);
        }
      }
      if (killer) killer.kills += 1;
      audio.playKO();
      addKillFeed(`💀 ${msg.killerName} KO'd ${msg.victimName} (${msg.moveName})`, "#ff4d6d");
      return;
    }

    if (msg.type === "player_respawn") {
      const p = msg.player;
      const a = state.actors.get(p.id);
      if (!a) return;
      a.x = a.tx = p.x;
      a.y = a.ty = arena.getGroundY(p.x, p.z) + 0.2;
      a.z = a.tz = p.z;
      a.hp = p.hp;
      a.maxHp = p.maxHp;
      a.alive = true;
      a.isMech = false;
      a.meshCtrl.setMechMode(false);
      a.meshCtrl.root.visible = true;
      a.meshCtrl.updateHud(a.hp, a.maxHp, a.name, false);
      a.spawnProtectUntil = Date.now() + 3000;
      return;
    }

    if (msg.type === "round_end") {
      const winName = msg.winner ? msg.winner.name : "Park Champion";
      showBanner(`🏆 ${winName} wins the round! Fresh park loading...`, 4200);
      return;
    }

    if (msg.type === "round_reset") {
      arena.dispose();
      arena = createArenaForMap(selectedMap);
      state.roundEndsAt = msg.room.roundEndsAt || Date.now() + 300000;
      for (const p of msg.players || []) {
        const a = state.actors.get(p.id);
        if (!a) continue;
        a.x = a.tx = p.x;
        a.y = a.ty = 0.2;
        a.z = a.tz = p.z;
        a.hp = p.hp;
        a.kills = 0;
        a.deaths = 0;
        a.alive = true;
        a.isMech = false;
        a.meshCtrl.setMechMode(false);
        a.meshCtrl.root.visible = true;
      }
      showBanner("🌳 Fresh 3D Park Reset! Fight!", 2500);
    }
  },
});

// ---- Damage, Explosion & Cratering ----
function applyDamage(attacker, target, dmg, kbVec, moveName) {
  if (!target || !target.alive || target.id === attacker.id) return;
  if (Date.now() < target.spawnProtectUntil) return;

  if (state.isOnline) {
    if (attacker.isSelf) {
      net.send({
        type: "hit",
        targetId: target.id,
        dmg: Math.round(dmg),
        kbX: kbVec.x,
        kbY: kbVec.y,
        kbZ: kbVec.z,
        moveName,
      });
      attacker.ult = Math.min(100, attacker.ult + dmg * 0.55);
      flashCrosshairHit();
      audio.playHit(dmg >= 25);
    }
    return;
  }

  let finalDmg = dmg;
  if (target.fighterId === "titan" && target.isMech) finalDmg = Math.max(1, Math.round(dmg * 0.6));
  target.hp = Math.max(0, target.hp - finalDmg);
  target.vx += kbVec.x;
  target.vy = Math.max(target.vy, kbVec.y);
  target.vz += kbVec.z;
  target.meshCtrl.updateHud(target.hp, target.maxHp, target.name, target.isMech);

  attacker.ult = Math.min(100, attacker.ult + finalDmg * 0.55);
  if (attacker.isSelf) {
    flashCrosshairHit();
    audio.playHit(finalDmg >= 25);
  }
  if (target.isSelf) {
    flashScreen("#ff4d6d", 0.3);
    state.shake = Math.max(state.shake, 0.35);
  }

  if (target.hp <= 0) {
    target.alive = false;
    target.deaths += 1;
    target.meshCtrl.root.visible = false;
    target.respawnTimer = 3.0;
    attacker.kills += 1;
    vfx.spawnExplosion(target.x, target.y + 1.2, target.z, 5.0, "#ff4d6d");
    audio.playKO();
    addKillFeed(`💀 ${attacker.name} KO'd ${target.name} (${moveName})`, "#ff4d6d");

    if (target.isSelf) {
      lastDeathKiller = attacker.name || "Unknown";
      deathStartedAt = performance.now();
      deathLog.push({ t: Date.now(), reason: "local_ko", killer: lastDeathKiller, move: moveName });
      showBanner(`💥 KO'd by ${attacker.name}! Respawning in 3s...`, 2800);
    }
    if (!state.isOnline && attacker.kills >= state.killLimit) {
      finishLocalMatch(attacker);
    }
  }
}

function triggerBlast(attacker, x, y, z, radius, craterDepth, dmg, color, moveName, remoteVisualOnly = false) {
  vfx.spawnExplosion(x, y, z, radius, color);
  const scale = Math.min(2.2, radius / 5.5);
  audio.playExplosion(scale);

  const self = state.actors.get(state.selfId);
  if (self) {
    const dSelf = Math.hypot(self.x - x, self.z - z);
    if (dSelf < 45) {
      state.shake = Math.max(state.shake, Math.max(0.15, (1 - dSelf / 45) * scale * 0.85));
    }
  }

  if (remoteVisualOnly) return;

  // Real 3D Terrain Cratering
  if (craterDepth > 0.2) {
    arena.carveCrater(x, z, radius * 0.92, craterDepth, true);
    if (state.isOnline && attacker.isSelf) {
      net.send({ type: "crater", x, z, r: radius * 0.92, depth: craterDepth });
    }
  }

  // Real 3D Park Prop Destruction
  arena.damagePropsInRadius(x, z, radius * 1.1, dmg * 1.45, vfx, audio, (propId) => {
    if (state.isOnline && attacker.isSelf) {
      net.send({ type: "prop_destroy", propId });
    }
  });

  // Damage Actors in blast radius
  for (const target of state.actors.values()) {
    if (!target.alive || target.id === attacker.id) continue;
    const dx = target.x - x;
    const dy = (target.y + 1.2) - y;
    const dz = target.z - z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= radius + (target.isMech ? 1.8 : 0.9)) {
      const falloff = Math.max(0.3, 1 - dist / (radius + 2.5));
      const inv = 1 / Math.max(0.5, dist);
      applyDamage(
        attacker,
        target,
        Math.round(dmg * falloff),
        new THREE.Vector3(dx * inv * 14 * falloff, 8 + 7 * falloff, dz * inv * 14 * falloff),
        moveName
      );
    }
  }
}

// ---- Hitscan Ray & Projectile Spawning ----
function castRayAttack(attacker, origin, dir, maxRange, dmg, color, radius, moveName, isRail = false, remoteVisualOnly = false, visualOrigin = null, isPellet = false) {
  let bestDist = maxRange;
  let hitActor = null;
  let hitProp = null;

  // Check actors
  if (!remoteVisualOnly) {
    for (const target of state.actors.values()) {
      if (!target.alive || target.id === attacker.id) continue;
      const center = new THREE.Vector3(target.x, target.y + (target.isMech ? 2.4 : 1.35), target.z);
      const toC = new THREE.Vector3().subVectors(center, origin);
      const proj = toC.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      const closest = new THREE.Vector3().copy(origin).addScaledVector(dir, proj);
      const perp = closest.distanceTo(center);
      const hitRad = target.isMech ? 2.15 : 1.15;
      if (perp <= hitRad) {
        bestDist = proj;
        hitActor = target;
        hitProp = null;
      }
    }

    // Check props
    for (const p of arena.props) {
      if (p.destroyed) continue;
      const center = new THREE.Vector3(p.x, arena.getGroundY(p.x, p.z) + p.height * 0.45, p.z);
      const toC = new THREE.Vector3().subVectors(center, origin);
      const proj = toC.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      const closest = new THREE.Vector3().copy(origin).addScaledVector(dir, proj);
      if (Math.hypot(closest.x - p.x, closest.z - p.z) <= p.radius * 0.85 && closest.y <= center.y + p.height * 0.55) {
        bestDist = proj;
        hitProp = p;
        hitActor = null;
      }
    }
  }

  // Step ground intersection
  for (let t = 2; t < bestDist; t += 2.0) {
    const px = origin.x + dir.x * t;
    const py = origin.y + dir.y * t;
    const pz = origin.z + dir.z * t;
    if (Math.abs(px) > ARENA_HALF || Math.abs(pz) > ARENA_HALF || py <= arena.getGroundY(px, pz)) {
      bestDist = t;
      break;
    }
  }

  const end = new THREE.Vector3().copy(origin).addScaledVector(dir, bestDist);

  if (isRail) {
    vfx.spawnOrbitalRailshot(visualOrigin || origin, end);
    if (!remoteVisualOnly) {
      triggerBlast(attacker, end.x, end.y, end.z, 8.5, 3.0, dmg, "#22d3ee", moveName, false);
    }
  } else {
    vfx.spawnBeam(visualOrigin || origin, end, color, radius, 0.18);
    if (!remoteVisualOnly) {
      if (hitActor) {
        applyDamage(attacker, hitActor, dmg, new THREE.Vector3(dir.x * 7, 4.5, dir.z * 7), moveName);
        // v2.3.0: pellet/bullet hits use a small pooled spark instead of a mini explosion with a flash light.
        if (isPellet) vfx.spawnImpact(end.x, end.y, end.z, color, 1.0);
        else vfx.spawnExplosion(end.x, end.y, end.z, 1.4, color);
      } else if (hitProp) {
        arena.damageProp(hitProp, dmg * 1.4, vfx, audio, (propId) => {
          if (state.isOnline && attacker.isSelf) net.send({ type: "prop_destroy", propId });
        });
        if (isPellet) vfx.spawnImpact(end.x, end.y, end.z, "#ffd166", 0.9);
        else vfx.spawnExplosion(end.x, end.y, end.z, 1.3, "#ffd166");
      }
    }
  }
}

// v2.3.0: pooled projectile meshes (unit geometries + a small material cache) so firing never allocates or disposes GPU resources.
const _projSphereGeo = new THREE.SphereGeometry(1, 8, 6);
const _projNukeGeo = new THREE.CylinderGeometry(0.6, 0.85, 3.4, 8);
const _projMatCache = new Map();
const _projFree = { sphere: [], nuke: [] };
function _projMaterial(color, isNuke) {
  const key = (isNuke ? "n:" : "s:") + color;
  let m = _projMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: isNuke ? 1.1 : 0.75, roughness: 0.25 });
    _projMatCache.set(key, m);
  }
  return m;
}
function acquireProjectileMesh(isNuke, radius, color) {
  const pool = isNuke ? _projFree.nuke : _projFree.sphere;
  let mesh = pool.pop();
  if (!mesh) {
    mesh = new THREE.Mesh(isNuke ? _projNukeGeo : _projSphereGeo, _projMaterial(color, isNuke));
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.poolKind = isNuke ? "nuke" : "sphere";
  } else {
    mesh.material = _projMaterial(color, isNuke);
  }
  if (!isNuke) mesh.scale.setScalar(radius);
  mesh.visible = true;
  return mesh;
}
function releaseProjectileMesh(mesh) {
  scene.remove(mesh);
  mesh.visible = false;
  _projFree[mesh.userData.poolKind || "sphere"].push(mesh);
}

function spawnProjectile({ attacker, x, y, z, vx, vy, vz, gravity = 0, radius = 0.35, color = "#ff9f1c", blastRadius = 5.5, craterDepth = 1.8, dmg = 34, moveName = "Rocket", bounces = 0, life = 4.0, isNuke = false, remoteVisualOnly = false }) {
  const mesh = acquireProjectileMesh(isNuke, radius, color);
  mesh.position.set(x, y, z);
  scene.add(mesh);

  state.projectiles.push({
    attacker,
    mesh,
    x, y, z,
    vx, vy, vz,
    gravity,
    radius,
    color,
    blastRadius,
    craterDepth,
    dmg,
    moveName,
    bounces,
    life,
    isNuke,
    remoteVisualOnly,
  });
}

function findAimTargetPoint(origin, dir, maxDist = 145) {
  for (let t = 4; t <= maxDist; t += 1.8) {
    const px = origin.x + dir.x * t;
    const py = origin.y + dir.y * t;
    const pz = origin.z + dir.z * t;
    if (Math.abs(px) >= PLAY_LIMIT || Math.abs(pz) >= PLAY_LIMIT) {
      return new THREE.Vector3(
        Math.max(-PLAY_LIMIT + 4, Math.min(PLAY_LIMIT - 4, px)),
        arena.getGroundY(px, pz),
        Math.max(-PLAY_LIMIT + 4, Math.min(PLAY_LIMIT - 4, pz))
      );
    }
    const gy = arena.getGroundY(px, pz);
    if (py <= gy) return new THREE.Vector3(px, gy, pz);
  }
  const ex = Math.max(-PLAY_LIMIT + 4, Math.min(PLAY_LIMIT - 4, origin.x + dir.x * 36));
  const ez = Math.max(-PLAY_LIMIT + 4, Math.min(PLAY_LIMIT - 4, origin.z + dir.z * 36));
  return new THREE.Vector3(ex, arena.getGroundY(ex, ez), ez);
}

// v2.3.0: tracers and projectiles from the local player in first-person start at the visible viewmodel muzzle.
const _tracerOrigin = new THREE.Vector3();
function getLocalVisualMuzzle(actor, muzzle) {
  if (!actor || !actor.isSelf || camMode !== "fp" || !fpView || !fpView.visible || !fpView.getScreenAlignedMuzzle) return null;
  return fpView.getScreenAlignedMuzzle(camera, _tracerOrigin);
}

// ---- Execute Moves (Local, Bot & Remote Visual) ----
function executeMoveVisualAndProj(actor, moveId, opts = {}) {
  const remoteVisualOnly = Boolean(opts.remoteVisualOnly);
  const muzzle = opts.origin || actor.meshCtrl.getMuzzleWorldPos(new THREE.Vector3());
  const dir = opts.dir || getForwardVector(actor.yaw, actor.pitch);
  const targetPt = opts.target || findAimTargetPoint(muzzle, dir, 145);
  const visualMuzzle = remoteVisualOnly ? null : getLocalVisualMuzzle(actor, muzzle);
  const shotOrigin = visualMuzzle || muzzle;
  actor.recoil = 1.0;
  if (actor.isSelf) {
    if (fpView) fpView.triggerFire(actor.isMech ? "#ff9824" : "#ff8a24");
    if (ammoCur > 0) ammoCur--;
    else {
      const def = FIGHTERS[actor.fighterId] || FIGHTERS.arsenal;
      ammoCur = def.magSize || 30;
    }
  }

  switch (moveId) {
    case "sniper":
      audio.playSniper();
      castRayAttack(actor, muzzle, dir, 240, 36, "#ff4d6d", 0.08, "Sniper", false, remoteVisualOnly, visualMuzzle);
      break;
    case "shotgun":
    case "buckshot": {
      audio.playShotgun();
      const pellets = moveId === "buckshot" ? 6 : 5;
      const dmgEach = moveId === "buckshot" ? 7 : 6;
      for (let i = 0; i < pellets; i++) {
        const d = dir.clone();
        d.x += (Math.random() - 0.5) * 0.14;
        d.y += (Math.random() - 0.5) * 0.1;
        d.z += (Math.random() - 0.5) * 0.14;
        d.normalize();
        castRayAttack(actor, muzzle, d, 32, dmgEach, "#ffd166", 0.05, moveId === "buckshot" ? "Buckshot" : "Shotgun", false, remoteVisualOnly, visualMuzzle, true);
      }
      break;
    }
    case "grenade":
      audio.playGrenadeThrow();
      spawnProjectile({
        attacker: actor,
        x: shotOrigin.x, y: shotOrigin.y, z: shotOrigin.z,
        vx: dir.x * 26, vy: dir.y * 20 + 9.5, vz: dir.z * 26,
        gravity: 26, radius: 0.34, color: "#38d97c",
        blastRadius: 7.2, craterDepth: 2.2, dmg: 34, moveName: "Frag Grenade",
        bounces: 2, life: 2.2, remoteVisualOnly,
      });
      break;
    case "railshot":
      audio.playRailshot();
      castRayAttack(actor, muzzle, dir, 260, 58, "#22d3ee", 0.3, "Orbital Railshot", true, remoteVisualOnly, visualMuzzle);
      addKillFeed(`⚡ ${actor.name} fired Orbital Railshot!`, "#22d3ee");
      break;
    case "plasma":
      audio.playPlasma();
      spawnProjectile({
        attacker: actor,
        x: shotOrigin.x, y: shotOrigin.y, z: shotOrigin.z,
        vx: dir.x * 54, vy: dir.y * 54, vz: dir.z * 54,
        gravity: 0, radius: 0.25, color: "#38bdf8",
        blastRadius: 2.6, craterDepth: 0.45, dmg: 14, moveName: "Dual Plasma",
        life: 1.8, remoteVisualOnly,
      });
      break;
    case "bazooka":
      audio.playBazooka();
      spawnProjectile({
        attacker: actor,
        x: shotOrigin.x, y: shotOrigin.y, z: shotOrigin.z,
        vx: dir.x * 34, vy: dir.y * 34 + 1.2, vz: dir.z * 34,
        gravity: 4.5, radius: 0.42, color: "#ff7b00",
        blastRadius: 8.0, craterDepth: 2.6, dmg: 38, moveName: "Bazooka",
        life: 3.5, remoteVisualOnly,
      });
      break;
    case "gunstorm":
      audio.playMissileLaunch();
      addKillFeed(`🌋 ${actor.name} unleashed Hyper Gunstorm!`, "#ff9f1c");
      for (let i = 0; i < 6; i++) {
        state.pendingEvents.push({
          delay: i * 0.11,
          fn: () => {
            const d = dir.clone();
            d.x += (Math.random() - 0.5) * 0.2;
            d.y += (Math.random() - 0.5) * 0.12;
            d.z += (Math.random() - 0.5) * 0.2;
            d.normalize();
            spawnProjectile({
              attacker: actor,
              x: actor.x, y: actor.y + 1.8, z: actor.z,
              vx: d.x * 38, vy: d.y * 38 + 2, vz: d.z * 38,
              gravity: 6, radius: 0.36, color: "#ff4d6d",
              blastRadius: 6.0, craterDepth: 1.7, dmg: 22, moveName: "Hyper Gunstorm",
              life: 3.0, remoteVisualOnly,
            });
          },
        });
      }
      break;
    case "rifle":
      audio.playRifle();
      castRayAttack(actor, muzzle, dir, 160, 17, "#ffd166", 0.06, "Tactical Burst", false, remoteVisualOnly, visualMuzzle);
      break;
    case "airstrike": {
      audio.playAirStrike();
      const yaw = actor.yaw;
      vfx.spawnTargetMarker(targetPt.x, targetPt.y, targetPt.z, 10, "#ff4d6d", 2.0);
      vfx.spawnFighterJet(targetPt.x, targetPt.z, yaw);
      addKillFeed(`✈️ [Jet incoming!] ${actor.name} called Air Strike!`, "#ff4d6d");
      const dirX = Math.sin(yaw);
      const dirZ = Math.cos(yaw);
      for (let i = -2; i <= 2; i++) {
        const bx = Math.max(-PLAY_LIMIT + 3, Math.min(PLAY_LIMIT - 3, targetPt.x + dirX * i * 5.2));
        const bz = Math.max(-PLAY_LIMIT + 3, Math.min(PLAY_LIMIT - 3, targetPt.z + dirZ * i * 5.2));
        state.pendingEvents.push({
          delay: 0.55 + (i + 2) * 0.14,
          fn: () => {
            spawnProjectile({
              attacker: actor,
              x: bx, y: 31, z: bz,
              vx: dirX * 4, vy: -28, vz: dirZ * 4,
              gravity: 14, radius: 0.48, color: "#ff4d6d",
              blastRadius: 7.8, craterDepth: 2.5, dmg: 32, moveName: "Air Strike",
              life: 3.0, remoteVisualOnly,
            });
          },
        });
      }
      break;
    }
    case "missiles":
      audio.playMissileLaunch();
      for (let i = -1; i <= 1; i++) {
        state.pendingEvents.push({
          delay: (i + 1) * 0.13,
          fn: () => {
            const d = dir.clone();
            d.x += i * 0.11;
            d.z += i * 0.08;
            d.normalize();
            spawnProjectile({
              attacker: actor,
              x: actor.x, y: actor.y + 2.2, z: actor.z,
              vx: d.x * 32, vy: d.y * 22 + 9, vz: d.z * 32,
              gravity: 13, radius: 0.38, color: "#fb923c",
              blastRadius: 6.5, craterDepth: 2.0, dmg: 26, moveName: "Missile Launch",
              life: 3.8, remoteVisualOnly,
            });
          },
        });
      }
      break;
    case "nuke":
      audio.playNukeSiren();
      vfx.spawnTargetMarker(targetPt.x, targetPt.y, targetPt.z, 17, "#ffd166", 2.3);
      addKillFeed(`☢️ [TACTICAL NUKE INBOUND!] ${actor.name} launched a Nuke!`, "#ffd166");
      showBanner("☢️ TACTICAL NUKE INBOUND!", 2200);
      state.pendingEvents.push({
        delay: 0.45,
        fn: () => {
          spawnProjectile({
            attacker: actor,
            x: targetPt.x, y: 58, z: targetPt.z,
            vx: 0, vy: -34, vz: 0,
            gravity: 10, radius: 1.0, color: "#ffd166",
            blastRadius: 19.5, craterDepth: 5.2, dmg: 76, moveName: "Tactical Nuke",
            life: 4.0, isNuke: true, remoteVisualOnly,
          });
        },
      });
      break;
    case "autocannon":
      audio.playMechCannon();
      castRayAttack(actor, muzzle, dir, 170, actor.isMech ? 21 : 15, "#22d3ee", actor.isMech ? 0.14 : 0.07, "Autocannon", false, remoteVisualOnly, visualMuzzle);
      break;
    case "micromissiles":
      audio.playMissileLaunch();
      for (let i = 0; i < 4; i++) {
        state.pendingEvents.push({
          delay: i * 0.09,
          fn: () => {
            const d = dir.clone();
            d.x += (Math.random() - 0.5) * 0.18;
            d.y += 0.12;
            d.z += (Math.random() - 0.5) * 0.18;
            d.normalize();
            spawnProjectile({
              attacker: actor,
              x: actor.x + (i % 2 === 0 ? -1.1 : 1.1),
              y: actor.y + (actor.isMech ? 4.4 : 2.1),
              z: actor.z,
              vx: d.x * 35, vy: d.y * 28 + 4, vz: d.z * 35,
              gravity: 11, radius: 0.3, color: "#c084fc",
              blastRadius: 5.2, craterDepth: 1.5, dmg: 20, moveName: "Micro-Missiles",
              life: 3.2, remoteVisualOnly,
            });
          },
        });
      }
      break;
    case "jetstomp":
      audio.playJump(true);
      actor.vy = 16.5;
      actor.vx += dir.x * 16;
      actor.vz += dir.z * 16;
      actor.isGrounded = false;
      actor.stompActive = true;
      break;
    case "overdrive":
      audio.playMechSlam();
      addKillFeed(`🌟 ${actor.name} activated TITAN OVERDRIVE!`, "#c084fc");
      if (!actor.isMech && actor.fighterId === "titan") {
        toggleMechFor(actor, true);
      }
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        spawnProjectile({
          attacker: actor,
          x: actor.x, y: actor.y + 3.0, z: actor.z,
          vx: Math.cos(ang) * 26, vy: 8, vz: Math.sin(ang) * 26,
          gravity: 14, radius: 0.42, color: "#22d3ee",
          blastRadius: 7.5, craterDepth: 2.3, dmg: 46, moveName: "Titan Overdrive",
          life: 2.8, remoteVisualOnly,
        });
      }
      break;
  }
}

function triggerActorMove(actor, moveIdx) {
  if (!actor || !actor.alive) return false;
  const def = FIGHTERS[actor.fighterId];
  const move = def.moves[moveIdx];
  if (!move) return false;
  if (move.ult) {
    if (actor.ult < 100) return false;
    actor.ult = 0;
  } else {
    if (actor.cooldowns[moveIdx] > 0) return false;
    actor.cooldowns[moveIdx] = move.cd;
  }

  const muzzle = actor.meshCtrl.getMuzzleWorldPos(new THREE.Vector3());
  const dir = getForwardVector(actor.yaw, actor.pitch);
  const targetPt = findAimTargetPoint(muzzle, dir, 65);

  executeMoveVisualAndProj(actor, move.id, { origin: muzzle, dir, target: targetPt, remoteVisualOnly: false });

  if (state.isOnline && actor.isSelf) {
    net.send({
      type: "action",
      moveId: move.id,
      x: muzzle.x, y: muzzle.y, z: muzzle.z,
      dx: dir.x, dy: dir.y, dz: dir.z,
      targetX: targetPt.x, targetY: targetPt.y, targetZ: targetPt.z,
      isMech: actor.isMech,
    });
  }
  return true;
}

function toggleMechFor(actor, forceVal = null) {
  if (!actor || !actor.alive || actor.fighterId !== "titan") return;
  const next = forceVal === null ? !actor.isMech : Boolean(forceVal);
  if (next === actor.isMech) return;
  actor.isMech = next;
  actor.meshCtrl.setMechMode(next);
  actor.meshCtrl.updateHud(actor.hp, actor.maxHp, actor.name, next);
  vfx.spawnMechTransformRing(actor.x, actor.y, actor.z);
  audio.playMechTransform(next);
  addKillFeed(`🤖 [${actor.name} ${next ? "transformed into Giant Mech Suit!" : "exited Mech Suit"}]`, "#22d3ee");
  if (actor.isSelf) {
    state.shake = Math.max(state.shake, 0.5);
    refreshMoveBar();
  }
}

// ---- Match Setup & Start ----
function startOfflineMatch() {
  net.disconnect();
  state.isOnline = false;
  state.roomCode = "";
  clearWorld();

  const selfDef = FIGHTERS[state.selectedFighter];
  const sp0 = pickLocalSpawn(0);
  state.selfId = "local_self";
  createActor({
    id: state.selfId,
    name: state.playerName || "Player",
    fighterId: state.selectedFighter,
    color: selfDef.color,
    isSelf: true,
    ...sp0,
  });

  const botPool = FIGHTER_ORDER.filter((id) => id !== state.selectedFighter);
  const botCount = state.mode === "ai_ffa" ? 3 : 1;
  state.killLimit = state.mode === "ai_ffa" ? 8 : 5;
  state.roundEndsAt = Date.now() + 5 * 60 * 1000;

  for (let i = 0; i < botCount; i++) {
    const fId = botPool[i % botPool.length];
    const bDef = FIGHTERS[fId];
    const sp = pickLocalSpawn(i + 1);
    createActor({
      id: `bot_${i}`,
      name: `${bDef.name} Bot`,
      fighterId: fId,
      color: bDef.color,
      isBot: true,
      ...sp,
    });
  }

  state.running = true;
  $("setupOverlay").classList.add("hidden");
  $("victoryOverlay").classList.add("hidden");
  refreshMoveBar();
  showBanner(`🌳 3D Park Battle Started! First to ${state.killLimit} KOs!`, 2400);
}

async function startOnlineMatch(kind, customCode = "") {
  const name = ($("inpPlayerName").value || "Player").trim() || "Player";
  state.playerName = name;
  clearWorld();
  state.isOnline = true;
  state.running = true;
  $("setupOverlay").classList.add("hidden");
  $("victoryOverlay").classList.add("hidden");

  try {
    let code = customCode.trim().toUpperCase();
    let isPublic = false;
    if (kind === "quick") {
      const res = await net.quickPlay("fountain");
      if (!res.ok) throw new Error(res.error || "Matchmaking failed");
      code = res.code;
      isPublic = true;
    } else if (kind === "create") {
      const res = await net.createPrivateRoom("fountain", 15);
      if (!res.ok) throw new Error(res.error || "Create room failed");
      code = res.code;
      isPublic = false;
    }
    if (!code) throw new Error("Enter a valid room code");
    state.roomCode = code;
    net.connect({
      code,
      name,
      fighterId: state.selectedFighter,
      zone: selectedMap === "shipyard" ? "shipyard" : "fountain",
      isPublic,
    });
  } catch (err) {
    state.isOnline = false;
    showBanner(`⚠️ ${err.message}`, 3000);
    $("setupOverlay").classList.remove("hidden");
  }
}

function finishLocalMatch(winner) {
  state.running = false;
  if (document.pointerLockElement) document.exitPointerLock();
  const self = state.actors.get(state.selfId);
  $("victoryTitle").textContent = winner.isSelf ? "🏆 3D PARK VICTORY!" : `💥 ${winner.name} WINS!`;
  $("victorySub").textContent = `Mode: ${state.mode === "ai_ffa" ? "4P Bot FFA" : "1v1 Bot"} · Park Havoc 3D v2.3.0`;
  $("statKOs").textContent = String(self ? self.kills : 0);
  $("statCraters").textContent = String(arena.craterCount);
  $("statProps").textContent = `${arena.getDestroyedPropCount()}/${arena.props.length}`;
  $("victoryOverlay").classList.remove("hidden");
}

// ---- Update Loop ----
function updateLocalPlayer(self, dt) {
  if (!self.alive) {
    self.respawnTimer -= dt;
    if (self.respawnTimer <= 0) {
      if (state.isOnline) {
        net.send({ type: "respawn_req", fighterId: self.fighterId });
        self.respawnTimer = 2.0;
      } else {
        const sp = pickLocalSpawn(Math.floor(Math.random() * 8));
        self.x = sp.x; self.y = sp.y; self.z = sp.z; self.yaw = sp.yaw;
        self.vx = self.vy = self.vz = 0;
        self.hp = self.maxHp;
        self.alive = true;
        self.meshCtrl.root.visible = true;
        self.spawnProtectUntil = Date.now() + 3000;
      }
    }
    return;
  }

  // Movement input (WASD / Arrows / Touch Joystick)
  let mx = joy.active ? joy.dx : 0;
  let mz = joy.active ? joy.dy : 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) mz -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) mz += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;

  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }

  const def = FIGHTERS[self.fighterId];
  const sprinting = !self.isMech && self.fighterId !== "titan" && (keys.has("ShiftLeft") || keys.has("ShiftRight"));
  const spd = self.isMech ? (def.mechSpeed || 14.2) : (sprinting ? (def.sprintSpeed || def.speed * 1.4) : def.speed);
  const sinY = Math.sin(self.yaw);
  const cosY = Math.cos(self.yaw);

  // Forward is (-sinY, -cosY), Right is (cosY, -sinY)
  const wishVx = (mx * cosY + mz * sinY) * spd;
  const wishVz = (-mx * sinY + mz * cosY) * spd;

  const accel = self.isGrounded ? 14 : 4.5;
  self.vx += (wishVx - self.vx) * Math.min(1, accel * dt);
  self.vz += (wishVz - self.vz) * Math.min(1, accel * dt);

  if ((keys.has("Space")) && self.isGrounded) {
    self.vy = self.isMech ? (def.mechJumpVel || 13.2) : def.jumpVel;
    self.isGrounded = false;
    audio.playJump(self.isMech);
  }

  integrateActorPhysics(self, dt);
}

function updateBot(bot, dt) {
  if (!bot.alive) {
    bot.respawnTimer -= dt;
    if (bot.respawnTimer <= 0) {
      const sp = pickLocalSpawn(Math.floor(Math.random() * 8));
      bot.x = sp.x; bot.y = sp.y; bot.z = sp.z;
      bot.vx = bot.vy = bot.vz = 0;
      bot.hp = bot.maxHp;
      bot.alive = true;
      bot.meshCtrl.root.visible = true;
      bot.meshCtrl.updateHud(bot.hp, bot.maxHp, bot.name, bot.isMech);
      bot.spawnProtectUntil = Date.now() + 3000;
    }
    return;
  }

  // Pick nearest alive target
  let target = null;
  let bestD = 9999;
  for (const other of state.actors.values()) {
    if (!other.alive || other.id === bot.id) continue;
    const d = Math.hypot(other.x - bot.x, other.z - bot.z);
    if (d < bestD) { bestD = d; target = other; }
  }

  if (target) {
    const dx = target.x - bot.x;
    const dz = target.z - bot.z;
    const desiredYaw = Math.atan2(-dx, -dz);
    let diff = desiredYaw - bot.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    bot.yaw += diff * Math.min(1, 5.5 * dt);

    const dy = (target.y + 1.2) - (bot.y + 1.5);
    bot.pitch = Math.max(-0.45, Math.min(0.45, Math.atan2(dy, Math.max(4, bestD))));

    const def = FIGHTERS[bot.fighterId];
    const spd = (bot.isMech ? 9.5 : def.speed * 0.78);
    // Multi-level nav-graph traversal when on Shipyard
    const nav = arena && typeof arena.getNavGraph === "function" ? arena.getNavGraph() : null;
    if (nav && nav.nodes.length) {
      if (bot.navNodeIdx == null || bot.navTargetIdx == null || Math.random() < 0.008) {
        // Find nearest node to bot
        let bestI = 0, bestD2 = 1e9;
        for (let i = 0; i < nav.nodes.length; i++) {
          const n = nav.nodes[i];
          const d2 = (n.x - bot.x) ** 2 + (n.z - bot.z) ** 2 + ((n.y - bot.y) * 2.5) ** 2;
          if (d2 < bestD2) { bestD2 = d2; bestI = i; }
        }
        bot.navNodeIdx = bestI;
        // Pick a neighbor that moves toward target (or random patrol across levels)
        const nbrs = nav.adj[bestI] || [];
        if (nbrs.length) {
          let pick = nbrs[Math.floor(Math.random() * nbrs.length)];
          if (Math.random() < 0.65 && target) {
            let bestTD = 1e9;
            for (const ni of nbrs) {
              const nn = nav.nodes[ni];
              const td = Math.hypot(nn.x - target.x, nn.z - target.z) + Math.abs(nn.y - target.y) * 2.2;
              if (td < bestTD) { bestTD = td; pick = ni; }
            }
          }
          bot.navTargetIdx = pick;
        }
      }
      const wp = nav.nodes[bot.navTargetIdx];
      if (wp) {
        const wdx = wp.x - bot.x, wdz = wp.z - bot.z;
        const wd = Math.hypot(wdx, wdz);
        if (wd < 2.6 && Math.abs(wp.y - bot.y) < 2.2) {
          bot.navNodeIdx = bot.navTargetIdx;
          const nbrs = nav.adj[bot.navNodeIdx] || [];
          bot.navTargetIdx = nbrs.length ? nbrs[Math.floor(Math.random() * nbrs.length)] : null;
        } else if (Math.abs(target.y - bot.y) > 2.0 || bestD > 26) {
          // Follow nav waypoint smoothly across ramps/stairs/gangways
          const wYaw = Math.atan2(-wdx, -wdz);
          const nx = wdx / Math.max(0.01, wd), nz = wdz / Math.max(0.01, wd);
          bot.vx += (nx * spd - bot.vx) * Math.min(1, 7 * dt);
          bot.vz += (nz * spd - bot.vz) * Math.min(1, 7 * dt);
          bot._navActive = true;
        } else {
          bot._navActive = false;
        }
      }
    } else {
      bot._navActive = false;
    }
    const idealDist = bot.fighterId === "deadeye" ? 28 : 17;
    const fwd = bestD > idealDist + 4 ? 1 : (bestD < idealDist - 5 ? -0.7 : 0);
    const strafe = bot.botStrafeDir * 0.75;

    const sinY = Math.sin(bot.yaw);
    const cosY = Math.cos(bot.yaw);
    if (!bot._navActive) {
      bot.vx += ((-sinY * fwd + cosY * strafe) * spd - bot.vx) * Math.min(1, 8 * dt);
      bot.vz += ((-cosY * fwd - sinY * strafe) * spd - bot.vz) * Math.min(1, 8 * dt);
    }

    bot.botTimer -= dt;
    if (bot.botTimer <= 0) {
      const rate = state.difficulty === "pro" ? 0.55 : state.difficulty === "easy" ? 1.45 : 0.9;
      bot.botTimer = rate + Math.random() * 0.55;
      if (Math.random() < 0.25) bot.botStrafeDir *= -1;
      if (Math.random() < 0.16 && bot.isGrounded) {
        bot.vy = def.jumpVel;
        bot.isGrounded = false;
      }
      if (bot.fighterId === "titan" && !bot.isMech && Math.random() < 0.35) {
        toggleMechFor(bot, true);
      } else if (bot.ult >= 100) {
        triggerActorMove(bot, 3);
      } else if (Math.random() < 0.38 && bot.cooldowns[2] <= 0) {
        triggerActorMove(bot, 2);
      } else if (Math.random() < 0.42 && bot.cooldowns[1] <= 0) {
        triggerActorMove(bot, 1);
      } else {
        triggerActorMove(bot, 0);
      }
    }
  }

  integrateActorPhysics(bot, dt);
}

const _colScratch = { x: 0, z: 0 };
function integrateActorPhysics(a, dt) {
  a.vy -= 28 * dt;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  a.z += a.vz * dt;

  const col = arena.resolvePropCollision(a.x, a.z, a.isMech ? 1.6 : 0.8, _colScratch, a.y);
  a.x = col.x;
  a.z = col.z;

  const gy = arena.getGroundY(a.x, a.z, a.y);
  if (a.y <= gy) {
    a.y = gy;
    if (a.stompActive) {
      a.stompActive = false;
      audio.playMechSlam();
      triggerBlast(a, a.x, gy, a.z, 9.5, 2.6, 40, "#22d3ee", "Jet Stomp", false);
    }
    a.vy = 0;
    a.isGrounded = true;
  } else {
    a.isGrounded = false;
  }
}

function updateProjectiles(dt) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    pr.vy -= pr.gravity * dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.z += pr.vz * dt;
    pr.mesh.position.set(pr.x, pr.y, pr.z);

    let explode = pr.life <= 0 || Math.abs(pr.x) > ARENA_HALF || Math.abs(pr.z) > ARENA_HALF;

    // Ground hit
    const gy = arena.getGroundY(pr.x, pr.z, pr.y);
    if (!explode && arena.checkRaySolid && pr.bounces === 0) {
      const stepDist = Math.hypot(pr.vx, pr.vy, pr.vz) * dt;
      if (stepDist > 0.01) {
        const hitT = arena.checkRaySolid(pr.x - pr.vx * dt, pr.y - pr.vy * dt, pr.z - pr.vz * dt, pr.vx / stepDist * dt, pr.vy / stepDist * dt, pr.vz / stepDist * dt, stepDist + pr.radius);
        if (hitT > 0) explode = true;
      }
    }
    if (!explode && pr.y <= gy + pr.radius) {
      if (pr.bounces > 0) {
        pr.y = gy + pr.radius;
        pr.vy = Math.abs(pr.vy) * 0.55;
        pr.vx *= 0.72;
        pr.vz *= 0.72;
        pr.bounces -= 1;
        audio.playGrenadeBounce();
      } else {
        pr.y = gy;
        explode = true;
      }
    }

    // Actor direct hit
    if (!explode && !pr.isNuke) {
      for (const a of state.actors.values()) {
        if (!a.alive || a.id === pr.attacker.id) continue;
        const hitR = a.isMech ? 2.2 : 1.2;
        const centerY = a.y + (a.isMech ? 2.4 : 1.3);
        if (Math.hypot(a.x - pr.x, centerY - pr.y, a.z - pr.z) <= hitR + pr.radius) {
          explode = true;
          break;
        }
      }
    }

    // Prop direct hit
    if (!explode && !pr.isNuke && pr.bounces === 0) {
      for (const p of arena.props) {
        if (p.destroyed) continue;
        if (Math.hypot(p.x - pr.x, p.z - pr.z) <= p.radius * 0.8 + pr.radius && pr.y <= arena.getGroundY(p.x, p.z) + p.height) {
          explode = true;
          break;
        }
      }
    }

    if (explode) {
      releaseProjectileMesh(pr.mesh);
      state.projectiles.splice(i, 1);

      if (pr.isNuke) {
        audio.playNukeDetonate();
        vfx.spawnMushroomCloud(pr.x, gy, pr.z);
        flashScreen("#fff7cc", 0.92);
        state.shake = Math.max(state.shake, 1.4);
        addKillFeed(`☢️ [Nuke detonated!] Huge 3D crater carved!`, "#ffd166");
      }
      triggerBlast(
        pr.attacker,
        pr.x,
        Math.max(gy, pr.y),
        pr.z,
        pr.blastRadius,
        pr.craterDepth,
        pr.dmg,
        pr.color,
        pr.moveName,
        pr.remoteVisualOnly
      );
    }
  }
}


// ---- v1.3.1 Adjustable Camera Zoom (HUD -/+ pill, mouse wheel, -/= keys, Setup slider) ----
const CAM_ZOOM_MIN = 0.7;
const CAM_ZOOM_MAX = 1.8;
const CAM_ZOOM_STEP = 0.1;
const CAM_ZOOM_KEY = "parkHavoc3d_camZoom";
function clampCamZoom(v) { return Math.max(CAM_ZOOM_MIN, Math.min(CAM_ZOOM_MAX, Math.round(v * 100) / 100)); }
let camZoom = 1.0;
try {
  const saved = parseFloat(localStorage.getItem(CAM_ZOOM_KEY));
  if (Number.isFinite(saved)) camZoom = clampCamZoom(saved);
} catch (e) { /* storage unavailable */ }
let camZoomSmooth = camZoom;

function camZoomLabel() {
  if (camZoom <= 0.8) return "Close";
  if (camZoom < 1.25) return "Medium";
  if (camZoom < 1.6) return "Far";
  return "Wide";
}
let camZoomToastTimer = 0;
function setCamZoom(v, announce = true) {
  camZoom = clampCamZoom(v);
  try { localStorage.setItem(CAM_ZOOM_KEY, String(camZoom)); } catch (e) { /* ignore */ }
  syncCamZoomUi();
  if (announce && state.running) {
    showBanner(`📷 Camera: ${camZoomLabel()} · ${Math.round(camZoom * 100)}%`, 1100);
  }
}
function syncCamZoomUi() {
  const pct = `${Math.round(camZoom * 100)}%`;
  const lbl = $("camZoomLabel");
  if (lbl) { lbl.textContent = pct; lbl.title = `Camera distance: ${camZoomLabel()} (${pct})`; }
  const slider = $("inpCamZoom");
  if (slider && Number(slider.value) !== camZoom) slider.value = String(camZoom);
  const sval = $("camZoomSetupVal");
  if (sval) sval.textContent = `${camZoomLabel()} · ${pct}`;
  const out = $("btnZoomOut"), inn = $("btnZoomIn");
  if (out) out.disabled = camZoom >= CAM_ZOOM_MAX - 0.001;
  if (inn) inn.disabled = camZoom <= CAM_ZOOM_MIN - 0.001;
}

// ---- Over-the-Shoulder Third-Person Chase Camera ----
const camPosSmooth = new THREE.Vector3(0, 6, 12);
const _camScratch = new THREE.Vector3();
const _lookScratch = new THREE.Vector3();
const camLookSmooth = new THREE.Vector3(0, 2, 0);

function syncCamModeUi() {
  const btn = $("btnCamMode");
  if (btn) btn.textContent = camMode === "fp" ? "📷 FP" : "📷 3P";
  const zp = $("zoomPill");
  if (zp) zp.classList.toggle("hidden", camMode !== "tp");
}

function setCamMode(mode, announce = true) {
  camMode = mode === "tp" ? "tp" : "fp";
  try { localStorage.setItem(CAM_MODE_KEY, camMode); } catch {}
  syncCamModeUi();
  const self = state.actors.get(state.selfId);
  if (self && camMode === "tp" && arena) {
    const sinY = Math.sin(self.yaw), cosY = Math.cos(self.yaw);
    const bd = (self.isMech ? 10.2 : 4.45) * camZoom;
    const ro = self.isMech ? -1.9 : -1.0;
    const ho = self.isMech ? 7.0 : 2.4;
    camPosSmooth.set(self.x + sinY * bd + cosY * ro, self.y + ho, self.z + cosY * bd - sinY * ro);
  }
  if (announce && state.running) {
    showBanner(camMode === "fp" ? "● BODYCAM FIRST-PERSON VIEW" : "📷 THIRD-PERSON OVER-THE-SHOULDER", 1100);
  }
}

function updateCamera(self, dt) {
  if (!self || !arena) return;
  const scoped = state.scoped && self.fighterId === "deadeye";
  camZoomSmooth += (camZoom - camZoomSmooth) * Math.min(1, 12 * dt);
  const portrait = camera.aspect < 0.85;

  const isFP = camMode === "fp";
  // Wide tactical bodycam FOV in FP (like MAYDAY!), comfortable FOV in 3P
  const targetFov = scoped
    ? (portrait ? 28 : 22)
    : isFP
      ? (portrait ? 82 : 78)
      : (portrait ? 64 : 62);
  camera.fov += (targetFov - camera.fov) * Math.min(1, 14 * dt);
  camera.updateProjectionMatrix();
  $("scopeOverlay").classList.toggle("hidden", !scoped);

  // Show/hide self 3D body vs FP weapon viewmodel
  self.meshCtrl.root.visible = !isFP && self.alive;
  if (fpView) {
    const def = FIGHTERS[self.fighterId] || FIGHTERS.arsenal;
    fpView.setWeapon("fp_gloved_hands");
    const spd = Math.hypot(self.vx, self.vz);
    fpView.update(dt, {
      visible: isFP && self.alive && !scoped,
      speed: spd,
      sprinting: keys.has("ShiftLeft") || keys.has("ShiftRight"),
      mouseDX,
      mouseDY,
      time: state.time,
      isMech: self.isMech,
    });
  }
  mouseDX *= Math.max(0, 1 - dt * 16);
  mouseDY *= Math.max(0, 1 - dt * 16);

  // Motion blur follows camera rotation only, never translation/strafe.
  const dyaw = self.yaw - lastYaw;
  const dpitch = self.pitch - lastPitch;
  lastYaw = self.yaw;
  lastPitch = self.pitch;
  const flick = Math.hypot(dyaw, dpitch);
  const allowBlur = motionBlurSetting === "low" && gfxTier !== "std" && window.innerWidth >= 900;
  if (!allowBlur || flick < 0.045) {
    motionX = 0;
    motionY = 0;
  } else {
    motionX = THREE.MathUtils.clamp(dyaw * 0.08, -0.003, 0.003);
    motionY = THREE.MathUtils.clamp(dpitch * 0.08, -0.003, 0.003);
  }

  state.shake = Math.max(0, state.shake - dt * 2.4);
  const sx = (Math.random() - 0.5) * state.shake * 0.75;
  const sy = (Math.random() - 0.5) * state.shake * 0.75;
  const fwd = getForwardVector(self.yaw, self.pitch);

  if (isFP) {
    const spd = Math.hypot(self.vx, self.vz);
    const moving = spd > 0.8 && self.isGrounded;
    const bobAmp = moving ? Math.min(1, spd / 16) : 0;
    const bobY = Math.sin(state.time * 10.5) * 0.085 * bobAmp + Math.sin(state.time * 1.9) * 0.012;
    const bobX = Math.cos(state.time * 5.25) * 0.045 * bobAmp;
    const eyeH = self.isMech ? 4.35 : 1.78;

    const ex = self.x + Math.cos(self.yaw) * bobX + sx * 0.25;
    const ey = self.y + eyeH + bobY + sy * 0.25;
    const ez = self.z - Math.sin(self.yaw) * bobX;

    camera.position.set(ex, ey, ez);
    camera.lookAt(ex + fwd.x * 48, ey + fwd.y * 48, ez + fwd.z * 48);
  } else {
    const sinY = Math.sin(self.yaw);
    const cosY = Math.cos(self.yaw);

    let backDist, rightOff, heightOff;
    if (self.isMech) {
      backDist = (portrait ? 11.0 : 10.2) * camZoomSmooth;
      rightOff = portrait ? -1.0 : -1.9;
      heightOff = 7.0 + (camZoomSmooth - 1) * 1.4;
    } else if (scoped) {
      backDist = 1.55;
      rightOff = portrait ? -0.3 : -0.42;
      heightOff = 2.12;
    } else if (portrait) {
      backDist = 5.2 * camZoomSmooth;
      rightOff = -0.58;
      heightOff = 2.5 + (camZoomSmooth - 1) * 0.5;
    } else {
      backDist = 4.45 * camZoomSmooth;
      rightOff = -1.0;
      heightOff = 2.4 + (camZoomSmooth - 1) * 0.5;
    }

    const desiredX = self.x + sinY * backDist + cosY * rightOff;
    const desiredZ = self.z + cosY * backDist - sinY * rightOff;
    const pitchLift = -Math.sin(self.pitch) * backDist * 0.55;
    const groundAtCam = arena.getGroundY(desiredX, desiredZ);
    const desiredY = Math.max(groundAtCam + 1.1, self.y + heightOff + pitchLift);

    const clampX = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, desiredX));
    const clampZ = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, desiredZ));

    camPosSmooth.lerp(_camScratch.set(clampX, desiredY, clampZ), Math.min(1, 16 * dt));

    const lookTarget = _lookScratch.set(
      self.x + cosY * (rightOff * 0.4) + fwd.x * 48,
      self.y + (self.isMech ? 3.5 : 1.85) + fwd.y * 48,
      self.z - sinY * (rightOff * 0.4) + fwd.z * 48
    );
    camLookSmooth.lerp(lookTarget, Math.min(1, 20 * dt));

    camera.position.set(camPosSmooth.x + sx, camPosSmooth.y + sy, camPosSmooth.z);
    camera.lookAt(camLookSmooth);
  }

  sunLight.position.set(self.x + SUN_OFFSET.x, SUN_OFFSET.y, self.z + SUN_OFFSET.z);
  sunLight.target.position.set(self.x, 0, self.z);
  sunLight.target.updateMatrixWorld();
}

// ---- Circular 3D Radar Minimap ----
function drawRadar(self) {
  const w = radarCanvas.width;
  const h = radarCanvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const scale = (w * 0.44) / ARENA_HALF;

  radarCtx.clearRect(0, 0, w, h);

  // Subtle radar rings
  radarCtx.strokeStyle = "rgba(56, 189, 248, 0.22)";
  radarCtx.lineWidth = 1;
  for (const r of [18, 36, 54]) {
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, r, 0, Math.PI * 2);
    radarCtx.stroke();
  }

  // Crosshair paths
  radarCtx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  radarCtx.beginPath();
  radarCtx.moveTo(cx, 8); radarCtx.lineTo(cx, h - 8);
  radarCtx.moveTo(8, cy); radarCtx.lineTo(w - 8, cy);
  radarCtx.stroke();

  // Park landmarks (Fountain & Gazebo)
  for (const p of arena.props) {
    if (p.destroyed) continue;
    if (p.kind === "fountain" || p.kind === "gazebo" || p.kind === "statue") {
      radarCtx.fillStyle = p.kind === "fountain" ? "#38bdf8" : "#cbd5e1";
      radarCtx.beginPath();
      radarCtx.arc(cx + p.x * scale, cy + p.z * scale, p.kind === "statue" ? 2.5 : 4.2, 0, Math.PI * 2);
      radarCtx.fill();
    }
  }

  // Incoming airstrike / nuke target markers
  for (const m of vfx.targetMarkers) {
    radarCtx.strokeStyle = m.color || "#ff4d6d";
    radarCtx.lineWidth = 2;
    radarCtx.beginPath();
    radarCtx.arc(cx + m.x * scale, cy + m.z * scale, Math.max(4, m.baseScale * scale), 0, Math.PI * 2);
    radarCtx.stroke();
  }

  // Enemies & Self
  for (const a of state.actors.values()) {
    if (!a.alive) continue;
    const rx = cx + a.x * scale;
    const ry = cy + a.z * scale;
    if (a.isSelf) {
      // Heading cone
      const fx = -Math.sin(a.yaw);
      const fz = -Math.cos(a.yaw);
      radarCtx.fillStyle = "rgba(56, 189, 248, 0.25)";
      radarCtx.beginPath();
      radarCtx.moveTo(rx, ry);
      radarCtx.arc(rx, ry, 18, Math.atan2(fz, fx) - 0.45, Math.atan2(fz, fx) + 0.45);
      radarCtx.closePath();
      radarCtx.fill();

      radarCtx.fillStyle = "#38d97c";
      radarCtx.beginPath();
      radarCtx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      radarCtx.fill();
    } else {
      radarCtx.fillStyle = a.isMech ? "#c084fc" : "#ff4d6d";
      radarCtx.beginPath();
      radarCtx.arc(rx, ry, a.isMech ? 4.4 : 3.4, 0, Math.PI * 2);
      radarCtx.fill();
    }
  }
}

// ---- HUD Refresh ----
function refreshMoveBar() {
  const self = state.actors.get(state.selfId);
  const def = FIGHTERS[self ? self.fighterId : state.selectedFighter];
  const mechBtn = $("btnMech");
  if (mechBtn) {
    mechBtn.classList.toggle("hidden", def.id !== "titan");
    mechBtn.classList.toggle("mech-active", Boolean(self && self.isMech));
  }
  def.moves.forEach((m, idx) => {
    const btn = $(`btnMove${idx}`);
    if (!btn) return;
    const _ic = btn.querySelector(".m-icon, .m-ic"); if (_ic) _ic.textContent = m.icon;
    const _lb = btn.querySelector(".m-name, .m-lbl"); if (_lb) _lb.textContent = m.name;
  });
}

function updateHud(self) {
  if (!self) return;
  const pct = Math.max(0, Math.min(100, (self.hp / self.maxHp) * 100));
  $("selfHpFill").style.width = `${pct}%`;
  $("selfHpText").textContent = `${Math.ceil(self.hp)}/${self.maxHp}`;
  $("selfLabel").textContent = self.isMech ? "🤖 MECH ARMOR (40%)" : `${FIGHTERS[self.fighterId].icon} ${self.name.toUpperCase()}`;
  $("ultFill").style.width = `${Math.min(100, Math.round(self.ult))}%`;

  const rem = Math.max(0, Math.ceil((state.roundEndsAt - Date.now()) / 1000));
  const mm = String(Math.floor(rem / 60)).padStart(2, "0");
  const ss = String(rem % 60).padStart(2, "0");
  $("matchPill").textContent = state.isOnline
    ? `🌐 ${state.roomCode} · ${state.actors.size}/16 · KOs: ${self.kills} · ${mm}:${ss}`
    : `KOs: ${self.kills}/${state.killLimit} · Craters: ${arena.craterCount} · ${mm}:${ss}`;

  const def = FIGHTERS[self.fighterId];
  def.moves.forEach((m, idx) => {
    const btn = $(`btnMove${idx}`);
    if (!btn) return;
    let mask = btn.querySelector(".cd-mask");
    if (m.ult) {
      const ready = self.ult >= 100;
      btn.classList.toggle("ult-ready", ready);
      if (!ready) {
        if (!mask) { mask = document.createElement("div"); mask.className = "cd-mask"; btn.appendChild(mask); }
        mask.textContent = `${Math.floor(self.ult)}%`;
      } else if (mask) {
        mask.remove();
      }
    } else if (self.cooldowns[idx] > 0.05) {
      if (!mask) { mask = document.createElement("div"); mask.className = "cd-mask"; btn.appendChild(mask); }
      mask.textContent = self.cooldowns[idx].toFixed(1);
    } else if (mask) {
      mask.remove();
    }
  });
}

// ---- Main Animation Loop ----
let lastTs = performance.now();
// ---- v2.3.0 Dynamic resolution scaling ----
// Drops render scale when frames run long (> 20 ms) and restores it once frames are comfortably fast.
const basePixelRatio = Math.min(window.devicePixelRatio || 1, dprCap);
const DRS_STEPS = [1.0, 0.85, 0.72, 0.6];
let drsIndex = 0;
let drsSlowMs = 0;
let drsFastMs = 0;
let drsCooldown = 0;
let drsWarmup = 2.0;
function applyRenderScale() {
  const pr = Math.max(0.5, basePixelRatio * DRS_STEPS[drsIndex]);
  if (Math.abs(renderer.getPixelRatio() - pr) < 0.001) return;
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  postPipeline.setSize(window.innerWidth, window.innerHeight);
}
function updateDynamicResolution(frameMs) {
  if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 2000) return;
  if (drsWarmup > 0) { drsWarmup -= frameMs / 1000; return; }
  if (drsCooldown > 0) { drsCooldown -= frameMs / 1000; return; }
  if (frameMs > 20) { drsSlowMs += frameMs; drsFastMs = 0; }
  else if (frameMs < 17.2) { drsFastMs += frameMs; drsSlowMs = Math.max(0, drsSlowMs - frameMs); }
  if (drsSlowMs > 250 && drsIndex < DRS_STEPS.length - 1) {
    drsIndex++;
    drsSlowMs = 0;
    drsCooldown = 1.0;
    applyRenderScale();
  } else if (drsFastMs > 3000 && drsIndex > 0) {
    drsIndex--;
    drsFastMs = 0;
    drsCooldown = 1.5;
    applyRenderScale();
  }
}

function animate(ts) {
  requestAnimationFrame(animate);
  const rawFrameMs = ts - lastTs;
  const dt = Math.min(0.05, rawFrameMs / 1000);
  lastTs = ts;
  updateDynamicResolution(rawFrameMs);
  state.time += dt;

  if (arena) arena.update(dt, state.time);
  vfx.update(dt, (x, z) => arena.getGroundY(x, z));

  if (state.running) {
    // Pending timed events (airstrike bombs, missile salvos, nuke launch)
    for (let i = state.pendingEvents.length - 1; i >= 0; i--) {
      const ev = state.pendingEvents[i];
      ev.delay -= dt;
      if (ev.delay <= 0) {
        state.pendingEvents.splice(i, 1);
        ev.fn();
      }
    }

    const self = state.actors.get(state.selfId);
    for (const a of state.actors.values()) {
      for (let k = 0; k < 4; k++) a.cooldowns[k] = Math.max(0, a.cooldowns[k] - dt);
      a.recoil = Math.max(0, a.recoil - dt * 5.5);
      a.ult = Math.min(100, a.ult + dt * 3.8);
      a.meshCtrl.setSpawnShield(Date.now() < a.spawnProtectUntil);

      if (a.isSelf) {
        updateLocalPlayer(a, dt);
      } else if (a.isBot) {
        updateBot(a, dt);
      } else if (a.isRemote) {
        a.x += (a.tx - a.x) * Math.min(1, 14 * dt);
        a.y += (a.ty - a.y) * Math.min(1, 14 * dt);
        a.z += (a.tz - a.z) * Math.min(1, 14 * dt);
        a.yaw += (a.tyaw - a.yaw) * Math.min(1, 14 * dt);
        a.pitch += (a.tpitch - a.pitch) * Math.min(1, 14 * dt);
      }

      a.meshCtrl.root.position.set(a.x, a.y, a.z);
      a.meshCtrl.root.rotation.y = a.isSelf && !a.isMech ? a.yaw - 0.24 : a.yaw;
      a.meshCtrl.animate(dt, { speed: Math.hypot(a.vx, a.vz), airborne: !a.isGrounded, recoil: a.recoil, pitch: a.pitch, time: state.time });
    }

    updateProjectiles(dt);
    updateCamera(self, dt);
    if (self) {
      drawRadar(self);
      updateHud(self);

      // Sync local state over WebSocket (~18 Hz)
      if (state.isOnline && net.connected && ts - state.lastNetSend > 55) {
        state.lastNetSend = ts;
        net.send({
          type: "state",
          x: self.x, y: self.y, z: self.z,
          vx: self.vx, vy: self.vy, vz: self.vz,
          yaw: self.yaw, pitch: self.pitch,
          isMech: self.isMech, ult: Math.round(self.ult),
        });
      }
    }
  } else {
    // Gentle scenic camera orbit over the 3D park while on setup screen
    const a = state.time * 0.16;
    camera.position.set(Math.cos(a) * 44, 20, Math.sin(a) * 44);
    camera.lookAt(0, 3, 0);
  }

  damagePulse = Math.max(0, damagePulse - dt * 2.2);
  const selfAct = state.actors.get(state.selfId);
  const isDead = Boolean(state.running && selfAct && selfAct.alive === false);
  const deadOv = $("deadOverlay");
  if (deadOv) deadOv.classList.toggle("hidden", !isDead);
  if (isDead) {
    if (!deathStartedAt) deathStartedAt = performance.now();
    const elapsed = (performance.now() - deathStartedAt) / 1000;
    const title = $("deadTitle");
    const sub = $("deadSub");
    const left = Math.max(0, Math.ceil(selfAct.respawnTimer || 0));
    if (elapsed < 1.2) {
      if (title) title.textContent = "CAM DISCONNECTED";
      if (sub) sub.textContent = "SIGNAL LOST";
      deadOv?.classList.remove("clean");
    } else {
      if (title) title.textContent = `KO'd by ${lastDeathKiller || "opponent"}`;
      if (sub) sub.textContent = `Respawning in ${left}…`;
      deadOv?.classList.add("clean");
    }
  } else {
    deathStartedAt = 0;
  }
  if (selfAct && state.running) {
    const hmt = $("hudMapTitle");
    if (hmt) hmt.textContent = selectedMap === "shipyard" ? "SHIPYARD" : "PARK HAVOC";
    const hz = $("hudZone");
    if (hz) hz.textContent = selectedMap === "shipyard" ? getShipyardZoneName(selfAct.x, selfAct.z, selfAct.y) : getZoneName(selfAct.x, selfAct.z);
    const ac = $("ammoCur"), ar = $("ammoRes"), aw = $("ammoWpn");
    const def = FIGHTERS[selfAct.fighterId] || FIGHTERS.arsenal;
    if (ac) ac.textContent = String(ammoCur);
    if (ar) ar.textContent = "/ " + String(def.reserveAmmo || 120);
    if (aw) aw.textContent = selfAct.isMech ? "TITAN AUTOCANNON" : def.moves[0].name.toUpperCase();
  }
  const clk = $("hudClock");
  if (clk) {
    const sec = Math.floor(state.time);
    const hh = String(Math.floor(sec / 3600)).padStart(2, "0");
    const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const ss = String(sec % 60).padStart(2, "0");
    clk.textContent = `${hh}:${mm}:${ss} · ${gfxTier.toUpperCase()} · v2.3.0`;
  }
  postPipeline.render(scene, camera, {
    time: state.time,
    camMode: state.running ? camMode : "tp",
    motionX,
    motionY,
    sunDir: SUN_DIR,
    damagePulse,
    deadStatic: isDead && deathStartedAt && (performance.now() - deathStartedAt) < 1200 ? 1.0 : 0.0,
    motionBlur: (motionBlurSetting === "low" && gfxTier !== "std" && window.innerWidth >= 900) ? 1.0 : 0.0,
    scoped: Boolean(state.scoped && selfAct && selfAct.fighterId === "deadeye"),
    adsAmount: state.scoped ? 1.0 : 0.0,
    belowDeck: Boolean(selectedMap === "shipyard" && selfAct && selfAct.x >= 18 && selfAct.y < 1.6),
    viewmodel: fpView,
  });
}
requestAnimationFrame(animate);

// ---- Input Bindings (Desktop & Mobile) ----
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  deathLog.push({ t: Date.now(), reason: "webglcontextlost" });
  showBanner("Graphics context lost — restoring…", 2400);
});
canvas.addEventListener("webglcontextrestored", () => {
  deathLog.push({ t: Date.now(), reason: "webglcontextrestored" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  postPipeline.setSize(window.innerWidth, window.innerHeight);
  showBanner("Graphics restored", 1400);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postPipeline.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
  keys.add(e.code);
  if (!state.running) return;
  const self = state.actors.get(state.selfId);
  if (!self) return;

  if (e.code === "Digit1") triggerActorMove(self, 0);
  else if (e.code === "Digit2" || e.code === "KeyQ") triggerActorMove(self, 1);
  else if (e.code === "Digit3" || e.code === "KeyE") triggerActorMove(self, 2);
  else if (e.code === "Digit4" || e.code === "KeyR" || e.code === "KeyF") triggerActorMove(self, 3);
  else if (e.code === "KeyT" || e.code === "ShiftLeft" || e.code === "ShiftRight") toggleMechFor(self);
  else if (e.code === "KeyZ") state.scoped = !state.scoped;
  else if (e.code === "KeyC") setCamMode(camMode === "fp" ? "tp" : "fp");
  else if (e.code === "Minus" || e.code === "NumpadSubtract") setCamZoom(camZoom + CAM_ZOOM_STEP);
  else if (e.code === "Equal" || e.code === "NumpadAdd") setCamZoom(camZoom - CAM_ZOOM_STEP);
  else if (e.code === "KeyM") {
    const muted = audio.toggleMute();
    $("btnMute").textContent = muted ? "🔇" : "🔊";
  }
});

window.addEventListener("keyup", (e) => keys.delete(e.code));

// Pointer Lock + Drag-to-Aim Fallback on Canvas
canvas.addEventListener("mousedown", (e) => {
  if (!state.running) return;
  audio.ensure();
  const self = state.actors.get(state.selfId);
  if (e.button === 2) {
    state.scoped = !state.scoped;
    return;
  }
  if (e.button === 0) {
    if (document.pointerLockElement === canvas) {
      triggerActorMove(self, 0);
    } else {
      // Request pointer lock on first click, also fire and enable drag fallback
      try { canvas.requestPointerLock?.(); } catch {}
      dragLook.active = true;
      dragLook.x = e.clientX;
      dragLook.y = e.clientY;
      triggerActorMove(self, 0);
    }
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("mouseup", () => { dragLook.active = false; });

window.addEventListener("mousemove", (e) => {
  if (!state.running) return;
  const self = state.actors.get(state.selfId);
  if (!self) return;
  const sens = state.scoped ? 0.0014 : 0.0032;
  if (document.pointerLockElement === canvas) {
    self.yaw -= e.movementX * sens;
    self.pitch = Math.max(-0.85, Math.min(0.75, self.pitch - e.movementY * sens));
  } else if (dragLook.active) {
    const dx = e.clientX - dragLook.x;
    const dy = e.clientY - dragLook.y;
    dragLook.x = e.clientX;
    dragLook.y = e.clientY;
    self.yaw -= dx * sens * 1.4;
    self.pitch = Math.max(-0.85, Math.min(0.75, self.pitch - dy * sens * 1.4));
  }
});

document.addEventListener("pointerlockchange", () => {
  state.pointerLocked = document.pointerLockElement === canvas;
  const hint = $("pointerHint");
  if (hint) hint.textContent = state.pointerLocked
    ? "Mouse-look locked · ESC to unlock · Right-Click Scope"
    : "Click arena for mouse-look · Drag to aim · Right-Click Scope";
});

// Mobile Touch Look on Canvas (right side drag)
canvas.addEventListener("touchstart", (e) => {
  if (!state.running) return;
  audio.ensure();
  for (const t of e.changedTouches) {
    if (!dragLook.active) {
      dragLook.active = true;
      dragLook.id = t.identifier;
      dragLook.x = t.clientX;
      dragLook.y = t.clientY;
    }
  }
}, { passive: true });

canvas.addEventListener("touchmove", (e) => {
  if (!state.running || !dragLook.active) return;
  const self = state.actors.get(state.selfId);
  if (!self) return;
  for (const t of e.changedTouches) {
    if (t.identifier === dragLook.id) {
      const dx = t.clientX - dragLook.x;
      const dy = t.clientY - dragLook.y;
      dragLook.x = t.clientX;
      dragLook.y = t.clientY;
      self.yaw -= dx * 0.0065;
      self.pitch = Math.max(-0.75, Math.min(0.65, self.pitch - dy * 0.0055));
    }
  }
}, { passive: true });

canvas.addEventListener("touchend", (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === dragLook.id) { dragLook.active = false; dragLook.id = null; }
  }
});

// Virtual Thumbstick
const joyZone = $("joystickZone");
const joyKnob = $("joystickKnob");
joyZone.addEventListener("touchstart", (e) => {
  const t = e.changedTouches[0];
  const r = joyZone.getBoundingClientRect();
  joy.active = true;
  joy.id = t.identifier;
  joy.cx = r.left + r.width / 2;
  joy.cy = r.top + r.height / 2;
  e.preventDefault();
}, { passive: false });

joyZone.addEventListener("touchmove", (e) => {
  if (!joy.active) return;
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) {
      const maxR = 36;
      let dx = t.clientX - joy.cx;
      let dy = t.clientY - joy.cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      joy.dx = dx / maxR;
      joy.dy = dy / maxR;
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  }
  e.preventDefault();
}, { passive: false });

function resetJoy() {
  joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
  joyKnob.style.transform = "translate(0px, 0px)";
}
joyZone.addEventListener("touchend", resetJoy);
joyZone.addEventListener("touchcancel", resetJoy);

// ---- UI & Setup Wiring ----
function buildFighterGrid() {
  const grid = $("fighterGrid");
  grid.innerHTML = "";
  for (const id of FIGHTER_ORDER) {
    const f = FIGHTERS[id];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fighter-card" + (id === state.selectedFighter ? " active" : "");
    btn.dataset.fighter = id;
    btn.innerHTML = `
      <div class="fc-top"><span>${f.icon} ${f.name}</span><span class="fc-role">${f.role}</span></div>
      <div class="fc-desc">${f.desc}</div>
    `;
    btn.addEventListener("click", () => {
      audio.playUiClick();
      state.selectedFighter = id;
      grid.querySelectorAll(".fighter-card").forEach((c) => c.classList.toggle("active", c.dataset.fighter === id));
    });
    grid.appendChild(btn);
  }
}
buildFighterGrid();

$("modeSeg").addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  audio.playUiClick();
  state.mode = btn.dataset.mode;
  $("modeSeg").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
  const isOnline = state.mode === "online";
  $("onlinePanel").classList.toggle("hidden", !isOnline);
  $("offlineOptions").classList.toggle("hidden", isOnline);
  $("btnPlayNow").classList.toggle("hidden", isOnline);
});

$("selDifficulty").addEventListener("change", (e) => { state.difficulty = e.target.value; });

$("btnPlayNow").addEventListener("click", () => {
  audio.ensure();
  audio.playUiClick();
  state.playerName = ($("inpPlayerName").value || "Player").trim() || "Player";
  startOfflineMatch();
});

$("btnQuickOnline").addEventListener("click", () => { audio.ensure(); startOnlineMatch("quick"); });
$("btnCreateRoom").addEventListener("click", () => { audio.ensure(); startOnlineMatch("create"); });
$("btnJoinRoom").addEventListener("click", () => { audio.ensure(); startOnlineMatch("join", $("inpRoomCode").value); });

$("btnSetup").addEventListener("click", () => {
  if (document.pointerLockElement) document.exitPointerLock();
  $("setupOverlay").classList.remove("hidden");
});

$("matchPill").addEventListener("click", () => {
  if (!state.isOnline || !state.roomCode) return;
  navigator.clipboard?.writeText(state.roomCode).catch(() => {});
  showToast(`Copied Room Code: ${state.roomCode}`);
});

$("btnMute").addEventListener("click", () => {
  const m = audio.toggleMute();
  $("btnMute").textContent = m ? "🔇" : "🔊";
});

// Ability Buttons & Touch Controls
for (let i = 0; i < 4; i++) {
  $(`btnMove${i}`).addEventListener("click", () => {
    audio.ensure();
    triggerActorMove(state.actors.get(state.selfId), i);
  });
}
$("btnMech").addEventListener("click", () => {
  audio.ensure();
  toggleMechFor(state.actors.get(state.selfId));
});
$("btnTouchFire").addEventListener("click", () => {
  audio.ensure();
  triggerActorMove(state.actors.get(state.selfId), 0);
});
$("btnTouchJump").addEventListener("click", () => {
  audio.ensure();
  const self = state.actors.get(state.selfId);
  if (self && self.isGrounded) {
    const def = FIGHTERS[self.fighterId];
    self.vy = self.isMech ? (def.mechJumpVel || 13.2) : def.jumpVel;
    self.isGrounded = false;
    audio.playJump(self.isMech);
  }
});
$("btnTouchScope").addEventListener("click", () => { state.scoped = !state.scoped; });
// v1.3.1 camera zoom controls
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const dir = e.deltaY > 0 ? 1 : -1; // wheel down = pull camera back
  setCamZoom(camZoom + dir * CAM_ZOOM_STEP);
}, { passive: false });
$("btnZoomOut").addEventListener("click", (e) => { e.stopPropagation(); setCamZoom(camZoom + CAM_ZOOM_STEP); });
$("btnZoomIn").addEventListener("click", (e) => { e.stopPropagation(); setCamZoom(camZoom - CAM_ZOOM_STEP); });
$("camZoomLabel").addEventListener("click", (e) => {
  e.stopPropagation();
  // Tap the % label to cycle Medium -> Far -> Wide -> Close -> Medium
  const next = camZoom < 0.95 ? 1.0 : camZoom < 1.25 ? 1.4 : camZoom < 1.6 ? 1.8 : 0.7;
  setCamZoom(next);
});
$("inpCamZoom").addEventListener("input", (e) => setCamZoom(parseFloat(e.target.value), false));
syncCamZoomUi();

// Victory Buttons & Share Card
$("btnRematch")?.addEventListener("click", () => startOfflineMatch());
$("btnNewSetup")?.addEventListener("click", () => {
  $("victoryOverlay").classList.add("hidden");
  $("setupOverlay").classList.remove("hidden");
});
$("btnShare")?.addEventListener("click", () => {
  const self = state.actors.get(state.selfId);
  const text = `🌳 PARK HAVOC 3D (v1.2.0)\nFighter: ${FIGHTERS[state.selectedFighter].icon} ${FIGHTERS[state.selectedFighter].name}\nKOs: ${self ? self.kills : 0} · 3D Craters: ${arena.craterCount} · Props Wrecked: ${arena.getDestroyedPropCount()}/${arena.props.length}\nPlay 3D Park Havoc on Boring Hub!`;
  navigator.clipboard?.writeText(text).catch(() => {});
  showToast("📋 Share card copied!");
});

// Bug Report Modal (BoringHubFeedback.send)
$("btnBug").addEventListener("click", () => {
  if (document.pointerLockElement) document.exitPointerLock();
  $("bugOverlay")?.classList.remove("hidden");
});
$("btnCloseBug")?.addEventListener("click", () => $("bugOverlay")?.classList.add("hidden"));
$("btnCancelBug")?.addEventListener("click", () => $("bugOverlay")?.classList.add("hidden"));
$("bugForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = ($("bugText").value || "").trim();
  if (!note) return;
  try {
    if (window.BoringHubFeedback && window.BoringHubFeedback.send) {
      await window.BoringHubFeedback.send({
        gameId: "park-havoc-3d",
        version: "1.2.0",
        type: $("bugType").value,
        note,
      });
    }
    $("bugText").value = "";
    $("bugOverlay")?.classList.add("hidden");
    showToast("✅ Report sent! Thanks!");
  } catch {
    showToast("⚠️ Could not send report");
  }
});

// ---- QA & Diagnostics Hook ----
window.__PARK3D__ = {
  getCamZoom: () => camZoom,
  setCamZoom: (v) => setCamZoom(v, false),
  getState: () => {
    const self = state.actors.get(state.selfId);
    return {
      running: state.running,
      mode: state.mode,
      isOnline: state.isOnline,
      connected: net.connected,
      roomCode: state.roomCode,
      selfId: state.selfId,
      actorCount: state.actors.size,
      actors: Array.from(state.actors.values()).map((a) => ({
        id: a.id, name: a.name, fighterId: a.fighterId, isSelf: a.isSelf,
        isMech: a.isMech, hp: a.hp, alive: a.alive, kills: a.kills,
        x: Math.round(a.x * 10) / 10, y: Math.round(a.y * 10) / 10, z: Math.round(a.z * 10) / 10,
      })),
      craterCount: arena.craterCount,
      maxDepression: Math.round(arena.maxDepression * 100) / 100,
      destroyedProps: arena.getDestroyedPropCount(),
      totalProps: arena.props.length,
      activeNukes: vfx.nukes.length,
      activeJets: vfx.jets.length,
      selfFighter: self ? self.fighterId : null,
      selfMech: self ? self.isMech : false,
      arenaSize: ARENA_SIZE,
    };
  },
  setFighter: (fId) => {
    state.selectedFighter = fId;
    const btn = document.querySelector(`[data-fighter="${fId}"]`);
    if (btn) btn.click();
  },
  startOffline: (mode = "ai_ffa", map = null) => window.__PH_DEBUG.startOffline(mode, map || selectedMap),
  startOnlinePrivate: (code) => startOnlineMatch("join", code),
  createOnlinePrivate: () => startOnlineMatch("create"),
  toggleMech: () => toggleMechFor(state.actors.get(state.selfId)),
  chargeUlt: () => {
    const self = state.actors.get(state.selfId);
    if (self) self.ult = 100;
  },
  triggerMove: (idx) => triggerActorMove(state.actors.get(state.selfId), idx),
  setSelfPose: (x, z, yaw, pitch = -0.08) => {
    const self = state.actors.get(state.selfId);
    if (!self) return;
    self.x = x; self.z = z; self.y = arena.getGroundY(x, z);
    self.yaw = yaw; self.pitch = pitch;
  },
  spawnNukeAt: (x, z) => {
    const self = state.actors.get(state.selfId);
    const gy = arena.getGroundY(x, z);
    vfx.spawnMushroomCloud(x, gy, z);
    triggerBlast(self || { id: "qa", isSelf: true, name: "Commander" }, x, gy, z, 18, 5.0, 70, "#ffd166", "Tactical Nuke", false);
  },
  spawnJetAt: (x, z) => vfx.spawnFighterJet(x, z),
  spawnFireballAt: (x, z, r = 9.5) => {
    const gy = arena.getGroundY(x, z);
    vfx.spawnExplosion(x, gy, z, r, "#ff7b00");
    arena.carveCrater(x, z, r * 0.85, 2.6, true);
  },
  poseBotMechAt: (x, z, yaw = 0) => {
    for (const a of state.actors.values()) {
      if (a.isBot && a.fighterId === "titan") {
        if (!a.isMech) toggleMechFor(a, true);
        a.x = x; a.z = z; a.y = arena.getGroundY(x, z); a.yaw = yaw;
        a.meshCtrl.root.position.set(a.x, a.y, a.z);
        a.meshCtrl.root.rotation.y = a.yaw;
        return true;
      }
    }
    return false;
  },
};

// ---- v2.3.0 HUD Toggles (FP/3P, STD/ULTRA, Bodycam FX) & Async Photoreal Asset Boot ----
syncCamModeUi();
const btnTier = $("btnTier");
if (btnTier) {
  btnTier.textContent = gfxTier.toUpperCase();
  btnTier.classList.toggle("active", gfxTier === "ultra");
  btnTier.addEventListener("click", () => {
    const next = gfxTier === "ultra" ? "std" : "ultra";
    try { localStorage.setItem(TIER_KEY, next); } catch {}
    showToast(`Switching to ${next.toUpperCase()} graphics tier...`);
    setTimeout(() => location.reload(), 220);
  });
}
const btnCam = $("btnCamMode");
if (btnCam) btnCam.addEventListener("click", () => setCamMode(camMode === "fp" ? "tp" : "fp"));

function syncMotionBlurButtons() {
  const off = $("btnMotionBlurOff");
  const low = $("btnMotionBlurLow");
  if (off) off.classList.toggle("active", motionBlurSetting !== "low");
  if (low) low.classList.toggle("active", motionBlurSetting === "low");
}
syncMotionBlurButtons();
$("btnMotionBlurOff")?.addEventListener("click", () => {
  motionBlurSetting = "off";
  try { localStorage.setItem(MOTION_BLUR_KEY, "off"); } catch {}
  syncMotionBlurButtons();
});
$("btnMotionBlurLow")?.addEventListener("click", () => {
  motionBlurSetting = "low";
  try { localStorage.setItem(MOTION_BLUR_KEY, "low"); } catch {}
  syncMotionBlurButtons();
});

const btnFx = $("btnBodycamFx");
if (btnFx) {
  btnFx.classList.toggle("active", bodycamFxOn);
  btnFx.addEventListener("click", () => {
    bodycamFxOn = !bodycamFxOn;
    postPipeline.bodycamEnabled = bodycamFxOn;
    btnFx.classList.toggle("active", bodycamFxOn);
    try { localStorage.setItem(BODYCAM_FX_KEY, bodycamFxOn ? "1" : "0"); } catch {}
    showBanner(bodycamFxOn ? "● BODYCAM LENS FX ON" : "BODYCAM LENS FX OFF", 1000);
  });
}

// v2.3.0: compile every material/effect variant behind the loading bar (explosions, beams, mech suits, spawn shields, viewmodel)
async function prewarmShaders() {
  const restore = [];
  const show = (o) => { if (o && !o.visible) { restore.push(o); o.visible = true; } };
  if (vfx && vfx.prewarm) vfx.prewarm();
  // Pre-upload every loaded texture to GPU so first draw never stalls on texture upload
  if (renderer.initTexture && assetMgr) {
    const texList = [assetMgr.envMap, assetMgr.bgTex, assetMgr.lightmap, assetMgr.aoMap, assetMgr.shipyardLightmap, assetMgr.shipyardAo];
    for (const set of Object.values(assetMgr.textures || {})) {
      if (set?.diff) texList.push(set.diff);
      if (set?.normal) texList.push(set.normal);
      if (set?.rough) texList.push(set.rough);
    }
    for (const vt of Object.values(assetMgr.vfxTex || {})) if (vt) texList.push(vt);
    for (const t of texList) { if (t) try { renderer.initTexture(t); } catch {} }
  }
  // Activate at least 1 live particle in every VFX flipbook/debris/beam/light batch during prewarm
  if (vfx) {
    try {
      vfx.spawnExplosion(0, -300, 0, 4.0, "#ff7b1c");
      vfx.spawnBeam(new THREE.Vector3(0, -300, 0), new THREE.Vector3(0, -300, -5), "#ffd166", 0.08, 0.1);
      vfx.spawnTargetMarker(0, -300, 0, 3.0, "#ff4d6d", 0.1);
      vfx.spawnFighterJet(0, -300, 0);
      vfx.update(0.016, () => -300);
    } catch {}
  }
  // Temporary instances of all 3 non-titan fighters too so every soldier skin & weapon compiles!
  const tempFighters = [];
  for (const fid of ["deadeye", "arsenal", "commander"]) {
    try {
      const tf = createFighterMesh(fid, "#ffffff", "prewarm", false, assetMgr);
      tf.root.position.set(0, -400, 0);
      scene.add(tf.root);
      tf.root.traverse(show);
      tempFighters.push(tf);
    } catch {}
  }
  // Hidden mech suits / shields on a temporary titan so their programs compile before the first transformation.
  let tempActor = null;
  try {
    tempActor = createFighterMesh("titan", "#22d3ee", "prewarm", false, assetMgr);
    tempActor.root.position.set(0, -400, 0);
    scene.add(tempActor.root);
    tempActor.root.traverse(show);
  } catch (e) { /* ignore */ }
  if (fpView) {
    fpView.vmScene.traverse(show);
    if (fpView.muzzleFlashMesh) fpView.muzzleFlashMesh.visible = true;
  }
  const compile = async (sc, cam) => {
    if (renderer.compileAsync) await renderer.compileAsync(sc, cam);
    else renderer.compile(sc, cam);
  };
  await compile(scene, camera);
  if (fpView && fpView.vmScene) await compile(fpView.vmScene, fpView.vmCamera);
  // Render one offscreen frame through the post stack so post-pass programs and render targets are ready.
  try {
    postPipeline.render(scene, camera, { time: 0, camMode: "fp", viewmodel: fpView });
  } catch (e) { /* ignore */ }
  for (const o of restore) o.visible = false;
  if (tempActor) scene.remove(tempActor.root);
  for (const tf of tempFighters) scene.remove(tf.root);
  if (vfx && vfx.reset) vfx.reset();
  if (fpView && fpView.muzzleFlashMesh) fpView.muzzleFlashMesh.visible = false;
}

(async function bootPhotorealAssets() {
  const tierBadge = $("loadTierBadge");
  if (tierBadge) tierBadge.textContent = `TIER: ${gfxTier.toUpperCase()}`;
  await assetMgr.loadAll(({ pct, label }) => {
    const fill = $("loadFill");
    const lbl = $("loadLabel");
    const pEl = $("loadPct");
    if (fill) fill.style.width = pct + "%";
    if (lbl) lbl.textContent = `Loading ${label}...`;
    if (pEl) pEl.textContent = pct + "%";
  }, selectedMap);
  assetsReady = true;
  arena = createArenaForMap(selectedMap);
  vfx = new Vfx3D(scene, assetMgr, { tier: gfxTier });
  fpView = new FirstPersonViewmodel(camera, assetMgr);
  try {
    await prewarmShaders();
  } catch (e) { /* compile warmup is best-effort */ }
  const ov = $("loadingOverlay");
  if (ov) ov.classList.add("hidden");
})();


// ---- Map Picker UI Wiring ----
function syncMapButtons() {
  const seg = $("mapSeg");
  if (!seg) return;
  seg.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.map === selectedMap);
  });
}
syncMapButtons();
const mapSegEl = $("mapSeg");
if (mapSegEl) {
  mapSegEl.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-map]");
    if (!btn) return;
    const nextMap = btn.dataset.map === "park" ? "park" : "shipyard";
    if (nextMap === selectedMap) return;
    selectedMap = nextMap;
    try { localStorage.setItem(MAP_KEY, selectedMap); } catch {}
    syncMapButtons();
    const ov = $("loadingOverlay");
    if (ov) ov.classList.remove("hidden");
    await assetMgr.ensureMapAssets(selectedMap, ({ pct, label }) => {
      const fill = $("loadFill"), lbl = $("loadLabel"), pEl = $("loadPct");
      if (fill) fill.style.width = pct + "%";
      if (lbl) lbl.textContent = "Loading " + label + "...";
      if (pEl) pEl.textContent = pct + "%";
    });
    if (arena) arena.dispose();
    arena = createArenaForMap(selectedMap);
    try { await prewarmShaders(); } catch {}
    if (ov) ov.classList.add("hidden");
  });
}

// QA & Diagnostic hook
window.__PH_DEBUG = {
  debugScene: () => {
    const out = { anchors: {}, maps: {}, inst: [], hills: 0, trees: [] };
    if (assetMgr) {
      for (const k of Object.keys(assetMgr.leafAnchors || {})) out.anchors[k] = (assetMgr.leafAnchors[k] || []).length;
      for (const k of Object.keys(assetMgr.leafMaps || {})) out.maps[k] = !!assetMgr.leafMaps[k];
    }
    scene.traverse((o) => {
      if (o.isInstancedMesh) out.inst.push({ count: o.count, visible: o.visible });
      if (o.isMesh && o.geometry && o.geometry.type === "SphereGeometry") out.hills += o.visible ? 1 : 0;
    });
    if (arena) {
      for (const p of arena.props.filter(p => p.kind === "tree").slice(0, 4)) {
        const mdl = p.group.children[0];
        out.trees.push({ id: p.id, scale: mdl ? mdl.scale.x : null, y: mdl ? mdl.position.y : null, kids: p.group.children.length });
      }
    }
    return out;
  },
  getState: () => ({
    version: "2.3.0",
    map: selectedMap,
    shaderPrograms: renderer.info.programs ? renderer.info.programs.length : 0,
    deathLog: () => deathLog.slice(),
    motionBlur: () => motionBlurSetting,
    tier: gfxTier,
    camMode,
    bodycamFxOn,
    assetsReady,
    running: state.running,
    actorCount: state.actors.size,
    propCount: arena ? arena.props.length : 0,
    self: (() => {
      const s = state.actors.get(state.selfId);
      return s ? { x: s.x, y: s.y, z: s.z, hp: s.hp, kills: s.kills, isMech: s.isMech, alive: s.alive } : null;
    })(),
  }),
  setCamMode: (m) => setCamMode(m, false),
  startOffline: async (mode = "ai_ffa", map = "shipyard") => {
    const nextMap = map === "park" ? "park" : "shipyard";
    if (nextMap !== selectedMap) {
      selectedMap = nextMap;
      syncMapButtons();
      await assetMgr.ensureMapAssets(selectedMap);
      if (arena) arena.dispose();
      arena = createArenaForMap(selectedMap);
      try { await prewarmShaders(); } catch {}
    }
    state.mode = mode;
    startOfflineMatch();
  },
  setScoped: (b) => { state.scoped = Boolean(b); },
  teleport: (x, y, z, yaw = 0, pitch = 0) => {
    const self = state.actors.get(state.selfId);
    if (!self) return;
    self.x = x; self.y = y; self.z = z; self.vx = self.vy = self.vz = 0;
    self.yaw = yaw; self.pitch = pitch;
  },
  spawnExplosionAt: (x, y, z, r = 8.5) => {
    if (vfx) vfx.spawnExplosion(x, y, z, r, "#ff7b1c");
  },
  getBotLevels: () => {
    const out = [];
    for (const a of state.actors.values()) {
      if (a.isBot) out.push({ id: a.id, x: Math.round(a.x), y: Math.round(a.y * 10) / 10, z: Math.round(a.z), zone: getShipyardZoneName(a.x, a.z, a.y) });
    }
    return out;
  },
  getShaderCount: () => (renderer.info.programs ? renderer.info.programs.length : 0),
  toggleMech: () => toggleMechFor(state.actors.get(state.selfId)),
  firePrimary: () => triggerActorMove(state.actors.get(state.selfId), 0),
  spawnHeroScene: () => {
    // Position self looking across cobblestone plaza toward fountain, gazebo, and an enemy mech + fiery explosion for clean visual inspection
    const self = state.actors.get(state.selfId);
    if (!self || !arena) return;
    self.x = 9.5; self.z = 17.5; self.y = arena.getGroundY(self.x, self.z);
    self.yaw = 0.52; self.pitch = 0.05;
    for (const a of state.actors.values()) {
      if (!a.isSelf) {
        a.x = -5.5; a.z = -6.5; a.y = arena.getGroundY(a.x, a.z) + 1.8;
        a.vy = 4.0;
        a.yaw = -0.55;
        toggleMechFor(a, true);
        vfx.spawnExplosion(-1.5, arena.getGroundY(-1.5, -8.5) + 2.2, -8.5, 9.5, "#ff7b1c");
        break;
      }
    }
  },
};
