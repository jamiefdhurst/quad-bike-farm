// Her reactions with her body (reactions.js says which and when): a flinch, a step back, hands over her ears or her mouth, a cheer, a wave at someone going by, and
// turning away from smoke. Mixed into Companion; poseReacting runs as the last rig poser, so a reaction shows over whatever else she's
// doing with her arms.
import * as THREE from 'three';
import { REACTIONS, reactionTo, reactionWeight, mayInterrupt } from './reactions.ts';
import { headingTo, type NoticeIn } from './attention.ts';
import { rotateBoneWorld, solveTwoBone } from './armIK.ts';
import type { CompanionParams } from './companionParams.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Chances } from '../core/random.ts';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const ARMS = [
  { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand', clavicle: 'LeftShoulder' },
  { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand', clavicle: 'RightShoulder' },
];
const _at = new THREE.Vector3();
const _head = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _held = new THREE.Quaternion();
// Where each hand and elbow is before she hunches with someone in front of her or her hands on the bars, for her to keep hold.
const HELD = ARMS.map(() => ({ wrist: new THREE.Vector3(), elbow: new THREE.Vector3(), turn: new THREE.Quaternion() }));
const HOLD_SECONDS = 0.15; // how soon her hands are down again if somebody gets on in front of her, or she takes the bars, as she starts
const CLOSE_HUNCH = 0.25; // how much of her hunch there is room for behind somebody: any more puts her helmet in theirs

/** A point in the world, its height left out where it doesn't matter. */
interface From { x: number, y?: number, z: number }

/** The reaction under way: its type, seconds in, where the thing is, how big, and how far she keeps her hands where they are (0..1) and stays off whoever is in front (0..1). */
export interface Reacting { type: string, t: number, from: { x: number, y: number, z: number } | null, strength: number, hold: number, close: number }

/** What the mixin adds to her. */
export interface ReactingMixin {
  react(type: string, opts?: { from?: From | null, strength?: number, force?: boolean }): boolean;
  mayReact(type: string): boolean;
  reactToNotice(n: NoticeIn): void;
  updateReaction(dt: number): void;
  readonly reactingText: string;
  poseReacting(): void;
}

/** The girl the methods are mixed into, as they read her. */
interface ReactingGirl extends ReactingMixin {
  chance: Chances;
  reaction: Reacting | null;
  reactTurn: number | null;
  params: CompanionParams;
  root: THREE.Object3D;
  scene: THREE.Object3D;
  rig: Pick<CharacterRig, 'bones' | 'rotateAboutRootAxis'>;
  fsm: { is(...states: string[]): boolean };
  quad?: { unit?: { id: string } | null } | null;
  voice?: { dark?: number, onDarkStartle?(type: string): void } | null;
  seatKind?: string | null;
  climb?: unknown;
  attempt?: unknown;
  lowLook?: unknown;
  carrying?: unknown;
  cup?: unknown;
  pat?: unknown;
  warmingAt?: unknown;
  donning?: unknown;
  behindSomeone?: boolean;
  atControls?: boolean;
  waitHands?(): boolean;
  jumpBack(from: From): void;
  waveOff(seconds: number): void;
  attend(point: { x: number, y: number, z: number }, opts?: { weight?: number, seconds?: number }): void;
}

export const reactingMethods: ReactingMixin & ThisType<ReactingGirl> = {
  /**
   * Reacts with her body now: `type` one of REACTIONS, `from` where the thing is ({ x, y, z }: she steps back from it, turns away
   * from it), `strength` how big (1 usual). Something stronger already under way wins unless `force`. Returns whether she did.
   */
  react(type, { from = null, strength = 1, force = false } = {}) {
    if (!REACTIONS[type] || !this.mayReact(type)) return false;
    if (!force && !mayInterrupt(type, this.reaction)) return false;
    this.reaction = { type, t: 0, from: from ? { x: from.x, y: from.y ?? 0, z: from.z } : null, strength, hold: this.behindSomeone || this.atControls ? 1 : 0, close: this.behindSomeone ? 1 : 0 };
    if (type === 'stepBack' && from) this.jumpBack(from);
    if (type === 'turnAway') this.waveOff(REACTIONS.turnAway.seconds - 0.6);
    return true;
  },

  /**
   * Whether she's free to do this reaction now. 'any' (a flinch) she can do anywhere; 'feet' (a step back, turning away) needs her
   * stood or walking; 'hands' needs her hands free too: not driving, holding on behind you, carrying, warming them, starting a quad, putting her helmet on, or on her phone or a seat.
   */
  mayReact(type) {
    const needs = REACTIONS[type]?.needs;
    if (!needs) return false;
    if (needs === 'any') return true;
    if (this.climb) return false; // on a gate, her hands on the top bar and her feet off the ground (companionClimbing.js)
    const onFoot = this.root.parent === this.scene && this.fsm.is('idle', 'walking', 'pranking');
    if (needs === 'feet') return onFoot && !this.attempt && !this.lowLook; // not down by a wheel (companionLowLook.js)
    if (this.carrying || this.cup || this.pat || this.warmingAt || this.attempt || this.donning || this.lowLook || this.waitHands?.()) return false;
    return onFoot || this.fsm.is('resting', 'onTrailer') || (this.fsm.is('seated') && this.seatKind === 'rack');
  },

  /** Told of a notice (attention.js): whether it makes her move (reactions.js), and if so she does. */
  reactToNotice(n) {
    const at = this.root.getWorldPosition(_at);
    const own = this.root.parent !== this.scene && !!this.quad?.unit && n.key === this.quad.unit.id;
    const dark = this.voice?.dark ?? 0;
    const ctx = { distance: Math.hypot(n.x - at.x, n.z - at.z), own, can: (t: string) => this.mayReact(t), current: this.reaction, dark };
    const r = reactionTo(n, ctx, this.params, this.chance('reaction'));
    if (r && this.react(r.type, r) !== false) this.voice?.onDarkStartle?.(r.type);
  },

  /** Each frame: the reaction's clock, and turning her face away from smoke while she does. */
  updateReaction(dt) {
    const r = this.reaction;
    this.reactTurn = null;
    if (!r) return;
    r.t += dt;
    // Eased in if it comes to that part-way, and kept to the end of it: her hands don't fly up as whoever it was gets off.
    if (this.behindSomeone) r.close = Math.min(1, r.close + dt / HOLD_SECONDS);
    if (r.close > 0 || this.atControls) r.hold = Math.min(1, r.hold + dt / HOLD_SECONDS);
    if (r.t >= REACTIONS[r.type].seconds) {
      this.reaction = null;
      return;
    }
    if (r.type === 'turnAway' && r.from) {
      const at = this.root.getWorldPosition(_at);
      const away = headingTo(r.from.x, r.from.z, at.x, at.z);
      this.reactTurn = away;
      this.attend({ x: at.x + Math.sin(away) * 6, y: at.y + 1.2, z: at.z + Math.cos(away) * 6 }, { weight: 4 });
    }
  },

  /** What the reaction is (for the debug panel and the console). */
  get reactingText() {
    const r = this.reaction;
    return r ? `${r.type}, ${r.t.toFixed(1)} of ${REACTIONS[r.type].seconds} s` : 'nothing';
  },

  /** The reaction's pose, over whatever else she's doing. Runs as the last rig poser. */
  poseReacting() {
    const r = this.reaction;
    if (!r) return;
    let k = reactionWeight(r.type, r.t) * Math.min(1.2, r.strength ?? 1);
    if (k < 0.01) return;
    const rig = this.rig;
    const b = rig.bones;
    if (!b.Spine2 || !b.Head) return;
    const p = this.params;
    if (r.type === 'flinch' || r.type === 'stepBack') {
      // Hunched forward, shoulders up, head down (and on a flinch, her hands up in front of her: placed below).
      const f = k * p.reactFlinch * (r.type === 'stepBack' ? 0.6 : 1);
      // Sat behind you or her friend there is no room for her hands: they went up through whoever it was. She holds on instead, and with
      // her hands on the bars or a wheel she keeps them there: driving, she let go of both.
      const hold = r.type === 'flinch' ? r.hold : r.close;
      const bent = f * (1 - (1 - CLOSE_HUNCH) * r.close);
      if (hold > 0) for (let i = 0; i < ARMS.length; i++) {
        b[ARMS[i].hand].getWorldPosition(HELD[i].wrist);
        b[ARMS[i].hand].getWorldQuaternion(HELD[i].turn);
        b[ARMS[i].fore].getWorldPosition(HELD[i].elbow);
      }
      rig.rotateAboutRootAxis(b.Spine2, AXIS_X, 0.18 * bent);
      for (const a of ARMS) rig.rotateAboutRootAxis(b[a.clavicle], AXIS_Z, a.side * 0.15 * bent);
      rig.rotateAboutRootAxis(b.Neck, AXIS_X, 0.15 * bent);
      if (hold > 0) for (let i = 0; i < ARMS.length; i++) {
        const { hand, arm, fore } = ARMS[i];
        solveTwoBone(b[arm], b[fore], b[hand], HELD[i].wrist, HELD[i].elbow);
        rotateBoneWorld(b[hand], _turn.copy(HELD[i].turn).multiply(b[hand].getWorldQuaternion(_held).invert()));
      }
      if (r.type === 'stepBack' || hold >= 1) return;
      k *= 1 - hold;
    }
    if (r.type === 'slip') {
      // A foot gone from under her (groundGait.js): both arms flung out and up (not with her hands full), her weight thrown back, her head up.
      if (!this.carrying && !this.cup && !this.warmingAt) for (const a of ARMS) {
        rig.rotateAboutRootAxis(b[a.arm], AXIS_Z, a.side * 1.15 * k);
        rig.rotateAboutRootAxis(b[a.fore], AXIS_X, -0.5 * k);
      }
      rig.rotateAboutRootAxis(b.Spine2, AXIS_X, -0.2 * k);
      rig.rotateAboutRootAxis(b.Neck, AXIS_X, -0.12 * k);
      return;
    }
    if (r.type === 'leanIn') {
      // Bent forward at the waist and the neck to look closer, arms as they were (attention turns her head to the part).
      rig.rotateAboutRootAxis(b.Spine2, AXIS_X, 0.32 * k);
      rig.rotateAboutRootAxis(b.Neck, AXIS_X, 0.18 * k);
      return;
    }
    if (r.type === 'turnAway') {
      rig.rotateAboutRootAxis(b.Spine2, AXIS_X, -0.08 * k); // leaning back from it (the waving hand is poseWaving's)
      return;
    }
    if (r.type === 'wipeHands') {
      // Black hands (#187): bent a little at the waist, looking down at them, both hands wiped down the fronts of her thighs (below).
      rig.rotateAboutRootAxis(b.Spine2, AXIS_X, 0.1 * k);
      rig.rotateAboutRootAxis(b.Neck, AXIS_X, 0.28 * k);
    }
    if (r.type === 'wave') {
      // Her right hand up beside her head, swinging from side to side; the left hangs as it was.
      const root = this.root;
      root.updateMatrixWorld(true);
      const head = root.worldToLocal(b.Head.getWorldPosition(_head));
      const shoulder = root.worldToLocal(b.RightArm.getWorldPosition(_shoulder));
      const swing = Math.sin(r.t * 9);
      _target.set(shoulder.x - 0.2 + 0.09 * swing, head.y + 0.16, shoulder.z + 0.12);
      _pole.set(shoulder.x - 0.45, shoulder.y - 0.15, shoulder.z - 0.05);
      root.localToWorld(_target);
      root.localToWorld(_pole);
      solveTwoBone(b.RightArm, b.RightForeArm, b.RightHand, _target, _pole, Math.min(1, k));
      return;
    }
    if (r.type === 'pose' || r.type === 'palm') {
      // One hand: on her right hip with her head tilted (pose), or flat up in front of her face (palm). The left hangs as it was.
      const root = this.root;
      root.updateMatrixWorld(true);
      const head = root.worldToLocal(b.Head.getWorldPosition(_head));
      const shoulder = root.worldToLocal(b.RightArm.getWorldPosition(_shoulder));
      if (r.type === 'pose') {
        _target.set(shoulder.x - 0.1, shoulder.y - 0.42, shoulder.z + 0.04);
        _pole.set(shoulder.x - 0.55, shoulder.y - 0.3, shoulder.z - 0.1);
        rig.rotateAboutRootAxis(b.Neck, AXIS_Z, 0.14 * k);
      } else {
        _target.set(shoulder.x + 0.2, head.y - 0.03, head.z + 0.26 + 0.03 * Math.sin(r.t * 8));
        _pole.set(shoulder.x - 0.3, shoulder.y - 0.25, shoulder.z + 0.1);
      }
      root.localToWorld(_target);
      root.localToWorld(_pole);
      solveTwoBone(b.RightArm, b.RightForeArm, b.RightHand, _target, _pole, Math.min(1, k));
      return;
    }
    if (r.type === 'face') rig.rotateAboutRootAxis(b.Neck, AXIS_Z, 0.18 * k * Math.sin(r.t * 6)); // head wobbling, hands in below
    // The rest place both hands, in her own frame: x to her left, y up, z forward. The targets are the wrists, and the fingers reach
    // on past them, so a hand meant to be at her middle is aimed short of it or the arms cross.
    const root = this.root;
    root.updateMatrixWorld(true);
    const head = root.worldToLocal(b.Head.getWorldPosition(_head));
    const swing = Math.sin(r.t * 10);
    for (const a of ARMS) {
      if (!b[a.arm] || !b[a.fore] || !b[a.hand]) continue;
      const shoulder = root.worldToLocal(b[a.arm].getWorldPosition(_shoulder));
      const s = a.side;
      if (r.type === 'flinch') {
        // Hands up in front of her chest, palms out, as if to fend it off.
        _target.set(shoulder.x - s * 0.02, shoulder.y - 0.04, shoulder.z + 0.3);
        _pole.set(shoulder.x + s * 0.25, shoulder.y - 0.45, shoulder.z);
      } else if (r.type === 'face') {
        // Hands out beside her cheeks, wiggling.
        _target.set(head.x + s * (0.2 + 0.03 * swing), head.y - 0.04 + 0.03 * swing, head.z + 0.06);
        _pole.set(shoulder.x + s * 0.35, shoulder.y - 0.2, shoulder.z + 0.1);
      } else if (r.type === 'coverEars') {
        _target.set(head.x + s * 0.12, head.y + 0.05, head.z + 0.03);
        _pole.set(shoulder.x + s * 0.3, shoulder.y - 0.2, shoulder.z + 0.3);
      } else if (r.type === 'gasp') {
        _target.set(head.x + s * 0.08, head.y - 0.03, head.z + 0.13);
        _pole.set(shoulder.x + s * 0.15, shoulder.y - 0.3, shoulder.z + 0.1);
      } else if (r.type === 'wipeHands') {
        // Palms flat on the fronts of her thighs, stroked down and up; the elbows out and back.
        // The wrists straight below her shoulders, out over the middle of each thigh: the fingers carry on inwards past them, and
        // aimed any further in her hands met at her middle.
        _target.set(shoulder.x + s * 0.03, shoulder.y - 0.52 + 0.06 * Math.sin(r.t * 7), shoulder.z + 0.13);
        _pole.set(shoulder.x + s * 0.3, shoulder.y - 0.3, shoulder.z - 0.25);
      } else if (p.reactCheerArms >= 0.5) {
        // Arms up and pumping.
        _target.set(shoulder.x + s * 0.28, shoulder.y + 0.5 * p.reactCheerArms + 0.04 * swing, shoulder.z + 0.1);
        _pole.set(shoulder.x + s * 0.5, shoulder.y, shoulder.z - 0.1);
      } else {
        // A clap in front of her chest, hands meeting and parting.
        _target.set(s * (0.1 + 0.07 * Math.abs(swing)), shoulder.y - 0.06, shoulder.z + 0.34);
        _pole.set(shoulder.x + s * 0.3, shoulder.y - 0.35, shoulder.z);
      }
      root.localToWorld(_target);
      root.localToWorld(_pole);
      solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, _pole, Math.min(1, k));
    }
  },
};
