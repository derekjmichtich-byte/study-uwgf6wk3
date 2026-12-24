import * as THREE from "./vendor/three.module.min.js";
import { TRUCKS, LEVELS, getLevelOverview } from "./levels.js";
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

function makeBumpTex(size, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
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

  const hazard = makeCanvasTex(128, (ctx) => {
    ctx.fillStyle = "#facc15";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#18181b";
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i - 112, 128);
      ctx.lineTo(i - 128, 128);
      ctx.closePath();
      ctx.fill();
    }
  });

  const asphalt = makeCanvasTex(128, (ctx) => {
    ctx.fillStyle = "#4b515c";
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const v = ((x * 13 + y * 29) % 19) - 9;
        ctx.fillStyle = "rgb(" + (74 + v) + "," + (79 + v) + "," + (88 + v) + ")";
        ctx.fillRect(x, y, 8, 8);
      }
    }
    ctx.fillStyle = "rgba(214, 174, 128, 0.16)";
    ctx.fillRect(0, 22, 128, 22);
    ctx.fillRect(0, 84, 128, 22);
    ctx.fillStyle = "#262b33";
    ctx.fillRect(0, 0, 128, 8);
    ctx.fillRect(0, 120, 128, 8);
    ctx.fillStyle = "#f59e0b";
    for (let x = 0; x < 128; x += 32) {
      ctx.fillRect(x + 4, 60, 18, 6);
    }
  }, 2, 1);

  const shuttle = makeCanvasTex(128, (ctx) => {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(0, 0, 128, 12);
    ctx.fillRect(0, 116, 128, 12);
    ctx.fillStyle = "#0ea5e9";
    for (let x = 8; x < 128; x += 32) {
      ctx.fillRect(x, 28, 14, 72);
    }
  });

    // High-res 512x512 PBR bump & detail maps for ULTRA Desktop mode (RTX 3050 4GB friendly)
  const asphalt512 = makeCanvasTex(512, (ctx, s) => {
    ctx.fillStyle = "#3f444e";
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const h = (((x * 37 + y * 73) ^ (x * 13)) & 31) - 15;
        const v = 64 + h;
        ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
    // Dusty warm canyon tire wear tracks
    ctx.fillStyle = "rgba(218, 165, 112, 0.14)";
    ctx.fillRect(0, 88, s, 96);
    ctx.fillRect(0, 328, s, 96);
    // Steel bridge edge curbs
    ctx.fillStyle = "#232830";
    ctx.fillRect(0, 0, s, 26);
    ctx.fillRect(0, s - 26, s, 26);
    ctx.fillStyle = "#d97706";
    for (let x = 16; x < s; x += 96) ctx.fillRect(x, s * 0.5 - 8, 56, 16);
  }, 2, 1);
  asphalt512.magFilter = THREE.LinearFilter;
  asphalt512.minFilter = THREE.LinearMipmapLinearFilter;

  const asphaltBump = makeBumpTex(512, (ctx, s) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const v = 110 + ((((x * 53 + y * 97) ^ (y * 19)) & 63) - 31);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 4, 4);
      }
    }
    // Transverse bridge expansion joints
    ctx.fillStyle = "#2a2a2a";
    for (let x = 0; x < s; x += 128) ctx.fillRect(x, 0, 5, s);
  }, 2, 1);

  const rockBump = makeBumpTex(512, (ctx, s) => {
    ctx.fillStyle = "#7a7a7a";
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      const band = 95 + ((y * 17) % 60);
      ctx.fillStyle = `rgb(${band},${band},${band})`;
      ctx.fillRect(0, y, s, 14);
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(0, y + 14, s, 2);
      const off = (y % 32 === 0) ? 0 : 24;
      for (let x = off; x < s; x += 48) ctx.fillRect(x, y, 2, 16);
    }
  });

  const canyonCliff = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = "#c27d52";
    ctx.fillRect(0, 0, s, s);
    const bands = ["#b86f44", "#cc895d", "#a65d38", "#d4986a", "#9c5432"];
    for (let y = 0; y < s; y += 16) {
      ctx.fillStyle = bands[(y / 16) % bands.length];
      ctx.fillRect(0, y, s, 16);
      ctx.fillStyle = "rgba(48, 22, 10, 0.28)";
      ctx.fillRect(0, y + 14, s, 2);
      const off = (y % 32 === 0) ? 0 : 16;
      for (let x = off; x < s; x += 32) ctx.fillRect(x, y, 2, 16);
    }
  });
  canyonCliff.magFilter = THREE.LinearFilter;
  canyonCliff.minFilter = THREE.LinearMipmapLinearFilter;

  const steelBump = makeBumpTex(256, (ctx, s) => {
    ctx.fillStyle = "#888888";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#d0d0d0";
    for (let y = 8; y < s; y += 32) {
      for (let x = 8; x < s; x += 32) {
        ctx.fillRect(x, y, 6, 6);
      }
    }
    ctx.fillStyle = "#404040";
    ctx.fillRect(0, 0, s, 3);
    ctx.fillRect(0, s - 3, s, 3);
  });

  return {
    grass, cliff, canyonCliff, ramp, speedZone, fragile, collapse, checker, crate,
    stair, loopStripe, spiralStripe, hazard, asphalt, asphalt512, asphaltBump,
    rockBump, steelBump, shuttle,
  };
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

  playRipApart() {
    this.beep(155, 0.14, "sawtooth", 0.20, 0);
    this.beep(78, 0.34, "square", 0.22, 0.02);
    this.beep(420, 0.08, "triangle", 0.14, 0.04);
    this.beep(290, 0.10, "sawtooth", 0.13, 0.09);
    this.beep(620, 0.07, "square", 0.09, 0.13);
    this.beep(95, 0.28, "sawtooth", 0.16, 0.16);
    if (!this.ctx || this.muted) return;
    try {
      const len = Math.floor(this.ctx.sampleRate * 0.32);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.value = 950;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.32);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch (_) {}
  }

  playCrusherSlam() {
    this.beep(88, 0.16, "sawtooth", 0.11, 0);
    this.beep(52, 0.22, "triangle", 0.12, 0.03);
  }

  playSpringLaunch() {
    this.beep(240, 0.08, "triangle", 0.14, 0);
    this.beep(480, 0.12, "triangle", 0.14, 0.06);
    this.beep(760, 0.14, "sine", 0.12, 0.12);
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

  const emMat = (color, emissive, emInt = 1.6, rough = 0.2, metal = 0.1) =>
    new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: emInt, roughness: rough, metalness: metal });
  const darkFrame = mat(0x1e242e, 0.55, 0.52);
  const cabMat = mat(spec.cabColor, spec.id === "voltWedge" ? 0.22 : 0.32, spec.id === "voltWedge" ? 0.88 : 0.45);
  const stripeMat = mat(spec.stripeColor, 0.35, 0.38);
  const bedMat = mat(spec.bedColor, 0.42, 0.32);
  const accentMat = mat(spec.accentColor, 0.32, 0.45);
  const glassMat = mat(0x112033, 0.12, 0.75);
  const lightMat = emMat(0xfffbeb, 0xfef08a, 1.9);
  const tailMat = emMat(0xff2a3c, 0xff1e33, 1.8);
  const cyanLedMat = emMat(0x67e8f9, 0x22d3ee, 2.2);
  const chromeMat = mat(0xe2e8f0, 0.16, 0.92);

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
  } else if (spec.id === "duneRipper") {
    box(3.1, 0.46, spec.chassisD * 0.88, cabMat, 0.05, 0.38, 0);
    box(1.35, 0.34, spec.chassisD * 0.82, stripeMat, 1.05, 0.52, 0);
    box(1.2, 0.26, spec.chassisD * 0.94, darkFrame, -0.95, 0.54, 0);
    for (const side of [-1, 1]) {
      box(0.14, 0.78, 0.14, darkFrame, 0.55, 0.88, side * 0.62);
      box(0.14, 0.78, 0.14, darkFrame, -0.55, 0.88, side * 0.62);
      box(1.25, 0.14, 0.14, darkFrame, 0.0, 1.26, side * 0.62);
      box(0.85, 0.12, 0.12, accentMat, -0.98, 0.92, side * 0.54);
    }
    box(1.1, 0.12, 1.26, stripeMat, -0.02, 1.28, 0);
    box(0.14, 0.16, 1.18, lightMat, 0.56, 1.38, 0);
    box(0.22, 0.26, 1.38, darkFrame, 1.72, 0.34, 0);
    box(0.1, 0.18, 0.26, lightMat, 1.76, 0.48, 0.44);
    box(0.1, 0.18, 0.26, lightMat, 1.76, 0.48, -0.44);
    box(0.12, 0.18, 0.28, tailMat, -1.62, 0.56, 0.46);
    box(0.12, 0.18, 0.28, tailMat, -1.62, 0.56, -0.46);
  } else if (spec.id === "apexRally") {
    box(3.45, 0.44, spec.chassisD, cabMat, 0, 0.32, 0);
    box(3.55, 0.14, spec.chassisD + 0.12, stripeMat, 0, 0.16, 0);
    box(2.7, 0.08, spec.chassisD + 0.08, cyanLedMat, 0, 0.06, 0);
    box(1.25, 0.16, 1.05, stripeMat, 1.02, 0.56, 0);
    box(1.48, 0.48, spec.chassisD - 0.24, cabMat, -0.05, 0.72, 0);
    box(0.16, 0.34, spec.chassisD - 0.34, glassMat, 0.68, 0.74, 0);
    box(1.05, 0.32, spec.chassisD - 0.18, glassMat, -0.05, 0.74, 0);
    box(0.12, 0.58, 0.10, darkFrame, -1.48, 0.78, 0.56);
    box(0.12, 0.58, 0.10, darkFrame, -1.48, 0.78, -0.56);
    box(0.52, 0.10, spec.chassisD + 0.24, stripeMat, -1.56, 1.08, 0);
    box(0.12, 0.14, 0.44, lightMat, 1.75, 0.40, 0.54);
    box(0.12, 0.14, 0.44, lightMat, 1.75, 0.40, -0.54);
    box(0.10, 0.16, spec.chassisD - 0.2, tailMat, -1.74, 0.44, 0);
  } else if (spec.id === "ironTank") {
    box(3.75, 0.68, spec.chassisD, cabMat, 0, 0.46, 0);
    for (const side of [-1, 1]) {
      box(3.85, 0.42, 0.28, stripeMat, 0, 0.24, side * (spec.chassisD * 0.52));
    }
    box(1.75, 0.58, 1.38, cabMat, -0.08, 1.08, 0);
    box(0.75, 0.22, 0.75, stripeMat, -0.25, 1.44, 0);
    box(1.65, 0.18, 0.18, stripeMat, 1.45, 1.12, 0.24);
    box(1.65, 0.18, 0.18, stripeMat, 1.45, 1.12, -0.24);
    box(0.45, 0.34, 0.34, darkFrame, -1.96, 0.56, 0.44);
    box(0.45, 0.34, 0.34, darkFrame, -1.96, 0.56, -0.44);
    box(0.12, 0.22, 0.22, cyanLedMat, -2.18, 0.56, 0.44);
    box(0.12, 0.22, 0.22, cyanLedMat, -2.18, 0.56, -0.44);
    box(0.12, 0.18, 0.32, lightMat, 1.90, 0.62, 0.54);
    box(0.12, 0.18, 0.32, lightMat, 1.90, 0.62, -0.54);
  } else if (spec.id === "voltWedge") {
    box(3.65, 0.58, spec.chassisD, cabMat, 0, 0.44, 0);
    box(3.72, 0.20, spec.chassisD + 0.08, stripeMat, 0, 0.18, 0);
    box(1.65, 0.54, spec.chassisD - 0.14, cabMat, 0.05, 0.96, 0);
    box(1.15, 0.32, spec.chassisD - 0.20, cabMat, -1.15, 0.84, 0);
    box(0.95, 0.34, spec.chassisD - 0.18, glassMat, 0.85, 0.92, 0);
    box(1.15, 0.34, spec.chassisD - 0.08, glassMat, 0.05, 0.96, 0);
    box(0.14, 0.14, spec.chassisD + 0.04, cyanLedMat, 1.84, 0.58, 0);
    box(0.12, 0.14, spec.chassisD + 0.04, tailMat, -1.84, 0.62, 0);
  } else if (spec.id === "nitroRig") {
    box(3.95, 0.54, spec.chassisD, bedMat, 0, 0.36, 0);
    box(1.55, 0.68, spec.chassisD - 0.22, cabMat, 1.15, 0.68, 0);
    box(1.58, 0.20, spec.chassisD - 0.16, stripeMat, 1.15, 0.66, 0);
    box(1.65, 1.24, spec.chassisD, cabMat, -0.35, 1.04, 0);
    box(1.68, 0.24, spec.chassisD + 0.04, stripeMat, -0.35, 0.72, 0);
    box(0.14, 0.48, spec.chassisD - 0.24, glassMat, 0.48, 1.28, 0);
    box(0.85, 0.44, spec.chassisD + 0.04, glassMat, -0.05, 1.28, 0);
    box(0.18, 0.62, spec.chassisD - 0.34, chromeMat, 1.96, 0.68, 0);
    box(0.28, 0.32, spec.chassisD + 0.16, chromeMat, 2.02, 0.24, 0);
    box(0.20, 1.85, 0.20, chromeMat, -1.18, 1.38, spec.chassisD * 0.52);
    box(0.20, 1.85, 0.20, chromeMat, -1.18, 1.38, -spec.chassisD * 0.52);
    box(0.26, 0.14, spec.chassisD + 0.04, chromeMat, 0.56, 1.62, 0);
    box(0.12, 0.22, 0.30, lightMat, 1.98, 0.54, 0.64);
    box(0.12, 0.22, 0.30, lightMat, 1.98, 0.54, -0.64);
    box(0.12, 0.22, 0.34, tailMat, -1.98, 0.42, 0.58);
    box(0.12, 0.22, 0.34, tailMat, -1.98, 0.42, -0.58);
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

// ---------- Main Game Class (v1.4.0 — STD/ULTRA RTX 3050 PBR + GLSL Bloom, 3D Chase, 27 Levels, 8 Vehicles, Rip-Apart) ----------
const CAM_MODE_KEY = "voxelDrive_camMode";
const GFX_MODE_KEY = "voxelDrive_gfxMode";

class VoxelDriveGame {
  constructor() {
    this.canvas = document.getElementById("glCanvas");
    this.textures = buildTextures();
    this.audio = new VoxelAudio();
    this.save = this._loadSave();

    this.currentTruckId = this.save.truckId || "hauler6x6";
    this.currentLevelIdx = Math.min(this.save.lastLevelIdx || 0, LEVELS.length - 1);
    this.cameraMode = this._loadCameraMode(); // "side" | "chase"
    this.gfxMode = this._loadGfxMode();       // "std" | "ultra"

    this.input = { gas: false, brake: false, boost: false };
    this.boostFlameTimer = 0;
    this.fovPunch = 0;
    this.camShake = 0;
    this.damageSmokeAccum = 0;
    this.dustAccum = 0;
    this.logEvents = [];
    this.paused = false;
    this.inMenu = true;
    this.inOverview = false;
    this.ripApartActive = false;

    this.particles = [];
    this.debrisParts = [];
    this.tileMeshes = new Map();
    this.seesawMeshes = new Map();
    this.platformMeshes = new Map();
    this.obstacleMeshes = new Map();
    this.clouds = [];
    this._crashOverlayTimer = null;
    this._finishOverlayTimer = null;

    this._initThree();
    this._initPostProcessing();
    this._initSkyAndBackdrop();
    this._applyGfxMode(this.gfxMode, false);
    this._bindUI();
    this._syncTogglePills();
    this._syncAdFreeBadge();
    this._renderMenuCards();
    this.loadLevel(this.currentLevelIdx, true, { skipOverview: true });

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

  _loadCameraMode() {
    try {
      const v = localStorage.getItem(CAM_MODE_KEY);
      if (v === "side" || v === "chase") return v;
    } catch (_) {}
    return "side";
  }

  _loadGfxMode() {
    try {
      const v = localStorage.getItem(GFX_MODE_KEY);
      if (v === "std" || v === "ultra") return v;
    } catch (_) {}
    const isNarrow = window.innerWidth < 900;
    const isCoarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    return (!isNarrow && !isCoarse) ? "ultra" : "std";
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.gfxMode === "ultra" ? 1.75 : 1.25));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc97848);
    this.scene.fog = new THREE.FogExp2(0xd88c58, 0.0046);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.4, 340);
    this.camPos = new THREE.Vector3(0, 10, 22);
    this.camLook = new THREE.Vector3(6, 2, 0);

    // Build procedural Golden-Hour Sunset PMREM Environment Map for realistic metallic reflections!
    this._buildGoldenHourEnvMap();

    // Warm golden-hour sunlit lighting rig (Mockup 1 & 2 palette)
    this.hemiLight = new THREE.HemisphereLight(0xffdfb0, 0x6b3e26, 1.05);
    this.scene.add(this.hemiLight);

    this.sun = new THREE.DirectionalLight(0xffd79e, 2.25);
    this.sun.position.set(28, 30, 22);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 135;
    const d = 34;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Cool twilight rim/fill light from opposite side for dramatic PBR vehicle sculpting
    this.rimLight = new THREE.DirectionalLight(0x7ab8ff, 0.65);
    this.rimLight.position.set(-22, 16, -24);
    this.scene.add(this.rimLight);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);
    this.debrisGroup = new THREE.Group();
    this.scene.add(this.debrisGroup);

    window.addEventListener("resize", () => this._onResize());
  }

  _buildGoldenHourEnvMap() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new THREE.Scene();

      const envSkyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0.72, 0.24, -0.65).normalize() },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vDir;
          uniform vec3 uSunDir;
          void main() {
            float y = vDir.y;
            vec3 zenith = vec3(0.11, 0.21, 0.42);
            vec3 midSky = vec3(0.62, 0.40, 0.34);
            vec3 horizon = vec3(0.99, 0.68, 0.34);
            vec3 ground = vec3(0.36, 0.20, 0.13);
            vec3 col = y >= 0.0
              ? mix(horizon, mix(midSky, zenith, smoothstep(0.18, 0.78, y)), smoothstep(0.0, 0.45, y))
              : mix(horizon * 0.78, ground, smoothstep(0.0, -0.45, y));
            float sunDot = max(dot(normalize(vDir), uSunDir), 0.0);
            col += vec3(1.0, 0.85, 0.55) * pow(sunDot, 20.0) * 0.9;
            col += vec3(1.0, 0.96, 0.82) * pow(sunDot, 160.0) * 3.2;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), envSkyMat));
      this.envRT = pmrem.fromScene(envScene, 0.03);
      this.scene.environment = this.envRT.texture;
      pmrem.dispose();
      envSkyMat.dispose();
    } catch (_) {
      this.envRT = null;
    }
  }

  _initPostProcessing() {
    // Self-contained GLSL Selective Bloom + Warm Sunset Grading / Vignette pass
    // Tuned for RTX 3050 4 GB VRAM: 1 full-res scene RT + 2 half-res bloom ping-pong RTs (~30 MB VRAM max)
    this.post = null;
    try {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const rw = Math.max(1, Math.floor(w * dpr));
      const rh = Math.max(1, Math.floor(h * dpr));
      const bw = Math.max(1, Math.floor(rw * 0.5));
      const bh = Math.max(1, Math.floor(rh * 0.5));

      const rtOpts = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
      };
      const sceneRT = new THREE.WebGLRenderTarget(rw, rh, { ...rtOpts, depthBuffer: true });
      const bloomRT1 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
      const bloomRT2 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });

      const quadGeo = new THREE.PlaneGeometry(2, 2);
      const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const baseVS = `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `;

      const brightMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: sceneRT.texture },
          uThreshold: { value: 0.78 },
        },
        vertexShader: baseVS,
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float uThreshold;
          varying vec2 vUv;
          void main() {
            vec4 c = texture2D(tDiffuse, vUv);
            float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
            float soft = smoothstep(uThreshold, uThreshold + 0.25, luma);
            // Also catch saturated cyan/blue/orange/red emissive highlights (headlights, underglow, jet flames)
            float peak = max(c.r, max(c.g, c.b));
            float satGlow = smoothstep(0.84, 1.0, peak) * 0.65;
            float w = clamp(max(soft, satGlow), 0.0, 1.0);
            gl_FragColor = vec4(c.rgb * w, 1.0);
          }
        `,
      });

      const blurFS = `
        uniform sampler2D tDiffuse;
        uniform vec2 uStep;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
          sum += texture2D(tDiffuse, vUv + uStep * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv - uStep * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv + uStep * 3.230769).rgb * 0.070270;
          sum += texture2D(tDiffuse, vUv - uStep * 3.230769).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `;

      const blurHMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: bloomRT1.texture },
          uStep: { value: new THREE.Vector2(1.4 / bw, 0) },
        },
        vertexShader: baseVS,
        fragmentShader: blurFS,
      });

      const blurVMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDiffuse: { value: bloomRT2.texture },
          uStep: { value: new THREE.Vector2(0, 1.4 / bh) },
        },
        vertexShader: baseVS,
        fragmentShader: blurFS,
      });

      const compositeMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tScene: { value: sceneRT.texture },
          tBloom: { value: bloomRT1.texture },
          uBloomStrength: { value: 0.62 },
        },
        vertexShader: baseVS,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tBloom;
          uniform float uBloomStrength;
          varying vec2 vUv;
          void main() {
            vec3 base = texture2D(tScene, vUv).rgb;
            vec3 bloom = texture2D(tBloom, vUv).rgb;
            vec3 col = base + bloom * uBloomStrength;
            // Subtle warm golden-hour color grade + gentle cinematic vignette
            col *= vec3(1.03, 1.005, 0.965);
            vec2 d = vUv - 0.5;
            float vig = 1.0 - dot(d, d) * 0.34;
            col *= clamp(vig, 0.72, 1.0);
            gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
          }
        `,
      });

      const quadMesh = new THREE.Mesh(quadGeo, brightMat);
      const quadScene = new THREE.Scene();
      quadScene.add(quadMesh);

      this.post = {
        sceneRT, bloomRT1, bloomRT2,
        quadCam, quadScene, quadMesh,
        brightMat, blurHMat, blurVMat, compositeMat,
        ok: true,
      };
    } catch (_) {
      this.post = null;
    }
  }

  _resizePost() {
    if (!this.post) return;
    const dpr = this.renderer.getPixelRatio();
    const rw = Math.max(1, Math.floor(window.innerWidth * dpr));
    const rh = Math.max(1, Math.floor(window.innerHeight * dpr));
    const bw = Math.max(1, Math.floor(rw * 0.5));
    const bh = Math.max(1, Math.floor(rh * 0.5));
    this.post.sceneRT.setSize(rw, rh);
    this.post.bloomRT1.setSize(bw, bh);
    this.post.bloomRT2.setSize(bw, bh);
    this.post.blurHMat.uniforms.uStep.value.set(1.4 / bw, 0);
    this.post.blurVMat.uniforms.uStep.value.set(0, 1.4 / bh);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    const maxDpr = this.gfxMode === "ultra" ? 1.75 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this._resizePost();
  }

  _applyGfxMode(mode, rebuildLevel = true) {
    this.gfxMode = mode === "ultra" ? "ultra" : "std";
    try { localStorage.setItem(GFX_MODE_KEY, this.gfxMode); } catch (_) {}

    const isUltra = this.gfxMode === "ultra";
    const maxDpr = isUltra ? 1.75 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMappingExposure = isUltra ? 1.12 : 1.04;

    if (this.envRT) {
      this.scene.environment = isUltra ? this.envRT.texture : null;
    }
    this.rimLight.intensity = isUltra ? 0.65 : 0.28;
    this.sun.intensity = isUltra ? 2.25 : 1.95;

    const shadowSz = isUltra ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== shadowSz) {
      this.sun.shadow.mapSize.set(shadowSz, shadowSz);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }

    this._resizePost();
    this._syncTogglePills();
    if (rebuildLevel && this.physics) {
      const keepMenu = this.inMenu;
      const keepOv = this.inOverview;
      const lv = LEVELS[this.currentLevelIdx];
      this._clearWorld();
      this._buildLevelMesh(lv);
      const spec = TRUCKS.find((t) => t.id === this.currentTruckId) || TRUCKS[0];
      this.truckObj = buildVoxelTruck(spec);
      this.worldGroup.add(this.truckObj.root);
      this.inMenu = keepMenu;
      this.inOverview = keepOv;
      this._syncTruckMesh();
    }
  }

  setCameraMode(mode) {
    this.cameraMode = mode === "chase" ? "chase" : "side";
    try { localStorage.setItem(CAM_MODE_KEY, this.cameraMode); } catch (_) {}
    this._syncTogglePills();
    if (!this.inMenu && !this.inOverview) {
      this._showBanner(
        this.cameraMode === "chase" ? "🎥 3D CHASE VIEW" : "📷 SIDE VIEW",
        this.cameraMode === "chase" ? "Behind-the-tailgate canyon view · Press C to switch" : "Classic elevated side view · Press C to switch"
      );
    }
  }

  _syncTogglePills() {
    const isChase = this.cameraMode === "chase";
    document.getElementById("camSegSide")?.classList.toggle("active", !isChase);
    document.getElementById("camSegChase")?.classList.toggle("active", isChase);

    const isUltra = this.gfxMode === "ultra";
    document.getElementById("gfxSegStd")?.classList.toggle("active", !isUltra);
    document.getElementById("gfxSegUltra")?.classList.toggle("ultra-on", isUltra);
    document.getElementById("gfxSegStdMenu")?.classList.toggle("active", !isUltra);
    document.getElementById("gfxSegUltraMenu")?.classList.toggle("ultra-on", isUltra);
  }

  _renderScene() {
    if (this.gfxMode === "ultra" && this.post && this.post.ok) {
      try {
        const p = this.post;
        // 1. Render 3D scene into sceneRT
        this.renderer.setRenderTarget(p.sceneRT);
        this.renderer.render(this.scene, this.camera);

        // 2. Bright-pass extract into bloomRT1
        p.quadMesh.material = p.brightMat;
        this.renderer.setRenderTarget(p.bloomRT1);
        this.renderer.render(p.quadScene, p.quadCam);

        // 3. Horizontal Gaussian blur -> bloomRT2
        p.quadMesh.material = p.blurHMat;
        this.renderer.setRenderTarget(p.bloomRT2);
        this.renderer.render(p.quadScene, p.quadCam);

        // 4. Vertical Gaussian blur -> bloomRT1
        p.quadMesh.material = p.blurVMat;
        this.renderer.setRenderTarget(p.bloomRT1);
        this.renderer.render(p.quadScene, p.quadCam);

        // 5. Final composite + warm sunset color grading & vignette to screen
        p.quadMesh.material = p.compositeMat;
        this.renderer.setRenderTarget(null);
        this.renderer.render(p.quadScene, p.quadCam);
        return;
      } catch (_) {
        this.post.ok = false;
        this.renderer.setRenderTarget(null);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  _initSkyAndBackdrop() {
    this.backdropGroup = new THREE.Group();
    this.scene.add(this.backdropGroup);

    // Radiant Golden-Hour Sunset Sky Dome (follows camera so horizon never clips)
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.76, 0.21, -0.61).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uSunDir;
        void main() {
          float y = vDir.y;
          vec3 zenith = vec3(0.10, 0.20, 0.42);
          vec3 mid = vec3(0.55, 0.37, 0.38);
          vec3 horizon = vec3(0.98, 0.67, 0.36);
          vec3 low = vec3(0.52, 0.28, 0.18);
          vec3 col = y >= 0.0
            ? mix(horizon, mix(mid, zenith, smoothstep(0.16, 0.72, y)), smoothstep(0.0, 0.38, y))
            : mix(horizon * 0.85, low, smoothstep(0.0, -0.35, y));
          float s = max(dot(normalize(vDir), uSunDir), 0.0);
          col += vec3(1.0, 0.78, 0.42) * pow(s, 10.0) * 0.55;
          col += vec3(1.0, 0.90, 0.65) * pow(s, 72.0) * 0.95;
          col += vec3(1.0, 0.98, 0.90) * smoothstep(0.9965, 0.9992, s) * 1.8;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(290, 28, 18), skyMat);
    this.scene.add(this.skyDome);

    // Layered Sunset Canyon Mesas & Stepped Cliffs (on BOTH sides so 3D Chase View & Side View look cinematic!)
    const mesaColors = [0xa95b38, 0xc17347, 0x8f472b, 0xd18554, 0x7a3a24];
    for (let i = -4; i < 40; i++) {
      const w = 15 + (Math.abs(i * 17) % 16);
      const h = 14 + (Math.abs(i * 23) % 24);
      const depth = 13 + (Math.abs(i * 11) % 12);
      const z = -26 - (Math.abs(i * 19) % 44);
      const x = i * 16 - 30;
      const mat = new THREE.MeshStandardMaterial({
        color: mesaColors[Math.abs(i) % mesaColors.length],
        roughness: 0.92,
        flatShading: true,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mat);
      base.position.set(x, h * 0.35 - 16, z);
      this.backdropGroup.add(base);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.42, depth * 0.78), mat);
      cap.position.set(x + (i % 2 === 0 ? 1.8 : -1.8), h * 0.74 - 16, z);
      this.backdropGroup.add(cap);
    }

    // Distant right-hand canyon cliffs (visible in 3D Chase View, far enough at z=+46..+72 never to block Side View!)
    for (let i = -2; i < 36; i += 2) {
      const w = 18 + (Math.abs(i * 13) % 14);
      const h = 16 + (Math.abs(i * 19) % 20);
      const z = 52 + (Math.abs(i * 7) % 26);
      const x = i * 18 - 10;
      const mat = new THREE.MeshStandardMaterial({
        color: mesaColors[(Math.abs(i) + 2) % mesaColors.length],
        roughness: 0.92,
        flatShading: true,
      });
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(w, h, 14), mat);
      ridge.position.set(x, h * 0.32 - 18, z);
      this.backdropGroup.add(ridge);
    }

    // Sunlit golden-rimmed puffy voxel clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffebd6,
      emissive: 0xd98a54,
      emissiveIntensity: 0.14,
      roughness: 0.95,
    });
    for (let i = 0; i < 22; i++) {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 3.4), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.8, 2.9), cloudMat);
      b2.position.set(0.6, 1.4, 0);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 2.5), cloudMat);
      b3.position.set(-2.3, 0.8, 0.2);
      cg.add(b1, b2, b3);
      cg.position.set(i * 22 - 40, 20 + (i % 4) * 5.0, -22 - (i % 3) * 16);
      this.backdropGroup.add(cg);
      this.clouds.push({ mesh: cg, speed: 0.38 + (i % 3) * 0.22 });
    }
  }

  _clearWorld() {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    while (this.particleGroup.children.length > 0) {
      this.particleGroup.remove(this.particleGroup.children[0]);
    }
    this._clearDebris();
    this.particles = [];
    this.tileMeshes.clear();
    this.seesawMeshes.clear();
    this.platformMeshes.clear();
    this.obstacleMeshes.clear();
  }

  _clearDebris() {
    while (this.debrisGroup.children.length > 0) {
      const child = this.debrisGroup.children[0];
      this.debrisGroup.remove(child);
    }
    this.debrisParts = [];
    this.ripApartActive = false;
  }

  _buildLevelMesh(level) {
    const trackW = 5.4;
    const isUltra = this.gfxMode === "ultra";

    // High-res PBR road & canyon materials (bump maps active in ULTRA mode!)
    const roadMat = new THREE.MeshStandardMaterial({
      map: isUltra ? this.textures.asphalt512 : this.textures.asphalt,
      bumpMap: isUltra ? this.textures.asphaltBump : null,
      bumpScale: isUltra ? 0.12 : 0,
      roughness: 0.72,
      metalness: 0.12,
    });
    const cliffMat = new THREE.MeshStandardMaterial({
      map: isUltra ? this.textures.canyonCliff : this.textures.cliff,
      bumpMap: isUltra ? this.textures.rockBump : null,
      bumpScale: isUltra ? 0.18 : 0,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rampMat = new THREE.MeshStandardMaterial({
      map: this.textures.ramp,
      bumpMap: isUltra ? this.textures.steelBump : null,
      bumpScale: isUltra ? 0.08 : 0,
      roughness: 0.48,
      metalness: 0.25,
    });
    const speedMat = new THREE.MeshStandardMaterial({ map: this.textures.speedZone, roughness: 0.62 });
    const fragileMat = new THREE.MeshStandardMaterial({ map: this.textures.fragile, roughness: 0.35, metalness: 0.18 });
    const collapseMat = new THREE.MeshStandardMaterial({ map: this.textures.collapse, roughness: 0.7 });
    const checkerMat = new THREE.MeshStandardMaterial({ map: this.textures.checker, roughness: 0.5 });
    const stairMat = new THREE.MeshStandardMaterial({ map: this.textures.stair, roughness: 0.65, metalness: 0.2 });
    const crateMat = new THREE.MeshStandardMaterial({ map: this.textures.crate, roughness: 0.75 });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazard,
      bumpMap: isUltra ? this.textures.steelBump : null,
      bumpScale: isUltra ? 0.06 : 0,
      roughness: 0.45,
      metalness: 0.35,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      bumpMap: isUltra ? this.textures.steelBump : null,
      bumpScale: isUltra ? 0.06 : 0,
      roughness: 0.36,
      metalness: 0.78,
    });
    const guardrailMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.42,
      metalness: 0.68,
    });

    // 1. Track Segments
    for (const s of level.segments) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const angle = Math.atan2(dy, dx);
      const cx = (s.x1 + s.x2) * 0.5;
      const cy = (s.y1 + s.y2) * 0.5;
      const cz = s.zOffset || 0;

      let topMat = roadMat;
      if (s.type === "ramp") topMat = rampMat;
      else if (s.type === "speedZone") topMat = speedMat;
      else if (s.type === "fragile") topMat = fragileMat;
      else if (s.type === "collapse") topMat = collapseMat;
      else if (s.type === "finish") topMat = checkerMat;
      else if (s.type === "stair") topMat = stairMat;

      const segGroup = new THREE.Group();
      segGroup.position.set(cx, cy, cz);

      const topH = (s.type === "fragile" || s.type === "collapse") ? 0.65 : 0.8;
      const topMesh = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, topH, trackW), topMat);
      topMesh.rotation.z = angle;
      topMesh.position.set(0, -topH * 0.5, 0);
      topMesh.receiveShadow = true;
      topMesh.castShadow = true;
      segGroup.add(topMesh);

      // Steel bridge side rails on long flat/ramp stretches (adds awesome depth in 3D Chase View!)
      if (len >= 5 && s.type !== "fragile" && s.type !== "collapse") {
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.16), guardrailMat);
          rail.rotation.z = angle;
          rail.position.set(0, 0.14, side * (trackW * 0.5 - 0.08));
          segGroup.add(rail);
        }
      }

      // Canyon cliff & steel trestle underbody
      if (s.type !== "fragile" && s.type !== "collapse") {
        const bodyH = 12;
        const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(len + 0.02, bodyH, trackW - 0.22), cliffMat);
        bodyMesh.rotation.z = angle;
        bodyMesh.position.set(0, -topH - bodyH * 0.5 + 0.05, 0);
        bodyMesh.receiveShadow = true;
        segGroup.add(bodyMesh);
      }

      this.worldGroup.add(segGroup);
      if (s.tileId) {
        this.tileMeshes.set(s.tileId, { mesh: segGroup, baseX: cx, baseY: cy });
      }
    }

    // 2. Finish Gate Arch
    const fz = level.finishZ || 0;
    const fy = level.finishY || 0;
    const gateGroup = new THREE.Group();
    gateGroup.position.set(level.finishX, fy, fz);

    const gateOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.25, roughness: 0.4, metalness: 0.2 });
    const gateWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    for (const side of [-1, 1]) {
      for (let b = 0; b < 6; b++) {
        const blk = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 1.15, 1.15),
          b % 2 === 0 ? gateOrange : gateWhite
        );
        blk.position.set(0, b * 1.15 + 0.58, side * (trackW * 0.5 + 0.5));
        blk.castShadow = true;
        gateGroup.add(blk);
      }
    }
    const spanCount = 7;
    const totalZ = trackW + 2.1;
    const stepZ = totalZ / spanCount;
    for (let i = 0; i < spanCount; i++) {
      const zc = -totalZ * 0.5 + stepZ * (i + 0.5);
      const topBlk = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.25, stepZ + 0.02),
        i % 2 === 0 ? gateOrange : gateWhite
      );
      topBlk.position.set(0, 6 * 1.15 + 0.62, zc);
      topBlk.castShadow = true;
      gateGroup.add(topBlk);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.55, totalZ - 0.4), checkerMat);
    banner.position.set(0, 6 * 1.15 + 1.48, 0);
    banner.castShadow = true;
    gateGroup.add(banner);
    this.worldGroup.add(gateGroup);

    // 3. Seesaws
    const beamMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.22 });
    const pivotMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5, metalness: 0.2 });
    for (const ss of (level.seesaws || [])) {
      const fulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 1.6, 4), pivotMat);
      fulcrum.rotation.y = Math.PI / 4;
      fulcrum.position.set(ss.x, ss.y - 1.15, 0);
      fulcrum.castShadow = true;
      this.worldGroup.add(fulcrum);

      const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 2.2), cliffMat);
      post.position.set(ss.x, ss.y - 7.8, 0);
      this.worldGroup.add(post);

      const beamGrp = new THREE.Group();
      beamGrp.position.set(ss.x, ss.y, 0);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(ss.length, 0.65, trackW * 0.92), beamMat);
      plank.position.set(0, -0.325, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      beamGrp.add(plank);
      const hub = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.72, trackW * 0.96), pivotMat);
      hub.position.set(0, -0.325, 0);
      beamGrp.add(hub);
      this.worldGroup.add(beamGrp);
      this.seesawMeshes.set(ss.id, beamGrp);
    }

    // 3b. Moving / Sliding Shuttle Platforms (v1.4.0)
    const shuttleMat = new THREE.MeshStandardMaterial({
      map: this.textures.shuttle,
      roughness: 0.42,
      metalness: 0.52,
    });
    const thrusterGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    for (let i = 0; i < (level.platforms || []).length; i++) {
      const p = level.platforms[i];
      const pw = p.width || 7.5;
      const pGrp = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.75, trackW * 0.94), shuttleMat);
      deck.position.set(0, -0.375, 0);
      deck.castShadow = true;
      deck.receiveShadow = true;
      pGrp.add(deck);
      for (const sx of [-pw * 0.36, pw * 0.36]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.38, trackW * 0.76), thrusterGlowMat);
        pod.position.set(sx, -0.92, 0);
        pGrp.add(pod);
      }
      pGrp.position.set(p.x1, p.y1, p.zOffset || 0);
      this.worldGroup.add(pGrp);
      this.platformMeshes.set(i, pGrp);
    }

    // 4. Obstacles (logs, crates, hurdles, boulders, + v1.4.0 pendulums, crushers, launchPads)
    const logMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    const hurdleMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5, metalness: 0.2 });
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x57534e,
      bumpMap: isUltra ? this.textures.rockBump : null,
      bumpScale: isUltra ? 0.22 : 0,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    });
    const chainMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.85 });
    const shadowDiscMat = new THREE.MeshBasicMaterial({ color: 0x090b10, transparent: true, opacity: 0.48, depthWrite: false });
    const launchGlowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.7,
      roughness: 0.25,
    });

    for (let i = 0; i < (level.obstacles || []).length; i++) {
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
      } else if (o.type === "pendulum") {
        // Tall yellow-and-black industrial steel gantry arch + segmented chain + massive jagged voxel boulder!
        const pz = o.zOffset || 0;
        const pivotY = o.pivotY || 9.2;
        const roadY = pivotY - (o.length || 7.4) - (o.radius || 1.4) - 0.35;
        const gantryH = pivotY - roadY + 2.2;
        const gantryGrp = new THREE.Group();
        gantryGrp.position.set(o.x, 0, pz);

        for (const side of [-1, 1]) {
          const zCol = side * (trackW * 0.5 + 0.95);
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, gantryH, 0.95), steelMat);
          col.position.set(0, roadY + gantryH * 0.5 - 1.2, zCol);
          col.castShadow = true;
          gantryGrp.add(col);
          // Hazard stripe footing & collar
          const collar = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.3, 1.12), hazardMat);
          collar.position.set(0, roadY + 0.7, zCol);
          gantryGrp.add(collar);
        }
        // Overhead yellow-and-black steel cross-beam
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.05, trackW + 3.0), hazardMat);
        topBeam.position.set(0, pivotY + 0.55, 0);
        topBeam.castShadow = true;
        gantryGrp.add(topBeam);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 8), steelMat);
        hub.rotation.x = Math.PI / 2;
        hub.position.set(0, pivotY, 0);
        gantryGrp.add(hub);
        this.worldGroup.add(gantryGrp);

        // Pivoting chain + chunky voxel wrecking boulder
        const armGrp = new THREE.Group();
        armGrp.position.set(o.x, pivotY, pz);
        const len = o.length || 7.4;
        const r = o.radius || 1.4;
        const linkCount = Math.max(6, Math.round((len - r * 0.7) / 0.62));
        for (let k = 0; k < linkCount; k++) {
          const ly = -(k + 0.5) * ((len - r * 0.6) / linkCount);
          const link = new THREE.Mesh(new THREE.BoxGeometry(k % 2 === 0 ? 0.30 : 0.18, 0.58, k % 2 === 0 ? 0.18 : 0.32), chainMat);
          link.position.set(0, ly, 0);
          link.castShadow = true;
          armGrp.add(link);
        }

        const ballGrp = new THREE.Group();
        ballGrp.position.set(0, -len, 0);
        const core = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), boulderMat);
        core.castShadow = true;
        core.receiveShadow = true;
        ballGrp.add(core);
        // Protruding jagged voxel rock chunks (Mockup 1 & 2 silhouette!)
        const chunkGeo = new THREE.BoxGeometry(r * 0.52, r * 0.52, r * 0.52);
        const dirs = [
          [1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1],
          [0.7,0.7,0.4], [-0.7,0.6,-0.5], [0.6,-0.7,-0.5], [-0.6,-0.6,0.6],
        ];
        for (const [dx, dy, dz] of dirs) {
          const ch = new THREE.Mesh(chunkGeo, boulderMat);
          ch.position.set(dx * r * 0.62, dy * r * 0.62, dz * r * 0.62);
          ch.rotation.set(dx * 0.9, dy * 1.1, dz * 0.7);
          ch.castShadow = true;
          ballGrp.add(ch);
        }
        armGrp.add(ballGrp);
        this.worldGroup.add(armGrp);

        // Moving road-shadow disc underneath boulder so timing is crystal clear!
        const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(r * 1.15, 16), shadowDiscMat);
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.set(o.x, roadY + 0.06, pz);
        this.worldGroup.add(shadowDisc);

        this.obstacleMeshes.set(i, { kind: "pendulum", armGrp, ballGrp, shadowDisc, roadY });
      } else if (o.type === "crusher") {
        // Hydraulic press gantry + vertical pistons + hazard slammer + glowing warning beacons!
        const cz = o.zOffset || 0;
        const roadY = o.roadY || 0;
        const cw = o.width || 3.4;
        const ch = o.height || 1.9;
        const stroke = o.stroke || 4.5;
        const topY = roadY + stroke + ch + 1.4;

        const frame = new THREE.Group();
        frame.position.set(o.x, 0, cz);
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.75, topY - roadY + 2, 0.75), steelMat);
          post.position.set(0, roadY + (topY - roadY) * 0.5 - 0.5, side * (trackW * 0.5 + 0.7));
          post.castShadow = true;
          frame.add(post);
        }
        const header = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.8, 1.0, trackW + 2.2), steelMat);
        header.position.set(0, topY, 0);
        header.castShadow = true;
        frame.add(header);
        this.worldGroup.add(frame);

        const pressGrp = new THREE.Group();
        pressGrp.position.set(o.x, roadY + stroke, cz);
        const head = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, trackW * 0.92), hazardMat);
        head.position.set(0, ch * 0.5, 0);
        head.castShadow = true;
        head.receiveShadow = true;
        pressGrp.add(head);
        for (const sx of [-cw * 0.28, cw * 0.28]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, stroke + 2.2, 8), steelMat);
          rod.position.set(sx, ch + (stroke + 2.2) * 0.5 - 0.2, 0);
          pressGrp.add(rod);
        }
        const beaconMat = new THREE.MeshStandardMaterial({
          color: 0xff3b30,
          emissive: 0xff2d20,
          emissiveIntensity: 0.4,
          roughness: 0.25,
        });
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(cw * 0.5, 0.34, trackW * 0.96), beaconMat);
        beacon.position.set(0, ch * 0.5, 0);
        pressGrp.add(beacon);
        this.worldGroup.add(pressGrp);

        this.obstacleMeshes.set(i, { kind: "crusher", pressGrp, beaconMat });
      } else if (o.type === "launchPad") {
        const lz = o.zOffset || 0;
        const lw = o.width || 4.2;
        const padGrp = new THREE.Group();
        padGrp.position.set(o.x, o.y, lz);
        const base = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.26, trackW * 0.86), steelMat);
        base.position.set(0, 0.13, 0);
        padGrp.add(base);
        const plate = new THREE.Mesh(new THREE.BoxGeometry(lw * 0.92, 0.28, trackW * 0.78), launchGlowMat);
        plate.position.set(0, 0.36, 0);
        padGrp.add(plate);
        this.worldGroup.add(padGrp);
        this.obstacleMeshes.set(i, { kind: "launchPad", plate });
      }
    }

    // 5. 360° Vertical Loops
    const loopTopMat = new THREE.MeshStandardMaterial({ map: this.textures.loopStripe, roughness: 0.55 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xff5fa2, roughness: 0.45 });
    for (const lp of (level.loops || [])) {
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

        const back = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.45, trackW * 0.82), cliffMat);
        back.position.set(0, -0.75, 0);
        grp.add(back);

        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.35, 0.18), railMat);
          rail.position.set(0, 0.16, side * (trackW * 0.42));
          grp.add(rail);
        }
        this.worldGroup.add(grp);
      }
      for (const sx of [-lp.radius, lp.radius]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, lp.radius + 8, 1.1), cliffMat);
        pillar.position.set(cx + sx, cy - (lp.radius + 8) * 0.5, lp.zShift * 0.5);
        this.worldGroup.add(pillar);
      }
    }

    // 6. 3D Helical Corkscrew Spirals
    const spiralTopMat = new THREE.MeshStandardMaterial({ map: this.textures.spiralStripe, roughness: 0.5 });
    for (const sp of (level.spirals || [])) {
      const steps = 64;
      const totalAngle = sp.turns * Math.PI * 2;
      const arcLen = Math.hypot(totalAngle * sp.radius, sp.totalRise);
      const segLen = arcLen / steps + 0.18;
      const slopeAngle = Math.atan2(sp.totalRise, totalAngle * sp.radius);
      const czCenter = sp.entryZ - sp.radius;

      for (let i = 0; i <= steps; i++) {
        const prog = i / steps;
        const phi = prog * totalAngle;
        const px = sp.entryX + sp.radius * Math.sin(phi);
        const pz = czCenter + sp.radius * Math.cos(phi);
        const py = sp.entryY + sp.totalRise * prog;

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

        const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.48, 0.22), railMat);
        rail.position.set(0, 0.2, trackW * 0.45);
        grp.add(rail);
        this.worldGroup.add(grp);
      }
    }

    // 7. Decorative desert pines / canyon boulders along track edge
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.85 });
    for (let i = 0; i < level.segments.length; i += 3) {
      const s = level.segments[i];
      if (s.type !== "grass" && s.type !== "finish") continue;
      if (s.x2 - s.x1 < 7) continue;
      const tx = (s.x1 + s.x2) * 0.5;
      const ty = (s.y1 + s.y2) * 0.5;
      const tz = (s.zOffset || 0) - trackW * 0.5 - 1.8;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.7, 0.52), trunkMat);
      trunk.position.y = 0.85;
      trunk.castShadow = true;
      const crown1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 2.0), leafMat);
      crown1.position.y = 2.3;
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.0, 1.25), leafMat);
      crown2.position.y = 3.35;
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
    const isUltra = this.gfxMode === "ultra";
    this.boostFlameTimer = isUltra ? 0.016 : 0.026;
    const ch = p.chassis;
    const tr = p.truck;
    const cosA = Math.cos(ch.angle), sinA = Math.sin(ch.angle);
    const cosY = Math.cos(ch.yaw), sinY = Math.sin(ch.yaw);
    const back = tr.chassisW * 0.5 + 0.18;
    const lx = -back * cosA, ly = -back * sinA;
    const bx = ch.x + lx * cosY;
    const by = ch.y + ly + 0.35;
    const bz = ch.z - lx * sinY;
    // Blue-core + orange-gold turbo jet flame palette (blooms brilliantly in ULTRA!)
    const palette = [0x38e8ff, 0x60f0ff, 0xffb02e, 0xff7a1a, 0xfff4c2];
    const sides = isUltra ? [-1, 0, 1] : [-1, 1];
    for (const side of sides) {
      const color = side === 0 ? 0x38e8ff : palette[Math.floor(Math.random() * palette.length)];
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: isUltra ? 2.4 : 1.1,
        roughness: 0.3,
      });
      const sz = side === 0 ? 0.56 : 0.44;
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), mat);
      const zSide = side * tr.chassisD * 0.32;
      m.position.set(bx - zSide * sinY + (Math.random() - 0.5) * 0.16, by + (Math.random() - 0.5) * 0.2, bz + zSide * cosY);
      this.particleGroup.add(m);
      const jet = 8.5 + Math.random() * 6;
      this.particles.push({
        mesh: m,
        vx: ch.vx - cosA * cosY * jet + (Math.random() - 0.5) * 1.4,
        vy: ch.vy - sinA * jet + (Math.random() - 0.5) * 1.4 + 0.4,
        vz: sinY * cosA * jet + side * (Math.random() * 1.1),
        vr: (Math.random() - 0.5) * 16,
        life: 0.30 + Math.random() * 0.18,
        flame: true,
        gravity: 1.5,
      });
    }
  }

  _spawnTireDust(dt) {
    const p = this.physics;
    if (!p || p.state !== "playing" || p.prevGrounded === 0) return;
    const spd = Math.abs(p.chassis.vx);
    if (spd < 5.5) return;
    const isUltra = this.gfxMode === "ultra";
    this.dustAccum += dt * (isUltra ? 18 : 7);
    while (this.dustAccum >= 1) {
      this.dustAccum -= 1;
      const ch = p.chassis;
      const mat = new THREE.MeshStandardMaterial({ color: 0xd6b08a, roughness: 1, transparent: true, opacity: 0.55 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), mat);
      m.position.set(ch.x - 1.5 + (Math.random() - 0.5) * 0.6, ch.y - 0.7, ch.z + (Math.random() - 0.5) * 1.8);
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: ch.vx * 0.15 - 1.5 - Math.random() * 2,
        vy: 1.4 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 1.8,
        vr: (Math.random() - 0.5) * 5,
        life: 0.45 + Math.random() * 0.3,
        gravity: -1.2,
      });
    }
  }

  _spawnParticles(x, y, z, color, count = 12, speed = 8, emissive = false) {
    const isUltra = this.gfxMode === "ultra";
    const finalCount = isUltra ? Math.round(count * 1.35) : count;
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: emissive ? color : 0x000000,
      emissiveIntensity: emissive ? (isUltra ? 2.4 : 1.1) : 0,
      roughness: 0.55,
    });
    const geo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
    for (let i = 0; i < finalCount; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.8, y + (Math.random() - 0.5) * 0.8, z + (Math.random() - 0.5) * 0.8);
      m.castShadow = isUltra;
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed * 2,
        vy: Math.random() * speed + 2.5,
        vz: (Math.random() - 0.5) * speed * 1.3,
        vr: (Math.random() - 0.5) * 14,
        life: 0.65 + Math.random() * 0.55,
      });
    }
  }

  _spawnRipApartDebris(data) {
    // High-speed truck rip-apart destruction (Mockup 2):
    // Hides intact vehicle & explodes into flying knobby wheels, axle, cab, hood, bed, bumpers & blooming sparks!
    this._clearDebris();
    this.ripApartActive = true;
    if (this.truckObj && this.truckObj.root) {
      this.truckObj.root.visible = false;
    }

    const ch = this.physics.chassis;
    const spec = TRUCKS.find((t) => t.id === this.currentTruckId) || TRUCKS[0];
    const isUltra = this.gfxMode === "ultra";
    const baseVx = (data.impactVx != null ? data.impactVx : ch.vx) * 0.72;
    const baseVy = Math.max(7.5, (data.impactVy || 8.5));

    const cabMat = new THREE.MeshStandardMaterial({ color: spec.cabColor, roughness: 0.32, metalness: 0.45 });
    const bedMat = new THREE.MeshStandardMaterial({ color: spec.bedColor, roughness: 0.4, metalness: 0.35 });
    const accMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.3, metalness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.65 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.82 });

    const addPart = (mesh, ox, oy, oz, vxExtra, vyExtra, vzExtra, radius = 0.55) => {
      mesh.position.set(ch.x + ox, ch.y + oy, ch.z + oz);
      mesh.rotation.set(Math.random() * 2, Math.random() * 2, ch.angle);
      mesh.castShadow = true;
      this.debrisGroup.add(mesh);
      this.debrisParts.push({
        mesh,
        vx: baseVx + vxExtra,
        vy: baseVy + vyExtra,
        vz: vzExtra,
        vrx: (Math.random() - 0.5) * 11,
        vry: (Math.random() - 0.5) * 11,
        vrz: (Math.random() - 0.5) * 13,
        radius,
        bounce: 0.48,
      });
    };

    // 1. Detached knobby wheels (2 per axle -> 4 or 6 wheels flying & bouncing!)
    const wheelCount = (spec.axles || [-1.3, 1.3]).length;
    for (let a = 0; a < wheelCount; a++) {
      const ax = spec.axles[a];
      for (const side of [-1, 1]) {
        const wg = new THREE.Group();
        const tire = new THREE.Mesh(
          new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 12),
          tireMat
        );
        tire.rotation.x = Math.PI / 2;
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(spec.wheelRadius * 0.5, spec.wheelRadius * 0.5, spec.wheelWidth + 0.04, 8),
          rimMat
        );
        rim.rotation.x = Math.PI / 2;
        wg.add(tire, rim);
        addPart(
          wg,
          ax,
          -0.35,
          side * (spec.chassisD * 0.55),
          (ax < 0 ? -4.5 : 5.5) + (Math.random() - 0.5) * 4,
          2.0 + Math.random() * 5.5,
          side * (3.2 + Math.random() * 4.0),
          spec.wheelRadius
        );
      }
    }

    // 2. Detached Axle bar
    const axleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, spec.chassisD * 1.15, 8), darkMat);
    axleBar.rotation.x = Math.PI / 2;
    addPart(axleBar, -0.4, -0.2, 0.3, -3.5, 4.5, 2.2, 0.35);

    // 3. Detached Cab shell
    const cab = new THREE.Mesh(new THREE.BoxGeometry(spec.chassisW * 0.44, 0.98, spec.chassisD * 0.88), cabMat);
    addPart(cab, 0.2, 0.85, 0, -2.0 + Math.random() * 4, 5.2, (Math.random() - 0.5) * 4.5, 0.65);

    // 4. Detached Hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(spec.chassisW * 0.38, 0.46, spec.chassisD * 0.84), accMat);
    addPart(hood, 1.0, 0.55, 0.2, 4.5 + Math.random() * 3.5, 6.2, 1.8, 0.45);

    // 5. Detached Rear Bed / Frame
    const bed = new THREE.Mesh(new THREE.BoxGeometry(spec.chassisW * 0.52, 0.58, spec.chassisD * 0.9), bedMat);
    addPart(bed, -1.1, 0.45, -0.2, -5.2 - Math.random() * 3, 3.8, -2.4, 0.55);

    // 6. Front & Rear Bumpers + Rollbar / Exhaust
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, spec.chassisD * 1.02), darkMat);
    addPart(bumper, 1.6, 0.1, 0, 6.5, 3.2, -1.6, 0.3);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.35, 8), rimMat);
    addPart(stack, -0.3, 1.1, -0.6, -2.5, 7.2, -3.0, 0.3);

    // 7. Micro-voxel shrapnel chunks
    const chunkCount = isUltra ? 26 : 14;
    const chunkGeo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
    const mats = [cabMat, bedMat, accMat, darkMat];
    for (let i = 0; i < chunkCount; i++) {
      const m = new THREE.Mesh(chunkGeo, mats[i % mats.length]);
      addPart(
        m,
        (Math.random() - 0.5) * 2.4,
        (Math.random() - 0.2) * 1.4,
        (Math.random() - 0.5) * 1.6,
        (Math.random() - 0.5) * 14,
        2 + Math.random() * 9,
        (Math.random() - 0.5) * 9,
        0.2
      );
    }

    // 8. Blooming fiery sparks & impact dust cloud
    this._spawnParticles(ch.x, ch.y + 0.4, ch.z, 0xffb02e, isUltra ? 28 : 16, 13, true);
    this._spawnParticles(ch.x, ch.y + 0.4, ch.z, 0xfff0a8, isUltra ? 18 : 10, 15, true);
    this._spawnParticles(ch.x, ch.y + 0.2, ch.z, 0x94a3b8, isUltra ? 14 : 8, 7, false);
  }

  _updateDebris(dt) {
    if (!this.debrisParts.length) return;
    for (const d of this.debrisParts) {
      d.vy -= 24 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.vrx * dt;
      d.mesh.rotation.y += d.vry * dt;
      d.mesh.rotation.z += d.vrz * dt;

      // Road bounce so detached wheels roll & bounce convincingly across the bridge!
      const surf = this.physics ? this.physics.sampleSurface(d.mesh.position.x, d.mesh.position.y + 1.5, d.mesh.position.z) : null;
      if (surf && d.mesh.position.y - d.radius < surf.y) {
        d.mesh.position.y = surf.y + d.radius;
        if (d.vy < -1.5) {
          d.vy = -d.vy * d.bounce;
          d.vx *= 0.82;
          d.vz *= 0.82;
        } else {
          d.vy = 0;
          d.vx *= 0.94;
          d.vz *= 0.92;
        }
      }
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
    const hoodY = ch.y + sinA * 1.1 + 0.75;
    while (this.damageSmokeAccum >= 1) {
      this.damageSmokeAccum -= 1;
      const dark = this.physics.damage >= 65 ? 0x262626 : 0x64748b;
      const mat = new THREE.MeshStandardMaterial({ color: dark, roughness: 1, transparent: true, opacity: 0.75 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), mat);
      m.position.set(hoodX + (Math.random() - 0.5) * 0.4, hoodY, ch.z + (Math.random() - 0.5) * 0.5);
      this.particleGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: ch.vx * 0.25 + (Math.random() - 0.5) * 1.6,
        vy: 2.2 + Math.random() * 2.0,
        vz: (Math.random() - 0.5) * 1.2,
        vr: (Math.random() - 0.5) * 5,
        life: 0.55 + Math.random() * 0.35,
        gravity: -1.5,
      });
    }
  }

  // ---------- Pre-Level Overview Overlay ----------
  _buildOverviewSVG(level) {
    const segs = level.segments || [];
    const minX = Math.min(0, ...segs.map((s) => s.x1));
    const maxX = Math.max(level.finishX + 10, ...segs.map((s) => s.x2));
    const ys = segs.flatMap((s) => [s.y1, s.y2]);
    const minY = Math.min(-2, ...ys);
    const maxY = Math.max(12, ...ys) + 4;
    const W = 520, H = 92, padX = 16, padY = 12;
    const sx = (x) => padX + ((x - minX) / Math.max(1, maxX - minX)) * (W - padX * 2);
    const sy = (y) => H - padY - ((y - minY) / Math.max(1, maxY - minY)) * (H - padY * 2);

    const lines = segs.map((s) => {
      let stroke = "#94a3b8";
      if (s.type === "ramp") stroke = "#fbbf24";
      else if (s.type === "collapse" || s.type === "fragile") stroke = "#fb923c";
      else if (s.type === "finish") stroke = "#4ade80";
      return `<line x1="${sx(s.x1).toFixed(1)}" y1="${sy(s.y1).toFixed(1)}" x2="${sx(s.x2).toFixed(1)}" y2="${sy(s.y2).toFixed(1)}" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round"/>`;
    }).join("");

    const markers = [];
    for (const o of (level.obstacles || [])) {
      const mx = sx(o.x).toFixed(1);
      if (o.type === "pendulum") {
        const py = sy(o.pivotY || 9).toFixed(1);
        const by = sy((o.pivotY || 9) - (o.length || 7)).toFixed(1);
        markers.push(`<line x1="${mx}" y1="${py}" x2="${mx}" y2="${by}" stroke="#facc15" stroke-width="1.6" stroke-dasharray="2 2"/><circle cx="${mx}" cy="${by}" r="4.5" fill="#f97316" stroke="#fff" stroke-width="1"/>`);
      } else if (o.type === "crusher") {
        const ry = sy((o.roadY || 0) + 3.2).toFixed(1);
        markers.push(`<rect x="${(Number(mx) - 4).toFixed(1)}" y="${(Number(ry) - 5).toFixed(1)}" width="8" height="7" rx="1.5" fill="#f43f5e" stroke="#fde047" stroke-width="1"/>`);
      } else if (o.type === "launchPad") {
        const ly = sy((o.y || 0) + 0.5).toFixed(1);
        markers.push(`<polygon points="${mx},${(Number(ly) - 6).toFixed(1)} ${(Number(mx) - 4).toFixed(1)},${ly} ${(Number(mx) + 4).toFixed(1)},${ly}" fill="#22d3ee"/>`);
      } else if (o.type === "log") {
        const ly = sy((o.y || 0) + 0.5).toFixed(1);
        markers.push(`<circle cx="${mx}" cy="${ly}" r="3" fill="#d97706"/>`);
      }
    }
    for (const p of (level.platforms || [])) {
      markers.push(`<line x1="${sx(p.x1).toFixed(1)}" y1="${sy(p.y1).toFixed(1)}" x2="${sx(p.x2).toFixed(1)}" y2="${sy(p.y2).toFixed(1)}" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="4 3"/>`);
    }
    const fx = sx(level.finishX).toFixed(1);
    const fy = sy(level.finishY || 0).toFixed(1);
    markers.push(`<line x1="${fx}" y1="${fy}" x2="${fx}" y2="${(Number(fy) - 18).toFixed(1)}" stroke="#4ade80" stroke-width="2"/><polygon points="${fx},${(Number(fy) - 18).toFixed(1)} ${(Number(fx) + 10).toFixed(1)},${(Number(fy) - 14).toFixed(1)} ${fx},${(Number(fy) - 10).toFixed(1)}" fill="#4ade80"/>`);

    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Course elevation and hazard profile">
      <defs><linearGradient id="ovBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#17284a"/><stop offset="100%" stop-color="#0a1326"/></linearGradient></defs>
      <rect width="${W}" height="${H}" rx="10" fill="url(#ovBg)"/>
      ${lines}
      ${markers.join("")}
    </svg>`;
  }

  _showOverview(level) {
    const ov = getLevelOverview(level);
    this.inOverview = true;
    this.input.gas = false;
    this.input.brake = false;
    this.input.boost = false;

    document.getElementById("ovTitle").textContent = `${level.num} · ${level.name}`;
    const diffEl = document.getElementById("ovDiff");
    diffEl.textContent = ov.difficulty;
    diffEl.className = `ov-diff ${ov.difficulty}`;
    document.getElementById("ovMeta").innerHTML =
      `<span>📏 ${ov.lengthM}m</span><span>⏱ Par ${ov.parTime}s</span><span>🎯 ${level.objectiveShort}</span>`;
    document.getElementById("ovProfileWrap").innerHTML = this._buildOverviewSVG(level);
    document.getElementById("ovHazards").innerHTML = (ov.hazards || []).length
      ? ov.hazards.map((h) => `<span class="ov-pill">${h.icon} ${h.label}</span>`).join("")
      : `<span class="ov-pill">🏁 Clean Sprint</span>`;
    document.getElementById("ovTip").textContent = `💡 ${ov.tip}`;
    document.getElementById("overviewOverlay").classList.remove("hidden");
  }

  _dismissOverview() {
    if (!this.inOverview) return;
    this.inOverview = false;
    document.getElementById("overviewOverlay").classList.add("hidden");
    const lv = LEVELS[this.currentLevelIdx];
    this._showBanner(`LEVEL ${lv.num}: ${lv.name}`, lv.objective);
  }

  loadLevel(idx, keepMenu = false, opts = {}) {
    clearTimeout(this._crashOverlayTimer);
    clearTimeout(this._finishOverlayTimer);

    this.currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    this.save.lastLevelIdx = this.currentLevelIdx;
    this._persistSave();

    const level = LEVELS[this.currentLevelIdx];
    const truck = TRUCKS.find((t) => t.id === this.currentTruckId) || TRUCKS[0];

    this._clearWorld();
    this._buildLevelMesh(level);
    this.truckObj = buildVoxelTruck(truck);
    this.worldGroup.add(this.truckObj.root);

    this.physics = new VoxelPhysics(level, truck, (ev, data) => this._onPhysicsEvent(ev, data));

    // Snap camera immediately to new level
    if (this.cameraMode === "chase") {
      this.camPos.set(level.startX - 10.2, level.startY + 4.8, 0.8);
      this.camLook.set(level.startX + 14.0, level.startY + 1.8, 0);
    } else {
      this.camPos.set(level.startX - 3.5, level.startY + 8.5, 22);
      this.camLook.set(level.startX + 4.5, level.startY + 1.0, 0);
    }

    // Update HUD text
    document.getElementById("hudLevelTitle").textContent = `${level.num} · ${level.name}`;
    document.getElementById("hudObjective").textContent = `🎯 ${level.objectiveShort}`;
    document.getElementById("hudObjective").classList.remove("done", "warn");
    document.getElementById("hudFlips").textContent = "0";
    document.getElementById("hudSpeed").textContent = "0";
    document.getElementById("hudTime").textContent = "0.0s";
    this.camShake = 0;
    this.damageSmokeAccum = 0;
    this.dustAccum = 0;
    this.logEvents = [];
    const dmgEl = document.getElementById("hudDamage");
    if (dmgEl) { dmgEl.classList.add("hidden"); dmgEl.classList.remove("crit"); }

    document.getElementById("resultOverlay").classList.add("hidden");
    document.getElementById("crashOverlay").classList.add("hidden");
    document.getElementById("pauseOverlay").classList.add("hidden");
    document.getElementById("overviewOverlay").classList.add("hidden");
    this.paused = false;
    this.inOverview = false;

    if (!keepMenu) {
      this.inMenu = false;
      document.getElementById("menuOverlay").classList.add("hidden");
      document.getElementById("hud").classList.remove("hidden");
      if (!opts.skipOverview) {
        this._showOverview(level);
      } else {
        this._showBanner(`LEVEL ${level.num}: ${level.name}`, level.objective);
      }
    }
    this._syncTruckMesh();
  }

  selectTruck(id) {
    if (!TRUCKS.some((t) => t.id === id)) return;
    this.currentTruckId = id;
    this.save.truckId = id;
    this._persistSave();
    this._renderMenuCards();
    this.loadLevel(this.currentLevelIdx, this.inMenu, { skipOverview: true });
  }

  restart() {
    this.loadLevel(this.currentLevelIdx, false, { skipOverview: true });
  }

  _onPhysicsEvent(ev, data) {
    const ch = this.physics.chassis;
    if (ev === "flip") {
      this.audio.playFlip();
      this._showBanner(`🔥 ${data.kind}!`, `Total Flips: ${data.total}${data.boostBonus ? ` · ⚡ +${data.boostBonus}% Boost` : ""}`);
      this._spawnParticles(ch.x, ch.y, ch.z, 0xfacc15, 16, 9, true);
    } else if (ev === "boost_full") {
      this.audio.playBoostRecharge();
    } else if (ev === "crate_smash") {
      this.audio.playCrate();
      this._spawnParticles(data.x, data.y, ch.z, 0xd99346, 10, 8);
    } else if (ev === "land") {
      this.audio.playLand();
      this._spawnParticles(ch.x, ch.y - 0.8, ch.z, 0xd6b08a, 8, 5);
    } else if (ev === "crusher_slam") {
      const dist = Math.abs(ch.x - data.x);
      if (dist < 28) {
        this.camShake = Math.max(this.camShake, Math.max(0.1, (1 - dist / 28) * 0.45));
        this._spawnParticles(data.x, data.y + 0.2, data.z ?? 0, 0xf97316, 8, 7, true);
      }
    } else if (ev === "spring_launch") {
      this.audio.playFlip();
      this._showBanner("🚀 SPRING LAUNCH!", "Hold Gas to Backflip or Brake to stabilize!");
      this._spawnParticles(data.x, data.y + 0.4, data.z ?? 0, 0x22d3ee, 18, 11, true);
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
      this._spawnParticles(data.x, data.y + 0.45, data.z ?? ch.z, 0xfef08a, 5, 5.5, true);
      const title = (data.streak || 1) >= 2 ? `🪵 RHYTHM HOP ×${data.streak}!` : "🪵 CLEAN HOP!";
      this._showBanner(title, `${data.kmh} km/h · Sweet-spot air!`);
    } else if (ev === "log_slam") {
      this.logEvents.push({ ev, ...data });
      this.audio.playLogSlam();
      this.camShake = Math.max(this.camShake, 0.58);
      this._spawnParticles(data.x, data.y + 0.4, data.z ?? ch.z, 0xf97316, 16, 11, true);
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
      this._spawnParticles(ch.x, ch.y, ch.z, 0xff5fa2, 18, 10, true);
    } else if (ev === "spiral_complete") {
      this.audio.playFlip();
      this._showBanner("🌀 CORKSCREW CLEARED!", "Drop in to the finish gate!");
      this._spawnParticles(ch.x, ch.y, ch.z, 0x06b6d4, 18, 10, true);
    } else if (ev === "crash") {
      if (data.ripApart) {
        if (typeof this.audio.playRipApart === "function") this.audio.playRipApart();
        else this.audio.playCrash();
        this.camShake = Math.max(this.camShake, 0.95);
        this._spawnRipApartDebris(data);
        this._showBanner("💥 RIPPED APART!", data.reason);
      } else {
        this.audio.playCrash();
        this.camShake = Math.max(this.camShake, 0.5);
        this._spawnParticles(ch.x, ch.y, ch.z, 0xff5fa2, 20, 11, true);
        this._spawnParticles(ch.x, ch.y, ch.z, 0xffd23f, 14, 9, true);
      }
      document.getElementById("crashReason").textContent = data.reason;
      const delayMs = data.ripApart ? 1150 : 450;
      clearTimeout(this._crashOverlayTimer);
      this._crashOverlayTimer = setTimeout(() => {
        if (this.physics.state === "crashed" && !this.inMenu) {
          document.getElementById("crashOverlay").classList.remove("hidden");
        }
      }, delayMs);
    } else if (ev === "finish") {
      this.audio.playFinish();
      [0xff5fa2, 0xfacc15, 0x4ade80, 0x38bdf8].forEach((c) =>
        this._spawnParticles(ch.x, ch.y + 2, ch.z, c, 12, 11, true)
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
      clearTimeout(this._finishOverlayTimer);
      this._finishOverlayTimer = setTimeout(() => {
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
    this._bannerTimer = setTimeout(() => el.classList.remove("show"), 1850);
  }

  _syncTruckMesh() {
    const p = this.physics;
    const ch = p.chassis;
    const obj = this.truckObj;

    obj.root.position.set(ch.x, ch.y, ch.z);
    obj.root.rotation.order = "YXZ";
    obj.root.rotation.y = ch.yaw;
    obj.root.rotation.z = ch.angle;

    for (let i = 0; i < obj.wheelAssemblies.length; i++) {
      const wa = obj.wheelAssemblies[i];
      const pw = p.wheels && p.wheels[i];
      const comp = pw ? (pw.compression || 0) : 0;
      const offY = -p.truck.suspRest * (1 - comp * 0.78);
      wa.axleGroup.position.set(wa.ax, offY, 0);
      wa.spinGroup.rotation.z = pw ? (pw.spin || pw.spinAngle || 0) : 0;
      if (wa.struts) {
        const len = Math.max(0.28, -offY);
        const midY = offY * 0.5;
        for (const st of wa.struts) {
          st.position.y = midY;
          st.scale.y = len;
        }
      }
    }

    // Sync collapsing & fragile tiles
    for (const [id, rec] of this.tileMeshes.entries()) {
      const ts = p.tileStates.get(id);
      if (!ts) continue;
      rec.mesh.visible = !ts.fallen;
      rec.mesh.position.y = rec.baseY + ts.fallY;
      rec.mesh.position.x = rec.baseX + ts.shake;
    }

    // Sync seesaws
    for (const ss of p.seesaws) {
      const m = this.seesawMeshes.get(ss.id);
      if (m) m.rotation.z = ss.angle;
    }

    // Sync moving shuttle platforms
    for (let i = 0; i < (p.platforms || []).length; i++) {
      const pl = p.platforms[i];
      const m = this.platformMeshes.get(i);
      if (m) m.position.set(pl.px, pl.py, pl.zOffset || 0);
    }

    // Sync dynamic obstacles (logs, crates, boulders, pendulums, crushers, launchPads)
    for (const o of p.obstacles) {
      const m = this.obstacleMeshes.get(o.id);
      if (!m) continue;
      if (o.type === "pendulum" && m.kind === "pendulum") {
        m.armGrp.rotation.z = o.theta;
        m.ballGrp.rotation.y += 0.012;
        const hAbove = Math.max(0, o.by - m.roadY);
        m.shadowDisc.position.x = o.bx;
        const sc = Math.max(0.42, 1.15 - hAbove * 0.09);
        m.shadowDisc.scale.setScalar(sc);
      } else if (o.type === "crusher" && m.kind === "crusher") {
        m.pressGrp.position.y = o.pressY;
        m.beaconMat.emissiveIntensity = o.warning ? 2.8 : 0.35;
      } else if (o.type === "launchPad" && m.kind === "launchPad") {
        m.plate.position.y = 0.36 + (o.popTimer > 0 ? Math.sin(o.popTimer * 18) * 0.45 + 0.35 : 0);
      } else if (o.type === "log") {
        const jx = o.shake ? (Math.random() - 0.5) * o.shake : 0;
        const jy = o.shake ? (Math.random() - 0.5) * o.shake * 0.6 : 0;
        m.position.set(o.x + jx, o.y + jy, o.zOffset || 0);
        m.rotation.z = o.rot;
      } else if (m.position) {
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
    let baseFov = 42;

    if (this.physics.splineMode && this.physics.splineMode.kind === "spiral") {
      const sp = this.physics.splineMode.def;
      desiredPos = new THREE.Vector3(sp.entryX - 10, ch.y + 13, sp.entryZ + 22);
      desiredLook = new THREE.Vector3(ch.x, ch.y + 1.2, ch.z);
    } else if (this.physics.splineMode && this.physics.splineMode.kind === "loop") {
      const lp = this.physics.splineMode.def;
      desiredPos = new THREE.Vector3(lp.entryX - 4, lp.entryY + lp.radius + 5, ch.z + 32);
      desiredLook = new THREE.Vector3(lp.entryX, lp.entryY + lp.radius, ch.z);
    } else if (this.cameraMode === "chase") {
      // Dynamic Behind-The-Tailgate 3D Chase Camera (Mockup 1 framing!)
      baseFov = 56;
      const pullBack = 9.8 + Math.min(3.4, spd * 0.10);
      const camH = 4.35 + Math.min(1.8, this.physics.airTime * 1.4);
      desiredPos = new THREE.Vector3(ch.x - pullBack, ch.y + camH, ch.z + 0.55);
      desiredLook = new THREE.Vector3(ch.x + 15.0 + spd * 0.22, ch.y + 1.85, ch.z);
    } else {
      // Classic Elevated Side-Isometric Camera (Mockup 2 framing!)
      const isPortrait = this.camera.aspect < 0.85;
      const lookAheadX = (isPortrait ? 1.8 : 4.0) + Math.min(isPortrait ? 2.2 : 4.2, Math.max(0, ch.vx * 0.16));
      const camZ = (isPortrait ? 29.5 : 21.0) + zoomOut;
      const camXOff = isPortrait ? -2.2 : -4.2;
      desiredPos = new THREE.Vector3(ch.x + camXOff, ch.y + (isPortrait ? 8.8 : 7.2) + zoomOut * 0.22, ch.z + camZ);
      desiredLook = new THREE.Vector3(ch.x + lookAheadX, ch.y + 1.0, ch.z);
    }

    const alpha = 1 - Math.exp(-(this.cameraMode === "chase" ? 7.8 : 6.5) * dt);
    this.camPos.lerp(desiredPos, alpha);
    this.camLook.lerp(desiredLook, alpha);
    this.camera.position.copy(this.camPos);
    if (this.camShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake * 1.5;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake * 1.3;
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }
    this.camera.lookAt(this.camLook);

    // Keep sky dome centered on camera
    if (this.skyDome) this.skyDome.position.copy(this.camera.position);

    // Dynamic FOV punch while boosting (stronger in 3D Chase!)
    const targetPunch = this.physics.isBoosting ? (this.cameraMode === "chase" ? 8 : 4.5) : 0;
    this.fovPunch += (targetPunch - this.fovPunch) * (1 - Math.exp(-5.5 * dt));
    const fov = baseFov + this.fovPunch;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    // Move tight player-following sun shadow frustum with truck
    this.sun.position.set(ch.x + 24, ch.y + 30, ch.z + 20);
    this.sun.target.position.set(ch.x + 4, ch.y, ch.z);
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
      const sc = p.flame ? 0.72 + p.life * 1.7 : Math.max(0.05, p.life);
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
      tb.classList.toggle("full", p.boost >= 99.5 && !p.isBoosting);
      tb.classList.toggle("empty", p.boost < 8);
    }

    const objEl = document.getElementById("hudObjective");
    const lv = LEVELS[this.currentLevelIdx];
    if (lv.objectiveType === "speed_limit" && p.inSpeedZone) {
      objEl.textContent = `🚦 SPEED ZONE: ${p.currentSpeedKmh} / 45 km/h`;
    } else if (lv.objectiveType === "smash_crates") {
      objEl.textContent = `📦 Crates: ${p.cratesSmashed} / ${lv.targetCrates}`;
      if (p.cratesSmashed >= lv.targetCrates) objEl.classList.add("done");
    } else if (lv.objectiveType === "flip" || lv.objectiveType === "flip_par") {
      objEl.textContent = `↻ Flips: ${p.flips} / ${lv.targetFlips}`;
      if (p.flips >= lv.targetFlips) objEl.classList.add("done");
    } else if (lv.objectiveType === "seesaw_balance") {
      objEl.textContent = `⚖️ Seesaws: ${p.seesawsCrossed.size} / ${lv.targetSeesaws}`;
      if (p.seesawsCrossed.size >= lv.targetSeesaws) objEl.classList.add("done");
    } else if (lv.objectiveType === "loop") {
      objEl.textContent = p.loopsCompleted.size ? "✅ 360° Loop Cleared!" : "🌀 Complete the 360° Loop";
      if (p.loopsCompleted.size) objEl.classList.add("done");
    } else if (lv.objectiveType === "spiral") {
      objEl.textContent = p.spiralsCompleted.size ? "✅ Corkscrew Cleared!" : "🌀 Climb the 3D Spiral";
      if (p.spiralsCompleted.size) objEl.classList.add("done");
    }

    const saved = this.save.stars[lv.id] || 0;
    document.getElementById("hudStars").textContent = "★".repeat(saved) + "☆".repeat(3 - saved);
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Drift clouds gently
    for (const c of this.clouds) {
      c.mesh.position.x -= c.speed * dt;
      if (c.mesh.position.x < -80) c.mesh.position.x = 460;
    }

    if (!this.paused && !this.inMenu && !this.inOverview && this.physics) {
      this.physics.step(dt, this.input);
      this._spawnBoostFlames(dt);
      this._spawnTireDust(dt);
      this._spawnDamageSmoke(dt);
      this._syncTruckMesh();
      this._updateHUD();
      this.audio.updateEngine(this.physics.currentSpeedKmh, this.input.gas, this.physics.state === "playing", this.physics.isBoosting);
    } else {
      // Even in menu or overview, animate swinging boulders & shuttles live in the background!
      if (this.physics && (this.inOverview || this.inMenu)) {
        this.physics.worldTime += dt;
        this.physics._stepPlatforms(dt);
        this.physics._stepDynamicHazards(dt, false);
        this._syncTruckMesh();
      }
      this.audio.updateEngine(0, false, false, false);
    }

    this._updateParticles(dt);
    this._updateDebris(dt);
    this._updateCamera(dt);
    this._renderScene();
  }

  // ---------- UI & Garage Rendering ----------
  _renderMenuCards() {
    const totalStars = Object.values(this.save.stars).reduce((a, b) => a + b, 0);
    document.getElementById("totalStarsBadge").textContent = `★ ${totalStars} / ${LEVELS.length * 3}`;

    // 8-Vehicle PBR Garage with Speed, Torque, Armor & Boost stat bars (Mockup 3!)
    const tGrid = document.getElementById("truckGrid");
    tGrid.innerHTML = TRUCKS.map((t) => {
      const st = t.stats || { speed: 6, torque: 6, armor: 6, boost: 6 };
      const hex = "#" + (t.cabColor >>> 0).toString(16).padStart(6, "0");
      const bar = (lbl, val) => `
        <div class="tc-stat">
          <div class="tc-stat-lbl"><span>${lbl}</span><span>${val}/10</span></div>
          <div class="tc-bar"><div class="tc-fill" style="width:${Math.min(100, val * 10)}%"></div></div>
        </div>`;
      return `
        <button type="button" class="truck-card ${t.id === this.currentTruckId ? "selected" : ""}" data-truck="${t.id}">
          <div class="tc-top">
            <div class="tc-head">
              <span class="tc-swatch" style="background:${hex}"></span>
              <strong>${t.name}</strong>
            </div>
            <span class="tc-badge">${t.badge}</span>
          </div>
          <div class="tc-desc">${t.desc}</div>
          <div class="tc-stats">
            ${bar("SPEED", st.speed)}
            ${bar("TORQUE", st.torque)}
            ${bar("ARMOR", st.armor)}
            ${bar("BOOST", st.boost)}
          </div>
        </button>`;
    }).join("");
    tGrid.querySelectorAll("[data-truck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.audio.unlock();
        this.selectTruck(btn.dataset.truck);
      });
    });

    // 27 Level selector cards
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
      if (this.inOverview && (e.code === "Space" || e.code === "Enter" || e.code === "ArrowRight" || e.code === "KeyD" || e.code === "KeyW" || e.code === "ArrowUp")) {
        e.preventDefault();
        this._dismissOverview();
        if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "KeyW" || e.code === "ArrowUp") setKey(e.code, true);
        return;
      }
      if (e.code === "KeyC" && !this.inMenu) {
        e.preventDefault();
        this.setCameraMode(this.cameraMode === "chase" ? "side" : "chase");
        return;
      }
      if (e.code === "KeyU") {
        e.preventDefault();
        this._applyGfxMode(this.gfxMode === "ultra" ? "std" : "ultra", true);
        return;
      }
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
        if (this.inOverview) {
          this._dismissOverview();
        } else {
          this._togglePause();
        }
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

    // Metallic touch pedals
    const bindPedal = (id, key) => {
      const el = document.getElementById(id);
      const onDown = (e) => {
        e.preventDefault();
        this.audio.unlock();
        if (this.inOverview && key === "gas") this._dismissOverview();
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
      if (el) {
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
    }

    // Camera & Graphics Toggles
    document.getElementById("btnCamMode")?.addEventListener("click", () => {
      this.audio.unlock();
      this.setCameraMode(this.cameraMode === "chase" ? "side" : "chase");
    });
    const toggleGfx = () => {
      this.audio.unlock();
      this._applyGfxMode(this.gfxMode === "ultra" ? "std" : "ultra", true);
    };
    document.getElementById("btnGfxMode")?.addEventListener("click", toggleGfx);
    document.getElementById("btnGfxModeMenu")?.addEventListener("click", toggleGfx);

    // Pre-Level Overview controls
    document.getElementById("btnOverviewStart")?.addEventListener("click", () => {
      this.audio.unlock();
      this._dismissOverview();
    });
    document.getElementById("btnHudOverview")?.addEventListener("click", () => {
      this.audio.unlock();
      this._showOverview(LEVELS[this.currentLevelIdx]);
    });

    // Core buttons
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
      this.inOverview = false;
      this.paused = false;
      this.input.gas = false;
      this.input.brake = false;
      this.input.boost = false;
      this._renderMenuCards();
      document.getElementById("hud").classList.add("hidden");
      document.getElementById("pauseOverlay").classList.add("hidden");
      document.getElementById("resultOverlay").classList.add("hidden");
      document.getElementById("crashOverlay").classList.add("hidden");
      document.getElementById("overviewOverlay").classList.add("hidden");
      document.getElementById("menuOverlay").classList.remove("hidden");
    };
    document.getElementById("btnPauseMenu").addEventListener("click", openMenu);
    document.getElementById("btnResMenu").addEventListener("click", openMenu);
    document.getElementById("btnCrashMenu").addEventListener("click", openMenu);
    document.getElementById("btnOverviewMenu")?.addEventListener("click", openMenu);

    document.getElementById("btnMute").addEventListener("click", () => this._toggleMute());

    // Share Card Modal
    document.getElementById("btnShare").addEventListener("click", () => this._openShareModal());
    document.getElementById("btnCloseShare").addEventListener("click", () => {
      document.getElementById("shareOverlay").classList.add("hidden");
    });
    document.getElementById("btnCopyShare").addEventListener("click", async () => {
      const txt = document.getElementById("sharePreview").textContent;
      try { await navigator.clipboard.writeText(txt); } catch (_) {}
      document.getElementById("btnCopyShare").textContent = "✅ Copied!";
      setTimeout(() => (document.getElementById("btnCopyShare").textContent = "📋 Copy Result"), 1600);
    });

    // Bug Report Modal
    const openBug = () => {
      this.paused = !this.inMenu;
      document.getElementById("bugThanks").classList.add("hidden");
      document.getElementById("bugNote").value = "";
      document.getElementById("bugOverlay").classList.remove("hidden");
    };
    document.getElementById("btnBugMenu").addEventListener("click", openBug);
    document.getElementById("btnBugHud").addEventListener("click", openBug);
    document.getElementById("btnCloseBug").addEventListener("click", () => {
      document.getElementById("bugOverlay").classList.add("hidden");
      this.paused = false;
    });
    document.getElementById("bugForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const note = document.getElementById("bugNote").value.trim();
      if (!note) return;
      const type = document.getElementById("bugType").value;
      const lv = LEVELS[this.currentLevelIdx];
      const entry = {
        id: "VD-" + Date.now().toString(36),
        game: "Voxel Drive Chaos",
        version: "1.4.0",
        level: lv.num + " " + lv.name,
        truck: this.currentTruckId,
        type,
        note,
        at: new Date().toISOString(),
      };
      try {
        const list = JSON.parse(localStorage.getItem(BUG_KEY) || "[]");
        list.unshift(entry);
        localStorage.setItem(BUG_KEY, JSON.stringify(list.slice(0, 50)));
      } catch (_) {}
      if (window.BoringHubFeedback && typeof window.BoringHubFeedback.submit === "function") {
        window.BoringHubFeedback.submit(entry).catch(() => {});
      }
      document.getElementById("bugThanks").classList.remove("hidden");
      setTimeout(() => {
        document.getElementById("bugOverlay").classList.add("hidden");
        this.paused = false;
      }, 950);
    });
  }

  _togglePause(force) {
    if (this.inMenu || this.inOverview) return;
    this.paused = typeof force === "boolean" ? force : !this.paused;
    document.getElementById("pauseOverlay").classList.toggle("hidden", !this.paused);
  }

  _toggleMute() {
    const m = this.audio.toggleMute();
    document.getElementById("btnMute").textContent = m ? "🔇" : "🔊";
  }

  _syncAdFreeBadge() {
    try {
      const until = Number(localStorage.getItem(ADFREE_KEY) || 0);
      const badge = document.getElementById("adFreeBadge");
      if (until > Date.now()) {
        badge.textContent = "✨ Ad-Free Pass Active";
        badge.classList.add("active");
      }
    } catch (_) {}
  }

  _openShareModal() {
    const lv = LEVELS[this.currentLevelIdx];
    const p = this.physics;
    const tr = TRUCKS.find((t) => t.id === this.currentTruckId) || TRUCKS[0];
    const stars = "★".repeat(p.starsEarned) + "☆".repeat(3 - p.starsEarned);
    const card = [
      `🚚 Voxel Drive Chaos v1.4.0 — Level ${lv.num}`,
      `${stars} · ${p.elapsed.toFixed(2)}s (Par ${lv.parTime}s)`,
      `Rig: ${tr.name} · Flips: ${p.flips} · Mode: ${this.cameraMode === "chase" ? "3D Chase" : "Side View"} (${this.gfxMode.toUpperCase()})`,
      `Play free on Boring Hub!`,
    ].join("\n");
    document.getElementById("sharePreview").textContent = card;
    document.getElementById("shareOverlay").classList.remove("hidden");
  }

  _exposeQAHooks() {
    const api = {
      loadLevel: (idx, opts = {}) => this.loadLevel(idx, false, opts),
      dismissOverview: () => this._dismissOverview(),
      selectTruck: (id) => this.selectTruck(id),
      setCameraMode: (mode) => this.setCameraMode(mode),
      setGfxMode: (mode) => this._applyGfxMode(mode, true),
      triggerRipApartTest: () => {
        if (!this.physics) return;
        this.physics._triggerCrash("Wiped out by a swinging boulder!", {
          ripApart: true,
          impactX: this.physics.chassis.x + 1,
          impactY: this.physics.chassis.y + 0.5,
          impactVx: 14,
          impactVy: 10.5,
        });
      },
      stepSim: (frames, { gas = false, brake = false, boost = false } = {}) => {
        if (this.inOverview) this._dismissOverview();
        for (let i = 0; i < frames; i++) {
          this.physics.step(1 / 60, { gas, brake, boost });
          this._spawnBoostFlames(1 / 60);
          this._updateParticles(1 / 60);
          this._updateDebris(1 / 60);
        }
        this._syncTruckMesh();
        this._updateHUD();
        this._updateCamera(0.5);
        this._renderScene();
        return api.getState();
      },
      getState: () => ({
        inMenu: this.inMenu,
        inOverview: this.inOverview,
        cameraMode: this.cameraMode,
        gfxMode: this.gfxMode,
        postActive: !!(this.gfxMode === "ultra" && this.post && this.post.ok),
        envMapActive: !!this.scene.environment,
        debrisCount: this.debrisParts.length,
        ripApartActive: this.ripApartActive,
        levelCount: LEVELS.length,
        truckCount: TRUCKS.length,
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
      version: "1.4.0",
      bugReportEndpoint: "https://feedback.boring-hub.workers.dev/api/bug-report",
      getState: api.getState,
    };
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new VoxelDriveGame();
});
