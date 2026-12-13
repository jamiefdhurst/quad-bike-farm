// Copies of a material wanted in play, without making one there (#1806): spares of each kind made at load by their host, each made a copy of
// the material it stands in for (`Material.copy`, which is all `clone` does after making a new one) and given back when it is done with. The
// job by hand's glow and see-through bodywork (workshop/handJobHost.js) take one for each mesh they change, a few dozen a job.

export class MaterialPool {
  /** `kinds`: [constructor, how many spares], e.g. [[THREE.MeshStandardMaterial, 48]]. */
  constructor(kinds) {
    this.kinds = new Map(kinds);
    this.spare = new Map([...this.kinds.keys()].map((K) => [K, []]));
    this.missed = 0; // copies that had to be made new, as there was no spare of their kind: each was a material built in play
  }

  /** Makes up the spares to their number: at load, by the host that owns the pool, so none is made in play. */
  top() {
    for (const [K, n] of this.kinds) {
      const list = this.spare.get(K);
      while (list.length < n) list.push(new K());
    }
  }

  /** A copy of `source`: a spare made into it, or a clone if there is no spare of its kind. */
  take(source) {
    const m = this.spare.get(source.constructor)?.pop();
    if (!m) {
      this.missed++;
      return source.clone();
    }
    m.copy(source);
    m.needsUpdate = true; // a spare that drew as something else before works its program out again
    return m;
  }

  /** Gives a copy back; one of a kind the pool doesn't keep is freed. */
  give(m) {
    const list = this.spare.get(m.constructor);
    if (list) list.push(m);
    else m.dispose();
  }
}
