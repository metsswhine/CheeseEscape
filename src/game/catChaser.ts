import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CAT_CONFIG } from './config';

/**
 * Giant comical-scary kitchen cat chaser.
 * Currently built as a rich composite 18-part Three.js Group as requested
 * (since no cat GLB exists yet), structured with replaceWithGLB() so a
 * future Cat GLB can be swapped in seamlessly.
 */
export class CatChaser {
  public readonly root: THREE.Group;
  private modelGroup: THREE.Group;
  private customGLBGroup: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;

  // Articulated procedural parts
  private headGroup!: THREE.Group;
  private jawGroup!: THREE.Group;
  private pawL!: THREE.Group;
  private pawR!: THREE.Group;
  private tailGroup!: THREE.Group;
  private pupilL!: THREE.Mesh;
  private pupilR!: THREE.Mesh;
  private bell!: THREE.Mesh;
  private mouthAnchor!: THREE.Object3D;

  // Chase state
  public active = false;
  public x = 0;
  public y = 0;
  public z = 0;
  public distanceBehind = CAT_CONFIG.startGap;
  public speed = 15;
  public animTime = 0;
  public revealProgress = 0; // 0..1 dramatic entrance
  public chompTimer = 0;
  private readonly chompDuration = 0.56;

  constructor(contactShadowTex: THREE.CanvasTexture) {
    this.root = new THREE.Group();
    this.root.name = 'giant_cat_chaser';
    this.root.visible = false;

    this.modelGroup = new THREE.Group();
    this.root.add(this.modelGroup);

    // Massive ground shadow matching low stretched stalking body
    const shGeo = new THREE.PlaneGeometry(10.5, 14.5);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const shadow = new THREE.Mesh(shGeo, shMat);
    shadow.position.y = 0.04;
    this.root.add(shadow);

    this.buildProceduralCat();
  }

  private buildProceduralCat(): void {
    // Sleek obsidian black fur with subtle rim sheen so silhouette carves sharply in warm kitchen light
    const blackFurMat = new THREE.MeshStandardMaterial({
      color: 0x15151b,
      roughness: 0.62,
      metalness: 0.18,
    });
    const deepFurMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a0e,
      roughness: 0.78,
      metalness: 0.1,
    });
    const chestMat = new THREE.MeshStandardMaterial({
      color: 0x22222b,
      roughness: 0.74,
      metalness: 0.12,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0x2a1c22,
      roughness: 0.34,
      metalness: 0.22,
    });
    const innerEarMat = new THREE.MeshStandardMaterial({
      color: 0x451b26,
      roughness: 0.68,
    });
    // Glowing sinister amber-yellow eyes for stark contrast against black fur
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe44d,
      emissive: 0xffae00,
      emissiveIntensity: 1.25,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x040304 });
    const teethMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.22 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x7c1018, roughness: 0.36 });
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0xc99c28,
      roughness: 0.24,
      metalness: 0.9,
    });
    const clawMat = new THREE.MeshStandardMaterial({ color: 0xe9e2d6, roughness: 0.25 });

    // Low, elongated predatory torso crouching close to the floor
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.35, 22, 18), blackFurMat);
    body.scale.set(0.98, 0.72, 1.62);
    body.position.set(0, 1.62, 1.25);
    body.castShadow = true;
    this.modelGroup.add(body);

    // Subtle arched spine ridge catching overhead light
    const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 3.6, 8, 12), deepFurMat);
    spine.rotation.x = Math.PI / 2 - 0.08;
    spine.scale.set(0.85, 1.0, 0.52);
    spine.position.set(0, 2.55, 1.15);
    this.modelGroup.add(spine);

    // Low sleek chest ruff pushing forward
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1.55, 18, 14), chestMat);
    chest.scale.set(0.95, 0.76, 0.95);
    chest.position.set(0, 1.38, -1.65);
    this.modelGroup.add(chest);

    // Deep crimson collar + aged brass bell hanging low
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.19, 12, 32), collarMat);
    collar.rotation.x = Math.PI / 2 + 0.42;
    collar.position.set(0, 1.98, -1.85);
    this.modelGroup.add(collar);

    this.bell = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), bellMat);
    this.bell.position.set(0, 1.22, -3.28);
    this.modelGroup.add(this.bell);

    // Head dropped LOW and thrust forward to devour mice near the ground!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.88, -2.58);
    this.modelGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(2.05, 24, 20), blackFurMat);
    head.scale.set(1.18, 0.84, 1.1);
    head.castShadow = true;
    this.headGroup.add(head);

    // Sharp ears pinned back aggressively in hunting posture
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.85, 12), deepFurMat);
      ear.position.set(side * 1.48, 1.42, 0.55);
      ear.rotation.z = side * -0.56;
      ear.rotation.x = 0.58;
      ear.castShadow = true;
      this.headGroup.add(ear);

      const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.18, 10), innerEarMat);
      innerEar.position.set(side * 1.46, 1.38, 0.2);
      innerEar.rotation.z = side * -0.56;
      innerEar.rotation.x = 0.58;
      this.headGroup.add(innerEar);
    }

    // Menacing narrow slanted eyes + razor-thin vertical slit pupils
    const makeEye = (side: -1 | 1) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 14), eyeMat);
      eye.scale.set(1.28, 0.34, 0.52);
      eye.position.set(side * 0.94, 0.26, -1.94);
      eye.rotation.z = side * 0.28;
      this.headGroup.add(eye);

      const pupil = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 6, 8), pupilMat);
      pupil.position.set(side * 0.94, 0.26, -2.24);
      pupil.rotation.z = side * 0.14;
      this.headGroup.add(pupil);

      // Heavy lowered upper eyelid / fierce brow ridge narrowing the eyes into cold slits
      const upperLid = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.38, 0.48), deepFurMat);
      upperLid.position.set(side * 0.96, 0.56, -1.94);
      upperLid.rotation.z = side * 0.34;
      this.headGroup.add(upperLid);

      // Subtle dark lower lid pinching the gaze
      const lowerLid = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.18, 0.36), deepFurMat);
      lowerLid.position.set(side * 0.92, -0.02, -1.96);
      lowerLid.rotation.z = side * 0.2;
      this.headGroup.add(lowerLid);
      return pupil;
    };
    this.pupilL = makeEye(-1);
    this.pupilR = makeEye(1);

    // Sleek dark muzzle & nose
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.7, 14, 12), chestMat);
      cheek.position.set(side * 0.62, -0.34, -2.02);
      this.headGroup.add(cheek);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.34, 10), noseMat);
    nose.rotation.x = Math.PI;
    nose.position.set(0, -0.06, -2.48);
    this.headGroup.add(nose);

    // Whiskers (pale silver catching light)
    const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xbec2c8 });
    for (const side of [-1, 1] as const) {
      for (const tilt of [-0.18, 0.0, 0.18]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.018, 2.55, 6), whiskerMat);
        w.rotation.z = Math.PI / 2 + tilt * side;
        w.rotation.y = side * -0.26;
        w.position.set(side * 1.65, -0.34 + tilt * 0.35, -2.12);
        this.headGroup.add(w);
      }
    }

    // Articulated chomping lower jaw with sharp upper & lower fangs
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.62, -1.48);
    this.headGroup.add(this.jawGroup);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.86, 14, 12), blackFurMat);
    jaw.scale.set(1.16, 0.5, 1.08);
    jaw.position.set(0, -0.24, -0.45);
    this.jawGroup.add(jaw);

    const mouthInside = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x4d0916 }),
    );
    mouthInside.scale.set(1.06, 0.45, 0.92);
    mouthInside.position.set(0, 0.02, -0.52);
    this.jawGroup.add(mouthInside);

    // Upper menacing fangs attached to head
    for (const side of [-1, 1] as const) {
      const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 8), teethMat);
      upperFang.rotation.x = Math.PI;
      upperFang.position.set(side * 0.56, -0.64, -2.35);
      this.headGroup.add(upperFang);

      const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.46, 8), teethMat);
      lowerFang.position.set(side * 0.48, 0.24, -0.96);
      this.jawGroup.add(lowerFang);
    }

    // Anchor point inside the open mouth where eaten mice get pulled into!
    this.mouthAnchor = new THREE.Object3D();
    this.mouthAnchor.position.set(0, -0.56, -2.25);
    this.headGroup.add(this.mouthAnchor);

    // Crouched stalking front paws lunging low across the floor with extended claws
    const makePaw = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 2.02, 1.38, -1.42);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.48, 10, 12), blackFurMat);
      leg.position.set(0, -0.62, -0.25);
      leg.rotation.x = 0.35;
      leg.castShadow = true;
      pivot.add(leg);
      const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.86, 14, 12), deepFurMat);
      pawPad.scale.set(1.12, 0.56, 1.42);
      pawPad.position.set(0, -1.16, -0.82);
      pivot.add(pawPad);

      for (const c of [-0.44, 0, 0.44]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62, 8), clawMat);
        claw.rotation.x = -Math.PI / 2 - 0.12;
        claw.position.set(c, -1.18, -2.02);
        pivot.add(claw);
      }
      return pivot;
    };
    this.pawL = makePaw(-1);
    this.pawR = makePaw(1);
    this.modelGroup.add(this.pawL, this.pawR);

    // Low sinuous predatory tail lashing behind close to the ground
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 1.55, 4.15);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.25, -0.22, 1.4),
      new THREE.Vector3(-0.35, 0.08, 2.75),
      new THREE.Vector3(0.2, 0.72, 3.85),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.32, 10, false), blackFurMat);
    tail.castShadow = true;
    this.tailGroup.add(tail);
    this.modelGroup.add(this.tailGroup);
  }

  /** Trigger snapping bite/gulp animation without reducing chase speed! */
  public triggerChomp(): void {
    this.chompTimer = this.chompDuration;
  }

  /** World position right inside the cat's snapping jaws */
  public getMouthWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.mouthAnchor.getWorldPosition(out);
  }

  /**
   * Drop-in hook to replace the temporary procedural cat with a real GLB later.
   */
  public replaceWithGLB(gltf: GLTF): void {
    this.modelGroup.visible = false;
    if (this.customGLBGroup) {
      this.root.remove(this.customGLBGroup);
    }
    const clone = gltf.scene.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.customGLBGroup = clone;
    this.root.add(clone);
    if (gltf.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(clone);
      this.mixer.clipAction(gltf.animations[0]).play();
    }
  }

  public reset(): void {
    this.active = false;
    this.root.visible = false;
    this.distanceBehind = CAT_CONFIG.startGap;
    this.x = 0;
    this.y = 0;
    this.z = CAT_CONFIG.startGap;
    this.revealProgress = 0;
    this.animTime = 0;
    this.chompTimer = 0;
  }

  public activate(playerZ: number, startGap = CAT_CONFIG.startGap, chaseSpeed = 16): void {
    this.activateAt(playerZ - startGap, playerZ, chaseSpeed);
  }

  public activateAt(spawnZ: number, playerZ: number, chaseSpeed = 16): void {
    this.active = true;
    this.root.visible = true;
    // Cat emerges from behind the mice (-Z side, Cat Den!) and chases toward +Z (the camera!)
    this.z = spawnZ;
    this.distanceBehind = Math.max(0, playerZ - this.z);
    this.x = 0;
    this.revealProgress = 0;
    this.chompTimer = 0;
    this.speed = chaseSpeed;
    this.root.rotation.set(0, Math.PI, 0);
    this.root.position.set(this.x, 0, this.z);
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    chaseSpeed: number,
    _playerBumped: boolean,
    trackCenterX?: number,
  ): { distance: number; danger: number; caught: boolean } {
    if (!this.active) {
      return { distance: 99, danger: 0, caught: false };
    }

    this.animTime += dt * 9.0;
    this.revealProgress = Math.min(1, this.revealProgress + dt * 0.9);
    if (this.chompTimer > 0) {
      this.chompTimer = Math.max(0, this.chompTimer - dt);
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Relentless CONSTANT speed — never eases off when close and never slows down while eating!
    if (chaseSpeed > 0) {
      this.speed = chaseSpeed;
      this.z += this.speed * dt;
    }
    this.distanceBehind = Math.max(0, playerZ - this.z);

    // Track player lane relative to winding course centerline so cat stays on the track!
    const targetCatX =
      trackCenterX !== undefined
        ? trackCenterX + (playerX - trackCenterX) * 0.65
        : playerX * 0.65;
    this.x = THREE.MathUtils.damp(this.x, targetCatX, 4.6, dt);

    // Low stalking predatory gait (facing +Z toward the camera!)
    const s = Math.sin(this.animTime);
    const prowlBob = Math.abs(s) * 0.24;
    this.root.position.set(this.x, prowlBob, this.z);
    this.root.rotation.set(0, Math.PI, s * 0.032);

    if (this.modelGroup.visible) {
      this.pawL.rotation.x = s * 0.78;
      this.pawR.rotation.x = -s * 0.78;

      const danger = THREE.MathUtils.clamp(
        1 - (this.distanceBehind - CAT_CONFIG.catchDistance) / CAT_CONFIG.dangerRange,
        0,
        1,
      );

      // Default low stalking head & jaw posture — aiming down at mice near the floor!
      let headY = 1.88 + Math.abs(s) * 0.08;
      let headZ = -2.58;
      let headRotX = 0.14;
      let jawRotX = 0.22 + Math.abs(Math.sin(this.animTime * 1.3)) * (0.28 + danger * 0.42);

      // Dramatic full-speed Chomp / Swallow animation when devouring a mouse!
      if (this.chompTimer > 0) {
        const u = 1 - this.chompTimer / this.chompDuration; // 0 -> 1
        if (u < 0.34) {
          // Wide-open lunge forward & down toward the mouse
          const k = u / 0.34;
          jawRotX = THREE.MathUtils.lerp(0.28, 1.12, k);
          headZ = THREE.MathUtils.lerp(-2.58, -3.28, k);
          headY = THREE.MathUtils.lerp(1.88, 1.42, k);
          headRotX = THREE.MathUtils.lerp(0.14, 0.34, k);
        } else if (u < 0.62) {
          // Violent snap shut!
          const k = (u - 0.34) / 0.28;
          jawRotX = THREE.MathUtils.lerp(1.12, 0.02, k);
          headZ = THREE.MathUtils.lerp(-3.28, -2.72, k);
          headY = THREE.MathUtils.lerp(1.42, 2.02, k);
          headRotX = THREE.MathUtils.lerp(0.34, 0.02, k);
        } else {
          // Quick gulp nod back into stalking prowl
          const k = (u - 0.62) / 0.38;
          jawRotX = THREE.MathUtils.lerp(0.02, 0.24, k) + Math.sin(k * Math.PI) * 0.28;
          headZ = THREE.MathUtils.lerp(-2.72, -2.58, k);
          headY = THREE.MathUtils.lerp(2.02, 1.88, k);
          headRotX = THREE.MathUtils.lerp(0.02, 0.14, k);
        }
      }

      this.headGroup.position.set(0, headY, headZ);
      this.headGroup.rotation.set(headRotX, 0, -s * 0.045);
      this.jawGroup.rotation.x = jawRotX;
      this.tailGroup.rotation.y = Math.sin(this.animTime * 0.7) * 0.42;
      this.tailGroup.rotation.z = Math.sin(this.animTime * 0.5) * 0.18;
      this.bell.rotation.z = Math.sin(this.animTime * 1.4) * 0.42;

      // Narrow glowing pupils lock menacingly onto the player
      const eyeOffset = THREE.MathUtils.clamp((playerX - this.x) * 0.05, -0.18, 0.18);
      this.pupilL.position.x = -0.94 + eyeOffset;
      this.pupilR.position.x = 0.94 + eyeOffset;
    }

    const danger = THREE.MathUtils.clamp(
      1 - (this.distanceBehind - CAT_CONFIG.catchDistance) / CAT_CONFIG.dangerRange,
      0,
      1,
    );
    const caught = this.distanceBehind <= CAT_CONFIG.catchDistance;
    return { distance: this.distanceBehind, danger, caught };
  }
}
