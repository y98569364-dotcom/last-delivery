import * as THREE from 'three';
import { makeAABB } from '../physics/collision.js';
import { createCarModel, createHumanModel, createPizzaBoxModel } from '../core/models.js';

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
    roads.push({
      axis: 'v',
      center: rx,
      minX: rx - ROAD_HALF,
      maxX: rx + ROAD_HALF,
      minZ: -230,
      maxZ: 230,
    });
  }
  for (const rz of H_ROADS) {
    roads.push({
      axis: 'h',
      center: rz,
      minX: -195,
      maxX: 195,
      minZ: rz - ROAD_HALF,
      maxZ: rz + ROAD_HALF,
    });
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
      if (
        Math.abs(x - rx) < ROAD_HALF + extraMargin &&
        Math.abs(z - rz) < ROAD_HALF + extraMargin
      ) {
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

/**
 * Runtime assertion verifying ZERO poles overlap any road lane,
 * intersection box, or 4.5m doorway buffer.
 */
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
  if (violations.length > 0) {
    console.error('[CITY CLEARANCE VIOLATIONS]', violations);
  }
  return { valid: violations.length === 0, poleCount: cityData.poles.length, violations };
}

export function buildCity(scene, textures) {
  const colliders = [];
  const doorways = [];
  const poles = [];
  const streetLampLights = [];
  const knockbackProps = [];
  const deliverySpots = [];
  const parkedVehicles = [];
  const layout = getCityLayoutBounds();

  const cityGroup = new THREE.Group();
  scene.add(cityGroup);

  // Outer world boundary walls (invisible solid bounds)
  colliders.push(makeAABB(-225, -214, -260, 260, 'boundary'));
  colliders.push(makeAABB(214, 225, -260, 260, 'boundary'));
  colliders.push(makeAABB(-225, 225, -265, -254, 'boundary'));
  colliders.push(makeAABB(-225, 225, 254, 265, 'boundary'));

  // 1. Base City Terrain (concrete/earth ground at Y = 0)
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b3e42,
    roughness: 0.94,
    metalness: 0.0,
  });
  const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(520, 600), groundMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = -0.02;
  baseGround.receiveShadow = true;
  cityGroup.add(baseGround);

  // 2. Road Surfaces (Matte Asphalt, roughness 0.88)
  const asphaltMatV = new THREE.MeshStandardMaterial({
    map: textures.asphalt.map.clone(),
    bumpMap: textures.asphalt.bumpMap,
    bumpScale: 0.03,
    roughnessMap: textures.asphalt.roughnessMap,
    roughness: 0.90,
    metalness: 0.02,
  });
  asphaltMatV.map.repeat.set(1, 32);
  asphaltMatV.map.needsUpdate = true;

  const asphaltMatH = new THREE.MeshStandardMaterial({
    map: textures.asphalt.map.clone(),
    bumpMap: textures.asphalt.bumpMap,
    bumpScale: 0.03,
    roughnessMap: textures.asphalt.roughnessMap,
    roughness: 0.90,
    metalness: 0.02,
  });
  asphaltMatH.map.repeat.set(1, 28);
  asphaltMatH.map.needsUpdate = true;

  for (const rx of V_ROADS) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 460), asphaltMatV);
    road.rotation.x = -Math.PI / 2;
    road.position.set(rx, 0.0, 0);
    road.receiveShadow = true;
    cityGroup.add(road);
  }
  for (const rz of H_ROADS) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 390), asphaltMatH);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = Math.PI / 2;
    road.position.set(0, 0.004, rz);
    road.receiveShadow = true;
    cityGroup.add(road);
  }

  // Intersection Pads
  const interMat = new THREE.MeshStandardMaterial({
    map: textures.intersection.map,
    bumpMap: textures.intersection.bumpMap,
    bumpScale: 0.02,
    roughness: 0.90,
    metalness: 0.02,
  });
  for (const inter of layout.intersections) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, ROAD_WIDTH + 0.4), interMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(inter.cx, 0.01, inter.cz);
    pad.receiveShadow = true;
    cityGroup.add(pad);
  }

  // 3. Elevated Concrete Footpath / City Block Pads (Y = FOOTPATH_Y = 0.16m)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk.map,
    bumpMap: textures.sidewalk.bumpMap,
    bumpScale: 0.025,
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

  for (const [x1, x2] of blockXSpans) {
    for (const [z1, z2] of blockZSpans) {
      const w = x2 - x1;
      const d = z2 - z1;
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, FOOTPATH_Y, d), sidewalkMat);
      pad.position.set(cx, FOOTPATH_Y / 2, cz);
      pad.receiveShadow = true;
      cityGroup.add(pad);
    }
  }

  // District Border Overhead Gantry Arch at Z = 0, X = 0 ("OLD TOWN <-> NORTHVIEW CITY")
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
      new THREE.MeshStandardMaterial({
        map: textures.createSignTexture('NORTHVIEW CITY', 'HOSPITAL  |  POLICE  |  CENTRAL PARK', '#192a3c', '#eef4fa', '#5cb2ff'),
        roughness: 0.4,
      })
    );
    signNorth.position.set(0, 7.4, 0.28);
    cityGroup.add(signNorth);

    const signSouth = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 1.8),
      new THREE.MeshStandardMaterial({
        map: textures.createSignTexture('OLD TOWN DISTRICT', "MARCO'S PIZZA  |  PLAZA  |  MARKET", '#3b241d', '#f8efe4', '#e5a454'),
        roughness: 0.4,
      })
    );
    signSouth.rotation.y = Math.PI;
    signSouth.position.set(0, 7.4, -0.28);
    cityGroup.add(signSouth);
  }

  // Helper to build standard solid city buildings + optional delivery spot
  function addBuilding(cx, cz, w, d, h, facadeKey, signInfo = null, deliveryInfo = null) {
    const facade = textures.facades[facadeKey] || textures.facades.plasterCream;
    const mat = new THREE.MeshStandardMaterial({
      map: facade.map,
      bumpMap: facade.bumpMap,
      bumpScale: 0.04,
      roughness: 0.84,
      metalness: 0.04,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x35373b, roughness: 0.9 });

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      [mat, mat, roofMat, roofMat, mat, mat]
    );
    mesh.position.set(cx, FOOTPATH_Y + h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cityGroup.add(mesh);

    // Parapet cornice trim
    const cornice = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.4, 0.45, d + 0.4),
      new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.8 })
    );
    cornice.position.set(cx, FOOTPATH_Y + h + 0.2, cz);
    cityGroup.add(cornice);

    colliders.push(makeAABB(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 'building'));

    if (signInfo) {
      const signTex = textures.createSignTexture(
        signInfo.title,
        signInfo.sub,
        signInfo.bg,
        signInfo.fg,
        signInfo.accent
      );
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(w - 1.5, 8.2), 1.6, 0.22),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 })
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
  // 4. MARCO'S PIZZA SHOP (Zone 1 — Old Town, X = -22, Z = 48, East-facing glass storefront + Hinged Door)
  // =========================================================================
  const pizzaShop = (() => {
    const sx = -23;
    const sz = 48;
    const w = 14; // X: -30 to -16 (front wall at X = -16, facing Main Ave X = 0)
    const d = 14; // Z: 41 to 55
    const h = 4.6;
    const wallT = 0.45;
    const doorZ = sz; // Doorway center at (-16, 48)
    const doorWidth = 2.4;

    doorways.push({ x: sx + w / 2, z: doorZ, label: "Marco's Pizza Shop" });

    const wallMat = new THREE.MeshStandardMaterial({
      map: textures.facades.brickWarm.map,
      bumpMap: textures.facades.brickWarm.bumpMap,
      bumpScale: 0.04,
      roughness: 0.85,
    });
    const interiorWallMat = new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.88 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.35, metalness: 0.78 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbe2f0,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.12,
      transmission: 0.35,
    });

    // Tiled interior floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.4, 0.08, d - 0.4),
      new THREE.MeshStandardMaterial({ map: textures.pizzaFloor, roughness: 0.72 })
    );
    floor.position.set(sx, FOOTPATH_Y + 0.04, sz);
    floor.receiveShadow = true;
    cityGroup.add(floor);

    // Ceiling & Roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, d + 0.6), frameMat);
    roof.position.set(sx, FOOTPATH_Y + h + 0.25, sz);
    roof.castShadow = true;
    cityGroup.add(roof);

    // Back wall (West, X = -30)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), wallMat);
    backWall.position.set(sx - w / 2, FOOTPATH_Y + h / 2, sz);
    backWall.castShadow = true;
    cityGroup.add(backWall);
    colliders.push(makeAABB(sx - w / 2 - 0.3, sx - w / 2 + 0.3, sz - d / 2, sz + d / 2, 'pizza_wall'));

    // North wall (Z = 41)
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
    northWall.position.set(sx, FOOTPATH_Y + h / 2, sz - d / 2);
    northWall.castShadow = true;
    cityGroup.add(northWall);
    colliders.push(makeAABB(sx - w / 2, sx + w / 2, sz - d / 2 - 0.3, sz - d / 2 + 0.3, 'pizza_wall'));

    // South wall (Z = 55)
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), wallMat);
    southWall.position.set(sx, FOOTPATH_Y + h / 2, sz + d / 2);
    southWall.castShadow = true;
    cityGroup.add(southWall);
    colliders.push(makeAABB(sx - w / 2, sx + w / 2, sz + d / 2 - 0.3, sz + d / 2 + 0.3, 'pizza_wall'));

    // Front East Storefront (X = -16): two SOLID glass window panels flanking the 2.4m doorway
    const frontX = sx + w / 2;
    const sidePanelLen = (d - doorWidth) / 2; // 5.8m each

    for (const side of [-1, 1]) {
      const pz = doorZ + side * (doorWidth / 2 + sidePanelLen / 2);
      // Lower brick knee wall
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.9, sidePanelLen), wallMat);
      knee.position.set(frontX, FOOTPATH_Y + 0.45, pz);
      cityGroup.add(knee);
      // Glass window pane
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, sidePanelLen - 0.2), glassMat);
      glass.position.set(frontX, FOOTPATH_Y + 2.25, pz);
      cityGroup.add(glass);
      // Metallic window mullions + interior warm curtain blinds
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.12), frameMat);
      mullion.position.set(frontX, FOOTPATH_Y + 2.25, pz);
      cityGroup.add(mullion);
      const blind = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.65, sidePanelLen - 0.3),
        new THREE.MeshStandardMaterial({ color: 0xb54b38, roughness: 0.9 })
      );
      blind.position.set(frontX - 0.14, FOOTPATH_Y + 3.25, pz);
      cityGroup.add(blind);
      // Upper fascia
      const topWall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.0, sidePanelLen), wallMat);
      topWall.position.set(frontX, FOOTPATH_Y + 4.1, pz);
      cityGroup.add(topWall);

      // 100% solid side-front colliders (player CANNOT walk through glass windows!)
      colliders.push(makeAABB(frontX - 0.35, frontX + 0.35, pz - sidePanelLen / 2, pz + sidePanelLen / 2, 'pizza_glass'));
    }

    // Header above doorway
    const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.8, doorWidth), wallMat);
    doorHeader.position.set(frontX, FOOTPATH_Y + 3.7, doorZ);
    cityGroup.add(doorHeader);

    // REAL HINGE-PIVOTED GLASS DOOR (hinged at Z = doorZ - doorWidth/2)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(frontX, FOOTPATH_Y, doorZ - doorWidth / 2);
    cityGroup.add(doorPivot);

    const doorFrameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.75, 0.10), frameMat);
    doorFrameLeft.position.set(0, 1.38, 0.05);
    doorPivot.add(doorFrameLeft);
    const doorFrameRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.75, 0.10), frameMat);
    doorFrameRight.position.set(0, 1.38, doorWidth - 0.05);
    doorPivot.add(doorFrameRight);
    const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, doorWidth), frameMat);
    doorFrameTop.position.set(0, 2.70, doorWidth / 2);
    doorPivot.add(doorFrameTop);
    const doorFrameBot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, doorWidth), frameMat);
    doorFrameBot.position.set(0, 0.11, doorWidth / 2);
    doorPivot.add(doorFrameBot);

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

    // Illuminated Pizza Shop Signboard
    const shopSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 1.7, 10.5),
      new THREE.MeshStandardMaterial({
        map: textures.createSignTexture("MARCO'S PIZZA", 'HOT & FRESH DELIVERY  |  SAFE ZONE', '#7c1a18', '#fff5e4', '#f2b84b'),
        emissive: 0x3b120c,
        emissiveIntensity: 0.55,
        roughness: 0.35,
      })
    );
    shopSign.position.set(frontX + 0.24, FOOTPATH_Y + 4.3, sz);
    cityGroup.add(shopSign);

    // Warm interior lighting (safe zone glow!)
    const warmLight = new THREE.PointLight(0xffcb88, 14, 18, 1.4);
    warmLight.position.set(sx + 1.5, FOOTPATH_Y + 3.8, sz);
    cityGroup.add(warmLight);

    // Solid Service Counter inside shop
    const counterX = sx - 2.6;
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.72 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.45 });
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 7.2), counterMat);
    counterBase.position.set(counterX, FOOTPATH_Y + 0.525, sz);
    counterBase.castShadow = true;
    cityGroup.add(counterBase);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 7.36), topMat);
    counterTop.position.set(counterX, FOOTPATH_Y + 1.08, sz);
    cityGroup.add(counterTop);
    colliders.push(makeAABB(counterX - 0.65, counterX + 0.65, sz - 3.7, sz + 3.7, 'counter'));

    // Menu board on back wall
    const menuBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 1.7),
      new THREE.MeshStandardMaterial({
        map: textures.createSignTexture('DAILY SPECIALS', 'PEPPERONI $14  |  MARGHERITA $12  |  SUPREME $16', '#1e2024', '#f4ebd9', '#e59a45'),
        roughness: 0.6,
      })
    );
    menuBoard.rotation.y = Math.PI / 2;
    menuBoard.position.set(sx - w / 2 + 0.28, FOOTPATH_Y + 2.75, sz);
    cityGroup.add(menuBoard);

    // Counter Pizza Box (visible when an order is ready for pickup!)
    const counterPizza = createPizzaBoxModel(textures);
    counterPizza.position.set(counterX + 0.2, FOOTPATH_Y + 1.15, sz);
    cityGroup.add(counterPizza);

    // Shop Owner NPC (Marco) standing behind counter
    const owner = createHumanModel(textures, {
      skinColor: 0xd19f7d,
      shirtColor: 0x8f2424,
      pantColor: 0x242830,
      hairColor: 0x261d17,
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
      warmLight,
      interiorWallMat,
    };
  })();

  // =========================================================================
  // 5. ZONE 1 — OLD TOWN BUILDINGS (Residential, Café, Grocery, Pharmacy, Market Stalls, Plaza)
  // =========================================================================
  // Corner Café (across from Pizza Shop on East side of Main Ave)
  addBuilding(24, 42, 16, 16, 9, 'plasterOchre',
    { title: 'OLD TOWN CAFE', sub: 'ESPRESSO & BAKERY', bg: '#2b241d', fg: '#f4e8d4', accent: '#d69c56', face: 'west' },
    { id: 'ot_cafe', name: 'Old Town Cafe (14 Main Ave)', doorX: 14.5, doorZ: 42, facingYaw: -Math.PI / 2 }
  );

  // Grocery & Pharmacy block
  addBuilding(24, 68, 16, 16, 10, 'brickWarm',
    { title: 'FRESH MART GROCERY', sub: 'OPEN LATE', bg: '#223d28', fg: '#edf5ee', accent: '#8cd48c', face: 'west' },
    { id: 'ot_grocery', name: 'Fresh Mart (38 Main Ave)', doorX: 14.5, doorZ: 68, facingYaw: -Math.PI / 2 }
  );

  addBuilding(-54, 48, 22, 18, 13, 'plasterCream',
    { title: 'SUNRISE PHARMACY', sub: '24H CHEMIST', bg: '#1b3f52', fg: '#ffffff', accent: '#6bd1ff', face: 'south' },
    { id: 'ot_pharm', name: 'Sunrise Pharmacy (22 Oak St)', doorX: -54, doorZ: 59, facingYaw: 0 }
  );

  // Residential Apartments in Old Town
  addBuilding(-54, 132, 26, 20, 16, 'brickWarm', null,
    { id: 'ot_apt1', name: 'Maple Residency Apt 4B', doorX: -54, doorZ: 120, facingYaw: Math.PI }
  );
  addBuilding(52, 134, 24, 22, 15, 'plasterOlive', null,
    { id: 'ot_apt2', name: 'Banyan Heights Block C', doorX: 52, doorZ: 121, facingYaw: Math.PI }
  );
  addBuilding(-145, 52, 24, 22, 12, 'plasterSlate', null,
    { id: 'ot_west', name: 'West End Flats (109 West Rd)', doorX: -131, doorZ: 52, facingYaw: Math.PI / 2 }
  );
  addBuilding(146, 56, 26, 22, 14, 'plasterOchre', null,
    { id: 'ot_east', name: 'Eastgate Apartments', doorX: 131, doorZ: 56, facingYaw: -Math.PI / 2 }
  );
  addBuilding(-148, 140, 22, 20, 11, 'brickWarm', null,
    { id: 'ot_alley', name: 'Old Warehouse Alley (Shady)', doorX: -135, doorZ: 140, facingYaw: Math.PI / 2, shady: true }
  );
  addBuilding(148, 144, 24, 18, 12, 'plasterCream', null,
    { id: 'ot_south_east', name: 'Southside Terrace #19', doorX: 134, doorZ: 144, facingYaw: -Math.PI / 2 }
  );

  // Roadside Market Stalls (Old Town South Plaza around X = -24, Z = 132)
  const stallColors = [0xa8322c, 0x2c6b42, 0xc2862b];
  for (let i = 0; i < 3; i++) {
    const sx = -26;
    const sz = 116 + i * 11;
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.0, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x6b4c32, roughness: 0.85 })
    );
    counter.position.set(sx, FOOTPATH_Y + 0.5, sz);
    counter.castShadow = true;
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

  // =========================================================================
  // 6. ZONE 2 — NORTHVIEW CITY LANDMARKS
  // =========================================================================
  // A) CITY HOSPITAL (X = 48, Z = -46) — Emergency Canopy, Red Cross Signage, Parked Ambulance
  addBuilding(52, -46, 30, 24, 18, 'hospitalWall',
    { title: 'CITY HOSPITAL', sub: 'EMERGENCY  +  TRAUMA CENTER', bg: '#eef3f7', fg: '#162536', accent: '#c92020', face: 'west' },
    { id: 'nv_hosp', name: 'City Hospital Reception', doorX: 35, doorZ: -46, facingYaw: -Math.PI / 2 }
  );
  {
    // Emergency Canopy + Red Cross
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.45, 9.6),
      new THREE.MeshStandardMaterial({ color: 0xdce4ec, roughness: 0.5 })
    );
    canopy.position.set(33.5, FOOTPATH_Y + 3.8, -46);
    canopy.castShadow = true;
    cityGroup.add(canopy);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd41c1c, emissive: 0x801010, emissiveIntensity: 0.6 });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 2.1), redMat);
    crossH.position.set(29.8, FOOTPATH_Y + 4.3, -46);
    cityGroup.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 0.65), redMat);
    crossV.position.set(29.8, FOOTPATH_Y + 4.3, -46);
    cityGroup.add(crossV);

    // Parked Ambulance outside Hospital
    const ambulance = createCarModel(textures, 'ambulance');
    ambulance.root.position.set(24.5, FOOTPATH_Y, -37);
    ambulance.root.rotation.y = Math.PI;
    cityGroup.add(ambulance.root);
    colliders.push(makeAABB(24.5 - 1.15, 24.5 + 1.15, -37 - 2.6, -37 + 2.6, 'parked_car'));
    parkedVehicles.push(ambulance);
  }

  // B) POLICE STATION (X = -50, Z = -46) — Steps, Signage, Parked Patrol Car
  const policeStationPos = new THREE.Vector3(-50, FOOTPATH_Y, -46);
  addBuilding(-52, -46, 26, 22, 13, 'policeWall',
    { title: 'POLICE STATION', sub: 'NORTHVIEW PRECINCT 04', bg: '#16243b', fg: '#f0f6fc', accent: '#4895ff', face: 'east' },
    { id: 'nv_police', name: 'Northview Police Precinct', doorX: -37, doorZ: -46, facingYaw: Math.PI / 2 }
  );
  {
    // Concrete front steps
    const steps = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.35, 8.0),
      new THREE.MeshStandardMaterial({ color: 0x8e9298, roughness: 0.88 })
    );
    steps.position.set(-37.8, FOOTPATH_Y + 0.17, -46);
    cityGroup.add(steps);

    // Parked Police Patrol Car outside station
    const policeCar = createCarModel(textures, 'police');
    policeCar.root.position.set(-25.5, FOOTPATH_Y, -54);
    policeCar.root.rotation.y = 0;
    cityGroup.add(policeCar.root);
    colliders.push(makeAABB(-25.5 - 1.05, -25.5 + 1.05, -54 - 2.3, -54 + 2.3, 'parked_car'));
    parkedVehicles.push(policeCar);
  }

  // C) PETROL / FUEL STATION (X = -46, Z = -136)
  {
    const px = -46;
    const pz = -136;
    // Convenience booth
    addBuilding(px - 10, pz, 10, 14, 5.2, 'plasterSlate',
      { title: 'NORTHVIEW FUEL', sub: '24/7 PETROL & MART', bg: '#183a2c', fg: '#ffffff', accent: '#f5b82e', face: 'east' },
      { id: 'nv_fuel', name: 'Northview Petrol Station', doorX: px - 3.5, doorZ: pz, facingYaw: Math.PI / 2 }
    );
    // Overhead canopy + 2 fuel islands
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x204d3a, roughness: 0.45, metalness: 0.25 });
    const fuelCanopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.75, 18), canopyMat);
    fuelCanopy.position.set(px + 6, FOOTPATH_Y + 4.8, pz);
    fuelCanopy.castShadow = true;
    cityGroup.add(fuelCanopy);
    const fuelLight = new THREE.PointLight(0xfff1d0, 10, 22);
    fuelLight.position.set(px + 6, FOOTPATH_Y + 4.1, pz);
    cityGroup.add(fuelLight);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.4 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xc22b2b, roughness: 0.45 });
    for (const dz of [-4.5, 4.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.8, 0.55), pillarMat);
      col.position.set(px + 6, FOOTPATH_Y + 2.4, pz + dz);
      cityGroup.add(col);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.65, 1.2), pumpMat);
      pump.position.set(px + 6, FOOTPATH_Y + 0.82, pz + dz);
      cityGroup.add(pump);
      colliders.push(makeAABB(px + 5.4, px + 6.6, pz + dz - 0.8, pz + dz + 0.8, 'fuel_pump'));
    }
  }

  // D) CENTRAL PARK (Northview City, X: +14 to +86, Z: -168 to -102)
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

    // Central water fountain basin
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.82 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.7, 18), stoneMat);
    basin.position.set(parkX, FOOTPATH_Y + 0.35, parkZ);
    cityGroup.add(basin);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(4.0, 4.0, 0.55, 18),
      new THREE.MeshPhysicalMaterial({ color: 0x2a6a82, roughness: 0.12, metalness: 0.1, clearcoat: 0.9 })
    );
    water.position.set(parkX, FOOTPATH_Y + 0.42, parkZ);
    cityGroup.add(water);
    colliders.push(makeAABB(parkX - 4.7, parkX + 4.7, parkZ - 4.7, parkZ + 4.7, 'fountain'));

    // Park Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4c3726, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x355830, roughness: 0.88 });
    const treeOffsets = [
      [-22, -20], [22, -20], [-22, 20], [22, 20],
      [-24, 0], [24, 0], [0, -22], [0, 22],
    ];
    for (const [ox, oz] of treeOffsets) {
      const tx = parkX + ox;
      const tz = parkZ + oz;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.2, 8), trunkMat);
      trunk.position.set(tx, FOOTPATH_Y + 1.6, tz);
      trunk.castShadow = true;
      cityGroup.add(trunk);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 1), leafMat);
      crown.position.set(tx, FOOTPATH_Y + 4.2, tz);
      crown.castShadow = true;
      cityGroup.add(crown);
      colliders.push(makeAABB(tx - 0.45, tx + 0.45, tz - 0.45, tz + 0.45, 'tree'));
    }
  }

  // E) Commercial Towers & Shady Outer Delivery Alleys in Northview City
  addBuilding(148, -46, 28, 24, 28, 'commercialGlass',
    { title: 'APEX TOWER', sub: 'CORPORATE SUITES', bg: '#1a232e', fg: '#e6eef5', accent: '#75b5f0', face: 'west' },
    { id: 'nv_tower', name: 'Apex Commercial Tower', doorX: 132, doorZ: -46, facingYaw: -Math.PI / 2 }
  );
  addBuilding(148, -135, 26, 24, 24, 'commercialGlass', null,
    { id: 'nv_plaza', name: 'Northview Business Plaza', doorX: 133, doorZ: -135, facingYaw: -Math.PI / 2 }
  );
  addBuilding(-146, -46, 26, 22, 17, 'plasterSlate', null,
    { id: 'nv_west_apt', name: 'Westbrook Loft #8', doorX: -131, doorZ: -46, facingYaw: Math.PI / 2 }
  );
  addBuilding(-146, -136, 24, 22, 14, 'brickWarm', null,
    { id: 'nv_shady1', name: 'Dockyard Back Alley (Shady)', doorX: -132, doorZ: -136, facingYaw: Math.PI / 2, shady: true }
  );
  addBuilding(-48, -208, 28, 18, 16, 'plasterOlive', null,
    { id: 'nv_shady2', name: 'North Rim Storage Yard (Shady)', doorX: -48, doorZ: -196, facingYaw: 0, shady: true }
  );
  addBuilding(52, -208, 26, 18, 20, 'commercialGlass', null,
    { id: 'nv_north', name: 'Skyline Residency North', doorX: 52, doorZ: -196, facingYaw: 0 }
  );

  // =========================================================================
  // 7. STRICT CURB-EDGE STREETLIGHT POLES (Y = FOOTPATH_Y, ZERO road/doorway overlap)
  // =========================================================================
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.45, metalness: 0.72 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffefc9,
    emissive: 0xffd280,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  function tryPlacePole(x, z, armDirX, armDirZ) {
    // STRICT CLEARANCE GUARD: NEVER on road, NEVER in intersection, NEVER within 4.5m of any doorway
    if (isOnRoad(x, z, 0.35)) return;
    if (isNearIntersection(x, z, 4.5)) return;
    if (!isClearOfDoorways(x, z, doorways, 5.0)) return;

    const g = new THREE.Group();
    g.position.set(x, FOOTPATH_Y, z);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), poleMat);
    post.position.y = 3.1;
    post.castShadow = true;
    g.add(post);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.65, 6), poleMat);
    arm.position.set(armDirX * 0.75, 6.1, armDirZ * 0.75);
    if (armDirX !== 0) arm.rotation.z = Math.PI / 2;
    else arm.rotation.x = Math.PI / 2;
    g.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), lampHeadMat.clone());
    bulb.position.set(armDirX * 1.48, 6.02, armDirZ * 1.48);
    g.add(bulb);

    cityGroup.add(g);
    colliders.push(makeAABB(x - 0.16, x + 0.16, z - 0.16, z + 0.16, 'pole'));
    poles.push({ x, y: FOOTPATH_Y, z, bulbMat: bulb.material });
    streetLampLights.push(bulb.material);
  }

  const curbDist = ROAD_HALF + 0.75; // 7.75m from road center (strictly on outer footpath curb)
  for (const rx of V_ROADS) {
    for (let z = -210; z <= 210; z += 34) {
      tryPlacePole(rx - curbDist, z, 1, 0);
      tryPlacePole(rx + curbDist, z, -1, 0);
    }
  }
  for (const rz of H_ROADS) {
    for (let x = -175; x <= 175; x += 38) {
      tryPlacePole(x, rz - curbDist, 0, 1);
      tryPlacePole(x, rz + curbDist, 0, -1);
    }
  }

  // =========================================================================
  // 8. KNOCKBACK-REACTIVE SMALL PROPS (Cones, Boxes, Trash Bins along outer curbs)
  // =========================================================================
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xe65c1e, roughness: 0.65 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.6, metalness: 0.4 });
  const cardboardMat = new THREE.MeshStandardMaterial({ color: 0xa4855c, roughness: 0.9 });

  const propSpots = [
    [-8.6, 26, 'cone'], [-8.6, 28, 'cone'], [8.6, 30, 'bin'],
    [8.6, 56, 'box'], [-8.6, 72, 'bin'], [8.6, -24, 'cone'],
    [-8.6, -28, 'bin'], [8.6, -70, 'box'], [-8.6, 114, 'cone'],
    [91.4, 42, 'bin'], [-91.4, -36, 'cone'], [91.4, -124, 'box'],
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
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.55), cardboardMat);
      baseY = FOOTPATH_Y + 0.24;
      radius = 0.34;
    }
    mesh.position.set(px, baseY, pz);
    mesh.castShadow = true;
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
    streetLampLights,
    knockbackProps,
    deliverySpots,
    parkedVehicles,
    pizzaShop,
    policeStationPos,
    scooterSpawn: new THREE.Vector3(-9.6, FOOTPATH_Y, 44.0),
    playerSpawn: new THREE.Vector3(-12.2, FOOTPATH_Y, 48.0),
    layout,
  };

  // Run programmatic clearance validation on boot
  cityData.clearanceReport = validateCityClearance(cityData);
  return cityData;
}
