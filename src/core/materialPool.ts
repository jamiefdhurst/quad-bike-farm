// Copies of a material wanted in play, without making one there (#1806): spares of each kind made at load by their host, each made a copy of
// the material it stands in for (`Material.copy`, which is all `clone` does after making a new one) and given back when it is done with. The
// job by hand's glow and see-through bodywork (workshop/handJobHost.ts) take one for each mesh they change, a few dozen a job, and the open
// toolbox's parts' glow (workshop/yardGlow.ts) one for each material its meshes share, with no job on.

import type { Material } from 'three';

/** A kind of material the pool keeps spares of: a constructor that makes a blank one. */
export type MaterialKind = new () => Material;

export class MaterialPool {
  kinds: Map<MaterialKind, number>;
  spare: Map<unknown, Material[]>; // by constructor
  missed: number;

  /** `kinds`: [constructor, how many spares], e.g. [[THREE.MeshStandardMaterial, 48]]. */
  constructor(kinds: Iterable<readonly [MaterialKind, number]>) {
    this.kinds = new Map(kinds);
    this.spare = new Map([...this.kinds.keys()].map((K) => [K, []]));
    this.missed = 0; // copies that had to be made new, as there was no spare of their kind: each was a material built in play
  }

  /** Makes up the spares to their number: at load, by the host that owns the pool, so none is made in play. */
  top(): void {
    for (const [K, n] of this.kinds) {
      const list = this.spare.get(K) ?? [];
      while (list.length < n) list.push(new K());
    }
  }

  /** A copy of `source`: a spare made into it, or a clone if there is no spare of its kind. */
  take<M extends Material>(source: M): M {
    const m = this.spare.get(source.constructor)?.pop();
    if (!isKind(m, source)) {
      this.missed++;
      return source.clone();
    }
    m.copy(source);
    m.needsUpdate = true; // a spare that drew as something else before works its program out again
    return m;
  }

  /** How many spares of `m`'s kind are left to copy it into: none for a kind the pool doesn't keep, whose copy would be made new. */
  left(m: Material): number {
    return this.spare.get(m.constructor)?.length ?? 0;
  }

  /** Whether the pool keeps spares of `m`'s kind at all. */
  keeps(m: Material): boolean {
    return this.spare.has(m.constructor);
  }

  /** Gives a copy back; one of a kind the pool doesn't keep is freed. */
  give(m: Material): void {
    const list = this.spare.get(m.constructor);
    if (list) list.push(m);
    else m.dispose();
  }
}

/** Whether a spare is of the same kind as the material it is to copy: the pool keeps spares by their constructor, so it always is. */
function isKind<M extends Material>(m: Material | undefined, source: M): m is M {
  return m !== undefined && m.constructor === source.constructor;
}
