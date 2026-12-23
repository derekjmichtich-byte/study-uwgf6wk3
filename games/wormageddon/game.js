// Wormageddon — Classic 2D Destructible-Terrain Artillery Game Engine
import { Terrain, WORLD_W, WORLD_H, BASE_WATER_Y, THEMES, mulberry32, hashString } from "./terrain.js";
import { WEAPONS, WEAPON_MAP, createTeamAmmo, CRATE_LOOT_POOL } from "./weapons.js";
import { SoundEngine } from "./audio.js";
import { planAiTurn } from "./ai.js";

const GAME_VERSION = "1.0.0";
const GRAVITY = 520;
const TURN_SECONDS = 35;

const TEAM_PRESETS = [
  { name: "Red Brigade", color: "#ff4d6d", light: "#ff9eb0", names: ["Sarge", "Blaze", "Rico", "Boomer", "Viper"] },
  { name: "Blue Squad", color: "#38bdf8", light: "#a8e3ff", names: ["Frost", "Nova", "Cobalt", "Splash", "Echo"] },
  { name: "Emerald Ops", color: "#38d97c", light: "#a6f4c5", names: ["Clover", "Moss", "Bramble", "Leaf", "Sprout"] },
  { name: "Gold Legion", color: "#ffd166", light: "#fff0b8", names: ["Midas", "Spark", "Nugget", "Comet", "Sunny"] },
];

const SPEECH_HURT = ["Ouch!", "Hey!", "My spleen!", "Revenge!", "Not cool!", "Oof!"];
const SPEECH_FIRE = ["Incoming!", "Eat this!", "Special delivery!", "Say cheese!", "Fire in the hole!"];
const SPEECH_TURN = ["My turn!", "Let's roll!", "Time to shine!", "Watch this!"];

const $ = (id) => document.getElementById(id);

class WormageddonGame {
  constructor() {
    this.canvas = $("gameCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.sound = new SoundEngine();

    // Match config
    this.config = {
      mode: "ai", // "ai" | "hotseat" | "daily"
      theme: "meadow",
      difficulty: "normal",
      teamCount: 2,
      wormsPerTeam: 4,
      startHp: 100,
      suddenDeath: true,
      seed: Math.floor(Math.random() * 1e9),
      dailyKey: "",
    };

    // World & state
    this.terrain = new Terrain("meadow", 20261223);
    this.phase = "setup"; // "setup" | "aim" | "charging" | "firing" | "retreat" | "settling" | "gameover"
    this.teams = [];
    this.worms = [];
    this.projectiles = [];
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.mines = [];
    this.drums = [];
    this.crates = [];
    this.planes = [];
    this.gravestones = [];

    this.activeTeamIdx = 0;
    this.activeWorm = null;
    this.turnNumber = 0;
    this.turnTimer = TURN_SECONDS;
    this.retreatTimer = 0;
    this.settleTimer = 0;
    this.wind = 0; // -45 to +45
    this.suddenDeathActive = false;

    // Weapon state
    this.selectedWeapon = "bazooka";
    this.fuseSeconds = 3;
    this.chargePower = 0;
    this.shotgunShotsLeft = 0;
    this.targetMarker = null; // {x, y} for homing / airstrike / teleport
    this.activeSheep = null;
    this.ropeState = null; // {ax, ay, len}
    this.jetpackActive = false;
    this.jetpackFuel = 100;

    // AI execution state
    this.aiPlan = null;
    this.aiTimer = 0;
    this.aiStage = "idle";

    // Stats
    this.stats = { turns: 0, totalDamage: 0, craters: 0, splashed: 0 };

    // Camera
    this.cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0.9, targetX: WORLD_W / 2, targetY: WORLD_H / 2, manualUntil: 0 };
    this.shake = 0;
    this.time = 0;

    // Input
    this.keys = {};
    this.touchHeld = { left: false, right: false, up: false, down: false };
    this.lastJumpTap = 0;
    this.dragging = false;
    this.dragMoved = false;
    this.dragStart = { x: 0, y: 0, camX: 0, camY: 0 };
    this.pinchDist = 0;

    this._lastFrame = performance.now();
    this._acc = 0;
    this._lastTickSec = -1;

    this._initUI();
    this._initInput();
    this._syncAdFree();
    this._resize();
    window.addEventListener("resize", () => this._resize());

    // Render live animated battlefield behind setup overlay
    this.startMatch({ keepSetupOpen: true });
    requestAnimationFrame((t) => this._loop(t));
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.dpr = dpr;
    this.viewW = w;
    this.viewH = h;
    // Choose a comfortable default zoom for viewport
    const fitZoom = Math.max(0.55, Math.min(1.15, w / 1280));
    if (this.phase === "setup") {
      this.cam.zoom = Math.max(0.52, Math.min(0.95, w / 1550));
    } else if (!this._zoomInitialized) {
      this.cam.zoom = fitZoom;
      this._zoomInitialized = true;
    }
  }

  _initUI() {
    // Mode buttons
    $("modeSeg").querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("modeSeg").querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.config.mode = btn.dataset.mode;
        $("themeSection").style.opacity = this.config.mode === "daily" ? "0.5" : "1";
      });
    });

    // Theme buttons
    $("themeGrid").querySelectorAll(".theme-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("themeGrid").querySelectorAll(".theme-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.config.theme = btn.dataset.theme;
      });
    });

    $("btnPlayNow").addEventListener("click", () => {
      this.sound.unlock();
      this.config.difficulty = $("selDifficulty").value;
      this.config.teamCount = parseInt($("selTeams").value, 10) || 2;
      this.config.wormsPerTeam = parseInt($("selWorms").value, 10) || 4;
      const [hpStr, sdStr] = $("selHp").value.split("-");
      this.config.startHp = parseInt(hpStr, 10) || 100;
      this.config.suddenDeath = sdStr !== "off";
      $("setupOverlay").classList.add("hidden");
      this.startMatch({ keepSetupOpen: false });
    });

    $("btnSetup").addEventListener("click", () => {
      $("setupOverlay").classList.remove("hidden");
      this._closeWeaponDrawer();
    });

    $("btnCenter").addEventListener("click", () => {
      this.cam.manualUntil = 0;
      if (this.activeWorm && this.activeWorm.alive) {
        this.cam.targetX = this.activeWorm.x;
        this.cam.targetY = this.activeWorm.y - 40;
      }
    });

    $("btnMute").addEventListener("click", () => {
      this.sound.unlock();
      const m = this.sound.toggleMute();
      $("btnMute").textContent = m ? "🔇" : "🔊";
    });
    $("btnMute").textContent = this.sound.muted ? "🔇" : "🔊";

    // Weapon drawer
    $("btnWeapons").addEventListener("click", () => this.toggleWeaponDrawer());
    $("btnCloseWeapons").addEventListener("click", () => this._closeWeaponDrawer());

    // Fuse buttons
    $("fuseRow").querySelectorAll(".fuse-btn").forEach((b) => {
      b.addEventListener("click", () => {
        this.setFuse(parseInt(b.dataset.fuse, 10));
      });
    });

    // Victory overlay buttons
    $("btnRematch").addEventListener("click", () => {
      $("victoryOverlay").classList.add("hidden");
      this.startMatch({ keepSetupOpen: false });
    });
    $("btnNewSetup").addEventListener("click", () => {
      $("victoryOverlay").classList.add("hidden");
      $("setupOverlay").classList.remove("hidden");
    });
    $("btnShare").addEventListener("click", () => this._copyShareCard());

    // Bug report modal
    const openBug = () => {
      $("bugOverlay").classList.remove("hidden");
      $("bugText").focus();
    };
    $("btnBug").addEventListener("click", openBug);
    $("btnSetupBug").addEventListener("click", openBug);
    $("btnCloseBug").addEventListener("click", () => $("bugOverlay").classList.add("hidden"));
    $("btnCancelBug").addEventListener("click", () => $("bugOverlay").classList.add("hidden"));
    $("bugForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = ($("bugText").value || "").trim();
      if (!note) {
        this.showToast("Please describe the bug or idea first.");
        return;
      }
      const type = $("bugType").value || "bug";
      const nowIso = new Date().toISOString();
      const viewport = window.innerWidth + "x" + window.innerHeight;
      try {
        const list = JSON.parse(localStorage.getItem("boringHub_bugReports") || "[]");
        list.push({
          gameId: "wormageddon",
          version: GAME_VERSION,
          type,
          viewport,
          timestamp: nowIso,
          note,
          source: "game",
        });
        localStorage.setItem("boringHub_bugReports", JSON.stringify(list));
      } catch {}
      const payload = {
        gameId: "wormageddon",
        version: GAME_VERSION,
        category: type,
        message: note,
        viewport,
        timestamp: nowIso,
      };
      if (window.BoringHubFeedback) {
        window.BoringHubFeedback.send(payload);
      } else {
        fetch("https://feedback.boring-hub.workers.dev/api/bug-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      }
      $("bugText").value = "";
      $("bugOverlay").classList.add("hidden");
      this.showToast("Thanks! Bug report sent.");
    });

    // Touch / pointer controls for bottom buttons
    this._bindHoldButton("btnLeft", "left");
    this._bindHoldButton("btnRight", "right");
    this._bindHoldButton("btnAimUp", "up");
    this._bindHoldButton("btnAimDown", "down");

    $("btnJump").addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.sound.unlock();
      const now = performance.now();
      const isDouble = now - this.lastJumpTap < 340;
      this.lastJumpTap = now;
      this._doJump(isDouble);
    });

    const fireBtn = $("btnFire");
    fireBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.sound.unlock();
      this._startFireInput();
    });
    const endFire = (e) => {
      if (this.phase === "charging") {
        e.preventDefault();
        this._releaseFireInput();
      }
    };
    fireBtn.addEventListener("pointerup", endFire);
    fireBtn.addEventListener("pointercancel", endFire);
    window.addEventListener("pointerup", endFire);
  }

  _bindHoldButton(id, prop) {
    const el = $(id);
    const down = (e) => {
      e.preventDefault();
      this.sound.unlock();
      this.touchHeld[prop] = true;
      el.classList.add("pressed");
    };
    const up = () => {
      this.touchHeld[prop] = false;
      el.classList.remove("pressed");
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointerleave", up);
    el.addEventListener("pointercancel", up);
  }

  _initInput() {
    window.addEventListener("keydown", (e) => {
      if (!$("bugOverlay").classList.contains("hidden")) return;
      if (!$("setupOverlay").classList.contains("hidden")) return;
      this.sound.unlock();
      const k = e.code;

      if (k === "Tab") {
        e.preventDefault();
        this.toggleWeaponDrawer();
        return;
      }
      if (k === "Escape") {
        this._closeWeaponDrawer();
        return;
      }
      if (["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].includes(k)) {
        this.setFuse(parseInt(k.replace("Digit", ""), 10));
        return;
      }
      if (k === "Enter") {
        e.preventDefault();
        this._doJump(false);
        return;
      }
      if (k === "Backspace") {
        e.preventDefault();
        this._doJump(true);
        return;
      }
      if (k === "Space") {
        e.preventDefault();
        if (!this.keys.Space) this._startFireInput();
        this.keys.Space = true;
        return;
      }
      this.keys[k] = true;
    });

    window.addEventListener("keyup", (e) => {
      const k = e.code;
      if (k === "Space") {
        if (this.phase === "charging") this._releaseFireInput();
      }
      this.keys[k] = false;
    });

    // Right-click opens weapon drawer (classic Worms!)
    this.canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (this.phase !== "setup") this.toggleWeaponDrawer();
    });

    // Camera drag, wheel zoom, and click-to-target (Homing / Airstrike / Teleport)
    const activePointers = new Map();
    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button === 2) return;
      this.sound.unlock();
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        this.dragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY, camX: this.cam.x, camY: this.cam.y };
      } else if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        this.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchDist > 0) {
          this.cam.zoom = Math.max(0.45, Math.min(1.85, this.cam.zoom * (d / this.pinchDist)));
        }
        this.pinchDist = d;
        this.dragMoved = true;
        return;
      }

      if (this.dragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 8) this.dragMoved = true;
        if (this.dragMoved) {
          this.cam.x = this.dragStart.camX - dx / this.cam.zoom;
          this.cam.y = this.dragStart.camY - dy / this.cam.zoom;
          this.cam.targetX = this.cam.x;
          this.cam.targetY = this.cam.y;
          this.cam.manualUntil = this.time + 5;
          this._clampCamera();
        }
      }
    });

    const endPtr = (e) => {
      const wasTap = this.dragging && !this.dragMoved && activePointers.size === 1;
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) this.dragging = false;
      if (wasTap) {
        const worldPt = this._screenToWorld(e.clientX, e.clientY);
        this._handleMapClick(worldPt.x, worldPt.y);
      }
    };
    this.canvas.addEventListener("pointerup", endPtr);
    this.canvas.addEventListener("pointercancel", endPtr);

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.91 : 1.1;
        this.cam.zoom = Math.max(0.45, Math.min(1.85, this.cam.zoom * factor));
        this.cam.manualUntil = this.time + 3;
        this._clampCamera();
      },
      { passive: false }
    );
  }

  _screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.viewW / 2) / this.cam.zoom + this.cam.x,
      y: (sy - this.viewH / 2) / this.cam.zoom + this.cam.y,
    };
  }

  _handleMapClick(wx, wy) {
    if (!this._isHumanControl()) return;
    const wDef = WEAPON_MAP[this.selectedWeapon];
    if (!wDef || !wDef.targetClick) return;
    if (wx < 20 || wx > WORLD_W - 20 || wy < 20 || wy > this.terrain.waterY - 12) return;

    if (this.selectedWeapon === "teleport") {
      if (this.terrain.isSolid(wx, wy) || this.terrain.isSolid(wx, wy - 14)) {
        this.showBanner("Pick an open spot above ground to Teleport!", true);
        return;
      }
      this._executeTeleport(wx, wy);
    } else if (this.selectedWeapon === "airstrike") {
      this.targetMarker = { x: wx, y: wy };
      this._executeAirstrike(wx, wy);
    } else if (this.selectedWeapon === "homing") {
      this.targetMarker = { x: wx, y: wy };
      this.showBanner("🎯 Target locked! Hold FIRE to launch Homing Missile.");
    }
  }

  _syncAdFree() {
    try {
      const until = parseInt(localStorage.getItem("boringHub_adFreeUntil") || "0", 10);
      if (until > Date.now()) {
        $("adFreeBadge").classList.remove("hidden");
      }
    } catch {}
  }

  startMatch({ keepSetupOpen = false } = {}) {
    // Daily Skirmish deterministic seed & theme
    if (this.config.mode === "daily") {
      const d = new Date();
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      this.config.dailyKey = key;
      this.config.seed = hashString("wormageddon-daily-" + key);
      const themeIds = Object.keys(THEMES);
      this.config.theme = themeIds[this.config.seed % themeIds.length];
      this.config.teamCount = 2;
      this.config.wormsPerTeam = 4;
      this.config.startHp = 100;
      this.config.suddenDeath = true;
    } else {
      this.config.dailyKey = "";
      this.config.seed = Math.floor(Math.random() * 1e9) || 1337;
    }

    const rng = mulberry32(this.config.seed);
    this.terrain = new Terrain(this.config.theme, this.config.seed);

    this.teams = [];
    this.worms = [];
    this.projectiles = [];
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.mines = [];
    this.drums = [];
    this.crates = [];
    this.planes = [];
    this.gravestones = [];
    this.stats = { turns: 0, totalDamage: 0, craters: 0, splashed: 0 };
    this.suddenDeathActive = false;
    this.turnNumber = 0;

    // Build teams
    for (let t = 0; t < this.config.teamCount; t++) {
      const preset = TEAM_PRESETS[t % TEAM_PRESETS.length];
      const isAi = this.config.mode !== "hotseat" && t > 0;
      this.teams.push({
        index: t,
        name: isAi ? preset.name + " (AI)" : preset.name,
        color: preset.color,
        light: preset.light,
        isAi,
        ammo: createTeamAmmo(),
        nextWormCursor: 0,
      });
    }

    // Spawn worms, mines & oil drums across terrain
    const totalWorms = this.config.teamCount * this.config.wormsPerTeam;
    const mineCount = 6;
    const drumCount = 4;
    const spots = this.terrain.findSpawnPoints(totalWorms + mineCount + drumCount, rng);

    let spotIdx = 0;
    for (let w = 0; w < this.config.wormsPerTeam; w++) {
      for (let t = 0; t < this.config.teamCount; t++) {
        const pt = spots[spotIdx++] || { x: 250 + spotIdx * 90, y: 300 };
        const preset = TEAM_PRESETS[t % TEAM_PRESETS.length];
        this.worms.push({
          id: `t${t}_w${w}`,
          teamIndex: t,
          name: preset.names[w % preset.names.length],
          x: pt.x,
          y: pt.y,
          vx: 0,
          vy: 0,
          facing: pt.x > WORLD_W / 2 ? -1 : 1,
          aimAngle: -0.45,
          hp: this.config.startHp,
          maxHp: this.config.startHp,
          alive: true,
          grounded: true,
          walkPhase: 0,
          blinkTimer: 1 + rng() * 3,
          blinking: false,
          speech: null,
          speechTimer: 0,
          hurtTimer: 0,
          fallPeakVy: 0,
        });
      }
    }

    // Spawn Proximity Mines
    for (let i = 0; i < mineCount && spotIdx < spots.length; i++) {
      const pt = spots[spotIdx++];
      this.mines.push({
        x: pt.x,
        y: pt.y - 3,
        vx: 0,
        vy: 0,
        triggered: false,
        fuse: 3.0,
        beepTimer: 0,
        alive: true,
      });
    }

    // Spawn Oil Drums
    for (let i = 0; i < drumCount && spotIdx < spots.length; i++) {
      const pt = spots[spotIdx++];
      this.drums.push({
        x: pt.x,
        y: pt.y - 10,
        vx: 0,
        vy: 0,
        hp: 25,
        alive: true,
      });
    }

    this._renderTeamStrip();
    this._buildWeaponDrawer();

    if (keepSetupOpen) {
      this.phase = "setup";
      this.cam.x = WORLD_W / 2;
      this.cam.y = 480;
      this.cam.targetX = WORLD_W / 2;
      this.cam.targetY = 480;
      return;
    }

    this.activeTeamIdx = -1;
    this._nextTurn();
  }

  _nextTurn() {
    // Check victory condition first
    const aliveTeams = this.teams.filter((t) =>
      this.worms.some((w) => w.alive && w.teamIndex === t.index)
    );
    if (aliveTeams.length <= 1) {
      this._endGame(aliveTeams[0] || null);
      return;
    }

    this.turnNumber++;
    this.stats.turns++;

    // Sudden Death water rise after 10 turns
    if (this.config.suddenDeath && this.turnNumber >= 10) {
      if (!this.suddenDeathActive) {
        this.suddenDeathActive = true;
        this.showBanner("🌊 SUDDEN DEATH! Water is rising every turn!", true, 3600);
      }
      this.terrain.waterY = Math.max(460, this.terrain.waterY - 22);
    }

    // Spawn supply crate every 3 turns
    if (this.turnNumber > 1 && this.turnNumber % 3 === 0 && this.crates.length < 3) {
      this._spawnCrate();
    }

    // Pick next living team & worm
    for (let step = 0; step < this.teams.length; step++) {
      this.activeTeamIdx = (this.activeTeamIdx + 1) % this.teams.length;
      const teamWorms = this.worms.filter((w) => w.alive && w.teamIndex === this.activeTeamIdx);
      if (teamWorms.length > 0) {
        const team = this.teams[this.activeTeamIdx];
        const idx = team.nextWormCursor % teamWorms.length;
        team.nextWormCursor = (idx + 1) % teamWorms.length;
        this.activeWorm = teamWorms[idx];
        break;
      }
    }

    // Reset per-turn state
    this.wind = Math.round((Math.random() * 2 - 1) * 42);
    this.turnTimer = TURN_SECONDS;
    this.retreatTimer = 0;
    this.chargePower = 0;
    this.shotgunShotsLeft = 0;
    this.targetMarker = null;
    this.activeSheep = null;
    this.ropeState = null;
    this.jetpackActive = false;
    this.jetpackFuel = 100;
    this.phase = "aim";
    this.cam.manualUntil = 0;
    this.cam.targetX = this.activeWorm.x;
    this.cam.targetY = this.activeWorm.y - 40;

    // Ensure selected weapon has ammo for this team
    const team = this.teams[this.activeTeamIdx];
    if (!team.ammo[this.selectedWeapon] || team.ammo[this.selectedWeapon] <= 0) {
      this.selectedWeapon = "bazooka";
    }

    this._say(this.activeWorm, SPEECH_TURN[Math.floor(Math.random() * SPEECH_TURN.length)], 1.8);
    this.showBanner(`${this.activeWorm.name} (${team.name}) — Your Turn!`, false, 2200);
    this._updateWindUI();
    this._updateWeaponUI();
    this._renderTeamStrip();
    this._buildWeaponDrawer();

    // Trigger AI planning if AI team
    if (team.isAi) {
      this.aiPlan = planAiTurn(this, this.activeWorm, this.config.difficulty);
      this.aiStage = "thinking";
      this.aiTimer = 0.75;
    } else {
      this.aiPlan = null;
      this.aiStage = "idle";
    }
  }

  _spawnCrate() {
    const x = 180 + Math.random() * (WORLD_W - 360);
    const kind = Math.random() < 0.45 ? "health" : "weapon";
    const loot = kind === "weapon" ? CRATE_LOOT_POOL[Math.floor(Math.random() * CRATE_LOOT_POOL.length)] : null;
    this.crates.push({
      x,
      y: 40,
      vx: 0,
      vy: 45,
      kind,
      loot,
      grounded: false,
      alive: true,
    });
    this.showBanner(kind === "health" ? "📦 Health Crate Incoming!" : "🎁 Weapon Crate Incoming!", false, 2000);
  }

  _endGame(winner) {
    this.phase = "gameover";
    this.sound.playVictory();
    $("victoryTitle").textContent = winner ? `🏆 ${winner.name} Wins!` : "💥 Mutual Destruction — Draw!";
    const modeLabel =
      this.config.mode === "daily"
        ? `Daily Skirmish (${this.config.dailyKey}) · ${this.terrain.theme.name}`
        : `${this.terrain.theme.name} · Seed #${this.config.seed % 10000}`;
    $("victorySub").textContent = modeLabel;
    $("statTurns").textContent = String(this.stats.turns);
    $("statDamage").textContent = String(Math.round(this.stats.totalDamage));
    $("statCraters").textContent = String(this.stats.craters);
    $("victoryOverlay").classList.remove("hidden");
  }

  _copyShareCard() {
    const winner = this.teams.find((t) => this.worms.some((w) => w.alive && w.teamIndex === t.index));
    const lines = [
      `🪱 WORMAGEDDON ${this.config.mode === "daily" ? "Daily " + this.config.dailyKey : "Skirmish"}`,
      `${this.terrain.theme.icon} ${this.terrain.theme.name} · ${winner ? "🏆 " + winner.name : "💥 Draw"}`,
      `⚔️ ${this.stats.turns} turns · 💥 ${Math.round(this.stats.totalDamage)} dmg · 🕳️ ${this.stats.craters} craters`,
      `Play on Boring Hub!`,
    ];
    const txt = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => this.showToast("Share card copied!")).catch(() => this.showToast("Ready to share!"));
    } else {
      this.showToast("Share card ready!");
    }
  }

  _isHumanControl() {
    if (!this.activeWorm || !this.activeWorm.alive) return false;
    const team = this.teams[this.activeTeamIdx];
    if (!team || team.isAi) return false;
    return this.phase === "aim" || this.phase === "charging" || this.phase === "retreat";
  }

  selectWeapon(id) {
    const w = WEAPON_MAP[id];
    const team = this.teams[this.activeTeamIdx];
    if (!w || !team) return;
    if (team.ammo[id] <= 0) {
      this.showToast("Out of ammo for " + w.name + "!");
      return;
    }
    this.selectedWeapon = id;
    this.targetMarker = null;
    if (id !== "jetpack") this.jetpackActive = false;
    if (id !== "rope") this.ropeState = null;
    this._updateWeaponUI();
    this._buildWeaponDrawer();
    this._closeWeaponDrawer();
    if (w.targetClick) {
      this.showBanner(`${w.icon} ${w.name}: Tap/click a target on the map!`, false, 2600);
    }
  }

  setFuse(sec) {
    this.fuseSeconds = Math.max(1, Math.min(5, sec));
    $("fuseRow").querySelectorAll(".fuse-btn").forEach((b) => {
      b.classList.toggle("active", parseInt(b.dataset.fuse, 10) === this.fuseSeconds);
    });
  }

  toggleWeaponDrawer(forceOpen) {
    const drawer = $("weaponDrawer");
    const open = typeof forceOpen === "boolean" ? forceOpen : drawer.classList.contains("hidden");
    drawer.classList.toggle("hidden", !open);
    if (open) this._buildWeaponDrawer();
  }

  _closeWeaponDrawer() {
    $("weaponDrawer").classList.add("hidden");
  }

  _buildWeaponDrawer() {
    const grid = $("weaponGrid");
    const team = this.teams[this.activeTeamIdx];
    grid.innerHTML = "";
    for (const w of WEAPONS) {
      const count = team ? team.ammo[w.id] : w.ammo;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "w-card" + (this.selectedWeapon === w.id ? " selected" : "");
      btn.disabled = count <= 0;
      btn.innerHTML = `<span class="w-ammo">${count === Infinity ? "∞" : count}</span><span class="w-icon">${w.icon}</span><span class="w-name">${w.name}</span>`;
      btn.addEventListener("mouseenter", () => { $("weaponDesc").textContent = `${w.name}: ${w.desc}`; });
      btn.addEventListener("click", () => this.selectWeapon(w.id));
      grid.appendChild(btn);
    }
    const cur = WEAPON_MAP[this.selectedWeapon];
    if (cur) $("weaponDesc").textContent = `${cur.name}: ${cur.desc}`;
  }

  _updateWeaponUI() {
    const w = WEAPON_MAP[this.selectedWeapon];
    const team = this.teams[this.activeTeamIdx];
    if (!w) return;
    const ammo = team ? team.ammo[w.id] : w.ammo;
    $("weaponChip").textContent = `${w.icon} ${w.name} · ${ammo === Infinity ? "∞" : ammo}`;
    $("fuseRow").classList.toggle("hidden", !w.fuse);
    const fireBtn = $("btnFire");
    if (this.activeSheep) fireBtn.textContent = "💥 DETONATE";
    else if (w.id === "rope") fireBtn.textContent = this.ropeState ? "🪝 DETACH" : "🪝 GRAPPLE";
    else if (w.id === "jetpack") fireBtn.textContent = this.jetpackActive ? "🎒 STOP" : "🎒 FLY";
    else if (w.chargeable) fireBtn.textContent = "🔥 FIRE";
    else fireBtn.textContent = `${w.icon} USE`;
  }

  _updateWindUI() {
    const pct = Math.min(50, Math.abs(this.wind) / 45 * 50);
    const fill = $("windFill");
    if (this.wind >= 0) {
      fill.style.left = "50%";
      fill.style.width = pct + "%";
      fill.style.background = "linear-gradient(90deg, #38bdf8, #38d97c)";
      $("windText").textContent = this.wind === 0 ? "CALM" : `${this.wind} ▶`;
    } else {
      fill.style.left = (50 - pct) + "%";
      fill.style.width = pct + "%";
      fill.style.background = "linear-gradient(90deg, #ff7b29, #ffd166)";
      $("windText").textContent = `◀ ${Math.abs(this.wind)}`;
    }
  }

  _renderTeamStrip() {
    const strip = $("teamStrip");
    strip.innerHTML = "";
    for (const t of this.teams) {
      const totalHp = this.worms
        .filter((w) => w.alive && w.teamIndex === t.index)
        .reduce((s, w) => s + Math.ceil(w.hp), 0);
      const maxTotal = this.config.wormsPerTeam * this.config.startHp;
      const pct = Math.max(0, Math.min(100, (totalHp / Math.max(1, maxTotal)) * 100));
      const chip = document.createElement("div");
      chip.className = "team-chip" + (t.index === this.activeTeamIdx ? " active" : "");
      chip.innerHTML = `<span class="team-dot" style="background:${t.color}"></span><span>${t.name.replace(" (AI)", " 🤖")}</span><div class="team-hp-bar"><div class="team-hp-fill" style="width:${pct}%;background:${t.color}"></div></div><span>${totalHp}</span>`;
      strip.appendChild(chip);
    }
  }

  showBanner(msg, danger = false, ms = 2200) {
    const el = $("bannerToast");
    el.textContent = msg;
    el.classList.toggle("danger", danger);
    el.classList.add("show");
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.remove("show"), ms);
  }

  showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
  }

  _say(worm, text, duration = 2.0) {
    if (!worm) return;
    worm.speech = text;
    worm.speechTimer = duration;
  }

  _doJump(backflip = false) {
    if (!this._isHumanControl()) return;
    const w = this.activeWorm;
    if (!w || !w.grounded || this.ropeState || this.jetpackActive) return;
    if (backflip) {
      w.vx = -w.facing * 95;
      w.vy = -345;
      this.sound.playJump(true);
    } else {
      w.vx = w.facing * 145;
      w.vy = -255;
      this.sound.playJump(false);
    }
    w.grounded = false;
  }

  _startFireInput() {
    // Allow detonating an active Sheep!
    if (this.activeSheep && this.activeSheep.alive) {
      this._detonateProjectile(this.activeSheep);
      this.activeSheep = null;
      this._updateWeaponUI();
      return;
    }

    if (!this._isHumanControl() || this.phase === "retreat") return;
    const wDef = WEAPON_MAP[this.selectedWeapon];
    if (!wDef) return;

    if (wDef.id === "rope") {
      this._toggleRope();
      return;
    }
    if (wDef.id === "jetpack") {
      this._toggleJetpack();
      return;
    }
    if (wDef.id === "teleport" || wDef.id === "airstrike") {
      this.showBanner(`${wDef.icon} Tap/click anywhere on the map to target ${wDef.name}!`);
      return;
    }
    if (wDef.id === "homing" && !this.targetMarker) {
      this.showBanner("🎯 Tap/click a target on the map first for Homing Missile!");
      return;
    }

    if (wDef.chargeable) {
      this.phase = "charging";
      this.chargePower = 0.08;
      $("powerBarWrap").classList.add("show");
    } else {
      this._fireWeapon(1);
    }
  }

  _releaseFireInput() {
    if (this.phase !== "charging") return;
    $("powerBarWrap").classList.remove("show");
    const pwr = Math.max(0.15, Math.min(1, this.chargePower));
    this.chargePower = 0;
    this._fireWeapon(pwr);
  }

  _consumeAmmo(weaponId) {
    const team = this.teams[this.activeTeamIdx];
    if (!team) return;
    if (team.ammo[weaponId] !== Infinity) {
      team.ammo[weaponId] = Math.max(0, team.ammo[weaponId] - 1);
    }
  }

  _fireWeapon(power = 0.7) {
    const worm = this.activeWorm;
    const wDef = WEAPON_MAP[this.selectedWeapon];
    if (!worm || !worm.alive || !wDef) return;

    this.jetpackActive = false;
    this.ropeState = null;

    const dirX = Math.cos(worm.aimAngle) * worm.facing;
    const dirY = Math.sin(worm.aimAngle);
    const muzzleX = worm.x + dirX * 18;
    const muzzleY = worm.y - 13 + dirY * 18;

    // Melee: Baseball Bat
    if (wDef.id === "bat") {
      this._consumeAmmo("bat");
      this.sound.playBat();
      this._say(worm, "HOME RUN!", 1.8);
      let hitAny = false;
      for (const other of this.worms) {
        if (!other.alive || other === worm) continue;
        const d = Math.hypot(other.x - worm.x, other.y - worm.y);
        if (d < 48) {
          hitAny = true;
          this._damageWorm(other, wDef.maxDamage, dirX * wDef.knockback, (dirY - 0.35) * wDef.knockback, "HOME RUN!");
        }
      }
      this._spawnBurstParticles(muzzleX, muzzleY, 16, "#ffd166");
      this._enterRetreat(hitAny ? 3 : 2);
      return;
    }

    // Melee: Fire Punch
    if (wDef.id === "firepunch") {
      this.sound.playFirePunch();
      this._say(worm, "SHORYUKEN!", 1.6);
      worm.vx = worm.facing * 120;
      worm.vy = -290;
      worm.grounded = false;
      for (const other of this.worms) {
        if (!other.alive || other === worm) continue;
        if (Math.hypot(other.x - worm.x, other.y - worm.y) < 46) {
          this._damageWorm(other, wDef.maxDamage, worm.facing * 240, -450, "KO!");
        }
      }
      this._spawnBurstParticles(worm.x + worm.facing * 12, worm.y - 16, 22, "#ff6b35");
      this._enterRetreat(2.5);
      return;
    }

    // Hitscan: Shotgun (2 shots per turn!)
    if (wDef.id === "shotgun") {
      this.sound.playShotgun();
      if (this.shotgunShotsLeft <= 0) this.shotgunShotsLeft = 2;
      this.shotgunShotsLeft--;
      this._fireShotgunRay(worm, muzzleX, muzzleY, dirX, dirY, wDef);
      if (this.shotgunShotsLeft > 0 && !this.teams[this.activeTeamIdx].isAi) {
        this.showBanner("🔫 1 Shotgun shot remaining!");
        this.phase = "aim";
      } else {
        this._enterRetreat(2.5);
      }
      return;
    }

    // Drop: Dynamite
    if (wDef.id === "dynamite") {
      this._consumeAmmo("dynamite");
      this._say(worm, "Run away!", 1.8);
      this.projectiles.push({
        kind: "dynamite",
        weaponId: "dynamite",
        x: worm.x + worm.facing * 10,
        y: worm.y - 6,
        vx: worm.facing * 20,
        vy: -30,
        fuse: 5.0,
        bounces: true,
        restitution: 0.2,
        windAffected: false,
        radius: wDef.radius,
        maxDamage: wDef.maxDamage,
        knockback: wDef.knockback,
        alive: true,
      });
      this._enterRetreat(5.0);
      return;
    }

    // Special: Sheep!
    if (wDef.id === "sheep") {
      this._consumeAmmo("sheep");
      this.sound.playSheep();
      this._say(worm, "Baa!", 1.6);
      const sheep = {
        kind: "sheep",
        weaponId: "sheep",
        x: worm.x + worm.facing * 18,
        y: worm.y - 8,
        vx: worm.facing * 130,
        vy: -60,
        facing: worm.facing,
        fuse: 7.0,
        hopTimer: 0.3,
        windAffected: false,
        radius: wDef.radius,
        maxDamage: wDef.maxDamage,
        knockback: wDef.knockback,
        alive: true,
      };
      this.projectiles.push(sheep);
      this.activeSheep = sheep;
      this.phase = "firing";
      this._updateWeaponUI();
      this.showBanner("🐑 Press FIRE again to detonate Sheep!", false, 2800);
      return;
    }

    // Ballistic launched/thrown projectiles (Bazooka, Grenade, Cluster, Homing, Holy, Banana)
    this._consumeAmmo(wDef.id);
    if (wDef.id === "bazooka" || wDef.id === "homing") this.sound.playBazooka();
    else this.sound.playJump(false);
    this._say(worm, SPEECH_FIRE[Math.floor(Math.random() * SPEECH_FIRE.length)], 1.4);

    const maxSpd = wDef.id === "bazooka" || wDef.id === "homing" ? 760 : 680;
    const spd = 160 + power * (maxSpd - 160);
    const proj = {
      kind: wDef.id,
      weaponId: wDef.id,
      x: muzzleX,
      y: muzzleY,
      vx: dirX * spd,
      vy: dirY * spd,
      fuse: wDef.fuse ? this.fuseSeconds : wDef.id === "holy" ? 3.2 : 99,
      bounces: wDef.id === "grenade" || wDef.id === "cluster" || wDef.id === "holy" || wDef.id === "banana",
      restitution: wDef.id === "banana" ? 0.84 : wDef.id === "holy" ? 0.45 : 0.58,
      windAffected: !!wDef.windAffected,
      radius: wDef.radius,
      maxDamage: wDef.maxDamage,
      knockback: wDef.knockback,
      splits: wDef.splits || 0,
      subRadius: wDef.subRadius || 28,
      subDamage: wDef.subDamage || 24,
      target: wDef.id === "homing" ? this.targetMarker : null,
      age: 0,
      sangHallelujah: false,
      alive: true,
    };
    this.projectiles.push(proj);
    this.targetMarker = null;
    this.phase = "firing";
    this._updateWeaponUI();
    this._buildWeaponDrawer();
  }

  _fireShotgunRay(worm, sx, sy, dx, dy, wDef) {
    let hx = sx;
    let hy = sy;
    let hitWorm = null;
    for (let step = 0; step < 520; step += 3) {
      hx = sx + dx * step;
      hy = sy + dy * step;
      if (hx < 0 || hx >= WORLD_W || hy < 0 || hy >= this.terrain.waterY) break;
      for (const other of this.worms) {
        if (!other.alive || other === worm) continue;
        if (Math.hypot(other.x - hx, (other.y - 12) - hy) < 14) {
          hitWorm = other;
          break;
        }
      }
      if (hitWorm || this.terrain.isSolid(hx, hy)) break;
    }

    // Visual tracer line via short-lived shockwave/particle
    this.popups.push({ type: "tracer", x1: sx, y1: sy, x2: hx, y2: hy, life: 0.14, maxLife: 0.14 });
    this._spawnBurstParticles(hx, hy, 10, "#ffe066");
    if (hitWorm) {
      this._damageWorm(hitWorm, wDef.maxDamage, dx * wDef.knockback, dy * wDef.knockback - 90);
    }
    if (this.terrain.isSolid(hx, hy)) {
      this.terrain.carveCrater(hx, hy, wDef.radius);
      this.stats.craters++;
    }
    this._checkDrumsInRadius(hx, hy, wDef.radius + 14, 25);
  }

  _executeAirstrike(tx, ty) {
    this._consumeAmmo("airstrike");
    this.sound.playAirstrike();
    const dir = tx > WORLD_W / 2 ? -1 : 1;
    this.planes.push({
      x: dir > 0 ? -120 : WORLD_W + 120,
      y: 78,
      dir,
      speed: 740,
      targetX: tx,
      bombsLeft: 5,
      nextDropX: tx - dir * 130,
      alive: true,
    });
    this.targetMarker = null;
    this.phase = "firing";
    this._updateWeaponUI();
    this._buildWeaponDrawer();
    this.showBanner("✈️ AIR STRIKE INCOMING!", true, 2200);
  }

  _executeTeleport(tx, ty) {
    const worm = this.activeWorm;
    if (!worm) return;
    this._consumeAmmo("teleport");
    this.sound.playTeleport();
    this._spawnBurstParticles(worm.x, worm.y - 12, 18, "#38bdf8");
    worm.x = tx;
    worm.y = ty;
    worm.vx = 0;
    worm.vy = 0;
    worm.grounded = false;
    this._spawnBurstParticles(tx, ty - 12, 22, "#ffd166");
    this._say(worm, "Beam me up!", 1.5);
    this.cam.targetX = tx;
    this.cam.targetY = ty - 30;
    this.selectedWeapon = "bazooka";
    this._updateWeaponUI();
    this._buildWeaponDrawer();
  }

  _toggleRope() {
    const worm = this.activeWorm;
    if (!worm) return;
    if (this.ropeState) {
      this.ropeState = null;
      this._updateWeaponUI();
      return;
    }
    const dirX = Math.cos(worm.aimAngle) * worm.facing;
    const dirY = Math.sin(worm.aimAngle);
    for (let d = 18; d < 360; d += 4) {
      const rx = worm.x + dirX * d;
      const ry = worm.y - 14 + dirY * d;
      if (this.terrain.isSolid(rx, ry)) {
        this._consumeAmmo("rope");
        this.sound.playRope();
        this.ropeState = { ax: rx, ay: ry, len: Math.max(36, d) };
        worm.grounded = false;
        this._updateWeaponUI();
        this._buildWeaponDrawer();
        return;
      }
    }
    this.showBanner("🪝 Aim Ninja Rope at terrain or a ceiling!");
  }

  _toggleJetpack() {
    if (this.jetpackActive) {
      this.jetpackActive = false;
      this._updateWeaponUI();
      return;
    }
    this._consumeAmmo("jetpack");
    this.jetpackActive = true;
    this.jetpackFuel = 100;
    this._updateWeaponUI();
    this._buildWeaponDrawer();
    this.showBanner("🎒 Jetpack ON! Use W/A/D or buttons to fly.");
  }

  _enterRetreat(seconds) {
    this.retreatTimer = seconds;
    this.phase = "retreat";
    this._updateWeaponUI();
    this._buildWeaponDrawer();
  }

  _detonateProjectile(p) {
    if (!p.alive) return;
    p.alive = false;

    this.explode(p.x, p.y, p.radius, p.maxDamage, p.knockback, p.kind === "holy" ? "HALLELUJAH!" : null);

    // Cluster Bomb / Banana Bomb splits!
    if (p.splits && p.splits > 0) {
      for (let i = 0; i < p.splits; i++) {
        const ang = -Math.PI * 0.15 - (Math.PI * 0.7) * (i / Math.max(1, p.splits - 1)) + (Math.random() - 0.5) * 0.18;
        const spd = 210 + Math.random() * 170;
        this.projectiles.push({
          kind: p.kind === "banana" ? "mini_banana" : "mini_cluster",
          weaponId: p.weaponId,
          x: p.x,
          y: p.y - 6,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 90,
          fuse: p.kind === "banana" ? 1.4 + Math.random() * 0.7 : 99,
          bounces: p.kind === "banana",
          restitution: 0.75,
          windAffected: false,
          radius: p.subRadius,
          maxDamage: p.subDamage,
          knockback: 310,
          splits: 0,
          alive: true,
        });
      }
    }
  }

  explode(cx, cy, radius, maxDamage, knockback, customLabel = null) {
    const removed = this.terrain.carveCrater(cx, cy, radius);
    if (removed > 0 || radius > 0) this.stats.craters++;
    this.sound.playExplosion(radius);
    this.shake = Math.min(24, this.shake + radius * 0.24);

    // Shockwave ring + comic burst text
    this.shockwaves.push({ x: cx, y: cy, r: 6, maxR: radius * 1.45, life: 0.38, maxLife: 0.38, golden: customLabel === "HALLELUJAH!" });
    const label = customLabel || (radius >= 75 ? "KABOOM!" : radius >= 45 ? "BOOM!" : "POW!");
    this.popups.push({ type: "boom", x: cx, y: cy - 16, text: label, color: customLabel ? "#fff0a6" : "#ffd166", life: 0.9, maxLife: 0.9 });

    // Rich fireball, smoke & themed terrain debris!
    const debrisPalette = this.terrain.theme.debrisColors;
    const count = Math.min(54, Math.max(18, Math.floor(radius * 0.65)));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * (radius * 5.2);
      const isDebris = i % 3 === 0;
      const isSmoke = i % 3 === 1;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 10,
        y: cy + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isDebris ? 110 : 40),
        size: isSmoke ? 8 + Math.random() * 14 : isDebris ? 3 + Math.random() * 4 : 3 + Math.random() * 6,
        color: isDebris
          ? debrisPalette[i % debrisPalette.length]
          : isSmoke
          ? "rgba(60, 56, 66, 0.72)"
          : i % 2 === 0
          ? "#ff9f1c"
          : "#fff3b0",
        gravity: isSmoke ? -40 : 420,
        life: isSmoke ? 0.8 + Math.random() * 0.6 : 0.45 + Math.random() * 0.55,
        maxLife: 1.2,
      });
    }

    // Damage & blast-launch worms in radius
    const blastReach = radius * 1.45 + 16;
    for (const w of this.worms) {
      if (!w.alive) continue;
      const dx = w.x - cx;
      const dy = (w.y - 12) - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < blastReach) {
        const falloff = Math.max(0.18, 1 - dist / blastReach);
        const dmg = Math.max(1, Math.round(maxDamage * falloff));
        const nx = dist > 1 ? dx / dist : 0;
        const ny = dist > 1 ? dy / dist : -1;
        const imp = knockback * falloff;
        this._damageWorm(w, dmg, nx * imp, ny * imp - 130 * falloff, dist < radius * 0.45 ? "DIRECT HIT!" : null);
      }
    }

    // Blast mines & oil drums!
    for (const m of this.mines) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - cx, m.y - cy);
      if (d < blastReach) {
        const f = Math.max(0.2, 1 - d / blastReach);
        m.vx += ((m.x - cx) / Math.max(1, d)) * 280 * f;
        m.vy -= 220 * f;
        if (d < radius * 0.9) {
          m.triggered = true;
          m.fuse = Math.min(m.fuse, 0.35);
        }
      }
    }
    this._checkDrumsInRadius(cx, cy, blastReach, maxDamage);
    this._renderTeamStrip();
  }

  _checkDrumsInRadius(cx, cy, reach, maxDmg) {
    for (const dr of this.drums) {
      if (!dr.alive) continue;
      const d = Math.hypot(dr.x - cx, dr.y - cy);
      if (d < reach) {
        dr.hp -= maxDmg * (1 - d / reach);
        if (dr.hp <= 0) {
          dr.alive = false;
          setTimeout(() => {
            if (this.phase !== "gameover") this.explode(dr.x, dr.y, 64, 52, 420, "CHAIN BLAST!");
          }, 90);
        }
      }
    }
  }

  _damageWorm(worm, dmg, kx, ky, bonusTag = null) {
    if (!worm.alive) return;
    worm.hp = Math.max(0, worm.hp - dmg);
    this.stats.totalDamage += dmg;
    worm.vx += kx;
    worm.vy += ky;
    worm.grounded = false;
    worm.hurtTimer = 0.65;
    this.popups.push({
      type: "dmg",
      x: worm.x,
      y: worm.y - 34,
      text: bonusTag ? `-${dmg}! ${bonusTag}` : `-${dmg}`,
      color: "#ff6b6b",
      life: 1.35,
      maxLife: 1.35,
    });
    if (worm.hp <= 0) {
      this._killWorm(worm, false);
    } else {
      this._say(worm, SPEECH_HURT[Math.floor(Math.random() * SPEECH_HURT.length)], 1.6);
    }
    this._renderTeamStrip();
  }

  _killWorm(worm, drowned = false) {
    if (!worm.alive) return;
    worm.alive = false;
    worm.hp = 0;
    if (drowned) {
      this.stats.splashed++;
      this.sound.playSplash();
      const splashText = this.terrain.theme.isLava ? "SIZZLE!" : "SPLASH!";
      this.popups.push({ type: "dmg", x: worm.x, y: this.terrain.waterY - 26, text: splashText, color: "#72efdd", life: 1.4, maxLife: 1.4 });
      this._spawnBurstParticles(worm.x, this.terrain.waterY, 22, this.terrain.theme.isLava ? "#ff9f1c" : "#a8e6ff");
    } else {
      this.gravestones.push({ x: worm.x, y: worm.y, name: worm.name, color: this.teams[worm.teamIndex].color });
      this.explode(worm.x, worm.y - 8, 28, 18, 180, "R.I.P.");
    }
    if (worm === this.activeWorm) {
      this.ropeState = null;
      this.jetpackActive = false;
      this.phase = "settling";
      this.settleTimer = 1.1;
    }
    this._renderTeamStrip();
  }

  _spawnBurstParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 210;
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 70,
        size: 3 + Math.random() * 4, color, gravity: 380, life: 0.4 + Math.random() * 0.4, maxLife: 0.8,
      });
    }
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;
    this._acc += dt;
    const FIXED = 1 / 60;
    while (this._acc >= FIXED) {
      this._step(FIXED);
      this._acc -= FIXED;
    }
    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _step(dt) {
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 38);

    // Update phase timers & controls
    if (this.phase === "aim" || this.phase === "charging" || this.phase === "retreat") {
      this._stepTurnControls(dt);
    }

    if (this.phase === "charging") {
      this.chargePower = Math.min(1, this.chargePower + dt * 0.88);
      $("powerBarFill").style.width = Math.round(this.chargePower * 100) + "%";
      if (this.chargePower >= 1) this._releaseFireInput();
    }

    // AI brain execution
    if (this.phase === "aim" && this.activeWorm && this.teams[this.activeTeamIdx]?.isAi) {
      this._stepAi(dt);
    }

    // Step entities
    this._stepWorms(dt);
    this._stepProjectiles(dt);
    this._stepPlanes(dt);
    this._stepMines(dt);
    this._stepCrates(dt);
    this._stepParticles(dt);

    // Transition from firing -> settling -> nextTurn
    if (this.phase === "firing") {
      if (this.projectiles.length === 0 && this.planes.length === 0) {
        this.phase = "settling";
        this.settleTimer = 1.0;
      }
    } else if (this.phase === "retreat") {
      this.retreatTimer -= dt;
      if (this.retreatTimer <= 0) {
        this.phase = "settling";
        this.settleTimer = 0.8;
      }
    } else if (this.phase === "settling") {
      const anyMoving =
        this.projectiles.length > 0 ||
        this.planes.length > 0 ||
        this.mines.some((m) => m.alive && m.triggered) ||
        this.worms.some((w) => w.alive && (!w.grounded || Math.hypot(w.vx, w.vy) > 18));
      if (!anyMoving) {
        this.settleTimer -= dt;
        if (this.settleTimer <= 0) this._nextTurn();
      }
    }

    // Update turn timer HUD
    const timerEl = $("turnTimer");
    const displaySec = this.phase === "retreat" ? Math.ceil(this.retreatTimer) : Math.ceil(this.turnTimer);
    timerEl.textContent = String(Math.max(0, displaySec));
    timerEl.classList.toggle("urgent", displaySec <= 5 && (this.phase === "aim" || this.phase === "retreat"));
    if (displaySec <= 5 && displaySec > 0 && displaySec !== this._lastTickSec && (this.phase === "aim" || this.phase === "retreat")) {
      this._lastTickSec = displaySec;
      this.sound.playTick();
    }

    // Smooth camera tracking
    this._stepCamera(dt);
  }

  _stepTurnControls(dt) {
    if (this.phase === "aim" || this.phase === "charging") {
      this.turnTimer -= dt;
      if (this.turnTimer <= 0) {
        this.turnTimer = 0;
        if (this.phase === "charging") this._releaseFireInput();
        else {
          this.phase = "settling";
          this.settleTimer = 0.5;
        }
        return;
      }
    }

    if (!this._isHumanControl() || this.phase === "charging") return;
    const w = this.activeWorm;
    const left = this.keys.ArrowLeft || this.keys.KeyA || this.touchHeld.left;
    const right = this.keys.ArrowRight || this.keys.KeyD || this.touchHeld.right;
    const up = this.keys.ArrowUp || this.keys.KeyW || this.touchHeld.up;
    const down = this.keys.ArrowDown || this.keys.KeyS || this.touchHeld.down;

    // Ninja Rope controls
    if (this.ropeState) {
      if (left) w.vx -= 260 * dt;
      if (right) w.vx += 260 * dt;
      if (up) this.ropeState.len = Math.max(28, this.ropeState.len - 140 * dt);
      if (down) this.ropeState.len = Math.min(360, this.ropeState.len + 140 * dt);
      return;
    }

    // Jetpack flight
    if (this.jetpackActive) {
      if (this.jetpackFuel > 0) {
        let thrusting = false;
        if (up) { w.vy -= 820 * dt; thrusting = true; }
        if (left) { w.vx -= 440 * dt; w.facing = -1; thrusting = true; }
        if (right) { w.vx += 440 * dt; w.facing = 1; thrusting = true; }
        if (thrusting) {
          this.jetpackFuel = Math.max(0, this.jetpackFuel - dt * 22);
          w.grounded = false;
          this.particles.push({
            x: w.x - w.facing * 5, y: w.y - 4,
            vx: (Math.random() - 0.5) * 40, vy: 90 + Math.random() * 60,
            size: 4 + Math.random() * 3, color: Math.random() > 0.4 ? "#ff9f1c" : "#fff0a6",
            gravity: -20, life: 0.22, maxLife: 0.22,
          });
        }
        w.vx = Math.max(-210, Math.min(210, w.vx));
        w.vy = Math.max(-240, Math.min(280, w.vy));
      } else {
        this.jetpackActive = false;
        this._updateWeaponUI();
      }
      return;
    }

    // Normal walking & aiming
    if (up) w.aimAngle = Math.max(-1.45, w.aimAngle - 1.55 * dt);
    if (down) w.aimAngle = Math.min(1.2, w.aimAngle + 1.55 * dt);

    if (w.grounded) {
      const moveDir = (right ? 1 : 0) - (left ? 1 : 0);
      if (moveDir !== 0) {
        w.facing = moveDir;
        this._walkWorm(w, moveDir * 95 * dt);
        w.walkPhase += dt * 12;
      }
    }
  }

  _walkWorm(w, dx) {
    const nx = w.x + dx;
    if (nx < 16 || nx > WORLD_W - 16) return;
    // Climb slopes up to 8px
    for (let stepUp = 0; stepUp <= 8; stepUp++) {
      if (!this.terrain.isSolid(nx, w.y - stepUp) && !this.terrain.isSolid(nx, w.y - stepUp - 12)) {
        w.x = nx;
        w.y = w.y - stepUp;
        // Snap gently down slopes up to 7px
        for (let stepDn = 1; stepDn <= 7; stepDn++) {
          if (this.terrain.isSolid(w.x, w.y + 1)) break;
          w.y += 1;
        }
        if (!this.terrain.isSolid(w.x, w.y + 2)) w.grounded = false;
        return;
      }
    }
  }

  _stepAi(dt) {
    const plan = this.aiPlan;
    const w = this.activeWorm;
    if (!plan || !w) return;

    if (this.aiStage === "thinking") {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        if (plan.action === "skip") {
          this.phase = "settling";
          this.settleTimer = 0.4;
          return;
        }
        this.selectedWeapon = plan.weaponId;
        this._updateWeaponUI();
        this.aiStage = plan.walkDuration > 0 ? "walking" : "aiming";
        this.aiTimer = plan.walkDuration || 0.55;
      }
    } else if (this.aiStage === "walking") {
      if (w.grounded && plan.walkDir) {
        w.facing = plan.walkDir;
        this._walkWorm(w, plan.walkDir * 90 * dt);
        w.walkPhase += dt * 11;
      }
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiStage = "aiming";
        this.aiTimer = 0.55;
      }
    } else if (this.aiStage === "aiming") {
      w.facing = plan.facing;
      w.aimAngle += (plan.aimAngle - w.aimAngle) * Math.min(1, dt * 8);
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiStage = "done";
        if (plan.weaponId === "airstrike") {
          this._executeAirstrike(plan.targetX, plan.targetY);
        } else {
          if (plan.weaponId === "homing") this.targetMarker = { x: plan.targetX, y: plan.targetY };
          this._fireWeapon(plan.power);
        }
      }
    }
  }

  _stepWorms(dt) {
    for (const w of this.worms) {
      if (!w.alive) continue;

      if (w.speechTimer > 0) {
        w.speechTimer -= dt;
        if (w.speechTimer <= 0) w.speech = null;
      }
      if (w.hurtTimer > 0) w.hurtTimer -= dt;
      w.blinkTimer -= dt;
      if (w.blinkTimer <= 0) {
        w.blinking = !w.blinking;
        w.blinkTimer = w.blinking ? 0.13 : 2.1 + Math.random() * 2.8;
      }

      // Check if ground vanished beneath worm (e.g. crater!)
      if (w.grounded && !this.terrain.isSolid(w.x, w.y + 2)) {
        w.grounded = false;
      }

      if (!w.grounded) {
        w.vy += GRAVITY * dt;
        if (w.vy > w.fallPeakVy) w.fallPeakVy = w.vy;

        // Ninja Rope pendulum constraint
        if (w === this.activeWorm && this.ropeState) {
          const dx = w.x - this.ropeState.ax;
          const dy = (w.y - 12) - this.ropeState.ay;
          const dist = Math.hypot(dx, dy);
          if (dist > this.ropeState.len && dist > 1) {
            const nx = dx / dist;
            const ny = dy / dist;
            w.x = this.ropeState.ax + nx * this.ropeState.len;
            w.y = this.ropeState.ay + ny * this.ropeState.len + 12;
            const radial = w.vx * nx + w.vy * ny;
            if (radial > 0) {
              w.vx -= radial * nx;
              w.vy -= radial * ny;
            }
          }
        }

        // Sub-step movement for clean pixel collision
        const steps = Math.max(1, Math.ceil(Math.hypot(w.vx, w.vy) * dt / 4));
        const sdt = dt / steps;
        for (let s = 0; s < steps; s++) {
          const nx = w.x + w.vx * sdt;
          if (!this.terrain.isSolid(nx, w.y - 8)) {
            w.x = nx;
          } else {
            w.vx *= -0.35;
          }

          const ny = w.y + w.vy * sdt;
          if (w.vy >= 0 && this.terrain.isSolid(w.x, ny)) {
            // Landed!
            if (w.fallPeakVy > 345) {
              const fallDmg = Math.min(35, Math.round((w.fallPeakVy - 320) * 0.09));
              if (fallDmg > 0) this._damageWorm(w, fallDmg, 0, 0, "THUD!");
            }
            w.vy = 0;
            w.vx *= 0.2;
            w.grounded = true;
            w.fallPeakVy = 0;
            break;
          } else if (w.vy < 0 && this.terrain.isSolid(w.x, ny - 18)) {
            w.vy *= -0.3;
          } else {
            w.y = ny;
          }
        }
      } else {
        w.vx *= 0.7;
        w.fallPeakVy = 0;
      }

      // Water drowning check
      if (w.y >= this.terrain.waterY + 6 || w.x < -60 || w.x > WORLD_W + 60) {
        this._killWorm(w, true);
      }

      // Crate pickup check
      for (const c of this.crates) {
        if (!c.alive) continue;
        if (Math.hypot(c.x - w.x, c.y - (w.y - 10)) < 24) {
          c.alive = false;
          this.sound.playCrate();
          if (c.kind === "health") {
            w.hp = Math.min(w.maxHp + 50, w.hp + 30);
            this.popups.push({ type: "dmg", x: w.x, y: w.y - 36, text: "+30 HP!", color: "#38d97c", life: 1.4, maxLife: 1.4 });
          } else if (c.loot) {
            const team = this.teams[w.teamIndex];
            if (team.ammo[c.loot.id] !== Infinity) team.ammo[c.loot.id] += c.loot.qty;
            this.popups.push({ type: "dmg", x: w.x, y: w.y - 36, text: `+${c.loot.label}!`, color: "#ffd166", life: 1.6, maxLife: 1.6 });
          }
          this._renderTeamStrip();
          this._buildWeaponDrawer();
        }
      }
    }
  }

  _stepProjectiles(dt) {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.age = (p.age || 0) + dt;

      // Special: Sheep trotting & hopping!
      if (p.kind === "sheep") {
        p.fuse -= dt;
        p.vy += GRAVITY * dt;
        p.hopTimer -= dt;
        const nx = p.x + p.facing * 135 * dt;
        let stepped = false;
        for (let up = 0; up <= 12; up++) {
          if (!this.terrain.isSolid(nx, p.y - up)) {
            p.x = nx;
            p.y = p.y - up;
            stepped = true;
            break;
          }
        }
        if (!stepped) {
          p.facing *= -1;
          this.sound.playSheep();
        }
        const ny = p.y + p.vy * dt;
        if (this.terrain.isSolid(p.x, ny + 4)) {
          p.vy = 0;
          if (p.hopTimer <= 0) {
            p.vy = -195;
            p.hopTimer = 0.42 + Math.random() * 0.2;
          }
        } else {
          p.y = ny;
        }
        if (p.y >= this.terrain.waterY + 6) {
          p.alive = false;
          this.sound.playSplash();
          if (this.activeSheep === p) this.activeSheep = null;
        } else if (p.fuse <= 0) {
          this._detonateProjectile(p);
          if (this.activeSheep === p) this.activeSheep = null;
        }
        continue;
      }

      // Homing Missile steering after 0.3s launch!
      if (p.kind === "homing" && p.target && p.age > 0.28) {
        const dx = p.target.x - p.x;
        const dy = p.target.y - p.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const desiredVx = (dx / d) * 580;
        const desiredVy = (dy / d) * 580;
        p.vx += (desiredVx - p.vx) * Math.min(1, dt * 6.5);
        p.vy += (desiredVy - p.vy) * Math.min(1, dt * 6.5);
      } else {
        if (p.windAffected) p.vx += this.wind * 2.15 * dt;
        p.vy += GRAVITY * dt;
      }

      // Fuse countdown
      if (p.fuse < 90) {
        p.fuse -= dt;
        if (p.kind === "holy" && !p.sangHallelujah && p.fuse <= 1.25) {
          p.sangHallelujah = true;
          this.sound.playHallelujah();
          this.showBanner("✨ HALLELUJAH! ✨", false, 1400);
        }
        if (p.fuse <= 0) {
          this._detonateProjectile(p);
          continue;
        }
      }

      // Rocket smoke trail
      if (p.kind === "bazooka" || p.kind === "homing" || p.kind === "airbomb") {
        this.particles.push({
          x: p.x, y: p.y, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20,
          size: 4 + Math.random() * 4, color: "rgba(235, 240, 248, 0.55)", gravity: -20, life: 0.32, maxLife: 0.32,
        });
      }

      // Sub-step collision
      const steps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) * dt / 4));
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        const nx = p.x + p.vx * sdt;
        const ny = p.y + p.vy * sdt;

        // Direct worm hit for non-bouncing rockets/bomblets
        if (!p.bounces && p.age > 0.08) {
          const hitW = this.worms.find((w) => w.alive && Math.hypot(w.x - nx, (w.y - 12) - ny) < 13);
          if (hitW) {
            p.x = nx; p.y = ny;
            this._detonateProjectile(p);
            break;
          }
        }

        if (this.terrain.isSolid(nx, ny)) {
          if (p.bounces) {
            const norm = this.terrain.getSurfaceNormal(nx, ny);
            const dot = p.vx * norm.x + p.vy * norm.y;
            p.vx = (p.vx - 2 * dot * norm.x) * p.restitution;
            p.vy = (p.vy - 2 * dot * norm.y) * p.restitution;
            p.x += norm.x * 2;
            p.y += norm.y * 2;
            if (Math.hypot(p.vx, p.vy) > 55) this.sound.playGrenadeBounce();
            break;
          } else {
            p.x = nx; p.y = ny;
            this._detonateProjectile(p);
            break;
          }
        } else {
          p.x = nx; p.y = ny;
        }
      }

      if (p.alive && (p.y >= this.terrain.waterY + 8 || p.x < -120 || p.x > WORLD_W + 120)) {
        p.alive = false;
        if (p.y >= this.terrain.waterY + 8) {
          this.sound.playSplash();
          this._spawnBurstParticles(p.x, this.terrain.waterY, 12, "#a8e6ff");
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  _stepPlanes(dt) {
    for (const pl of this.planes) {
      if (!pl.alive) continue;
      pl.x += pl.dir * pl.speed * dt;
      if (pl.bombsLeft > 0) {
        const crossed = pl.dir > 0 ? pl.x >= pl.nextDropX : pl.x <= pl.nextDropX;
        if (crossed) {
          pl.bombsLeft--;
          pl.nextDropX += pl.dir * 52;
          const wDef = WEAPON_MAP.airstrike;
          this.projectiles.push({
            kind: "airbomb",
            weaponId: "airstrike",
            x: pl.x,
            y: pl.y + 14,
            vx: pl.dir * 125,
            vy: 60,
            fuse: 99,
            bounces: false,
            windAffected: true,
            radius: wDef.radius,
            maxDamage: wDef.maxDamage,
            knockback: wDef.knockback,
            alive: true,
          });
        }
      }
      if (pl.x < -240 || pl.x > WORLD_W + 240) pl.alive = false;
    }
    this.planes = this.planes.filter((pl) => pl.alive);
  }

  _stepMines(dt) {
    for (const m of this.mines) {
      if (!m.alive) continue;
      if (!this.terrain.isSolid(m.x, m.y + 5)) {
        m.vy += GRAVITY * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      } else {
        m.vy = 0;
        m.vx *= 0.8;
      }
      if (m.y >= this.terrain.waterY + 6) { m.alive = false; continue; }

      if (!m.triggered) {
        for (const w of this.worms) {
          if (w.alive && Math.hypot(w.x - m.x, w.y - m.y) < 44) {
            m.triggered = true;
            this.sound.playMineBeep(false);
            break;
          }
        }
      } else {
        m.fuse -= dt;
        m.beepTimer -= dt;
        if (m.beepTimer <= 0) {
          m.beepTimer = m.fuse < 1 ? 0.16 : 0.35;
          this.sound.playMineBeep(m.fuse < 1);
        }
        if (m.fuse <= 0) {
          m.alive = false;
          this.explode(m.x, m.y, 46, 42, 360, "MINE!");
        }
      }
    }
    this.mines = this.mines.filter((m) => m.alive);
  }

  _stepCrates(dt) {
    for (const c of this.crates) {
      if (!c.alive) continue;
      if (!c.grounded) {
        c.vx = this.wind * 1.1;
        c.x = Math.max(40, Math.min(WORLD_W - 40, c.x + c.vx * dt));
        c.y += c.vy * dt;
        if (this.terrain.isSolid(c.x, c.y + 10)) {
          c.grounded = true;
          c.vy = 0;
        }
      } else if (!this.terrain.isSolid(c.x, c.y + 12)) {
        c.grounded = false;
        c.vy = 120;
      }
      if (c.y >= this.terrain.waterY + 6) c.alive = false;
    }
    this.crates = this.crates.filter((c) => c.alive);
  }

  _stepParticles(dt) {
    for (const pt of this.particles) {
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    for (const sw of this.shockwaves) {
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.r = 8 + (sw.maxR - 8) * Math.pow(t, 0.55);
    }
    this.shockwaves = this.shockwaves.filter((sw) => sw.life > 0);

    for (const pop of this.popups) {
      pop.life -= dt;
      if (pop.type !== "tracer") pop.y -= 26 * dt;
    }
    this.popups = this.popups.filter((pop) => pop.life > 0);
  }

  _stepCamera(dt) {
    if (this.time > this.cam.manualUntil && this.phase !== "setup") {
      if (this.projectiles.length > 0) {
        const p = this.projectiles[0];
        this.cam.targetX = p.x;
        this.cam.targetY = p.y;
      } else if (this.planes.length > 0) {
        this.cam.targetX = this.planes[0].x;
        this.cam.targetY = 240;
      } else if (this.activeWorm && this.activeWorm.alive) {
        this.cam.targetX = this.activeWorm.x + this.activeWorm.facing * 45;
        this.cam.targetY = this.activeWorm.y - 45;
      }
    }
    const lerp = Math.min(1, dt * 6.5);
    this.cam.x += (this.cam.targetX - this.cam.x) * lerp;
    this.cam.y += (this.cam.targetY - this.cam.y) * lerp;
    this._clampCamera();
  }

  _clampCamera() {
    const halfW = this.viewW / (2 * this.cam.zoom);
    const halfH = this.viewH / (2 * this.cam.zoom);
    this.cam.x = Math.max(Math.min(WORLD_W / 2, halfW - 120), Math.min(Math.max(WORLD_W / 2, WORLD_W - halfW + 120), this.cam.x));
    this.cam.y = Math.max(Math.min(WORLD_H / 2, halfH - 80), Math.min(Math.max(WORLD_H / 2, WORLD_H - halfH + 60), this.cam.y));
  }

  _render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Parallax Sky, Sun/Aurora, Clouds & Far Hills
    ctx.save();
    ctx.scale(1 / this.dpr, 1 / this.dpr);
    this.terrain.renderBackdrop(ctx, this.cam, this.time, this.wind);
    ctx.restore();

    // 2. World Camera Transform + Screen Shake
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    ctx.translate(this.viewW / 2 + sx, this.viewH / 2 + sy);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    // Back water layer
    this.terrain.renderWater(ctx, this.time, true);

    // 3. Destructible Painterly Terrain Canvas
    ctx.drawImage(this.terrain.canvas, 0, 0);

    // 4. Gravestones, Drums, Mines, Crates
    this._renderGravestones(ctx);
    this._renderDrums(ctx);
    this._renderMines(ctx);
    this._renderCrates(ctx);

    // 5. Ninja Rope line
    if (this.ropeState && this.activeWorm && this.activeWorm.alive) {
      ctx.strokeStyle = "#e8d5b5";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(this.ropeState.ax, this.ropeState.ay);
      ctx.lineTo(this.activeWorm.x, this.activeWorm.y - 12);
      ctx.stroke();
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(this.ropeState.ax, this.ropeState.ay, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Expressive Worms + Aim Crosshair
    for (const w of this.worms) {
      if (w.alive) this._renderWorm(ctx, w);
    }
    if (this.activeWorm && this.activeWorm.alive && (this.phase === "aim" || this.phase === "charging")) {
      this._renderAimReticle(ctx, this.activeWorm);
    }

    // Target click reticle (Homing / Airstrike)
    if (this.targetMarker) {
      const pulse = 14 + Math.sin(this.time * 10) * 3;
      ctx.strokeStyle = "#ff4757";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.targetMarker.x, this.targetMarker.y, pulse, 0, Math.PI * 2);
      ctx.moveTo(this.targetMarker.x - pulse - 5, this.targetMarker.y);
      ctx.lineTo(this.targetMarker.x + pulse + 5, this.targetMarker.y);
      ctx.moveTo(this.targetMarker.x, this.targetMarker.y - pulse - 5);
      ctx.lineTo(this.targetMarker.x, this.targetMarker.y + pulse + 5);
      ctx.stroke();
    }

    // 7. Projectiles, Planes, Shockwaves, Particles
    this._renderProjectiles(ctx);
    this._renderPlanes(ctx);
    this._renderShockwaves(ctx);
    this._renderParticles(ctx);

    // 8. Front Water Layer
    this.terrain.renderWater(ctx, this.time, false);

    // 9. Popups & Damage numbers
    this._renderPopups(ctx);

    ctx.restore();
  }

  _renderWorm(ctx, w) {
    const team = this.teams[w.teamIndex];
    const isActive = w === this.activeWorm && (this.phase === "aim" || this.phase === "charging" || this.phase === "retreat");
    const breath = Math.sin(this.time * 4.5 + w.x * 0.05) * 0.7;
    const wiggle = Math.sin(w.walkPhase) * 2.2;
    const panic = !w.grounded || this.mines.some((m) => m.alive && m.triggered && Math.hypot(m.x - w.x, m.y - w.y) < 75);

    ctx.save();
    ctx.translate(w.x, w.y);

    // Active worm golden arrow bobbing above
    if (isActive) {
      const bob = Math.sin(this.time * 7) * 4;
      ctx.fillStyle = "#ffe066";
      ctx.strokeStyle = "#1a1f2e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -56 + bob);
      ctx.lineTo(-7, -67 + bob);
      ctx.lineTo(7, -67 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Soft ground shadow
    if (w.grounded) {
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(w.facing, 1);

    // Plump segmented pink worm body
    const bodyGrad = ctx.createRadialGradient(-2, -14, 2, 0, -11, 15);
    bodyGrad.addColorStop(0, "#ffc2d4");
    bodyGrad.addColorStop(0.65, "#f78fb3");
    bodyGrad.addColorStop(1, "#c45b82");
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "#5a2338";
    ctx.lineWidth = 1.8;

    // Tail segment
    ctx.beginPath();
    ctx.ellipse(-7, -4 + wiggle * 0.3, 6.5, 4.8, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lower torso
    ctx.beginPath();
    ctx.ellipse(0, -7, 7.2, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.ellipse(2, -16 - breath * 0.5, 7.8, 7.4 + breath * 0.3, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Team-colored Bandana + fluttering tails!
    ctx.fillStyle = team.color;
    ctx.fillRect(-5.5, -21.5 - breath * 0.5, 14.5, 4.2);
    ctx.strokeStyle = "#1b1f2a";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-5.5, -21.5 - breath * 0.5, 14.5, 4.2);
    const flutter = Math.sin(this.time * 9 + this.wind * 0.1) * 2.5;
    ctx.beginPath();
    ctx.moveTo(-5.5, -20 - breath * 0.5);
    ctx.lineTo(-12, -18 + flutter);
    ctx.lineTo(-11, -15 + flutter);
    ctx.lineTo(-5.5, -18 - breath * 0.5);
    ctx.fill();

    // Expressive Cartoon Eyes!
    const eyeY = -16.5 - breath * 0.5;
    if (!w.blinking) {
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#221622";
      ctx.lineWidth = 1.1;
      const er = panic ? 3.5 : 2.9;
      ctx.beginPath();
      ctx.arc(3.5, eyeY, er, 0, Math.PI * 2);
      ctx.arc(8.0, eyeY, er - 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupils track aim direction!
      const px = Math.cos(w.aimAngle) * 1.1;
      const py = Math.sin(w.aimAngle) * 1.1;
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(3.8 + px, eyeY + py, panic ? 1.1 : 1.4, 0, Math.PI * 2);
      ctx.arc(8.2 + px, eyeY + py, panic ? 1.1 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = "#3a1a28";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(1.5, eyeY); ctx.lineTo(5.5, eyeY);
      ctx.moveTo(6.2, eyeY); ctx.lineTo(9.8, eyeY);
      ctx.stroke();
    }

    // Held weapon sprite when active
    if (isActive) {
      ctx.save();
      ctx.translate(4, -11);
      ctx.rotate(w.aimAngle);
      if (this.selectedWeapon === "bazooka" || this.selectedWeapon === "homing") {
        ctx.fillStyle = this.selectedWeapon === "homing" ? "#2d6a4f" : "#4b5c3d";
        ctx.strokeStyle = "#1a2016";
        ctx.lineWidth = 1.4;
        ctx.fillRect(-7, -3.5, 22, 7);
        ctx.strokeRect(-7, -3.5, 22, 7);
        ctx.fillStyle = "#e63946";
        ctx.fillRect(12, -4, 4, 8);
      } else if (this.selectedWeapon === "shotgun") {
        ctx.fillStyle = "#6b4423";
        ctx.fillRect(-5, -2, 8, 4.5);
        ctx.fillStyle = "#4a5568";
        ctx.fillRect(3, -2.5, 16, 3.5);
      } else if (this.selectedWeapon === "bat") {
        ctx.fillStyle = "#d4a373";
        ctx.strokeStyle = "#6c4a26";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(0, -3, 18, 5, 2);
        ctx.fill();
        ctx.stroke();
      } else if (this.selectedWeapon === "holy") {
        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(8, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(7, -9, 2.2, 6);
        ctx.fillRect(5, -7.5, 6, 2);
      } else if (this.selectedWeapon === "grenade" || this.selectedWeapon === "cluster" || this.selectedWeapon === "banana") {
        ctx.fillStyle = this.selectedWeapon === "banana" ? "#ffe14d" : this.selectedWeapon === "cluster" ? "#ff6b6b" : "#386641";
        ctx.beginPath();
        ctx.arc(9, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    // Floating Name & HP badge (always upright)
    ctx.save();
    ctx.translate(w.x, w.y - 34);
    ctx.font = "800 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    const label = `${w.name} ${Math.ceil(w.hp)}`;
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = "rgba(10, 16, 30, 0.82)";
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, -13, tw, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = team.light;
    ctx.fillText(label, 0, -1.5);

    // Speech bubble!
    if (w.speech) {
      ctx.font = "800 11px system-ui, sans-serif";
      const sw = ctx.measureText(w.speech).width + 14;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#1b2438";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-sw / 2, -37, sw, 19, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#111827";
      ctx.fillText(w.speech, 0, -24);
    }
    ctx.restore();
  }

  _renderAimReticle(ctx, w) {
    const dirX = Math.cos(w.aimAngle) * w.facing;
    const dirY = Math.sin(w.aimAngle);
    const rx = w.x + dirX * 56;
    const ry = w.y - 13 + dirY * 56;

    // Crosshair
    ctx.save();
    ctx.strokeStyle = "#ffe066";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.moveTo(rx - 11, ry); ctx.lineTo(rx - 4, ry);
    ctx.moveTo(rx + 4, ry); ctx.lineTo(rx + 11, ry);
    ctx.moveTo(rx, ry - 11); ctx.lineTo(rx, ry - 4);
    ctx.moveTo(rx, ry + 4); ctx.lineTo(rx, ry + 11);
    ctx.stroke();

    // Charge power arc & dots right next to worm!
    if (this.phase === "charging") {
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const frac = i / steps;
        if (frac > this.chargePower) break;
        const px = w.x + dirX * (16 + i * 5.2);
        const py = w.y - 13 + dirY * (16 + i * 5.2);
        ctx.fillStyle = frac < 0.4 ? "#38d97c" : frac < 0.75 ? "#ffd166" : "#ff4757";
        ctx.beginPath();
        ctx.arc(px, py, 2.5 + frac * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _renderProjectiles(ctx) {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === "sheep") {
        ctx.scale(p.facing, 1);
        // Adorable woolly sheep!
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#333";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(-4, -8, 6.5, 0, Math.PI * 2);
        ctx.arc(2, -9, 7, 0, Math.PI * 2);
        ctx.arc(6, -6, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Black head & legs
        ctx.fillStyle = "#1f2937";
        ctx.beginPath();
        ctx.ellipse(10, -8, 4.5, 3.8, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-6, -3, 2.5, 6);
        ctx.fillRect(3, -3, 2.5, 6);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(11.5, -9, 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "dynamite") {
        ctx.fillStyle = "#e63946";
        ctx.fillRect(-5, -10, 3.5, 11);
        ctx.fillRect(-1.5, -10, 3.5, 11);
        ctx.fillRect(2, -10, 3.5, 11);
        ctx.fillStyle = "#222";
        ctx.fillRect(-5.5, -6, 11, 2.5);
        // Sparkling fuse
        ctx.fillStyle = Math.random() > 0.5 ? "#fff0a6" : "#ff7b29";
        ctx.beginPath();
        ctx.arc(0, -13, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "holy") {
        if (p.sangHallelujah) {
          const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 36);
          halo.addColorStop(0, "rgba(255, 244, 170, 0.9)");
          halo.addColorStop(1, "rgba(255, 215, 64, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, 36, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#ffd166";
        ctx.strokeStyle = "#8a5a00";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(-1.6, -13, 3.2, 8);
        ctx.fillRect(-4.5, -10.5, 9, 2.6);
      } else if (p.kind === "banana" || p.kind === "mini_banana") {
        ctx.rotate(this.time * 12);
        ctx.strokeStyle = "#ffe14d";
        ctx.lineWidth = p.kind === "banana" ? 5 : 3.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, p.kind === "banana" ? 7 : 5, 0.3, Math.PI - 0.3);
        ctx.stroke();
      } else if (p.kind === "bazooka" || p.kind === "homing" || p.kind === "airbomb") {
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.kind === "homing" ? "#38d97c" : "#e5e7eb";
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e63946";
        ctx.beginPath();
        ctx.arc(6, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Grenade / Cluster
        ctx.fillStyle = p.kind === "cluster" || p.kind === "mini_cluster" ? "#ff6b6b" : "#386641";
        ctx.strokeStyle = "#142615";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.kind === "mini_cluster" ? 4.5 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Fuse countdown badge
      if (p.fuse < 10 && p.kind !== "sheep") {
        ctx.fillStyle = "#fff";
        ctx.font = "900 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 3;
        const txt = String(Math.ceil(p.fuse));
        ctx.strokeText(txt, 0, -14);
        ctx.fillText(txt, 0, -14);
      }
      ctx.restore();
    }
  }

  _renderPlanes(ctx) {
    for (const pl of this.planes) {
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.scale(pl.dir, 1);
      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(-26, -8);
      ctx.lineTo(-32, -16);
      ctx.lineTo(-22, 4);
      ctx.lineTo(18, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.ellipse(10, -3, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderMines(ctx) {
    for (const m of this.mines) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.fillStyle = "#374151";
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, Math.PI, 0);
      ctx.lineTo(7, 3);
      ctx.lineTo(-7, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const blink = m.triggered ? Math.sin(this.time * 26) > 0 : Math.sin(this.time * 4) > 0.6;
      ctx.fillStyle = blink ? "#ff4757" : "#7f1d1d";
      ctx.beginPath();
      ctx.arc(0, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderDrums(ctx) {
    for (const d of this.drums) {
      if (!d.alive) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = "#450a0a";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-8, -11, 16, 22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(-8, -3, 16, 6);
      ctx.fillStyle = "#111";
      ctx.font = "900 8px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OIL", 0, 2.5);
      ctx.restore();
    }
  }

  _renderCrates(ctx) {
    for (const c of this.crates) {
      ctx.save();
      ctx.translate(c.x, c.y);
      if (!c.grounded) {
        // Parachute canopy
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-14, -28); ctx.lineTo(-7, -9);
        ctx.moveTo(14, -28); ctx.lineTo(7, -9);
        ctx.moveTo(0, -30); ctx.lineTo(0, -9);
        ctx.stroke();
        ctx.fillStyle = c.kind === "health" ? "#ffffff" : "#ff9f1c";
        ctx.strokeStyle = "#1f2937";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -26, 15, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = c.kind === "health" ? "#f8fafc" : "#b45309";
      ctx.strokeStyle = "#1f2937";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-10, -10, 20, 20, 3);
      ctx.fill();
      ctx.stroke();
      if (c.kind === "health") {
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(-2.5, -6.5, 5, 13);
        ctx.fillRect(-6.5, -2.5, 13, 5);
      } else {
        ctx.fillStyle = "#fde047";
        ctx.font = "900 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("?", 0, 5);
      }
      ctx.restore();
    }
  }

  _renderGravestones(ctx) {
    for (const g of this.gravestones) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -14, 8, Math.PI, 0);
      ctx.lineTo(8, 0);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1e293b";
      ctx.font = "900 7px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("RIP", 0, -6);
      ctx.restore();
    }
  }

  _renderShockwaves(ctx) {
    for (const sw of this.shockwaves) {
      const a = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.strokeStyle = sw.golden ? `rgba(255, 240, 140, ${a})` : `rgba(255, 196, 92, ${a})`;
      ctx.lineWidth = 4 + a * 6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _renderParticles(ctx) {
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderPopups(ctx) {
    for (const pop of this.popups) {
      const a = Math.max(0, pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (pop.type === "tracer") {
        ctx.strokeStyle = "#fff3b0";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pop.x1, pop.y1);
        ctx.lineTo(pop.x2, pop.y2);
        ctx.stroke();
      } else {
        ctx.font = pop.type === "boom" ? "900 22px system-ui, sans-serif" : "900 15px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#0b1120";
        ctx.lineWidth = 4;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.restore();
    }
  }
}

const game = new WormageddonGame();

// Deterministic QA hook for automated Playwright verification
window.__WORMAGEDDON_QA__ = {
  version: GAME_VERSION,
  getState: () => ({
    phase: game.phase,
    turnNumber: game.turnNumber,
    theme: game.terrain.theme.id,
    wind: game.wind,
    waterY: game.terrain.waterY,
    solidPixels: game.terrain.solidPixelCount,
    selectedWeapon: game.selectedWeapon,
    activeWorm: game.activeWorm ? { name: game.activeWorm.name, teamIndex: game.activeWorm.teamIndex, x: Math.round(game.activeWorm.x), y: Math.round(game.activeWorm.y), hp: game.activeWorm.hp } : null,
    aliveWorms: game.worms.filter((w) => w.alive).length,
    projectiles: game.projectiles.length,
    craters: game.stats.craters,
    totalDamage: game.stats.totalDamage,
    feedbackLoaded: !!window.BoringHubFeedback,
  }),
  startMatch: (opts = {}) => {
    Object.assign(game.config, opts);
    $("setupOverlay").classList.add("hidden");
    $("victoryOverlay").classList.add("hidden");
    game.startMatch({ keepSetupOpen: false });
  },
  selectWeapon: (id) => game.selectWeapon(id),
  openWeapons: (open) => game.toggleWeaponDrawer(open),
  setAim: (angleRad, facing) => {
    if (!game.activeWorm) return;
    if (typeof facing === "number") game.activeWorm.facing = facing;
    game.activeWorm.aimAngle = angleRad;
  },
  fire: (power = 0.65) => game._fireWeapon(power),
  triggerExplosion: (x, y, r = 55) => game.explode(x, y, r, 45, 360),
  forceNextTurn: () => game._nextTurn(),
  getSolidPixels: () => game.terrain.solidPixelCount,
  getLayoutMetrics: () => {
    const overflowX = document.documentElement.scrollWidth - window.innerWidth;
    const buttons = Array.from(document.querySelectorAll("button, a.hud-btn")).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    });
    const smallBtns = buttons
      .map((el) => ({ id: el.id || el.textContent.trim().slice(0, 20), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }))
      .filter((b) => b.w < 44 || b.h < 44);
    return { overflowX, visibleButtons: buttons.length, smallBtns };
  },
};
