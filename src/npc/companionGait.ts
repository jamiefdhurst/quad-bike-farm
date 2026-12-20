// The ground in her walk (#190): groundGait.js says how, this feeds it what is under her and poses it. Mixed into Companion. The walking
// state calls stepGait each frame before she moves; poseGait runs as a rig poser before her reactions, so a flinch still shows over it.
// A slip she catches is the 'slip' reaction (reactions.js, posed in companionReacting.js); one she doesn't puts her down on her side
// for a moment, as coming off the mini moto does (companionThrown.js), and up again to walk on.
import * as THREE from 'three';
import { groundFeel, windOn, puddleDodge, slipPhase, GroundGait, DEFAULT_GAIT_PARAMS, type GroundFeel } from './groundGait.ts';
import type { GirlGround } from './girlGround.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Chances } from '../core/random.ts';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const _yaw = new THREE.Quaternion();
const _roll = new THREE.Quaternion();
const smooth = (t: number): number => t * t * (3 - 2 * t);
const SAMPLE_EVERY = 0.25; // seconds between looks at the ground under her (the sampler walks every puddle)

/** A point on the ground. */
interface Flat { x: number, z: number }

/** The wind as windOn reads it, from what the game's wind gives: a field it hasn't is none of it, as windOn would read it. */
function windOf(w: unknown): { x: number, z: number, strength: number } | null {
  if (typeof w !== 'object' || w === null) return null;
  const num = (k: string): number => {
    const v: unknown = Reflect.get(w, k);
    return typeof v === 'number' ? v : 0;
  };
  return { x: num('x'), z: num('z'), strength: num('strength') };
}

/** What the mixin adds to her. */
export interface GaitMixin {
  readonly gaitP: typeof DEFAULT_GAIT_PARAMS;
  readonly gaitNow: GroundGait;
  puddleTurn(pos: Flat, desired: number, target: Flat): { turn: number, picking: number };
  stepGait(dt: number): boolean;
  poseDown(): void;
  getUpFromSlip(walking: boolean): void;
  endGait(): void;
  slipNext(caught: unknown): void;
  poseGait(dt: number): void;
}

/** The girl the methods are mixed into, as they read her. */
interface GaitGirl extends GaitMixin {
  chance: Chances;
  ground: GirlGround | null;
  gait: GroundGait | null;
  avoidSide: number;
  climb?: unknown;
  root: THREE.Object3D;
  heading: number;
  gaitLast?: Flat | null;
  gaitSampleIn?: number;
  gaitFeel?: GroundFeel | null;
  gaitPicking?: number;
  jogging: boolean;
  params: { slipCatch?: number };
  world: { heightAt(x: number, z: number): number, standAt?(x: number, z: number): number | null | undefined };
  rig: Pick<CharacterRig, 'bones' | 'play' | 'setTimeScale' | 'rotateAboutRootAxis'>;
  carrying?: unknown;
  cup?: unknown;
  warmingAt?: unknown;
  fsm: { is(...states: string[]): boolean };
  react(type: string, opts?: { force?: boolean, strength?: number }): unknown;
}

export const gaitMethods: GaitMixin & ThisType<GaitGirl> = {
  /** Her gait's tuning: the game's shared copy, or the defaults in a test. */
  get gaitP() {
    return this.ground?.params ?? DEFAULT_GAIT_PARAMS;
  },

  /** Her walk on the ground (groundGait.js), made the first time it's wanted (a stand-in girl in a test has none). */
  get gaitNow() {
    return (this.gait ??= new GroundGait(this.chance('gait')));
  },

  /**
   * The turn that takes her round a puddle in her way (walkToward adds it to the heading she wants), and how close it is. `desired`
   * the heading to where she's going next, `target` the end of the walk.
   */
  puddleTurn(pos, desired, target) {
    const ground = this.ground;
    const puddles = ground?.puddles?.();
    if (!ground || !puddles?.length) return { turn: 0, picking: 0 };
    return puddleDodge(pos, desired, target, puddles, ground.water ?? 1.4, this.gaitP, this.avoidSide);
  },

  /**
   * Each frame she walks, before she moves: what the ground and the wind are doing to her walk, and a step that slips. Returns true
   * while she's down from a slip, so she doesn't walk on.
   */
  stepGait(dt) {
    if (this.climb) return false; // over a gate: no steps on the ground to slip on (companionClimbing.js)
    const p = this.gaitP;
    const pos = this.root.position;
    const moved = this.gaitLast ? Math.hypot(pos.x - this.gaitLast.x, pos.z - this.gaitLast.z) : 0;
    this.gaitLast = { x: pos.x, z: pos.z };
    if ((this.gaitSampleIn = (this.gaitSampleIn ?? 0) - dt) <= 0 && this.ground) {
      this.gaitSampleIn = SAMPLE_EVERY;
      const g = this.ground.at(pos.x, pos.z, this.heading);
      this.gaitFeel = groundFeel(g.shares, g, p);
    }
    const wind = windOf(this.ground?.wind?.());
    const gait = this.gaitNow;
    const wasDown = gait.down; // only a fall changed her clip; a caught slip leaves her stride as it was
    const ev = gait.update(dt, {
      feel: this.gaitFeel ?? { rough: 0, slippery: 0 },
      wind: wind ? windOn(this.heading, wind, p) : null,
      picking: this.gaitPicking ?? 0,
      moved: moved < 3 ? moved : 0, // a jump (put somewhere) isn't a step
      jogging: this.jogging,
      catches: this.params.slipCatch ?? 0.7,
    }, p);
    if (ev?.slip) {
      // Arms flung out and her weight thrown back, either way; a slip she doesn't catch then takes her down.
      this.react('slip', { force: true, strength: ev.slip.caught ? 1 : 1.3 });
      if (!ev.slip.caught) this.rig.play('Idle', { fade: 0.15 });
    }
    if (gait.down) {
      this.poseDown();
      return true;
    }
    if (wasDown && !gait.slip) this.getUpFromSlip(true);
    return false;
  },

  /** Down on her side from a slip, where she is: rolled over onto the ground, a moment there, and rolled back up. */
  poseDown() {
    const slip = this.gait?.slip;
    const ph = slipPhase(slip, this.gaitP);
    if (!slip || !ph) return;
    const k = ph.phase === 'down' ? smooth(ph.k) : ph.phase === 'lie' ? 1 : 1 - smooth(ph.k);
    const ground = this.world.standAt?.(this.root.position.x, this.root.position.z) ?? this.world.heightAt(this.root.position.x, this.root.position.z);
    this.root.position.y = ground + 0.18 * k;
    _yaw.setFromAxisAngle(UP, this.heading);
    _roll.setFromAxisAngle(AXIS_Z, slip.side * (Math.PI / 2) * 0.95 * k);
    this.root.quaternion.copy(_yaw).multiply(_roll);
    this.rig.setTimeScale(1);
  },

  /** Back on her feet after going down: upright, and walking again if she's still on her way (`walking`). */
  getUpFromSlip(walking) {
    this.root.rotation.set(0, this.heading, 0);
    const { x, z } = this.root.position;
    this.root.position.y = this.world.standAt?.(x, z) ?? this.world.heightAt(x, z); // on her feet, not where she lay
    if (walking) this.rig.play('Walking', { fade: 0.25 });
  },

  /** The walk's over (she got there, or something took her off it): stood up straight, whatever a slip had done. */
  endGait() {
    this.gaitLast = null;
    if (this.gait?.down) {
      this.gait.slip = null;
      this.getUpFromSlip(false);
    }
  },

  /** The debug panel and console: her next step slips, and she catches it (`caught`) or goes down. */
  slipNext(caught) {
    this.gaitNow.forced = !!caught;
  },

  /** A rig poser: her arms out, hunched into the wind, leaning into it and her head down, as the ground and the air ask. */
  poseGait(dt) {
    if (!this.fsm.is('walking')) this.gaitNow.relax(dt, this.gaitP);
    const n = this.gaitNow.now;
    if (n.arms < 0.005 && n.hunch < 0.005 && Math.abs(n.lean) < 0.005 && n.head < 0.005) return;
    const rig = this.rig;
    const b = rig.bones;
    if (!b.Spine2 || !b.Neck) return;
    // Arms held out from her sides for balance, the elbows a little bent (not with her hands full); a hunch over from the chest, a lean
    // into a side wind, head down.
    const arms = this.carrying || this.cup || this.warmingAt || this.climb ? 0 : n.arms; // her hands on a gate's top bar too
    rig.rotateAboutRootAxis(b.LeftArm, AXIS_Z, arms);
    rig.rotateAboutRootAxis(b.RightArm, AXIS_Z, -arms);
    rig.rotateAboutRootAxis(b.LeftForeArm, AXIS_X, -0.4 * arms);
    rig.rotateAboutRootAxis(b.RightForeArm, AXIS_X, -0.4 * arms);
    rig.rotateAboutRootAxis(b.Spine2, AXIS_X, n.hunch);
    if (b.Spine1) rig.rotateAboutRootAxis(b.Spine1, AXIS_Z, -n.lean); // a positive turn about her front tips her top to her right
    rig.rotateAboutRootAxis(b.Neck, AXIS_X, n.head + 0.4 * n.hunch);
  },
};
