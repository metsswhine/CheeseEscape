import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { updateRivalAI } from './aiController';
import { SoundEngine } from './audio';
import { CameraRig } from './cameraRig';
import { CatChaser } from './catChaser';
import { CheeseSystem } from './cheeseSystem';
import {
  BEST_TIME_STORAGE_KEY,
  CAT_CONFIG,
  COURSE_CONFIG,
  DEFAULT_CHEESE_ATTACH_CONFIG,
  MOUSE_PROFILES,
  MOUSE_UI_COLORS,
  STAGE_CONFIGS,
} from './config';
import { buildKitchenCourse, switchCourseVisualPhase, type BuiltCourse } from './course';
import { GameModelLoader, type LoadedGLBAssets } from './modelLoader';
import { MouseCharacter, type MouseAnimState } from './mouseCharacter';
import { evaluateObstacleCollisions, updateObstacles } from './obstacles';
import { PlayerInput } from './playerInput';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  CheeseAttachConfig,
  EventBanner,
  GameState,
  HudMouseMarker,
  HudSnapshot,
  ModelSlot,
  StageId,
} from './types';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const OUTBOUND_BG = 0xf4e3c6;

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CheeseEscapeEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cameraRig: CameraRig;
  private textures: ProceduralTextureSet;
  private sound = new SoundEngine();
  private modelLoader = new GameModelLoader();
  private input: PlayerInput;

  // Lights that shift mood between sunny outbound and dramatic amber return
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  // Assets & world actors
  private glbAssets: LoadedGLBAssets | null = null;
  private course: BuiltCourse;
  private coursePivot = new THREE.Group();
  private cheeseSystem: CheeseSystem;
  private mice: MouseCharacter[] = [];
  private cat: CatChaser;

  // Instanced particle burst system
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private readonly _dummy = new THREE.Object3D();
  private readonly _catPosScratch = new THREE.Vector3();

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private lastHudEmit = 0;

  // Game state
  private stageId: StageId = 'kitchen';
  private heldButtonDir = 0;
  private gameState: GameState = 'title';
  private phase: 'outbound' | 'return' = 'outbound';
  private countdownTimer = 0;
  private countdownLastInt = 0;
  private runElapsedSec = 0;
  private outboundSec = 0;
  private returnSec = 0;
  private cheeseClaimedCount = 0;
  private finishCounter = 0;
  private statusTag: string | null = null;
  private statusTagTimer = 0;
  private banner: EventBanner | null = null;
  private bannerTimer = 0;
  private bannerSeq = 1;
  private catDistance = CAT_CONFIG.startGap;
  private catDanger = 0;
  private bestTimeSec: number | null = null;
  private finalRank = 1;
  private caughtDistanceLeft = 0;
  private cheeseConfig: CheeseAttachConfig = { ...DEFAULT_CHEESE_ATTACH_CONFIG };

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.bestTimeSec = this.readBestTime();

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Scene & horizon-matched sunlit kitchen fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(OUTBOUND_BG);
    this.fog = new THREE.FogExp2(OUTBOUND_BG, 0.0082);
    this.scene.fog = this.fog;

    // Studio RoomEnvironment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Balanced warm/cool 3-point Pixar lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xd9eeff, 0x8d5e37, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
    this.keyLight.position.set(-18, 28, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xaad5ff, 0.7);
    this.rimLight.position.set(14, 12, -24);
    this.scene.add(this.rimLight);

    this.cameraRig = new CameraRig(width / height);
    this.textures = createProceduralTextures(this.renderer);

    // Mount course inside a pivot so Return rotates 180° around Y cleanly while camera stays forward!
    this.scene.add(this.coursePivot);
    this.course = buildKitchenCourse(null, this.textures);
    this.coursePivot.add(this.course.group);

    this.cheeseSystem = new CheeseSystem(null, this.textures.cheeseSkin);
    this.cheeseSystem.goalMonument.position.set(0, 0, COURSE_CONFIG.cheesePedestalZ);
    this.coursePivot.add(this.cheeseSystem.goalMonument);

    // Build initial 4 mice (preview until GLBs finish loading)
    this.rebuildMice(null);

    // Giant procedural cat chaser
    this.cat = new CatChaser(this.textures.contactShadow);
    this.scene.add(this.cat.root);

    // Instanced particle bursts (sparkles, spring rings, confetti)
    const maxParticles = 120;
    const pGeo = new THREE.OctahedronGeometry(0.18, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffd23f),
      });
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    this.resetPositionsForTitle();

    // Continuous analog input wiring (drag/swipe + held keys + upward swipe jump)
    this.input = new PlayerInput(this.container, {
      onDragMove: (dx) => this.applyDragMove(dx),
      onJump: () => this.jump(),
    });

    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraRig.camera);
    }

    // Attempt to load the 3 exact requested GLB files honestly
    void this.initGLBAssets();

    // Initial HUD emit + start loop
    this.emitHud(true);
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private async initGLBAssets(): Promise<void> {
    const assets = await this.modelLoader.loadInitialAssets();
    if (this.disposed) return;
    this.glbAssets = assets;
    this.applyLoadedAssets(assets);
    this.emitHud(true);
  }

  private applyLoadedAssets(assets: LoadedGLBAssets): void {
    this.rebuildStageCourse();
    // Swap Cheese if loaded
    this.cheeseSystem.swapCheeseGLTF(assets.cheese);
    // Swap Mice if loaded
    if (assets.mouse) {
      this.rebuildMice(assets.mouse);
      this.resetPositionsForTitle();
    }
  }

  private rebuildStageCourse(): void {
    if (this.stageId === 'classic') {
      this.coursePivot.remove(this.course.group);
      this.course.dispose();
      this.course = buildKitchenCourse(null, this.textures, 'classic');
      this.coursePivot.add(this.course.group);
      this.cheeseSystem.goalMonument.visible = true;
      this.cheeseSystem.goalMonument.position.set(0, 0, -this.course.courseLength);
      this.cat.root.scale.setScalar(1.0);
      return;
    }

    if (!this.glbAssets) return;
    const gltf = this.stageId === 'living' ? this.glbAssets.courseLiving : this.glbAssets.course;
    if (gltf) {
      this.coursePivot.remove(this.course.group);
      this.course.dispose();
      this.course = buildKitchenCourse(gltf, this.textures, this.stageId);
      this.coursePivot.add(this.course.group);
      this.cheeseSystem.goalMonument.visible = !this.course.isUsingGLB;
      this.cheeseSystem.goalMonument.position.set(0, 0, -this.course.courseLength);
      if (this.course.extractedCheeseTemplate) {
        this.cheeseSystem.setCourseCheeseTemplate(this.course.extractedCheeseTemplate);
      }
      this.cat.root.scale.setScalar(this.stageId === 'living' ? 0.62 : this.course.isUsingGLB ? 0.68 : 1.0);
    }
  }

  public selectStage(nextStage: StageId): void {
    if (this.stageId === nextStage) return;
    this.sound.unlock();
    this.stageId = nextStage;
    this.bestTimeSec = this.readBestTime();
    this.rebuildStageCourse();
    this.sound.setBgmMode('off');
    this.gameState = 'title';
    this.resetPositionsForTitle();
    this.emitHud(true);
  }

  private get activeLength(): number {
    return this.course.courseLength;
  }

  private get activeBaseOutboundSpeed(): number {
    if (this.stageId === 'living' && this.course.isUsingGLB) return 8.4;
    return this.course.isUsingGLB ? 4.2 : COURSE_CONFIG.baseOutboundSpeed;
  }

  private get activeBaseReturnSpeed(): number {
    if (this.stageId === 'living' && this.course.isUsingGLB) return 8.8;
    return this.course.isUsingGLB ? 4.4 : COURSE_CONFIG.baseReturnSpeed;
  }

  private get activeCatStartGap(): number {
    return this.course.isUsingGLB ? 9.0 : CAT_CONFIG.startGap;
  }

  private get activeCatRevealGap(): number {
    if (this.stageId === 'living') return 3.6;
    return this.course.isUsingGLB ? 4.8 : 7.5;
  }

  private get activeCatDangerRange(): number {
    return this.course.isUsingGLB ? 6.5 : CAT_CONFIG.dangerRange;
  }

  public async loadLocalGLB(slot: ModelSlot, file: File): Promise<string | null> {
    try {
      const { gltf, inspection } = await this.modelLoader.loadFromLocalFile(slot, file);
      if (!this.glbAssets) {
        this.glbAssets = {
          course: null,
          courseLiving: null,
          mouse: null,
          cheese: null,
          inspections: {
            course: { slot: 'course', expectedFilename: 'MouseKitchenCourse_v2.glb', status: 'missing', sourceLabel: '未添付' },
            mouse: { slot: 'mouse', expectedFilename: 'HeroMouse_v2.glb', status: 'missing', sourceLabel: '未添付' },
            cheese: { slot: 'cheese', expectedFilename: 'Cheese_v1.glb', status: 'missing', sourceLabel: '未添付' },
          },
          livingInspection: { slot: 'course', expectedFilename: STAGE_CONFIGS.living.filename, status: 'missing', sourceLabel: '未添付' },
        };
      }
      if (slot === 'course') {
        if (this.stageId === 'living') {
          this.glbAssets.courseLiving = gltf;
          this.glbAssets.livingInspection = inspection;
        } else {
          this.glbAssets.course = gltf;
          this.glbAssets.inspections.course = inspection;
        }
        this.rebuildStageCourse();
      } else if (slot === 'mouse') {
        this.glbAssets.mouse = gltf;
        this.glbAssets.inspections.mouse = inspection;
        this.rebuildMice(gltf);
      } else if (slot === 'cheese') {
        this.glbAssets.cheese = gltf;
        this.glbAssets.inspections.cheese = inspection;
        this.cheeseSystem.swapCheeseGLTF(gltf);
      }

      if (this.gameState === 'title') {
        this.resetPositionsForTitle();
      } else {
        this.returnToTitle();
      }
      this.emitHud(true);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  }

  private rebuildMice(mouseGLTF: LoadedGLBAssets['mouse']): void {
    this.cheeseSystem.clearAllCarried();
    for (const m of this.mice) {
      this.scene.remove(m.root);
    }
    this.mice = MOUSE_PROFILES.map((profile) => {
      const mouse = new MouseCharacter(profile, mouseGLTF, this.textures.contactShadow);
      this.scene.add(mouse.root);
      return mouse;
    });
  }

  private get player(): MouseCharacter {
    return this.mice[0];
  }

  private resetPositionsForTitle(): void {
    this.phase = 'outbound';
    this.coursePivot.rotation.y = 0;
    this.coursePivot.position.set(0, 0, 0);
    this.cheeseSystem.goalMonument.visible = !this.course.isUsingGLB;
    this.cheeseSystem.goalMonument.position.set(0, 0, -this.course.courseLength);
    if (this.course.glbGrandCheese) this.course.glbGrandCheese.visible = true;
    this.cheeseSystem.clearAllCarried();
    switchCourseVisualPhase(this.course, this.textures, false);

    // Reset collectible turbo cheeses
    for (const obs of this.course.obstacles) {
      obs.collectedOutbound = false;
      obs.collectedReturn = false;
      if (obs.kind === 'turboCheese') obs.mesh.visible = true;
    }

    const st = STAGE_CONFIGS[this.stageId];
    (this.scene.background as THREE.Color).setHex(st.bgOutbound);
    this.fog.color.setHex(st.bgOutbound);
    this.fog.density = this.course.isUsingGLB ? st.fogDensity : 0.0082;
    this.keyLight.color.setHex(0xfff1d6);
    this.keyLight.intensity = 2.15;

    const lanes = [1, 0, 2, 1];
    const zOffsets = [0, -1.6, -1.3, -2.8];
    const cx0 = this.course.getCenterX(0);
    this.mice.forEach((m, i) => {
      m.resetForRun(lanes[i], zOffsets[i]);
      const spread = this.stageId === 'living' ? 0.58 : 1.0;
      const ox = i === 0 ? 0 : i === 3 ? -1.4 * spread : (this.course.laneX[lanes[i]] * 0.85);
      m.offsetX = ox;
      m.targetOffsetX = ox;
      m.x = this.course.getCenterX(m.z) + ox;
    });
    this.cat.reset();
    this.catDistance = this.activeCatStartGap;
    this.catDanger = 0;
    this.statusTag = null;
    this.banner = null;
    this.cameraRig.snapTo(cx0 + 2.2, 4.2, 9.8, cx0, 1.4, -18);
  }

  public startGame(): void {
    this.sound.unlock();
    this.cheeseSystem.clearAllCarried();
    this.phase = 'outbound';
    this.coursePivot.rotation.y = 0;
    this.coursePivot.position.set(0, 0, 0);
    this.cheeseSystem.goalMonument.visible = !this.course.isUsingGLB;
    this.cheeseSystem.goalMonument.position.set(0, 0, -this.course.courseLength);
    if (this.course.glbGrandCheese) this.course.glbGrandCheese.visible = true;
    switchCourseVisualPhase(this.course, this.textures, false);

    // Reset collectible turbo cheeses
    for (const obs of this.course.obstacles) {
      obs.collectedOutbound = false;
      obs.collectedReturn = false;
      if (obs.kind === 'turboCheese') obs.mesh.visible = true;
    }

    const st = STAGE_CONFIGS[this.stageId];
    (this.scene.background as THREE.Color).setHex(st.bgOutbound);
    this.fog.color.setHex(st.bgOutbound);
    this.fog.density = this.course.isUsingGLB ? st.fogDensity : 0.0082;
    this.keyLight.color.setHex(0xfff1d6);
    this.keyLight.intensity = 2.15;

    this.runElapsedSec = 0;
    this.outboundSec = 0;
    this.returnSec = 0;
    this.cheeseClaimedCount = 0;
    this.finishCounter = 0;
    this.statusTag = null;
    this.banner = null;
    this.catDistance = this.activeCatStartGap;
    this.catDanger = 0;
    this.heldButtonDir = 0;
    this.cat.reset();

    // Line up all 4 mice neatly at the starting line
    const startLanes = [1, 0, 2, 1];
    const startZs = [-1.0, -1.0, -1.0, -2.6];
    const cx0 = this.course.getCenterX(-1.0);
    this.mice.forEach((m, idx) => {
      m.resetForRun(startLanes[idx], startZs[idx]);
      const ox = idx === 3 ? (this.stageId === 'living' ? 0.95 : 1.65) : this.course.laneX[startLanes[idx]] * 0.85;
      m.offsetX = ox;
      m.targetOffsetX = ox;
      m.x = this.course.getCenterX(m.z) + ox;
      m.speed = this.activeBaseOutboundSpeed * m.profile.baseSpeedFactor;
    });

    this.gameState = 'countdown';
    this.countdownTimer = 2.6;
    this.countdownLastInt = 4;
    this.sound.setBgmMode('outbound');
    this.cameraRig.snapTo(cx0, 5.2, 9.0, cx0, 1.6, -14);
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.sound.setBgmMode('off');
    this.heldButtonDir = 0;
    this.gameState = 'title';
    this.resetPositionsForTitle();
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitHud(true);
  }

  public updateCheeseConfig(next: Partial<CheeseAttachConfig>): void {
    this.cheeseConfig = { ...this.cheeseConfig, ...next };
    this.cheeseSystem.applyConfig(this.cheeseConfig);
    this.emitHud(true);
  }

  public setHoldDir(dir: -1 | 0 | 1): void {
    this.sound.unlock();
    this.heldButtonDir = dir;
  }

  public applyDragMove(deltaPxX: number): void {
    this.sound.unlock();
    if (this.gameState !== 'outbound' && this.gameState !== 'return') return;
    const width = Math.max(260, this.container.clientWidth);
    const maxOffset = this.course.wallHalfWidth;
    const worldDelta = (deltaPxX / width) * (maxOffset * 2 * COURSE_CONFIG.dragSensitivity);
    this.player.targetOffsetX = THREE.MathUtils.clamp(
      this.player.targetOffsetX + worldDelta,
      -maxOffset,
      maxOffset,
    );
  }

  public jump(): void {
    this.sound.unlock();
    if (this.gameState !== 'outbound' && this.gameState !== 'return') return;
    if (this.player.grounded) {
      this.player.vy = COURSE_CONFIG.jumpVelocity;
      this.player.grounded = false;
      this.sound.playJump();
      this.spawnBurst(this.player.x, 0.25, this.player.z, 0xfff0cc, 8, 4.5);
    }
  }

  private showBanner(title: string, subtitle: string | undefined, tone: EventBanner['tone'], duration = 2.1): void {
    this.banner = { id: this.bannerSeq++, title, subtitle, tone };
    this.bannerTimer = duration;
    this.emitHud(true);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.pos.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      p.vel.set(Math.cos(ang) * spd, 2.5 + Math.random() * speed * 0.9, Math.sin(ang) * spd);
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.55;
      p.scale = 0.65 + Math.random() * 0.9;
      p.color.setHex(colorHex);
      this.particleMesh.setColorAt(i, p.color);
      spawned += 1;
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vel.y -= 14 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      this._dummy.position.copy(p.pos);
      this._dummy.rotation.set(p.life * 6, p.life * 4, 0);
      this._dummy.scale.setScalar(p.scale * t);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private handleMouseClaimCheese(mouse: MouseCharacter): void {
    if (mouse.hasCheese) return;
    mouse.hasCheese = true;
    mouse.progress = 1.0;
    this.cheeseClaimedCount += 1;
    mouse.cheeseClaimOrder = this.cheeseClaimedCount;

    // Immediately switch this mouse to return pace & turn back toward start (+Z)!
    mouse.speed = this.activeBaseReturnSpeed * mouse.profile.baseSpeedFactor;
    mouse.bumpTimer = 0;

    // Spawn the SEPARATE cheese instance above this mouse's head!
    this.cheeseSystem.attachCheeseToMouse(mouse.profile.id, mouse.cheeseAnchor, this.cheeseConfig);
    this.spawnBurst(mouse.x, mouse.y + 1.8, mouse.z, 0xffd12a, 18, 6.2);

    const isLastMouse = this.cheeseClaimedCount >= this.mice.length;

    if (mouse.profile.isPlayer) {
      this.sound.playCheesePickup();
      this.phase = 'return';
      this.gameState = 'return';
      switchCourseVisualPhase(this.course, this.textures, true);
      if (!isLastMouse) {
        this.cameraRig.addShake(0.28);
        this.sound.setBgmMode('return');
        this.showBanner('チーズゲット！', 'そのままスタートへ折り返せ！', 'cheese', 1.8);
      }
      this.emitHud(true);
    }

    // The INSTANT the 4th (LAST) mouse grabs cheese and turns around: BOOM! Cat bursts out immediately!
    if (isLastMouse) {
      this.unleashCatImmediately(mouse);
    }
  }

  private unleashCatImmediately(lastMouse: MouseCharacter): void {
    // Hide the giant goal cheese monument once all 4 mice have claimed their cheese
    this.cheeseSystem.goalMonument.visible = false;
    if (this.course.glbGrandCheese) this.course.glbGrandCheese.visible = false;

    const L = this.activeLength;
    const denSpawnZ = -(L - 1.2) - this.activeCatRevealGap;
    const minSafeGap = this.course.isUsingGLB ? 5.2 : 9.0;
    const spawnZ = Math.min(this.player.z - minSafeGap, denSpawnZ);

    // Dramatic warm-amber mood shift + screen shake + dust explosion!
    const st = STAGE_CONFIGS[this.stageId];
    (this.scene.background as THREE.Color).setHex(st.bgReturn);
    this.fog.color.setHex(st.bgReturn);
    this.fog.density = st.fogDensity * 1.12;
    this.keyLight.color.setHex(0xffd2a0);
    this.keyLight.intensity = 1.95;

    this.sound.playCatAppear();
    this.sound.setBgmMode('tension');
    this.cameraRig.addShake(0.95);
    const denX = this.course.getCenterX(spawnZ);
    this.spawnBurst(denX, 2.2, spawnZ + 2.0, 0xff9a3c, 28, 9.0);
    this.spawnBurst(lastMouse.x, 1.8, lastMouse.z, 0xfff0cc, 16, 7.0);

    // Activate & immediately start chasing — NO reveal pause!
    this.cat.activateAt(spawnZ, this.player.z);
    this.cat.x = denX;
    this.cat.root.position.x = denX;
    this.catDistance = this.cat.distanceBehind;
    this.catDanger = THREE.MathUtils.clamp(
      1 - (this.catDistance - CAT_CONFIG.catchDistance) / this.activeCatDangerRange,
      0,
      1,
    );
    this.showBanner('ドカーン！ネコ出現！', '全力でスタートへ逃げろ！', 'cat', 2.2);
    this.emitHud(true);
  }

  /** Course pivot stays unflipped (identity transform) throughout both legs */
  private toCourseLocalZ(worldZ: number): number {
    return worldZ;
  }

  /** Course pivot stays unflipped (identity transform) throughout both legs */
  private toCourseLocalX(worldX: number): number {
    return worldX;
  }

  private stepSimulation(dt: number): void {
    this.elapsedTotal += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    if (this.statusTagTimer > 0) {
      this.statusTagTimer -= dt;
      if (this.statusTagTimer <= 0) this.statusTag = null;
    }

    // Keep dust gently drifting
    this.course.dustParticles.position.y = Math.sin(this.elapsedTotal * 0.45) * 0.6;

    // Update giant cheese monument & animated course gimmicks
    this.cheeseSystem.update(this.elapsedTotal);
    if (this.course.glbGrandCheese && this.course.glbGrandCheese.visible) {
      this.course.glbGrandCheese.rotation.y = this.elapsedTotal * 0.55;
    }
    updateObstacles(this.course.obstacles, this.elapsedTotal, dt, this.phase === 'return');
    this.updateParticles(dt);

    // State-specific updates
    if (this.gameState === 'title') {
      this.mice.forEach((m, i) => {
        const anim: MouseAnimState = i === 0 ? 'idle' : 'idle';
        m.update(dt, anim, this.cheeseConfig);
      });
    } else if (this.gameState === 'countdown') {
      this.countdownTimer -= dt;
      const curInt = Math.ceil(this.countdownTimer);
      if (curInt !== this.countdownLastInt && curInt >= 1 && curInt <= 3) {
        this.countdownLastInt = curInt;
        this.sound.playCountdown(false);
        this.emitHud(true);
      }
      this.mice.forEach((m) => m.update(dt, 'idle', this.cheeseConfig));
      if (this.countdownTimer <= 0) {
        this.gameState = 'outbound';
        this.sound.playCountdown(true);
        this.showBanner('スタート！', '巨大チーズを目指せ！', 'info', 1.4);
        this.emitHud(true);
      }
    } else if (this.gameState === 'outbound' || this.gameState === 'return') {
      this.runElapsedSec += dt;
      if (this.gameState === 'outbound') this.outboundSec += dt;
      else this.returnSec += dt;

      this.stepRaceLeg(dt);

      if (this.cat.active && this.gameState === 'return') {
        const catRes = this.cat.update(
          dt,
          this.player.x,
          this.player.z,
          this.player.speed,
          this.player.bumpTimer > 0,
          this.course.getCenterX(this.cat.z),
        );
        const scaledDanger = THREE.MathUtils.clamp(
          1 - (catRes.distance - CAT_CONFIG.catchDistance) / this.activeCatDangerRange,
          0,
          1,
        );
        this.catDistance = catRes.distance;
        this.catDanger = scaledDanger;

        if (scaledDanger > 0.35) {
          this.sound.playHeartbeat(scaledDanger);
          this.sound.setBgmMode('tension');
        } else {
          this.sound.setBgmMode('return');
        }

        if (catRes.caught) {
          // Start / Escape Hole is at z = 0
          this.caughtDistanceLeft = Math.max(0, Math.round(Math.abs(this.player.z)));
          this.gameState = 'gameover';
          this.sound.playGameOver();
          this.cameraRig.addShake(0.6);
          this.emitHud(true);
        }
      } else {
        this.catDistance = 99;
        this.catDanger = 0;
      }
    } else if (this.gameState === 'clear') {
      this.mice.forEach((m) => m.update(dt, 'celebrate', this.cheeseConfig, 16, Math.PI));
      if (Math.random() < dt * 9) {
        const colors = [0xffd23f, 0xff6b6b, 0x4ecdc4, 0xffffff];
        this.spawnBurst(
          this.player.x + (Math.random() - 0.5) * 6,
          this.player.y + 4.5,
          this.player.z + (Math.random() - 0.5) * 4,
          colors[Math.floor(Math.random() * colors.length)],
          4,
          4.0,
        );
      }
    } else if (this.gameState === 'gameover') {
      this.cat.update(dt, this.player.x, this.player.z, 0, false);
    }

    // Keep shadow frustum tightly centered near the player
    this.keyLight.position.set(this.player.x - 14, 24, this.player.z + 18);
    this.keyLight.target.position.set(this.player.x, 0, this.player.z - 6);

    // Update smooth chase camera
    this._catPosScratch.set(this.cat.x, 3.6, this.cat.z);
    const isPortrait = this.container.clientHeight > this.container.clientWidth;
    const activeBase = this.phase === 'return' ? this.activeBaseReturnSpeed : this.activeBaseOutboundSpeed;
    const speedRatio = this.player.speed / Math.max(0.5, activeBase);
    this.cameraRig.update(
      dt,
      this.elapsedTotal,
      this.gameState,
      this.player.x,
      this.player.y,
      this.player.z,
      this.player.hasCheese,
      speedRatio,
      this.catDanger,
      this._catPosScratch,
      isPortrait,
    );
  }

  private stepRaceLeg(dt: number): void {
    const L = this.activeLength;
    const wallW = this.course.wallHalfWidth;
    const holdAxis = this.input.getAxisX() || this.heldButtonDir;

    for (let i = 0; i < this.mice.length; i++) {
      const m = this.mice[i];
      // Each mouse independently runs outbound (!hasCheese) or return (hasCheese)!
      const isReturn = m.hasCheese;
      const baseSpeed = isReturn ? this.activeBaseReturnSpeed : this.activeBaseOutboundSpeed;
      const facingY = isReturn ? Math.PI : 0;

      // Already finished return leg
      if (isReturn && m.finishedReturn) {
        m.update(dt, 'celebrate', this.cheeseConfig, baseSpeed, Math.PI);
        continue;
      }

      m.bumpTimer = Math.max(0, m.bumpTimer - dt);
      m.bumpCooldown = Math.max(0, m.bumpCooldown - dt);
      m.boostTimer = Math.max(0, m.boostTimer - dt);
      m.boostCooldown = Math.max(0, m.boostCooldown - dt);
      m.slowTimer = Math.max(0, m.slowTimer - dt);
      m.slowCooldown = Math.max(0, m.slowCooldown - dt);
      if (m.boostTimer <= 0) m.boostFactor = 1.0;

      const centerX = this.course.getCenterX(m.z);

      // AI decisions for rivals (smooth continuous steering relative to track centerline!)
      if (!m.profile.isPlayer) {
        const decision = updateRivalAI(
          m,
          this.course.obstacles,
          isReturn,
          this.catDistance,
          dt,
          this.course.getCenterX,
          wallW,
        );
        m.offsetX = THREE.MathUtils.clamp(
          THREE.MathUtils.damp(
            m.offsetX,
            m.targetOffsetX,
            COURSE_CONFIG.laneSwitchRate * m.profile.laneShiftSpeed * 0.75,
            dt,
          ),
          -wallW,
          wallW,
        );
        m.x = centerX + m.offsetX;
        if (decision.wantJump && m.grounded) {
          m.vy = COURSE_CONFIG.jumpVelocity;
          m.grounded = false;
        }
      } else {
        // Player smooth continuous steering (drag + held arrow/WASD/touch button!)
        if (holdAxis !== 0) {
          const lateralSpeed = COURSE_CONFIG.keyMoveSpeed * (this.stageId === 'living' ? 0.78 : 1.0);
          m.targetOffsetX = THREE.MathUtils.clamp(
            m.targetOffsetX + holdAxis * lateralSpeed * dt,
            -wallW,
            wallW,
          );
        }
        const prevOffset = m.offsetX;
        m.offsetX = THREE.MathUtils.clamp(
          THREE.MathUtils.damp(m.offsetX, m.targetOffsetX, 16.0, dt),
          -wallW,
          wallW,
        );
        m.x = centerX + m.offsetX;
        const deltaOffset = m.offsetX - prevOffset;
        m.laneRoll = THREE.MathUtils.damp(
          m.laneRoll,
          THREE.MathUtils.clamp(-(deltaOffset / Math.max(0.008, dt)) * 0.04, -0.34, 0.34),
          12,
          dt,
        );
      }

      // Obstacle & gimmick evaluation in course coordinates
      const localX = this.toCourseLocalX(m.x);
      const localZ = this.toCourseLocalZ(m.z);
      const hit = evaluateObstacleCollisions(
        this.course.obstacles,
        localX,
        m.y,
        localZ,
        isReturn,
      );

      if (m.profile.isPlayer && hit.statusTag) {
        this.statusTag = hit.statusTag;
        this.statusTagTimer = 0.85;
      }

      // Fan lateral push (same world X direction since course is unflipped)
      if (hit.fanForceX !== 0) {
        m.targetOffsetX = THREE.MathUtils.clamp(m.targetOffsetX + hit.fanForceX * dt, -wallW, wallW);
        m.offsetX = THREE.MathUtils.clamp(m.offsetX + hit.fanForceX * dt, -wallW, wallW);
        m.x = centerX + m.offsetX;
      }

      // Spring pad joy launch
      if (hit.springLaunch && m.vy <= 2.5) {
        m.vy = COURSE_CONFIG.springVelocity;
        m.grounded = false;
        if (m.profile.isPlayer) {
          this.sound.playSpring();
          this.spawnBurst(m.x, 0.4, m.z, 0x4de09d, 12, 5.5);
        }
      }

      // Speed Boost Pad trigger (outbound only)!
      if (hit.speedBoost && m.boostCooldown <= 0) {
        m.slowTimer = 0;
        m.boostTimer = COURSE_CONFIG.speedBoostDuration;
        m.boostFactor = COURSE_CONFIG.speedBoostFactor;
        m.boostCooldown = 0.65;
        if (m.profile.isPlayer) {
          this.sound.playSpeedBoost();
          this.cameraRig.addShake(0.22);
          this.spawnBurst(m.x, 0.4, m.z, 0xffd23f, 14, 6.5);
        }
      }

      // Reverse Slow Trap trigger (return leg speed pads flip into red traps)!
      if (hit.speedSlowTrap && m.slowCooldown <= 0) {
        m.boostTimer = 0;
        m.boostFactor = 1.0;
        m.slowTimer = COURSE_CONFIG.slowTrapDuration;
        m.slowCooldown = 0.85;
        if (m.profile.isPlayer) {
          this.sound.playSlowTrap();
          this.cameraRig.addShake(0.32);
          this.spawnBurst(m.x, 0.45, m.z, 0xff4d4d, 14, 5.5);
        }
      }

      // Mini Turbo Cheese pickup!
      if (hit.turboCheese) {
        m.boostTimer = Math.max(m.boostTimer, COURSE_CONFIG.turboCheeseDuration);
        m.boostFactor = Math.max(m.boostFactor, COURSE_CONFIG.turboCheeseFactor);
        if (m.profile.isPlayer) {
          this.sound.playTurboCheese();
          const p = hit.turboCheesePos;
          this.spawnBurst(p ? p.x : m.x, p ? p.y : m.y + 0.9, p ? p.z : m.z, 0xffe45c, 16, 6.0);
        }
      }

      // Bump hit check
      if (hit.bump && m.bumpCooldown <= 0) {
        m.bumpTimer = COURSE_CONFIG.bumpSlowDuration;
        m.bumpCooldown = COURSE_CONFIG.bumpCooldown;
        m.boostTimer = 0;
        m.boostFactor = 1.0;
        if (m.profile.isPlayer) {
          this.sound.playBump();
          this.cameraRig.addShake(0.45);
          this.spawnBurst(m.x, m.y + 0.9, m.z, 0xff8c52, 10, 5.0);
        }
      }

      // Target running speed calculation
      let speedFactor = m.profile.baseSpeedFactor;
      if (m.boostTimer > 0) speedFactor *= m.boostFactor;
      if (m.slowTimer > 0) speedFactor *= COURSE_CONFIG.slowTrapFactor;
      if (m.bumpTimer > 0) speedFactor *= COURSE_CONFIG.bumpSlowFactor;
      if (hit.inCheeseRiver) {
        speedFactor *= COURSE_CONFIG.cheeseRiverSpeedFactor;
        if (m.profile.isPlayer && Math.random() < dt * 8) {
          this.sound.playCheeseSplash();
        }
      }
      if (hit.onConveyor === 'boost') speedFactor *= COURSE_CONFIG.conveyorBoostFactor;
      if (hit.onConveyor === 'headwind') speedFactor *= COURSE_CONFIG.conveyorHeadwindFactor;

      // Gentle forward excitement ramp across the run
      const distProgress = isReturn
        ? THREE.MathUtils.clamp(1 + m.z / L, 0, 1)
        : THREE.MathUtils.clamp(Math.abs(m.z) / L, 0, 1);
      speedFactor *= 1 + distProgress * (COURSE_CONFIG.speedRampMax - 1) * 0.5;

      const targetSpeed = baseSpeed * Math.max(COURSE_CONFIG.minSpeedFactor, speedFactor);
      m.speed = THREE.MathUtils.damp(m.speed, targetSpeed, 6.5, dt);

      // Outbound runs toward -Z (away from camera); Return runs toward +Z (TOWARD the camera!)
      if (!isReturn) {
        m.z -= m.speed * dt;
      } else {
        m.z += m.speed * dt;
      }

      // Vertical physics & platform landing
      m.vy -= COURSE_CONFIG.gravity * dt;
      m.y += m.vy * dt;
      if (m.y <= hit.supportY) {
        m.y = hit.supportY;
        m.vy = 0;
        m.grounded = true;
      } else {
        m.grounded = false;
      }

      // Update race progress (0 = start, 1 = cheese)
      if (!isReturn) {
        m.progress = THREE.MathUtils.clamp(Math.abs(m.z) / L, 0, 1);
      } else {
        m.progress = THREE.MathUtils.clamp(-m.z / L, 0, 1);
      }

      // Check Outbound Cheese Claim
      if (!isReturn && Math.abs(m.z) >= L - 1.2) {
        m.z = -(L - 1.2);
        m.y = 0;
        this.handleMouseClaimCheese(m);
      }

      // Check Return Finish Line (Escape Hole / Start at z = 0!)
      if (isReturn && m.z >= -0.8) {
        m.z = -0.8;
        m.finishedReturn = true;
        this.finishCounter += 1;
        m.finishOrder = this.finishCounter;

        if (m.profile.isPlayer) {
          this.finalRank = m.finishOrder;
          this.gameState = 'clear';
          this.saveBestTime(this.runElapsedSec);
          this.sound.playClear();
          this.spawnBurst(m.x, 2.5, m.z, 0xffd23f, 28, 7.5);
          this.showBanner('脱出成功！', `${this.finalRank}位でゴール！`, 'clear', 4.0);
          this.emitHud(true);
        }
      }

      // Choose animation state
      let anim: MouseAnimState = 'run';
      if (!m.grounded) anim = 'jump';
      else if (m.hasCheese) anim = 'carry';
      m.update(dt, anim, this.cheeseConfig, baseSpeed, facingY);
    }
  }

  private computePlayerRank(): number {
    const score = (m: MouseCharacter): number => {
      if (m.finishedReturn) return 3.0 - m.finishOrder * 0.01;
      if (m.hasCheese) return 1.0 + (1.0 - m.progress);
      return m.progress;
    };
    const pScore = score(this.player);
    let ahead = 0;
    for (const m of this.mice) {
      if (m === this.player) continue;
      if (score(m) > pScore + 0.001) ahead += 1;
    }
    return ahead + 1;
  }

  private readBestTime(): number | null {
    try {
      const key = `${BEST_TIME_STORAGE_KEY}_${this.stageId}`;
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const num = Number(raw);
      return Number.isFinite(num) && num > 0 ? num : null;
    } catch {
      return null;
    }
  }

  private saveBestTime(timeSec: number): void {
    try {
      if (this.bestTimeSec === null || timeSec < this.bestTimeSec) {
        this.bestTimeSec = timeSec;
        window.localStorage.setItem(`${BEST_TIME_STORAGE_KEY}_${this.stageId}`, timeSec.toFixed(2));
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 90) return;
    this.lastHudEmit = now;

    const markers: HudMouseMarker[] = this.mice.map((m) => ({
      id: m.profile.id,
      nameJa: m.profile.nameJa,
      color: MOUSE_UI_COLORS[m.profile.id] ?? '#ffffff',
      progress: m.progress,
      hasCheese: m.hasCheese,
      isPlayer: m.profile.isPlayer,
      finishedReturn: m.finishedReturn,
    }));

    const classicCourseInspection = {
      slot: 'course' as ModelSlot,
      expectedFilename: STAGE_CONFIGS.classic.filename,
      status: 'loaded' as const,
      sourceLabel: '内蔵ロングキッチンコース',
    };

    const models = this.glbAssets
      ? {
          ...this.glbAssets.inspections,
          course:
            this.stageId === 'classic'
              ? classicCourseInspection
              : this.stageId === 'living'
                ? this.glbAssets.livingInspection
                : this.glbAssets.inspections.course,
        }
      : {
          course:
            this.stageId === 'classic'
              ? classicCourseInspection
              : {
                  slot: 'course' as ModelSlot,
                  expectedFilename: STAGE_CONFIGS[this.stageId].filename,
                  status: 'loading' as const,
                  sourceLabel: '検索中...',
                },
          mouse: { slot: 'mouse' as ModelSlot, expectedFilename: 'HeroMouse_v2.glb', status: 'loading' as const, sourceLabel: '検索中...' },
          cheese: { slot: 'cheese' as ModelSlot, expectedFilename: 'Cheese_v1.glb', status: 'loading' as const, sourceLabel: '検索中...' },
        };

    const usingFallbackPreview =
      models.course.status !== 'loaded' ||
      models.mouse.status !== 'loaded' ||
      models.cheese.status !== 'loaded';

    this.onHudUpdate({
      gameState: this.gameState,
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      elapsedSec: this.runElapsedSec,
      outboundSec: this.outboundSec,
      returnSec: this.returnSec,
      playerProgress:
        this.phase === 'outbound'
          ? this.player.progress
          : 1 - this.player.progress,
      playerRank: this.computePlayerRank(),
      cheeseClaimedCount: this.cheeseClaimedCount,
      totalMice: this.mice.length,
      playerHasCheese: this.player.hasCheese,
      catActive: this.cat.active,
      catDistance: this.catDistance,
      catDanger: this.catDanger,
      speedKmh: Math.round(this.player.speed * 1.35),
      statusTag: this.statusTag,
      markers,
      banner: this.banner,
      muted: this.sound.isMuted(),
      bestTimeSec: this.bestTimeSec,
      finalRank: this.finalRank,
      caughtDistanceLeft: this.caughtDistanceLeft,
      models,
      usingFallbackPreview,
      cheeseConfig: { ...this.cheeseConfig },
      stageId: this.stageId,
      stageNameJa: STAGE_CONFIGS[this.stageId].nameJa,
      boostActive: this.player.boostTimer > 0,
      livingCourseReady: !!this.glbAssets?.courseLiving,
    });
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.cameraRig.resize(w, h);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.cameraRig.camera);
    this.emitHud(false);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.sound.dispose();
    this.course.dispose();
    this.textures.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
