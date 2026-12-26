// The farm's vehicles are about 6,900 objects, and three.js composed every one's matrix and walked it twice (for the picture and for the shadows) each frame,
// wherever they stood: about 7 ms of the village's frame as the laptop, with nearly all of them 400 m off (#2289). One rule decides here, for all of them
// and at any distance: each frame every part is compared with how it was when its matrix was last worked out (its place, turn, size, what hangs on it), which
// costs a small part of working it out, and only what has changed is worked out again, with all that hangs on it, before that frame is drawn. So nothing
// has to say it is about to move a part. The same look tells which parts would be drawn at all, and only those are left in the scene's tree while the
// renderer walks it: the originals of its merged meshes (staticMerge.ts), the specks and the empty groups are out of the walk, and back as it returns.
// docs/decisions/performance.md, "Vehicles that stand still cost next to nothing (#2289)".

import * as THREE from 'three';

const NEAR_SLACK = 1e-6; // how far a part may be from where it was last worked out on a vehicle near you: none, but for rounding
const FAR_SLACK = 1e-3; // m, and beyond the detail distance: a parked body the physics keeps awake shifts by up to a few parts in 1000 a second (#816)
const FAR_TURN = 2e-4; // the same for a turn, in a quaternion's numbers: 1 mm at 2.5 m from the middle
const POSE = 10; // numbers kept of a part: its place, its turn and its size
const NONE: THREE.Object3D[] = [];
const plainUpdate = THREE.Object3D.prototype.updateMatrixWorld;

/**
 * Whether `o` looks after its own matrices, so it is worked out every frame as it always was, with all under it: a girl riding (`userData.rider`), a skin, a camera,
 * anything whose matrix is set by hand or whose own update has been replaced.
 */
const looksAfterItself = (o: THREE.Object3D): boolean =>
  !!o.userData.rider || o.updateMatrixWorld !== plainUpdate || !o.matrixAutoUpdate || !o.matrixWorldAutoUpdate || o instanceof THREE.LOD;

/** Whether the renderer does anything with `o` itself, beyond walking what hangs on it. */
const drawable = (o: THREE.Object3D): boolean =>
  o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points || o instanceof THREE.Sprite || o instanceof THREE.Light;

/** One number for where a matrix puts a thing: a matrix someone else has worked out since from another pose has another. */
function markOf(m: THREE.Matrix4): number {
  const e = m.elements;
  return e[0] * 0.37 + e[1] * 0.53 + e[5] * 0.71 + e[6] * 0.29 + e[8] * 0.91 + e[10] * 1.13 + e[12] + e[13] * 1.7 + e[14] * 2.3;
}

/** A vehicle and how each of its parts was when its matrix was last worked out. */
class Standing {
  root: THREE.Object3D;
  compose: (force?: boolean) => void; // the root's own update, before it was wrapped
  parts: THREE.Object3D[] = []; // the root and all under it, each before what hangs on it
  apart: { o: THREE.Object3D, on: number }[] = []; // what looks after itself, and the part it hangs on
  end = new Int32Array(0); // past the last part under each
  pose = new Float64Array(0);
  mark = new Float64Array(0);
  shown = new Uint8Array(0);
  layers = new Int32Array(0);
  hung = new Int32Array(0); // how many children each had, and which was last: one added goes last, so the two together tell of any change
  last: (THREE.Object3D | undefined)[] = [];
  at = new Float64Array(POSE); // the body's own pose at the last frame
  known = false; // whether the lists above are how it stands
  drawn: THREE.Object3D[] | null = null; // the parts the renderer has anything to do with, or null to walk it whole
  bare: THREE.Object3D[] = []; // of those, the ones with parts hung on them, which are listed themselves
  far = false; // beyond the detail distance

  constructor(root: THREE.Object3D, compose: (force?: boolean) => void) {
    this.root = root;
    this.compose = compose;
  }

  /** Works out what has changed since the last frame. */
  update(): void {
    const turn = this.far ? FAR_TURN : NEAR_SLACK;
    const slack = this.far ? FAR_SLACK : NEAR_SLACK;
    if (moved(this.root, this.at, 0, slack, turn)) {
      keep(this.root, this.at, 0);
      this.forget(); // it is going somewhere: all of it moves, and there is nothing to be gained by looking
      this.compose(true);
      return;
    }
    if (!this.known) {
      this.whole();
      return;
    }
    const { parts, pose, mark, shown, layers, hung, last, end } = this;
    let done = 0; // the parts before this one are worked out already, under one that changed
    let changed = false;
    for (let i = 0; i < parts.length; i++) {
      const o = parts[i];
      const n = o.children.length;
      if (n !== hung[i] || o.children[n - 1] !== last[i]) {
        this.whole(); // fitted or taken off
        return;
      }
      const visible = o.visible ? 1 : 0;
      if (visible !== shown[i] || o.layers.mask !== layers[i]) {
        shown[i] = visible;
        layers[i] = o.layers.mask;
        changed = true;
      }
      if (i >= done && (moved(o, pose, i * POSE, slack, turn) || Math.abs(markOf(o.matrixWorld) - mark[i]) > slack * 8)) {
        if (i === 0) this.compose(true);
        else o.updateMatrixWorld(true);
        done = end[i];
      }
      if (i < done) {
        keep(o, pose, i * POSE);
        mark[i] = markOf(o.matrixWorld);
      }
    }
    for (const a of this.apart) a.o.updateMatrixWorld(true);
    if (changed) this.pick();
  }

  /** Works all of it out, and lists it as it stands now. */
  whole(): void {
    this.compose(true);
    const { parts, last } = this;
    parts.length = last.length = this.apart.length = 0;
    const ends: number[] = [];
    const list = (o: THREE.Object3D): void => {
      const i = parts.push(o) - 1;
      last.push(o.children[o.children.length - 1]);
      for (const c of o.children) {
        if (looksAfterItself(c)) this.apart.push({ o: c, on: i });
        else list(c);
      }
      ends[i] = parts.length;
    };
    list(this.root);
    const n = parts.length;
    if (this.end.length < n) {
      this.end = new Int32Array(n);
      this.pose = new Float64Array(n * POSE);
      this.mark = new Float64Array(n);
      this.shown = new Uint8Array(n);
      this.layers = new Int32Array(n);
      this.hung = new Int32Array(n);
    }
    for (let i = 0; i < n; i++) {
      const o = parts[i];
      this.end[i] = ends[i];
      keep(o, this.pose, i * POSE);
      this.mark[i] = markOf(o.matrixWorld);
      this.shown[i] = o.visible ? 1 : 0;
      this.layers[i] = o.layers.mask;
      this.hung[i] = o.children.length;
    }
    this.known = true;
    this.pick();
  }

  /** Picks the parts the renderer has anything to do with. */
  pick(): void {
    const { parts, end, shown, layers, bare } = this;
    const drawn: THREE.Object3D[] = [];
    bare.length = 0;
    const hidden = new Set<number>();
    this.drawn = null;
    for (let i = 0; i < parts.length; i++) {
      const o = parts[i];
      if (o instanceof THREE.Group && o.renderOrder !== 0) return; // what hangs on it is drawn in its order, which only the walk tells the renderer
      if (o.userData.shadowProxy) drawn.push(o); // shown for the shadows' pass alone (`StaticMerge.shadowPass`)
      else if (!shown[i]) {
        for (let j = i; j < end[i]; j++) hidden.add(j);
        i = end[i] - 1;
      } else if (i > 0 && layers[i] & 1 && drawable(o)) {
        drawn.push(o);
        if (o.children.length) bare.push(o);
      }
    }
    for (const a of this.apart) if (!hidden.has(a.on)) drawn.push(a.o);
    this.drawn = drawn;
  }

  /** Worked out afresh the next frame it is still. */
  forget(): void {
    this.known = false;
    this.drawn = null;
  }
}

/** Whether `o` is more than `slack` from the pose kept at `i`, or turned by more than `turn`. */
function moved(o: THREE.Object3D, pose: Float64Array, i: number, slack: number, turn: number): boolean {
  const p = o.position;
  const q = o.quaternion;
  const s = o.scale;
  return !(Math.abs(p.x - pose[i]) <= slack && Math.abs(p.y - pose[i + 1]) <= slack && Math.abs(p.z - pose[i + 2]) <= slack &&
    Math.abs(q.x - pose[i + 3]) <= turn && Math.abs(q.y - pose[i + 4]) <= turn && Math.abs(q.z - pose[i + 5]) <= turn && Math.abs(q.w - pose[i + 6]) <= turn &&
    Math.abs(s.x - pose[i + 7]) <= turn && Math.abs(s.y - pose[i + 8]) <= turn && Math.abs(s.z - pose[i + 9]) <= turn);
}

/** Keeps `o`'s pose at `i`. */
function keep(o: THREE.Object3D, pose: Float64Array, i: number): void {
  const p = o.position;
  const q = o.quaternion;
  const s = o.scale;
  pose[i] = p.x;
  pose[i + 1] = p.y;
  pose[i + 2] = p.z;
  pose[i + 3] = q.x;
  pose[i + 4] = q.y;
  pose[i + 5] = q.z;
  pose[i + 6] = q.w;
  pose[i + 7] = s.x;
  pose[i + 8] = s.y;
  pose[i + 9] = s.z;
}

/** The vehicles in the scene, each worked out and walked only as far as it has to be. */
export class StandingVehicles {
  on = true;
  all = new Map<THREE.Object3D, Standing>();
  out: { o: THREE.Object3D, children: THREE.Object3D[] }[] = []; // whose children are out of the tree while the renderer walks it

  /** Looks after `root`, a child of the scene, from its next frame. `far`: beyond the detail distance, where a millimetre is not seen. */
  add(root: THREE.Object3D, far: boolean): void {
    let s = this.all.get(root);
    if (!s) {
      const compose = root.updateMatrixWorld;
      const made = (s = new Standing(root, (force) => compose.call(root, force)));
      this.all.set(root, made);
      root.updateMatrixWorld = (force?: boolean): void => {
        if (this.out.length) return; // being drawn, its tree not all there: it was worked out just before
        if (this.on && root.parent && !root.parent.parent) made.update();
        else {
          made.forget(); // carried on something else (a vehicle on the mover's trailer), which moves it
          compose.call(root, force);
        }
      };
    }
    s.far = far;
  }

  /** Forgets the vehicles that have left the scene. */
  prune(): void {
    for (const [root, s] of this.all) if (!root.parent) s.forget();
  }

  /** Takes what won't be drawn out of the tree, as the renderer begins its walk. Not for a camera that sees other layers (the shaders' preparing). */
  begin(camera: THREE.Camera): void {
    if (!this.on || this.out.length || camera.layers.mask !== 1) return;
    for (const s of this.all.values()) {
      if (!s.drawn || !s.root.parent || s.root.parent.parent) continue;
      this.out.push({ o: s.root, children: s.root.children });
      s.root.children = s.drawn;
      for (const o of s.bare) {
        this.out.push({ o, children: o.children });
        o.children = NONE;
      }
    }
  }

  /** And puts it back, however the drawing ended. */
  end(): void {
    for (const { o, children } of this.out) o.children = children;
    this.out.length = 0;
  }

  /** Has `renderer` draw `scene` that way. */
  drawWith(renderer: { render?: unknown }, scene: THREE.Object3D): void {
    const render = renderer.render;
    if (typeof render !== 'function') return;
    const end = (): void => this.end();
    renderer.render = function (this: unknown, ...args: unknown[]): unknown {
      try {
        return render.apply(this, args);
      } finally {
        end();
      }
    };
    scene.onBeforeRender = (_renderer, _scene, camera): void => this.begin(camera);
  }

  /** How many vehicles are in the scene, how many stand still, their parts, and how many of those the renderer walks (the panel, `perf`). */
  stats(): { vehicles: number, still: number, parts: number, walked: number } {
    const out = { vehicles: 0, still: 0, parts: 0, walked: 0 };
    for (const s of this.all.values()) {
      if (!s.root.parent) continue;
      out.vehicles++;
      if (!s.known) continue;
      out.still++;
      out.parts += s.parts.length;
      out.walked += s.drawn ? s.drawn.length : s.parts.length;
    }
    return out;
  }
}
