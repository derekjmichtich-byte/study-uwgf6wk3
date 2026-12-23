// Park Havoc — Over-the-Top Layered VFX Engine
export class VfxSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.nukes = [];
    this.jets = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.flashColor = "#ffffff";
    this.hitstop = 0;
    this.slowMo = 0;
  }

  reset() {
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.nukes = [];
    this.jets = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.hitstop = 0;
    this.slowMo = 0;
  }

  addShake(amount) {
    this.shake = Math.min(34, Math.max(this.shake, amount));
  }

  addFlash(alpha, color = "#ffffff") {
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  addHitstop(sec) {
    this.hitstop = Math.max(this.hitstop, sec);
  }

  spawnFloater(x, y, text, color = "#ffd166", size = 18) {
    this.floaters.push({
      x,
      y,
      vy: -68,
      text,
      color,
      size,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  spawnRing(x, y, maxR, color = "#ffbe55", lineWidth = 6, dur = 0.35) {
    this.rings.push({ x, y, r: 6, maxR, color, lineWidth, life: dur, maxLife: dur });
  }

  spawnBeam(x1, y1, x2, y2, color = "#38bdf8", width = 18, dur = 0.36, core = "#ffffff") {
    this.beams.push({ x1, y1, x2, y2, color, width, core, life: dur, maxLife: dur });
  }

  spawnMuzzleFlash(x, y, angle, color = "#ffd166", scale = 1) {
    for (let i = 0; i < 7; i++) {
      const a = angle + (Math.random() - 0.5) * 0.7;
      const spd = (120 + Math.random() * 240) * scale;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: (3 + Math.random() * 4) * scale,
        color: i < 3 ? "#ffffff" : color,
        life: 0.12 + Math.random() * 0.1,
        maxLife: 0.22,
        gravity: 80,
        drag: 0.9,
        kind: "spark",
      });
    }
  }

  spawnSmoke(x, y, vx = 0, vy = -20, r = 9, color = "rgba(210,220,235,0.65)", life = 0.55) {
    if (this.particles.length > 520) return;
    this.particles.push({
      x, y, vx, vy, r, color, life, maxLife: life,
      gravity: -22, drag: 0.96, kind: "smoke", grow: 14,
    });
  }

  spawnExplosion(x, y, radius = 56, palette = ["#ffffff", "#fff199", "#ff9f1c", "#ff4d6d"]) {
    this.spawnRing(x, y, radius * 1.9, palette[2] || "#ff9f1c", Math.max(4, radius * 0.12), 0.36);
    this.spawnRing(x, y, radius * 1.25, "#ffffff", 4, 0.22);
    this.addShake(Math.min(26, radius * 0.32));
    if (radius >= 65) this.addFlash(0.28, "#ffe7b3");

    const count = Math.min(48, Math.floor(14 + radius * 0.45));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * (radius * 4.8);
      const isSmoke = i % 3 === 0;
      this.particles.push({
        x: x + (Math.random() - 0.5) * radius * 0.35,
        y: y + (Math.random() - 0.5) * radius * 0.35,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (isSmoke ? 40 : 70),
        r: isSmoke ? 10 + Math.random() * 12 : 4 + Math.random() * 7,
        color: isSmoke ? "rgba(55,62,75,0.78)" : palette[i % palette.length],
        life: isSmoke ? 0.55 + Math.random() * 0.45 : 0.25 + Math.random() * 0.35,
        maxLife: isSmoke ? 1.0 : 0.6,
        gravity: isSmoke ? -30 : 340,
        drag: isSmoke ? 0.94 : 0.96,
        kind: isSmoke ? "smoke" : "spark",
        grow: isSmoke ? 16 : 0,
      });
    }
  }

  spawnDebris(x, y, material, count = 14) {
    const colors = {
      wood: ["#8b5a2b", "#a97142", "#5c3a1a", "#c68b59"],
      leaf: ["#2d9d4e", "#4cc36b", "#1e6f38", "#7bd389"],
      stone: ["#94a3b8", "#64748b", "#cbd5e1", "#475569"],
      metal: ["#f59e0b", "#cbd5e1", "#64748b", "#fde68a"],
      water: ["#38bdf8", "#bae6fd", "#e0f2fe", "#0ea5e9"],
      dirt: ["#6b4423", "#4e3018", "#3b873e", "#875a32"],
    }[material] || ["#cbd5e1", "#94a3b8"];

    for (let i = 0; i < count; i++) {
      if (this.particles.length > 560) break;
      const a = -Math.PI * 0.95 + Math.random() * Math.PI * 0.9;
      const spd = 90 + Math.random() * 290;
      const isLeaf = material === "leaf";
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 24,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (isLeaf ? 30 : 80),
        w: isLeaf ? 7 + Math.random() * 5 : 5 + Math.random() * 9,
        h: isLeaf ? 4 + Math.random() * 3 : 4 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: colors[i % colors.length],
        life: isLeaf ? 1.1 + Math.random() * 0.7 : 0.65 + Math.random() * 0.55,
        maxLife: 1.4,
        gravity: isLeaf ? 95 : 560,
        drag: isLeaf ? 0.96 : 0.985,
        kind: "chunk",
      });
    }
  }

  spawnMechTransform(x, y, toMech = true) {
    const col = toMech ? "#38bdf8" : "#ffd166";
    this.spawnRing(x, y, toMech ? 120 : 80, col, 8, 0.45);
    this.spawnRing(x, y, toMech ? 85 : 55, "#ffffff", 4, 0.3);
    this.addShake(toMech ? 14 : 7);
    this.addFlash(0.22, col);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const spd = 110 + Math.random() * 190;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        r: 3 + Math.random() * 4,
        color: i % 2 === 0 ? col : "#fde047",
        life: 0.4 + Math.random() * 0.25,
        maxLife: 0.65,
        gravity: 160,
        drag: 0.94,
        kind: "spark",
      });
    }
  }

  spawnNukeMushroom(x, y) {
    this.nukes.push({ x, y, t: 0, maxT: 3.1 });
    this.spawnExplosion(x, y, 130, ["#ffffff", "#fef08a", "#fb923c", "#ef4444"]);
    this.spawnRing(x, y, 360, "#fef08a", 12, 0.72);
    this.spawnRing(x, y, 260, "#fb923c", 9, 0.55);
    this.addShake(32);
    this.addFlash(0.85, "#fff7d6");
    this.addHitstop(0.08);
  }

  spawnJetFlyover(dir, y, targetX) {
    this.jets.push({
      x: dir > 0 ? -120 : 1720,
      y,
      vx: dir * 1080,
      dir,
      targetX,
      life: 2.2,
    });
  }

  update(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 38);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.1);
    if (this.slowMo > 0) this.slowMo = Math.max(0, this.slowMo - dt);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag || 0.97, dt * 60);
      p.vy *= Math.pow(p.drag || 0.97, dt * 60);
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.grow) p.r += p.grow * dt;
      if (p.rot !== undefined) p.rot += p.vrot * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) { this.rings.splice(i, 1); continue; }
      const p = 1 - r.life / r.maxLife;
      r.r = r.maxR * (1 - Math.pow(1 - p, 2.5));
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.nukes.length - 1; i >= 0; i--) {
      this.nukes[i].t += dt;
      if (this.nukes[i].t >= this.nukes[i].maxT) this.nukes.splice(i, 1);
    }

    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i];
      j.x += j.vx * dt;
      j.life -= dt;
      if (Math.random() < 0.7) {
        this.spawnSmoke(j.x - j.dir * 38, j.y + 4, -j.dir * 60, (Math.random() - 0.5) * 18, 7, "rgba(255,255,255,0.55)", 0.55);
      }
      if (j.life <= 0) this.jets.splice(i, 1);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
  }

  render(ctx) {
    // 1. Nuke Mushroom Clouds (behind foreground particles)
    for (const n of this.nukes) {
      const p = Math.min(1, n.t / n.maxT);
      const alpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
      const rise = Math.min(1, n.t / 0.85);
      const stemH = 210 * rise;
      const capR = (68 + 68 * Math.min(1, n.t / 1.3));
      ctx.save();
      ctx.globalAlpha = alpha;

      // Ground dust torus
      ctx.fillStyle = "rgba(180,145,110,0.6)";
      ctx.beginPath();
      ctx.ellipse(n.x, n.y + 8, 90 + 130 * rise, 22 + 12 * rise, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing fiery stem
      const stemGrad = ctx.createLinearGradient(n.x, n.y, n.x, n.y - stemH);
      stemGrad.addColorStop(0, "#fb923c");
      stemGrad.addColorStop(0.55, "#f97316");
      stemGrad.addColorStop(1, "#fef08a");
      ctx.fillStyle = stemGrad;
      ctx.beginPath();
      ctx.moveTo(n.x - 42, n.y + 10);
      ctx.quadraticCurveTo(n.x - 18, n.y - stemH * 0.5, n.x - 28, n.y - stemH);
      ctx.lineTo(n.x + 28, n.y - stemH);
      ctx.quadraticCurveTo(n.x + 18, n.y - stemH * 0.5, n.x + 42, n.y + 10);
      ctx.closePath();
      ctx.fill();

      // Collar ring
      ctx.fillStyle = "rgba(255,245,220,0.72)";
      ctx.beginPath();
      ctx.ellipse(n.x, n.y - stemH * 0.62, 54 + 28 * rise, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Towering mushroom cap
      const capY = n.y - stemH - capR * 0.18;
      const capGrad = ctx.createRadialGradient(n.x, capY - 12, 10, n.x, capY, capR * 1.25);
      capGrad.addColorStop(0, "#ffffff");
      capGrad.addColorStop(0.32, "#fef08a");
      capGrad.addColorStop(0.68, "#f97316");
      capGrad.addColorStop(1, "rgba(85,55,48,0.88)");
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.ellipse(n.x, capY, capR * 1.18, capR * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // 2. Airstrike Jets
    for (const j of this.jets) {
      ctx.save();
      ctx.translate(j.x, j.y);
      ctx.scale(j.dir, 1);
      // Afterburner glow
      ctx.fillStyle = "#ff9f1c";
      ctx.beginPath();
      ctx.moveTo(-40, 2);
      ctx.lineTo(-68 - Math.random() * 16, 5);
      ctx.lineTo(-40, 9);
      ctx.fill();
      // Sleek fighter jet body
      ctx.fillStyle = "#475569";
      ctx.beginPath();
      ctx.moveTo(46, 5);
      ctx.lineTo(12, -3);
      ctx.lineTo(-38, -2);
      ctx.lineTo(-42, 9);
      ctx.lineTo(18, 10);
      ctx.closePath();
      ctx.fill();
      // Tail fin & wing
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.moveTo(-26, -2);
      ctx.lineTo(-42, -18);
      ctx.lineTo(-38, -2);
      ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.ellipse(14, 0, 10, 3.5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Beams (Railshot / Sniper / Overdrive)
    for (const b of this.beams) {
      const a = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.lineCap = "round";
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * (0.5 + 0.7 * a);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.globalAlpha = a;
      ctx.strokeStyle = b.core;
      ctx.lineWidth = Math.max(2, b.width * 0.36 * a);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Expanding Shockwave Rings
    for (const r of this.rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, r.lineWidth * a);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Particles
    for (const p of this.particles) {
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === "chunk") {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.r), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Floating Damage Numbers & Callouts
    for (const f of this.floaters) {
      const a = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.5)));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `900 ${f.size}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8, 12, 24, 0.9)";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }
}
