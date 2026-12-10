// A copy of a built model made a few nodes at a time (#1783), so a second body of the lane's traffic costs a few milliseconds a frame rather than
// a whole build in one. The copy shares the source's geometries and materials, as three.js's own clone does, so it needs no shaders of its own
// and adds no memory on the graphics card. Unlike three.js's clone it never sends userData through JSON (which turned a texture into a data
// URL and a material into its description) but copies it by hand, pointing every node it names at the copy's own.

/**
 * `new SliceClone(source)`, then `step(deadline, now)` each frame until it returns true; `copy` is the finished root and `of(node)` the copy of
 * any node of the source. The source must not change until it is done (the traffic's sources are never put in the scene).
 */
export class SliceClone {
  constructor(source) {
    this.source = source;
    this.nodes = [];
    source.traverse((o) => this.nodes.push(o)); // parents before children, children in order
    this.map = new Map();
    this.at = 0;
    this.fixed = 0;
    this.copy = null;
  }

  get done() {
    return this.fixed >= this.nodes.length;
  }

  /** The copy of `node` (a node of the source), once it has been made. */
  of(node) {
    return this.map.get(node) ?? null;
  }

  /** Copies nodes until `now()` reaches `deadline` (ms) or it is finished; at least one node a call. Returns whether it is finished. */
  step(deadline, now = () => performance.now()) {
    while (this.at < this.nodes.length) {
      const src = this.nodes[this.at++];
      const keep = src.userData;
      src.userData = NONE; // three.js's copy sends userData through JSON: left out here and copied below
      let copy;
      try {
        copy = src.clone(false);
      } finally {
        src.userData = keep;
      }
      this.map.set(src, copy);
      if (src === this.source) this.copy = copy;
      else this.map.get(src.parent).add(copy);
      if (now() >= deadline) return false;
    }
    while (this.fixed < this.nodes.length) {
      const src = this.nodes[this.fixed++];
      this.map.get(src).userData = remap(src.userData, this.map, new Map());
      if (now() >= deadline) return this.done;
    }
    return true;
  }

  /** The whole copy now (where a body is wanted this frame and none is ready). */
  finish() {
    while (!this.step(Infinity));
    return this.copy;
  }
}

const NONE = Object.freeze({});

/**
 * `value` with every node of the source it reaches swapped for its copy. Anything that reaches none (a material, a texture, a number) is the
 * same value, shared; a plain object, an array or another object that does reach one is copied, so the source's is never changed.
 */
function remap(value, map, seen, depth = 0) {
  if (value === null || typeof value !== 'object') return value;
  if (value.isObject3D) return map.get(value) ?? value;
  if (value.isMaterial || value.isTexture || value.isBufferGeometry || ArrayBuffer.isView(value) || depth > 4) return value;
  if (seen.has(value)) return seen.get(value);
  seen.set(value, value);
  let out = value;
  const set = (k, v) => {
    if (v === value[k]) return;
    if (out === value) {
      out = Array.isArray(value) ? [...value] : Object.assign(Object.create(Object.getPrototypeOf(value)), value);
      seen.set(value, out);
    }
    out[k] = v;
  };
  if (Array.isArray(value)) value.forEach((v, i) => set(i, remap(v, map, seen, depth + 1)));
  else for (const k of Object.keys(value)) set(k, remap(value[k], map, seen, depth + 1));
  return out;
}
