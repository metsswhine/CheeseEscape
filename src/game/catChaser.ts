import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CAT_CONFIG } from './config';

/**
 * Giant comical-scary kitchen cat chaser.
 * Currently built as a rich composite 18-part Three.js Group as requested
 * (since no cat GLB exists yet), structured with replaceWithGLB() so a
 * future Cat GLB can be swapped in seamlessly.
 */
export type ChaserVariant = 'cat' | 'tiger' | 'bakeneko';

export class CatChaser {
  public readonly root: THREE.Group;
  private modelGroup: THREE.Group;
  private customGLBGroup: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private variant: ChaserVariant = 'cat';

  // Articulated procedural parts
  private headGroup!: THREE.Group;
  private jawGroup!: THREE.Group;
  private pawL!: THREE.Group;
  private pawR!: THREE.Group;
  private tailGroup!: THREE.Group;
  private tailSecondGroup!: THREE.Group;
  private pupilL!: THREE.Mesh;
  private pupilR!: THREE.Mesh;
  private collar!: THREE.Mesh;
  private bell!: THREE.Mesh;
  private mouthAnchor!: THREE.Object3D;

  // Variant materials & accessory groups
  private mainFurMat!: THREE.MeshStandardMaterial;
  private deepFurMat!: THREE.MeshStandardMaterial;
  private chestMat!: THREE.MeshStandardMaterial;
  private noseMat!: THREE.MeshStandardMaterial;
  private innerEarMat!: THREE.MeshStandardMaterial;
  private eyeMat!: THREE.MeshPhysicalMaterial;
  private collarMat!: THREE.MeshStandardMaterial;
  private tigerAccessories!: THREE.Group;
  private tigerHeadAccessories!: THREE.Group;
  private tigerTailStripes!: THREE.Group;
  private bakenekoAccessories!: THREE.Group;
  private bakenekoHeadAccessories!: THREE.Group;
  private onibiOrbs: THREE.Mesh[] = [];
  private ofudaTag!: THREE.Group;

  // Chase state
  public active = false;
  public x = 0;
  public y = 0;
  public z = 0;
  public distanceBehind = CAT_CONFIG.startGap;
  public speed = 15;
  public slideVx = 0;
  public animTime = 0;
  public revealProgress = 0; // 0..1 dramatic entrance
  public chompTimer = 0;
  private readonly chompDuration = 0.68;
  /** 0..1 proactive wide-open mouth lunge while approaching a mouse at full speed */
  public preOpenAmount = 0;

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
    // Sleek obsidian black fur (dynamically reskinned by setVariant for tiger & bakeneko!)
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
    const teethMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x3b352a,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.08,
    });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x7c1018, roughness: 0.36 });
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0xc99c28,
      roughness: 0.24,
      metalness: 0.9,
    });
    const clawMat = new THREE.MeshStandardMaterial({ color: 0xe9e2d6, roughness: 0.25 });

    this.mainFurMat = blackFurMat;
    this.deepFurMat = deepFurMat;
    this.chestMat = chestMat;
    this.noseMat = noseMat;
    this.innerEarMat = innerEarMat;
    this.eyeMat = eyeMat;
    this.collarMat = collarMat;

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
    this.collar = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.19, 12, 32), collarMat);
    this.collar.rotation.x = Math.PI / 2 + 0.42;
    this.collar.position.set(0, 1.98, -1.85);
    this.modelGroup.add(this.collar);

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

    // Articulated chomping lower jaw with sharp upper & lower fangs, incisors & tongue
    // NOTE: head faces -Z, so NEGATIVE rotation.x hinges the lower jaw WIDE OPEN downward!
    const mouthCavityMat = new THREE.MeshBasicMaterial({ color: 0x5c0a18 });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0xd94456,
      roughness: 0.32,
      metalness: 0.05,
    });

    // Dark crimson upper palate backing behind upper fangs so gaping mouth reads solidly from camera
    const upperPalate = new THREE.Mesh(new THREE.SphereGeometry(0.86, 14, 10), mouthCavityMat);
    upperPalate.scale.set(1.06, 0.36, 0.96);
    upperPalate.position.set(0, -0.58, -1.84);
    this.headGroup.add(upperPalate);

    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.62, -1.48);
    this.headGroup.add(this.jawGroup);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.88, 14, 12), blackFurMat);
    jaw.scale.set(1.18, 0.48, 1.12);
    jaw.position.set(0, -0.24, -0.48);
    this.jawGroup.add(jaw);

    const mouthInside = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), mouthCavityMat);
    mouthInside.scale.set(1.08, 0.38, 0.98);
    mouthInside.position.set(0, 0.02, -0.52);
    this.jawGroup.add(mouthInside);

    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), tongueMat);
    tongue.scale.set(0.95, 0.36, 1.38);
    tongue.position.set(0, 0.14, -0.66);
    this.jawGroup.add(tongue);

    // Prominent gleaming upper & lower fangs + front incisor rows
    for (const side of [-1, 1] as const) {
      const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.88, 10), teethMat);
      upperFang.rotation.x = Math.PI - 0.14;
      upperFang.position.set(side * 0.58, -0.78, -2.32);
      this.headGroup.add(upperFang);

      const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 10), teethMat);
      lowerFang.rotation.x = -0.14;
      lowerFang.position.set(side * 0.5, 0.34, -1.04);
      this.jawGroup.add(lowerFang);
    }
    for (const tx of [-0.27, -0.09, 0.09, 0.27]) {
      const upIncisor = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 6), teethMat);
      upIncisor.rotation.x = Math.PI - 0.08;
      upIncisor.position.set(tx, -0.6, -2.32);
      this.headGroup.add(upIncisor);

      const loIncisor = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 6), teethMat);
      loIncisor.rotation.x = -0.08;
      loIncisor.position.set(tx * 0.88, 0.16, -1.06);
      this.jawGroup.add(loIncisor);
    }

    // Anchor point inside the wide-open mouth where eaten mice get pulled into!
    this.mouthAnchor = new THREE.Object3D();
    this.mouthAnchor.position.set(0, -0.82, -2.18);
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

    // === TIGER VARIANT ACCESSORIES (bold black stripes across body/head/tail + cheek ruff tufts) ===
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x130e0c, roughness: 0.78 });
    this.tigerAccessories = new THREE.Group();
    this.tigerAccessories.visible = false;
    this.modelGroup.add(this.tigerAccessories);

    for (const sz of [-0.6, 0.35, 1.3, 2.25, 3.15]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.19, 8, 22, Math.PI * 1.15), stripeMat);
      band.position.set(0, 1.66, sz);
      band.rotation.z = -Math.PI * 0.075;
      band.scale.set(1.16, 0.9, 1.0);
      this.tigerAccessories.add(band);
    }
    // Foreleg stripes
    for (const side of [-1, 1] as const) {
      for (const py of [-0.28, -0.78]) {
        const legBand = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 6, 14), stripeMat);
        legBand.rotation.x = Math.PI / 2;
        legBand.position.set(side * 2.02, 1.38 + py, -1.62);
        this.tigerAccessories.add(legBand);
      }
    }

    this.tigerHeadAccessories = new THREE.Group();
    this.tigerHeadAccessories.visible = false;
    this.headGroup.add(this.tigerHeadAccessories);
    // Bold tiger forehead "王" (king) stripes & fierce cheek stripes
    const kingBarV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, 0.32), stripeMat);
    kingBarV.position.set(0, 1.06, -1.96);
    kingBarV.rotation.x = -0.52;
    this.tigerHeadAccessories.add(kingBarV);
    for (const hy of [0.88, 1.16, 1.4]) {
      const kingBarH = new THREE.Mesh(new THREE.BoxGeometry(1.06 - (hy - 0.88) * 0.5, 0.14, 0.28), stripeMat);
      kingBarH.position.set(0, hy, -1.98 + (hy - 0.88) * 0.48);
      kingBarH.rotation.x = -0.5;
      this.tigerHeadAccessories.add(kingBarH);
    }
    for (const side of [-1, 1] as const) {
      // Wide muscular tiger cheek ruff
      const ruff = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.35, 10), chestMat);
      ruff.position.set(side * 2.18, -0.22, -0.55);
      ruff.rotation.z = side * -1.42;
      ruff.rotation.y = side * -0.25;
      this.tigerHeadAccessories.add(ruff);
      for (const cy of [-0.1, -0.45]) {
        const cStripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.26), stripeMat);
        cStripe.position.set(side * 1.56, cy, -1.68);
        cStripe.rotation.z = side * 0.28;
        cStripe.rotation.y = side * -0.5;
        this.tigerHeadAccessories.add(cStripe);
      }
    }

    this.tigerTailStripes = new THREE.Group();
    this.tigerTailStripes.visible = false;
    this.tailGroup.add(this.tigerTailStripes);
    for (const u of [0.22, 0.4, 0.58, 0.76, 0.92]) {
      const pt = curve.getPoint(u);
      const ring = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), stripeMat);
      ring.scale.set(1.02, 1.02, 0.65);
      ring.position.copy(pt);
      this.tigerTailStripes.add(ring);
    }

    // === BAKENEKO (化け猫) YOKAI ACCESSORIES (twin split tails, orbiting 鬼火 spirit flames, dangling お札 talisman) ===
    this.bakenekoAccessories = new THREE.Group();
    this.bakenekoAccessories.visible = false;
    this.modelGroup.add(this.bakenekoAccessories);

    // Second forked tail mirroring the main tail so it unmistakably reads as 二股尻尾!
    this.tailSecondGroup = new THREE.Group();
    this.tailSecondGroup.position.set(0.38, 1.58, 4.1);
    const curve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.55, 0.15, 1.3),
      new THREE.Vector3(1.15, 0.75, 2.55),
      new THREE.Vector3(0.65, 1.65, 3.55),
    ]);
    const tail2 = new THREE.Mesh(new THREE.TubeGeometry(curve2, 18, 0.3, 10, false), blackFurMat);
    tail2.castShadow = true;
    const tipGlowMat = new THREE.MeshBasicMaterial({ color: 0x62ffd8, transparent: true, opacity: 0.75 });
    const tipGlow2 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), tipGlowMat);
    tipGlow2.position.set(0.65, 1.72, 3.58);
    this.tailSecondGroup.add(tail2, tipGlow2);
    const tipGlow1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), tipGlowMat);
    tipGlow1.position.set(0.2, 0.78, 3.9);
    this.bakenekoAccessories.add(this.tailSecondGroup);
    this.tailGroup.add(tipGlow1);
    // Keep tipGlow1 visible only when bakenekoAccessories is visible
    tipGlow1.userData.bakenekoOnly = true;

    // 4 eerie floating Hitodama / Onibi (鬼火) spirit flames hovering beside the yokai!
    const onibiCyanMat = new THREE.MeshBasicMaterial({ color: 0x5fffe0, transparent: true, opacity: 0.85 });
    const onibiPurpleMat = new THREE.MeshBasicMaterial({ color: 0xc072ff, transparent: true, opacity: 0.82 });
    this.onibiOrbs = [];
    for (let i = 0; i < 4; i++) {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 12, 10),
        i % 2 === 0 ? onibiCyanMat : onibiPurpleMat,
      );
      const flameTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.88, 8),
        i % 2 === 0 ? onibiCyanMat : onibiPurpleMat,
      );
      flameTip.position.y = 0.56;
      orb.add(flameTip);
      this.bakenekoAccessories.add(orb);
      this.onibiOrbs.push(orb);
    }

    // Dangling worn white paper Ofuda talisman (お札) from the red rope collar
    this.ofudaTag = new THREE.Group();
    this.ofudaTag.position.set(0, 1.16, -3.32);
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd3, roughness: 0.85, side: THREE.DoubleSide });
    const ofuda = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.24, 0.06), paperMat);
    ofuda.position.y = -0.35;
    const inkMat = new THREE.MeshBasicMaterial({ color: 0xc41a2b });
    const seal1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.09), inkMat);
    seal1.position.set(0, -0.05, 0);
    const seal2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.09), inkMat);
    seal2.position.set(0, -0.45, 0);
    this.ofudaTag.add(ofuda, seal1, seal2);
    this.bakenekoAccessories.add(this.ofudaTag);

    // Subtle ghostly brow markings & mottled pale patches on bakeneko head
    this.bakenekoHeadAccessories = new THREE.Group();
    this.bakenekoHeadAccessories.visible = false;
    this.headGroup.add(this.bakenekoHeadAccessories);
    const swirlMat = new THREE.MeshBasicMaterial({ color: 0xb05cff });
    const foreMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), swirlMat);
    foreMark.position.set(0, 0.92, -2.02);
    foreMark.scale.set(1.2, 0.72, 0.45);
    this.bakenekoHeadAccessories.add(foreMark);

    // Store default cat state cleanly
    this.setVariant('cat');
  }

  /** Switches visual appearance between Black Cat, Jungle Tiger (虎), and Haunted Bakeneko (化け猫) */
  public setVariant(variant: ChaserVariant): void {
    this.variant = variant;
    const isTiger = variant === 'tiger';
    const isBake = variant === 'bakeneko';

    // Body fur & features
    if (isTiger) {
      this.mainFurMat.color.setHex(0xde6b1b);
      this.mainFurMat.roughness = 0.74;
      this.mainFurMat.metalness = 0.06;
      this.deepFurMat.color.setHex(0x1e130b);
      this.chestMat.color.setHex(0xf5e5c6);
      this.noseMat.color.setHex(0x281414);
      this.innerEarMat.color.setHex(0xf0c99e);
      this.eyeMat.color.setHex(0xffe040);
      this.eyeMat.emissive.setHex(0xff8c00);
      this.eyeMat.emissiveIntensity = 1.1;
      this.collar.visible = false;
      this.bell.visible = false;
    } else if (isBake) {
      this.mainFurMat.color.setHex(0x3a3247);
      this.mainFurMat.roughness = 0.68;
      this.mainFurMat.metalness = 0.14;
      this.deepFurMat.color.setHex(0x161120);
      this.chestMat.color.setHex(0xd4c9b8);
      this.noseMat.color.setHex(0x88203c);
      this.innerEarMat.color.setHex(0x702652);
      this.eyeMat.color.setHex(0x7affdf);
      this.eyeMat.emissive.setHex(0x26d8b8);
      this.eyeMat.emissiveIntensity = 1.65;
      this.collarMat.color.setHex(0x9e1620);
      this.collar.visible = true;
      this.bell.visible = false;
    } else {
      this.mainFurMat.color.setHex(0x15151b);
      this.mainFurMat.roughness = 0.62;
      this.mainFurMat.metalness = 0.18;
      this.deepFurMat.color.setHex(0x0a0a0e);
      this.chestMat.color.setHex(0x22222b);
      this.noseMat.color.setHex(0x2a1c22);
      this.innerEarMat.color.setHex(0x451b26);
      this.eyeMat.color.setHex(0xffe44d);
      this.eyeMat.emissive.setHex(0xffae00);
      this.eyeMat.emissiveIntensity = 1.25;
      this.collarMat.color.setHex(0x7c1018);
      this.collar.visible = true;
      this.bell.visible = true;
    }

    this.tigerAccessories.visible = isTiger;
    this.tigerHeadAccessories.visible = isTiger;
    this.tigerTailStripes.visible = isTiger;
    this.bakenekoAccessories.visible = isBake;
    this.bakenekoHeadAccessories.visible = isBake;
    this.tailGroup.children.forEach((child) => {
      if (child.userData.bakenekoOnly) child.visible = isBake;
    });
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
    this.slideVx = 0;
    this.revealProgress = 0;
    this.animTime = 0;
    this.chompTimer = 0;
    this.preOpenAmount = 0;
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
    this.slideVx = 0;
    this.revealProgress = 0;
    this.chompTimer = 0;
    this.preOpenAmount = 0;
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
    slippery = false,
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
    let skidRoll = 0;
    let skidYaw = 0;
    if (slippery) {
      // Slippery icy drift: cat lunges sideways with momentum, fishtails & banks!
      const dx = targetCatX - this.x;
      this.slideVx += dx * 8.2 * dt;
      this.slideVx = THREE.MathUtils.damp(this.slideVx, 0, 1.55, dt);
      this.slideVx = THREE.MathUtils.clamp(this.slideVx, -16.5, 16.5);
      this.x += this.slideVx * dt;
      if (trackCenterX !== undefined) {
        const maxOff = 5.4;
        if (this.x < trackCenterX - maxOff) {
          this.x = trackCenterX - maxOff;
          if (this.slideVx < 0) this.slideVx *= -0.35;
        } else if (this.x > trackCenterX + maxOff) {
          this.x = trackCenterX + maxOff;
          if (this.slideVx > 0) this.slideVx *= -0.35;
        }
      }
      skidRoll = THREE.MathUtils.clamp(-this.slideVx * 0.032, -0.34, 0.34);
      skidYaw = THREE.MathUtils.clamp(this.slideVx * 0.042, -0.44, 0.44);
    } else {
      this.slideVx = 0;
      this.x = THREE.MathUtils.damp(this.x, targetCatX, 4.6, dt);
    }

    // Low stalking predatory gait (facing +Z toward the camera!)
    const s = Math.sin(this.animTime);
    const prowlBob = slippery ? Math.abs(s) * 0.14 : Math.abs(s) * 0.24;
    this.root.position.set(this.x, prowlBob, this.z);
    this.root.rotation.set(0, Math.PI + skidYaw, s * 0.032 + skidRoll);

    if (this.modelGroup.visible) {
      this.pawL.rotation.x = s * 0.78;
      this.pawR.rotation.x = -s * 0.78;

      const danger = THREE.MathUtils.clamp(
        1 - (this.distanceBehind - CAT_CONFIG.catchDistance) / CAT_CONFIG.dangerRange,
        0,
        1,
      );

      // Default low stalking head & jaw posture — NEGATIVE jawRotX swings lower jaw DOWN open!
      let headY = 1.88 + Math.abs(s) * 0.08;
      let headZ = -2.58;
      let headRotX = 0.08;
      const basePant = -0.18 - Math.abs(Math.sin(this.animTime * 1.3)) * (0.24 + danger * 0.36);
      // When lunging close behind ANY mouse at full speed, throw jaws WIDE open to bare fangs!
      let jawRotX = THREE.MathUtils.lerp(basePant, -1.06, this.preOpenAmount);
      headRotX = THREE.MathUtils.lerp(headRotX, 0.24, this.preOpenAmount);
      headZ = THREE.MathUtils.lerp(headZ, -3.05, this.preOpenAmount);

      // Dramatic full-speed Chomp / Swallow animation when devouring a mouse!
      if (this.chompTimer > 0) {
        const u = 1 - this.chompTimer / this.chompDuration; // 0 -> 1
        if (u < 0.42) {
          // Hold gaping wide-open mouth forward with gleaming fangs visible!
          const k = u / 0.42;
          jawRotX = THREE.MathUtils.lerp(-0.92, -1.24, Math.sin(k * Math.PI * 0.5));
          headZ = THREE.MathUtils.lerp(-2.95, -3.38, k);
          headY = THREE.MathUtils.lerp(1.88, 1.56, k);
          headRotX = THREE.MathUtils.lerp(0.18, 0.32, k);
        } else if (u < 0.68) {
          // Violent snap shut onto the mouse!
          const k = (u - 0.42) / 0.26;
          jawRotX = THREE.MathUtils.lerp(-1.24, -0.02, k);
          headZ = THREE.MathUtils.lerp(-3.38, -2.72, k);
          headY = THREE.MathUtils.lerp(1.56, 2.02, k);
          headRotX = THREE.MathUtils.lerp(0.32, 0.04, k);
        } else {
          // Quick running gulp nod back into stalking prowl
          const k = (u - 0.68) / 0.32;
          jawRotX = THREE.MathUtils.lerp(-0.02, -0.22, k) - Math.sin(k * Math.PI) * 0.32;
          headZ = THREE.MathUtils.lerp(-2.72, -2.58, k);
          headY = THREE.MathUtils.lerp(2.02, 1.88, k);
          headRotX = THREE.MathUtils.lerp(0.04, 0.08, k);
        }
      }

      this.headGroup.position.set(0, headY, headZ);
      this.headGroup.rotation.set(headRotX, 0, -s * 0.045);
      this.jawGroup.rotation.x = jawRotX;
      this.tailGroup.rotation.y = Math.sin(this.animTime * 0.7) * 0.42;
      this.tailGroup.rotation.z = Math.sin(this.animTime * 0.5) * 0.18;
      this.bell.rotation.z = Math.sin(this.animTime * 1.4) * 0.42;

      if (this.variant === 'bakeneko') {
        this.tailSecondGroup.rotation.y = -Math.sin(this.animTime * 0.78 + 0.9) * 0.46;
        this.tailSecondGroup.rotation.z = Math.cos(this.animTime * 0.52) * 0.2;
        this.ofudaTag.rotation.z = Math.sin(this.animTime * 1.35) * 0.36;
        this.ofudaTag.rotation.x = Math.abs(Math.sin(this.animTime * 0.8)) * 0.22;
        for (let i = 0; i < this.onibiOrbs.length; i++) {
          const orb = this.onibiOrbs[i];
          const ang = this.animTime * 0.28 + (i * Math.PI) / 2;
          const r = 3.6 + Math.sin(this.animTime * 0.6 + i) * 0.45;
          orb.position.set(
            Math.cos(ang) * r,
            2.6 + Math.sin(this.animTime * 0.95 + i * 1.6) * 0.85,
            -0.6 + Math.sin(ang) * 2.2,
          );
          orb.scale.setScalar(0.88 + Math.sin(this.animTime * 2.1 + i) * 0.16);
        }
      }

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
