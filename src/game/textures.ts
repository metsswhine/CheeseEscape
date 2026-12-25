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
  const conveyorReturn = makeConveyor('#ff6b4a', -1);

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
    },
  };
}
