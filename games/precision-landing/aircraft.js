import * as THREE from "./vendor/three.module.min.js";
import { createCarbonTexture, createThermalTileTexture } from "./textures.js";

export const AIRCRAFT_LIST = [
  {
    id: "f18",
    name: "F/A-18 Hornet",
    short: "F/A-18",
    icon: "🛩️",
    role: "Carrier Strike Fighter",
    tag: "TAILHOOK + AB",
    approachKts: 138,
    stallKts: 105,
    maxKts: 260,
    minKts: 90,
    accel: 34,
    drag: 0.014,
    liftFactor: 1.0,
    pitchRate: 1.25,
    rollRate: 2.1,
    hasTailhook: true,
    hasAfterburner: true,
    hasReversers: false,
    hasDragChute: false,
    isHeli: false,
    isTiltrotor: false,
    isGlider: false,
    gearHeight: 2.2,
    chaseOffset: [0, 5.2, 19.5],
    cockpitOffset: [0, 1.45, -3.2],
  },
  {
    id: "747",
    name: "Boeing 747 Jumbo",
    short: "B747-400",
    icon: "🛫",
    role: "Heavy Commercial Airliner",
    tag: "4 TURBOFANS · REV",
    approachKts: 146,
    stallKts: 112,
    maxKts: 235,
    minKts: 98,
    accel: 19,
    drag: 0.013,
    liftFactor: 0.96,
    pitchRate: 0.72,
    rollRate: 0.95,
    hasTailhook: false,
    hasAfterburner: false,
    hasReversers: true,
    hasDragChute: false,
    isHeli: false,
    isTiltrotor: false,
    isGlider: false,
    gearHeight: 3.4,
    chaseOffset: [0, 10.5, 36],
    cockpitOffset: [0, 3.6, -9.8],
  },
  {
    id: "b2",
    name: "B-2 Stealth Bomber",
    short: "B-2 SPIRIT",
    icon: "🦇",
    role: "Flying-Wing Stealth",
    tag: "CARBON · SPLIT RUDDER",
    approachKts: 132,
    stallKts: 96,
    maxKts: 245,
    minKts: 85,
    accel: 24,
    drag: 0.010,
    liftFactor: 1.15,
    pitchRate: 0.88,
    rollRate: 1.25,
    hasTailhook: false,
    hasAfterburner: false,
    hasReversers: false,
    hasDragChute: false,
    isHeli: false,
    isTiltrotor: false,
    isGlider: false,
    gearHeight: 2.3,
    chaseOffset: [0, 7.2, 26],
    cockpitOffset: [0, 1.35, -3.5],
  },
  {
    id: "apache",
    name: "AH-64 Apache",
    short: "APACHE",
    icon: "🚁",
    role: "Attack Helicopter",
    tag: "VTOL HOVER PHYSICS",
    approachKts: 58,
    stallKts: 0,
    maxKts: 145,
    minKts: 0,
    accel: 22,
    drag: 0.025,
    liftFactor: 1.0,
    pitchRate: 1.1,
    rollRate: 1.35,
    hasTailhook: false,
    hasAfterburner: false,
    hasReversers: false,
    hasDragChute: false,
    isHeli: true,
    isTiltrotor: false,
    isGlider: false,
    gearHeight: 2.1,
    chaseOffset: [0, 6.2, 18.5],
    cockpitOffset: [0, 1.2, -2.5],
  },
  {
    id: "osprey",
    name: "V-22 Osprey",
    short: "V-22 OSPREY",
    icon: "🔄",
    role: "Tiltrotor VTOL Aircraft",
    tag: "0°–90° NACELLE TILT",
    approachKts: 112,
    stallKts: 65,
    maxKts: 215,
    minKts: 0,
    accel: 26,
    drag: 0.017,
    liftFactor: 1.05,
    pitchRate: 0.98,
    rollRate: 1.35,
    hasTailhook: false,
    hasAfterburner: false,
    hasReversers: false,
    hasDragChute: false,
    isHeli: false,
    isTiltrotor: true,
    isGlider: false,
    gearHeight: 2.4,
    chaseOffset: [0, 7.2, 22.5],
    cockpitOffset: [0, 1.4, -4.2],
  },
  {
    id: "shuttle",
    name: "NASA Space Shuttle",
    short: "OV-103 SHUTTLE",
    icon: "🚀",
    role: "Unpowered Orbiter",
    tag: "STEEP GLIDE + CHUTE",
    approachKts: 195,
    stallKts: 148,
    maxKts: 310,
    minKts: 135,
    accel: 0,
    drag: 0.018,
    liftFactor: 0.85,
    pitchRate: 0.95,
    rollRate: 1.3,
    hasTailhook: false,
    hasAfterburner: false,
    hasReversers: false,
    hasDragChute: true,
    isHeli: false,
    isTiltrotor: false,
    isGlider: true,
    gearHeight: 2.8,
    chaseOffset: [0, 8.8, 28.5],
    cockpitOffset: [0, 2.35, -7.2],
  },
];

export function getAircraftSpec(id) {
  return AIRCRAFT_LIST.find((a) => a.id === id) || AIRCRAFT_LIST[0];
}

function addCastShadow(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

function makeGearLeg(x, y, z, len = 1.6, wheelR = 0.38, dual = false) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const strutMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.28 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161920, metalness: 0.05, roughness: 0.88 });
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, len, 10), strutMat);
  strut.position.y = -len * 0.5;
  g.add(strut);

  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  if (dual) {
    const w1 = new THREE.Mesh(wheelGeo, tireMat);
    w1.position.set(-0.26, -len, 0);
    const w2 = new THREE.Mesh(wheelGeo, tireMat);
    w2.position.set(0.26, -len, 0);
    g.add(w1, w2);
  } else {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(0, -len, 0);
    g.add(w);
  }
  return g;
}

function makeNavLights(root, spanHalf, zPos, tailY, tailZ) {
  const red = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2b3a })
  );
  red.position.set(-spanHalf, 0.1, zPos);
  const green = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x22ff77 })
  );
  green.position.set(spanHalf, 0.1, zPos);
  const strobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  strobe.position.set(0, tailY, tailZ);
  root.add(red, green, strobe);
  return { strobe };
}

export function buildAircraftModel(id) {
  const root = new THREE.Group();
  const anim = {
    gearGroup: new THREE.Group(),
    flaps: [],
    rotors: [],
    fans: [],
    afterburners: [],
    tailhook: null,
    nacelles: [],
    dragChute: null,
    speedbrakeL: null,
    speedbrakeR: null,
    strobe: null,
  };
  root.add(anim.gearGroup);

  const carbonTex = createCarbonTexture();
  const tileTex = createThermalTileTexture();

  if (id === "f18") {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x8d99a8, metalness: 0.45, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.25,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2e3642, metalness: 0.65, roughness: 0.4 });
    const goldGlass = new THREE.MeshPhysicalMaterial({
      color: 0xd9a036, metalness: 0.25, roughness: 0.08, transmission: 0.35, clearcoat: 1.0,
    });

    // Fuselage
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 11.5, 16), bodyMat);
    fuse.rotation.x = Math.PI / 2;
    root.add(fuse);

    // Nose radome
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.6, 16), darkMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -7.55;
    root.add(nose);

    // Bubble canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), goldGlass);
    canopy.scale.set(0.88, 0.85, 2.5);
    canopy.position.set(0, 0.68, -2.9);
    root.add(canopy);

    // LEX strakes + Main swept wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.8, 0.2);
    wingShape.lineTo(6.2, 2.3);
    wingShape.lineTo(6.2, 3.4);
    wingShape.lineTo(0.9, 2.8);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03 });
    wingGeo.rotateX(Math.PI / 2);
    const wingR = new THREE.Mesh(wingGeo, bodyMat);
    wingR.position.set(0, 0.08, -0.4);
    const wingL = wingR.clone();
    wingL.scale.x = -1;
    root.add(wingR, wingL);

    // Wingtip rails + Sidewinders
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }));
      m.rotation.x = Math.PI / 2;
      m.position.set(side * 6.3, 0.0, 2.3);
      root.add(m);
    }

    // Animated flaps
    for (const side of [-1, 1]) {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.65), darkMat);
      fl.position.set(side * 2.5, -0.05, 2.6);
      root.add(fl);
      anim.flaps.push(fl);
    }

    // Twin canted vertical tails
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 2.2), bodyMat);
      tail.position.set(side * 1.15, 1.3, 4.1);
      tail.rotation.z = -side * 0.32;
      tail.rotation.x = -0.22;
      root.add(tail);

      const stab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.3), bodyMat);
      stab.position.set(side * 2.1, -0.05, 5.1);
      root.add(stab);
    }

    // Twin jet nozzles + glowing afterburners
    const abMat = new THREE.MeshBasicMaterial({ color: 0xff8c2a, transparent: true, opacity: 0.85 });
    for (const side of [-1, 1]) {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.1, 14), darkMat);
      noz.rotation.x = Math.PI / 2;
      noz.position.set(side * 0.52, -0.05, 6.0);
      root.add(noz);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.38, 3.2, 12), abMat.clone());
      flame.rotation.x = Math.PI / 2;
      flame.position.set(side * 0.52, -0.05, 8.1);
      root.add(flame);
      anim.afterburners.push(flame);
    }

    // Working Tailhook
    const hookPivot = new THREE.Group();
    hookPivot.position.set(0, -0.45, 5.2);
    const hookArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), darkMat);
    hookArm.rotation.x = Math.PI / 2;
    hookArm.position.z = 1.2;
    const hookTip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.22), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
    hookTip.position.set(0, -0.08, 2.35);
    hookPivot.add(hookArm, hookTip);
    root.add(hookPivot);
    anim.tailhook = hookPivot;

    // Gear
    anim.gearGroup.add(makeGearLeg(0, -0.5, -4.6, 1.5, 0.32, true));
    anim.gearGroup.add(makeGearLeg(-1.7, -0.5, 1.4, 1.5, 0.38, false));
    anim.gearGroup.add(makeGearLeg(1.7, -0.5, 1.4, 1.5, 0.38, false));

    anim.strobe = makeNavLights(root, 6.3, 2.4, 2.5, 4.4).strobe;
  } else if (id === "747") {
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf3f6fb, metalness: 0.15, roughness: 0.22, clearcoat: 0.75, clearcoatRoughness: 0.14,
    });
    const blueMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c4a8a, metalness: 0.35, roughness: 0.25, clearcoat: 0.6,
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xb8c4d4, metalness: 0.85, roughness: 0.22 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.35 });

    // Main widebody fuselage
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 21.0, 20), whiteMat);
    fuse.rotation.x = Math.PI / 2;
    root.add(fuse);

    // Nose cone & tail cone
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), whiteMat);
    nose.scale.set(1, 1, 2.0);
    nose.position.z = -10.5;
    root.add(nose);

    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 6.5, 18), whiteMat);
    tailCone.rotation.x = Math.PI / 2;
    tailCone.position.set(0, 0.35, 13.7);
    root.add(tailCone);

    // Iconic 747 Upper-Deck Hump
    const hump = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.38, 8.2, 16), whiteMat);
    hump.rotation.x = Math.PI / 2;
    hump.position.set(0, 1.25, -5.8);
    root.add(hump);
    const humpNose = new THREE.Mesh(new THREE.SphereGeometry(1.22, 14, 12), whiteMat);
    humpNose.scale.set(1, 0.9, 1.7);
    humpNose.position.set(0, 1.25, -9.9);
    root.add(humpNose);

    // Cockpit windows on upper deck
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.6), darkMat);
    win.position.set(0, 1.6, -11.3);
    root.add(win);

    // Swept Wings + Winglets
    const wShape = new THREE.Shape();
    wShape.moveTo(1.5, -2.5);
    wShape.lineTo(15.5, 4.8);
    wShape.lineTo(15.5, 6.6);
    wShape.lineTo(1.5, 3.2);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05 });
    wGeo.rotateX(Math.PI / 2);
    const wR = new THREE.Mesh(wGeo, whiteMat);
    wR.position.set(0, -0.35, 0);
    const wL = wR.clone();
    wL.scale.x = -1;
    root.add(wR, wL);

    // Winglets
    for (const side of [-1, 1]) {
      const wl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 1.4), blueMat);
      wl.position.set(side * 15.5, 0.35, 5.7);
      wl.rotation.z = -side * 0.28;
      root.add(wl);

      const fl = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.14, 1.0), metalMat);
      fl.position.set(side * 5.8, -0.45, 3.5);
      fl.rotation.y = side * -0.34;
      root.add(fl);
      anim.flaps.push(fl);
    }

    // 4 Underwing Turbofan Engines with Spinning Fans
    const engPositions = [
      [-5.6, -1.4, -0.4], [-10.2, -1.15, 2.2],
      [5.6, -1.4, -0.4], [10.2, -1.15, 2.2],
    ];
    for (const [ex, ey, ez] of engPositions) {
      const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.68, 2.8, 16), blueMat);
      nac.rotation.x = Math.PI / 2;
      nac.position.set(ex, ey, ez);
      root.add(nac);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.08, 8, 16), metalMat);
      lip.position.set(ex, ey, ez - 1.4);
      root.add(lip);

      const fan = new THREE.Group();
      fan.position.set(ex, ey, ez - 1.25);
      for (let b = 0; b < 6; b++) {
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.28, 0.04), darkMat);
        bl.rotation.z = (b * Math.PI) / 6;
        fan.add(bl);
      }
      root.add(fan);
      anim.fans.push(fan);
    }

    // Vertical Tail & Horizontal Stabilizer
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 4.6), blueMat);
    vTail.position.set(0, 3.6, 12.6);
    vTail.rotation.x = -0.34;
    root.add(vTail);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.22, 2.2), whiteMat);
    hStab.position.set(0, 0.85, 13.6);
    root.add(hStab);

    // Multi-bogie Landing Gear
    anim.gearGroup.add(makeGearLeg(0, -1.5, -9.2, 1.7, 0.45, true));
    anim.gearGroup.add(makeGearLeg(-2.9, -1.4, 1.5, 1.8, 0.52, true));
    anim.gearGroup.add(makeGearLeg(2.9, -1.4, 1.5, 1.8, 0.52, true));

    anim.strobe = makeNavLights(root, 15.6, 5.7, 6.6, 13.2).strobe;
  } else if (id === "b2") {
    const stealthMat = new THREE.MeshPhysicalMaterial({
      color: 0x202630, map: carbonTex, metalness: 0.35, roughness: 0.58, clearcoat: 0.15,
    });
    const darkGlass = new THREE.MeshPhysicalMaterial({
      color: 0x0b1524, metalness: 0.4, roughness: 0.1, clearcoat: 1.0,
    });

    // Iconic Sawtooth Flying Wing
    const shape = new THREE.Shape();
    shape.moveTo(0, -5.8);
    shape.lineTo(13.2, 2.2);
    shape.lineTo(12.2, 4.1);
    shape.lineTo(6.8, 1.4);
    shape.lineTo(3.4, 3.8);
    shape.lineTo(0, 1.8);
    shape.lineTo(-3.4, 3.8);
    shape.lineTo(-6.8, 1.4);
    shape.lineTo(-12.2, 4.1);
    shape.lineTo(-13.2, 2.2);
    shape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.18 });
    wingGeo.rotateX(Math.PI / 2);
    const wing = new THREE.Mesh(wingGeo, stealthMat);
    wing.position.y = 0.28;
    root.add(wing);

    // Center cockpit hump & flush dorsal intakes
    const hump = new THREE.Mesh(new THREE.SphereGeometry(2.1, 18, 12), stealthMat);
    hump.scale.set(1.25, 0.55, 2.35);
    hump.position.set(0, 0.45, -1.6);
    root.add(hump);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 1.1), darkGlass);
    glass.position.set(0, 0.92, -3.5);
    glass.rotation.x = 0.28;
    root.add(glass);

    for (const side of [-1, 1]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 3.6), stealthMat);
      intake.position.set(side * 2.5, 0.52, -0.6);
      root.add(intake);

      // Split drag-rudders on wingtips
      const dr = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.7), new THREE.MeshStandardMaterial({ color: 0x3b4554, roughness: 0.45 }));
      dr.position.set(side * 10.6, 0.15, 2.8);
      dr.rotation.y = side * -0.5;
      root.add(dr);
      anim.flaps.push(dr);
    }

    anim.gearGroup.add(makeGearLeg(0, -0.35, -3.8, 1.7, 0.35, true));
    anim.gearGroup.add(makeGearLeg(-3.6, -0.35, 0.9, 1.7, 0.42, true));
    anim.gearGroup.add(makeGearLeg(3.6, -0.35, 0.9, 1.7, 0.42, true));

    anim.strobe = makeNavLights(root, 13.0, 2.4, 0.9, 1.6).strobe;
  } else if (id === "apache") {
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x333c32, metalness: 0.28, roughness: 0.62 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1f24, metalness: 0.6, roughness: 0.45 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x102230, metalness: 0.2, roughness: 0.12, clearcoat: 0.9 });

    // Armored fuselage + tandem cockpit
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.55, 6.2), oliveMat);
    body.position.set(0, 0.2, 0);
    root.add(body);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.05, 3.8), glassMat);
    canopy.position.set(0, 0.85, -1.6);
    canopy.rotation.x = 0.12;
    root.add(canopy);

    // Nose TADS sensor turret + 30mm chain gun
    const tads = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), darkMat);
    tads.position.set(0, 0.15, -3.55);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8), darkMat);
    gun.rotation.x = Math.PI / 2;
    gun.position.set(0, -0.68, -2.5);
    root.add(tads, gun);

    // Stub wings + Hellfire / rocket pods
    const stub = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.26, 1.15), oliveMat);
    stub.position.set(0, 0.05, -0.3);
    root.add(stub);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.6, 10), darkMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 2.2, -0.32, -0.4);
      root.add(pod);
    }

    // Tail boom + fin + tail rotor
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 6.4, 10), oliveMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 0.35, 6.0);
    root.add(boom);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 1.1), oliveMat);
    fin.position.set(0, 1.1, 8.9);
    root.add(fin);

    // Main 4-blade rotor + translucent motion-blur disc
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.1, 10), darkMat);
    mast.position.set(0, 1.45, -0.2);
    root.add(mast);

    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.02, -0.2);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 6.4), darkMat);
      blade.rotation.y = (i * Math.PI) / 2;
      mainRotor.add(blade);
    }
    const blurDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(6.3, 6.3, 0.02, 28),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.14, depthWrite: false })
    );
    mainRotor.add(blurDisc);
    root.add(mainRotor);
    anim.rotors.push({ mesh: mainRotor, axis: "y", speed: 26 });

    // Tail rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(-0.32, 1.65, 9.1);
    for (let i = 0; i < 4; i++) {
      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 1.7), darkMat);
      tb.rotation.x = (i * Math.PI) / 2;
      tailRotor.add(tb);
    }
    root.add(tailRotor);
    anim.rotors.push({ mesh: tailRotor, axis: "x", speed: 34 });

    // Fixed armored wheeled landing gear (always deployed visually or toggleable)
    anim.gearGroup.add(makeGearLeg(-1.15, -0.5, -1.6, 1.25, 0.36, false));
    anim.gearGroup.add(makeGearLeg(1.15, -0.5, -1.6, 1.25, 0.36, false));
    anim.gearGroup.add(makeGearLeg(0, -0.2, 8.6, 1.3, 0.22, false));

    anim.strobe = makeNavLights(root, 2.8, -0.3, 2.25, 9.0).strobe;
  } else if (id === "osprey") {
    const grayMat = new THREE.MeshPhysicalMaterial({
      color: 0x6b7785, metalness: 0.35, roughness: 0.42, clearcoat: 0.25,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x202730, metalness: 0.55, roughness: 0.42 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f2238, metalness: 0.3, roughness: 0.1, clearcoat: 0.9 });

    // Boxy tactical fuselage
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 11.4), grayMat);
    root.add(fuse);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12), grayMat);
    nose.scale.set(0.95, 0.85, 1.6);
    nose.position.set(0, -0.1, -5.8);
    root.add(nose);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.65, 1.1), glassMat);
    win.position.set(0, 0.48, -5.9);
    win.rotation.x = 0.22;
    root.add(win);

    // High Wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.42, 2.2), grayMat);
    wing.position.set(0, 1.18, -0.6);
    root.add(wing);

    // Twin H-Tail
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 1.4), grayMat);
    hTail.position.set(0, 0.95, 5.9);
    root.add(hTail);
    for (const side of [-1, 1]) {
      const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 1.6), grayMat);
      vFin.position.set(side * 2.55, 1.65, 6.0);
      root.add(vFin);
    }

    // Twin Pivoting Engine Nacelles + Oversized 3-Blade Proprotors
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 6.3, 1.18, -0.6);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 3.2, 14), darkMat);
      pod.rotation.x = Math.PI / 2;
      pivot.add(pod);

      const rotor = new THREE.Group();
      rotor.position.set(0, 0, -1.75);
      for (let b = 0; b < 3; b++) {
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.4, 0.05), darkMat);
        bl.rotation.z = (b * Math.PI * 2) / 3;
        rotor.add(bl);
      }
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(4.3, 4.3, 0.02, 24),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.14, depthWrite: false })
      );
      disc.rotation.x = Math.PI / 2;
      rotor.add(disc);

      pivot.add(rotor);
      root.add(pivot);
      anim.nacelles.push(pivot);
      anim.rotors.push({ mesh: rotor, axis: "z", speed: side * 24 });
    }

    anim.gearGroup.add(makeGearLeg(0, -1.0, -4.4, 1.35, 0.34, true));
    anim.gearGroup.add(makeGearLeg(-1.35, -1.0, 1.2, 1.35, 0.4, true));
    anim.gearGroup.add(makeGearLeg(1.35, -1.0, 1.2, 1.35, 0.4, true));

    anim.strobe = makeNavLights(root, 6.4, -0.6, 3.0, 6.0).strobe;
  } else if (id === "shuttle") {
    const whiteCeramic = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb, metalness: 0.08, roughness: 0.35, clearcoat: 0.3,
    });
    const thermalBlack = new THREE.MeshStandardMaterial({
      color: 0x16181e, map: tileTex, metalness: 0.15, roughness: 0.85,
    });
    const metalBell = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.3 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1320, metalness: 0.3, roughness: 0.1, clearcoat: 1.0 });

    // Upper white fuselage + black thermal belly
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.05, 13.8, 18), whiteCeramic);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.set(0, 0.35, 0);
    root.add(fuse);

    const belly = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 14.2), thermalBlack);
    belly.position.set(0, -0.95, 0);
    root.add(belly);

    // Nose & black RCC nosecap
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1.85, 16, 14), whiteCeramic);
    nose.scale.set(1.0, 0.92, 2.15);
    nose.position.set(0, 0.15, -6.8);
    root.add(nose);
    const noseCap = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 10), thermalBlack);
    noseCap.scale.set(1.0, 0.88, 1.3);
    noseCap.position.set(0, -0.05, -9.95);
    root.add(noseCap);

    // Cockpit flight-deck windows
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.9), glassMat);
    win.position.set(0, 1.25, -7.2);
    win.rotation.x = 0.35;
    root.add(win);

    // Double-Delta Wings (white top + black carbon leading edge)
    const dShape = new THREE.Shape();
    dShape.moveTo(1.6, -5.0);
    dShape.lineTo(3.6, -1.6);
    dShape.lineTo(8.8, 4.6);
    dShape.lineTo(8.8, 6.2);
    dShape.lineTo(1.7, 6.0);
    dShape.closePath();
    const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.08 });
    dGeo.rotateX(Math.PI / 2);
    const dR = new THREE.Mesh(dGeo, whiteCeramic);
    dR.position.set(0, -0.5, 0);
    const dL = dR.clone();
    dL.scale.x = -1;
    root.add(dR, dL);

    // Twin OMS pods
    for (const side of [-1, 1]) {
      const oms = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, 3.6, 12), whiteCeramic);
      oms.rotation.x = Math.PI / 2;
      oms.position.set(side * 1.45, 1.15, 5.9);
      root.add(oms);
    }

    // 3 RS-25 Main Engine Bells
    const bells = [[0, 0.65, 7.6], [-0.92, -0.35, 7.6], [0.92, -0.35, 7.6]];
    for (const [bx, by, bz] of bells) {
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 14, 1, true), metalBell);
      bell.rotation.x = -Math.PI / 2;
      bell.position.set(bx, by, bz);
      root.add(bell);
    }

    // Vertical Tail with Split-Rudder Speedbrake
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.4, 3.6), whiteCeramic);
    vTail.position.set(0, 3.4, 5.5);
    vTail.rotation.x = -0.38;
    root.add(vTail);

    const sbL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.4, 1.0), thermalBlack);
    sbL.position.set(-0.14, 3.3, 7.2);
    sbL.rotation.x = -0.38;
    const sbR = sbL.clone();
    sbR.position.x = 0.14;
    root.add(sbL, sbR);
    anim.speedbrakeL = sbL;
    anim.speedbrakeR = sbR;

    // 3D Orange & White Striped Drag Chute (hidden until touchdown!)
    const chuteGroup = new THREE.Group();
    chuteGroup.position.set(0, 1.6, 8.0);
    chuteGroup.visible = false;

    const chuteMat = new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide, roughness: 0.75 });
    const whiteChuteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, roughness: 0.75 });
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), chuteMat);
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.z = 11.5;
    chuteGroup.add(canopy);
    const band = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.35, 8, 16), whiteChuteMat);
    band.position.z = 9.4;
    chuteGroup.add(band);

    // Shroud lines
    const lineMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 9.2)];
      chuteGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    }
    root.add(chuteGroup);
    anim.dragChute = chuteGroup;

    anim.gearGroup.add(makeGearLeg(0, -1.0, -6.5, 1.65, 0.38, true));
    anim.gearGroup.add(makeGearLeg(-2.9, -1.0, 2.2, 1.65, 0.45, true));
    anim.gearGroup.add(makeGearLeg(2.9, -1.0, 2.2, 1.65, 0.45, true));

    anim.strobe = makeNavLights(root, 8.8, 5.4, 6.0, 6.2).strobe;
  }

  addCastShadow(root);
  return { root, anim };
}
