import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LEAF_EASE } from './leafCutOut.ts';
import { tiledInstances, MODEL_TILE } from './tiledInstances.ts';

// Every external model. Sources and licences are listed in ASSETS.md.
export const MODEL_FILES = {
  fence: 'models/fence.glb',
  hedge: 'models/hedge.glb',
  bush: 'models/bush.glb',
  companion: 'models/companion.glb',
};

/**
 * Leaf materials come in as alpha-blended (the hedge and bush models are exported that way), which draws them without writing depth
 * and, instanced, unsorted: a block of hedge or a bush behind another shows through it. Their texture is cut-out leaves (alpha is all but
 * 0 or 1), so draw them as a cut-out instead, writing depth. A cut-out thins out in the distance, where the smaller mipmaps average the
 * leaves' alpha down below the cut, so the alpha is scaled back up (`LEAF_EASE`), or a tree on the horizon is bare branches. `soft` has
 * alpha-to-coverage soften the edges under the antialiasing, for netting you look through. Never for leaves: every half-covered edge lets
 * through the same share of what is behind it however many leaves are in the way, and far hedges were flecked with pale ground and sky (#765).
 */
export function cutOutLeaves(material: (THREE.Material & { map?: THREE.Texture | null }) | null | undefined, { soft = true }: { soft?: boolean } = {}): boolean {
  if (!material?.transparent || !material.map) return false;
  material.transparent = false;
  material.depthWrite = true;
  material.alphaTest = 0.5;
  material.alphaToCoverage = soft;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = LEAF_EASE + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.a *= leafEase(vMapUv, vec2(textureSize(map, 0)));
      #endif`,
    );
  };
  material.customProgramCacheKey = () => 'cutOutLeaves';
  material.needsUpdate = true;
  return true;
}

export async function loadModels(onProgress: (done: number, total: number) => void = () => {}): Promise<Record<string, GLTF>> {
  const loader = new GLTFLoader();
  const base = import.meta.env?.BASE_URL ?? '/';
  const entries = Object.entries(MODEL_FILES);
  let done = 0;
  const results = await Promise.all(
    entries.map(async ([name, file]): Promise<[string, GLTF]> => {
      const gltf = await loader.loadAsync(base + file);
      gltf.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) for (const m of meshMaterials(o)) cutOutLeaves(m, { soft: false });
      });
      onProgress(++done, entries.length);
      return [name, gltf];
    }),
  );
  return Object.fromEntries(results);
}

/** Enables shadows on every mesh under `root`. */
export function enableShadows(root: THREE.Object3D, cast = true, receive = true): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}

/**
 * Turns a static model into instanced meshes, one per sub-mesh and tile of ground (tiledInstances.ts), placed by the given matrices. Far
 * cheaper than cloning for hedges and trees, and the tiles out of view are left out.
 */
export function instanceModel(
  modelRoot: THREE.Object3D, matrices: THREE.Matrix4[], { castShadow = true, receiveShadow = true, tileSize = MODEL_TILE }: { castShadow?: boolean, receiveShadow?: boolean, tileSize?: number } = {},
): THREE.Group {
  const group = new THREE.Group();
  modelRoot.updateMatrixWorld(true);
  modelRoot.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const placed = matrices.map((m) => new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld));
    const tiles = tiledInstances(o.geometry, o.material, placed, { tileSize, castShadow, receiveShadow });
    // `add()` with no arguments logs an error, which a model with nothing to place (a hedge-less layout) would trigger.
    if (tiles.children.length) group.add(...tiles.children);
  });
  return group;
}

/** Model-space bounding box. */
export function modelBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

/** A mesh's materials as a list, one or many. */
export function meshMaterials(mesh: THREE.Mesh): THREE.Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** A material with a texture and a colour: the leaves' (standard, or basic in the tests), which the seasons tint. */
export function hasMapAndColour(m: THREE.Material): m is THREE.Material & { map: THREE.Texture | null, color: THREE.Color } {
  return 'map' in m && 'color' in m && m.color instanceof THREE.Color;
}

/** The GLTF models the world is built from, by name; each has its `scene`. */
export type LoadedModels = Partial<Record<string, { scene: THREE.Object3D }>>;

/** The scene of the model called `name`; a model that didn't load throws, as reading its scene did. */
export function modelScene(models: LoadedModels, name: string): THREE.Object3D {
  const model = models[name];
  if (!model) throw new TypeError(`no model called ${name} was loaded`);
  return model.scene;
}
