import * as THREE from 'three';
import { bodyMesh, hairMask } from './outfit.ts';
import { drain, fitWornBeltSteps } from '../vehicle/detail/beltFit.ts';
import type { BeltShape, LaidRun, WornBeltEnds, WornBeltFit } from '../vehicle/detail/beltFit.ts';
import { WornBelt, beltShown, seatBeltWornGeometry } from '../vehicle/detail/belts.ts';
import type { BeltAnchors } from '../vehicle/detail/belts.ts';
import { SEAT_BELT_PARAMS } from '../vehicle/seatBelts.ts';

/** What a belt reads of the rig of the girl sat in it (characterRig.ts). */
export interface BeltRig {
  model: THREE.Object3D,
  root: THREE.Object3D,
  bones: Partial<Record<string, THREE.Object3D>>,
  outfitParts?: THREE.Object3D[],
  hoodIsUp?: boolean,
}

/** A seat's worn belt's run as buildSeatBelt keeps it on the belt (belts.ts): its ends, where its lap runs, and how far out it lies. */
type BeltRun = BeltAnchors & WornBeltEnds & { out: number };

/** Her pose when a lay began: the belt's frame and each bone's place. */
interface LayPose { frame: THREE.Matrix4, bones: Map<THREE.Object3D, THREE.Matrix4> }

/** Where a laid point is on a bone: as it was laid, and the way it faced. */
interface TiedAt { at: THREE.Vector3, face: THREE.Vector3 }

/** A laid point tied to its bone (and partly to her arm), or an end of the webbing on the car (no bone). */
type Tie = { bone: null } | (TiedAt & { bone: THREE.Object3D, arm: (TiedAt & { bone: THREE.Object3D, share: number }) | null });

/** The webbing's anchors, moved in place each frame. */
interface Strip { points: THREE.Vector3[], faces: THREE.Vector3[] }

/** A laid belt following her (finishLay): its ties, the strips they move, the webbing and the places last drawn. */
interface Follow {
  diagonal: Tie[] | null, lap: Tie[], tied: [Tie[], Strip][], web: WornBelt, geometry: THREE.BufferGeometry | null, last: Float32Array,
  written: boolean,
}

/** A lay under way (layBelt): who for, as she was dressed, and its steps. */
interface Laying { rig: BeltRig, outfit: unknown, hood: boolean, steps: Generator<unknown, { runs: WornBeltFit, pose: LayPose }, unknown> }

/** A girl as the belts find who sits where: her state, what she drives or rides on, her rig and what she has on. */
export interface SeatedGirl {
  fsm: { is(state: string): boolean },
  quad?: unknown,
  trailer?: unknown,
  traSlot?: { name?: string } | null,
  rig: BeltRig,
  outfit: unknown,
}

/** A vehicle as its girls' belts read it: its model (whose belts are on it) and its belts' tuning, seats and which are done up. */
export interface BeltQuad {
  model: THREE.Object3D,
  belts: Belts,
}
/** A car's seat belts (vehicle/seatBelts.ts). */
interface Belts { p?: { layMs?: number, followTolerance?: number } | null, seats?: Record<string, unknown>, worn(): Record<string, unknown> }

/** A car as the start card hands it over (bigs.cabs()): its unit's vehicle and what its seats are in. */
export interface BeltCab { unit?: { quad?: { model: THREE.Object3D, belts: Belts | null } | null } | null, mount?: unknown } // a vehicle without belts has none

/** A seat's belt pieces on the model: the worn webbing and the stowed one. */
interface BeltPart { worn?: THREE.Object3D | null, stowed?: THREE.Object3D | null }

/** The worn webbing's mesh on a belt (belts.ts names it). */
function wornMesh(belt: THREE.Object3D): THREE.Mesh {
  const mesh = belt.getObjectByName('beltWorn');
  if (!(mesh instanceof THREE.Mesh)) throw new TypeError('a seat belt has no worn webbing');
  return mesh;
}

// A girl's shape for her seat belt to lie on (#305, vehicle/detail/beltFit.ts): the points of her skin and whatever she has on, posed as
// she sits now, in the vehicle's frame. Only her body from the hips to the neck and the tops of her arms and thighs: her head and the
// ponytail are above anything a belt crosses, it may pass through her hair as her collar does (the clothes test, #199), and her forearms
// and hands rest on the lap belt.

/** The bones a point of her skin counts for: what a belt crosses. */
export const BELT_BONES = new Set(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg']);
/** The bones a point of her clothes doesn't count for: her sleeves move with her forearms, which rest on the lap belt. */
export const OFF_BELT = /ForeArm|Hand/;
/**
 * Soft things she has on that a belt presses flat rather than lies over: her hood, up or bunched behind her neck, and her tie, which
 * hangs down over the lap belt (the sash lies over it, flat on her shirt).
 */
export const PRESSED = { sash: /^hood(Up|Down)$/, lap: /^(hood(Up|Down)|tie)$/ };
/**
 * Metres over her hips the lap belt's triangles stop: over that is her bust, which it goes under, and what hangs from it (her top's or coat's
 * front, a placket), which hangs over it.
 */
export const LAP_TOP = 0.15;


const _v = new THREE.Vector3();
const _f = new THREE.Vector3();
const _a = new THREE.Vector3();
const _m = new THREE.Matrix4();

function shown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** The bone a point mostly moves with (a skinned mesh's heaviest weight), or the bone a rigid piece hangs from. */
export function boneOf(mesh: THREE.Mesh, i: number): string | null {
  if (!(mesh instanceof THREE.SkinnedMesh)) {
    for (let p = mesh.parent; p; p = p.parent) if (p instanceof THREE.Bone) return p.name;
    return null;
  }
  const si = mesh.geometry.attributes.skinIndex;
  const sw = mesh.geometry.attributes.skinWeight;
  let best = 0;
  for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
  return mesh.skeleton.bones[si.getComponent(i, best)]?.name ?? null;
}

/** Her skin and every piece she has on and shows (a hood down, not up). */
function meshesOf(rig: BeltRig): THREE.Mesh[] {
  const out: (THREE.Mesh | null)[] = [bodyMesh(rig)];
  for (const part of rig.outfitParts ?? []) {
    part.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry.attributes.position && !/^ponytail/.test(o.name) && shown(o)) out.push(o);
    });
  }
  return out.filter((m): m is THREE.Mesh => !!m);
}

/**
 * What a belt lies on, as she is posed now: the triangles of her skin and everything she has on that a belt crosses, as { sash, lap },
 * each { positions, tris }: flat [x, y, z, ...] points in `frame`'s coordinates (the vehicle's) and three indices to a triangle.
 */
export function beltShape(rig: BeltRig, frame: THREE.Object3D): { sash: BeltShape, lap: BeltShape } {
  return drain(beltShapeSteps(rig, frame));
}

/** Triangles of hers gathered at a time, between yields: a skinned point costs a walk through its bones (three's applyBoneTransform). */
export const SHAPE_SLICE = 400;

/** Each skeleton's bones as she was posed when a lay began: a bone's world matrix times its inverse bind, as three skins a point with. */
function skinningNow(meshes: THREE.Mesh[]): Map<THREE.Skeleton, THREE.Matrix4[]> {
  const out = new Map<THREE.Skeleton, THREE.Matrix4[]>();
  for (const mesh of meshes) {
    if (!(mesh instanceof THREE.SkinnedMesh) || out.has(mesh.skeleton)) continue;
    const { bones, boneInverses } = mesh.skeleton;
    out.set(mesh.skeleton, bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, boneInverses[i])));
  }
  return out;
}

/** A piece of hers as it was placed when a lay began: its world matrix, and a skinned one's inverse bind (three keeps an attached one's as its world's inverse). */
interface Placed { world: THREE.Matrix4, unbind: THREE.Matrix4 | null }

const _skinIndex = new THREE.Vector4();
const _skinWeight = new THREE.Vector4();
const _base = new THREE.Vector4();
const _w = new THREE.Vector4();

/**
 * A skinned point of hers posed by `bones` (skinningNow) and `unbind` as they were when the lay began, not as she is now: three's
 * getVertexPosition, step for step, so one laid in a frame gets the same numbers as before.
 */
function skinnedAt(mesh: THREE.SkinnedMesh, bones: THREE.Matrix4[], unbind: THREE.Matrix4, i: number, target: THREE.Vector3): THREE.Vector3 {
  THREE.Mesh.prototype.getVertexPosition.call(mesh, i, target); // the point itself (and any morph), before its bones
  const { skinIndex: si, skinWeight: sw } = mesh.geometry.attributes;
  _skinIndex.set(si.getX(i), si.getY(i), si.getZ(i), si.getW(i));
  _skinWeight.set(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i));
  _base.set(target.x, target.y, target.z, 1).applyMatrix4(mesh.bindMatrix);
  target.set(0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const weight = _skinWeight.getComponent(k);
    if (weight !== 0) target.addScaledVector(_w.copy(_base).applyMatrix4(bones[_skinIndex.getComponent(k)]), weight);
  }
  return target.applyMatrix4(unbind);
}

/**
 * beltShape, yielding every SHAPE_SLICE triangles, so a lay in play can stop between any two (#1818). Every point is placed as she and
 * the vehicle were when it began (each piece's place, her bones and the frame kept then), however she or the car has moved since: read
 * as each slice reached it, a girl getting out, or the car driven on, made triangles joining two poses metres apart, which the fit listed
 * in every cell between them until its Map overflowed (#2052).
 */
export function* beltShapeSteps(rig: BeltRig, frame: THREE.Object3D): Generator<void, { sash: BeltShape, lap: BeltShape }, unknown> {
  rig.root.updateMatrixWorld(true);
  frame.updateMatrixWorld(true);
  const toFrame = new THREE.Matrix4().copy(frame.matrixWorld).invert(); // its own: the shared one is used by followBelt between slices
  const body = bodyMesh(rig);
  const top = hipsIn(rig, frame)[1] + LAP_TOP;
  const meshes = meshesOf(rig);
  const placed = new Map(meshes.map((m): [THREE.Mesh, Placed] => [m, { world: m.matrixWorld.clone(), unbind: m instanceof THREE.SkinnedMesh ? m.bindMatrixInverse.clone() : null }]));
  const skins = skinningNow(meshes);
  const positions: number[] = [];
  const sash: number[] = [];
  const lap: number[] = [];
  for (const mesh of meshes) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const hair = mesh === body ? hairMask(body) : null;
    const counts = hair ? (i: number): boolean => !hair[i] && BELT_BONES.has(boneOf(mesh, i) ?? '') : (i: number): boolean => !OFF_BELT.test(boneOf(mesh, i) ?? '');
    const pressed = { sash: PRESSED.sash.test(mesh.name), lap: PRESSED.lap.test(mesh.name) };
    const bones = mesh instanceof THREE.SkinnedMesh ? skins.get(mesh.skeleton) : undefined;
    const where = placed.get(mesh);
    if (!where) throw new TypeError('beltShapeSteps: a piece of hers was not placed as the lay began');
    const at = new Map<number, number>(); // her point -> its place in `positions`, for the points a belt crosses
    const place = (i: number): number => {
      const known = at.get(i);
      if (known !== undefined) return known;
      let k = -1;
      if (counts(i)) {
        if (mesh instanceof THREE.SkinnedMesh) {
          if (!bones || !where.unbind) throw new TypeError(`beltShapeSteps: ${mesh.name || 'a skinned piece'}'s bones were not kept as the lay began`);
          skinnedAt(mesh, bones, where.unbind, i, _v);
        } else _v.fromBufferAttribute(pos, i);
        _v.applyMatrix4(where.world).applyMatrix4(toFrame);
        k = positions.length / 3;
        positions.push(_v.x, _v.y, _v.z);
      }
      at.set(i, k);
      return k;
    };
    const index = geo.index?.array;
    const n = index ? index.length : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      if (t % (SHAPE_SLICE * 3) === 0) yield;
      const tri = [0, 1, 2].map((c) => place(index ? index[t + c] : t + c));
      if (tri.some((k) => k < 0)) continue;
      if (!pressed.sash) sash.push(...tri);
      // Her skin up to her bust; her clothes only where they don't hang from over it (a coat's front, a placket), which go over the lap belt.
      const under = mesh === body ? tri.some((k) => positions[k * 3 + 1] < top) : tri.every((k) => positions[k * 3 + 1] < top);
      if (!pressed.lap && under) lap.push(...tri);
    }
  }
  return { sash: { positions, tris: sash }, lap: { positions, tris: lap } };
}

/** Her hips in `frame`'s coordinates. */
export function hipsIn(rig: BeltRig, frame: THREE.Object3D): number[] {
  const hips = rig.bones.Hips;
  if (!hips) throw new TypeError('hipsIn: her rig has no Hips bone');
  return frame.worldToLocal(hips.getWorldPosition(new THREE.Vector3())).toArray();
}

/** The bones a laid point of the belt moves with, the nearest of them: her spine, her hips and her shoulders. */
export const FOLLOW_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder'];
/** And near the top of an arm, partly the arm too, so the belt rides up on her shoulder as she lifts it: up to ARM_SHARE within ARM_NEAR m of it. */
export const ARM_BONES = ['LeftArm', 'RightArm'];
export const ARM_NEAR = 0.12;
export const ARM_SHARE = 0.93; // falling off as the square of how near it is (#2302: straight, with 0.6 over 10 cm, a corner of the webbing went into
// Jess's coat at her shoulder with her hands behind her head; from 0.9 to 0.96 it doesn't, at her natural figure or her large one)

/** Whether a belt is laid over this girl as she is dressed now: nothing to lay. */
function laidFor(belt: THREE.Object3D, rig: BeltRig, outfit: unknown): boolean {
  const was: { rig: BeltRig, outfit: unknown, hood: boolean } | null | undefined = belt.userData.fittedTo;
  return !!was && was.rig === rig && was.outfit === outfit && was.hood === !!rig.hoodIsUp;
}

/**
 * The steps of laying a belt over her, as she is posed when it starts: her shape gathered, then the webbing dropped onto it
 * (beltFit.js). Returns what `finishLay` needs. Her bones' places are kept from the start, so the laid points are tied to the pose
 * they were laid on even when the steps run over several frames and she has moved a little since (#1818).
 */
function* laySteps(belt: THREE.Object3D, rig: BeltRig): Generator<unknown, { runs: WornBeltFit, pose: LayPose }, unknown> {
  const run: BeltRun = belt.userData.beltRun;
  const frame = belt; // the webbing is drawn in the belt group's own frame (the vehicle's: the group sits at its origin)
  rig.root.updateMatrixWorld(true);
  frame.updateMatrixWorld(true);
  const neckBone = rig.bones.Neck;
  const neck = neckBone ? frame.worldToLocal(neckBone.getWorldPosition(new THREE.Vector3())).toArray() : null;
  const hips = hipsIn(rig, frame);
  const pose: LayPose = { frame: frame.matrixWorld.clone(), bones: new Map() };
  for (const n of [...FOLLOW_BONES, ...ARM_BONES]) {
    const bone = rig.bones[n];
    if (bone) pose.bones.set(bone, bone.matrixWorld.clone());
  }
  const shape = yield* beltShapeSteps(rig, frame);
  const runs = yield* fitWornBeltSteps(run, hips, run.out, shape, undefined, neck);
  return { runs, pose };
}

/**
 * Lays a seat's worn belt (belts.js buildSeatBelt) over the girl sat in it, once for her as she is dressed: again only if someone else
 * sits there, or she puts on or takes off a layer or her hood. Each laid point is tied to the nearest of her FOLLOW_BONES (and partly to
 * the top of her arm, by her shoulder), so the belt moves with her as she sits (followBelt). Returns whether it was laid just now. `outfit`: what she has on (a new object whenever that
 * changes). All at once: in play a belt is laid a little a frame instead (layBelt).
 */
export function fitBeltTo(belt: THREE.Object3D | null | undefined, rig: BeltRig, outfit: unknown): boolean {
  if (!belt?.userData.beltRun || laidFor(belt, rig, outfit)) return false;
  belt.userData.laying = null;
  finishLay(belt, rig, outfit, drain(laySteps(belt, rig)));
  return true;
}

/**
 * Lays a seat's worn belt over her as fitBeltTo does, but only until `outOfTime()` says so, carrying on from there the next time it is
 * asked (#1818): a lay is 30 to 45 ms of work on Jamie's Mac, which whole in a frame is a stutter. Begun again if she, her clothes or her
 * hood change before it is done. Returns 'laid' when it was finished just now, 'laying' while it is still going, null when it is laid
 * for her already (or the belt has no seat's run).
 */
export function layBelt(belt: THREE.Object3D | null | undefined, rig: BeltRig, outfit: unknown, outOfTime: () => boolean): 'laid' | 'laying' | null {
  if (!belt?.userData.beltRun || laidFor(belt, rig, outfit)) return null;
  const hood = !!rig.hoodIsUp;
  let job: Laying | null | undefined = belt.userData.laying;
  if (!job || job.rig !== rig || job.outfit !== outfit || job.hood !== hood) job = belt.userData.laying = { rig, outfit, hood, steps: laySteps(belt, rig) };
  for (;;) {
    let r: IteratorResult<unknown, { runs: WornBeltFit, pose: LayPose }>;
    try {
      r = job.steps.next();
    } catch (e) {
      // A spent lay says it is done with no value: dropped, so the next call begins it again rather than throwing every frame (#2052).
      belt.userData.laying = null;
      throw e;
    }
    if (r.done) {
      belt.userData.laying = null;
      finishLay(belt, rig, outfit, r.value);
      return 'laid';
    }
    if (outOfTime()) return 'laying';
  }
}

/** Ties each laid point to the bone nearest it, as she was posed when the lay began, and draws the belt (followBelt). */
function finishLay(belt: THREE.Object3D, rig: BeltRig, outfit: unknown, { runs, pose }: { runs: WornBeltFit, pose: LayPose }): void {
  const frame = belt;
  // Every bone tied to was kept in the pose as the lay began (the same names, from the same rig).
  const kept = (b: THREE.Object3D): THREE.Matrix4 => {
    const m = pose.bones.get(b);
    if (!m) throw new TypeError(`finishLay: ${b.name} was not kept as the lay began`);
    return m;
  };
  const at = (b: THREE.Object3D): THREE.Vector3 => _v.setFromMatrixPosition(kept(b));
  const bones = FOLLOW_BONES.map((n) => rig.bones[n]).filter((b): b is THREE.Object3D => !!b);
  const arms = ARM_BONES.map((n) => rig.bones[n]).filter((b): b is THREE.Object3D => !!b);
  const v3 = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
  const tie = ({ points, faces }: LaidRun): Tie[] =>
    points.map((p, i): Tie => {
      if (i === 0 || i === points.length - 1) return { bone: null };
      const world = v3(p).applyMatrix4(pose.frame);
      let bone = bones[0];
      let near = Infinity;
      for (const b of bones) {
        const d = at(b).distanceTo(world);
        if (d < near) [bone, near] = [b, d];
      }
      const local = (b: THREE.Object3D): TiedAt => {
        const inv = new THREE.Matrix4().copy(kept(b)).invert();
        return { at: world.clone().applyMatrix4(inv), face: v3(faces[i]).transformDirection(pose.frame).transformDirection(inv) };
      };
      let arm: THREE.Object3D | null = null;
      let armNear = Infinity;
      for (const b of arms) {
        const d = at(b).distanceTo(world);
        if (d < armNear) [arm, armNear] = [b, d];
      }
      const share = arm ? ARM_SHARE * Math.max(0, 1 - armNear / ARM_NEAR) ** 2 : 0;
      return { bone, ...local(bone), arm: arm && share > 0 ? { bone: arm, share, ...local(arm) } : null }; // (a share only with an arm)
    });
  // The anchors the webbing is smoothed through, as Vector3s moved in place each frame; the ends, on the car, never move.
  const anchors = (r: LaidRun): Strip => ({ points: r.points.map(v3), faces: r.faces.map(v3) });
  const strips = { diagonal: runs.diagonal && anchors(runs.diagonal), lap: anchors(runs.lap) };
  const lap = tie(runs.lap);
  const diagonal = runs.diagonal && tie(runs.diagonal);
  const tied: [Tie[], Strip][] = [];
  if (diagonal && strips.diagonal) tied.push([diagonal, strips.diagonal]);
  tied.push([lap, strips.lap]);
  const moving = tied.reduce((n, [ties]) => n + ties.filter((t) => t.bone).length, 0);
  // `last`: where each tied point was when the webbing was last drawn, against which her moving is measured.
  const follow: Follow = { diagonal, lap, tied, web: new WornBelt(strips), geometry: null, last: new Float32Array(moving * 3), written: false };
  belt.userData.follow = follow;
  belt.userData.fittedTo = { rig, outfit, hood: !!rig.hoodIsUp };
  frame.updateMatrixWorld(true);
  followBelt(belt);
}

/**
 * Moves a laid belt to where her bones have carried its points this frame, its ends where they are on the car, writing into the geometry
 * it has (#1781). Only when one of its points has gone more than `tolerance` metres from where it was last drawn, against the seat: sat
 * still, nothing is done. Returns whether it was drawn again.
 */
export function followBelt(belt: THREE.Object3D, tolerance = 0): boolean {
  const follow: Follow | null | undefined = belt.userData.follow;
  if (!follow) return false;
  const toFrame = _m.copy(belt.matrixWorld).invert();
  const last = follow.last;
  let k = 0;
  let far = 0;
  for (const [ties, strip] of follow.tied) {
    for (let i = 0; i < ties.length; i++) {
      const t = ties[i];
      if (!t.bone) continue;
      const p = strip.points[i].copy(t.at).applyMatrix4(t.bone.matrixWorld);
      const f = strip.faces[i].copy(t.face).transformDirection(t.bone.matrixWorld);
      if (t.arm) {
        p.lerp(_a.copy(t.arm.at).applyMatrix4(t.arm.bone.matrixWorld), t.arm.share);
        f.lerp(_a.copy(t.arm.face).transformDirection(t.arm.bone.matrixWorld), t.arm.share).normalize();
      }
      p.applyMatrix4(toFrame);
      f.transformDirection(toFrame);
      far = Math.max(far, Math.abs(p.x - last[k]), Math.abs(p.y - last[k + 1]), Math.abs(p.z - last[k + 2]));
      k += 3;
    }
  }
  const mesh = wornMesh(belt);
  const fresh = !follow.written || mesh.geometry !== follow.geometry;
  if (!fresh && far <= tolerance) return false;
  k = 0;
  for (const [ties, strip] of follow.tied) {
    for (let i = 0; i < ties.length; i++) {
      if (!ties[i].bone) continue;
      const p = strip.points[i];
      last[k++] = p.x;
      last[k++] = p.y;
      last[k++] = p.z;
    }
  }
  follow.written = true;
  if (fresh) {
    // Laid just now (or put back to the seat's shape since): a geometry of this lay's size, made once. The seat's own shape is kept to put back
    // when she gets out (unlayBelt), not made again then (#1801).
    if (mesh.userData.laid) mesh.geometry.dispose();
    else mesh.userData.seatShape = mesh.geometry;
    mesh.geometry = follow.geometry = follow.web.geometry();
    mesh.userData.laid = true;
  } else {
    follow.web.write(mesh.geometry);
  }
  return true;
}

/** Puts a belt a girl wore back to the seat's own shape (yours, or nobody's), as buildSeatBelt made it. */
export function unlayBelt(belt: THREE.Object3D | null | undefined): void {
  if (belt) belt.userData.laying = null;
  if (!belt?.userData.fittedTo) return;
  const run: BeltRun = belt.userData.beltRun;
  const mesh = wornMesh(belt);
  const shape: THREE.BufferGeometry | undefined = mesh.userData.seatShape; // kept from before she was belted in
  if (mesh.geometry !== shape) mesh.geometry.dispose();
  mesh.geometry = shape ?? seatBeltWornGeometry(run);
  mesh.userData.laid = false;
  belt.userData.fittedTo = null;
  belt.userData.follow = null;
}

/**
 * Which girl is sat in which of a vehicle's belted seats (those in `seats`): at the wheel of `q` driving it, or sat in a seat of its
 * `mount`. Seat -> the girl.
 */
export function girlsSeated<G extends SeatedGirl>(q: unknown, mount: unknown, companions: Iterable<G>, seats: object): Record<string, G> {
  const out: Record<string, G> = {};
  for (const c of companions) {
    const seat = c.fsm.is('driving') && c.quad === q ? 'driver' : c.fsm.is('onTrailer') && c.trailer === mount ? c.traSlot?.name ?? null : null;
    if (seat && seat in seats) out[seat] = c;
  }
  return out;
}

/**
 * Each frame: lays each girl's worn belt in a vehicle over her (layBelt) and moves it with her (followBelt), and puts a belt back to
 * the seat's own shape once she has gone from the seat or undone it. `girlIn` is seat -> the girl sat there; the belts are found as
 * poseUtvBelts found them, on the model. A seat with nobody belted in it costs a look at its belt and nothing more. A lay takes at most
 * about `ms` milliseconds between all the seats (the "Seat belts" tuning's `layMs` in play; more behind the start card), carrying on
 * next time from where it stopped. Returns whether any is still being laid.
 */
export function fitGirlsBelts(
  q: BeltQuad, girlIn: Record<string, SeatedGirl | undefined>, ms = q.belts.p?.layMs ?? SEAT_BELT_PARAMS.layMs, now = (): number => performance.now(),
): boolean {
  const parts: Record<string, BeltPart | null | undefined> | undefined = q.model.userData.belts;
  if (!parts) return false;
  let worn: Record<string, unknown> | null = null;
  let pending = false;
  const tolerance = q.belts.p?.followTolerance ?? SEAT_BELT_PARAMS.followTolerance;
  const until = now() + ms;
  const outOfTime = () => now() >= until;
  for (const seat in parts) {
    const part = parts[seat];
    const wornPart = part?.worn;
    const belt = wornPart?.parent;
    if (!part || !wornPart || !belt) continue;
    const c = girlIn[seat];
    if (c) worn ??= q.belts.worn();
    if (!c || !worn?.[seat]) {
      unlayBelt(belt); // you, nobody, or her belt undone: the seat's own shape again, laid afresh when she does it up
      continue;
    }
    const was = belt.userData.fittedTo?.rig === c.rig && belt.userData.follow;
    const done = layBelt(belt, c.rig, c.outfit, outOfTime);
    if (done === 'laying') {
      pending = true;
      if (was) followBelt(belt, tolerance); // her old lay, followed until the new one is done
    } else if (!done) followBelt(belt, tolerance);
    if (part.stowed) {
      wornPart.visible = beltShown(belt, true);
      part.stowed.visible = !wornPart.visible;
    }
  }
  return pending;
}

/**
 * Behind the start or pause card (start/startCardHost.ts layGirlsBelts): each girl sat belted in a car (`cabs`, as `bigs.cabs()` gives them) has her
 * worn belt laid over her, about `ms` milliseconds between all of them, so play starts with it laid (#1818). Returns whether any is still
 * being laid.
 */
export function layBeltsAhead(cabs: Iterable<BeltCab>, companions: Iterable<SeatedGirl>, ms: number, now = (): number => performance.now()): boolean {
  let laying = false;
  const until = now() + ms;
  for (const l of cabs) {
    const q = l.unit?.quad;
    if (!q?.belts?.seats || !q.model) continue;
    const girlIn = girlsSeated(q, l.mount, companions, q.belts.seats);
    if (Object.keys(girlIn).length) laying = fitGirlsBelts({ model: q.model, belts: q.belts }, girlIn, Math.max(0, until - now()), now) || laying; // the quad as it reads it
  }
  return laying;
}
