// Iron Bridge v1.2.0 — Procedural Web Audio SFX Engine (Zero external audio files)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem("ironBridge_muted") === "1";
    this._lastVolley = 0;
    this._lastHit = 0;
    this._lastGateHit = 0;
    this._gateStreak = 0;
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m) {
    this.muted = !!m;
    localStorage.setItem("ironBridge_muted", this.muted ? "1" : "0");
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  playVolley(weaponTier = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this._lastVolley < 0.085) return;
    this._lastVolley = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (weaponTier === 0) {
      // Crisp bow twang + arrow whoosh
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520 + Math.random() * 90, now);
      osc.frequency.exponentialRampToValueAtTime(170, now + 0.065);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (weaponTier === 1) {
      // Crossbow snap
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(720 + Math.random() * 80, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    } else if (weaponTier === 2) {
      // Fireball whoosh
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(280 + Math.random() * 50, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
    } else {
      // Siege ballista deep punch
      osc.type = "square";
      osc.frequency.setValueAtTime(210 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.12);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playGateHit(isPositive) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this._lastGateHit < 0.055) return;
    if (now - this._lastGateHit > 0.45) this._gateStreak = 0;
    this._lastGateHit = now;
    this._gateStreak = Math.min(14, this._gateStreak + 1);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const base = isPositive ? 560 : 380;
    const pitch = base * Math.pow(1.055, this._gateStreak);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.18, now + 0.06);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playGatePass(isPositive, isGold = false) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isPositive ? (isGold ? [523, 659, 784, 1046] : [440, 554, 659]) : [220, 165];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isPositive ? "triangle" : "sawtooth";
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playEnemyHit() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this._lastHit < 0.05) return;
    this._lastHit = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240 + Math.random() * 110, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.05);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playWoodShatter() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // White-noise crack + low thud
    const bufSize = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(620, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    tGain.gain.setValueAtTime(0.18, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.18);
  }

  playBossSlam(titan = false) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep sub-bass thud
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(titan ? 78 : 96, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.42);
    subGain.gain.setValueAtTime(titan ? 0.34 : 0.26, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.48);

    // Metallic axe clang
    const clang = ctx.createOscillator();
    const clangGain = ctx.createGain();
    clang.type = "square";
    clang.frequency.setValueAtTime(titan ? 620 : 740, now);
    clang.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    clangGain.gain.setValueAtTime(0.07, now);
    clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    clang.connect(clangGain);
    clangGain.connect(ctx.destination);
    clang.start(now);
    clang.stop(now + 0.2);

    // Stone crunch
    const bufSize = Math.floor(ctx.sampleRate * 0.2);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.22));
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(480, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.2, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  playVictory() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  playDefeat() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [293.66, 261.63, 220, 174.61].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      const t = now + i * 0.12;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }
}

export const sound = new SoundEngine();
