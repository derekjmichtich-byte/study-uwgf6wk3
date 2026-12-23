import * as THREE from "./vendor/three.module.min.js";
import { TRUCKS, LEVELS } from "./levels.js";
import { VoxelPhysics } from "./physics.js";

const SAVE_KEY = "voxelDrive_save_v1";
const BUG_KEY = "boringHub_bugReports";
const ADFREE_KEY = "boringHub_adFreeUntil";

// ---------- Procedural Voxel Textures ----------
function makeCanvasTex(size, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTextures() {
  const grass = makeCanvasTex(16, (ctx, s) => {
    ctx.fillStyle = "#52cf46";
    ctx.fillRect(0, 0, s, s);
    const shades = ["#49c23d", "#5ed952", "#67e05c", "#45b839"];
    for (let y = 0; y < s; y += 2) {
      for (let x = 0; x < s; x += 2) {
        ctx.fillStyle = shades[((x * 7 + y * 13) >> 2) % shades.length];
        ctx.fillRect(x, y, 2, 2);
      }
    }
  });

  const cliff = makeCanvasTex(16, (ctx, s) => {
    ctx.fillStyle = "#e5cd9b";
    ctx.fillRect(0, 0, s, s);
    // Horizontal blocky strata
    ctx.fillStyle = "#d9bd86";
    ctx.fillRect(0, 4, s, 4);
    ctx.fillStyle = "#ccb078";
    ctx.fillRect(0, 10, s, 6);
    // Subtle voxel brick joints
    ctx.fillStyle = "#c0a168";
    for (let y = 0; y < s; y += 4) {
      ctx.fillRect(0, y, s, 1);
      const off = (y % 8 === 0) ? 0 : 4;
      for (let x = off; x < s; x += 8) ctx.fillRect(x, y, 1, 4);
    }
  });

  const ramp = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#ffcb2f";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#ff7b1c";
    for (let i = -s; i < s * 2; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 5, 0);
      ctx.lineTo(i - 5, s);
      ctx.lineTo(i - 10, s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(0, 0, s, 3);
    ctx.fillRect(0, s - 3, s, 3);
  });

  const speedZone = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#f43f5e";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 2, s, 4);
    ctx.fillRect(0, s - 6, s, 4);
    ctx.fillStyle = "#ffe4e6";
    for (let x = 0; x < s; x += 8) {
      ctx.fillRect(x, 12, 4, 8);
    }
  });

  const fragile = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#67e8f9";
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = "#ecfeff";
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath();
    ctx.moveTo(6, 6); ctx.lineTo(16, 15); ctx.lineTo(25, 9);
    ctx.moveTo(16, 15); ctx.lineTo(12, 26);
    ctx.stroke();
  });

  const collapse = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#fb923c";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#7c2d12";
    ctx.fillRect(0, 0, s, 3);
    ctx.fillRect(0, s - 3, s, 3);
    ctx.fillStyle = "#fed7aa";
    for (let x = 2; x < s; x += 8) ctx.fillRect(x, 8, 5, 16);
  });

  const checker = makeCanvasTex(32, (ctx, s) => {
    const cell = 8;
    for (let y = 0; y < s; y += cell) {
      for (let x = 0; x < s; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? "#ffffff" : "#181c24";
        ctx.fillRect(x, y, cell, cell);
      }
    }
  });

  const crate = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#d99346";
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = "#8a521b";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath();
    ctx.moveTo(4, 4); ctx.lineTo(s - 4, s - 4);
    ctx.moveTo(s - 4, 4); ctx.lineTo(4, s - 4);
    ctx.stroke();
  });

  const stair = makeCanvasTex(16, (ctx, s) => {
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(0, 0, s, 4);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(0, s - 3, s, 3);
  });

  const loopStripe = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#4cd137";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#ffd32a";
    ctx.fillRect(0, 4, s, 5);
    ctx.fillRect(0, s - 9, s, 5);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 14, s, 4);
  });

  const spiralStripe = makeCanvasTex(32, (ctx, s) => {
    ctx.fillStyle = "#06b6d4";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(0, 3, s, 5);
    ctx.fillRect(0, s - 8, s, 5);
    ctx.fillStyle = "#ffffff";
    for (let x = 0; x < s; x += 10) ctx.fillRect(x, 13, 6, 6);
  });

  return { grass, cliff, ramp, speedZone, fragile, collapse, checker, crate, stair, loopStripe, spiralStripe };
}

// ---------- Procedural Web Audio SFX ----------
class VoxelAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 320;
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 62;
      this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    } catch (_) {}
  }

  _initBoostAudio() {
    if (!this.ctx || this.boostGain) return;
    try {
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.boostNoise = this.ctx.createBufferSource();
      this.boostNoise.buffer = buf;
      this.boostNoise.loop = true;
      this.boostFilter = this.ctx.createBiquadFilter();
      this.boostFilter.type = "bandpass";
      this.boostFilter.frequency.value = 700;
      this.boostFilter.Q.value = 0.9;
      this.boostGain = this.ctx.createGain();
      this.boostGain.gain.value = 0;
      this.boostNoise.connect(this.boostFilter);
      this.boostFilter.connect(this.boostGain);
      this.boostGain.connect(this.ctx.destination);
      this.boostNoise.start();
      // Low jet rumble
      this.boostOsc = this.ctx.createOscillator();
      this.boostOsc.type = "sawtooth";
      this.boostOsc.frequency.value = 90;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 420;
      this.boostOscGain = this.ctx.createGain();
      this.boostOscGain.gain.value = 0;
      this.boostOsc.connect(lp);
      lp.connect(this.boostOscGain);
      this.boostOscGain.connect(this.ctx.destination);
      this.boostOsc.start();
    } catch (_) {}
  }

  updateBoost(active, speedRatio) {
    if (!this.ctx) return;
    this._initBoostAudio();
    if (!this.boostGain) return;
    const now = this.ctx.currentTime;
    const on = active && !this.muted;
    this.boostGain.gain.setTargetAtTime(on ? 0.085 : 0, now, on ? 0.05 : 0.12);
    this.boostOscGain.gain.setTargetAtTime(on ? 0.035 : 0, now, on ? 0.06 : 0.12);
    this.boostFilter.frequency.setTargetAtTime(650 + speedRatio * 1500, now, 0.08);
    this.boostOsc.frequency.setTargetAtTime(80 + speedRatio * 70, now, 0.08);
  }

  playBoostRecharge() {
    this.beep(740, 0.08, "sine", 0.07, 0);
    this.beep(1108, 0.12, "sine", 0.07, 0.07);
  }

  setMuted(m) {
    this.muted = m;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  updateEngine(speedRatio, gas, playing) {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !playing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const freq = 58 + speedRatio * 95 + (gas ? 24 : 0);
    const vol = gas ? 0.055 : 0.022;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  beep(freq, dur = 0.12, type = "triangle", vol = 0.12, delay = 0) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_) {}
  }

  playFlip() {
    this.beep(523, 0.1, "triangle", 0.14, 0);
    this.beep(659, 0.1, "triangle", 0.14, 0.06);
    this.beep(880, 0.18, "triangle", 0.16, 0.12);
  }

  playCrate() {
    this.beep(140, 0.09, "square", 0.1, 0);
    this.beep(95, 0.11, "sawtooth", 0.08, 0.03);
  }

  playLand() {
    this.beep(85, 0.08, "sine", 0.11, 0);
  }

  playCrack() {
    this.beep(310, 0.05, "square", 0.06, 0);
  }

  playLogStall() {
    // Dull hollow timber thud
    this.beep(115, 0.09, "triangle", 0.13, 0);
    this.beep(72, 0.12, "sine", 0.14, 0.02);
  }

  playLogHop(streak = 1) {
    // Crisp wood pop + springy upward hop chirp
    const pitch = Math.min(540, 290 + (streak - 1) * 55);
    this.beep(185, 0.07, "triangle", 0.13, 0);
    this.beep(pitch, 0.11, "sine", 0.11, 0.03);
  }

  playLogSlam() {
    // Harsh timber splinter + metallic axle crunch
    this.beep(165, 0.14, "sawtooth", 0.17, 0);
    this.beep(92, 0.22, "square", 0.15, 0.03);
    this.beep(260, 0.08, "sawtooth", 0.12, 0.06);
  }

  playCrash() {
    this.beep(130, 0.18, "sawtooth", 0.16, 0);
    this.beep(70, 0.28, "square", 0.14, 0.06);
  }

  playFinish() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.beep(f, 0.18, "triangle", 0.15, i * 0.08);
    });
  }
}

// ---------- Voxel Truck 3D Builder ----------
function buildVoxelTruck(spec) {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const mat = (color, rough = 0.55, metal = 0.08) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

  const box = (w, h, d, material, x, y, z, parent = chassisGroup) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const darkFrame = mat(0x28303d, 0.7, 0.25);
  const cabMat = mat(spec.cabColor, 0.45, 0.08);
  const stripeMat = mat(spec.stripeColor, 0.45, 0.05);
  const bedMat = mat(spec.bedColor, 0.48, 0.05);
  const accentMat = mat(spec.accentColor, 0.42, 0.12);
  const glassMat = mat(0x1f3652, 0.2, 0.35);
  const lightMat = mat(0xfff59d, 0.2, 0.0);
  const tailMat = mat(0xff3b4e, 0.25, 0.0);
  const chromeMat = mat(0xdbe4f0, 0.3, 0.55);

  // Main chassis underframe
  box(spec.chassisW, 0.36, spec.chassisD * 0.85, darkFrame, 0, -0.05, 0);

  if (spec.id === "hauler6x6") {
    // Drive Mad iconic 6x6 Flatbed Hauler: blocky white/yellow cab in front + pink/white slatted flatbed behind!
    // Front cab base
    box(1.45, 0.65, spec.chassisD, cabMat, 1.05, 0.42, 0);
    // Yellow racing belt stripe
    box(1.49, 0.2, spec.chassisD + 0.04, stripeMat, 1.05, 0.36, 0);
    // Upper cab cabin
    box(1.12, 0.68, spec.chassisD - 0.1, cabMat, 0.92, 1.05, 0);
    // Windshield & side windows
    box(0.12, 0.44, spec.chassisD - 0.26, glassMat, 1.46, 1.06, 0);
    box(0.75, 0.42, spec.chassisD - 0.04, glassMat, 0.95, 1.06, 0);
    // Roof beacons
    box(0.22, 0.16, 0.9, stripeMat, 0.95, 1.45, 0);
    // Chrome bumper & headlights
    box(0.22, 0.28, spec.chassisD + 0.08, chromeMat, 1.84, 0.18, 0);
    box(0.1, 0.22, 0.26, lightMat, 1.82, 0.48, 0.52);
    box(0.1, 0.22, 0.26, lightMat, 1.82, 0.48, -0.52);
    // Dual exhaust stacks behind cab
    box(0.16, 1.15, 0.16, chromeMat, 0.22, 0.95, 0.72);
    box(0.16, 1.15, 0.16, chromeMat, 0.22, 0.95, -0.72);
    // Pink & white slatted voxel flatbed (iconic reference match!)
    box(2.15, 0.24, spec.chassisD + 0.06, cabMat, -0.82, 0.25, 0);
    box(2.12, 0.34, 0.14, bedMat, -0.82, 0.54, spec.chassisD * 0.48);
    box(2.12, 0.34, 0.14, bedMat, -0.82, 0.54, -spec.chassisD * 0.48);
    box(0.14, 0.34, spec.chassisD + 0.04, bedMat, -1.84, 0.54, 0);
    // White slat accents on bed sides
    for (let sx = -1.6; sx <= 0.0; sx += 0.52) {
      box(0.14, 0.38, spec.chassisD + 0.1, cabMat, sx, 0.54, 0);
    }
    // Tail lights
    box(0.1, 0.2, 0.28, tailMat, -1.9, 0.26, 0.55);
    box(0.1, 0.2, 0.28, tailMat, -1.9, 0.26, -0.55);
  } else if (spec.id === "bigfoot") {
    // Bigfoot Monster: lifted red & royal-blue pickup body
    box(3.35, 0.62, spec.chassisD, cabMat, 0, 0.44, 0);
    box(3.40, 0.22, spec.chassisD + 0.04, stripeMat, 0, 0.42, 0);
    // Raised pickup cab
    box(1.38, 0.72, spec.chassisD - 0.12, cabMat, 0.28, 1.08, 0);
    box(0.12, 0.46, spec.chassisD - 0.28, glassMat, 0.94, 1.08, 0);
    box(0.95, 0.44, spec.chassisD - 0.06, glassMat, 0.28, 1.08, 0);
    // Rollbar + yellow spotlights
    box(0.16, 0.75, spec.chassisD - 0.2, chromeMat, -0.48, 1.08, 0);
    box(0.22, 0.22, 0.22, accentMat, -0.42, 1.52, 0.42);
    box(0.22, 0.22, 0.22, accentMat, -0.42, 1.52, 0);
    box(0.22, 0.22, 0.22, accentMat, -0.42, 1.52, -0.42);
    // Heavy grille & headlights
    box(0.2, 0.42, spec.chassisD + 0.06, chromeMat, 1.72, 0.36, 0);
    box(0.1, 0.22, 0.28, lightMat, 1.74, 0.52, 0.56);
    box(0.1, 0.22, 0.28, lightMat, 1.74, 0.52, -0.56);
    box(0.1, 0.22, 0.28, tailMat, -1.72, 0.46, 0.56);
    box(0.1, 0.22, 0.28, tailMat, -1.72, 0.46, -0.56);
  } else {
    // Stunt Crawler: agile yellow & cyan stunt 4x4 with wing
    box(2.95, 0.52, spec.chassisD, cabMat, 0, 0.38, 0);
    box(2.98, 0.18, spec.chassisD + 0.04, stripeMat, 0, 0.36, 0);
    box(1.22, 0.62, spec.chassisD - 0.16, stripeMat, 0.15, 0.92, 0);
    box(0.12, 0.38, spec.chassisD - 0.32, glassMat, 0.74, 0.92, 0);
    box(0.82, 0.36, spec.chassisD - 0.1, glassMat, 0.15, 0.92, 0);
    // Rear stunt spoiler
    box(0.12, 0.52, 0.12, darkFrame, -1.28, 0.85, 0.52);
    box(0.12, 0.52, 0.12, darkFrame, -1.28, 0.85, -0.52);
    box(0.46, 0.12, spec.chassisD + 0.18, accentMat, -1.35, 1.12, 0);
    // Headlights & taillights
    box(0.1, 0.2, 0.26, lightMat, 1.5, 0.42, 0.48);
    box(0.1, 0.2, 0.26, lightMat, 1.5, 0.42, -0.48);
    box(0.1, 0.2, 0.26, tailMat, -1.5, 0.42, 0.48);
    box(0.1, 0.2, 0.26, tailMat, -1.5, 0.42, -0.48);
  }

  // Build chunky voxel wheels & articulated suspension struts per axle
  const tireMat = mat(0x232730, 0.88, 0.05);
  const treadMat = mat(0x161920, 0.92, 0.04);
  const rimMat = mat(spec.id === "bigfoot" ? 0xfacc15 : 0xe2e8f0, 0.35, 0.35);
  const springMat = mat(spec.id === "bigfoot" ? 0xfacc15 : 0xff5fa2, 0.4, 0.2);

  const wheelAssemblies = [];
  const halfTrackZ = spec.chassisD * 0.5 + spec.wheelWidth * 0.42;

  for (const ax of spec.axles) {
    const axleGroup = new THREE.Group();
    const spinGroup = new THREE.Group();
    axleGroup.add(spinGroup);

    // Axle bar connecting left & right tires
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, halfTrackZ * 2),
      darkFrame
    );
    bar.castShadow = true;
    axleGroup.add(bar);

    // Left & right chunky voxel tires with blocky tread lugs
    for (const side of [-1, 1]) {
      const zPos = side * halfTrackZ;
      const wheel = new THREE.Group();
      wheel.position.set(0, 0, zPos);

      // Octagonal/blocky tire drum
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.wheelRadius * 0.92, spec.wheelRadius * 0.92, spec.wheelWidth, 10),
        tireMat
      );
      drum.rotation.x = Math.PI / 2;
      drum.castShadow = true;
      drum.receiveShadow = true;
      wheel.add(drum);

      // 8 chunky voxel tread lugs around the tire
      const lugCount = 8;
      for (let t = 0; t < lugCount; t++) {
        const ang = (t / lugCount) * Math.PI * 2;
        const lug = new THREE.Mesh(
          new THREE.BoxGeometry(spec.wheelRadius * 0.36, spec.wheelRadius * 0.18, spec.wheelWidth * 0.96),
          treadMat
        );
        lug.position.set(Math.cos(ang) * spec.wheelRadius * 0.91, Math.sin(ang) * spec.wheelRadius * 0.91, 0);
        lug.rotation.z = ang + Math.PI / 2;
        lug.castShadow = true;
        wheel.add(lug);
      }

      // Chunky voxel hubcap
      const hub = new THREE.Mesh(
        new THREE.BoxGeometry(spec.wheelRadius * 0.68, spec.wheelRadius * 0.68, spec.wheelWidth + 0.06),
        rimMat
      );
      wheel.add(hub);
      const centerCap = new THREE.Mesh(
        new THREE.BoxGeometry(spec.wheelRadius * 0.28, spec.wheelRadius * 0.28, spec.wheelWidth + 0.12),
        darkFrame
      );
      wheel.add(centerCap);

      spinGroup.add(wheel);
    }

    // Visible articulated coil-spring struts (left & right) attached to chassisGroup
    const struts = [];
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.0, 0.18),
        springMat
      );
      strut.position.set(ax, -spec.suspRest * 0.5, side * (spec.chassisD * 0.42));
      chassisGroup.add(strut);
      struts.push(strut);
    }

    root.add(axleGroup);
    wheelAssemblies.push({ ax, axleGroup, spinGroup, struts });
  }

  return { root, chassisGroup, wheelAssemblies };
}

// ---------- Main Game Class ----------
class VoxelDriveGame {
  constructor() {
    this.canvas = document.getElementById("glCanvas");
    this.textures = buildTextures();
    this.audio = new VoxelAudio();
    this.save = this._loadSave();

    this.currentTruckId = this.save.truckId || "hauler6x6";
    this.currentLevelIdx = Math.min(this.save.lastLevelIdx || 0, LEVELS.length - 1);
    this.input = { gas: false, brake: false, boost: false };
    this.boostFlameTimer = 0;
    this.fovPunch = 0;
    this.camShake = 0;
    this.damageSmokeAccum = 0;
    this.logEvents = [];
    this.paused = false;
    this.inMenu = true;
    this.particles = [];
    this.tileMeshes = new Map();
    this.seesawMeshes = new Map();
    this.obstacleMeshes = new Map();
    this.clouds = [];

    this._initThree();
    this._initSkyAndBackdrop();
    this._bindUI();
    this._syncAdFreeBadge();
    this._renderMenuCards();
    this.loadLevel(this.currentLevelIdx, true);

    this.lastTime = performance.now();
    this._exposeQAHooks();
    requestAnimationFrame((t) => this._loop(t));
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { truckId: "hauler6x6", lastLevelIdx: 0, stars: {}, bestTimes: {} };
  }

  _persistSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch (_) {}
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6ec6ff);
    this.scene.fog = new THREE.Fog(0x9bdcff, 68, 175);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 260);
    this.camPos = new THREE.Vector3(0, 10, 22);
    this.camLook = new THREE.Vector3(6, 2, 0);

    // Bright crisp daylight rig
    const hemi = new THREE.HemisphereLight(0xd4f1ff, 0x6b964c, 1.05);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(0xfff9eb, 1.85);
    this.sun.position.set(22, 38, 26);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 120;
    const d = 32;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _initSkyAndBackdrop() {
    this.backdropGroup = new THREE.Group();
    this.scene.add(this.backdropGroup);

    // Faceted blocky blue hills / mountains matching Drive Mad's sky-blue horizon!
    const hillColors = [0x59b0f2, 0x4ca3e8, 0x71c1f7, 0x3f95dc];
    for (let i = -3; i < 34; i++) { // extended so hills cover the longer tracks
      const w = 14 + (Math.abs(i * 17) % 14);
      const h = 10 + (Math.abs(i * 23) % 18);
      const depth = 12 + (Math.abs(i * 11) % 10);
      const z = -28 - (Math.abs(i * 19) % 36);
      const x = i * 16 - 20;
      const mat = new THREE.MeshStandardMaterial({
        color: hillColors[Math.abs(i) % hillColors.length],
        roughness: 0.9,
        flatShading: true,
      });
      // Stepped voxel mountain silhouette (2 stacked blocks)
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mat);
      base.position.set(x, h * 0.35 - 12, z);
      this.backdropGroup.add(base);

      const peak = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, h * 0.55, depth * 0.7), mat);
      peak.position.set(x + (i % 2 === 0 ? 1.5 : -1.5), h * 0.78 - 12, z);
      this.backdropGroup.add(peak);
    }

    // Puffy white voxel clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    for (let i = 0; i < 18; i++) {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.2, 3.2), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 2.8), cloudMat);
      b2.position.set(0.5, 1.4, 0);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 2.5), cloudMat);
      b3.position.set(-2.2, 0.8, 0.2);
      cg.add(b1, b2, b3);
      cg.position.set(i * 22 - 30, 18 + (i % 4) * 4.5, -18 - (i % 3) * 14);
      this.backdropGroup.add(cg);
      this.clouds.push({ mesh: cg, speed: 0.4 + (i % 3) * 0.25 });
    }
  }

  _clearWorld() {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    while (this.particleGroup.children.length > 0) {
      this.particleGroup.remove(this.particleGroup.children[0]);
    }
    this.particles = [];
    this.tileMeshes.clear();
    this.seesawMeshes.clear();
    this.obstacleMeshes.clear();
  }

  _buildLevelMesh(level) {
    const trackW = 5.4;
    const grassMat = new THREE.MeshStandardMaterial({ map: this.textures.grass, roughness: 0.82 });
    const cliffMat = new THREE.MeshStandardMaterial({ map: this.textures.cliff, roughness: 0.9 });
    const rampMat = new THREE.MeshStandardMaterial({ map: this.textures.ramp, roughness: 0.65 });
    const speedMat = new THREE.MeshStandardMaterial({ map: this.textures.speedZone, roughness: 0.6 });
    const fragileMat = new THREE.MeshStandardMaterial({
      map: this.textures.fragile,
      roughness: 0.25,
      transparent: true,
      opacity: 0.86,
    });
    const collapseMat = new THREE.MeshStandardMaterial({ map: this.textures.collapse, roughness: 0.72 });
    const stairMat = new THREE.MeshStandardMaterial({ map: this.textures.stair, roughness: 0.75 });
    const checkerMat = new THREE.MeshStandardMaterial({ map: this.textures.checker, roughness: 0.55 });
    const crateMat = new THREE.MeshStandardMaterial({ map: this.textures.crate, roughness: 0.78 });

    // 1. Track segments
    for (const s of level.segments) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const angle = Math.atan2(dy, dx);
      const cx = (s.x1 + s.x2) * 0.5;
      const cy = (s.y1 + s.y2) * 0.5;
      const cz = s.zOffset || 0;

      if (s.type === "fragile" || s.type === "collapse") {
        // Thin breakaway / collapsing voxel slab
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.75, trackW * 0.94),
          s.type === "fragile" ? fragileMat : collapseMat
        );
        slab.position.set(cx, cy - 0.375, cz);
        slab.rotation.z = angle;
        slab.castShadow = true;
        slab.receiveShadow = true;
        this.worldGroup.add(slab);
        if (s.tileId) this.tileMeshes.set(s.tileId, { mesh: slab, baseY: cy - 0.375, baseX: cx });
      } else {
        // Solid chunky voxel block with grass/ramp top + tall tan/cream cliff base!
        const grp = new THREE.Group();
        grp.position.set(cx, cy, cz);
        grp.rotation.z = angle;

        const topMat =
          s.type === "ramp" ? rampMat :
          s.type === "speedZone" ? speedMat :
          s.type === "stair" ? stairMat :
          grassMat;

        // Top grass/surface cap (slightly wider overhanging voxel lip)
        const topCap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.65, trackW + 0.24), topMat);
        topCap.position.set(0, -0.325, 0);
        topCap.receiveShadow = true;
        topCap.castShadow = true;
        grp.add(topCap);

        // Tall chunky tan/cream voxel cliff foundation underneath
        const cliffH = 14;
        const cliff = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, cliffH, trackW), cliffMat);
        cliff.position.set(0, -0.65 - cliffH * 0.5, 0);
        cliff.receiveShadow = true;
        cliff.castShadow = true;
        grp.add(cliff);

        this.worldGroup.add(grp);
      }
    }

    // 2. Checkered Finish Strip & Iconic Pink/Purple Voxel Finish Gate Arch!
    const finSeg = level.segments.find((s) => level.finishX >= s.x1 && level.finishX <= s.x2) || level.segments[level.segments.length - 1];
    const finY = finSeg ? finSeg.y1 + (finSeg.y2 - finSeg.y1) * ((level.finishX - finSeg.x1) / Math.max(0.01, finSeg.x2 - finSeg.x1)) : 0;
    const finZ = finSeg?.zOffset || 0;

    // Checkered finish strip flush on track
    const finStrip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, trackW + 0.28), checkerMat);
    finStrip.position.set(level.finishX, finY + 0.04, finZ);
    finStrip.receiveShadow = true;
    this.worldGroup.add(finStrip);

    // Tall voxel finish gate arch (pink/magenta + white blocks, Drive Mad style!)
    const gateGroup = new THREE.Group();
    gateGroup.position.set(level.finishX, finY, finZ);
    const gatePink = new THREE.MeshStandardMaterial({ color: level.gateColor || 0xff5fa2, roughness: 0.42 });
    const gateWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
    const pillarZ = trackW * 0.5 + 0.55;

    for (const side of [-1, 1]) {
      for (let py = 0; py < 6; py++) {
        const blk = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 1.15, 1.15),
          py % 2 === 0 ? gatePink : gateWhite
        );
        blk.position.set(0, py * 1.15 + 0.58, side * pillarZ);
        blk.castShadow = true;
        blk.receiveShadow = true;
        gateGroup.add(blk);
      }
    }
    // Overhead checkered pink/white voxel arch beam
    const spanCount = 7;
    const totalZ = pillarZ * 2 + 1.15;
    const stepZ = totalZ / spanCount;
    for (let i = 0; i < spanCount; i++) {
      const zc = -totalZ * 0.5 + stepZ * (i + 0.5);
      const topBlk = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.25, stepZ + 0.02),
        i % 2 === 0 ? gatePink : gateWhite
      );
      topBlk.position.set(0, 6 * 1.15 + 0.62, zc);
      topBlk.castShadow = true;
      gateGroup.add(topBlk);
    }
    // Checkered banner strip on top
    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.55, totalZ - 0.4), checkerMat);
    banner.position.set(0, 6 * 1.15 + 1.48, 0);
    banner.castShadow = true;
    gateGroup.add(banner);
    this.worldGroup.add(gateGroup);

    // 3. Seesaws (pivoting balance beams + triangular fulcrum)
    const beamMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const pivotMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
    for (const ss of level.seesaws) {
      // Fulcrum support pillar
      const fulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 1.6, 4), pivotMat);
      fulcrum.rotation.y = Math.PI / 4;
      fulcrum.position.set(ss.x, ss.y - 1.15, 0);
      fulcrum.castShadow = true;
      this.worldGroup.add(fulcrum);

      const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 2.2), cliffMat);
      post.position.set(ss.x, ss.y - 7.8, 0);
      this.worldGroup.add(post);

      // Pivoting beam
      const beamGrp = new THREE.Group();
      beamGrp.position.set(ss.x, ss.y, 0);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(ss.length, 0.65, trackW * 0.92), beamMat);
      plank.position.set(0, -0.325, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      beamGrp.add(plank);
      // Center hub accent
      const hub = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.72, trackW * 0.96), pivotMat);
      hub.position.set(0, -0.325, 0);
      beamGrp.add(hub);
      this.worldGroup.add(beamGrp);
      this.seesawMeshes.set(ss.id, beamGrp);
    }

    // 4. Obstacles (logs, crates, hurdles, boulders)
    const logMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    const hurdleMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 });
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });

    for (let i = 0; i < level.obstacles.length; i++) {
      const o = level.obstacles[i];
      if (o.type === "log") {
        const logGroup = new THREE.Group();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, trackW * 0.94, 10), logMat);
        cyl.rotation.x = Math.PI / 2;
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        logGroup.add(cyl);
        const coreMat = new THREE.MeshStandardMaterial({ color: 0xd6a670, roughness: 0.8 });
        const core = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.68, o.r * 0.68, trackW * 0.955, 8), coreMat);
        core.rotation.x = Math.PI / 2;
        logGroup.add(core);
        logGroup.position.set(o.x, o.y, o.zOffset || 0);
        this.worldGroup.add(logGroup);
        this.obstacleMeshes.set(i, logGroup);
      } else if (o.type === "hurdle") {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, trackW * 0.94), hurdleMat);
        mesh.position.set(o.x, o.y + o.h * 0.5, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.worldGroup.add(mesh);
      } else if (o.type === "crate") {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(o.size, o.size, o.size), crateMat);
        mesh.position.set(o.x, o.y, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.worldGroup.add(mesh);
        this.obstacleMeshes.set(i, mesh);
      } else if (o.type === "boulder") {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), boulderMat);
        mesh.position.set(o.x, o.y, 0);
        mesh.castShadow = true;
        this.worldGroup.add(mesh);
        this.obstacleMeshes.set(i, mesh);
      }
    }

    // 5. 360° Vertical Loops
    const loopTopMat = new THREE.MeshStandardMaterial({ map: this.textures.loopStripe, roughness: 0.55 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.45 });
    for (const lp of level.loops) {
      const steps = 40;
      const cx = lp.entryX;
      const cy = lp.entryY + lp.radius;
      const segLen = (Math.PI * 2 * lp.radius) / steps + 0.14;
      for (let i = 0; i < steps; i++) {
        const prog = i / steps;
        const theta = -Math.PI / 2 + prog * Math.PI * 2;
        const px = cx + lp.radius * Math.cos(theta);
        const py = cy + lp.radius * Math.sin(theta);
        const pz = lp.zShift * prog;

        const grp = new THREE.Group();
        grp.position.set(px, py, pz);
        grp.rotation.z = theta + Math.PI / 2;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.55, trackW * 0.86), loopTopMat);
        deck.position.set(0, -0.275, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        grp.add(deck);

        // Outer tan backing block
        const back = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.45, trackW * 0.82), cliffMat);
        back.position.set(0, -0.75, 0);
        grp.add(back);

        // Side guardrails
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.35, 0.18), railMat);
          rail.position.set(0, 0.16, side * (trackW * 0.42));
          grp.add(rail);
        }
        this.worldGroup.add(grp);
      }
      // Support struts on left & right of loop
      for (const sx of [-lp.radius, lp.radius]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, lp.radius + 8, 1.1), cliffMat);
        pillar.position.set(cx + sx, cy - (lp.radius + 8) * 0.5, lp.zShift * 0.5);
        this.worldGroup.add(pillar);
      }
    }

    // 6. 3D Helical Corkscrew Spirals (Level 10)
    const spiralTopMat = new THREE.MeshStandardMaterial({ map: this.textures.spiralStripe, roughness: 0.52 });
    const towerPink = new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.5 });
    const towerWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    for (const sp of level.spirals) {
      const steps = 44;
      const cx = sp.entryX;
      const cz = sp.entryZ - sp.radius;
      const totalPhi = Math.PI * 2 * sp.turns;
      const segLen = (totalPhi * sp.radius) / steps + 0.35;
      const slopeAngle = Math.atan2(sp.heightGain, totalPhi * sp.radius);

      // Tall central voxel tower pillar
      for (let ty = -6; ty < sp.heightGain + 8; ty += 2) {
        const blk = new THREE.Mesh(
          new THREE.BoxGeometry(4.2, 2.0, 4.2),
          (Math.abs(ty) / 2) % 2 === 0 ? towerPink : towerWhite
        );
        blk.position.set(cx, ty, cz);
        blk.castShadow = true;
        blk.receiveShadow = true;
        this.worldGroup.add(blk);
      }

      for (let i = 0; i < steps; i++) {
        const prog = i / steps;
        const phi = prog * totalPhi;
        const px = cx + sp.radius * Math.sin(phi);
        const pz = cz + sp.radius * Math.cos(phi);
        const py = sp.entryY + sp.heightGain * prog;

        const grp = new THREE.Group();
        grp.position.set(px, py, pz);
        grp.rotation.order = "YXZ";
        grp.rotation.y = -phi;
        grp.rotation.z = slopeAngle;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.65, trackW * 0.92), spiralTopMat);
        deck.position.set(0, -0.325, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        grp.add(deck);

        // Outer guardrail so spiral feels bold & readable
        const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.48, 0.22), railMat);
        rail.position.set(0, 0.2, trackW * 0.45);
        grp.add(rail);

        this.worldGroup.add(grp);
      }
    }

    // 7. Decorative voxel trees & speed signs along the track edge
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ecc71, roughness: 0.8 });
    for (let i = 0; i < level.segments.length; i += 2) {
      const s = level.segments[i];
      if (s.type !== "grass" && s.type !== "finish") continue;
      if (s.x2 - s.x1 < 6) continue;
      const tx = (s.x1 + s.x2) * 0.5;
      const ty = (s.y1 + s.y2) * 0.5;
      const tz = (s.zOffset || 0) - trackW * 0.5 - 1.6;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.8, 0.55), trunkMat);
      trunk.position.y = 0.9;
      trunk.castShadow = true;
      const crown1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.6, 2.1), leafMat);
      crown1.position.y = 2.4;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.3), leafMat);
      crown2.position.y = 3.5;
      crown2.castShadow = true;
      tree.add(trunk, crown1, crown2);
      tree.position.set(tx, ty, tz);
      this.worldGroup.add(tree);
    }
  }

  _spawnBoostFlames(dt) {
    const p = this.physics;
    if (!p || !p.isBoosting || p.state === "crashed" || p.state === "finished") return;
    this.boostFlameTimer -= dt;
    if (this.boostFlameTimer > 0) return;
    this.boostFlameTimer = 0.02;
    const ch = p.chassis;
    const tr = p.truck;
    const cosA = Math.cos(ch.angle), sinA = Math.sin(ch.angle);
    const cosY = Math.cos(ch.yaw), sinY = Math.sin(ch.yaw);
    const back = tr.chassisW * 0.5 + 0.15;
    // Rear exhaust position (local -X), rotated by yaw and pitch
    const lx = -back * cosA, ly = -back * sinA;
    const bx = ch.x + lx * cosY;
    const by = ch.y + ly + 0.35;
    const bz = ch.z - lx * sinY;
    const palette = [0xffb02e, 0xff7a1a, 0xffe066, 0x38e8ff, 0xfff4c2];
    for (const side of [-1, 1]) {
      const color = palette[Math.floor(Math.random() * palette.length)];
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.4 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat);
      const zSide = side * tr.chassisD * 0.38;
      m.position.set(bx - zSide * sinY + (Math.random() - 0.5) * 0.15, by + (Math.random() - 0.5) * 0.2, bz + zSide * cosY);
      this.particleGroup.add(m);
      const jet = 7 + Math.random() * 5;
      this.particles.push({
        mesh: m,
        vx: ch.vx - cosA * cosY * jet + (Math.random() - 0.5) * 1.5,
        vy: ch.vy - sinA * jet + (Math.random() - 0.5) * 1.5 + 0.6,
        vz: sinY * cosA * jet + side * (Math.random() * 1.2),
        vr: (Math.random() - 0.5) * 14,
        life: 0.34 + Math.random() * 0.2,
        flame: true,
        gravity: 2,
      });
    }
  }

  _spawnParticles(x, y, z, color, count = 12, speed = 8) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const geo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.8, y + (Math.random() - 0.5) * 0.8, z + (Math.random() - 0.5) * 0.8);
      m.castShadow = true;
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed * 2,
        vy: Math.random() * speed + 2,
        vz: (Math.random() - 0.5) * speed * 1.2,
        vr: (Math.random() - 0.5) * 12,
        life: 0.65 + Math.random() * 0.55,
      });
    }
  }

  _spawnDamageSmoke(dt) {
    if (!this.physics || this.physics.damage <= 0 || this.physics.state !== "playing") return;
    const rate = 6 + (this.physics.damage / 100) * 14;
    this.damageSmokeAccum += dt * rate;
    const ch = this.physics.chassis;
    const cosA = Math.cos(ch.angle);
    const sinA = Math.sin(ch.angle);
    const hoodX = ch.x + cosA * 1.1;
    const hoodY = ch.y + sinA * 1.1 + 0.45;
    while (this.damageSmokeAccum >= 1) {
      this.damageSmokeAccum -= 1;
      const isSpark = this.physics.damage >= 55 && Math.random() < 0.3;
      const color = isSpark ? 0xf97316 : (this.physics.damage >= 65 ? 0x334155 : 0x64748b);
      const geo = new THREE.BoxGeometry(isSpark ? 0.16 : 0.34, isSpark ? 0.16 : 0.34, isSpark ? 0.16 : 0.34);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: isSpark ? 0.3 : 0.95, emissive: isSpark ? 0xf97316 : 0x000000, emissiveIntensity: isSpark ? 0.8 : 0 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(hoodX + (Math.random() - 0.5) * 0.4, hoodY, ch.z + (Math.random() - 0.5) * 0.6);
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: ch.vx * 0.25 + (Math.random() - 0.5) * 2.2,
        vy: isSpark ? 3.5 + Math.random() * 3.5 : 2.2 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 1.8,
        vr: (Math.random() - 0.5) * 8,
        life: isSpark ? 0.32 : 0.55 + Math.random() * 0.25,
        gravity: isSpark ? 16 : -2.5,
      });
    }
  }

  loadLevel(idx, keepMenu = false) {
    this.currentLevelIdx = Math.max(0, Math.min(idx, LEVELS.length - 1));
    this.save.lastLevelIdx = this.currentLevelIdx;
    this._persistSave();

    const level = LEVELS[this.currentLevelIdx];
    const truckSpec = TRUCKS.find((t) => t.id === this.currentTruckId) || TRUCKS[0];

    this._clearWorld();
    this._buildLevelMesh(level);

    this.truckMesh = buildVoxelTruck(truckSpec);
    this.worldGroup.add(this.truckMesh.root);

    this.physics = new VoxelPhysics(level, truckSpec, (ev, data) => this._onPhysicsEvent(ev, data));

    // Snap camera immediately to start
    this.camPos.set(level.startX - 5.5, level.startY + 8.5, 22);
    this.camLook.set(level.startX + 4.5, level.startY + 1.0, 0);

    // Update HUD text
    document.getElementById("hudLevelTitle").textContent = `${level.num} · ${level.name}`;
    document.getElementById("hudObjective").textContent = `🎯 ${level.objectiveShort}`;
    document.getElementById("hudObjective").classList.remove("done", "warn");
    document.getElementById("hudFlips").textContent = "0";
    document.getElementById("hudSpeed").textContent = "0";
    document.getElementById("hudTime").textContent = "0.0s";
    this.camShake = 0;
    this.damageSmokeAccum = 0;
    this.logEvents = [];
    const dmgEl = document.getElementById("hudDamage");
    if (dmgEl) { dmgEl.classList.add("hidden"); dmgEl.classList.remove("crit"); }

    document.getElementById("resultOverlay").classList.add("hidden");
    document.getElementById("crashOverlay").classList.add("hidden");
    document.getElementById("pauseOverlay").classList.add("hidden");
    this.paused = false;

    if (!keepMenu) {
      this.inMenu = false;
      document.getElementById("menuOverlay").classList.add("hidden");
      document.getElementById("hud").classList.remove("hidden");
      this._showBanner(`LEVEL ${level.num}: ${level.name}`, level.objective);
    }
    this._syncTruckMesh();
  }

  selectTruck(id) {
    if (!TRUCKS.some((t) => t.id === id)) return;
    this.currentTruckId = id;
    this.save.truckId = id;
    this._persistSave();
    this._renderMenuCards();
    this.loadLevel(this.currentLevelIdx, this.inMenu);
  }

  restart() {
    this.loadLevel(this.currentLevelIdx, false);
  }

  _onPhysicsEvent(ev, data) {
    const ch = this.physics.chassis;
    if (ev === "flip") {
      this.audio.playFlip();
      this._showBanner(`🔥 ${data.kind}!`, `Total Flips: ${data.total}${data.boostBonus ? ` · ⚡ +${data.boostBonus}% Boost` : ""}`);
      this._spawnParticles(ch.x, ch.y, ch.z, 0xfacc15, 16, 9);
    } else if (ev === "boost_full") {
      this.audio.playBoostRecharge();
    } else if (ev === "crate_smash") {
      this.audio.playCrate();
      this._spawnParticles(data.x, data.y, ch.z, 0xd99346, 10, 8);
    } else if (ev === "land") {
      this.audio.playLand();
      this._spawnParticles(ch.x, ch.y - 0.8, ch.z, 0x86efac, 8, 5);
    } else if (ev === "log_stall") {
      this.logEvents.push({ ev, ...data });
      this.audio.playLogStall();
      this.camShake = Math.max(this.camShake, 0.18);
      this._spawnParticles(data.x, data.y + 0.3, data.z ?? ch.z, 0xa16207, 7, 4.5);
      this._showBanner("🪵 TOO SLOW!", `${data.kmh} km/h — build to ${data.minKmh}–${data.maxKmh} km/h to hop!`);
    } else if (ev === "log_hop") {
      this.logEvents.push({ ev, ...data });
      this.audio.playLogHop(data.streak || 1);
      this._spawnParticles(data.x, data.y + 0.35, data.z ?? ch.z, 0xd97706, 9, 6.5);
      this._spawnParticles(data.x, data.y + 0.45, data.z ?? ch.z, 0xfef08a, 5, 5.5);
      const title = (data.streak || 1) >= 2 ? `🪵 RHYTHM HOP ×${data.streak}!` : "🪵 CLEAN HOP!";
      this._showBanner(title, `${data.kmh} km/h · Sweet-spot air!`);
    } else if (ev === "log_slam") {
      this.logEvents.push({ ev, ...data });
      this.audio.playLogSlam();
      this.camShake = Math.max(this.camShake, 0.58);
      this._spawnParticles(data.x, data.y + 0.4, data.z ?? ch.z, 0xf97316, 16, 11);
      this._spawnParticles(data.x, data.y + 0.4, data.z ?? ch.z, 0x92400e, 12, 9);
      this._showBanner("💥 TOO FAST! LOG SLAM!", `${data.kmh} km/h · Truck Damage: ${data.totalDamage}%`);
    } else if (ev === "tile_crack") {
      this.audio.playCrack();
    } else if (ev === "speed_warn") {
      this._showBanner("⚠️ TOO FAST!", `Exceeded 45 km/h (${data.kmh} km/h)`);
      document.getElementById("hudObjective").classList.add("warn");
    } else if (ev === "loop_complete") {
      this.audio.playFlip();
      this._showBanner("🌀 360° LOOP COMPLETE!", "Keep pushing to the finish!");
      this._spawnParticles(ch.x, ch.y, ch.z, 0xff5fa2, 18, 10);
    } else if (ev === "spiral_complete") {
      this.audio.playFlip();
      this._showBanner("🌀 CORKSCREW CLEARED!", "Drop in to the finish gate!");
      this._spawnParticles(ch.x, ch.y, ch.z, 0x06b6d4, 18, 10);
    } else if (ev === "crash") {
      this.audio.playCrash();
      this._spawnParticles(ch.x, ch.y, ch.z, 0xff5fa2, 22, 11);
      this._spawnParticles(ch.x, ch.y, ch.z, 0xffd23f, 16, 9);
      document.getElementById("crashReason").textContent = data.reason;
      setTimeout(() => {
        if (this.physics.state === "crashed" && !this.inMenu) {
          document.getElementById("crashOverlay").classList.remove("hidden");
        }
      }, 420);
    } else if (ev === "finish") {
      this.audio.playFinish();
      [0xff5fa2, 0xfacc15, 0x4ade80, 0x38bdf8].forEach((c) =>
        this._spawnParticles(ch.x, ch.y + 2, ch.z, c, 12, 11)
      );
      const lv = LEVELS[this.currentLevelIdx];
      const prevStars = this.save.stars[lv.id] || 0;
      if (data.stars > prevStars) this.save.stars[lv.id] = data.stars;
      const prevBest = this.save.bestTimes[lv.id];
      if (!prevBest || data.time < prevBest) this.save.bestTimes[lv.id] = Number(data.time.toFixed(2));
      this._persistSave();
      this._renderMenuCards();

      const starStr = "★".repeat(data.stars) + "☆".repeat(3 - data.stars);
      document.getElementById("resStars").textContent = starStr;
      document.getElementById("resTitle").textContent = `Level ${lv.num} Complete!`;
      document.getElementById("resTime").textContent = `${data.time.toFixed(2)}s (Par ${lv.parTime.toFixed(1)}s)`;
      document.getElementById("resFlips").textContent = String(data.flips);
      document.getElementById("resObjStatus").textContent = data.objectiveMet ? "✅ Objective Completed!" : "⚠️ Objective Missed (1★)";
      document.getElementById("resObjDesc").textContent = lv.objective;
      const nextBtn = document.getElementById("btnNextLevel");
      nextBtn.style.display = this.currentLevelIdx < LEVELS.length - 1 ? "" : "none";
      setTimeout(() => {
        if (this.physics.state === "finished" && !this.inMenu) {
          document.getElementById("resultOverlay").classList.remove("hidden");
        }
      }, 450);
    }
  }

  _showBanner(title, sub = "") {
    const el = document.getElementById("centerBanner");
    el.innerHTML = `<div class="cb-title">${title}</div>${sub ? `<div class="cb-sub">${sub}</div>` : ""}`;
    el.classList.add("show");
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.remove("show"), 2000);
  }

  _syncTruckMesh() {
    const ch = this.physics.chassis;
    const tr = this.physics.truck;
    const tm = this.truckMesh;

    tm.chassisGroup.position.set(ch.x, ch.y, ch.z);
    tm.chassisGroup.rotation.order = "YXZ";
    tm.chassisGroup.rotation.y = ch.yaw;
    tm.chassisGroup.rotation.z = ch.angle;
    tm.chassisGroup.rotation.x = ch.roll;

    for (let i = 0; i < this.physics.wheels.length; i++) {
      const w = this.physics.wheels[i];
      const asm = tm.wheelAssemblies[i];
      asm.axleGroup.position.set(w.worldX, w.worldY, w.worldZ);
      asm.axleGroup.rotation.order = "YXZ";
      asm.axleGroup.rotation.y = ch.yaw;
      asm.axleGroup.rotation.z = ch.angle;
      asm.axleGroup.rotation.x = ch.roll;
      asm.spinGroup.rotation.z = w.spin;

      // Animate articulated suspension strut compression!
      const stretch = Math.max(0.32, 1 - w.compression * 0.65);
      for (const strut of asm.struts) {
        strut.scale.y = stretch * tr.suspRest;
        strut.position.y = -stretch * tr.suspRest * 0.5;
      }
    }

    // Sync dynamic tiles
    for (const [tileId, rec] of this.tileMeshes) {
      const ts = this.physics.tileStates.get(tileId);
      if (!ts) continue;
      rec.mesh.position.y = rec.baseY + ts.fallY;
      rec.mesh.position.x = rec.baseX + ts.shake;
    }

    // Sync seesaws
    for (const ss of this.physics.seesaws) {
      const m = this.seesawMeshes.get(ss.id);
      if (m) m.rotation.z = ss.angle;
    }

    // Sync dynamic obstacles (logs, crates, boulders)
    for (const o of this.physics.obstacles) {
      const m = this.obstacleMeshes.get(o.id);
      if (!m) continue;
      if (o.type === "log") {
        const jx = o.shake ? (Math.random() - 0.5) * o.shake : 0;
        const jy = o.shake ? (Math.random() - 0.5) * o.shake * 0.6 : 0;
        m.position.set(o.x + jx, o.y + jy, o.zOffset || 0);
        m.rotation.z = o.rot;
      } else {
        m.position.set(o.x, o.y, o.zOffset || 0);
        m.rotation.z = o.rot;
      }
    }
  }

  _updateCamera(dt) {
    const ch = this.physics.chassis;
    const spd = Math.hypot(ch.vx, ch.vy);
    const zoomOut = Math.min(8.5, spd * 0.22 + (this.physics.airTime > 0.2 ? 3.5 : 0));

    let desiredPos, desiredLook;
    if (this.physics.splineMode && this.physics.splineMode.kind === "spiral") {
      // Sweeping 3D isometric follow during corkscrew spiral!
      const sp = this.physics.splineMode.def;
      desiredPos = new THREE.Vector3(sp.entryX - 10, ch.y + 13, sp.entryZ + 22);
      desiredLook = new THREE.Vector3(ch.x, ch.y + 1.2, ch.z);
    } else if (this.physics.splineMode && this.physics.splineMode.kind === "loop") {
      const lp = this.physics.splineMode.def;
      desiredPos = new THREE.Vector3(lp.entryX - 4, lp.entryY + lp.radius + 5, ch.z + 32);
      desiredLook = new THREE.Vector3(lp.entryX, lp.entryY + lp.radius, ch.z);
    } else {
      // Iconic Drive Mad isometric-side chase camera framing truck + upcoming ramps/gates!
      // Auto-adapt framing on portrait phones so the full truck + road ahead stay clearly centered
      const isPortrait = this.camera.aspect < 0.85;
      const lookAheadX = (isPortrait ? 1.8 : 4.0) + Math.min(isPortrait ? 2.2 : 4.2, Math.max(0, ch.vx * 0.16));
      const camZ = (isPortrait ? 29.5 : 21.0) + zoomOut;
      const camXOff = isPortrait ? -2.2 : -4.2;
      desiredPos = new THREE.Vector3(ch.x + camXOff, ch.y + (isPortrait ? 8.8 : 7.2) + zoomOut * 0.22, ch.z + camZ);
      desiredLook = new THREE.Vector3(ch.x + lookAheadX, ch.y + 1.0, ch.z);
    }

    const alpha = 1 - Math.exp(-6.5 * dt);
    this.camPos.lerp(desiredPos, alpha);
    this.camLook.lerp(desiredLook, alpha);
    this.camera.position.copy(this.camPos);
    if (this.camShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake * 1.4;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake * 1.2;
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }
    this.camera.lookAt(this.camLook);

    // Subtle dynamic FOV punch while boosting
    const targetPunch = this.physics.isBoosting ? 4 : 0;
    this.fovPunch += (targetPunch - this.fovPunch) * (1 - Math.exp(-5.5 * dt));
    const fov = 42 + this.fovPunch;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    // Move sun shadow frustum with truck
    this.sun.position.set(ch.x + 18, ch.y + 34, ch.z + 24);
    this.sun.target.position.set(ch.x, ch.y, ch.z);
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= (p.gravity ?? 22) * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.vr * dt;
      p.mesh.rotation.y += p.vr * dt;
      const sc = p.flame ? 0.75 + p.life * 1.6 : Math.max(0.05, p.life);
      p.mesh.scale.setScalar(sc);
    }
  }

  _updateHUD() {
    const p = this.physics;
    document.getElementById("hudSpeed").textContent = String(p.currentSpeedKmh);
    document.getElementById("hudFlips").textContent = String(p.flips);
    document.getElementById("hudTime").textContent = p.elapsed.toFixed(1) + "s";
    const dmgEl = document.getElementById("hudDamage");
    if (dmgEl) {
      if (p.damage > 0) {
        dmgEl.classList.remove("hidden");
        dmgEl.classList.toggle("crit", p.damage >= 65);
        dmgEl.textContent = `🔧 DMG ${Math.round(p.damage)}%`;
      } else {
        dmgEl.classList.add("hidden");
      }
    }

    const bFill = document.getElementById("boostFill");
    if (bFill) {
      bFill.style.width = Math.max(0, Math.min(100, p.boost)).toFixed(1) + "%";
      const gauge = document.getElementById("boostGauge");
      gauge.classList.toggle("firing", !!p.isBoosting);
      gauge.classList.toggle("full", p.boost >= 99.5 && !p.isBoosting);
      gauge.classList.toggle("low", p.boost < 15);
      document.getElementById("boostPct").textContent = String(Math.round(p.boost));
    }
    const tb = document.getElementById("tBoost");
    if (tb) {
      tb.style.setProperty("--boost", (Math.max(0, Math.min(100, p.boost)) / 100).toFixed(3));
      tb.classList.toggle("firing", !!p.isBoosting);
      tb.classList.toggle("empty", p.boost <= 0.5);
    }

    const objEl = document.getElementById("hudObjective");
    if (p.objectiveMet && p.level.objectiveType !== "finish" && p.level.objectiveType !== "smooth_climb" && p.level.objectiveType !== "collapse_run") {
      objEl.classList.add("done");
    }
    const lv = LEVELS[this.currentLevelIdx];
    const savedStars = this.save.stars[lv.id] || 0;
    document.getElementById("hudStars").textContent = "★".repeat(savedStars) + "☆".repeat(3 - savedStars);
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    // Drift voxel clouds gently
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 470) c.mesh.position.x = -50;
    }

    if (!this.paused && !this.inMenu) {
      this.physics.step(dt, this.input);
      this._syncTruckMesh();
      this._updateHUD();
      const spdRatio = Math.min(1, this.physics.currentSpeedKmh / 90);
      this.audio.updateEngine(spdRatio, this.input.gas, this.physics.state === "playing");
      this.audio.updateBoost(this.physics.isBoosting, spdRatio);
      this._spawnBoostFlames(dt);
      this._spawnDamageSmoke(dt);
    } else {
      this.audio.updateEngine(0, false, false);
      this.audio.updateBoost(false, 0);
    }

    this._updateParticles(dt);
    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _renderMenuCards() {
    // Total stars summary
    let totalStars = 0;
    for (const lv of LEVELS) totalStars += this.save.stars[lv.id] || 0;
    document.getElementById("totalStarsBadge").textContent = `★ ${totalStars} / ${LEVELS.length * 3}`;

    // Truck selector cards
    const tGrid = document.getElementById("truckGrid");
    tGrid.innerHTML = TRUCKS.map((t) => `
      <button type="button" class="truck-card ${t.id === this.currentTruckId ? "selected" : ""}" data-truck="${t.id}">
        <div class="tc-top">
          <strong>${t.name}</strong>
          <span class="tc-badge">${t.badge}</span>
        </div>
        <div class="tc-desc">${t.desc}</div>
      </button>
    `).join("");
    tGrid.querySelectorAll("[data-truck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.unlock();
        this.selectTruck(btn.dataset.truck);
      });
    });

    // Level selector cards
    const lGrid = document.getElementById("levelGrid");
    lGrid.innerHTML = LEVELS.map((lv, idx) => {
      const st = this.save.stars[lv.id] || 0;
      const bt = this.save.bestTimes[lv.id];
      return `
        <button type="button" class="level-card ${idx === this.currentLevelIdx ? "selected" : ""}" data-lv="${idx}">
          <div class="lc-top">
            <span class="lc-num">${lv.num}</span>
            <span class="lc-tag">${lv.tag}</span>
            <span class="lc-stars">${"★".repeat(st)}${"☆".repeat(3 - st)}</span>
          </div>
          <div class="lc-name">${lv.name}</div>
          <div class="lc-obj">🎯 ${lv.objectiveShort}</div>
          <div class="lc-meta">Par ${lv.parTime.toFixed(1)}s ${bt ? `· Best ${bt.toFixed(1)}s` : ""}</div>
        </button>
      `;
    }).join("");
    lGrid.querySelectorAll("[data-lv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.unlock();
        this.loadLevel(Number(btn.dataset.lv), false);
      });
    });
  }

  _bindUI() {
    // Keyboard controls
    const setKey = (code, down) => {
      if (code === "ArrowRight" || code === "KeyD" || code === "ArrowUp" || code === "KeyW") {
        this.input.gas = down;
        document.getElementById("tGas").classList.toggle("pressed", down);
      } else if (code === "ArrowLeft" || code === "KeyA" || code === "ArrowDown" || code === "KeyS") {
        this.input.brake = down;
        document.getElementById("tBrake").classList.toggle("pressed", down);
      } else if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
        this.input.boost = down;
        document.getElementById("tBoost")?.classList.toggle("pressed", down);
      }
    };

    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
      this.audio.unlock();
      if (e.code === "KeyR" && !this.inMenu) {
        e.preventDefault();
        this.restart();
        return;
      }
      if (e.code === "KeyM") {
        this._toggleMute();
        return;
      }
      if (e.code === "Escape" && !this.inMenu) {
        this._togglePause();
        return;
      }
      if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") e.preventDefault();
      setKey(e.code, true);
    });
    window.addEventListener("keyup", (e) => setKey(e.code, false));
    window.addEventListener("blur", () => {
      this.input.gas = false;
      this.input.brake = false;
      this.input.boost = false;
    });

    // Metallic touch pedals (multi-touch pointer events)
    const bindPedal = (id, key) => {
      const el = document.getElementById(id);
      const onDown = (e) => {
        e.preventDefault();
        this.audio.unlock();
        this.input[key] = true;
        el.classList.add("pressed");
      };
      const onUp = (e) => {
        e.preventDefault();
        this.input[key] = false;
        el.classList.remove("pressed");
      };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
      el.addEventListener("pointerleave", onUp);
    };
    bindPedal("tGas", "gas");
    bindPedal("tBrake", "brake");
    {
      const el = document.getElementById("tBoost");
      const onDown = (e) => {
        e.preventDefault();
        this.audio.unlock();
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        this.input.boost = true;
        el.classList.add("pressed");
      };
      const onUp = (e) => {
        e.preventDefault();
        this.input.boost = false;
        el.classList.remove("pressed");
      };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
      el.addEventListener("lostpointercapture", () => {
        this.input.boost = false;
        el.classList.remove("pressed");
      });
    }

    // Buttons
    document.getElementById("btnPlaySelected").addEventListener("click", () => {
      this.audio.unlock();
      this.loadLevel(this.currentLevelIdx, false);
    });
    document.getElementById("btnPause").addEventListener("click", () => this._togglePause());
    document.getElementById("btnResume").addEventListener("click", () => this._togglePause(false));
    document.getElementById("btnRestartHud").addEventListener("click", () => this.restart());
    document.getElementById("btnCrashRetry").addEventListener("click", () => this.restart());
    document.getElementById("btnPauseRestart").addEventListener("click", () => this.restart());
    document.getElementById("btnResRetry").addEventListener("click", () => this.restart());
    document.getElementById("btnNextLevel").addEventListener("click", () => {
      this.loadLevel(Math.min(this.currentLevelIdx + 1, LEVELS.length - 1), false);
    });

    const openMenu = () => {
      this.inMenu = true;
      this.paused = false;
      this.input.gas = false;
      this.input.brake = false;
      this.input.boost = false;
      this._renderMenuCards();
      document.getElementById("hud").classList.add("hidden");
      document.getElementById("pauseOverlay").classList.add("hidden");
      document.getElementById("resultOverlay").classList.add("hidden");
      document.getElementById("crashOverlay").classList.add("hidden");
      document.getElementById("menuOverlay").classList.remove("hidden");
    };
    document.getElementById("btnPauseMenu").addEventListener("click", openMenu);
    document.getElementById("btnResMenu").addEventListener("click", openMenu);
    document.getElementById("btnCrashMenu").addEventListener("click", openMenu);

    document.getElementById("btnMute").addEventListener("click", () => this._toggleMute());

    // Share Card Modal
    document.getElementById("btnShare").addEventListener("click", () => this._openShareModal());
    document.getElementById("btnCloseShare").addEventListener("click", () => {
      document.getElementById("shareOverlay").classList.add("hidden");
    });
    document.getElementById("btnCopyShare").addEventListener("click", async () => {
      const txt = document.getElementById("sharePreview").textContent;
      try {
        await navigator.clipboard.writeText(txt);
        document.getElementById("btnCopyShare").textContent = "✅ Copied!";
        setTimeout(() => (document.getElementById("btnCopyShare").textContent = "📋 Copy Result"), 1800);
      } catch (_) {}
    });

    // Bug Report Modal (Boring Hub parity)
    const openBug = () => {
      this.paused = true;
      document.getElementById("bugNote").value = "";
      document.getElementById("bugThanks").classList.add("hidden");
      document.getElementById("bugOverlay").classList.remove("hidden");
    };
    document.getElementById("btnBugHud").addEventListener("click", openBug);
    document.getElementById("btnBugMenu").addEventListener("click", openBug);
    document.getElementById("btnCloseBug").addEventListener("click", () => {
      document.getElementById("bugOverlay").classList.add("hidden");
      if (!this.inMenu) this.paused = false;
    });
    document.getElementById("bugForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = document.getElementById("bugNote").value.trim();
      if (!note) return;
      try {
        const list = JSON.parse(localStorage.getItem(BUG_KEY) || "[]");
        list.unshift({
          target: "voxel-drive",
          type: document.getElementById("bugType").value,
          note,
          level: LEVELS[this.currentLevelIdx].name,
          at: new Date().toISOString(),
        });
        localStorage.setItem(BUG_KEY, JSON.stringify(list.slice(0, 50)));
        const sent = list[0];
        if (window.BoringHubFeedback) window.BoringHubFeedback.send({ gameId: "voxel-drive", version: "1.3.0", category: sent.type, message: sent.note, level: sent.level, at: sent.at });
        else fetch("https://feedback.boring-hub.workers.dev/api/bug-report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameId: "voxel-drive", version: "1.3.0", message: sent.note }) }).catch(() => {});
      } catch (_) {}
      document.getElementById("bugThanks").classList.remove("hidden");
      document.getElementById("bugNote").value = "";
    });
  }

  _toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    document.getElementById("btnMute").textContent = this.audio.muted ? "🔇" : "🔊";
  }

  _togglePause(force) {
    if (this.inMenu || this.physics.state === "finished" || this.physics.state === "crashed") return;
    this.paused = typeof force === "boolean" ? force : !this.paused;
    document.getElementById("pauseOverlay").classList.toggle("hidden", !this.paused);
  }

  _openShareModal() {
    const lv = LEVELS[this.currentLevelIdx];
    const st = this.physics.starsEarned || this.save.stars[lv.id] || 0;
    const totalStars = LEVELS.reduce((acc, l) => acc + (this.save.stars[l.id] || 0), 0);
    const truck = TRUCKS.find((t) => t.id === this.currentTruckId) || TRUCKS[0];
    const text = [
      `🚚 Voxel Drive Chaos — Level ${lv.num}: ${lv.name}`,
      `${"⭐".repeat(st)}${"☆".repeat(3 - st)} · ${this.physics.elapsed.toFixed(2)}s · ${this.physics.flips} Flip${this.physics.flips === 1 ? "" : "s"}`,
      `Rig: ${truck.name} · Hub Progress: ${totalStars}/${LEVELS.length * 3} ★`,
      `Play at Boring Hub!`,
    ].join("\n");
    document.getElementById("sharePreview").textContent = text;
    document.getElementById("shareOverlay").classList.remove("hidden");
  }

  _syncAdFreeBadge() {
    const el = document.getElementById("adFreeBadge");
    try {
      const until = Number(localStorage.getItem(ADFREE_KEY) || 0);
      if (until > Date.now()) {
        const mins = Math.max(1, Math.ceil((until - Date.now()) / 60000));
        el.textContent = `✨ Ad-Free · ${mins}m left`;
        el.classList.add("active");
      }
    } catch (_) {}
  }

  _exposeQAHooks() {
    const api = {
      version: "1.3.0",
      levelCount: LEVELS.length,
      trucks: TRUCKS.map((t) => t.id),
      loadLevel: (numOrIdx) => {
        const idx = numOrIdx >= 1 && numOrIdx <= LEVELS.length ? numOrIdx - 1 : 0;
        this.loadLevel(idx, false);
      },
      selectTruck: (id) => this.selectTruck(id),
      setInput: (gas, brake, boost = false) => {
        this.input.gas = !!gas;
        this.input.brake = !!brake;
        this.input.boost = !!boost;
      },
      stepFrames: (n = 30, gas = true, brake = false, boost = false) => {
        this.inMenu = false;
        this.paused = false;
        document.getElementById("menuOverlay").classList.add("hidden");
        document.getElementById("hud").classList.remove("hidden");
        for (let i = 0; i < n; i++) {
          this.physics.step(1 / 60, { gas, brake, boost });
        }
        this._syncTruckMesh();
        this._updateHUD();
        this._updateCamera(0.5);
        this.renderer.render(this.scene, this.camera);
        return api.getState();
      },
      getState: () => ({
        inMenu: this.inMenu,
        levelId: LEVELS[this.currentLevelIdx].id,
        levelName: LEVELS[this.currentLevelIdx].name,
        truckId: this.currentTruckId,
        state: this.physics.state,
        x: Number(this.physics.chassis.x.toFixed(2)),
        y: Number(this.physics.chassis.y.toFixed(2)),
        z: Number(this.physics.chassis.z.toFixed(2)),
        speedKmh: this.physics.currentSpeedKmh,
        vx: Number(this.physics.chassis.vx.toFixed(2)),
        vy: Number(this.physics.chassis.vy.toFixed(2)),
        angle: Number(this.physics.chassis.angle.toFixed(3)),
        angVel: Number(this.physics.chassis.angVel.toFixed(2)),
        damage: this.physics.damage,
        logHopStreak: this.physics.logHopStreak,
        crashReason: this.physics.crashReason,
        logEvents: this.logEvents.slice(-12),
        boost: Number(this.physics.boost.toFixed(1)),
        isBoosting: this.physics.isBoosting,
        flips: this.physics.flips,
        starsEarned: this.physics.starsEarned,
        objectiveMet: this.physics.objectiveMet,
        splineMode: this.physics.splineMode ? this.physics.splineMode.kind : null,
        loopsCompleted: this.physics.loopsCompleted.size,
        spiralsCompleted: this.physics.spiralsCompleted.size,
        savedStars: this.save.stars,
      }),
      restart: () => this.restart(),
    };
    window.__VOXEL_DRIVE_QA__ = api;
    window.BoringHubHooks = {
      gameId: "voxel-drive",
      version: "1.3.0",
      bugReportEndpoint: "https://feedback.boring-hub.workers.dev/api/bug-report",
      getState: api.getState,
    };
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new VoxelDriveGame();
});
