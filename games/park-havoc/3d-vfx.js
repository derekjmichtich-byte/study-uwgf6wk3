// Park Havoc 3D — Explosions, 3D Debris Physics, Fighter Jet Air Strike & Tactical Nuke Mushroom Cloud
import * as THREE from "./vendor/three.module.min.js";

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
    this._sphereGeo = new THREE.SphereGeometry(1, 12, 10);
    this._ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
    this._ringGeo.rotateX(-Math.PI / 2);
  }

  spawnPropDebris(prop, groundY = 0) {
    const count = Math.min(18, Math.max(8, Math.round(prop.radius * 3.5)));
    const c1 = new THREE.Color(prop.colorHex || "#9e6231");
    const c2 = new THREE.Color(prop.accentHex || "#38d97c");

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? c1 : c2,
        roughness: 0.8,
        flatShading: true,
      });
      const size = 0.35 + Math.random() * 0.65;
      const mesh = new THREE.Mesh(this._boxGeo, mat);
      mesh.scale.set(size, size * (0.6 + Math.random() * 0.8), size);
      mesh.position.set(
        prop.x + (Math.random() - 0.5) * prop.radius * 1.1,
        groundY + 0.5 + Math.random() * Math.min(4.2, prop.height * 0.7),
        prop.z + (Math.random() - 0.5) * prop.radius * 1.1
      );
      mesh.castShadow = true;
      this.root.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 11;
      this.debris.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 5.5 + Math.random() * 10,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
        rz: (Math.random() - 0.5) * 10,
        life: 2.2 + Math.random() * 1.2,
        maxLife: 3.4,
      });
    }
  }

  spawnExplosion(x, y, z, radius = 5, color = "#ff7b00") {
    // Core fireball
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const ball = new THREE.Mesh(this._sphereGeo, mat);
    ball.position.set(x, y + 0.4, z);
    ball.scale.setScalar(0.6);
    this.root.add(ball);
    this.effects.push({
      mesh: ball,
      life: 0.55,
      maxLife: 0.55,
      startScale: 0.6,
      endScale: radius * 0.95,
      rise: 2.2,
    });

    // Bright inner flash
    const flashMat = new THREE.MeshBasicMaterial({ color: "#fff7cc", transparent: true, opacity: 0.95 });
    const flash = new THREE.Mesh(this._sphereGeo, flashMat);
    flash.position.set(x, y + 0.4, z);
    this.root.add(flash);
    this.effects.push({
      mesh: flash,
      life: 0.25,
      maxLife: 0.25,
      startScale: 0.4,
      endScale: radius * 0.6,
      rise: 0.8,
    });

    // Expanding ground shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({ color: "#ffd166", transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, y + 0.25, z);
    this.root.add(ring);
    this.effects.push({
      mesh: ring,
      life: 0.65,
      maxLife: 0.65,
      startScale: 0.8,
      endScale: radius * 1.45,
      rise: 0.1,
      isRing: true,
    });

    // Flying sparks / dirt chunks
    const sparks = Math.min(14, Math.max(6, Math.round(radius * 1.4)));
    for (let i = 0; i < sparks; i++) {
      const sm = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? "#ffd166" : "#ff4d6d" });
      const cube = new THREE.Mesh(this._boxGeo, sm);
      const sz = 0.22 + Math.random() * 0.35;
      cube.scale.setScalar(sz);
      cube.position.set(x, y + 0.5, z);
      this.root.add(cube);
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * (radius * 2.2);
      this.debris.push({
        mesh: cube,
        vx: Math.cos(ang) * spd,
        vy: 5 + Math.random() * 12,
        vz: Math.sin(ang) * spd,
        rx: 8,
        ry: 8,
        rz: 8,
        life: 0.85 + Math.random() * 0.5,
        maxLife: 1.35,
      });
    }
  }

  spawnBeam(p0, p1, color = "#38bdf8", radius = 0.08, duration = 0.22) {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = Math.max(0.2, dir.length());
    const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p0).add(p1).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.root.add(mesh);
    this.beams.push({ mesh, life: duration, maxLife: duration, geo, mat });
  }

  spawnOrbitalRailshot(p0, p1) {
    this.spawnBeam(p0, p1, "#22d3ee", 0.32, 0.55);
    this.spawnBeam(p0, p1, "#ffffff", 0.14, 0.45);
    // Vertical orbital sky column at impact
    const skyTop = new THREE.Vector3(p1.x, p1.y + 75, p1.z);
    this.spawnBeam(p1, skyTop, "#ffd166", 0.65, 0.75);
    this.spawnExplosion(p1.x, p1.y, p1.z, 7.5, "#38bdf8");
  }

  spawnMechTransformRing(x, y, z) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? "#22d3ee" : "#c084fc",
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(this._ringGeo, mat);
      ring.position.set(x, y + 0.4 + i * 1.4, z);
      this.root.add(ring);
      this.effects.push({
        mesh: ring,
        life: 0.75,
        maxLife: 0.75,
        startScale: 0.6,
        endScale: 8.5 + i * 2.5,
        rise: 2.5,
        isRing: true,
      });
    }
  }

  spawnTargetMarker(x, y, z, radius = 8, color = "#ff4d6d", duration = 2.0) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this._ringGeo, mat);
    ring.position.set(x, y + 0.2, z);
    ring.scale.setScalar(radius);
    this.root.add(ring);
    this.targetMarkers.push({ mesh: ring, life: duration, maxLife: duration, baseScale: radius, x, z, color });
  }

  spawnFighterJet(targetX, targetZ, yaw = 0) {
    // Low-poly 3D fighter jet roaring across the park!
    const jet = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.35, metalness: 0.6, flatShading: true });
    const wingMat = new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.45, metalness: 0.5, flatShading: true });
    const cockMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 0.8 });
    const burnerMat = new THREE.MeshBasicMaterial({ color: "#ff9f1c" });

    const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.95, 7.5, 6), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    jet.add(fuselage);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.25, 2.4), wingMat);
    wings.position.set(0, 0, 0.5);
    jet.add(wings);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.9, 1.5), wingMat);
    tail.position.set(0, 1.0, 2.8);
    jet.add(tail);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 1.6), cockMat);
    canopy.position.set(0, 0.6, -0.7);
    jet.add(canopy);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 6), burnerMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0, 4.8);
    jet.add(flame);

    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    jet.position.set(targetX - dirX * 90, 32, targetZ - dirZ * 90);
    jet.rotation.y = Math.atan2(-dirX, -dirZ);
    this.root.add(jet);

    this.jets.push({
      mesh: jet,
      vx: dirX * 82,
      vz: dirZ * 82,
      life: 2.6,
    });
  }

  spawnMushroomCloud(x, y, z) {
    // Iconic towering glowing 3D Tactical Nuke Mushroom Cloud!
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const stemMat = new THREE.MeshStandardMaterial({
      color: "#ff9f1c",
      emissive: "#ff4500",
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.92,
      flatShading: true,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: "#ff4d6d",
      emissive: "#ff6b00",
      emissiveIntensity: 1.15,
      transparent: true,
      opacity: 0.95,
      flatShading: true,
    });
    const topGlowMat = new THREE.MeshBasicMaterial({
      color: "#fff3b0",
      transparent: true,
      opacity: 0.9,
    });

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 5.2, 20, 12), stemMat);
    stem.position.y = 10;
    group.add(stem);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(11.5, 14, 10), capMat);
    cap.scale.set(1.25, 0.62, 1.25);
    cap.position.y = 21;
    group.add(cap);

    const capCore = new THREE.Mesh(new THREE.SphereGeometry(6.8, 12, 8), topGlowMat);
    capCore.scale.set(1.2, 0.55, 1.2);
    capCore.position.y = 22.5;
    group.add(capCore);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(6.2, 1.5, 8, 18), stemMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 13;
    group.add(collar);

    group.scale.setScalar(0.45);
    this.root.add(group);

    // Massive expanding shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0.95, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.set(x, y + 0.6, z);
    this.root.add(ring);
    this.effects.push({
      mesh: ring,
      life: 1.4,
      maxLife: 1.4,
      startScale: 2.0,
      endScale: 38.0,
      rise: 0.3,
      isRing: true,
    });

    this.nukes.push({
      group,
      mats: [stemMat, capMat, topGlowMat],
      life: 4.8,
      maxLife: 4.8,
      x,
      z,
    });
  }

  update(dt, getGroundY) {
    // Debris physics with gravity + ground bounce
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
      d.mesh.rotation.z += d.rz * dt;

      const gy = getGroundY ? getGroundY(d.mesh.position.x, d.mesh.position.z) : 0;
      if (d.mesh.position.y < gy + 0.2) {
        d.mesh.position.y = gy + 0.2;
        d.vy = Math.abs(d.vy) * 0.42;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      if (d.life < 0.5) {
        d.mesh.scale.multiplyScalar(0.92);
      }
    }

    // Expanding fireballs & rings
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
      e.mesh.material.opacity = Math.max(0, (1 - p) * 0.92);
    }

    // Beams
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

    // Target markers
    for (let i = this.targetMarkers.length - 1; i >= 0; i--) {
      const m = this.targetMarkers[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.root.remove(m.mesh);
        m.mesh.material.dispose();
        this.targetMarkers.splice(i, 1);
        continue;
      }
      const pulse = 0.92 + Math.sin(m.life * 16) * 0.08;
      m.mesh.scale.setScalar(m.baseScale * pulse);
    }

    // Fighter Jets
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

    // Tactical Nuke Mushroom Clouds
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
      const grow = p < 0.16 ? 0.45 + (p / 0.16) * 0.75 : 1.2 + (p - 0.16) * 0.3;
      n.group.scale.set(grow, grow, grow);
      n.group.rotation.y += dt * 0.35;
      const op = p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 0.94;
      for (const m of n.mats) m.opacity = op;
    }
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
