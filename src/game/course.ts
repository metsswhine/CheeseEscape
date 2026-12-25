import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { COURSE_CONFIG } from './config';
import type { CourseObstacle } from './obstacles';
import type { ProceduralTextureSet } from './textures';
import type { ObstacleKind, StageId } from './types';

export interface BuiltCourse {
  group: THREE.Group;
  obstacles: CourseObstacle[];
  isUsingGLB: boolean;
  stageId: StageId;
  courseLength: number;
  laneX: readonly [number, number, number];
  wallHalfWidth: number;
  /** Returns world X center of the track at a given world Z (0 for straight Kitchen, S-curve for Living Room!) */
  getCenterX: (z: number) => number;
  startArch: THREE.Group;
  dustParticles: THREE.InstancedMesh;
  /** Real Grand Golden Cheese node inside the GLB (hidden on return!) */
  glbGrandCheese?: THREE.Group;
  /** Extracted clone of Grand Golden Cheese for temporary use when Cheese_v1.glb is empty */
  extractedCheeseTemplate?: THREE.Group;
  dispose: () => void;
}

const GLB_OBSTACLE_MAP: { kind: ObstacleKind; keys: string[]; solid: boolean }[] = [
  { kind: 'spoon', keys: ['spoon', 'スプーン'], solid: true },
  { kind: 'cup', keys: ['cup', 'mug', 'カップ', 'マグ'], solid: true },
  { kind: 'tomato', keys: ['tomato', 'トマト'], solid: true },
  { kind: 'conveyor', keys: ['conveyor belt', 'conveyor_belt', 'belt', 'コンベア'], solid: false },
  { kind: 'cheeseRoller', keys: ['cheese roller', 'roller', 'rollingpin', 'ローラー'], solid: true },
  { kind: 'hammer', keys: ['padded hammer', 'hammer', 'mallet', 'ハンマー'], solid: true },
  { kind: 'cheeseRiver', keys: ['cheese river', 'river', 'fondue', 'チーズの川', '川'], solid: false },
  { kind: 'platform', keys: ['stepping stone', 'platform', 'cookie', '足場', 'まな板'], solid: false },
  { kind: 'spring', keys: ['spring pad', 'spring', 'bounce', 'バネ'], solid: false },
  { kind: 'fan', keys: ['fan housing', 'fan', 'vent', 'blower', 'ファン'], solid: false },
];

/**
 * Builds the giant kitchen course either from the attached MouseKitchenCourse_v2.glb
 * (preserving its exact 1:1 proportions, materials, lanes, and real obstacle nodes!)
 * OR a high-craft procedural Pixar-style kitchen preview.
 */
export function buildKitchenCourse(
  courseGLTF: GLTF | null,
  textures: ProceduralTextureSet,
  stageId: StageId = 'kitchen',
): BuiltCourse {
  const group = new THREE.Group();
  group.name = stageId === 'living' ? 'living_course_root' : 'kitchen_course_root';
  const obstacles: CourseObstacle[] = [];

  if (stageId === 'classic') {
    return buildProceduralKitchen(group, obstacles, textures);
  }

  if (courseGLTF) {
    if (stageId === 'living') {
      return buildLivingRoomFromGLB(group, courseGLTF, obstacles, textures);
    }
    return buildFromGLB(group, courseGLTF, obstacles, textures);
  }

  return buildProceduralKitchen(group, obstacles, textures);
}

/** Crisp procedural glowing chevron texture: golden forward (boost) or crimson reverse (slow trap!) */
function createBoostPadTexture(isReturn = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isReturn ? '#2b0d0d' : '#24180c';
  ctx.fillRect(0, 0, 256, 512);

  // Side rails
  ctx.fillStyle = isReturn ? '#e03131' : '#f5a60a';
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(238, 0, 18, 512);

  // Bold stacked chevrons pointing forward (-Z -> -Y on UV)
  for (let i = 0; i < 4; i++) {
    const cy = 64 + i * 128;
    ctx.strokeStyle = isReturn
      ? (i % 2 === 0 ? '#ff4d4d' : '#ff922b')
      : (i % 2 === 0 ? '#ffe047' : '#ff8c2b');
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(46, cy + 36);
    ctx.lineTo(128, cy - 32);
    ctx.lineTo(210, cy + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function addSpeedBoostPad(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  boostMat: THREE.MeshStandardMaterial,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  id: string,
): void {
  const padGroup = new THREE.Group();
  padGroup.position.set(x, 0.032, z);
  const surface = new THREE.Mesh(
    new THREE.BoxGeometry(halfW * 2, 0.055, halfD * 2),
    boostMat,
  );
  surface.receiveShadow = true;
  padGroup.add(surface);

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xffd043,
    emissive: 0xff9800,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.65,
  });
  padGroup.userData.rimMat = rimMat;
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, halfD * 2 + 0.12), rimMat);
    rail.position.set(side * (halfW + 0.04), 0.02, 0);
    padGroup.add(rail);
  }
  group.add(padGroup);

  obstacles.push({
    id,
    kind: 'speedBoost',
    mesh: padGroup,
    baseX: x,
    baseY: 0.05,
    baseZ: z,
    currentX: x,
    currentY: 0.05,
    currentZ: z,
    halfW,
    halfH: 0.25,
    halfD,
    phaseOffset: 0,
    speed: 1,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    scrollMat: boostMat,
  });
}

function addTurboCheesePickup(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  cheeseMat: THREE.MeshStandardMaterial,
  x: number,
  z: number,
  id: string,
  phaseOffset: number,
): void {
  const holder = new THREE.Group();
  holder.position.set(x, 0.92, z);
  const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 6, 1, false, 0, Math.PI * 1.45), cheeseMat);
  wedge.rotation.z = Math.PI * 0.16;
  wedge.castShadow = true;
  holder.add(wedge);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.045, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.72 }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = -0.35;
  holder.add(halo);
  group.add(holder);

  obstacles.push({
    id,
    kind: 'turboCheese',
    mesh: holder,
    baseX: x,
    baseY: 0.92,
    baseZ: z,
    currentX: x,
    currentY: 0.92,
    currentZ: z,
    halfW: 0.72,
    halfH: 0.65,
    halfD: 0.72,
    phaseOffset,
    speed: 1,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    collectedOutbound: false,
    collectedReturn: false,
  });
}

/**
 * Builds Stage 2 from MouseLivingCourse.glb!
 * - Scales uniformly 1.75x for true miniature mouse-in-a-giant-living-room feel
 *   (coffee table underside becomes ~2.47m high and woven runner becomes ~6.12m wide!).
 * - Grounds the woven runner top surface at Y = 0.000 and START at Z = 0.000.
 * - Extracts the exact 169-point centerline ribbon from "CONTINUOUS RACE COURSE"
 *   so runners naturally hug the winding S-curve across the living room!
 * - Populates speed boost pads, turbo cheeses, spring pads, toy balls, toy blocks, and fan!
 */
function buildLivingRoomFromGLB(
  group: THREE.Group,
  courseGLTF: GLTF,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const model = courseGLTF.scene.clone(true);
  const LIVING_SCALE = 1.75;
  model.scale.setScalar(LIVING_SCALE);
  model.updateMatrixWorld(true);

  const norm = (s: string) => s.replace(/[_\s-]+/g, ' ').trim().toLowerCase();
  let trackMesh: THREE.Mesh | undefined;
  let finishPostL: THREE.Object3D | undefined;
  let finishPostR: THREE.Object3D | undefined;

  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if ((o as THREE.Mesh).isMesh && nm.includes('continuous race course')) {
      trackMesh = o as THREE.Mesh;
    } else if (nm === 'finish marker post') {
      finishPostL = o;
    } else if (nm === 'finish marker post.001') {
      finishPostR = o;
    }
  });

  // Extract raw centerline points from the woven runner ribbon vertex pairs!
  const rawCenterPts: { x: number; z: number }[] = [];
  let surfaceTopY = 0.05 * LIVING_SCALE;
  if (trackMesh) {
    const tb = new THREE.Box3().setFromObject(trackMesh);
    surfaceTopY = tb.max.y;
    const posAttr = trackMesh.geometry.getAttribute('position');
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    for (let i = 0; i + 1 < posAttr.count; i += 2) {
      vA.fromBufferAttribute(posAttr, i).applyMatrix4(trackMesh.matrixWorld);
      vB.fromBufferAttribute(posAttr, i + 1).applyMatrix4(trackMesh.matrixWorld);
      rawCenterPts.push({ x: (vA.x + vB.x) * 0.5, z: (vA.z + vB.z) * 0.5 });
    }
  }

  // Sort by Z descending (START is positive Z ~ +64.8 -> FINISH is negative Z ~ -64.8)
  rawCenterPts.sort((a, b) => b.z - a.z);
  const startZ = rawCenterPts.length > 0 ? rawCenterPts[0].z : 37 * LIVING_SCALE;
  let endZ = rawCenterPts.length > 0 ? rawCenterPts[rawCenterPts.length - 1].z : -37 * LIVING_SCALE;
  if (finishPostL && finishPostR) {
    const fCenter = new THREE.Box3().setFromObject(finishPostL).getCenter(new THREE.Vector3());
    endZ = fCenter.z;
  }

  // Ground woven runner top at Y = 0 and START at Z = 0
  model.position.set(0, -surfaceTopY, -startZ);
  model.updateMatrixWorld(true);
  group.add(model);

  // Shift centerline into aligned world coordinates (Z: 0 -> -courseLength)
  const centerPts = rawCenterPts.map((p) => ({ x: p.x, z: p.z - startZ }));
  const courseLength = Math.max(40, Math.abs(startZ - endZ));

  // Smooth interpolated centerline lookup function
  const getCenterX = (z: number): number => {
    if (centerPts.length === 0) return 0;
    if (z >= centerPts[0].z) return centerPts[0].x;
    const last = centerPts[centerPts.length - 1];
    if (z <= last.z) return last.x;
    let lo = 0;
    let hi = centerPts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (centerPts[mid].z >= z) lo = mid;
      else hi = mid;
    }
    const a = centerPts[lo];
    const b = centerPts[hi];
    const t = Math.abs(b.z - a.z) < 0.0001 ? 0 : (a.z - z) / (a.z - b.z);
    return a.x + (b.x - a.x) * t;
  };

  console.info('[CHEESE ESCAPE] Stage 2 Living GLB aligned:', {
    scale: LIVING_SCALE,
    surfaceTopY: Number(surfaceTopY.toFixed(3)),
    startZ: Number(startZ.toFixed(2)),
    endZ: Number(endZ.toFixed(2)),
    courseLength: Number(courseLength.toFixed(2)),
    centerSamples: centerPts.length,
  });

  // Ensure soft shadow reception across living room meshes
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.receiveShadow = true;
    }
  });

  // Add shared Speed Boost Pads, Turbo Mini-Cheeses, and living-room themed obstacles along the curve!
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xff9800,
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });

  // 1. Speed Boost Pads (ダッシュパネル)
  const boostFractions = [0.10, 0.28, 0.47, 0.67, 0.85];
  boostFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i % 2 === 0 ? -0.9 : 0.9;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(z) + ox, z, 1.05, 2.35, `living_boost_${i}`);
  });

  // 2. Turbo Mini-Cheeses (ミニチーズ) hovering along playful lines
  const cheeseFractions = [0.06, 0.16, 0.24, 0.36, 0.52, 0.62, 0.76, 0.90];
  cheeseFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = ((i % 3) - 1) * 1.45;
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(z) + ox, z, `living_tcheese_${i}`, i * 0.9);
  });

  // 3. Spring Pads (バネクッション)
  const springFractions = [0.20, 0.56, 0.80];
  const springCoilMat = new THREE.MeshStandardMaterial({ color: 0xb9c5cf, roughness: 0.25, metalness: 0.88 });
  const springTopMat = new THREE.MeshStandardMaterial({
    color: 0x38d18a,
    emissive: 0x107a49,
    emissiveIntensity: 0.3,
    roughness: 0.35,
  });
  springFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i === 1 ? 1.15 : -1.15;
    const x = getCenterX(z) + ox;
    const padGroup = new THREE.Group();
    padGroup.position.set(x, 0, z);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.28, 16), springCoilMat);
    coil.position.y = 0.14;
    padGroup.add(coil);
    const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.02, 0.2, 20), springTopMat);
    topPlate.position.y = 0.34;
    topPlate.castShadow = true;
    padGroup.add(topPlate);
    group.add(padGroup);

    obstacles.push({
      id: `living_spring_${i}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0,
      baseZ: z,
      currentX: x,
      currentY: 0,
      currentZ: z,
      halfW: 1.05,
      halfH: 0.45,
      halfD: 1.05,
      phaseOffset: i * 1.1,
      speed: 1,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [topPlate],
    });
  });

  // 4. Rolling colorful Toy Balls (おもちゃボール) crossing the runner
  const ballColors = [0xe0483e, 0x2f7dd1, 0xf2b522, 0x45b36b];
  const ballFractions = [0.14, 0.39, 0.64, 0.87];
  ballFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const cx = getCenterX(z);
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: ballColors[i % ballColors.length],
      roughness: 0.22,
      clearcoat: 0.75,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.76, 18, 14), ballMat);
    ball.position.set(cx, 0.76, z);
    ball.castShadow = true;
    group.add(ball);

    obstacles.push({
      id: `living_ball_${i}`,
      kind: 'tomato',
      mesh: ball,
      baseX: cx,
      baseY: 0.76,
      baseZ: z,
      currentX: cx,
      currentY: 0.76,
      currentZ: z,
      halfW: 0.72,
      halfH: 0.72,
      halfD: 0.72,
      phaseOffset: i * 1.7,
      speed: 1.25 + (i % 2) * 0.25,
      amplitude: 1.85,
      direction: i % 2 === 0 ? 1 : -1,
      isSolid: true,
    });
  });

  // 5. Playful Toy Block hurdles (ジャンプできるおもちゃブロック!)
  const blockColors = [0xdd4b39, 0x3b7fd4, 0xe8a820];
  const blockFractions = [0.32, 0.59, 0.73];
  blockFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = (i % 2 === 0 ? 1 : -1) * 0.85;
    const x = getCenterX(z) + ox;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.86, 0.9),
      new THREE.MeshStandardMaterial({ color: blockColors[i % blockColors.length], roughness: 0.48 }),
    );
    block.position.set(x, 0.43, z);
    block.castShadow = true;
    group.add(block);

    obstacles.push({
      id: `living_block_${i}`,
      kind: 'toyBlock',
      mesh: block,
      baseX: x,
      baseY: 0.43,
      baseZ: z,
      currentX: x,
      currentY: 0.43,
      currentZ: z,
      halfW: 0.92,
      halfH: 0.43,
      halfD: 0.45,
      phaseOffset: i * 1.3,
      speed: 1.0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  });

  // 6. Gentle cross-breeze Fan midway down the living room
  const fanZ = -courseLength * 0.45;
  const fanCx = getCenterX(fanZ);
  const fanGroup = new THREE.Group();
  fanGroup.position.set(fanCx - 4.2, 0, fanZ);
  const fanBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 3.0, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xe6eef2, roughness: 0.35 }),
  );
  fanBody.position.y = 1.5;
  fanGroup.add(fanBody);
  const rotor = new THREE.Group();
  rotor.position.set(0.85, 1.55, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x3b8ab5, roughness: 0.28, metalness: 0.3 });
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.28), bladeMat);
    blade.rotation.x = (b * Math.PI) / 2;
    rotor.add(blade);
  }
  fanGroup.add(rotor);
  const streaks: THREE.Object3D[] = [];
  const windMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.45 });
  for (let w = 0; w < 3; w++) {
    const streak = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.07, 0.09), windMat);
    streak.position.set(2.0 + w * 1.8, 0.9 + w * 0.4, (w - 1) * 0.6);
    fanGroup.add(streak);
    streaks.push(streak);
  }
  group.add(fanGroup);

  obstacles.push({
    id: 'living_fan_0',
    kind: 'fan',
    mesh: fanGroup,
    baseX: fanCx,
    baseY: 1.5,
    baseZ: fanZ,
    currentX: fanCx,
    currentY: 1.5,
    currentZ: fanZ,
    halfW: 5.0,
    halfH: 2.2,
    halfD: 2.8,
    phaseOffset: 0,
    speed: 1.0,
    amplitude: 0,
    direction: 1,
    isSolid: false,
    rotor,
    extraParts: streaks,
  });

  // Grand Cheese Monument placed neatly at the Living Room finish marker!
  const endCenterX = getCenterX(-courseLength);
  const cheeseGroup = new THREE.Group();
  cheeseGroup.name = 'living_grand_cheese_group';
  cheeseGroup.position.set(endCenterX, 1.65, -courseLength);
  const gWedge = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 1.25, 16, 1, false, 0, Math.PI * 1.48),
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd23f,
      emissive: 0xd98a00,
      emissiveIntensity: 0.25,
      roughness: 0.4,
    }),
  );
  gWedge.castShadow = true;
  cheeseGroup.add(gWedge);
  group.add(cheeseGroup);

  const startArch = new THREE.Group();
  startArch.visible = false;
  const dustParticles = createDustMotes(120, courseLength + 12, 22);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: true,
    stageId: 'living',
    courseLength,
    laneX: [-1.85, 0, 1.85] as const,
    wallHalfWidth: 2.65,
    getCenterX,
    startArch,
    dustParticles,
    glbGrandCheese: cheeseGroup,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
    },
  };
}

function createStartArch(textures: ProceduralTextureSet): THREE.Group {
  const arch = new THREE.Group();
  arch.name = 'start_burrow_arch';

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c361f,
    roughness: 0.72,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf4c442,
    roughness: 0.35,
    metalness: 0.45,
  });

  for (const side of [-1, 1] as const) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 6.2, 16), woodMat);
    post.position.set(side * 5.2, 3.1, 0);
    post.castShadow = true;
    arch.add(post);
  }

  const beam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.0, 0.8), woodMat);
  beam.position.set(0, 6.1, 0);
  beam.castShadow = true;
  arch.add(beam);

  const sign = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 0.9), trimMat);
  sign.position.set(0, 6.1, 0);
  arch.add(sign);

  // Subtle floor mat marking Start / Escape Hole
  const matGeo = new THREE.PlaneGeometry(10.6, 3.6);
  matGeo.rotateX(-Math.PI / 2);
  const mat = new THREE.Mesh(
    matGeo,
    new THREE.MeshStandardMaterial({
      map: textures.cuttingBoard,
      color: 0xe6f7d9,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  mat.position.y = 0.025;
  mat.receiveShadow = true;
  arch.add(mat);

  return arch;
}

function createDustMotes(count = 160, length = COURSE_CONFIG.length, spreadX = 28): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(0.08, 6, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff5cf,
    transparent: true,
    opacity: 0.52,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    dummy.position.set(
      (Math.random() - 0.5) * spreadX,
      0.8 + Math.random() * 8.5,
      -Math.random() * length,
    );
    const s = 0.4 + Math.random() * 1.1;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function buildFromGLB(
  group: THREE.Group,
  courseGLTF: GLTF,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const model = courseGLTF.scene.clone(true);
  model.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  // Only rotate if the GLB actually uses +Y or X as its length axis!
  // MouseKitchenCourse_v2.glb already uses -Z forward, +Y up (size 27 x 15.25 x 73.6)!
  if (rawSize.y > rawSize.z * 1.2 && rawSize.y >= rawSize.x) {
    model.rotation.x = -Math.PI / 2;
  } else if (rawSize.x > rawSize.z * 1.2) {
    model.rotation.y = Math.PI / 2;
  }
  model.updateMatrixWorld(true);

  // Three.js GLTFLoader converts spaces in Blender node names to underscores ("_").
  // Normalize both spaces & underscores so every node matches reliably!
  const norm = (s: string) => s.replace(/[_\s]+/g, ' ').trim().toLowerCase();

  const findByNormIncludes = (needle: string): THREE.Object3D | undefined => {
    const n = norm(needle);
    let found: THREE.Object3D | undefined;
    model.traverse((o) => {
      if (!found && o.name && norm(o.name).includes(n)) {
        found = o;
      }
    });
    return found;
  };

  const findByNormExact = (exact: string): THREE.Object3D | undefined => {
    const n = norm(exact);
    let found: THREE.Object3D | undefined;
    model.traverse((o) => {
      if (!found && o.name && norm(o.name) === n) {
        found = o;
      }
    });
    return found;
  };

  const raceSurface = findByNormIncludes('Continuous Ivory Race Surface');
  const startMarker = findByNormIncludes('START Floor Marker');
  const cheeseMarker = findByNormIncludes('CHEESE ZONE Floor Marker');
  const cheesePedestal = findByNormIncludes('Cheese Pedestal');

  // Determine exact vertical offset so top of Continuous Ivory Race Surface sits at Y = 0
  let surfaceTopY = 0;
  if (raceSurface) {
    const sb = new THREE.Box3().setFromObject(raceSurface);
    surfaceTopY = sb.max.y;
  } else {
    // Safety fallback: pick top surface near Y = 0 rather than rawBox.min.y (-2.95)
    surfaceTopY = 0.11;
  }

  // Determine exact start Z and cheese Z so Start sits at Z = 0 and runs toward -Z
  const startZ = startMarker
    ? new THREE.Box3().setFromObject(startMarker).getCenter(new THREE.Vector3()).z
    : rawBox.max.z - 4;
  const endZ = cheeseMarker
    ? new THREE.Box3().setFromObject(cheeseMarker).getCenter(new THREE.Vector3()).z
    : cheesePedestal
      ? new THREE.Box3().setFromObject(cheesePedestal).getCenter(new THREE.Vector3()).z
      : rawBox.min.z + 9;
  const courseLength = Math.max(20, Math.abs(startZ - endZ));

  // Shift model at 1:1 authentic uniform scale so race floor top = Y:0 and START = Z:0
  model.position.set(0, -surfaceTopY, -startZ);
  model.updateMatrixWorld(true);
  group.add(model);

  console.info('[CHEESE ESCAPE] GLB Course aligned:', {
    foundRaceSurface: !!raceSurface,
    surfaceTopY: Number(surfaceTopY.toFixed(3)),
    startZ: Number(startZ.toFixed(2)),
    endZ: Number(endZ.toFixed(2)),
    courseLength: Number(courseLength.toFixed(2)),
  });

  // Ensure crisp shadows on course meshes
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.receiveShadow = true;
      const nm = norm(obj.name || '');
      if (!nm.includes('surface') && !nm.includes('platform') && !nm.includes('wall') && !nm.includes('floor') && !nm.includes('tile')) {
        obj.castShadow = true;
      }
    }
  });

  // 1. Extract & group Grand Golden Cheese + Cheese Hole Details so it bobs nicely & hides on return
  let glbGrandCheese: THREE.Group | undefined;
  let extractedCheeseTemplate: THREE.Group | undefined;
  const grandCheeseObj = findByNormExact('Grand Golden Cheese');
  if (grandCheeseObj) {
    const cheeseGroup = new THREE.Group();
    cheeseGroup.name = 'glb_grand_cheese_group';
    const cb = new THREE.Box3().setFromObject(grandCheeseObj);
    const localCheesePos = new THREE.Vector3();
    cb.getCenter(localCheesePos);
    cheeseGroup.position.copy(localCheesePos);
    group.add(cheeseGroup);
    group.updateMatrixWorld(true);

    const cheeseParts: THREE.Object3D[] = [grandCheeseObj];
    model.traverse((o) => {
      if (o.name && norm(o.name).startsWith('cheese hole detail')) {
        cheeseParts.push(o);
      }
    });
    for (const part of cheeseParts) {
      cheeseGroup.attach(part);
    }
    glbGrandCheese = cheeseGroup;

    // Store a clean origin-centered clone so if Cheese_v1.glb is empty/missing,
    // carried cheese matches the exact Blender art style of the course!
    extractedCheeseTemplate = cheeseGroup.clone(true);
    extractedCheeseTemplate.position.set(0, 0, 0);
    extractedCheeseTemplate.updateMatrixWorld(true);
    const tb = new THREE.Box3().setFromObject(extractedCheeseTemplate);
    const tCenter = new THREE.Vector3();
    tb.getCenter(tCenter);
    extractedCheeseTemplate.children.forEach((child) => {
      child.position.sub(new THREE.Vector3(tCenter.x, tb.min.y, tCenter.z));
    });
  }

  // 2. Wire animated Fan Rotor from real Fan Blade* + Fan Hub nodes
  const fanBlades: THREE.Object3D[] = [];
  let fanHub: THREE.Object3D | undefined;
  let fanHousing: THREE.Object3D | undefined;
  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if (nm.startsWith('fan blade')) fanBlades.push(o);
    if (nm === 'fan hub') fanHub = o;
    if (nm === 'fan housing') fanHousing = o;
  });
  if (fanBlades.length > 0 && fanHub) {
    const hubBox = new THREE.Box3().setFromObject(fanHub);
    const hubCenter = new THREE.Vector3();
    hubBox.getCenter(hubCenter);
    const rotor = new THREE.Group();
    rotor.name = 'glb_fan_rotor';
    rotor.position.copy(hubCenter);
    group.add(rotor);
    group.updateMatrixWorld(true);
    rotor.attach(fanHub);
    for (const b of fanBlades) rotor.attach(b);

    const fBox = fanHousing ? new THREE.Box3().setFromObject(fanHousing) : new THREE.Box3().setFromObject(rotor);
    const fCenter = new THREE.Vector3();
    fBox.getCenter(fCenter);

    // Subtle translucent air-gust streaks showing lateral push direction
    const streaks: THREE.Object3D[] = [];
    const windMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.48 });
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.08), windMat);
      streak.position.set(0, 0.7 + w * 0.45, fCenter.z + (w - 1) * 0.9);
      group.add(streak);
      streaks.push(streak);
    }

    obstacles.push({
      id: 'glb_fan_main',
      kind: 'fan',
      mesh: fanHousing ?? rotor,
      baseX: fCenter.x,
      baseY: fCenter.y,
      baseZ: fCenter.z,
      currentX: fCenter.x,
      currentY: fCenter.y,
      currentZ: fCenter.z,
      halfW: 6.2,
      halfH: 2.8,
      halfD: 2.6,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      rotor,
      extraParts: streaks,
    });
  }

  // 3. Wire swinging Hammer Arms + Padded Hammer Heads
  const hammerArms: THREE.Object3D[] = [];
  const hammerHeads: THREE.Object3D[] = [];
  const hammerSupports: THREE.Object3D[] = [];
  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if (nm.startsWith('hammer arm')) hammerArms.push(o);
    else if (nm.startsWith('padded hammer head')) hammerHeads.push(o);
    else if (nm.startsWith('hammer support')) hammerSupports.push(o);
  });
  const hammerHandled: THREE.Object3D[] = [];
  hammerArms.forEach((arm, hi) => {
    const aPos = new THREE.Box3().setFromObject(arm).getCenter(new THREE.Vector3());
    // Pair closest hammer head and support by Z coordinate
    const head = hammerHeads.find((h) => Math.abs(new THREE.Box3().setFromObject(h).getCenter(new THREE.Vector3()).z - aPos.z) < 1.2);
    const sup = hammerSupports.find((s) => Math.abs(new THREE.Box3().setFromObject(s).getCenter(new THREE.Vector3()).z - aPos.z) < 1.2);
    if (!head) return;
    const supPos = sup ? new THREE.Box3().setFromObject(sup).getCenter(new THREE.Vector3()) : aPos;
    const pivot = new THREE.Group();
    pivot.name = `glb_hammer_pivot_${hi}`;
    pivot.position.set(0, Math.min(3.5, supPos.y - 1.1), supPos.z);
    group.add(pivot);
    group.updateMatrixWorld(true);
    pivot.attach(arm);
    pivot.attach(head);
    hammerHandled.push(arm, head);
    if (sup) hammerHandled.push(sup);

    obstacles.push({
      id: `glb_hammer_${hi}`,
      kind: 'hammer',
      mesh: pivot,
      baseX: 0,
      baseY: 0.75,
      baseZ: supPos.z,
      currentX: 0,
      currentY: 0.9,
      currentZ: supPos.z,
      halfW: 1.1,
      halfH: 1.0,
      halfD: 0.85,
      phaseOffset: hi * 1.9,
      speed: 1.85,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  });

  // 4. Wire remaining real GLB obstacles (Rollers, Cheese River, Stepping Stones, Spring Pads, Conveyor Belt)
  let idx = 0;
  const handledSet = new Set<THREE.Object3D>([
    ...fanBlades,
    ...(fanHub ? [fanHub] : []),
    ...(fanHousing ? [fanHousing] : []),
    ...hammerHandled,
  ]);

  const pendingObstacles: { obj: THREE.Object3D; kind: ObstacleKind; isSolid: boolean }[] = [];
  model.traverse((obj) => {
    if (handledSet.has(obj) || !obj.name) return;
    if (!(obj as THREE.Mesh).isMesh) return;
    const nm = norm(obj.name);

    let kind: ObstacleKind | null = null;
    let isSolid = false;

    if (nm.startsWith('giant cheese roller')) {
      kind = 'cheeseRoller';
      isSolid = true;
    } else if (nm === 'cheese river') {
      kind = 'cheeseRiver';
      isSolid = false;
    } else if (nm.startsWith('stepping stone')) {
      kind = 'platform';
      isSolid = false;
    } else if (nm.startsWith('spring pad base')) {
      kind = 'spring';
      isSolid = false;
    } else if (nm === 'conveyor belt') {
      kind = 'conveyor';
      isSolid = false;
    } else {
      for (const def of GLB_OBSTACLE_MAP) {
        if (['fan', 'hammer', 'cheeseRoller', 'cheeseRiver', 'platform', 'spring', 'conveyor'].includes(def.kind)) continue;
        if (def.keys.some((k) => nm.includes(norm(k)))) {
          const checkBox = new THREE.Box3().setFromObject(obj);
          const checkCenter = new THREE.Vector3();
          checkBox.getCenter(checkCenter);
          if (Math.abs(checkCenter.x) < 6.0) {
            kind = def.kind;
            isSolid = def.solid;
          }
          break;
        }
      }
    }

    if (kind) {
      pendingObstacles.push({ obj, kind, isSolid });
    }
  });

  // Process & reparent AFTER traverse finishes so parent.children is never mutated mid-loop
  for (const { obj, kind, isSolid } of pendingObstacles) {
    const b = new THREE.Box3().setFromObject(obj);
    const s = new THREE.Vector3();
    const c = new THREE.Vector3();
    b.getSize(s);
    b.getCenter(c);
    if (s.lengthSq() < 0.05) continue;

    // For Cheese Rollers, wrap in a rotor group so spinning happens around its exact center!
    let rotor: THREE.Object3D | undefined;
    if (kind === 'cheeseRoller') {
      rotor = new THREE.Group();
      rotor.position.copy(c);
      group.add(rotor);
      group.updateMatrixWorld(true);
      rotor.attach(obj);
    }

    obstacles.push({
      id: `glb_${kind}_${idx++}`,
      kind,
      mesh: rotor ?? obj,
      baseX: c.x,
      baseY: c.y,
      baseZ: c.z,
      currentX: c.x,
      currentY: c.y,
      currentZ: c.z,
      halfW: kind === 'cheeseRoller' ? 4.4 : Math.max(0.5, s.x * 0.48),
      halfH: Math.max(0.2, s.y * 0.5),
      halfD: Math.max(0.5, s.z * 0.48),
      phaseOffset: idx * 1.4,
      speed: kind === 'cheeseRoller' ? 1.25 : 1.0,
      amplitude: 0,
      direction: idx % 2 === 0 ? 1 : -1,
      isSolid,
      rotor,
    });
  }

  // 5. Add exciting Speed Boost Pads & Turbo Mini-Cheeses cleanly along open Kitchen lanes!
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xff9800,
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });
  [
    { x: -2.4, z: -5.5 },
    { x: 2.3, z: -16.0 },
    { x: -1.8, z: -34.0 },
    { x: 1.9, z: -47.0 },
  ].forEach((p, i) => {
    addSpeedBoostPad(group, obstacles, boostMat, p.x, p.z, 1.0, 1.85, `kitchen_boost_${i}`);
  });
  [
    { x: 2.2, z: -8.0 },
    { x: -2.5, z: -14.5 },
    { x: 0.0, z: -25.0 },
    { x: 2.6, z: -38.5 },
    { x: -2.4, z: -44.5 },
    { x: 0.0, z: -52.5 },
  ].forEach((p, i) => {
    addTurboCheesePickup(group, obstacles, turboCheeseMat, p.x, p.z, `kitchen_tcheese_${i}`, i * 0.9);
  });

  // Empty placeholder startArch (the real GLB already has START Floor Marker!)
  const startArch = new THREE.Group();
  startArch.visible = false;

  const dustParticles = createDustMotes(110, courseLength + 12, 16);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: true,
    stageId: 'kitchen',
    courseLength,
    laneX: [-3.4, 0, 3.4] as const,
    wallHalfWidth: 5.2,
    getCenterX: () => 0,
    startArch,
    dustParticles,
    glbGrandCheese,
    extractedCheeseTemplate,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
    },
  };
}

/**
 * Rich, sunlit Pixar-style procedural Giant Kitchen Counter preview course.
 * Includes all 10 interactive gimmicks requested in the design spec.
 */
function buildProceduralKitchen(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = COURSE_CONFIG.length;
  const W = COURSE_CONFIG.width;

  // Main butcher-block kitchen countertop surface (top at Y = 0)
  const counterMat = new THREE.MeshStandardMaterial({
    map: textures.woodCounter,
    bumpMap: textures.woodBump,
    bumpScale: 0.04,
    roughness: 0.54,
    metalness: 0.04,
  });
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(W + 2.4, 2.2, L + 52), counterMat);
  counterTop.position.set(0, -1.1, -L / 2 - 4);
  counterTop.receiveShadow = true;
  group.add(counterTop);

  // Subtle brass edge rails along counter sides to frame lanes
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xc29248,
    roughness: 0.3,
    metalness: 0.72,
  });
  const laneGuideMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    roughness: 0.85,
    transparent: true,
    opacity: 0.18,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, L + 40), trimMat);
    rail.position.set(side * (COURSE_CONFIG.wallHalfWidth + 0.85), 0.25, -L / 2);
    rail.receiveShadow = true;
    group.add(rail);
  }
  for (const lx of [-1.6, 1.6]) {
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.08, L), laneGuideMat);
    guide.rotation.x = -Math.PI / 2;
    guide.position.set(lx, 0.02, -L / 2);
    group.add(guide);
  }

  // Far-below checkered kitchen floor for grand miniature scale!
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.cafeFloor,
    roughness: 0.62,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, L + 220), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -16, -L / 2);
  group.add(floor);

  // Cream subway tile backsplash wall behind right side + airy sunlit left side
  const tileMat = new THREE.MeshStandardMaterial({
    map: textures.subwayTile,
    roughness: 0.32,
    metalness: 0.05,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3, 52, L + 180), tileMat);
  backWall.position.set(22, 12, -L / 2);
  group.add(backWall);

  // Giant background kitchen silhouette props (toasters, jars, milk cartons, mugs, shelves)
  buildKitchenScenery(group, L);

  // Shared obstacle materials
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.18,
    metalness: 0.9,
  });
  const ceramicRedMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6453a,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 0.9,
  });
  const ceramicBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b78a8,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 0.9,
  });
  const ceramicCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7eedc,
    roughness: 0.2,
    clearcoat: 0.8,
  });
  const tomatoMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc3226,
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.65,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f8f34, roughness: 0.68 });
  const cheeseRollerMat = new THREE.MeshStandardMaterial({
    color: 0xf9c333,
    map: textures.cheeseSkin,
    roughness: 0.45,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x6b3f20, roughness: 0.62 });
  const woodLightMat = new THREE.MeshStandardMaterial({ color: 0xd8a86a, roughness: 0.58 });
  const springCoilMat = new THREE.MeshStandardMaterial({
    color: 0x45c48c,
    roughness: 0.28,
    metalness: 0.65,
  });
  const springTopMat = new THREE.MeshStandardMaterial({
    color: 0xffd02e,
    roughness: 0.3,
    metalness: 0.25,
    emissive: 0x5c3e00,
    emissiveIntensity: 0.25,
  });

  // Helper factories for all 10 kitchen gimmicks
  const addCup = (lane: number, z: number, colorIdx: number) => {
    const cupGroup = new THREE.Group();
    const mat = colorIdx % 2 === 0 ? ceramicRedMat : ceramicBlueMat;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.05, 3.1, 20), mat);
    body.position.y = 1.55;
    body.castShadow = true;
    body.receiveShadow = true;
    cupGroup.add(body);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.1, 10, 22), ceramicCreamMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 3.08;
    cupGroup.add(rim);

    const coffee = new THREE.Mesh(
      new THREE.CircleGeometry(1.06, 18),
      new THREE.MeshStandardMaterial({ color: 0x472816, roughness: 0.12 }),
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 2.95;
    cupGroup.add(coffee);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.16, 10, 18, Math.PI), mat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(1.05, 1.65, 0);
    cupGroup.add(handle);

    const x = COURSE_CONFIG.laneX[lane];
    cupGroup.position.set(x, 0, z);
    group.add(cupGroup);

    obstacles.push({
      id: `cup_${z}_${lane}`,
      kind: 'cup',
      mesh: cupGroup,
      baseX: x,
      baseY: 1.55,
      baseZ: z,
      currentX: x,
      currentY: 1.55,
      currentZ: z,
      halfW: 1.15,
      halfH: 1.55,
      halfD: 1.15,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addSpoon = (lane: number, z: number) => {
    const spoonGroup = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 5.2), steelMat);
    handle.position.set(0, 0.85, 0);
    handle.rotation.x = 0.25;
    handle.castShadow = true;
    spoonGroup.add(handle);

    const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.12, 18, 14), steelMat);
    bowl.scale.set(0.95, 0.28, 1.32);
    bowl.position.set(0, 0.42, 2.3);
    bowl.castShadow = true;
    spoonGroup.add(bowl);

    // Side stand blocks so the spoon reads clearly as a jumpable barrier
    const blockL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.1, 8), woodDarkMat);
    blockL.position.set(-1.3, 0.55, 0);
    const blockR = blockL.clone();
    blockR.position.x = 1.3;
    spoonGroup.add(blockL, blockR);

    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.8, 10), steelMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.set(0, 0.88, 0);
    spoonGroup.add(crossBar);

    const x = COURSE_CONFIG.laneX[lane];
    spoonGroup.position.set(x, 0, z);
    group.add(spoonGroup);

    obstacles.push({
      id: `spoon_${z}_${lane}`,
      kind: 'spoon',
      mesh: spoonGroup,
      baseX: x,
      baseY: 0.55,
      baseZ: z,
      currentX: x,
      currentY: 0.55,
      currentZ: z,
      halfW: 1.35,
      halfH: 0.62,
      halfD: 0.65,
      phaseOffset: z * 0.1,
      speed: 1.5,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addTomato = (z: number, phaseOffset: number, speed = 1.45) => {
    const tomGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.18, 18, 14), tomatoMat);
    body.scale.set(1.06, 0.88, 1.06);
    body.castShadow = true;
    tomGroup.add(body);

    const calyx = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.35, 5), stemMat);
    calyx.position.y = 1.02;
    tomGroup.add(calyx);

    tomGroup.position.set(0, 1.04, z);
    group.add(tomGroup);

    obstacles.push({
      id: `tomato_${z}`,
      kind: 'tomato',
      mesh: tomGroup,
      baseX: 0,
      baseY: 1.04,
      baseZ: z,
      currentX: 0,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.08,
      halfH: 1.02,
      halfD: 1.05,
      phaseOffset,
      speed,
      amplitude: 3.4,
      direction: 1,
      isSolid: true,
    });
  };

  const addCheeseRoller = (z: number, phaseOffset: number) => {
    const rollerGroup = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.82;
    rollerGroup.add(rotor);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 3.6, 20), cheeseRollerMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.castShadow = true;
    rotor.add(wheel);

    for (const side of [-1, 1] as const) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.9, 10), woodDarkMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.x = side * 2.15;
      rotor.add(grip);
    }

    rollerGroup.position.set(0, 0, z);
    group.add(rollerGroup);

    obstacles.push({
      id: `roller_${z}`,
      kind: 'cheeseRoller',
      mesh: rollerGroup,
      baseX: 0,
      baseY: 0.82,
      baseZ: z,
      currentX: 0,
      currentY: 0.82,
      currentZ: z,
      halfW: 1.9,
      halfH: 0.82,
      halfD: 0.78,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addHammer = (z: number, phaseOffset: number) => {
    const frame = new THREE.Group();
    frame.position.set(0, 0, z);

    // Overhead kitchen gantry bar
    const postGeo = new THREE.CylinderGeometry(0.24, 0.28, 6.2, 10);
    const postL = new THREE.Mesh(postGeo, steelMat);
    postL.position.set(-5.3, 3.1, 0);
    const postR = postL.clone();
    postR.position.x = 5.3;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.45, 0.55), steelMat);
    beam.position.set(0, 6.0, 0);
    frame.add(postL, postR, beam);

    // Swinging mallet pivot
    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 10), woodLightMat);
    shaft.position.set(0, -2.2, 0);
    pivot.add(shaft);

    const malletHead = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.35, 1.35), woodDarkMat);
    malletHead.position.set(0, -4.45, 0);
    malletHead.castShadow = true;
    pivot.add(malletHead);

    const metalCapL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 1.4), steelMat);
    metalCapL.position.set(-1.08, -4.45, 0);
    const metalCapR = metalCapL.clone();
    metalCapR.position.x = 1.08;
    pivot.add(metalCapL, metalCapR);

    group.add(frame);

    obstacles.push({
      id: `hammer_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: 0,
      baseY: 0,
      baseZ: z,
      currentX: 0,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.2,
      halfH: 1.1,
      halfD: 0.9,
      phaseOffset,
      speed: 1.75,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addConveyor = (lane: number, z: number, length = 18) => {
    const beltMat = new THREE.MeshStandardMaterial({
      map: textures.conveyorOutbound,
      roughness: 0.52,
      metalness: 0.12,
    });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, length), beltMat);
    const x = COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `conveyor_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.48,
      halfH: 0.15,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: beltMat,
    });
  };

  const addCheeseRiverAndPlatforms = (z: number, length = 22) => {
    const riverMat = new THREE.MeshStandardMaterial({
      map: textures.cheeseRiver.clone(),
      roughness: 0.25,
      metalness: 0.04,
      emissive: 0x7d4400,
      emissiveIntensity: 0.28,
    });
    if (riverMat.map) riverMat.map.needsUpdate = true;
    const river = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.18, length), riverMat);
    river.position.set(0, 0.06, z);
    river.receiveShadow = true;
    group.add(river);

    obstacles.push({
      id: `cheeseRiver_${z}`,
      kind: 'cheeseRiver',
      mesh: river,
      baseX: 0,
      baseY: 0.06,
      baseZ: z,
      currentX: 0,
      currentY: 0.06,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      scrollMat: riverMat,
    });

    // Safe elevated cutting-board stepping platforms across the molten cheese!
    const boardMat = new THREE.MeshStandardMaterial({
      map: textures.cuttingBoard,
      roughness: 0.65,
    });
    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = COURSE_CONFIG.laneX[pLane];
      const plat = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.38, 5.2), boardMat);
      plat.position.set(px, 0.68, pz);
      plat.castShadow = true;
      plat.receiveShadow = true;
      group.add(plat);

      obstacles.push({
        id: `platform_${z}_${i}`,
        kind: 'platform',
        mesh: plat,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.19,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addSpringPad = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.36, 16), springCoilMat);
    coil.position.y = 0.18;
    padGroup.add(coil);

    const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.16, 20), springTopMat);
    topPlate.position.y = 0.38;
    topPlate.castShadow = true;
    padGroup.add(topPlate);

    const x = COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.25,
      halfH: 0.4,
      halfD: 1.25,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [topPlate],
    });
  };

  const addFan = (z: number, side: -1 | 1) => {
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.9, 18), steelMat);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(side * 6.3, 2.0, 0);
    housing.castShadow = true;
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.75, 2.0, 0);
    fanGroup.add(rotor);

    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.3 });
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.45), bladeMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.8;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.8;
      rotor.add(blade);
    }

    // Wind streak indicators blowing across the track
    const streaks: THREE.Object3D[] = [];
    const windMat = new THREE.MeshBasicMaterial({
      color: 0xe6f8ff,
      transparent: true,
      opacity: 0.55,
    });
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.14), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(0, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: 0,
      baseY: 1.5,
      baseZ: z,
      currentX: 0,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1, // Blows inward from the side wall
      isSolid: false,
      rotor,
      extraParts: streaks,
    });
  };

  // Curated pacing along ~960 units (approx. 60 seconds outbound & 60 seconds return!)
  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 44)) {
    const pattern = segment % 7;
    switch (pattern) {
      case 0:
        // Friendly opening: single cup + spoon jump + conveyor boost
        addCup(segment % 3, zCursor, segment);
        addSpoon((segment + 1) % 3, zCursor - 18);
        addConveyor((segment + 2) % 3, zCursor - 38, 18);
        zCursor -= 62;
        break;
      case 1:
        // Rolling Tomato crossing + Spring joy pad
        addTomato(zCursor, segment * 1.3, 1.45);
        addSpringPad(segment % 3, zCursor - 22);
        addCup((segment + 1) % 3, zCursor - 40, segment + 1);
        zCursor -= 60;
        break;
      case 2:
        // Cheese River with Cutting-Board stepping platforms
        addCheeseRiverAndPlatforms(zCursor - 10, 24);
        addSpringPad(1, zCursor + 4);
        zCursor -= 54;
        break;
      case 3:
        // Giant Kitchen Hammer gauntlet + double cups
        addHammer(zCursor, segment * 0.8);
        addCup(0, zCursor - 24, segment);
        addCup(2, zCursor - 24, segment + 1);
        addSpoon(1, zCursor - 40);
        zCursor -= 60;
        break;
      case 4:
        // Exhaust Fan crosswind + rolling cheese pin
        addFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addCheeseRoller(zCursor - 28, segment * 1.1);
        zCursor -= 56;
        break;
      case 5:
        // Speed Conveyor + Tomato + Spring combo
        addConveyor(1, zCursor, 20);
        addTomato(zCursor - 24, segment * 0.9, 1.65);
        addSpringPad(2, zCursor - 40);
        zCursor -= 58;
        break;
      default:
        // Climax combo: Hammer + Cheese River + Cup slalom
        addCheeseRoller(zCursor, segment * 0.7);
        addHammer(zCursor - 22, segment * 1.5);
        addCup((segment + 2) % 3, zCursor - 42, segment);
        addSpoon(segment % 3, zCursor - 42);
        zCursor -= 64;
        break;
    }
    segment += 1;
  }

  // Add Speed Boost Pads (reverse into slow traps on return!) & Mini Turbo Cheeses to Stage 3!
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = new THREE.MeshStandardMaterial({
    map: boostTex,
    emissive: 0xffa014,
    emissiveMap: boostTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = new THREE.MeshStandardMaterial({
    map: textures.cheeseSkin,
    color: 0xffd540,
    emissive: 0xff9800,
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });
  for (let bz = -85; bz > -(L - 60); bz -= 110) {
    const lane = Math.abs(Math.floor(bz / 110)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(
      group,
      obstacles,
      boostMat,
      COURSE_CONFIG.laneX[lane],
      bz,
      1.15,
      2.6,
      `classic_boost_${bz}`,
    );
    addTurboCheesePickup(
      group,
      obstacles,
      turboCheeseMat,
      COURSE_CONFIG.laneX[otherLane],
      bz - 36,
      `classic_tcheese_${bz}`,
      Math.abs(bz) * 0.05,
    );
  }

  const startArch = createStartArch(textures);
  startArch.position.set(0, 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(180);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'classic',
    courseLength: COURSE_CONFIG.length,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth: COURSE_CONFIG.wallHalfWidth,
    getCenterX: () => 0,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      boostMat.dispose();
    },
  };
}

function buildKitchenScenery(group: THREE.Group, length: number): void {
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2f5,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
  });
  const toasterMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6dc,
    roughness: 0.2,
    metalness: 0.92,
  });
  const spiceColors = [0xd6543a, 0xe8a832, 0x5c8c4a, 0x8f5b3a];
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0xece3d3,
    roughness: 0.65,
  });

  // Periodic towering kitchen appliances & spice jars lining the counter flanks
  for (let z = -30; z > -length; z -= 68) {
    const idx = Math.abs(Math.floor(z / 68));
    // Giant chrome toaster or spice jar on right backdrop
    if (idx % 2 === 0) {
      const jar = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 7.6, 16), glassMat);
      body.position.y = 3.8;
      const contents = new THREE.Mesh(
        new THREE.CylinderGeometry(2.25, 2.25, 5.1, 14),
        new THREE.MeshStandardMaterial({ color: spiceColors[idx % spiceColors.length], roughness: 0.85 }),
      );
      contents.position.y = 2.6;
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(2.7, 2.7, 1.1, 16),
        new THREE.MeshStandardMaterial({ color: 0xb88644, roughness: 0.45 }),
      );
      lid.position.y = 8.0;
      jar.add(body, contents, lid);
      jar.position.set(12.2, 0, z);
      group.add(jar);
    } else {
      const toaster = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.2, 10.2), toasterMat);
      body.position.y = 3.1;
      toaster.add(body);
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.4, 7.8),
        new THREE.MeshBasicMaterial({ color: 0x1e1815 }),
      );
      slot.position.set(-1.3, 6.22, 0);
      const slot2 = slot.clone();
      slot2.position.x = 1.3;
      toaster.add(slot, slot2);
      toaster.position.set(13.8, 0, z);
      group.add(toaster);
    }

    // Distant floating warm wood wall shelves
    if (idx % 3 === 0) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(6, 0.8, 28), cabinetMat);
      shelf.position.set(18.5, 16.5, z);
      group.add(shelf);
    }

    // Giant stool/chair silhouette across the sunlit void on the left
    if (idx % 3 === 1) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4, 3.6, 5.2, 20),
        new THREE.MeshStandardMaterial({ color: 0x2f5f7d, roughness: 0.25, metalness: 0.4 }),
      );
      pot.position.set(-14.5, -2.2, z - 12);
      group.add(pot);
    }
  }
}

export function switchCourseVisualPhase(
  course: BuiltCourse,
  textures: ProceduralTextureSet,
  isReturn: boolean,
): void {
  const nextTex = isReturn ? textures.conveyorReturn : textures.conveyorOutbound;
  course.group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.userData.isConveyorBelt) {
      const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      mat.map = nextTex;
      mat.needsUpdate = true;
    }
  });
  // Sync scrollMat references stored on obstacles (Conveyors + Speed Boost -> Reverse Slow Trap!)
  const flippedBoostMats = new Set<THREE.MeshStandardMaterial>();
  for (const obs of course.obstacles) {
    if (obs.kind === 'conveyor' && obs.scrollMat) {
      obs.scrollMat.map = nextTex;
      obs.scrollMat.needsUpdate = true;
    } else if (obs.kind === 'speedBoost' && obs.scrollMat) {
      // Visually rotate pad 180° around Y so arrows physically point BACKWARD (opposing return runner)!
      obs.mesh.rotation.y = isReturn ? Math.PI : 0;
      const rimMat = obs.mesh.userData.rimMat as THREE.MeshStandardMaterial | undefined;
      if (rimMat) {
        rimMat.color.setHex(isReturn ? 0xff4d4d : 0xffd043);
        rimMat.emissive.setHex(isReturn ? 0xc92a2a : 0xff9800);
      }
      if (!flippedBoostMats.has(obs.scrollMat)) {
        flippedBoostMats.add(obs.scrollMat);
        const swapTex = isReturn
          ? (obs.scrollMat.userData.returnTex as THREE.Texture | undefined)
          : (obs.scrollMat.userData.outboundTex as THREE.Texture | undefined);
        if (swapTex) {
          obs.scrollMat.map = swapTex;
          obs.scrollMat.emissiveMap = swapTex;
          obs.scrollMat.emissive.setHex(isReturn ? 0xe02828 : 0xffa014);
          obs.scrollMat.needsUpdate = true;
        }
      }
    }
  }
}
