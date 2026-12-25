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

  // Chase state
  public active = false;
  public x = 0;
  public y = 0;
  public z = 0;
  public distanceBehind = CAT_CONFIG.startGap;
  public speed = 15;
  public animTime = 0;
  public revealProgress = 0; // 0..1 dramatic entrance

  constructor(contactShadowTex: THREE.CanvasTexture) {
    this.root = new THREE.Group();
    this.root.name = 'giant_cat_chaser';
    this.root.visible = false;

    this.modelGroup = new THREE.Group();
    this.root.add(this.modelGroup);

    // Massive ground shadow
    const shGeo = new THREE.PlaneGeometry(11, 13);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    });
    const shadow = new THREE.Mesh(shGeo, shMat);
    shadow.position.y = 0.04;
    this.root.add(shadow);

    this.buildProceduralCat();
  }

  private buildProceduralCat(): void {
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xd97d32,
      roughness: 0.82,
      metalness: 0.02,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x6b3514,
      roughness: 0.88,
      metalness: 0.02,
    });
    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfae6c8,
      roughness: 0.85,
      metalness: 0.0,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xe67286,
      roughness: 0.48,
      metalness: 0.05,
    });
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd026,
      emissive: 0xff9800,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      clearcoat: 1.0,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0d0909 });
    const teethMat = new THREE.MeshStandardMaterial({ color: 0xfffbf0, roughness: 0.25 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xc82b2b, roughness: 0.42 });
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0xf4c430,
      roughness: 0.22,
      metalness: 0.9,
    });
    const clawMat = new THREE.MeshStandardMaterial({ color: 0xfaf6ec, roughness: 0.28 });

    // Torso (giant menacing-chubby silhouette)
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.6, 22, 18), orangeMat);
    body.scale.set(1.06, 0.95, 1.38);
    body.position.set(0, 2.55, 1.3);
    body.castShadow = true;
    this.modelGroup.add(body);

    // Tabby back stripes
    for (let i = 0; i < 3; i++) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(2.1 - i * 0.18, 0.26, 8, 24, Math.PI), stripeMat);
      stripe.rotation.y = Math.PI / 2;
      stripe.position.set(0, 2.95, 0.2 + i * 1.15);
      stripe.rotation.z = Math.PI * 0.5;
      stripe.scale.set(0.9, 1.1, 1.0);
      this.modelGroup.add(stripe);
    }

    // Chest fluff
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), creamMat);
    chest.scale.set(1.0, 0.92, 0.8);
    chest.position.set(0, 2.15, -1.25);
    this.modelGroup.add(chest);

    // Red Collar + Golden Bell
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.22, 12, 32), collarMat);
    collar.rotation.x = Math.PI / 2 + 0.28;
    collar.position.set(0, 3.35, -1.3);
    this.modelGroup.add(collar);

    this.bell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), bellMat);
    this.bell.position.set(0, 2.85, -3.0);
    this.modelGroup.add(this.bell);

    // Oversized expressive Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 4.45, -1.85);
    this.modelGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(2.25, 24, 20), orangeMat);
    head.scale.set(1.16, 0.96, 1.02);
    head.castShadow = true;
    this.headGroup.add(head);

    // Pointed tufted ears
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.86, 1.78, 12), orangeMat);
      ear.position.set(side * 1.5, 1.85, 0.15);
      ear.rotation.z = side * -0.34;
      ear.castShadow = true;
      this.headGroup.add(ear);

      const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.15, 10), noseMat);
      innerEar.position.set(side * 1.48, 1.75, -0.22);
      innerEar.rotation.z = side * -0.34;
      this.headGroup.add(innerEar);
    }

    // Glowing mischievous amber eyes + vertical slit pupils
    const makeEye = (side: -1 | 1) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 14), eyeMat);
      eye.scale.set(1.0, 1.12, 0.65);
      eye.position.set(side * 0.92, 0.42, -1.96);
      this.headGroup.add(eye);

      const pupil = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.56, 6, 8), pupilMat);
      pupil.position.set(side * 0.92, 0.42, -2.3);
      this.headGroup.add(pupil);

      // Expressive fierce eyebrow ridge
      const brow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.3), stripeMat);
      brow.position.set(side * 0.92, 1.06, -1.92);
      brow.rotation.z = side * 0.34;
      this.headGroup.add(brow);
      return pupil;
    };
    this.pupilL = makeEye(-1);
    this.pupilR = makeEye(1);

    // Chubby muzzle cheeks & pink nose
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.76, 14, 12), creamMat);
      cheek.position.set(side * 0.62, -0.45, -2.02);
      this.headGroup.add(cheek);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.38, 10), noseMat);
    nose.rotation.x = Math.PI;
    nose.position.set(0, -0.1, -2.5);
    this.headGroup.add(nose);

    // Whiskers
    const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xfff8ee });
    for (const side of [-1, 1] as const) {
      for (const tilt of [-0.18, 0.0, 0.18]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 2.35, 6), whiskerMat);
        w.rotation.z = Math.PI / 2 + tilt * side;
        w.rotation.y = side * -0.25;
        w.position.set(side * 1.55, -0.42 + tilt * 0.4, -2.18);
        this.headGroup.add(w);
      }
    }

    // Articulated chomping lower jaw with comical fangs
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.82, -1.52);
    this.headGroup.add(this.jawGroup);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.88, 14, 12), creamMat);
    jaw.scale.set(1.1, 0.55, 1.0);
    jaw.position.set(0, -0.22, -0.35);
    this.jawGroup.add(jaw);

    const mouthInside = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x5c1020 }),
    );
    mouthInside.scale.set(1.0, 0.45, 0.8);
    mouthInside.position.set(0, 0.02, -0.45);
    this.jawGroup.add(mouthInside);

    for (const side of [-1, 1] as const) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.46, 8), teethMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.55, 0.5, -0.86);
      this.jawGroup.add(fang);
    }

    // Giant Front Paws with claws that slam down as it runs!
    const makePaw = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 2.25, 2.0, -0.85);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.78, 1.7, 10, 12), orangeMat);
      leg.position.set(0, -0.95, 0);
      leg.castShadow = true;
      pivot.add(leg);
      const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.92, 14, 12), creamMat);
      pawPad.scale.set(1.15, 0.65, 1.32);
      pawPad.position.set(0, -1.9, -0.5);
      pivot.add(pawPad);

      for (const c of [-0.45, 0, 0.45]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 8), clawMat);
        claw.rotation.x = -Math.PI / 2 - 0.25;
        claw.position.set(c, -1.95, -1.6);
        pivot.add(claw);
      }
      return pivot;
    };
    this.pawL = makePaw(-1);
    this.pawR = makePaw(1);
    this.modelGroup.add(this.pawL, this.pawR);

    // Tall expressive curved striped tail
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 3.0, 4.0);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1.6, 1.2),
      new THREE.Vector3(0.4, 3.2, 1.8),
      new THREE.Vector3(-0.3, 4.6, 1.2),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.36, 10, false), orangeMat);
    tail.castShadow = true;
    this.tailGroup.add(tail);
    this.modelGroup.add(this.tailGroup);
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
  }

  public activate(playerZ: number, startGap = CAT_CONFIG.startGap): void {
    this.activateAt(playerZ - startGap, playerZ);
  }

  public activateAt(spawnZ: number, playerZ: number): void {
    this.active = true;
    this.root.visible = true;
    // Cat emerges from behind the mice (-Z side, Cat Den!) and chases toward +Z (the camera!)
    this.z = spawnZ;
    this.distanceBehind = Math.max(0, playerZ - this.z);
    this.x = 0;
    this.revealProgress = 0;
    this.speed = 12;
    this.root.rotation.set(0, Math.PI, 0);
    this.root.position.set(this.x, 0, this.z);
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    playerBumped: boolean,
    trackCenterX?: number,
  ): { distance: number; danger: number; caught: boolean } {
    if (!this.active) {
      return { distance: 99, danger: 0, caught: false };
    }

    this.animTime += dt * 7.8;
    this.revealProgress = Math.min(1, this.revealProgress + dt * 0.9);

    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Adaptive rubber-band chase speed
    let targetFactor = CAT_CONFIG.baseChaseFactor;
    if (playerBumped) {
      targetFactor = CAT_CONFIG.lungeBoost;
    } else if (this.distanceBehind > 14) {
      targetFactor = CAT_CONFIG.farCatchupFactor;
    } else if (this.distanceBehind < 5.5) {
      targetFactor = CAT_CONFIG.closeEaseFactor;
    }

    const targetSpeed = Math.max(playerSpeed * 0.78, playerSpeed * targetFactor);
    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 2.8, dt);

    // Chase forward along +Z (toward the mice & camera!)
    this.z += this.speed * dt;
    this.distanceBehind = Math.max(0, playerZ - this.z);

    // Track player lane relative to winding course centerline so cat stays on the runner!
    const targetCatX =
      trackCenterX !== undefined
        ? trackCenterX + (playerX - trackCenterX) * 0.6
        : playerX * 0.62;
    this.x = THREE.MathUtils.damp(this.x, targetCatX, 4.2, dt);

    // Expressive goofy-menacing animation (facing +Z toward the camera!)
    const s = Math.sin(this.animTime);
    const bounce = Math.abs(s) * 0.65;
    this.root.position.set(this.x, bounce, this.z);
    this.root.rotation.set(0, Math.PI, s * 0.045);

    if (this.modelGroup.visible) {
      this.pawL.rotation.x = s * 0.72;
      this.pawR.rotation.x = -s * 0.72;
      this.headGroup.rotation.z = -s * 0.06;
      this.headGroup.rotation.x = 0.08 + Math.abs(s) * 0.08;
      // Jaw chomps harder when closer to the mouse!
      const danger = THREE.MathUtils.clamp(
        1 - (this.distanceBehind - CAT_CONFIG.catchDistance) / CAT_CONFIG.dangerRange,
        0,
        1,
      );
      this.jawGroup.rotation.x = 0.14 + Math.abs(Math.sin(this.animTime * 1.15)) * (0.28 + danger * 0.42);
      this.tailGroup.rotation.z = Math.sin(this.animTime * 0.55) * 0.36;
      this.bell.rotation.z = Math.sin(this.animTime * 1.3) * 0.38;

      // Eyes track the player horizontally
      const eyeOffset = THREE.MathUtils.clamp((playerX - this.x) * 0.05, -0.18, 0.18);
      this.pupilL.position.x = -0.92 + eyeOffset;
      this.pupilR.position.x = 0.92 + eyeOffset;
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
