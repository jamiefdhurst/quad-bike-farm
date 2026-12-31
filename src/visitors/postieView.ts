// The post's driver drawn (#122): Bev on the girls' rig, dressed from her role (npc/roles.ts: her uniform for the weather she sets out in, postRound.js
// `postieOutfit`, and the day's buttons, #867), with her satchel, posed from what the
// visit says she is doing (`driver.action`): stepping down out of the cab and up into it with the girls' own `stepIn` move (poseMoves.js), both hands on the
// back doors, leaning in for the parcel, carrying it in both hands, putting it down at the barn door, and waving out of her window as she drives by.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, refitOutfit, isOutfit, bodyMesh } from '../npc/outfit.ts';
import { ARMS, curlHand } from '../npc/companionGrip.ts';
import { MOVES, sampleMove, EMPTY_POSE, type Pose, type PoseHand } from '../npc/poseMoves.ts';
import { POSTIE } from '../world/postRound.ts';
import { RolesToday, type RoleWeather } from '../npc/roles.ts';
import { strapHalves, along, STRAP_OFF } from '../world/postieStrap.ts';
import { ribbonGeometry } from '../vehicle/detail/belts.ts';
import { poseTorDoors } from '../vehicle/torModel.ts';
import { poseCragBackDoor } from '../vehicle/cragModel.ts';
import { part } from '../vehicle/part.ts';
import { context2d } from '../core/pageElement.ts';

/** What the driver is doing this moment: its kind and how far through it. */
export interface DriverAction { kind: string | undefined; k: number }

/** The driver as the visit has her: where she is and which way she faces, in the seat or on foot, and what she is doing. */
export interface Driver { mode: string; action?: DriverAction | null; x: number; z: number; heading: number; walking?: boolean; carrying?: boolean; backwards?: boolean }

/** The visit, as her figure reads it: the driver, the van's heading, its doors, her wave and whether the parcel is off the load. */
interface PostVisit {
  driver: Driver;
  drive: { yaw: number };
  doors: Record<string, number>;
  waving: number;
  tookParcel?: boolean;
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

/** A parcel's size in metres: across her as she holds it, up, and away from her. */
export interface ParcelSize { w: number; h: number; d: number }
/** The one for the farm: brown card with its tape across. */
export const PARCEL: ParcelSize = { w: 0.46, h: 0.3, d: 0.34 };
// How she holds it (#1553), from its size: her wrists off its sides by half a hand, near its back, so her palms lie on its faces, her knuckles come at its
// bottom edge and her fingers go under it. Metres; the parcel's middle is in her chest's frame (x her left, y up, z forward).
const GRIP = { off: 0.032, up: 0.058, in: 0.04, fingers: [0, -0.8, 0.6], curl: [1.2, 0.15, 0] };
const CARRY = [0, -0.1, PARCEL.d / 2 + 0.21]; // against her front, clear of her jacket (0.195 m out from her spine), as high as her arms hold it
const LOW = [0, -0.205, PARCEL.d / 2 + 0.25]; // down past her knees, to set it on the ground
const REACH = [0, -0.13, 0.49]; // leant into the van's back for it, where there is no load to reach for (the bench)
export const PICK = 0.5; // of the way through reaching in: it leaves the load for her hands
const LIFTED = 0.08; // and this much later it is where her hands have it, not where it stood
const LIFT_OVER = 0.05; // m it comes up off the load on its way out
const WRIST = [PARCEL.w / 2 + GRIP.off, GRIP.up - PARCEL.h / 2, GRIP.in - PARCEL.d / 2]; // her left wrist from its middle
const LET_GO = 0.5; // of the way through putting it down: at the bottom of it
/** How far she has opened her hands off the parcel, `k` 0..1 of putting it down: her fingers out from under it, then her palms off its sides. */
const opened = (k: number): number => smooth(Math.min(1, Math.max(0, (k - LET_GO + 0.08) / 0.08)));
const PARTED = 0.05; // m, each palm off its side once she has let go
const SET_DOWN = 0.12; // of the way on from there, the parcel settled on the ground under her hands
const SQUAT = { thigh: 1.75, shin: 0.85 }; // radians her thighs come up in front and her shins lean, at the bottom
/** Her right arm held out over the bag at her hip, or her forearm hangs through it. */
const OVER_BAG = 0.28;
const ANKLE = 0.07; // m, her ankles above the ground as she stands
/** How far ahead of her feet she sets the parcel down (m). */
export const SET_AHEAD = 0.55;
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
export function parcelModel({ w, h, d }: ParcelSize = PARCEL): THREE.Group {
  const g = new THREE.Group();
  g.name = 'parcel';
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), CARD);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.08, w / 4), h + 0.006, d + 0.006), TAPE);
  g.add(box, tape);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** Red canvas: a fine weave, worn paler at the edges, two rows of stitching round. Drawn once, where there is a canvas. */
function canvasWeave(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = context2d(c, 'The satchel\'s canvas');
  g.fillStyle = '#9e1a22'; // its own red, so its thread can be paler than it
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    g.fillStyle = 'rgba(0,0,0,0.13)';
    g.fillRect(i, 0, 2, 256);
    g.fillRect(0, i, 256, 2);
  }
  const edge = g.createRadialGradient(128, 128, 72, 128, 128, 184);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, 'rgba(214,110,100,0.35)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(60,8,12,0.75)'; // the bound edge
  g.lineWidth = 10;
  g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,226,196,0.9)'; // and its thread
  g.lineWidth = 2;
  g.setLineDash([7, 5]);
  for (const inset of [10, 17]) g.strokeRect(inset, inset, 256 - 2 * inset, 256 - 2 * inset);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const BAG = new THREE.MeshStandardMaterial({ color: typeof document === 'undefined' ? 0x9e1a22 : 0xffffff, roughness: 0.85, map: canvasWeave() });
const STRAP = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.8 });
const WORN_STRAP = STRAP.clone(); // the strap on her has its own: the snow coat goes on what isn't skinned, and through one they shared it reached the strap, whose shader was then built in play
const BUCKLE = new THREE.MeshStandardMaterial({ color: 0xb9b9b4, roughness: 0.3, metalness: 0.8 });
const STRAP_WIDTH = 0.038;
/** The bag: thin across (x, its flap's face outwards at -x), long front to back (z). */
const SATCHEL = { across: 0.07, up: 0.2, long: 0.26 };

/** A box with its edges rounded over by `r`, its middle at (x, y, z). */
function softBox(w: number, h: number, d: number, r: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const made = new RoundedBoxGeometry(w, h, d, 2, r);
  const g = made.index ? made.toNonIndexed() : made;
  // The whole of its texture on each side, so its stitching runs round the edge.
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i += 3) {
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
    for (let k = i; k < i + 3; k++) {
      if (nx >= ny && nx >= nz) uv.setXY(k, p.getZ(k) / d + 0.5, p.getY(k) / h + 0.5);
      else if (ny >= nz) uv.setXY(k, p.getZ(k) / d + 0.5, p.getX(k) / w + 0.5);
      else uv.setXY(k, p.getX(k) / w + 0.5, p.getY(k) / h + 0.5);
    }
  }
  return g.translate(x, y, z);
}

/**
 * Her satchel: a red canvas bag, bound and stitched round, its flap folded over the top and buckled down by two straps, on a strap over her left
 * shoulder to her right hip (laid on her: `fitStrap`).
 */
export function satchelModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'satchel';
  const bag = new THREE.Group();
  bag.name = 'bag';
  g.add(bag);
  const { across, up, long } = SATCHEL;
  const out = -across / 2;
  const canvas = [
    softBox(across, up, long, 0.014, 0, 0, 0),
    softBox(across + 0.014, 0.01, long + 0.012, 0.004, -0.003, up / 2 + 0.002, 0), // the flap over the top
    softBox(0.008, 0.125, long + 0.012, 0.0035, out - 0.006, up / 2 - 0.058, 0), // and down its face
  ];
  const leather: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  for (const z of [-0.075, 0.075]) {
    leather.push(softBox(0.004, 0.1, 0.022, 0.0015, out - 0.0115, 0.005, z)); // down off the flap, through its buckle
    leather.push(softBox(0.004, 0.05, 0.026, 0.0015, out - 0.002, -0.05, z)); // the tab on the bag it goes into
    const frame = new THREE.TorusGeometry(0.0205, 0.0024, 6, 4).rotateZ(Math.PI / 4).rotateY(Math.PI / 2); // four sides, square to the bag
    metal.push(frame.toNonIndexed().translate(out - 0.0145, -0.026, z));
    metal.push(softBox(0.003, 0.0035, 0.03, 0.001, out - 0.0155, -0.026, z)); // its prong's bar
  }
  metal.push(new THREE.TorusGeometry(0.02, 0.003, 6, 12).rotateY(Math.PI / 2).toNonIndexed().translate(0.01, up / 2 + 0.012, 0)); // the ring its strap is on
  for (const [name, geos, material] of [['bagCanvas', canvas, BAG], ['bagStraps', leather, STRAP], ['bagBuckles', metal, BUCKLE]] as const) {
    const merged = mergeGeometries([...geos]);
    for (const x of geos) x.dispose();
    const m = new THREE.Mesh(merged, material);
    m.name = name;
    bag.add(m);
  }
  const strap = new THREE.SkinnedMesh(new THREE.BufferGeometry(), WORN_STRAP); // laid over her front and her back, and skinned to her as her clothes are, by `fitStrap`
  strap.name = 'strap';
  strap.frustumCulled = false;
  g.add(strap);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** How a point of the strap moves with her: each bone it goes with and its share. */
type StrapSkin = Map<number, number>;
/** Where the strap touches her: the point, in her own frame, which way her cloth faces there and how it moves. */
interface StrapTouch { at: THREE.Vector3; faces: THREE.Vector3; skin: StrapSkin }

type Corners = THREE.BufferGeometry['attributes'][string];
/** A garment as she stands now: its points in the world, its triangles and its skinning, in plain lists, as she is dressed in play, where nothing is built. */
interface Cloth { at: Float32Array; tris: THREE.BufferAttribute | null; from: number; to: number; side: THREE.Side; box: THREE.Box3; skinIndex: Corners; skinWeight: Corners }
/** Where a ray meets one: how far along it, which triangle, and where in it. */
interface ClothHit { distance: number; at: THREE.Vector3; faces: THREE.Vector3; skin: StrapSkin }

/** The garment posed once, where a ray at the garment itself poses each of its triangles afresh. */
function stoodStill(mesh: THREE.SkinnedMesh): Cloth {
  const { attributes: { position, skinIndex, skinWeight }, index, drawRange } = mesh.geometry;
  const p = new THREE.Vector3();
  const at = new Float32Array(position.count * 3);
  const box = new THREE.Box3();
  for (let i = 0; i < position.count; i++) {
    box.expandByPoint(mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld));
    p.toArray(at, i * 3);
  }
  const { side } = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return { at, tris: index, from: drawRange.start, to: Math.min(index ? index.count : position.count, drawRange.start + drawRange.count), side, box, skinIndex, skinWeight };
}

/** The skinning of a point of a garment's triangle: its three corners' weights, each by how near it the point is. */
function skinAt({ skinIndex, skinWeight }: Cloth, corners: number[], near: THREE.Vector3): StrapSkin {
  const skin: StrapSkin = new Map();
  corners.forEach((i, n) => {
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k) * near.getComponent(n);
      if (w > 0) skin.set(skinIndex.getComponent(i, k), (skin.get(skinIndex.getComponent(i, k)) ?? 0) + w);
    }
  });
  return skin;
}

const _corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
const _met = new THREE.Vector3();
const _near = new THREE.Vector3();

/** The first of the garments' cloth a ray meets that `wanted` takes, seen from the side each is drawn on. */
function firstCloth(ray: THREE.Ray, clothes: Cloth[], wanted: (skin: StrapSkin) => boolean): ClothHit | null {
  let first: ClothHit | null = null;
  const [a, b, c] = _corner;
  for (const cloth of clothes) {
    if (!ray.intersectsBox(cloth.box)) continue;
    const { at, tris, side } = cloth;
    for (let t = cloth.from; t + 2 < cloth.to; t += 3) {
      for (let k = 0; k < 3; k++) _corner[k].fromArray(at, (tris ? tris.getX(t + k) : t + k) * 3);
      if (!(side === THREE.BackSide ? ray.intersectTriangle(c, b, a, true, _met) : ray.intersectTriangle(a, b, c, side === THREE.FrontSide, _met))) continue;
      const distance = _met.distanceTo(ray.origin);
      if ((first && distance >= first.distance) || !THREE.Triangle.getBarycoord(_met, a, b, c, _near)) continue;
      const skin = skinAt(cloth, [0, 1, 2].map((k) => (tris ? tris.getX(t + k) : t + k)), _near);
      if (wanted(skin)) first = { distance, at: _met.clone(), faces: THREE.Triangle.getNormal(a, b, c, new THREE.Vector3()), skin };
    }
  }
  return first;
}

/** Its four largest shares, made up to one. */
function fourOf(skin: StrapSkin): [number, number][] {
  const top = [...skin].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
  return top.map(([b, w]) => [b, w / sum]);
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
  declare bag: THREE.Object3D;
  declare sitHips: THREE.Vector3;
  declare standHips: THREE.Vector3;
  declare parcel: THREE.Group;
  declare mode: 'seat' | 'foot' | null;
  declare anim: string | null;
  declare waveT: number;
  declare wears: string[];
  declare curled: boolean;
  declare overBag: Pose & { bones: { RightArm: number[] } };
  declare floor: number;
  declare load: THREE.Object3D | null;

  /** `gltf` the girls' model; `scene` where she stands when out of the van; `roles` the day's clothes (npc/roles.ts); `weather` what she is first dressed for. */
  constructor(gltf: CharacterModel, scene: THREE.Object3D, roles: Pick<RolesToday, 'dress'> = new RolesToday(0, 0), weather: RoleWeather = {}) {
    this.scene = scene;
    this.roles = roles;
    this.rig = new CharacterRig(gltf, POSTIE.height);
    this.dressedFor = null;
    this.satchel = satchelModel();
    const bag = this.satchel.getObjectByName('bag');
    if (!bag) throw new TypeError('The satchel has no bag');
    this.bag = bag;
    this.dress(weather);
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
    this.curled = false;
    this.overBag = { bones: { RightArm: [0, 0, 0] }, hands: {} }; // one pose kept, turned a little further each frame
    this.floor = 0;
    this.load = null; // the parcel as it stands in the back (postVan.ts)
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
   * shoulder down her front, bridging between her breasts, and down her back, to the bag at her right hip (postieStrap.js). The bag hangs on her
   * hips, so it stays down by them however far she bends, and each point of the strap moves as the cloth it lies on does, from her shoulder's to
   * her hips' where it meets the bag. On her upper back's bone, the whole of it swung up behind her as she squatted.
   */
  fitStrap(): void {
    const rig = this.rig;
    const bone = rig.bones.Hips;
    const body = bodyMesh(rig);
    const need = ['Hips', 'Neck', 'LeftShoulder', 'LeftArm'];
    if (!body || need.some((n) => !rig.bones[n])) return;
    const { skeleton } = body;
    const bag = this.bag;
    rig.root.add(this.satchel); // the strap beside her model, not in it: her body is found as the first skinned mesh in there (outfit.ts bodyMesh)
    bone.add(bag);
    rig.withRestPose(() => {
      rig.root.updateMatrixWorld(true);
      skeleton.update();
      const clothes: Cloth[] = [];
      rig.model.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh) || o.skeleton !== skeleton || /ponytail|strap|collar/i.test(o.name) || /ponytail/i.test(o.parent?.name ?? '')) return;
        clothes.push(stoodStill(o));
      });
      const local = (n: string): THREE.Vector3 => rig.root.worldToLocal(rig.bones[n].getWorldPosition(new THREE.Vector3()));
      const hips = local('Hips');
      const neck = local('Neck');
      const sh = local('LeftShoulder');
      const arm = local('LeftArm');
      const L = neck.y - hips.y;
      const ray = new THREE.Ray();
      const right = skeleton.bones.map((b) => /^Right(Arm|ForeArm|Hand)/.test(b.name));
      const q = rig.root.getWorldQuaternion(new THREE.Quaternion());
      const hit = (x: number, y: number, z: number, dir: readonly [number, number, number]): StrapTouch | null => {
        ray.set(rig.root.localToWorld(new THREE.Vector3(x, y, z)), new THREE.Vector3(...dir).applyQuaternion(q));
        // Never on her right arm, which hangs beside her over where the strap goes: laid on its sleeve, the strap went with it.
        const h = firstCloth(ray, clothes, (skin) => [...skin].reduce((sum, [b, w]) => sum + (right[b] ? w : 0), 0) < 0.3);
        return h && { at: rig.root.worldToLocal(h.at), faces: h.faces.applyQuaternion(q.clone().invert()), skin: h.skin };
      };
      const hipSkin: StrapSkin = new Map([[skeleton.bones.indexOf(bone), 1]]);
      // The point on top of her shoulder, halfway out along it, that both halves start from.
      // Cast from beside her chin, above her shoulder and well out from her head and hair.
      const topX = sh.x + (arm.x - sh.x) * 0.7;
      const onTop = hit(topX, neck.y + 0.08, (sh.z + arm.z) / 2, [0, -1, 0]) ?? { at: new THREE.Vector3(topX, sh.y + 0.05, sh.z), faces: new THREE.Vector3(0, 1, 0), skin: new Map([[skeleton.bones.indexOf(rig.bones.LeftShoulder), 1]]) };
      const top = [onTop.at.x, onTop.at.y + STRAP_OFF, onTop.at.z];
      // The bag at her right hip, outside her shorts; the strap meets the middle of its top.
      const bagAt = new THREE.Vector3(hips.x - 0.19, hips.y - 0.04, hips.z + 0.03);
      const bagTop = [bagAt.x + 0.01, bagAt.y + SATCHEL.up / 2 + 0.03, bagAt.z];
      const stops = (side: number): number[][] => [
        [top[0], top[1]],
        [top[0] * 0.5 + hips.x * 0.5, hips.y + 0.92 * L],
        [hips.x, hips.y + (side > 0 ? 0.7 : 0.62) * L],
        [hips.x - 0.11, hips.y + 0.4 * L],
        [bagTop[0] + 0.03, bagTop[1] + 0.02],
      ];
      // Measured at the strap's middle and just inside both its edges, and laid on the furthest out of the three, so none of her comes through beside it.
      // Over the round of her shoulder the rays come down at a slant, not flat from in front (or behind), or they skim past it.
      const touch = (side: 1 | -1): StrapTouch[] => along(stops(side), 26).flatMap(([x, y], i) => {
        const slant = Math.max(0, 1 - (i + 1) / 5) * 0.9;
        const [dy, dz] = [-Math.sin(slant), -side * Math.cos(slant)];
        const [mid, ...edges] = [0, -1, 1].map((e) => hit(x + e * STRAP_WIDTH * 0.4, y + e * STRAP_WIDTH * 0.4 - dy * 0.6, onTop.at.z * Math.sin(slant) + hips.z * Math.cos(slant) - dz * 0.6, [0, dy, dz]));
        if (!mid) return [];
        const out = (p: THREE.Vector3): number => -(p.y * dy + p.z * dz);
        const lift = Math.max(0, ...edges.map((e) => (e ? out(e.at) - out(mid.at) : 0)).filter((x) => x < (slant ? 0.012 : 0.03)));
        mid.at.y -= dy * (lift + STRAP_OFF);
        mid.at.z -= dz * lift;
        return [mid];
      });
      // And down her side from where it leaves her front (or back) to the bag, passing from her cloth's keeping to the bag's.
      const down = (half: StrapTouch[]): StrapTouch[] => {
        const last = half[half.length - 1];
        const end = new THREE.Vector3().fromArray(bagTop);
        return [...half, ...[0.25, 0.5, 0.75].map((t) => {
          const skin: StrapSkin = new Map([...last.skin].map(([b, w]) => [b, w * (1 - t)]));
          for (const [b, w] of hipSkin) skin.set(b, (skin.get(b) ?? 0) + w * t);
          return { at: last.at.clone().lerp(end, t), faces: last.faces, skin };
        })];
      };
      const halves = { front: down(touch(1)), back: down(touch(-1)) };
      const points = (half: StrapTouch[]): number[][] => half.map((p) => p.at.toArray());
      const { front, back } = strapHalves({ top, front: points(halves.front), back: points(halves.back), bag: bagTop });
      const p = new THREE.Vector3();
      const n = new THREE.Vector3();
      const m = new THREE.Matrix4();
      const mesh = this.satchel.getObjectByName('strap');
      if (!(mesh instanceof THREE.SkinnedMesh)) throw new TypeError('The satchel has no strap');
      mesh.geometry.dispose();
      // One strap from the bag up her back, over her shoulder and down her front to the bag: two halves met at an angle on her shoulder.
      const pts = [...back.slice(1).reverse(), ...front];
      const skins = [hipSkin, ...halves.back.map((t) => t.skin).reverse(), onTop.skin, ...halves.front.map((t) => t.skin), hipSkin].map(fourOf);
      const shoulder = back.length - 1;
      // Flat on top of her shoulder, on her back and on her front, then against her side down to the bag.
      const geo = ribbonGeometry(pts, STRAP_WIDTH, 0.004, pts.map((_, i) => {
        const [over, round] = [Math.max(0, 1 - Math.abs(i - shoulder) / 6), Math.max(0, 1 - Math.min(i, pts.length - 1 - i) / 7)];
        // Tilted as her shoulder slopes there, or its outer edge stood up off it.
        const { x, y, z } = onTop.faces;
        return [over * x - round, over * y, over * z + Math.sign(i - shoulder) * (1 - Math.max(over, round))];
      }));
      // Each corner carried back from where she stands to her stored pose through its own skinning, as her garments' are.
      const { position, normal } = geo.attributes;
      const index = new Uint16Array(position.count * 4);
      const weight = new Float32Array(position.count * 4);
      const posed = new THREE.Matrix4();
      for (let i = 0; i < position.count; i++) {
        m.elements.fill(0);
        skins[Math.floor(i / 4)].forEach(([b, w], k) => { // a ribbon's four corners a point
          index[i * 4 + k] = b;
          weight[i * 4 + k] = w;
          posed.multiplyMatrices(skeleton.bones[b].matrixWorld, skeleton.boneInverses[b]).elements.forEach((x, e) => { m.elements[e] += x * w; });
        });
        m.invert().multiply(rig.root.matrixWorld);
        p.fromBufferAttribute(position, i).applyMatrix4(m);
        n.fromBufferAttribute(normal, i).transformDirection(m);
        position.setXYZ(i, p.x, p.y, p.z);
        normal.setXYZ(i, n.x, n.y, n.z);
      }
      geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
      mesh.geometry = geo;
      mesh.bind(skeleton, new THREE.Matrix4());
      m.copy(bone.matrixWorld).invert().multiply(rig.root.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(bagAt.x, bagAt.y, bagAt.z)).decompose(bag.position, bag.quaternion, bag.scale);
    });
  }

  hide(): void {
    this.rig.root.visible = false;
    this.parcel.visible = false;
    this.scene.add(this.rig.root);
    this.mode = null;
  }

  /** Kept out of the scene while she is in another of her uniforms (trafficView.ts `bevs`), so what waits costs no frame anything; or back in it, hidden. */
  shelve(away: boolean): void {
    this.hide();
    if (away) this.scene.remove(this.rig.root, this.parcel);
    else this.scene.add(this.parcel);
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
    this.load = part(body.object, 'postParcel') ?? null;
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
        this.floor = groundAt(d.x, d.z);
        rig.root.position.set(d.x, this.floor, d.z);
        rig.root.rotation.set(0, d.heading, 0);
        const anim = d.walking ? 'Walking' : 'Idle';
        const way = d.backwards ? `${anim} back` : anim;
        if (this.anim !== way) {
          rig.play(anim, { fade: 0.25, timeScale: d.backwards ? -1 : 1 });
          this.anim = way;
        }
        pose = this.handsFor(act, d.carrying);
        // Eased on and off, as her hands come to the van and the parcel.
        const { RightArm } = this.overBag.bones;
        RightArm[2] += ((pose === EMPTY_POSE ? -OVER_BAG : 0) - RightArm[2]) * 0.12;
        if (pose === EMPTY_POSE) pose = this.overBag;
      }
    }
    rig.pose = pose;
  }

  /** Her pose on her feet: at the back doors, leaning in, carrying, putting it down. Frames are her chest's (x her left, y up, z forward). */
  handsFor(act: DriverAction | null | undefined, carrying: boolean | undefined): Pose {
    // Both hands on the parcel's sides, its middle at `m`.
    const side = (m: readonly number[], s: 1 | -1, w = 1, off = 0): PoseHand => ({
      frame: 'chest', at: [m[0] + s * (WRIST[0] + off), m[1] + WRIST[1], m[2] + WRIST[2]], pole: [s * 0.9, -0.5, -0.3], w, fingers: GRIP.fingers, palm: [-s, 0, 0],
    });
    const both = (m: readonly number[], w = 1, off = 0): Record<string, PoseHand> => ({ left: side(m, 1, w, off), right: side(m, -1, w, off) });
    const k = act?.k ?? 0;
    if (act?.kind === 'shutBack' && carrying) {
      // The parcel kept in the crook of her left arm, her right hand off its side to push the door to and back again, out round its corner.
      const t = smooth(Math.min(1, k / 0.2, (1 - k) / 0.25));
      const hold = side(CARRY, -1);
      const edge = this.edgeFromChest();
      const at = hold.at.map((x, i) => x + (edge[i] - x) * t);
      at[0] = Math.min(at[0] - 0.08 * Math.sin(Math.PI * t), hold.at[0]); // never in past the parcel's side: the door goes on to at her push
      at[2] = Math.min(at[2], 0.32);
      return { bones: {}, hands: { left: side(CARRY, 1), right: { ...hold, at, pole: [-0.9, -0.5 + 0.6 * t, -0.3], fingers: [0, GRIP.fingers[1] + 0.92 * t, GRIP.fingers[2] + 0.4 * t], palm: [t - 1, 0, t] } } };
    }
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
      // Stepped in to the back, she leans in, her hands come to the parcel's sides where it stands, and it comes up off the load and back against her as she straightens.
      const span = (from: number, to: number): number => smooth(Math.min(1, Math.max(0, (k - from) / (to - from))));
      const lean = span(0.2, 0.42) * (1 - span(0.56, 0.76));
      const drawn = span(PICK, 0.76); // how far it has come from the load to her
      const from = this.loadFromChest();
      const at = CARRY.map((x, i) => x + (from[i] - x) * (k < PICK ? lean : 1 - drawn));
      at[1] += LIFT_OVER * Math.sin(Math.PI * drawn);
      return { bones: { Spine: [0.75 * lean, 0, 0], Spine1: [0.4 * lean, 0, 0] }, hands: both(at, span(0.1, 0.36), PARTED * (1 - span(0.38, PICK - 0.02))) };
    }
    if (act?.kind === 'putDown') {
      const down = Math.sin(Math.PI * k);
      const turn = (x: number): number[] => [x * down, 0, 0];
      const legs = { UpLeg: turn(-SQUAT.thigh), Leg: turn(SQUAT.thigh + SQUAT.shin), Foot: turn(-SQUAT.shin) }; // her feet flat (`plant` lowers her)
      const bones = Object.fromEntries(['Left', 'Right'].flatMap((l) => Object.entries(legs).map(([b, r]) => [l + b, r])));
      return { bones: { Spine: turn(0.85), Spine1: turn(0.35), ...bones }, hands: both(CARRY.map((x, i) => x + (LOW[i] - x) * down), 1 - smooth(Math.min(1, Math.max(0, (k - LET_GO - SET_DOWN) / 0.3))), PARTED * opened(k)) };
    }
    if (carrying) return { bones: {}, hands: both(CARRY) }; // the parcel in both hands, in front of her
    return EMPTY_POSE;
  }

  /** Lowers her by however far her bent legs have lifted her lower foot off the ground, so she squats on her feet as she puts the parcel down. */
  plant(x: number, z: number, down: number): void {
    const { LeftFoot, RightFoot } = this.rig.bones;
    if (!LeftFoot || !RightFoot) return;
    // Her idle stands on one leg more than the other, so the same bend left one foot 8 cm up: that knee is let out until its foot is level.
    const up = LeftFoot.getWorldPosition(_a).y - RightFoot.getWorldPosition(_b).y;
    const side = up > 0 ? 'Left' : 'Right';
    const [knee, ankle] = [this.rig.bones[`${side}Leg`], this.rig.bones[`${side}Foot`]];
    if (knee && ankle) {
      const back = knee.getWorldPosition(_a).sub(ankle.getWorldPosition(_b)); // from her ankle to her knee: how far one swings as the other turns
      const turn = Math.min(0.5, Math.abs(up) / Math.max(0.15, Math.hypot(back.x, back.z))) * down;
      this.turnOn(knee, -turn);
      this.turnOn(ankle, turn); // and her sole kept as it was
    }
    LeftFoot.getWorldPosition(_a);
    RightFoot.getWorldPosition(_b);
    const { position, rotation } = this.rig.root;
    const [sin, cos] = [Math.sin(rotation.y), Math.cos(rotation.y)];
    const ahead = (((_a.x + _b.x) / 2 - x) * sin + ((_a.z + _b.z) / 2 - z) * cos) * down; // and back under her, as her knees went forward
    position.set(position.x - sin * ahead, position.y - Math.max(0, Math.min(_a.y, _b.y) - this.floor - ANKLE), position.z - cos * ahead);
    this.rig.root.updateMatrixWorld(true);
  }

  /** Turns a bone by `angle` about the line across her, whichever way its own axes lie. */
  turnOn(bone: THREE.Object3D, angle: number): void {
    if (!bone.parent) return;
    const parent = bone.parent.getWorldQuaternion(_q);
    const across = _a.set(1, 0, 0).applyAxisAngle(UP, this.rig.root.rotation.y).applyQuaternion(parent.invert());
    bone.quaternion.premultiply(_q.setFromAxisAngle(across, angle));
    bone.updateMatrixWorld(true);
  }

  /** The back door's edge, where her hands go on it, in her chest's frame. */
  edgeFromChest(): number[] {
    return this.fromChest(this.rig.poseSeat, CARRY);
  }

  /** The parcel's middle as it stands on the load, in her chest's frame. */
  loadFromChest(): number[] {
    return this.fromChest(this.load, REACH);
  }

  /** Where `o` is in her chest's frame, or `none` without it. */
  fromChest(o: THREE.Object3D | null, none: number[]): number[] {
    const chest = this.rig.handFrame('chest');
    if (!chest || !o) return none;
    // Her own heading, not the frame's: that is the last figure posed, which before her own update is one of the girls.
    return o.getWorldPosition(_a).sub(chest.origin).applyQuaternion(this.rig.root.getWorldQuaternion(_q).invert()).toArray();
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

  /**
   * After the rig has updated: her fingers closed under the parcel, and it in her hands, or on the ground where she let it go. It goes where her left
   * hand is, which never leaves it, so it can't come apart from her.
   */
  afterRig(visit: Pick<PostVisit, 'driver' | 'tookParcel'>): void {
    const rig = this.rig;
    const d = visit.driver;
    const act = d.action;
    const down = act?.kind === 'putDown' ? Math.max(0, act.k - LET_GO) : 0;
    const holding = d.carrying || (act?.kind === 'reach' && act.k > PICK);
    this.parcel.visible = !!holding && rig.root.visible;
    if (this.load) this.load.visible = !holding && !visit.tookParcel; // the one parcel: in the back until it is in her hands
    const l = rig.bones.LeftHand;
    if (act?.kind === 'putDown') this.plant(d.x, d.z, Math.sin(Math.PI * act.k));
    if (!l || !(this.parcel.visible || this.curled)) return;
    rig.root.getWorldQuaternion(_q);
    const held = this.parcel.visible && down < SET_DOWN;
    const open = act?.kind === 'putDown' ? opened(act.k) : 0;
    for (const side of [1, -1]) {
      if (!rig.bones[ARMS[side].hand]) continue;
      // Her right hand is off it while it shuts the van's door; let go, her fingers go back to how she has them.
      const closed = held && !(side < 0 && act?.kind === 'shutBack');
      curlHand(rig, side, _a.fromArray(GRIP.fingers).applyQuaternion(_q), _b.set(-side, 0, 0).applyQuaternion(_q), closed ? GRIP.curl.map((c) => c * (1 - open)) : 0, 1, false);
    }
    this.curled = held;
    if (!this.parcel.visible) return;
    this.parcel.quaternion.copy(_q);
    this.parcel.position.copy(_a.fromArray(WRIST).setX(WRIST[0] + PARTED * open).applyQuaternion(_q)).negate().add(l.getWorldPosition(_b));
    if (this.load && act?.kind === 'reach' && act.k < PICK + LIFTED) this.parcel.position.lerp(this.load.getWorldPosition(_a), 1 - smooth((act.k - PICK) / LIFTED)); // off the load without a jump
    if (down <= 0) return;
    // Set down: from her hands onto the ground, where the one that is left there will be (trafficHost.ts), and there while she straightens up.
    _a.set(d.x + Math.sin(d.heading) * SET_AHEAD, this.floor + PARCEL.h / 2, d.z + Math.cos(d.heading) * SET_AHEAD);
    if (down < SET_DOWN) this.parcel.position.lerp(_a, smooth(down / SET_DOWN));
    else this.parcel.position.copy(_a);
  }
}
