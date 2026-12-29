import * as THREE from 'three';

/**
 * V3 Pre-Baked High-Res PBR Texture & Sunset Environment Loader.
 * Loads all 63 offline static textures from ./assets/textures/ ONCE
 * during the initial loading bar, with mipmaps and capped anisotropy (<= 4).
 */
export async function loadTextureBank(renderer, onProgress) {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);
  const bank = {};

  const queue = [
    // Sky domes (2048x1024 equirectangular)
    { key: 'skySunset', path: './assets/textures/sky_sunset.jpg', color: true, repeat: false },
    { key: 'skyHorror', path: './assets/textures/sky_horror.jpg', color: true, repeat: false },

    // Roads & Sidewalks (1024x1024)
    { key: 'asphaltAlbedo', path: './assets/textures/asphalt_albedo.webp', color: true, repeat: true },
    { key: 'asphaltNormal', path: './assets/textures/asphalt_normal.webp', color: false, repeat: true },
    { key: 'asphaltRough', path: './assets/textures/asphalt_roughness.webp', color: false, repeat: true },
    { key: 'interAlbedo', path: './assets/textures/intersection_albedo.webp', color: true, repeat: false },
    { key: 'sidewalkAlbedo', path: './assets/textures/sidewalk_albedo.webp', color: true, repeat: true },
    { key: 'sidewalkNormal', path: './assets/textures/sidewalk_normal.webp', color: false, repeat: true },
    { key: 'sidewalkRough', path: './assets/textures/sidewalk_roughness.webp', color: false, repeat: true },
    { key: 'grassAlbedo', path: './assets/textures/grass_albedo.webp', color: true, repeat: true },

    // Building Facades (1024x1024 diffuse + 512x512 normal)
    ...['brickWarm', 'plasterCream', 'plasterOchre', 'plasterOlive', 'plasterSlate', 'commercialGlass', 'hospitalWall', 'policeWall'].flatMap((f) => [
      { key: `facade_${f}_albedo`, path: `./assets/textures/facade_${f}_albedo.webp`, color: true, repeat: true },
      { key: `facade_${f}_normal`, path: `./assets/textures/facade_${f}_normal.webp`, color: false, repeat: true },
    ]),

    // Shopfront Signage (1024x320)
    ...['pizza', 'hospital', 'police', 'fuel', 'cafe', 'grocery', 'pharmacy', 'northview', 'oldtown', 'menu', 'tower'].map((s) => ({
      key: `sign_${s}`,
      path: `./assets/textures/sign_${s}.webp`,
      color: true,
      repeat: false,
    })),

    // V3 Living City Props, Foliage, Billboards & Lens Flare
    { key: 'leafCluster', path: './assets/textures/leaf_cluster.webp', color: true, repeat: false },
    { key: 'barkAlbedo', path: './assets/textures/bark_albedo.webp', color: true, repeat: true },
    { key: 'lensFlare', path: './assets/textures/lens_flare.webp', color: true, repeat: false },
    { key: 'fuelTotem', path: './assets/textures/fuel_totem.webp', color: true, repeat: false },
    { key: 'awningStripe', path: './assets/textures/awning_stripe.webp', color: true, repeat: true },
    { key: 'crateWood', path: './assets/textures/crate_wood.webp', color: true, repeat: false },
    ...[0, 1, 2, 3].map((i) => ({
      key: `billboard_${i}`,
      path: `./assets/textures/billboard_${i}.webp`,
      color: true,
      repeat: false,
    })),

    // Matte Human Faces (512x512)
    ...[0, 1, 2, 3, 4].map((i) => ({
      key: `face_${i}`,
      path: `./assets/textures/face_${i}.webp`,
      color: true,
      repeat: false,
    })),

    // High-Detail Clothing Fabrics (512x512)
    ...[0, 1, 2, 3, 4].map((i) => ({
      key: `cloth_${i}`,
      path: `./assets/textures/cloth_${i}.webp`,
      color: true,
      repeat: true,
    })),
    { key: 'clothDenim', path: './assets/textures/cloth_denim.webp', color: true, repeat: true },
    { key: 'clothDelivery', path: './assets/textures/cloth_delivery.webp', color: true, repeat: true },

    // Misc Props & Additive Glow Sprite
    { key: 'pizzaBox', path: './assets/textures/pizza_box.webp', color: true, repeat: false },
    { key: 'pizzaFloor', path: './assets/textures/pizza_floor.webp', color: true, repeat: true },
    { key: 'contactShadow', path: './assets/textures/contact_shadow.webp', color: true, repeat: false },
    { key: 'glowSprite', path: './assets/textures/glow_sprite.webp', color: true, repeat: false },
  ];

  let loaded = 0;
  const total = queue.length;
  const raw = {};

  await Promise.all(
    queue.map(
      (item) =>
        new Promise((resolve) => {
          loader.load(
            item.path,
            (tex) => {
              tex.colorSpace = item.color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
              tex.generateMipmaps = true;
              tex.minFilter = THREE.LinearMipmapLinearFilter;
              tex.magFilter = THREE.LinearFilter;
              tex.anisotropy = maxAniso;
              if (item.repeat) {
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.RepeatWrapping;
              }
              raw[item.key] = tex;
              loaded += 1;
              if (onProgress) onProgress(loaded / total);
              resolve();
            },
            undefined,
            () => {
              loaded += 1;
              if (onProgress) onProgress(loaded / total);
              resolve();
            }
          );
        })
    )
  );

  // Organize structured bank
  bank.asphalt = { map: raw.asphaltAlbedo, normalMap: raw.asphaltNormal, roughnessMap: raw.asphaltRough };
  bank.intersection = { map: raw.interAlbedo, normalMap: raw.asphaltNormal, roughnessMap: raw.asphaltRough };
  bank.sidewalk = { map: raw.sidewalkAlbedo, normalMap: raw.sidewalkNormal, roughnessMap: raw.sidewalkRough };
  bank.grass = raw.grassAlbedo;
  if (bank.grass) bank.grass.repeat.set(6, 6);

  bank.facades = {};
  for (const f of ['brickWarm', 'plasterCream', 'plasterOchre', 'plasterOlive', 'plasterSlate', 'commercialGlass', 'hospitalWall', 'policeWall']) {
    bank.facades[f] = {
      map: raw[`facade_${f}_albedo`],
      normalMap: raw[`facade_${f}_normal`],
    };
  }

  bank.signs = {};
  for (const s of ['pizza', 'hospital', 'police', 'fuel', 'cafe', 'grocery', 'pharmacy', 'northview', 'oldtown', 'menu', 'tower']) {
    bank.signs[s] = raw[`sign_${s}`];
  }

  bank.leafCluster = raw.leafCluster;
  bank.bark = raw.barkAlbedo;
  bank.lensFlare = raw.lensFlare;
  bank.fuelTotem = raw.fuelTotem;
  bank.awningStripe = raw.awningStripe;
  if (bank.awningStripe) bank.awningStripe.repeat.set(2, 1);
  bank.crateWood = raw.crateWood;
  bank.billboards = [raw.billboard_0, raw.billboard_1, raw.billboard_2, raw.billboard_3];

  bank.faces = [raw.face_0, raw.face_1, raw.face_2, raw.face_3, raw.face_4];
  bank.clothes = [raw.cloth_0, raw.cloth_1, raw.cloth_2, raw.cloth_3, raw.cloth_4];
  bank.clothDenim = raw.clothDenim;
  bank.clothDelivery = raw.clothDelivery;
  bank.pizzaBox = raw.pizzaBox;
  bank.pizzaFloor = raw.pizzaFloor;
  if (bank.pizzaFloor) bank.pizzaFloor.repeat.set(4, 4);
  bank.contactShadow = raw.contactShadow;
  bank.glowSprite = raw.glowSprite;
  bank.skySunset = raw.skySunset;
  bank.skyHorror = raw.skyHorror;

  // Baked PMREM Sunset & Horror Reflection Environment Maps
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  if (bank.skySunset) {
    bank.skySunset.mapping = THREE.EquirectangularReflectionMapping;
    bank.sunsetEnvRT = pmrem.fromEquirectangular(bank.skySunset);
  }
  if (bank.skyHorror) {
    bank.skyHorror.mapping = THREE.EquirectangularReflectionMapping;
    bank.horrorEnvRT = pmrem.fromEquirectangular(bank.skyHorror);
  }
  pmrem.dispose();

  // V3 High-DPI Backlit Live Scooter Digital Speedometer Dashboard (512x256)
  const speedoCanvas = document.createElement('canvas');
  speedoCanvas.width = 512;
  speedoCanvas.height = 256;
  const sCtx = speedoCanvas.getContext('2d');
  const speedoTex = new THREE.CanvasTexture(speedoCanvas);
  speedoTex.colorSpace = THREE.SRGBColorSpace;
  speedoTex.anisotropy = maxAniso;

  bank.speedo = {
    texture: speedoTex,
    update(kmh, isReverse = false, isBraking = false) {
      const c = sCtx;
      c.fillStyle = '#090d14';
      c.fillRect(0, 0, 512, 256);

      // Sleek recessed bevel border
      c.strokeStyle = '#334155';
      c.lineWidth = 8;
      c.strokeRect(8, 8, 496, 240);

      // Left analog RPM / Speed arc
      const cx = 148;
      const cy = 142;
      const r = 88;
      c.strokeStyle = '#1f2937';
      c.lineWidth = 14;
      c.beginPath();
      c.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
      c.stroke();

      const ratio = Math.min(1, Math.abs(kmh) / 72);
      c.strokeStyle = kmh > 52 ? '#ff5242' : '#ffad42';
      c.lineWidth = 14;
      c.beginPath();
      c.arc(cx, cy, r, Math.PI * 0.78, Math.PI * (0.78 + ratio * 1.44));
      c.stroke();

      // Needle
      const ang = Math.PI * (0.78 + ratio * 1.44);
      c.strokeStyle = '#ff6d4a';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 70);
      c.stroke();
      c.fillStyle = '#f1f5f9';
      c.beginPath();
      c.arc(cx, cy, 10, 0, Math.PI * 2);
      c.fill();

      // Crisp Large Digital Speed Readout
      c.fillStyle = '#fff3e0';
      c.font = 'bold 92px monospace';
      c.textAlign = 'right';
      c.fillText(String(Math.round(Math.abs(kmh))).padStart(2, '0'), 470, 122);

      c.fillStyle = '#94a3b8';
      c.font = 'bold 26px system-ui, sans-serif';
      c.fillText('KM/H', 470, 158);

      // Drive / Reverse / Brake pill badges
      c.textAlign = 'left';
      c.fillStyle = isReverse ? '#f59e0b' : '#34d399';
      c.font = 'bold 28px monospace';
      c.fillText(isReverse ? 'REV' : 'DRV', 286, 208);

      if (isBraking) {
        c.fillStyle = '#ef4444';
        c.fillText('BRK', 382, 208);
      } else {
        // Fuel bar
        c.fillStyle = '#64748b';
        c.font = 'bold 20px monospace';
        c.fillText('F', 378, 208);
        c.fillStyle = '#38bdf8';
        for (let b = 0; b < 5; b++) {
          c.fillRect(398 + b * 14, 190, 10, 18);
        }
      }
      speedoTex.needsUpdate = true;
    },
  };
  bank.speedo.update(0, false, false);

  return bank;
}

/**
 * Custom GLSL Sky Dome smoothly blending the pre-baked 2048x1024 Golden-Hour Sunset
 * dome with the Blood-Crimson Horror Eclipse dome without any texture stalls.
 */
export function createSunsetSkyDome(textures) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunsetMap: { value: textures.skySunset },
      uHorrorMap: { value: textures.skyHorror },
      uHorror: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSunsetMap;
      uniform sampler2D uHorrorMap;
      uniform float uHorror;
      varying vec2 vUv;
      void main() {
        vec4 sCol = texture2D(uSunsetMap, vUv);
        vec4 hCol = texture2D(uHorrorMap, vUv);
        gl_FragColor = mix(sCol, hCol, clamp(uHorror, 0.0, 1.0));
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(290, 28, 18), mat);
  mesh.frustumCulled = false;
  return { mesh, material: mat };
}
