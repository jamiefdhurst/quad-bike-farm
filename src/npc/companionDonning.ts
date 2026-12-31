import * as THREE from 'three';
import { solveTwoBone } from './armIK.ts';
import { donPose, donLength, DON_LABELS, type DonParams, type DonPose } from './helmetDon.ts';
import { HELMET_LOOKS } from './helmetModel.ts';
import type { CharacterRig } from './characterRig.ts';

// Her putting her helmet on (#196): both hands on it as she lifts it over her head, then at her chin for the strap, then at her goggles
// (helmetDon.js says where, and when). As Companion methods, mixed in by companion.js. The game starts it when her helmet goes on her head
// (game.syncHelmets) and moves the helmet itself (npc/helmetView.ts); this poses her arms to it.

const _rim = new THREE.Vector3();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const ARMS = [
  { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand' },
  { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand' },
];

const WIDE = { out: 0.25, back: 0.2 }; // m her hands go out and back on their way from somebody close in front of her to her helmet, and down again

const NEAR = { out: -0.125, back: 0 }; // and the hand beside them as she sits side-saddle: in across the front of her, as out it was in their head
const CLOSE_SECONDS = 0.3; // and how long she takes to bring the helmet back from in front of her when somebody gets on there

/** Her putting it on: how far through, the headgear's timings, how she wears her goggles, and how far (0..1) she does it as with somebody close in front. */
export interface Donning { t: number, params: DonParams, goggles: string, close: number }

/** What the mixin adds to her. */
export interface DonningMixin {
  startDonning(params: DonParams, goggles: string | null | undefined): void;
  helmetOnHead(worn: boolean, params: DonParams): DonPose | null;
  donPose(): DonPose | null;
  donText(): string | undefined;
  poseDonning(dt: number): void;
}

/** The girl the methods are mixed into, as they read her. */
interface DonningGirl extends DonningMixin {
  donning: Donning | null;
  talkHands: unknown;
  pointing?: { talk?: unknown } | null;
  helmetWasOn?: boolean;
  helmetAnchor?: THREE.Object3D | null;
  behindSomeone?: boolean;
  sideAngle: number;
  character: { id: string };
  rig: Pick<CharacterRig, 'bones'>;
  root: THREE.Object3D;
  setUnderHelmet(on: boolean): void;
}

export const donningMethods: DonningMixin & ThisType<DonningGirl> = {
  /** Starts putting her helmet on. `params`: the headgear params (its timings); `goggles`: 'down' or 'up', how she wears them. */
  startDonning(params, goggles) {
    this.donning = { t: 0, params, goggles: goggles ?? 'up', close: this.behindSomeone ? 1 : 0 };
    // Her head stays still while she does it (updateAttention counts it as her head being posed), so her hands find the strap and goggles.
    this.talkHands = null; // her hands are on the helmet, not going with what she says
    if (this.pointing?.talk) this.pointing = null;
  },

  /**
   * Each frame from game.syncHelmets: whether her helmet is on her head. Just gone on, she starts putting it on (not on the first frame after
   * a load, when it was on already); taken off, she stops. Her ponytail comes out under the back of it. `params`: the headgear params.
   * Returns donPose() for the helmet view.
   */
  helmetOnHead(worn, params) {
    this.setUnderHelmet(worn);
    if (worn && this.helmetWasOn === false) this.startDonning(params, HELMET_LOOKS[this.character.id]?.goggles);
    if (!worn) this.donning = null;
    this.helmetWasOn = worn;
    return this.donPose();
  },

  /** helmetDon.js's pose for where she is in putting it on, or null when she isn't. */
  donPose() {
    const d = this.donning;
    return d ? donPose(d.t, d.params, d.goggles, d.close) : null;
  },

  /** What the debug panel and the console say about it. */
  donText() {
    const pose = this.donPose();
    return pose?.step ? DON_LABELS[pose.step] : 'not putting it on';
  },

  /** Both arms up to the helmet, her chin or her goggles while she puts it on. Runs as a rig poser. */
  poseDonning(dt) {
    const d = this.donning;
    if (!d) return;
    d.t += dt;
    if (this.behindSomeone) d.close = Math.min(1, d.close + dt / CLOSE_SECONDS); // they got on as she did it
    if (d.t >= donLength(d.params) || !this.helmetAnchor) {
      this.donning = null;
      return;
    }
    const pose = donPose(d.t, d.params, d.goggles, d.close);
    if (pose.k < 0.01) return;
    const b = this.rig.bones;
    const root = this.root;
    root.updateMatrixWorld(true);
    // In her own frame: x to her left, y up, z forward, from the middle of the helmet's rim wherever it is now.
    root.worldToLocal(this.helmetAnchor.getWorldPosition(_rim));
    const wide = d.close * (1 - pose.k); // round the head of whoever is in front, not through it
    const near = Math.abs(this.sideAngle) > 0.3 ? -Math.sign(this.sideAngle) : 0; // side-saddle they are beside her: that arm goes up in front of her
    for (const a of ARMS) {
      const way = near === a.side ? NEAR : WIDE;
      _target.set(_rim.x + a.side * (pose.hand.x + way.out * wide), _rim.y + pose.hand.y, _rim.z + pose.hand.z - way.back * wide);
      root.localToWorld(_target);
      root.worldToLocal(b[a.arm].getWorldPosition(_shoulder));
      // Elbows out to the sides and down, holding it up; at the strap, down under her hands, or her forearms come across her face.
      if (pose.step === 'strap') _pole.set(_shoulder.x + a.side * 0.2, _shoulder.y - 0.6, _shoulder.z + 0.1);
      else _pole.set(_shoulder.x + a.side * 0.45, _shoulder.y - 0.2, _shoulder.z - 0.1);
      root.localToWorld(_pole);
      solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, _pole, pose.k);
    }
  },
};
