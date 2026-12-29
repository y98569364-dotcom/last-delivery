import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeAABB } from '../physics/collision.js';
import { createCarModel, createHumanModel, createPizzaBoxModel, createGlowSprite } from '../core/models.js';

export const CITY_BOUNDS = { minX: -215, maxX: 215, minZ: -255, maxZ: 255 };
export const ROAD_WIDTH = 14;
export const ROAD_HALF = ROAD_WIDTH / 2; // 7m
export const SIDEWALK_WIDTH = 4.2;
export const FOOTPATH_Y = 0.16;

// Explicit road network grid (generated FIRST before any poles, props, or buildings)
export const V_ROADS = [-100, 0, 100];
export const H_ROADS = [-180, -90, 0, 90, 180];

export function getCityLayoutBounds() {
  const roads = [];
  const intersections = [];

  for (const rx of V_ROADS) {
    roads.push({ axis: 'v', center: rx, minX: rx - ROAD_HALF, maxX: rx + ROAD_HALF, minZ: -230, maxZ: 230 });
  }
  for (const rz of H_ROADS) {
    roads.push({ axis: 'h', center: rz, minX: -195, maxX: 195, minZ: rz - ROAD_HALF, maxZ: rz + ROAD_HALF });
  }
  for (const rx of V_ROADS) {
    for (const rz of H_ROADS) {
      intersections.push({
        cx: rx,
        cz: rz,
        minX: rx - ROAD_HALF - SIDEWALK_WIDTH,
        maxX: rx + ROAD_HALF + SIDEWALK_WIDTH,
        minZ: rz - ROAD_HALF - SIDEWALK_WIDTH,
        maxZ: rz + ROAD_HALF + SIDEWALK_WIDTH,
      });
    }
  }
  return { roads, intersections };
}

export function isOnRoad(x, z, margin = 0.0) {
  for (const rx of V_ROADS) {
    if (Math.abs(x - rx) < ROAD_HALF + margin && z >= -230 && z <= 230) return true;
  }
  for (const rz of H_ROADS) {
    if (Math.abs(z - rz) < ROAD_HALF + margin && x >= -195 && x <= 195) return true;
  }
  return false;
}

export function isNearIntersection(x, z, extraMargin = 4.5) {
  for (const rx of V_ROADS) {
    for (const rz of H_ROADS) {
      if (Math.abs(x - rx) < ROAD_HALF + extraMargin && Math.abs(z - rz) < ROAD_HALF + extraMargin) {
        return true;
      }
    }
  }
  return false;
}

export function isClearOfDoorways(x, z, doorways, minClearance = 4.5) {
  const minSq = minClearance * minClearance;
  for (let i = 0; i < doorways.length; i++) {
    const d = doorways[i];
    const dx = x - d.x;
    const dz = z - d.z;
    if (dx * dx + dz * dz < minSq) return false;
  }
  return true;
}

export function validateCityClearance(cityData) {
  const violations = [];
  for (const pole of cityData.poles) {
    if (isOnRoad(pole.x, pole.z, 0.15)) {
      violations.push(`Pole at (${pole.x.toFixed(1)}, ${pole.z.toFixed(1)}) overlaps road lane`);
    }
    if (isNearIntersection(pole.x, pole.z, 1.5)) {
      violations.push(`Pole at (${pole.x.toFixed(1)}, ${pole.z.toFixed(1)}) overlaps intersection`);
    }
    if (!isClearOfDoorways(pole.x, pole.z, cityData.doorways, 4.5)) {
      violations.push(`Pole at (${pole.x.toFixed(1)}, ${pole.z.toFixed(1)}) within 4.5m of doorway`);
    }
    if (Math.abs(pole.y - FOOTPATH_Y) > 0.01) {
      violations.push(`Pole at (${pole.x.toFixed(1)}, ${pole.z.toFixed(1)}) floating Y=${pole.y}`);
    }
  }
  if (violations.length > 0) console.error('[CITY CLEARANCE VIOLATIONS]', violations);
  return { valid: violations.length === 0, poleCount: cityData.poles.length, violations };
}

function addMergedGroup(parent, geos, material, castShadow = false, receiveShadow = true) {
  if (!geos || geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (let i = 0; i < geos.length; i++) geos[i].dispose();
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * V2 Optimized 2-District City Builder:
 * - Static roads, intersections, sidewalks, roofs, and building shells merged via mergeGeometries()
 * - Streetlamp poles/arms/heads, AC units, and park trees rendered via THREE.InstancedMesh
 * - ZERO PointLights (uses emissive materials + lightweight additive glow sprites)
 */
export function buildCity(scene, textures) {
  const colliders = [];
  const doorways = [];
  const poles = [];
  const knockbackProps = [];
  const deliverySpots = [];
  const parkedVehicles = [];
  const layout = getCityLayoutBounds();

  const cityGroup = new THREE.Group();
  scene.add(cityGroup);

  // Outer world boundary colliders
  colliders.push(makeAABB(-225, -214, -260, 260, 'boundary'));
  colliders.push(makeAABB(214, 225, -260, 260, 'boundary'));
  colliders.push(makeAABB(-225, 225, -265, -254, 'boundary'));
  colliders.push(makeAABB(-225, 225, 254, 265, 'boundary'));

  // 1. Base terrain
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 600),
    new THREE.MeshStandardMaterial({ color: 0x35373c, roughness: 0.94, metalness: 0.0 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = -0.02;
  baseGround.receiveShadow = true;
  cityGroup.add(baseGround);

  // 2. Merged Road Surfaces (Matte weathered asphalt catching subtle sunset sheen in tire tracks)
  const asphaltVMap = textures.asphalt.map.clone();
  asphaltVMap.repeat.set(1, 32);
  asphaltVMap.needsUpdate = true;
  const asphaltMatV = new THREE.MeshStandardMaterial({
    map: asphaltVMap,
    normalMap: textures.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.asphalt.roughnessMap,
    roughness: 0.90,
    metalness: 0.04,
  });

  const asphaltHMap = textures.asphalt.map.clone();
  asphaltHMap.repeat.set(1, 28);
  asphaltHMap.needsUpdate = true;
  const asphaltMatH = new THREE.MeshStandardMaterial({
    map: asphaltHMap,
    normalMap: textures.asphalt.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.asphalt.roughnessMap,
    roughness: 0.90,
    metalness: 0.04,
  });

  const vRoadGeos = [];
  for (const rx of V_ROADS) {
    const g = new THREE.PlaneGeometry(ROAD_WIDTH, 460);
    g.rotateX(-Math.PI / 2);
    g.translate(rx, 0.0, 0);
    vRoadGeos.push(g);
  }
  addMergedGroup(cityGroup, vRoadGeos, asphaltMatV, false, true);

  const hRoadGeos = [];
  for (const rz of H_ROADS) {
    const g = new THREE.PlaneGeometry(ROAD_WIDTH, 390);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.PI / 2);
    g.translate(0, 0.004, rz);
    hRoadGeos.push(g);
  }
  addMergedGroup(cityGroup, hRoadGeos, asphaltMatH, false, true);

  // Merged Intersection Pads
  const interMat = new THREE.MeshStandardMaterial({
    map: textures.intersection.map,
    normalMap: textures.intersection.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.intersection.roughnessMap,
    roughness: 0.90,
    metalness: 0.04,
  });
  const interGeos = [];
  for (const inter of layout.intersections) {
    const g = new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, ROAD_WIDTH + 0.4);
    g.rotateX(-Math.PI / 2);
    g.translate(inter.cx, 0.01, inter.cz);
    interGeos.push(g);
  }
  addMergedGroup(cityGroup, interGeos, interMat, false, true);

  // 3. Merged Elevated Concrete Footpaths (1 single draw call!)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk.map,
    normalMap: textures.sidewalk.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: textures.sidewalk.roughnessMap,
    roughness: 0.88,
    metalness: 0.02,
  });

  const blockXSpans = [
    [-190, -100 - ROAD_HALF],
    [-100 + ROAD_HALF, -ROAD_HALF],
    [ROAD_HALF, 100 - ROAD_HALF],
    [100 + ROAD_HALF, 190],
  ];
  const blockZSpans = [
    [-230, -180 - ROAD_HALF],
    [-180 + ROAD_HALF, -90 - ROAD_HALF],
    [-90 + ROAD_HALF, -ROAD_HALF],
    [ROAD_HALF, 90 - ROAD_HALF],
    [90 + ROAD_HALF, 180 - ROAD_HALF],
    [180 + ROAD_HALF, 230],
  ];

  const sidewalkGeos = [];
  for (const [x1, x2] of blockXSpans) {
    for (const [z1, z2] of blockZSpans) {
      const w = x2 - x1;
      const d = z2 - z1;
      const g = new THREE.BoxGeometry(w, FOOTPATH_Y, d);
      g.translate((x1 + x2) / 2, FOOTPATH_Y / 2, (z1 + z2) / 2);
      sidewalkGeos.push(g);
    }
  }
  addMergedGroup(cityGroup, sidewalkGeos, sidewalkMat, false, true);

  // District Border Overhead Gantry Arch at Z = 0, X = 0
  {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x363d46, roughness: 0.45, metalness: 0.72 });
    for (const sx of [-ROAD_HALF - 0.9, ROAD_HALF + 0.9]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 7.6, 10), steelMat);
      pillar.position.set(sx, FOOTPATH_Y + 3.8, 0);
      pillar.castShadow = true;
      cityGroup.add(pillar);
      colliders.push(makeAABB(sx - 0.4, sx + 0.4, -0.4, 0.4, 'gantry'));
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 0.5, 0.5), steelMat);
    crossBeam.position.set(0, 7.4, 0);
    cityGroup.add(crossBeam);

    const signNorth = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 1.8),
      new THREE.MeshStandardMaterial({ map: textures.signs.northview, emissive: 0x22384c, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    signNorth.position.set(0, 7.4, 0.28);
    cityGroup.add(signNorth);

    const signSouth = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 1.8),
      new THREE.MeshStandardMaterial({ map: textures.signs.oldtown, emissive: 0x3b2218, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    signSouth.rotation.y = Math.PI;
    signSouth.position.set(0, 7.4, -0.28);
    cityGroup.add(signSouth);
  }

  // Batched geometry buckets for static buildings (merged by facade material -> ~8 draw calls total!)
  const facadeBuckets = {};
  const corniceGeos = [];
  const acMatrices = [];
  const tmpMat4 = new THREE.Matrix4();

  function addBuilding(cx, cz, w, d, h, facadeKey, signInfo = null, deliveryInfo = null) {
    if (!facadeBuckets[facadeKey]) facadeBuckets[facadeKey] = [];
    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    bodyGeo.translate(cx, FOOTPATH_Y + h / 2, cz);
    facadeBuckets[facadeKey].push(bodyGeo);

    const cornGeo = new THREE.BoxGeometry(w + 0.44, 0.48, d + 0.44);
    cornGeo.translate(cx, FOOTPATH_Y + h + 0.22, cz);
    corniceGeos.push(cornGeo);

    // Rooftop AC unit detail (instanced)
    tmpMat4.makeTranslation(cx + w * 0.22, FOOTPATH_Y + h + 0.85, cz - d * 0.18);
    acMatrices.push(tmpMat4.clone());

    colliders.push(makeAABB(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 'building'));

    if (signInfo && textures.signs[signInfo.key]) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(w - 1.5, 8.2), 1.6, 0.22),
        new THREE.MeshStandardMaterial({
          map: textures.signs[signInfo.key],
          emissive: 0x3a2a1c,
          emissiveIntensity: 0.45,
          roughness: 0.32,
        })
      );
      if (signInfo.face === 'east') {
        sign.rotation.y = Math.PI / 2;
        sign.position.set(cx + w / 2 + 0.14, FOOTPATH_Y + 4.2, cz);
      } else if (signInfo.face === 'west') {
        sign.rotation.y = -Math.PI / 2;
        sign.position.set(cx - w / 2 - 0.14, FOOTPATH_Y + 4.2, cz);
      } else if (signInfo.face === 'south') {
        sign.position.set(cx, FOOTPATH_Y + 4.2, cz + d / 2 + 0.14);
      } else {
        sign.rotation.y = Math.PI;
        sign.position.set(cx, FOOTPATH_Y + 4.2, cz - d / 2 - 0.14);
      }
      cityGroup.add(sign);
    }

    if (deliveryInfo) {
      doorways.push({ x: deliveryInfo.doorX, z: deliveryInfo.doorZ, label: deliveryInfo.name });
      deliverySpots.push({
        id: deliveryInfo.id,
        name: deliveryInfo.name,
        district: cz < 0 ? 'Northview City' : 'Old Town',
        shady: !!deliveryInfo.shady,
        x: deliveryInfo.doorX,
        z: deliveryInfo.doorZ,
        facingYaw: deliveryInfo.facingYaw ?? 0,
      });
    }
  }

  // =========================================================================
  // 4. MARCO'S PIZZA SHOP (Hinged Glass Door, Warm Emissive Interior — ZERO PointLights!)
  // =========================================================================
  const pizzaShop = (() => {
    const sx = -23;
    const sz = 48;
    const w = 14;
    const d = 14;
    const h = 4.6;
    const wallT = 0.45;
    const doorZ = sz;
    const doorWidth = 2.4;

    doorways.push({ x: sx + w / 2, z: doorZ, label: "Marco's Pizza Shop" });

    const wallMat = new THREE.MeshStandardMaterial({
      map: textures.facades.brickWarm.map,
      normalMap: textures.facades.brickWarm.normalMap,
      roughness: 0.85,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.35, metalness: 0.78 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xcce4f5,
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      metalness: 0.25,
      envMapIntensity: 1.6,
    });

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.4, 0.08, d - 0.4),
      new THREE.MeshStandardMaterial({ map: textures.pizzaFloor, roughness: 0.72 })
    );
    floor.position.set(sx, FOOTPATH_Y + 0.04, sz);
    floor.receiveShadow = true;
    cityGroup.add(floor);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6), frameMat);
    roof.position.set(sx, FOOTPATH_Y + h + 0.25, sz);
    roof.castShadow = true;
    cityGroup.add(roof);

    // Warm glowing interior ceiling light panel + additive glow sprite (ZERO PointLight!)
    const ceilingLamp = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.08, 6.0),
      new THREE.MeshStandardMaterial({ color: 0xfff0d4, emissive: 0xffc878, emissiveIntensity: 2.2 })
    );
    ceilingLamp.position.set(sx + 1.0, FOOTPATH_Y + h - 0.06, sz);
    cityGroup.add(ceilingLamp);
    const shopGlow = createGlowSprite(textures, 0xffc272, 6.5, 0.48);
    shopGlow.position.set(sx + 1.5, FOOTPATH_Y + 3.2, sz);
    cityGroup.add(shopGlow);

    // Back, North, South solid walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
    backWall.position.set(sx - w / 2, FOOTPATH_Y + h / 2, sz);
    backWall.castShadow = true;
    cityGroup.add(backWall);
    colliders.push(makeAABB(sx - w / 2 - 0.3, sx - w / 2 + 0.3, sz - d / 2, sz + d / 2, 'pizza_wall'));

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
    northWall.position.set(sx, FOOTPATH_Y + h / 2, sz - d / 2);
    northWall.castShadow = true;
    cityGroup.add(northWall);
    colliders.push(makeAABB(sx - w / 2, sx + w / 2, sz - d / 2 - 0.3, sz - d / 2 + 0.3, 'pizza_wall'));

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
    southWall.position.set(sx, FOOTPATH_Y + h / 2, sz + d / 2);
    southWall.castShadow = true;
    cityGroup.add(southWall);
    colliders.push(makeAABB(sx - w / 2, sx + w / 2, sz + d / 2 - 0.3, sz + d / 2 + 0.3, 'pizza_wall'));

    const frontX = sx + w / 2;
    const sidePanelLen = (d - doorWidth) / 2;
    for (const side of [-1, 1]) {
      const pz = doorZ + side * (doorWidth / 2 + sidePanelLen / 2);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.9, sidePanelLen), wallMat);
      knee.position.set(frontX, FOOTPATH_Y + 0.45, pz);
      cityGroup.add(knee);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, sidePanelLen - 0.2), glassMat);
      glass.position.set(frontX, FOOTPATH_Y + 2.25, pz);
      cityGroup.add(glass);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.12), frameMat);
      mullion.position.set(frontX, FOOTPATH_Y + 2.25, pz);
      cityGroup.add(mullion);
      const blind = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.65, sidePanelLen - 0.3),
        new THREE.MeshStandardMaterial({ color: 0xb54b38, roughness: 0.9 })
      );
      blind.position.set(frontX - 0.14, FOOTPATH_Y + 3.25, pz);
      cityGroup.add(blind);
      const topWall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.0, sidePanelLen), wallMat);
      topWall.position.set(frontX, FOOTPATH_Y + 4.1, pz);
      cityGroup.add(topWall);
      colliders.push(makeAABB(frontX - 0.35, frontX + 0.35, pz - sidePanelLen / 2, pz + sidePanelLen / 2, 'pizza_glass'));
    }

    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.8, doorWidth), wallMat);
    doorHeader.position.set(frontX, FOOTPATH_Y + 3.7, doorZ);
    cityGroup.add(doorHeader);

    // Hinged Glass Door
    const doorPivot = new THREE.Group();
    doorPivot.position.set(frontX, FOOTPATH_Y, doorZ - doorWidth / 2);
    cityGroup.add(doorPivot);

    const dfL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.75, 0.10), frameMat);
    dfL.position.set(0, 1.38, 0.05);
    doorPivot.add(dfL);
    const dfR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.75, 0.10), frameMat);
    dfR.position.set(0, 1.38, doorWidth - 0.05);
    doorPivot.add(dfR);
    const dfT = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, doorWidth), frameMat);
    dfT.position.set(0, 2.70, doorWidth / 2);
    doorPivot.add(dfT);
    const dfB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, doorWidth), frameMat);
    dfB.position.set(0, 0.11, doorWidth / 2);
    doorPivot.add(dfB);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.45, doorWidth - 0.18), glassMat);
    doorGlass.position.set(0, 1.42, doorWidth / 2);
    doorPivot.add(doorGlass);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.2, metalness: 0.9 })
    );
    handle.position.set(0.10, 1.22, doorWidth - 0.24);
    doorPivot.add(handle);

    const doorCollider = makeAABB(frontX - 0.25, frontX + 0.25, doorZ - doorWidth / 2, doorZ + doorWidth / 2, 'pizza_door', true);
    colliders.push(doorCollider);

    // Illuminated Pizza Signboard
    const shopSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.7, 10.5),
      new THREE.MeshStandardMaterial({
        map: textures.signs.pizza,
        emissive: 0x521a10,
        emissiveIntensity: 0.72,
        roughness: 0.35,
      })
    );
    shopSign.position.set(frontX + 0.24, FOOTPATH_Y + 4.3, sz);
    cityGroup.add(shopSign);

    // Solid Service Counter
    const counterX = sx - 2.6;
    const counterBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.05, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.72 })
    );
    counterBase.position.set(counterX, FOOTPATH_Y + 0.525, sz);
    cityGroup.add(counterBase);
    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, 0.08, 7.36),
      new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.45 })
    );
    counterTop.position.set(counterX, FOOTPATH_Y + 1.08, sz);
    cityGroup.add(counterTop);
    colliders.push(makeAABB(counterX - 0.65, counterX + 0.65, sz - 3.7, sz + 3.7, 'counter'));

    const menuBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 1.7),
      new THREE.MeshStandardMaterial({ map: textures.signs.menu, emissive: 0x261d14, emissiveIntensity: 0.4, roughness: 0.6 })
    );
    menuBoard.rotation.y = Math.PI / 2;
    menuBoard.position.set(sx - w / 2 + 0.28, FOOTPATH_Y + 2.75, sz);
    cityGroup.add(menuBoard);

    const counterPizza = createPizzaBoxModel(textures);
    counterPizza.position.set(counterX + 0.2, FOOTPATH_Y + 1.15, sz);
    cityGroup.add(counterPizza);

    const owner = createHumanModel(textures, {
      skinIdx: 0,
      clothIdx: 1,
      hairStyle: 1,
      hasApron: true,
      scale: 1.02,
    });
    owner.root.position.set(counterX - 1.2, FOOTPATH_Y, sz);
    owner.root.rotation.y = Math.PI / 2;
    cityGroup.add(owner.root);

    return {
      center: new THREE.Vector3(sx, FOOTPATH_Y, sz),
      doorPos: new THREE.Vector3(frontX, FOOTPATH_Y, doorZ),
      counterPos: new THREE.Vector3(counterX + 1.35, FOOTPATH_Y, sz),
      safeZone: { minX: sx - w / 2 + 0.5, maxX: frontX - 0.4, minZ: sz - d / 2 + 0.5, maxZ: sz + d / 2 - 0.5 },
      doorPivot,
      doorCollider,
      doorOpen: false,
      doorAngle: 0,
      counterPizza,
      owner,
    };
  })();

  // =========================================================================
  // 5. ZONE 1 — OLD TOWN & ZONE 2 — NORTHVIEW CITY BUILDINGS
  // =========================================================================
  addBuilding(24, 42, 16, 16, 9, 'plasterOchre', { key: 'cafe', face: 'west' },
    { id: 'ot_cafe', name: 'Old Town Cafe (14 Main Ave)', doorX: 14.5, doorZ: 42, facingYaw: -Math.PI / 2 });
  addBuilding(24, 68, 16, 16, 10, 'brickWarm', { key: 'grocery', face: 'west' },
    { id: 'ot_grocery', name: 'Night Mart (38 Main Ave)', doorX: 14.5, doorZ: 68, facingYaw: -Math.PI / 2 });
  addBuilding(-54, 48, 22, 18, 13, 'plasterCream', { key: 'pharmacy', face: 'south' },
    { id: 'ot_pharm', name: 'Sunrise Pharmacy (22 Oak St)', doorX: -54, doorZ: 59, facingYaw: 0 });
  addBuilding(-54, 132, 26, 20, 16, 'brickWarm', null,
    { id: 'ot_apt1', name: 'Maple Residency Apt 4B', doorX: -54, doorZ: 120, facingYaw: Math.PI });
  addBuilding(52, 134, 24, 22, 15, 'plasterOlive', null,
    { id: 'ot_apt2', name: 'Banyan Heights Block C', doorX: 52, doorZ: 121, facingYaw: Math.PI });
  addBuilding(-145, 52, 24, 22, 12, 'plasterSlate', null,
    { id: 'ot_west', name: 'West End Flats (109 West Rd)', doorX: -131, doorZ: 52, facingYaw: Math.PI / 2 });
  addBuilding(146, 56, 26, 22, 14, 'plasterOchre', null,
    { id: 'ot_east', name: 'Eastgate Apartments', doorX: 131, doorZ: 56, facingYaw: -Math.PI / 2 });
  addBuilding(-148, 140, 22, 20, 11, 'brickWarm', null,
    { id: 'ot_alley', name: 'Old Warehouse Alley (Shady)', doorX: -135, doorZ: 140, facingYaw: Math.PI / 2, shady: true });
  addBuilding(148, 144, 24, 18, 12, 'plasterCream', null,
    { id: 'ot_south_east', name: 'Southside Terrace #19', doorX: 134, doorZ: 144, facingYaw: -Math.PI / 2 });

  // Roadside Market Stalls (solid colliders)
  const stallColors = [0xa8322c, 0x2c6b42, 0xc2862b];
  for (let i = 0; i < 3; i++) {
    const sx = -26;
    const sz = 116 + i * 11;
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.0, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x6b4c32, roughness: 0.85 })
    );
    counter.position.set(sx, FOOTPATH_Y + 0.5, sz);
    cityGroup.add(counter);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.14, 6.6),
      new THREE.MeshStandardMaterial({ color: stallColors[i], roughness: 0.9 })
    );
    awning.position.set(sx + 0.2, FOOTPATH_Y + 2.65, sz);
    awning.rotation.z = -0.18;
    cityGroup.add(awning);
    colliders.push(makeAABB(sx - 1.4, sx + 1.4, sz - 3.2, sz + 3.2, 'stall'));
  }

  // City Hospital + Canopy + Parked Ambulance
  addBuilding(52, -46, 30, 24, 18, 'hospitalWall', { key: 'hospital', face: 'west' },
    { id: 'nv_hosp', name: 'City Hospital Reception', doorX: 35, doorZ: -46, facingYaw: -Math.PI / 2 });
  {
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.45, 9.6),
      new THREE.MeshStandardMaterial({ color: 0xdce4ec, roughness: 0.5 })
    );
    canopy.position.set(33.5, FOOTPATH_Y + 3.8, -46);
    cityGroup.add(canopy);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd41c1c, emissive: 0x991212, emissiveIntensity: 0.85 });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 2.1), redMat);
    crossH.position.set(29.8, FOOTPATH_Y + 4.3, -46);
    cityGroup.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 0.65), redMat);
    crossV.position.set(29.8, FOOTPATH_Y + 4.3, -46);
    cityGroup.add(crossV);

    const ambulance = createCarModel(textures, 'ambulance');
    ambulance.root.position.set(24.5, FOOTPATH_Y, -37);
    ambulance.root.rotation.y = Math.PI;
    cityGroup.add(ambulance.root);
    colliders.push(makeAABB(24.5 - 1.12, 24.5 + 1.12, -37 - 2.48, -37 + 2.48, 'parked_car'));
    parkedVehicles.push(ambulance);
  }

  // Police Station + Parked Patrol Car
  const policeStationPos = new THREE.Vector3(-50, FOOTPATH_Y, -46);
  addBuilding(-52, -46, 26, 22, 13, 'policeWall', { key: 'police', face: 'east' },
    { id: 'nv_police', name: 'Northview Police Precinct', doorX: -37, doorZ: -46, facingYaw: Math.PI / 2 });
  {
    const steps = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.35, 8.0),
      new THREE.MeshStandardMaterial({ color: 0x8e9298, roughness: 0.88 })
    );
    steps.position.set(-37.8, FOOTPATH_Y + 0.17, -46);
    cityGroup.add(steps);

    const policeCar = createCarModel(textures, 'police');
    policeCar.root.position.set(-25.5, FOOTPATH_Y, -54);
    policeCar.root.rotation.y = 0;
    cityGroup.add(policeCar.root);
    colliders.push(makeAABB(-25.5 - 1.02, -25.5 + 1.02, -54 - 2.28, -54 + 2.28, 'parked_car'));
    parkedVehicles.push(policeCar);
  }

  // =========================================================================
  // 5B. PACKED NORTHVIEW FUEL STATION (Pumps, Totem, Mart, Refueling Cars, Drums)
  // =========================================================================
  {
    const px = -46;
    const pz = -136;
    addBuilding(px - 10, pz, 10, 14, 5.2, 'plasterSlate', { key: 'fuel', face: 'east' },
      { id: 'nv_fuel', name: 'Northview Petrol Station', doorX: px - 3.5, doorZ: pz, facingYaw: Math.PI / 2 });

    const fuelCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 0.85, 20),
      new THREE.MeshStandardMaterial({ color: 0x1a4d3a, roughness: 0.42, metalness: 0.28 })
    );
    fuelCanopy.position.set(px + 6, FOOTPATH_Y + 4.9, pz);
    cityGroup.add(fuelCanopy);

    // Emissive fascia trim strip around canopy
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(15.7, 0.22, 20.2),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffae2b, emissiveIntensity: 1.3 })
    );
    fascia.position.set(px + 6, FOOTPATH_Y + 5.2, pz);
    cityGroup.add(fascia);

    const canopyGlow = createGlowSprite(textures, 0xffe4aa, 10.0, 0.48);
    canopyGlow.position.set(px + 6, FOOTPATH_Y + 4.1, pz);
    cityGroup.add(canopyGlow);

    // Illuminated Price Totem Board near road
    if (textures.fuelTotem) {
      const totem = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 4.6, 0.35),
        new THREE.MeshStandardMaterial({
          map: textures.fuelTotem,
          emissiveMap: textures.fuelTotem,
          emissive: 0xffffff,
          emissiveIntensity: 0.65,
          roughness: 0.35,
        })
      );
      totem.position.set(px + 15.5, FOOTPATH_Y + 2.3, pz + 9.5);
      totem.rotation.y = Math.PI / 2;
      cityGroup.add(totem);
      colliders.push(makeAABB(px + 14.8, px + 16.2, pz + 8.5, pz + 10.5, 'totem'));
    }

    // 4 Detailed Fuel Pumps on concrete islands + safety bollards + oil drums
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.4 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xc82828, roughness: 0.42, metalness: 0.25 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x162420, emissive: 0x26c485, emissiveIntensity: 0.7 });
    const drumMat = new THREE.MeshStandardMaterial({ color: 0x285478, roughness: 0.55, metalness: 0.45 });

    for (const dz of [-5.2, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.9, 0.55), pillarMat);
      col.position.set(px + 6, FOOTPATH_Y + 2.45, pz + dz);
      cityGroup.add(col);

      const island = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 5.2), new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.85 }));
      island.position.set(px + 6, FOOTPATH_Y + 0.11, pz + dz);
      cityGroup.add(island);

      for (const subZ of [-1.4, 1.4]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.72, 1.05), pumpMat);
        pump.position.set(px + 6, FOOTPATH_Y + 0.96, pz + dz + subZ);
        cityGroup.add(pump);
        const disp = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.65), screenMat);
        disp.position.set(px + 6, FOOTPATH_Y + 1.32, pz + dz + subZ);
        cityGroup.add(disp);
      }
      colliders.push(makeAABB(px + 4.9, px + 7.1, pz + dz - 2.6, pz + dz + 2.6, 'fuel_pump'));
    }

    // Oil drums beside mart
    for (let d = 0; d < 3; d++) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 10), drumMat);
      drum.position.set(px - 3.6, FOOTPATH_Y + 0.46, pz - 5.2 + d * 0.82);
      cityGroup.add(drum);
    }

    // 2 Parked Cars actively refueling under canopy
    const fuelCar1 = createCarModel(textures, 'sedan', 0x264c72);
    fuelCar1.root.position.set(px + 10.2, FOOTPATH_Y, pz - 5.0);
    fuelCar1.root.rotation.y = 0;
    cityGroup.add(fuelCar1.root);
    colliders.push(makeAABB(px + 9.1, px + 11.3, pz - 7.3, pz - 2.7, 'parked_car'));
    parkedVehicles.push(fuelCar1);

    const fuelCar2 = createCarModel(textures, 'taxi');
    fuelCar2.root.position.set(px + 2.0, FOOTPATH_Y, pz + 5.2);
    fuelCar2.root.rotation.y = Math.PI;
    cityGroup.add(fuelCar2.root);
    colliders.push(makeAABB(px + 0.9, px + 3.1, pz + 2.9, pz + 7.5, 'parked_car'));
    parkedVehicles.push(fuelCar2);
  }

  // Commercial Towers & Outer Shady Alleys
  addBuilding(148, -46, 28, 24, 28, 'commercialGlass', { key: 'tower', face: 'west' },
    { id: 'nv_tower', name: 'Apex Commercial Tower', doorX: 132, doorZ: -46, facingYaw: -Math.PI / 2 });
  addBuilding(148, -135, 26, 24, 24, 'commercialGlass', null,
    { id: 'nv_plaza', name: 'Northview Business Plaza', doorX: 133, doorZ: -135, facingYaw: -Math.PI / 2 });
  addBuilding(-146, -46, 26, 22, 17, 'plasterSlate', null,
    { id: 'nv_west_apt', name: 'Westbrook Loft #8', doorX: -131, doorZ: -46, facingYaw: Math.PI / 2 });
  addBuilding(-146, -136, 24, 22, 14, 'brickWarm', null,
    { id: 'nv_shady1', name: 'Dockyard Back Alley (Shady)', doorX: -132, doorZ: -136, facingYaw: Math.PI / 2, shady: true });
  addBuilding(-48, -208, 28, 18, 16, 'plasterOlive', null,
    { id: 'nv_shady2', name: 'North Rim Storage Yard (Shady)', doorX: -48, doorZ: -196, facingYaw: 0, shady: true });
  addBuilding(52, -208, 26, 18, 20, 'commercialGlass', null,
    { id: 'nv_north', name: 'Skyline Residency North', doorX: 52, doorZ: -196, facingYaw: 0 });

  // Merge all static building shells by facade material (8 draw calls total!)
  for (const [key, geos] of Object.entries(facadeBuckets)) {
    const f = textures.facades[key] || textures.facades.plasterCream;
    const mat = new THREE.MeshStandardMaterial({
      map: f.map,
      normalMap: f.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: key === 'commercialGlass' ? 0.25 : 0.84,
      metalness: key === 'commercialGlass' ? 0.55 : 0.04,
      envMapIntensity: key === 'commercialGlass' ? 1.4 : 0.7,
    });
    addMergedGroup(cityGroup, geos, mat, true, true);
  }
  addMergedGroup(
    cityGroup,
    corniceGeos,
    new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.85 }),
    false,
    true
  );

  // Instanced Rooftop AC Units + Water Tanks
  if (acMatrices.length > 0) {
    const acInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.8, 0.9, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x7b828a, roughness: 0.65, metalness: 0.35 }),
      acMatrices.length
    );
    acMatrices.forEach((m, i) => acInst.setMatrixAt(i, m));
    acInst.instanceMatrix.needsUpdate = true;
    cityGroup.add(acInst);
  }

  // Glowing Rooftop Billboards (4 iconic landmarks across Old Town & Northview)
  const billboardSpots = [
    { x: 24, y: 11.6, z: 42, ry: -Math.PI / 2, idx: 0 },
    { x: -52, y: 16.0, z: -46, ry: Math.PI / 2, idx: 1 },
    { x: 52, y: 21.0, z: -46, ry: -Math.PI / 2, idx: 2 },
    { x: -54, y: 19.0, z: 132, ry: Math.PI, idx: 3 },
  ];
  const bbFrameMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.55, metalness: 0.7 });
  for (const bb of billboardSpots) {
    const tex = textures.billboards && textures.billboards[bb.idx];
    if (!tex) continue;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 4.8, 0.32),
      [
        bbFrameMat, bbFrameMat, bbFrameMat, bbFrameMat,
        new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.58, roughness: 0.35 }),
        bbFrameMat,
      ]
    );
    board.position.set(bb.x, FOOTPATH_Y + bb.y, bb.z);
    board.rotation.y = bb.ry;
    cityGroup.add(board);
  }

  // =========================================================================
  // 5C. REALISTIC MULTI-BRANCH + ALPHA LEAF-CARD TREES (ZERO LOLLIPOP SPHERES!)
  // =========================================================================
  const treeCoords = [];
  {
    const parkX = 50;
    const parkZ = -135;
    const parkGrass = new THREE.Mesh(
      new THREE.BoxGeometry(66, 0.08, 60),
      new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.94 })
    );
    parkGrass.position.set(parkX, FOOTPATH_Y + 0.04, parkZ);
    parkGrass.receiveShadow = true;
    cityGroup.add(parkGrass);

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.8, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.82 })
    );
    basin.position.set(parkX, FOOTPATH_Y + 0.35, parkZ);
    cityGroup.add(basin);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(4.0, 4.0, 0.55, 16),
      new THREE.MeshStandardMaterial({ color: 0x28627a, roughness: 0.12, metalness: 0.2, envMapIntensity: 1.5 })
    );
    water.position.set(parkX, FOOTPATH_Y + 0.42, parkZ);
    cityGroup.add(water);
    colliders.push(makeAABB(parkX - 4.7, parkX + 4.7, parkZ - 4.7, parkZ + 4.7, 'fountain'));

    const parkOffsets = [
      [-24, -22], [24, -22], [-24, 22], [24, 22],
      [-25, 0], [25, 0], [0, -23], [0, 23],
      [-12, -14], [14, -12], [-14, 14], [12, 14],
    ];
    for (const [ox, oz] of parkOffsets) treeCoords.push([parkX + ox, parkZ + oz]);

    // Avenue sidewalk boulevard trees (strictly clear of roads, intersections & doorways)
    const avenueCandidates = [
      [10.2, 24], [10.2, 56], [10.2, 114], [10.2, 152],
      [-10.2, 18], [-10.2, 74], [-10.2, 118], [-10.2, 156],
      [10.2, -24], [10.2, -68], [10.2, -118], [10.2, -158],
      [-10.2, -24], [-10.2, -68], [-10.2, -114], [-10.2, -158],
      [-89.8, 36], [-89.8, -32], [89.8, 38], [89.8, -32],
      [34, 79.8], [-34, 79.8], [34, -79.8], [-34, -79.8],
    ];
    for (const [tx, tz] of avenueCandidates) {
      if (!isOnRoad(tx, tz, 1.4) && !isNearIntersection(tx, tz, 5.5) && isClearOfDoorways(tx, tz, doorways, 5.5)) {
        treeCoords.push([tx, tz]);
      }
    }

    // Build multi-branch trunk geometry (merged main trunk + 3 splayed branches)
    const tParts = [];
    const mainT = new THREE.CylinderGeometry(0.18, 0.34, 3.4, 7);
    mainT.translate(0, 1.7, 0);
    tParts.push(mainT);
    const branchSpecs = [
      [0.45, 0, 0.42, 0, 2.75],
      [-0.42, 2.1, 0.48, 0, 2.85],
      [0.38, 4.2, 0.44, 0, 2.65],
    ];
    for (const [tilt, ry, offR, _, by] of branchSpecs) {
      const br = new THREE.CylinderGeometry(0.08, 0.14, 1.85, 6);
      br.rotateZ(tilt);
      br.rotateY(ry);
      br.translate(Math.sin(ry) * offR, by, Math.cos(ry) * offR);
      tParts.push(br);
    }
    const trunkGeo = mergeGeometries(tParts, false);
    tParts.forEach((g) => g.dispose());

    // Build crossed alpha leaf-card crown (5 angled foliage cards per tree = lush botanical canopy!)
    const fParts = [];
    const cardConfigs = [
      { x: 0, y: 4.35, z: 0, ry: 0, rx: 0.08, s: 3.6 },
      { x: 0, y: 4.45, z: 0, ry: Math.PI / 3, rx: -0.06, s: 3.5 },
      { x: 0, y: 4.30, z: 0, ry: (2 * Math.PI) / 3, rx: 0.07, s: 3.5 },
      { x: 0.65, y: 3.85, z: 0.4, ry: 0.5, rx: 0.28, s: 2.7 },
      { x: -0.65, y: 3.90, z: -0.4, ry: 2.2, rx: -0.25, s: 2.7 },
    ];
    for (const cc of cardConfigs) {
      const pl = new THREE.PlaneGeometry(cc.s, cc.s);
      pl.rotateX(cc.rx);
      pl.rotateY(cc.ry);
      pl.translate(cc.x, cc.y, cc.z);
      fParts.push(pl);
    }
    const foliageGeo = mergeGeometries(fParts, false);
    fParts.forEach((g) => g.dispose());

    const barkMat = new THREE.MeshStandardMaterial({
      map: textures.bark || null,
      color: textures.bark ? 0xffffff : 0x523b28,
      roughness: 0.94,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      map: textures.leafCluster || null,
      color: 0xf4e8d2, // Warm golden-hour sunset tint
      alphaTest: 0.36,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeCoords.length);
    const leafInst = new THREE.InstancedMesh(foliageGeo, leafMat, treeCoords.length);
    trunkInst.castShadow = true;
    leafInst.castShadow = true;

    const qTree = new THREE.Quaternion();
    const sTree = new THREE.Vector3();
    const pTree = new THREE.Vector3();
    const upY = new THREE.Vector3(0, 1, 0);

    treeCoords.forEach(([tx, tz], idx) => {
      const sc = 0.86 + ((idx * 17) % 10) * 0.032;
      qTree.setFromAxisAngle(upY, (idx * 1.37) % (Math.PI * 2));
      pTree.set(tx, FOOTPATH_Y, tz);
      sTree.set(sc, sc, sc);
      tmpMat4.compose(pTree, qTree, sTree);
      trunkInst.setMatrixAt(idx, tmpMat4);
      leafInst.setMatrixAt(idx, tmpMat4);
      colliders.push(makeAABB(tx - 0.38, tx + 0.38, tz - 0.38, tz + 0.38, 'tree'));
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    cityGroup.add(trunkInst);
    cityGroup.add(leafInst);
  }

  // =========================================================================
  // 5D. DENSE STREETLIFE: PARKED CARS, BUS STOPS, AWNINGS, VENDING & HYDRANTS
  // =========================================================================
  // Roadside Parked Cars (with solid colliders, clear of doorways & intersections)
  const parkedCarSpecs = [
    { x: -10.0, z: 22, ry: Math.PI, v: 'hatchback' },
    { x: 10.0, z: 54, ry: 0, v: 'sedan' },
    { x: 10.0, z: 122, ry: 0, v: 'taxi' },
    { x: -10.0, z: 138, ry: Math.PI, v: 'van' },
    { x: 10.0, z: -22, ry: 0, v: 'suv' },
    { x: -10.0, z: -72, ry: Math.PI, v: 'sedan' },
    { x: 10.0, z: -126, ry: 0, v: 'hatchback' },
    { x: -89.5, z: 54, ry: 0, v: 'sedan' },
    { x: 89.5, z: 62, ry: Math.PI, v: 'van' },
    { x: 89.5, z: -60, ry: Math.PI, v: 'taxi' },
  ];
  for (const pc of parkedCarSpecs) {
    if (isOnRoad(pc.x, pc.z, 0.2) || isNearIntersection(pc.x, pc.z, 4.5) || !isClearOfDoorways(pc.x, pc.z, doorways, 5.2)) continue;
    const cm = createCarModel(textures, pc.v);
    cm.root.position.set(pc.x, FOOTPATH_Y, pc.z);
    cm.root.rotation.y = pc.ry;
    cityGroup.add(cm.root);
    colliders.push(makeAABB(pc.x - cm.width * 0.52, pc.x + cm.width * 0.52, pc.z - cm.length * 0.51, pc.z + cm.length * 0.51, 'parked_car'));
    parkedVehicles.push(cm);
  }

  // Sheltered Bus Stops (merged glass + steel frames)
  const busStopSpots = [
    { x: 9.8, z: 34, ry: -Math.PI / 2 },
    { x: -9.8, z: -32, ry: Math.PI / 2 },
    { x: 9.8, z: -108, ry: -Math.PI / 2 },
    { x: -9.8, z: 108, ry: Math.PI / 2 },
  ];
  const bsFrameMat = new THREE.MeshStandardMaterial({ color: 0x2a3440, roughness: 0.45, metalness: 0.65 });
  const bsGlassMat = new THREE.MeshStandardMaterial({ color: 0x8fb8cc, roughness: 0.1, transparent: true, opacity: 0.35 });
  for (const bs of busStopSpots) {
    if (!isClearOfDoorways(bs.x, bs.z, doorways, 5.0)) continue;
    const g = new THREE.Group();
    g.position.set(bs.x, FOOTPATH_Y, bs.z);
    g.rotation.y = bs.ry;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 1.5), bsFrameMat);
    roof.position.set(0, 2.55, 0);
    g.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.3, 0.08), bsGlassMat);
    back.position.set(0, 1.25, -0.65);
    g.add(back);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.52), new THREE.MeshStandardMaterial({ color: 0x7b5236, roughness: 0.85 }));
    bench.position.set(0, 0.25, -0.32);
    g.add(bench);
    cityGroup.add(g);
    colliders.push(makeAABB(bs.x - 0.85, bs.x + 0.85, bs.z - 1.85, bs.z + 1.85, 'bus_stop'));
  }

  // Shopfront Striped Awnings on Old Town Cafe & Night Mart
  if (textures.awningStripe) {
    const awningMat = new THREE.MeshStandardMaterial({ map: textures.awningStripe, roughness: 0.85 });
    for (const [ax, az] of [[15.3, 42], [15.3, 68]]) {
      const awn = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 6.4), awningMat);
      awn.position.set(ax, FOOTPATH_Y + 3.2, az);
      awn.rotation.z = 0.24;
      cityGroup.add(awn);
    }
  }

  // Instanced Fire Hydrants + Vending Machines + Planters
  const hydrantSpots = [
    [-8.3, 35], [8.3, 48], [-8.3, 64], [8.3, -38], [-8.3, -58], [8.3, -142], [-91.7, 44], [91.7, -44],
  ];
  const hydInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.72, 8),
    new THREE.MeshStandardMaterial({ color: 0xc82424, roughness: 0.42, metalness: 0.35 }),
    hydrantSpots.length
  );
  hydrantSpots.forEach(([hx, hz], idx) => {
    tmpMat4.makeTranslation(hx, FOOTPATH_Y + 0.36, hz);
    hydInst.setMatrixAt(idx, tmpMat4);
  });
  hydInst.instanceMatrix.needsUpdate = true;
  cityGroup.add(hydInst);

  // =========================================================================
  // 5E. WORKING 3-COLOR TRAFFIC LIGHTS AT ALL 9 MAJOR INTERSECTIONS
  // =========================================================================
  const trafficLightMats = {
    nsRed: new THREE.MeshStandardMaterial({ color: 0x330808, emissive: 0xff2222, emissiveIntensity: 0.1 }),
    nsYellow: new THREE.MeshStandardMaterial({ color: 0x332408, emissive: 0xffbb22, emissiveIntensity: 0.1 }),
    nsGreen: new THREE.MeshStandardMaterial({ color: 0x083316, emissive: 0x22ee66, emissiveIntensity: 2.6 }),
    ewRed: new THREE.MeshStandardMaterial({ color: 0x330808, emissive: 0xff2222, emissiveIntensity: 2.6 }),
    ewYellow: new THREE.MeshStandardMaterial({ color: 0x332408, emissive: 0xffbb22, emissiveIntensity: 0.1 }),
    ewGreen: new THREE.MeshStandardMaterial({ color: 0x083316, emissive: 0x22ee66, emissiveIntensity: 0.1 }),
  };
  const tlPostMat = new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.48, metalness: 0.72 });
  const tlCorners = [];
  for (const ix of V_ROADS) {
    for (const iz of [-90, 0, 90]) {
      // NE & SW corners carry signals for both axes cleanly on the sidewalk corner
      tlCorners.push({ x: ix + ROAD_HALF + 0.95, z: iz - ROAD_HALF - 0.95, axis: 'ns' });
      tlCorners.push({ x: ix - ROAD_HALF - 0.95, z: iz + ROAD_HALF + 0.95, axis: 'ns' });
      tlCorners.push({ x: ix + ROAD_HALF + 0.95, z: iz + ROAD_HALF + 0.95, axis: 'ew' });
      tlCorners.push({ x: ix - ROAD_HALF - 0.95, z: iz - ROAD_HALF - 0.95, axis: 'ew' });
    }
  }
  const tlPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 5.2, 8), tlPostMat, tlCorners.length);
  const tlBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 1.05, 0.34), tlPostMat, tlCorners.length);
  const nsCorners = tlCorners.filter((c) => c.axis === 'ns');
  const ewCorners = tlCorners.filter((c) => c.axis === 'ew');

  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const nsRedInst = new THREE.InstancedMesh(bulbGeo, trafficLightMats.nsRed, nsCorners.length);
  const nsYelInst = new THREE.InstancedMesh(bulbGeo, trafficLightMats.nsYellow, nsCorners.length);
  const nsGrnInst = new THREE.InstancedMesh(bulbGeo, trafficLightMats.nsGreen, nsCorners.length);
  const ewRedInst = new THREE.InstancedMesh(bulbGeo, trafficLightMats.ewRed, ewCorners.length);
  const ewYelInst = new THREE.InstancedMesh(bulbGeo, trafficLightMats.ewYellow, ewCorners.length);
  const ewGrnInst = new THREE.InstancedMesh(bulbGeo, trafficLightMats.ewGreen, ewCorners.length);

  tlCorners.forEach((c, i) => {
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 2.6, c.z);
    tlPostInst.setMatrixAt(i, tmpMat4);
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 4.85, c.z);
    tlBoxInst.setMatrixAt(i, tmpMat4);
  });
  nsCorners.forEach((c, i) => {
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 5.15, c.z); nsRedInst.setMatrixAt(i, tmpMat4);
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 4.85, c.z); nsYelInst.setMatrixAt(i, tmpMat4);
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 4.55, c.z); nsGrnInst.setMatrixAt(i, tmpMat4);
  });
  ewCorners.forEach((c, i) => {
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 5.15, c.z); ewRedInst.setMatrixAt(i, tmpMat4);
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 4.85, c.z); ewYelInst.setMatrixAt(i, tmpMat4);
    tmpMat4.makeTranslation(c.x, FOOTPATH_Y + 4.55, c.z); ewGrnInst.setMatrixAt(i, tmpMat4);
  });
  [tlPostInst, tlBoxInst, nsRedInst, nsYelInst, nsGrnInst, ewRedInst, ewYelInst, ewGrnInst].forEach((im) => {
    im.instanceMatrix.needsUpdate = true;
    cityGroup.add(im);
  });

  // =========================================================================
  // 6. INSTANCED STRICT CURB-EDGE STREETLAMP POLES + GROUND GLOW POOLS
  // =========================================================================
  const curbDist = ROAD_HALF + 0.75;
  function collectPole(x, z, armDirX, armDirZ) {
    if (isOnRoad(x, z, 0.35)) return;
    if (isNearIntersection(x, z, 4.5)) return;
    if (!isClearOfDoorways(x, z, doorways, 5.0)) return;
    poles.push({ x, y: FOOTPATH_Y, z, armDirX, armDirZ });
    colliders.push(makeAABB(x - 0.16, x + 0.16, z - 0.16, z + 0.16, 'pole'));
  }

  for (const rx of V_ROADS) {
    for (let z = -210; z <= 210; z += 34) {
      collectPole(rx - curbDist, z, 1, 0);
      collectPole(rx + curbDist, z, -1, 0);
    }
  }
  for (const rz of H_ROADS) {
    for (let x = -175; x <= 175; x += 38) {
      collectPole(x, rz - curbDist, 0, 1);
      collectPole(x, rz + curbDist, 0, -1);
    }
  }

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.45, metalness: 0.72 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffefc9,
    emissive: 0xffb85c,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), poleMat, poles.length);
  const armInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 1.65, 6), poleMat, poles.length);
  const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.14, 0.26), lampHeadMat, poles.length);

  // Warm Streetlamp Ground Glow Pools (1 instanced draw call for all 140 lamps!)
  const poolGeo = new THREE.PlaneGeometry(7.2, 7.2);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: textures.glowSprite,
    color: 0xffc06a,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poles.length);

  const qRotZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const qRotX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const qId = new THREE.Quaternion();
  const sOne = new THREE.Vector3(1, 1, 1);
  const posTmp = new THREE.Vector3();

  poles.forEach((p, i) => {
    posTmp.set(p.x, p.y + 3.1, p.z);
    tmpMat4.compose(posTmp, qId, sOne);
    postInst.setMatrixAt(i, tmpMat4);

    posTmp.set(p.x + p.armDirX * 0.75, p.y + 6.1, p.z + p.armDirZ * 0.75);
    tmpMat4.compose(posTmp, p.armDirX !== 0 ? qRotZ : qRotX, sOne);
    armInst.setMatrixAt(i, tmpMat4);

    posTmp.set(p.x + p.armDirX * 1.48, p.y + 6.02, p.z + p.armDirZ * 1.48);
    tmpMat4.compose(posTmp, qId, sOne);
    bulbInst.setMatrixAt(i, tmpMat4);

    posTmp.set(p.x + p.armDirX * 2.2, 0.035, p.z + p.armDirZ * 2.2);
    tmpMat4.compose(posTmp, qId, sOne);
    poolInst.setMatrixAt(i, tmpMat4);
  });
  postInst.instanceMatrix.needsUpdate = true;
  armInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poolInst.instanceMatrix.needsUpdate = true;
  cityGroup.add(postInst);
  cityGroup.add(armInst);
  cityGroup.add(bulbInst);
  cityGroup.add(poolInst);

  // =========================================================================
  // 7. KNOCKBACK-REACTIVE SMALL PROPS (28+ Cones, Bins, Wooden Crates, Boxes)
  // =========================================================================
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xe85a1c, roughness: 0.62 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.6, metalness: 0.4 });
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crateWood || null,
    color: textures.crateWood ? 0xffffff : 0xa4855c,
    roughness: 0.88,
  });

  const propSpots = [
    [-8.6, 26, 'cone'], [-8.6, 28, 'cone'], [8.6, 30, 'bin'], [8.6, 56, 'crate'],
    [-8.6, 72, 'bin'], [8.6, -24, 'cone'], [-8.6, -28, 'bin'], [8.6, -70, 'crate'],
    [-8.6, 114, 'cone'], [91.4, 42, 'bin'], [-91.4, -36, 'cone'], [91.4, -124, 'crate'],
    [13.0, 48, 'crate'], [13.0, 74, 'crate'], [-12.5, 128, 'crate'], [-12.5, 130, 'bin'],
    [8.6, 146, 'cone'], [-8.6, -118, 'cone'], [-8.6, -120, 'cone'], [8.6, -148, 'bin'],
    [-91.4, 62, 'crate'], [-91.4, 64, 'bin'], [91.4, -62, 'cone'], [-40.0, -126, 'cone'],
    [-40.0, -146, 'bin'], [22.0, -124, 'bin'], [22.0, -148, 'bin'], [-128.0, 136, 'crate'],
  ];

  for (const [px, pz, kind] of propSpots) {
    if (isOnRoad(px, pz, 0.25) || !isClearOfDoorways(px, pz, doorways, 4.5)) continue;
    let mesh;
    let baseY = FOOTPATH_Y;
    let radius = 0.28;
    if (kind === 'cone') {
      mesh = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.64, 10), coneMat);
      baseY = FOOTPATH_Y + 0.32;
      radius = 0.24;
    } else if (kind === 'bin') {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.82, 10), binMat);
      baseY = FOOTPATH_Y + 0.41;
      radius = 0.30;
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.62), crateMat);
      baseY = FOOTPATH_Y + 0.28;
      radius = 0.36;
    }
    mesh.position.set(px, baseY, pz);
    cityGroup.add(mesh);
    knockbackProps.push({
      mesh,
      baseY,
      radius,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      active: false,
    });
  }

  const cityData = {
    cityGroup,
    colliders,
    doorways,
    poles,
    streetLampMat: lampHeadMat,
    trafficLightMats,
    knockbackProps,
    deliverySpots,
    parkedVehicles,
    pizzaShop,
    policeStationPos,
    scooterSpawn: new THREE.Vector3(-9.6, FOOTPATH_Y, 44.0),
    playerSpawn: new THREE.Vector3(-12.2, FOOTPATH_Y, 48.0),
    layout,
    treeCount: treeCoords.length,
  };

  cityData.clearanceReport = validateCityClearance(cityData);
  return cityData;
}
