// Park Havoc 3D v1.2.0 — Procedural Canvas PBR Textures (Zero External Downloads)
import * as THREE from "./vendor/three.module.min.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d") };
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createGroundDetailTexture() {
  // Subtle organic grain + paving micro-texture multiplied with terrain vertex colors
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#eaeaea";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 216 + ((i * 29) % 34);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.06)";
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return finalizeTex(c, 48, 48);
}

export function createCobbleTexture(repeatX = 6, repeatY = 6) {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#6e685f"; // warm mortar
  ctx.fillRect(0, 0, 256, 256);

  const cols = ["#cfc4ae", "#bfb49f", "#d7ceb9", "#b3a895", "#c8beaa"];
  const rows = 8;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 20;
    let x = -off;
    let idx = r * 7;
    while (x < 256) {
      const w = 32 + ((idx * 17) % 24);
      ctx.fillStyle = cols[idx % cols.length];
      ctx.beginPath();
      ctx.roundRect(x + 2, r * rh + 2, w - 4, rh - 4, 4);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();
      x += w;
      idx++;
    }
  }
  return finalizeTex(c, repeatX, repeatY);
}

export function createWoodTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#8a562b";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? "#965e30" : "#804e26";
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = "#4d2c12";
    ctx.fillRect(0, y + 30, 256, 2);
    for (let g = 0; g < 10; g++) {
      ctx.fillStyle = "rgba(55, 28, 8, 0.14)";
      ctx.fillRect((g * 37 + y) % 256, y + 4 + (g * 5) % 22, 46, 2);
    }
  }
  return finalizeTex(c, 1, 1);
}

export function createLimestoneTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#d9d3c5";
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const y = Math.round((r * 256) / 6);
    ctx.fillStyle = "rgba(90, 82, 70, 0.16)";
    ctx.fillRect(0, y, 256, 2);
    for (let k = 0; k < 4; k++) {
      const x = ((k * 64) + (r % 2) * 32) % 256;
      ctx.fillRect(x, y, 2, 44);
    }
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.12)" : "rgba(70,65,58,0.08)";
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 4, 4);
  }
  return finalizeTex(c, 2, 2);
}

export function createArmorTexture() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#5c6673";
  ctx.fillRect(0, 0, 256, 256);
  // Brushed metal streaks
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(0, (i * 19) % 256, 256, 2);
  }
  // Panel seam lines + corner rivets
  ctx.strokeStyle = "rgba(18, 24, 34, 0.45)";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.beginPath();
  ctx.moveTo(8, 128); ctx.lineTo(248, 128);
  ctx.moveTo(128, 8); ctx.lineTo(128, 248);
  ctx.stroke();

  ctx.fillStyle = "rgba(220, 232, 245, 0.4)";
  for (const [rx, ry] of [[18, 18], [238, 18], [18, 238], [238, 238], [118, 118], [138, 138]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 1, 1);
}

export function createParkSignTexture(title = "HAVOC PARK", subtitle = "KEEP IT CLEAN") {
  const { c, ctx } = makeCanvas(512, 320);
  // Wooden outer border
  ctx.fillStyle = "#5a3a1e";
  ctx.fillRect(0, 0, 512, 320);
  // Deep forest green sign board (matching mockup!)
  ctx.fillStyle = "#24472c";
  ctx.fillRect(16, 16, 480, 288);
  ctx.strokeStyle = "#8bc34a";
  ctx.lineWidth = 5;
  ctx.strokeRect(26, 26, 460, 268);

  // Leaf emblem on right
  ctx.fillStyle = "#5cb85c";
  ctx.beginPath();
  ctx.ellipse(425, 145, 26, 14, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f4f1de";
  ctx.font = "900 68px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(title, 245, 128);

  ctx.fillStyle = "#cdeac0";
  ctx.font = "800 36px system-ui, sans-serif";
  ctx.fillText(subtitle, 245, 244);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingTexture() {
  const { c, ctx } = makeCanvas(128, 256);
  ctx.fillStyle = "#6c829e";
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 248; y += 16) {
    for (let x = 8; x < 120; x += 14) {
      const lit = ((x * 7 + y * 13) % 11) < 3;
      ctx.fillStyle = lit ? "rgba(255, 244, 200, 0.52)" : "rgba(35, 52, 74, 0.42)";
      ctx.fillRect(x, y, 8, 10);
    }
  }
  return finalizeTex(c, 1, 2);
}
