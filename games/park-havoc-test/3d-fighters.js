// Park Havoc 3D v2.0.1 — Photoreal Meshy PBR Armored Exosuit Fighters, Giant Battle Mech & First-Person Bodycam Weapon Viewmodel
import * as THREE from "three";

export const FIGHTER_ORDER = ["deadeye", "arsenal", "commander", "titan"];

export const FIGHTERS = {
  deadeye: {
    id: "deadeye",
    name: "Deadeye",
    role: "Sniper",
    icon: "🎯",
    maxHp: 110,
    speed: 17.5,
    sprintSpeed: 24.5,
    jumpVel: 12.6,
    color: "#3f5378",
    coatColor: "#262b42",
    accent: "#38bdf8",
    weaponModel: "fp_sniper_rifle",
    magSize: 8,
    reserveAmmo: 48,
    desc: "Tactical rail-sniper rifle with optical scope, shotgun, frag grenade & Orbital Railshot.",
    moves: [
      { id: "sniper", name: "Sniper", icon: "🎯", cd: 0.9, dmg: 36, key: "1 / LMB" },
      { id: "shotgun", name: "Shotgun", icon: "💥", cd: 1.2, dmg: 28, key: "2 / Q" },
      { id: "grenade", name: "Frag", icon: "💣", cd: 2.1, dmg: 34, key: "3 / E" },
      { id: "railshot", name: "Railshot", icon: "⚡", cd: 0, dmg: 56, ult: true, key: "4 / R" },
    ],
  },
  arsenal: {
    id: "arsenal",
    name: "Arsenal",
    role: "Plasma Assault",
    icon: "🔫",
    maxHp: 120,
    speed: 18.2,
    sprintSpeed: 25.5,
    jumpVel: 13.0,
    color: "#c85a2b",
    coatColor: "#3b1d14",
    accent: "#ff9f1c",
    weaponModel: "fp_plasma_blaster",
    magSize: 30,
    reserveAmmo: 120,
    desc: "Coiled plasma assault rifle, buckshot, heavy bazooka rocket & Hyper Gunstorm.",
    moves: [
      { id: "plasma", name: "Plasma", icon: "🔫", cd: 0.22, dmg: 14, key: "1 / LMB" },
      { id: "buckshot", name: "Buckshot", icon: "🔥", cd: 1.15, dmg: 30, key: "2 / Q" },
      { id: "bazooka", name: "Bazooka", icon: "🚀", cd: 2.0, dmg: 40, key: "3 / E" },
      { id: "gunstorm", name: "Gunstorm", icon: "🌋", cd: 0, dmg: 62, ult: true, key: "4 / R" },
    ],
  },
  commander: {
    id: "commander",
    name: "Commander",
    role: "Airstrike & Nuke",
    icon: "☢️",
    maxHp: 115,
    speed: 17.0,
    sprintSpeed: 24.0,
    jumpVel: 12.4,
    color: "#366c5c",
    coatColor: "#1d3557",
    accent: "#ffd166",
    weaponModel: "fp_plasma_blaster",
    magSize: 24,
    reserveAmmo: 96,
    desc: "Tactical pulse rifle, Supersonic Jet Air Strike, 3-Missile Salvo & Tactical Nuke.",
    moves: [
      { id: "rifle", name: "Burst", icon: "🔫", cd: 0.38, dmg: 17, key: "1 / LMB" },
      { id: "airstrike", name: "Air Strike", icon: "✈️", cd: 4.5, dmg: 46, key: "2 / Q" },
      { id: "missiles", name: "Missiles", icon: "🚀", cd: 3.0, dmg: 38, key: "3 / E" },
      { id: "nuke", name: "TAC NUKE", icon: "☢️", cd: 0, dmg: 78, ult: true, key: "4 / R" },
    ],
  },
  titan: {
    id: "titan",
    name: "Titan",
    role: "Giant Mech Suit",
    icon: "🤖",
    maxHp: 145,
    speed: 16.5,
    sprintSpeed: 23.0,
    mechSpeed: 14.2,
    jumpVel: 12.2,
    mechJumpVel: 14.6,
    color: "#d9771f",
    coatColor: "#334155",
    accent: "#38bdf8",
    weaponModel: "fp_heavy_cannon",
    magSize: 40,
    reserveAmmo: 160,
    desc: "Transform on demand into a massive Heavy Battle Mech with 40% armor & Jet Stomp!",
    moves: [
      { id: "autocannon", name: "Autocannon", icon: "🤖", cd: 0.3, dmg: 18, key: "1 / LMB" },
      { id: "micromissiles", name: "Missiles", icon: "🚀", cd: 2.5, dmg: 36, key: "2 / Q" },
      { id: "jetstomp", name: "Jet Stomp", icon: "⚡", cd: 3.2, dmg: 42, key: "3 / E" },
      { id: "overdrive", name: "Overdrive", icon: "🌟", cd: 0, dmg: 66, ult: true, key: "4 / R" },
    ],
  },
};

function createHudSprite() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.8, 1);
  return { sprite, canvas: c, ctx, tex };
}

export function createFighterMesh(fighterId, colorHex, name, isSelf = false, assets = null) {
  const f = FIGHTERS[fighterId] || FIGHTERS.arsenal;
  const root = new THREE.Group();

  // ---- Human Tactical Exosuit Group ----
  const human = new THREE.Group();
  const soldierKey = fighterId === "deadeye" ? "soldier_recon" : (fighterId === "commander" ? "soldier_specops" : "soldier_ranger");
  const riggedModel = assets?.cloneModel(soldierKey, { cloneMaterials: false });
  const exoModel = riggedModel || assets?.cloneModel("fighter_exosuit", { cloneMaterials: true });
  let mixer = null;
  const actions = {};
  let activeAction = null;
  if (riggedModel) {
    const clips = assets?.getAnimations?.(soldierKey) || [];
    if (clips.length) {
      mixer = new THREE.AnimationMixer(riggedModel);
      for (const c of clips) actions[c.name.toLowerCase()] = mixer.clipAction(c);
      activeAction = actions["idle"] || actions["aim-idle"] || Object.values(actions)[0] || null;
      if (activeAction) activeAction.play();
    }
  }
  if (exoModel) {
    // Subtle class accent tint so each fighter is distinguishable while keeping realistic PBR grime
    const tint = new THREE.Color(colorHex || f.color).lerp(new THREE.Color("#ffffff"), 0.72);
    exoModel.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.color) m.color.multiply(tint);
        }
      }
    });
    exoModel.scale.setScalar(1.08);
    exoModel.rotation.y = Math.PI;
    human.add(exoModel);
  } else {
    const fallback = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 1.1, 6, 12),
      new THREE.MeshStandardMaterial({ color: colorHex || f.color, roughness: 0.65, metalness: 0.35 })
    );
    fallback.position.y = 1.05;
    human.add(fallback);
  }

  // Mounted class weapon on right side of soldier
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.36, 1.32, -0.34);
  const wMdl = assets?.cloneModel(f.weaponModel || "fp_plasma_blaster");
  if (wMdl) {
    wMdl.scale.setScalar(1.15);
    wMdl.rotation.y = Math.PI / 2;
    gunPivot.add(wMdl);
  }
  const humanMuzzle = new THREE.Object3D();
  humanMuzzle.position.set(0, 0.05, -0.82);
  gunPivot.add(humanMuzzle);
  let rightHandBone = null;
  if (riggedModel) {
    riggedModel.traverse((o) => {
      if (!rightHandBone && (o.name === "RightHand" || /righthand/i.test(o.name || ""))) rightHandBone = o;
    });
  }
  if (rightHandBone) {
    gunPivot.position.set(0.03, 0.08, 0.05);
    gunPivot.rotation.set(-Math.PI * 0.44, Math.PI * 0.5, 0.08);
    gunPivot.scale.setScalar(0.85);
    rightHandBone.add(gunPivot);
  } else {
    human.add(gunPivot);
  }

  // Subtle tactical visor beacon on opponents
  if (!isSelf) {
    const visorBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: f.accent })
    );
    visorBeacon.position.set(0, 1.72, -0.2);
    human.add(visorBeacon);
  }
  root.add(human);

  // ---- Massive Heavy Battle Mech Suit Group ----
  const mech = new THREE.Group();
  mech.visible = false;
  const mechModel = assets?.cloneModel("titan_mech");
  if (mechModel) {
    mechModel.scale.setScalar(1.15);
    mechModel.rotation.y = Math.PI;
    mech.add(mechModel);
  } else {
    const fb = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 4.6, 2.0),
      new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.5, metalness: 0.7 })
    );
    fb.position.y = 2.3;
    mech.add(fb);
  }
  // Glowing orange visor slit + shoulder thruster glow
  const mechVisor = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.16, 0.16),
    new THREE.MeshBasicMaterial({ color: "#ff7a18" })
  );
  mechVisor.position.set(0, 4.25, -0.85);
  mech.add(mechVisor);

  const mechMuzzle = new THREE.Object3D();
  mechMuzzle.position.set(1.45, 3.3, -1.7);
  mech.add(mechMuzzle);
  root.add(mech);

  // ---- Spawn Shield Aura ----
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.09, depthWrite: false })
  );
  shieldMesh.position.y = 1.15;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // ---- Overhead Tactical Name/HP Tag (for opponents only) ----
  let hud = null;
  if (!isSelf) {
    hud = createHudSprite();
    hud.sprite.position.set(0, 2.75, 0);
    root.add(hud.sprite);
  }

  let isMechMode = false;

  const ctrl = {
    root,
    human,
    mech,
    isSelf,
    setMechMode(active) {
      isMechMode = Boolean(active);
      human.visible = !isMechMode;
      mech.visible = isMechMode;
      if (hud) hud.sprite.position.y = isMechMode ? 6.1 : 2.75;
      shieldMesh.scale.setScalar(isMechMode ? 2.6 : 1.0);
      shieldMesh.position.y = isMechMode ? 2.8 : 1.15;
    },
    setSpawnShield(active) {
      shieldMesh.visible = Boolean(active);
    },
    getMuzzleWorldPos(out = new THREE.Vector3()) {
      root.updateMatrixWorld(true);
      const src = isMechMode ? mechMuzzle : humanMuzzle;
      return src.getWorldPosition(out);
    },
    updateHud(hp, maxHp, displayName = name) {
      if (!hud) return;
      const { ctx, canvas, tex } = hud;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(8, 12, 18, 0.72)";
      ctx.fillRect(16, 6, 224, 48);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 6, 224, 48);
      ctx.fillStyle = "#f1f5f9";
      ctx.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText(String(displayName).toUpperCase().slice(0, 14), 128, 28);
      const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(28, 38, 200, 9);
      ctx.fillStyle = pct > 0.5 ? "#4ade80" : pct > 0.25 ? "#facc15" : "#ef4444";
      ctx.fillRect(28, 38, 200 * pct, 9);
      tex.needsUpdate = true;
    },
    animate(dt, { speed = 0, airborne = false, recoil = 0, pitch = 0, time = 0 } = {}) {
      if (mixer) {
        const wantName = airborne ? "jump" : (recoil > 0.25 ? "fire" : (speed > 2.5 ? "run" : (speed > 0.35 ? "walk" : "idle")));
        const nextAct = actions[wantName] || actions["idle"] || activeAction;
        if (nextAct && nextAct !== activeAction) {
          nextAct.reset().fadeIn(0.14).play();
          if (activeAction) activeAction.fadeOut(0.14);
          activeAction = nextAct;
        }
        mixer.update(dt);
      }
      const moving = speed > 0.8 && !airborne;
      if (isMechMode) {
        const stride = moving ? Math.sin(time * 7.2) : Math.sin(time * 1.8) * 0.15;
        mech.position.y = moving ? Math.abs(stride) * 0.22 : Math.sin(time * 1.8) * 0.05;
        mech.rotation.z = moving ? stride * 0.045 : 0;
        mech.rotation.x = moving ? 0.04 : 0;
      } else {
        const stride = moving ? Math.sin(time * 11.5) : 0;
        human.position.y = moving ? Math.abs(stride) * 0.1 : Math.sin(time * 2.4) * 0.02;
        human.rotation.z = moving ? stride * 0.04 : 0;
        human.rotation.x = moving ? 0.06 : 0;
        gunPivot.rotation.x = THREE.MathUtils.clamp(pitch, -0.7, 0.7) + recoil * 0.22;
        gunPivot.position.z = -0.34 + recoil * 0.12;
      }
      if (shieldMesh.visible) shieldMesh.rotation.y += dt * 1.6;
    },
  };

  if (hud) ctrl.updateHud(f.maxHp, f.maxHp, name);
  return ctrl;
}

// ---- First-Person Bodycam Weapon + Gloved Hands Viewmodel (v2.0.1) ----
// Uses the Meshy model that already includes gloved hands gripping a rifle.
// Rendered later on its own camera (FOV ~57) so it stays a natural lower-right size.
const _vmMuzzle = new THREE.Vector3();
const _vmView = new THREE.Vector3();

export class FirstPersonViewmodel {
  constructor(camera, assets) {
    this.camera = camera;
    this.assets = assets;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.weaponHolder = new THREE.Group();
    this.root.add(this.weaponHolder);

    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(57, camera.aspect, 0.02, 8);
    this.vmCamera.layers.set(1);
    this.vmScene.add(this.vmCamera);
    // Move the viewmodel root off the world camera and onto the viewmodel camera.
    this.camera.remove(this.root);
    this.vmCamera.add(this.root);

    const hemi = new THREE.HemisphereLight("#d7e3f0", "#2a241c", 0.55);
    hemi.layers.set(1);
    this.vmScene.add(hemi);
    const key = new THREE.DirectionalLight("#ffe2b8", 1.55);
    key.position.set(-0.6, 1.1, 0.8);
    key.layers.set(1);
    this.vmScene.add(key);
    const fill = new THREE.DirectionalLight("#9eb6cc", 0.45);
    fill.position.set(0.8, 0.2, 0.4);
    fill.layers.set(1);
    this.vmScene.add(fill);
    const rim = new THREE.DirectionalLight("#ffd0a0", 0.55);
    rim.position.set(0.2, 0.4, -1.0);
    rim.layers.set(1);
    this.vmScene.add(rim);

    this.muzzleFlashLight = new THREE.PointLight("#ffb15a", 0, 4, 1.6);
    this.muzzleFlashLight.position.set(0.16, -0.08, -0.95);
    this.muzzleFlashLight.layers.set(1);
    this.vmCamera.add(this.muzzleFlashLight);

    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.045, 1),
      new THREE.MeshBasicMaterial({ color: "#ffd9a0", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.muzzleFlashMesh.position.set(0.15, -0.07, -0.92);
    this.muzzleFlashMesh.visible = false;
    this.muzzleFlashMesh.layers.set(1);
    this.vmCamera.add(this.muzzleFlashMesh);

    this.currentKey = null;
    this.swayX = 0;
    this.swayY = 0;
    this.recoil = 0;
    this.flashTimer = 0;
    this.coilMat = null;
    this.visible = true;

    this.setWeapon("fp_gloved_hands");
  }

  _markLayer(obj) {
    obj.traverse((o) => {
      o.layers.set(1);
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          m.envMapIntensity = 0.35;
          if (m.map) {
            m.map.anisotropy = 8;
            m.map.generateMipmaps = true;
            m.map.minFilter = THREE.LinearMipmapLinearFilter;
            m.map.magFilter = THREE.LinearFilter;
            m.map.needsUpdate = true;
          }
          if (m.normalMap) {
            m.normalMap.anisotropy = 8;
            m.normalMap.generateMipmaps = true;
            m.normalMap.minFilter = THREE.LinearMipmapLinearFilter;
          }
          // Keep gunmetal dark; don't let the warm sun blow it to gold.
          if (m.color) m.color.set("#c8cdd2");
          if (typeof m.metalness === "number") m.metalness = Math.min(m.metalness, 0.72);
          if (typeof m.roughness === "number") m.roughness = Math.max(0.38, m.roughness);
          m.needsUpdate = true;
        }
      }
    });
  }

  setWeapon(_modelKey) {
    // Always use the hands-on-rifle model so gloved hands grip the weapon.
    const modelKey = "fp_gloved_hands";
    if (this.currentKey === modelKey && this.weaponHolder.children.length) return;
    this.currentKey = modelKey;
    while (this.weaponHolder.children.length) {
      this.weaponHolder.remove(this.weaponHolder.children[0]);
    }

    const gun = this.assets?.cloneModel(modelKey, { cloneMaterials: true });
    if (gun) {
      const box = new THREE.Box3().setFromObject(gun);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      // Longest axis is X in the exported model. Rotate so barrel points down -Z,
      // then yaw slightly inward so the muzzle aims toward the crosshair.
      const rotY = sz.x >= sz.z ? -Math.PI * 0.5 : Math.PI;
      gun.rotation.set(0.02, rotY + 0.18, 0.02);
      gun.scale.setScalar(1.05);
      gun.position.set(0.20, -0.20, -0.52);
      this._markLayer(gun);
      this.weaponHolder.add(gun);
    }

    // Small glowing coil accent, kept dim so bloom cannot blow the gun out.
    this.coilMat = new THREE.MeshBasicMaterial({
      color: "#3aa0ff",
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 10), this.coilMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(0.02, -0.02, -0.35);
    coil.visible = false;
    coil.layers.set(1);
    this.weaponHolder.add(coil);
  }

  // v2.0.2: world-space point that projects to the same screen pixel as the visible first-person muzzle.
  // The viewmodel is drawn with its own camera (FOV 57) on top of the world (FOV ~78), so the world
  // muzzle of the hidden third-person body does not line up with the gun you see.
  getScreenAlignedMuzzle(worldCamera, out = new THREE.Vector3()) {
    this.vmCamera.updateMatrixWorld(true);
    this.muzzleFlashMesh.getWorldPosition(_vmMuzzle);
    _vmMuzzle.applyMatrix4(this.vmCamera.matrixWorldInverse);
    if (_vmMuzzle.z > -0.05) _vmMuzzle.z = -0.05;
    const tv = Math.tan(THREE.MathUtils.degToRad(this.vmCamera.fov) / 2);
    const tw = Math.tan(THREE.MathUtils.degToRad(worldCamera.fov) / 2);
    const k = tv / tw;
    const depth = 1.3;
    _vmView.set((_vmMuzzle.x / -_vmMuzzle.z) * k * depth, (_vmMuzzle.y / -_vmMuzzle.z) * k * depth, -depth);
    worldCamera.updateMatrixWorld(true);
    return out.copy(_vmView).applyMatrix4(worldCamera.matrixWorld);
  }

  triggerFire(colorHex = "#ffb15a") {
    this.recoil = 1.0;
    this.flashTimer = 0.05;
    this.muzzleFlashLight.color.set(colorHex);
    this.muzzleFlashLight.intensity = 2.2;
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashMesh.scale.setScalar(0.7 + Math.random() * 0.35);
  }

  update(dt, { visible = true, speed = 0, sprinting = false, mouseDX = 0, mouseDY = 0, time = 0, isMech = false } = {}) {
    this.visible = visible;
    this.root.visible = visible;
    if (!visible) return;

    const targetSwayX = THREE.MathUtils.clamp(-mouseDX * 0.00055, -0.035, 0.035);
    const targetSwayY = THREE.MathUtils.clamp(mouseDY * 0.00045, -0.028, 0.028);
    this.swayX += (targetSwayX - this.swayX) * Math.min(1, 10 * dt);
    this.swayY += (targetSwayY - this.swayY) * Math.min(1, 10 * dt);

    const walkAmp = Math.min(1, speed / 14) * (sprinting ? 1.25 : 1.0);
    const bobFreq = sprinting ? 12.0 : 8.5;
    const bobX = Math.cos(time * bobFreq * 0.5) * 0.012 * walkAmp;
    const bobY = Math.abs(Math.sin(time * bobFreq * 0.5)) * 0.014 * walkAmp + Math.sin(time * 1.9) * 0.002;

    this.recoil = Math.max(0, this.recoil - dt * 6.5);
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.muzzleFlashLight.intensity = 0;
        this.muzzleFlashMesh.visible = false;
      }
    }

    const mechScale = isMech ? 1.08 : 1.0;
    this.weaponHolder.scale.setScalar(mechScale);
    this.weaponHolder.position.set(
      this.swayX + bobX,
      this.swayY - bobY + this.recoil * 0.012,
      this.recoil * 0.05
    );
    this.weaponHolder.rotation.set(
      this.recoil * 0.08 - this.swayY * 0.35,
      this.swayX * 0.4,
      -this.swayX * 0.5 + (sprinting ? 0.06 : 0)
    );

    if (this.coilMat) {
      this.coilMat.opacity = 0.42 + Math.sin(time * 7.0) * 0.1 + this.recoil * 0.15;
    }
  }
}
