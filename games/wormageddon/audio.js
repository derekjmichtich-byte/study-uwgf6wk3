// Wormageddon procedural Web Audio sound engine (zero external assets)
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem("wormageddon_muted") === "1";
    } catch {}
    this._noiseBuf = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._buildNoise();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    try { localStorage.setItem("wormageddon_muted", this.muted ? "1" : "0"); } catch {}
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _buildNoise() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
  }

  _ok() {
    if (this.muted) return false;
    if (!this.ctx) this.unlock();
    return !!(this.ctx && this.ctx.state === "running");
  }

  playExplosion(radius = 50) {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = Math.max(0.55, Math.min(1.6, radius / 55));

    // Sub-bass punch
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(135 / Math.sqrt(scale), now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.35 * scale);
    g.gain.setValueAtTime(0.45 * Math.min(1.2, scale), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42 * scale);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45 * scale);

    // Filtered noise roar
    if (this._noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(1200 * scale, now);
      flt.frequency.exponentialRampToValueAtTime(140, now + 0.55 * scale);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.4 * Math.min(1.2, scale), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.6 * scale);
      src.connect(flt).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.62 * scale);
    }
  }

  playBazooka() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.16);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    if (this._noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(750, now);
      flt.frequency.linearRampToValueAtTime(1800, now + 0.25);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(flt).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.3);
    }
  }

  playGrenadeBounce() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.06);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playShotgun() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (this._noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = "highpass";
      flt.frequency.setValueAtTime(420, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.38, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(flt).connect(ng).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.18);
    }
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.1);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playBat() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Wood crack
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    // Home-run rising whistle
    const w = ctx.createOscillator();
    const wg = ctx.createGain();
    w.type = "sine";
    w.frequency.setValueAtTime(460, now + 0.06);
    w.frequency.exponentialRampToValueAtTime(1280, now + 0.35);
    wg.gain.setValueAtTime(0.14, now + 0.06);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    w.connect(wg).connect(ctx.destination);
    w.start(now + 0.06);
    w.stop(now + 0.44);
  }

  playFirePunch() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playSheep() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.linearRampToValueAtTime(255, now + 0.34);
    lfo.frequency.setValueAtTime(24, now);
    lfoG.gain.setValueAtTime(18, now);
    lfo.connect(lfoG).connect(osc.frequency);
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(1050, now);
    flt.Q.setValueAtTime(3.2, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.04);
    g.gain.setValueAtTime(0.24, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(flt).connect(g).connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.4);
    lfo.stop(now + 0.4);
  }

  playHallelujah() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Iconic 4-voice angelic major chord swell ("Haaaa-le-lu-jah!")
    const chords = [
      { t: 0.0, d: 0.28, notes: [523.25, 659.25, 783.99, 1046.5] }, // C5 major
      { t: 0.30, d: 0.16, notes: [587.33, 739.99, 880.0, 1174.66] }, // D5
      { t: 0.48, d: 0.16, notes: [659.25, 783.99, 987.77, 1318.5] }, // E5/G
      { t: 0.66, d: 0.55, notes: [523.25, 659.25, 783.99, 1046.5] }, // C5 grand finish
    ];
    for (const ch of chords) {
      for (const freq of ch.notes) {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + ch.t);
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(2200, now + ch.t);
        g.gain.setValueAtTime(0.001, now + ch.t);
        g.gain.linearRampToValueAtTime(0.075, now + ch.t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + ch.t + ch.d);
        osc.connect(flt).connect(g).connect(ctx.destination);
        osc.start(now + ch.t);
        osc.stop(now + ch.t + ch.d + 0.03);
      }
    }
  }

  playAirstrike() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (this._noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(420, now);
      flt.frequency.linearRampToValueAtTime(1150, now + 0.45);
      flt.frequency.linearRampToValueAtTime(280, now + 1.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      src.connect(flt).connect(g).connect(ctx.destination);
      src.start(now);
      src.stop(now + 1.2);
    }
  }

  playMineBeep(urgent = false) {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(urgent ? 1320 : 980, now);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playSplash() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (this._noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(900, now);
      flt.frequency.exponentialRampToValueAtTime(260, now + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      src.connect(flt).connect(g).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.4);
    }
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.2);
    og.gain.setValueAtTime(0.18, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playJump(high = false) {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(high ? 260 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(high ? 640 : 460, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playCrate() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      g.gain.setValueAtTime(0.13, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.18);
    });
  }

  playTeleport() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.25);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playRope() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playTick() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(860, now);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playVictory() {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const seq = [
      { f: 523.25, t: 0.0, d: 0.14 },
      { f: 659.25, t: 0.14, d: 0.14 },
      { f: 783.99, t: 0.28, d: 0.14 },
      { f: 1046.5, t: 0.44, d: 0.45 },
    ];
    for (const s of seq) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(s.f, now + s.t);
      g.gain.setValueAtTime(0.16, now + s.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.d);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + s.t);
      osc.stop(now + s.t + s.d + 0.03);
    }
  }
}
