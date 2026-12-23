// Park Havoc 3D v1.2.0 — Cinematic Volumetric-Style Explosions, Swept-Wing Jet & Nuke Mushroom Cloud
import * as THREE from "./vendor/three.module.min.js";
import { createArmorTexture } from "./3d-textures.js";

export class Vfx3D {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.debris = [];
    this.effects = [];
    this.jets = [];
    this.nukes = [];
    this.beams = [];
    this.targetMarkers = [];

    this._boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._icoGeo = new THREE.IcosahedronGeometry(1, 1);
    this._rockGeo = new THREE.DodecahedronGeometry(1, 0);
    this._ringGeo = new THREE.RingGeometry(0.75, 1.0, 32);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._armorTex = createArmorTexture();
  }

  spawnPropDebris(prop, groundY = 0) {
    const count = Math.min(20, Math.max(9, Math.round(prop.radius * 3.5)));
    const c1 = new THREE.Color(prop.colorHex || "#9e6231");
    const c2 = new THREE.Color(prop.accentHex || "#38d97c");

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? c1 : c2,
        roughness: 0.82,
        flatShading: true,
      });
      const size = 0.35 + Math.random() * 0.7;
      const mesh = new THREE.Mesh(prop.material === "stone" ? this._rockGeo : this._boxGeo, mat);
      mesh.scale.set(size, size * (0.55 + Math.random() * 0.85), size);
      mesh.position.set(
        prop.x + (Math.random() - 0.5) * prop.radius * 1.15,
        groundY + 0.6 + Math.random() * Math.min(5.0, prop.height * 0.7),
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
        life: 2.3 + Math.random() * 1.2,
      });
    }
  }

  spawnExplosion(x, y, z, radius = 6, color = "#ff7b00") {
    // Cinematic multi-layered volumetric-style fireball cluster (matching mockup!)
    // 1. Bright incandescent white-yellow inner core
    const core = new THREE.Mesh(
      this._icoGeo,
      new THREE.MeshBasicMaterial({ color: "#fff9db", transparent: true, opacity: 0.98 })
    );
    core.position.set(x, y + radius * 0.25, z);
    this.root.add(core);
    this.effects.push({ mesh: core, life: 0.36, maxLife: 0.36, startScale: 0.7, endScale: radius * 0.62, rise: 3.5 });

    // 2. Layered fiery orange-red billowing fireball lobes
    const fireCols = ["#ffd166", "#ff9f1c", color, "#ff4500", "#e63946"];
    const lobes = Math.min(7, Math.max(4, Math.round(radius * 0.7)));
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + Math.random() * 0.5;
      const dist = radius * (0.18 + Math.random() * 0.28);
      const fm = new THREE.MeshStandardMaterial({
        color: fireCols[i % fireCols.length],
        emissive: fireCols[(i + 1) % fireCols.length],
        emissiveIntensity: 1.3,
        transparent: true,
        opacity: 0.95,
        flatShading: true,
      });
      const fb = new THREE.Mesh(this._icoGeo, fm);
      fb.position.set(x + Math.cos(a) * dist, y + 0.5 + Math.random() * radius * 0.45, z + Math.sin(a) * dist);
      this.root.add(fb);
      this.effects.push({
        mesh: fb,
        life: 0.68 + Math.random() * 0.25,
        maxLife: 0.93,
        startScale: 0.6,
        endScale: radius * (0.55 + Math.random() * 0.35),
        rise: 4.5 + Math.random() * 3.0,
      });
    }

    // 3. Billowing dark smoke puffs rising above the fireball
    const smokeCount = Math.min(6, Math.max(3, Math.round(radius * 0.5)));
    for (let i = 0; i < smokeCount; i++) {
      const a = (i / smokeCount) * Math.PI * 2;
      const sm = new THREE.MeshStandardMaterial({
        color: "#2b2d33",
        roughness: 0.95,
        transparent: true,
        opacity: 0.78,
        flatShading: true,
      });
      const puff = new THREE.Mesh(this._icoGeo, sm);
      puff.position.set(x + Math.cos(a) * radius * 0.35, y + radius * 0.45 + Math.random() * 2.0, z + Math.sin(a) * radius * 0.35);
      this.root.add(puff);
      this.effects.push({
        mesh: puff,
        life: 1.35 + Math.random() * 0.4,
        maxLife: 1.75,
        startScale: radius * 0.3,
        endScale: radius * 0.85,
        rise: 6.5 + Math.random() * 2.5,
      });
    }

    // 4. Expanding ground shockwave ring
    const ring = new THREE.Mesh(
      this._ringGeo,
      new THREE.MeshBasicMaterial({ color: "#ffd166", transparent: true, opacity: 0.88, side: THREE.DoubleSide })
    );
    ring.position.set(x, y + 0.3, z);
    this.root.add(ring);
    this.effects.push({ mesh: ring, life: 0.72, maxLife: 0.72, startScale: 1.0, endScale: radius * 1.65, rise: 0.1 });

    // 5. Flying fiery embers & jagged rock chunks
    const sparks = Math.min(18, Math.max(8, Math.round(radius * 1.8)));
    for (let i = 0; i < sparks; i++) {
      const isRock = i % 3 === 0;
      const sm = isRock
        ? new THREE.MeshStandardMaterial({ color: "#4a3f35", roughness: 0.9, flatShading: true })
        : new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? "#ffd166" : "#ff5400" });
      const chunk = new THREE.Mesh(isRock ? this._rockGeo : this._boxGeo, sm);
      const sz = isRock ? 0.32 + Math.random() * 0.48 : 0.18 + Math.random() * 0.25;
      chunk.scale.setScalar(sz);
      chunk.position.set(x, y + 0.7, z);
      this.root.add(chunk);
      const ang = Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * (radius * 2.5);
      this.debris.push({
        mesh: chunk,
        vx: Math.cos(ang) * spd,
        vy: 7 + Math.random() * 16,
        vz: Math.sin(ang) * spd,
        rx: 9, ry: 9, rz: 9,
        life: 1.0 + Math.random() * 0.6,
      });
    }
  }

  spawnBeam(p0, p1, color = "#38bdf8", radius = 0.08, duration = 0.22) {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = Math.max(0.2, dir.length());
    const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.94 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p0).add(p1).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.root.add(mesh);
    this.beams.push({ mesh, life: duration, maxLife: duration, geo, mat });
  }

  spawnOrbitalRailshot(p0, p1) {
    this.spawnBeam(p0, p1, "#22d3ee", 0.36, 0.6);
    this.spawnBeam(p0, p1, "#ffffff", 0.16, 0.48);
    const skyTop = new THREE.Vector3(p1.x, p1.y + 110, p1.z);
    this.spawnBeam(p1, skyTop, "#ffd166", 0.85, 0.85);
    this.spawnExplosion(p1.x, p1.y, p1.z, 9.5, "#38bdf8");
  }

  spawnMechTransformRing(x, y, z) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? "#38bdf8" : "#f97316",
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(this._ringGeo, mat);
      ring.position.set(x, y + 0.5 + i * 1.6, z);
      this.root.add(ring);
      this.effects.push({ mesh: ring, life: 0.78, maxLife: 0.78, startScale: 0.8, endScale: 10.5 + i * 3, rise: 2.8 });
    }
  }

  spawnTargetMarker(x, y, z, radius = 10, color = "#ff4d6d", duration = 2.0) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this._ringGeo, mat);
    ring.position.set(x, y + 0.25, z);
    ring.scale.setScalar(radius);
    this.root.add(ring);
    this.targetMarkers.push({ mesh: ring, life: duration, maxLife: duration, baseScale: radius, x, z, color });
  }

  spawnFighterJet(targetX, targetZ, yaw = 0) {
    // Detailed Swept-Wing Supersonic 3D Fighter Jet (matching mockup!)
    const jet = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: "#c5d1df",
      map: this._armorTex,
      roughness: 0.44,
      metalness: 0.18,
      flatShading: true,
    });
    const wingMat = new THREE.MeshStandardMaterial({ color: "#76869b", roughness: 0.48, metalness: 0.18, flatShading: true });
    const cockMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 0.7, roughness: 0.15 });
    const burnerMat = new THREE.MeshBasicMaterial({ color: "#ff9f1c" });

    // Pointed fuselage
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.0, 4.8, 6), bodyMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -5.6;
    jet.add(nose);

    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.15, 7.2, 6), bodyMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.z = 0.2;
    jet.add(fuse);

    // Swept delta wings (left & right)
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 3.2), wingMat);
      wing.position.set(sx * 3.1, -0.1, 0.8);
      wing.rotation.y = sx * -0.42;
      jet.add(wing);

      // Twin angled vertical tail stabilizers
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.3, 1.9), wingMat);
      fin.position.set(sx * 1.15, 1.25, 3.2);
      fin.rotation.z = sx * -0.22;
      jet.add(fin);

      // Twin glowing afterburners
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.2, 6), burnerMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(sx * 0.55, -0.05, 5.4);
      jet.add(flame);

      // Under-wing bombs
      const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.45, 6), wingMat);
      bomb.rotation.x = Math.PI / 2;
      bomb.position.set(sx * 2.4, -0.55, 0.5);
      jet.add(bomb);
    }

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 2.3), cockMat);
    canopy.position.set(0, 0.78, -2.0);
    jet.add(canopy);

    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    jet.position.set(targetX - dirX * 95, 30, targetZ - dirZ * 95);
    jet.rotation.y = Math.atan2(-dirX, -dirZ);
    this.root.add(jet);

    this.jets.push({ mesh: jet, vx: dirX * 86, vz: dirZ * 86, life: 2.8 });
  }

  spawnMushroomCloud(x, y, z) {
    // Towering Multi-Layered Volumetric-Style 3D Tactical Nuke Mushroom Cloud!
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const stemMat = new THREE.MeshStandardMaterial({
      color: "#ff9f1c",
      emissive: "#ff4500",
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.94,
      flatShading: true,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: "#ff5400",
      emissive: "#ff7b00",
      emissiveIntensity: 1.3,
      transparent: true,
      opacity: 0.96,
      flatShading: true,
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: "#fff7cc", transparent: true, opacity: 0.95 });
    const smokeMat = new THREE.MeshStandardMaterial({
      color: "#383430",
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
    });

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 6.2, 26, 12), stemMat);
    stem.position.y = 13;
    group.add(stem);

    // Multi-lobe fiery mushroom cap
    const capCenter = new THREE.Mesh(new THREE.IcosahedronGeometry(12.5, 1), coreMat);
    capCenter.scale.set(1.3, 0.65, 1.3);
    capCenter.position.y = 27;
    group.add(capCenter);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(8.5, 1), i % 2 === 0 ? capMat : stemMat);
      lobe.position.set(Math.cos(a) * 9.5, 25.5 + (i % 2) * 1.8, Math.sin(a) * 9.5);
      lobe.scale.set(1.15, 0.72, 1.15);
      group.add(lobe);

      // Dark billowing smoke rim around top
      const smLobe = new THREE.Mesh(new THREE.IcosahedronGeometry(6.8, 1), smokeMat);
      smLobe.position.set(Math.cos(a + 0.5) * 12.5, 29.5, Math.sin(a + 0.5) * 12.5);
      group.add(smLobe);
    }

    const collar = new THREE.Mesh(new THREE.TorusGeometry(8.0, 2.0, 8, 20), stemMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 15;
    group.add(collar);

    group.scale.setScalar(0.5);
    this.root.add(group);

    // Massive expanding shockwave ring
    const ring = new THREE.Mesh(
      this._ringGeo,
      new THREE.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0.96, side: THREE.DoubleSide })
    );
    ring.position.set(x, y + 0.7, z);
    this.root.add(ring);
    this.effects.push({ mesh: ring, life: 1.6, maxLife: 1.6, startScale: 3.0, endScale: 52.0, rise: 0.35 });

    this.nukes.push({
      group,
      mats: [stemMat, capMat, coreMat, smokeMat],
      life: 5.5,
      maxLife: 5.5,
      x,
      z,
    });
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

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        this.root.remove(e.mesh);
        e.mesh.material.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const p = 1 - e.life / e.maxLife;
      const sc = e.startScale + (e.endScale - e.startScale) * (1 - Math.pow(1 - p, 2));
      e.mesh.scale.setScalar(sc);
      e.mesh.position.y += e.rise * dt;
      e.mesh.material.opacity = Math.max(0, (1 - p) * 0.94);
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
      m.mesh.scale.setScalar(m.baseScale * (0.92 + Math.sin(m.life * 16) * 0.08));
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
      const grow = p < 0.16 ? 0.5 + (p / 0.16) * 0.85 : 1.35 + (p - 0.16) * 0.35;
      n.group.scale.setScalar(grow);
      n.group.rotation.y += dt * 0.3;
      const op = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 0.94;
      for (const m of n.mats) m.opacity = op;
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
