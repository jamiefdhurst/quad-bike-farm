import * as THREE from 'three';
import { solveTwoBone } from './armIK.ts';
import { LOW_LOOKS, DEFAULT_LOW_LOOK_PARAMS, lowTarget, benchLow } from './lookingLow.ts';
import type { GirlData } from './girlState.ts';
import type { BenchSession } from './girlBench.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Quad } from '../vehicle/quad.ts';

// Getting down to look (lookingLow.js, #197): kneeling by a wheel, ducking under the engine, crouching at the bowl. As Companion
// methods, mixed in by companion.js. Her hips go down and back, her feet stay where they stood (or one knee goes to the ground with
// its foot behind her), she leans in from the waist and her head goes down to it. Stood about only; anything else eases her up.

const smooth = (t: number): number => t * t * (3 - 2 * t);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _hips = new THREE.Vector3();
const _off = new THREE.Vector3();
const _end = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _target = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _step = new THREE.Vector3();
const MAX_STEP = 0.45; // metres: the most she steps in toward it
const MOVED = 0.3; // metres the quad she's down at can move before she gets up
const LOW_LOOK_TEXT: Record<string, string | undefined> = { kneelWheel: 'kneeling by a wheel', duckUnder: 'ducked under the engine', crouchLow: 'crouched down' };

/** A point in the world. */
interface Pt { x: number, y: number, z: number }

/** Down to look: the pose, at what, seconds left, which way she faces, and the quad she's down at (and where it was). */
export interface LowLooking { name: string, at: Pt, left: number, facing: number, quad: Quad | null, from: THREE.Vector3 | null }

/** What the mixin adds to her. */
export interface LowLookMixin {
  lookLow(name: string, at: Pt, seconds: number, quad?: Quad | null): boolean;
  startWalkRoundLow(data: GirlData): boolean;
  lowLookText(): string;
  lowPointOn(quad: Quad | null | undefined, name: string): Pt | null;
  workAtBench(session: BenchSession | null | undefined, quad: Quad): void;
  mayLookLow(): boolean;
  poseLowLook(dt: number): void;
  undoLowLook(): void;
}

/** The girl the methods are mixed into, as they read her. */
interface LowLookGirl extends LowLookMixin {
  lowLook: LowLooking | null;
  lowLookParams: typeof DEFAULT_LOW_LOOK_PARAMS | null;
  walkRoundLook: (() => { name: string, at: Pt } | null | undefined) | null;
  lowPose?: string | null;
  lowNext?: string | null;
  lowReach?: number;
  lowAt?: Pt;
  lowHips?: { from: THREE.Vector3, to: THREE.Vector3, on: boolean };
  root: THREE.Object3D;
  quad: Quad;
  rig: Pick<CharacterRig, 'bones' | 'play' | 'rotateAboutRootAxis'>;
  fsm: { is(...states: string[]): boolean, data: GirlData | null };
  carry?: unknown;
  cup?: unknown;
  warmingAt?: unknown;
  waving?: unknown;
  throwing?: unknown;
  donning?: unknown;
  attempt?: unknown;
  attend(point: Pt, opts?: { weight?: number, seconds?: number }): void;
}

export const lowLookMethods: LowLookMixin & ThisType<LowLookGirl> = {
  /**
   * Gets down in pose `name` (LOW_LOOKS) to look at `at` ({ x, y, z }, world) for `seconds`. Stood about, or waiting at a quad to get on
   * (the walk-round). Called again before it runs out (the bench, a step at a time) it carries on. False if she isn't stood.
   */
  lookLow(name, at, seconds, quad = null) {
    if (!LOW_LOOKS[name] || !this.mayLookLow()) return false;
    const r = this.root.position;
    const from = quad ? (this.lowLook?.quad === quad ? this.lowLook.from : quad.position.clone()) : null;
    this.lowLook = { name, at, left: seconds, facing: Math.atan2(at.x - r.x, at.z - r.z), quad, from };
    // Another pose while she's down: up out of this one first, then down into it (poseLowLook), rather than jumping between them.
    if (!this.lowPose || (this.lowReach ?? 0) < 0.005) this.lowPose = name;
    this.lowNext = this.lowPose === name ? null : name;
    this.attend(at, { weight: 3, seconds });
    return true;
  },

  /**
   * Arrived at a quad to drive it: if the game's walk-round has her down first (`walkRoundLook`), she stops, gets down for its seconds,
   * then up and on (the walking state's `lowWait`). Once a walk. False if she goes straight on.
   */
  startWalkRoundLow(data) {
    if (data.walkedRound) return false;
    data.walkedRound = true;
    const low = this.walkRoundLook?.();
    if (!low) return false;
    const p = this.lowLookParams ?? DEFAULT_LOW_LOOK_PARAMS;
    if (p.lowWalkRound <= 0) return false;
    data.lowWait = p.lowWalkRound + p.lowBlend;
    this.rig.play('Idle', { fade: 0.3 });
    if (this.lookLow(low.name, low.at, p.lowWalkRound, this.quad)) return true; // up again if the quad moves off
    data.lowWait = 0;
    return false;
  },

  /** For the panel and the console: what she's down doing, or stood. */
  lowLookText() {
    return this.lowLook ? `${LOW_LOOK_TEXT[this.lowLook.name]} (${this.lowLook.left.toFixed(1)} s)` : 'stood';
  },

  /** Where on `quad` she looks for pose `name`, on the side of it she's stood (world { x, y, z }), or null with no model to go by. */
  lowPointOn(quad, name) {
    if (!quad?.localToWorld || !LOW_LOOKS[name]) return null; // quad.js's; every vehicle a girl works on has one
    const model = quad.model;
    if (!model) return null;
    model.updateMatrixWorld(true);
    const side = model.worldToLocal(_target.copy(this.root.position)).x < 0 ? -1 : 1;
    const target = lowTarget(name, side, quad.wheels);
    if (!target) return null; // never: the pose is one of LOW_LOOKS
    const [x, y, z] = target;
    const w = quad.localToWorld(x, 0, z);
    return { x: w.x, y: this.root.position.y + y, z: w.z }; // its height from the ground she's on: a quad's own origin sits up at its axles
  },

  /** At the bench (girlBench.js `session`, npc/girlBenchFeature.ts, each frame): watching the quad, and down for a step at the wheel, the carb or the plug. */
  workAtBench(session, quad) {
    const q = quad.position;
    this.attend({ x: q.x, y: q.y + 0.7, z: q.z }, { weight: 4 });
    const step = session?.job.step?.id;
    const low = session?.phase === 'working' && step !== undefined ? benchLow(session.kind, step) : null; // no step is no pose
    const at = low && this.lowPointOn(quad, low);
    if (low && at) this.lookLow(low, at, 0.4, quad);
  },

  /** Stood on her feet with nothing else in her hands or holding her: stood about, or waiting by a quad on her walk-round. */
  mayLookLow() {
    const stood = this.fsm.is('idle') || (this.fsm.is('walking') && (this.fsm.data?.lowWait ?? 0) > 0);
    return stood && !this.carry && !this.cup && !this.warmingAt && !this.waving && !this.throwing && !this.donning && !this.attempt;
  },

  /** Down, held, and up again. Runs as a rig poser; its hips come off again the next frame before the clip runs (undoLowLook). */
  poseLowLook(dt) {
    this.undoLowLook();
    const p = this.lowLookParams ?? DEFAULT_LOW_LOOK_PARAMS;
    const L = this.lowLook;
    // Over when its time is up, she has something else to do, or the quad she's down at moves off.
    const moved = L?.quad && L.from && L.quad.position.distanceTo(L.from) > MOVED;
    if (L && (moved || !this.mayLookLow() || (L.left -= dt) <= 0)) this.lowLook = null;
    if (this.lowNext && (this.lowReach ?? 0) < 0.005) [this.lowPose, this.lowNext] = [this.lowNext, null];
    if (!this.lowLook) this.lowNext = null;
    const want = this.lowLook && !this.lowNext ? 1 : 0;
    const rate = dt / Math.max(0.05, p.lowBlend);
    this.lowReach = want > (this.lowReach ?? 0) ? Math.min(1, (this.lowReach ?? 0) + rate) : Math.max(0, (this.lowReach ?? 0) - rate);
    if (this.lowReach < 0.005 || !this.lowPose) return;
    const pose = LOW_LOOKS[this.lowPose];
    if (!pose) throw new TypeError(`no way of getting down called ${this.lowPose}`);
    const k = smooth(this.lowReach);
    const b = this.rig.bones;
    const hips = b.Hips;
    if (!hips?.parent) return;
    this.root.updateMatrixWorld(true);
    const rootQ = this.root.getWorldQuaternion(_q);
    const ground = this.root.position.y;
    const at = this.lowLook?.at ?? this.lowAt;
    if (this.lowLook) this.lowAt = at;
    // A step in toward it if it's further than she'd be from it down there (her root stays put, as the stoop at the controls does).
    const step = _step.set(0, 0, 0);
    if (at) {
      const t = this.root.worldToLocal(_target.set(at.x, at.y, at.z)).setY(0);
      const d = t.length();
      if (d > pose.near) step.copy(t).multiplyScalar(Math.min(MAX_STEP, d - pose.near) / d).applyQuaternion(rootQ).multiplyScalar(k);
    }
    // Where her feet stood, before her hips move, and the step in.
    const feet = ['Left', 'Right'].map((side) => b[`${side}Foot`]?.getWorldPosition(new THREE.Vector3()).add(step) ?? null);
    // Hips down and back.
    const low = (this.lowHips ??= { from: new THREE.Vector3(), to: new THREE.Vector3(), on: false });
    low.from.copy(hips.position);
    hips.getWorldPosition(_hips).add(_off.set(0, -pose.drop * p.lowDepth * k, -pose.back * k).applyQuaternion(rootQ)).add(step);
    hips.position.copy(hips.parent.worldToLocal(_hips.clone()));
    hips.updateMatrixWorld(true);
    low.to.copy(hips.position);
    low.on = true;
    for (const [i, side] of ['Left', 'Right'].entries()) {
      const up = b[`${side}UpLeg`];
      const foot = feet[i];
      if (!foot || !up) continue;
      const out = i === 0 ? 1 : -1;
      if (pose.kneel === side) {
        // The knee down: under her hip and a little forward, its foot behind on its toes.
        up.getWorldPosition(_end);
        _end.add(_off.set(0, 0, -0.36).applyQuaternion(rootQ));
        _end.y = ground + 0.07;
        _end.lerp(foot, 1 - k);
        up.getWorldPosition(_pole).add(_off.set(out * 0.1, -0.6, 0.5).applyQuaternion(rootQ));
      } else {
        // The foot stays where it stood (a kneel brings the other one forward a step), the knee forward and out.
        _end.copy(foot).add(_off.set(0, 0, pose.kneel ? 0.16 * k : 0).applyQuaternion(rootQ));
        up.getWorldPosition(_pole).add(_off.set(out * (pose.kneel ? 0.1 : 0.3), 0, 1).applyQuaternion(rootQ));
      }
      solveTwoBone(up, b[`${side}Leg`], b[`${side}Foot`], _end, _pole, 1);
    }
    // Leant in from the waist, her head down to it and cocked to see in under.
    this.rig.rotateAboutRootAxis(b.Spine, AXIS_X, pose.lean * k);
    this.rig.rotateAboutRootAxis(b.Spine1, AXIS_X, pose.chest * k);
    if (b.Neck) {
      this.rig.rotateAboutRootAxis(b.Neck, AXIS_X, pose.neck * k);
      this.rig.rotateAboutRootAxis(b.Neck, AXIS_Z, pose.cock * k);
    }
    // A hand out to it: the side it's on, as far as her arm goes.
    if (!pose.reach || !at) return;
    const left = this.root.worldToLocal(_target.set(at.x, at.y, at.z)).x > 0;
    const arm = left ? 'Left' : 'Right';
    if (!b[`${arm}Arm`] || !b[`${arm}ForeArm`] || !b[`${arm}Hand`]) return;
    b[`${arm}Arm`].getWorldPosition(_shoulder);
    _target.set(at.x, at.y, at.z).sub(_shoulder);
    _target.clampLength(0, 0.62).add(_shoulder); // her arm's length, so short of it the hand reaches toward it
    _pole.copy(_shoulder).add(_off.set(left ? 0.4 : -0.4, -0.3, 0).applyQuaternion(rootQ));
    solveTwoBone(b[`${arm}Arm`], b[`${arm}ForeArm`], b[`${arm}Hand`], _target, _pole, k);
  },

  /** Takes last frame's drop off her hips if nothing has set them since (the standing clip has no track for them). */
  undoLowLook() {
    const s = this.lowHips;
    if (!s?.on) return;
    s.on = false;
    const hips = this.rig.bones.Hips;
    if (hips && hips.position.distanceToSquared(s.to) < 1e-12) hips.position.copy(s.from);
  },
};
