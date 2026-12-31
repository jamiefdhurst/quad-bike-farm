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
const _from = new THREE.Vector3();
const _way = new THREE.Vector3();
const _across = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _bones: (THREE.Object3D | null)[] = [];
const _saved = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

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
function shortfall(rig: GripRig, arms: readonly GripArm[], targets: readonly (THREE.Vector3 | null)[], slack: number): number {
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
 * `gripLeanMax` and `gripShoulderMax` (companionParams.js) let her. `way` is the way she slides and leans, in her parent's frame: her own forward unless
 * she sits turned from it (side-saddle, reaching for her friend). Returns how much of the most it took, 0 to 1. Makes nothing each frame.
 */
export function reachForGrips(rig: GripRig, arms: readonly GripArm[], targets: readonly (THREE.Vector3 | null)[], k = 1, p: GripParams = DEFAULT_COMPANION_PARAMS, way: THREE.Vector3 | null = null): number {
  const b: Partial<Record<string, THREE.Object3D>> = rig.bones;
  undoSlide(rig);
  const spine = b.Spine;
  if (!spine || k <= 0.001) return 0;
  rig.root.updateMatrixWorld(true);
  if (shortfall(rig, arms, targets, p.gripSlack) <= 0) return 0;
  _bones[0] = spine;
  for (let i = 0; i < arms.length; i++) _bones[i + 1] = b[arms[i].arm]?.parent ?? null;
  for (let i = 0; i <= arms.length; i++) {
    const o = _bones[i];
    if (o) _saved[i].copy(o.quaternion);
  }
  _from.copy(rig.root.position);
  if (way) _way.copy(way).normalize();
  else _way.copy(AXIS_Z).applyQuaternion(rig.root.quaternion); // her forward, in her parent's frame
  // Leaning that way is a turn about what is across it, in her own frame.
  if (way) _across.crossVectors(AXIS_Y, _a.copy(_way).applyQuaternion(_turn.copy(rig.root.quaternion).invert())).normalize();
  else _across.copy(AXIS_X);
  let lo = 0;
  let hi = 1;
  reachBy(rig, arms, 1, p);
  if (shortfall(rig, arms, targets, p.gripSlack) > 0) lo = 1; // as far as she goes, and the arms do what they can from there
  else {
    for (let i = 0; i < STEPS; i++) {
      const mid = (lo + hi) / 2;
      reachBy(rig, arms, mid, p);
      if (shortfall(rig, arms, targets, p.gripSlack) > 0) lo = mid;
      else hi = mid;
    }
    lo = hi;
  }
  reachBy(rig, arms, lo * k, p);
  if (lo * k > 0) {
    const slide = (rig.gripSlide ??= { from: new THREE.Vector3(), to: new THREE.Vector3(), on: true });
    slide.from.copy(_from);
    slide.to.copy(rig.root.position);
    slide.on = true;
  }
  return lo;
}

/** Her body `e` of the way into the most of the reach, from how she sat (`_from`, `_saved`), the way it goes (`_way`, `_across`). */
function reachBy(rig: GripRig, arms: readonly GripArm[], e: number, p: GripParams): void {
  const b: Partial<Record<string, THREE.Object3D>> = rig.bones;
  for (let i = 0; i <= arms.length; i++) _bones[i]?.quaternion.copy(_saved[i]);
  rig.root.position.copy(_from).addScaledVector(_way, e * p.gripSlideMax);
  rig.root.updateMatrixWorld(true);
  const spine = _bones[0];
  if (e > 0 && spine) {
    rig.rotateAboutRootAxis(spine, _across, e * p.gripLeanMax);
    for (let i = 0; i < arms.length; i++) {
      const clav = _bones[i + 1];
      if (!clav || clav === b.Spine2 || clav === b.Spine1) continue; // no shoulder bone of its own
      // Forward (about her up) and a touch down, as a shoulder rolls forward reaching.
      rig.rotateAboutRootAxis(clav, AXIS_Y, -arms[i].side * e * p.gripShoulderMax);
      rig.rotateAboutRootAxis(clav, AXIS_Z, -arms[i].side * e * p.gripShoulderMax * 0.3);
    }
  }
  rig.root.updateMatrixWorld(true);
}
