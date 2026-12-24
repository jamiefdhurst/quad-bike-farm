// The open toolbox's parts glowing (#1870). With the box standing open by a vehicle and no job by hand on, each part it has a job on glows
// softly, in the colour and pulse of a job by hand's step part (handJobHost.ts glow), where it is: each mesh keeps its own depth test and
// draw order, so the glow is never seen through the bodywork in front of it. Each material the glowing meshes share is swapped for one copy
// from the job by hand's pool, made at load (#1806), so nothing is built in play, and the copies go back when the glow goes. YardPick
// (yardPick.ts) says which parts and when; this module only draws them.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import type { MaterialPool } from '../core/materialPool.ts';

/** The glow's colour: a job by hand's step part's and the open toolbox's parts' alike. */
export const GLOW = new THREE.Color(0xffb347);

/** How strongly a part glows `t` seconds into its pulse, as a share of GLOW: from 0.05 to 0.45 and back about every 1.6 s. */
export function glowPulse(t: number): number {
  return 0.25 + 0.2 * Math.sin(t * 4);
}

/** A lit material's emissive colour, or null for one with none (an unlit one, a target's unseen ball). */
function emissiveOf(m: THREE.Material): THREE.Color | null {
  return 'emissive' in m && m.emissive instanceof THREE.Color ? m.emissive : null;
}

/**
 * The meshes under `node` the glow lights, added to `into`: those drawn (it and every parent shown, its material visible), on one lit
 * material whose kind `pool` keeps spares of. A target's unseen ball, a lamp's unlit lens and a mesh on several materials are left as they are.
 */
export function glowMeshes(node: THREE.Object3D, pool: MaterialPool, into: Set<THREE.Mesh>): Set<THREE.Mesh> {
  node.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const m: THREE.Material = o.material;
    if (m.visible && emissiveOf(m) && pool.spare.has(m.constructor)) into.add(o);
  });
  return into;
}

/**
 * The longest a mesh of the vehicle can be and stand in for a part with none of its own: a crankcase, a carb or a dash pod is; a fender, a
 * handlebar, a bonnet or an engine bay isn't (at 1 m the first shots lit the Farm 300's fenders for its clutch cover).
 */
export const STAND_IN_LONGEST = 0.5;

/** The names of a vehicle's body, whose own unnamed meshes are its panels and frame: never a part's stand-in. */
export const BODY = new Set(['bodyRoot', 'body']);

/** A wheel's node, whose meshes stand in only for a part on that wheel. */
const WHEEL = /^(wheel|roadWheel)_/;

/** Whether mesh `m`, searched for over the whole vehicle at `root`, may stand in for a part: not a panel of the body, and not on a wheel. */
function standsIn(m: THREE.Object3D, root: THREE.Object3D): boolean {
  let named = '';
  for (let o: THREE.Object3D | null = m; o && o !== root; o = o.parent) {
    if (!named && o.name) named = o.name;
    if (WHEEL.test(o.name)) return false;
  }
  return !BODY.has(named);
}

const size = new THREE.Vector3();
const scale = new THREE.Vector3();
const local = new THREE.Vector3();
const inverse = new THREE.Matrix4();

/** Mesh `m`'s own box, worked out once for its geometry; null for one with nothing in it. */
function ownBox(m: THREE.Mesh): THREE.Box3 | null {
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  return m.geometry.boundingBox;
}

/** How long mesh `m` is at its longest, in metres, whichever way the vehicle faces: its own box, at its scale in the world. */
export function longestOf(m: THREE.Mesh): number {
  const own = ownBox(m);
  if (!own) return Infinity;
  own.getSize(size).multiply(m.getWorldScale(scale));
  return Math.max(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z));
}

/**
 * How far `at`, in the world, is from mesh `m`'s own box, in metres: measured in the mesh's own frame, so it is the same however far its
 * wheel has rolled or whichever way the vehicle faces (a box squared to the world's axes grows and shrinks with both).
 */
export function distanceTo(m: THREE.Mesh, at: THREE.Vector3): number {
  const own = ownBox(m);
  if (!own) return Infinity;
  local.copy(at).applyMatrix4(inverse.copy(m.matrixWorld).invert());
  m.getWorldScale(scale);
  return own.distanceToPoint(local) * Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
}

/** Whether mesh `m` is a tyre (detail/tread.ts marks its geometry), which a valve on its wheel lights whichever way the wheel has rolled. */
const isTyre = (m: THREE.Mesh): boolean => !!m.geometry.userData['tyre'];

/**
 * The one mesh a part glows by when it draws nothing of its own, or is a spot on a bigger node (the starter motor's mark on the crankcase,
 * a tyre's valve on its wheel): the drawn one under `root` that its target, at `at` in the world, sits on, within `radius` of it, that
 * glowMeshes would light: the nearest (distanceTo), and of those it is inside the smallest. `own`: `root` is the part's own node (a valve's
 * wheel), so any of its meshes is the part, however far off, and its tyre, if it has one, outright (a valve lights its tyre on every wheel,
 * however far each has rolled); otherwise `root` is the whole vehicle, and the mesh must be within `radius`, no longer than
 * STAND_IN_LONGEST, not a panel of the body and not on a wheel. Null where there is none, as on a part marked on the bodywork.
 */
export function meshUnder(root: THREE.Object3D, at: THREE.Vector3, radius: number, pool: MaterialPool, own = false): THREE.Mesh | null {
  const meshes = glowMeshes(root, pool, new Set());
  if (own) for (const m of meshes) if (isTyre(m)) return m;
  let best: THREE.Mesh | null = null;
  let bestD = Infinity;
  let bestLong = Infinity;
  for (const m of meshes) {
    if (!own && !standsIn(m, root)) continue;
    const long = longestOf(m);
    const d = distanceTo(m, at);
    if (!own && (d > radius || long > STAND_IN_LONGEST)) continue;
    if (d > bestD || (d === bestD && long >= bestLong)) continue;
    best = m;
    bestD = d;
    bestLong = long;
  }
  return best;
}

/** Its shader hooks carried over to `copy` from `own` (a mud or snow coat's, mudCoat.ts and snowCoat.ts), so it draws with the same program. */
function carryHooks(own: THREE.Material, copy: THREE.Material): void {
  if (Object.hasOwn(own, 'onBeforeCompile')) copy.onBeforeCompile = own.onBeforeCompile;
  if (Object.hasOwn(own, 'customProgramCacheKey')) copy.customProgramCacheKey = own.customProgramCacheKey;
}

/** The hooks a copy was given taken off again, before it goes back to the pool to stand in for another material. */
function dropHooks(copy: THREE.Material): void {
  Reflect.deleteProperty(copy, 'onBeforeCompile');
  Reflect.deleteProperty(copy, 'customProgramCacheKey');
}

export class YardGlow {
  declare own: Map<THREE.Mesh, THREE.Material>; // each glowing mesh and its own material
  declare copies: Map<THREE.Material, THREE.Material>; // each of those materials and the one copy its meshes glow with
  declare pool: MaterialPool | null; // where the copies came from, and go back to
  declare pulse: number;
  declare short: number; // meshes left unlit as the pool had no spare left: none on any vehicle (tests/yardPick.test.js)
  declare colour: THREE.Color; // the one emissive every copy shares while it glows, so a frame's pulse is one value set once
  declare spareColours: Map<THREE.Material, THREE.Color>; // each copy's own emissive, put back before it returns to the pool

  constructor() {
    this.own = new Map();
    this.copies = new Map();
    this.colour = new THREE.Color();
    this.spareColours = new Map();
    this.pool = null;
    this.pulse = 0;
    this.short = 0;
  }

  /** Whether anything glows. */
  get lit(): boolean {
    return this.own.size > 0;
  }

  /** The meshes glowing now, for the tests: each on its copy. */
  get glowing(): THREE.Mesh[] {
    return [...this.own].filter(([m, own]) => m.material === this.copies.get(own)).map(([m]) => m);
  }

  /**
   * `meshes` glow, and only they: each on the copy of its own material, taken from `pool`, its colour drawn `tint` of the way toward the
   * glow's (none for the open toolbox's; the new part's rack, #2220, where emissive alone left a white plug white by day). The pool copies
   * its source again on the next take, so the tint goes with the copy.
   */
  show(meshes: Iterable<THREE.Mesh>, pool: MaterialPool, tint = 0): void {
    this.clear();
    this.pool = pool;
    for (const m of meshes) {
      const own = m.material;
      if (Array.isArray(own)) continue;
      let copy = this.copies.get(own);
      if (!copy) {
        if (!pool.left(own)) {
          this.short++; // never one made in play: this mesh goes without
          continue;
        }
        copy = pool.take(own);
        carryHooks(own, copy);
        const spare = emissiveOf(copy);
        if (spare && 'emissive' in copy) {
          this.spareColours.set(copy, spare);
          copy.emissive = this.colour;
        }
        if (tint > 0 && 'color' in copy && copy.color instanceof THREE.Color) copy.color.lerp(GLOW, tint);
        this.copies.set(own, copy);
      }
      this.own.set(m, own);
      m.material = copy;
    }
  }

  /** Each frame while it glows: one pulse, `strength` times a job by hand's step part's, set once on the colour every copy shares. */
  tick(dt: number, strength: number): void {
    this.pulse += dt;
    this.colour.copy(GLOW).multiplyScalar(glowPulse(this.pulse) * strength);
  }

  /** Every mesh back on its own material (unless something else has changed it since) and every copy, with its own emissive, back in the pool. */
  clear(): void {
    for (const [m, own] of this.own) if (m.material === this.copies.get(own)) m.material = own;
    for (const copy of this.copies.values()) {
      const spare = this.spareColours.get(copy);
      if (spare && 'emissive' in copy) copy.emissive = spare;
      dropHooks(copy);
      this.pool?.give(copy);
    }
    this.own.clear();
    this.copies.clear();
    this.spareColours.clear();
  }
}

/** The host the feature below runs: the toolbox's jobs on the parts (YardPick), which knows when and what glows. */
interface GlowHost {
  glowFrame(dt: number): void;
}

const isGlowHost = (x: unknown): x is GlowHost => typeof x === 'object' && x !== null && 'glowFrame' in x && typeof x.glowFrame === 'function';

// On the feature list (src/features.ts, #1885), after the toolbox's jobs it reads: every frame, as the pulse is seen, and so the glow goes the
// frame you get on or the bench opens. With nothing offered and nothing glowing it returns at once.
export const yardGlowFeature = defineFeature({
  name: 'glowYardParts',
  stage: 'world, weather and effects: boards',
  tier: 'every',
  why: 'moves',
  needs: ['yardPick'],
  setup: (game) => {
    if (!('yardPick' in game) || !isGlowHost(game.yardPick)) throw new TypeError('The open toolbox\'s parts glowing needs the toolbox\'s jobs on the parts (yardPick)');
    return game.yardPick;
  },
  update: (host, frame) => host.glowFrame(frame.dt),
});
