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
        copy = shell(src).copy(src, false);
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
 * An empty node of `src`'s class to copy it into. three.js's `clone` makes it with no arguments, and a mesh, line or points made so builds a
 * geometry and a material of its own (a sprite a material) that the copy then drops for the source's: two thrown away for every mesh, which the smoke test counts as
 * built in play (#1827). Those are made with the source's own instead. Every such class a body holds today takes (geometry, material); a skinned or instanced mesh takes other arguments, so is cloned as three.js does.
 */
function shell(src) {
  if ((src.isMesh || src.isLine || src.isPoints) && !src.isSkinnedMesh && !src.isInstancedMesh && !src.isBatchedMesh) return new src.constructor(src.geometry, src.material);
  if (src.isSprite) return new src.constructor(src.material);
  return new src.constructor();
}

/**
 * `value` copied for the new node: every node of the source it reaches swapped for its copy, and every plain object, array and maths value
 * (a vector, a quaternion, a colour) its own, so state one body writes into its userData (merged away, hidden far off, a door's edge) is never
 * another's. Materials, textures and geometries are shared, as the meshes share them. Any other object is shared unless it reaches a node.
 */
function remap(value, map, seen, depth = 0) {
  if (value === null || typeof value !== 'object') return value;
  if (value.isObject3D) return map.get(value) ?? value;
  if (value.isMaterial || value.isTexture || value.isBufferGeometry || ArrayBuffer.isView(value) || depth > 4) return value;
  if (MATHS.some((k) => value[k])) return value.clone();
  if (seen.has(value)) return seen.get(value);
  const proto = Object.getPrototypeOf(value);
  const own = Array.isArray(value) || proto === Object.prototype || proto === null; // always copied
  let out = own ? (Array.isArray(value) ? [] : Object.create(proto)) : value;
  seen.set(value, out);
  const set = (k, v) => {
    if (out === value) {
      if (v === value[k]) return;
      out = Object.assign(Object.create(proto), value);
      seen.set(value, out);
    }
    out[k] = v;
  };
  if (Array.isArray(value)) value.forEach((v, i) => set(i, remap(v, map, seen, depth + 1)));
  else for (const k of Object.keys(value)) set(k, remap(value[k], map, seen, depth + 1));
  return out;
}

const MATHS = ['isVector2', 'isVector3', 'isVector4', 'isQuaternion', 'isEuler', 'isMatrix3', 'isMatrix4', 'isColor', 'isBox3', 'isSphere'];
