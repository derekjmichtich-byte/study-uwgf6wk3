import * as THREE from "./vendor/three.module.min.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d") };
}

function makeNormalFromHeight(heightData, w, h, strength = 2.0) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xl = heightData[y * w + ((x - 1 + w) % w)];
      const xr = heightData[y * w + ((x + 1) % w)];
      const yu = heightData[((y - 1 + h) % h) * w + x];
      const yd = heightData[((y + 1) % h) * w + x];
      let dx = (xl - xr) * strength;
      let dy = (yu - yd) * strength;
      let dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      const i = (y * w + x) * 4;
      data[i] = Math.round((dx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((dy * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((dz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createRunwayTextures(style = "asphalt", maxAniso = 8) {
  const w = 512, h = 1024;
  const { c, ctx } = makeCanvas(w, h);
  const { c: rc, ctx: rctx } = makeCanvas(w, h);
  const hData = new Float32Array(256 * 256);

  if (style === "asphalt") {
    ctx.fillStyle = "#2b3038";
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "#b8b8b8";
    rctx.fillRect(0, 0, w, h);

    // Granular asphalt noise
    for (let i = 0; i < 24000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 32 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Rubber touchdown skid marks
    const grad = ctx.createLinearGradient(0, h * 0.65, 0, h * 0.92);
    grad.addColorStop(0, "rgba(10,12,15,0)");
    grad.addColorStop(0.5, "rgba(10,12,15,0.58)");
    grad.addColorStop(1, "rgba(10,12,15,0.08)");
    ctx.fillStyle = grad;
    ctx.fillRect(w * 0.34, h * 0.65, w * 0.12, h * 0.27);
    ctx.fillRect(w * 0.54, h * 0.65, w * 0.12, h * 0.27);

    // Subtle sheen on rubber marks
    rctx.fillStyle = "#7a7a7a";
    rctx.fillRect(w * 0.35, h * 0.68, w * 0.10, h * 0.22);
    rctx.fillRect(w * 0.55, h * 0.68, w * 0.10, h * 0.22);

    // White edge lines
    ctx.fillStyle = "#e8edf5";
    ctx.fillRect(18, 0, 10, h);
    ctx.fillRect(w - 28, 0, 10, h);

    // Threshold piano keys (bottom = z=0 approach end)
    for (let k = 0; k < 8; k++) {
      const kx = 44 + k * 54;
      if (Math.abs(kx - w / 2) < 20) continue;
      ctx.fillRect(kx, h - 98, 26, 78);
    }

    // Runway numbers "27"
    ctx.save();
    ctx.fillStyle = "#eef3fa";
    ctx.font = "900 74px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("27", w / 2, h - 122);
    ctx.restore();

    // Aiming point bars (1000ft markers)
    ctx.fillRect(w * 0.26, h * 0.72, 34, 88);
    ctx.fillRect(w * 0.74 - 34, h * 0.72, 34, 88);

    // Dashed centerline
    for (let y = 30; y < h - 220; y += 64) {
      ctx.fillRect(w / 2 - 5, y, 10, 36);
    }
  } else if (style === "carrier") {
    ctx.fillStyle = "#22272f";
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "#a2a2a2";
    rctx.fillRect(0, 0, w, h);

    // Non-skid steel plate grid + tire scuffs
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const v = 26 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Rubber streaks across arresting zone
    ctx.fillStyle = "rgba(8,10,14,0.52)";
    ctx.fillRect(w * 0.36, h * 0.52, w * 0.28, h * 0.36);

    // Foul lines (red & white dashed + solid yellow deck edge)
    ctx.fillStyle = "#f5b800";
    ctx.fillRect(14, 0, 10, h);
    ctx.fillRect(w - 24, 0, 10, h);

    // White landing box borders
    ctx.fillStyle = "#e6ecf5";
    ctx.fillRect(46, 0, 8, h);
    ctx.fillRect(w - 54, 0, 8, h);

    // Centerline dashed white + yellow stripe
    for (let y = 20; y < h - 40; y += 54) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(w / 2 - 5, y, 10, 30);
    }
    // Red/white foul line ticks
    for (let y = 0; y < h; y += 44) {
      ctx.fillStyle = (y / 44) % 2 === 0 ? "#dc2626" : "#f8fafc";
      ctx.fillRect(32, y, 6, 22);
      ctx.fillRect(w - 38, y, 6, 22);
    }
    // Bow number "78"
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "900 84px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("78", w / 2, 118);
  } else {
    // Dirt/Gravel bush strip or desert mesa
    const isCanyon = style === "canyon";
    ctx.fillStyle = isCanyon ? "#6f4b38" : "#5e4c3b";
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = "#dcdcdc";
    rctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 28000; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const s = 1 + Math.random() * 3;
      const d = Math.floor(Math.random() * 34) - 17;
      const r = (isCanyon ? 116 : 96) + d;
      const g = (isCanyon ? 76 : 78) + d;
      const b = (isCanyon ? 56 : 58) + d;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, s, s);
    }
    // Tire ruts
    ctx.fillStyle = "rgba(42,30,22,0.34)";
    ctx.fillRect(w * 0.36, 0, 26, h);
    ctx.fillRect(w * 0.64 - 26, 0, 26, h);

    // Painted/chalked white edge ticks
    ctx.fillStyle = "rgba(245,245,240,0.78)";
    for (let y = 30; y < h; y += 90) {
      ctx.fillRect(16, y, 16, 26);
      ctx.fillRect(w - 32, y, 16, 26);
    }
    // Threshold bar
    ctx.fillRect(46, h - 52, w - 92, 14);
  }

  const raw = new Float32Array(256 * 256);
  for (let i = 0; i < 256 * 256; i++) raw[i] = Math.random();
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      hData[i] = (
        raw[i] * 4 +
        raw[y * 256 + ((x + 1) & 255)] +
        raw[y * 256 + ((x + 255) & 255)] +
        raw[((y + 1) & 255) * 256 + x] +
        raw[((y + 255) & 255) * 256 + x]
      ) / 8;
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = maxAniso;

  const normalMap = makeNormalFromHeight(hData, 256, 256, 0.32);
  normalMap.repeat.set(4, 24);

  return { map, roughnessMap, normalMap };
}

export function createCarbonTexture() {
  const { c, ctx } = makeCanvas(64, 64);
  ctx.fillStyle = "#171c26";
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const odd = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = odd ? "#212836" : "#11161f";
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = odd ? "#141923" : "#252d3d";
      ctx.fillRect(x, y + 4, 7, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export function createThermalTileTexture() {
  const { c, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = "#15171c";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#090a0d";
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 8;
    for (let x = -8; x < 128; x += 16) {
      const v = 18 + Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      ctx.fillRect(x + off + 1, y + 1, 14, 14);
      ctx.strokeRect(x + off, y, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 10);
  return tex;
}

export function createSkyAndEnv(renderer, preset = "daylight") {
  const configs = {
    daylight: {
      top: new THREE.Color("#0e3c8c"),
      mid: new THREE.Color("#4594e3"),
      horizon: new THREE.Color("#d5ecff"),
      sunColor: new THREE.Color("#fff6e3"),
      sunDir: new THREE.Vector3(0.48, 0.42, -0.77).normalize(),
      fogColor: new THREE.Color("#bad9f5"),
      fogDensity: 0.00015,
      sunIntensity: 3.3,
      hemiSky: 0x99ceff,
      hemiGround: 0x3f5442,
      hemiIntensity: 1.12,
      exposure: 1.08,
      isNight: 0.0,
      isSunset: 0.0,
    },
    sunset: {
      top: new THREE.Color("#141b47"),
      mid: new THREE.Color("#a83e58"),
      horizon: new THREE.Color("#ff9d47"),
      sunColor: new THREE.Color("#ffc57a"),
      sunDir: new THREE.Vector3(0.32, 0.14, -0.94).normalize(),
      fogColor: new THREE.Color("#de8559"),
      fogDensity: 0.00019,
      sunIntensity: 3.6,
      hemiSky: 0xffad73,
      hemiGround: 0x3d241c,
      hemiIntensity: 0.98,
      exposure: 1.1,
      isNight: 0.0,
      isSunset: 1.0,
    },
    storm: {
      top: new THREE.Color("#060b16"),
      mid: new THREE.Color("#121f36"),
      horizon: new THREE.Color("#1f304d"),
      sunColor: new THREE.Color("#9cb8e8"),
      sunDir: new THREE.Vector3(-0.3, 0.35, -0.88).normalize(),
      fogColor: new THREE.Color("#142033"),
      fogDensity: 0.00042,
      sunIntensity: 1.0,
      hemiSky: 0x425b85,
      hemiGround: 0x0b101a,
      hemiIntensity: 0.78,
      exposure: 1.05,
      isNight: 0.25,
      isSunset: 0.0,
    },
    night: {
      top: new THREE.Color("#01030b"),
      mid: new THREE.Color("#081633"),
      horizon: new THREE.Color("#1d3257"),
      sunColor: new THREE.Color("#b4c9f2"),
      sunDir: new THREE.Vector3(-0.35, 0.62, 0.7).normalize(),
      fogColor: new THREE.Color("#0b162b"),
      fogDensity: 0.00017,
      sunIntensity: 0.65,
      hemiSky: 0x304775,
      hemiGround: 0x0b101c,
      hemiIntensity: 0.62,
      exposure: 1.04,
      isNight: 1.0,
      isSunset: 0.0,
    },
  };
  const cfg = configs[preset] || configs.daylight;

  const skyGeo = new THREE.SphereGeometry(6000, 40, 28);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: cfg.top },
      uMid: { value: cfg.mid },
      uHorizon: { value: cfg.horizon },
      uSunDir: { value: cfg.sunDir },
      uSunColor: { value: cfg.sunColor },
      uLightning: { value: 0.0 },
      uIsNight: { value: cfg.isNight },
      uIsSunset: { value: cfg.isSunset },
    },
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uLightning;
      uniform float uIsNight;
      uniform float uIsSunset;
      varying vec3 vLocalDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);
        // Rayleigh-like vertical sky gradient
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        col = mix(col, uTop, smoothstep(0.20, 0.82, h));
        // Subtle horizon atmospheric haze band
        float hBand = exp(-abs(dir.y) * 14.0);
        col = mix(col, uHorizon * 1.08, hBand * 0.28);
        // Sunset magenta-gold belt
        if (uIsSunset > 0.5) {
          float sBelt = exp(-pow((dir.y - 0.11) * 7.5, 2.0));
          col += vec3(0.28, 0.07, 0.16) * sBelt * 0.55;
        }
        // Mie forward scattering solar halo + crisp solar/lunar disc
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 5.0) * (uIsNight > 0.5 ? 0.09 : 0.26);
        col += uSunColor * pow(sunAmt, 24.0) * (uIsNight > 0.5 ? 0.18 : 0.48);
        col += uSunColor * pow(sunAmt, 360.0) * (uIsNight > 0.5 ? 1.4 : 2.8);
        // Subtle high-altitude cirrus wisps
        if (dir.y > 0.06 && uIsNight < 0.7) {
          vec2 uv = dir.xz / (dir.y + 0.18);
          float wisp = sin(uv.x * 2.4 + uv.y * 1.3) * sin(uv.x * 5.1 - uv.y * 3.7);
          float cMask = smoothstep(0.45, 0.92, wisp) * smoothstep(0.06, 0.28, dir.y) * (1.0 - smoothstep(0.55, 0.95, dir.y));
          col = mix(col, mix(uHorizon, uSunColor, 0.35), cMask * 0.18);
        }
        // Night starfield
        if (uIsNight > 0.5 && dir.y > 0.04) {
          vec3 grid = floor(dir * 260.0);
          float st = hash31(grid);
          if (st > 0.9965) {
            float bright = (st - 0.9965) / 0.0035;
            col += vec3(0.85, 0.92, 1.0) * bright * smoothstep(0.04, 0.25, dir.y) * 1.1;
          }
        }
        col += vec3(0.55, 0.68, 0.95) * uLightning * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);

  // Build PMREM HDR-like environment from sky scene for gleaming PBR reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMat);
  envScene.add(envSky);
  const envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();

  return { skyMesh, skyMat, envMap: envRT.texture, envRT, cfg };
}

export function createOceanMaterial(preset = "daylight") {
  const isNight = preset === "night";
  const isStorm = preset === "storm" || isNight;
  const isSunset = preset === "sunset";
  const deep = new THREE.Color(isNight ? "#020814" : isStorm ? "#05101f" : isSunset ? "#091d38" : "#062a52");
  const shallow = new THREE.Color(isNight ? "#082038" : isStorm ? "#0e2640" : isSunset ? "#1e4b70" : "#0e6b9c");
  const shoal = new THREE.Color(isNight ? "#0a3047" : isStorm ? "#133b52" : isSunset ? "#286e82" : "#1ca3b8");
  const sunCol = new THREE.Color(isNight ? "#9ab4e8" : isStorm ? "#7fa6d6" : isSunset ? "#ffb063" : "#fff5db");
  const fogCol = new THREE.Color(isNight ? "#0b162b" : isStorm ? "#142033" : isSunset ? "#de8559" : "#bad9f5");
  const sunDir = isSunset
    ? new THREE.Vector3(0.32, 0.14, -0.94).normalize()
    : isStorm
    ? new THREE.Vector3(-0.3, 0.35, -0.88).normalize()
    : new THREE.Vector3(0.48, 0.42, -0.77).normalize();

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: deep },
      uShallow: { value: shallow },
      uShoal: { value: shoal },
      uSunCol: { value: sunCol },
      uFogCol: { value: fogCol },
      uSunDir: { value: sunDir },
      uWaveAmp: { value: isStorm ? 1.55 : 0.72 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWaveAmp;
      varying vec3 vWorldPos;
      varying float vWaveH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.020 + uTime * 1.15) * cos(wp.z * 0.017 + uTime * 0.85);
        float w2 = sin(wp.x * 0.052 - uTime * 1.65 + wp.z * 0.039) * 0.48;
        float w3 = cos(wp.x * 0.11 + wp.z * 0.095 + uTime * 2.1) * 0.18;
        float h = (w1 + w2 + w3) * uWaveAmp;
        wp.y += h;
        vWaveH = h;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uShoal;
      uniform vec3 uSunCol;
      uniform vec3 uFogCol;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      varying float vWaveH;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Multi-octave animated wave normal for crisp sun-glint shimmer
        float nx = cos(vWorldPos.x * 0.08 + uTime * 1.7) * 0.11
                 + sin(vWorldPos.z * 0.16 - uTime * 2.2) * 0.075
                 + cos((vWorldPos.x + vWorldPos.z) * 0.34 + uTime * 2.9) * 0.045;
        float nz = sin(vWorldPos.z * 0.10 + uTime * 1.5) * 0.11
                 + cos(vWorldPos.x * 0.18 + uTime * 2.0) * 0.075
                 + sin((vWorldPos.x - vWorldPos.z) * 0.31 - uTime * 2.6) * 0.045;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.8);
        // Subtle coastal turquoise shoal variation
        float shoalNoise = sin(vWorldPos.x * 0.0007) * cos(vWorldPos.z * 0.0007) * 0.5 + 0.5;
        vec3 waterBase = mix(uDeep, uShallow, clamp(0.32 + vWaveH * 0.25 + fresnel * 0.58, 0.0, 1.0));
        waterBase = mix(waterBase, uShoal, shoalNoise * 0.22 * (1.0 - fresnel * 0.5));
        // Sky reflection tint on grazing angles
        vec3 col = mix(waterBase, mix(uFogCol, uSunCol, 0.25), fresnel * 0.42);
        // Broad + tight specular sun-glint path
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(N, H), 0.0);
        col += uSunCol * (pow(ndh, 36.0) * 0.32 + pow(ndh, 180.0) * 1.95);
        // Subtle foam on wave crests
        float foam = smoothstep(0.68, 1.18, vWaveH);
        col = mix(col, vec3(0.88, 0.94, 0.98), foam * 0.24);
        // Distance atmospheric blend
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(dist * 0.00014, 2.0));
        col = mix(col, uFogCol, clamp(fogF, 0.0, 0.92));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
