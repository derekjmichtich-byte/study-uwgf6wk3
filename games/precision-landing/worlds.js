import * as THREE from "./vendor/three.module.min.js";
import { createRunwayTextures, createOceanMaterial } from "./textures.js";

export const MISSIONS = [
  {
    id: "coastal",
    code: "01",
    name: "01 · Coastal International",
    short: "Coastal Intl",
    desc: "Wide sunlit coastal runway, gentle crosswind, glowing 4-light PAPI glideslope.",
    defaultWeather: "daylight",
    defaultWind: 6,
    runwayLength: 740,
    runwayWidth: 44,
    deckElevation: 0.4,
    isCarrier: false,
    downdraft: 0,
  },
  {
    id: "bush",
    code: "02",
    name: "02 · Pine Ridge Bush Strip",
    short: "Pine Ridge",
    desc: "Short mountain valley dirt/gravel strip lined with alpine pines and gusty crosswinds.",
    defaultWeather: "daylight",
    defaultWind: 14,
    runwayLength: 430,
    runwayWidth: 26,
    deckElevation: 0.35,
    isCarrier: false,
    downdraft: 0.5,
  },
  {
    id: "carrier",
    code: "03",
    name: "03 · USS Horizon Carrier",
    short: "USS Horizon",
    desc: "Nimitz-class carrier steaming through ocean swells with 4 arresting wires & Fresnel meatball.",
    defaultWeather: "daylight",
    defaultWind: 12,
    runwayLength: 245,
    runwayWidth: 34,
    deckElevation: 16.5,
    isCarrier: true,
    downdraft: 0,
  },
  {
    id: "storm",
    code: "04",
    name: "04 · Midnight Storm",
    short: "Midnight Storm",
    desc: "Heavy rain, lightning flashes, strobing ALS approach lights, and strong crosswind.",
    defaultWeather: "storm",
    defaultWind: 20,
    runwayLength: 680,
    runwayWidth: 42,
    deckElevation: 0.4,
    isCarrier: false,
    downdraft: 1.0,
  },
  {
    id: "canyon",
    code: "05",
    name: "05 · Red Rock Canyon",
    short: "Red Rock Canyon",
    desc: "Golden-hour sandstone canyon walls funneling into a short desert mesa runway.",
    defaultWeather: "sunset",
    defaultWind: 16,
    runwayLength: 490,
    runwayWidth: 32,
    deckElevation: 0.4,
    isCarrier: false,
    downdraft: 1.8,
  },
];

export function getMission(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

function makeWindsock(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 9.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.35 })
  );
  pole.position.y = 4.75;
  pole.castShadow = true;
  g.add(pole);

  const sockPivot = new THREE.Group();
  sockPivot.position.set(0, 9.2, 0);
  const orange = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.65 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45 - i * 0.06, 0.52 - i * 0.06, 1.15, 10, 1, true),
      i % 2 === 0 ? orange : white
    );
    seg.rotation.z = Math.PI / 2;
    seg.position.x = 0.6 + i * 1.12;
    sockPivot.add(seg);
  }
  g.add(sockPivot);
  return { group: g, sockPivot };
}

function makeRunwayLights(parent, length, width, elev, isNight) {
  const edgeGeo = new THREE.SphereGeometry(isNight ? 0.58 : 0.42, 8, 8);
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x22ff88 });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff3344 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xffb020 });

  // Edge lights
  for (let z = 0; z >= -length; z -= 36) {
    const mat = z < -length + 110 ? amberMat : whiteMat;
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(edgeGeo, mat);
      m.position.set(side * (width * 0.5 + 1.8), elev + 0.55, z);
      parent.add(m);
    }
  }
  // Green threshold lights (z=0) & Red end lights (z=-length)
  for (let x = -width * 0.46; x <= width * 0.46; x += width * 0.115) {
    const gL = new THREE.Mesh(edgeGeo, greenMat);
    gL.position.set(x, elev + 0.55, 1.2);
    parent.add(gL);
    const rL = new THREE.Mesh(edgeGeo, redMat);
    rL.position.set(x, elev + 0.55, -length - 1.2);
    parent.add(rL);
  }

  // Approach Light System (ALS) with strobing rabbit lights
  const alsLights = [];
  for (let i = 1; i <= 10; i++) {
    const z = i * 32;
    const m = new THREE.Mesh(new THREE.SphereGeometry(isNight ? 0.85 : 0.55, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    m.position.set(0, elev + 0.8, z);
    parent.add(m);
    alsLights.push(m);
    if (i === 4 || i === 8) {
      for (const sx of [-10, -5, 5, 10]) {
        const bar = new THREE.Mesh(edgeGeo, whiteMat);
        bar.position.set(sx, elev + 0.8, z);
        parent.add(bar);
      }
    }
  }
  return alsLights;
}

function makePapiLights(parent, x, y, z) {
  const papi = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 10), mat);
    bulb.position.set(x - i * 3.0, y + 0.9, z);
    parent.add(bulb);
    papi.push(mat);
  }
  return papi;
}

function makeClouds(parent, isStorm) {
  const group = new THREE.Group();
  const cMat = new THREE.MeshStandardMaterial({
    color: isStorm ? 0x1e2b42 : 0xf4f8ff,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: isStorm ? 0.82 : 0.65,
  });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(geo, cMat);
    const sx = 55 + Math.random() * 140;
    const sy = 16 + Math.random() * 28;
    const sz = 45 + Math.random() * 120;
    m.scale.set(sx, sy, sz);
    m.position.set(
      (Math.random() - 0.5) * 3800,
      isStorm ? 260 + Math.random() * 180 : 420 + Math.random() * 260,
      (Math.random() - 0.5) * 4200
    );
    group.add(m);
  }
  parent.add(group);
  return group;
}

export function buildWorld(mission, weatherPreset, maxAniso = 8) {
  const group = new THREE.Group();
  const isNight = weatherPreset === "storm";
  const oceanMat = createOceanMaterial(weatherPreset);
  let carrierGroup = null;
  let papi = [];
  let meatball = null;
  let alsLights = [];
  let rainPoints = null;
  let windsock = null;

  // Clouds
  makeClouds(group, isNight);

  if (mission.isCarrier) {
    // Endless animated PBR Ocean
    const oceanGeo = new THREE.PlaneGeometry(7500, 7500, 96, 96);
    oceanGeo.rotateX(-Math.PI / 2);
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = 0;
    group.add(ocean);

    // Nimitz-Class Aircraft Carrier (USS Horizon CVN-78)
    carrierGroup = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.55, roughness: 0.58 });
    const darkHull = new THREE.MeshStandardMaterial({ color: 0x7a1f24, metalness: 0.3, roughness: 0.7 });
    const islandMat = new THREE.MeshStandardMaterial({ color: 0x626e7e, metalness: 0.45, roughness: 0.48 });

    // Lower hull + red waterline
    const lower = new THREE.Mesh(new THREE.BoxGeometry(36, 16, mission.runwayLength + 38), hullMat);
    lower.position.set(0, 7.8, -mission.runwayLength * 0.5);
    lower.castShadow = true;
    lower.receiveShadow = true;
    carrierGroup.add(lower);

    const waterline = new THREE.Mesh(new THREE.BoxGeometry(37, 3.5, mission.runwayLength + 40), darkHull);
    waterline.position.set(0, 1.0, -mission.runwayLength * 0.5);
    carrierGroup.add(waterline);

    // Flight deck top with procedural non-skid steel PBR texture
    const deckTex = createRunwayTextures("carrier", maxAniso);
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex.map,
      normalMap: deckTex.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughnessMap: deckTex.roughnessMap,
      roughness: 0.82,
      metalness: 0.22,
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(mission.runwayWidth + 10, 1.4, mission.runwayLength + 20), deckMat);
    deck.position.set(0, mission.deckElevation - 0.7, -mission.runwayLength * 0.5);
    deck.receiveShadow = true;
    carrierGroup.add(deck);

    // Starboard Island Superstructure (right side, +X)
    const island = new THREE.Mesh(new THREE.BoxGeometry(10.5, 22, 34), islandMat);
    island.position.set(mission.runwayWidth * 0.5 + 7.5, mission.deckElevation + 11, -mission.runwayLength * 0.48);
    island.castShadow = true;
    island.receiveShadow = true;
    carrierGroup.add(island);

    // Bridge windows + Radar mast
    const bridgeWin = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 2.2, 16),
      new THREE.MeshBasicMaterial({ color: isNight ? 0x38bdf8 : 0x0f172a })
    );
    bridgeWin.position.set(mission.runwayWidth * 0.5 + 7.5, mission.deckElevation + 18.5, -mission.runwayLength * 0.48);
    carrierGroup.add(bridgeWin);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 16, 8), islandMat);
    mast.position.set(mission.runwayWidth * 0.5 + 7.5, mission.deckElevation + 29, -mission.runwayLength * 0.48);
    carrierGroup.add(mast);

    // 4 Arresting Wires (z = -38, -52, -66, -80)
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.3 });
    for (const wz of [-38, -52, -66, -80]) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, mission.runwayWidth - 4, 8), wireMat);
      wire.rotation.z = Math.PI / 2;
      wire.position.set(0, mission.deckElevation + 0.16, wz);
      carrierGroup.add(wire);
    }

    // Fresnel Lens Optical Landing System ("Meatball") on port side (-X)
    const flolsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.2, 2.0), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    flolsFrame.position.set(-mission.runwayWidth * 0.5 - 3.6, mission.deckElevation + 3.2, -58);
    carrierGroup.add(flolsFrame);

    // Green datum reference bar
    const datum = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 0.5), new THREE.MeshBasicMaterial({ color: 0x22ff77 }));
    datum.position.set(-mission.runwayWidth * 0.5 - 3.6, mission.deckElevation + 3.2, -56.9);
    carrierGroup.add(datum);

    // Amber moving meatball orb
    const ballMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 12), ballMat);
    ball.position.set(-mission.runwayWidth * 0.5 - 3.6, mission.deckElevation + 3.2, -56.5);
    carrierGroup.add(ball);
    meatball = { mesh: ball, mat: ballMat, baseY: mission.deckElevation + 3.2 };

    // Deck edge lights
    alsLights = makeRunwayLights(carrierGroup, mission.runwayLength, mission.runwayWidth, mission.deckElevation, true);

    // Feathered foam wake behind carrier (+Z)
    const wc = document.createElement("canvas");
    wc.width = 128; wc.height = 512;
    const wctx = wc.getContext("2d");
    const wg = wctx.createLinearGradient(0, 0, 0, 512);
    wg.addColorStop(0, "rgba(220,242,255,0.52)");
    wg.addColorStop(0.35, "rgba(180,224,250,0.24)");
    wg.addColorStop(1, "rgba(120,185,230,0)");
    wctx.fillStyle = wg;
    wctx.fillRect(16, 0, 96, 512);
    const wakeTex = new THREE.CanvasTexture(wc);
    const wakeMat = new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false });
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(42, 480), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.85, 248);
    carrierGroup.add(wake);

    windsock = makeWindsock(mission.runwayWidth * 0.5 + 8, mission.deckElevation + 22, -mission.runwayLength * 0.48);
    carrierGroup.add(windsock.group);

    group.add(carrierGroup);
  } else {
    // Land-based missions (Coastal, Bush, Storm, Canyon)
    const isBush = mission.id === "bush";
    const isCanyon = mission.id === "canyon";

    // Ocean horizon for Coastal & Storm
    if (mission.id === "coastal" || mission.id === "storm") {
      const oceanGeo = new THREE.PlaneGeometry(7500, 7500, 64, 64);
      oceanGeo.rotateX(-Math.PI / 2);
      const ocean = new THREE.Mesh(oceanGeo, oceanMat);
      ocean.position.y = -1.6;
      group.add(ocean);
    }

    // Terrain ground island / valley
    const groundCol = isCanyon ? 0x9b5435 : isBush ? 0x2e4a2b : isNight ? 0x16241c : 0x356139;
    const groundGeo = new THREE.PlaneGeometry(isCanyon || isBush ? 5500 : 1200, 5500, 48, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const gx = pos.getX(i);
      const gz = pos.getZ(i);
      // Keep runway corridor flat!
      const inCorridor = Math.abs(gx) < 95 && gz < 260 && gz > -mission.runwayLength - 260;
      if (inCorridor) {
        pos.setY(i, 0);
      } else if (isCanyon) {
        const wall = Math.max(0, Math.abs(gx) - 105);
        const mesaH = Math.min(240, wall * 0.65) + Math.sin(gz * 0.012) * 28 + Math.cos(gx * 0.018) * 18;
        pos.setY(i, Math.max(0, mesaH));
      } else if (isBush) {
        const ridge = Math.max(0, Math.abs(gx) - 85);
        const mtnH = Math.min(280, ridge * 0.42) + Math.sin(gz * 0.008 + gx * 0.006) * 35;
        pos.setY(i, Math.max(0, mtnH));
      } else {
        // Gentle coastal hills on far sides
        const edge = Math.max(0, Math.abs(gx) - 160);
        pos.setY(i, Math.min(60, edge * 0.14) + Math.sin(gz * 0.01) * 4);
      }
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ color: groundCol, roughness: 0.92, metalness: 0.02 })
    );
    ground.receiveShadow = true;
    group.add(ground);

    // Runway Strip with PBR Textures
    const style = isBush ? "bush" : isCanyon ? "canyon" : "asphalt";
    const rTex = createRunwayTextures(style, maxAniso);
    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(mission.runwayWidth, 0.4, mission.runwayLength),
      new THREE.MeshStandardMaterial({
        map: rTex.map,
        normalMap: rTex.normalMap,
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughnessMap: rTex.roughnessMap,
        roughness: isNight ? 0.42 : 0.85,
        metalness: isNight ? 0.25 : 0.05,
      })
    );
    runway.position.set(0, mission.deckElevation - 0.2, -mission.runwayLength * 0.5);
    runway.receiveShadow = true;
    group.add(runway);

    // Lights + PAPI + Windsock
    alsLights = makeRunwayLights(group, mission.runwayLength, mission.runwayWidth, mission.deckElevation, isNight);
    papi = makePapiLights(group, -mission.runwayWidth * 0.5 - 9, mission.deckElevation, -110);
    windsock = makeWindsock(mission.runwayWidth * 0.5 + 14, mission.deckElevation, -75);
    group.add(windsock.group);

    // Airport Terminal & Control Tower (Coastal & Storm)
    if (mission.id === "coastal" || mission.id === "storm") {
      const bMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.55, metalness: 0.15 });
      const winMat = new THREE.MeshBasicMaterial({ color: isNight ? 0xffe49e : 0x1e3a5f });
      const term = new THREE.Mesh(new THREE.BoxGeometry(42, 14, 110), bMat);
      term.position.set(mission.runwayWidth * 0.5 + 62, 7, -mission.runwayLength * 0.45);
      term.castShadow = true;
      term.receiveShadow = true;
      group.add(term);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, 36, 10), bMat);
      tower.position.set(mission.runwayWidth * 0.5 + 52, 18, -mission.runwayLength * 0.26);
      tower.castShadow = true;
      group.add(tower);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 4.5, 5.5, 10), winMat);
      cab.position.set(mission.runwayWidth * 0.5 + 52, 37, -mission.runwayLength * 0.26);
      group.add(cab);
    }

    // Instanced Pine Forest (Pine Ridge Bush Strip)
    if (isBush) {
      const treeCount = 260;
      const coneGeo = new THREE.ConeGeometry(4.2, 16, 7);
      const coneMat = new THREE.MeshStandardMaterial({ color: 0x1b4328, roughness: 0.9 });
      const inst = new THREE.InstancedMesh(coneGeo, coneMat, treeCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < treeCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const tx = side * (mission.runwayWidth * 0.5 + 16 + Math.random() * 140);
        const tz = 180 - Math.random() * (mission.runwayLength + 360);
        const sc = 0.75 + Math.random() * 0.95;
        dummy.position.set(tx, 8 * sc, tz);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.castShadow = true;
      group.add(inst);

      // Wooden Bush Hangar
      const hangar = new THREE.Mesh(
        new THREE.BoxGeometry(18, 9, 24),
        new THREE.MeshStandardMaterial({ color: 0x7c4a2b, roughness: 0.85 })
      );
      hangar.position.set(mission.runwayWidth * 0.5 + 24, 4.5, -140);
      hangar.castShadow = true;
      group.add(hangar);
    }
  }

  // 3D Rain Particles for Stormy Night
  if (isNight) {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 180;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 110;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const rMat = new THREE.PointsMaterial({ color: 0x9ec5ff, size: 0.65, transparent: true, opacity: 0.55 });
    rainPoints = new THREE.Points(rGeo, rMat);
    group.add(rainPoints);
  }

  return {
    group,
    oceanMat,
    carrierGroup,
    papi,
    meatball,
    alsLights,
    rainPoints,
    windsock,
  };
}
