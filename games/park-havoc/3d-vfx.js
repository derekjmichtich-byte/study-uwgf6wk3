// Park Havoc 3D v1.3.0 — Blazing HDR Additive Fireballs, Swept-Wing F-15/F-18 Jet & Incandescent Nuke Cloud
import * as THREE from "./vendor/three.module.min.js";
import { createArmorTexture, createVfxTextures } from "./3d-textures.js";

export class Vfx3D {
  constructor(scene) {
    this.scene = scene;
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
    this._ringGeo = new THREE.RingGeometry(0.75, 1.0, 32);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._armorTex = createArmorTexture();
    this.tex = createVfxTextures();
  }

  _spawnSprite({ tex, x, y, z, vx = 0, vy = 0, vz = 0, startScale = 2, endScale = 8, life = 0.7, additive = true, color = 0xffffff, opacity = 1.0 }) {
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
    this.sprites.push({ sp, mat, vx, vy, vz, startScale, endScale, life, maxLife: life, baseOpacity: opacity });
  }

  _spawnFlashLight(x, y, z, color = 0xff8c24, intensity = 22, distance = 48, life = 0.45) {
    const light = new THREE.PointLight(color, intensity, distance, 1.4);
    light.position.set(x, y, z);
    this.root.add(light);
    this.lights.push({ light, maxIntensity: intensity, life, maxLife: life });
  }

  spawnPropDebris(prop, groundY = 0) {
    const count = Math.min(20, Math.max(9, Math.round(prop.radius * 3.5)));
    const c1 = new THREE.Color(prop.colorHex || "#9e6231");
    const c2 = new THREE.Color(prop.accentHex || "#38d97c");

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? c1 : c2,
        roughness: 0.78,
        flatShading: true,
      });
      const size = 0.35 + Math.random() * 0.7;
      const isWood = prop.material === "wood";
      const mesh = new THREE.Mesh(prop.material === "stone" ? this._rockGeo : this._boxGeo, mat);
      mesh.scale.set(
        isWood ? size * 2.1 : size,
        isWood ? size * 0.32 : size * (0.6 + Math.random() * 0.7),
        isWood ? size * 0.45 : size
      );
      mesh.position.set(
        prop.x + (Math.random() - 0.5) * prop.radius * 1.15,
        groundY + 0.6 + Math.random() * Math.min(4.8, prop.height * 0.7),
        prop.z + (Math.random() - 0.5) * prop.radius * 1.15
      );
      mesh.castShadow = true;
      this.root.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 14;
      this.debris.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 6.5 + Math.random() * 12,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 11,
        ry: (Math.random() - 0.5) * 11,
        rz: (Math.random() - 0.5) * 11,
        life: 2.4 + Math.random() * 1.2,
      });
    }
  }

  spawnExplosion(x, y, z, radius = 7, colorHex = "#ff7b00") {
    // BLAZING HDR Fireball matching Mockup #3! (White-hot core + additive orange-gold flames + sparks + PointLight + subtle wispy rim smoke!)
    this._spawnFlashLight(x, y + radius * 0.55, z, 0xff9424, Math.min(50, radius * 4.5), radius * 7.5, 0.55);

    // 1. Radiant white-hot core burst
    this._spawnSprite({
      tex: this.tex.fireTex,
      x, y: y + radius * 0.42, z,
      vy: 3.5, startScale: radius * 0.9, endScale: radius * 2.5,
      life: 0.72, additive: true, color: 0xfff7cc, opacity: 1.0,
    });

    // 2. Fiery orange-amber billowing flame tongues around core
    const lobes = Math.min(9, Math.max(5, Math.round(radius * 0.95)));
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + Math.random() * 0.4;
      const d = radius * (0.2 + Math.random() * 0.45);
      const lift = radius * (0.25 + Math.random() * 0.65);
      this._spawnSprite({
        tex: this.tex.fireTex,
        x: x + Math.cos(a) * d,
        y: y + lift,
        z: z + Math.sin(a) * d,
        vx: Math.cos(a) * 3.5,
        vy: 5.5 + Math.random() * 5.0,
        vz: Math.sin(a) * 3.5,
        startScale: radius * 0.65,
        endScale: radius * (1.6 + Math.random() * 0.7),
        life: 0.85 + Math.random() * 0.35,
        additive: true,
        color: i % 2 === 0 ? 0xffa62b : 0xff5a1f,
        opacity: 0.68,
      });
    }

    // 3. Crisp outer wispy smoke plumes (ONLY at the upper/outer rim so fire stays blazing bright!)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      this._spawnSprite({
        tex: this.tex.smokeTex,
        x: x + Math.cos(a) * radius * 0.65,
        y: y + radius * 0.85,
        z: z + Math.sin(a) * radius * 0.65,
        vx: Math.cos(a) * 2.5,
        vy: 6.0 + Math.random() * 2.5,
        vz: Math.sin(a) * 2.5,
        startScale: radius * 0.8,
        endScale: radius * 2.0,
        life: 1.5,
        additive: false,
        color: 0xffffff,
        opacity: 0.55,
      });
    }

    // 4. Expanding fiery ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex || "#ffd166",
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, y + 0.35, z);
    this.root.add(ring);
    this.rings.push({ mesh: ring, mat: ringMat, startScale: 1.2, endScale: radius * 2.0, life: 0.65, maxLife: 0.65 });

    // 5. Flying glowing embers & jagged dark rocky debris chunks!
    const count = Math.min(24, Math.max(10, Math.round(radius * 2.2)));
    for (let i = 0; i < count; i++) {
      const isRock = i % 3 === 0;
      const mat = isRock
        ? new THREE.MeshStandardMaterial({ color: "#4a3e33", roughness: 0.88, flatShading: true })
        : new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? "#fff3b0" : "#ff6b00" });
      const chunk = new THREE.Mesh(isRock ? this._rockGeo : this._boxGeo, mat);
      const sz = isRock ? 0.38 + Math.random() * 0.6 : 0.16 + Math.random() * 0.24;
      chunk.scale.setScalar(sz);
      chunk.position.set(x + (Math.random() - 0.5) * radius * 0.4, y + 0.8, z + (Math.random() - 0.5) * radius * 0.4);
      this.root.add(chunk);
      const ang = Math.random() * Math.PI * 2;
      const spd = 8 + Math.random() * (radius * 2.8);
      this.debris.push({
        mesh: chunk,
        vx: Math.cos(ang) * spd,
        vy: 8 + Math.random() * 18,
        vz: Math.sin(ang) * spd,
        rx: 9, ry: 9, rz: 9,
        life: 1.1 + Math.random() * 0.7,
      });
    }
  }

  spawnBeam(p0, p1, color = "#38bdf8", radius = 0.09, duration = 0.24) {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = Math.max(0.2, dir.length());
    const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p0).add(p1).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.root.add(mesh);
    this.beams.push({ mesh, life: duration, maxLife: duration, geo, mat });
  }

  spawnPlasmaBurst(p0, p1) {
    // Electric white-core + cyan-blue halo plasma beam + lens flare (like Mockup #3 Mech cannons!)
    this.spawnBeam(p0, p1, "#00b4ff", 0.22, 0.26);
    this.spawnBeam(p0, p1, "#ffffff", 0.09, 0.22);
    this._spawnSprite({
      tex: this.tex.flareTex,
      x: p0.x, y: p0.y, z: p0.z,
      startScale: 2.8, endScale: 4.5, life: 0.22, additive: true, color: 0x7dd3fc, opacity: 1.0,
    });
    this._spawnFlashLight(p0.x, p0.y, p0.z, 0x38bdf8, 18, 28, 0.22);
  }

  spawnOrbitalRailshot(p0, p1) {
    this.spawnBeam(p0, p1, "#22d3ee", 0.42, 0.65);
    this.spawnBeam(p0, p1, "#ffffff", 0.18, 0.5);
    const skyTop = new THREE.Vector3(p1.x, p1.y + 120, p1.z);
    this.spawnBeam(p1, skyTop, "#ffd166", 0.95, 0.85);
    this.spawnExplosion(p1.x, p1.y, p1.z, 10.5, "#38bdf8");
  }

  spawnMechTransformRing(x, y, z) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? "#38bdf8" : "#f97316",
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this._ringGeo, mat);
      ring.position.set(x, y + 0.5 + i * 1.6, z);
      this.root.add(ring);
      this.rings.push({ mesh: ring, mat, startScale: 1.0, endScale: 11.5 + i * 3, life: 0.78, maxLife: 0.78 });
    }
    this._spawnFlashLight(x, y + 3, z, 0x38bdf8, 25, 36, 0.5);
  }

  spawnTargetMarker(x, y, z, radius = 10, color = "#ff4d6d", duration = 2.0) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this._ringGeo, mat);
    ring.position.set(x, y + 0.25, z);
    ring.scale.setScalar(radius);
    this.root.add(ring);
    this.targetMarkers.push({ mesh: ring, life: duration, maxLife: duration, baseScale: radius, x, z, color });
  }

  spawnFighterJet(targetX, targetZ, yaw = 0) {
    // Crisp Light-Grey Swept-Wing F-15/F-18 Military Strike Fighter Jet + Visible Falling Bombs!
    const jet = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: "#c8d2dc",
      map: this._armorTex,
      roughness: 0.34,
      metalness: 0.48,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: "#7f8c99", roughness: 0.42, metalness: 0.42, flatShading: true });
    const cockMat = new THREE.MeshStandardMaterial({ color: "#1e3a5f", roughness: 0.12, metalness: 0.85, flatShading: true });
    const burnerMat = new THREE.MeshBasicMaterial({ color: "#ffae33" });

    // Sharp faceted nose cone & fuselage
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.2, 6), bodyMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -5.8;
    jet.add(nose);

    const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 7.6), bodyMat);
    fuse.position.z = 0.3;
    jet.add(fuse);

    // Swept main delta wings + intakes + twin angled vertical stabilizers + twin afterburners
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 3.4), bodyMat);
      wing.position.set(sx * 3.2, -0.05, 0.9);
      wing.rotation.y = sx * -0.44;
      jet.add(wing);

      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 1.6), trimMat);
      tailWing.position.set(sx * 1.9, -0.05, 3.8);
      tailWing.rotation.y = sx * -0.3;
      jet.add(tailWing);

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.35, 2.0), trimMat);
      fin.position.set(sx * 1.05, 1.25, 3.3);
      fin.rotation.z = sx * -0.24;
      jet.add(fin);

      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 2.4), trimMat);
      intake.position.set(sx * 1.25, -0.15, -1.6);
      jet.add(intake);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.4, 6), burnerMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(sx * 0.55, -0.05, 5.5);
      jet.add(flame);
    }

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 2.6), cockMat);
    canopy.position.set(0, 0.85, -2.1);
    jet.add(canopy);

    // Visible 3D faceted bombs dropping beneath the jet (like Mockup #3!)
    const bombMat = new THREE.MeshStandardMaterial({ color: "#3d463a", roughness: 0.45, metalness: 0.4, flatShading: true });
    for (let b = 0; b < 2; b++) {
      const bomb = new THREE.Group();
      const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 1.75, 7), bombMat);
      bBody.rotation.z = Math.PI / 2;
      bomb.add(bBody);
      const bTip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 7), bombMat);
      bTip.rotation.z = -Math.PI / 2;
      bTip.position.x = 1.1;
      bomb.add(bTip);
      bomb.position.set(0, -3.2 - b * 2.6, 0.4 + b * 0.8);
      bomb.rotation.z = -0.35;
      jet.add(bomb);
    }

    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    jet.position.set(targetX - dirX * 55, 24, targetZ - dirZ * 55);
    jet.rotation.y = Math.atan2(-dirX, -dirZ);
    this.root.add(jet);

    this.jets.push({ mesh: jet, vx: dirX * 58, vz: dirZ * 58, life: 3.2 });
  }

  spawnMushroomCloud(x, y, z) {
    // BLAZING INCANDESCENT Tactical Nuke Mushroom Cloud (radiant molten orange/white-hot stem & cap, ZERO dull grey blob!)
    this._spawnFlashLight(x, y + 18, z, 0xffaa33, 85, 160, 2.5);

    const group = new THREE.Group();
    group.position.set(x, y, z);

    const stemMat = new THREE.MeshBasicMaterial({ color: "#ff9924", transparent: true, opacity: 0.92 });
    const coreMat = new THREE.MeshBasicMaterial({ color: "#fff8d6", transparent: true, opacity: 0.96 });
    const capMat = new THREE.MeshBasicMaterial({ color: "#ff5c1a", transparent: true, opacity: 0.92 });

    // Glowing molten stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 6.0, 24, 12), stemMat);
    stem.position.y = 12;
    group.add(stem);

    // Incandescent white-hot inner stem & cap
    const innerStem = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.6, 22, 10), coreMat);
    innerStem.position.y = 11.5;
    group.add(innerStem);

    const capCore = new THREE.Mesh(new THREE.IcosahedronGeometry(11.5, 1), coreMat);
    capCore.scale.set(1.35, 0.62, 1.35);
    capCore.position.y = 24.5;
    group.add(capCore);

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(7.8, 1), i % 2 === 0 ? capMat : stemMat);
      lobe.position.set(Math.cos(a) * 9.5, 24.0 + (i % 2) * 1.6, Math.sin(a) * 9.5);
      lobe.scale.set(1.15, 0.72, 1.15);
      group.add(lobe);
    }

    const collar = new THREE.Mesh(new THREE.TorusGeometry(8.5, 1.8, 8, 22), stemMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 14.5;
    group.add(collar);

    // Additive radiant glow sprites wrapping the mushroom cap & base!
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this._spawnSprite({
        tex: this.tex.fireTex,
        x: x + Math.cos(a) * 8,
        y: y + 22,
        z: z + Math.sin(a) * 8,
        vy: 3.5,
        startScale: 18,
        endScale: 36,
        life: 2.6,
        additive: true,
        color: 0xffb733,
        opacity: 0.9,
      });
    }

    group.scale.setScalar(0.55);
    this.root.add(group);

    // Massive expanding incandescent ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: "#fff3b0",
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, y + 0.7, z);
    this.root.add(ring);
    this.rings.push({ mesh: ring, mat: ringMat, startScale: 3.0, endScale: 58.0, life: 1.8, maxLife: 1.8 });

    this.nukes.push({ group, mats: [stemMat, coreMat, capMat], life: 5.5, maxLife: 5.5, x, z });
  }

  update(dt, getGroundY) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.root.remove(d.mesh);
        d.mesh.material.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= 28 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      const gy = getGroundY ? getGroundY(d.mesh.position.x, d.mesh.position.z) : 0;
      if (d.mesh.position.y < gy + 0.25) {
        d.mesh.position.y = gy + 0.25;
        d.vy = Math.abs(d.vy) * 0.42;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      if (d.life < 0.45) d.mesh.scale.multiplyScalar(0.91);
    }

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
      const sc = s.startScale + (s.endScale - s.startScale) * (1 - Math.pow(1 - p, 2));
      s.sp.scale.setScalar(sc);
      s.sp.position.x += s.vx * dt;
      s.sp.position.y += s.vy * dt;
      s.sp.position.z += s.vz * dt;
      s.mat.opacity = Math.max(0, s.baseOpacity * (1 - p * p));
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
      r.mesh.scale.setScalar(r.startScale + (r.endScale - r.startScale) * (1 - Math.pow(1 - p, 2)));
      r.mat.opacity = Math.max(0, (1 - p) * 0.92);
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
      b.mat.opacity = Math.max(0, b.life / b.maxLife);
    }

    for (let i = this.targetMarkers.length - 1; i >= 0; i--) {
      const m = this.targetMarkers[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.root.remove(m.mesh);
        m.mesh.material.dispose();
        this.targetMarkers.splice(i, 1);
        continue;
      }
      const pulse = 1 + Math.sin((1 - m.life / m.maxLife) * Math.PI * 10) * 0.08;
      m.mesh.scale.setScalar(m.baseScale * pulse);
      m.mesh.material.opacity = Math.min(0.85, (m.life / m.maxLife) * 1.2);
    }

    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i];
      j.life -= dt;
      if (j.life <= 0) {
        this.root.remove(j.mesh);
        this.jets.splice(i, 1);
        continue;
      }
      j.mesh.position.x += j.vx * dt;
      j.mesh.position.z += j.vz * dt;
    }

    for (let i = this.nukes.length - 1; i >= 0; i--) {
      const n = this.nukes[i];
      n.life -= dt;
      if (n.life <= 0) {
        this.root.remove(n.group);
        for (const m of n.mats) m.dispose();
        this.nukes.splice(i, 1);
        continue;
      }
      const p = 1 - n.life / n.maxLife;
      const grow = p < 0.16 ? 0.55 + (p / 0.16) * 0.85 : 1.40 + (p - 0.16) * 0.35;
      n.group.scale.setScalar(grow);
      n.group.rotation.y += dt * 0.28;
      const op = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 0.95;
      for (const m of n.mats) m.opacity = op;
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
