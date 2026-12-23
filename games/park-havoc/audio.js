// Park Havoc — Procedural Web Audio SFX Engine
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.noiseBuf = this._makeNoise(2.0);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _makeNoise(sec) {
    const len = Math.floor(this.ctx.sampleRate * sec);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(type, f0, f1, dur, vol = 0.2, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, filterType, freq, q, vol = 0.25, delay = 0, freqEnd = null) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, t);
    if (freqEnd) flt.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
    flt.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 0.4, dur + 0.04);
  }

  playUiClick() {
    this._tone("triangle", 620, 880, 0.055, 0.09);
  }

  playJump(isMech = false) {
    if (isMech) {
      this._noise(0.18, "bandpass", 600, 1.5, 0.16, 0, 1400);
      this._tone("sawtooth", 90, 190, 0.16, 0.14);
    } else {
      this._tone("sine", 240, 520, 0.11, 0.11);
    }
  }

  playSniper() {
    // High-velocity supersonic crack + bolt action tail
    this._noise(0.24, "highpass", 1800, 0.8, 0.36, 0, 500);
    this._tone("sawtooth", 980, 90, 0.18, 0.24);
    this._tone("sine", 160, 42, 0.22, 0.28);
    this._tone("square", 1400, 900, 0.04, 0.07, 0.18);
  }

  playShotgun() {
    // Heavy scatter boom + pump rack
    this._noise(0.32, "lowpass", 2400, 0.6, 0.42, 0, 220);
    this._tone("triangle", 150, 38, 0.25, 0.34);
    this._noise(0.06, "bandpass", 1600, 3.0, 0.11, 0.24);
    this._noise(0.05, "bandpass", 2200, 3.0, 0.11, 0.31);
  }

  playPlasma() {
    this._tone("sawtooth", 1320, 280, 0.11, 0.16);
    this._tone("sine", 2100, 460, 0.09, 0.12);
  }

  playRifle() {
    this._noise(0.08, "bandpass", 2000, 1.0, 0.24, 0, 600);
    this._tone("square", 440, 120, 0.065, 0.15);
  }

  playBazooka() {
    this._tone("sine", 130, 55, 0.22, 0.26);
    this._noise(0.38, "bandpass", 950, 1.1, 0.28, 0, 2200);
  }

  playGrenadeThrow() {
    this._tone("sine", 340, 580, 0.09, 0.1);
  }

  playGrenadeBounce() {
    this._tone("triangle", 760, 420, 0.055, 0.11);
  }

  playExplosion(scale = 1.0) {
    const s = Math.max(0.5, Math.min(2.2, scale));
    this._tone("sine", 115, 24, 0.45 * s, Math.min(0.45, 0.32 * s));
    this._noise(0.55 * s, "lowpass", 1400, 0.7, Math.min(0.46, 0.36 * s), 0, 140);
    this._noise(0.28 * s, "bandpass", 700, 1.2, Math.min(0.3, 0.22 * s), 0.03, 180);
  }

  playAirStrike() {
    // Roaring jet Doppler sweep
    this._noise(1.15, "bandpass", 320, 1.6, 0.3, 0, 2600);
    this._noise(0.95, "bandpass", 2400, 1.3, 0.28, 0.45, 260);
    this._tone("sawtooth", 140, 260, 0.55, 0.12);
    this._tone("sawtooth", 260, 95, 0.7, 0.12, 0.55);
  }

  playMissileLaunch() {
    for (let i = 0; i < 3; i++) {
      const d = i * 0.11;
      this._noise(0.28, "bandpass", 1500, 1.8, 0.18, d, 3200);
      this._tone("sawtooth", 420 + i * 90, 920 + i * 80, 0.22, 0.1, d);
    }
  }

  playNukeSiren() {
    // Dramatic nuclear warning klaxon
    for (let i = 0; i < 2; i++) {
      const d = i * 0.42;
      this._tone("sawtooth", 520, 960, 0.22, 0.16, d);
      this._tone("sawtooth", 960, 520, 0.18, 0.14, d + 0.22);
    }
  }

  playNukeDetonate() {
    // Earth-shaking nuclear detonation
    this._tone("sine", 95, 18, 1.7, 0.5);
    this._tone("triangle", 60, 22, 1.5, 0.35, 0.05);
    this._noise(1.85, "lowpass", 1800, 0.6, 0.5, 0, 95);
    this._noise(1.1, "bandpass", 420, 0.9, 0.35, 0.12, 80);
  }

  playRailshot() {
    this._tone("sine", 240, 1900, 0.2, 0.18);
    this._noise(0.45, "highpass", 1100, 0.9, 0.38, 0.18, 300);
    this._tone("sawtooth", 1200, 75, 0.42, 0.32, 0.18);
    this._tone("sine", 140, 32, 0.5, 0.36, 0.18);
  }

  playMechTransform(toMech) {
    // Iconic Transformer / RoboCop mechanical servo clank-shift
    const seq = toMech
      ? [
          [220, 340, 0.08, 0.0],
          [380, 180, 0.09, 0.09],
          [160, 480, 0.11, 0.19],
          [520, 140, 0.12, 0.31],
          [110, 62, 0.22, 0.43],
        ]
      : [
          [480, 220, 0.08, 0.0],
          [260, 420, 0.08, 0.09],
          [340, 180, 0.1, 0.18],
        ];
    for (const [f0, f1, dur, d] of seq) {
      this._tone("sawtooth", f0, f1, dur, 0.18, d);
      this._tone("square", f0 * 1.5, f1 * 0.7, dur * 0.7, 0.09, d);
      this._noise(dur * 0.8, "bandpass", 1400, 2.2, 0.12, d);
    }
  }

  playMechCannon() {
    this._tone("square", 190, 58, 0.12, 0.22);
    this._noise(0.14, "lowpass", 1500, 0.9, 0.26, 0, 260);
  }

  playMechSlam() {
    this._tone("sine", 135, 28, 0.48, 0.42);
    this._noise(0.42, "lowpass", 950, 0.8, 0.38, 0, 120);
    this._tone("sawtooth", 180, 45, 0.28, 0.2);
  }

  playPropBreak(material) {
    if (material === "wood") {
      this._noise(0.16, "bandpass", 1100, 1.8, 0.22, 0, 380);
      this._tone("triangle", 260, 95, 0.12, 0.15);
    } else if (material === "stone") {
      this._noise(0.24, "lowpass", 900, 0.9, 0.28, 0, 160);
      this._tone("sine", 130, 48, 0.18, 0.22);
    } else if (material === "metal") {
      this._tone("square", 860, 310, 0.16, 0.14);
      this._tone("triangle", 1320, 620, 0.14, 0.11);
    } else {
      this._noise(0.14, "highpass", 1600, 1.0, 0.14, 0, 700);
    }
  }

  playHit(heavy = false) {
    this._tone("triangle", heavy ? 220 : 340, 70, heavy ? 0.16 : 0.09, heavy ? 0.24 : 0.15);
  }

  playUltReady() {
    this._tone("triangle", 440, 660, 0.1, 0.14, 0);
    this._tone("triangle", 660, 990, 0.18, 0.16, 0.09);
  }

  playKO() {
    this._tone("sawtooth", 320, 65, 0.65, 0.26);
    this._noise(0.55, "lowpass", 1200, 0.8, 0.3, 0, 140);
  }
}
