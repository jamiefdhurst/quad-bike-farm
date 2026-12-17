// A copy of a built model made a few nodes at a time (#1783), so a second body of the lane's traffic costs a few milliseconds a frame rather than
// a whole build in one. The copy shares the source's geometries and materials, as three.js's own clone does, so it needs no shaders of its own
// and adds no memory on the graphics card. Unlike three.js's clone it never sends userData through JSON (which turned a texture into a data
// URL and a material into its description) but copies it by hand, pointing every node it names at the copy's own.

import * as THREE from 'three';
import { isObjectLike } from '../core/saveData.ts';

/** A flag three.js sets on its own classes (`isMesh`, `isVector3`), read off anything. */
const flag = (o: object, k: string): boolean => !!Reflect.get(o, k);

/**
 * `new SliceClone(source)`, then `step(deadline, now)` each frame until it returns true; `copy` is the finished root and `of(node)` the copy of
 * any node of the source. The source must not change until it is done (the traffic's sources are never put in the scene).
 */
export class SliceClone {
  declare source: THREE.Object3D;
  declare nodes: THREE.Object3D[];
  declare map: Map<THREE.Object3D, THREE.Object3D>;
  declare at: number;
  declare fixed: number;
  declare copy: THREE.Object3D | null;

  constructor(source: THREE.Object3D) {
    this.source = source;
    this.nodes = [];
    source.traverse((o: THREE.Object3D) => this.nodes.push(o)); // parents before children, children in order
    this.map = new Map();
    this.at = 0;
    this.fixed = 0;
    this.copy = null;
  }

  get done(): boolean {
    return this.fixed >= this.nodes.length;
  }

  /** The copy of `node` (a node of the source), once it has been made. */
  of(node: THREE.Object3D): THREE.Object3D | null {
    return this.map.get(node) ?? null;
  }

  /** Copies nodes until `now()` reaches `deadline` (ms) or it is finished; at least one node a call. Returns whether it is finished. */
  step(deadline: number, now: () => number = () => performance.now()): boolean {
    while (this.at < this.nodes.length) {
      const src = this.nodes[this.at++];
      const keep = src.userData;
      src.userData = NONE; // three.js's copy sends userData through JSON: left out here and copied below
      let copy: THREE.Object3D;
      try {
        copy = shell(src).copy(src, false);
      } finally {
        src.userData = keep;
      }
      this.map.set(src, copy);
      if (src === this.source) this.copy = copy;
      else this.copyOf(src.parent).add(copy);
      if (now() >= deadline) return false;
    }
    while (this.fixed < this.nodes.length) {
      const src = this.nodes[this.fixed++];
      this.copyOf(src).userData = remapData(src.userData, this.map);
      if (now() >= deadline) return this.done;
    }
    return true;
  }

  /** The whole copy now (where a body is wanted this frame and none is ready). */
  finish(): THREE.Object3D | null {
    while (!this.step(Infinity));
    return this.copy;
  }

  /** The copy of a node already copied: a parent is copied before its children, so one missing is a TypeError, as reading it was. */
  private copyOf(node: THREE.Object3D | null): THREE.Object3D {
    const copy = node ? this.map.get(node) : undefined;
    if (!copy) throw new TypeError('a node was copied before its parent'); // reading `add` of undefined threw
    return copy;
  }
}

const NONE = Object.freeze({});

/**
 * An empty node of `src`'s class to copy it into. three.js's `clone` makes it with no arguments, and a mesh, line or points made so builds a
 * geometry and a material of its own (a sprite a material) that the copy then drops for the source's: two thrown away for every mesh, which the smoke test counts as
 * built in play (#1827). Those are made with the source's own instead. Every such class a body holds today takes (geometry, material); a skinned or instanced mesh takes other arguments, so is cloned as three.js does.
 */
function shell(src: THREE.Object3D): THREE.Object3D {
  const is = (k: string): boolean => flag(src, k);
  const args = (is('isMesh') || is('isLine') || is('isPoints')) && !is('isSkinnedMesh') && !is('isInstancedMesh') && !is('isBatchedMesh')
    ? [Reflect.get(src, 'geometry'), Reflect.get(src, 'material')]
    : is('isSprite') ? [Reflect.get(src, 'material')] : [];
  const made: unknown = Reflect.construct(src.constructor, args);
  if (!(made instanceof THREE.Object3D)) throw new TypeError('a node made a copy of its class that is not a node');
  return made;
}

/**
 * `value` copied for the new node: every node of the source it reaches swapped for its copy, and every plain object, array and maths value
 * (a vector, a quaternion, a colour) its own, so state one body writes into its userData (merged away, hidden far off, a door's edge) is never
 * another's. Materials, textures and geometries are shared, as the meshes share them. Any other object is shared unless it reaches a node.
 */
function remapData(data: Record<string, unknown>, map: ReadonlyMap<object, THREE.Object3D>): Record<string, unknown> {
  const out = remap(data, map, new Map());
  if (!isObjectLike(out)) throw new TypeError('userData copied as something other than an object'); // an object is always copied as one
  return out;
}

function remap(value: unknown, map: ReadonlyMap<object, THREE.Object3D>, seen: Map<object, object>, depth = 0): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (flag(value, 'isObject3D')) return map.get(value) ?? value;
  if (flag(value, 'isMaterial') || flag(value, 'isTexture') || flag(value, 'isBufferGeometry') || ArrayBuffer.isView(value) || depth > 4) return value;
  if (MATHS.some((k) => flag(value, k))) return Reflect.apply(Reflect.get(value, 'clone'), value, []);
  const was = seen.get(value);
  if (was !== undefined) return was;
  const proto: object | null = Object.getPrototypeOf(value);
  const own = Array.isArray(value) || proto === Object.prototype || proto === null; // always copied
  let out: object = own ? (Array.isArray(value) ? [] : Object.create(proto)) : value;
  seen.set(value, out);
  const set = (k: string | number, v: unknown): void => {
    if (out === value) {
      if (v === Reflect.get(value, k)) return;
      out = Object.assign(Object.create(proto), value);
      seen.set(value, out);
    }
    Reflect.set(out, k, v);
  };
  if (Array.isArray(value)) value.forEach((v: unknown, i: number) => set(i, remap(v, map, seen, depth + 1)));
  else for (const k of Object.keys(value)) set(k, remap(Reflect.get(value, k), map, seen, depth + 1));
  return out;
}

const MATHS = ['isVector2', 'isVector3', 'isVector4', 'isQuaternion', 'isEuler', 'isMatrix3', 'isMatrix4', 'isColor', 'isBox3', 'isSphere'];
