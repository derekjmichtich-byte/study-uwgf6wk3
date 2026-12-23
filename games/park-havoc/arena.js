// Park Havoc — 2D Destructible Public Park Arena
export const WORLD_W = 1600;
export const WORLD_H = 820;
export const BEDROCK_Y = WORLD_H - 34;

export const ZONES = {
  fountain: {
    id: "fountain",
    name: "Central Fountain Park",
    skyTop: "#2b82d9",
    skyMid: "#7ec8f8",
    skyBot: "#d8f2ff",
    sunColor: "#fff4b8",
    sunX: 1320,
    sunY: 120,
    cityColor: "rgba(62, 102, 148, 0.34)",
    hillFar: "#6bb87b",
    hillNear: "#4ea361",
    grassTop: "#3cb357",
    grassEdge: "#27873f",
    soilTop: "#7c5230",
    soilDeep: "#51341e",
    stone: "#475569",
    lampGlow: "rgba(255, 240, 175, 0.25)",
  },
  sunset: {
    id: "sunset",
    name: "Sunset Gazebo",
    skyTop: "#2d1b54",
    skyMid: "#c84b6b",
    skyBot: "#ffb56b",
    sunColor: "#ffd27d",
    sunX: 800,
    sunY: 220,
    cityColor: "rgba(58, 28, 72, 0.44)",
    hillFar: "#6c4868",
    hillNear: "#4a5d4e",
    grassTop: "#499c4e",
    grassEdge: "#2f6e36",
    soilTop: "#6b4229",
    soilDeep: "#44281a",
    stone: "#3f4656",
    lampGlow: "rgba(255, 206, 102, 0.52)",
  },
  playground: {
    id: "playground",
    name: "Playground Chaos",
    skyTop: "#1d9be0",
    skyMid: "#70d0fa",
    skyBot: "#e0f7ff",
    sunColor: "#fff9cc",
    sunX: 280,
    sunY: 115,
    cityColor: "rgba(56, 108, 148, 0.28)",
    hillFar: "#7bc96f",
    hillNear: "#5ab355",
    grassTop: "#4bc45b",
    grassEdge: "#2e963d",
    soilTop: "#9a6c3a",
    soilDeep: "#634323",
    stone: "#525c6e",
    lampGlow: "rgba(255, 242, 185, 0.22)",
  },
};

export class ParkArena {
  constructor(zoneId = "fountain") {
    this.zoneId = ZONES[zoneId] ? zoneId : "fountain";
    this.zone = ZONES[this.zoneId];
    this.mask = new Uint8Array(WORLD_W * WORLD_H);
    this.canvas = document.createElement("canvas");
    this.canvas.width = WORLD_W;
    this.canvas.height = WORLD_H;
    this.ctx = this.canvas.getContext("2d");
    this.props = [];
    this.clouds = [];
    this.cratersCarved = 0;
    this.pixelsDestroyed = 0;
    this.propsTotal = 0;
    this.propsDestroyed = 0;
    this.time = 0;
    this.build(this.zoneId);
  }

  _groundProfile(x, zoneId) {
    const t = x / WORLD_W;
    let h = 610;
    if (zoneId === "fountain") {
      h = 616 - Math.sin(t * Math.PI) * 26 + Math.sin(t * Math.PI * 5) * 14;
      // Flat central plaza for fountain
      if (Math.abs(x - 800) < 170) h = 594;
    } else if (zoneId === "sunset") {
      h = 622 - Math.sin(t * Math.PI * 2) * 22 - Math.sin(t * Math.PI) * 30;
      if (Math.abs(x - 800) < 150) h = 588;
    } else {
      h = 614 + Math.cos(t * Math.PI * 4) * 18 - Math.sin(t * Math.PI) * 20;
      if (Math.abs(x - 520) < 110) h = 596;
      if (Math.abs(x - 1080) < 110) h = 596;
    }
    return Math.round(h);
  }

  build(zoneId = "fountain") {
    this.zoneId = ZONES[zoneId] ? zoneId : "fountain";
    this.zone = ZONES[this.zoneId];
    this.mask.fill(0);
    this.cratersCarved = 0;
    this.pixelsDestroyed = 0;
    this.propsDestroyed = 0;

    // Deterministic drifting clouds
    this.clouds = [
      { x: 180, y: 95, s: 1.0, spd: 11 },
      { x: 540, y: 145, s: 0.85, spd: 8 },
      { x: 960, y: 85, s: 1.15, spd: 13 },
      { x: 1360, y: 155, s: 0.9, spd: 9 },
    ];

    const ctx = this.ctx;
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);

    // Fill solidity mask & draw rich layered park ground
    const surfaceY = new Int16Array(WORLD_W);
    for (let x = 0; x < WORLD_W; x++) {
      const sy = this._groundProfile(x, this.zoneId);
      surfaceY[x] = sy;
      for (let y = sy; y < WORLD_H; y++) {
        this.mask[y * WORLD_W + x] = 1;
      }
    }

    // Soil gradient fill
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    for (let x = 0; x < WORLD_W; x += 4) ctx.lineTo(x, surfaceY[x]);
    ctx.lineTo(WORLD_W, surfaceY[WORLD_W - 1]);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();

    const soilGrad = ctx.createLinearGradient(0, 560, 0, WORLD_H);
    soilGrad.addColorStop(0, this.zone.soilTop);
    soilGrad.addColorStop(0.55, this.zone.soilDeep);
    soilGrad.addColorStop(0.88, this.zone.stone);
    soilGrad.addColorStop(1, "#1e293b");
    ctx.fillStyle = soilGrad;
    ctx.fill();

    // Subtle pebbles & strata inside soil
    ctx.clip();
    for (let i = 0; i < 180; i++) {
      const px = ((i * 197) % WORLD_W);
      const py = 625 + ((i * 83) % (WORLD_H - 640));
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.14)";
      ctx.beginPath();
      ctx.ellipse(px, py, 6 + (i % 10), 3 + (i % 5), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Concrete bedrock layer at bottom
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, BEDROCK_Y, WORLD_W, WORLD_H - BEDROCK_Y);
    ctx.fillStyle = "#475569";
    for (let x = 0; x < WORLD_W; x += 48) {
      ctx.fillRect(x + 2, BEDROCK_Y + 4, 44, 6);
    }

    // Park stone walkway near center
    const plazaStart = this.zoneId === "playground" ? 410 : 620;
    const plazaEnd = this.zoneId === "playground" ? 1190 : 980;
    ctx.fillStyle = "#cbd5e1";
    for (let x = plazaStart; x < plazaEnd; x += 26) {
      const y = surfaceY[Math.min(WORLD_W - 1, x)];
      ctx.fillRect(x, y, 22, 10);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(x, y + 8, 22, 4);
      ctx.fillStyle = "#cbd5e1";
    }

    // Thick lush grass cap along top
    ctx.beginPath();
    ctx.moveTo(0, surfaceY[0]);
    for (let x = 0; x < WORLD_W; x += 4) ctx.lineTo(x, surfaceY[x]);
    for (let x = WORLD_W - 1; x >= 0; x -= 4) ctx.lineTo(x, surfaceY[x] + 18);
    ctx.closePath();
    ctx.fillStyle = this.zone.grassEdge;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, surfaceY[0]);
    for (let x = 0; x < WORLD_W; x += 4) ctx.lineTo(x, surfaceY[x]);
    for (let x = WORLD_W - 1; x >= 0; x -= 4) ctx.lineTo(x, surfaceY[x] + 9);
    ctx.closePath();
    ctx.fillStyle = this.zone.grassTop;
    ctx.fill();
    ctx.restore();

    // Build deterministic destructible public park landmarks & props
    this._buildProps(surfaceY);
  }

  _buildProps(surfaceY) {
    const sy = (x) => surfaceY[Math.max(0, Math.min(WORLD_W - 1, Math.round(x)))];
    const defs = [];
    if (this.zoneId === "fountain") {
      defs.push(
        { kind: "tree_oak", x: 130, w: 92, h: 145, hp: 70, material: "wood" },
        { kind: "bench", x: 265, w: 72, h: 36, hp: 40, material: "wood" },
        { kind: "lamp", x: 355, w: 22, h: 112, hp: 35, material: "metal" },
        { kind: "tree_pine", x: 455, w: 74, h: 142, hp: 65, material: "wood" },
        { kind: "gazebo", x: 585, w: 136, h: 112, hp: 120, material: "wood", solidTop: true },
        { kind: "fountain", x: 800, w: 128, h: 78, hp: 115, material: "stone", solidTop: true },
        { kind: "bench", x: 965, w: 72, h: 36, hp: 40, material: "wood" },
        { kind: "statue", x: 1085, w: 54, h: 104, hp: 95, material: "stone" },
        { kind: "lamp", x: 1195, w: 22, h: 112, hp: 35, material: "metal" },
        { kind: "tree_oak", x: 1310, w: 96, h: 150, hp: 70, material: "wood" },
        { kind: "bench", x: 1425, w: 72, h: 36, hp: 40, material: "wood" },
        { kind: "tree_pine", x: 1510, w: 72, h: 138, hp: 65, material: "wood" },
      );
    } else if (this.zoneId === "sunset") {
      defs.push(
        { kind: "tree_pine", x: 145, w: 76, h: 148, hp: 65, material: "wood" },
        { kind: "lamp", x: 255, w: 22, h: 114, hp: 35, material: "metal" },
        { kind: "bench", x: 350, w: 72, h: 36, hp: 40, material: "wood" },
        { kind: "statue", x: 470, w: 54, h: 104, hp: 95, material: "stone" },
        { kind: "tree_oak", x: 600, w: 92, h: 146, hp: 70, material: "wood" },
        { kind: "gazebo", x: 800, w: 156, h: 120, hp: 135, material: "wood", solidTop: true },
        { kind: "lamp", x: 960, w: 22, h: 114, hp: 35, material: "metal" },
        { kind: "fountain", x: 1090, w: 120, h: 74, hp: 110, material: "stone", solidTop: true },
        { kind: "bench", x: 1245, w: 72, h: 36, hp: 40, material: "wood" },
        { kind: "tree_oak", x: 1370, w: 96, h: 150, hp: 70, material: "wood" },
        { kind: "lamp", x: 1480, w: 22, h: 114, hp: 35, material: "metal" },
      );
    } else {
      defs.push(
        { kind: "tree_oak", x: 140, w: 92, h: 145, hp: 70, material: "wood" },
        { kind: "picnic", x: 270, w: 86, h: 40, hp: 45, material: "wood", solidTop: true },
        { kind: "lamp", x: 375, w: 22, h: 110, hp: 35, material: "metal" },
        { kind: "slide", x: 520, w: 126, h: 98, hp: 95, material: "metal", solidTop: true },
        { kind: "bench", x: 675, w: 72, h: 36, hp: 40, material: "wood" },
        { kind: "fountain", x: 805, w: 116, h: 72, hp: 105, material: "stone", solidTop: true },
        { kind: "picnic", x: 955, w: 86, h: 40, hp: 45, material: "wood", solidTop: true },
        { kind: "gazebo", x: 1110, w: 136, h: 112, hp: 120, material: "wood", solidTop: true },
        { kind: "lamp", x: 1260, w: 22, h: 110, hp: 35, material: "metal" },
        { kind: "tree_pine", x: 1370, w: 76, h: 142, hp: 65, material: "wood" },
        { kind: "tree_oak", x: 1485, w: 90, h: 142, hp: 70, material: "wood" },
      );
    }

    this.props = defs.map((d, idx) => ({
      id: "p" + idx,
      ...d,
      y: sy(d.x),
      maxHp: d.hp,
      destroyed: false,
      flash: 0,
    }));
    this.propsTotal = this.props.length;
  }

  isSolid(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= WORLD_W) return true;
    if (iy < 0) return false;
    if (iy >= BEDROCK_Y) return true;
    return this.mask[iy * WORLD_W + ix] === 1;
  }

  getSurfaceY(x, startY = 80) {
    const ix = Math.max(0, Math.min(WORLD_W - 1, Math.floor(x)));
    for (let y = Math.max(0, Math.floor(startY)); y < BEDROCK_Y; y++) {
      if (this.mask[y * WORLD_W + ix] === 1) return y;
    }
    return BEDROCK_Y;
  }

  // Check if a fighter can stand on an intact solid-top prop (gazebo roof, fountain rim, slide, picnic)
  getPlatformY(x, prevFeetY, nextFeetY) {
    for (const p of this.props) {
      if (p.destroyed || !p.solidTop) continue;
      const topY = p.y - p.h + (p.kind === "gazebo" ? 18 : p.kind === "fountain" ? 26 : 6);
      if (x >= p.x - p.w * 0.46 && x <= p.x + p.w * 0.46) {
        if (prevFeetY <= topY + 10 && nextFeetY >= topY) {
          return topY;
        }
      }
    }
    return null;
  }

  carveCrater(cx, cy, radius, vfx = null) {
    const r = Math.max(10, Math.min(165, Math.round(radius)));
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(WORLD_W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(BEDROCK_Y - 1, Math.ceil(cy + r));
    const r2 = r * r;
    let removed = 0;

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * WORLD_W;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          if (this.mask[row + x] === 1) {
            this.mask[row + x] = 0;
            removed++;
          }
        }
      }
    }

    const ctx = this.ctx;
    ctx.save();
    // Scorched dark rim inside remaining terrain
    ctx.globalCompositeOperation = "source-atop";
    ctx.strokeStyle = "rgba(24, 16, 12, 0.72)";
    ctx.lineWidth = Math.max(8, r * 0.24);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
    ctx.stroke();

    // Carve transparent hole (clamped above bedrock)
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, BEDROCK_Y);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.cratersCarved += 1;
    this.pixelsDestroyed += removed;
    if (vfx && removed > 40) {
      vfx.spawnDebris(cx, Math.min(cy, BEDROCK_Y - 12), "dirt", Math.min(18, Math.floor(r * 0.25)));
    }
    return removed;
  }

  damagePropsInRadius(cx, cy, radius, dmg, vfx, audio, onPropDestroy = null) {
    const destroyedIds = [];
    for (const p of this.props) {
      if (p.destroyed) continue;
      const px = p.x;
      const py = p.y - p.h * 0.45;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist <= radius + Math.max(p.w, p.h) * 0.45) {
        const falloff = Math.max(0.35, 1 - dist / (radius + 90));
        const hitDmg = Math.round(dmg * falloff);
        p.hp -= hitDmg;
        p.flash = 0.16;
        if (p.hp <= 0) {
          this._shatterProp(p, vfx, audio);
          destroyedIds.push(p.id);
          if (onPropDestroy) onPropDestroy(p.id);
        }
      }
    }
    return destroyedIds;
  }

  destroyPropById(propId, vfx = null, audio = null) {
    const p = this.props.find((item) => item.id === propId);
    if (!p || p.destroyed) return false;
    this._shatterProp(p, vfx, audio);
    return true;
  }

  _shatterProp(p, vfx, audio) {
    p.destroyed = true;
    p.hp = 0;
    this.propsDestroyed += 1;
    if (audio) audio.playPropBreak(p.material);
    if (vfx) {
      const cy = p.y - p.h * 0.45;
      vfx.spawnDebris(p.x, cy, p.material, 16);
      if (p.kind.startsWith("tree")) vfx.spawnDebris(p.x, p.y - p.h * 0.72, "leaf", 18);
      if (p.kind === "fountain") vfx.spawnDebris(p.x, p.y - p.h * 0.55, "water", 18);
      vfx.spawnRing(p.x, cy, Math.max(p.w, p.h) * 0.7, "#fde68a", 4, 0.25);
    }
  }

  update(dt) {
    this.time += dt;
    for (const c of this.clouds) {
      c.x += c.spd * dt;
      if (c.x > WORLD_W + 140) c.x = -140;
    }
    for (const p of this.props) {
      if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
    }
  }

  renderBackdrop(ctx) {
    const z = this.zone;
    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, z.skyTop);
    sky.addColorStop(0.55, z.skyMid);
    sky.addColorStop(1, z.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Sun glow
    const sunGrad = ctx.createRadialGradient(z.sunX, z.sunY, 10, z.sunX, z.sunY, 130);
    sunGrad.addColorStop(0, z.sunColor);
    sunGrad.addColorStop(0.35, "rgba(255, 240, 180, 0.42)");
    sunGrad.addColorStop(1, "rgba(255, 240, 180, 0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(z.sunX, z.sunY, 130, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy clouds
    ctx.fillStyle = this.zoneId === "sunset" ? "rgba(255, 214, 186, 0.55)" : "rgba(255, 255, 255, 0.78)";
    for (const c of this.clouds) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.s, c.s);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.arc(28, -8, 32, 0, Math.PI * 2);
      ctx.arc(60, 0, 24, 0, Math.PI * 2);
      ctx.arc(28, 10, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Distant city skyline silhouette behind the park
    ctx.fillStyle = z.cityColor;
    const buildings = [
      [40, 150, 58], [110, 210, 68], [190, 130, 50], [260, 245, 76],
      [355, 175, 58], [440, 120, 64], [530, 230, 74], [625, 165, 54],
      [710, 195, 70], [820, 260, 82], [925, 170, 60], [1010, 215, 74],
      [1110, 140, 56], [1190, 235, 78], [1290, 185, 62], [1380, 220, 72],
      [1475, 160, 68],
    ];
    for (const [bx, bh, bw] of buildings) {
      ctx.fillRect(bx, 560 - bh, bw, bh + 100);
    }

    // Rolling distant park hills
    ctx.fillStyle = z.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    for (let x = 0; x <= WORLD_W; x += 40) {
      const y = 515 + Math.sin(x * 0.0045) * 32 + Math.cos(x * 0.002) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = z.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    for (let x = 0; x <= WORLD_W; x += 40) {
      const y = 556 + Math.cos(x * 0.0055 + 1) * 24 + Math.sin(x * 0.003) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();
    ctx.fill();
  }

  renderProps(ctx) {
    for (const p of this.props) {
      if (p.destroyed) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      const dmgRatio = 1 - p.hp / p.maxHp;
      if (dmgRatio > 0.25) {
        ctx.rotate((dmgRatio * 0.14) * (p.x % 2 === 0 ? 1 : -1));
      }

      if (p.kind === "tree_oak") {
        // Trunk
        ctx.fillStyle = "#6b4423";
        ctx.fillRect(-11, -70, 22, 74);
        ctx.fillStyle = "#523218";
        ctx.fillRect(-4, -68, 7, 70);
        // Lush leafy canopy
        const leafCol = this.zoneId === "sunset" ? "#2e7d3b" : "#2e9e49";
        const leafHi = this.zoneId === "sunset" ? "#56a84c" : "#4cc964";
        ctx.fillStyle = "#1f6e33";
        ctx.beginPath();
        ctx.arc(-26, -88, 30, 0, Math.PI * 2);
        ctx.arc(26, -86, 28, 0, Math.PI * 2);
        ctx.arc(0, -112, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = leafCol;
        ctx.beginPath();
        ctx.arc(-20, -94, 26, 0, Math.PI * 2);
        ctx.arc(22, -92, 24, 0, Math.PI * 2);
        ctx.arc(0, -114, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = leafHi;
        ctx.beginPath();
        ctx.arc(-8, -122, 18, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "tree_pine") {
        ctx.fillStyle = "#5c3a1e";
        ctx.fillRect(-8, -42, 16, 46);
        const tiers = [[-36, -34, 46], [-30, -68, 42], [-22, -98, 44]];
        ctx.fillStyle = "#1f6b3a";
        for (const [w, y, h] of tiers) {
          ctx.beginPath();
          ctx.moveTo(0, y - h);
          ctx.lineTo(w, y);
          ctx.lineTo(-w, y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = "#2d8f4e";
        for (const [w, y, h] of tiers) {
          ctx.beginPath();
          ctx.moveTo(0, y - h);
          ctx.lineTo(w * 0.45, y - 4);
          ctx.lineTo(-w * 0.85, y - 4);
          ctx.closePath();
          ctx.fill();
        }
      } else if (p.kind === "bench") {
        // Iron legs
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-28, -20, 6, 22);
        ctx.fillRect(22, -20, 6, 22);
        // Wooden slats
        ctx.fillStyle = "#9a5d2f";
        ctx.fillRect(-35, -34, 70, 9);
        ctx.fillRect(-35, -23, 70, 8);
        ctx.fillStyle = "#b9733e";
        ctx.fillRect(-36, -15, 72, 7);
      } else if (p.kind === "picnic") {
        ctx.fillStyle = "#7c4a21";
        ctx.fillRect(-32, -26, 8, 28);
        ctx.fillRect(24, -26, 8, 28);
        ctx.fillStyle = "#b6743c";
        ctx.fillRect(-44, -18, 88, 7);
        ctx.fillStyle = "#9a5d2f";
        ctx.fillRect(-38, -36, 76, 10);
      } else if (p.kind === "lamp") {
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-6, -12, 12, 14);
        ctx.fillRect(-3, -96, 6, 88);
        // Lantern head
        ctx.fillStyle = "#334155";
        ctx.fillRect(-9, -110, 18, 16);
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(-6, -106, 12, 10);
        // Warm glow halo
        const g = ctx.createRadialGradient(0, -101, 4, 0, -101, 46);
        g.addColorStop(0, this.zone.lampGlow);
        g.addColorStop(1, "rgba(255,240,175,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -101, 46, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "fountain") {
        // Tiered stone water fountain with animated water arcs!
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(-62, -24, 124, 26);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-66, -28, 132, 7);
        // Pool water
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(-54, -27, 108, 6);
        // Center pedestal & bowl
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(-12, -56, 24, 34);
        ctx.fillStyle = "#cbd5e1";
        ctx.beginPath();
        ctx.ellipse(0, -56, 30, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Animated water jets
        ctx.strokeStyle = "rgba(186, 230, 253, 0.88)";
        ctx.lineWidth = 3;
        const wave = Math.sin(this.time * 9) * 3;
        ctx.beginPath();
        ctx.moveTo(0, -60);
        ctx.quadraticCurveTo(-22, -92 + wave, -42, -26);
        ctx.moveTo(0, -60);
        ctx.quadraticCurveTo(22, -92 - wave, 42, -26);
        ctx.stroke();
      } else if (p.kind === "gazebo") {
        // Platform base
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-68, -14, 136, 16);
        // Pillars
        ctx.fillStyle = "#f1f5f9";
        ctx.fillRect(-58, -82, 10, 70);
        ctx.fillRect(-18, -82, 8, 70);
        ctx.fillRect(10, -82, 8, 70);
        ctx.fillRect(48, -82, 10, 70);
        // Railings
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(-56, -34, 112, 5);
        // Ornate roof
        ctx.fillStyle = "#b91c1c";
        ctx.beginPath();
        ctx.moveTo(-76, -80);
        ctx.lineTo(0, -116);
        ctx.lineTo(76, -80);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-72, -84, 144, 7);
      } else if (p.kind === "statue") {
        // Stone pedestal
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(-24, -44, 48, 46);
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-28, -48, 56, 7);
        // Bronze park hero statue
        ctx.fillStyle = "#4d7c6f";
        ctx.fillRect(-10, -86, 20, 38);
        ctx.beginPath();
        ctx.arc(0, -96, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-22, -82, 14, 7);
        ctx.fillRect(8, -94, 8, 22);
      } else if (p.kind === "slide") {
        // Playground platform & slide
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(-56, -94, 10, 96);
        ctx.fillRect(-10, -94, 10, 96);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(-60, -98, 54, 10);
        // Slide chute
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 12;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-8, -92);
        ctx.quadraticCurveTo(22, -26, 62, -6);
        ctx.stroke();
      }

      // Damage cracks & hit flash
      if (dmgRatio > 0.3) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, -p.h * 0.55);
        ctx.lineTo(4, -p.h * 0.38);
        ctx.lineTo(-5, -p.h * 0.22);
        ctx.stroke();
      }
      if (p.flash > 0) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
        ctx.fillRect(-p.w * 0.45, -p.h, p.w * 0.9, p.h);
      }
      ctx.restore();
    }
  }

  renderTerrain(ctx) {
    ctx.drawImage(this.canvas, 0, 0);
  }
}
