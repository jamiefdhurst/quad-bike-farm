// The farm's vehicles are about 6,900 objects, and three.js composed every one's matrix and walked it twice (for the picture and for the shadows) each frame,
// wherever they stood: about 3 ms of the village's frame as the laptop, with nearly all of them 400 m off (#2289). One rule decides here, for all of them
// and at any distance: each frame every part is compared with how it was when its matrix was last worked out (its place, turn, size, what hangs on it), which
// costs about half of working it out, and only what has changed is worked out again, with all that hangs on it, before that frame is drawn. So nothing
// has to say it is about to move a part. The same look tells which parts would be drawn at all, and only those are left in the scene's tree while the
// renderer walks it: the originals of its merged meshes (staticMerge.ts), the specks and the empty groups are out of the walk, and back as it returns.
// docs/decisions/performance.md, "Vehicles that stand still cost next to nothing (#2289)".

import * as THREE from 'three';

const NEAR_SLACK = 1e-6; // how far a part may be from where it was last worked out on a vehicle near you: none, but for rounding
// And beyond the detail distance, as a part of how far off it is: about a sixtieth of a pixel on a 1080-line screen, 1.2 mm at 60 m. A parked body the physics
// keeps awake shifts by a millimetre or so a frame (#816), and was worked out whole each time.
const FAR_SLACK = 2e-5;
const TURN_PART = 5; // the slack in a turn's numbers is this many times less than in metres: as far again 2.5 m from the middle
const POSE = 10; // numbers kept of a part: its place, its turn and its size
const MARKED_EVERY = 16; // frames in which every part's matrix is looked at for one worked out by someone else from another pose (a part measured as if it stood elsewhere)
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
function markOf(e: ArrayLike<number>): number {
  return e[0] * 0.37 + e[1] * 0.53 + e[5] * 0.71 + e[6] * 0.29 + e[8] * 0.91 + e[10] * 1.13 + e[12] + e[13] * 1.7 + e[14] * 2.3;
}

/** A vehicle and how each of its parts was when its matrix was last worked out. */
class Standing {
  root: THREE.Object3D;
  compose: (force?: boolean) => void; // the root's own update, before it was wrapped
  parts: THREE.Object3D[] = []; // the root and all under it, each before what hangs on it
  apart: { o: THREE.Object3D, on: number }[] = []; // what looks after itself, and the part it hangs on
  end = new Int32Array(0); // past the last part under each
  // What is read of each every frame, kept in lists of one kind: read through the parts themselves, which are of dozens of shapes to the JavaScript engine,
  // looking cost as much as working the matrices out.
  places: THREE.Vector3[] = [];
  turns: THREE.Quaternion[] = [];
  sizes: THREE.Vector3[] = [];
  worlds: number[][] = [];
  layered: THREE.Layers[] = [];
  pose = new Float64Array(0);
  mark = new Float64Array(0);
  shown = new Uint8Array(0);
  layers = new Int32Array(0);
  frames = 0;
  looked = false; // whether the far detail has looked since the last frame, which alone puts a vehicle's parts on other layers (the specks and the merge)
  at = new Float64Array(POSE); // the body's own pose at the last frame
  listed = false; // whether the lists above are how it hangs together
  posed = false; // and the poses how its parts were when last worked out
  drawn: THREE.Object3D[] | null = null; // the parts the renderer has anything to do with, or null to walk it whole
  bare: THREE.Object3D[] = []; // of those, the ones with parts hung on them, which are listed themselves
  slack = NEAR_SLACK; // m: how far a part may be from where it was last worked out

  constructor(root: THREE.Object3D, compose: (force?: boolean) => void) {
    this.root = root;
    this.compose = compose;
  }

  /** Something has been hung on one of its parts or taken off it (three.js's own events): listed afresh before the next frame is drawn. */
  rehung = (): void => this.forget();

  /** Works out what has changed since the last frame. */
  update(): void {
    const { slack } = this;
    const turn = slack / TURN_PART;
    const { position, quaternion, scale } = this.root;
    if (moved(position, quaternion, scale, this.at, 0, slack, turn)) {
      keep(position, quaternion, scale, this.at, 0);
      this.compose(true); // it is going somewhere, and all of it with it
      this.posed = false; // so its poses are kept again once it stands
      if (this.listed) this.see();
      else this.list();
      return;
    }
    if (!this.listed || !this.posed) {
      this.compose(true);
      if (!this.listed) this.list();
      else this.see();
      this.keepPoses();
      return;
    }
    const { parts, places, turns, sizes, worlds, pose, mark, end } = this;
    const turnOf = this.frames++ % MARKED_EVERY;
    let done = 0; // the parts before this one are worked out already, under one that changed
    for (let i = 0; i < places.length; i++) {
      if (i >= done && (moved(places[i], turns[i], sizes[i], pose, i * POSE, slack, turn) || ((i === 0 || i % MARKED_EVERY === turnOf) && Math.abs(markOf(worlds[i]) - mark[i]) > slack * 8))) {
        if (i === 0) this.compose(true);
        else parts[i].updateMatrixWorld(true);
        done = end[i];
      }
      if (i < done) {
        keep(places[i], turns[i], sizes[i], pose, i * POSE);
        mark[i] = markOf(worlds[i]);
      }
    }
    for (const a of this.apart) a.o.updateMatrixWorld(true);
    this.see();
  }

  /** Looks for a part shown, hidden or put on another layer since the last frame, which changes what is drawn. */
  see(): void {
    const { parts, layered, shown, layers } = this;
    let changed = false;
    for (let i = 0; i < parts.length; i++) {
      const visible = parts[i].visible ? 1 : 0;
      if (visible === shown[i]) continue;
      shown[i] = visible;
      changed = true;
    }
    if (this.looked) {
      this.looked = false;
      for (let i = 0; i < parts.length; i++) {
        const { mask } = layered[i];
        if (mask === layers[i]) continue;
        layers[i] = mask;
        changed = true;
      }
    }
    if (changed) this.pick();
  }

  /** Lists its parts as they hang now. */
  list(): void {
    const { parts, rehung } = this;
    for (const o of parts) {
      o.removeEventListener('childadded', rehung);
      o.removeEventListener('childremoved', rehung);
    }
    this.apart.length = 0;
    const found: THREE.Object3D[] = [];
    const ends: number[] = [];
    const list = (o: THREE.Object3D): void => {
      const i = found.push(o) - 1;
      o.addEventListener('childadded', rehung);
      o.addEventListener('childremoved', rehung);
      for (const c of o.children) {
        if (looksAfterItself(c)) this.apart.push({ o: c, on: i });
        else list(c);
      }
      ends[i] = found.length;
    };
    list(this.root);
    this.parts = found;
    const n = found.length;
    this.places = found.map((o) => o.position);
    this.turns = found.map((o) => o.quaternion);
    this.sizes = found.map((o) => o.scale);
    this.worlds = found.map((o) => o.matrixWorld.elements);
    this.layered = found.map((o) => o.layers);
    this.end = Int32Array.from(ends);
    this.shown = Uint8Array.from(found, (o) => (o.visible ? 1 : 0));
    this.layers = Int32Array.from(found, (o) => o.layers.mask);
    if (this.mark.length < n) {
      this.pose = new Float64Array(n * POSE);
      this.mark = new Float64Array(n);
    }
    this.listed = true;
    this.posed = this.looked = false;
    this.pick();
  }

  /** Keeps every part as it is now, its matrix just worked out. */
  keepPoses(): void {
    const { places, turns, sizes, worlds, pose, mark } = this;
    for (let i = 0; i < places.length; i++) {
      keep(places[i], turns[i], sizes[i], pose, i * POSE);
      mark[i] = markOf(worlds[i]);
    }
    this.posed = true;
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
    this.listed = false;
    this.drawn = null;
  }
}

/** Whether a part is more than `slack` from the pose kept at `i`, or turned by more than `turn`. */
function moved(p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3, pose: Float64Array, i: number, slack: number, turn: number): boolean {
  return !(Math.abs(p.x - pose[i]) <= slack && Math.abs(p.y - pose[i + 1]) <= slack && Math.abs(p.z - pose[i + 2]) <= slack &&
    Math.abs(q.x - pose[i + 3]) <= turn && Math.abs(q.y - pose[i + 4]) <= turn && Math.abs(q.z - pose[i + 5]) <= turn && Math.abs(q.w - pose[i + 6]) <= turn &&
    Math.abs(s.x - pose[i + 7]) <= turn && Math.abs(s.y - pose[i + 8]) <= turn && Math.abs(s.z - pose[i + 9]) <= turn);
}

/** Keeps a part's pose at `i`. */
function keep(p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3, pose: Float64Array, i: number): void {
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
  all = new Map<THREE.Object3D, Standing>(); // those in the scene
  known = new WeakMap<THREE.Object3D, Standing>(); // and every one ever looked after, whose update is wrapped once
  out: THREE.Object3D[] = []; // whose children are out of the tree while the renderer walks it
  kept: THREE.Object3D[][] = []; // and those children, one list for each

  /** Looks after `root`, a child of the scene, from its next frame. `away`: how far off it is, if that is beyond the detail distance, else 0. */
  add(root: THREE.Object3D, away: number): void {
    let s = this.known.get(root);
    if (!s) {
      const compose = root.updateMatrixWorld;
      const made = (s = new Standing(root, (force) => compose.call(root, force)));
      this.known.set(root, made);
      root.updateMatrixWorld = (force?: boolean): void => {
        if (this.out.length) return; // being drawn, its tree not all there: it was worked out just before
        if (this.on && root.parent && !root.parent.parent) made.update();
        else {
          made.forget(); // carried on something else (a vehicle on the mover's trailer), which moves it
          compose.call(root, force);
        }
      };
    }
    if (!this.all.has(root)) {
      s.looked = true; // new or back in the scene: this look puts its parts on their layers
      this.all.set(root, s);
    }
    s.slack = Math.max(NEAR_SLACK, away * FAR_SLACK);
  }

  /** The far detail is looking, or building on a merge: some parts may be on other layers after it. The vehicles that have left the scene are let go. */
  looked(): void {
    for (const [root, s] of this.all) {
      s.looked = true;
      if (!root.parent) this.all.delete(root);
    }
  }

  /**
   * Takes what won't be drawn out of the tree, as the renderer begins its walk. Not for a camera that sees other layers (the shaders' preparing), nor for a
   * picture drawn with the frame's own matrices (a mirror's), which hides things for itself after the parts were looked at.
   */
  begin(camera: THREE.Camera, scene?: THREE.Object3D): void {
    if (!this.on || this.out.length || camera.layers.mask !== 1 || scene?.matrixWorldAutoUpdate === false) return;
    for (const s of this.all.values()) {
      if (!s.drawn || !s.root.parent || s.root.parent.parent) continue;
      this.swap(s.root, s.drawn);
      for (const o of s.bare) this.swap(o, NONE);
    }
  }

  /** Has `o` hold `children` until the drawing ends. */
  swap(o: THREE.Object3D, children: THREE.Object3D[]): void {
    this.out.push(o);
    this.kept.push(o.children);
    o.children = children;
  }

  /** And puts it back, however the drawing ended. */
  end(): void {
    for (let i = 0; i < this.out.length; i++) this.out[i].children = this.kept[i];
    this.out.length = this.kept.length = 0;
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
    scene.onBeforeRender = (_renderer, _scene, camera): void => this.begin(camera, scene);
  }

  /** How many vehicles are in the scene, how many stand still, their parts, and how many of those the renderer walks (the panel, `perf`). */
  stats(): { vehicles: number, still: number, parts: number, walked: number } {
    const out = { vehicles: 0, still: 0, parts: 0, walked: 0 };
    for (const s of this.all.values()) {
      if (!s.root.parent) continue;
      out.vehicles++;
      if (!s.listed || !s.posed) continue;
      out.still++;
      out.parts += s.parts.length;
      out.walked += s.drawn ? s.drawn.length : s.parts.length;
    }
    return out;
  }
}
