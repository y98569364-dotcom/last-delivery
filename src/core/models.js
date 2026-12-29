import * as THREE from 'three';
import { clampPointOutsideColliders } from '../physics/collision.js';

function createContactShadow(textures, w, d) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.80,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.024;
  return mesh;
}

export function createGlowSprite(textures, colorHex, scale = 1.4, opacity = 0.72) {
  const mat = new THREE.SpriteMaterial({
    map: textures.glowSprite,
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

export function createPizzaBoxModel(textures) {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    map: textures.pizzaBox,
    roughness: 0.86,
    metalness: 0.0,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: 0xc5ae86,
    roughness: 0.9,
    metalness: 0.0,
  });
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.065, 0.42),
    [sideMat, sideMat, boxMat, sideMat, sideMat, sideMat]
  );
  box.castShadow = true;
  g.add(box);
  return g;
}

// Matte black rubber tire (roughness 0.9, metalness 0.0) + 5-spoke metallic alloy rim
function createWheel(radius, width, rimColor = 0xc6cdd6) {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    roughness: 0.90,
    metalness: 0.0,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.25,
    metalness: 0.85,
    envMapIntensity: 1.35,
  });

  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.76, radius * 0.25, 12, 22),
    tireMat
  );
  tire.rotation.y = Math.PI / 2;
  tire.scale.set(1, 1, width / (radius * 0.50));
  wheel.add(tire);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width * 0.68, 14),
    rimMat
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.74, radius * 0.96, radius * 0.11),
      rimMat
    );
    spoke.rotation.x = (i * Math.PI) / 5;
    wheel.add(spoke);
  }
  return wheel;
}

/**
 * V2 Upgraded Scooter:
 * - Smoother curved fairing/apron & sculpted rear cowl catching Golden-Hour Sunset reflections
 * - Mobile-optimized metallic PBR paint (MeshStandardMaterial metalness 0.76, roughness 0.22)
 * - ZERO PointLight spam (uses emissive lens + lightweight additive glow sprite)
 */
export function createScooterModel(textures) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xb82026,
    roughness: 0.22,
    metalness: 0.76,
    envMapIntensity: 1.45,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e2126,
    roughness: 0.82,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.18,
    metalness: 0.92,
    envMapIntensity: 1.5,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x221c19,
    roughness: 0.86,
    metalness: 0.02,
  });

  root.add(createContactShadow(textures, 1.45, 2.5));

  // Ribbed footboard
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.78), darkTrimMat);
  deck.position.set(0, 0.30, 0.04);
  bodyGroup.add(deck);

  // Smooth sculpted rear cowl
  const rearShape = new THREE.Shape();
  rearShape.moveTo(-0.34, 0.28);
  rearShape.lineTo(0.76, 0.32);
  rearShape.quadraticCurveTo(0.98, 0.48, 0.88, 0.76);
  rearShape.quadraticCurveTo(0.32, 0.84, -0.22, 0.78);
  rearShape.quadraticCurveTo(-0.38, 0.62, -0.34, 0.28);
  const rearGeo = new THREE.ExtrudeGeometry(rearShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  rearGeo.center();
  rearGeo.computeVertexNormals();
  const rearBody = new THREE.Mesh(rearGeo, paintMat);
  rearBody.rotation.y = Math.PI / 2;
  rearBody.position.set(0, 0.56, 0.46);
  rearBody.castShadow = true;
  bodyGroup.add(rearBody);

  // Curved aerodynamic front fairing / leg shield
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.25, 0);
  apronShape.lineTo(0.25, 0);
  apronShape.quadraticCurveTo(0.29, 0.44, 0.19, 0.76);
  apronShape.quadraticCurveTo(0, 0.82, -0.19, 0.76);
  apronShape.quadraticCurveTo(-0.29, 0.44, -0.25, 0);
  const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  apronGeo.center();
  apronGeo.computeVertexNormals();
  const apron = new THREE.Mesh(apronGeo, paintMat);
  apron.position.set(0, 0.68, -0.46);
  apron.rotation.x = 0.22;
  apron.castShadow = true;
  bodyGroup.add(apron);

  // Sculpted leather seat
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.52, 6, 12), seatMat);
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1.22, 1, 0.56);
  seat.position.set(0, 0.84, 0.34);
  seat.castShadow = true;
  bodyGroup.add(seat);

  // Exhaust muffler + chrome heat shield
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.52, 10), darkTrimMat);
  muffler.rotation.x = Math.PI / 2 + 0.12;
  muffler.position.set(0.27, 0.36, 0.52);
  bodyGroup.add(muffler);
  const heatShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.068, 0.32, 10, 1, true, 0, Math.PI),
    chromeMat
  );
  heatShield.rotation.x = Math.PI / 2 + 0.12;
  heatShield.rotation.y = Math.PI / 2;
  heatShield.position.set(0.28, 0.36, 0.52);
  bodyGroup.add(heatShield);

  // Rear Pizza Delivery Rack & Insulated Box
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.52), darkTrimMat);
  rackBase.position.set(0, 0.84, 0.92);
  bodyGroup.add(rackBase);

  const deliveryBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.50, 0.36, 0.50),
    new THREE.MeshStandardMaterial({ color: 0xa41c20, roughness: 0.35, metalness: 0.35 })
  );
  deliveryBox.position.set(0, 1.04, 0.92);
  deliveryBox.castShadow = true;
  bodyGroup.add(deliveryBox);

  const rackPizza = createPizzaBoxModel(textures);
  rackPizza.position.set(0, 1.255, 0.92);
  rackPizza.visible = false;
  bodyGroup.add(rackPizza);

  // Tail / Brake light + glow sprite
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xcc1414,
    emissive: 0xdd1818,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.06), tailMat);
  tailLight.position.set(0, 0.72, 0.96);
  bodyGroup.add(tailLight);

  const rearWheel = createWheel(0.27, 0.13);
  rearWheel.position.set(0, 0.27, 0.68);
  bodyGroup.add(rearWheel);

  // Front Steering Assembly
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.96, -0.50);
  bodyGroup.add(steerGroup);

  for (const side of [-0.11, 0.11]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), chromeMat);
    fork.position.set(side, -0.35, -0.10);
    fork.rotation.x = 0.24;
    steerGroup.add(fork);
  }

  const mudguard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.30, 0.15, 14, 1, true, -0.6, 1.4),
    paintMat
  );
  mudguard.rotation.z = Math.PI / 2;
  mudguard.position.set(0, -0.67, -0.18);
  steerGroup.add(mudguard);

  const frontWheel = createWheel(0.27, 0.12);
  frontWheel.position.set(0, -0.69, -0.18);
  steerGroup.add(frontWheel);

  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.22), paintMat);
  cowl.position.set(0, 0.12, -0.02);
  steerGroup.add(cowl);

  // Backlit Live Speedometer Dashboard
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.125),
    new THREE.MeshBasicMaterial({ map: textures.speedo.texture })
  );
  dashScreen.position.set(0, 0.15, 0.095);
  dashScreen.rotation.x = -0.52;
  steerGroup.add(dashScreen);

  // Emissive Headlight + Lightweight Additive Glow Sprite (ZERO PointLight!)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffdf9e,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.04, 14), headMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.11, -0.13);
  steerGroup.add(headlight);

  const headGlow = createGlowSprite(textures, 0xffdf9e, 0.95, 0.65);
  headGlow.position.set(0, 0.11, -0.19);
  steerGroup.add(headGlow);

  // Handlebars, grips, brake levers & reflective mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.74, 8), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.12, 0.02);
  steerGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), darkTrimMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.34, 0.12, 0.02);
    steerGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.018), chromeMat);
    lever.position.set(side * 0.30, 0.10, -0.04);
    steerGroup.add(lever);

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.17, 6), chromeMat);
    stalk.position.set(side * 0.24, 0.23, 0.01);
    stalk.rotation.z = -side * 0.32;
    steerGroup.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.078, 0.026), darkTrimMat);
    mirrorHousing.position.set(side * 0.30, 0.30, 0.02);
    steerGroup.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.108, 0.064),
      new THREE.MeshStandardMaterial({ color: 0xc2d0de, roughness: 0.06, metalness: 0.96, envMapIntensity: 1.5 })
    );
    mirrorGlass.position.set(side * 0.30, 0.30, 0.035);
    steerGroup.add(mirrorGlass);
  }

  return {
    root,
    bodyGroup,
    steerGroup,
    frontWheel,
    rearWheel,
    rackPizza,
    tailMat,
  };
}

/**
 * V2 Sculpted Realistic Metallic Cars (ZERO boxy slabs!):
 * - Contoured ExtrudeGeometry automotive silhouette with sloped hood, curved wheel-well arches,
 *   tapered greenhouse cabin, A/B/C pillars, recessed grille, angled windshield, bumpers, side mirrors,
 *   license plates, glowing headlights/taillights + additive glow sprites, 4 recessed rotating alloy wheels.
 * - Mobile-optimized metallic PBR (MeshStandardMaterial metalness 0.72-0.82, roughness 0.20-0.28).
 */
export function createCarModel(textures, variant = 'sedan', customColor = null) {
  const root = new THREE.Group();
  const palette = [0x1f3a56, 0x821e24, 0x2c4a38, 0x4c525c, 0x1e222a, 0x9c7238, 0xb8c0ca, 0x5c2c4a];
  let bodyColor = customColor ?? palette[Math.floor(Math.random() * palette.length)];
  if (variant === 'police') bodyColor = 0x181d26;
  if (variant === 'ambulance') bodyColor = 0xeef2f6;

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: variant === 'ambulance' ? 0.30 : 0.23,
    metalness: variant === 'ambulance' ? 0.45 : 0.78,
    envMapIntensity: 1.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x121922,
    roughness: 0.08,
    metalness: 0.15,
    envMapIntensity: 1.8,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e22,
    roughness: 0.85,
    metalness: 0.10,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6de,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.4,
  });

  const isVan = variant === 'ambulance';
  const isSuv = variant === 'suv';
  const isHatch = variant === 'hatchback';
  const length = isVan ? 4.8 : isSuv ? 4.45 : isHatch ? 3.85 : 4.35;
  const width = isVan ? 2.02 : isSuv ? 1.92 : 1.84;
  const hl = length / 2;

  root.add(createContactShadow(textures, width * 1.24, length * 1.12));

  // Sculpted side profile with curved wheel-well arches (-X is front before Y-rotation -> -Z front after rotation)
  const wFront = -length * 0.31;
  const wRear = length * 0.31;
  const archR = 0.40;

  const shape = new THREE.Shape();
  shape.moveTo(-hl + 0.12, 0.32);
  // Front wheel arch cutout
  shape.lineTo(wFront - archR, 0.30);
  shape.absarc(wFront, 0.34, archR, Math.PI, 0, true);
  // Rocker sill between wheels
  shape.lineTo(wRear - archR, 0.30);
  // Rear wheel arch cutout
  shape.absarc(wRear, 0.34, archR, Math.PI, 0, true);
  shape.lineTo(hl - 0.08, 0.32);

  if (isVan) {
    // Ambulance box-van sculpted profile
    shape.lineTo(hl, 0.50);
    shape.lineTo(hl - 0.04, 1.98);
    shape.quadraticCurveTo(hl - 0.12, 2.08, hl - 0.28, 2.08);
    shape.lineTo(-hl + 1.12, 2.06);
    shape.lineTo(-hl + 0.56, 1.24);
    shape.quadraticCurveTo(-hl + 0.12, 1.12, -hl, 0.88);
    shape.lineTo(-hl, 0.44);
  } else if (isSuv) {
    shape.lineTo(hl, 0.54);
    shape.lineTo(hl - 0.08, 1.58);
    shape.quadraticCurveTo(hl - 0.22, 1.72, hl - 0.44, 1.72);
    shape.lineTo(-hl + 1.48, 1.70);
    shape.lineTo(-hl + 0.96, 1.06);
    shape.quadraticCurveTo(-hl + 0.34, 1.00, -hl, 0.80);
    shape.lineTo(-hl, 0.44);
  } else if (isHatch) {
    shape.lineTo(hl, 0.52);
    shape.lineTo(hl - 0.16, 1.40);
    shape.quadraticCurveTo(hl - 0.36, 1.50, hl - 0.62, 1.50);
    shape.lineTo(-hl + 1.28, 1.48);
    shape.lineTo(-hl + 0.78, 0.94);
    shape.quadraticCurveTo(-hl + 0.26, 0.88, -hl, 0.68);
    shape.lineTo(-hl, 0.42);
  } else {
    // Aerodynamic Sedan / Police Patrol Car
    shape.lineTo(hl, 0.50);
    shape.lineTo(hl - 0.06, 0.94);
    shape.quadraticCurveTo(hl - 0.32, 1.00, hl - 0.62, 1.02);
    shape.lineTo(hl - 1.12, 1.46);
    shape.lineTo(-hl + 1.50, 1.46);
    shape.lineTo(-hl + 0.94, 0.96);
    shape.quadraticCurveTo(-hl + 0.32, 0.90, -hl, 0.68);
    shape.lineTo(-hl, 0.42);
  }
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  // Align profile X -> world Z so front (-X) points to -Z after rotation
  bodyGeo.translate(0, 0, -(width - 0.16) / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();

  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Tapered Recessed Glass Greenhouse + A/B/C Pillars
  const cabinZ = isVan ? -1.12 : isSuv ? 0.18 : 0.08;
  const cabinLen = isVan ? 1.15 : isSuv ? 2.25 : 1.88;
  const cabinY = isVan ? 1.56 : isSuv ? 1.36 : 1.20;
  const cabinH = isVan ? 0.56 : isSuv ? 0.46 : 0.38;

  const sideGlass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.08, cabinH, cabinLen),
    glassMat
  );
  sideGlass.position.set(0, cabinY, cabinZ);
  root.add(sideGlass);

  // Angled Front Windshield Plane
  const wind = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.24, isVan ? 0.72 : 0.68), glassMat);
  wind.position.set(0, cabinY + 0.02, isVan ? -hl + 0.85 : -hl + 1.24);
  wind.rotation.x = isVan ? -0.58 : -0.82;
  wind.rotation.y = Math.PI;
  root.add(wind);

  // Recessed Front Grille + Chrome Surround
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.54, 0.22, 0.08), trimMat);
  grille.position.set(0, 0.60, -hl - 0.01);
  root.add(grille);
  const grilleTrim = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 0.04, 0.09), chromeMat);
  grilleTrim.position.set(0, 0.71, -hl - 0.01);
  root.add(grilleTrim);

  // Sculpted Front & Rear Bumpers + License Plates
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.20, 0.18), trimMat);
  frontBumper.position.set(0, 0.42, -hl - 0.02);
  root.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.20, 0.18), trimMat);
  rearBumper.position.set(0, 0.42, hl + 0.02);
  root.add(rearBumper);

  const plateMat = new THREE.MeshStandardMaterial({ color: 0xeae8de, roughness: 0.5 });
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.03), plateMat);
  rearPlate.position.set(0, 0.56, hl + 0.03);
  root.add(rearPlate);

  // Side Mirrors
  for (const sx of [-width / 2 - 0.07, width / 2 + 0.07]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.11), paintMat);
    mirror.position.set(sx, isVan ? 1.22 : 1.02, -hl + 1.18);
    root.add(mirror);
  }

  // Glowing Headlights + Red Tail-Light Bar + Lightweight Additive Glow Sprites
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dd,
    emissive: 0xffe4a8,
    emissiveIntensity: 2.0,
  });
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xbb1414,
    emissive: 0xdd1818,
    emissiveIntensity: 1.25,
  });

  for (const sx of [-width * 0.36, width * 0.36]) {
    const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), hlMat);
    hlMesh.position.set(sx, 0.68, -hl - 0.01);
    root.add(hlMesh);

    const hlGlow = createGlowSprite(textures, 0xffe0a0, 0.72, 0.52);
    hlGlow.position.set(sx, 0.68, -hl - 0.12);
    root.add(hlGlow);

    const tlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.06), tlMat);
    tlMesh.position.set(sx, 0.74, hl + 0.01);
    root.add(tlMesh);
  }

  // Police Patrol Car Livery & Lightbar
  let lightBarRed = null;
  let lightBarBlue = null;
  if (variant === 'police') {
    const whiteDoors = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.02, 0.54, 1.72),
      new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.28, metalness: 0.45 })
    );
    whiteDoors.position.set(0, 0.70, 0.05);
    root.add(whiteDoors);

    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.05, 0.24), trimMat);
    barBase.position.set(0, 1.50, 0.06);
    root.add(barBase);

    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.20),
      new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 2.4 })
    );
    lightBarRed.position.set(-0.26, 1.57, 0.06);
    root.add(lightBarRed);

    lightBarBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.20),
      new THREE.MeshStandardMaterial({ color: 0x2266ff, emissive: 0x2266ff, emissiveIntensity: 2.4 })
    );
    lightBarBlue.position.set(0.26, 1.57, 0.06);
    root.add(lightBarBlue);
  }

  // City Ambulance Stripe & Red Cross
  if (variant === 'ambulance') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc81c1c, roughness: 0.36 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.16, length - 0.14), redMat);
    stripe.position.set(0, 0.92, 0);
    root.add(stripe);
    for (const side of [-1, 1]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.48), redMat);
      hBar.position.set(side * (width / 2 + 0.01), 1.48, 0.65);
      root.add(hBar);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.14), redMat);
      vBar.position.set(side * (width / 2 + 0.01), 1.48, 0.65);
      root.add(vBar);
    }
    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.12, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xff2828, emissive: 0xff2828, emissiveIntensity: 2.2 })
    );
    lightBarRed.position.set(0, 2.13, -1.02);
    root.add(lightBarRed);
  }

  // 4 Recessed Rotating Wheels
  const wheels = [];
  const wheelX = width * 0.46;
  for (const wz of [wFront, wRear]) {
    for (const wx of [-wheelX, wheelX]) {
      const w = createWheel(0.34, 0.22);
      w.position.set(wx, 0.34, wz);
      root.add(w);
      wheels.push(w);
    }
  }

  return {
    root,
    wheels,
    width,
    length,
    lightBarRed,
    lightBarBlue,
    tailMat: tlMat,
  };
}

/**
 * V2 Human-Like Sculpted Character:
 * - High-detail procedural matte-skin face texture (irises, eyelids, eyebrows, nose, lips)
 * - Strictly matte skin (roughness 0.80, metalness 0.0, ZERO plastic sheen)
 * - Distinct 3D hairstyles (cropped, parted, wavy, cap)
 * - High-detail clothing fabric textures (collars, buttons, zippers, denim weave, apron)
 */
export function createHumanModel(textures, options = {}) {
  const skinIdx = options.skinIdx ?? Math.floor(Math.random() * 5);
  const clothIdx = options.clothIdx ?? Math.floor(Math.random() * 5);
  const hairStyle = options.hairStyle ?? Math.floor(Math.random() * 4);
  const hairColors = [0x1a1512, 0x2c1f16, 0x453122, 0x5c5c60];
  const hairColor = options.hairColor ?? hairColors[Math.floor(Math.random() * hairColors.length)];
  const skinTonesHex = [0xd09a76, 0xb87e58, 0x9c6644, 0xdeae8c, 0x845236];
  const hasApron = !!options.hasApron;
  const scale = options.scale ?? (0.95 + Math.random() * 0.09);

  // Strictly matte skin & fabric materials
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.faces[skinIdx % textures.faces.length],
    roughness: 0.80,
    metalness: 0.0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTonesHex[skinIdx % skinTonesHex.length],
    roughness: 0.80,
    metalness: 0.0,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    map: textures.clothes[clothIdx % textures.clothes.length],
    color: options.shirtColor ?? 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });
  const pantMat = new THREE.MeshStandardMaterial({
    map: textures.clothDenim,
    roughness: 0.90,
    metalness: 0.0,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1d1b1a, roughness: 0.86, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.88, metalness: 0.0 });

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  root.add(createContactShadow(textures, 0.76, 0.76));

  // Pelvis pivot
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.09, 6, 12), pantMat);
  hipMesh.rotation.z = Math.PI / 2;
  hipMesh.scale.set(0.85, 1, 0.82);
  pelvis.add(hipMesh);

  // Contoured broad/slender torso via LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.13, 0.0),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.195, 0.37),
    new THREE.Vector2(0.175, 0.49),
    new THREE.Vector2(0.082, 0.54),
  ];
  const torso = new THREE.Group();
  torso.position.y = 0.04;
  pelvis.add(torso);

  const torsoGeo = new THREE.LatheGeometry(torsoPts, 14);
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.scale.set(1.14, 1.0, 0.72);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  if (hasApron) {
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.178, 0.188, 0.58, 12, 1, true, -0.95, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xebe3d5, roughness: 0.92, side: THREE.DoubleSide })
    );
    apron.position.set(0, 0.16, 0.04);
    torso.add(apron);
  }

  // Neck & Sculpted Oval Head with Painted High-Detail Face Texture
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 10), skinMat);
  neck.position.y = 0.55;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.68;
  torso.add(head);

  // Rotate SphereGeometry -PI/2 around Y so UV center (u=0.5) faces directly +Z!
  const craniumGeo = new THREE.SphereGeometry(0.118, 16, 14);
  craniumGeo.rotateY(-Math.PI / 2);
  const cranium = new THREE.Mesh(craniumGeo, faceMat);
  cranium.scale.set(0.90, 1.08, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  // Distinct 3D Hair Meshes (cropped, parted, wavy, cap)
  if (hairStyle === 3) {
    // Delivery / Baseball Cap
    const capMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.85 });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.123, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
    crown.position.set(0, 0.022, 0);
    head.add(crown);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.016, 0.11), capMat);
    brim.position.set(0, 0.03, 0.11);
    brim.rotation.x = 0.12;
    head.add(brim);
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.124, 14, 10, 0, Math.PI * 2, 0, hairStyle === 2 ? Math.PI * 0.68 : Math.PI * 0.55),
      hairMat
    );
    hairCap.scale.set(0.94, 1.08, 1.03);
    hairCap.position.set(0, 0.018, -0.014);
    head.add(hairCap);
    if (hairStyle === 1) {
      // Side-parted quiff volume
      const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.08, 4, 8), hairMat);
      quiff.rotation.z = Math.PI / 2;
      quiff.position.set(0.01, 0.11, 0.045);
      head.add(quiff);
    }
  }

  // Arms
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.22, 0.45, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.20, 6, 10), shirtMat);
    upper.position.y = -0.12;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.19, 6, 10), skinMat);
    fore.position.y = -0.11;
    elbow.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
    hand.position.y = -0.23;
    elbow.add(hand);
    return { shoulder, elbow };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.10, -0.02, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.30, 6, 10), pantMat);
    thigh.position.y = -0.20;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.31, 6, 10), pantMat);
    shin.position.y = -0.20;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.11, 5, 8), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.41, 0.045);
    knee.add(shoe);

    return { hip, knee };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    pelvis,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    animPhase: Math.random() * Math.PI * 2,
    ragdoll: null,
  };
}

/**
 * V2 Ground-Clamped Ragdoll Collapse:
 * Tips the NPC cleanly backward/sideways along bullet direction, clamps horizontal knockback
 * outside walls, and strictly clamps pelvis & limbs ON TOP of groundY + bodyThickness (ZERO floor sinking!).
 */
export function triggerHumanRagdoll(human, impulseDir, power = 5.4, groundY = 0.16) {
  if (human.ragdoll) return;
  const len = Math.hypot(impulseDir.x, impulseDir.z) || 1;
  const dx = impulseDir.x / len;
  const dz = impulseDir.z / len;

  // Face away from bullet so backward collapse aligns cleanly with bullet impulse
  human.root.rotation.y = Math.atan2(-dx, -dz);
  human.ragdoll = {
    vx: dx * power,
    vz: dz * power,
    groundY,
    bodyThickness: 0.21, // Strict floor clearance height above groundY
    fallAngle: 0,
    sideSign: Math.random() > 0.5 ? 1 : -1,
    settled: false,
    timer: 0,
  };
}

export function animateHuman(human, dt, state = 'idle', colliders = null) {
  if (human.ragdoll) {
    const rd = human.ragdoll;
    rd.timer += dt;
    if (!rd.settled) {
      human.root.position.x += rd.vx * dt;
      human.root.position.z += rd.vz * dt;
      // Keep fallen body strictly outside walls & counters
      if (colliders) {
        clampPointOutsideColliders(human.root.position, 0.58, colliders);
      }
      const drag = Math.exp(-4.2 * dt);
      rd.vx *= drag;
      rd.vz *= drag;

      // Tip cleanly backward to ~84 degrees, NEVER dipping pelvis below groundY + bodyThickness
      const maxFall = Math.PI * 0.465;
      rd.fallAngle = Math.min(maxFall, rd.fallAngle + (3.6 + rd.timer * 2.8) * dt);
      const t = rd.fallAngle / maxFall;

      human.root.position.y = rd.groundY;
      human.pelvis.position.y = Math.max(rd.bodyThickness, THREE.MathUtils.lerp(0.92, rd.bodyThickness, t));
      human.pelvis.rotation.x = -rd.fallAngle;
      human.pelvis.rotation.z = Math.sin(rd.fallAngle) * 0.16 * rd.sideSign;

      // Keep knees slightly bent upward (positive X keeps calves above floor, never sinking under!)
      human.leftLeg.hip.rotation.x = 0.18 * t;
      human.leftLeg.knee.rotation.x = -0.32 * t;
      human.rightLeg.hip.rotation.x = 0.08 * t;
      human.rightLeg.knee.rotation.x = -0.18 * t;

      // Splay arms resting naturally on sidewalk surface
      human.leftArm.shoulder.rotation.z = -0.78 * t;
      human.leftArm.shoulder.rotation.x = -0.18 * t;
      human.rightArm.shoulder.rotation.z = 0.85 * t;
      human.rightArm.shoulder.rotation.x = -0.12 * t;
      human.head.rotation.x = 0.18 * t;

      if (t >= 0.995 && rd.vx * rd.vx + rd.vz * rd.vz < 0.04) {
        rd.settled = true;
      }
    }
    return;
  }

  human.animPhase += dt * (state === 'flee' ? 11.5 : state === 'walk' ? 6.2 : 2.1);
  const p = human.animPhase;

  if (state === 'walk' || state === 'flee') {
    const stride = state === 'flee' ? 0.80 : 0.48;
    const armSwing = state === 'flee' ? 0.92 : 0.45;
    human.leftLeg.hip.rotation.x = Math.sin(p) * stride;
    human.rightLeg.hip.rotation.x = -Math.sin(p) * stride;
    human.leftLeg.knee.rotation.x = Math.max(0, -Math.cos(p)) * (stride * 0.85);
    human.rightLeg.knee.rotation.x = Math.max(0, Math.cos(p)) * (stride * 0.85);

    human.leftArm.shoulder.rotation.x = -Math.sin(p) * armSwing;
    human.rightArm.shoulder.rotation.x = Math.sin(p) * armSwing;
    human.leftArm.elbow.rotation.x = state === 'flee' ? -1.15 : -0.35;
    human.rightArm.elbow.rotation.x = state === 'flee' ? -1.15 : -0.35;
    human.leftArm.shoulder.rotation.z = 0.06;
    human.rightArm.shoulder.rotation.z = -0.06;
    human.torso.rotation.x = state === 'flee' ? 0.16 : 0.04;
    human.torso.rotation.y = Math.sin(p) * 0.07; // Subtle natural torso twist
    human.pelvis.position.y = 0.92 + Math.abs(Math.sin(p)) * 0.032;
  } else if (state === 'dodge') {
    human.leftArm.shoulder.rotation.x = -1.2;
    human.rightArm.shoulder.rotation.x = -1.2;
    human.leftArm.shoulder.rotation.z = -0.45;
    human.rightArm.shoulder.rotation.z = 0.45;
    human.torso.rotation.x = -0.18;
    human.pelvis.position.y = 0.88;
  } else if (state === 'talk') {
    human.leftArm.shoulder.rotation.x = -0.45 + Math.sin(p * 1.4) * 0.25;
    human.rightArm.shoulder.rotation.x = -0.55 + Math.cos(p * 1.6) * 0.28;
    human.leftArm.elbow.rotation.x = -0.8;
    human.rightArm.elbow.rotation.x = -0.85;
    human.head.rotation.y = Math.sin(p * 0.8) * 0.16;
    human.head.rotation.x = Math.sin(p * 1.3) * 0.08;
    human.pelvis.position.y = 0.92;
  } else {
    human.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(human.leftLeg.hip.rotation.x, 0, dt * 6);
    human.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(human.rightLeg.hip.rotation.x, 0, dt * 6);
    human.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(human.leftLeg.knee.rotation.x, 0, dt * 6);
    human.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(human.rightLeg.knee.rotation.x, 0, dt * 6);
    human.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(human.leftArm.shoulder.rotation.x, 0, dt * 6);
    human.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(human.rightArm.shoulder.rotation.x, 0, dt * 6);
    human.leftArm.shoulder.rotation.z = 0.06;
    human.rightArm.shoulder.rotation.z = -0.06;
    human.torso.rotation.x = Math.sin(p) * 0.018;
    human.torso.rotation.y = 0;
    human.pelvis.position.y = 0.92 + Math.sin(p) * 0.008;
  }
}

export function createFirstPersonPizzaHands(textures) {
  const group = new THREE.Group();
  const pizza = createPizzaBoxModel(textures);
  pizza.position.set(0, -0.26, -0.56);
  pizza.rotation.x = 0.14;
  group.add(pizza);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28a66, roughness: 0.82 });
  const sleeveMat = new THREE.MeshStandardMaterial({
    map: textures.clothDelivery,
    roughness: 0.86,
  });

  for (const side of [-1, 1]) {
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 6, 10), sleeveMat);
    forearm.rotation.x = Math.PI / 2 - 0.25;
    forearm.rotation.z = side * 0.22;
    forearm.position.set(side * 0.24, -0.34, -0.36);
    group.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.scale.set(0.9, 0.7, 1.15);
    hand.position.set(side * 0.21, -0.27, -0.54);
    group.add(hand);
  }
  group.visible = false;
  return group;
}

export function createPistolViewmodel() {
  const group = new THREE.Group();
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.36, metalness: 0.82, envMapIntensity: 1.3 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.86, metalness: 0.12 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28a66, roughness: 0.82 });

  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, 0.24), gunMat);
  slide.position.set(0, 0.02, -0.04);
  group.add(slide);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.024, -0.17);
  group.add(barrel);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.056), gripMat);
  grip.position.set(0, -0.055, 0.04);
  grip.rotation.x = 0.26;
  group.add(grip);

  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  hand.position.set(0, -0.055, 0.05);
  group.add(hand);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.92 })
  );
  muzzleFlash.scale.set(0.8, 0.8, 1.9);
  muzzleFlash.position.set(0, 0.025, -0.22);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  // Single pooled dynamic PointLight for pistol muzzle flash (intensity = 0 when idle!)
  const muzzleLight = new THREE.PointLight(0xffb85c, 0, 12);
  muzzleLight.position.set(0, 0.04, -0.28);
  group.add(muzzleLight);

  group.position.set(0.24, -0.22, -0.44);
  group.visible = false;
  return { group, muzzleFlash, muzzleLight };
}

// Supernatural Tall Nightmare Stalker (ZERO PointLights — uses emissive eyes + additive crimson glow sprite)
export function createStalkerModel(textures) {
  const root = new THREE.Group();
  const voidMat = new THREE.MeshStandardMaterial({
    color: 0x09080c,
    roughness: 0.92,
    metalness: 0.10,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe0e0 });

  const body = new THREE.Group();
  body.position.y = 1.65;
  root.add(body);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.82, 6, 12), voidMat);
  torso.scale.set(1.1, 1.0, 0.65);
  torso.position.y = 0.35;
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.95, 0.06);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 6, 12), voidMat);
  skull.scale.set(0.85, 1.18, 0.92);
  head.add(skull);

  for (const sx of [-0.045, 0.045]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    eye.scale.set(1.3, 0.55, 0.6);
    eye.position.set(sx, 0.02, 0.095);
    head.add(eye);
  }

  // Lightweight additive crimson aura sprite (ZERO PointLight overhead)
  const auraSprite = createGlowSprite(textures, 0xff2233, 1.25, 0.72);
  auraSprite.position.set(0, 0.04, 0.14);
  head.add(auraSprite);

  function makeLimb(len, rad) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 5, 8), voidMat);
    m.position.y = -len / 2;
    g.add(m);
    return g;
  }

  const leftArm = makeLimb(1.38, 0.042);
  leftArm.position.set(-0.24, 0.72, 0);
  body.add(leftArm);

  const rightArm = makeLimb(1.38, 0.042);
  rightArm.position.set(0.24, 0.72, 0);
  body.add(rightArm);

  const leftLeg = makeLimb(1.52, 0.052);
  leftLeg.position.set(-0.13, -0.05, 0);
  body.add(leftLeg);

  const rightLeg = makeLimb(1.52, 0.052);
  rightLeg.position.set(0.13, -0.05, 0);
  body.add(rightLeg);

  const count = 42;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 1.4;
    positions[i * 3 + 1] = Math.random() * 2.9;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      color: 0x1a0b12,
      size: 0.28,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  root.add(particles);

  root.visible = false;
  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, particles };
}
