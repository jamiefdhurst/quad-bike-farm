// The post's driver drawn (#122): Bev on the girls' rig, dressed from her role (npc/roles.ts: her uniform for the weather she sets out in, postRound.js
// `postieOutfit`, and the day's buttons, #867), with her satchel, posed from what the
// visit says she is doing (`driver.action`): stepping down out of the cab and up into it with the girls' own `stepIn` move (poseMoves.js), both hands on the
// back doors, leaning in for the parcel, carrying it in both hands, putting it down at the barn door, and waving out of her window as she drives by.

import * as THREE from 'three';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, refitOutfit, isOutfit } from '../npc/outfit.ts';
import { MOVES, sampleMove, EMPTY_POSE, type Pose, type PoseHand } from '../npc/poseMoves.ts';
import { POSTIE } from '../world/postRound.ts';
import { RolesToday, type RoleWeather } from '../npc/roles.ts';
import { strapHalves, along, STRAP_OFF } from '../world/postieStrap.ts';
import { ribbonGeometry } from '../vehicle/detail/belts.ts';
import { poseTorDoors } from '../vehicle/torModel.ts';
import { poseCragBackDoor } from '../vehicle/cragModel.ts';
import { context2d } from '../core/pageElement.ts';

/** What the driver is doing this moment: its kind and how far through it. */
export interface DriverAction { kind: string | undefined; k: number }

/** The driver as the visit has her: where she is and which way she faces, in the seat or on foot, and what she is doing. */
export interface Driver { mode: string; action?: DriverAction | null; x: number; z: number; heading: number; walking?: boolean; carrying?: boolean }

/** The visit, as her figure reads it: the driver, the van's heading, its doors and her wave. */
interface PostVisit {
  driver: Driver;
  drive: { yaw: number };
  doors: Record<string, number>;
  waving: number;
  postParams: { waveSeconds: number };
}

/** The van's body as her figure reads it: its model and the seat she sits in. */
export interface VanBody { object: THREE.Object3D; seat: THREE.Object3D }

/** The rig as `climbPose` moves it. */
type ClimbRig = Pick<CharacterRig, 'root' | 'mix'> & { poseSeat: THREE.Object3D | null };

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerpAngle = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const STEP_LIFT = 0.32; // m up onto the van's sill, as the girls step into a Tor or Crag (companionMoves.js `stepLift`)
const _q = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** A parcel: brown card with its tape across, the size of the one on top of the van's stack. */
export const PARCEL = { w: 0.46, h: 0.3, d: 0.34 };
/** Brown card: its fibre, a printed address label and scuffed edges. Drawn once, where there is a canvas. */
function cardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = context2d(c, 'The parcel\'s card');
  let n = 7;
  const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${random() < 0.5 ? '90,60,30' : '255,245,225'},${0.06 + random() * 0.12})`;
    g.fillRect(random() * 128, random() * 128, 1 + random() * 4, 1);
  }
  g.strokeStyle = 'rgba(80,55,30,0.35)';
  g.lineWidth = 3;
  g.strokeRect(1, 1, 126, 126); // the edges, scuffed darker
  g.fillStyle = 'rgba(250,248,240,0.95)';
  g.fillRect(14, 16, 50, 30); // the label
  g.fillStyle = 'rgba(40,40,45,0.85)';
  for (let r = 0; r < 4; r++) g.fillRect(18, 21 + r * 6, 24 + ((r * 13) % 18), 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const CARD = new THREE.MeshStandardMaterial({ color: 0xb08d5c, roughness: 0.9, map: cardTexture() });
const TAPE = new THREE.MeshStandardMaterial({ color: 0xc9b894, roughness: 0.6, map: cardTexture() });
export function parcelModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'parcel';
  const box = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.w, PARCEL.h, PARCEL.d), CARD);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.08, PARCEL.h + 0.006, PARCEL.d + 0.006), TAPE);
  g.add(box, tape);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** Her satchel: a red canvas bag with a flap and a buckle, on a strap over her left shoulder to her right hip (the strap is laid on her: `fitStrap`). */
/** Red canvas: a fine weave, worn paler at the edges, stitched round. Drawn once, where there is a canvas. */
function canvasWeave(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = context2d(c, 'The satchel\'s canvas');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 2) {
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(i, 0, 1, 64);
    g.fillRect(0, i, 64, 1);
  }
  const edge = g.createRadialGradient(32, 32, 18, 32, 32, 46);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, 'rgba(255,235,225,0.35)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(40,10,10,0.6)';
  g.setLineDash([3, 2]);
  g.strokeRect(4, 4, 56, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const BAG = new THREE.MeshStandardMaterial({ color: 0x9e1a22, roughness: 0.85, map: canvasWeave() });
const STRAP = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.8 });
const BUCKLE = new THREE.MeshStandardMaterial({ color: 0xb9b9b4, roughness: 0.3, metalness: 0.8 });
export function satchelModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'satchel';
  const bag = new THREE.Group();
  bag.name = 'bag';
  g.add(bag);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.26), BAG); // flat against her hip: thin across, long front to back
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.27), BAG);
  flap.position.set(-0.04, 0.05, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.04), BUCKLE);
  buckle.position.set(-0.047, 0.0, 0);
  bag.add(body, flap, buckle);
  for (const name of ['strap', 'strapBack']) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), STRAP); // laid over her front and her back by `fitStrap`
    m.name = name;
    g.add(m);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/**
 * Stepping down out of a cab or up into it (`act` climbOut or climbIn, `k` 0..1), with the girls' own step into a cab by its door from the seat's right,
 * played backwards to get out: her root moved from where she stands (`d`) to `sat` (her root in the seat), turned from facing the cab to the van's `yaw`,
 * and her legs mixed from standing to sitting. Returns the move's pose for her hands. Bev's and the tuner's (tunerView.ts).
 */
export function climbPose(
  rig: ClimbRig, act: DriverAction, body: Pick<VanBody, 'seat'>, sat: THREE.Vector3, d: Pick<Driver, 'x' | 'z' | 'heading'>,
  groundAt: (x: number, z: number) => number, yaw: number,
): Pose {
  const t = act.kind === 'climbOut' ? 1 - act.k : act.k;
  const f = sampleMove(MOVES.stepIn, t, -1);
  rig.poseSeat = body.seat;
  _b.set(d.x, groundAt(d.x, d.z), d.z);
  rig.root.position.copy(_b).lerp(sat, f.over).addScaledVector(UP, f.lift * STEP_LIFT * (1 - f.over));
  rig.root.rotation.set(0, lerpAngle(d.heading, yaw, f.turn), 0);
  rig.mix('Idle', 'SitIdle', f.sit);
  return f.pose;
}

export class PostieFigure {
  declare scene: THREE.Object3D;
  declare roles: Pick<RolesToday, 'dress'>;
  declare rig: CharacterRig;
  declare dressedFor: string | null;
  declare satchel: THREE.Group;
  declare sitHips: THREE.Vector3;
  declare standHips: THREE.Vector3;
  declare parcel: THREE.Group;
  declare mode: 'seat' | 'foot' | null;
  declare anim: string | null;
  declare waveT: number;
  declare wears: string[];

  /** `gltf` the girls' model; `scene` where she stands when out of the van; `roles` the day's clothes (npc/roles.ts). */
  constructor(gltf: CharacterModel, scene: THREE.Object3D, roles: Pick<RolesToday, 'dress'> = new RolesToday(0, 0)) {
    this.scene = scene;
    this.roles = roles;
    this.rig = new CharacterRig(gltf, POSTIE.height);
    this.dressedFor = null;
    this.satchel = satchelModel();
    this.dress({});
    this.sitHips = this.rig.measureHips('SitIdle', 0);
    this.standHips = this.rig.measureHips('Idle', 0);
    this.rig.play('Idle', { fade: 0 });
    this.rig.root.visible = false;
    scene.add(this.rig.root);
    this.parcel = parcelModel();
    this.parcel.visible = false;
    scene.add(this.parcel);
    this.mode = null;
    this.anim = null;
    this.waveT = 0;
  }

  /** Dresses her for the weather ({ temperature, rain }) she sets out in, once a day (she calls once), from the day's deal for her role. */
  dress(weather: RoleWeather): boolean {
    const { outfit, wears } = this.roles.dress('post', { weather });
    const key = wears.join();
    if (key === this.dressedFor) return false;
    if (!isOutfit(outfit)) throw new TypeError('Her uniform has a colour that is not one');
    // The first time she is dressed from scratch; after that her garments are taken off and fitted again (the colours under them don't change).
    if (this.dressedFor === null) applyOutfit(this.rig, outfit);
    else refitOutfit(this.rig, outfit);
    this.dressedFor = key;
    this.wears = wears;
    this.fitStrap();
    return true;
  }

  /**
   * Lays her satchel's strap on her as she is dressed (#1503): measured on her body and clothes in her rest pose, from one point on top of her left
   * shoulder down her front, bridging between her breasts, and down her back, to the bag at her right hip (postieStrap.js). The bag and the strap
   * hang on her upper back's bone, so they move with her and stay joined.
   */
  fitStrap(): void {
    const rig = this.rig;
    const bone = rig.bones.Spine2 ?? rig.bones.Spine1 ?? rig.bones.Spine;
    const need = ['Hips', 'Neck', 'LeftShoulder', 'LeftArm'];
    if (!bone || need.some((n) => !rig.bones[n])) return;
    this.satchel.removeFromParent();
    rig.withRestPose(() => {
      rig.root.updateMatrixWorld(true);
      const targets: THREE.Object3D[] = [];
      rig.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || /ponytail|satchel|strap|bag/i.test(o.name) || /ponytail/i.test(o.parent?.name ?? '')) return;
        if (o instanceof THREE.SkinnedMesh) o.skeleton.update();
        targets.push(o);
      });
      const local = (n: string): THREE.Vector3 => rig.root.worldToLocal(rig.bones[n].getWorldPosition(new THREE.Vector3()));
      const hips = local('Hips');
      const neck = local('Neck');
      const sh = local('LeftShoulder');
      const arm = local('LeftArm');
      const L = neck.y - hips.y;
      const ray = new THREE.Raycaster();
      const q = rig.root.getWorldQuaternion(new THREE.Quaternion());
      const hit = (x: number, y: number, z: number, dir: readonly [number, number, number]): THREE.Vector3 | null => {
        ray.set(rig.root.localToWorld(new THREE.Vector3(x, y, z)), new THREE.Vector3(...dir).applyQuaternion(q));
        const h = ray.intersectObjects(targets, false)[0];
        return h ? rig.root.worldToLocal(h.point.clone()) : null;
      };
      // The point on top of her shoulder, halfway out along it, that both halves start from.
      // Cast from just under her head, so it lands on her shoulder and never on her head or hair.
      const topX = sh.x + (arm.x - sh.x) * 0.7;
      const onTop = hit(topX, neck.y, (sh.z + arm.z) / 2, [0, -1, 0]) ?? new THREE.Vector3(topX, sh.y + 0.05, sh.z);
      const top = [onTop.x, onTop.y + STRAP_OFF, onTop.z];
      // The bag at her right hip, outside her shorts; the strap meets the middle of its top.
      const bagAt = new THREE.Vector3(hips.x - 0.19, hips.y - 0.04, hips.z + 0.03);
      const bagTop = [bagAt.x + 0.01, bagAt.y + 0.1, bagAt.z];
      const stops = (side: number): number[][] => [
        [top[0], top[1]],
        [top[0] * 0.5 + hips.x * 0.5, hips.y + 0.92 * L],
        [hips.x, hips.y + (side > 0 ? 0.7 : 0.62) * L],
        [hips.x - 0.11, hips.y + 0.4 * L],
        [bagTop[0] + 0.03, bagTop[1] + 0.05],
      ];
      const touch = (side: number): number[][] =>
        along(stops(side), 20).map(([x, y]) => hit(x ?? NaN, y ?? NaN, hips.z + side * 0.6, [0, 0, -side])).filter((p) => p !== null).map((p) => [p.x, p.y, p.z]);
      const { front, back } = strapHalves({ top, front: touch(1), back: touch(-1), bag: bagTop });
      // From her rest pose into the bone's own frame, where it hangs.
      const toBone = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(rig.root.matrixWorld);
      for (const [name, pts, face] of [['strap', front, [0, 0, 1]], ['strapBack', back, [0, 0, -1]]] as const) {
        const m = this.satchel.getObjectByName(name);
        if (!(m instanceof THREE.Mesh)) throw new TypeError(`The satchel has no ${name}`);
        m.geometry.dispose();
        m.geometry = ribbonGeometry(pts, 0.038, 0.004, face).applyMatrix4(toBone);
      }
      const bag = this.satchel.getObjectByName('bag');
      if (!bag) throw new TypeError('The satchel has no bag');
      new THREE.Matrix4().multiplyMatrices(toBone, new THREE.Matrix4().makeTranslation(bagAt.x, bagAt.y, bagAt.z)).decompose(bag.position, bag.quaternion, bag.scale);
    });
    bone.add(this.satchel);
  }

  hide(): void {
    this.rig.root.visible = false;
    this.parcel.visible = false;
    this.scene.add(this.rig.root);
    this.mode = null;
  }

  /** Where her root goes sat in the van's seat, and which way it faces, in the world. */
  seatRoot(body: Pick<VanBody, 'seat'>, out: THREE.Vector3): THREE.Vector3 {
    body.seat.updateWorldMatrix(true, false);
    out.set(-this.sitHips.x, -this.sitHips.y + 0.04, -this.sitHips.z);
    body.seat.localToWorld(out);
    return out;
  }

  /**
   * Places and poses her for this frame, from the visit (`visit.driver`, `visit.doors`, `visit.waving`) on its body. `groundAt(x, z)` the ground. Call before the
   * rig updates; `afterRig` after.
   */
  place(visit: PostVisit, body: VanBody, groundAt: (x: number, z: number) => number): void {
    const d = visit.driver;
    const rig = this.rig;
    const yaw = visit.drive.yaw;
    // The Crag's own doors: the driver's on the right, and the back door on its offside hinge (torModel.js, cragModel.js).
    poseTorDoors(body.object, { left: 0, right: visit.doors.driver });
    poseCragBackDoor(body.object, visit.doors.back);
    rig.root.visible = d.mode !== 'hidden';
    let pose: Pose = EMPTY_POSE;
    const act = d.action;
    if (d.mode === 'seat' && !act) {
      if (this.mode !== 'seat') {
        body.seat.add(rig.root);
        rig.root.position.set(-this.sitHips.x, -this.sitHips.y + 0.04, -this.sitHips.z);
        rig.root.rotation.set(0, 0, 0);
        rig.play('SitIdle', { fade: 0.1 });
        this.mode = 'seat';
        this.anim = null;
      }
      // A wave out of her window: her right hand up by her shoulder, rocking side to side.
      const w = visit.waving > 0 ? Math.min(1, visit.waving / 0.4, (visit.postParams.waveSeconds - visit.waving) / 0.3 + 0.001) : 0;
      if (w > 0.01) {
        this.waveT += 1 / 60;
        const rock = Math.sin(this.waveT * 14) * 0.06;
        pose = { bones: { RightShoulder: [0, 0, -0.2 * w] }, hands: { right: { frame: 'chest', at: [-0.3 + rock, 0.32, 0.18], pole: [-0.6, -0.3, -0.2], w: smooth(w) } } };
      }
    } else {
      if (this.mode !== 'foot') {
        this.scene.add(rig.root);
        this.mode = 'foot';
        this.anim = null;
      }
      if (act && (act.kind === 'climbOut' || act.kind === 'climbIn')) {
        pose = climbPose(rig, act, body, this.seatRoot(body, _a), d, groundAt, yaw);
        this.anim = 'mix';
      } else {
        // At the back door her hands go on its free edge as it swings (`doorEdge`, a point carried on the door).
        rig.poseSeat = act?.kind === 'openBack' || act?.kind === 'shutBack' ? this.doorEdge(body) : null;
        rig.root.position.set(d.x, groundAt(d.x, d.z), d.z);
        rig.root.rotation.set(0, d.heading, 0);
        const anim = d.walking ? 'Walking' : 'Idle';
        if (this.anim !== anim) {
          rig.play(anim, { fade: 0.25 });
          this.anim = anim;
        }
        pose = this.handsFor(act, d.carrying);
      }
    }
    rig.pose = pose;
  }

  /** Her pose on her feet: at the back doors, leaning in, carrying, putting it down. Frames are her chest's (x her left, y up, z forward). */
  handsFor(act: DriverAction | null | undefined, carrying: boolean | undefined): Pose {
    const both = (x: number, y: number, z: number, w = 1, poleY = -0.4): Record<string, PoseHand> => ({
      left: { frame: 'chest', at: [x, y, z], pole: [0.6, poleY, -0.2], w },
      right: { frame: 'chest', at: [-x, y, z], pole: [-0.6, poleY, -0.2], w },
    });
    const k = act?.k ?? 0;
    if (act?.kind === 'openBack' || act?.kind === 'shutBack') {
      // Both hands on the door's free edge (the 'seat' frame is the edge's point, set in `place`), one at the handle and one lower.
      const w = smooth(Math.min(1, (act.kind === 'openBack' ? k : 1 - k) * 4 + (act.kind === 'shutBack' ? 0.3 : 0)));
      return {
        bones: { Spine: [0.12, 0, 0] },
        hands: {
          right: { frame: 'seat', at: [0, 0.05, 0], pole: [0, -0.6, 0.6], w },
          left: { frame: 'seat', at: [0, -0.2, 0], pole: [0, -0.6, 0.6], w: w * 0.9 },
        },
      };
    }
    if (act?.kind === 'reach') {
      const lean = Math.sin(Math.PI * k); // in and back out
      return { bones: { Spine: [0.55 * lean, 0, 0], Spine1: [0.25 * lean, 0, 0] }, hands: both(0.17, -0.3 + 0.08 * (1 - lean), 0.45 + 0.25 * lean, 1) };
    }
    if (act?.kind === 'putDown') {
      const down = Math.sin(Math.PI * k);
      return { bones: { Spine: [0.7 * down, 0, 0], Spine1: [0.3 * down, 0, 0], LeftUpLeg: [-0.5 * down, 0, 0], RightUpLeg: [-0.5 * down, 0, 0], LeftLeg: [0.9 * down, 0, 0], RightLeg: [0.9 * down, 0, 0] }, hands: both(0.2, -0.36 - 0.25 * down, 0.3 + 0.1 * down, 1 - smooth(Math.max(0, (k - 0.6) / 0.4))) };
    }
    if (carrying) return { bones: {}, hands: both(0.2, -0.36, 0.3, 1) }; // the parcel in both hands, in front of her
    return EMPTY_POSE;
  }

  /** A point on the free edge of the Crag's back door at its handle's height, carried on the door so it swings with it; made once per body. */
  doorEdge(body: Pick<VanBody, 'object'>): THREE.Object3D | null {
    const door = body.object.getObjectByName('backDoor');
    if (!door) return null;
    const kept: unknown = door.userData.edge;
    if (kept instanceof THREE.Object3D) return kept;
    const box = new THREE.Box3();
    const inv = new THREE.Matrix4();
    door.updateWorldMatrix(true, true);
    inv.copy(door.matrixWorld).invert();
    door.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.computeBoundingBox();
      const bounds: THREE.Box3 | null = o.geometry.boundingBox;
      if (!bounds) return;
      box.union(bounds.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
    });
    const edge = new THREE.Object3D();
    edge.name = 'backDoorEdge';
    edge.position.set(box.max.x - 0.04, box.min.y + (box.max.y - box.min.y) * 0.55, box.min.z - 0.03); // just off its outer face, by the far edge
    door.add(edge);
    door.userData.edge = edge;
    return edge;
  }

  /** After the rig has updated: the parcel in her hands or going down. */
  afterRig(visit: Pick<PostVisit, 'driver'>): void {
    const rig = this.rig;
    const d = visit.driver;
    const act = d.action;
    const holding = d.carrying || (act?.kind === 'reach' && act.k > 0.55) || (act?.kind === 'putDown' && act.k < 0.6);
    this.parcel.visible = !!holding && rig.root.visible;
    if (this.parcel.visible) {
      const l = rig.bones.LeftHand;
      const r = rig.bones.RightHand;
      if (l && r) {
        l.getWorldPosition(_a);
        r.getWorldPosition(_b);
        this.parcel.position.copy(_a).add(_b).multiplyScalar(0.5).addScaledVector(UP, -0.03);
        rig.root.getWorldQuaternion(_q);
        this.parcel.quaternion.copy(_q);
      }
    }
  }
}
