// Park Havoc 3D v1.3.0 — High-Craft Procedural PBR, Voronoi Flagstone, VFX Sprites & PMREM Sunlit IBL
import * as THREE from "./vendor/three.module.min.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d") };
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

// ---- Procedural Sunlit IBL Environment Map (Gives metallic armor, Jet, scope & water realistic bright reflections!) ----
export function createSunlitEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Bright sunlit sky-to-meadow dome
  const domeGeo = new THREE.SphereGeometry(50, 24, 16);
  const pos = domeGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const zenith = new THREE.Color("#2b88f0");
  const horizon = new THREE.Color("#cceaff");
  const ground = new THREE.Color("#699642");
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / 50;
    if (ny >= 0) tmp.copy(horizon).lerp(zenith, Math.pow(ny, 0.7));
    else tmp.copy(horizon).lerp(ground, Math.min(1, -ny * 2.2));
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  domeGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  // Bright warm sun disc + soft bounce panels for crisp specular highlights on beveled armor!
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.1, 3.2) })
  );
  sunDisc.position.set(28, 32, 22);
  envScene.add(sunDisc);

  const bounce = new THREE.Mesh(
    new THREE.SphereGeometry(9, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.5, 1.9) })
  );
  bounce.position.set(-28, 18, -24);
  envScene.add(bounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  domeGeo.dispose();
  return rt.texture;
}

// ---- Irregular Voronoi Flagstone Pavers (Diffuse + Bump Map for Mockup #3 Plaza!) ----
export function createFlagstoneTextures(repeatX = 5, repeatY = 5) {
  const size = 512;
  const diff = makeCanvas(size, size);
  const bump = makeCanvas(size, size);

  // Deterministic tileable Voronoi cell centers (6x6 jittered grid)
  const cells = [];
  const N = 6;
  const step = size / N;
  const palette = ["#d8cfb8", "#c9bea6", "#dfd7c2", "#bfb49d", "#d2c7af", "#c4ba9e"];
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      cells.push({
        x: (gx + 0.18 + rand() * 0.64) * step,
        y: (gy + 0.18 + rand() * 0.64) * step,
        col: new THREE.Color(palette[Math.floor(rand() * palette.length)]),
        shade: 0.92 + rand() * 0.14,
      });
    }
  }

  const dImg = diff.ctx.createImageData(size, size);
  const bImg = bump.ctx.createImageData(size, size);
  const dd = dImg.data;
  const bd = bImg.data;

  // Fast 2x2 pixel block Voronoi (crisp & builds in ~25ms!)
  const mossR = 78, mossG = 112, mossB = 54;
  const mortarR = 104, mortarG = 96, mortarB = 82;

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      let d1 = 1e9, d2 = 1e9, best = cells[0];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        let dx = Math.abs(x - c.x); if (dx > size * 0.5) dx = size - dx;
        let dy = Math.abs(y - c.y); if (dy > size * 0.5) dy = size - dy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; best = c; }
        else if (d < d2) { d2 = d; }
      }
      const edge = d2 - d1;
      let r, g, b, bv;
      if (edge < 4.5) {
        // Crevice with subtle mossy grass & mortar
        const mossy = ((x * 13 + y * 7) % 17) < 5;
        r = mossy ? mossR : mortarR;
        g = mossy ? mossG : mortarG;
        b = mossy ? mossB : mortarB;
        bv = 35;
      } else {
        const bevel = Math.min(1, (edge - 4.5) / 8.0);
        const grain = 0.96 + (((x * 31 + y * 17) & 15) / 15) * 0.08;
        const s = best.shade * grain * (0.86 + 0.14 * bevel);
        r = Math.min(255, Math.round(best.col.r * 255 * s));
        g = Math.min(255, Math.round(best.col.g * 255 * s));
        b = Math.min(255, Math.round(best.col.b * 255 * s));
        bv = Math.round(130 + bevel * 120);
      }

      for (let oy = 0; oy < 2; oy++) {
        for (let ox = 0; ox < 2; ox++) {
          const idx = ((y + oy) * size + (x + ox)) * 4;
          dd[idx] = r; dd[idx + 1] = g; dd[idx + 2] = b; dd[idx + 3] = 255;
          bd[idx] = bv; bd[idx + 1] = bv; bd[idx + 2] = bv; bd[idx + 3] = 255;
        }
      }
    }
  }

  diff.ctx.putImageData(dImg, 0, 0);
  bump.ctx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTex(diff.c, repeatX, repeatY, true),
    bumpMap: finalizeTex(bump.c, repeatX, repeatY, false),
  };
}

export function createGroundDetailTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#f2f2f2";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 224 + ((i * 29) % 30);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 4);
  }
  return finalizeTex(c, 52, 52, true);
}

export function createWoodTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#915b2d";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? "#a36735" : "#885328";
    ctx.fillRect(0, y, 256, 29);
    ctx.fillStyle = "#4d2b10";
    ctx.fillRect(0, y + 29, 256, 3);
    for (let g = 0; g < 12; g++) {
      ctx.fillStyle = "rgba(60, 30, 10, 0.14)";
      ctx.fillRect((g * 37 + y) % 256, y + 4 + (g * 5) % 20, 50, 2);
    }
  }
  return finalizeTex(c, 1, 1, true);
}

export function createLimestoneTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#e6e0d2";
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const y = Math.round((r * 256) / 6);
    ctx.fillStyle = "rgba(105, 96, 82, 0.16)";
    ctx.fillRect(0, y, 256, 2);
    for (let k = 0; k < 4; k++) {
      const x = ((k * 64) + (r % 2) * 32) % 256;
      ctx.fillRect(x, y, 2, 44);
    }
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.16)" : "rgba(80,72,62,0.08)";
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 4, 4);
  }
  return finalizeTex(c, 2, 2, true);
}

export function createArmorTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#8a94a2";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(0, (i * 19) % 256, 256, 2);
  }
  ctx.strokeStyle = "rgba(24, 30, 40, 0.42)";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.beginPath();
  ctx.moveTo(8, 128); ctx.lineTo(248, 128);
  ctx.moveTo(128, 8); ctx.lineTo(128, 248);
  ctx.stroke();

  ctx.fillStyle = "rgba(240, 246, 255, 0.55)";
  for (const [rx, ry] of [[18, 18], [238, 18], [18, 238], [238, 238], [118, 118], [138, 138]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 1, 1, true);
}

export function createParkSignTexture(title = "HAVOC", line2 = "PARK", subtitle = "KEEP IT CLEAN") {
  const { c, ctx } = makeCanvas(512, 384);
  ctx.fillStyle = "#5c3b1e";
  ctx.fillRect(0, 0, 512, 384);
  // Rich forest green park sign matching Mockup #3!
  ctx.fillStyle = "#22462b";
  ctx.fillRect(18, 18, 476, 348);
  ctx.strokeStyle = "#88c057";
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, 456, 328);

  // Leaf icon on right
  ctx.fillStyle = "#62b554";
  ctx.beginPath();
  ctx.ellipse(416, 206, 32, 16, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#22462b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(392, 220); ctx.lineTo(436, 194);
  ctx.stroke();

  ctx.fillStyle = "#f4f1de";
  ctx.font = "900 84px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(title, 235, 132);
  ctx.fillText(line2, 235, 224);

  ctx.fillStyle = "#cdeac0";
  ctx.font = "800 38px system-ui, sans-serif";
  ctx.fillText(subtitle, 256, 314);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- Additive HDR VFX Sprite Textures (Blazing Fireball, Plasma Flare, Sparks, Wispy Smoke!) ----
export function createVfxTextures() {
  // 1. Radiant white-hot -> yellow -> orange -> transparent fireball sprite
  const fire = makeCanvas(256, 256);
  const fg = fire.ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  fg.addColorStop(0.0, "rgba(255, 255, 245, 1.0)");
  fg.addColorStop(0.22, "rgba(255, 238, 120, 0.98)");
  fg.addColorStop(0.48, "rgba(255, 135, 20, 0.85)");
  fg.addColorStop(0.76, "rgba(220, 48, 8, 0.42)");
  fg.addColorStop(1.0, "rgba(120, 10, 0, 0.0)");
  fire.ctx.fillStyle = fg;
  fire.ctx.fillRect(0, 0, 256, 256);

  // 2. Electric Cyan-Blue Plasma Lens Flare (for Giant Mech cannons & Railshot!)
  const flare = makeCanvas(256, 256);
  const pl = flare.ctx.createRadialGradient(128, 128, 4, 128, 128, 122);
  pl.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  pl.addColorStop(0.2, "rgba(140, 235, 255, 0.95)");
  pl.addColorStop(0.5, "rgba(20, 145, 255, 0.5)");
  pl.addColorStop(1.0, "rgba(0, 60, 255, 0.0)");
  flare.ctx.fillStyle = pl;
  flare.ctx.fillRect(0, 0, 256, 256);
  // Horizontal anamorphic streak
  const streak = flare.ctx.createLinearGradient(0, 128, 256, 128);
  streak.addColorStop(0, "rgba(0,180,255,0)");
  streak.addColorStop(0.5, "rgba(220,250,255,0.85)");
  streak.addColorStop(1, "rgba(0,180,255,0)");
  flare.ctx.fillStyle = streak;
  flare.ctx.fillRect(0, 118, 256, 20);

  // 3. Soft wispy warm-tinted smoke puff (subtle rim, NEVER opaque mud!)
  const smoke = makeCanvas(256, 256);
  const sg = smoke.ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  sg.addColorStop(0.0, "rgba(75, 68, 62, 0.65)");
  sg.addColorStop(0.55, "rgba(58, 54, 52, 0.35)");
  sg.addColorStop(1.0, "rgba(40, 38, 38, 0.0)");
  smoke.ctx.fillStyle = sg;
  smoke.ctx.fillRect(0, 0, 256, 256);

  // 4. Radial spark / ember texture
  const spark = makeCanvas(64, 64);
  const spg = spark.ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  spg.addColorStop(0.0, "rgba(255, 255, 240, 1.0)");
  spg.addColorStop(0.4, "rgba(255, 195, 60, 0.9)");
  spg.addColorStop(1.0, "rgba(255, 90, 0, 0.0)");
  spark.ctx.fillStyle = spg;
  spark.ctx.fillRect(0, 0, 64, 64);

  const toTex = (c) => {
    const t = new THREE.CanvasTexture(c.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const fireTex = toTex(fire), flareTex = toTex(flare), smokeTex = toTex(smoke), sparkTex = toTex(spark);
  return { fireTex, flareTex, smokeTex, sparkTex, fire: fireTex, flare: flareTex, smoke: smokeTex, spark: sparkTex };
}
