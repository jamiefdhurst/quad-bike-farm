// The hens, the pig and their run and sty, drawn from what world/farmAnimals.js says. All procedural, all ordinary lit materials (so the
// day's light and the night dim them without help). The fences are solid to you and to vehicles (static boxes in the physics world), the
// animals are not: they are kinematic and keep to their own rectangles.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildHenHouse, buildPigArk } from './orchardKit.ts';
import { createRandom } from '../core/random.ts';
import { timberTexture } from './kits/timber.ts';
import { fencePostPieces, fenceRailGeometry, hexNettingMaterial, HEX_NETTING } from './kits/fencing.ts';
import { orchardSpots } from './runGround.ts';
import { henModel, henPose, poseHen, type HenBreedName, type HenModel } from './kits/farmAnimals.ts';
import { pigModel, pigPose, posePig, type PigModel } from './kits/pig.ts';
import { troughModel, type TroughModel } from './kits/stockGear.ts';
import type { FarmAnimals } from './farmAnimals.ts';
import type * as R from '@dimforge/rapier3d';

type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
type GroundAt = (x: number, z: number) => number;
/** A hen as drawn (the farm animals kit's `henModel`), her own phase so they don't all peck together, and the way she faced last frame (to step as she turns). */
interface HenBody { model: HenModel; phase: number; heading: number }

/** Each hen's size beside the kit's (#1397): a flock's hens differ by a few per cent, the Sussex the biggest, as a heavier breed. */
const HEN_SIZE = [1, 1.05, 0.95, 0.98];
/** The four hens' breeds (#1397): two rust-red hybrids, a Light Sussex and a speckled one, all hens. */
const HEN_FLOCK: readonly HenBreedName[] = ['hybrid', 'sussex', 'hybrid', 'speckled'];
const FENCE_H = 1.05;

const mat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const shadowed = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((m) => {
    if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true;
  });
  return o;
};

/** How the hens' run is wired (#1396): the netting stapled to the rails' outer face, from 3 cm into the ground up to the top rail's top. */
const NETTING = { out: 0.093, below: 0.03, top: 1.05, every: 0.5 };

/**
 * The netting along one side from `a` to `b` (each [x, z]), `out` metres outside the posts' line toward `(ox, oz)`, its foot `NETTING.below` in the
 * ground (sampled every `NETTING.every` metres) and its top `NETTING.top` over the ground at the posts it runs between, reaching `reach` past each
 * end to meet the next side's. Positions, normals and uvs in tiles of the netting's texture, for one mesh of every side.
 */
function nettingSide(a: readonly number[], b: readonly number[], ox: number, oz: number, posts: ReadonlyArray<{ x: number, z: number, y: number }>, groundAt: GroundAt, reach: number): THREE.BufferGeometry {
  const [ax = 0, az = 0] = a;
  const [bx = 0, bz = 0] = b;
  const len = Math.hypot(bx - ax, bz - az);
  const ux = (bx - ax) / len;
  const uz = (bz - az) / len;
  const steps = Math.max(1, Math.ceil((len + reach * 2) / NETTING.every));
  const topAt = (s: number) => { // the rails' line: straight from post to post at each post's ground
    const k = Math.min(posts.length - 2, Math.max(0, Math.floor((s / len) * (posts.length - 1))));
    const p = posts[k];
    const q = posts[k + 1];
    if (!p || !q) return NETTING.top;
    const f = Math.min(1, Math.max(0, (s / len) * (posts.length - 1) - k));
    return p.y + (q.y - p.y) * f + NETTING.top;
  };
  const position: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = -reach + ((len + reach * 2) * i) / steps;
    const x = ax + ux * s + ox * NETTING.out;
    const z = az + uz * s + oz * NETTING.out;
    const foot = groundAt(x, z) - NETTING.below;
    const top = topAt(s);
    position.push(x, foot, z, x, top, z);
    uv.push(s / HEX_NETTING.tileU, (foot - groundAt(x, z)) / HEX_NETTING.tileV, s / HEX_NETTING.tileU, (top - groundAt(x, z)) / HEX_NETTING.tileV);
  }
  const index: number[] = [];
  for (let i = 0; i < steps; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/**
 * A fence of the fencing kit's line posts and rails (or boards) along a rectangle's four sides, solid in the physics world; a wired one has the
 * galvanised hexagonal netting stapled round the outside of its rails, as one mesh. Returns the group.
 */
function buildFence(rect: Rect, { boards, groundAt, physics, RAPIER }: { boards: boolean, groundAt: GroundAt, physics: R.World, RAPIER: typeof R }): THREE.Group {
  const g = new THREE.Group();
  const random = createRandom(0xfe4ce + Math.round(rect.minX * 3 + rect.minZ * 5));
  // Weathered boards, the grain along them: the bare timber's grain runs up its texture and a rail's faces run along it, so it is turned a quarter.
  const grain = timberTexture(random, 'bare', [128, 98, 66]);
  grain.center.set(0.5, 0.5);
  grain.rotation = Math.PI / 2;
  const wood = mat(0xffffff, { map: grain });
  const post = mat(0xffffff, { map: timberTexture(random, 'bare', [84, 62, 40]) }); // creosoted posts
  const netting: THREE.BufferGeometry[] = [];
  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  const sides = [
    { x1: rect.minX, z1: rect.minZ, x2: rect.maxX, z2: rect.minZ },
    { x1: rect.maxX, z1: rect.minZ, x2: rect.maxX, z2: rect.maxZ },
    { x1: rect.maxX, z1: rect.maxZ, x2: rect.minX, z2: rect.maxZ },
    { x1: rect.minX, z1: rect.maxZ, x2: rect.minX, z2: rect.minZ },
  ];
  for (const s of sides) {
    const len = Math.hypot(s.x2 - s.x1, s.z2 - s.z1);
    const yaw = Math.atan2(s.x2 - s.x1, s.z2 - s.z1);
    const mx = (s.x1 + s.x2) / 2;
    const mz = (s.z1 + s.z2) / 2;
    const ground = groundAt(mx, mz);
    const posts = Math.max(2, Math.round(len / 1.6) + 1);
    const at: Array<{ x: number, z: number, y: number }> = [];
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const px = s.x1 + (s.x2 - s.x1) * t;
      const pz = s.z1 + (s.z2 - s.z1) * t;
      const py = groundAt(px, pz);
      at.push({ x: px, z: pz, y: py });
      for (const piece of fencePostPieces('line', { height: FENCE_H, yaw })) g.add(new THREE.Mesh(piece.geo.translate(px, py, pz), post));
    }
    const out = { x: s.x1 === s.x2 ? Math.sign(mx - cx) : 0, z: s.z1 === s.z2 ? Math.sign(mz - cz) : 0 }; // the rails are nailed on the outer face of the posts
    if (!boards) netting.push(nettingSide([s.x1, s.z1], [s.x2, s.z2], out.x, out.z, at, groundAt, NETTING.out));
    const rails = boards ? [0.18, 0.42, 0.66, 0.9] : [0.35, 0.7, 1.02];
    // Each bay's rails and wire run from post to post at the ground's height at each, so on a slope they follow it rather than float off the posts. The end bays
    // reach 7 cm past the corner posts, to meet the next side's.
    const step = len / (posts - 1);
    for (let i = 0; i + 1 < posts; i++) {
      const a = at[i];
      const b = at[i + 1];
      const pre = i === 0 ? 0.07 : 0;
      const post2 = i + 2 === posts ? 0.07 : 0;
      const tilt = Math.atan2(b.y - a.y, step);
      const along = (post2 - pre) / 2; // where the bay's middle moves to with its ends' reach
      const bx = (a.x + b.x) / 2 + Math.sin(yaw) * along;
      const bz = (a.z + b.z) / 2 + Math.cos(yaw) * along;
      const by = (a.y + b.y) / 2 + Math.sin(tilt) * along;
      const span = Math.hypot(step, b.y - a.y) + pre + post2;
      const piece = (geo: THREE.BufferGeometry, material: THREE.Material, y: number, outward: number) => {
        const m = new THREE.Mesh(geo, material);
        m.position.set(bx + out.x * outward, by + y, bz + out.z * outward);
        m.rotation.order = 'YXZ';
        m.rotation.y = yaw;
        m.rotation.x = -tilt;
        g.add(m);
      };
      for (const y of rails) piece(fenceRailGeometry(span, boards ? 'board' : 'sawn'), wood, y, 0.07);
    }
    // Solid to you and to vehicles.
    const half = len / 2;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    physics.createCollider(RAPIER.ColliderDesc.cuboid(0.07, FENCE_H / 2, half).setTranslation(mx, ground + FENCE_H / 2, mz).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  }
  shadowed(g);
  if (netting.length) { // the run's netting, one mesh round all four sides; its shadow is too fine to see, so it casts none
    const wire = new THREE.Mesh(mergeGeometries(netting), hexNettingMaterial());
    wire.name = 'run netting';
    wire.receiveShadow = true;
    g.add(wire);
  }
  return g;
}

/** How far a house is set into the ground, so where the slope under it is not quite a plane its feet still meet the ground (#1396). */
const SET_IN = 0.012;

/**
 * A house from orchardKit.ts stood on the ground at (x, z), still facing +x, leant to the slope it stands on (#1396): the orchard falls about 7 cm
 * a metre, so a house stood level at its middle had its downhill legs, skids, ramp foot and feeder off the ground. Leant to the plane through the
 * ground a metre either way, each foot is within a centimetre of the ground under it, and `SET_IN` takes up the rest.
 */
function placed<T extends THREE.Object3D>(house: T, x: number, z: number, groundAt: GroundAt): T {
  const dx = (groundAt(x + 1, z) - groundAt(x - 1, z)) / 2;
  const dz = (groundAt(x, z + 1) - groundAt(x, z - 1)) / 2;
  house.position.set(x, groundAt(x, z) - SET_IN, z);
  house.rotation.set(-Math.atan(dz), 0, Math.atan(dx));
  return house;
}

export class FarmAnimalsView {
  declare animals: Pick<FarmAnimals, 'pen' | 'sty' | 'hens' | 'pig' | 'troughFeed'>;
  declare groundAt: GroundAt;
  declare root: THREE.Group;
  declare hens: HenBody[];
  declare pig: PigModel;
  declare trough: TroughModel;
  declare time: number;

  constructor({ scene, animals, groundAt, physics, RAPIER }: {
    scene: THREE.Object3D, animals: Pick<FarmAnimals, 'pen' | 'sty' | 'hens' | 'pig' | 'troughFeed'>, groundAt: GroundAt, physics: R.World, RAPIER: typeof R,
  }) {
    this.animals = animals;
    this.groundAt = groundAt;
    this.root = new THREE.Group();
    this.root.name = 'farmAnimals';
    scene.add(this.root);
    const { pen, sty } = animals;
    const random = createRandom(0x0c4a); // the same boards and tin on every farm
    this.root.add(buildFence(pen, { boards: false, groundAt, physics, RAPIER }));
    this.root.add(buildFence(sty, { boards: true, groundAt, physics, RAPIER }));
    const spots = orchardSpots(pen, sty); // where runGround.ts paints the ground worn round them
    this.root.add(placed(buildHenHouse(random), spots.henHouse.x, spots.henHouse.z, groundAt));
    this.root.add(placed(buildPigArk(random), spots.ark.x, spots.ark.z, groundAt));
    // The pig's galvanised trough against the sty's fence (#1399), leant to the slope like the houses, its pellets filled from what she has been given.
    this.trough = troughModel({ kind: 'feed', random: createRandom(0x7f0e), setIn: SET_IN });
    this.root.add(placed(this.trough.group, spots.trough.x, spots.trough.z, groundAt));
    this.hens = animals.hens.map((h, i) => {
      const model = henModel(HEN_FLOCK[i % HEN_FLOCK.length] ?? 'hybrid');
      // each her own size, as hens of one flock are not (the critic saw four of one bird), and casting and taking shadows as main's hens did
      model.group.scale.setScalar(HEN_SIZE[i % HEN_SIZE.length] ?? 1);
      model.group.userData.creature = true; // moves about on her own, so never in the still merge (staticMerge.ts)
      this.root.add(shadowed(model.group));
      return { model, phase: i * 1.7, heading: h.heading };
    });
    this.pig = pigModel(); // a Gloucestershire Old Spot from the farm animals kit (#1398)
    this.pig.group.userData.creature = true; // never merged with the sty while she sleeps: she stood up drawn where she lay (staticMerge.ts)
    this.root.add(this.pig.group);
    this.time = 0;
    this.update(0);
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    this.animals.hens.forEach((h, i) => {
      const v = this.hens[i];
      if (!v) return;
      const g = v.model.group;
      g.position.set(h.x, this.groundAt(h.x, h.z), h.z);
      g.rotation.y = h.heading;
      // She steps as she turns on the spot as well as when she walks (#1397).
      const turning = dt > 0 ? Math.abs(Math.atan2(Math.sin(h.heading - v.heading), Math.cos(h.heading - v.heading))) / dt : 0;
      v.heading = h.heading;
      poseHen(v.model, henPose({ mode: h.mode, t, phase: v.phase, pace: Math.max(h.speed, turning * 0.05) }));
    });
    const pg = this.animals.pig;
    this.pig.group.position.set(pg.x, this.groundAt(pg.x, pg.z), pg.z);
    this.pig.group.rotation.y = pg.heading;
    // A short-stepped walk, her snout down rooting, up and round to look at you, lying flat on her side, her ears and tail with it (#1398).
    this.trough.fill(this.animals.troughFeed); // rewritten in place only when the level has moved
    // Eating at her trough she is posed rooting: her snout down in it, nudging (#1399).
    posePig(this.pig, pigPose({ mode: pg.mode === 'eat' ? 'root' : pg.mode, t, phase: 0.7, pace: pg.speed, look: pg.lookYaw, looking: pg.look > 0 }));
  }
}
