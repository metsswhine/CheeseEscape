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
    },
  };
}
