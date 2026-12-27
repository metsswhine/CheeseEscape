import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { CheeseAttachConfig } from './types';

/**
 * Builds a single standalone cheese mesh (Cheese_v1.glb when loaded,
 * or a richly sculpted Swiss cheese wedge stand-in when absent).
 */
export function createStandaloneCheeseObject(
  cheeseGLTF: GLTF | null,
  cheeseSkinTex: THREE.CanvasTexture,
  targetSize = 0.85,
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = 'cheese_item_instance';

  if (cheeseGLTF) {
    const clone = cheeseGLTF.scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetSize / maxDim;
    clone.scale.setScalar(scale);
    clone.position.set(
      -center.x * scale,
      -box.min.y * scale,
      -center.z * scale,
    );
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    wrapper.add(clone);
    return wrapper;
  }

  // Procedural Swiss Cheese Wedge stand-in (only when Cheese_v1.glb is missing)
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.34);
  shape.lineTo(0.55, 0);
  shape.quadraticCurveTo(0.45, 0.36, -0.55, 0.34);
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  extrudeGeo.center();
  extrudeGeo.rotateX(Math.PI / 2);

  const cheeseMat = new THREE.MeshStandardMaterial({
    color: 0xffcf33,
    map: cheeseSkinTex,
    roughness: 0.46,
    metalness: 0.02,
    emissive: 0x3d2400,
    emissiveIntensity: 0.12,
  });

  const wedge = new THREE.Mesh(extrudeGeo, cheeseMat);
  wedge.castShadow = true;
  wedge.receiveShadow = true;
  wedge.position.y = 0.28;
  wedge.scale.setScalar(targetSize);
  wrapper.add(wedge);

  // Subtle recessed sculpted holes on side
  const holeMat = new THREE.MeshStandardMaterial({
    color: 0xc97b00,
    roughness: 0.65,
  });
  const holeOffsets: [number, number, number, number][] = [
    [-0.18, 0.26, 0.24, 0.08],
    [0.14, 0.32, 0.22, 0.06],
    [-0.08, 0.22, -0.22, 0.075],
    [0.2, 0.39, -0.02, 0.055],
  ];
  for (const [hx, hy, hz, hr] of holeOffsets) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(hr * targetSize, 10, 8), holeMat);
    h.position.set(hx * targetSize, hy * targetSize, hz * targetSize);
    wrapper.add(h);
  }

  return wrapper;
}

/**
 * Manages the Giant Goal Cheese Monument at the end of the outbound run
 * AND the independent carried cheeses attached only after pickup.
 */
export class CheeseSystem {
  private cheeseGLTF: GLTF | null;
  private courseCheeseTemplate: THREE.Group | null = null;
  private cheeseSkinTex: THREE.CanvasTexture;
  private attached = new Map<string, THREE.Group>();
  public readonly goalMonument: THREE.Group;
  private monumentCheese: THREE.Group;
  private monumentGlowRing: THREE.Mesh;

  constructor(cheeseGLTF: GLTF | null, cheeseSkinTex: THREE.CanvasTexture) {
    this.cheeseGLTF = cheeseGLTF;
    this.cheeseSkinTex = cheeseSkinTex;

    this.goalMonument = new THREE.Group();
    this.goalMonument.name = 'giant_goal_cheese';

    // Marble & brass pedestal
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0xf4ede0,
      roughness: 0.35,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xdba53a,
      roughness: 0.24,
      metalness: 0.85,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.8, 32), pedestalMat);
    base.position.y = 0.4;
    base.receiveShadow = true;
    this.goalMonument.add(base);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.14, 12, 48), brassMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.82;
    this.goalMonument.add(trim);

    this.monumentCheese = createStandaloneCheeseObject(cheeseGLTF, cheeseSkinTex, 4.4);
    this.monumentCheese.position.y = 1.45;
    this.goalMonument.add(this.monumentCheese);

    // Warm golden floor halo
    const ringGeo = new THREE.RingGeometry(4.9, 5.55, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd24d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    this.monumentGlowRing = new THREE.Mesh(ringGeo, ringMat);
    this.monumentGlowRing.position.y = 0.06;
    this.goalMonument.add(this.monumentGlowRing);
  }

  public setCourseCheeseTemplate(template: THREE.Group | undefined): void {
    this.courseCheeseTemplate = template ?? null;
  }

  public swapCheeseGLTF(nextGLTF: GLTF | null): void {
    this.cheeseGLTF = nextGLTF;
    // Rebuild monument cheese
    this.goalMonument.remove(this.monumentCheese);
    this.monumentCheese = createStandaloneCheeseObject(this.cheeseGLTF, this.cheeseSkinTex, 4.4);
    this.monumentCheese.position.y = 1.45;
    this.goalMonument.add(this.monumentCheese);
  }

  public attachCheeseToMouse(
    mouseId: string,
    anchor: THREE.Group,
    config: CheeseAttachConfig,
  ): void {
    if (this.attached.has(mouseId)) return;
    let cheese: THREE.Group;
    if (this.cheeseGLTF) {
      cheese = createStandaloneCheeseObject(this.cheeseGLTF, this.cheeseSkinTex, 1.0);
    } else if (this.courseCheeseTemplate) {
      // Reuse the Blender Grand Golden Cheese mesh from MouseKitchenCourse_v2.glb
      // normalized to 1.0 width while Cheese_v1.glb is empty/pending re-export!
      const clone = this.courseCheeseTemplate.clone(true);
      clone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(clone);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const s = 1.05 / maxDim;
      clone.scale.setScalar(s);
      cheese = new THREE.Group();
      cheese.add(clone);
    } else {
      cheese = createStandaloneCheeseObject(null, this.cheeseSkinTex, 1.0);
    }
    cheese.scale.setScalar(config.scale);
    anchor.add(cheese);
    this.attached.set(mouseId, cheese);
  }

  public applyConfig(config: CheeseAttachConfig): void {
    this.attached.forEach((cheese) => {
      cheese.scale.setScalar(config.scale);
    });
  }

  public detachCheeseFromMouse(mouseId: string): void {
    const cheese = this.attached.get(mouseId);
    if (!cheese) return;
    if (cheese.parent) cheese.parent.remove(cheese);
    this.attached.delete(mouseId);
  }

  public clearAllCarried(): void {
    this.attached.forEach((cheese) => {
      if (cheese.parent) cheese.parent.remove(cheese);
    });
    this.attached.clear();
  }

  public update(elapsed: number): void {
    this.monumentCheese.rotation.y = elapsed * 0.65;
    this.monumentCheese.position.y = 1.55 + Math.sin(elapsed * 2.2) * 0.3;
    const pulse = 1 + Math.sin(elapsed * 3.1) * 0.06;
    this.monumentGlowRing.scale.setScalar(pulse);
  }
}
