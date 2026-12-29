import * as THREE from 'three';

function createContactShadow(textures, w, d) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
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
  box.receiveShadow = true;
  g.add(box);
  return g;
}

function createWheel(radius, width, rimColor = 0xb8c0c8) {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.32,
    metalness: 0.82,
  });

  // Rounded tire tread + sidewall via Torus + Cylinder core
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.78, radius * 0.24, 12, 24),
    tireMat
  );
  tire.rotation.y = Math.PI / 2;
  tire.scale.set(1, 1, width / (radius * 0.48));
  tire.castShadow = true;
  wheel.add(tire);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width * 0.72, 16),
    rimMat
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  // 5 alloy spokes
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.76, radius * 0.98, radius * 0.11),
      rimMat
    );
    spoke.rotation.x = (i * Math.PI) / 5;
    wheel.add(spoke);
  }
  return wheel;
}

export function createScooterModel(textures) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group(); // Pitches & rolls with suspension/banking
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xb22226,
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x202328,
    roughness: 0.78,
    metalness: 0.12,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6dc,
    roughness: 0.2,
    metalness: 0.92,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x241f1c,
    roughness: 0.84,
    metalness: 0.04,
  });

  // Contact shadow
  root.add(createContactShadow(textures, 1.45, 2.5));

  // Footboard deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.76), darkTrimMat);
  deck.position.set(0, 0.30, 0.04);
  deck.castShadow = true;
  bodyGroup.add(deck);

  // Contoured side body panels (extruded smooth scooter rear shell)
  const rearShape = new THREE.Shape();
  rearShape.moveTo(-0.32, 0.28);
  rearShape.lineTo(0.74, 0.32);
  rearShape.quadraticCurveTo(0.95, 0.50, 0.86, 0.74);
  rearShape.lineTo(-0.18, 0.78);
  rearShape.quadraticCurveTo(-0.36, 0.62, -0.32, 0.28);
  const rearGeo = new THREE.ExtrudeGeometry(rearShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  rearGeo.center();
  const rearBody = new THREE.Mesh(rearGeo, paintMat);
  rearBody.rotation.y = Math.PI / 2;
  rearBody.position.set(0, 0.56, 0.46);
  rearBody.castShadow = true;
  bodyGroup.add(rearBody);

  // Sculpted front apron / leg shield
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.24, 0);
  apronShape.lineTo(0.24, 0);
  apronShape.quadraticCurveTo(0.27, 0.42, 0.18, 0.72);
  apronShape.lineTo(-0.18, 0.72);
  apronShape.quadraticCurveTo(-0.27, 0.42, -0.24, 0);
  const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  apronGeo.center();
  const apron = new THREE.Mesh(apronGeo, paintMat);
  apron.position.set(0, 0.68, -0.46);
  apron.rotation.x = 0.22;
  apron.castShadow = true;
  bodyGroup.add(apron);

  // Contoured leather seat
  const seat = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, 0.52, 6, 12),
    seatMat
  );
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1.22, 1, 0.58);
  seat.position.set(0, 0.84, 0.34);
  seat.castShadow = true;
  bodyGroup.add(seat);

  // Exhaust pipe & muffler
  const muffler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.52, 12),
    darkTrimMat
  );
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
    new THREE.MeshPhysicalMaterial({
      color: 0x9e1d20,
      roughness: 0.38,
      metalness: 0.1,
      clearcoat: 0.4,
    })
  );
  deliveryBox.position.set(0, 1.04, 0.92);
  deliveryBox.castShadow = true;
  bodyGroup.add(deliveryBox);

  // Visible Pizza Box seated on top/inside rack when loaded
  const rackPizza = createPizzaBoxModel(textures);
  rackPizza.position.set(0, 1.255, 0.92);
  rackPizza.visible = false;
  bodyGroup.add(rackPizza);

  // Tail / Brake light
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xaa1111,
    emissive: 0xaa1111,
    emissiveIntensity: 0.8,
    roughness: 0.25,
  });
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.06), tailMat);
  tailLight.position.set(0, 0.72, 0.96);
  bodyGroup.add(tailLight);

  // Rear Wheel
  const rearWheel = createWheel(0.27, 0.13);
  rearWheel.position.set(0, 0.27, 0.68);
  bodyGroup.add(rearWheel);

  // Front Steering Assembly (pivots around steering column ±32°)
  const steerGroup = new THREE.Group();
  steerGroup.position.set(0, 0.96, -0.50);
  bodyGroup.add(steerGroup);

  // Telescopic front fork tubes
  for (const side of [-0.11, 0.11]) {
    const fork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.74, 10),
      chromeMat
    );
    fork.position.set(side, -0.35, -0.10);
    fork.rotation.x = 0.24;
    steerGroup.add(fork);
  }

  // Front mudguard
  const mudguard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.30, 0.30, 0.15, 14, 1, true, -0.6, 1.4),
    paintMat
  );
  mudguard.rotation.z = Math.PI / 2;
  mudguard.position.set(0, -0.67, -0.18);
  steerGroup.add(mudguard);

  // Front Wheel (child of steerGroup so it visibly turns with handlebars!)
  const frontWheel = createWheel(0.27, 0.12);
  frontWheel.position.set(0, -0.69, -0.18);
  steerGroup.add(frontWheel);

  // Handlebar cowl & live speedometer dashboard
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), paintMat);
  cowl.position.set(0, 0.12, -0.02);
  steerGroup.add(cowl);

  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.12),
    new THREE.MeshBasicMaterial({ map: textures.speedo.texture })
  );
  dashScreen.position.set(0, 0.15, 0.095);
  dashScreen.rotation.x = -0.52;
  steerGroup.add(dashScreen);

  // Headlight lens + real SpotLight beam
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe4b0,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16), headMat);
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, 0.11, -0.13);
  steerGroup.add(headlight);

  const headSpot = new THREE.SpotLight(0xffe9c2, 12, 34, Math.PI / 5.2, 0.55, 1.4);
  headSpot.position.set(0, 0.12, -0.18);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -0.9, -12);
  steerGroup.add(spotTarget);
  headSpot.target = spotTarget;
  steerGroup.add(headSpot);

  // Handlebars, rubber grips, brake levers & mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.74, 10), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.12, 0.02);
  steerGroup.add(bar);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 10), darkTrimMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(side * 0.34, 0.12, 0.02);
    steerGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.018), chromeMat);
    lever.position.set(side * 0.30, 0.10, -0.04);
    steerGroup.add(lever);

    // Mirror stalk + oval mirror
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.17, 6), chromeMat);
    stalk.position.set(side * 0.24, 0.23, 0.01);
    stalk.rotation.z = -side * 0.32;
    steerGroup.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.025), darkTrimMat);
    mirrorHousing.position.set(side * 0.30, 0.30, 0.02);
    steerGroup.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.105, 0.062),
      new THREE.MeshStandardMaterial({ color: 0xb8c8d8, roughness: 0.08, metalness: 0.95 })
    );
    mirrorGlass.position.set(side * 0.30, 0.30, 0.034);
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
    headSpot,
  };
}

export function createCarModel(textures, variant = 'sedan', customColor = null) {
  const root = new THREE.Group();
  const palette = [0x2c4257, 0x7c2d2d, 0x3b4d3e, 0x5c5b56, 0x262930, 0x8f7448, 0xadb4bc];
  let bodyColor = customColor ?? palette[Math.floor(Math.random() * palette.length)];
  if (variant === 'police') bodyColor = 0x1c222b;
  if (variant === 'ambulance') bodyColor = 0xeaeef2;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.26,
    metalness: 0.38,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x151e28,
    roughness: 0.12,
    metalness: 0.25,
    clearcoat: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.82,
    metalness: 0.15,
  });

  const isVan = variant === 'ambulance';
  const length = isVan ? 4.8 : variant === 'suv' ? 4.4 : 4.2;
  const width = isVan ? 2.0 : 1.84;

  root.add(createContactShadow(textures, width * 1.25, length * 1.15));

  // Extruded realistic car side profile
  const shape = new THREE.Shape();
  if (isVan) {
    shape.moveTo(-length / 2, 0.34);
    shape.lineTo(length / 2, 0.34);
    shape.lineTo(length / 2, 0.95);
    shape.lineTo(length / 2 - 0.55, 1.18);
    shape.lineTo(length / 2 - 1.05, 2.02);
    shape.lineTo(-length / 2 + 0.12, 2.02);
    shape.lineTo(-length / 2, 1.85);
    shape.closePath();
  } else {
    shape.moveTo(-length / 2, 0.32);
    shape.lineTo(length / 2, 0.32);
    shape.lineTo(length / 2, 0.82);
    shape.lineTo(length / 2 - 0.92, 0.96);
    shape.lineTo(length / 2 - 1.48, 1.44);
    shape.lineTo(-length / 2 + 1.05, 1.44);
    shape.lineTo(-length / 2 + 0.45, 0.96);
    shape.lineTo(-length / 2, 0.88);
    shape.closePath();
  }

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  bodyGeo.center();
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.rotation.y = Math.PI / 2; // Length along Z
  bodyMesh.position.y = isVan ? 1.16 : 0.88;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Recessed glass greenhouse band
  const cabinLen = isVan ? 1.4 : 1.85;
  const cabinZ = isVan ? -1.05 : -0.05;
  const cabinY = isVan ? 1.54 : 1.18;
  const glassBand = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.06, isVan ? 0.56 : 0.42, cabinLen),
    glassMat
  );
  glassBand.position.set(0, cabinY, cabinZ);
  root.add(glassBand);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.22, 0.18), trimMat);
  frontBumper.position.set(0, 0.42, -length / 2 - 0.02);
  root.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.22, 0.18), trimMat);
  rearBumper.position.set(0, 0.42, length / 2 + 0.02);
  root.add(rearBumper);

  // Headlights & tail lights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d4,
    emissive: 0xffe4aa,
    emissiveIntensity: 1.5,
  });
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xaa1616,
    emissive: 0xcc1818,
    emissiveIntensity: 1.1,
  });
  for (const sx of [-width * 0.34, width * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.06), hlMat);
    hl.position.set(sx, 0.72, -length / 2 - 0.01);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.06), tlMat);
    tl.position.set(sx, 0.74, length / 2 + 0.01);
    root.add(tl);
  }

  // Police livery + flashing lightbar
  let lightBarRed = null;
  let lightBarBlue = null;
  if (variant === 'police') {
    const whiteDoors = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.03, 0.52, 1.65),
      new THREE.MeshStandardMaterial({ color: 0xeaf0f5, roughness: 0.35 })
    );
    whiteDoors.position.set(0, 0.74, 0.05);
    root.add(whiteDoors);

    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.24), trimMat);
    barBase.position.set(0, 1.49, 0.02);
    root.add(barBase);

    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.20),
      new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 2.2 })
    );
    lightBarRed.position.set(-0.26, 1.56, 0.02);
    root.add(lightBarRed);

    lightBarBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.11, 0.20),
      new THREE.MeshStandardMaterial({ color: 0x2266ff, emissive: 0x2266ff, emissiveIntensity: 2.2 })
    );
    lightBarBlue.position.set(0.26, 1.56, 0.02);
    root.add(lightBarBlue);
  }

  // Ambulance red stripe & cross + beacons
  if (variant === 'ambulance') {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.4 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.16, length - 0.1), redMat);
    stripe.position.set(0, 0.92, 0);
    root.add(stripe);
    for (const side of [-1, 1]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.48), redMat);
      hBar.position.set(side * (width / 2 + 0.01), 1.45, 0.65);
      root.add(hBar);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.14), redMat);
      vBar.position.set(side * (width / 2 + 0.01), 1.45, 0.65);
      root.add(vBar);
    }
    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.12, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff2b2b, emissiveIntensity: 2.0 })
    );
    lightBarRed.position.set(0, 2.08, -1.05);
    root.add(lightBarRed);
  }

  // 4 Rotating Wheels
  const wheels = [];
  const wheelZ = length * 0.31;
  const wheelX = width * 0.48;
  for (const wz of [-wheelZ, wheelZ]) {
    for (const wx of [-wheelX, wheelX]) {
      const w = createWheel(0.35, 0.22);
      w.position.set(wx, 0.35, wz);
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

// Articulated Non-Boxy Human Model (tapered capsules, contoured torso, matte skin, hierarchical rig)
export function createHumanModel(textures, options = {}) {
  const skinTones = [0xd8a885, 0xc38e69, 0x9c6b49, 0xe2ba9a, 0x7c5036];
  const shirtColors = [0x39506b, 0x6b3a3a, 0x3f5e46, 0x7c6844, 0x4b465c, 0x8f593b, 0x30363e];
  const pantColors = [0x262c36, 0x35312c, 0x2c3645, 0x3a3a3e];
  const hairColors = [0x1c1714, 0x332419, 0x523c29, 0x6b6b6b];

  const skinColor = options.skinColor ?? skinTones[Math.floor(Math.random() * skinTones.length)];
  const shirtColor = options.shirtColor ?? shirtColors[Math.floor(Math.random() * shirtColors.length)];
  const pantColor = options.pantColor ?? pantColors[Math.floor(Math.random() * pantColors.length)];
  const hairColor = options.hairColor ?? hairColors[Math.floor(Math.random() * hairColors.length)];
  const hasApron = !!options.hasApron;
  const scale = options.scale ?? (0.95 + Math.random() * 0.1);

  // Natural matte skin (ZERO plastic sheen)
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.82, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.88, metalness: 0.0 });
  const pantMat = new THREE.MeshStandardMaterial({ color: pantColor, roughness: 0.90, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.85, metalness: 0.05 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.88, metalness: 0.0 });

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const shadow = createContactShadow(textures, 0.78, 0.78);
  root.add(shadow);

  // Pelvis / Hips pivot (height ~0.92m)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.09, 6, 12), pantMat);
  hipMesh.rotation.z = Math.PI / 2;
  hipMesh.scale.set(0.85, 1, 0.82);
  pelvis.add(hipMesh);

  // Contoured Torso via LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.13, 0.0),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.19, 0.36),
    new THREE.Vector2(0.17, 0.49),
    new THREE.Vector2(0.08, 0.54),
  ];
  const torso = new THREE.Group();
  torso.position.y = 0.04;
  pelvis.add(torso);

  const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 14), shirtMat);
  torsoMesh.scale.set(1.12, 1.0, 0.72);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  if (hasApron) {
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.185, 0.58, 12, 1, true, -0.95, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.92, side: THREE.DoubleSide })
    );
    apron.position.set(0, 0.16, 0.04);
    torso.add(apron);
  }

  // Neck & Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 10), skinMat);
  neck.position.y = 0.55;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.68;
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skinMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.castShadow = true;
  head.add(cranium);

  // Hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.121, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.scale.set(0.94, 1.06, 1.02);
  hair.position.set(0, 0.015, -0.01);
  head.add(hair);

  // Subtle facial features (eyes, nose bridge, brow)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.4 });
  for (const sx of [-0.038, 0.038]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), eyeMat);
    eye.position.set(sx, 0.015, 0.102);
    head.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.036, 6), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.008, 0.116);
  head.add(nose);

  // Arms (Shoulder -> UpperArm -> Forearm -> Hand)
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.22, 0.45, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.20, 6, 10), shirtMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.19, 6, 10), skinMat);
    fore.position.y = -0.11;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
    hand.position.y = -0.23;
    elbow.add(hand);
    return { shoulder, elbow };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs (Hip -> Thigh -> Knee -> Shin -> Shoe)
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.10, -0.02, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.30, 6, 10), pantMat);
    thigh.position.y = -0.20;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.31, 6, 10), pantMat);
    shin.position.y = -0.20;
    shin.castShadow = true;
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
    shadow,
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

export function triggerHumanRagdoll(human, impulseDir, power = 6.5) {
  if (human.ragdoll) return;
  const dir = impulseDir.clone().setY(0).normalize();
  human.ragdoll = {
    vel: new THREE.Vector3(dir.x * power, 2.2, dir.z * power),
    fallAngle: 0,
    fallDir: Math.atan2(dir.x, dir.z),
    fallAxisSign: 1,
    spin: (Math.random() - 0.5) * 3.5,
    settled: false,
    timer: 0,
  };
}

export function animateHuman(human, dt, state = 'idle', speed = 0) {
  if (human.ragdoll) {
    const rd = human.ragdoll;
    rd.timer += dt;
    if (!rd.settled) {
      // Directional knockback velocity + gravity + ground friction
      human.root.position.x += rd.vel.x * dt;
      human.root.position.z += rd.vel.z * dt;
      rd.vel.x *= Math.exp(-3.6 * dt);
      rd.vel.z *= Math.exp(-3.6 * dt);

      // Articulated collapse onto the ground
      rd.fallAngle = Math.min(Math.PI * 0.48, rd.fallAngle + (3.8 + rd.timer * 2.5) * dt);
      human.pelvis.position.y = THREE.MathUtils.lerp(0.92, 0.17, rd.fallAngle / (Math.PI * 0.48));
      human.pelvis.rotation.x = -rd.fallAngle;
      human.pelvis.rotation.z = Math.sin(rd.fallAngle) * 0.28 * (rd.spin >= 0 ? 1 : -1);

      // Buckle knees, splay arms & head recoil naturally
      const t = rd.fallAngle / (Math.PI * 0.48);
      human.leftLeg.hip.rotation.x = 0.45 * t;
      human.leftLeg.knee.rotation.x = 0.65 * t;
      human.rightLeg.hip.rotation.x = -0.15 * t;
      human.rightLeg.knee.rotation.x = 0.40 * t;
      human.leftArm.shoulder.rotation.z = -0.85 * t;
      human.leftArm.shoulder.rotation.x = -0.4 * t;
      human.rightArm.shoulder.rotation.z = 0.95 * t;
      human.rightArm.shoulder.rotation.x = 0.35 * t;
      human.head.rotation.x = -0.35 * t;

      if (t >= 0.99 && rd.vel.lengthSq() < 0.05) {
        rd.settled = true;
      }
    }
    return;
  }

  human.animPhase += dt * (state === 'flee' ? 11.5 : state === 'walk' ? 6.2 : 2.1);
  const p = human.animPhase;

  if (state === 'walk' || state === 'flee') {
    const stride = state === 'flee' ? 0.82 : 0.48;
    const armSwing = state === 'flee' ? 0.95 : 0.45;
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
    human.pelvis.position.y = 0.92 + Math.abs(Math.sin(p)) * 0.035;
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
    // Idle breathing
    human.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(human.leftLeg.hip.rotation.x, 0, dt * 6);
    human.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(human.rightLeg.hip.rotation.x, 0, dt * 6);
    human.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(human.leftLeg.knee.rotation.x, 0, dt * 6);
    human.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(human.rightLeg.knee.rotation.x, 0, dt * 6);
    human.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(human.leftArm.shoulder.rotation.x, 0, dt * 6);
    human.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(human.rightArm.shoulder.rotation.x, 0, dt * 6);
    human.leftArm.shoulder.rotation.z = 0.06;
    human.rightArm.shoulder.rotation.z = -0.06;
    human.torso.rotation.x = Math.sin(p) * 0.018;
    human.pelvis.position.y = 0.92 + Math.sin(p) * 0.008;
  }
}

// First-person held pizza box with forearms/hands
export function createFirstPersonPizzaHands(textures) {
  const group = new THREE.Group();
  const pizza = createPizzaBoxModel(textures);
  pizza.position.set(0, -0.26, -0.56);
  pizza.rotation.x = 0.14;
  group.add(pizza);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99672, roughness: 0.82 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x9c2424, roughness: 0.86 });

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

// First-person Pistol Viewmodel
export function createPistolViewmodel() {
  const group = new THREE.Group();
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.42, metalness: 0.78 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.85, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99672, roughness: 0.82 });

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
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 })
  );
  muzzleFlash.scale.set(0.8, 0.8, 1.8);
  muzzleFlash.position.set(0, 0.025, -0.22);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  group.position.set(0.24, -0.22, -0.44);
  group.visible = false;
  return { group, muzzleFlash };
}

// Supernatural Tall Nightmare Stalker Entity
export function createStalkerModel() {
  const root = new THREE.Group();
  const voidMat = new THREE.MeshStandardMaterial({
    color: 0x09080c,
    roughness: 0.92,
    metalness: 0.12,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd8d8 });

  const body = new THREE.Group();
  body.position.y = 1.65;
  root.add(body);

  // Elongated gaunt ribbed torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.82, 6, 12), voidMat);
  torso.scale.set(1.1, 1.0, 0.65);
  torso.position.y = 0.35;
  body.add(torso);

  // Twitching tilted gaunt head
  const head = new THREE.Group();
  head.position.set(0, 0.95, 0.06);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 6, 12), voidMat);
  skull.scale.set(0.85, 1.18, 0.92);
  head.add(skull);

  // Piercing glowing eyes
  for (const sx of [-0.045, 0.045]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    eye.scale.set(1.3, 0.55, 0.6);
    eye.position.set(sx, 0.02, 0.095);
    head.add(eye);
  }

  // Eerie crimson aura light
  const auraLight = new THREE.PointLight(0xff2b3a, 5.5, 12);
  auraLight.position.set(0, 0.05, 0.25);
  head.add(auraLight);

  // Elongated thin limbs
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

  // Dark smoke / distortion particles swirling around stalker
  const count = 48;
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
  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, particles, auraLight };
}
