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
    roughness: 0.20,
    metalness: 0.78,
    envMapIntensity: 1.5,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e23,
    roughness: 0.80,
    metalness: 0.10,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce2ea,
    roughness: 0.16,
    metalness: 0.92,
    envMapIntensity: 1.55,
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

  // Sleek curved front apron (lowered cleanly below handlebar dashboard so zero speedometer clipping!)
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.24, 0);
  apronShape.lineTo(0.24, 0);
  apronShape.quadraticCurveTo(0.28, 0.36, 0.18, 0.64);
  apronShape.quadraticCurveTo(0, 0.68, -0.18, 0.64);
  apronShape.quadraticCurveTo(-0.28, 0.36, -0.24, 0);
  const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  apronGeo.center();
  apronGeo.computeVertexNormals();
  const apron = new THREE.Mesh(apronGeo, paintMat);
  apron.position.set(0, 0.61, -0.49);
  apron.rotation.x = 0.24;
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

  // Tail / Brake light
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

  // Sculpted Handlebar Cowling positioned cleanly FORWARD of the digital speedometer
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.15, 0.17), paintMat);
  cowl.position.set(0, 0.12, -0.055);
  steerGroup.add(cowl);

  // Recessed Matte-Black Instrument Binnacle Hood
  const dashHousing = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.155, 0.055), darkTrimMat);
  dashHousing.position.set(0, 0.178, 0.064);
  dashHousing.rotation.x = -0.38;
  steerGroup.add(dashHousing);

  // V3 Unobstructed High-DPI Backlit Digital Speedometer (proud in front of binnacle, zero clipping!)
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.275, 0.138),
    new THREE.MeshBasicMaterial({ map: textures.speedo.texture })
  );
  dashScreen.position.set(0, 0.186, 0.102);
  dashScreen.rotation.x = -0.38;
  steerGroup.add(dashScreen);

  // Emissive Headlight + Additive Glow Sprite + Subtle Ground Beam Cone
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffdf9e,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.04, 14), headMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.11, -0.145);
  steerGroup.add(headlight);

  const headGlow = createGlowSprite(textures, 0xffdf9e, 0.95, 0.65);
  headGlow.position.set(0, 0.11, -0.20);
  steerGroup.add(headGlow);

  // Handlebars, grips, brake levers & reflective side mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 8), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.12, 0.01);
  steerGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), darkTrimMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.35, 0.12, 0.01);
    steerGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.018), chromeMat);
    lever.position.set(side * 0.31, 0.10, -0.05);
    steerGroup.add(lever);

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 6), chromeMat);
    stalk.position.set(side * 0.26, 0.24, 0.0);
    stalk.rotation.z = -side * 0.34;
    steerGroup.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.082, 0.026), darkTrimMat);
    mirrorHousing.position.set(side * 0.33, 0.32, 0.01);
    steerGroup.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.112, 0.066),
      new THREE.MeshStandardMaterial({ color: 0xc2d0de, roughness: 0.06, metalness: 0.96, envMapIntensity: 1.5 })
    );
    mirrorGlass.position.set(side * 0.33, 0.32, 0.025);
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
    dashScreen,
  };
}

/**
 * V3 Next-Level Sculpted Multi-Part Automotive Models:
 * - 7 realistic variants: sedan, suv, hatchback, van, taxi, police, ambulance
 * - chassisGroup for realistic body roll in turns
 * - frontWheelPivots for actual steering wheel rotation
 * - blinking amber turn-signal indicators (leftBlinkMat / rightBlinkMat)
 * - semi-transparent tinted cabin revealing interior dashboard, seats & driver silhouette
 * - multi-slat grille, door handles, exhaust pipe, headlight beams
 */
export function createCarModel(textures, variant = 'sedan', customColor = null) {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const palette = [0x1c3a5c, 0x8a1c24, 0x264b39, 0x4b535e, 0x1b2029, 0xa87534, 0xc2cad4, 0x5c2b4e, 0x2a5c6e];
  let bodyColor = customColor ?? palette[Math.floor(Math.random() * palette.length)];
  if (variant === 'police') bodyColor = 0x161c26;
  if (variant === 'ambulance') bodyColor = 0xf0f4f8;
  if (variant === 'taxi') bodyColor = 0xe5ad1a;
  if (variant === 'van') bodyColor = customColor ?? 0xd8dde4;

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: variant === 'ambulance' || variant === 'van' ? 0.30 : 0.21,
    metalness: variant === 'ambulance' || variant === 'van' ? 0.42 : 0.80,
    envMapIntensity: 1.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x101822,
    roughness: 0.06,
    metalness: 0.18,
    transparent: true,
    opacity: 0.68,
    envMapIntensity: 1.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x191b20,
    roughness: 0.84,
    metalness: 0.12,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.18,
    metalness: 0.90,
    envMapIntensity: 1.5,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x22252b,
    roughness: 0.90,
  });

  const isVan = variant === 'ambulance' || variant === 'van';
  const isSuv = variant === 'suv';
  const isHatch = variant === 'hatchback';
  const length = isVan ? 4.85 : isSuv ? 4.50 : isHatch ? 3.88 : 4.40;
  const width = isVan ? 2.02 : isSuv ? 1.94 : 1.86;
  const hl = length / 2;

  root.add(createContactShadow(textures, width * 1.24, length * 1.12));

  const wFront = -length * 0.31;
  const wRear = length * 0.31;
  const archR = 0.41;

  const shape = new THREE.Shape();
  shape.moveTo(-hl + 0.12, 0.30);
  shape.lineTo(wFront - archR, 0.29);
  shape.absarc(wFront, 0.34, archR, Math.PI, 0, true);
  shape.lineTo(wRear - archR, 0.29);
  shape.absarc(wRear, 0.34, archR, Math.PI, 0, true);
  shape.lineTo(hl - 0.08, 0.30);

  if (isVan) {
    shape.lineTo(hl, 0.50);
    shape.lineTo(hl - 0.04, 1.98);
    shape.quadraticCurveTo(hl - 0.14, 2.10, hl - 0.32, 2.10);
    shape.lineTo(-hl + 1.16, 2.08);
    shape.lineTo(-hl + 0.56, 1.26);
    shape.quadraticCurveTo(-hl + 0.12, 1.14, -hl, 0.86);
    shape.lineTo(-hl, 0.42);
  } else if (isSuv) {
    shape.lineTo(hl, 0.54);
    shape.lineTo(hl - 0.09, 1.58);
    shape.quadraticCurveTo(hl - 0.24, 1.74, hl - 0.48, 1.74);
    shape.lineTo(-hl + 1.52, 1.72);
    shape.lineTo(-hl + 0.96, 1.06);
    shape.quadraticCurveTo(-hl + 0.34, 1.00, -hl, 0.78);
    shape.lineTo(-hl, 0.42);
  } else if (isHatch) {
    shape.lineTo(hl, 0.50);
    shape.lineTo(hl - 0.18, 1.40);
    shape.quadraticCurveTo(hl - 0.38, 1.52, hl - 0.64, 1.52);
    shape.lineTo(-hl + 1.28, 1.50);
    shape.lineTo(-hl + 0.78, 0.94);
    shape.quadraticCurveTo(-hl + 0.26, 0.88, -hl, 0.66);
    shape.lineTo(-hl, 0.40);
  } else {
    shape.lineTo(hl, 0.50);
    shape.lineTo(hl - 0.07, 0.95);
    shape.quadraticCurveTo(hl - 0.34, 1.02, hl - 0.64, 1.04);
    shape.lineTo(hl - 1.14, 1.48);
    shape.lineTo(-hl + 1.50, 1.48);
    shape.lineTo(-hl + 0.94, 0.96);
    shape.quadraticCurveTo(-hl + 0.32, 0.90, -hl, 0.66);
    shape.lineTo(-hl, 0.40);
  }
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.18,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.055,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -(width - 0.18) / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();

  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassisGroup.add(bodyMesh);

  // Interior Cabin + Dashboard + Driver Silhouette visible through semi-transparent glass
  const cabinZ = isVan ? -1.10 : isSuv ? 0.16 : 0.06;
  const cabinLen = isVan ? 1.16 : isSuv ? 2.26 : 1.90;
  const cabinY = isVan ? 1.56 : isSuv ? 1.36 : 1.21;
  const cabinH = isVan ? 0.56 : isSuv ? 0.46 : 0.38;

  const dash = new THREE.Mesh(new THREE.BoxGeometry(width - 0.32, 0.22, 0.36), interiorMat);
  dash.position.set(0, cabinY - 0.12, cabinZ - cabinLen * 0.38);
  chassisGroup.add(dash);

  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), interiorMat);
  driverHead.position.set(-width * 0.22, cabinY + 0.04, cabinZ - 0.10);
  chassisGroup.add(driverHead);
  const driverTorso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.22), interiorMat);
  driverTorso.position.set(-width * 0.22, cabinY - 0.18, cabinZ - 0.06);
  chassisGroup.add(driverTorso);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, cabinH, cabinLen), glassMat);
  sideGlass.position.set(0, cabinY, cabinZ);
  chassisGroup.add(sideGlass);

  const wind = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.22, isVan ? 0.72 : 0.68), glassMat);
  wind.position.set(0, cabinY + 0.02, isVan ? -hl + 0.85 : -hl + 1.24);
  wind.rotation.x = isVan ? -0.58 : -0.82;
  wind.rotation.y = Math.PI;
  chassisGroup.add(wind);

  // Multi-Slat Recessed Front Grille + Chrome Surround
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.23, 0.08), trimMat);
  grille.position.set(0, 0.60, -hl - 0.01);
  chassisGroup.add(grille);
  for (const gy of [0.54, 0.60, 0.66]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.022, 0.095), chromeMat);
    slat.position.set(0, gy, -hl - 0.015);
    chassisGroup.add(slat);
  }

  // Rounded Front & Rear Bumpers + Exhaust Pipe + License Plates
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.20, 0.18), trimMat);
  frontBumper.position.set(0, 0.41, -hl - 0.02);
  chassisGroup.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.20, 0.18), trimMat);
  rearBumper.position.set(0, 0.41, hl + 0.02);
  chassisGroup.add(rearBumper);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(width * 0.28, 0.30, hl + 0.06);
  chassisGroup.add(exhaust);

  const plateMat = new THREE.MeshStandardMaterial({ color: 0xeeeade, roughness: 0.5 });
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.03), plateMat);
  rearPlate.position.set(0, 0.56, hl + 0.035);
  chassisGroup.add(rearPlate);

  // Side Mirrors + Door Handles
  for (const side of [-1, 1]) {
    const sx = side * (width / 2 + 0.07);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.11), paintMat);
    mirror.position.set(sx, isVan ? 1.22 : 1.02, -hl + 1.18);
    chassisGroup.add(mirror);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.14), chromeMat);
    handle.position.set(side * (width / 2 + 0.005), 0.88, -0.10);
    chassisGroup.add(handle);
  }

  // Headlights, Taillights, Additive Headlight Beams & Blinking Amber Turn Signals
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfff6dd, emissive: 0xffe4a8, emissiveIntensity: 2.1 });
  const tlMat = new THREE.MeshStandardMaterial({ color: 0xbb1414, emissive: 0xdd1818, emissiveIntensity: 1.25 });
  const leftBlinkMat = new THREE.MeshStandardMaterial({ color: 0xcc7710, emissive: 0xff9900, emissiveIntensity: 0.05 });
  const rightBlinkMat = new THREE.MeshStandardMaterial({ color: 0xcc7710, emissive: 0xff9900, emissiveIntensity: 0.05 });

  for (const side of [-1, 1]) {
    const sx = side * width * 0.36;
    const hlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), hlMat);
    hlMesh.position.set(sx, 0.68, -hl - 0.015);
    chassisGroup.add(hlMesh);

    const hlGlow = createGlowSprite(textures, 0xffe0a0, 0.82, 0.56);
    hlGlow.position.set(sx, 0.68, -hl - 0.14);
    chassisGroup.add(hlGlow);

    const tlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.06), tlMat);
    tlMesh.position.set(sx, 0.74, hl + 0.015);
    chassisGroup.add(tlMesh);

    // Front & rear amber turn indicators
    const bMat = side < 0 ? leftBlinkMat : rightBlinkMat;
    const fBlink = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.07), bMat);
    fBlink.position.set(side * (width * 0.46), 0.68, -hl - 0.01);
    chassisGroup.add(fBlink);

    const rBlink = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.07), bMat);
    rBlink.position.set(side * (width * 0.46), 0.74, hl + 0.01);
    chassisGroup.add(rBlink);
  }

  // Subtle Ground Headlight Projection Pool
  const beamPool = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.4, 4.2),
    new THREE.MeshBasicMaterial({
      map: textures.glowSprite,
      color: 0xffdf99,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beamPool.rotation.x = -Math.PI / 2;
  beamPool.position.set(0, 0.04, -hl - 2.2);
  chassisGroup.add(beamPool);

  // Taxi Roof Sign
  if (variant === 'taxi') {
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.16, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb822, emissiveIntensity: 1.4 })
    );
    taxiSign.position.set(0, 1.56, 0.04);
    chassisGroup.add(taxiSign);
  }

  // Police Patrol Car Livery & Flashing Lightbar
  let lightBarRed = null;
  let lightBarBlue = null;
  if (variant === 'police') {
    const whiteDoors = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.02, 0.54, 1.72),
      new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.28, metalness: 0.45 })
    );
    whiteDoors.position.set(0, 0.70, 0.05);
    chassisGroup.add(whiteDoors);

    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.05, 0.24), trimMat);
    barBase.position.set(0, 1.52, 0.06);
    chassisGroup.add(barBase);

    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.20),
      new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 2.5 })
    );
    lightBarRed.position.set(-0.26, 1.59, 0.06);
    chassisGroup.add(lightBarRed);

    lightBarBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.20),
      new THREE.MeshStandardMaterial({ color: 0x2266ff, emissive: 0x2266ff, emissiveIntensity: 2.5 })
    );
    lightBarBlue.position.set(0.26, 1.59, 0.06);
    chassisGroup.add(lightBarBlue);
  }

  // City Ambulance Stripe & Red Cross
  if (variant === 'ambulance') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc81c1c, roughness: 0.36 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.16, length - 0.14), redMat);
    stripe.position.set(0, 0.92, 0);
    chassisGroup.add(stripe);
    for (const side of [-1, 1]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.48), redMat);
      hBar.position.set(side * (width / 2 + 0.01), 1.48, 0.65);
      chassisGroup.add(hBar);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.14), redMat);
      vBar.position.set(side * (width / 2 + 0.01), 1.48, 0.65);
      chassisGroup.add(vBar);
    }
    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.12, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xff2828, emissive: 0xff2828, emissiveIntensity: 2.3 })
    );
    lightBarRed.position.set(0, 2.15, -1.02);
    chassisGroup.add(lightBarRed);
  }

  // 4 Recessed Rotating Alloy Wheels (Front wheels inside steering pivots!)
  const wheels = [];
  const frontWheelPivots = [];
  const wheelX = width * 0.46;
  for (const wx of [-wheelX, wheelX]) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.34, wFront);
    const fw = createWheel(0.34, 0.22);
    pivot.add(fw);
    root.add(pivot);
    frontWheelPivots.push(pivot);
    wheels.push(fw);

    const rw = createWheel(0.34, 0.22);
    rw.position.set(wx, 0.34, wRear);
    root.add(rw);
    wheels.push(rw);
  }

  return {
    root,
    chassisGroup,
    wheels,
    frontWheelPivots,
    width,
    length,
    lightBarRed,
    lightBarBlue,
    tailMat: tlMat,
    leftBlinkMat,
    rightBlinkMat,
  };
}

/**
 * V3 Human-Like Sculpted Character:
 * - High-detail 512px matte-skin face texture, natural jaw/neck proportions
 * - Varied 3D hairstyles / caps + optional backpack or shoulder bag + layered jacket collar
 */
export function createHumanModel(textures, options = {}) {
  const skinIdx = options.skinIdx ?? Math.floor(Math.random() * 5);
  const clothIdx = options.clothIdx ?? Math.floor(Math.random() * 5);
  const hairStyle = options.hairStyle ?? Math.floor(Math.random() * 4);
  const hairColors = [0x1a1512, 0x2c1f16, 0x453122, 0x5c5c60];
  const hairColor = options.hairColor ?? hairColors[Math.floor(Math.random() * hairColors.length)];
  const skinTonesHex = [0xd8ae8e, 0xc29270, 0xa27052, 0x7c523a, 0xe4c0a6];
  const hasApron = !!options.hasApron;
  const hasBackpack = options.hasBackpack ?? (Math.random() < 0.28);
  const scale = options.scale ?? (0.94 + Math.random() * 0.11);

  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.faces[skinIdx % textures.faces.length],
    roughness: 0.82,
    metalness: 0.0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTonesHex[skinIdx % skinTonesHex.length],
    roughness: 0.82,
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

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.09, 6, 12), pantMat);
  hipMesh.rotation.z = Math.PI / 2;
  hipMesh.scale.set(0.85, 1, 0.82);
  pelvis.add(hipMesh);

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
  } else if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.86 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), packMat);
    pack.position.set(0, 0.28, -0.17);
    torso.add(pack);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 10), skinMat);
  neck.position.y = 0.55;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.68;
  torso.add(head);

  const craniumGeo = new THREE.SphereGeometry(0.118, 16, 14);
  craniumGeo.rotateY(-Math.PI / 2);
  const cranium = new THREE.Mesh(craniumGeo, faceMat);
  cranium.scale.set(0.90, 1.08, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  if (hairStyle === 3) {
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
      const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.08, 4, 8), hairMat);
      quiff.rotation.z = Math.PI / 2;
      quiff.position.set(0.01, 0.11, 0.045);
      head.add(quiff);
    }
  }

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
    walkPhase: Math.random() * Math.PI * 2,
    ragdoll: null,
  };
}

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
