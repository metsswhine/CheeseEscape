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
  /** Optional per-frame stage effects (e.g., Stage 8 finale fireworks, Stage 9 rising bubbles) */
  updateStageEffects?: (
    dt: number,
    isReturn: boolean,
    playerDistRatio: number,
    playerZ: number,
    isClear: boolean,
    onBurst?: () => void,
  ) => void;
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
  group.name =
    stageId === 'living'
      ? 'living_course_root'
      : stageId === 'kitchen2'
        ? 'kitchen2_course_root'
        : stageId === 'attic'
          ? 'attic_course_root'
          : stageId === 'kids'
            ? 'kids_course_root'
            : stageId === 'storage'
              ? 'storage_course_root'
              : stageId === 'matsuri'
                ? 'matsuri_course_root'
                : stageId === 'bathroom'
                  ? 'bathroom_course_root'
                  : stageId === 'graveyard'
                    ? 'graveyard_course_root'
                    : stageId === 'supermarket'
                      ? 'supermarket_course_root'
                      : 'kitchen_course_root';
  const obstacles: CourseObstacle[] = [];

  if (stageId === 'classic') {
    return buildProceduralKitchen(group, obstacles, textures);
  }
  if (stageId === 'attic') {
    return buildProceduralAttic(group, obstacles, textures);
  }
  if (stageId === 'kids') {
    return buildProceduralKids(group, obstacles, textures);
  }
  if (stageId === 'storage') {
    return buildProceduralStorage(group, obstacles, textures);
  }
  if (stageId === 'matsuri') {
    return buildProceduralMatsuri(group, obstacles, textures);
  }
  if (stageId === 'bathroom') {
    return buildProceduralBathroom(group, obstacles, textures);
  }
  if (stageId === 'graveyard') {
    return buildProceduralGraveyard(group, obstacles, textures);
  }
  if (stageId === 'supermarket') {
    return buildProceduralSupermarket(group, obstacles, textures);
  }

  if (courseGLTF) {
    if (stageId === 'living') {
      return buildLivingRoomFromGLB(group, courseGLTF, obstacles, textures);
    }
    if (stageId === 'kitchen2') {
      return buildDetailedKitchenFromGLB(group, courseGLTF, obstacles, textures);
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

/**
 * Builds Stage 4 from CheeseEscape_Kitchen_Race_Detailed.glb!
 * - Scales uniformly 1.65x so the 3.8m cork race ribbon becomes ~6.27m wide and ~140m long
 *   with dramatic sweeping S-curves across the giant kitchen floor (±14.8m swing!).
 * - Grounds the ribbon top at Y = 0 and START at Z = 0.
 * - Extracts the 197-point centerline ribbon into getCenterX(z) so runners, AI, and the cat
 *   naturally hug the winding kitchen track.
 * - Adds Speed Boost Pads (flipping to red reverse slow traps on return), Turbo Mini-Cheeses,
 *   Spring Pads, Rolling Tomatoes, Cutting-Board Hurdles, a Cross-breeze Fan, and Grand Cheese.
 */
function buildDetailedKitchenFromGLB(
  group: THREE.Group,
  courseGLTF: GLTF,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const model = courseGLTF.scene.clone(true);
  const K2_SCALE = 1.65;
  model.scale.setScalar(K2_SCALE);
  model.updateMatrixWorld(true);

  const norm = (s: string) => s.replace(/[_\s-]+/g, ' ').trim().toLowerCase();
  let trackMesh: THREE.Mesh | undefined;
  let finishHeader: THREE.Object3D | undefined;
  const finishArchParts: THREE.Object3D[] = [];

  model.traverse((o) => {
    if (!o.name) return;
    const nm = norm(o.name);
    if (
      (o as THREE.Mesh).isMesh &&
      (nm.includes('continuous kitchen race course') || nm.includes('continuous kitchen race ribbon'))
    ) {
      trackMesh = o as THREE.Mesh;
    } else if (nm === 'kitchen finish header') {
      finishHeader = o;
      finishArchParts.push(o);
    } else if (nm.startsWith('kitchen finish post')) {
      finishArchParts.push(o);
    }
  });

  const rawCenterPts: { x: number; z: number }[] = [];
  let surfaceTopY = 0.075 * K2_SCALE;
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

  // Sort by Z descending (START is +Z ~ +70.95 -> FINISH is -Z ~ -69.30)
  rawCenterPts.sort((a, b) => b.z - a.z);
  const startZ = rawCenterPts.length > 0 ? rawCenterPts[0].z : 43 * K2_SCALE;
  let endZ = rawCenterPts.length > 0 ? rawCenterPts[rawCenterPts.length - 1].z : -42 * K2_SCALE;
  if (finishHeader) {
    const fc = new THREE.Box3().setFromObject(finishHeader).getCenter(new THREE.Vector3());
    endZ = fc.z;
    // Align finish arch horizontally onto the actual curved road center at the end
    const endRoadX = rawCenterPts.length > 0 ? rawCenterPts[rawCenterPts.length - 1].x : 0;
    const localShiftX = (endRoadX - fc.x) / K2_SCALE;
    if (Math.abs(localShiftX) > 0.05) {
      for (const part of finishArchParts) {
        part.position.x += localShiftX;
      }
    }
  }

  // Ground cork ribbon top at Y = 0 and START at Z = 0
  model.position.set(0, -surfaceTopY, -startZ);
  model.updateMatrixWorld(true);
  group.add(model);

  const centerPts = rawCenterPts.map((p) => ({ x: p.x, z: p.z - startZ }));
  const courseLength = Math.max(40, Math.abs(startZ - endZ));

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

  console.info('[CHEESE ESCAPE] Stage 4 Kitchen2 GLB aligned:', {
    scale: K2_SCALE,
    surfaceTopY: Number(surfaceTopY.toFixed(3)),
    startZ: Number(startZ.toFixed(2)),
    endZ: Number(endZ.toFixed(2)),
    courseLength: Number(courseLength.toFixed(2)),
    centerSamples: centerPts.length,
  });

  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.receiveShadow = true;
    }
  });

  // Shared Speed Boost Pads (turn into red reverse slow traps on return!)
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

  // 1. Speed Boost Pads (ダッシュパネル → 復路は減速トラップ!)
  const boostFractions = [0.10, 0.27, 0.46, 0.65, 0.84];
  boostFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i % 2 === 0 ? -0.9 : 0.9;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(z) + ox, z, 1.05, 2.35, `k2_boost_${i}`);
  });

  // 2. Turbo Mini-Cheeses
  const cheeseFractions = [0.06, 0.16, 0.24, 0.36, 0.52, 0.61, 0.75, 0.90];
  cheeseFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = ((i % 3) - 1) * 1.4;
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(z) + ox, z, `k2_tcheese_${i}`, i * 0.9);
  });

  // 3. Spring Pads
  const springFractions = [0.19, 0.55, 0.79];
  const springCoilMat = new THREE.MeshStandardMaterial({ color: 0xb9c5cf, roughness: 0.25, metalness: 0.88 });
  const springTopMat = new THREE.MeshStandardMaterial({
    color: 0x38d18a,
    emissive: 0x107a49,
    emissiveIntensity: 0.3,
    roughness: 0.35,
  });
  springFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = i === 1 ? 1.1 : -1.1;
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
      id: `k2_spring_${i}`,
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

  // 4. Rolling Giant Tomatoes crossing the cork track
  const tomatoMat = new THREE.MeshPhysicalMaterial({
    color: 0xd93829,
    roughness: 0.2,
    clearcoat: 0.8,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.7 });
  const tomatoFractions = [0.14, 0.39, 0.63, 0.87];
  tomatoFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const cx = getCenterX(z);
    const tGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.76, 18, 14), tomatoMat);
    body.scale.set(1, 0.88, 1);
    body.castShadow = true;
    tGroup.add(body);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.28, 6), stemMat);
    stem.position.y = 0.72;
    tGroup.add(stem);
    tGroup.position.set(cx, 0.68, z);
    group.add(tGroup);

    obstacles.push({
      id: `k2_tomato_${i}`,
      kind: 'tomato',
      mesh: tGroup,
      baseX: cx,
      baseY: 0.68,
      baseZ: z,
      currentX: cx,
      currentY: 0.68,
      currentZ: z,
      halfW: 0.72,
      halfH: 0.68,
      halfD: 0.72,
      phaseOffset: i * 1.6,
      speed: 1.25 + (i % 2) * 0.25,
      amplitude: 1.85,
      direction: i % 2 === 0 ? 1 : -1,
      isSolid: true,
    });
  });

  // 5. Jumpable Cutting-Board / Butter Hurdles
  const hurdleMat = new THREE.MeshStandardMaterial({
    map: textures.cuttingBoard,
    color: 0xe6be8a,
    roughness: 0.52,
  });
  const hurdleFractions = [0.32, 0.58, 0.73];
  hurdleFractions.forEach((f, i) => {
    const z = -courseLength * f;
    const ox = (i % 2 === 0 ? 1 : -1) * 0.85;
    const x = getCenterX(z) + ox;
    const hurdle = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.84, 0.78), hurdleMat);
    hurdle.position.set(x, 0.42, z);
    hurdle.castShadow = true;
    group.add(hurdle);

    obstacles.push({
      id: `k2_hurdle_${i}`,
      kind: 'toyBlock',
      mesh: hurdle,
      baseX: x,
      baseY: 0.42,
      baseZ: z,
      currentX: x,
      currentY: 0.42,
      currentZ: z,
      halfW: 0.92,
      halfH: 0.42,
      halfD: 0.42,
      phaseOffset: i * 1.3,
      speed: 1.0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  });

  // 6. Gentle cross-breeze Kitchen Fan midway
  const fanZ = -courseLength * 0.44;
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
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x2f7c78, roughness: 0.28, metalness: 0.3 });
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
    id: 'k2_fan_0',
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

  // Grand Cheese Monument placed cleanly at the finish header!
  const endCenterX = getCenterX(-courseLength);
  const cheeseGroup = new THREE.Group();
  cheeseGroup.name = 'k2_grand_cheese_group';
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
  const dustParticles = createDustMotes(120, courseLength + 12, 24);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: true,
    stageId: 'kitchen2',
    courseLength,
    laneX: [-1.75, 0, 1.75] as const,
    wallHalfWidth: 2.55,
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
      turboCheeseMat.dispose();
      springCoilMat.dispose();
      springTopMat.dispose();
      tomatoMat.dispose();
      stemMat.dispose();
      hurdleMat.dispose();
      bladeMat.dispose();
      windMat.dispose();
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

/**
 * Builds Stage 5: 屋根裏 (Attic) — a richly atmospheric procedural winding timber attic course!
 * Features:
 * - Sweeping S-curved aged plank runway over dark subfloor joists
 * - Giant A-frame cedar rafters, sloped roof panels, golden dormer sunbeams & Edison bulbs
 * - Huge lacy translucent cobwebs draped in rafter corners & swirling golden dust motes
 * - Attic-themed gimmicks: sticky floor spiderwebs (slow zone + plank stepping stones),
 *   rolling dust bunnies, spinning wooden thread spools, swinging brass lantern pendulums,
 *   dusty cardboard boxes, antique book hurdles, mattress spring coils, gable exhaust vents,
 *   conveyor strips (same arrow orientation on return!), speed boost pads & turbo mini-cheeses!
 */
function buildProceduralAttic(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 14.0 + Math.sin(t * Math.PI * 6.0) * 2.8;
  };

  const trackDisposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    trackDisposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackDisposables.push(m);
    return m;
  };

  // Helper to build a smooth curved horizontal ribbon along getCenterX(z)
  const buildCurvedRibbon = (
    zStart: number,
    zEnd: number,
    steps: number,
    halfWidth: number,
    yTop: number,
    offsetX: number,
    uTile: number,
    vTile: number,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const z = zStart + (zEnd - zStart) * f;
      const cx = getCenterX(z) + offsetX;
      positions.push(cx - halfWidth, yTop, z, cx + halfWidth, yTop, z);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, f * vTile, uTile, f * vTile);
      if (i < steps) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return trackGeom(geo);
  };

  // Helper to build a raised curved timber curb along one side of the runway
  const buildCurvedRail = (side: -1 | 1): THREE.Mesh => {
    const pts: THREE.Vector3[] = [];
    const railXOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railXOff, 0.28, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = trackGeom(new THREE.TubeGeometry(curve, 120, 0.36, 8, false));
    const mesh = new THREE.Mesh(tube, beamDarkMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Materials
  const floorPlankMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.atticWood,
      bumpMap: textures.woodBump,
      bumpScale: 0.06,
      roughness: 0.84,
      metalness: 0.03,
    }),
  );
  const beamDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const roofPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3626,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const laneChalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xefe2c6,
      roughness: 0.95,
      transparent: true,
      opacity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const cobwebMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.cobweb,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const sunbeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe09c,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const boxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa47b50, roughness: 0.86 }));
  const tapeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9c293, roughness: 0.65 }));
  const suitcaseRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c3329, roughness: 0.68 }));
  const suitcaseTanMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f6236, roughness: 0.72 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc99c47, roughness: 0.28, metalness: 0.82 }));
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.42, metalness: 0.78 }));
  const twineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdac8a6, roughness: 0.9 }));
  const woodSpoolMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7d512f, roughness: 0.76 }));
  const bookBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f536f, roughness: 0.72 }));
  const bookBurgundyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f2d36, roughness: 0.74 }));
  const pageMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.88 }));
  const velvetRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb63532, roughness: 0.78 }));
  const bulbGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe29a }));
  const bulbHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd175,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustBunnyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b8279, roughness: 0.96 }));
  const dustTuftMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa69d92, roughness: 0.98 }));
  const jarGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd8e8e0,
      roughness: 0.14,
      transparent: true,
      opacity: 0.48,
      clearcoat: 0.7,
    }),
  );
  const cobwebFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.atticWebMat,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  // 1. Curved Attic Plank Runway + solid underside deck + timber side curbs
  const runway = new THREE.Mesh(buildCurvedRibbon(18, -(L + 28), 140, halfTrackW, 0, 0, 1, 2.2), floorPlankMat);
  runway.receiveShadow = true;
  group.add(runway);

  // Solid underside shadow skirts along edges
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b1b11, roughness: 0.92, side: THREE.DoubleSide }),
  );
  for (const side of [-1, 1] as const) {
    const pos: number[] = [];
    const idx: number[] = [];
    const steps = 90;
    const xOff = side * halfTrackW;
    for (let i = 0; i <= steps; i++) {
      const z = 18 - (i / steps) * (L + 46);
      const cx = getCenterX(z) + xOff;
      pos.push(cx, 0, z, cx, -2.4, z);
      if (i < steps) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const skGeo = trackGeom(new THREE.BufferGeometry());
    skGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    skGeo.setIndex(idx);
    skGeo.computeVertexNormals();
    const sk = new THREE.Mesh(skGeo, skirtMat);
    group.add(sk);
  }

  // Subtle dusty lane guides
  for (const lx of [-1.7, 1.7]) {
    const guide = new THREE.Mesh(buildCurvedRibbon(0, -L, 120, 0.06, 0.025, lx, 1, 1), laneChalkMat);
    group.add(guide);
  }

  group.add(buildCurvedRail(-1), buildCurvedRail(1));

  // Subfloor void far below with exposed timber joists (InstancedMesh)
  const subfloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(180, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x241911, roughness: 0.96 })),
  );
  subfloor.rotation.x = -Math.PI / 2;
  subfloor.position.set(0, -12.5, -L / 2);
  group.add(subfloor);

  const joistGeo = trackGeom(new THREE.BoxGeometry(72, 1.6, 1.8));
  const joistCount = 46;
  const joists = new THREE.InstancedMesh(joistGeo, beamDarkMat, joistCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < joistCount; i++) {
    const z = 12 - i * 16.5;
    dummy.position.set(getCenterX(z), -11.4, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    joists.setMatrixAt(i, dummy.matrix);
  }
  joists.instanceMatrix.needsUpdate = true;
  joists.computeBoundingSphere();
  group.add(joists);

  // 2. Giant A-Frame Rafters, Sloped Roof Enclosure, Draped Cobwebs, Sunbeams & Edison Bulbs
  const rafterLegGeo = trackGeom(new THREE.BoxGeometry(1.5, 29.0, 1.5));
  const tieBeamGeo = trackGeom(new THREE.BoxGeometry(24.0, 1.25, 1.3));
  const ridgeGeo = trackGeom(new THREE.BoxGeometry(1.8, 1.8, 36));
  const roofSlopeGeo = trackGeom(new THREE.BoxGeometry(0.6, 29.5, 36));
  const cobwebGeo = trackGeom(new THREE.PlaneGeometry(10.5, 10.5));
  const sunbeamGeo = trackGeom(new THREE.PlaneGeometry(9.0, 34));
  const cordGeo = trackGeom(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 6));
  const bulbGeo = trackGeom(new THREE.SphereGeometry(0.55, 10, 10));
  const haloGeo = trackGeom(new THREE.SphereGeometry(1.9, 10, 10));

  for (let z = 6; z > -(L + 24); z -= 34) {
    const idx = Math.abs(Math.floor(z / 34));
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    // Exact A-frame rafters meeting cleanly at ridge (0, 20.6) from eaves (±17.5, -1.0)
    const slopeAngle = Math.atan2(17.5, 21.6); // ~0.681 rad
    for (const side of [-1, 1] as const) {
      const leg = new THREE.Mesh(rafterLegGeo, beamDarkMat);
      leg.position.set(side * 8.75, 9.8, 0);
      leg.rotation.z = side * slopeAngle;
      frame.add(leg);

      // Sloped attic roof sheathing flush outside the rafters
      const roof = new THREE.Mesh(roofSlopeGeo, roofPanelMat);
      roof.position.set(side * 9.55, 10.35, 0);
      roof.rotation.z = side * slopeAngle;
      frame.add(roof);
    }

    // High cross-beam & ridge beam
    const tie = new THREE.Mesh(tieBeamGeo, beamDarkMat);
    tie.position.set(0, 14.4, 0);
    frame.add(tie);

    const ridge = new THREE.Mesh(ridgeGeo, beamDarkMat);
    ridge.position.set(0, 20.6, 0);
    frame.add(ridge);

    // Draped translucent corner cobwebs hanging cleanly out of center sightline
    for (const side of [-1, 1] as const) {
      if ((idx + (side === 1 ? 1 : 0)) % 2 === 0 || idx % 3 === 0) {
        const web = new THREE.Mesh(cobwebGeo, cobwebMat);
        web.position.set(side * 7.8, 10.6, 0.8);
        web.scale.set(side === 1 ? -1 : 1, 1, 1);
        web.rotation.z = side * 0.14;
        frame.add(web);
      }
    }

    // Warm diagonal dormer sunbeam shafts every 2nd bay
    if (idx % 2 === 1) {
      const shaft = new THREE.Mesh(sunbeamGeo, sunbeamMat);
      shaft.position.set(idx % 4 === 1 ? -5.0 : 5.0, 9.5, 0);
      shaft.rotation.z = idx % 4 === 1 ? -0.45 : 0.45;
      shaft.rotation.y = 0.25;
      frame.add(shaft);
    }

    // Hanging glowing Edison lightbulb every 3rd bay
    if (idx % 3 === 1) {
      const bulbX = idx % 2 === 0 ? -4.2 : 4.2;
      const cord = new THREE.Mesh(cordGeo, ironMat);
      cord.position.set(bulbX, 11.8, 0);
      const bulb = new THREE.Mesh(bulbGeo, bulbGlowMat);
      bulb.position.set(bulbX, 8.4, 0);
      const halo = new THREE.Mesh(haloGeo, bulbHaloMat);
      halo.position.set(bulbX, 8.4, 0);
      frame.add(cord, bulb, halo);
    }

    group.add(frame);
  }

  // 3. Attic Flank Scenery (Cardboard boxes, vintage suitcases, crates, antique books)
  for (let z = -22; z > -L + 10; z -= 44) {
    const idx = Math.abs(Math.floor(z / 44));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 4.2 + (idx % 2) * 1.4);
      const prop = new THREE.Group();
      prop.position.set(sx, -0.4, z + (side * 8));
      prop.rotation.y = side * (0.18 + (idx % 3) * 0.12);

      if ((idx + (side === 1 ? 1 : 0)) % 3 === 0) {
        // Stacked dusty cardboard boxes with packing tape
        const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 3.6, 4.4)), boxMat);
        b1.position.y = 1.8;
        const t1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.46, 0.35, 0.7)), tapeMat);
        t1.position.y = 3.45;
        const b2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.2, 2.5, 3.2)), boxMat);
        b2.position.set(0.3, 4.85, -0.2);
        b2.rotation.y = 0.28;
        prop.add(b1, t1, b2);
      } else if ((idx + (side === 1 ? 1 : 0)) % 3 === 1) {
        // Vintage leather suitcase stack with brass clasps
        const c1 = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(4.2, 1.8, 5.8)),
          idx % 2 === 0 ? suitcaseRedMat : suitcaseTanMat,
        );
        c1.position.y = 0.9;
        const strapL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.32, 1.88, 0.42)), brassMat);
        strapL.position.set(0, 0.9, -1.6);
        const strapR = strapL.clone();
        strapR.position.z = 1.6;
        const c2 = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(3.4, 1.4, 4.4)),
          idx % 2 === 0 ? suitcaseTanMat : suitcaseRedMat,
        );
        c2.position.set(0.2, 2.5, 0.2);
        c2.rotation.y = -0.22;
        prop.add(c1, strapL, strapR, c2);
      } else {
        // Giant antique book pile + cobweb accent
        const bk1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.0, 1.1, 5.2)), bookBlueMat);
        bk1.position.y = 0.55;
        const pg1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.75, 0.88, 4.9)), pageMat);
        pg1.position.set(0.16, 0.55, 0);
        const bk2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.4, 0.95, 4.6)), bookBurgundyMat);
        bk2.position.set(-0.2, 1.58, 0.15);
        bk2.rotation.y = 0.35;
        prop.add(bk1, pg1, bk2);
      }
      group.add(prop);
    }
  }

  // 4. Attic-Themed Interactive Gimmicks (hugging getCenterX(z)!)
  const addBoxOrJar = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Dusty taped cardboard box
      const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.2, 2.2, 2.2)), boxMat);
      body.position.y = 1.1;
      body.castShadow = true;
      body.receiveShadow = true;
      const tape = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.24, 0.25, 0.55)), tapeMat);
      tape.position.y = 2.15;
      const label = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.9, 0.65, 0.08)), pageMat);
      label.position.set(0, 1.2, 1.12);
      g.add(body, tape, label);
    } else {
      // Vintage dusty mason jar
      const jar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.06, 2.75, 16)), jarGlassMat);
      jar.position.y = 1.38;
      jar.castShadow = true;
      const inner = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 1.4, 12)), twineMat);
      inner.position.y = 0.85;
      const lid = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.02, 1.02, 0.42, 16)), brassMat);
      lid.position.y = 2.86;
      lid.castShadow = true;
      g.add(jar, inner, lid);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `attic_box_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.2,
      baseZ: z,
      currentX: x,
      currentY: 1.2,
      currentZ: z,
      halfW: 1.12,
      halfH: 1.3,
      halfD: 1.12,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBookHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const coverMat = colorIdx % 2 === 0 ? bookBlueMat : bookBurgundyMat;
    const book = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.72, 1.15)), coverMat);
    book.position.y = 0.48;
    book.castShadow = true;
    const pages = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.58, 0.56, 1.0)), pageMat);
    pages.position.set(0, 0.48, 0.12);
    const propL = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.2, 0.32, 8)), brassMat);
    propL.position.set(-1.1, 0.16, 0);
    const propR = propL.clone();
    propR.position.x = 1.1;
    g.add(book, pages, propL, propR);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `attic_book_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.45,
      baseZ: z,
      currentX: x,
      currentY: 0.45,
      currentZ: z,
      halfW: 1.34,
      halfH: 0.52,
      halfD: 0.58,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addDustBunny = (z: number, phaseOffset: number, speed = 1.4) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(1.06, 1)), dustBunnyMat);
    core.castShadow = true;
    g.add(core);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tuft = new THREE.Mesh(trackGeom(new THREE.DodecahedronGeometry(0.46, 0)), dustTuftMat);
      tuft.position.set(Math.cos(a) * 0.78, Math.sin(i * 1.9) * 0.42, Math.sin(a) * 0.78);
      g.add(tuft);
    }
    const cx = getCenterX(z);
    g.position.set(cx, 1.0, z);
    group.add(g);

    obstacles.push({
      id: `attic_dust_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.0,
      baseZ: z,
      currentX: cx,
      currentY: 1.0,
      currentZ: z,
      halfW: 1.02,
      halfH: 0.96,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.3,
      direction: 1,
      isSolid: true,
    });
  };

  const addThreadSpool = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.88;
    holder.add(rotor);

    const thread = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.76, 0.76, 3.1, 18)), twineMat);
    thread.rotation.z = Math.PI / 2;
    thread.castShadow = true;
    rotor.add(thread);
    for (const side of [-1, 1] as const) {
      const flange = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.96, 0.96, 0.34, 18)), woodSpoolMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.x = side * 1.65;
      flange.castShadow = true;
      rotor.add(flange);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `attic_spool_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.88,
      baseZ: z,
      currentX: cx,
      currentY: 0.88,
      currentZ: z,
      halfW: 1.82,
      halfH: 0.88,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.55, 0.65)), beamDarkMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const chain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 4.3, 8)), ironMat);
    chain.position.set(0, -2.15, 0);
    pivot.add(chain);

    const lanternBody = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 0.96, 1.45, 10)), brassMat);
    lanternBody.position.set(0, -4.45, 0);
    lanternBody.castShadow = true;
    pivot.add(lanternBody);

    const lanternGlow = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.72, 0.72, 0.85, 10)), bulbGlowMat);
    lanternGlow.position.set(0, -4.45, 0);
    pivot.add(lanternGlow);

    group.add(frame);

    obstacles.push({
      id: `attic_lantern_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addStickySpiderweb = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const webSlab = new THREE.Mesh(buildCurvedRibbon(z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1), cobwebFloorMat);
    webSlab.receiveShadow = true;
    group.add(webSlab);

    obstacles.push({
      id: `attic_web_${z}`,
      kind: 'cheeseRiver',
      mesh: webSlab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'クモの巣！',
    });

    // Safe elevated wooden plank stepping stones to hop over the sticky web!
    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const plat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), woodSpoolMat);
      plat.position.set(px, 0.68, pz);
      plat.castShadow = true;
      plat.receiveShadow = true;
      group.add(plat);

      obstacles.push({
        id: `attic_plank_${z}_${i}`,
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

  const addAtticConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.conveyorOutbound,
        roughness: 0.56,
        metalness: 0.12,
      }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `attic_conveyor_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addMattressSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const coil = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 1.04, 0.36, 14)), brassMat);
    coil.position.y = 0.18;
    padGroup.add(coil);

    const cushion = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.14, 0.2, 18)), velvetRedMat);
    cushion.position.y = 0.38;
    cushion.castShadow = true;
    padGroup.add(cushion);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `attic_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.22,
      halfH: 0.4,
      halfD: 1.22,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cushion],
    });
  };

  const addVentFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.85, 1.85, 0.88, 16)), ironMat);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(side * 6.4, 2.0, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.0, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.6, 0.42)), brassMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.78;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.78;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf0e6d2, transparent: true, opacity: 0.42 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `attic_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '換気扇の風！',
    });
  };

  // Curated attic pacing along 720 units
  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addBoxOrJar(segment % 3, zCursor, segment);
        addBookHurdle((segment + 1) % 3, zCursor - 16, segment);
        addAtticConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addStickySpiderweb(zCursor - 10, 22);
        addMattressSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addDustBunny(zCursor, segment * 1.3, 1.45);
        addBoxOrJar((segment + 1) % 3, zCursor - 22, segment + 1);
        addMattressSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addBookHurdle(0, zCursor - 22, segment);
        addBookHurdle(2, zCursor - 22, segment + 1);
        zCursor -= 50;
        break;
      case 4:
        addVentFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addThreadSpool(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addThreadSpool(zCursor, segment * 0.7);
        addStickySpiderweb(zCursor - 24, 20);
        addBoxOrJar((segment + 2) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  // Speed Boost Pads (gold outbound → red slow trap return, same -Z direction!) & Turbo Cheeses
  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 102) {
    const lane = Math.abs(Math.floor(bz / 102)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(
      group,
      obstacles,
      boostMat,
      getCenterX(bz) + COURSE_CONFIG.laneX[lane],
      bz,
      1.12,
      2.55,
      `attic_boost_${bz}`,
    );
    addTurboCheesePickup(
      group,
      obstacles,
      turboCheeseMat,
      getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane],
      bz - 34,
      `attic_tcheese_${bz}`,
      Math.abs(bz) * 0.05,
    );
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(260, L + 20, 44);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'attic',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of trackDisposables) d.dispose();
    },
  };
}

/** Shared curved horizontal ribbon geometry with upward (+Y) face winding */
function createCurvedRibbonGeometry(
  getCenterX: (z: number) => number,
  zStart: number,
  zEnd: number,
  steps: number,
  halfWidth: number,
  yTop: number,
  offsetX: number,
  uTile: number,
  vTile: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const z = zStart + (zEnd - zStart) * f;
    const cx = getCenterX(z) + offsetX;
    positions.push(cx - halfWidth, yTop, z, cx + halfWidth, yTop, z);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, f * vTile, uTile, f * vTile);
    if (i < steps) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds Stage 6: 子ども部屋 (Kids' Room)
 * Bright, joyful pastel bedroom filled with giant wooden blocks, crayon boxes,
 * bunting flags, bouncy balls, spilled slime puddles, pinwheel fans & plush toy scenery!
 */
function buildProceduralKids(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 700;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.5) * 11.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const playmatMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kidsMat,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const railBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5caae8, roughness: 0.48 }));
  const wallCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff3df, roughness: 0.85 }));
  const wallSkyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8fd0f5, roughness: 0.82 }));
  const carpetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xead4ba, roughness: 0.94 }));
  const cloudMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  const slimeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kidsSlime,
      roughness: 0.16,
      metalness: 0.04,
      emissive: 0x388e99,
      emissiveIntensity: 0.2,
    }),
  );
  const woodBlockMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xef5a5a, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4ca6e8, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x55c47f, roughness: 0.46 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xb07ee8, roughness: 0.46 })),
  ];
  const naturalWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6c391, roughness: 0.56 }));
  const whiteTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 }));
  const stringMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4e3d0, roughness: 0.8 }));
  const starGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd54a,
      emissive: 0xd98a00,
      emissiveIntensity: 0.24,
      roughness: 0.3,
      metalness: 0.35,
    }),
  );
  const bounceTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3fd0c9,
      emissive: 0x16807c,
      emissiveIntensity: 0.25,
      roughness: 0.32,
    }),
  );
  const teddyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb97b4c, roughness: 0.92 }));
  const snoutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeed4b5, roughness: 0.88 }));
  const darkEyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x261d19, roughness: 0.3 }));

  // 1. Curved Pastel Playmat Track & Blue Foam Side Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    playmatMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.28, z));
    }
    const tube = trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.36, 8, false));
    const rail = new THREE.Mesh(tube, side === -1 ? railBlueMat : woodBlockMats[0]);
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }

  // Bedroom carpet below + sunlit pastel side walls with floating cloud decals
  const carpet = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(180, L + 180)), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, -10.5, -L / 2);
  group.add(carpet);

  for (const side of [-1, 1] as const) {
    const wallLower = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.5, 16, L + 140)), wallCreamMat);
    wallLower.position.set(side * 34, 4, -L / 2);
    group.add(wallLower);
    const wallUpper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.4, 24, L + 140)), wallSkyMat);
    wallUpper.position.set(side * 34, 24, -L / 2);
    group.add(wallUpper);
  }

  // 2. Overhead Colorful Pennant Bunting Strings + Cloud Wall Decals
  const flagGeo = trackGeom(new THREE.ConeGeometry(0.95, 1.8, 3));
  const cloudPuffGeo = trackGeom(new THREE.SphereGeometry(2.2, 10, 8));
  for (let z = -10; z > -L; z -= 42) {
    const idx = Math.abs(Math.floor(z / 42));
    const cx = getCenterX(z);
    const arch = new THREE.Group();
    arch.position.set(cx, 0, z);

    // Gently drooping garland string across the track high overhead
    const ropePts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const f = s / 10;
      const x = -18 + f * 36;
      const sag = Math.sin(f * Math.PI) * 3.2;
      ropePts.push(new THREE.Vector3(x, 14.5 - sag, 0));
    }
    const ropeCurve = new THREE.CatmullRomCurve3(ropePts);
    const rope = new THREE.Mesh(trackGeom(new THREE.TubeGeometry(ropeCurve, 16, 0.08, 6, false)), stringMat);
    arch.add(rope);

    for (let k = 1; k <= 9; k++) {
      const p = ropeCurve.getPoint(k / 10);
      const flag = new THREE.Mesh(flagGeo, woodBlockMats[(idx + k) % woodBlockMats.length]);
      flag.position.set(p.x, p.y - 0.85, p.z);
      flag.rotation.z = Math.PI;
      arch.add(flag);
    }
    group.add(arch);

    // Soft puffy cloud cutouts on the pastel walls
    for (const side of [-1, 1] as const) {
      if ((idx + (side === 1 ? 1 : 0)) % 2 === 0) {
        const cloud = new THREE.Group();
        cloud.position.set(side * 32.3, 18 + (idx % 3) * 2.5, z + side * 6);
        const p1 = new THREE.Mesh(cloudPuffGeo, cloudMat);
        const p2 = new THREE.Mesh(cloudPuffGeo, cloudMat);
        p2.position.set(0, -0.6, 2.2);
        p2.scale.setScalar(0.8);
        const p3 = new THREE.Mesh(cloudPuffGeo, cloudMat);
        p3.position.set(0, -0.4, -2.1);
        p3.scale.setScalar(0.85);
        cloud.add(p1, p2, p3);
        group.add(cloud);
      }
    }
  }

  // 3. Giant Flanking Bedroom Toy Scenery (Blocks, Crayon Boxes, Teddy Bear, Picture Books)
  for (let z = -26; z > -L + 16; z -= 48) {
    const idx = Math.abs(Math.floor(z / 48));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 4.4 + (idx % 2) * 1.4);
      const prop = new THREE.Group();
      prop.position.set(sx, -0.2, z + side * 6);
      prop.rotation.y = side * (0.2 + (idx % 3) * 0.14);

      if ((idx + (side === 1 ? 1 : 0)) % 3 === 0) {
        // Giant wooden alphabet block pyramid
        const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 3.8, 3.8)), woodBlockMats[idx % 5]);
        b1.position.y = 1.9;
        const b2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.0, 3.0, 3.0)), woodBlockMats[(idx + 2) % 5]);
        b2.position.set(0.3, 5.3, -0.2);
        b2.rotation.y = 0.42;
        const b3 = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(2.1, 3.0, 4)), woodBlockMats[(idx + 4) % 5]);
        b3.position.set(0.3, 8.3, -0.2);
        prop.add(b1, b2, b3);
      } else if ((idx + (side === 1 ? 1 : 0)) % 3 === 1) {
        // Giant open crayon box with colorful tips sticking out
        const holder = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(4.4, 3.8, 3.2)), woodBlockMats[2]);
        holder.position.y = 1.9;
        prop.add(holder);
        for (let c = 0; c < 4; c++) {
          const cray = new THREE.Group();
          cray.position.set(-1.35 + c * 0.9, 4.4 + (c % 2) * 0.5, (c % 2 - 0.5) * 0.6);
          const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.38, 0.38, 3.6, 10)), woodBlockMats[(c + idx) % 5]);
          const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.38, 1.1, 10)), woodBlockMats[(c + idx) % 5]);
          tip.position.y = 2.35;
          cray.add(shaft, tip);
          prop.add(cray);
        }
      } else {
        // Cute giant sitting plush teddy bear silhouette
        const body = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(2.4, 14, 12)), teddyMat);
        body.scale.set(1.0, 1.15, 0.95);
        body.position.y = 2.5;
        const head = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.7, 14, 12)), teddyMat);
        head.position.y = 5.4;
        const snout = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.65, 10, 8)), snoutMat);
        snout.position.set(0, 5.1, side === -1 ? 1.4 : -1.4);
        const earL = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.6, 10, 8)), teddyMat);
        earL.position.set(-1.3, 6.7, 0);
        const earR = earL.clone();
        earR.position.x = 1.3;
        const nose = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.22, 8, 8)), darkEyeMat);
        nose.position.set(0, 5.2, side === -1 ? 1.98 : -1.98);
        prop.add(body, head, snout, earL, earR, nose);
      }
      group.add(prop);
    }
  }

  // 4. Kids' Room Gimmicks
  const addToyTower = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const b1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.15, 1.5, 2.15)), woodBlockMats[colorIdx % 5]);
    b1.position.y = 0.75;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.75, 1.35, 1.75)), woodBlockMats[(colorIdx + 2) % 5]);
    b2.position.y = 2.17;
    b2.rotation.y = 0.28;
    b2.castShadow = true;
    const cap = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(1.15, 1.1, 4)), whiteTrimMat);
    cap.position.y = 3.4;
    cap.rotation.y = Math.PI / 4;
    g.add(b1, b2, cap);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `kids_tower_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.1,
      halfH: 1.5,
      halfD: 1.1,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addCrayonHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const mat = woodBlockMats[colorIdx % 5];
    const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.36, 0.36, 2.2, 10)), mat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 0.56;
    shaft.castShadow = true;
    const tip = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.36, 0.72, 10)), mat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(1.46, 0.56, 0);
    const band = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.39, 0.39, 0.32, 10)), darkEyeMat);
    band.rotation.z = Math.PI / 2;
    band.position.set(-0.7, 0.56, 0);
    const baseL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.35, 0.42, 0.85)), naturalWoodMat);
    baseL.position.set(-0.85, 0.21, 0);
    const baseR = baseL.clone();
    baseR.position.x = 0.85;
    g.add(shaft, tip, band, baseL, baseR);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `kids_crayon_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.48,
      baseZ: z,
      currentX: x,
      currentY: 0.48,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.52,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBouncyBall = (z: number, phaseOffset: number, speed = 1.45, colorIdx = 0) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.06, 18, 14)),
      woodBlockMats[colorIdx % 5],
    );
    ball.castShadow = true;
    const stripe = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.95, 0.16, 8, 22)), whiteTrimMat);
    g.add(ball, stripe);

    const cx = getCenterX(z);
    g.position.set(cx, 1.02, z);
    group.add(g);

    obstacles.push({
      id: `kids_ball_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.02,
      baseZ: z,
      currentX: cx,
      currentY: 1.02,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.4,
      direction: 1,
      isSolid: true,
    });
  };

  const addToyRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.8, 0.8, 3.2, 18)), woodBlockMats[0]);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const hub = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 16)), woodBlockMats[2]);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = side * 1.68;
      rotor.add(hub);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `kids_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.8,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addMobileStarPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.55, 0.6)), railBlueMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const cord = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.1, 0.1, 4.3, 8)), whiteTrimMat);
    cord.position.set(0, -2.15, 0);
    pivot.add(cord);

    const starA = new THREE.Mesh(trackGeom(new THREE.OctahedronGeometry(1.12, 0)), starGoldMat);
    starA.position.set(0, -4.45, 0);
    starA.castShadow = true;
    pivot.add(starA);

    group.add(frame);

    obstacles.push({
      id: `kids_star_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addSlimePuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      slimeMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `kids_slime_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'ペタペタスライム！',
    });

    const lanePattern = [1, 0, 2];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const domino = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.4, 5.2)), whiteTrimMat);
      domino.position.set(px, 0.68, pz);
      domino.castShadow = true;
      domino.receiveShadow = true;
      group.add(domino);

      obstacles.push({
        id: `kids_domino_${z}_${i}`,
        kind: 'platform',
        mesh: domino,
        baseX: px,
        baseY: 0.68,
        baseZ: pz,
        currentX: px,
        currentY: 0.68,
        currentZ: pz,
        halfW: 1.48,
        halfH: 0.2,
        halfD: 2.65,
        phaseOffset: 0,
        speed: 0,
        amplitude: 0,
        direction: 1,
        isSolid: false,
      });
    }
  };

  const addKidsConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.5, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `kids_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addTrampoline = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), woodBlockMats[2]);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.18, 0.2, 20)), bounceTopMat);
    top.position.y = 0.38;
    top.castShadow = true;
    padGroup.add(base, top);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `kids_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addPinwheelFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const post = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.28, 0.32, 3.6, 10)), naturalWoodMat);
    post.position.set(side * 6.3, 1.8, 0);
    fanGroup.add(post);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.2, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.75, 0.65)), woodBlockMats[b % 4]);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.85;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.85;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `kids_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '風車の風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addToyTower(segment % 3, zCursor, segment);
        addCrayonHurdle((segment + 1) % 3, zCursor - 16, segment + 1);
        addKidsConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addSlimePuddle(zCursor - 10, 22);
        addTrampoline(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addBouncyBall(zCursor, segment * 1.3, 1.48, segment);
        addToyTower((segment + 2) % 3, zCursor - 22, segment + 3);
        addTrampoline(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addMobileStarPendulum(zCursor, segment * 0.85);
        addCrayonHurdle(0, zCursor - 22, segment);
        addCrayonHurdle(2, zCursor - 22, segment + 2);
        zCursor -= 50;
        break;
      case 4:
        addPinwheelFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addToyRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addToyRoller(zCursor, segment * 0.7);
        addSlimePuddle(zCursor - 24, 20);
        addToyTower((segment + 1) % 3, zCursor - 44, segment + 4);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `kids_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `kids_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(140, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'kids',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 7: 物置 (Storage Room / Shed)
 * Industrial concrete aisle flanked by towering steel racks packed with plastic totes,
 * red toolboxes, paint cans, spare rubber tires, oil slick puddles & caged overhead tube lights!
 */
function buildProceduralStorage(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 740;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.5) * 9.5 + Math.sin(t * Math.PI * 5.0) * 2.2;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.storageConcrete,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.42, metalness: 0.78 }));
  const steelDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x353b40, roughness: 0.55, metalness: 0.68 }));
  const shedWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c545c, roughness: 0.72, metalness: 0.35 }));
  const hazardYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe3b124, roughness: 0.46, metalness: 0.14 }));
  const coneOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe86420, roughness: 0.42 }));
  const toteBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d6491, roughness: 0.48 }));
  const toteGrayMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f777f, roughness: 0.55 }));
  const toolboxRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.36, metalness: 0.38 }));
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.88 }));
  const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbac3cc, roughness: 0.25, metalness: 0.88 }));
  const palletMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x99744d, roughness: 0.82 }));
  const tubeLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xeaf6ff }));
  const lampGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd570 }));
  const oilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.storageOil,
      roughness: 0.12,
      metalness: 0.42,
    }),
  );

  // 1. Curved Concrete Aisle + Steel Hazard Curbs
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    concreteMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.24, z));
    }
    const tube = trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.32, 8, false));
    const curb = new THREE.Mesh(tube, side === -1 ? hazardYellowMat : steelDarkMat);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Corrugated steel shed walls & dark subfloor
  const subfloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(160, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.92 })),
  );
  subfloor.rotation.x = -Math.PI / 2;
  subfloor.position.set(0, -1.6, -L / 2);
  group.add(subfloor);

  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.5, 30, L + 140)), shedWallMat);
    wall.position.set(side * 30, 13, -L / 2);
    group.add(wall);
  }

  // 2. Overhead Steel Roof Trusses + Industrial Fluorescent Tube Lights
  const trussGeo = trackGeom(new THREE.BoxGeometry(46, 1.35, 1.1));
  const postGeo = trackGeom(new THREE.BoxGeometry(1.1, 22, 1.1));
  const lightBarGeo = trackGeom(new THREE.BoxGeometry(9.5, 0.38, 0.95));
  for (let z = 4; z > -(L + 24); z -= 38) {
    const cx = getCenterX(z);
    const gantry = new THREE.Group();
    gantry.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trussGeo, steelDarkMat);
    beam.position.set(0, 16.5, 0);
    gantry.add(beam);
    for (const side of [-1, 1] as const) {
      const col = new THREE.Mesh(postGeo, steelMat);
      col.position.set(side * 19.5, 7, 0);
      gantry.add(col);
    }
    const fixture = new THREE.Mesh(lightBarGeo, tubeLightMat);
    fixture.position.set(0, 15.65, 0);
    gantry.add(fixture);
    group.add(gantry);
  }

  // 3. Towering Heavy-Duty Steel Shelving Racks packed with totes, toolboxes & tires!
  for (let z = -22; z > -L + 16; z -= 44) {
    const idx = Math.abs(Math.floor(z / 44));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const rx = cx + side * (wallHalfWidth + 5.6);
      const rack = new THREE.Group();
      rack.position.set(rx, 0, z);

      // Rack frame (4 steel uprights + 3 shelf decks)
      for (const px of [-2.4, 2.4]) {
        for (const pz of [-5.2, 5.2]) {
          const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.45, 13.5, 0.45)), steelDarkMat);
          post.position.set(px, 6.75, pz);
          rack.add(post);
        }
      }
      for (const sy of [1.2, 5.8, 10.4]) {
        const shelf = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(5.2, 0.35, 11.0)), steelMat);
        shelf.position.y = sy;
        rack.add(shelf);
      }

      // Shelf clutter: blue/gray storage totes, red toolboxes, spare tires
      const tote1 = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(3.8, 2.5, 4.4)),
        (idx + (side === 1 ? 1 : 0)) % 2 === 0 ? toteBlueMat : toteGrayMat,
      );
      tote1.position.set(0, 2.65, -2.4);
      const tb1 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.4, 1.9, 4.2)), toolboxRedMat);
      tb1.position.set(0, 2.35, 2.6);
      const tote2 = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.6, 2.4, 4.2)), toteGrayMat);
      tote2.position.set(0, 7.2, 2.2);
      const spare = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.45, 0.55, 8, 18)), tireMat);
      spare.rotation.y = Math.PI / 2;
      spare.position.set(0, 7.6, -2.5);
      const topBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(3.8, 2.2, 5.6)), toteBlueMat);
      topBox.position.set(0, 11.7, 0);
      rack.add(tote1, tb1, tote2, spare, topBox);

      group.add(rack);
    }
  }

  // 4. Storage Room Gimmicks
  const addStorageBlocker = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Giant paint can with steel lid rim
      const can = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 2.55, 16)), rimMat);
      can.position.y = 1.28;
      can.castShadow = true;
      const band = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(1.14, 1.14, 1.3, 16)),
        styleIdx % 4 === 0 ? toteBlueMat : toolboxRedMat,
      );
      band.position.y = 1.28;
      const rim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.12, 0.08, 8, 18)), steelDarkMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 2.54;
      g.add(can, band, rim);
    } else {
      // Orange traffic/safety cone on black rubber base
      const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.28, 2.0)), tireMat);
      base.position.y = 0.14;
      const cone = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.95, 2.55, 14)), coneOrangeMat);
      cone.position.y = 1.52;
      cone.castShadow = true;
      const stripe = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.46, 0.62, 0.45, 14)), tubeLightMat);
      stripe.position.y = 1.55;
      g.add(base, cone, stripe);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `stor_blk_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.08,
      halfH: 1.3,
      halfD: 1.08,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addToolboxHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.65, 0.72, 1.05)), toolboxRedMat);
    box.position.y = 0.36;
    box.castShadow = true;
    const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.1, 0.16, 0.16)), rimMat);
    handle.position.y = 0.82;
    const latchL = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, 0.24, 0.08)), rimMat);
    latchL.position.set(-0.7, 0.48, 0.54);
    const latchR = latchL.clone();
    latchR.position.x = 0.7;
    g.add(box, handle, latchL, latchR);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `stor_tb_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.45,
      baseZ: z,
      currentX: x,
      currentY: 0.45,
      currentZ: z,
      halfW: 1.3,
      halfH: 0.52,
      halfD: 0.55,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingTire = (z: number, phaseOffset: number, speed = 1.5) => {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.86, 0.38, 12, 20)), tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.55, 0.52, 12)), rimMat);
    hub.rotation.x = Math.PI / 2;
    g.add(tire, hub);

    const cx = getCenterX(z);
    g.position.set(cx, 1.15, z);
    group.add(g);

    obstacles.push({
      id: `stor_tire_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.15,
      baseZ: z,
      currentX: cx,
      currentY: 1.15,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.72,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addPipeRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.78, 0.78, 3.25, 18)), hazardYellowMat);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.9, 0.9, 0.34, 16)), steelDarkMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.68;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `stor_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.8,
      phaseOffset,
      speed: 1.18,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addWorkLampPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);

    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.55, 0.6)), steelDarkMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);

    const chain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 4.3, 8)), steelMat);
    chain.position.set(0, -2.15, 0);
    pivot.add(chain);

    const cage = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.88, 0.68, 1.35, 10)), hazardYellowMat);
    cage.position.set(0, -4.45, 0);
    cage.castShadow = true;
    const bulb = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.55, 10, 10)), lampGlowMat);
    bulb.position.set(0, -4.65, 0);
    pivot.add(cage, bulb);

    group.add(frame);

    obstacles.push({
      id: `stor_lamp_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.78,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addOilSlick = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      oilMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `stor_oil_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'オイルだまり！',
    });

    const lanePattern = [2, 0, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const pallet = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), palletMat);
      pallet.position.set(px, 0.68, pz);
      pallet.castShadow = true;
      pallet.receiveShadow = true;
      group.add(pallet);

      obstacles.push({
        id: `stor_pallet_${z}_${i}`,
        kind: 'platform',
        mesh: pallet,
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

  const addWarehouseConveyor = (lane: number, z: number, length = 18) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.5, metalness: 0.2 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `stor_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addShockSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const coil = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 1.04, 0.36, 14)), steelMat);
    coil.position.y = 0.18;
    const plate = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.14, 0.2, 18)), hazardYellowMat);
    plate.position.y = 0.38;
    plate.castShadow = true;
    padGroup.add(coil, plate);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `stor_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.22,
      halfH: 0.4,
      halfD: 1.22,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [plate],
    });
  };

  const addBlowerFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.85, 1.85, 0.9, 16)), steelDarkMat);
    housing.rotation.z = Math.PI / 2;
    housing.position.set(side * 6.4, 2.0, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.0, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.6, 0.42)), hazardYellowMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.78;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.78;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xdcebf5, transparent: true, opacity: 0.42 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `stor_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '送風機の風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addStorageBlocker(segment % 3, zCursor, segment);
        addToolboxHurdle((segment + 1) % 3, zCursor - 16);
        addWarehouseConveyor((segment + 2) % 3, zCursor - 34, 18);
        zCursor -= 54;
        break;
      case 1:
        addOilSlick(zCursor - 10, 22);
        addShockSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingTire(zCursor, segment * 1.3, 1.5);
        addStorageBlocker((segment + 1) % 3, zCursor - 22, segment + 1);
        addShockSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addWorkLampPendulum(zCursor, segment * 0.85);
        addToolboxHurdle(0, zCursor - 22);
        addToolboxHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addBlowerFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addPipeRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addPipeRoller(zCursor, segment * 0.7);
        addOilSlick(zCursor - 24, 20);
        addStorageBlocker((segment + 2) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 104) {
    const lane = Math.abs(Math.floor(bz / 104)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `stor_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `stor_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(190, L + 20, 38);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'storage',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 8: 夏祭り (Japanese Shrine Summer Festival)
 * Mouse-scale towering vermilion torii gates, glowing paper lanterns strung overhead,
 * giant colorful yatai stalls flanking BOTH sides, goldfish-scooping water basins,
 * taiko rollers, water-balloon yo-yos & booming dual-side finale fireworks near the goal!
 */
function buildProceduralMatsuri(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.8) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.8) * 9.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.matsuriStone,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const vermilionMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc93524, roughness: 0.42, metalness: 0.08 }));
  const darkLacquerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1b1d, roughness: 0.32, metalness: 0.25 }));
  const woodBoothMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7e4d29, roughness: 0.72 }));
  const woodLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc49562, roughness: 0.62 }));
  const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c442, roughness: 0.28, metalness: 0.8 }));
  const lanternRedMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff5a3c }),
  );
  const lanternWarmMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe49c }),
  );
  const boothGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffd27a }),
  );
  const norenColors = [0xc9322c, 0x2462a8, 0x1d8a7a, 0xd47d1e];
  const norenMats = norenColors.map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78 })),
  );
  const roofDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b2933, roughness: 0.68 }));
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.62 }));
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.matsuriWater,
      roughness: 0.16,
      metalness: 0.18,
      emissive: 0x0b3a54,
      emissiveIntensity: 0.35,
    }),
  );
  const cableMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x241d1c }));
  const treeDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3828, roughness: 0.92 }));

  // 1. Curved Shrine Cobblestone Path + Vermilion Edge Curbs
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    stoneMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.95);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.28, z));
    }
    const curb = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.34, 8, false)),
      vermilionMat,
    );
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Dark night shrine grounds extending outward
  const ground = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(240, L + 220)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x232024, roughness: 0.94 })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -1.2, -L / 2);
  group.add(ground);

  // Twinkling night sky stars above the shrine!
  const starGeo = trackGeom(new THREE.SphereGeometry(0.45, 5, 4));
  const starMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const stars = new THREE.InstancedMesh(starGeo, starMat, 140);
  const sDummy = new THREE.Object3D();
  for (let i = 0; i < 140; i++) {
    sDummy.position.set((Math.random() - 0.5) * 190, 42 + Math.random() * 55, -Math.random() * (L + 160) + 40);
    sDummy.scale.setScalar(0.6 + Math.random() * 1.4);
    sDummy.updateMatrix();
    stars.setMatrixAt(i, sDummy.matrix);
  }
  stars.instanceMatrix.needsUpdate = true;
  stars.computeBoundingSphere();
  group.add(stars);

  // 2. Towering Mouse-Scale Vermilion Torii Gates + Overhead Chochin Lantern Garlands
  const lanternGeo = trackGeom(new THREE.SphereGeometry(0.75, 10, 8));
  const lanternCapGeo = trackGeom(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 8));
  for (let z = -12; z > -L; z -= 88) {
    const cx = getCenterX(z);
    const torii = new THREE.Group();
    torii.position.set(cx, 0, z);
    for (const side of [-1, 1] as const) {
      const pillar = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.15, 21.5, 14)), vermilionMat);
      pillar.position.set(side * 10.6, 10.75, 0);
      pillar.castShadow = true;
      const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.45, 1.65, 2.2, 12)), darkLacquerMat);
      base.position.set(side * 10.6, 1.1, 0);
      torii.add(pillar, base);
    }
    const nuki = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(25.5, 1.4, 1.2)), vermilionMat);
    nuki.position.set(0, 17.5, 0);
    const kasagiRed = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(28.5, 1.35, 1.8)), vermilionMat);
    kasagiRed.position.set(0, 21.2, 0);
    const kasagiTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(30.2, 0.9, 2.2)), darkLacquerMat);
    kasagiTop.position.set(0, 22.15, 0);
    const plaque = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 3.3, 0.55)), darkLacquerMat);
    plaque.position.set(0, 19.4, 0.4);
    const plaqueFrame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 3.6, 0.35)), goldMat);
    plaqueFrame.position.set(0, 19.4, 0.2);
    torii.add(nuki, kasagiRed, kasagiTop, plaqueFrame, plaque);
    group.add(torii);
  }

  // Overhead festival lantern strings every 36m!
  for (let z = -26; z > -L; z -= 36) {
    const cx = getCenterX(z);
    const idx = Math.abs(Math.floor(z / 36));
    const strand = new THREE.Group();
    strand.position.set(cx, 0, z);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const f = s / 10;
      pts.push(new THREE.Vector3(-12.5 + f * 25, 12.6 - Math.sin(f * Math.PI) * 2.2, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    strand.add(new THREE.Mesh(trackGeom(new THREE.TubeGeometry(curve, 14, 0.08, 6, false)), cableMat));
    for (let k = 1; k <= 7; k++) {
      const p = curve.getPoint(k / 8);
      const l = new THREE.Mesh(lanternGeo, (k + idx) % 2 === 0 ? lanternRedMat : lanternWarmMat);
      l.scale.set(0.9, 1.25, 0.9);
      l.position.set(p.x, p.y - 0.95, p.z);
      const cap = new THREE.Mesh(lanternCapGeo, darkLacquerMat);
      cap.position.set(p.x, p.y - 0.12, p.z);
      strand.add(l, cap);
    }
    group.add(strand);
  }

  // 3. Giant Left & Right Festival Yatai Stalls (屋台) + Shrine Trees behind them!
  for (let z = -18; z > -L + 10; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const yx = cx + side * (wallHalfWidth + 6.8);
      const stall = new THREE.Group();
      stall.position.set(yx, 0, z);
      stall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;

      const theme = (idx + (side === 1 ? 2 : 0)) % norenMats.length;

      // Oversized wooden stall body + warm glowing interior wall
      const back = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(10.8, 7.6, 4.6)), woodBoothMat);
      back.position.set(0, 3.8, -1.6);
      const glowBack = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(9.6, 4.4)), boothGlowMat);
      glowBack.position.set(0, 4.6, 0.72);
      const counter = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.0, 2.7, 2.4)), woodLightMat);
      counter.position.set(0, 1.35, 1.4);

      // Sloped awning roof + hanging noren curtains
      const roof = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.7, 7.8)), roofDarkMat);
      roof.position.set(0, 8.6, 0.2);
      roof.rotation.x = 0.22;
      const noren = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(10.8, 2.1, 0.25)), norenMats[theme]);
      noren.position.set(0, 6.75, 2.55);

      // Side corner pillars + twin glowing hanging lanterns on each stall!
      for (const px of [-5.1, 5.1]) {
        const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.45, 7.8, 0.45)), woodLightMat);
        post.position.set(px, 3.9, 2.35);
        const lamp = new THREE.Mesh(lanternGeo, theme % 2 === 0 ? lanternRedMat : lanternWarmMat);
        lamp.scale.set(0.85, 1.25, 0.85);
        lamp.position.set(px * 0.82, 5.6, 2.9);
        stall.add(post, lamp);
      }

      stall.add(back, glowBack, counter, roof, noren);
      group.add(stall);

      // Towering dark cedar shrine tree behind every 2nd stall
      if (idx % 2 === 0) {
        const tree = new THREE.Group();
        tree.position.set(cx + side * (wallHalfWidth + 16.5), 0, z - 6);
        const trunk = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.1, 1.6, 12, 8)), woodBoothMat);
        trunk.position.y = 6;
        const crown = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(6.8, 17, 9)), treeDarkMat);
        crown.position.y = 16.5;
        tree.add(trunk, crown);
        group.add(tree);
      }
    }
  }

  // 4. Festival Gimmicks (all giant mouse-eye scale!)
  const addTaikoOrBarrel = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Giant festival Taiko drum upright
      const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.22, 2.15, 18)), vermilionMat);
      body.position.y = 1.08;
      body.castShadow = true;
      const head = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 0.14, 18)), whiteMat);
      head.position.y = 2.18;
      const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.22, 0.1, 8, 20)), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 1.08;
      g.add(body, head, band);
    } else {
      // Giant glowing floor chochin lantern obstacle
      const lamp = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.22, 14, 12)), lanternRedMat);
      lamp.scale.set(0.95, 1.28, 0.95);
      lamp.position.y = 1.52;
      const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.55, 0.55, 0.28, 12)), darkLacquerMat);
      top.position.y = 3.0;
      const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.65, 0.72, 0.28, 12)), darkLacquerMat);
      base.position.y = 0.14;
      g.add(lamp, top, base);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mat_blk_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.12,
      halfH: 1.32,
      halfD: 1.12,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addDangoHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const skewer = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 3.0, 8)), woodLightMat);
    skewer.rotation.z = Math.PI / 2;
    skewer.position.y = 0.62;
    const dColors = [0xffa6b8, 0xfff8eb, 0x67b868];
    for (let i = 0; i < 3; i++) {
      const ball = new THREE.Mesh(
        trackGeom(new THREE.SphereGeometry(0.46, 12, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: dColors[i], roughness: 0.42 })),
      );
      ball.position.set(-0.82 + i * 0.82, 0.62, 0);
      ball.castShadow = true;
      g.add(ball);
    }
    g.add(skewer);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mat_dango_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.5,
      baseZ: z,
      currentX: x,
      currentY: 0.5,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.52,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addWaterYoyo = (z: number, phaseOffset: number, speed = 1.48, colorIdx = 0) => {
    const g = new THREE.Group();
    const mat = norenMats[colorIdx % norenMats.length];
    const ball = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.06, 18, 14)), mat);
    ball.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.95, 0.14, 8, 22)), whiteMat);
    const knot = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.24, 8, 8)), goldMat);
    knot.position.y = 1.05;
    g.add(ball, band, knot);

    const cx = getCenterX(z);
    g.position.set(cx, 1.05, z);
    group.add(g);

    obstacles.push({
      id: `mat_yoyo_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.05,
      baseZ: z,
      currentX: cx,
      currentY: 1.05,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addTaikoRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.88;
    holder.add(rotor);
    const drum = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.86, 0.86, 3.3, 18)), vermilionMat);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    rotor.add(drum);
    for (const side of [-1, 1] as const) {
      const skin = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.88, 0.88, 0.22, 18)), whiteMat);
      skin.rotation.z = Math.PI / 2;
      skin.position.x = side * 1.66;
      rotor.add(skin);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `mat_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.88,
      baseZ: z,
      currentX: cx,
      currentY: 0.88,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.88,
      halfD: 0.84,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.65, 0.7)), vermilionMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rope = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.11, 0.11, 4.2, 8)), goldMat);
    rope.position.set(0, -2.1, 0);
    const chochin = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.05, 14, 12)), lanternRedMat);
    chochin.scale.set(0.95, 1.32, 0.95);
    chochin.position.set(0, -4.45, 0);
    pivot.add(rope, chochin);
    group.add(frame);

    obstacles.push({
      id: `mat_pend_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.08,
      halfD: 0.92,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addGoldfishPool = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      waterMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `mat_pool_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '金魚すくい！',
    });

    const lanePattern = [0, 2, 1];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const geta = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), woodLightMat);
      geta.position.set(px, 0.68, pz);
      geta.castShadow = true;
      geta.receiveShadow = true;
      group.add(geta);

      obstacles.push({
        id: `mat_geta_${z}_${i}`,
        kind: 'platform',
        mesh: geta,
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

  const addFestivalConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.5, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `mat_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addTaikoSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), vermilionMat);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.18, 0.2, 20)), goldMat);
    top.position.y = 0.38;
    top.castShadow = true;
    padGroup.add(base, top);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `mat_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addUchiwaFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const post = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.26, 0.32, 3.6, 10)), woodLightMat);
    post.position.set(side * 6.3, 1.8, 0);
    fanGroup.add(post);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.8, 2.2, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.75, 0.65)), b % 2 === 0 ? vermilionMat : goldMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.85;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.85;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffeec8, transparent: true, opacity: 0.45 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `mat_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '団扇の風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addTaikoOrBarrel(segment % 3, zCursor, segment);
        addDangoHurdle((segment + 1) % 3, zCursor - 16);
        addFestivalConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addGoldfishPool(zCursor - 10, 22);
        addTaikoSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addWaterYoyo(zCursor, segment * 1.3, 1.48, segment);
        addTaikoOrBarrel((segment + 2) % 3, zCursor - 22, segment + 1);
        addTaikoSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addDangoHurdle(0, zCursor - 22);
        addDangoHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addUchiwaFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addTaikoRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addTaikoRoller(zCursor, segment * 0.7);
        addGoldfishPool(zCursor - 24, 20);
        addTaikoOrBarrel((segment + 1) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 102) {
    const lane = Math.abs(Math.floor(bz / 102)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `mat_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `mat_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // 5. GRAND FINALE FIREWORKS (両サイドからバンバン打ち上がる花火!)
  interface FireworkShell {
    group: THREE.Group;
    rocket: THREE.Mesh;
    sparks: THREE.Mesh[];
    dirs: THREE.Vector3[];
    mat: THREE.MeshBasicMaterial;
    phase: 'idle' | 'rise' | 'burst';
    timer: number;
    originX: number;
    originZ: number;
    targetY: number;
    cooldown: number;
    side: -1 | 1;
  }
  const fwPalette = [0xffd94a, 0xff62a4, 0x4ee6ff, 0xff5242, 0x56f59e, 0xc082ff, 0xffad3b];
  const sparkGeo = trackGeom(new THREE.SphereGeometry(0.46, 6, 5));
  const rocketGeo = trackGeom(new THREE.SphereGeometry(0.42, 6, 5));
  const shells: FireworkShell[] = [];
  for (let i = 0; i < 10; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: fwPalette[i % fwPalette.length],
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const fg = new THREE.Group();
    const rocket = new THREE.Mesh(rocketGeo, mat);
    rocket.visible = false;
    fg.add(rocket);
    const sparks: THREE.Mesh[] = [];
    const dirs: THREE.Vector3[] = [];
    const sparkCount = 26;
    for (let s = 0; s < sparkCount; s++) {
      // Spherical burst ring with slight inner layer for rich chrysanthemum look
      const phi = Math.acos(1 - (2 * (s + 0.5)) / sparkCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * s;
      const spd = 8.5 + (s % 3) * 3.8;
      dirs.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd,
          Math.sin(phi) * Math.sin(theta) * spd,
        ),
      );
      const sp = new THREE.Mesh(sparkGeo, mat);
      sp.visible = false;
      fg.add(sp);
      sparks.push(sp);
    }
    group.add(fg);
    shells.push({
      group: fg,
      rocket,
      sparks,
      dirs,
      mat,
      phase: 'idle',
      timer: 0,
      originX: side * 18,
      originZ: -40,
      targetY: 22,
      cooldown: i * 0.28,
      side,
    });
  }

  let burstSoundCooldown = 0;
  const updateStageEffects = (
    dt: number,
    isReturn: boolean,
    playerDistRatio: number,
    playerZ: number,
    isClear: boolean,
    onBurst?: () => void,
  ): void => {
    const finaleActive = (isReturn && playerDistRatio <= 0.44) || isClear;
    burstSoundCooldown = Math.max(0, burstSoundCooldown - dt);

    for (const sh of shells) {
      if (sh.phase === 'idle') {
        if (!finaleActive) continue;
        sh.cooldown -= dt;
        if (sh.cooldown <= 0) {
          sh.phase = 'rise';
          sh.timer = 0;
          const aheadZ = playerZ - (24 + Math.random() * 34);
          sh.originZ = aheadZ;
          sh.originX = getCenterX(aheadZ) + sh.side * (13 + Math.random() * 10);
          sh.targetY = 16 + Math.random() * 14;
          sh.mat.opacity = 1;
          sh.mat.color.setHex(fwPalette[Math.floor(Math.random() * fwPalette.length)]);
          sh.rocket.visible = true;
          sh.rocket.position.set(sh.originX, 2, sh.originZ);
          for (const sp of sh.sparks) sp.visible = false;
        }
      } else if (sh.phase === 'rise') {
        sh.timer += dt;
        const riseDur = 0.58;
        const p = Math.min(1, sh.timer / riseDur);
        const y = 2 + (sh.targetY - 2) * (1 - Math.pow(1 - p, 2));
        sh.rocket.position.set(sh.originX, y, sh.originZ);
        if (p >= 1) {
          sh.phase = 'burst';
          sh.timer = 0;
          sh.rocket.visible = false;
          for (const sp of sh.sparks) {
            sp.visible = true;
            sp.position.set(sh.originX, sh.targetY, sh.originZ);
            sp.scale.setScalar(1.35);
          }
          if (burstSoundCooldown <= 0 && onBurst) {
            onBurst();
            burstSoundCooldown = 0.22;
          }
        }
      } else {
        sh.timer += dt;
        const burstDur = 1.45;
        const p = Math.min(1, sh.timer / burstDur);
        const ease = 1 - Math.pow(1 - p, 2.2);
        sh.mat.opacity = Math.max(0, 1 - p * 1.05);
        for (let i = 0; i < sh.sparks.length; i++) {
          const sp = sh.sparks[i];
          const d = sh.dirs[i];
          sp.position.set(
            sh.originX + d.x * ease * 1.15,
            sh.targetY + d.y * ease * 1.15 - p * p * 5.2,
            sh.originZ + d.z * ease * 1.15,
          );
          sp.scale.setScalar(Math.max(0.2, (1.4 - p * 1.05)));
        }
        if (p >= 1) {
          sh.phase = 'idle';
          sh.cooldown = 0.15 + Math.random() * 0.55;
          for (const sp of sh.sparks) sp.visible = false;
        }
      }
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(160, L + 20, 38);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'matsuri',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 9: 巨大バスルーム (Giant Bathroom)
 * Sparkling mint-white tiled ledge with colossal shampoo pump bottles, stacked fluffy towels,
 * ceramic cups with giant toothbrushes, rubber ducks, foamy bath puddles, soap-bar stepping stones,
 * hairdryer crosswinds, spinning paper-towel rollers & gently rising translucent soap bubbles!
 */
function buildProceduralBathroom(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.2) * 11.0;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const tileMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bathroomTile,
      roughness: 0.24,
      metalness: 0.08,
    }),
  );
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2eaf0, roughness: 0.14, metalness: 0.92 }));
  const wallMintMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbeae8, roughness: 0.48 }));
  const porcelainMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xf9fcfc, roughness: 0.12, clearcoat: 0.9 }),
  );
  const bottleMats = [
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0x3ec6c0, roughness: 0.22, clearcoat: 0.75 })),
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0xff8598, roughness: 0.22, clearcoat: 0.75 })),
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0x8ea8f5, roughness: 0.22, clearcoat: 0.75 })),
    trackMat(new THREE.MeshPhysicalMaterial({ color: 0xffd05c, roughness: 0.22, clearcoat: 0.75 })),
  ];
  const towelMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfff5e8, roughness: 0.92 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x8fd6d1, roughness: 0.92 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf9c0cc, roughness: 0.92 })),
  ];
  const duckYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffd426, roughness: 0.28 }));
  const duckBeakMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf07a24, roughness: 0.35 }));
  const spongeYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffdf5c, roughness: 0.88 }));
  const soapPinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffb3c8, roughness: 0.32 }));
  const foamMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bathroomFoam,
      roughness: 0.2,
      metalness: 0.05,
      emissive: 0x5caac0,
      emissiveIntensity: 0.18,
    }),
  );
  const bubbleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6faff,
      transparent: true,
      opacity: 0.44,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      depthWrite: false,
    }),
  );

  // 1. Glossy Tiled Bath Runway + Chrome Towel-Bar Side Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    tileMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.3, z));
    }
    const bar = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.3, 8, false)),
      chromeMat,
    );
    bar.castShadow = true;
    bar.receiveShadow = true;
    group.add(bar);
  }

  // Lower sparkling tiled floor + tall mint walls + overhead white frosted skylights
  const floor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(180, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x99cfd1, roughness: 0.32 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -10.5, -L / 2);
  group.add(floor);

  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.5, 42, L + 140)), wallMintMat);
    wall.position.set(side * 34, 15, -L / 2);
    group.add(wall);
  }

  // 2. Giant Mouse-Scale Flanking Bathroom Props (Shampoo Bottles, Towels, Rubber Ducks, Toothbrush Cups)
  for (let z = -22; z > -L + 12; z -= 42) {
    const idx = Math.abs(Math.floor(z / 42));
    const cx = getCenterX(z);
    for (const side of [-1, 1] as const) {
      const sx = cx + side * (wallHalfWidth + 5.6 + (idx % 2) * 1.4);
      const prop = new THREE.Group();
      prop.position.set(sx, -0.2, z + side * 5);
      prop.rotation.y = side * 0.25;

      const kind = (idx + (side === 1 ? 1 : 0)) % 4;
      if (kind === 0) {
        // Towering shampoo pump bottle
        const bMat = bottleMats[idx % bottleMats.length];
        const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(2.6, 2.8, 9.2, 16)), bMat);
        body.position.y = 4.6;
        const neck = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.75, 0.9, 1.8, 12)), porcelainMat);
        neck.position.y = 9.9;
        const spout = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 0.65, 0.95)), porcelainMat);
        spout.position.set(side === -1 ? 0.9 : -0.9, 10.9, 0);
        prop.add(body, neck, spout);
      } else if (kind === 1) {
        // Stack of giant fluffy bath towels
        for (let t = 0; t < 3; t++) {
          const towel = new THREE.Mesh(
            trackGeom(new THREE.BoxGeometry(5.6, 1.65, 7.2)),
            towelMats[(idx + t) % towelMats.length],
          );
          towel.position.set((t % 2) * 0.35, 0.82 + t * 1.68, 0);
          towel.rotation.y = (t - 1) * 0.08;
          prop.add(towel);
        }
      } else if (kind === 2) {
        // Giant yellow rubber duck!
        const dBody = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(2.8, 16, 12)), duckYellowMat);
        dBody.scale.set(1.0, 0.78, 1.32);
        dBody.position.y = 2.0;
        const dHead = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(1.75, 14, 12)), duckYellowMat);
        dHead.position.set(0, 4.4, 1.8);
        const beak = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.75, 1.4, 10)), duckBeakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 4.15, 3.55);
        prop.add(dBody, dHead, beak);
      } else {
        // Giant ceramic tumbler holding towering toothbrushes
        const cup = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(2.3, 1.95, 5.4, 16)), porcelainMat);
        cup.position.y = 2.7;
        prop.add(cup);
        for (let b = 0; b < 2; b++) {
          const brush = new THREE.Group();
          brush.position.set((b - 0.5) * 1.4, 6.8, 0);
          brush.rotation.z = (b - 0.5) * 0.24;
          const handle = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.32, 0.36, 9.0, 10)), bottleMats[(idx + b) % bottleMats.length]);
          const bristles = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.65, 1.9, 1.05)), porcelainMat);
          bristles.position.set(0.35, 3.5, 0);
          brush.add(handle, bristles);
          prop.add(brush);
        }
      }
      group.add(prop);
    }

    // Overhead chrome ceiling shower pipe frame high above
    if (idx % 2 === 0) {
      const pipe = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 42, 10)), chromeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(cx, 17.5, z);
      group.add(pipe);
    }
  }

  // 3. Bathroom Interactive Gimmicks
  const addBottleOrTPRoll = (lane: number, z: number, styleIdx: number) => {
    const g = new THREE.Group();
    if (styleIdx % 2 === 0) {
      // Giant upright toilet paper roll
      const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.16, 1.16, 2.35, 18)), porcelainMat);
      roll.position.y = 1.18;
      roll.castShadow = true;
      const core = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.42, 0.42, 2.4, 12)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xa6896b, roughness: 0.85 })),
      );
      core.position.y = 1.18;
      g.add(roll, core);
    } else {
      // Mini soap pump dispenser bottle
      const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.08, 1.16, 2.45, 14)), bottleMats[styleIdx % 4]);
      body.position.y = 1.22;
      body.castShadow = true;
      const pump = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.28, 0.35, 0.65, 10)), chromeMat);
      pump.position.y = 2.75;
      g.add(body, pump);
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `bath_blk_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.25,
      baseZ: z,
      currentX: x,
      currentY: 1.25,
      currentZ: z,
      halfW: 1.12,
      halfH: 1.3,
      halfD: 1.12,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addToothbrushHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.36, 0.56)), bottleMats[colorIdx % 4]);
    handle.position.y = 0.44;
    handle.castShadow = true;
    const bristles = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.95, 0.48, 0.52)), porcelainMat);
    bristles.position.set(0.8, 0.82, 0);
    g.add(handle, bristles);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `bath_tb_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.48,
      baseZ: z,
      currentX: x,
      currentY: 0.48,
      currentZ: z,
      halfW: 1.34,
      halfH: 0.54,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBathBomb = (z: number, phaseOffset: number, speed = 1.48, colorIdx = 0) => {
    const g = new THREE.Group();
    const sphere = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.04, 18, 14)),
      bottleMats[colorIdx % bottleMats.length],
    );
    sphere.castShadow = true;
    const fizzRing = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.12, 8, 20)), porcelainMat);
    g.add(sphere, fizzRing);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `bath_bomb_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addTowelRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 18)), porcelainMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 0.36, 12)), chromeMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.72;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `bath_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addShowerheadPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.52, 0.56)), chromeMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const hose = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.14, 0.14, 4.3, 8)), chromeMat);
    hose.position.set(0, -2.15, 0);
    const head = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.12, 0.62, 1.05, 14)), bottleMats[1]);
    head.position.set(0, -4.45, 0);
    pivot.add(hose, head);
    group.add(frame);

    obstacles.push({
      id: `bath_shower_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addFoamPuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      foamMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `bath_foam_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '泡のおふろ！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const soap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), soapPinkMat);
      soap.position.set(px, 0.68, pz);
      soap.castShadow = true;
      soap.receiveShadow = true;
      group.add(soap);

      obstacles.push({
        id: `bath_soap_${z}_${i}`,
        kind: 'platform',
        mesh: soap,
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

  const addBathConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.42, metalness: 0.12 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `bath_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addSpongeSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.05, 0.34, 16)), bottleMats[0]);
    base.position.y = 0.17;
    const sponge = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.22, 1.18, 0.24, 20)), spongeYellowMat);
    sponge.position.y = 0.4;
    sponge.castShadow = true;
    padGroup.add(base, sponge);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `bath_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [sponge],
    });
  };

  const addDryerFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const barrel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.75, 1.45, 2.2, 16)), bottleMats[1]);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(side * 6.5, 2.0, 0);
    fanGroup.add(barrel);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 2.0, 0);
    fanGroup.add(rotor);

    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), chromeMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const windMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), windMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `bath_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: 'ドライヤーの風！',
    });
  };

  let zCursor = -40;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addBottleOrTPRoll(segment % 3, zCursor, segment);
        addToothbrushHurdle((segment + 1) % 3, zCursor - 16, segment + 1);
        addBathConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addFoamPuddle(zCursor - 10, 22);
        addSpongeSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addBathBomb(zCursor, segment * 1.3, 1.48, segment);
        addBottleOrTPRoll((segment + 2) % 3, zCursor - 22, segment + 1);
        addSpongeSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addShowerheadPendulum(zCursor, segment * 0.85);
        addToothbrushHurdle(0, zCursor - 22, segment);
        addToothbrushHurdle(2, zCursor - 22, segment + 2);
        zCursor -= 50;
        break;
      case 4:
        addDryerFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addTowelRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addTowelRoller(zCursor, segment * 0.7);
        addFoamPuddle(zCursor - 24, 20);
        addBottleOrTPRoll((segment + 1) % 3, zCursor - 44, segment);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `bath_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `bath_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Gently rising iridescent soap bubbles!
  const bubbleGeo = trackGeom(new THREE.SphereGeometry(0.95, 12, 10));
  const bubbleCount = 52;
  const bubbles: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number; baseX: number }[] = [];
  for (let i = 0; i < bubbleCount; i++) {
    const bz = -Math.random() * L;
    const side = i % 2 === 0 ? 1 : -1;
    const bx = getCenterX(bz) + side * (3.5 + Math.random() * 14.5);
    const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
    const s = 0.55 + Math.random() * 1.45;
    mesh.scale.setScalar(s);
    mesh.position.set(bx, 1 + Math.random() * 18, bz);
    group.add(mesh);
    bubbles.push({
      mesh,
      speedY: 1.1 + Math.random() * 1.6,
      sway: 0.6 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      baseX: bx,
    });
  }

  let bubbleClock = 0;
  const updateStageEffects = (dt: number): void => {
    bubbleClock += dt;
    for (const b of bubbles) {
      b.mesh.position.y += dt * b.speedY;
      b.mesh.position.x = b.baseX + Math.sin(bubbleClock * 0.9 + b.phase) * b.sway;
      if (b.mesh.position.y > 22) b.mesh.position.y = 0.8;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'bathroom',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 10: ネズミの墓場 (Mouse Graveyard)
 * Eerie violet-midnight cemetery lined on BOTH sides with unmistakable giant mouse-shaped white skeletons
 * (round bone ear rings, snout with incisors, hollow eye sockets, ribcage, curling spine & tail bones),
 * crooked mossy tombstones, wrought-iron fences, gnarled dead trees, a glowing moon & floating hitodama wisps!
 */
function buildProceduralGraveyard(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 3.0) * 11.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.graveStone,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeae2cd,
      roughness: 0.62,
      metalness: 0.04,
      emissive: 0x3b384a,
      emissiveIntensity: 0.22,
    }),
  );
  const socketMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0b0812 }));
  const mossTombMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c626a, roughness: 0.94 }));
  const darkTombMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x42494d, roughness: 0.96 }));
  const ironMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26242d, roughness: 0.55, metalness: 0.72 }));
  const deadBarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c2426, roughness: 0.96 }));
  const coffinWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a2f27, roughness: 0.82 }));
  const soilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1d24, roughness: 0.98 }));
  const mireMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.graveMire,
      roughness: 0.22,
      metalness: 0.12,
      emissive: 0x3b8f50,
      emissiveIntensity: 0.42,
    }),
  );
  const lanternGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x9bffa8 }),
  );
  const wispGreenMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x7eff9a, transparent: true, opacity: 0.78 }),
  );
  const wispVioletMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xc58aff, transparent: true, opacity: 0.72 }),
  );

  // Shared geometries for mouse-shaped skeletons so dozens along both sides stay super fast!
  const skullCraniumGeo = trackGeom(new THREE.SphereGeometry(1.15, 12, 10));
  const snoutGeo = trackGeom(new THREE.ConeGeometry(0.66, 1.45, 10));
  const eyeSocketGeo = trackGeom(new THREE.SphereGeometry(0.32, 8, 8));
  const earRingGeo = trackGeom(new THREE.TorusGeometry(0.56, 0.11, 8, 16));
  const toothGeo = trackGeom(new THREE.BoxGeometry(0.14, 0.42, 0.14));
  const vertebraGeo = trackGeom(new THREE.CylinderGeometry(0.28, 0.24, 0.42, 8));
  const ribGeo = trackGeom(new THREE.TorusGeometry(0.95, 0.11, 6, 14, Math.PI * 1.15));
  const pelvisGeo = trackGeom(new THREE.BoxGeometry(1.25, 0.52, 0.65));
  const pawBoneGeo = trackGeom(new THREE.CylinderGeometry(0.11, 0.09, 1.35, 6));
  const tailSegGeo = trackGeom(new THREE.CylinderGeometry(0.11, 0.08, 0.68, 6));
  const moundGeo = trackGeom(new THREE.SphereGeometry(3.2, 10, 8));

  /** Constructs an unmistakable giant mouse-shaped white skeleton facing inward/angled eerily */
  const buildMouseSkeleton = (scale: number): THREE.Group => {
    const skel = new THREE.Group();
    skel.scale.setScalar(scale);

    // Skull
    const skull = new THREE.Group();
    skull.position.set(0, 1.35, 1.85);
    skull.rotation.x = 0.22;

    const cranium = new THREE.Mesh(skullCraniumGeo, boneMat);
    cranium.scale.set(0.96, 0.88, 1.12);
    cranium.castShadow = true;
    skull.add(cranium);

    const snout = new THREE.Mesh(snoutGeo, boneMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.18, 1.25);
    skull.add(snout);

    // Dark hollow eye sockets
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeSocketGeo, socketMat);
      eye.position.set(side * 0.56, 0.1, 0.72);
      skull.add(eye);

      // Iconic round mouse bone ear rings!
      const ear = new THREE.Mesh(earRingGeo, boneMat);
      ear.position.set(side * 0.92, 0.98, -0.12);
      ear.rotation.y = side * 0.35;
      ear.rotation.z = side * -0.15;
      skull.add(ear);

      // Twin prominent front incisor teeth
      const tooth = new THREE.Mesh(toothGeo, boneMat);
      tooth.position.set(side * 0.12, -0.45, 1.82);
      skull.add(tooth);
    }
    skel.add(skull);

    // Curved spine vertebrae
    for (let i = 0; i < 6; i++) {
      const v = new THREE.Mesh(vertebraGeo, boneMat);
      v.rotation.x = Math.PI / 2;
      v.position.set(0, 1.05 + Math.sin(i * 0.55) * 0.32, 0.65 - i * 0.62);
      skel.add(v);
    }

    // Arching ribcage pairs wrapping torso
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(ribGeo, boneMat);
      const s = 0.82 + Math.sin((r / 4) * Math.PI) * 0.32;
      rib.scale.set(s, s, 1);
      rib.rotation.z = -Math.PI * 0.08;
      rib.position.set(0, 0.75, 0.35 - r * 0.56);
      skel.add(rib);
    }

    // Pelvis + splayed bone limbs
    const pelvis = new THREE.Mesh(pelvisGeo, boneMat);
    pelvis.position.set(0, 0.85, -2.55);
    skel.add(pelvis);

    for (const side of [-1, 1] as const) {
      const frontLeg = new THREE.Mesh(pawBoneGeo, boneMat);
      frontLeg.position.set(side * 0.88, 0.45, 0.6);
      frontLeg.rotation.z = side * 0.55;
      frontLeg.rotation.x = 0.25;
      skel.add(frontLeg);

      const backLeg = new THREE.Mesh(pawBoneGeo, boneMat);
      backLeg.position.set(side * 0.96, 0.45, -2.35);
      backLeg.rotation.z = side * 0.62;
      backLeg.rotation.x = -0.35;
      skel.add(backLeg);
    }

    // Long curling segmented tail bones
    let tx = 0;
    let tz = -3.05;
    for (let t = 0; t < 6; t++) {
      const seg = new THREE.Mesh(tailSegGeo, boneMat);
      const angle = t * 0.28;
      seg.rotation.x = Math.PI / 2;
      seg.rotation.z = -angle;
      tx += Math.sin(angle) * 0.52;
      tz -= Math.cos(angle) * 0.56;
      seg.position.set(tx, 0.26, tz);
      skel.add(seg);
    }

    return skel;
  };

  // 1. Cracked Mossy Graveyard Cobblestone Path + Iron Curb Rails
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    stoneMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.92);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.36, z));
    }
    const rail = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.26, 8, false)),
      ironMat,
    );
    group.add(rail);
  }

  // Dark earthy cemetery ground stretching out below
  const ground = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(240, L + 220)), soilMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -1.8, -L / 2);
  group.add(ground);

  // Huge eerie pale moon hanging high in the misty sky ahead (-Z)
  const moon = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(24, 24, 20)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe6e8ff })),
  );
  moon.position.set(16, 62, -L - 120);
  group.add(moon);

  // 2. Flanking Mouse-Shaped White Skeletons, Mossy Tombstones, Iron Fences & Gnarled Trees
  for (let z = -18; z > -L + 10; z -= 26) {
    const idx = Math.abs(Math.floor(z / 26));
    const cx = getCenterX(z);

    for (const side of [-1, 1] as const) {
      // Dirt grave mound
      const mound = new THREE.Mesh(moundGeo, soilMat);
      mound.scale.set(1.3, 0.32, 1.85);
      mound.position.set(cx + side * (wallHalfWidth + 5.2), -0.45, z);
      group.add(mound);

      // Giant Mouse-Shaped White Skeleton prominently framing BOTH sides!
      const skel = buildMouseSkeleton(1.18 + (idx % 3) * 0.26);
      skel.position.set(
        cx + side * (wallHalfWidth + 4.9 + (idx % 2) * 1.15),
        -0.1,
        z + side * ((idx % 2) * 1.8 - 0.9),
      );
      // Angle skulls ominously inward toward the running mice
      skel.rotation.y = side === -1 ? Math.PI * 0.36 : -Math.PI * 0.36;
      skel.rotation.z = side * (idx % 2 === 0 ? 0.08 : -0.06);
      group.add(skel);

      // Crooked mossy tombstone behind each skeleton
      const tomb = new THREE.Group();
      const slab = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(3.4, 5.8 + (idx % 3) * 1.4, 1.0)),
        idx % 2 === 0 ? mossTombMat : darkTombMat,
      );
      slab.position.y = 2.9 + (idx % 3) * 0.7;
      const cap = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(1.7, 1.7, 1.0, 12, 1, false, 0, Math.PI)),
        idx % 2 === 0 ? mossTombMat : darkTombMat,
      );
      cap.rotation.z = Math.PI / 2;
      cap.rotation.y = Math.PI / 2;
      cap.position.y = 5.8 + (idx % 3) * 1.4;
      tomb.add(slab, cap);
      tomb.position.set(cx + side * (wallHalfWidth + 9.8), -0.5, z - 2.2);
      tomb.rotation.z = side * (0.06 + (idx % 3) * 0.05);
      tomb.rotation.y = -side * 0.28;
      group.add(tomb);

      // Wrought-iron cemetery fence posts & eerie lanterns every other bay
      if (idx % 2 === 0) {
        const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.65, 8.8, 0.65)), ironMat);
        post.position.set(cx + side * (wallHalfWidth + 1.85), 4.0, z - 6);
        group.add(post);

        const lamp = new THREE.Mesh(trackGeom(new THREE.OctahedronGeometry(0.58, 0)), lanternGlowMat);
        lamp.position.set(cx + side * (wallHalfWidth + 1.85), 8.9, z - 6);
        group.add(lamp);
      }

      // Towering gnarled dead trees looming further out
      if (idx % 3 === 1) {
        const tree = new THREE.Group();
        tree.position.set(cx + side * (wallHalfWidth + 15.0), -1.0, z);
        const trunk = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.75, 1.55, 18, 7)), deadBarkMat);
        trunk.position.y = 8.5;
        trunk.rotation.z = -side * 0.14;
        tree.add(trunk);
        for (let b = 0; b < 3; b++) {
          const branch = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.18, 0.48, 8.5, 6)), deadBarkMat);
          branch.position.set(-side * (2.2 + b * 0.8), 11.5 + b * 2.2, (b - 1) * 1.4);
          branch.rotation.z = side * (0.72 + b * 0.18);
          branch.rotation.y = b * 0.6;
          tree.add(branch);
        }
        group.add(tree);
      }
    }

    // Occasional dramatic towering giant bone ribcage arch over the course!
    if (idx > 0 && idx % 5 === 0) {
      const arch = new THREE.Group();
      arch.position.set(cx, 0, z);
      for (const side of [-1, 1] as const) {
        const giantRib = new THREE.Mesh(
          trackGeom(new THREE.TorusGeometry(9.6, 0.62, 8, 22, Math.PI * 0.56)),
          boneMat,
        );
        giantRib.position.set(side * 1.6, 0.8, 0);
        giantRib.rotation.z = side === -1 ? Math.PI * 0.46 : -Math.PI * 0.02;
        giantRib.scale.set(1.0, 1.25, 1.0);
        arch.add(giantRib);
      }
      group.add(arch);
    }
  }

  // 3. Spooky Graveyard Obstacles
  const addGraveUrn = (lane: number, z: number) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 0.55, 1.8)), mossTombMat);
    base.position.y = 0.27;
    const body = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.75, 2.3, 0.95)), darkTombMat);
    body.position.y = 1.6;
    body.castShadow = true;
    const crossV = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 1.2, 0.26)), mossTombMat);
    crossV.position.y = 3.15;
    const crossH = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.92, 0.28, 0.26)), mossTombMat);
    crossH.position.y = 3.35;
    g.add(base, body, crossV, crossH);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `grave_tomb_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.4,
      baseZ: z,
      currentX: x,
      currentY: 1.4,
      currentZ: z,
      halfW: 1.08,
      halfH: 1.4,
      halfD: 0.95,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addBoneHurdle = (lane: number, z: number) => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.24, 0.24, 2.5, 10)), boneMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.y = 0.56;
    shaft.castShadow = true;
    g.add(shaft);
    for (const side of [-1, 1] as const) {
      for (const zOff of [-0.18, 0.18]) {
        const knob = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.32, 8, 8)), boneMat);
        knob.position.set(side * 1.28, 0.56, zOff);
        g.add(knob);
      }
    }
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `grave_bone_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.56,
      baseZ: z,
      currentX: x,
      currentY: 0.56,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.58,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingSkull = (z: number, phaseOffset: number, speed = 1.5) => {
    const g = new THREE.Group();
    const head = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.95, 14, 12)), boneMat);
    head.castShadow = true;
    g.add(head);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earRingGeo, boneMat);
      ear.scale.setScalar(0.85);
      ear.position.set(side * 0.72, 0.85, 0);
      g.add(ear);
      const eye = new THREE.Mesh(eyeSocketGeo, socketMat);
      eye.scale.setScalar(0.9);
      eye.position.set(side * 0.38, 0.12, 0.78);
      g.add(eye);
    }
    const cx = getCenterX(z);
    g.position.set(cx, 1.0, z);
    group.add(g);

    obstacles.push({
      id: `grave_skull_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.0,
      baseZ: z,
      currentX: cx,
      currentY: 1.0,
      currentZ: z,
      halfW: 1.0,
      halfH: 1.0,
      halfD: 1.0,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addBoneRoller = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.76, 0.76, 3.2, 14)), boneMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.92, 10, 8)), boneMat);
      cap.position.x = side * 1.65;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `grave_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.18,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addLanternPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(12.2, 0.56, 0.56)), ironMat);
    beam.position.set(0, 6.2, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.4, 0);
    frame.add(pivot);
    const chain = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 6)), ironMat);
    chain.position.set(0, -2.2, 0);
    const lantern = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.35, 1.55, 1.35)), ironMat);
    lantern.position.set(0, -4.5, 0);
    const core = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.54, 10, 8)), lanternGlowMat);
    core.position.set(0, -4.5, 0);
    pivot.add(chain, lantern, core);
    group.add(frame);

    obstacles.push({
      id: `grave_lamp_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addMirePuddle = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      mireMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `grave_mire_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: '呪いのぬかるみ！',
    });

    const lanePattern = [1, 0, 2];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const coffinLid = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.75, 0.38, 5.2)), coffinWoodMat);
      coffinLid.position.set(px, 0.68, pz);
      coffinLid.castShadow = true;
      coffinLid.receiveShadow = true;
      group.add(coffinLid);

      obstacles.push({
        id: `grave_coffin_${z}_${i}`,
        kind: 'platform',
        mesh: coffinLid,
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

  const addGraveConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.48, metalness: 0.18 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `grave_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addBoneSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.95, 1.1, 0.34, 14)), ironMat);
    base.position.y = 0.17;
    const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.18, 1.12, 0.22, 16)), lanternGlowMat);
    cap.position.y = 0.38;
    padGroup.add(base, cap);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `grave_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [cap],
    });
  };

  const addCryptGust = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const vent = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.8, 3.0, 3.0)), mossTombMat);
    vent.position.set(side * 6.5, 1.8, 0);
    fanGroup.add(vent);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.6, 1.8, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), ironMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const mistMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa2ffbf, transparent: true, opacity: 0.48 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 0.08, 0.16)), mistMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `grave_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '墓場の突風！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addGraveUrn(segment % 3, zCursor);
        addBoneHurdle((segment + 1) % 3, zCursor - 16);
        addGraveConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addMirePuddle(zCursor - 10, 22);
        addBoneSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingSkull(zCursor, segment * 1.3, 1.5);
        addGraveUrn((segment + 2) % 3, zCursor - 22);
        addBoneSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addLanternPendulum(zCursor, segment * 0.85);
        addBoneHurdle(0, zCursor - 22);
        addBoneHurdle(2, zCursor - 22);
        zCursor -= 50;
        break;
      case 4:
        addCryptGust(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addBoneRoller(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addBoneRoller(zCursor, segment * 0.7);
        addMirePuddle(zCursor - 24, 20);
        addGraveUrn((segment + 1) % 3, zCursor - 44);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.58,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.28,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `grave_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `grave_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  // Eerie floating hitodama (ghost wisps) gently rising on both sides!
  const wispGeo = trackGeom(new THREE.SphereGeometry(0.48, 10, 8));
  const wisps: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number; baseX: number }[] = [];
  for (let i = 0; i < 44; i++) {
    const wz = -Math.random() * L;
    const side = i % 2 === 0 ? 1 : -1;
    const wx = getCenterX(wz) + side * (5.2 + Math.random() * 11.5);
    const mesh = new THREE.Mesh(wispGeo, i % 3 === 0 ? wispVioletMat : wispGreenMat);
    mesh.scale.set(0.85, 1.25, 0.85);
    mesh.position.set(wx, 1.0 + Math.random() * 12, wz);
    group.add(mesh);
    wisps.push({
      mesh,
      speedY: 0.6 + Math.random() * 1.1,
      sway: 0.45 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      baseX: wx,
    });
  }

  let wispClock = 0;
  const updateStageEffects = (dt: number): void => {
    wispClock += dt;
    for (const w of wisps) {
      w.mesh.position.y += dt * w.speedY;
      w.mesh.position.x = w.baseX + Math.sin(wispClock * 1.25 + w.phase) * w.sway;
      if (w.mesh.position.y > 14) w.mesh.position.y = 0.8;
    }
  };

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'graveyard',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    updateStageEffects,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds Stage 11: スーパーマーケット (Giant Supermarket)
 * Towering 5-tier product display shelves flanking BOTH sides packed with giant colorful boxes, cans,
 * milk cartons, cheese blocks & bottles, bright red/yellow SALE price strips, overhead Japanese aisle signs,
 * fluorescent ceiling strips, giant shopping carts & spilled-juice/cracker-raft/checkout-belt gimmicks!
 */
function buildProceduralSupermarket(
  group: THREE.Group,
  obstacles: CourseObstacle[],
  textures: ProceduralTextureSet,
): BuiltCourse {
  const L = 720;
  const W = COURSE_CONFIG.width;
  const halfTrackW = (W + 2.6) * 0.5;
  const wallHalfWidth = COURSE_CONFIG.wallHalfWidth;

  const getCenterX = (z: number): number => {
    const t = Math.max(0, Math.min(1, -z / L));
    return Math.sin(t * Math.PI * 2.6) * 10.5;
  };

  const disposables: { dispose: () => void }[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.marketFloor,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const shelfSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ebef, roughness: 0.42, metalness: 0.25 }));
  const shelfBackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.65 }));
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dfe6, roughness: 0.16, metalness: 0.88 }));
  const priceRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.4 }));
  const priceYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffca3a, roughness: 0.4 }));
  const lightStripMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const spillMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.marketSpill,
      roughness: 0.15,
      metalness: 0.08,
      emissive: 0xd95f18,
      emissiveIntensity: 0.14,
    }),
  );
  const crackerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdca560, roughness: 0.72 }));
  const productMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.38 })), // tomato red
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.38 })), // cereal gold
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3a86ff, roughness: 0.38 })), // milk blue
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.38 })), // mint soda
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfb8500, roughness: 0.38 })), // orange juice
    trackMat(new THREE.MeshStandardMaterial({ color: 0x8338ec, roughness: 0.38 })), // grape snack
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf7ede2, roughness: 0.45 })), // cream carton
  ];
  const aisleNames = ['チーズ売り場', 'スナック菓子', 'ベーカリー', 'ミルク＆飲料', '特売セール！'];
  const aisleTextures: THREE.CanvasTexture[] = aisleNames.map((label, idx) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 140;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = idx % 2 === 0 ? '#1d4e89' : '#d62828';
    ctx.fillRect(0, 0, 512, 140);
    ctx.strokeStyle = '#ffca3a';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 124);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 72);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(tex);
    return tex;
  });

  // Shared shelf product geometries
  const shelfBoardGeo = trackGeom(new THREE.BoxGeometry(4.4, 0.36, 18.0));
  const shelfBackGeo = trackGeom(new THREE.BoxGeometry(0.45, 21.5, 18.4));
  const shelfPostGeo = trackGeom(new THREE.BoxGeometry(0.48, 21.8, 0.48));
  const priceStripGeo = trackGeom(new THREE.BoxGeometry(0.16, 0.46, 18.0));
  const prodBoxGeo = trackGeom(new THREE.BoxGeometry(2.1, 3.0, 2.35));
  const prodTallGeo = trackGeom(new THREE.BoxGeometry(1.75, 3.35, 1.75));
  const prodCanGeo = trackGeom(new THREE.CylinderGeometry(1.0, 1.0, 2.65, 12));
  const prodBottleGeo = trackGeom(new THREE.CylinderGeometry(0.55, 0.92, 3.2, 10));

  // 1. Glossy Supermarket Linoleum Runway + Metallic Kick-Plates
  const runway = new THREE.Mesh(
    trackGeom(createCurvedRibbonGeometry(getCenterX, 18, -(L + 28), 140, halfTrackW, 0, 0, 1, 1)),
    floorMat,
  );
  runway.receiveShadow = true;
  group.add(runway);

  for (const side of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const railOff = side * (wallHalfWidth + 0.95);
    for (let i = 0; i <= 90; i++) {
      const z = 14 - (i / 90) * (L + 42);
      pts.push(new THREE.Vector3(getCenterX(z) + railOff, 0.34, z));
    }
    const bumper = new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.28, 8, false)),
      chromeMat,
    );
    group.add(bumper);
  }

  // Wide bright lower floor & high ceiling backdrop
  const subFloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(220, L + 180)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ecee, roughness: 0.35 })),
  );
  subFloor.rotation.x = -Math.PI / 2;
  subFloor.position.set(0, -0.35, -L / 2);
  group.add(subFloor);

  // 2. Towering Product Display Shelves Flanking BOTH Sides (Giant Mouse-Eye Scale!)
  const shelfTiers = [0.6, 4.6, 8.6, 12.6, 16.6];
  for (let z = -14; z > -L + 6; z -= 22) {
    const idx = Math.abs(Math.floor(z / 22));
    const cx = getCenterX(z);
    const nextCx = getCenterX(z - 22);
    const yaw = Math.atan2(nextCx - cx, -22);

    for (const side of [-1, 1] as const) {
      const bay = new THREE.Group();
      const shelfX = cx + side * (wallHalfWidth + 4.4);
      bay.position.set(shelfX, 0, z);
      bay.rotation.y = yaw;

      // Back panel & steel upright posts
      const back = new THREE.Mesh(shelfBackGeo, shelfBackMat);
      back.position.set(side * 2.1, 10.6, 0);
      bay.add(back);
      for (const pz of [-8.8, 0, 8.8]) {
        const post = new THREE.Mesh(shelfPostGeo, shelfSteelMat);
        post.position.set(-side * 1.9, 10.8, pz);
        bay.add(post);
      }

      // 5 towering tiers packed with colorful giant grocery products!
      for (let tierIdx = 0; tierIdx < shelfTiers.length; tierIdx++) {
        const ty = shelfTiers[tierIdx];
        const board = new THREE.Mesh(shelfBoardGeo, shelfSteelMat);
        board.position.set(0, ty, 0);
        bay.add(board);

        // Crisp SALE price tag strip along the aisle-facing edge
        const strip = new THREE.Mesh(
          priceStripGeo,
          (tierIdx + idx) % 2 === 0 ? priceRedMat : priceYellowMat,
        );
        strip.position.set(-side * 2.22, ty + 0.02, 0);
        bay.add(strip);

        // Populate 5 giant products along each shelf tier (skip top tier on half bays for silhouette variety)
        if (tierIdx === 4 && (idx + (side === 1 ? 1 : 0)) % 3 === 0) continue;
        for (let p = 0; p < 5; p++) {
          const mat = productMats[(idx * 3 + tierIdx * 2 + p + (side === 1 ? 2 : 0)) % productMats.length];
          const prodKind = (tierIdx + idx + p) % 4;
          const pz = -6.8 + p * 3.4;
          let mesh: THREE.Mesh;
          if (prodKind === 0) {
            mesh = new THREE.Mesh(prodBoxGeo, mat);
            mesh.position.set(0, ty + 1.68, pz);
          } else if (prodKind === 1) {
            mesh = new THREE.Mesh(prodCanGeo, mat);
            mesh.position.set(0, ty + 1.5, pz);
          } else if (prodKind === 2) {
            mesh = new THREE.Mesh(prodTallGeo, mat);
            mesh.position.set(0, ty + 1.85, pz);
          } else {
            mesh = new THREE.Mesh(prodBottleGeo, mat);
            mesh.position.set(0, ty + 1.78, pz);
          }
          bay.add(mesh);
        }
      }
      group.add(bay);
    }

    // Overhead bright fluorescent ceiling strip lights & hanging Japanese aisle banners!
    if (idx % 2 === 0) {
      const tube = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.5, 0.45, 1.3)), lightStripMat);
      tube.position.set(cx, 23.0, z);
      group.add(tube);
    }
    if (idx % 4 === 1) {
      const bannerMat = trackMat(
        new THREE.MeshBasicMaterial({ map: aisleTextures[idx % aisleTextures.length], side: THREE.DoubleSide }),
      );
      const sign = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(13.5, 3.6)), bannerMat);
      sign.position.set(cx, 18.8, z);
      group.add(sign);
      for (const sx of [-5.2, 5.2]) {
        const cable = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.08, 0.08, 5.2, 6)), chromeMat);
        cable.position.set(cx + sx, 22.8, z);
        group.add(cable);
      }
    }
  }

  // 3. Supermarket-Themed Obstacles
  const addSoupCan = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(1.12, 1.12, 2.75, 16)),
      productMats[colorIdx % productMats.length],
    );
    body.position.y = 1.38;
    body.castShadow = true;
    const lid = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.16, 1.16, 0.16, 16)), chromeMat);
    lid.position.y = 2.76;
    const band = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.14, 1.14, 0.85, 16)), priceYellowMat);
    band.position.y = 1.4;
    g.add(body, lid, band);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mkt_can_${z}_${lane}`,
      kind: 'cup',
      mesh: g,
      baseX: x,
      baseY: 1.35,
      baseZ: z,
      currentX: x,
      currentY: 1.35,
      currentZ: z,
      halfW: 1.14,
      halfH: 1.35,
      halfD: 1.14,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addCerealHurdle = (lane: number, z: number, colorIdx: number) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(2.65, 0.92, 0.72)),
      productMats[colorIdx % productMats.length],
    );
    box.position.y = 0.46;
    box.castShadow = true;
    const badge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.1, 0.44, 0.78)), priceYellowMat);
    badge.position.y = 0.48;
    g.add(box, badge);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    g.position.set(x, 0, z);
    group.add(g);

    obstacles.push({
      id: `mkt_box_${z}_${lane}`,
      kind: 'spoon',
      mesh: g,
      baseX: x,
      baseY: 0.46,
      baseZ: z,
      currentX: x,
      currentY: 0.46,
      currentZ: z,
      halfW: 1.32,
      halfH: 0.54,
      halfD: 0.52,
      phaseOffset: z * 0.1,
      speed: 1.4,
      amplitude: 0,
      direction: 1,
      isSolid: true,
    });
  };

  const addRollingMelon = (z: number, phaseOffset: number, speed = 1.5, colorIdx = 3) => {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.04, 16, 14)),
      productMats[colorIdx % productMats.length],
    );
    ball.castShadow = true;
    const band = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(1.02, 0.11, 8, 18)), priceYellowMat);
    g.add(ball, band);
    const cx = getCenterX(z);
    g.position.set(cx, 1.04, z);
    group.add(g);

    obstacles.push({
      id: `mkt_roll_${z}`,
      kind: 'tomato',
      mesh: g,
      baseX: cx,
      baseY: 1.04,
      baseZ: z,
      currentX: cx,
      currentY: 1.04,
      currentZ: z,
      halfW: 1.02,
      halfH: 1.0,
      halfD: 1.02,
      phaseOffset,
      speed,
      amplitude: 3.35,
      direction: 1,
      isSolid: true,
    });
  };

  const addPaperRoll = (z: number, phaseOffset: number) => {
    const holder = new THREE.Group();
    const rotor = new THREE.Group();
    rotor.position.y = 0.85;
    holder.add(rotor);
    const roll = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.84, 0.84, 3.25, 18)), shelfBackMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    rotor.add(roll);
    for (const side of [-1, 1] as const) {
      const cap = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 0.36, 12)), priceRedMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 1.72;
      rotor.add(cap);
    }
    const cx = getCenterX(z);
    holder.position.set(cx, 0, z);
    group.add(holder);

    obstacles.push({
      id: `mkt_roller_${z}`,
      kind: 'cheeseRoller',
      mesh: holder,
      baseX: cx,
      baseY: 0.85,
      baseZ: z,
      currentX: cx,
      currentY: 0.85,
      currentZ: z,
      halfW: 1.85,
      halfH: 0.85,
      halfD: 0.82,
      phaseOffset,
      speed: 1.15,
      amplitude: 2.35,
      direction: 1,
      isSolid: true,
      rotor,
    });
  };

  const addSaleTagPendulum = (z: number, phaseOffset: number) => {
    const cx = getCenterX(z);
    const frame = new THREE.Group();
    frame.position.set(cx, 0, z);
    const beam = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(11.8, 0.52, 0.56)), chromeMat);
    beam.position.set(0, 6.0, 0);
    frame.add(beam);

    const pivot = new THREE.Group();
    pivot.position.set(0, 5.2, 0);
    frame.add(pivot);
    const rod = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.12, 0.12, 4.3, 8)), chromeMat);
    rod.position.set(0, -2.15, 0);
    const sign = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.1, 1.45, 0.36)), priceRedMat);
    sign.position.set(0, -4.45, 0);
    const trim = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.65, 0.9, 0.4)), priceYellowMat);
    trim.position.set(0, -4.45, 0);
    pivot.add(rod, sign, trim);
    group.add(frame);

    obstacles.push({
      id: `mkt_sale_${z}`,
      kind: 'hammer',
      mesh: frame,
      baseX: cx,
      baseY: 0,
      baseZ: z,
      currentX: cx,
      currentY: 0.75,
      currentZ: z,
      halfW: 1.05,
      halfH: 1.05,
      halfD: 0.9,
      phaseOffset,
      speed: 1.72,
      amplitude: 0,
      direction: 1,
      isSolid: true,
      pivot,
    });
  };

  const addJuiceSpill = (z: number, length = 22) => {
    const cx = getCenterX(z);
    const slab = new THREE.Mesh(
      trackGeom(createCurvedRibbonGeometry(getCenterX, z + length * 0.5, z - length * 0.5, 10, W * 0.52, 0.08, 0, 1, 1)),
      spillMat,
    );
    slab.receiveShadow = true;
    group.add(slab);

    obstacles.push({
      id: `mkt_spill_${z}`,
      kind: 'cheeseRiver',
      mesh: slab,
      baseX: cx,
      baseY: 0.08,
      baseZ: z,
      currentX: cx,
      currentY: 0.08,
      currentZ: z,
      halfW: W / 2,
      halfH: 0.18,
      halfD: length / 2,
      phaseOffset: 0,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      statusLabel: 'こぼれたジュース！',
    });

    const lanePattern = [1, 2, 0];
    for (let i = 0; i < 3; i++) {
      const pLane = lanePattern[(Math.abs(Math.floor(z)) + i) % 3];
      const pz = z + (i - 1) * (length * 0.3);
      const px = getCenterX(pz) + COURSE_CONFIG.laneX[pLane];
      const cracker = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.85, 0.38, 5.2)), crackerMat);
      cracker.position.set(px, 0.68, pz);
      cracker.castShadow = true;
      cracker.receiveShadow = true;
      group.add(cracker);

      obstacles.push({
        id: `mkt_cracker_${z}_${i}`,
        kind: 'platform',
        mesh: cracker,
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

  const addCheckoutConveyor = (lane: number, z: number, length = 16) => {
    const beltMat = trackMat(
      new THREE.MeshStandardMaterial({ map: textures.conveyorOutbound, roughness: 0.42, metalness: 0.14 }),
    );
    const belt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.9, 0.14, length)), beltMat);
    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    belt.position.set(x, 0.07, z);
    belt.receiveShadow = true;
    belt.userData.isConveyorBelt = true;
    group.add(belt);

    obstacles.push({
      id: `mkt_conv_${z}_${lane}`,
      kind: 'conveyor',
      mesh: belt,
      baseX: x,
      baseY: 0.07,
      baseZ: z,
      currentX: x,
      currentY: 0.07,
      currentZ: z,
      halfW: 1.45,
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

  const addBreadSpring = (lane: number, z: number) => {
    const padGroup = new THREE.Group();
    const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.98, 1.08, 0.34, 16)), priceRedMat);
    base.position.y = 0.17;
    const top = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(1.24, 1.18, 0.26, 20)), priceYellowMat);
    top.position.y = 0.42;
    top.castShadow = true;
    padGroup.add(base, top);

    const x = getCenterX(z) + COURSE_CONFIG.laneX[lane];
    padGroup.position.set(x, 0, z);
    group.add(padGroup);

    obstacles.push({
      id: `mkt_spring_${z}_${lane}`,
      kind: 'spring',
      mesh: padGroup,
      baseX: x,
      baseY: 0.25,
      baseZ: z,
      currentX: x,
      currentY: 0.25,
      currentZ: z,
      halfW: 1.24,
      halfH: 0.4,
      halfD: 1.24,
      phaseOffset: z * 0.2,
      speed: 0,
      amplitude: 0,
      direction: 1,
      isSolid: false,
      extraParts: [top],
    });
  };

  const addFreezerFan = (z: number, side: -1 | 1) => {
    const cx = getCenterX(z);
    const fanGroup = new THREE.Group();
    const housing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.9, 3.0, 3.2)), productMats[2]);
    housing.position.set(side * 6.5, 1.8, 0);
    fanGroup.add(housing);

    const rotor = new THREE.Group();
    rotor.position.set(side * 5.5, 1.8, 0);
    fanGroup.add(rotor);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.12, 1.45, 0.4)), chromeMat);
      blade.rotation.x = (b * Math.PI) / 2;
      blade.position.y = Math.cos((b * Math.PI) / 2) * 0.72;
      blade.position.z = Math.sin((b * Math.PI) / 2) * 0.72;
      rotor.add(blade);
    }

    const streaks: THREE.Object3D[] = [];
    const coldMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.6 }));
    for (let w = 0; w < 3; w++) {
      const streak = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.0, 0.08, 0.14)), coldMat);
      streak.position.set(0, 1.0 + w * 0.6, (w - 1) * 1.8);
      fanGroup.add(streak);
      streaks.push(streak);
    }

    fanGroup.position.set(cx, 0, z);
    group.add(fanGroup);

    obstacles.push({
      id: `mkt_fan_${z}`,
      kind: 'fan',
      mesh: fanGroup,
      baseX: cx,
      baseY: 1.5,
      baseZ: z,
      currentX: cx,
      currentY: 1.5,
      currentZ: z,
      halfW: W / 2,
      halfH: 2.5,
      halfD: 4.5,
      phaseOffset: 0,
      speed: 1,
      amplitude: 0,
      direction: side === -1 ? 1 : -1,
      isSolid: false,
      rotor,
      extraParts: streaks,
      statusLabel: '冷凍庫の冷気！',
    });
  };

  let zCursor = -42;
  let segment = 0;
  while (zCursor > -(L - 42)) {
    const pattern = segment % 6;
    switch (pattern) {
      case 0:
        addSoupCan(segment % 3, zCursor, segment);
        addCerealHurdle((segment + 1) % 3, zCursor - 16, segment + 2);
        addCheckoutConveyor((segment + 2) % 3, zCursor - 34, 16);
        zCursor -= 54;
        break;
      case 1:
        addJuiceSpill(zCursor - 10, 22);
        addBreadSpring(1, zCursor + 4);
        zCursor -= 50;
        break;
      case 2:
        addRollingMelon(zCursor, segment * 1.3, 1.5, segment + 3);
        addSoupCan((segment + 2) % 3, zCursor - 22, segment + 1);
        addBreadSpring(segment % 3, zCursor - 36);
        zCursor -= 52;
        break;
      case 3:
        addSaleTagPendulum(zCursor, segment * 0.85);
        addCerealHurdle(0, zCursor - 22, segment);
        addCerealHurdle(2, zCursor - 22, segment + 4);
        zCursor -= 50;
        break;
      case 4:
        addFreezerFan(zCursor - 6, segment % 2 === 0 ? -1 : 1);
        addPaperRoll(zCursor - 26, segment * 1.15);
        zCursor -= 52;
        break;
      default:
        addPaperRoll(zCursor, segment * 0.7);
        addJuiceSpill(zCursor - 24, 20);
        addSoupCan((segment + 1) % 3, zCursor - 44, segment + 2);
        zCursor -= 58;
        break;
    }
    segment += 1;
  }

  const boostTex = createBoostPadTexture(false);
  const boostTexReturn = createBoostPadTexture(true);
  const boostMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: boostTex,
      emissive: 0xffa014,
      emissiveMap: boostTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  boostMat.userData.outboundTex = boostTex;
  boostMat.userData.returnTex = boostTexReturn;
  const turboCheeseMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cheeseSkin,
      color: 0xffd540,
      emissive: 0xff9800,
      emissiveIntensity: 0.22,
      roughness: 0.42,
    }),
  );
  for (let bz = -78; bz > -(L - 55); bz -= 100) {
    const lane = Math.abs(Math.floor(bz / 100)) % 3;
    const otherLane = (lane + 1) % 3;
    addSpeedBoostPad(group, obstacles, boostMat, getCenterX(bz) + COURSE_CONFIG.laneX[lane], bz, 1.12, 2.55, `mkt_boost_${bz}`);
    addTurboCheesePickup(group, obstacles, turboCheeseMat, getCenterX(bz - 34) + COURSE_CONFIG.laneX[otherLane], bz - 34, `mkt_tcheese_${bz}`, Math.abs(bz) * 0.05);
  }

  const startArch = createStartArch(textures);
  startArch.position.set(getCenterX(-2), 0, -2);
  group.add(startArch);

  const dustParticles = createDustMotes(120, L + 20, 34);
  group.add(dustParticles);

  return {
    group,
    obstacles,
    isUsingGLB: false,
    stageId: 'supermarket',
    courseLength: L,
    laneX: COURSE_CONFIG.laneX,
    wallHalfWidth,
    getCenterX,
    startArch,
    dustParticles,
    dispose: () => {
      dustParticles.geometry.dispose();
      (dustParticles.material as THREE.Material).dispose();
      boostTex.dispose();
      boostTexReturn.dispose();
      for (const d of disposables) d.dispose();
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
      // Keep pad oriented toward -Z on return so red arrows point opposite the +Z return runner (reverse slow trap!)
      obs.mesh.rotation.y = 0;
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
