import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTextureBank(renderer) {
  const bank = {};

  // 1. Weathered Asphalt Road (matte roughness 0.84 - 0.94, cracks, tire tracks, faded dashed lane line)
  {
    const rand = seededRandom(101);
    const { canvas: cCol, ctx: gCol } = makeCanvas(512, 512);
    const { canvas: cBump, ctx: gBump } = makeCanvas(512, 512);
    const { canvas: cRough, ctx: gRough } = makeCanvas(512, 512);

    gCol.fillStyle = '#25282d';
    gCol.fillRect(0, 0, 512, 512);
    gBump.fillStyle = '#808080';
    gBump.fillRect(0, 0, 512, 512);
    // High roughness (212..242 -> 0.83..0.95) for true matte asphalt
    gRough.fillStyle = 'rgb(228,228,228)';
    gRough.fillRect(0, 0, 512, 512);

    // Aggregate grit speckle
    for (let i = 0; i < 14000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const v = 28 + Math.floor(rand() * 28);
      gCol.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      gCol.fillRect(x, y, 2, 2);

      const bv = 105 + Math.floor(rand() * 48);
      gBump.fillStyle = `rgb(${bv},${bv},${bv})`;
      gBump.fillRect(x, y, 2, 2);
    }

    // Subtle tire wear bands along lanes
    const bands = [110, 175, 335, 400];
    for (const bx of bands) {
      const grad = gCol.createLinearGradient(bx - 28, 0, bx + 28, 0);
      grad.addColorStop(0, 'rgba(15,17,20,0)');
      grad.addColorStop(0.5, 'rgba(14,16,19,0.28)');
      grad.addColorStop(1, 'rgba(15,17,20,0)');
      gCol.fillStyle = grad;
      gCol.fillRect(bx - 28, 0, 56, 512);

      const rGrad = gRough.createLinearGradient(bx - 26, 0, bx + 26, 0);
      rGrad.addColorStop(0, 'rgba(205,205,205,0)');
      rGrad.addColorStop(0.5, 'rgba(205,205,205,0.45)');
      rGrad.addColorStop(1, 'rgba(205,205,205,0)');
      gRough.fillStyle = rGrad;
      gRough.fillRect(bx - 26, 0, 52, 512);
    }

    // Fine asphalt cracks
    gCol.strokeStyle = 'rgba(12,13,16,0.55)';
    gBump.strokeStyle = 'rgb(40,40,40)';
    gCol.lineWidth = 1.4;
    gBump.lineWidth = 1.6;
    for (let c = 0; c < 14; c++) {
      let x = rand() * 512;
      let y = rand() * 512;
      gCol.beginPath();
      gBump.beginPath();
      gCol.moveTo(x, y);
      gBump.moveTo(x, y);
      for (let s = 0; s < 8; s++) {
        x += (rand() - 0.5) * 44;
        y += (rand() - 0.5) * 44;
        gCol.lineTo(x, y);
        gBump.lineTo(x, y);
      }
      gCol.stroke();
      gBump.stroke();
    }

    // Faded side edge lines
    gCol.fillStyle = 'rgba(215,212,196,0.52)';
    gCol.fillRect(16, 0, 7, 512);
    gCol.fillRect(489, 0, 7, 512);

    // Center dashed yellow/amber road marking (weathered)
    gCol.fillStyle = 'rgba(218,176,72,0.72)';
    for (let y = 22; y < 512; y += 128) {
      gCol.fillRect(251, y, 10, 68);
    }
    // Slight grit over paint so paint looks worn into asphalt
    for (let i = 0; i < 500; i++) {
      gCol.fillStyle = 'rgba(35,38,44,0.45)';
      gCol.fillRect(249 + rand() * 14, rand() * 512, 2, 2);
    }

    bank.asphalt = {
      map: configureTex(cCol, 1, 1, true),
      bumpMap: configureTex(cBump, 1, 1, false),
      roughnessMap: configureTex(cRough, 1, 1, false),
    };
  }

  // 2. Intersection Asphalt (dark worn asphalt with subtle crosswalk bars)
  {
    const rand = seededRandom(202);
    const { canvas: cCol, ctx: gCol } = makeCanvas(512, 512);
    gCol.fillStyle = '#24272c';
    gCol.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 10000; i++) {
      const v = 26 + Math.floor(rand() * 26);
      gCol.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      gCol.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    // Weathered crosswalk strips on all 4 borders
    gCol.fillStyle = 'rgba(212,210,202,0.52)';
    for (let i = 68; i < 444; i += 44) {
      gCol.fillRect(i, 16, 22, 56);
      gCol.fillRect(i, 440, 22, 56);
      gCol.fillRect(16, i, 56, 22);
      gCol.fillRect(440, i, 56, 22);
    }
    bank.intersection = {
      map: configureTex(cCol, 1, 1, true),
      bumpMap: bank.asphalt.bumpMap,
      roughnessMap: bank.asphalt.roughnessMap,
    };
  }

  // 3. Concrete Footpath Pavers
  {
    const rand = seededRandom(303);
    const { canvas: cCol, ctx: gCol } = makeCanvas(512, 512);
    const { canvas: cBump, ctx: gBump } = makeCanvas(512, 512);
    const { canvas: cRough, ctx: gRough } = makeCanvas(512, 512);

    gCol.fillStyle = '#8b8a84';
    gCol.fillRect(0, 0, 512, 512);
    gBump.fillStyle = '#909090';
    gBump.fillRect(0, 0, 512, 512);
    gRough.fillStyle = 'rgb(222,222,222)';
    gRough.fillRect(0, 0, 512, 512);

    const tile = 64;
    for (let gx = 0; gx < 512; gx += tile) {
      for (let gy = 0; gy < 512; gy += tile) {
        const delta = Math.floor((rand() - 0.5) * 16);
        const r = 138 + delta;
        const g = 136 + delta;
        const b = 129 + delta;
        gCol.fillStyle = `rgb(${r},${g},${b})`;
        gCol.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);
      }
    }
    for (let i = 0; i < 7000; i++) {
      const v = 110 + Math.floor(rand() * 46);
      gCol.fillStyle = `rgba(${v},${v},${v - 3},0.35)`;
      gCol.fillRect(rand() * 512, rand() * 512, 2, 2);
      const bv = 110 + Math.floor(rand() * 40);
      gBump.fillStyle = `rgb(${bv},${bv},${bv})`;
      gBump.fillRect(rand() * 512, rand() * 512, 2, 2);
    }

    // Seams
    gCol.strokeStyle = 'rgba(65,64,60,0.65)';
    gCol.lineWidth = 3;
    gBump.strokeStyle = 'rgb(40,40,40)';
    gBump.lineWidth = 3;
    for (let p = 0; p <= 512; p += tile) {
      gCol.beginPath(); gCol.moveTo(p, 0); gCol.lineTo(p, 512); gCol.stroke();
      gCol.beginPath(); gCol.moveTo(0, p); gCol.lineTo(512, p); gCol.stroke();
      gBump.beginPath(); gBump.moveTo(p, 0); gBump.lineTo(p, 512); gBump.stroke();
      gBump.beginPath(); gBump.moveTo(0, p); gBump.lineTo(512, p); gBump.stroke();
    }

    bank.sidewalk = {
      map: configureTex(cCol, 1, 1, true),
      bumpMap: configureTex(cBump, 1, 1, false),
      roughnessMap: configureTex(cRough, 1, 1, false),
    };
  }

  // 4. Park Grass
  {
    const rand = seededRandom(404);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#3a5232';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      const g = 68 + Math.floor(rand() * 44);
      const r = 46 + Math.floor(rand() * 24);
      const b = 36 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(rand() * 256, rand() * 256, 2, 4);
    }
    bank.grass = configureTex(canvas, 6, 6, true);
  }

  // 5. Building Facades (Weathered Brick, Warm Plaster, Slate Commercial, Hospital, Police)
  function makeBuildingFacade(seed, baseHex, style = 'plaster', litRatio = 0.42) {
    const rand = seededRandom(seed);
    const { canvas: cCol, ctx: gCol } = makeCanvas(512, 512);
    const { canvas: cBump, ctx: gBump } = makeCanvas(512, 512);

    gCol.fillStyle = baseHex;
    gCol.fillRect(0, 0, 512, 512);
    gBump.fillStyle = '#808080';
    gBump.fillRect(0, 0, 512, 512);

    if (style === 'brick') {
      const bh = 16;
      const bw = 36;
      for (let y = 0; y < 512; y += bh) {
        const offset = ((y / bh) % 2) * (bw / 2);
        for (let x = -bw; x < 512; x += bw) {
          const shade = Math.floor((rand() - 0.5) * 28);
          gCol.fillStyle = `rgba(${132 + shade}, ${76 + Math.floor(shade * 0.6)}, ${58 + Math.floor(shade * 0.5)}, 0.85)`;
          gCol.fillRect(x + offset + 2, y + 2, bw - 3, bh - 3);
          gBump.fillStyle = 'rgb(160,160,160)';
          gBump.fillRect(x + offset + 2, y + 2, bw - 3, bh - 3);
        }
      }
    } else if (style === 'glass') {
      // Modern commercial curtain wall
      gCol.fillStyle = '#334252';
      gCol.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 64) {
        gCol.fillStyle = '#252d36';
        gCol.fillRect(0, y, 512, 12);
        for (let x = 0; x < 512; x += 64) {
          const lit = rand() < litRatio;
          gCol.fillStyle = lit ? '#d8c28c' : '#2a3c4d';
          gCol.fillRect(x + 4, y + 14, 56, 46);
          // Reflection streak
          gCol.fillStyle = 'rgba(180,210,235,0.16)';
          gCol.fillRect(x + 8, y + 16, 18, 42);
        }
      }
    } else {
      // Painted plaster grain
      for (let i = 0; i < 6000; i++) {
        const a = 0.04 + rand() * 0.06;
        gCol.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
        gCol.fillRect(rand() * 512, rand() * 512, 3, 3);
      }
    }

    if (style !== 'glass') {
      // Windows with mullions & warm interior glow
      const cols = 4;
      const rows = 4;
      const cw = 512 / cols;
      const rh = 512 / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = c * cw + 24;
          const wy = r * rh + 24;
          const ww = cw - 48;
          const wh = rh - 44;

          // Recessed frame & sill
          gCol.fillStyle = '#2c2d30';
          gCol.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
          gCol.fillStyle = '#5c5a55';
          gCol.fillRect(wx - 6, wy + wh + 2, ww + 12, 7);

          const isLit = rand() < litRatio;
          if (isLit) {
            const grad = gCol.createLinearGradient(wx, wy, wx, wy + wh);
            grad.addColorStop(0, '#f3d494');
            grad.addColorStop(1, '#b88342');
            gCol.fillStyle = grad;
          } else {
            const grad = gCol.createLinearGradient(wx, wy, wx, wy + wh);
            grad.addColorStop(0, '#27323d');
            grad.addColorStop(1, '#182028');
            gCol.fillStyle = grad;
          }
          gCol.fillRect(wx, wy, ww, wh);

          // Window mullions
          gCol.fillStyle = '#2b2d30';
          gCol.fillRect(wx + ww / 2 - 2, wy, 4, wh);
          gCol.fillRect(wx, wy + wh * 0.48, ww, 4);

          gBump.fillStyle = 'rgb(45,45,45)';
          gBump.fillRect(wx, wy, ww, wh);
        }
      }
    }

    // Lower-wall urban grime gradient
    const grime = gCol.createLinearGradient(0, 380, 0, 512);
    grime.addColorStop(0, 'rgba(22,20,18,0)');
    grime.addColorStop(1, 'rgba(22,20,18,0.48)');
    gCol.fillStyle = grime;
    gCol.fillRect(0, 380, 512, 132);

    return {
      map: configureTex(cCol, 1, 1, true),
      bumpMap: configureTex(cBump, 1, 1, false),
    };
  }

  bank.facades = {
    brickWarm: makeBuildingFacade(501, '#8c5340', 'brick', 0.48),
    plasterCream: makeBuildingFacade(502, '#c8bca6', 'plaster', 0.44),
    plasterOchre: makeBuildingFacade(503, '#b89a6e', 'plaster', 0.38),
    plasterOlive: makeBuildingFacade(504, '#8b917c', 'plaster', 0.42),
    plasterSlate: makeBuildingFacade(505, '#7c8691', 'plaster', 0.40),
    commercialGlass: makeBuildingFacade(506, '#394b5c', 'glass', 0.50),
    hospitalWall: makeBuildingFacade(507, '#dde3e8', 'plaster', 0.72),
    policeWall: makeBuildingFacade(508, '#4c5664', 'plaster', 0.58),
  };

  // 6. Signage Helper
  bank.createSignTexture = (title, subtitle, bgHex, fgHex, accentHex = null) => {
    const { canvas, ctx } = makeCanvas(512, 160);
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = accentHex || fgHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = fgHex;
    ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, subtitle ? 64 : 80);
    if (subtitle) {
      ctx.fillStyle = accentHex || fgHex;
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, 256, 116);
    }
    return configureTex(canvas, 1, 1, true);
  };

  // 7. Pizza Box Texture
  {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#d4be98';
    ctx.fillRect(0, 0, 256, 256);
    // Cardboard ribbing
    ctx.fillStyle = 'rgba(95,74,45,0.08)';
    for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 256, 2);
    // Italian pizzeria print
    ctx.strokeStyle = '#9c221d';
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, 224, 224);
    ctx.strokeStyle = '#2d6334';
    ctx.lineWidth = 3;
    ctx.strokeRect(26, 26, 204, 204);
    ctx.fillStyle = '#9c221d';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText("MARCO'S", 128, 108);
    ctx.fillStyle = '#2d6334';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('HOT PIZZA', 128, 146);
    ctx.fillStyle = '#573c22';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('FRESH FROM THE OVEN', 128, 182);
    bank.pizzaBox = configureTex(canvas, 1, 1, true);
  }

  // 8. Pizza Shop Interior Tile Floor
  {
    const { canvas, ctx } = makeCanvas(256, 256);
    const sz = 32;
    for (let y = 0; y < 256; y += sz) {
      for (let x = 0; x < 256; x += sz) {
        const alt = ((x / sz) + (y / sz)) % 2 === 0;
        ctx.fillStyle = alt ? '#d6ccb8' : '#7b3e2e';
        ctx.fillRect(x, y, sz, sz);
      }
    }
    bank.pizzaFloor = configureTex(canvas, 4, 4, true);
  }

  // 9. Grounded Contact Shadow Disc
  {
    const { canvas, ctx } = makeCanvas(128, 128);
    const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    bank.contactShadow = tex;
  }

  // 10. Live Scooter Speedometer Dashboard Texture
  {
    const { canvas, ctx } = makeCanvas(256, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    bank.speedo = {
      canvas,
      ctx,
      texture: tex,
      update(kmh, isReverse = false, isBraking = false) {
        const c = ctx;
        c.fillStyle = '#0d1117';
        c.fillRect(0, 0, 256, 128);
        c.strokeStyle = '#303946';
        c.lineWidth = 4;
        c.strokeRect(4, 4, 248, 120);

        // Analog dial on left
        const cx = 74;
        const cy = 74;
        const r = 46;
        c.strokeStyle = '#3f4b5b';
        c.lineWidth = 6;
        c.beginPath();
        c.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 2.2);
        c.stroke();

        // Active arc
        const ratio = Math.min(1, Math.abs(kmh) / 75);
        c.strokeStyle = kmh > 55 ? '#e05545' : '#45b7d1';
        c.lineWidth = 6;
        c.beginPath();
        c.arc(cx, cy, r, Math.PI * 0.8, Math.PI * (0.8 + ratio * 1.4));
        c.stroke();

        // Needle
        const ang = Math.PI * (0.8 + ratio * 1.4);
        c.strokeStyle = '#ff6b4a';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(ang) * 36, cy + Math.sin(ang) * 36);
        c.stroke();
        c.fillStyle = '#dce4ee';
        c.beginPath();
        c.arc(cx, cy, 5, 0, Math.PI * 2);
        c.fill();

        // Digital readout on right
        c.fillStyle = '#eaf2f8';
        c.font = 'bold 42px monospace';
        c.textAlign = 'right';
        c.fillText(String(Math.round(Math.abs(kmh))).padStart(2, '0'), 234, 68);
        c.fillStyle = '#8d9cb0';
        c.font = 'bold 14px system-ui, sans-serif';
        c.fillText('KM/H', 234, 88);

        // Gear / brake indicators
        c.textAlign = 'left';
        c.fillStyle = isReverse ? '#f2a93b' : '#43c987';
        c.font = 'bold 15px monospace';
        c.fillText(isReverse ? 'REV' : 'DRV', 146, 110);
        if (isBraking) {
          c.fillStyle = '#ff4b4b';
          c.fillText('BRK', 194, 110);
        }
        tex.needsUpdate = true;
      },
    };
    bank.speedo.update(0, false, false);
  }

  // 11. Procedural PMREM Environment Map (Golden Dusk / Urban Sky Reflection)
  bank.createEnvironment = (horrorLevel = 0) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();

    const domeGeo = new THREE.SphereGeometry(50, 24, 16);
    const { canvas, ctx } = makeCanvas(256, 128);
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    if (horrorLevel < 0.5) {
      // Grounded golden-hour / dusk city sky
      grad.addColorStop(0.0, '#1d2d44');
      grad.addColorStop(0.38, '#4e6782');
      grad.addColorStop(0.55, '#c98d63');
      grad.addColorStop(0.62, '#423b38');
      grad.addColorStop(1.0, '#181a1f');
    } else {
      // Bruised horror sky
      grad.addColorStop(0.0, '#07060c');
      grad.addColorStop(0.45, '#26111a');
      grad.addColorStop(0.60, '#1a0c12');
      grad.addColorStop(1.0, '#09080c');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    // Warm sun disc reflection
    if (horrorLevel < 0.5) {
      const sg = ctx.createRadialGradient(180, 62, 2, 180, 62, 24);
      sg.addColorStop(0, 'rgba(255,232,190,0.95)');
      sg.addColorStop(1, 'rgba(255,180,120,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(150, 34, 60, 60);
    }

    const skyTex = new THREE.CanvasTexture(canvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(
      domeGeo,
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
    );
    envScene.add(dome);
    const rt = pmrem.fromScene(envScene, 0.04);
    domeGeo.dispose();
    skyTex.dispose();
    pmrem.dispose();
    return rt;
  };

  return bank;
}
