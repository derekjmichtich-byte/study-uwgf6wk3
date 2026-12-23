// Park Havoc v1.0.0 — Destructible Public Park Arena Brawler & Online 16P FFA
import { ParkArena, WORLD_W, WORLD_H, BEDROCK_Y, ZONES } from "./arena.js";
import { FIGHTERS, FIGHTER_LIST, drawFighter } from "./fighters.js";
import { VfxSystem } from "./vfx.js";
import { SoundEngine } from "./audio.js";
import { ParkNetClient } from "./net.js";

const GAME_VERSION = "1.0.0";
const GRAVITY = 1080;

const $ = (id) => document.getElementById(id);

const canvas = $("gameCanvas");
const ctx = canvas.getContext("2d");

const audio = new SoundEngine();
const vfx = new VfxSystem();
let arena = new ParkArena("fountain");

const state = {
  running: false,
  mode: "ai_duel", // ai_duel | ai_ffa | local2p | online
  zone: "fountain",
  difficulty: "normal", // easy | normal | pro
  bestOf: 3,
  p1Fighter: "deadeye",
  p2Fighter: "titan",
  playerName: "Player",
  aiBackfill: true,
  roundNum: 1,
  p1Wins: 0,
  p2Wins: 0,
  killLimit: 10,
  roomCode: "",
  isPublicRoom: false,
  roundEndsAt: 0,
  fighters: [],
  projectiles: [],
  scheduledDrops: [],
  killFeed: [],
  totalDamage: 0,
  totalKOs: 0,
  time: 0,
  camX: WORLD_W / 2,
  camY: 460,
  camZoom: 0.9,
  netSyncAcc: 0,
  matchEnded: false,
  mouseWorldX: WORLD_W / 2,
  mouseWorldY: 480,
  mouseActive: false,
};

const keys = new Set();
const touchState = { left: false, right: false, jump: false };

const net = new ParkNetClient({
  onOpen() {
    showToast(`Connected to Park Room ${net.roomCode}!`);
  },
  onMessage(msg) {
    handleNetMessage(msg);
  },
  onClose(_ev, wasConnected) {
    if (state.mode === "online" && state.running) {
      showToast(wasConnected ? "Disconnected from Park Server" : "Could not connect to Park Server");
    }
  },
  onError() {
    showToast("Online connection error");
  },
});

// ---------------- Helpers ----------------
function showToast(text) {
  const el = $("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function showBanner(text, color = "#ffd166") {
  const el = $("bannerToast");
  el.textContent = text;
  el.style.borderColor = color;
  el.classList.add("show");
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => el.classList.remove("show"), 2000);
}

function addKillFeed(text) {
  state.killFeed.unshift({ text, t: state.time });
  if (state.killFeed.length > 5) state.killFeed.pop();
  renderKillFeed();
}

function renderKillFeed() {
  const el = $("killFeed");
  if (!el) return;
  el.innerHTML = state.killFeed
    .map((item) => `<div class="kf-item">${escapeHtml(item.text)}</div>`)
    .join("");
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function createFighter({ id, name, fighterId, x, isSelf = false, isP2 = false, isBot = false, isRemote = false, color = null }) {
  const spec = FIGHTERS[fighterId] || FIGHTERS.deadeye;
  const sy = arena.getSurfaceY(x, 80);
  return {
    id,
    name: name || spec.name,
    fighterId: spec.id,
    color: color || spec.color,
    x,
    y: sy - 4,
    vx: 0,
    vy: 0,
    facing: x < WORLD_W / 2 ? 1 : -1,
    aim: x < WORLD_W / 2 ? 0 : Math.PI,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    ult: 25,
    alive: true,
    respawnTimer: 0,
    spawnProtect: 2.0,
    isMech: false,
    mechCd: 0,
    cds: [0, 0, 0],
    onGround: false,
    slamming: false,
    gunstormTimer: 0,
    gunstormAcc: 0,
    hitFlash: 0,
    kills: 0,
    deaths: 0,
    isSelf,
    isP2,
    isBot,
    isRemote,
    // AI state
    aiThink: 0,
    aiDir: 0,
    aiJumpCd: 0,
    // Remote interpolation targets
    tx: x,
    ty: sy - 4,
  };
}

function getSelf() {
  return state.fighters.find((f) => f.isSelf) || state.fighters[0] || null;
}

function getP2() {
  return state.fighters.find((f) => f.isP2) || null;
}

// ---------------- Online Multiplayer Message Handler ----------------
function handleNetMessage(msg) {
  if (msg.type === "welcome") {
    state.roomCode = msg.room.code;
    state.zone = msg.room.zone || "fountain";
    state.killLimit = msg.room.killLimit || 15;
    state.roundEndsAt = msg.room.roundEndsAt || 0;
    arena.build(state.zone);
    vfx.reset();
    state.projectiles = [];
    state.scheduledDrops = [];
    state.fighters = [];
    state.killFeed = [];

    // Replay craters & destroyed props so late-joiners see the exact blown-up park!
    for (const c of msg.craters || []) {
      arena.carveCrater(c.x, c.y, c.r, null);
    }
    for (const propId of msg.destroyedProps || []) {
      arena.destroyPropById(propId, null, null);
    }

    for (const p of msg.players || []) {
      const isSelf = p.id === msg.selfId;
      const f = createFighter({
        id: p.id,
        name: p.name,
        fighterId: p.fighterId,
        x: p.x,
        color: p.color,
        isSelf,
        isRemote: !isSelf,
      });
      f.y = p.y || arena.getSurfaceY(p.x, 80);
      f.hp = p.hp;
      f.maxHp = p.maxHp;
      f.alive = p.alive;
      f.isMech = Boolean(p.isMech);
      f.kills = p.kills || 0;
      f.deaths = p.deaths || 0;
      f.ult = p.ult || 0;
      state.fighters.push(f);
    }
    syncOnlineBackfillBots();
    updateMoveHotbar();
    updateHud();
    showBanner(`PARK ROOM ${state.roomCode} · ${state.fighters.filter(f => !f.isBot).length}/16 ONLINE`, "#38bdf8");
    return;
  }

  if (msg.type === "player_join") {
    const p = msg.player;
    if (!p || state.fighters.some((f) => f.id === p.id)) return;
    const f = createFighter({
      id: p.id,
      name: p.name,
      fighterId: p.fighterId,
      x: p.x,
      color: p.color,
      isRemote: true,
    });
    f.y = p.y || arena.getSurfaceY(p.x, 80);
    state.fighters.push(f);
    syncOnlineBackfillBots();
    addKillFeed(`🟢 ${p.name} joined the park`);
    updateHud();
    return;
  }

  if (msg.type === "player_leave") {
    const idx = state.fighters.findIndex((f) => f.id === msg.id);
    if (idx !== -1) {
      addKillFeed(`⚪ ${state.fighters[idx].name} left`);
      state.fighters.splice(idx, 1);
    }
    syncOnlineBackfillBots();
    updateHud();
    return;
  }

  if (msg.type === "player_state") {
    const f = state.fighters.find((item) => item.id === msg.id);
    if (!f || f.isSelf) return;
    f.tx = msg.x;
    f.ty = msg.y;
    f.vx = msg.vx;
    f.vy = msg.vy;
    f.facing = msg.facing;
    f.aim = msg.aim;
    f.isMech = Boolean(msg.isMech);
    f.hp = msg.hp;
    f.alive = msg.alive;
    f.ult = msg.ult;
    return;
  }

  if (msg.type === "action") {
    const f = state.fighters.find((item) => item.id === msg.fromId);
    if (!f || f.isSelf) return;
    executeMove(f, msg.moveId, {
      fromNetwork: true,
      angle: msg.angle,
      targetX: msg.targetX,
      targetY: msg.targetY,
    });
    return;
  }

  if (msg.type === "crater") {
    arena.carveCrater(msg.x, msg.y, msg.r, vfx);
    return;
  }

  if (msg.type === "prop_destroy") {
    arena.destroyPropById(msg.propId, vfx, audio);
    return;
  }

  if (msg.type === "damage") {
    const t = state.fighters.find((item) => item.id === msg.targetId);
    if (!t) return;
    t.hp = msg.hp;
    t.hitFlash = 0.14;
    if (t.isSelf) {
      t.vx += msg.kbX * 0.65;
      t.vy = Math.min(t.vy, msg.kbY * 0.65);
      vfx.addShake(Math.min(18, msg.dmg * 0.35));
    }
    audio.playHit(msg.dmg >= 26);
    vfx.spawnFloater(t.x, t.y - 54, (msg.crit ? "CRIT " : "") + "-" + msg.dmg, msg.crit ? "#ff4d6d" : "#ffd166", msg.crit ? 22 : 17);
    if (msg.fromId === net.selfId) {
      const self = getSelf();
      if (self) self.ult = Math.min(100, self.ult + msg.dmg * 0.65);
    }
    return;
  }

  if (msg.type === "ko") {
    const victim = state.fighters.find((item) => item.id === msg.victimId);
    const killer = state.fighters.find((item) => item.id === msg.killerId);
    if (victim) {
      victim.alive = false;
      victim.hp = 0;
      victim.deaths += 1;
      if (victim.isSelf) victim.respawnTimer = 3.0;
      vfx.spawnExplosion(victim.x, victim.y - 26, 52);
    }
    if (killer) killer.kills += 1;
    audio.playKO();
    addKillFeed(`💥 ${msg.killerName} KO'd ${msg.victimName} (${msg.moveName})`);
    updateHud();
    return;
  }

  if (msg.type === "player_respawn") {
    const p = msg.player;
    const f = state.fighters.find((item) => item.id === p.id);
    if (!f) return;
    f.fighterId = p.fighterId;
    f.hp = p.hp;
    f.maxHp = p.maxHp;
    f.alive = true;
    f.isMech = false;
    f.x = p.x;
    f.y = arena.getSurfaceY(p.x, 80) - 6;
    f.tx = f.x;
    f.ty = f.y;
    f.vx = 0;
    f.vy = 0;
    f.spawnProtect = 2.5;
    vfx.spawnRing(f.x, f.y - 24, 55, "#38bdf8", 4, 0.3);
    updateHud();
    return;
  }

  if (msg.type === "round_end") {
    const w = msg.winner;
    showBanner(w ? `🏆 ${w.name} WINS THE PARK (${w.kills} KOs)! Resetting...` : "PARK RESETTING...", "#38d97c");
    return;
  }

  if (msg.type === "round_reset") {
    state.zone = msg.room.zone || "fountain";
    state.roundEndsAt = msg.room.roundEndsAt || 0;
    arena.build(state.zone);
    vfx.reset();
    state.projectiles = [];
    state.scheduledDrops = [];
    for (const p of msg.players || []) {
      const f = state.fighters.find((item) => item.id === p.id);
      if (!f) continue;
      f.kills = 0;
      f.deaths = 0;
      f.hp = p.hp;
      f.alive = true;
      f.isMech = false;
      f.ult = 25;
      f.x = p.x;
      f.y = arena.getSurfaceY(p.x, 80) - 6;
      f.tx = f.x;
      f.ty = f.y;
      f.spawnProtect = 2.5;
    }
    showBanner(`🌳 FRESH PARK: ${ZONES[state.zone].name.toUpperCase()}!`, "#38d97c");
    updateHud();
    return;
  }
}

function syncOnlineBackfillBots() {
  if (state.mode !== "online") return;
  const humans = state.fighters.filter((f) => !f.isBot);
  // Remove bots once 2+ real humans are in the room, or if toggle off
  if (!state.aiBackfill || humans.length >= 2) {
    state.fighters = state.fighters.filter((f) => !f.isBot);
    return;
  }
  const existingBots = state.fighters.filter((f) => f.isBot);
  if (existingBots.length === 0) {
    const botFighter = state.p1Fighter === "titan" ? "commander" : "titan";
    state.fighters.push(createFighter({
      id: "bot_warm_1",
      name: "Park Bot",
      fighterId: botFighter,
      x: 1180,
      isBot: true,
    }));
  }
}

// ---------------- Combat & Weapon Execution ----------------
function findNearestEnemy(f) {
  let best = null;
  let bestD = Infinity;
  for (const other of state.fighters) {
    if (other.id === f.id || !other.alive) continue;
    const d = Math.hypot(other.x - f.x, other.y - f.y);
    if (d < bestD) { bestD = d; best = other; }
  }
  return best;
}

function applyExplosion(cx, cy, radius, maxDmg, attacker, moveName, opts = {}) {
  const fromNet = Boolean(opts.fromNetwork);
  const scale = opts.sfxScale || Math.max(0.7, radius / 52);
  if (opts.isNuke) {
    vfx.spawnNukeMushroom(cx, cy);
    audio.playNukeDetonate();
  } else {
    vfx.spawnExplosion(cx, cy, radius, opts.palette);
    audio.playExplosion(scale);
  }

  arena.carveCrater(cx, cy, radius, vfx);
  if (state.mode === "online" && !fromNet && attacker && attacker.isSelf) {
    net.send({ type: "crater", x: cx, y: cy, r: radius });
  }

  arena.damagePropsInRadius(cx, cy, radius + 16, maxDmg * 1.45, vfx, audio, (propId) => {
    if (state.mode === "online" && !fromNet && attacker && attacker.isSelf) {
      net.send({ type: "prop_destroy", propId });
    }
  });

  // Apply fighter damage (in online mode, only local attacker reports hits on remote targets)
  for (const t of state.fighters) {
    if (!t.alive) continue;
    const dist = Math.hypot(t.x - cx, (t.y - 26) - cy);
    const hitRadius = radius + (t.isMech ? 44 : 26);
    if (dist > hitRadius) continue;
    const isSelfHit = attacker && t.id === attacker.id;
    const falloff = Math.max(0.28, 1 - dist / (hitRadius + 24));
    const dmg = Math.round(maxDmg * falloff * (isSelfHit ? 0.35 : 1.0));
    const dir = Math.atan2((t.y - 28) - cy, t.x - cx);
    const kb = (opts.kb || 420) * falloff;
    const kbX = Math.cos(dir) * kb;
    const kbY = Math.min(-180, Math.sin(dir) * kb - 160);
    applyFighterDamage(attacker, t, dmg, kbX, kbY, moveName, false, fromNet);
  }
}

function applyFighterDamage(attacker, target, rawDmg, kbX, kbY, moveName, crit = false, fromNet = false) {
  if (!target.alive || target.spawnProtect > 0) return;
  if (state.mode === "online" && target.isRemote) {
    // Only send authoritative hit if WE fired it
    if (!fromNet && attacker && attacker.isSelf) {
      net.send({ type: "hit", targetId: target.id, dmg: rawDmg, kbX, kbY, moveName, crit });
    }
    return;
  }
  if (state.mode === "online" && fromNet) return;

  let dmg = rawDmg;
  if (target.fighterId === "titan" && target.isMech) {
    dmg = Math.max(1, Math.round(dmg * 0.6));
  }
  target.hp = Math.max(0, target.hp - dmg);
  target.hitFlash = 0.14;
  target.vx += kbX * (target.isMech ? 0.55 : 1.0);
  target.vy = Math.min(target.vy, kbY * (target.isMech ? 0.65 : 1.0));
  state.totalDamage += dmg;

  if (attacker && attacker.id !== target.id) {
    attacker.ult = Math.min(100, attacker.ult + dmg * 0.72);
    if (attacker.ult >= 100 && !attacker._ultPinged) {
      attacker._ultPinged = true;
      if (attacker.isSelf) audio.playUltReady();
    }
  }
  target.ult = Math.min(100, target.ult + dmg * 0.35);

  audio.playHit(dmg >= 26);
  vfx.spawnFloater(target.x, target.y - (target.isMech ? 110 : 58), (crit ? "HEADSHOT! " : "") + "-" + dmg, crit ? "#ff4d6d" : "#ffd166", crit ? 21 : 17);

  if (target.hp <= 0) {
    target.alive = false;
    target.deaths += 1;
    state.totalKOs += 1;
    if (attacker && attacker.id !== target.id) attacker.kills += 1;
    vfx.spawnExplosion(target.x, target.y - 26, 56);
    vfx.addHitstop(0.06);
    vfx.slowMo = 0.45;
    audio.playKO();
    addKillFeed(`💥 ${attacker ? attacker.name : "Park"} KO'd ${target.name} (${moveName})`);

    if (state.mode === "ai_duel" || state.mode === "local2p") {
      handleDuelRoundKO(target);
    } else {
      target.respawnTimer = 2.8;
      if (attacker && attacker.kills >= state.killLimit) {
        finishMatch(attacker);
      }
    }
    updateHud();
  }
}

function handleDuelRoundKO(loser) {
  const p1 = getSelf();
  const winner = loser.id === p1.id ? state.fighters.find((f) => f.id !== p1.id) : p1;
  if (winner.id === p1.id) state.p1Wins += 1;
  else state.p2Wins += 1;

  const needed = Math.ceil(state.bestOf / 2);
  if (state.p1Wins >= needed || state.p2Wins >= needed) {
    setTimeout(() => finishMatch(winner), 900);
  } else {
    showBanner(`ROUND ${state.roundNum} → ${winner.name.toUpperCase()}!`, "#ffd166");
    setTimeout(() => {
      if (!state.running || state.matchEnded) return;
      state.roundNum += 1;
      resetDuelRound();
    }, 1500);
  }
}

function toggleTitanMech(f, fromNetwork = false) {
  if (!f.alive || f.fighterId !== "titan") return;
  if (!fromNetwork && f.mechCd > 0) return;
  f.isMech = !f.isMech;
  f.mechCd = 2.2;
  audio.playMechTransform(f.isMech);
  vfx.spawnMechTransform(f.x, f.y - 36, f.isMech);
  vfx.spawnFloater(f.x, f.y - (f.isMech ? 118 : 66), f.isMech ? "🤖 GIANT MECH SUIT!" : "PILOT MODE", "#38bdf8", 20);
  if (state.mode === "online" && !fromNetwork && f.isSelf) {
    net.send({ type: "action", moveId: "transform", x: f.x, y: f.y, angle: f.aim, isMech: f.isMech });
  }
  updateMoveHotbar();
}

function triggerMoveIndex(f, idx) {
  if (!f || !f.alive || state.matchEnded) return;
  const spec = FIGHTERS[f.fighterId];
  const move = spec.moves[idx];
  if (!move) return;

  if (move.isUlt) {
    if (f.ult < 100) {
      if (f.isSelf) showToast(`Ultimate charging: ${Math.floor(f.ult)}%`);
      return;
    }
    f.ult = 0;
    f._ultPinged = false;
  } else {
    if (f.cds[idx] > 0) return;
    f.cds[idx] = move.cd;
  }

  const enemy = findNearestEnemy(f);
  const targetX = enemy ? enemy.x : f.x + f.facing * 320;
  const targetY = enemy ? enemy.y - 24 : f.y - 24;

  executeMove(f, move.id, { angle: f.aim, targetX, targetY, fromNetwork: false });
  if (state.mode === "online" && f.isSelf) {
    net.send({
      type: "action",
      moveId: move.id,
      x: f.x,
      y: f.y,
      angle: f.aim,
      targetX,
      targetY,
      isMech: f.isMech,
    });
  }
}

function executeMove(f, moveId, opts = {}) {
  const fromNet = Boolean(opts.fromNetwork);
  const angle = typeof opts.angle === "number" ? opts.angle : f.aim;
  const muzzleX = f.x + Math.cos(angle) * (f.isMech ? 44 : 24);
  const muzzleY = f.y - (f.isMech ? 64 : 32) + Math.sin(angle) * (f.isMech ? 44 : 24);
  const targetX = opts.targetX ?? (f.x + f.facing * 340);

  if (moveId === "transform") {
    toggleTitanMech(f, fromNet);
    return;
  }

  // ---- DEADEYE (SNIPER) ----
  if (moveId === "sniper") {
    audio.playSniper();
    vfx.spawnMuzzleFlash(muzzleX, muzzleY, angle, "#38bdf8", 1.3);
    vfx.addShake(9);
    const maxLen = 1150;
    let endX = muzzleX + Math.cos(angle) * maxLen;
    let endY = muzzleY + Math.sin(angle) * maxLen;
    let hitFighter = null;

    for (let step = 12; step <= maxLen; step += 10) {
      const px = muzzleX + Math.cos(angle) * step;
      const py = muzzleY + Math.sin(angle) * step;
      // Check fighters
      for (const t of state.fighters) {
        if (t.id === f.id || !t.alive) continue;
        const h = t.isMech ? 110 : 56;
        const w = t.isMech ? 34 : 18;
        if (Math.abs(px - t.x) <= w && py >= t.y - h && py <= t.y) {
          hitFighter = t;
          endX = px;
          endY = py;
          break;
        }
      }
      if (hitFighter) break;
      if (arena.isSolid(px, py)) {
        endX = px;
        endY = py;
        break;
      }
    }

    vfx.spawnBeam(muzzleX, muzzleY, endX, endY, "#38bdf8", 9, 0.28, "#ffffff");
    // Sonic shock rings along path
    for (let r = 0.25; r <= 0.75; r += 0.25) {
      vfx.spawnRing(muzzleX + (endX - muzzleX) * r, muzzleY + (endY - muzzleY) * r, 22, "#bae6fd", 2.5, 0.2);
    }
    if (hitFighter) {
      const headshot = endY < hitFighter.y - (hitFighter.isMech ? 78 : 38);
      applyFighterDamage(f, hitFighter, headshot ? 42 : 30, Math.cos(angle) * 340, -190, "Sniper Rifle", headshot, fromNet);
      vfx.spawnExplosion(endX, endY, 26, ["#ffffff", "#bae6fd", "#38bdf8", "#0284c7"]);
    } else {
      applyExplosion(endX, endY, 24, 14, f, "Sniper Rifle", { fromNetwork: fromNet, sfxScale: 0.55, palette: ["#ffffff", "#bae6fd", "#38bdf8", "#0284c7"] });
    }
    return;
  }

  if (moveId === "shotgun" || moveId === "buckshot") {
    audio.playShotgun();
    vfx.spawnMuzzleFlash(muzzleX, muzzleY, angle, "#ff9f1c", 1.5);
    vfx.addShake(11);
    const pellets = moveId === "buckshot" ? 7 : 6;
    for (let i = 0; i < pellets; i++) {
      const spread = (i - (pellets - 1) / 2) * 0.095 + (Math.random() - 0.5) * 0.04;
      const a = angle + spread;
      state.projectiles.push({
        owner: f, kind: "pellet", x: muzzleX, y: muzzleY,
        vx: Math.cos(a) * 860, vy: Math.sin(a) * 860,
        dmg: moveId === "buckshot" ? 8 : 7, radius: 18, gravity: 180, life: 0.36,
        color: moveId === "buckshot" ? "#ff4d6d" : "#ffd166", moveName: moveId === "buckshot" ? "Buckshot" : "Shotgun", fromNet,
      });
    }
    f.vx -= Math.cos(angle) * 140;
    return;
  }

  if (moveId === "grenade") {
    audio.playGrenadeThrow();
    state.projectiles.push({
      owner: f, kind: "grenade", x: muzzleX, y: muzzleY,
      vx: Math.cos(angle) * 560 + f.vx * 0.25, vy: Math.sin(angle) * 560 - 160,
      dmg: 36, radius: 66, gravity: GRAVITY * 0.82, life: 1.35, bounces: 3,
      color: "#38d97c", moveName: "Frag Grenade", fromNet,
    });
    return;
  }

  if (moveId === "railshot") {
    audio.playRailshot();
    vfx.addShake(24);
    vfx.addFlash(0.45, "#bae6fd");
    vfx.addHitstop(0.06);
    const endX = muzzleX + Math.cos(angle) * 1650;
    const endY = muzzleY + Math.sin(angle) * 1650;
    vfx.spawnBeam(muzzleX, muzzleY, endX, endY, "#38bdf8", 38, 0.52, "#fef08a");
    vfx.spawnFloater(f.x, f.y - 80, "⚡ ORBITAL RAILSHOT!", "#38bdf8", 22);
    // Pierce entire line, carving craters & hitting props & enemies
    const hitSet = new Set();
    for (let step = 28; step <= 1600; step += 28) {
      const px = muzzleX + Math.cos(angle) * step;
      const py = muzzleY + Math.sin(angle) * step;
      if (px < 0 || px > WORLD_W || py < 0 || py > WORLD_H) break;
      if (step % 56 === 0) {
        arena.carveCrater(px, py, 38, vfx);
        if (state.mode === "online" && !fromNet && f.isSelf) net.send({ type: "crater", x: px, y: py, r: 38 });
        arena.damagePropsInRadius(px, py, 52, 95, vfx, audio, (propId) => {
          if (state.mode === "online" && !fromNet && f.isSelf) net.send({ type: "prop_destroy", propId });
        });
      }
      for (const t of state.fighters) {
        if (t.id === f.id || !t.alive || hitSet.has(t.id)) continue;
        if (Math.hypot(px - t.x, py - (t.y - 28)) < (t.isMech ? 54 : 34)) {
          hitSet.add(t.id);
          applyFighterDamage(f, t, 56, Math.cos(angle) * 520, -290, "Orbital Railshot", true, fromNet);
        }
      }
    }
    return;
  }

  // ---- ARSENAL (SPECIAL GUNS) ----
  if (moveId === "plasma") {
    audio.playPlasma();
    vfx.spawnMuzzleFlash(muzzleX, muzzleY, angle, "#ff4d6d", 0.9);
    state.projectiles.push({
      owner: f, kind: "plasma", x: muzzleX, y: muzzleY,
      vx: Math.cos(angle) * 820, vy: Math.sin(angle) * 820,
      dmg: 14, radius: 22, gravity: 0, life: 1.15, bounces: 1,
      color: "#ff4d6d", moveName: "Dual Plasma", fromNet,
    });
    return;
  }

  if (moveId === "bazooka") {
    audio.playBazooka();
    vfx.spawnMuzzleFlash(muzzleX, muzzleY, angle, "#ff9f1c", 1.6);
    vfx.addShake(9);
    state.projectiles.push({
      owner: f, kind: "rocket", x: muzzleX, y: muzzleY,
      vx: Math.cos(angle) * 640, vy: Math.sin(angle) * 640,
      dmg: 40, radius: 74, gravity: 150, life: 2.8,
      color: "#ff9f1c", moveName: "Bazooka", fromNet,
    });
    f.vx -= Math.cos(angle) * 160;
    return;
  }

  if (moveId === "gunstorm") {
    audio.playShotgun();
    f.gunstormTimer = 1.7;
    f.gunstormAcc = 0;
    vfx.spawnFloater(f.x, f.y - 80, "🌪️ HYPER GUNSTORM!", "#ff4d6d", 22);
    vfx.spawnRing(f.x, f.y - 30, 88, "#ff4d6d", 6, 0.35);
    return;
  }

  // ---- COMMANDER (AIRSTRIKE / MISSILES / NUKE) ----
  if (moveId === "rifle") {
    for (let i = 0; i < 3; i++) {
      state.scheduledDrops.push({
        delay: i * 0.08,
        fn: () => {
          if (!f.alive) return;
          audio.playRifle();
          const a = f.aim + (Math.random() - 0.5) * 0.05;
          const mx = f.x + Math.cos(a) * 24;
          const my = f.y - 32 + Math.sin(a) * 24;
          vfx.spawnMuzzleFlash(mx, my, a, "#ffd166", 0.75);
          state.projectiles.push({
            owner: f, kind: "bullet", x: mx, y: my,
            vx: Math.cos(a) * 960, vy: Math.sin(a) * 960,
            dmg: 10, radius: 14, gravity: 40, life: 0.9,
            color: "#ffd166", moveName: "Tactical Burst", fromNet,
          });
        },
      });
    }
    return;
  }

  if (moveId === "airstrike") {
    audio.playAirStrike();
    const dropCenter = Math.max(180, Math.min(WORLD_W - 180, targetX));
    vfx.spawnJetFlyover(f.facing, 115, dropCenter);
    vfx.spawnFloater(dropCenter, 220, "✈️ AIRSTRIKE INCOMING!", "#ffd166", 20);
    for (let i = 0; i < 5; i++) {
      const bx = dropCenter + (i - 2) * 76;
      state.scheduledDrops.push({
        delay: 0.35 + i * 0.14,
        fn: () => {
          state.projectiles.push({
            owner: f, kind: "airbomb", x: bx, y: 120,
            vx: f.facing * 95, vy: 220,
            dmg: 28, radius: 60, gravity: GRAVITY * 0.7, life: 3.5,
            color: "#fb923c", moveName: "Air Strike", fromNet,
          });
        },
      });
    }
    return;
  }

  if (moveId === "missiles") {
    audio.playMissileLaunch();
    for (let i = 0; i < 3; i++) {
      state.scheduledDrops.push({
        delay: i * 0.12,
        fn: () => {
          if (!f.alive) return;
          const a = -Math.PI * 0.5 + f.facing * (0.35 + i * 0.16);
          state.projectiles.push({
            owner: f, kind: "homing", x: f.x, y: f.y - 46,
            vx: Math.cos(a) * 380, vy: Math.sin(a) * 440,
            dmg: 20, radius: 46, gravity: 240, life: 3.2,
            color: "#f97316", moveName: "Missile Launch", fromNet,
          });
        },
      });
    }
    return;
  }

  if (moveId === "nuke") {
    audio.playNukeSiren();
    const dropX = Math.max(220, Math.min(WORLD_W - 220, targetX));
    vfx.spawnFloater(dropX, 180, "☢️ TACTICAL NUKE INBOUND!", "#ef4444", 26);
    showBanner("☢️ TACTICAL NUKE LAUNCHED!", "#ef4444");
    state.scheduledDrops.push({
      delay: 0.75,
      fn: () => {
        state.projectiles.push({
          owner: f, kind: "nuke", x: dropX, y: -40,
          vx: 0, vy: 420,
          dmg: 72, radius: 142, gravity: 480, life: 4.5,
          color: "#ef4444", moveName: "Tactical Nuke", fromNet,
        });
      },
    });
    return;
  }

  // ---- TITAN (GIANT TRANSFORMER MECH SUIT) ----
  if (moveId === "autocannon") {
    if (f.isMech) {
      audio.playMechCannon();
      vfx.spawnMuzzleFlash(muzzleX, muzzleY, angle, "#38d97c", 1.35);
      vfx.addShake(6);
      for (const offset of [-7, 7]) {
        state.projectiles.push({
          owner: f, kind: "mechround", x: muzzleX, y: muzzleY + offset,
          vx: Math.cos(angle) * 860, vy: Math.sin(angle) * 860,
          dmg: 14, radius: 30, gravity: 60, life: 1.1,
          color: "#38d97c", moveName: "Twin Autocannons", fromNet,
        });
      }
    } else {
      audio.playPlasma();
      vfx.spawnMuzzleFlash(muzzleX, muzzleY, angle, "#38d97c", 0.9);
      state.projectiles.push({
        owner: f, kind: "bullet", x: muzzleX, y: muzzleY,
        vx: Math.cos(angle) * 880, vy: Math.sin(angle) * 880,
        dmg: 14, radius: 16, gravity: 40, life: 0.9,
        color: "#38d97c", moveName: "Pilot Blaster", fromNet,
      });
    }
    return;
  }

  if (moveId === "micromissile") {
    if (f.isMech) {
      audio.playMissileLaunch();
      for (let i = 0; i < 3; i++) {
        const a = angle + (i - 1) * 0.22 - 0.25;
        state.projectiles.push({
          owner: f, kind: "homing", x: f.x - f.facing * 12, y: f.y - 98,
          vx: Math.cos(a) * 480, vy: Math.sin(a) * 480,
          dmg: 17, radius: 42, gravity: 180, life: 2.6,
          color: "#38bdf8", moveName: "Shoulder Missiles", fromNet,
        });
      }
    } else {
      audio.playGrenadeThrow();
      state.projectiles.push({
        owner: f, kind: "grenade", x: muzzleX, y: muzzleY,
        vx: Math.cos(angle) * 540, vy: Math.sin(angle) * 540 - 150,
        dmg: 28, radius: 52, gravity: GRAVITY * 0.85, life: 1.1, bounces: 2,
        color: "#38d97c", moveName: "Micro-Grenade", fromNet,
      });
    }
    return;
  }

  if (moveId === "mechslam") {
    audio.playJump(true);
    f.vy = -610;
    f.vx = f.facing * (f.isMech ? 340 : 420);
    f.slamming = true;
    vfx.spawnRing(f.x, f.y - 10, 48, "#38d97c", 5, 0.25);
    return;
  }

  if (moveId === "overdrive") {
    if (!f.isMech) {
      f.isMech = true;
      audio.playMechTransform(true);
      vfx.spawnMechTransform(f.x, f.y - 44, true);
    }
    audio.playRailshot();
    audio.playMechSlam();
    vfx.addShake(26);
    vfx.addFlash(0.45, "#38d97c");
    vfx.spawnFloater(f.x, f.y - 125, "🤖 TITAN OVERDRIVE!", "#38d97c", 24);
    const endX = muzzleX + Math.cos(angle) * 1250;
    const endY = muzzleY + Math.sin(angle) * 1250;
    vfx.spawnBeam(muzzleX, muzzleY, endX, endY, "#38d97c", 44, 0.56, "#ffffff");
    applyExplosion(f.x, f.y - 10, 85, 32, f, "Titan Overdrive", { fromNetwork: fromNet, palette: ["#ffffff", "#a7f3d0", "#38d97c", "#0ea5e9"] });
    const hitSet = new Set();
    for (let step = 40; step <= 1200; step += 36) {
      const px = muzzleX + Math.cos(angle) * step;
      const py = muzzleY + Math.sin(angle) * step;
      if (px < 0 || px > WORLD_W || py < 0 || py > WORLD_H) break;
      if (step % 72 === 0) {
        arena.carveCrater(px, py, 36, vfx);
        if (state.mode === "online" && !fromNet && f.isSelf) net.send({ type: "crater", x: px, y: py, r: 36 });
        arena.damagePropsInRadius(px, py, 50, 90, vfx, audio);
      }
      for (const t of state.fighters) {
        if (t.id === f.id || !t.alive || hitSet.has(t.id)) continue;
        if (Math.hypot(px - t.x, py - (t.y - 30)) < 58) {
          hitSet.add(t.id);
          applyFighterDamage(f, t, 54, Math.cos(angle) * 540, -280, "Titan Overdrive", true, fromNet);
        }
      }
    }
    updateMoveHotbar();
    return;
  }
}

// ---------------- Smart AI Controller ----------------
function updateBotAI(f, dt) {
  if (!f.alive) return;
  const target = findNearestEnemy(f);
  if (!target) return;

  const dx = target.x - f.x;
  const dy = (target.y - 26) - (f.y - 26);
  const dist = Math.hypot(dx, dy);
  f.facing = dx >= 0 ? 1 : -1;
  f.aim = Math.atan2(dy, dx);

  const aggro = state.difficulty === "pro" ? 1.0 : state.difficulty === "normal" ? 0.72 : 0.45;

  // Titan AI transforms into Giant Mech Suit!
  if (f.fighterId === "titan" && !f.isMech && f.mechCd <= 0 && Math.random() < 0.025 * aggro) {
    toggleTitanMech(f, false);
  }

  f.aiThink -= dt;
  if (f.aiThink <= 0) {
    f.aiThink = 0.25 + Math.random() * 0.45;
    const preferredRange = f.fighterId === "deadeye" ? 420 : f.fighterId === "commander" ? 360 : 210;
    if (dist > preferredRange + 60) f.aiDir = Math.sign(dx);
    else if (dist < preferredRange - 80) f.aiDir = -Math.sign(dx);
    else f.aiDir = (Math.random() - 0.5) > 0 ? 1 : -1;
  }

  const spec = FIGHTERS[f.fighterId];
  const spd = spec.speed * (f.isMech ? 0.85 : 1.0) * (state.difficulty === "easy" ? 0.78 : 1.0);
  f.vx += (f.aiDir * spd - f.vx) * Math.min(1, dt * 10);

  // Jump over craters or park obstacles
  f.aiJumpCd -= dt;
  const aheadX = f.x + f.facing * 26;
  const blocked = arena.isSolid(aheadX, f.y - 16);
  if (f.onGround && f.aiJumpCd <= 0 && (blocked || Math.random() < 0.015)) {
    f.vy = -spec.jump;
    f.onGround = false;
    f.aiJumpCd = 0.85;
  }

  // Fire weapons & ultimates
  if (f.ult >= 100 && Math.random() < 0.04 * aggro) {
    triggerMoveIndex(f, 3);
    return;
  }
  if (Math.random() < 0.06 * aggro) {
    if (dist < 220 && f.cds[1] <= 0 && (f.fighterId === "deadeye" || f.fighterId === "arsenal")) {
      triggerMoveIndex(f, 1);
    } else if (f.cds[2] <= 0 && Math.random() < 0.45) {
      triggerMoveIndex(f, 2);
    } else if (f.cds[1] <= 0 && Math.random() < 0.5) {
      triggerMoveIndex(f, 1);
    } else if (f.cds[0] <= 0) {
      triggerMoveIndex(f, 0);
    }
  }
}

// ---------------- Main Physics & Game Loop ----------------
function updateFighterPhysics(f, dt) {
  if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
  if (f.spawnProtect > 0) f.spawnProtect = Math.max(0, f.spawnProtect - dt);
  if (f.mechCd > 0) f.mechCd = Math.max(0, f.mechCd - dt);
  for (let i = 0; i < 3; i++) {
    if (f.cds[i] > 0) f.cds[i] = Math.max(0, f.cds[i] - dt);
  }

  if (!f.alive) {
    if (f.respawnTimer > 0) {
      f.respawnTimer -= dt;
      if (f.respawnTimer <= 0) {
        if (state.mode === "online" && f.isSelf) {
          net.send({ type: "respawn_req", fighterId: f.fighterId });
        } else if (!f.isRemote) {
          f.hp = f.maxHp;
          f.alive = true;
          f.isMech = false;
          f.x = 200 + Math.random() * (WORLD_W - 400);
          f.y = arena.getSurfaceY(f.x, 80) - 8;
          f.vx = 0;
          f.vy = 0;
          f.spawnProtect = 2.0;
          vfx.spawnRing(f.x, f.y - 24, 52, "#38bdf8", 4, 0.3);
        }
      }
    }
    return;
  }

  // Passive ult charge
  if (!f.isRemote) {
    f.ult = Math.min(100, f.ult + dt * 2.8);
  }

  // Arsenal Hyper Gunstorm barrage
  if (f.gunstormTimer > 0) {
    f.gunstormTimer -= dt;
    f.gunstormAcc += dt;
    if (f.gunstormAcc >= 0.14) {
      f.gunstormAcc = 0;
      audio.playPlasma();
      const a = f.aim + (Math.random() - 0.5) * 0.24;
      const mx = f.x + Math.cos(a) * 26;
      const my = f.y - 32 + Math.sin(a) * 26;
      vfx.spawnMuzzleFlash(mx, my, a, "#ff4d6d", 1.1);
      state.projectiles.push({
        owner: f, kind: "rocket", x: mx, y: my,
        vx: Math.cos(a) * 760, vy: Math.sin(a) * 760,
        dmg: 16, radius: 44, gravity: 180, life: 1.5,
        color: "#ff4d6d", moveName: "Hyper Gunstorm", fromNet: f.isRemote,
      });
    }
  }

  // Remote player smooth interpolation
  if (f.isRemote) {
    f.x += (f.tx - f.x) * Math.min(1, dt * 15);
    f.y += (f.ty - f.y) * Math.min(1, dt * 15);
    return;
  }

  // Local player / bot physics
  f.vy += GRAVITY * dt;
  const prevY = f.y;
  let nextX = Math.max(28, Math.min(WORLD_W - 28, f.x + f.vx * dt));

  // Slope climbing up to 16px
  if (arena.isSolid(nextX, f.y - 4)) {
    let climbed = false;
    for (let step = 2; step <= 18; step += 2) {
      if (!arena.isSolid(nextX, f.y - 4 - step)) {
        f.y -= step;
        climbed = true;
        break;
      }
    }
    if (!climbed) {
      nextX = f.x;
      f.vx = 0;
    }
  }
  f.x = nextX;

  const nextY = f.y + f.vy * dt;
  f.onGround = false;

  // Check solid-top park props (gazebo roof, slide, fountain, picnic)
  if (f.vy >= 0) {
    const platY = arena.getPlatformY(f.x, prevY, nextY);
    if (platY !== null) {
      f.y = platY;
      f.vy = 0;
      f.onGround = true;
    }
  }

  if (!f.onGround) {
    if (f.vy >= 0 && arena.isSolid(f.x, nextY)) {
      let gy = nextY;
      while (gy > prevY && arena.isSolid(f.x, gy - 1)) gy -= 1;
      f.y = gy;
      f.vy = 0;
      f.onGround = true;
    } else if (f.vy < 0 && arena.isSolid(f.x, nextY - (f.isMech ? 95 : 50))) {
      f.vy = 0;
    } else {
      f.y = Math.min(BEDROCK_Y, nextY);
      if (f.y >= BEDROCK_Y) { f.vy = 0; f.onGround = true; }
    }
  }

  // Titan Jet Stomp / Mech Slam landing impact!
  if (f.slamming && f.onGround) {
    f.slamming = false;
    audio.playMechSlam();
    applyExplosion(f.x, f.y - 4, f.isMech ? 84 : 52, f.isMech ? 34 : 20, f, "Jet Stomp", {
      kb: 460,
      palette: ["#ffffff", "#a7f3d0", "#38d97c", "#0ea5e9"],
    });
  }
}

function updateLocalInput(dt) {
  const p1 = getSelf();
  if (p1 && p1.alive && !state.matchEnded) {
    const spec = FIGHTERS[p1.fighterId];
    const spd = spec.speed * (p1.isMech ? 0.88 : 1.0);
    let move = 0;
    if (keys.has("KeyA") || (state.mode !== "local2p" && keys.has("ArrowLeft")) || touchState.left) move -= 1;
    if (keys.has("KeyD") || (state.mode !== "local2p" && keys.has("ArrowRight")) || touchState.right) move += 1;

    p1.vx += (move * spd - p1.vx) * Math.min(1, dt * (p1.onGround ? 14 : 6));
    if (move !== 0) p1.facing = move > 0 ? 1 : -1;

    const wantJump = keys.has("KeyW") || (state.mode !== "local2p" && keys.has("ArrowUp")) || keys.has("Space") || touchState.jump;
    if (wantJump && p1.onGround) {
      p1.vy = -spec.jump * (p1.isMech ? 0.96 : 1.0);
      p1.onGround = false;
      audio.playJump(p1.isMech);
    }

    if (state.mouseActive && state.mode !== "local2p") {
      const dx = state.mouseWorldX - p1.x;
      const dy = state.mouseWorldY - (p1.y - (p1.isMech ? 60 : 32));
      p1.aim = Math.atan2(dy, dx);
      if (Math.abs(dx) > 12) p1.facing = dx >= 0 ? 1 : -1;
    } else {
      p1.aim = p1.facing === 1 ? -0.06 : Math.PI + 0.06;
    }
  }

  // Local 2P second fighter (Arrow keys + J/K/L/U, I=Transform)
  if (state.mode === "local2p") {
    const p2 = getP2();
    if (p2 && p2.alive && !state.matchEnded) {
      const spec = FIGHTERS[p2.fighterId];
      const spd = spec.speed * (p2.isMech ? 0.88 : 1.0);
      let move = 0;
      if (keys.has("ArrowLeft")) move -= 1;
      if (keys.has("ArrowRight")) move += 1;
      p2.vx += (move * spd - p2.vx) * Math.min(1, dt * (p2.onGround ? 14 : 6));
      if (move !== 0) p2.facing = move > 0 ? 1 : -1;
      if (keys.has("ArrowUp") && p2.onGround) {
        p2.vy = -spec.jump;
        p2.onGround = false;
        audio.playJump(p2.isMech);
      }
      p2.aim = p2.facing === 1 ? -0.06 : Math.PI + 0.06;
    }
  }
}

function updateProjectiles(dt) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.life -= dt;

    if (p.kind === "homing") {
      const tgt = findNearestEnemy(p.owner);
      if (tgt) {
        const desired = Math.atan2((tgt.y - 30) - p.y, tgt.x - p.x);
        const cur = Math.atan2(p.vy, p.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const nextA = cur + Math.max(-dt * 4.5, Math.min(dt * 4.5, diff));
        const spd = Math.min(620, Math.hypot(p.vx, p.vy) + dt * 220);
        p.vx = Math.cos(nextA) * spd;
        p.vy = Math.sin(nextA) * spd;
      }
      if (Math.random() < 0.7) vfx.spawnSmoke(p.x, p.y, -p.vx * 0.08, -p.vy * 0.08, 6, "rgba(255,255,255,0.55)", 0.35);
    } else if (p.kind === "rocket" || p.kind === "nuke" || p.kind === "airbomb") {
      p.vy += p.gravity * dt;
      if (Math.random() < 0.75) vfx.spawnSmoke(p.x, p.y, 0, -15, p.kind === "nuke" ? 13 : 7, "rgba(220,226,236,0.62)", 0.42);
    } else {
      p.vy += (p.gravity || 0) * dt;
    }

    const nx = p.x + p.vx * dt;
    const ny = p.y + p.vy * dt;

    // Check fighter direct hits
    let hitFighter = null;
    if (p.kind !== "grenade") {
      for (const t of state.fighters) {
        if (!t.alive || (p.owner && t.id === p.owner.id)) continue;
        const h = t.isMech ? 108 : 54;
        const w = t.isMech ? 34 : 18;
        if (Math.abs(nx - t.x) <= w && ny >= t.y - h && ny <= t.y) {
          hitFighter = t;
          break;
        }
      }
    }

    const hitTerrain = arena.isSolid(nx, ny);
    const outBounds = nx < 0 || nx > WORLD_W || ny > WORLD_H;

    if (p.life <= 0) {
      if (p.kind === "grenade") {
        applyExplosion(p.x, p.y, p.radius, p.dmg, p.owner, p.moveName, { fromNetwork: p.fromNet });
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    if (hitFighter) {
      if (p.kind === "bullet" || p.kind === "pellet" || p.kind === "plasma" || p.kind === "mechround") {
        applyFighterDamage(p.owner, hitFighter, p.dmg, Math.sign(p.vx) * 190, -130, p.moveName, false, p.fromNet);
        vfx.spawnExplosion(nx, ny, p.radius, ["#ffffff", p.color, "#ffd166", "#ff9f1c"]);
        if (p.kind === "mechround") arena.carveCrater(nx, ny, 20, vfx);
      } else {
        applyExplosion(nx, ny, p.radius, p.dmg, p.owner, p.moveName, { fromNetwork: p.fromNet, isNuke: p.kind === "nuke" });
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    if (hitTerrain || outBounds) {
      if ((p.kind === "grenade" || p.kind === "plasma") && (p.bounces || 0) > 0 && !outBounds) {
        p.bounces -= 1;
        if (arena.isSolid(nx, p.y)) p.vx = -p.vx * 0.65;
        else p.vy = -p.vy * 0.62;
        if (p.kind === "grenade") audio.playGrenadeBounce();
        else vfx.spawnMuzzleFlash(p.x, p.y, Math.atan2(p.vy, p.vx), "#ff4d6d", 0.7);
      } else {
        if (p.kind === "nuke") {
          applyExplosion(nx, ny, p.radius, p.dmg, p.owner, p.moveName, { fromNetwork: p.fromNet, isNuke: true, kb: 680 });
        } else if (p.kind === "rocket" || p.kind === "airbomb" || p.kind === "homing" || p.kind === "grenade" || p.kind === "mechround") {
          applyExplosion(nx, ny, p.radius, p.dmg, p.owner, p.moveName, { fromNetwork: p.fromNet });
        } else {
          // Small impact crater + prop damage
          arena.carveCrater(nx, ny, Math.max(12, p.radius * 0.8), vfx);
          arena.damagePropsInRadius(nx, ny, p.radius + 14, p.dmg * 1.6, vfx, audio);
          vfx.spawnMuzzleFlash(nx, ny, Math.atan2(-p.vy, -p.vx), p.color, 0.75);
        }
        state.projectiles.splice(i, 1);
      }
      continue;
    }

    p.x = nx;
    p.y = ny;
  }
}

function updateCamera(dt) {
  const vw = canvas.width;
  const vh = canvas.height;
  const p1 = getSelf();

  let targetX = WORLD_W / 2;
  let targetY = 460;
  let targetZoom = Math.max(vw / WORLD_W, vh / WORLD_H);

  if (state.mode === "ai_duel" || state.mode === "local2p") {
    const alive = state.fighters.filter((f) => f.alive);
    if (vw < 640 && p1) {
      targetX = p1.x + p1.facing * 90;
      targetZoom = Math.max(vh / WORLD_H, 0.96);
    } else if (alive.length >= 2) {
      const minX = Math.min(...alive.map((f) => f.x));
      const maxX = Math.max(...alive.map((f) => f.x));
      const span = Math.max(540, (maxX - minX) + 340);
      targetX = (minX + maxX) / 2;
      targetZoom = Math.max(vw / WORLD_W, Math.min(1.15, vw / span));
    } else if (p1) {
      targetX = p1.x;
      targetZoom = Math.max(vw / WORLD_W, 0.92);
    }
  } else if (p1) {
    // FFA / Online: center around player with wide situational view
    targetX = p1.x;
    targetZoom = Math.max(vw / WORLD_W, vw < 700 ? 0.68 : 0.88);
  }

  const minCoverZoom = Math.max(vw / WORLD_W, vh / WORLD_H);
  targetZoom = Math.max(minCoverZoom, Math.min(1.28, targetZoom));
  const halfW = (vw / 2) / targetZoom;
  targetX = Math.max(halfW, Math.min(WORLD_W - halfW, targetX));
  const halfH = (vh / 2) / targetZoom;
  targetY = Math.max(halfH, Math.min(WORLD_H - halfH, Math.max(410, WORLD_H - halfH)));

  state.camX += (targetX - state.camX) * Math.min(1, dt * 6);
  state.camY += (targetY - state.camY) * Math.min(1, dt * 6);
  state.camZoom += (targetZoom - state.camZoom) * Math.min(1, dt * 5);
}

function renderWorld() {
  const vw = canvas.width;
  const vh = canvas.height;
  ctx.clearRect(0, 0, vw, vh);

  ctx.save();
  const sx = vfx.shake > 0 ? (Math.random() - 0.5) * vfx.shake * 1.4 : 0;
  const sy = vfx.shake > 0 ? (Math.random() - 0.5) * vfx.shake * 1.4 : 0;
  ctx.translate(vw / 2 + sx, vh / 2 + sy);
  ctx.scale(state.camZoom, state.camZoom);
  ctx.translate(-state.camX, -state.camY);

  arena.renderBackdrop(ctx);
  arena.renderProps(ctx);
  arena.renderTerrain(ctx);

  for (const f of state.fighters) {
    drawFighter(ctx, f, state.time);
  }

  // Projectiles
  for (const p of state.projectiles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const rot = Math.atan2(p.vy, p.vx);
    ctx.rotate(rot);
    if (p.kind === "nuke") {
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(6, -8, 12, 16);
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(-10, -4, 10, 8);
    } else if (p.kind === "rocket" || p.kind === "homing" || p.kind === "airbomb") {
      ctx.fillStyle = "#334155";
      ctx.fillRect(-11, -4, 20, 8);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(7, -5);
      ctx.lineTo(7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(-13, 0, 4 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === "grenade") {
      ctx.fillStyle = "#166534";
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = Math.floor(state.time * 12) % 2 === 0 ? "#ef4444" : "#fef08a";
      ctx.beginPath();
      ctx.arc(0, -5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.fillRect(-8, -2.5, 16, 5);
    }
    ctx.restore();
  }

  vfx.render(ctx);
  ctx.restore();

  // Screen flash (Nuke / Railshot / Mech)
  if (vfx.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, vfx.flash);
    ctx.fillStyle = vfx.flashColor;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }
}

let lastTs = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastTs) lastTs = ts;
  let dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (!state.running) {
    arena.update(dt * 0.5);
    renderWorld();
    return;
  }

  if (vfx.hitstop > 0) {
    vfx.hitstop = Math.max(0, vfx.hitstop - dt);
    renderWorld();
    return;
  }
  if (vfx.slowMo > 0) dt *= 0.35;

  state.time += dt;
  arena.update(dt);
  vfx.update(dt);

  for (let i = state.scheduledDrops.length - 1; i >= 0; i--) {
    state.scheduledDrops[i].delay -= dt;
    if (state.scheduledDrops[i].delay <= 0) {
      const fn = state.scheduledDrops[i].fn;
      state.scheduledDrops.splice(i, 1);
      fn();
    }
  }

  updateLocalInput(dt);
  for (const f of state.fighters) {
    if (f.isBot) updateBotAI(f, dt);
    updateFighterPhysics(f, dt);
  }
  updateProjectiles(dt);
  updateCamera(dt);
  renderWorld();
  updateLiveHudMeters();

  // Throttled 20Hz online state sync
  if (state.mode === "online" && net.connected) {
    state.netSyncAcc += dt;
    if (state.netSyncAcc >= 0.05) {
      state.netSyncAcc = 0;
      const self = getSelf();
      if (self) {
        net.send({
          type: "state",
          x: Math.round(self.x * 10) / 10,
          y: Math.round(self.y * 10) / 10,
          vx: Math.round(self.vx),
          vy: Math.round(self.vy),
          facing: self.facing,
          aim: Math.round(self.aim * 100) / 100,
          isMech: self.isMech,
          ult: Math.round(self.ult),
        });
      }
    }
  }
}

// ---------------- Match Flow & HUD ----------------
function resetDuelRound() {
  arena.build(state.zone);
  vfx.reset();
  state.projectiles = [];
  state.scheduledDrops = [];
  state.fighters = [
    createFighter({ id: "p1", name: state.playerName || "P1", fighterId: state.p1Fighter, x: 340, isSelf: true }),
    createFighter({
      id: "p2",
      name: state.mode === "local2p" ? "Player 2" : FIGHTERS[state.p2Fighter].name + " Bot",
      fighterId: state.p2Fighter,
      x: 1260,
      isP2: state.mode === "local2p",
      isBot: state.mode !== "local2p",
    }),
  ];
  updateMoveHotbar();
  updateHud();
  showBanner(`ROUND ${state.roundNum} · FIGHT!`, "#ffd166");
}

function startOfflineMatch() {
  net.disconnect();
  state.matchEnded = false;
  state.running = true;
  state.roundNum = 1;
  state.p1Wins = 0;
  state.p2Wins = 0;
  state.totalDamage = 0;
  state.totalKOs = 0;
  state.killFeed = [];
  $("setupOverlay").classList.add("hidden");
  $("victoryOverlay").classList.add("hidden");

  if (state.mode === "ai_duel" || state.mode === "local2p") {
    resetDuelRound();
  } else {
    // 4-Player Offline Bot FFA
    state.killLimit = 10;
    arena.build(state.zone);
    vfx.reset();
    state.projectiles = [];
    state.scheduledDrops = [];
    const others = FIGHTER_LIST.filter((s) => s.id !== state.p1Fighter);
    state.fighters = [
      createFighter({ id: "p1", name: state.playerName || "You", fighterId: state.p1Fighter, x: 300, isSelf: true }),
      createFighter({ id: "bot1", name: others[0].name + " Bot", fighterId: others[0].id, x: 680, isBot: true }),
      createFighter({ id: "bot2", name: others[1].name + " Bot", fighterId: others[1].id, x: 1020, isBot: true }),
      createFighter({ id: "bot3", name: others[2].name + " Bot", fighterId: others[2].id, x: 1320, isBot: true }),
    ];
    updateMoveHotbar();
    updateHud();
    showBanner("4-PLAYER PARK FFA · FIRST TO 10 KOs!", "#38d97c");
  }
}

async function startOnlineMatch(kind, joinCode = "") {
  state.mode = "online";
  state.matchEnded = false;
  state.running = true;
  state.totalDamage = 0;
  state.totalKOs = 0;
  $("setupOverlay").classList.add("hidden");
  $("victoryOverlay").classList.add("hidden");

  try {
    let code = joinCode.trim().toUpperCase();
    let isPublic = false;
    if (kind === "quickplay") {
      const res = await net.quickPlay(state.zone);
      if (!res.ok) throw new Error(res.error || "Quick Play failed");
      code = res.code;
      isPublic = true;
    } else if (kind === "create") {
      const res = await net.createPrivateRoom(state.zone, 15);
      if (!res.ok) throw new Error(res.error || "Create room failed");
      code = res.code;
    }
    if (!code) throw new Error("Enter a room code");
    state.roomCode = code;
    state.isPublicRoom = isPublic;
    net.connect({
      code,
      name: state.playerName || "Player",
      fighterId: state.p1Fighter,
      zone: state.zone,
      isPublic,
    });
    updateHud();
  } catch (err) {
    showToast(err.message || "Online error");
    $("setupOverlay").classList.remove("hidden");
    state.running = false;
  }
}

function finishMatch(winner) {
  if (state.matchEnded) return;
  state.matchEnded = true;
  $("victoryTitle").textContent = winner && winner.isSelf ? "🏆 PARK CHAMPION!" : `💥 ${winner ? winner.name.toUpperCase() : "MATCH"} WINS!`;
  $("victorySub").textContent = `${ZONES[state.zone].name} · ${FIGHTERS[state.p1Fighter].name}`;
  $("statKOs").textContent = String(state.totalKOs);
  $("statCraters").textContent = String(arena.cratersCarved);
  $("statProps").textContent = `${arena.propsDestroyed}/${arena.propsTotal}`;
  $("victoryOverlay").classList.remove("hidden");
}

function updateMoveHotbar() {
  const self = getSelf();
  if (!self) return;
  const spec = FIGHTERS[self.fighterId];
  for (let i = 0; i < 4; i++) {
    const m = spec.moves[i];
    const btn = $("btnMove" + i);
    if (!btn || !m) continue;
    btn.querySelector(".m-ic").textContent = m.icon;
    btn.querySelector(".m-lbl").textContent = m.name;
  }
  const mechBtn = $("btnTransform");
  if (mechBtn) {
    mechBtn.classList.toggle("hidden", !spec.canTransform);
    mechBtn.classList.toggle("active", Boolean(self.isMech));
    mechBtn.textContent = self.isMech ? "🤖 MECH ON" : "🤖 MECH SUIT";
  }
}

function updateLiveHudMeters() {
  const self = getSelf();
  if (!self) return;
  const hpPct = Math.max(0, Math.min(100, (self.hp / self.maxHp) * 100));
  $("selfHpFill").style.width = hpPct + "%";
  $("selfHpText").textContent = `${Math.ceil(self.hp)}/${self.maxHp}`;
  $("ultFill").style.width = Math.min(100, self.ult) + "%";

  const ultBtn = $("btnMove3");
  if (ultBtn) ultBtn.classList.toggle("ult-ready", self.ult >= 100);

  for (let i = 0; i < 3; i++) {
    const btn = $("btnMove" + i);
    if (!btn) continue;
    btn.classList.toggle("on-cd", self.cds[i] > 0);
  }

  // Opponent bar in 1v1
  const oppWrap = $("oppHudWrap");
  if (state.mode === "ai_duel" || state.mode === "local2p") {
    const opp = state.fighters.find((f) => !f.isSelf);
    if (opp && oppWrap) {
      oppWrap.classList.remove("hidden");
      $("oppName").textContent = opp.name;
      $("oppHpFill").style.width = Math.max(0, (opp.hp / opp.maxHp) * 100) + "%";
      $("oppHpText").textContent = `${Math.ceil(opp.hp)}/${opp.maxHp}`;
    }
  } else if (oppWrap) {
    oppWrap.classList.add("hidden");
  }
}

function updateHud() {
  const badge = $("roomPill");
  if (state.mode === "online") {
    const humanCount = state.fighters.filter((f) => !f.isBot).length;
    badge.classList.remove("hidden");
    badge.textContent = `🌐 ${state.roomCode} · ${humanCount}/16`;
  } else if (state.mode === "ai_duel" || state.mode === "local2p") {
    badge.classList.remove("hidden");
    badge.textContent = `R${state.roundNum} · ${state.p1Wins}-${state.p2Wins}`;
  } else {
    badge.classList.remove("hidden");
    badge.textContent = `FFA · ${arena.propsDestroyed}/${arena.propsTotal} Wrecked`;
  }

  // Mini FFA Leaderboard (Online or Bot FFA)
  const lb = $("ffaBoard");
  if (state.mode === "online" || state.mode === "ai_ffa") {
    lb.classList.remove("hidden");
    const sorted = [...state.fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).slice(0, 6);
    lb.innerHTML = sorted
      .map((f, i) => `<div class="lb-row ${f.isSelf ? "me" : ""}"><span>#${i + 1} ${escapeHtml(f.name)}</span><span>${f.kills} KO</span></div>`)
      .join("");
  } else {
    lb.classList.add("hidden");
  }
}

// ---------------- Events & Wiring ----------------
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
  keys.add(e.code);
  if (!state.running || state.matchEnded) return;
  const p1 = getSelf();
  if (e.code === "Digit1" || e.code === "KeyQ") triggerMoveIndex(p1, 0);
  if (e.code === "Digit2" || e.code === "KeyE") triggerMoveIndex(p1, 1);
  if (e.code === "Digit3" || e.code === "KeyR") triggerMoveIndex(p1, 2);
  if (e.code === "Digit4" || e.code === "KeyF") triggerMoveIndex(p1, 3);
  if (e.code === "KeyT" || e.code === "ShiftLeft") toggleTitanMech(p1, false);

  if (state.mode === "local2p") {
    const p2 = getP2();
    if (e.code === "KeyJ" || e.code === "Numpad1") triggerMoveIndex(p2, 0);
    if (e.code === "KeyK" || e.code === "Numpad2") triggerMoveIndex(p2, 1);
    if (e.code === "KeyL" || e.code === "Numpad3") triggerMoveIndex(p2, 2);
    if (e.code === "KeyU" || e.code === "Numpad4") triggerMoveIndex(p2, 3);
    if (e.code === "KeyI" || e.code === "Numpad0") toggleTitanMech(p2, false);
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  state.mouseWorldX = (sx - canvas.width / 2) / state.camZoom + state.camX;
  state.mouseWorldY = (sy - canvas.height / 2) / state.camZoom + state.camY;
  state.mouseActive = true;
});

canvas.addEventListener("mousedown", (e) => {
  if (!state.running || state.matchEnded || e.button !== 0) return;
  audio.ensure();
  triggerMoveIndex(getSelf(), 0);
});

// Touch / Mobile Controls
function bindHold(id, prop) {
  const el = $(id);
  if (!el) return;
  const on = (e) => { e.preventDefault(); audio.ensure(); touchState[prop] = true; };
  const off = (e) => { e.preventDefault(); touchState[prop] = false; };
  el.addEventListener("pointerdown", on);
  el.addEventListener("pointerup", off);
  el.addEventListener("pointerleave", off);
  el.addEventListener("pointercancel", off);
}
bindHold("btnLeft", "left");
bindHold("btnRight", "right");
bindHold("btnJump", "jump");

for (let i = 0; i < 4; i++) {
  $("btnMove" + i).addEventListener("click", () => { audio.ensure(); triggerMoveIndex(getSelf(), i); });
}
$("btnTransform").addEventListener("click", () => { audio.ensure(); toggleTitanMech(getSelf(), false); });
$("btnMute").addEventListener("click", () => {
  const m = audio.toggleMute();
  $("btnMute").textContent = m ? "🔇" : "🔊";
});
$("btnSetup").addEventListener("click", () => {
  $("setupOverlay").classList.remove("hidden");
  refreshOnlineDirectory();
});
$("roomPill").addEventListener("click", () => {
  if (state.mode === "online" && state.roomCode) {
    navigator.clipboard?.writeText(state.roomCode).catch(() => {});
    showToast(`Copied Room Code: ${state.roomCode}`);
  }
});

// Setup UI selectors
function buildFighterCards() {
  const grid = $("fighterGrid");
  grid.innerHTML = FIGHTER_LIST.map((f) => `
    <button type="button" class="fighter-card ${f.id === state.p1Fighter ? "active" : ""}" data-fid="${f.id}">
      <div class="fc-top"><span class="fc-ic">${f.icon}</span><span class="fc-name">${f.name}</span></div>
      <div class="fc-role">${f.role}</div>
      <div class="fc-moves">${f.moves.map((m) => m.icon).join(" ")}</div>
    </button>
  `).join("");
  grid.querySelectorAll(".fighter-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      audio.playUiClick();
      state.p1Fighter = btn.dataset.fid;
      grid.querySelectorAll(".fighter-card").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });
}
buildFighterCards();

$("modeSeg").querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    audio.playUiClick();
    state.mode = btn.dataset.mode;
    $("modeSeg").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    $("onlinePanel").classList.toggle("hidden", state.mode !== "online");
    $("offlineOptions").classList.toggle("hidden", state.mode === "online");
    $("btnPlayNow").classList.toggle("hidden", state.mode === "online");
    if (state.mode === "online") refreshOnlineDirectory();
  });
});

$("zoneSeg").querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    audio.playUiClick();
    state.zone = btn.dataset.zone;
    $("zoneSeg").querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    arena.build(state.zone);
  });
});

$("selDifficulty").addEventListener("change", (e) => { state.difficulty = e.target.value; });
$("selOppFighter").addEventListener("change", (e) => { state.p2Fighter = e.target.value; });
$("inpPlayerName").addEventListener("input", (e) => { state.playerName = e.target.value.trim() || "Player"; });

$("btnPlayNow").addEventListener("click", () => {
  audio.ensure();
  audio.playUiClick();
  state.playerName = $("inpPlayerName").value.trim() || "Player";
  startOfflineMatch();
});

$("btnQuickOnline").addEventListener("click", () => {
  audio.ensure();
  state.playerName = $("inpPlayerName").value.trim() || "Player";
  startOnlineMatch("quickplay");
});
$("btnCreateRoom").addEventListener("click", () => {
  audio.ensure();
  state.playerName = $("inpPlayerName").value.trim() || "Player";
  startOnlineMatch("create");
});
$("btnJoinRoom").addEventListener("click", () => {
  audio.ensure();
  state.playerName = $("inpPlayerName").value.trim() || "Player";
  startOnlineMatch("join", $("inpRoomCode").value);
});

async function refreshOnlineDirectory() {
  const el = $("onlineStatus");
  if (!el) return;
  try {
    const data = await net.getRooms();
    el.textContent = data.ok
      ? `🟢 Live Park Servers · ${data.totalOnline} online across ${data.rooms.length} public park(s) (up to 16/room)`
      : "Online servers ready";
  } catch {
    el.textContent = "Online servers ready";
  }
}

$("btnRematch").addEventListener("click", () => {
  audio.playUiClick();
  startOfflineMatch();
});
$("btnNewSetup").addEventListener("click", () => {
  $("victoryOverlay").classList.add("hidden");
  $("setupOverlay").classList.remove("hidden");
});
$("btnShare").addEventListener("click", () => {
  const card = `🌳 PARK HAVOC v${GAME_VERSION}\n${FIGHTERS[state.p1Fighter].icon} ${FIGHTERS[state.p1Fighter].name} · ${ZONES[state.zone].name}\n💥 ${state.totalKOs} KOs · 🕳️ ${arena.cratersCarved} Craters · 🪑 ${arena.propsDestroyed}/${arena.propsTotal} Park Props Wrecked!`;
  navigator.clipboard?.writeText(card).catch(() => {});
  showToast("Share card copied!");
});

// Standing Hub Conventions: Ad-Free Badge + Kids Back Link + Bug Modal
function initHubConventions() {
  const until = Number(localStorage.getItem("boringHub_adFreeUntil") || "0");
  if (until > Date.now()) {
    $("adFreeBadge").classList.remove("hidden");
  }
  if (location.pathname.includes("/study-uwgf6wk3/")) {
    const backUrl = document.referrer && document.referrer.includes("/study-uwgf6wk3/") ? document.referrer : "../../";
    $("kidsBackLink").href = backUrl;
    $("setupBackLink").href = backUrl;
  }
}
initHubConventions();

function openBugModal() { $("bugOverlay").classList.remove("hidden"); }
function closeBugModal() { $("bugOverlay").classList.add("hidden"); }
$("btnBug").addEventListener("click", openBugModal);
$("btnSetupBug").addEventListener("click", openBugModal);
$("btnCloseBug").addEventListener("click", closeBugModal);
$("btnCancelBug").addEventListener("click", closeBugModal);
$("bugForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const txt = $("bugText").value.trim();
  if (!txt) { showToast("Please describe the bug or idea."); return; }
  try {
    if (window.BoringHubFeedback && window.BoringHubFeedback.send) {
      await window.BoringHubFeedback.send({
        gameId: "park-havoc",
        version: GAME_VERSION,
        type: $("bugType").value,
        message: txt,
      });
      $("bugText").value = "";
      closeBugModal();
      showToast("Report sent! Thanks!");
    } else {
      showToast("Feedback client unavailable");
    }
  } catch {
    showToast("Could not send report");
  }
});

// QA & Inspection Hook
window.__PARK_HAVOC__ = {
  getState: () => ({
    running: state.running,
    mode: state.mode,
    zone: state.zone,
    roomCode: state.roomCode,
    onlineConnected: net.connected,
    cratersCarved: arena.cratersCarved,
    pixelsDestroyed: arena.pixelsDestroyed,
    propsDestroyed: arena.propsDestroyed,
    propsTotal: arena.propsTotal,
    fighters: state.fighters.map((f) => ({
      id: f.id, name: f.name, fighterId: f.fighterId, hp: f.hp, maxHp: f.maxHp,
      x: Math.round(f.x), y: Math.round(f.y), isMech: f.isMech, alive: f.alive,
      kills: f.kills, isSelf: f.isSelf, isRemote: f.isRemote, isBot: f.isBot, ult: Math.round(f.ult),
    })),
    projectilesCount: state.projectiles.length,
    vfxParticles: vfx.particles.length,
    vfxNukes: vfx.nukes.length,
  }),
  chargeUlt: () => {
    const s = getSelf();
    if (s) s.ult = 100;
  },
  triggerMove: (idx) => triggerMoveIndex(getSelf(), idx),
  toggleMech: () => toggleTitanMech(getSelf(), false),
};

requestAnimationFrame(loop);
