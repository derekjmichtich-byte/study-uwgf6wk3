// Voxel Drive Chaos v2.2.0 — Online Drag Race mode
import * as THREE from "./vendor/three.module.min.js";
import { TRUCKS } from "./levels.js";
import { VoxelPhysics } from "./physics.js";
import { DRAG_TRACKS, getTrack, surfaceY, respawnAt, checkpointFor, autopilot, cpuProfile, dragSpec, makeCpu } from "./drag-tracks.js";

const MP_BASE = "https://voxel-drag-mp.boring-hub.workers.dev";
const LANE = 7.0;            // distance between lane centers
const RIVAL_Z = -LANE;
const MID_Z = -LANE / 2;
const TREE = { pre: -3400, stage: -2600, a1: -1500, a2: -1000, a3: -500 };
const PENALTY = 1.6;         // seconds before wreck respawn
const FOUL_HOLD = 1000;      // ms hold after a red light
const $ = (id) => document.getElementById(id);
const truckById = (id) => TRUCKS.find((t) => t.id === id) || TRUCKS[0];
const fmt = (s, d = 3) => (s == null ? "—" : s.toFixed(d) + "s");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const localNow = () => performance.timeOrigin + performance.now();

export class DragRace {
  constructor(game, buildTruck) {
    this.g = game;
    this.buildTruck = buildTruck;
    this.active = false;
    this.mode = null; // cpu | online
    this.phase = "idle";
    this.diff = "medium";
    this.trackId = "quarter";
    this.ws = null;
    this.room = null;
    this.selfId = null;
    this.offset = 0;
    this.pings = [];
    this.snaps = [];
    this.rival = { x: 4, y: 1.6, a: 0, vx: 0, vy: 0, k: 0, c: 0, b: 0, w: 0.3, ss: [] };
    this.cpuWins = [0, 0];
    this.stats = {};
    this._bind();
    this._buildTreeHud();
  }

  now() { return this.mode === "online" ? localNow() + this.offset : localNow() + (this.cpuPauseShift || 0); }

  // ---------------- UI ----------------
  _bind() {
    $("btnDragRace").addEventListener("click", () => { this.g.audio.unlock(); this.openLobby(); });
    $("drBack").addEventListener("click", () => { this._disconnect(); $("dragOverlay").classList.add("hidden"); });
    let nm = "";
    try { nm = localStorage.getItem("voxelDrag_name") || ""; } catch (_) {}
    $("drName").value = nm || "Racer" + Math.floor(10 + Math.random() * 90);
    $("drName").addEventListener("change", () => { try { localStorage.setItem("voxelDrag_name", this._name()); } catch (_) {} });
    $("drQuick").addEventListener("click", () => this.quickMatch());
    $("drCreate").addEventListener("click", () => this.createRoom());
    $("drJoin").addEventListener("click", () => this.joinRoom($("drCode").value));
    $("drCode").addEventListener("keydown", (e) => { if (e.key === "Enter") this.joinRoom($("drCode").value); });
    $("drCpu").addEventListener("click", () => this.startCpu());
    $("drDiff").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
      this.diff = b.dataset.d;
      $("drDiff").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    }));
    $("dsTruck").innerHTML = TRUCKS.map((t) => '<option value="' + t.id + '">' + esc(t.name) + "</option>").join("");
    $("dsTrack").innerHTML = DRAG_TRACKS.map((t) => '<option value="' + t.id + '">' + esc(t.name) + "</option>").join("");
    $("dsTruck").addEventListener("change", (e) => { this._setMyTruck(e.target.value); this._send({ type: "truck", truck: e.target.value }); e.target.blur(); });
    $("dsTrack").addEventListener("change", (e) => { this._send({ type: "track", track: e.target.value }); e.target.blur(); });
    $("dsReady").addEventListener("click", () => { const me = this._me(); if (me) this._send({ type: "ready", ready: !me.ready }); $("dsReady").blur(); });
    $("dsCopy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(this.room?.code || ""); $("dsCopy").textContent = "✅ Copied"; } catch (_) {}
      setTimeout(() => ($("dsCopy").textContent = "📋 Copy Code"), 1400);
    });
    $("dsLeave").addEventListener("click", () => this.exit());
    $("dresRematch").addEventListener("click", () => this.rematch());
    $("dresMenu").addEventListener("click", () => this.exit());
    $("dresShare").addEventListener("click", () => this._share());
    window.addEventListener("pagehide", () => this._disconnect());
  }

  _buildTreeHud() {
    const rows = [["st sm", "pre"], ["st sm", "stage"], ["am", "a1"], ["am", "a2"], ["am", "a3"], ["gr", "gr"], ["rd", "rd"]];
    $("dragTree").innerHTML = rows.map(([c, k]) => '<i class="lt ' + c + '" data-k="' + k + '" data-s="op"></i><i class="lt ' + c + '" data-k="' + k + '" data-s="me"></i>').join("");
    this.treeLeds = [...$("dragTree").children];
  }

  _name() { return ($("drName").value || "Racer").replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 14) || "Racer"; }
  _status(t) { $("drStatus").textContent = t || ""; }
  _setMyTruck(id) {
    this.g.currentTruckId = id;
    this.g.save.truckId = id;
    this.g._persistSave();
    this.g._rebuildShowroomVehicle();
  }

  openLobby() {
    $("dragOverlay").classList.remove("hidden");
    this._status("");
    this._renderLobby();
  }
  _renderLobby() {
    $("drTrucks").innerHTML = TRUCKS.map((t) => {
      const hex = "#" + (t.cabColor >>> 0).toString(16).padStart(6, "0");
      return '<button type="button" class="dr-pick' + (t.id === this.g.currentTruckId ? " on" : "") + '" data-t="' + t.id + '"><span><i class="sw" style="background:' + hex + '"></i>' + esc(t.name) + "</span><small>SPD " + t.stats.speed + " · BST " + t.stats.boost + " · ARM " + t.stats.armor + "</small></button>";
    }).join("");
    $("drTracks").innerHTML = DRAG_TRACKS.map((t) => '<button type="button" class="dr-pick' + (t.id === this.trackId ? " on" : "") + '" data-t="' + t.id + '"><span>' + esc(t.name) + "</span><small>" + esc(t.tag) + " · " + Math.round(t.finishX - t.startX) + "m</small></button>").join("");
    $("drTrucks").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { this._setMyTruck(b.dataset.t); this._renderLobby(); }));
    $("drTracks").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { this.trackId = b.dataset.t; this._renderLobby(); }));
  }

  // ---------------- Networking ----------------
  async _api(path, body) {
    const res = await fetch(MP_BASE + path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.json();
  }
  async quickMatch() {
    this.g.audio.unlock();
    this._status("Searching for an opponent…");
    try {
      const r = await this._api("/api/quick", {});
      if (!r.ok) throw new Error(r.error);
      this._connect(r.code);
    } catch (_) { this._status("Couldn't reach the race server. Try Race the CPU."); }
  }
  async createRoom() {
    this.g.audio.unlock();
    this._status("Creating room…");
    try {
      const r = await this._api("/api/room/create", { track: this.trackId });
      if (!r.ok) throw new Error(r.error);
      this._connect(r.code);
    } catch (_) { this._status("Couldn't reach the race server. Try Race the CPU."); }
  }
  async joinRoom(raw) {
    this.g.audio.unlock();
    const code = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 4 || code.length > 6) { this._status("Enter a 4–6 character room code."); return; }
    this._status("Joining " + code + "…");
    try {
      const r = await this._api("/api/room/" + code);
      if (!r.exists) { this._status("Room " + code + " not found."); return; }
      if (r.count >= 2) { this._status("Room " + code + " is full (2/2)."); return; }
      this._connect(code);
    } catch (_) { this._status("Couldn't reach the race server. Try Race the CPU."); }
  }
  _connect(code) {
    this._disconnect();
    this.pings = []; this.offset = 0; this.synced = false;
    const ws = new WebSocket(MP_BASE.replace("https", "wss") + "/ws/room/" + code + "?name=" + encodeURIComponent(this._name()) + "&truck=" + this.g.currentTruckId);
    this.ws = ws;
    ws.onmessage = (ev) => { if (this.ws !== ws) return; let m; try { m = JSON.parse(ev.data); } catch (_) { return; } this._onMsg(m); };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      clearInterval(this.pingTimer);
      if (this.active && this.mode === "online") {
        if (this.phase === "done") { $("dresRematch").classList.add("hidden"); $("dresNote").textContent = "Disconnected from the race server."; return; }
        this.exit(); this.openLobby(); this._status("Connection lost. Try again or Race the CPU.");
      } else this._status("Couldn't connect to the race server.");
    };
    ws.onerror = () => {};
  }
  _disconnect() {
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) { try { ws.close(1000, "leave"); } catch (_) {} }
  }
  _send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  _ping() { this._send({ type: "ping", t: localNow() }); }
  _me() { return this.room?.players.find((p) => p.id === this.selfId); }
  _op() { return this.room?.players.find((p) => p.id !== this.selfId); }

  _onMsg(m) {
    switch (m.type) {
      case "rejected":
        this._disconnect();
        this._status(m.reason === "full" ? "That room is full (2/2)." : m.reason === "in_race" ? "That room is mid-race." : "Room not found.");
        if (this.active) { this.exit(); this.openLobby(); }
        return;
      case "welcome": {
        this.selfId = m.selfId; this.room = m.room;
        this.offset = m.serverNow - localNow();
        for (let i = 0; i < 8; i++) setTimeout(() => this._ping(), i * 120);
        let n = 0;
        this.pingTimer = setInterval(() => {
          this._ping();
          if (++n % 10 === 0 && this.room?.isPublic && this.room.players.length < 2) this._send({ type: "keep" });
        }, 1000);
        this.mode = "online";
        this._enter();
        this._syncLobbyWorld(true);
        return;
      }
      case "pong": {
        const t1 = localNow(), rtt = t1 - m.t;
        this.pings.push({ rtt, off: m.s - (m.t + rtt / 2) });
        if (this.pings.length > 12) this.pings.shift();
        const best = this.pings.reduce((a, b) => (b.rtt < a.rtt ? b : a));
        if (!this.synced || this.phase === "lobby" || this.phase === "done") this.offset = best.off;
        this.synced = true; this.rtt = best.rtt;
        return;
      }
      case "room":
        this.room = m.room;
        if (this.phase === "lobby") this._syncLobbyWorld(false);
        if (this.phase === "done") this._syncRematch();
        return;
      case "requeue":
        if (this.phase === "lobby") { this._disconnect(); this.quickMatch(); }
        return;
      case "start":
        this.room = m.room;
        this._beginRace(m.track, m.greenAt, m.round);
        return;
      case "state":
        if (m.round !== this.round) return;
        this.snaps.push(m);
        if (this.snaps.length > 40) this.snaps.shift();
        return;
      case "launch":
        this.opRt = m.rt; this.opFoul = m.foul;
        return;
      case "finished":
        if (m.id !== this.selfId) { this.opFinish = m.time; this._drawBoard(); }
        else { this.myFinish = m.time; this._drawBoard(); }
        return;
      case "result":
        this.room = m.room;
        this._showResult(m.result);
        return;
      case "left":
        this.room = m.room;
        if (this.phase === "done") { this._syncRematch(); $("dresNote").textContent = m.name + " left the room."; }
        else if (this.phase === "lobby") { this._syncLobbyWorld(false); this.g._showBanner("RIVAL LEFT", "Waiting for a new challenger"); }
        return;
    }
  }

  // ---------------- Session ----------------
  _enter() {
    const g = this.g;
    this.active = true;
    this.phase = "lobby";
    $("dragOverlay").classList.add("hidden");
    $("menuOverlay").classList.add("hidden");
    $("hud").classList.remove("hidden");
    $("dragHud").classList.remove("hidden");
    document.body.classList.add("dragging");
    g.inMenu = false; g.inOverview = false; g.paused = false;
    for (const id of ["resultOverlay", "crashOverlay", "pauseOverlay", "overviewOverlay", "dragResult"]) $(id).classList.add("hidden");
    this.prevCam = g.cameraMode;
    if (!this.camChosen) { g.cameraMode = "chase"; g._syncTogglePills(); }
    g.input.gas = g.input.brake = g.input.boost = false;
    this.worldKey = "";
  }

  exit() {
    const g = this.g;
    this._disconnect();
    clearTimeout(this.treeTimer);
    this.active = false; this.phase = "idle"; this.mode = null; this.room = null;
    document.body.classList.remove("dragging", "dragstaging");
    for (const id of ["dragHud", "dragResult", "dragStage", "dragTree", "pauseOverlay", "overviewOverlay"]) $(id).classList.add("hidden");
    $("btnOverviewStart").textContent = "▶ START RUN";
    $("btnPauseRestart").textContent = "↺ Restart";
    if (this.prevCam) { g.cameraMode = g._loadCameraMode(); g._syncTogglePills(); }
    this.cpu = null; this.rivalObj = null;
    g.inMenu = true; g.inOverview = false; g.paused = false;
    g.input.gas = g.input.brake = g.input.boost = false;
    $("hud").classList.add("hidden");
    $("menuOverlay").classList.remove("hidden");
    g._renderMenuCards();
    g.loadLevel(g.currentLevelIdx, true, { skipOverview: true });
  }

  _syncLobbyWorld(force) {
    const me = this._me(), op = this._op();
    if (!me) return;
    const key = this.room.track + "|" + me.truck + "|" + (op ? op.truck : "");
    if (force || key !== this.worldKey) {
      this.worldKey = key;
      this.g.currentTruckId = me.truck;
      this.track = getTrack(this.room.track);
      this.rivalTruckId = op ? op.truck : null;
      this.rivalName = op ? op.name : "RIVAL";
      this._resetRace();
      this.buildWorld();
      this._snapCam();
    }
    const pub = this.room.isPublic;
    $("dragStage").classList.remove("hidden");
    document.body.classList.add("dragstaging");
    $("dsCode").textContent = pub ? "QUICK MATCH" : this.room.code;
    $("dsCopy").classList.toggle("hidden", pub || !!op);
    $("dsTruck").value = me.truck;
    $("dsTrack").value = this.room.track;
    $("dsTrack").classList.toggle("hidden", pub || this.room.host !== this.selfId);
    $("dsReady").classList.toggle("hidden", !op);
    $("dsReady").textContent = me.ready ? "Waiting…" : "✔ Ready";
    if (!op) $("dsVs").textContent = pub ? "Searching for an opponent…" : "Share this code with a friend to race.";
    else $("dsVs").textContent = truckById(me.truck).name + " vs " + op.name + " · " + truckById(op.truck).name + (op.ready ? " ✔" : "") + " — " + this.track.name + " (" + this.track.difficulty + ", " + Math.round(this.track.finishX - this.track.startX) + "m). " + this.track.tip;
    // Quick Match auto-readies once both are present and clocks are synced
    if (pub && op && !me.ready && !this.autoReadySent) {
      this.autoReadySent = true;
      setTimeout(() => { this.autoReadySent = false; if (this.phase === "lobby" && this._op()) this._send({ type: "ready", ready: true }); }, 1500);
    }
    if (pub && !op) {
      clearTimeout(this.qmTimer);
      this.qmTimer = setTimeout(() => { if (this.phase === "lobby" && this.room?.isPublic && !this._op()) $("dsVs").textContent = "No one else online yet. Keep waiting, or Leave and Race the CPU."; }, 20000);
    }
  }

  startCpu() {
    this.g.audio.unlock();
    this._disconnect();
    this.mode = "cpu";
    this.cpuPauseShift = 0;
    this.cpuWins = [0, 0];
    this._enter();
    this.track = getTrack(this.trackId);
    const others = TRUCKS.filter((t) => t.id !== this.g.currentTruckId);
    this.rivalTruckId = this.qaRival || others[Math.floor(Math.random() * others.length)].id;
    this.rivalName = "CPU " + this.diff.toUpperCase();
    this.round = 0;
    this._resetRace();
    this.buildWorld();
    this._snapCam();
    this.phase = "overview";
    $("dragStage").classList.add("hidden");
    this.g._showOverview(this.track);
    $("btnOverviewStart").textContent = "▶ STAGE UP";
  }

  onOverviewDismissed() {
    if (this.phase === "overview") {
      this.g.input.gas = this.g.input.brake = this.g.input.boost = false;
      this._beginRace(this.track.id, this.now() + 4000, this.round + 1);
    }
  }

  rematch() {
    if (this.mode === "cpu") {
      this._beginRace(this.track.id, this.now() + 4000, this.round + 1);
      return;
    }
    this._send({ type: "rematch" });
    $("dresNote").textContent = "Waiting for your rival to accept…";
  }
  _syncRematch() {
    const op = this._op(), me = this._me();
    $("dresRematch").classList.toggle("hidden", !op);
    if (op && op.rematch && me && !me.rematch) $("dresNote").textContent = op.name + " wants a rematch!";
  }

  _resetRace() {
    const g = this.g;
    const spec = dragSpec(truckById(g.currentTruckId));
    g.physics = new VoxelPhysics(this.track, spec, (ev, d) => g._onPhysicsEvent(ev, d));
    this._settle(g.physics);
    this.cp = this.track.startX; this.cpFails = 0; this.lastFailCp = null;
    this.rt = null; this.foul = false; this.opRt = null; this.opFoul = false;
    this.myFinish = null; this.opFinish = null; this.top = 0;
    this.respawnAtT = 0; this.snaps = []; this.sendAcc = 0; this.simAcc = 0;
    this.armed = !(g.input.gas || g.input.boost); this.wrecks = 0;
    this.rival = { x: this.track.startX, y: g.physics.chassis.y, a: 0, vx: 0, vy: 0, k: 0, c: 0, b: 0, w: 0.3, ss: [] };
    this.cpu = null;
    if (this.mode === "cpu") {
      this.cpu = makeCpu(this.track, dragSpec(truckById(this.rivalTruckId)), this.diff);
      this._settle(this.cpu);
      this.cpuCp = this.track.startX; this.cpuRespawn = 0; this.cpuFails = 0; this.cpuLastFail = null;
      this.cpuReact = cpuProfile(this.diff).react * (0.85 + Math.random() * 0.3);
      this._cpuToRival();
    } else if (this.rivalTruckId) {
      const tmp = new VoxelPhysics(this.track, truckById(this.rivalTruckId));
      this._settle(tmp);
      this.rival.y = tmp.chassis.y;
    }
    this.hazardShadow = new VoxelPhysics(this.track, spec);
    g.camShake = 0; g.logEvents = [];
    $("hudLevelTitle").textContent = "🏁 " + this.track.name;
    $("dhOpName").textContent = this.rivalName || "RIVAL";
    $("dhClock").textContent = "0.000s";
    $("dhRt").textContent = "RT —";
    $("dhRound").textContent = this.mode === "cpu" ? "CPU" : (this.room?.code || "LIVE");
    this._progress();
    g._updateHUD();
  }

  _settle(p) {
    for (let i = 0; i < 40; i++) p.step(1 / 60, {});
    p.chassis.x = this.track.startX; p.chassis.vx = 0;
    p.worldTime = 0; p.elapsed = 0; p.state = "ready"; p.maxSpeedKmh = 0;
    p._stepDynamicHazards(0, false);
  }

  _beginRace(trackId, greenAt, round) {
    const g = this.g;
    $("dragResult").classList.add("hidden");
    $("dragStage").classList.add("hidden");
    document.body.classList.remove("dragstaging");
    $("pauseOverlay").classList.add("hidden");
    $("overviewOverlay").classList.add("hidden");
    g.inOverview = false; g.paused = false;
    this.track = getTrack(trackId);
    if (this.mode === "online") {
      const me = this._me(), op = this._op();
      g.currentTruckId = me.truck;
      this.rivalTruckId = op.truck; this.rivalName = op.name;
    }
    this.greenAt = greenAt; this.round = round;
    this.phase = "countdown";
    this._resetRace();
    this.buildWorld();
    this._snapCam();
    this.worldKey = "";
    this.lastTree = "";
    this.stats = { greenAt, treeStartLocal: null, greenLocal: null, startRecvLocal: localNow(), rtt: this.rtt || 0 };
    $("dragTree").classList.remove("hidden");
    this._scheduleTree();
    this.lastWall = localNow();
  }

  // Timers drive the light changes independent of frame rate
  _scheduleTree() {
    clearTimeout(this.treeTimer);
    const steps = [["pre", TREE.pre], ["stage", TREE.stage], ["a1", TREE.a1], ["a2", TREE.a2], ["a3", TREE.a3], ["gr", 0]];
    const tick = () => {
      if (!this.active || (this.phase !== "countdown" && this.phase !== "racing")) return;
      if (this.qaFreeze || (this.mode === "cpu" && (this.g.paused || this.g.inOverview))) { this.treeTimer = setTimeout(tick, 50); return; }
      const rel = this.now() - this.greenAt;
      let cur = null, next = null;
      for (const s of steps) { if (rel >= s[1] - 1) cur = s; else { next = s; break; } }
      if (cur && cur[0] !== this.lastTree) {
        this.lastTree = cur[0];
        if (this.stats.treeStartLocal == null) this.stats.treeStartLocal = localNow() - (rel - TREE.pre);
        const a = this.g.audio;
        if (cur[0] === "pre") { a.beep(330, 0.08, "square", 0.05); }
        else if (cur[0] === "stage") a.beep(392, 0.08, "square", 0.05);
        else if (cur[0] === "gr") { this.stats.greenLocal = localNow() - rel; a.beep(880, 0.35, "square", 0.07); this._go(); }
        else a.beep(520, 0.12, "square", 0.06);
        this._paintTree();
        if (this.qaHold && (this.qaHold === cur[0] || (this.qaHold === "a2" && cur[0] === "a3"))) { this.qaHold = null; this.qaFreeze = true; this.qaFreezeAt = performance.now(); }
      }
      if (next) this.treeTimer = setTimeout(tick, Math.max(0, next[1] - rel));
    };
    tick();
  }

  _go() {
    if (this.phase !== "countdown") return;
    this.phase = "racing";
    this.g.physics.state = "playing";
    if (this.cpu) this.cpu.state = "playing";
    this.lastWall = localNow();
    this.simAcc = 0;
    this.simT = 0;
    if (this.qaAuto && this.rt == null) { this.rt = 0.21; $("dhRt").textContent = "RT 0.210"; if (this.mode === "online") this._send({ type: "launch", round: this.round, rt: this.rt }); }
    setTimeout(() => { if (this.phase !== "countdown") $("dragTree").classList.add("hidden"); }, 900);
  }

  _paintTree() {
    const order = ["pre", "stage", "a1", "a2", "a3", "gr"];
    const idx = order.indexOf(this.lastTree);
    const lit = (k, side) => {
      const foul = side === "me" ? this.foul : this.opFoul;
      if (k === "rd") return foul;
      if (k === "pre") return idx >= 0 && idx < 5;
      if (k === "stage") return idx >= 1 && idx < 5;
      if (k === "gr") return idx === 5 && !foul;
      return order[idx] === k;
    };
    for (const el of this.treeLeds) el.classList.toggle("on", lit(el.dataset.k, el.dataset.s));
    if (this.treeMats) for (const t of this.treeMats) {
      const on = lit(t.k, t.s);
      t.mat.emissiveIntensity = on ? 1.8 : 0.05;
      t.mat.color.setHex(on ? t.col : 0x222222);
      t.glow.visible = on;
    }
  }

  // Called from input handlers for precise reaction timing
  onThrottle() {
    if (!this.active) return;
    const rel = this.now() - this.greenAt;
    if (this.phase === "countdown" && rel >= TREE.a1 && rel < 0 && !this.foul && this.armed) {
      this.foul = true; this.rt = rel / 1000;
      this.g.audio.beep(140, 0.5, "sawtooth", 0.1);
      this.g._showBanner("🔴 RED LIGHT!", "False start · 1.0s hold penalty");
      $("dhRt").textContent = "RT " + this.rt.toFixed(3);
      if (this.mode === "online") this._send({ type: "launch", round: this.round, foul: true, rt: this.rt });
      this._paintTree();
    } else if ((this.phase === "racing" || (this.phase === "countdown" && rel >= 0)) && this.rt == null && !this.foul) {
      this.rt = Math.max(0, rel / 1000);
      $("dhRt").textContent = "RT " + this.rt.toFixed(3);
      if (this.mode === "online") this._send({ type: "launch", round: this.round, rt: this.rt });
    }
  }

  // ---------------- World ----------------
  buildWorld() {
    const g = this.g;
    g._clearWorld();
    const root = g.worldGroup;
    const capture = () => ({ tileMeshes: g.tileMeshes, seesawMeshes: g.seesawMeshes, platformMeshes: g.platformMeshes, obstacleMeshes: g.obstacleMeshes });
    const laneLevel = { ...this.track, dragLane: true };

    // Rival lane
    const rl = new THREE.Group();
    g.worldGroup = rl;
    g._buildLevelMesh({ ...laneLevel, dragSide: "rival" });
    this.rivalMeshes = capture();
    g.tileMeshes = new Map(); g.seesawMeshes = new Map(); g.platformMeshes = new Map(); g.obstacleMeshes = new Map();
    // My lane
    const ml = new THREE.Group();
    g.worldGroup = ml;
    g._buildLevelMesh({ ...laneLevel, dragSide: "me" });
    g.worldGroup = root;
    rl.position.z = RIVAL_Z;
    root.add(rl, ml);
    this.rivalLane = rl;

    g.truckObj = this.buildTruck(truckById(g.currentTruckId), g.hdAssets);
    root.add(g.truckObj.root);
    this.rivalObj = null;
    if (this.rivalTruckId) {
      this.rivalObj = this.buildTruck(truckById(this.rivalTruckId), g.hdAssets);
      root.add(this.rivalObj.root);
      this.rivalTag = this._tag(this.rivalName);
      root.add(this.rivalTag);
    }
    this._buildStrip(root);
    this._paintTree();
    g._syncTruckMesh();
    this._syncRival(0);
  }

  _tag(text) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 64;
    const x = c.getContext("2d");
    x.fillStyle = "rgba(127,29,29,.88)"; x.beginPath(); x.roundRect(4, 4, 248, 56, 18); x.fill();
    x.fillStyle = "#fff"; x.font = "900 30px system-ui,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(String(text).slice(0, 12), 128, 33);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
    s.scale.set(3.2, 0.8, 1); s.renderOrder = 20;
    return s;
  }

  _buildStrip(root) {
    const g = this.g, T = this.track;
    const hd = g.hdAssets.ready ? g.hdAssets.textures : null;
    const ultra = g.gfxMode === "ultra";
    const steel = hd ? new THREE.MeshStandardMaterial({ map: hd.steelDiff, normalMap: ultra ? hd.steelNor : null, roughnessMap: hd.steelRough, metalness: 0.75, roughness: 0.5, color: 0x9aa3b0, envMapIntensity: 1.3 })
      : new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 });
    const concrete = hd ? new THREE.MeshStandardMaterial({ normalMap: ultra ? hd.asphaltNor : null, roughnessMap: hd.asphaltRough, color: 0x8d877e, roughness: 0.9 })
      : new THREE.MeshStandardMaterial({ color: 0x8d877e, roughness: 0.9 });
    const cliff = hd ? new THREE.MeshStandardMaterial({ map: hd.cliffDiff, normalMap: ultra ? hd.cliffNor : null, roughnessMap: hd.cliffRough, color: 0xf4e4d4, roughness: 0.92 })
      : new THREE.MeshStandardMaterial({ map: g.textures.cliff, roughness: 0.9 });
    const hazard = new THREE.MeshStandardMaterial({ map: g.textures.hazard, roughness: 0.5, metalness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.6 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
    const box = (w, h, d, m, x, y, z, parent = root) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };

    // Center divider: fills the gap between lanes and adds a low barrier
    const gap = LANE - 5.4;
    for (const s of T.segments) {
      if (s.tileId) continue;
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const grp = new THREE.Group();
      grp.position.set((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2, MID_Z);
      grp.rotation.z = Math.atan2(dy, dx);
      box(len + 0.04, 0.8, gap + 0.02, concrete, 0, -0.4, 0, grp);
      box(len + 0.02, 12, gap, cliff, 0, -6.75, 0, grp).castShadow = false;
      box(len + 0.02, 0.55, 0.7, concrete, 0, 0.27, 0, grp);
      box(len + 0.02, 0.12, 0.5, hazard, 0, 0.6, 0, grp);
      root.add(grp);
    }
    // Lane edge paint + distance markers
    for (let x = 50; x < T.finishX - 10; x += 50) {
      const y = surfaceY(T, x);
      if (!T.segments.some((s) => x >= s.x1 && x <= s.x2 && !s.tileId)) continue;
      box(0.3, 1.2, 0.3, steel, x, y + 0.9, MID_Z);
      const lamp = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.6 });
      box(0.36, 0.3, 0.36, lamp, x, y + 1.6, MID_Z);
    }

    // Start line + staging beams
    const sx = T.startX + 2.4;
    for (const z of [0, RIVAL_Z]) {
      box(0.35, 0.03, 5.0, white, sx, 0.015, z).castShadow = false;
      box(0.18, 0.03, 5.0, white, sx - 0.7, 0.015, z).castShadow = false;
      for (const [bx, col] of [[sx - 0.7, 0xfacc15], [sx, 0xf97316]]) {
        const beamMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 5.2), beamMat);
        beam.position.set(bx, 0.35, z); root.add(beam);
        const outer = z === 0 ? 2.75 : RIVAL_Z - 2.75;
        box(0.22, 0.6, 0.22, dark, bx, 0.3, outer);
        box(0.22, 0.6, 0.22, dark, bx, 0.3, z === 0 ? -2.75 : RIVAL_Z + 2.75);
      }
      // burnout box
      box(6, 0.02, 3.2, dark, T.startX - 9, 0.01, z).castShadow = false;
    }

    // Christmas tree on an overhead gantry spanning both lanes
    const tx = T.startX + 16;
    const tree = new THREE.Group(); tree.position.set(tx, 0, MID_Z); root.add(tree);
    const half = LANE / 2 + 3.1;
    for (const z of [-half, half]) { box(0.6, 24, 0.6, steel, 0, 0.5, z, tree); box(1.0, 0.5, 1.0, concrete, 0, 0.25, z, tree); }
    box(0.7, 0.7, half * 2 + 0.6, steel, 0, 12.2, 0, tree);
    box(0.3, 1.2, 0.3, steel, 0, 11.4, 0, tree);
    const panel = new THREE.Group(); panel.position.set(0, 4.6, 0); panel.scale.setScalar(0.95); tree.add(panel);
    box(0.4, 5.4, 2.0, dark, 0, 4.6, 0, panel);
    box(0.5, 0.25, 2.3, steel, 0, 7.4, 0, panel);
    box(0.5, 0.25, 2.3, steel, 0, 1.85, 0, panel);
    this.treeMats = [];
    const rows = [["pre", 0xfef08a, 6.85, 0.14], ["stage", 0xfef08a, 6.45, 0.14], ["a1", 0xfbbf24, 5.75, 0.3], ["a2", 0xfbbf24, 4.95, 0.3], ["a3", 0xfbbf24, 4.15, 0.3], ["gr", 0x22c55e, 3.35, 0.3], ["rd", 0xef4444, 2.55, 0.3]];
    for (const [k, col, y, r] of rows) for (const [s, z] of [["op", -0.5], ["me", 0.5]]) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: col, emissiveIntensity: 0.05, roughness: 0.6, envMapIntensity: 0.2 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
      bulb.position.set(-0.22, y, z); panel.add(bulb);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._glowTex(), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      glow.scale.setScalar(r * 4.5); glow.position.set(-0.5, y, z); glow.visible = false; panel.add(glow);
      this.treeMats.push({ k, s, mat, col, glow });
    }
    // Side-facing repeater so SIDE view also sees the lights
    const rep = new THREE.Group(); rep.position.set(0, 0, 1.1); panel.add(rep);
    box(1.4, 5.2, 0.1, dark, 0, 4.6, 0, rep);
    for (const t of this.treeMats) {
      const row = rows.find((r) => r[0] === t.k);
      const b = new THREE.Mesh(new THREE.SphereGeometry(row[3] * 0.8, 10, 8), t.mat);
      b.position.set(t.s === "me" ? 0.34 : -0.34, row[2], 0.08); rep.add(b);
    }
    this.treeGroup = tree;

    // Finish timing board
    const fx = T.finishX + 4, fy = surfaceY(T, T.finishX);
    const board = new THREE.Group(); board.position.set(fx, fy, MID_Z); root.add(board);
    box(0.6, 10, 0.6, steel, 0, 5, 0, board);
    box(0.6, 4.4, 9.4, dark, 0, 12, 0, board);
    box(0.7, 0.3, 9.8, steel, 0, 14.35, 0, board);
    box(0.7, 0.3, 9.8, steel, 0, 9.65, 0, board);
    this.boardCanvas = document.createElement("canvas");
    this.boardCanvas.width = 512; this.boardCanvas.height = 224;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const bm = new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.95), bm);
    face.rotation.y = -Math.PI / 2; face.position.set(-0.32, 12, 0); board.add(face);
    // side-view copy mounted on the far side
    const sideBoard = new THREE.Group(); sideBoard.position.set(T.finishX + 12, fy, RIVAL_Z - 4); root.add(sideBoard);
    box(0.4, 8, 0.4, steel, 0, 4, 0, sideBoard);
    box(7.4, 3.5, 0.4, dark, 0, 8.5, 0, sideBoard);
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.06), bm); sf.position.set(0, 8.5, 0.22); sideBoard.add(sf);
    this._drawBoard();
  }

  _glowTex() {
    if (this.glowTex) return this.glowTex;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return (this.glowTex = new THREE.CanvasTexture(c));
  }

  _drawBoard() {
    if (!this.boardCanvas) return;
    const c = this.boardCanvas.getContext("2d");
    c.fillStyle = "#05070c"; c.fillRect(0, 0, 512, 224);
    c.fillStyle = "#fbbf24"; c.font = "900 26px monospace"; c.textAlign = "center";
    c.fillText("VOXEL DRAG · " + this.track.name.toUpperCase(), 256, 36);
    const row = (y, name, t, col) => {
      c.textAlign = "left"; c.fillStyle = col; c.font = "900 40px monospace"; c.fillText(String(name).slice(0, 9).toUpperCase(), 20, y);
      c.textAlign = "right"; c.fillStyle = "#fde68a"; c.fillText(t == null ? "--.---" : t.toFixed(3), 492, y);
    };
    row(108, this.rivalName || "RIVAL", this.opFinish, "#fca5a5");
    row(180, "YOU", this.myFinish, "#86efac");
    this.boardTex.needsUpdate = true;
  }

  // ---------------- Frame ----------------
  frame(dt) {
    const g = this.g, p = g.physics;
    if (this.qaFreeze) { this.lastWall = localNow(); return; }
    const wall = localNow();
    let real = Math.min(1.0, Math.max(0, (wall - (this.lastWall || wall)) / 1000));
    this.lastWall = wall;
    const held = g.input.gas || g.input.boost;

    if (this.mode === "cpu" && (g.paused || g.inOverview) && (this.phase === "countdown" || this.phase === "racing")) {
      this.cpuPauseShift -= real * 1000;
      g.audio.updateEngine(0, false, false, false);
      return;
    }

    if (this.phase === "countdown") {
      if (!held) this.armed = true;
      else if (this.armed) this.onThrottle();
      if (this.now() >= this.greenAt) { this.lastTree = "gr"; this.stats.greenLocal = this.stats.greenLocal || (wall - (this.now() - this.greenAt)); this._go(); this._paintTree(); }
      g.audio.updateEngine(held ? 30 : 8, held, true, false);
      this._syncRival(dt);
      this._sendState(real);
      return;
    }
    if (this.phase === "racing") {
      if (held || this.qaAuto) this.onThrottle();
      // Fixed-step simulation locked to the shared race clock
      const target = (this.now() - this.greenAt) / 1000;
      const step = 1 / 60;
      if (target - this.simT > 2) this.simT = target - 2;
      while (this.simT + step <= target && this.phase === "racing") { this.simT += step; this._tick(step); }
      g._spawnBoostFlames(dt); g._spawnTireDust(dt); g._spawnDamageSmoke(dt);
      g._syncTruckMesh();
      g._updateHUD();
      this._syncRival(dt);
      this._sendState(real);
      this._progress();
      const el = (this.now() - this.greenAt) / 1000;
      $("dhClock").textContent = (this.myFinish ?? el).toFixed(3) + "s";
      $("hudTime").textContent = (this.myFinish ?? el).toFixed(1) + "s";
      g.audio.updateEngine(p.currentSpeedKmh, g.input.gas, p.state === "playing", p.isBoosting);
      return;
    }
    if (this.phase === "done") { this._syncRival(dt); }
    g.audio.updateEngine(0, false, false, false);
  }

  _tick(dt) {
    const g = this.g, p = g.physics;
    const raceT = this.simT;
    if (p.state === "crashed") {
      p.worldTime += dt; p._stepDynamicHazards(dt, false);
      if (this.now() >= this.respawnAtT) {
        let cp = this.cp;
        if (this.lastFailCp === cp) this.cpFails++; else { this.cpFails = 1; this.lastFailCp = cp; }
        if (this.cpFails >= 3) { // anti-softlock: skip past a repeated wreck
          const nx = this.track.checkpoints.find((c) => c > cp);
          if (nx) { cp = nx; this.cp = nx; this.cpFails = 0; }
        }
        respawnAt(p, cp);
        g._clearDebris();
        g.truckObj.root.visible = true;
      }
    } else if (p.state === "playing") {
      const locked = this.foul && this.now() < this.greenAt + FOUL_HOLD;
      const inp = locked ? {} : (this.qaAuto ? autopilot(p, this.qaAuto === true ? "hard" : this.qaAuto) : g.input);
      p.step(dt, inp);
      if (p.state === "playing") this.cp = Math.max(this.cp, checkpointFor(this.track, p.chassis.x));
      this.top = Math.max(this.top, p.currentSpeedKmh);
    } else { p.worldTime += dt; p._stepDynamicHazards(dt, false); }

    if (this.cpu) {
      const c = this.cpu;
      if (c.state === "crashed") {
        c.worldTime += dt; c._stepDynamicHazards(dt, false);
        if (this.now() >= this.cpuRespawn) {
          let cp = this.cpuCp;
          if (this.cpuLastFail === cp) this.cpuFails++; else { this.cpuFails = 1; this.cpuLastFail = cp; }
          if (this.cpuFails >= 3) { const nx = this.track.checkpoints.find((q) => q > cp); if (nx) { cp = nx; this.cpuCp = nx; this.cpuFails = 0; } }
          respawnAt(c, cp);
        }
      } else if (c.state === "playing") {
        const go = raceT >= this.cpuReact;
        if (go && this.opRt == null) this.opRt = this.cpuReact;
        c.step(dt, go ? autopilot(c, this.diff) : {});
        if (c.state === "playing") this.cpuCp = Math.max(this.cpuCp, checkpointFor(this.track, c.chassis.x));
        if (c.state === "crashed") this.cpuRespawn = this.now() + PENALTY * 1000;
        if (c.state === "finished" && this.opFinish == null) {
          this.opFinish = raceT;
          this._drawBoard();
          if (this.myFinish == null) this._cpuResult(false);
        }
      }
    }
  }

  _cpuToRival() {
    const c = this.cpu, ch = c.chassis;
    Object.assign(this.rival, { x: ch.x, y: ch.y, a: ch.angle, vx: ch.vx, vy: ch.vy, k: c.currentSpeedKmh, c: c.state === "crashed" ? 1 : 0, b: c.isBoosting ? 1 : 0, w: c.wheels[0]?.compression || 0, ss: c.seesaws.map((s) => s.angle) });
  }

  _sendState(real) {
    if (this.mode !== "online") return;
    this.sendAcc += real;
    if (this.sendAcc < 1 / 18) return;
    this.sendAcc = 0;
    const p = this.g.physics, ch = p.chassis;
    const r2 = (v) => Math.round(v * 100) / 100;
    this._send({ type: "state", round: this.round, t: Math.round(this.now()), x: r2(ch.x), y: r2(ch.y), a: Math.round(ch.angle * 1000) / 1000, vx: r2(ch.vx), vy: r2(ch.vy),
      k: p.currentSpeedKmh, c: p.state === "crashed" ? 1 : 0, b: p.isBoosting ? 1 : 0, w: r2(p.wheels[0]?.compression || 0), ss: p.seesaws.map((s) => r2(s.angle)) });
  }

  _interp() {
    const S = this.snaps;
    if (!S.length) return;
    const t = this.now() - 110;
    let a = S[0], b = S[S.length - 1];
    if (t >= b.t) {
      const ex = Math.min(0.15, (t - b.t) / 1000);
      Object.assign(this.rival, b, { x: b.c ? b.x : b.x + b.vx * ex, y: b.c ? b.y : b.y + b.vy * ex });
      return;
    }
    for (let i = S.length - 1; i > 0; i--) if (S[i - 1].t <= t) { a = S[i - 1]; b = S[i]; break; }
    if (t <= S[0].t) { Object.assign(this.rival, S[0]); return; }
    const u = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
    if (Math.abs(b.x - a.x) > 15) { Object.assign(this.rival, b); return; }
    const L = (k) => a[k] + (b[k] - a[k]) * u;
    Object.assign(this.rival, b, { x: L("x"), y: L("y"), a: L("a"), vx: L("vx"), vy: L("vy"), w: L("w"), ss: (b.ss || []).map((v, i) => (a.ss?.[i] ?? v) + (v - (a.ss?.[i] ?? v)) * u) });
  }

  _syncRival(dt) {
    if (this.cpu) this._cpuToRival(); else if (this.mode === "online") this._interp();
    const o = this.rivalObj, r = this.rival, g = this.g;
    if (this.treeGroup) this.treeGroup.visible = !(g.cameraMode === "chase" && g.physics.chassis.x > this.track.startX + 8);
    if (o) {
      const spec = truckById(this.rivalTruckId);
      if (r.c && !this.rivalWrecked) {
        this.rivalWrecked = true;
        g._spawnParticles(r.x, r.y, RIVAL_Z, 0xf97316, 18, 10, true);
        g._spawnParticles(r.x, r.y, RIVAL_Z, 0x334155, 12, 8);
        this._rivalDebris(r, spec);
      } else if (!r.c && this.rivalWrecked) {
        this.rivalWrecked = false;
        this._clearRivalDebris();
      }
      o.root.visible = !r.c;
      o.root.position.set(r.x, r.y, RIVAL_Z);
      o.root.rotation.order = "YXZ";
      o.root.rotation.z = r.a;
      this.rSpin = (this.rSpin || 0) - (r.vx / spec.wheelRadius) * dt;
      const offY = -spec.suspRest * (1 - (r.w || 0) * 0.78);
      for (const wa of o.wheelAssemblies) {
        wa.axleGroup.position.set(wa.ax, offY, 0);
        wa.spinGroup.rotation.z = this.rSpin;
        if (wa.struts) for (const st of wa.struts) { st.position.y = offY * 0.5; st.scale.y = Math.max(0.28, -offY); }
      }
      if (o.jetGroup) o.jetGroup.visible = !!r.b;
      this.rivalTag.position.set(r.x, r.y + 3.0, RIVAL_Z);
      this.rivalTag.visible = !r.c;
    }
    if (this.rDebris) for (const d of this.rDebris) {
      d.vy -= 24 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
      d.m.rotation.x += dt * 7; d.m.rotation.z += dt * 5;
      const gy = surfaceY(this.track, d.m.position.x) + 0.3;
      if (d.m.position.y < gy && Math.abs(d.m.position.z - RIVAL_Z) < 2.7) { d.m.position.y = gy; d.vy *= -0.4; d.vx *= 0.8; }
    }
    // Rival lane hazards run on the same race clock
    const src = this.cpu || this.hazardShadow;
    if (!this.cpu) { src.worldTime = g.physics.worldTime; src._stepDynamicHazards(0, false); }
    const M = this.rivalMeshes;
    for (let i = 0; i < src.seesaws.length; i++) { const m = M.seesawMeshes.get(src.seesaws[i].id); if (m) m.rotation.z = r.ss?.[i] || 0; }
    for (const ob of src.obstacles) {
      const m = M.obstacleMeshes.get(ob.id);
      if (!m) continue;
      if (m.kind === "pendulum") { m.armGrp.rotation.x = -ob.theta; m.shadowDisc.position.set(ob.bx, m.roadY + 0.06, ob.bz); m.shadowDisc.visible = Math.abs(ob.bz) < 3; }
      else if (m.kind === "crusher") { m.pressGrp.position.y = ob.pressY; m.beaconMat.emissiveIntensity = ob.warning ? 2.8 : 0.35; }
      else if (this.cpu && m.position && ob.type !== "log") { m.position.set(ob.x, ob.y, 0); m.rotation.z = ob.rot; }
      else if (!this.cpu && ob.type === "crate") m.visible = r.x < ob.ox - 1;
    }
    for (const [id, rec] of M.tileMeshes) {
      if (this.cpu) { const ts = this.cpu.tileStates.get(id); rec.mesh.visible = !ts.fallen; rec.mesh.position.y = rec.baseY + ts.fallY; }
      else rec.mesh.visible = r.x < rec.baseX + 14;
    }
  }

  _rivalDebris(r, spec) {
    this._clearRivalDebris();
    const mats = [spec.cabColor, spec.bedColor, 0x181c22, spec.accentColor].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.4 }));
    this.rDebris = [];
    for (let i = 0; i < 9; i++) {
      const wheel = i < 4;
      const m = new THREE.Mesh(wheel ? new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 12) : new THREE.BoxGeometry(1.1, 0.6, 1.0), mats[wheel ? 2 : i % 4]);
      m.position.set(r.x + (Math.random() - 0.5) * 2, r.y + Math.random(), RIVAL_Z + (Math.random() - 0.5));
      m.castShadow = true;
      this.g.worldGroup.add(m);
      this.rDebris.push({ m, vx: r.vx * 0.6 + (Math.random() - 0.5) * 6, vy: 6 + Math.random() * 6, vz: (Math.random() - 0.5) * 5 });
    }
  }
  _clearRivalDebris() { if (this.rDebris) for (const d of this.rDebris) this.g.worldGroup.remove(d.m); this.rDebris = null; }

  _progress() {
    const T = this.track, len = T.finishX - T.startX;
    const set = (bar, lbl, x) => {
      const d = Math.max(0, Math.min(len, x - T.startX));
      $(bar).style.width = (d / len * 100).toFixed(1) + "%";
      $(lbl).textContent = Math.round(d) + "m";
    };
    set("dhMe", "dhMeD", this.g.physics.chassis.x);
    set("dhOp", "dhOpD", this.rival.x);
  }

  // ---------------- Events ----------------
  onCrash(data) {
    const g = this.g, ch = g.physics.chassis;
    this.wrecks++;
    if (data.ripApart) {
      g.audio.playRipApart();
      g.camShake = Math.max(g.camShake, 0.95);
      g._spawnRipApartDebris(data);
    } else {
      g.audio.playCrash();
      g.camShake = Math.max(g.camShake, 0.5);
      g._spawnParticles(ch.x, ch.y, ch.z, 0xff5fa2, 20, 11, true);
    }
    g._showBanner("💥 WRECKED!", data.reason + " Respawning at checkpoint…");
    this.respawnAtT = this.now() + PENALTY * 1000;
  }

  onFinish() {
    const g = this.g, ch = g.physics.chassis;
    if (this.phase !== "racing" || this.myFinish != null) return;
    g.audio.playFinish();
    [0xff5fa2, 0xfacc15, 0x4ade80, 0x38bdf8].forEach((c) => g._spawnParticles(ch.x, ch.y + 2, ch.z, c, 12, 11, true));
    const t = this.greenAt + this.simT * 1000;
    this.myFinish = this.simT;
    this._drawBoard();
    if (this.mode === "online") this._send({ type: "finish", round: this.round, t: Math.round(t), top: this.top, rt: this.rt });
    else if (this.opFinish == null) this._cpuResult(true);
  }

  _cpuResult(win) {
    this.cpuWins[win ? 0 : 1]++;
    const c = this.cpu;
    this._showResult({
      winner: win ? "me" : "cpu", reason: "finish",
      racers: [
        { id: "me", name: "You", truck: this.g.currentTruckId, time: this.myFinish, rt: this.rt, foul: this.foul, top: this.top },
        { id: "cpu", name: this.rivalName, truck: this.rivalTruckId, time: this.opFinish, rt: this.opRt, foul: false, top: c.maxSpeedKmh },
      ],
    });
  }

  _showResult(res) {
    const meId = this.mode === "cpu" ? "me" : this.selfId;
    this.phase = "done";
    this.result = res;
    clearTimeout(this.treeTimer);
    $("dragTree").classList.add("hidden");
    const me = res.racers.find((r) => r.id === meId) || {};
    const op = res.racers.find((r) => r.id !== meId) || {};
    this.myFinish = me.time ?? null; this.opFinish = op.time ?? null;
    this._drawBoard();
    const win = res.winner === meId;
    const title = $("dresTitle");
    title.textContent = win ? "🏆 YOU WIN!" : "YOU LOSE";
    title.className = win ? "win" : "lose";
    let wins = this.mode === "cpu" ? this.cpuWins : [this._me()?.wins || 0, this._op()?.wins || 0];
    $("dresSub").textContent = (res.reason === "disconnect" ? "Your rival disconnected. " : res.reason === "timeout" ? "Time limit reached. " : "") + this.track.name + " · Series " + wins[0] + "–" + wins[1];
    const rt = (r) => (r.foul ? "🔴 " + fmt(r.rt) : fmt(r.rt));
    const rows = [["Elapsed", fmt(me.time), fmt(op.time)], ["Reaction", rt(me), rt(op)], ["Top speed", Math.round(me.top || 0) + " km/h", Math.round(op.top || 0) + " km/h"],
      ["Vehicle", esc(truckById(me.truck).name), esc(truckById(op.truck).name)]];
    $("dresTable").innerHTML = "<tr><th></th><th>YOU</th><th>" + esc(op.name || "RIVAL") + "</th></tr>" + rows.map((r) => "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>").join("");
    $("dresNote").textContent = "";
    $("dresRematch").classList.remove("hidden");
    this.g.input.gas = this.g.input.brake = this.g.input.boost = false;
    const round = this.round;
    setTimeout(() => { if (this.active && this.phase === "done" && this.round === round) $("dragResult").classList.remove("hidden"); }, res.reason === "disconnect" ? 100 : 900);
  }

  _share() {
    const r = this.result; if (!r) return;
    const meId = this.mode === "cpu" ? "me" : this.selfId;
    const me = r.racers.find((x) => x.id === meId) || {};
    $("sharePreview").textContent = "🏁 Voxel Drag Race · " + this.track.name + "\n" + (r.winner === meId ? "🏆 WIN" : "LOSS") + " · " + fmt(me.time) + " · RT " + fmt(me.rt) + " · " + Math.round(me.top || 0) + " km/h\n" + truckById(me.truck).name + " — Play free on Boring Hub!";
    $("shareOverlay").classList.remove("hidden");
  }

  // ---------------- Camera ----------------
  camTargets() {
    const g = this.g, ch = g.physics.chassis;
    const spd = Math.hypot(ch.vx, ch.vy);
    const portrait = g.camera.aspect < 0.85;
    const y = Math.max(ch.y, surfaceY(this.track, ch.x) + 0.5);
    if (g.cameraMode === "chase") {
      const back = (portrait ? 21 : 11.5) + Math.min(2, spd * 0.05);
      const h = (portrait ? 9.5 : 5.0) + Math.min(1.5, g.physics.airTime);
      return { fov: portrait ? 70 : 56, pos: new THREE.Vector3(ch.x - back, y + h, MID_Z + 0.4), look: new THREE.Vector3(ch.x + 16 + spd * 0.15, y + 1.6, MID_Z) };
    }
    if (portrait) return { fov: 50, pos: new THREE.Vector3(ch.x - 10, y + 20, 26), look: new THREE.Vector3(ch.x + 3, y, MID_Z + 0.8) };
    const ahead = 5 + Math.min(4, Math.max(0, ch.vx * 0.15));
    return { fov: 42, pos: new THREE.Vector3(ch.x - 6, y + 12, 22), look: new THREE.Vector3(ch.x + ahead, y + 0.5, MID_Z) };
  }
  _snapCam() {
    const t = this.camTargets();
    this.g.camPos.copy(t.pos); this.g.camLook.copy(t.look);
  }

  qaState() {
    const g = this.g;
    return {
      active: this.active, mode: this.mode, phase: this.phase, track: this.track?.id, round: this.round,
      code: this.room?.code, players: this.room?.players.length || 0, selfId: this.selfId, host: this.room?.host,
      greenAt: this.greenAt, stats: this.stats, offset: this.offset, rtt: this.rtt,
      rt: this.rt, foul: this.foul, myFinish: this.myFinish, opFinish: this.opFinish, result: this.result,
      x: g.physics.chassis.x, state: g.physics.state, cp: this.cp, wrecks: this.wrecks,
      rival: { ...this.rival, z: this.rivalObj?.root.position.z, visible: !!this.rivalObj?.root.visible, truck: this.rivalTruckId },
      snaps: this.snaps.length, tree: this.lastTree,
    };
  }
}
