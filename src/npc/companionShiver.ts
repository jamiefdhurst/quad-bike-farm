// A soaked girl shivering on the move (#608): coldShiver.js says how much, this lays it on her. Mixed into Companion; poseShiver runs as
// a rig poser straight after her gait's (companionGait.js) and before the pillion pose, the bars and everything else that places her
// hands, so they reach for where they were going from her hunched, shaking shoulders and stay on the grips or the rails. Reactions
// pose last, over it. Cheap: a few turns a frame while she is cold, nothing at all once it has eased out.
import * as THREE from 'three';
import { ColdShiver, shiverShare, shiverAmounts } from './coldShiver.ts';
import { DEFAULT_SOAK_PARAMS, type SoakParams } from './soaking.ts';
import type { CharacterRig } from './characterRig.ts';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const _a = {};
const HANDOVER = 5; // times as quick to ease out when the standing shiver idle or a fall takes over

/** A fixed offset per girl, so the two don't shake in step. */
const phaseOf = (id = ''): number => [...id].reduce((s, ch) => s + ch.charCodeAt(0), 0) * 0.7;

/** What the mixin adds to her. */
export interface ShiverMixin {
  readonly shiver: ColdShiver;
  readonly shiverNow: number;
  poseShiver(dt: number): void;
}

/** The girl the methods are mixed into, as they read her. */
interface ShiverGirl extends ShiverMixin {
  coldShiver?: ColdShiver | null;
  soakParams?: SoakParams | null;
  standingIdles?: { name: string | null } | null;
  gait?: { down?: unknown } | null;
  fsm: { is(...states: string[]): boolean };
  soaked?: { cold: number } | null;
  rig: Pick<CharacterRig, 'bones' | 'rotateAboutRootAxis'>;
  shiverPhase?: number;
  character?: { id: string } | null;
}

export const shiverMethods: ShiverMixin & ThisType<ShiverGirl> = {
  /** Her shiver, made the first time it's wanted (a stand-in girl in a test has none). */
  get shiver() {
    return (this.coldShiver ??= new ColdShiver());
  },

  /** How much she is shivering on the move now, 0..1 (the Girls tab and the console). */
  get shiverNow() {
    return this.coldShiver?.k ?? 0;
  },

  /** A rig poser: her upper back over, shoulders up, head down and a tremor through her, by how cold the rain has made her. */
  poseShiver(dt) {
    const p = this.soakParams ?? DEFAULT_SOAK_PARAMS;
    // Stood about shivering she has her arms wrapped round herself already (the `shiver` idle); down on the ground it isn't worth it.
    const elsewhere = this.standingIdles?.name === 'shiver' || this.gait?.down || this.fsm.is('thrown');
    const cold = this.soaked?.cold ?? 0;
    if (!this.coldShiver && cold <= p.shiverFrom) return; // never been cold: nothing to do
    // Handed over to the idle quickly, as that eases in over `idlePoseBlend`, so the two hunches overlap for a moment at most.
    const k = this.shiver.update(dt, elsewhere ? 0 : shiverShare(cold, p), p, elsewhere ? HANDOVER : 1);
    if (k <= 0) return;
    const rig = this.rig;
    const b = rig.bones;
    if (!b.Spine1 || !b.Spine2 || !b.Neck) return;
    const a = shiverAmounts(k, this.shiver.t, (this.shiverPhase ??= phaseOf(this.character?.id)), p, _a);
    rig.rotateAboutRootAxis(b.Spine1, AXIS_X, a.shakeX);
    rig.rotateAboutRootAxis(b.Spine1, AXIS_Z, a.shakeZ);
    rig.rotateAboutRootAxis(b.Spine2, AXIS_X, a.hunch);
    rig.rotateAboutRootAxis(b.Neck, AXIS_X, a.head);
    // Shoulders up and shaking, the arms turned back so they hang as they did rather than swinging out with them.
    const shrug = a.shrug + a.shakeShrug;
    const sides: [THREE.Object3D | undefined, THREE.Object3D | undefined, number][] = [[b.LeftShoulder, b.LeftArm, 1], [b.RightShoulder, b.RightArm, -1]];
    for (const [shoulder, arm, side] of sides) {
      if (!shoulder || !arm) continue;
      rig.rotateAboutRootAxis(shoulder, AXIS_Z, side * shrug);
      rig.rotateAboutRootAxis(arm, AXIS_Z, -side * shrug);
    }
  },
};
