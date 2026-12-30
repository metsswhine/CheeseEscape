import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodCounter: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  subwayTile: THREE.CanvasTexture;
  cafeFloor: THREE.CanvasTexture;
  cheeseRiver: THREE.CanvasTexture;
  cheeseSkin: THREE.CanvasTexture;
  conveyorOutbound: THREE.CanvasTexture;
  conveyorReturn: THREE.CanvasTexture;
  cuttingBoard: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  atticWood: THREE.CanvasTexture;
  cobweb: THREE.CanvasTexture;
  atticWebMat: THREE.CanvasTexture;
  kidsMat: THREE.CanvasTexture;
  kidsSlime: THREE.CanvasTexture;
  storageConcrete: THREE.CanvasTexture;
  storageOil: THREE.CanvasTexture;
  matsuriStone: THREE.CanvasTexture;
  matsuriWater: THREE.CanvasTexture;
  bathroomTile: THREE.CanvasTexture;
  bathroomFoam: THREE.CanvasTexture;
  graveStone: THREE.CanvasTexture;
  graveMire: THREE.CanvasTexture;
  marketFloor: THREE.CanvasTexture;
  marketSpill: THREE.CanvasTexture;
  amusementBrick: THREE.CanvasTexture;
  amusementSyrup: THREE.CanvasTexture;
  f1Asphalt: THREE.CanvasTexture;
  iceSurface: THREE.CanvasTexture;
  iceSlush: THREE.CanvasTexture;
  jungleDirt: THREE.CanvasTexture;
  jungleMud: THREE.CanvasTexture;
  oldhouseTatami: THREE.CanvasTexture;
  oldhouseMire: THREE.CanvasTexture;
  ofuroFloor: THREE.CanvasTexture;
  ofuroSteamPool: THREE.CanvasTexture;
  closetWood: THREE.CanvasTexture;
  closetLaundry: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  renderer: THREE.WebGLRenderer,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  // 1. Warm Butcher Block Oak Countertop
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wctx = woodCanvas.getContext('2d')!;
  const plankCount = 8;
  const plankW = woodCanvas.width / plankCount;
  const tones = ['#c8935c', '#bc844d', '#d39f68', '#b57b44', '#c58f58', '#d7a570', '#ba824b', '#cc9760'];
  for (let i = 0; i < plankCount; i++) {
    wctx.fillStyle = tones[i % tones.length];
    wctx.fillRect(i * plankW, 0, plankW, woodCanvas.height);
    // Subtle wood grain
    for (let g = 0; g < 36; g++) {
      wctx.strokeStyle = g % 3 === 0 ? 'rgba(92,50,22,0.16)' : 'rgba(255,228,190,0.11)';
      wctx.lineWidth = 1 + (g % 2);
      wctx.beginPath();
      const gx = i * plankW + ((g * 19) % plankW);
      wctx.moveTo(gx, 0);
      wctx.bezierCurveTo(
        gx + Math.sin(g) * 6,
        170,
        gx - Math.cos(g) * 6,
        340,
        gx,
        512,
      );
      wctx.stroke();
    }
    // Seam line
    wctx.fillStyle = 'rgba(72,38,16,0.34)';
    wctx.fillRect(i * plankW, 0, 2, woodCanvas.height);
  }
  const woodCounter = finalizeTexture(woodCanvas, renderer, true, 1.5, 42);

  // Subtle Wood Bump
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    bctx.fillStyle = '#404040';
    bctx.fillRect(i * 32, 0, 2, 256);
    for (let g = 0; g < 16; g++) {
      bctx.fillStyle = g % 2 === 0 ? '#929292' : '#707070';
      bctx.fillRect(i * 32 + ((g * 9) % 30), 0, 2, 256);
    }
  }
  const woodBump = finalizeTexture(bumpCanvas, renderer, false, 1.5, 42);

  // 2. Cream Subway Tile Backsplash
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 512;
  tileCanvas.height = 256;
  const tctx = tileCanvas.getContext('2d')!;
  tctx.fillStyle = '#d7cfc2';
  tctx.fillRect(0, 0, 512, 256);
  const rows = 4;
  const cols = 4;
  const rw = 512 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : rw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const tx = c * rw + offset + 3;
      const ty = r * rh + 3;
      const grad = tctx.createLinearGradient(tx, ty, tx, ty + rh - 6);
      grad.addColorStop(0, r % 2 === 0 ? '#fffaf0' : '#f9f2e4');
      grad.addColorStop(1, '#ede3d1');
      tctx.fillStyle = grad;
      tctx.fillRect(tx, ty, rw - 6, rh - 6);
    }
  }
  const subwayTile = finalizeTexture(tileCanvas, renderer, true, 16, 4);

  // 3. Checkered Cafe Kitchen Floor (far below counter)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 256;
  floorCanvas.height = 256;
  const fctx = floorCanvas.getContext('2d')!;
  fctx.fillStyle = '#efe6d8';
  fctx.fillRect(0, 0, 256, 256);
  fctx.fillStyle = '#4e3f36';
  fctx.fillRect(0, 0, 128, 128);
  fctx.fillRect(128, 128, 128, 128);
  const cafeFloor = finalizeTexture(floorCanvas, renderer, true, 18, 64);

  // 4. Molten Bubbling Cheese River
  const cheeseRiverCanvas = document.createElement('canvas');
  cheeseRiverCanvas.width = 512;
  cheeseRiverCanvas.height = 512;
  const crctx = cheeseRiverCanvas.getContext('2d')!;
  const crGrad = crctx.createLinearGradient(0, 0, 512, 512);
  crGrad.addColorStop(0, '#f5a800');
  crGrad.addColorStop(0.5, '#ffcb2e');
  crGrad.addColorStop(1, '#e89300');
  crctx.fillStyle = crGrad;
  crctx.fillRect(0, 0, 512, 512);
  // Flowing ribbons
  for (let i = 0; i < 18; i++) {
    crctx.strokeStyle = i % 2 === 0 ? 'rgba(255,244,160,0.45)' : 'rgba(214,120,0,0.35)';
    crctx.lineWidth = 10 + (i % 4) * 5;
    crctx.beginPath();
    const y0 = (i * 31) % 512;
    crctx.moveTo(0, y0);
    crctx.bezierCurveTo(170, y0 + 28, 340, y0 - 28, 512, y0);
    crctx.stroke();
  }
  // Bubbles
  for (let i = 0; i < 24; i++) {
    const bx = (i * 73) % 480 + 16;
    const by = (i * 117) % 480 + 16;
    const br = 8 + (i % 5) * 4;
    crctx.fillStyle = 'rgba(255, 240, 150, 0.55)';
    crctx.beginPath();
    crctx.arc(bx, by, br, 0, Math.PI * 2);
    crctx.fill();
    crctx.fillStyle = 'rgba(205, 110, 0, 0.35)';
    crctx.beginPath();
    crctx.arc(bx + 2, by + 2, br * 0.55, 0, Math.PI * 2);
    crctx.fill();
  }
  const cheeseRiver = finalizeTexture(cheeseRiverCanvas, renderer, true, 1.5, 2);

  // 5. Swiss Cheese Rind / Wedge Texture
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 256;
  csCanvas.height = 256;
  const csctx = csCanvas.getContext('2d')!;
  csctx.fillStyle = '#ffc928';
  csctx.fillRect(0, 0, 256, 256);
  const holes = [
    [48, 60, 22],
    [172, 48, 16],
    [120, 134, 28],
    [206, 178, 20],
    [52, 204, 18],
    [142, 222, 12],
    [220, 96, 11],
  ];
  for (const [hx, hy, hr] of holes) {
    const hg = csctx.createRadialGradient(hx - hr * 0.25, hy - hr * 0.25, 2, hx, hy, hr);
    hg.addColorStop(0, '#c87700');
    hg.addColorStop(0.75, '#e29804');
    hg.addColorStop(1, '#f4b50f');
    csctx.fillStyle = hg;
    csctx.beginPath();
    csctx.arc(hx, hy, hr, 0, Math.PI * 2);
    csctx.fill();
  }
  const cheeseSkin = finalizeTexture(csCanvas, renderer, true, 1, 1);

  // 6. Conveyor Belts (Outbound boost green vs Return hazard red/amber)
  const makeConveyor = (accent: string, dir: 1 | -1) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, 256, 256);
    // Horizontal tread ribs
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = '#3b414b';
      ctx.fillRect(0, y, 256, 10);
    }
    // Glowing chevrons
    ctx.strokeStyle = accent;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let y = 32; y < 256; y += 84) {
      ctx.beginPath();
      if (dir === 1) {
        ctx.moveTo(48, y + 36);
        ctx.lineTo(128, y - 8);
        ctx.lineTo(208, y + 36);
      } else {
        ctx.moveTo(48, y - 8);
        ctx.lineTo(128, y + 36);
        ctx.lineTo(208, y - 8);
      }
      ctx.stroke();
    }
    return finalizeTexture(c, renderer, true, 1, 3);
  };
  const conveyorOutbound = makeConveyor('#38d39f', 1);
  // Keep exact same arrow orientation on return — only color changes to coral-red!
  const conveyorReturn = makeConveyor('#ff6b4a', 1);

  // 7. Cutting Board Platform Texture
  const cbCanvas = document.createElement('canvas');
  cbCanvas.width = 256;
  cbCanvas.height = 256;
  const cbctx = cbCanvas.getContext('2d')!;
  cbctx.fillStyle = '#e4c295';
  cbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    cbctx.fillStyle = i % 2 === 0 ? 'rgba(182,130,72,0.22)' : 'rgba(255,244,225,0.22)';
    cbctx.fillRect(i * 42.6, 0, 42.6, 256);
  }
  cbctx.strokeStyle = '#9c6c3b';
  cbctx.lineWidth = 14;
  cbctx.strokeRect(10, 10, 236, 236);
  const cuttingBoard = finalizeTexture(cbCanvas, renderer, true, 1, 1);

  // 8. Soft Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shctx = shCanvas.getContext('2d')!;
  const sg = shctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sg.addColorStop(0, 'rgba(30, 18, 8, 0.55)');
  sg.addColorStop(0.55, 'rgba(30, 18, 8, 0.25)');
  sg.addColorStop(1, 'rgba(30, 18, 8, 0.0)');
  shctx.fillStyle = sg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shCanvas, renderer, true, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Aged Weathered Attic Floorboards (dusty dark walnut/cedar planks + knots + nails)
  const atticCanvas = document.createElement('canvas');
  atticCanvas.width = 512;
  atticCanvas.height = 512;
  const actx = atticCanvas.getContext('2d')!;
  const aPlanks = 6;
  const aW = 512 / aPlanks;
  const aTones = ['#6f523a', '#644832', '#7a5a40', '#5e432e', '#73553c', '#694c35'];
  for (let i = 0; i < aPlanks; i++) {
    actx.fillStyle = aTones[i % aTones.length];
    actx.fillRect(i * aW, 0, aW, 512);
    // Rough dry grain streaks
    for (let g = 0; g < 34; g++) {
      actx.strokeStyle = g % 3 === 0 ? 'rgba(38,24,14,0.28)' : 'rgba(205,178,142,0.12)';
      actx.lineWidth = 1 + (g % 2);
      const gx = i * aW + ((g * 17) % aW);
      actx.beginPath();
      actx.moveTo(gx, 0);
      actx.bezierCurveTo(gx + Math.sin(g) * 5, 170, gx - Math.cos(g) * 5, 340, gx, 512);
      actx.stroke();
    }
    // Wood knot
    const ky = (i * 137 + 90) % 440 + 36;
    const kx = i * aW + aW * 0.45;
    actx.strokeStyle = 'rgba(36,22,12,0.42)';
    actx.lineWidth = 2;
    actx.beginPath();
    actx.ellipse(kx, ky, 9, 16, 0.15, 0, Math.PI * 2);
    actx.stroke();
    // Dusty edge buildup & dark plank seam gap
    actx.fillStyle = 'rgba(218,205,186,0.10)';
    actx.fillRect(i * aW + 3, 0, 10, 512);
    actx.fillStyle = 'rgba(24,15,9,0.72)';
    actx.fillRect(i * aW, 0, 4, 512);
    // Horizontal cross-joints & iron nails
    const jY = (i * 173 + 64) % 440 + 36;
    actx.fillStyle = 'rgba(24,15,9,0.62)';
    actx.fillRect(i * aW, jY, aW, 3);
    actx.fillStyle = '#2d241e';
    for (const nx of [14, aW - 14]) {
      actx.beginPath();
      actx.arc(i * aW + nx, jY - 12, 3, 0, Math.PI * 2);
      actx.arc(i * aW + nx, jY + 12, 3, 0, Math.PI * 2);
      actx.fill();
    }
  }
  const atticWood = finalizeTexture(atticCanvas, renderer, true, 1, 22);

  // 10. Translucent Lacy Spiderweb (for hanging rafters & corners)
  const cwCanvas = document.createElement('canvas');
  cwCanvas.width = 512;
  cwCanvas.height = 512;
  const cw = cwCanvas.getContext('2d')!;
  cw.clearRect(0, 0, 512, 512);
  const cx = 64;
  const cy = 64;
  const spokes = 11;
  cw.strokeStyle = 'rgba(242, 238, 228, 0.78)';
  cw.lineCap = 'round';
  for (let s = 0; s < spokes; s++) {
    const ang = (s / (spokes - 1)) * (Math.PI * 0.56);
    cw.lineWidth = 2.6;
    cw.beginPath();
    cw.moveTo(cx, cy);
    cw.lineTo(cx + Math.cos(ang) * 440, cy + Math.sin(ang) * 440);
    cw.stroke();
  }
  for (let r = 48; r <= 410; r += 44) {
    cw.lineWidth = 1.9;
    cw.strokeStyle = `rgba(235, 230, 218, ${0.72 - r * 0.0009})`;
    for (let s = 0; s < spokes - 1; s++) {
      const a0 = (s / (spokes - 1)) * (Math.PI * 0.56);
      const a1 = ((s + 1) / (spokes - 1)) * (Math.PI * 0.56);
      const x0 = cx + Math.cos(a0) * r;
      const y0 = cy + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r;
      const y1 = cy + Math.sin(a1) * r;
      const mx = cx + Math.cos((a0 + a1) * 0.5) * (r * 0.87);
      const my = cy + Math.sin((a0 + a1) * 0.5) * (r * 0.87);
      cw.beginPath();
      cw.moveTo(x0, y0);
      cw.quadraticCurveTo(mx, my, x1, y1);
      cw.stroke();
    }
  }
  const cobweb = finalizeTexture(cwCanvas, renderer, true, 1, 1);
  cobweb.wrapS = THREE.ClampToEdgeWrapping;
  cobweb.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Sticky Floor Spiderweb Mat (for attic slow zone replacing cheese river)
  const wmCanvas = document.createElement('canvas');
  wmCanvas.width = 512;
  wmCanvas.height = 512;
  const wm = wmCanvas.getContext('2d')!;
  wm.fillStyle = '#382a22';
  wm.fillRect(0, 0, 512, 512);
  // Subtle dark plank slats underneath
  for (let i = 0; i < 6; i++) {
    wm.fillStyle = i % 2 === 0 ? 'rgba(84,62,48,0.6)' : 'rgba(54,38,28,0.6)';
    wm.fillRect(i * 86, 0, 82, 512);
  }
  // Radial sticky silver-white web centers
  const drawWebPatch = (px: number, py: number, maxR: number, rays: number) => {
    wm.strokeStyle = 'rgba(240, 236, 226, 0.85)';
    wm.lineWidth = 3.2;
    for (let s = 0; s < rays; s++) {
      const a = (s / rays) * Math.PI * 2;
      wm.beginPath();
      wm.moveTo(px, py);
      wm.lineTo(px + Math.cos(a) * maxR, py + Math.sin(a) * maxR);
      wm.stroke();
    }
    for (let r = 24; r < maxR; r += 26) {
      wm.lineWidth = 2.3;
      wm.strokeStyle = 'rgba(225, 222, 212, 0.72)';
      wm.beginPath();
      for (let s = 0; s <= rays; s++) {
        const a0 = (s / rays) * Math.PI * 2;
        const a1 = ((s + 1) / rays) * Math.PI * 2;
        const x0 = px + Math.cos(a0) * r;
        const y0 = py + Math.sin(a0) * r;
        const x1 = px + Math.cos(a1) * r;
        const y1 = py + Math.sin(a1) * r;
        const mx = px + Math.cos((a0 + a1) * 0.5) * r * 0.86;
        const my = py + Math.sin((a0 + a1) * 0.5) * r * 0.86;
        if (s === 0) wm.moveTo(x0, y0);
        wm.quadraticCurveTo(mx, my, x1, y1);
      }
      wm.stroke();
    }
  };
  drawWebPatch(170, 180, 185, 12);
  drawWebPatch(360, 340, 170, 10);
  const atticWebMat = finalizeTexture(wmCanvas, renderer, true, 1.2, 1.8);

  // 12. Pastel Foam Interlocking Playmat Tiles (Kids' Room floor)
  const kmCanvas = document.createElement('canvas');
  kmCanvas.width = 512;
  kmCanvas.height = 512;
  const km = kmCanvas.getContext('2d')!;
  const tilePalette = ['#ffe4a3', '#b8e8d8', '#bdddf7', '#ffc8c2'];
  for (let ry = 0; ry < 2; ry++) {
    for (let rx = 0; rx < 2; rx++) {
      km.fillStyle = tilePalette[(ry * 2 + rx) % tilePalette.length];
      km.fillRect(rx * 256, ry * 256, 256, 256);
      // Soft inner bevel & subtle foam dot texture
      km.strokeStyle = 'rgba(255,255,255,0.42)';
      km.lineWidth = 6;
      km.strokeRect(rx * 256 + 6, ry * 256 + 6, 244, 244);
      km.fillStyle = 'rgba(90,72,58,0.06)';
      for (let dy = 24; dy < 248; dy += 28) {
        for (let dx = 24; dx < 248; dx += 28) {
          km.fillRect(rx * 256 + dx, ry * 256 + dy, 4, 4);
        }
      }
      // Dark seam border
      km.strokeStyle = 'rgba(110,92,76,0.28)';
      km.lineWidth = 5;
      km.strokeRect(rx * 256 + 2, ry * 256 + 2, 252, 252);
    }
  }
  const kidsMat = finalizeTexture(kmCanvas, renderer, true, 1.5, 22);

  // 13. Glossy Spilled Paint / Slime Puddle (Kids' Room slow zone)
  const ksCanvas = document.createElement('canvas');
  ksCanvas.width = 512;
  ksCanvas.height = 512;
  const ks = ksCanvas.getContext('2d')!;
  const ksGrad = ks.createLinearGradient(0, 0, 512, 512);
  ksGrad.addColorStop(0, '#ff6ea8');
  ksGrad.addColorStop(0.5, '#68d5d0');
  ksGrad.addColorStop(1, '#ffd15c');
  ks.fillStyle = ksGrad;
  ks.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    const bx = ((i * 89) % 440) + 36;
    const by = ((i * 131) % 440) + 36;
    const br = 14 + (i % 4) * 8;
    ks.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.34)' : 'rgba(255,112,166,0.32)';
    ks.beginPath();
    ks.arc(bx, by, br, 0, Math.PI * 2);
    ks.fill();
  }
  const kidsSlime = finalizeTexture(ksCanvas, renderer, true, 1.2, 1.5);

  // 14. Weathered Concrete Shed Floor with subtle oil speckles & yellow safety stripes
  const scCanvas = document.createElement('canvas');
  scCanvas.width = 512;
  scCanvas.height = 512;
  const sc = scCanvas.getContext('2d')!;
  sc.fillStyle = '#6c7379';
  sc.fillRect(0, 0, 512, 512);
  // Subtle aggregate speckles
  for (let i = 0; i < 320; i++) {
    const sx = (i * 73 + 17) % 512;
    const sy = (i * 149 + 41) % 512;
    const sz = 2 + (i % 4);
    sc.fillStyle = i % 3 === 0 ? 'rgba(42,46,50,0.35)' : 'rgba(182,188,194,0.22)';
    sc.fillRect(sx, sy, sz, sz);
  }
  // Expansion joint grid
  sc.strokeStyle = 'rgba(34,38,42,0.52)';
  sc.lineWidth = 5;
  sc.strokeRect(2, 2, 508, 508);
  sc.beginPath();
  sc.moveTo(0, 256);
  sc.lineTo(512, 256);
  sc.stroke();
  // Hairline crack
  sc.strokeStyle = 'rgba(30,34,38,0.42)';
  sc.lineWidth = 2;
  sc.beginPath();
  sc.moveTo(110, 80);
  sc.lineTo(148, 134);
  sc.lineTo(132, 198);
  sc.lineTo(164, 240);
  sc.stroke();
  // Painted yellow edge lines inside slab
  sc.fillStyle = '#d9a928';
  sc.fillRect(10, 0, 14, 512);
  sc.fillRect(488, 0, 14, 512);
  const storageConcrete = finalizeTexture(scCanvas, renderer, true, 1, 20);

  // 15. Dark Iridescent Oil / Grease Slick (Storage Room slow zone)
  const soCanvas = document.createElement('canvas');
  soCanvas.width = 512;
  soCanvas.height = 512;
  const so = soCanvas.getContext('2d')!;
  so.fillStyle = '#1b1e22';
  so.fillRect(0, 0, 512, 512);
  const rainbow = ['rgba(80,170,210,0.26)', 'rgba(148,88,196,0.24)', 'rgba(72,188,136,0.24)', 'rgba(218,162,72,0.18)'];
  for (let i = 0; i < 12; i++) {
    so.strokeStyle = rainbow[i % rainbow.length];
    so.lineWidth = 18 + (i % 3) * 10;
    so.beginPath();
    const y0 = (i * 44) % 512;
    so.moveTo(0, y0);
    so.bezierCurveTo(170, y0 + 36, 340, y0 - 36, 512, y0);
    so.stroke();
  }
  const storageOil = finalizeTexture(soCanvas, renderer, true, 1.2, 1.5);

  // 16. Shrine Cobblestone Path (Summer Festival)
  const msCanvas = document.createElement('canvas');
  msCanvas.width = 512;
  msCanvas.height = 512;
  const ms = msCanvas.getContext('2d')!;
  ms.fillStyle = '#3a3734';
  ms.fillRect(0, 0, 512, 512);
  const stoneTones = ['#78726c', '#6e6863', '#817b74', '#66605a'];
  for (let row = 0; row < 4; row++) {
    const off = row % 2 === 0 ? 0 : 64;
    for (let col = -1; col < 5; col++) {
      ms.fillStyle = stoneTones[(row * 3 + col + 4) % stoneTones.length];
      ms.fillRect(col * 128 + off + 6, row * 128 + 6, 116, 116);
      ms.strokeStyle = 'rgba(255,244,225,0.12)';
      ms.lineWidth = 4;
      ms.strokeRect(col * 128 + off + 10, row * 128 + 10, 108, 108);
    }
  }
  // Subtle warm lantern-lit edge trim
  ms.fillStyle = '#a33b2e';
  ms.fillRect(0, 0, 16, 512);
  ms.fillRect(496, 0, 16, 512);
  const matsuriStone = finalizeTexture(msCanvas, renderer, true, 1, 20);

  // 17. Goldfish-Scooping Water Basin (Summer Festival slow zone)
  const mwCanvas = document.createElement('canvas');
  mwCanvas.width = 512;
  mwCanvas.height = 512;
  const mw = mwCanvas.getContext('2d')!;
  const mwGrad = mw.createLinearGradient(0, 0, 512, 512);
  mwGrad.addColorStop(0, '#1f6f9f');
  mwGrad.addColorStop(0.5, '#2fa3c9');
  mwGrad.addColorStop(1, '#1c5f8a');
  mw.fillStyle = mwGrad;
  mw.fillRect(0, 0, 512, 512);
  // Shimmering water ripples
  mw.strokeStyle = 'rgba(210,248,255,0.34)';
  mw.lineWidth = 4;
  for (let i = 0; i < 10; i++) {
    const rx = ((i * 97) % 420) + 46;
    const ry = ((i * 139) % 420) + 46;
    mw.beginPath();
    mw.arc(rx, ry, 24 + (i % 3) * 14, 0, Math.PI * 2);
    mw.stroke();
  }
  // Cute tiny orange goldfish silhouettes swimming underneath
  for (let f = 0; f < 9; f++) {
    const fx = ((f * 113) % 420) + 46;
    const fy = ((f * 179) % 420) + 46;
    mw.fillStyle = f % 3 === 0 ? '#ff4d2e' : f % 3 === 1 ? '#ff9f1c' : '#fff5e0';
    mw.beginPath();
    mw.ellipse(fx, fy, 16, 8, f * 0.8, 0, Math.PI * 2);
    mw.fill();
  }
  const matsuriWater = finalizeTexture(mwCanvas, renderer, true, 1.2, 1.5);

  // 18. Sparkling Mint-White Ceramic Mosaic Tile (Giant Bathroom)
  const btCanvas = document.createElement('canvas');
  btCanvas.width = 512;
  btCanvas.height = 512;
  const bt = btCanvas.getContext('2d')!;
  bt.fillStyle = '#c8dede';
  bt.fillRect(0, 0, 512, 512);
  const btColors = ['#f6fcfc', '#e0f4f4', '#cdeced', '#f0fafa'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      bt.fillStyle = btColors[(r + c) % btColors.length];
      bt.fillRect(c * 128 + 5, r * 128 + 5, 118, 118);
      bt.strokeStyle = 'rgba(255,255,255,0.65)';
      bt.lineWidth = 3;
      bt.strokeRect(c * 128 + 8, r * 128 + 8, 112, 112);
    }
  }
  const bathroomTile = finalizeTexture(btCanvas, renderer, true, 1.5, 22);

  // 19. Soapy Bubble Foam Bath Puddle (Giant Bathroom slow zone)
  const bfCanvas = document.createElement('canvas');
  bfCanvas.width = 512;
  bfCanvas.height = 512;
  const bf = bfCanvas.getContext('2d')!;
  bf.fillStyle = '#7ad1df';
  bf.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 42; i++) {
    const bx = ((i * 79) % 480) + 16;
    const by = ((i * 127) % 480) + 16;
    const br = 18 + (i % 5) * 10;
    const g = bf.createRadialGradient(bx - br * 0.25, by - br * 0.25, 2, bx, by, br);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.75, 'rgba(225,248,255,0.68)');
    g.addColorStop(1, 'rgba(130,210,235,0.1)');
    bf.fillStyle = g;
    bf.beginPath();
    bf.arc(bx, by, br, 0, Math.PI * 2);
    bf.fill();
  }
  const bathroomFoam = finalizeTexture(bfCanvas, renderer, true, 1.2, 1.5);

  // 20. Mossy Cracked Graveyard Cobblestone (Mouse Graveyard)
  const gsCanvas = document.createElement('canvas');
  gsCanvas.width = 512;
  gsCanvas.height = 512;
  const gs = gsCanvas.getContext('2d')!;
  gs.fillStyle = '#1b1d22';
  gs.fillRect(0, 0, 512, 512);
  const gsTones = ['#383d46', '#2e333c', '#3c4248', '#2f3a36', '#43454e'];
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 9; col++) {
      const x = col * 64 + offset;
      const y = row * 64;
      gs.fillStyle = gsTones[(row * 5 + col + 10) % gsTones.length];
      gs.fillRect(x + 3, y + 3, 58, 58);
      // Eerie mossy crevice accents
      if ((row + col * 3) % 4 === 0) {
        gs.fillStyle = 'rgba(72, 112, 74, 0.36)';
        gs.fillRect(x + 2, y + 54, 52, 8);
      }
      // Subtle crack line
      if ((row * 3 + col) % 5 === 0) {
        gs.strokeStyle = 'rgba(14, 14, 18, 0.65)';
        gs.lineWidth = 2;
        gs.beginPath();
        gs.moveTo(x + 12, y + 12);
        gs.lineTo(x + 32, y + 34);
        gs.lineTo(x + 48, y + 48);
        gs.stroke();
      }
    }
  }
  const graveStone = finalizeTexture(gsCanvas, renderer, true, 1.5, 22);

  // 21. Cursed Eerie Mire Puddle (Mouse Graveyard slow zone)
  const gmCanvas = document.createElement('canvas');
  gmCanvas.width = 512;
  gmCanvas.height = 512;
  const gm = gmCanvas.getContext('2d')!;
  const gmGrad = gm.createLinearGradient(0, 0, 512, 512);
  gmGrad.addColorStop(0, '#1e3a28');
  gmGrad.addColorStop(0.5, '#2b5438');
  gmGrad.addColorStop(1, '#1a2c2e');
  gm.fillStyle = gmGrad;
  gm.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 22; i++) {
    const bx = ((i * 89) % 460) + 26;
    const by = ((i * 131) % 460) + 26;
    const br = 12 + (i % 4) * 11;
    const g = gm.createRadialGradient(bx, by, 2, bx, by, br);
    g.addColorStop(0, 'rgba(162, 255, 138, 0.55)');
    g.addColorStop(0.6, 'rgba(72, 168, 96, 0.3)');
    g.addColorStop(1, 'rgba(20, 48, 30, 0)');
    gm.fillStyle = g;
    gm.beginPath();
    gm.arc(bx, by, br, 0, Math.PI * 2);
    gm.fill();
  }
  const graveMire = finalizeTexture(gmCanvas, renderer, true, 1.2, 1.5);

  // 22. Glossy Supermarket Linoleum Floor
  const mfCanvas = document.createElement('canvas');
  mfCanvas.width = 512;
  mfCanvas.height = 512;
  const mf = mfCanvas.getContext('2d')!;
  mf.fillStyle = '#dde3e8';
  mf.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      mf.fillStyle = (r + c) % 2 === 0 ? '#f4f6f8' : '#e4eaee';
      mf.fillRect(c * 128 + 2, r * 128 + 2, 124, 124);
      // Light terrazzo speckles
      for (let s = 0; s < 14; s++) {
        mf.fillStyle = s % 2 === 0 ? 'rgba(130, 148, 162, 0.25)' : 'rgba(255, 255, 255, 0.45)';
        const sx = c * 128 + ((s * 37 + r * 19) % 114) + 7;
        const sy = r * 128 + ((s * 59 + c * 23) % 114) + 7;
        mf.fillRect(sx, sy, 4, 4);
      }
    }
  }
  // Subtle crisp red/teal supermarket aisle accent stripes along edges
  mf.fillStyle = '#e25a4d';
  mf.fillRect(0, 0, 14, 512);
  mf.fillRect(498, 0, 14, 512);
  const marketFloor = finalizeTexture(mfCanvas, renderer, true, 1.0, 20);

  // 23. Sticky Spilled Juice Puddle (Supermarket slow zone)
  const mkSpillCanvas = document.createElement('canvas');
  mkSpillCanvas.width = 512;
  mkSpillCanvas.height = 512;
  const mks = mkSpillCanvas.getContext('2d')!;
  mks.fillStyle = '#e86f1c';
  mks.fillRect(0, 0, 512, 512);
  const mksGrad = mks.createRadialGradient(256, 256, 24, 256, 256, 290);
  mksGrad.addColorStop(0, '#ffa929');
  mksGrad.addColorStop(0.65, '#f07119');
  mksGrad.addColorStop(1, '#c94c14');
  mks.fillStyle = mksGrad;
  mks.fillRect(0, 0, 512, 512);
  // Glossy specular pool droplets
  for (let i = 0; i < 18; i++) {
    const dx = ((i * 97) % 440) + 36;
    const dy = ((i * 151) % 440) + 36;
    const dr = 14 + (i % 4) * 9;
    mks.fillStyle = 'rgba(255, 240, 200, 0.34)';
    mks.beginPath();
    mks.ellipse(dx, dy, dr, dr * 0.55, 0.3, 0, Math.PI * 2);
    mks.fill();
  }
  const marketSpill = finalizeTexture(mkSpillCanvas, renderer, true, 1.2, 1.5);

  // 24. Pastel Festive Theme Park Brick Promenade (Amusement Park)
  const amBrickCanvas = document.createElement('canvas');
  amBrickCanvas.width = 512;
  amBrickCanvas.height = 512;
  const amb = amBrickCanvas.getContext('2d')!;
  amb.fillStyle = '#e7d7c8';
  amb.fillRect(0, 0, 512, 512);
  const ambColors = ['#f6e4d5', '#edd0be', '#f7dfd0', '#e3c8d4', '#f8ebd2'];
  for (let row = 0; row < 8; row++) {
    const off = row % 2 === 0 ? 0 : 32;
    for (let col = -1; col < 9; col++) {
      amb.fillStyle = ambColors[(row * 3 + col + 10) % ambColors.length];
      amb.fillRect(col * 64 + off + 3, row * 64 + 3, 58, 58);
    }
  }
  // Cheerful carnival gold-trim side borders
  amb.fillStyle = '#f5b301';
  amb.fillRect(0, 0, 14, 512);
  amb.fillRect(498, 0, 14, 512);
  const amusementBrick = finalizeTexture(amBrickCanvas, renderer, true, 1.0, 22);

  // 25. Sticky Pink Cotton-Candy Syrup Puddle (Amusement Park slow zone)
  const amSyrupCanvas = document.createElement('canvas');
  amSyrupCanvas.width = 512;
  amSyrupCanvas.height = 512;
  const ams = amSyrupCanvas.getContext('2d')!;
  const amsGrad = ams.createRadialGradient(256, 256, 24, 256, 256, 290);
  amsGrad.addColorStop(0, '#ff99cc');
  amsGrad.addColorStop(0.65, '#ff5c9e');
  amsGrad.addColorStop(1, '#d6337b');
  ams.fillStyle = amsGrad;
  ams.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 20; i++) {
    const px = ((i * 83) % 440) + 36;
    const py = ((i * 137) % 440) + 36;
    const pr = 12 + (i % 4) * 9;
    ams.fillStyle = i % 2 === 0 ? 'rgba(255, 245, 252, 0.52)' : 'rgba(255, 224, 110, 0.36)';
    ams.beginPath();
    ams.arc(px, py, pr, 0, Math.PI * 2);
    ams.fill();
  }
  const amusementSyrup = finalizeTexture(amSyrupCanvas, renderer, true, 1.2, 1.5);

  // 26. F1 Circuit Tarmac with Alternating Red-White Rumble Curbs & Dashed Lane Markings
  const f1TrackCanvas = document.createElement('canvas');
  f1TrackCanvas.width = 512;
  f1TrackCanvas.height = 512;
  const f1c = f1TrackCanvas.getContext('2d')!;
  f1c.fillStyle = '#2c313b';
  f1c.fillRect(0, 0, 512, 512);
  // Subtle coarse racing tarmac grain
  for (let i = 0; i < 480; i++) {
    const gx = (i * 73) % 512;
    const gy = (i * 139) % 512;
    f1c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.12)';
    f1c.fillRect(gx, gy, 3, 3);
  }
  // Subtle tire rubber racing groove lines
  f1c.fillStyle = 'rgba(12, 14, 18, 0.24)';
  f1c.fillRect(110, 0, 32, 512);
  f1c.fillRect(240, 0, 32, 512);
  f1c.fillRect(370, 0, 32, 512);
  // Crisp dashed white lane dividers
  f1c.fillStyle = 'rgba(248, 250, 252, 0.85)';
  for (let y = 0; y < 512; y += 128) {
    f1c.fillRect(174, y + 18, 8, 68);
    f1c.fillRect(330, y + 18, 8, 68);
  }
  // Iconic alternating red & white rumble curbs on BOTH edges!
  for (let y = 0; y < 512; y += 64) {
    f1c.fillStyle = (y / 64) % 2 === 0 ? '#e62e2e' : '#f8f9fa';
    f1c.fillRect(0, y, 28, 64);
    f1c.fillRect(484, y, 28, 64);
  }
  // Crisp white edge lines inside curbs
  f1c.fillStyle = '#f8f9fa';
  f1c.fillRect(28, 0, 6, 512);
  f1c.fillRect(478, 0, 6, 512);
  const f1Asphalt = finalizeTexture(f1TrackCanvas, renderer, true, 1.0, 26);

  // 27. Glossy Crystalline Glacier Ice Runway (Stage 14 Ice World)
  const iceSurfCanvas = document.createElement('canvas');
  iceSurfCanvas.width = 512;
  iceSurfCanvas.height = 512;
  const ic = iceSurfCanvas.getContext('2d')!;
  const icGrad = ic.createLinearGradient(0, 0, 512, 512);
  icGrad.addColorStop(0, '#c8efff');
  icGrad.addColorStop(0.5, '#e8faff');
  icGrad.addColorStop(1, '#a9e2fc');
  ic.fillStyle = icGrad;
  ic.fillRect(0, 0, 512, 512);
  // Crisp white diagonal glossy sheen bands
  ic.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (let i = -2; i < 6; i++) {
    ic.beginPath();
    ic.moveTo(i * 120, 0);
    ic.lineTo(i * 120 + 48, 0);
    ic.lineTo(i * 120 + 180, 512);
    ic.lineTo(i * 120 + 132, 512);
    ic.closePath();
    ic.fill();
  }
  // Subtle frost fracture hairlines
  ic.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ic.lineWidth = 2;
  for (let k = 0; k < 10; k++) {
    const sx = (k * 97) % 480;
    const sy = (k * 131) % 480;
    ic.beginPath();
    ic.moveTo(sx, sy);
    ic.lineTo(sx + 28, sy + 22);
    ic.lineTo(sx + 18, sy + 52);
    ic.stroke();
  }
  // Snowy frost trim edges
  ic.fillStyle = '#f8fdff';
  ic.fillRect(0, 0, 18, 512);
  ic.fillRect(494, 0, 18, 512);
  const iceSurface = finalizeTexture(iceSurfCanvas, renderer, true, 1.0, 22);

  // 28. Freezing Icy Water Crevice Puddle (Stage 14 slow zone)
  const icePoolCanvas = document.createElement('canvas');
  icePoolCanvas.width = 512;
  icePoolCanvas.height = 512;
  const ip = icePoolCanvas.getContext('2d')!;
  const ipGrad = ip.createLinearGradient(0, 0, 512, 512);
  ipGrad.addColorStop(0, '#13507a');
  ipGrad.addColorStop(0.5, '#1d73a3');
  ipGrad.addColorStop(1, '#103e66');
  ip.fillStyle = ipGrad;
  ip.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    const fx = ((i * 89) % 440) + 36;
    const fy = ((i * 149) % 440) + 36;
    ip.fillStyle = 'rgba(218, 246, 255, 0.45)';
    ip.beginPath();
    ip.ellipse(fx, fy, 26 + (i % 3) * 14, 14 + (i % 2) * 8, i * 0.4, 0, Math.PI * 2);
    ip.fill();
  }
  const iceSlush = finalizeTexture(icePoolCanvas, renderer, true, 1.2, 1.5);

  // 29. Tropical Jungle Dirt & Mossy Trail (Stage 15)
  const jgDirtCanvas = document.createElement('canvas');
  jgDirtCanvas.width = 512;
  jgDirtCanvas.height = 512;
  const jd = jgDirtCanvas.getContext('2d')!;
  jd.fillStyle = '#6c4d2d';
  jd.fillRect(0, 0, 512, 512);
  // Warm packed earth streaks
  for (let i = 0; i < 65; i++) {
    const dx = (i * 73) % 512;
    const dy = (i * 139) % 512;
    jd.fillStyle = i % 3 === 0 ? 'rgba(132, 95, 52, 0.36)' : i % 3 === 1 ? 'rgba(64, 42, 20, 0.32)' : 'rgba(92, 118, 48, 0.28)';
    jd.beginPath();
    jd.ellipse(dx, dy, 16 + (i % 5) * 8, 12 + (i % 4) * 6, i * 0.6, 0, Math.PI * 2);
    jd.fill();
  }
  // Scattered tiny pebbles & fallen leaves
  for (let i = 0; i < 42; i++) {
    const px = (i * 113 + 27) % 480 + 16;
    const py = (i * 89 + 41) % 480 + 16;
    jd.fillStyle = i % 4 === 0 ? '#4d8a32' : i % 4 === 1 ? '#8fa644' : '#9c8b75';
    jd.beginPath();
    jd.ellipse(px, py, 5 + (i % 4) * 2, 3 + (i % 2) * 2, i * 0.9, 0, Math.PI * 2);
    jd.fill();
  }
  // Lush mossy trim borders on both sides of trail
  const jgEdgeL = jd.createLinearGradient(0, 0, 54, 0);
  jgEdgeL.addColorStop(0, '#2d5c22');
  jgEdgeL.addColorStop(1, 'rgba(45, 92, 34, 0)');
  jd.fillStyle = jgEdgeL;
  jd.fillRect(0, 0, 54, 512);
  const jgEdgeR = jd.createLinearGradient(458, 0, 512, 0);
  jgEdgeR.addColorStop(0, 'rgba(45, 92, 34, 0)');
  jgEdgeR.addColorStop(1, '#2d5c22');
  jd.fillStyle = jgEdgeR;
  jd.fillRect(458, 0, 54, 512);
  const jungleDirt = finalizeTexture(jgDirtCanvas, renderer, true, 1.0, 24);

  // 30. Jungle Mud Swamp Slow Zone (Stage 15)
  const jgMudCanvas = document.createElement('canvas');
  jgMudCanvas.width = 512;
  jgMudCanvas.height = 512;
  const jm = jgMudCanvas.getContext('2d')!;
  const jmGrad = jm.createLinearGradient(0, 0, 512, 512);
  jmGrad.addColorStop(0, '#3a2b17');
  jmGrad.addColorStop(0.5, '#4b381e');
  jmGrad.addColorStop(1, '#2e2212');
  jm.fillStyle = jmGrad;
  jm.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 20; i++) {
    const mx = ((i * 97) % 440) + 36;
    const my = ((i * 151) % 440) + 36;
    jm.fillStyle = i % 2 === 0 ? 'rgba(92, 118, 42, 0.34)' : 'rgba(26, 18, 8, 0.42)';
    jm.beginPath();
    jm.ellipse(mx, my, 24 + (i % 4) * 14, 16 + (i % 3) * 10, i * 0.5, 0, Math.PI * 2);
    jm.fill();
  }
  const jungleMud = finalizeTexture(jgMudCanvas, renderer, true, 1.2, 1.6);

  // 31. Dilapidated Aged Tatami & Worn Wood Borders (Stage 16 - Old Japanese House)
  const ohTatamiCanvas = document.createElement('canvas');
  ohTatamiCanvas.width = 512;
  ohTatamiCanvas.height = 512;
  const ot = ohTatamiCanvas.getContext('2d')!;
  // Base aged straw yellow-brown
  ot.fillStyle = '#8b7b4f';
  ot.fillRect(0, 0, 512, 512);
  // Individual tatami mat grid (2 across, 2 tall)
  for (let my = 0; my < 2; my++) {
    for (let mx = 0; mx < 2; mx++) {
      const bx = mx * 256;
      const by = my * 256;
      ot.fillStyle = (mx + my) % 2 === 0 ? '#897a4f' : '#7b6c45';
      ot.fillRect(bx + 10, by + 10, 236, 236);
      // Woven igusa straw lines
      for (let line = 12; line < 244; line += 4) {
        ot.fillStyle = line % 8 === 0 ? 'rgba(58, 48, 28, 0.16)' : 'rgba(195, 178, 122, 0.12)';
        ot.fillRect(bx + 10, by + line, 236, 1.5);
      }
      // Damp eerie stains & age spots
      ot.fillStyle = 'rgba(42, 34, 22, 0.28)';
      ot.beginPath();
      ot.ellipse(bx + 80 + mx * 64, by + 110 + my * 42, 48, 32, 0.4, 0, Math.PI * 2);
      ot.fill();
      // Worn dark cloth heri border
      ot.strokeStyle = '#29221d';
      ot.lineWidth = 14;
      ot.strokeRect(bx + 7, by + 7, 242, 242);
      ot.strokeStyle = '#47362b';
      ot.lineWidth = 2;
      ot.strokeRect(bx + 14, by + 14, 228, 228);
    }
  }
  // Scuffed wood floorboards running along edges of corridor
  ot.fillStyle = '#33241a';
  ot.fillRect(0, 0, 28, 512);
  ot.fillRect(484, 0, 28, 512);
  ot.fillStyle = '#1f150f';
  ot.fillRect(28, 0, 3, 512);
  ot.fillRect(481, 0, 3, 512);
  const oldhouseTatami = finalizeTexture(ohTatamiCanvas, renderer, true, 1.0, 22);

  // 32. Haunted Dark Damp Floor / Ectoplasm Mire (Stage 16 slow zone)
  const ohMireCanvas = document.createElement('canvas');
  ohMireCanvas.width = 512;
  ohMireCanvas.height = 512;
  const om = ohMireCanvas.getContext('2d')!;
  const omGrad = om.createRadialGradient(256, 256, 24, 256, 256, 360);
  omGrad.addColorStop(0, '#3e215c');
  omGrad.addColorStop(0.55, '#1d1c2e');
  omGrad.addColorStop(1, '#120e17');
  om.fillStyle = omGrad;
  om.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 18; i++) {
    const ox = ((i * 83) % 440) + 36;
    const oy = ((i * 137) % 440) + 36;
    om.fillStyle = i % 2 === 0 ? 'rgba(110, 224, 200, 0.22)' : 'rgba(148, 86, 214, 0.28)';
    om.beginPath();
    om.ellipse(ox, oy, 28 + (i % 3) * 14, 15 + (i % 2) * 10, i * 0.7, 0, Math.PI * 2);
    om.fill();
  }
  const oldhouseMire = finalizeTexture(ohMireCanvas, renderer, true, 1.2, 1.5);

  // 33. Japanese Bathhouse Slate & Hinoki Drain Floor (Stage 17 - お風呂場)
  const ofFloorCanvas = document.createElement('canvas');
  ofFloorCanvas.width = 512;
  ofFloorCanvas.height = 512;
  const off = ofFloorCanvas.getContext('2d')!;
  off.fillStyle = '#536264';
  off.fillRect(0, 0, 512, 512);
  // Warm Japanese bath stone tile grid
  const ofTile = 64;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const shade = (tx + ty) % 2 === 0 ? '#5c6d6f' : '#4f5e60';
      off.fillStyle = shade;
      off.fillRect(tx * ofTile + 2, ty * ofTile + 2, ofTile - 4, ofTile - 4);
      // Subtle wet specular stone fleck
      off.fillStyle = 'rgba(220, 244, 242, 0.08)';
      off.fillRect(tx * ofTile + 6, ty * ofTile + 6, ofTile - 18, 6);
    }
  }
  // Hinoki cypress duckboard edge strips along both sides
  off.fillStyle = '#c89b62';
  off.fillRect(0, 0, 32, 512);
  off.fillRect(480, 0, 32, 512);
  off.fillStyle = '#8b6232';
  off.fillRect(32, 0, 4, 512);
  off.fillRect(476, 0, 4, 512);
  const ofuroFloor = finalizeTexture(ofFloorCanvas, renderer, true, 1.0, 24);

  // 34. Steamy Warm Aqua Bathwater & Soap Swirl Pool (Stage 17 slow zone)
  const ofPoolCanvas = document.createElement('canvas');
  ofPoolCanvas.width = 512;
  ofPoolCanvas.height = 512;
  const ofp = ofPoolCanvas.getContext('2d')!;
  const ofpGrad = ofp.createLinearGradient(0, 0, 512, 512);
  ofpGrad.addColorStop(0, '#58c0c4');
  ofpGrad.addColorStop(0.5, '#7de0db');
  ofpGrad.addColorStop(1, '#49aab0');
  ofp.fillStyle = ofpGrad;
  ofp.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24; i++) {
    const px = ((i * 89) % 440) + 36;
    const py = ((i * 137) % 440) + 36;
    ofp.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.56)' : 'rgba(220, 255, 250, 0.34)';
    ofp.beginPath();
    ofp.arc(px, py, 14 + (i % 4) * 9, 0, Math.PI * 2);
    ofp.fill();
  }
  const ofuroSteamPool = finalizeTexture(ofPoolCanvas, renderer, true, 1.2, 1.5);

  // 35. Warm Cedar Walk-In Closet Hardwood Floor (Stage 18 - クローゼット)
  const clWoodCanvas = document.createElement('canvas');
  clWoodCanvas.width = 512;
  clWoodCanvas.height = 512;
  const clw = clWoodCanvas.getContext('2d')!;
  const clPlankCount = 8;
  const clPlankW = 512 / clPlankCount;
  const clTones = ['#8b5a36', '#7e4f2d', '#986640', '#734728', '#8e5e38', '#9b6b45'];
  for (let i = 0; i < clPlankCount; i++) {
    clw.fillStyle = clTones[i % clTones.length];
    clw.fillRect(i * clPlankW, 0, clPlankW, 512);
    for (let g = 0; g < 22; g++) {
      clw.strokeStyle = g % 2 === 0 ? 'rgba(54, 28, 12, 0.22)' : 'rgba(235, 196, 150, 0.1)';
      clw.lineWidth = 1.5;
      const gx = i * clPlankW + ((g * 17) % clPlankW);
      clw.beginPath();
      clw.moveTo(gx, 0);
      clw.lineTo(gx + Math.sin(g) * 5, 512);
      clw.stroke();
    }
    clw.fillStyle = 'rgba(42, 22, 10, 0.45)';
    clw.fillRect(i * clPlankW, 0, 2, 512);
  }
  // Subtle cream runner carpet edge trim
  clw.fillStyle = '#e5d5bc';
  clw.fillRect(0, 0, 22, 512);
  clw.fillRect(490, 0, 22, 512);
  const closetWood = finalizeTexture(clWoodCanvas, renderer, true, 1.0, 22);

  // 36. Soft Tangled Fabric / Laundry Pile Slow Zone (Stage 18 slow zone)
  const clPileCanvas = document.createElement('canvas');
  clPileCanvas.width = 512;
  clPileCanvas.height = 512;
  const clp = clPileCanvas.getContext('2d')!;
  clp.fillStyle = '#384666';
  clp.fillRect(0, 0, 512, 512);
  const clothColors = ['#d96b6b', '#e6c57a', '#5f8fc4', '#86b89a', '#f2e8d5', '#a97bbd'];
  for (let i = 0; i < 28; i++) {
    clp.fillStyle = clothColors[i % clothColors.length];
    clp.globalAlpha = 0.78;
    const rx = ((i * 97) % 440) + 36;
    const ry = ((i * 143) % 440) + 36;
    clp.beginPath();
    clp.ellipse(rx, ry, 42 + (i % 4) * 16, 22 + (i % 3) * 12, i * 0.55, 0, Math.PI * 2);
    clp.fill();
  }
  clp.globalAlpha = 1;
  const closetLaundry = finalizeTexture(clPileCanvas, renderer, true, 1.2, 1.5);

  return {
    woodCounter,
    woodBump,
    subwayTile,
    cafeFloor,
    cheeseRiver,
    cheeseSkin,
    conveyorOutbound,
    conveyorReturn,
    cuttingBoard,
    contactShadow,
    atticWood,
    cobweb,
    atticWebMat,
    kidsMat,
    kidsSlime,
    storageConcrete,
    storageOil,
    matsuriStone,
    matsuriWater,
    bathroomTile,
    bathroomFoam,
    graveStone,
    graveMire,
    marketFloor,
    marketSpill,
    amusementBrick,
    amusementSyrup,
    f1Asphalt,
    iceSurface,
    iceSlush,
    jungleDirt,
    jungleMud,
    oldhouseTatami,
    oldhouseMire,
    ofuroFloor,
    ofuroSteamPool,
    closetWood,
    closetLaundry,
    dispose: () => {
      woodCounter.dispose();
      woodBump.dispose();
      subwayTile.dispose();
      cafeFloor.dispose();
      cheeseRiver.dispose();
      cheeseSkin.dispose();
      conveyorOutbound.dispose();
      conveyorReturn.dispose();
      cuttingBoard.dispose();
      contactShadow.dispose();
      atticWood.dispose();
      cobweb.dispose();
      atticWebMat.dispose();
      kidsMat.dispose();
      kidsSlime.dispose();
      storageConcrete.dispose();
      storageOil.dispose();
      matsuriStone.dispose();
      matsuriWater.dispose();
      bathroomTile.dispose();
      bathroomFoam.dispose();
      graveStone.dispose();
      graveMire.dispose();
      marketFloor.dispose();
      marketSpill.dispose();
      amusementBrick.dispose();
      amusementSyrup.dispose();
      f1Asphalt.dispose();
      iceSurface.dispose();
      iceSlush.dispose();
      jungleDirt.dispose();
      jungleMud.dispose();
      oldhouseTatami.dispose();
      oldhouseMire.dispose();
      ofuroFloor.dispose();
      ofuroSteamPool.dispose();
      closetWood.dispose();
      closetLaundry.dispose();
    },
  };
}
