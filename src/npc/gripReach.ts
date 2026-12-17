import * as THREE from 'three';
import { DEFAULT_COMPANION_PARAMS } from './companionParams.ts';

// Her reach to a quad's grips (#1638). The model's arms are short for its height (37 to 39 cm from shoulder to wrist) and a quad's grips
// are wide and well forward of her: sat at the Farm 300's bars her shoulders were 62 cm from where her wrists go, so the two-bone reach
// stopped 20 cm short and her hands hovered over the inner ends of the bars. Before her arms are reached, this slides her forward on the
// seat, leans her forward from the small of her back and brings her shoulders forward, all together and by as little as lets each wrist
// get there: found by halving, so a rider already close (stood up, over the bars) moves less, and one sat back downhill comes forward
// only as far as she must. Leaning alone took 43 degrees sat, a hunch; sliding forward as a rider sits near the front of a quad's seat
// takes most of it.

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const STEPS = 12; // halvings: the reach to within a fraction of a millimetre
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/** One arm's bones by name, and its side (1 her left). */
export interface GripArm { side: number, arm: string, fore: string, hand: string }

/** Her slide forward on the seat last frame: where her root was and where it went, while it is on. */
export interface GripSlide { from: THREE.Vector3, to: THREE.Vector3, on: boolean }

/** What the reach reads and keeps on her rig (npc/characterRig.ts). */
export interface GripRig {
  root: THREE.Object3D,
  bones: Record<string, THREE.Object3D>,
  armLengths?: Record<string, number>,
  gripSlide?: GripSlide,
  rotateAboutRootAxis(bone: THREE.Object3D, axis: THREE.Vector3, angle: number): void,
}

/** The numbers the reach goes by (companionParams.ts). */
export type GripParams = Pick<typeof DEFAULT_COMPANION_PARAMS, 'gripSlideMax' | 'gripLeanMax' | 'gripShoulderMax' | 'gripSlack'>;

/** Her arm's length, shoulder joint to wrist, in her own size, measured once per side and kept on the rig. */
function armLength(rig: GripRig, arm: GripArm): number {
  const scale = rig.root.getWorldScale(_a).x || 1;
  const lengths = (rig.armLengths ??= {});
  let length = lengths[arm.arm];
  if (length === undefined) {
    const b = rig.bones;
    b[arm.arm].getWorldPosition(_a);
    b[arm.fore].getWorldPosition(_b);
    b[arm.hand].getWorldPosition(_c);
    length = lengths[arm.arm] = (_a.distanceTo(_b) + _b.distanceTo(_c)) / scale;
  }
  return length * scale;
}

/** How much further than a straight-enough arm each wrist's target is, the most of the arms, in metres (<= 0 when both reach). */
function shortfall(rig: GripRig, arms: GripArm[], targets: (THREE.Vector3 | null)[], slack: number): number {
  let worst = -Infinity;
  for (let i = 0; i < arms.length; i++) {
    const target = targets[i];
    if (!target) continue;
    const d = rig.bones[arms[i].arm].getWorldPosition(_a).distanceTo(target);
    worst = Math.max(worst, d - armLength(rig, arms[i]) * slack);
  }
  return worst;
}

/** Takes last frame's slide off her root, if nothing has put it back on the seat since (the driving state does every frame). */
function undoSlide(rig: GripRig): void {
  const s = rig.gripSlide;
  if (!s?.on) return;
  s.on = false;
  if (rig.root.position.distanceToSquared(s.to) < 1e-12) rig.root.position.copy(s.from);
}

/**
 * Slides her forward, leans her and brings her shoulders forward until each arm can reach its target (world points, `targets[i]` for
 * `arms[i]`, each { side, arm, fore, hand } with `side` 1 for her left), by `k` (0 none, 1 all of it), as far as her `gripSlideMax`,
 * `gripLeanMax` and `gripShoulderMax` (companionParams.js) let her. Returns how much of the most it took, 0 to 1.
 */
export function reachForGrips(rig: GripRig, arms: GripArm[], targets: (THREE.Vector3 | null)[], k = 1, p: GripParams = DEFAULT_COMPANION_PARAMS): number {
  const b: Partial<Record<string, THREE.Object3D>> = rig.bones;
  undoSlide(rig);
  const spine = b.Spine;
  if (!spine || k <= 0.001) return 0;
  const bones = [spine, ...arms.map((a) => b[a.arm]?.parent ?? null)];
  const saved = bones.map((o) => o?.quaternion.clone());
  const from = rig.root.position.clone();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.root.quaternion); // her forward, in her parent's frame
  const apply = (e: number): void => {
    bones.forEach((o, i) => {
      const q = saved[i];
      if (o && q) o.quaternion.copy(q);
    });
    rig.root.position.copy(from).addScaledVector(forward, e * p.gripSlideMax);
    rig.root.updateMatrixWorld(true);
    if (e > 0) {
      rig.rotateAboutRootAxis(spine, AXIS_X, e * p.gripLeanMax);
      arms.forEach((a, i) => {
        const clav = bones[i + 1];
        if (!clav || clav === b.Spine2 || clav === b.Spine1) return; // no shoulder bone of its own
        // Forward (about her up) and a touch down, as a shoulder rolls forward reaching.
        rig.rotateAboutRootAxis(clav, AXIS_Y, -a.side * e * p.gripShoulderMax);
        rig.rotateAboutRootAxis(clav, AXIS_Z, -a.side * e * p.gripShoulderMax * 0.3);
      });
    }
    rig.root.updateMatrixWorld(true);
  };
  rig.root.updateMatrixWorld(true);
  if (shortfall(rig, arms, targets, p.gripSlack) <= 0) return 0;
  let lo = 0;
  let hi = 1;
  apply(1);
  if (shortfall(rig, arms, targets, p.gripSlack) > 0) lo = 1; // as far as she goes, and the arms do what they can from there
  else {
    for (let i = 0; i < STEPS; i++) {
      const mid = (lo + hi) / 2;
      apply(mid);
      if (shortfall(rig, arms, targets, p.gripSlack) > 0) lo = mid;
      else hi = mid;
    }
    lo = hi;
  }
  apply(lo * k);
  if (lo * k > 0) rig.gripSlide = { from, to: rig.root.position.clone(), on: true };
  return lo;
}
