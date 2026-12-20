import * as THREE from 'three';
import { solveTwoBone } from './armIK.ts';
import type { Chances } from '../core/random.ts';
import { gestureFor, talkBeat, type Gesture } from './talkGestures.ts';
import type { CharacterRig } from './characterRig.ts';

// Her waving smoke away from her face with her right hand (smokeSense.js decides when). As Companion methods, mixed
// in by companion.js. Only while she's stood about: anything else she does cuts it short.

const smooth = (t: number): number => t * t * (3 - 2 * t);
const _head = new THREE.Vector3();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const TALK_ARMS = [
  { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand', phase: 0, size: 1 },
  { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand', phase: 2.1, size: 0.7 }, // the other hand follows, a beat behind and smaller
];

/** A point in the world. */
interface Pt { x: number, y: number, z: number }

/** A wave: seconds left and in all, how long it has gone on, and whether it is a call for help (over her head). */
export interface Waving { left: number, total: number, t: number, call?: boolean }

/** A point: at what, seconds left, how long it has gone on, and whether it goes with a line she said. */
export interface Pointing { at: Pt, left: number, t: number, talk?: boolean }

/** Talking with her hands: seconds left and how long it has gone on. */
export interface TalkHands { left: number, t: number }

/** What the mixin adds to her. */
export interface WavingMixin {
  startCalling(): void;
  waveOff(seconds: number): void;
  startPointing(at: Pt, seconds: number): void;
  posePointing(dt: number): void;
  mayGesture(): boolean;
  gestureWithLine(situation: unknown, entry: { gesture?: string } | null | undefined, line: unknown, seconds: number, about?: Pt | null): Gesture | null;
  gestureText(): string;
  poseTalkHands(dt: number): void;
  poseWaving(dt: number): void;
}

/** The girl the methods are mixed into, as they read her. */
interface WavingGirl extends WavingMixin {
  chance: Chances;
  waving: Waving | null;
  pointing: Pointing | null;
  talkHands: TalkHands | null;
  gesture: Gesture | null;
  pointReach?: number;
  pointAt?: Pt;
  pointArm?: string;
  talkReach?: number;
  waveReach?: number;
  talkHandsForced?: boolean;
  fsm: { is(...states: string[]): boolean };
  root: THREE.Object3D;
  scene: THREE.Object3D;
  heading: number;
  rig: Pick<CharacterRig, 'bones'>;
  params: {
    talkHandsChance: number, gesturePointMin: number, gesturePointMax: number, gesturePointArc: number, gesturePointSeconds: number,
    talkHandsDrop: number, talkHandsReach: number,
  };
  voice?: { listener?: Pt | null, loudness?(): number } | null;
  climb?: unknown;
  carrying?: unknown;
  cup?: unknown;
  pat?: unknown;
  warmingAt?: unknown;
  attempt?: unknown;
  donning?: unknown;
  reaction?: unknown;
  throwing?: unknown;
  waitHands?(): boolean;
  attend(point: Pt, opts?: { weight?: number, seconds?: number }): void;
}

export const wavingMethods: WavingMixin & ThisType<WavingGirl> = {
  /** Waves an arm over her head until it is stopped: she is stuck and wants you to see her (stranded.js). Stood about, or up on her quad. */
  startCalling() {
    this.waving = { left: Infinity, total: Infinity, t: 0, call: true };
  },

  /** Starts waving a hand in front of her face for `seconds`. */
  waveOff(seconds) {
    if (this.fsm.is('idle')) this.waving = { left: seconds, total: seconds, t: 0 };
  },

  /** Holds an arm out at `at` ({ x, y, z }) for `seconds`, and looks at it: showing you something (sights.js), or what she is talking about (talkGestures.js). Driving or stood about. */
  startPointing(at, seconds) {
    this.talkHands = null; // a point has the arm, not the last line's talking hands
    this.pointing = { at, left: seconds, t: 0 };
    this.attend(at, { weight: 4, seconds });
  },

  /** An arm out at what she's showing you, hand and arm following the line from her shoulder. Runs as a rig poser. */
  posePointing(dt) {
    const w = this.pointing;
    if (w && (!(this.fsm.is('idle') || this.fsm.is('driving')) || (w.left -= dt) <= 0)) this.pointing = null;
    const want = this.pointing ? 1 : 0;
    this.pointReach = (this.pointReach ?? 0) + (want - (this.pointReach ?? 0)) * Math.min(1, dt * 5);
    if (this.pointReach < 0.01) return;
    if (this.pointing) this.pointAt = this.pointing.at;
    const at = this.pointAt;
    if (!at) throw new TypeError('pointing at nothing'); // there is always a point to have reached towards
    const b = this.rig.bones;
    const root = this.root;
    root.updateMatrixWorld(true);
    // Stood, she points with the arm on its side (the right across her body to her left reads as pointing at you); driving, always the right.
    if (this.pointing) this.pointArm = this.fsm.is('idle') && root.worldToLocal(_target.set(at.x, at.y, at.z)).x > 0 ? 'Left' : 'Right';
    const side = this.pointArm ?? 'Right';
    b[`${side}Arm`].getWorldPosition(_shoulder);
    _target.set(at.x, at.y, at.z).sub(_shoulder).setY(0).normalize().multiplyScalar(0.62).add(_shoulder);
    _target.y += 0.12; // a little above the shoulder, like a point
    // Elbow out and down, away from her body.
    _pole.copy(_shoulder);
    _pole.y -= 0.3;
    solveTwoBone(b[`${side}Arm`], b[`${side}ForeArm`], b[`${side}Hand`], _target, _pole, smooth(Math.min(1, this.pointReach)));
  },

  /** Whether her hands are free to go with what she says: stood about on her feet, holding nothing, and not already doing something with them. */
  mayGesture() {
    if (this.root.parent !== this.scene || !this.fsm.is('idle') || this.climb) return false;
    if (this.carrying || this.cup || this.pat || this.warmingAt || this.attempt || this.donning || this.waitHands?.()) return false;
    return !this.waving && !(this.pointing && !this.pointing.talk) && !this.reaction && !this.throwing; // showing you a sight keeps its arm
  },

  /**
   * A line she has started (CompanionVoice.speak): what her hands do with it (talkGestures.js), pointing at `about` (the quad it is about)
   * or at you, or talking with them for the line's `seconds`. Returns the gesture, or null.
   */
  gestureWithLine(situation, entry, line, seconds, about = null) {
    const p = this.params;
    const ctx = { handsFree: this.mayGesture(), from: this.root.position, you: this.voice?.listener ?? null, quad: about, facing: this.heading, chance: this.talkHandsForced ? 1 : p.talkHandsChance, minPoint: p.gesturePointMin, maxPoint: p.gesturePointMax, maxAngle: p.gesturePointArc, random: this.chance('gesture') };
    this.talkHandsForced = false; // the debug panel's "talks with her hands" is for the one line
    const g = gestureFor(situation, entry, line, ctx);
    if (!g) return null;
    // A new line's gesture takes over from the last line's.
    if (g.kind === 'point') {
      this.talkHands = null;
      this.startPointing(g.at, Math.min(seconds, p.gesturePointSeconds));
      const pointing = this.pointing;
      if (pointing) pointing.talk = true; // a line's point, which the next line may take over
    } else {
      if (this.pointing?.talk) this.pointing = null; // the last line's point goes
      this.talkHands = { left: seconds, t: 0 };
    }
    this.gesture = g;
    return g;
  },

  /** What her hands are doing with what she says, for the debug panel and the console. */
  gestureText() {
    return this.pointing ? 'pointing at what she means' : this.talkHands ? 'talking with her hands' : 'still';
  },

  /** Both hands up in front of her, moving with her voice while she talks with them (the right more than the left). Runs as a rig poser. */
  poseTalkHands(dt) {
    const w = this.talkHands;
    if (w && (!this.fsm.is('idle') || this.root.parent !== this.scene || this.carrying || this.cup || this.warmingAt || this.waitHands?.() || (w.left -= dt) <= 0)) this.talkHands = null;
    const want = this.talkHands ? 1 : 0;
    this.talkReach = (this.talkReach ?? 0) + (want - (this.talkReach ?? 0)) * Math.min(1, dt * 4);
    if (this.talkReach < 0.01) return;
    if (this.talkHands) this.talkHands.t += dt;
    const t = this.talkHands?.t ?? 0;
    const beat = talkBeat(this.voice?.loudness?.() ?? 0, t);
    const k = smooth(Math.min(1, this.talkReach));
    const b = this.rig.bones;
    const root = this.root;
    root.updateMatrixWorld(true);
    // In her own frame: x to her left, y up, z forward. Hands in front of her middle, rising and opening a little on each beat.
    for (const a of TALK_ARMS) {
      root.worldToLocal(b[a.arm].getWorldPosition(_shoulder));
      const lift = 0.5 + 0.5 * Math.sin(t * 5.2 + a.phase);
      // The IK aims her wrist and the fist reaches on past it, so each hand stays in front of its own shoulder, a little wide, or they cross at her middle; and below her bust, so a fuller figure doesn't take a hand into her chest.
      _target.set(_shoulder.x + a.side * 0.01 + a.side * 0.07 * beat * lift * a.size, _shoulder.y - this.params.talkHandsDrop + 0.1 * beat * lift * a.size, _shoulder.z + this.params.talkHandsReach + 0.05 * beat * a.size);
      root.localToWorld(_target);
      _pole.set(_shoulder.x + a.side * 0.35, _shoulder.y - 0.5, _shoulder.z - 0.15); // elbows down, back and out
      root.localToWorld(_pole);
      solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, _pole, k);
    }
  },

  /** Right hand swinging to and fro in front of her face. Runs as a rig poser. */
  poseWaving(dt) {
    const w = this.waving;
    if (w && (!(this.fsm.is('idle') || (w.call && this.fsm.is('driving'))) || (w.left -= dt) <= 0)) this.waving = null;
    const want = this.waving ? 1 : 0;
    this.waveReach = (this.waveReach ?? 0) + (want - (this.waveReach ?? 0)) * Math.min(1, dt * 6);
    if (this.waveReach < 0.01) return;
    if (this.waving) this.waving.t += dt;
    const k = smooth(Math.min(1, this.waveReach));
    const b = this.rig.bones;
    const root = this.root;
    root.updateMatrixWorld(true);
    // In her own frame: x to her left, y up, z forward.
    const head = root.worldToLocal(b.Head.getWorldPosition(_head));
    const swing = Math.sin((this.waving?.t ?? 0) * (this.waving?.call ? 6 : 13));
    if (this.waving?.call) _target.set(head.x - 0.2 + 0.18 * swing, head.y + 0.42, head.z + 0.05); // up and over her head, to be seen
    else _target.set(head.x - 0.12 + 0.14 * swing, head.y - 0.08, head.z + 0.36);
    root.localToWorld(_target);
    root.worldToLocal(b.RightArm.getWorldPosition(_shoulder));
    _pole.set(_shoulder.x - 0.25, _shoulder.y - 0.1, _shoulder.z - 0.05);
    root.localToWorld(_pole);
    solveTwoBone(b.RightArm, b.RightForeArm, b.RightHand, _target, _pole, k);
  },
};
