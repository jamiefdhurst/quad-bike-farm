// Over a shut gate on foot (#191): gateClimb.js says which gate, which way and the moves; this runs one on her. Mixed into Companion.
// walkToward calls stepClimb first each frame: while a climb is under way it has her (her root moved along the move, her hands on the
// top bar through the rig's 'seat' frame, the sitting clip mixed in astride it), and it starts one when a shut gate is just ahead.
import * as THREE from 'three';
import { sampleMove } from './poseMoves.js';
import { gateAhead, climbStyle, climbPlan, GATE_MOVES, GateClimb, DEFAULT_CLIMB_PARAMS, CLIMB_PARAM_RANGES } from './gateClimb.js';
import { registerTuning, TUNE } from '../core/tuning.js';

const UP = new THREE.Vector3(0, 1, 0);
const _h = new THREE.Vector3();
const _s = new THREE.Vector3();
const STOOD = new THREE.Vector3(0, 0.9, 0); // her hips stood, for a stand-in girl in a test that has no measured ones

/** The climb's tuning both girls share, registered once (girlGround.js makes it with her walk's). */
export function makeClimbParams() {
  const params = { ...DEFAULT_CLIMB_PARAMS };
  registerTuning(TUNE.girlsMoving, 'Over a gate', params, CLIMB_PARAM_RANGES);
  return params;
}

export const climbMethods = {
  /** The climb's tuning: the game's shared copy, or the defaults in a test. */
  get climbP() {
    return this.ground?.climb ?? DEFAULT_CLIMB_PARAMS; // the game's, from girlGround.js
  },

  /** Whether her way on foot may go over a shut gate: not with something in her hands. */
  get mayClimb() {
    return !this.carrying && !this.carry && !this.cup;
  },

  /** What walkToward asks the field map for: a way over shut gates at the climb's cost, or none (round by the open ones). */
  climbRoute() {
    return this.mayClimb ? { climb: this.climbP.climbCost } : undefined;
  },

  /**
   * How far along `heading` the line of a shut gate she'll climb on her way to `via` is, within her probe's reach, or null. walkToward
   * looks for anything solid only that far, not at the gate itself, or she'd walk along it and never get to it.
   */
  gateInWay(heading, via) {
    if (!this.mayClimb) return null;
    const g = gateAhead(this.world?.fields?.gateways, this.root.position, heading, this.climbP, (this.params.probeDistance ?? 1.5) + 0.6, via);
    return g ? g.ahead : null;
  },

  /**
   * Each frame she walks: on with a climb under way, or (given `via`, where she's heading next) a new one at a shut gate she's walking
   * at with `via` beyond it. Returns true while a climb has her, so she doesn't walk on.
   */
  stepClimb(dt, via = null) {
    if (!this.climb) {
      if (!this.mayClimb || !via) return false;
      const ahead = gateAhead(this.world?.fields?.gateways, this.root.position, this.heading, this.climbP, this.climbP.reach, via);
      if (!ahead) return false;
      this.beginClimb(ahead);
    }
    // The gate swung open under her (you opened it): she gets down on whichever side she's nearer.
    if (!this.climb.plan.gap?.shut && this.climb.plan.gap) {
      this.endClimb(this.climb.k < 0.5);
      return false;
    }
    const done = this.climb.update(dt);
    this.placeClimb();
    if (done) this.endClimb();
    return true;
  },

  /** Starts going over the gate `ahead` (gateAhead): a vault if `style` says so or her `vaultChance` comes up, otherwise a climb. */
  beginClimb(ahead, style) {
    const random = this.climbRandom ?? Math.random;
    style ??= this.forceClimbStyle ?? climbStyle(this.params.vaultChance ?? 0, random);
    this.forceClimbStyle = null;
    const plan = climbPlan(ahead, style, random() < 0.5 ? 1 : -1, this.climbP);
    this.climb = new GateClimb(plan);
    this.climbsDone = (this.climbsDone ?? 0) + 1;
    this.lastClimb = style;
    // The top bar, as the frame her hands go in.
    const bar = (this.climbBar ??= new THREE.Object3D());
    bar.position.set(plan.cross.x, this.world.heightAt(plan.cross.x, plan.cross.z) + this.climbP.railHeight, plan.cross.z);
    bar.rotation.set(0, plan.heading, 0);
    bar.updateMatrixWorld(true);
    this.rig.poseSeat = bar;
    this.rig.play('Idle', { fade: 0.2 });
    this.rig.setTimeScale(1);
  },

  /** Her root along the move, so her hips are where the key says: from stood on the ground, up to the top bar's height, and down. */
  placeClimb() {
    const c = this.climb;
    const f = sampleMove(GATE_MOVES[c.plan.style], c.k, c.plan.side);
    const at = c.place(f);
    const ground = this.world.heightAt(at.x, at.z);
    const stand = this.standHips ?? STOOD;
    const hipsY = ground + stand.y + (c.plan.top - stand.y) * f.lift;
    const hips = _h.copy(stand).lerp(this.sitHips ?? stand, f.sit).applyAxisAngle(UP, at.heading);
    const standOff = _s.copy(stand).applyAxisAngle(UP, at.heading); // where the move's path is: her hips as she stands
    this.heading = at.heading;
    this.root.position.set(at.x - (hips.x - standOff.x), hipsY - hips.y, at.z - (hips.z - standOff.z));
    this.root.rotation.set(0, at.heading, 0);
    this.rig.mix('Idle', 'SitIdle', f.sit);
    this.rig.legSpread = (this.params.legSpread ?? 0.3) * f.spread;
    this.climbFrame = f;
  },

  /**
   * Down on the far side (`back`: the near side): walking on from there. Also when her walk is cut short part-way over, so she is never
   * left on the gate.
   */
  endClimb(back = false) {
    const c = this.climb;
    if (!c) return;
    this.climb = null;
    this.climbFrame = null;
    if (this.rig.poseSeat === this.climbBar) this.rig.poseSeat = null;
    this.rig.legSpread = 0;
    const end = back ? c.plan.start : c.plan.end; // back where she started, if the gate opened before she was half over
    this.root.position.set(end.x, this.world.heightAt(end.x, end.z), end.z);
    this.heading = c.plan.heading;
    this.root.rotation.set(0, this.heading, 0);
    this.lastPos?.copy(this.root.position);
    this.stuckTimer = 0;
    this.rig.play(this.fsm?.is('walking') ? 'Walking' : 'Idle', { fade: 0.2 });
  },
};
