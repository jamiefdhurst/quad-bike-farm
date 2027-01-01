// The oaks and bushes the world's builders place (the boundary tree line, the hedgerow oaks, the lanes', the hill's and the river's, the wood's, the
// bushes beside the hedges; none in the farm's own since #1124), gathered and scattered once when they are all placed (#837). Each builder used to scatter its own, so a 60 m tile
// with oaks from two of them was two batches, and only the wood's oaks had a far version: the rest were the full oak (6,300 triangles then) and the full
// bush at any distance, a third of what the hedges cost in view. Now a tile is one batch a model, and each tile swaps for its far version (the far
// oak: fieldOaks.ts; the far bush: treeFar.ts) beyond `treeFullDistance`, by the hedges' tile swap. docs/decisions/performance.md, "Oaks and bushes far away (#837)".

import * as THREE from 'three';
import { instanceModel, modelScene, type LoadedModels } from './assets.ts';
import { HedgeSwap } from './hedgeFar.ts';
import { farBush } from './treeFar.ts';
import { dealOaks, fieldOaks, type OakSeason } from './fieldOaks.ts';

/** A far version of a model, made from it (`farBush`). */
type FarOf = (model: THREE.Object3D) => THREE.Object3D;

/** One model's copies with one shadow setting. */
interface ScatterSet { model: THREE.Object3D; castShadow: boolean; far: FarOf; matrices: THREE.Matrix4[] }

export class Scatter {
  declare sets: ScatterSet[];
  declare farModels: Map<THREE.Object3D, THREE.Object3D>;

  declare season: OakSeason;

  constructor(season: OakSeason = 'green') {
    this.season = season; // the oaks' leaves
    this.sets = []; // { model, castShadow, far, matrices }, one for each model and shadow setting
    this.farModels = new Map(); // a far version made once a model
  }

  /**
   * Adds `matrices` (placed copies of `model`, a GLTF scene) to be scattered with every other builder's of the same model. `far(model)` makes its far
   * version (`farBush`); `castShadow` as for `instanceModel`.
   */
  add(model: THREE.Object3D, matrices: THREE.Matrix4[], { far, castShadow = true }: { far: FarOf, castShadow?: boolean }): void {
    if (!matrices.length) return;
    let set = this.sets.find((s) => s.model === model && s.castShadow === castShadow);
    if (!set) this.sets.push((set = { model, castShadow, far, matrices: [] }));
    set.matrices.push(...matrices);
  }

  /** The farm's oaks: `lists` is the two a builder chooses between, each dealt into shapes by where a tree stands (`dealOaks`). */
  oaks(lists: THREE.Matrix4[][]): void {
    const shapes = fieldOaks(this.season);
    dealOaks(lists).forEach((matrices, i) => {
      const oak = shapes[i];
      if (oak) this.add(oak.near, matrices, { far: () => oak.far });
    });
  }

  /** The farm's bush, placed at `matrices`; one under trees or along a hedge casts no shadow, a thorn standing on its own does. */
  bushes(models: LoadedModels, matrices: THREE.Matrix4[], { castShadow = false }: { castShadow?: boolean } = {}): void {
    this.add(modelScene(models, 'bush'), matrices, { far: farBush, castShadow });
  }

  /** Puts them all in `scene`, near and far in the same tiles, and returns the swap between them for `FarDetail.treeSwaps` (null if nothing was added). */
  build(scene: THREE.Object3D): HedgeSwap | null {
    if (!this.sets.length) return null;
    const near = new THREE.Group();
    near.name = 'trees';
    const far = new THREE.Group();
    far.name = 'treesFar';
    for (const s of this.sets) {
      let farModel = this.farModels.get(s.model);
      if (!farModel) this.farModels.set(s.model, (farModel = s.far(s.model)));
      near.add(...instanceModel(s.model, s.matrices, { castShadow: s.castShadow }).children);
      far.add(...instanceModel(farModel, s.matrices, { castShadow: s.castShadow }).children);
    }
    scene.add(near, far);
    return new HedgeSwap(near, far);
  }
}
