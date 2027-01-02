// Park Havoc 3D v2.0.0 — Photoreal Fiery Explosions, Dark Billowing Smoke Plumes, Real Meshy Fighter Jet & Dynamic Combat VFX
import * as THREE from "three";

function makeRadialSpriteTex(stops) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  for (const [off, col] of stops) g.addColorStop(off, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Vfx3D {
  constructor(scene, assets = null) {
    this.scene = scene;
    this.assets = assets;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.debris = [];
    this.sprites = [];
    this.rings = [];
    this.lights = [];
    this.jets = [];
    this.nukes = [];
    this.beams = [];
    this.targetMarkers = [];

    this._boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._rockGeo = new THREE.DodecahedronGeometry(1, 0);
    this._ringGeo = new THREE.RingGeometry(0.76, 1.0, 32);
    this._ringGeo.rotateX(-Math.PI / 2);

    this.fireTex = makeRadialSpriteTex([
      [0.0, "rgba(255,255,240,1)"],
      [0.24, "rgba(255,196,76,0.96)"],
      [0.55, "rgba(235,88,18,0.78)"],
      [0.82, "rgba(90,22,8,0.28)"],
      [1.0, "rgba(0,0,0,0)"],
    ]);
    this.smokeTex = makeRadialSpriteTex([
      [0.0, "rgba(44,40,36,0.92)"],
      [0.45, "rgba(58,52,46,0.72)"],
      [0.78, "rgba(72,66,58,0.28)"],
      [1.0, "rgba(0,0,0,0)"],
    ]);
    this.sparkTex = makeRadialSpriteTex([
      [0.0, "rgba(255,255,255,1)"],
      [0.4, "rgba(255,215,120,0.9)"],
      [1.0, "rgba(255,120,20,0)"],
    ]);
  }

  _spawnSprite({ tex, x, y, z, vx = 0, vy = 0, vz = 0, startScale = 2, endScale = 8, life = 0.7, additive = true, color = 0xffffff, opacity = 1.0, drag = 0.96 }) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(startScale);
    this.root.add(sp);
    this.sprites.push({ sp, mat, vx, vy, vz, startScale, endScale, life, maxLife: life, baseOpacity: opacity, drag });
  }

  _spawnFlashLight(x, y, z, color = 0xff8c24, intensity = 32, distance = 58, life = 0.48) {
    const light = new THREE.PointLight(color, intensity, distance, 1.5);
    light.position.set(x, y, z);
    this.root.add(light);
    this.lights.push({ light, maxIntensity: intensity, life, maxLife: life });
  }

  spawnPropDebris(prop, groundY = 0) {
    const count = Math.min(20, Math.max(8, Math.round(prop.radius * 3.0)));
    const c1 = new THREE.Color(prop.colorHex || "#6b5e4d");
    const c2 = new THREE.Color(prop.accentHex || "#374151");
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? c1 : c2, roughness: 0.85 });
      const m = new THREE.Mesh(i % 3 === 0 ? this._rockGeo : this._boxGeo, mat);
      const s = 0.22 + Math.random() * 0.55;
      m.scale.set(s, s * (0.6 + Math.random() * 0.7), s);
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 13;
      m.position.set(prop.x + (Math.random() - 0.5) * prop.radius, groundY + 0.6 + Math.random() * Math.min(4, prop.height), prop.z + (Math.random() - 0.5) * prop.radius);
      this.root.add(m);
      this.debris.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 5 + Math.random() * 11,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9,
        groundY,
        life: 2.2 + Math.random() * 1.4,
      });
    }
  }

  spawnExplosion(x, y, z, radius = 6, colorHex = "#ff7b1c") {
    const sc = Math.max(0.7, radius / 6.0);
    this._spawnFlashLight(x, y + 1.8, z, new THREE.Color(colorHex).getHex(), 36 * sc, 56 * sc, 0.52);

    // Incandescent fiery core bursts (like Mockup A!)
    for (let i = 0; i < 6; i++) {
      const ox = (Math.random() - 0.5) * radius * 0.45;
      const oz = (Math.random() - 0.5) * radius * 0.45;
      this._spawnSprite({
        tex: this.fireTex,
        x: x + ox,
        y: y + 0.8 + Math.random() * 1.6,
        z: z + oz,
        vx: ox * 1.5,
        vy: 2.5 + Math.random() * 5.0 * sc,
        vz: oz * 1.5,
        startScale: 2.4 * sc,
        endScale: (9.5 + Math.random() * 4.5) * sc,
        life: 0.48 + Math.random() * 0.32,
        additive: true,
        color: i === 0 ? 0xfff5d6 : 0xff8a24,
        opacity: 0.96,
      });
    }

    // Dark billowing turbulent smoke plume rising above the fireball
    for (let i = 0; i < 7; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius * 0.38;
      this._spawnSprite({
        tex: this.smokeTex,
        x: x + Math.cos(ang) * dist,
        y: y + 1.2 + Math.random() * 2.2,
        z: z + Math.sin(ang) * dist,
        vx: Math.cos(ang) * (1.2 + Math.random() * 2.2),
        vy: 3.4 + Math.random() * 4.8 * sc,
        vz: Math.sin(ang) * (1.2 + Math.random() * 2.2),
        startScale: 2.8 * sc,
        endScale: (12.0 + Math.random() * 5.0) * sc,
        life: 1.35 + Math.random() * 0.95,
        additive: false,
        color: 0x3b3530,
        opacity: 0.78,
        drag: 0.97,
      });
    }

    // Flying charred dirt/stone chunks & glowing embers
    const chunks = Math.min(18, Math.round(9 * sc));
    for (let i = 0; i < chunks; i++) {
      const isEmber = i % 3 === 0;
      const mat = isEmber
        ? new THREE.MeshBasicMaterial({ color: "#ffb347" })
        : new THREE.MeshStandardMaterial({ color: "#29231f", roughness: 0.95 });
      const m = new THREE.Mesh(this._rockGeo, mat);
      const s = isEmber ? 0.14 : 0.18 + Math.random() * 0.36;
      m.scale.setScalar(s);
      const ang = Math.random() * Math.PI * 2;
      const spd = (5 + Math.random() * 14) * sc;
      m.position.set(x, y + 0.6, z);
      this.root.add(m);
      this.debris.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: (6 + Math.random() * 13) * sc,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        groundY: y,
        life: isEmber ? 1.1 : 2.1,
      });
    }

    // Expanding ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, y + 0.25, z);
    ring.scale.setScalar(1.0);
    this.root.add(ring);
    this.rings.push({ mesh: ring, mat: ringMat, maxScale: radius * 1.9, life: 0.42, maxLife: 0.42 });
  }

  spawnBeam(p1, p2, colorHex = "#38bdf8", radius = 0.08, life = 0.18) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.05) return;
    const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.lookAt(p2);
    this.root.add(mesh);
    this.beams.push({ mesh, mat, geo, life, maxLife: life });
  }

  spawnOrbitalRailshot(p1, p2) {
    this.spawnBeam(p1, p2, "#ffffff", 0.18, 0.36);
    this.spawnBeam(p1, p2, "#38bdf8", 0.48, 0.46);
    this._spawnFlashLight(p2.x, p2.y + 1.5, p2.z, 0x38bdf8, 42, 65, 0.45);
  }

  spawnMechTransformRing(x, y, z, colorHex = "#ff9f1c") {
    this._spawnFlashLight(x, y + 2.5, z, new THREE.Color(colorHex).getHex(), 32, 42, 0.55);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, y + 0.3, z);
    this.root.add(ring);
    this.rings.push({ mesh: ring, mat: ringMat, maxScale: 11.5, life: 0.55, maxLife: 0.55 });
  }

  spawnTargetMarker(x, y, z, radius = 9, colorHex = "#ff4d6d", life = 1.6) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this._ringGeo, mat);
    mesh.position.set(x, y + 0.25, z);
    mesh.scale.setScalar(radius);
    this.root.add(mesh);
    this.targetMarkers.push({ mesh, mat, life, maxLife: life });
  }

  spawnFighterJet(targetX, targetZ, onDrop) {
    const g = new THREE.Group();
    const jetMdl = this.assets?.cloneModel("fighter_jet");
    if (jetMdl) {
      jetMdl.scale.setScalar(2.4);
      g.add(jetMdl);
    } else {
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 7.5, 6),
        new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.45, metalness: 0.7 })
      );
      body.rotation.x = Math.PI / 2;
      g.add(body);
    }

    // Twin glowing afterburner flames
    const abMat = new THREE.MeshBasicMaterial({ color: "#ff9b38", blending: THREE.AdditiveBlending });
    for (const sx of [-0.65, 0.65]) {
      const ab = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.6, 8), abMat);
      ab.rotation.x = -Math.PI / 2;
      ab.position.set(sx, 0, -4.4);
      g.add(ab);
    }

    const ang = Math.random() * Math.PI * 2;
    const dist = 165;
    const startX = targetX - Math.cos(ang) * dist;
    const startZ = targetZ - Math.sin(ang) * dist;
    const endX = targetX + Math.cos(ang) * dist;
    const endZ = targetZ + Math.sin(ang) * dist;
    const alt = 38;

    g.position.set(startX, alt, startZ);
    g.lookAt(endX, alt, endZ);
    this.root.add(g);

    this.jets.push({
      group: g,
      startX, startZ, endX, endZ, alt,
      t: 0,
      duration: 2.3,
      dropped: false,
      onDrop,
      trailTimer: 0,
    });
  }

  spawnMushroomCloud(x, y, z) {
    this.spawnExplosion(x, y, z, 20, "#ff7b1c");
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const stemMat = new THREE.MeshBasicMaterial({ color: "#ff9438", transparent: true, opacity: 0.78 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 5.2, 18, 14), stemMat);
    stem.position.y = 9;
    g.add(stem);
    const capMat = new THREE.MeshBasicMaterial({ color: "#ff6b1a", transparent: true, opacity: 0.84 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(9.5, 16, 12), capMat);
    cap.scale.set(1.35, 0.72, 1.35);
    cap.position.y = 20;
    g.add(cap);
    this.root.add(g);
    this.nukes.push({ group: g, stemMat, capMat, life: 4.2, maxLife: 4.2 });
  }

  update(dt) {
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const s = this.sprites[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.root.remove(s.sp);
        s.mat.dispose();
        this.sprites.splice(i, 1);
        continue;
      }
      const p = 1 - s.life / s.maxLife;
      s.sp.position.x += s.vx * dt;
      s.sp.position.y += s.vy * dt;
      s.sp.position.z += s.vz * dt;
      s.vx *= s.drag;
      s.vz *= s.drag;
      const sc = s.startScale + (s.endScale - s.startScale) * Math.pow(p, 0.65);
      s.sp.scale.setScalar(sc);
      s.mat.opacity = s.baseOpacity * (1 - p * p);
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.root.remove(d.mesh);
        d.mesh.material.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= 26 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      if (d.mesh.position.y < d.groundY + 0.15) {
        d.mesh.position.y = d.groundY + 0.15;
        d.vy *= -0.35;
        d.vx *= 0.68;
        d.vz *= 0.68;
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + p * r.maxScale);
      r.mat.opacity = (1 - p) * 0.8;
    }

    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.root.remove(l.light);
        this.lights.splice(i, 1);
        continue;
      }
      l.light.intensity = l.maxIntensity * (l.life / l.maxLife);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.root.remove(b.mesh);
        b.geo.dispose();
        b.mat.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      b.mat.opacity = (b.life / b.maxLife) * 0.95;
    }

    for (let i = this.targetMarkers.length - 1; i >= 0; i--) {
      const m = this.targetMarkers[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.root.remove(m.mesh);
        m.mat.dispose();
        this.targetMarkers.splice(i, 1);
        continue;
      }
      m.mat.opacity = 0.4 + Math.sin(m.life * 18) * 0.35;
    }

    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i];
      j.t += dt / j.duration;
      if (j.t >= 1) {
        this.root.remove(j.group);
        this.jets.splice(i, 1);
        continue;
      }
      const x = j.startX + (j.endX - j.startX) * j.t;
      const z = j.startZ + (j.endZ - j.startZ) * j.t;
      j.group.position.set(x, j.alt, z);
      j.trailTimer += dt;
      if (j.trailTimer > 0.04) {
        j.trailTimer = 0;
        this._spawnSprite({
          tex: this.smokeTex,
          x,
          y: j.alt,
          z,
          startScale: 1.6,
          endScale: 5.2,
          life: 1.1,
          additive: false,
          color: 0xe2e8f0,
          opacity: 0.42,
        });
      }
      if (!j.dropped && j.t >= 0.48) {
        j.dropped = true;
        if (j.onDrop) j.onDrop();
      }
    }

    for (let i = this.nukes.length - 1; i >= 0; i--) {
      const n = this.nukes[i];
      n.life -= dt;
      if (n.life <= 0) {
        this.root.remove(n.group);
        n.stemMat.dispose();
        n.capMat.dispose();
        this.nukes.splice(i, 1);
        continue;
      }
      const p = 1 - n.life / n.maxLife;
      n.group.scale.setScalar(0.6 + p * 1.15);
      const op = Math.max(0, 1 - p * p);
      n.stemMat.opacity = op * 0.72;
      n.capMat.opacity = op * 0.82;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.fireTex.dispose();
    this.smokeTex.dispose();
    this.sparkTex.dispose();
  }
}
