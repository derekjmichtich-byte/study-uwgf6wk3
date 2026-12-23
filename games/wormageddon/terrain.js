// Wormageddon 2D Pixel-Accurate Destructible Terrain & Themed Painterly Worlds
export const WORLD_W = 1800;
export const WORLD_H = 900;
export const BASE_WATER_Y = 826;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const THEMES = {
  meadow: {
    id: "meadow",
    name: "Meadow Islands",
    icon: "🌿",
    skyTop: "#1b5fa8",
    skyMid: "#5ca6e6",
    skyBot: "#d9f0ff",
    sunColor: "#fff4b8",
    sunPos: [1420, 150],
    hillFar: "#6c9dc6",
    hillNear: "#4e8b76",
    cloudColor: "rgba(255,255,255,0.88)",
    waterTop: "rgba(26, 158, 206, 0.84)",
    waterDeep: "rgba(10, 74, 128, 0.94)",
    waterFoam: "rgba(220, 248, 255, 0.85)",
    debrisColors: ["#7d502e", "#5b3920", "#4da83b", "#9b6b3f"],
    isLava: false,
  },
  castle: {
    id: "castle",
    name: "Castle Fortress",
    icon: "🏰",
    skyTop: "#271b48",
    skyMid: "#944664",
    skyBot: "#f4a66d",
    sunColor: "#ffd88a",
    sunPos: [340, 210],
    hillFar: "#58355e",
    hillNear: "#3c2647",
    cloudColor: "rgba(255, 210, 178, 0.72)",
    waterTop: "rgba(38, 92, 134, 0.86)",
    waterDeep: "rgba(17, 38, 68, 0.95)",
    waterFoam: "rgba(255, 214, 180, 0.7)",
    debrisColors: ["#6f737d", "#50545e", "#8e939e", "#4b7b44"],
    isLava: false,
  },
  candy: {
    id: "candy",
    name: "Candy Chaos",
    icon: "🍭",
    skyTop: "#6d48c4",
    skyMid: "#d97bb8",
    skyBot: "#ffe6f4",
    sunColor: "#fff0a6",
    sunPos: [920, 140],
    hillFar: "#cf8fd6",
    hillNear: "#f29ec6",
    cloudColor: "rgba(255, 245, 252, 0.92)",
    waterTop: "rgba(70, 208, 224, 0.82)",
    waterDeep: "rgba(34, 132, 176, 0.94)",
    waterFoam: "rgba(255, 255, 255, 0.9)",
    debrisColors: ["#f593b8", "#92e6c8", "#ffe082", "#fff5fa"],
    isLava: false,
  },
  volcano: {
    id: "volcano",
    name: "Volcano Cavern",
    icon: "🌋",
    skyTop: "#140914",
    skyMid: "#57171c",
    skyBot: "#c8461e",
    sunColor: "#ff7a29",
    sunPos: [900, 260],
    hillFar: "#381218",
    hillNear: "#230d12",
    cloudColor: "rgba(120, 62, 54, 0.65)",
    waterTop: "rgba(255, 118, 20, 0.94)",
    waterDeep: "rgba(178, 26, 8, 0.98)",
    waterFoam: "rgba(255, 232, 112, 0.95)",
    debrisColors: ["#3b353c", "#262128", "#ff681f", "#59484f"],
    isLava: true,
  },
  arctic: {
    id: "arctic",
    name: "Arctic Icebergs",
    icon: "🧊",
    skyTop: "#091833",
    skyMid: "#143b61",
    skyBot: "#5ea6c4",
    sunColor: "#e6f7ff",
    sunPos: [1480, 145],
    hillFar: "#1e4b70",
    hillNear: "#326b8c",
    cloudColor: "rgba(220, 245, 255, 0.72)",
    waterTop: "rgba(22, 118, 168, 0.86)",
    waterDeep: "rgba(8, 42, 78, 0.96)",
    waterFoam: "rgba(232, 250, 255, 0.92)",
    debrisColors: ["#8ad4f5", "#5bb0de", "#e8f8ff", "#3b88ba"],
    isLava: false,
  },
};

export const THEME_LIST = Object.values(THEMES);

export class Terrain {
  constructor(themeId = "meadow", seed = 1337) {
    this.width = WORLD_W;
    this.height = WORLD_H;
    this.theme = THEMES[themeId] || THEMES.meadow;
    this.seed = seed >>> 0;
    this.waterY = BASE_WATER_Y;
    this.mask = new Uint8Array(WORLD_W * WORLD_H);
    this.solidPixelCount = 0;

    this.canvas = document.createElement("canvas");
    this.canvas.width = WORLD_W;
    this.canvas.height = WORLD_H;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    this.imgData = null;

    this.clouds = [];
    this.stars = [];
    this.generate();
  }

  generate() {
    const rng = mulberry32(this.seed);
    this.mask.fill(0);
    this.solidPixelCount = 0;

    // Generate drifting clouds & stars
    this.clouds = [];
    for (let i = 0; i < 14; i++) {
      this.clouds.push({
        x: rng() * WORLD_W,
        y: 55 + rng() * 240,
        scale: 0.65 + rng() * 1.15,
        speed: 0.45 + rng() * 0.65,
        puffs: 3 + Math.floor(rng() * 3),
      });
    }
    this.stars = [];
    for (let i = 0; i < 70; i++) {
      this.stars.push({
        x: rng() * WORLD_W,
        y: 16 + rng() * 320,
        r: 0.7 + rng() * 1.5,
        phase: rng() * Math.PI * 2,
      });
    }

    // 1. Build silhouette on an offscreen shape canvas
    const shapeCanvas = document.createElement("canvas");
    shapeCanvas.width = WORLD_W;
    shapeCanvas.height = WORLD_H;
    const sctx = shapeCanvas.getContext("2d");
    sctx.clearRect(0, 0, WORLD_W, WORLD_H);
    sctx.fillStyle = "#ffffff";

    if (this.theme.id === "castle") {
      this._buildCastleShape(sctx, rng);
    } else if (this.theme.id === "volcano") {
      this._buildVolcanoShape(sctx, rng);
    } else if (this.theme.id === "arctic") {
      this._buildArcticShape(sctx, rng);
    } else if (this.theme.id === "candy") {
      this._buildCandyShape(sctx, rng);
    } else {
      this._buildMeadowShape(sctx, rng);
    }

    // Extract exact solid mask from shapeCanvas
    const sData = sctx.getImageData(0, 0, WORLD_W, WORLD_H).data;
    const mask = this.mask;
    let solid = 0;
    for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
      if (sData[p + 3] > 128) {
        mask[i] = 1;
        solid++;
      }
    }
    this.solidPixelCount = solid;

    // 2. Paint rich painterly strata, crust, bevel shading & surface details
    this._paintTerrain(rng);
  }

  _buildMeadowShape(ctx, rng) {
    // Rolling 3-island lush archipelago with bridges & caves
    const h = new Float32Array(WORLD_W);
    const p1 = rng() * 6.28, p2 = rng() * 6.28, p3 = rng() * 6.28;
    for (let x = 0; x < WORLD_W; x++) {
      const nx = x / WORLD_W;
      // Edge taper into ocean
      const edge = Math.min(1, Math.min(nx / 0.08, (1 - nx) / 0.08));
      const base =
        515 -
        Math.sin(nx * Math.PI * 3 + p1) * 95 -
        Math.sin(nx * Math.PI * 7 + p2) * 42 -
        Math.cos(nx * Math.PI * 13 + p3) * 18;
      // Two scenic water inlets
      const dip1 = Math.exp(-Math.pow((nx - 0.34) / 0.055, 2)) * 210;
      const dip2 = Math.exp(-Math.pow((nx - 0.67) / 0.055, 2)) * 200;
      h[x] = Math.max(245, Math.min(890, base + dip1 + dip2 + (1 - edge) * 340));
    }

    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    for (let x = 0; x < WORLD_W; x += 4) ctx.lineTo(x, h[x]);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // Add natural arched land bridges across the two coves
    this._drawArchBridge(ctx, 610, 560, 190, 44);
    this._drawArchBridge(ctx, 1205, 550, 185, 42);

    // Floating meadow islet for sniper fun
    ctx.beginPath();
    ctx.ellipse(900, 330 + rng() * 30, 115, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carve 2 organic caves inside the hills
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.ellipse(340, 660, 74, 48, -0.1, 0, Math.PI * 2);
    ctx.ellipse(1470, 650, 78, 46, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  _buildCastleShape(ctx, rng) {
    // Twin stone fortresses + battlements + arched central drawbridge over moat
    const jitter = (rng() - 0.5) * 24;
    // Left castle island
    ctx.beginPath();
    ctx.moveTo(95, WORLD_H);
    ctx.lineTo(130, 560);
    ctx.lineTo(190, 560);
    ctx.lineTo(190, 390);
    ctx.lineTo(310, 390);
    ctx.lineTo(310, 495);
    ctx.lineTo(540, 495);
    ctx.lineTo(540, 360 + jitter * 0.4);
    ctx.lineTo(665, 360 + jitter * 0.4);
    ctx.lineTo(680, 620);
    ctx.lineTo(745, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // Right castle island
    ctx.beginPath();
    ctx.moveTo(1055, WORLD_H);
    ctx.lineTo(1120, 620);
    ctx.lineTo(1135, 365 - jitter * 0.4);
    ctx.lineTo(1260, 365 - jitter * 0.4);
    ctx.lineTo(1260, 495);
    ctx.lineTo(1490, 495);
    ctx.lineTo(1490, 390);
    ctx.lineTo(1610, 390);
    ctx.lineTo(1610, 560);
    ctx.lineTo(1670, 560);
    ctx.lineTo(1705, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // Battlement crenellations along towers
    const crenels = [
      [195, 364, 24, 28], [240, 364, 24, 28], [285, 364, 24, 28],
      [545, 334, 24, 30], [592, 334, 24, 30], [638, 334, 24, 30],
      [1140, 338, 24, 30], [1186, 338, 24, 30], [1232, 338, 24, 30],
      [1495, 364, 24, 28], [1540, 364, 24, 28], [1585, 364, 24, 28],
    ];
    for (const [x, y, w, h] of crenels) ctx.fillRect(x, y, w, h);

    // Central arched bridge + guard platform
    this._drawArchBridge(ctx, 900, 545, 420, 54);
    ctx.beginPath();
    ctx.roundRect(820, 488, 160, 38, 10);
    ctx.fill();

    // Arched doorways through towers
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(425, 625, 44, Math.PI, 0);
    ctx.lineTo(469, 685);
    ctx.lineTo(381, 685);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(1375, 625, 44, Math.PI, 0);
    ctx.lineTo(1419, 685);
    ctx.lineTo(1331, 685);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  _buildCandyShape(ctx, rng) {
    // Bouncy layered cake hills + floating frosted islands + donut holes
    const p1 = rng() * 6.28;
    ctx.beginPath();
    ctx.moveTo(110, WORLD_H);
    for (let x = 110; x <= 1690; x += 6) {
      const nx = (x - 110) / 1580;
      const dome =
        535 -
        Math.abs(Math.sin(nx * Math.PI * 3 + p1 * 0.2)) * 135 -
        Math.sin(nx * Math.PI) * 70;
      ctx.lineTo(x, Math.max(270, dome));
    }
    ctx.lineTo(1690, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // Floating frosted cupcake platforms
    for (const [cx, cy, rx, ry] of [
      [430, 325, 105, 34],
      [900, 290, 125, 36],
      [1370, 325, 105, 34],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Donut caves!
    ctx.globalCompositeOperation = "destination-out";
    for (const [cx, cy, r] of [
      [470, 620, 56],
      [900, 635, 68],
      [1330, 620, 56],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  _buildVolcanoShape(ctx, rng) {
    // Jagged volcanic caldera, twin obsidian peaks & lava arches
    const p1 = rng() * 6.28;
    ctx.beginPath();
    ctx.moveTo(90, WORLD_H);
    for (let x = 90; x <= 1710; x += 8) {
      const nx = (x - 90) / 1620;
      const peakL = Math.exp(-Math.pow((nx - 0.22) / 0.14, 2)) * 270;
      const peakR = Math.exp(-Math.pow((nx - 0.78) / 0.14, 2)) * 260;
      const craterMid = Math.exp(-Math.pow((nx - 0.5) / 0.12, 2)) * 150;
      const jag = Math.sin(nx * 46 + p1) * 18 + Math.cos(nx * 92) * 8;
      const y = 610 - peakL - peakR + craterMid + jag;
      ctx.lineTo(x, Math.max(255, Math.min(860, y)));
    }
    ctx.lineTo(1710, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // High volcanic rock bridge across central caldera
    this._drawArchBridge(ctx, 900, 440, 380, 46);
    // Side obsidian ledges
    ctx.beginPath();
    ctx.ellipse(260, 360, 88, 28, -0.15, 0, Math.PI * 2);
    ctx.ellipse(1540, 360, 88, 28, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Lava cavern tunnels
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.ellipse(480, 620, 82, 48, 0.12, 0, Math.PI * 2);
    ctx.ellipse(1320, 620, 82, 48, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  _buildArcticShape(ctx, rng) {
    // Faceted icebergs & glacier spires with ice bridges
    const p1 = rng() * 6.28;
    const islands = [
      { cx: 340, w: 420, top: 340 },
      { cx: 900, w: 450, top: 310 },
      { cx: 1460, w: 420, top: 340 },
    ];
    for (const isl of islands) {
      ctx.beginPath();
      ctx.moveTo(isl.cx - isl.w * 0.52, WORLD_H);
      ctx.lineTo(isl.cx - isl.w * 0.44, 540);
      ctx.lineTo(isl.cx - isl.w * 0.2, isl.top + Math.sin(p1 + isl.cx) * 24);
      ctx.lineTo(isl.cx + isl.w * 0.05, isl.top + 60);
      ctx.lineTo(isl.cx + isl.w * 0.28, isl.top + 18);
      ctx.lineTo(isl.cx + isl.w * 0.46, 545);
      ctx.lineTo(isl.cx + isl.w * 0.52, WORLD_H);
      ctx.closePath();
      ctx.fill();
    }
    this._drawArchBridge(ctx, 620, 505, 220, 38);
    this._drawArchBridge(ctx, 1180, 505, 220, 38);
  }

  _drawArchBridge(ctx, cx, cy, span, thickness) {
    ctx.beginPath();
    ctx.moveTo(cx - span / 2, cy + 16);
    ctx.quadraticCurveTo(cx, cy - thickness * 1.15, cx + span / 2, cy + 16);
    ctx.lineTo(cx + span / 2, cy + thickness + 16);
    ctx.quadraticCurveTo(cx, cy - thickness * 0.15, cx - span / 2, cy + thickness + 16);
    ctx.closePath();
    ctx.fill();
  }

  _paintTerrain(rng) {
    const W = WORLD_W;
    const H = WORLD_H;
    const mask = this.mask;
    const img = this.ctx.createImageData(W, H);
    const d = img.data;
    const themeId = this.theme.id;

    // Precompute vertical depth from nearest top surface for crust & shading
    const depth = new Uint8Array(W * H);
    for (let x = 0; x < W; x++) {
      let run = 0;
      for (let y = 0; y < H; y++) {
        const idx = y * W + x;
        if (mask[idx]) {
          run = run < 255 ? run + 1 : 255;
          depth[idx] = run;
        } else {
          run = 0;
        }
      }
    }

    // Paint every solid pixel with rich theme strata, texture & crust
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const idx = row + x;
        if (!mask[idx]) continue;

        const dep = depth[idx];
        // Cheap deterministic spatial noise
        const n1 = Math.sin(x * 0.032 + y * 0.014) * 0.5 + Math.cos(x * 0.075 - y * 0.04) * 0.5;
        const n2 = (((x * 374761393 + y * 668265263) ^ (x * 1274126177)) >>> 24) / 255;
        const wave = Math.sin(x * 0.018 + n1 * 2.2) * 14;
        const strata = y + wave;

        let r = 120, g = 85, b = 55;

        if (themeId === "meadow") {
          const crustH = 11 + Math.floor(Math.sin(x * 0.19) * 3 + n2 * 3);
          if (dep <= crustH) {
            // Vibrant sunlit grass crust
            const shade = dep / crustH;
            r = 72 - shade * 24 + n2 * 18;
            g = 178 - shade * 38 + n2 * 20;
            b = 54 - shade * 16 + n2 * 10;
            if (dep <= 3) { r += 26; g += 26; b += 8; }
          } else {
            // Warm layered earth + pebbles
            const band = Math.sin(strata * 0.075) * 16;
            r = 128 + band + (n2 - 0.5) * 18;
            g = 82 + band * 0.65 + (n2 - 0.5) * 14;
            b = 48 + band * 0.4 + (n2 - 0.5) * 10;
            if (dep < crustH + 6) { r *= 0.78; g *= 0.78; b *= 0.78; } // Under-crust shadow
            // Subtle darker bedrock deeper down
            if (y > 680) {
              const t = Math.min(1, (y - 680) / 180);
              r = r * (1 - t * 0.35) + 74 * t * 0.35;
              g = g * (1 - t * 0.35) + 68 * t * 0.35;
              b = b * (1 - t * 0.35) + 72 * t * 0.35;
            }
          }
        } else if (themeId === "castle") {
          const crustH = 8 + Math.floor(n2 * 3);
          if (dep <= crustH && (x < 190 || x > 1610 || (x > 315 && x < 535) || (x > 1265 && x < 1485))) {
            // Mossy battlements
            r = 86 + n2 * 16; g = 136 + n2 * 18; b = 68 + n2 * 10;
          } else {
            // Carved ashlar stone blocks!
            const brickRow = Math.floor(y / 22);
            const bx = (x + (brickRow % 2) * 22) % 44;
            const by = y % 22;
            const mortar = bx < 2 || by < 2;
            const blockHash = (((brickRow * 73856093) ^ (Math.floor((x + (brickRow % 2) * 22) / 44) * 19349663)) >>> 24) / 255;
            const tone = 98 + blockHash * 32 + (n2 - 0.5) * 12;
            r = mortar ? 62 : tone + 4;
            g = mortar ? 60 : tone + 2;
            b = mortar ? 70 : tone + 10;
            if (dep <= 4 && !mortar) { r += 26; g += 22; b += 18; }
          }
        } else if (themeId === "candy") {
          const crustH = 14 + Math.floor(Math.sin(x * 0.11) * 5 + Math.cos(x * 0.25) * 3);
          if (dep <= crustH) {
            // Glossy cream & strawberry frosting
            r = 255;
            g = 236 - dep * 2.2;
            b = 248 - dep * 1.2;
            if (dep <= 3) { g = 250; b = 255; }
          } else {
            // Pastel cake layers (strawberry, mint, lemon)
            const layer = Math.floor(strata / 38) % 3;
            if (layer === 0) { r = 242; g = 146; b = 186; }
            else if (layer === 1) { r = 146; g = 228; b = 198; }
            else { r = 252; g = 218; b = 128; }
            r += (n2 - 0.5) * 14; g += (n2 - 0.5) * 14; b += (n2 - 0.5) * 14;
            if (dep < crustH + 5) { r *= 0.88; g *= 0.88; b *= 0.88; }
          }
        } else if (themeId === "volcano") {
          const crustH = 9 + Math.floor(n2 * 4);
          const vein = Math.abs(Math.sin(x * 0.025 + y * 0.032 + n1 * 2.5));
          if (dep <= crustH) {
            // Charred ash crust with hot ember flecks
            r = 88 + n2 * 24; g = 66 + n2 * 16; b = 68 + n2 * 14;
            if (dep <= 3) { r += 34; g += 18; b += 12; }
          } else if (vein < 0.045 && dep > 18) {
            // Glowing magma veins inside obsidian!
            r = 255; g = 112 + n2 * 45; b = 24;
          } else {
            const band = Math.sin(strata * 0.09) * 12;
            r = 56 + band + n2 * 14;
            g = 46 + band * 0.8 + n2 * 12;
            b = 54 + band * 0.9 + n2 * 14;
          }
        } else if (themeId === "arctic") {
          const crustH = 14 + Math.floor(Math.sin(x * 0.09) * 4 + n2 * 3);
          if (dep <= crustH) {
            // Powdery snowdrift top
            r = 232 + n2 * 18; g = 245 + n2 * 10; b = 255;
            if (dep > crustH - 3) { r -= 24; g -= 14; b -= 4; }
          } else {
            // Faceted crystal glacier strata
            const facet = Math.sin((x + y * 0.7) * 0.055) * 20;
            r = 88 + facet + n2 * 16;
            g = 178 + facet + n2 * 16;
            b = 228 + facet * 0.6 + n2 * 14;
            if (y > 650) {
              const t = Math.min(1, (y - 650) / 220);
              r *= 1 - t * 0.35; g *= 1 - t * 0.25; b *= 1 - t * 0.12;
            }
          }
        }

        // Subtle rim bevel on left/right/bottom air edges
        const isEdge =
          (x > 0 && !mask[idx - 1]) ||
          (x < W - 1 && !mask[idx + 1]) ||
          (y < H - 1 && !mask[idx + W]);
        if (isEdge && dep > 3) {
          r *= 0.68; g *= 0.68; b *= 0.68;
        }

        const p = idx * 4;
        d[p] = Math.max(0, Math.min(255, r));
        d[p + 1] = Math.max(0, Math.min(255, g));
        d[p + 2] = Math.max(0, Math.min(255, b));
        d[p + 3] = 255;
      }
    }

    this.ctx.putImageData(img, 0, 0);

    // Paint charming surface tufts / sprinkles / flowers / pebbles directly onto terrain canvas (clipped to solid or just above)
    this._paintSurfaceDetails(rng);
    // Sync final imageData cache for fast crater carving
    this.imgData = this.ctx.getImageData(0, 0, W, H);
  }

  _paintSurfaceDetails(rng) {
    const ctx = this.ctx;
    const W = WORLD_W;
    const H = WORLD_H;
    const themeId = this.theme.id;

    // Embedded pebbles / sprinkles inside solid terrain
    if (themeId === "meadow") {
      for (let i = 0; i < 240; i++) {
        const x = Math.floor(rng() * W);
        const y = Math.floor(260 + rng() * (H - 280));
        if (this.isSolid(x, y) && this.isSolid(x, y - 16)) {
          ctx.fillStyle = rng() > 0.5 ? "rgba(74, 48, 28, 0.45)" : "rgba(176, 138, 98, 0.35)";
          ctx.beginPath();
          ctx.ellipse(x, y, 3 + rng() * 5, 2 + rng() * 3, rng() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Little wildflowers & grass blades on top crust
      const flowerColors = ["#ffe14d", "#ff6b6b", "#ffffff", "#ff9be0"];
      for (let x = 20; x < W - 20; x += 14 + Math.floor(rng() * 14)) {
        for (let y = 180; y < this.waterY - 20; y++) {
          if (this.isSolid(x, y) && !this.isSolid(x, y - 1)) {
            if (rng() < 0.35) {
              ctx.fillStyle = flowerColors[Math.floor(rng() * flowerColors.length)];
              ctx.beginPath();
              ctx.arc(x, y + 3, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
            break;
          }
        }
      }
    } else if (themeId === "candy") {
      // Rainbow sprinkles in frosting!
      const colors = ["#ff477e", "#ffca3a", "#38b6ff", "#8ac926", "#9b5de5"];
      for (let x = 120; x < W - 120; x += 9) {
        for (let y = 200; y < this.waterY - 10; y++) {
          if (this.isSolid(x, y) && !this.isSolid(x, y - 1)) {
            if (rng() < 0.65) {
              ctx.save();
              ctx.translate(x, y + 5 + rng() * 5);
              ctx.rotate(rng() * Math.PI);
              ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
              ctx.fillRect(-3.5, -1.2, 7, 2.4);
              ctx.restore();
            }
            break;
          }
        }
      }
    }
  }

  isSolid(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= WORLD_W || iy < 0 || iy >= WORLD_H) return false;
    return this.mask[iy * WORLD_W + ix] === 1;
  }

  carveCrater(cx, cy, radius) {
    if (radius <= 0) return 0;
    const W = WORLD_W;
    const H = WORLD_H;
    const scorchR = radius + 8;
    const minX = Math.max(0, Math.floor(cx - scorchR - 2));
    const maxX = Math.min(W - 1, Math.ceil(cx + scorchR + 2));
    const minY = Math.max(0, Math.floor(cy - scorchR - 2));
    const maxY = Math.min(H - 1, Math.ceil(cy + scorchR + 2));
    if (minX > maxX || minY > maxY) return 0;

    const mask = this.mask;
    const d = this.imgData.data;
    const r2 = radius * radius;
    let removed = 0;

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * W;
      for (let x = minX; x <= maxX; x++) {
        const idx = row + x;
        if (!mask[idx]) continue;
        const dx = x - cx;
        const dist2 = dx * dx + dy * dy;
        // Organic blast-edge roughness
        const ang = Math.atan2(dy, dx);
        const jagged = Math.sin(ang * 7 + cx) * 1.8 + Math.cos(ang * 13 + cy) * 1.1;
        const effR = Math.max(2, radius + jagged);

        if (dist2 <= effR * effR) {
          mask[idx] = 0;
          const p = idx * 4;
          d[p + 3] = 0;
          removed++;
        } else if (dist2 <= scorchR * scorchR) {
          // Painterly scorched char rim on surviving terrain!
          const dist = Math.sqrt(dist2);
          const t = 1 - Math.min(1, Math.max(0, (dist - effR) / 8));
          const p = idx * 4;
          const dark = 1 - t * 0.68;
          d[p] = Math.min(255, d[p] * dark + t * 34);
          d[p + 1] = Math.min(255, d[p + 1] * dark + t * 14);
          d[p + 2] = Math.min(255, d[p + 2] * dark + t * 8);
        }
      }
    }

    this.solidPixelCount = Math.max(0, this.solidPixelCount - removed);
    if (removed > 0 || scorchR > 0) {
      this.ctx.putImageData(
        this.imgData,
        0,
        0,
        minX,
        minY,
        maxX - minX + 1,
        maxY - minY + 1
      );
    }
    return removed;
  }

  getSurfaceNormal(x, y) {
    let nx = 0;
    let ny = 0;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (this.isSolid(x + dx, y + dy)) {
          nx -= dx;
          ny -= dy;
        }
      }
    }
    const len = Math.hypot(nx, ny);
    if (len < 0.001) return { x: 0, y: -1 };
    return { x: nx / len, y: ny / len };
  }

  findSpawnPoints(count, rng) {
    const candidates = [];
    for (let x = 150; x < WORLD_W - 150; x += 26) {
      for (let y = 140; y < this.waterY - 50; y++) {
        if (this.isSolid(x, y) && !this.isSolid(x, y - 1)) {
          // Ensure headroom (at least 36px clear above) and stable footing
          let clear = true;
          for (let hy = 1; hy <= 36; hy += 4) {
            if (this.isSolid(x, y - hy) || this.isSolid(x - 7, y - hy) || this.isSolid(x + 7, y - hy)) {
              clear = false;
              break;
            }
          }
          if (clear && this.isSolid(x, y + 6)) {
            candidates.push({ x, y: y - 1 });
          }
          break;
        }
      }
    }

    // Shuffle deterministically & pick well-spaced spots
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }

    const chosen = [];
    // Sort candidates into evenly spread horizontal zones so worms & props distribute across the entire map
    const bucketCount = Math.max(4, Math.min(12, count));
    const bucketW = (WORLD_W - 300) / bucketCount;
    const buckets = Array.from({ length: bucketCount }, () => []);
    for (const c of candidates) {
      const bi = Math.max(0, Math.min(bucketCount - 1, Math.floor((c.x - 150) / bucketW)));
      buckets[bi].push(c);
    }
    let minSpacing = 140;
    while (chosen.length < count && minSpacing >= 32) {
      let addedAny = false;
      for (let b = 0; b < bucketCount && chosen.length < count; b++) {
        const list = buckets[b];
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (chosen.every((p) => Math.hypot(p.x - c.x, p.y - c.y) >= minSpacing)) {
            chosen.push(c);
            list.splice(i, 1);
            addedAny = true;
            break;
          }
        }
      }
      if (!addedAny) minSpacing -= 18;
    }
    // Fallback if very tight
    while (chosen.length < count && candidates.length > 0) {
      chosen.push(candidates[chosen.length % candidates.length]);
    }
    return chosen;
  }

  renderBackdrop(ctx, cam, time, wind) {
    const th = this.theme;
    const vw = ctx.canvas.width;
    const vh = ctx.canvas.height;

    // Sky gradient (screen space)
    const sky = ctx.createLinearGradient(0, 0, 0, vh);
    sky.addColorStop(0, th.skyTop);
    sky.addColorStop(0.55, th.skyMid);
    sky.addColorStop(1, th.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, vw, vh);

    // Stars & Aurora for Arctic / Volcano / Castle
    if (th.id === "arctic" || th.id === "volcano" || th.id === "castle") {
      ctx.save();
      for (const st of this.stars) {
        const sx = ((st.x - cam.x * 0.08) % vw + vw) % vw;
        const sy = st.y * (vh / 900);
        const alpha = 0.35 + 0.45 * Math.sin(time * 2.1 + st.phase);
        ctx.fillStyle = th.id === "volcano"
          ? `rgba(255, 160, 70, ${alpha * 0.7})`
          : `rgba(255, 255, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (th.id === "arctic") {
        // Shimmering polar aurora ribbon
        ctx.globalAlpha = 0.28;
        const grad = ctx.createLinearGradient(0, vh * 0.08, vw, vh * 0.35);
        grad.addColorStop(0, "#32ffb5");
        grad.addColorStop(0.5, "#36d1ff");
        grad.addColorStop(1, "#a66bff");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, vh * 0.22);
        for (let x = 0; x <= vw; x += 36) {
          const y = vh * 0.16 + Math.sin(x * 0.006 + time * 0.7) * 32 + Math.cos(x * 0.013 - time * 0.4) * 14;
          ctx.lineTo(x, y);
        }
        for (let x = vw; x >= 0; x -= 36) {
          const y = vh * 0.28 + Math.sin(x * 0.006 + time * 0.7 + 0.8) * 28;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Sun / Moon glow (gentle parallax)
    const sunX = (th.sunPos[0] - cam.x * 0.1) * (vw / 1800) + vw * 0.05;
    const sunY = th.sunPos[1] * (vh / 900);
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
    sunGlow.addColorStop(0, th.sunColor);
    sunGlow.addColorStop(0.28, th.sunColor + "88");
    sunGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();

    // Parallax far hills
    this._drawParallaxRidge(ctx, vw, vh, cam.x * 0.16, vh * 0.68, 56, 0.0038, th.hillFar, 0.55);
    this._drawParallaxRidge(ctx, vw, vh, cam.x * 0.3, vh * 0.76, 44, 0.0062, th.hillNear, 0.72);

    // Drifting painterly volumetric clouds moved by live wind!
    ctx.save();
    for (const c of this.clouds) {
      const cx = (((c.x + time * wind * 0.55 * c.speed) % (WORLD_W + 300)) + (WORLD_W + 300)) % (WORLD_W + 300) - 150;
      const sx = (cx - cam.x * 0.38) * (vw / 1400) + vw * 0.15;
      const sy = c.y * (vh / 900);
      const r = 20 * c.scale;
      const grad = ctx.createLinearGradient(sx, sy - r * 1.2, sx, sy + r * 0.9);
      grad.addColorStop(0, th.cloudColor);
      grad.addColorStop(1, "rgba(180, 205, 230, 0.45)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let p = 0; p < c.puffs; p++) {
        const px = sx + (p - (c.puffs - 1) / 2) * r * 1.05;
        const py = sy - Math.sin((p / Math.max(1, c.puffs - 1)) * Math.PI) * r * 0.42;
        ctx.arc(px, py, r * (0.72 + (p % 2) * 0.22), 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  _drawParallaxRidge(ctx, vw, vh, offset, baseY, amp, freq, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, vh);
    for (let x = 0; x <= vw + 24; x += 24) {
      const wx = x + offset;
      const y = baseY - Math.sin(wx * freq) * amp - Math.cos(wx * freq * 2.3) * (amp * 0.4);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(vw, vh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderWater(ctx, time, backLayer = false) {
    const th = this.theme;
    const wy = this.waterY;
    ctx.save();
    const grad = ctx.createLinearGradient(0, wy - 8, 0, WORLD_H + 380);
    grad.addColorStop(0, backLayer ? th.waterTop : th.waterTop);
    grad.addColorStop(1, th.waterDeep);
    ctx.fillStyle = grad;
    ctx.globalAlpha = backLayer ? 0.52 : 0.86;

    const amp = backLayer ? 4.5 : 6.5;
    const phase = backLayer ? time * 1.9 + 1.8 : time * 2.6;
    const yOff = backLayer ? -5 : 2;

    ctx.beginPath();
    ctx.moveTo(-160, WORLD_H + 1400);
    for (let x = -160; x <= WORLD_W + 160; x += 22) {
      const y = wy + yOff + Math.sin(x * 0.024 + phase) * amp + Math.cos(x * 0.052 - phase * 0.7) * (amp * 0.35);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WORLD_W + 160, WORLD_H + 1400);
    ctx.closePath();
    ctx.fill();

    // Sparkling foam / lava crust crest
    if (!backLayer) {
      ctx.strokeStyle = th.waterFoam;
      ctx.lineWidth = th.isLava ? 3.5 : 2.5;
      ctx.beginPath();
      for (let x = -160; x <= WORLD_W + 160; x += 18) {
        const y = wy + yOff + Math.sin(x * 0.024 + phase) * amp + Math.cos(x * 0.052 - phase * 0.7) * (amp * 0.35);
        if (x === -160) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
