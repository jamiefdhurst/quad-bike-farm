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

/** The longest a mesh can be and stand in for a part with none of its own: a crankcase or a dash pod is, a quad's whole body shell isn't. */
export const STAND_IN_LONGEST = 1;

const box = new THREE.Box3();
const size = new THREE.Vector3();

/**
 * The mesh a part that draws nothing of its own glows by (a marker such as the starter motor's spot on the crankcase, the pod clamp's on
 * the dash): the drawn one under `root` that its target, at `at` in the world, sits on, within `radius` of it, that glowMeshes would light
 * and that is no longer than STAND_IN_LONGEST: the nearest, and of those it is inside the smallest. Null where there is none, as on a part
 * marked on the bodywork.
 */
export function meshUnder(root: THREE.Object3D, at: THREE.Vector3, radius: number, pool: MaterialPool): THREE.Mesh | null {
  let best: THREE.Mesh | null = null;
  let bestD = radius;
  let bestLong = STAND_IN_LONGEST;
  for (const m of glowMeshes(root, pool, new Set())) {
    box.setFromObject(m);
    box.getSize(size);
    const long = Math.max(size.x, size.y, size.z);
    const d = box.distanceToPoint(at);
    if (long > STAND_IN_LONGEST || d > bestD || (d === bestD && best && long >= bestLong)) continue;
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

  constructor() {
    this.own = new Map();
    this.copies = new Map();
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

  /** `meshes` glow, and only they: each on the copy of its own material, taken from `pool`. */
  show(meshes: Iterable<THREE.Mesh>, pool: MaterialPool): void {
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
        this.copies.set(own, copy);
      }
      this.own.set(m, own);
      m.material = copy;
    }
  }

  /** Each frame while it glows: one pulse, `strength` times a job by hand's step part's, set on each copy. */
  tick(dt: number, strength: number): void {
    this.pulse += dt;
    const k = glowPulse(this.pulse) * strength;
    for (const copy of this.copies.values()) emissiveOf(copy)?.copy(GLOW).multiplyScalar(k);
  }

  /** Every mesh back on its own material (unless something else has changed it since) and every copy back in the pool. */
  clear(): void {
    for (const [m, own] of this.own) if (m.material === this.copies.get(own)) m.material = own;
    for (const copy of this.copies.values()) {
      dropHooks(copy);
      this.pool?.give(copy);
    }
    this.own.clear();
    this.copies.clear();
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
