import * as THREE from 'three';

/**
 * V2 Pre-Baked High-Res PBR Texture & Sunset Environment Loader.
 * Loads all 512px-2048px offline static textures from ./assets/textures/ ONCE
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

  // Baked PMREM Sunset & Horror Reflection Environment Maps (from 2048x1024 equirectangular skies)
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

  // Backlit Live Scooter Speedometer Dashboard CanvasTexture
  const speedoCanvas = document.createElement('canvas');
  speedoCanvas.width = 256;
  speedoCanvas.height = 128;
  const sCtx = speedoCanvas.getContext('2d');
  const speedoTex = new THREE.CanvasTexture(speedoCanvas);
  speedoTex.colorSpace = THREE.SRGBColorSpace;

  bank.speedo = {
    texture: speedoTex,
    update(kmh, isReverse = false, isBraking = false) {
      const c = sCtx;
      c.fillStyle = '#0c1018';
      c.fillRect(0, 0, 256, 128);
      c.strokeStyle = '#3a4658';
      c.lineWidth = 4;
      c.strokeRect(4, 4, 248, 120);

      const cx = 74;
      const cy = 74;
      const r = 46;
      c.strokeStyle = '#323c4a';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 2.2);
      c.stroke();

      const ratio = Math.min(1, Math.abs(kmh) / 75);
      c.strokeStyle = kmh > 55 ? '#ff5845' : '#ffaa44';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(cx, cy, r, Math.PI * 0.8, Math.PI * (0.8 + ratio * 1.4));
      c.stroke();

      const ang = Math.PI * (0.8 + ratio * 1.4);
      c.strokeStyle = '#ff6b4a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(ang) * 36, cy + Math.sin(ang) * 36);
      c.stroke();
      c.fillStyle = '#eaf0f6';
      c.beginPath();
      c.arc(cx, cy, 5, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#fff1dc';
      c.font = 'bold 42px monospace';
      c.textAlign = 'right';
      c.fillText(String(Math.round(Math.abs(kmh))).padStart(2, '0'), 234, 68);
      c.fillStyle = '#9aa8bc';
      c.font = 'bold 14px system-ui, sans-serif';
      c.fillText('KM/H', 234, 88);

      c.textAlign = 'left';
      c.fillStyle = isReverse ? '#f5b242' : '#4ad892';
      c.font = 'bold 15px monospace';
      c.fillText(isReverse ? 'REV' : 'DRV', 146, 110);
      if (isBraking) {
        c.fillStyle = '#ff4b4b';
        c.fillText('BRK', 194, 110);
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
