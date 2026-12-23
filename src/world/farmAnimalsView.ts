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
import type { FarmAnimals } from './farmAnimals.ts';
import type * as R from '@dimforge/rapier3d';

type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
type GroundAt = (x: number, z: number) => number;
/** A hen as drawn: her group, her neck to nod, her wings to flap, and her own phase so they don't all peck together. */
interface HenBody { group: THREE.Group; neck: THREE.Group; wings: Array<{ pivot: THREE.Group, side: number }>; phase: number }
/** The pig as drawn. */
interface PigBody { group: THREE.Group; body: THREE.Object3D; head: THREE.Object3D; legs: THREE.Group[] }

const HEN_COLOURS = [
  { body: 0x9a5a2c, wing: 0x7e4520 }, // brown
  { body: 0xe9e4d6, wing: 0xd3ccb8 }, // white
  { body: 0x7a3a22, wing: 0x5f2c19 }, // red
  { body: 0x2b2b2e, wing: 0x1c1c1f }, // black
];
const PIG_PINK = 0xe8a8a0;
const FENCE_H = 1.05;

const mat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
const shadowed = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((m) => {
    if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true;
  });
  return o;
};

function buildHen(look: { body: number, wing: number }, phase: number): HenBody {
  const g = new THREE.Group();
  const feather = mat(look.body);
  const wingMat = mat(look.wing);
  const red = mat(0xc22a22);
  const yellow = mat(0xd9a830);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), feather);
  body.scale.set(0.115, 0.13, 0.19);
  body.position.set(0, 0.22, 0);
  g.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), wingMat);
  tail.rotation.x = -2.1;
  tail.position.set(0, 0.3, -0.2);
  g.add(tail);
  const wings = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.1, 0.27, 0.0);
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.2), wingMat);
    w.position.set(side * 0.01, -0.04, -0.02);
    pivot.add(w);
    g.add(pivot);
    wings.push({ pivot, side });
  }
  const neck = new THREE.Group(); // pivots at the shoulder so a peck tips it forward
  neck.position.set(0, 0.28, 0.13);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.14, 8), feather);
  stalk.position.y = 0.07;
  neck.add(stalk);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), feather);
  head.position.set(0, 0.16, 0.015);
  neck.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 6), yellow);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.155, 0.065);
  neck.add(beak);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.05), red);
  comb.position.set(0, 0.205, 0.012);
  neck.add(comb);
  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), red);
  wattle.position.set(0, 0.125, 0.05);
  neck.add(wattle);
  g.add(neck);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 5), yellow);
    leg.position.set(side * 0.04, 0.06, 0.0);
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.008, 0.06), yellow);
    foot.position.set(side * 0.04, 0.004, 0.015);
    g.add(foot);
  }
  shadowed(g);
  return { group: g, neck, wings, phase };
}

function buildPig(): PigBody {
  const g = new THREE.Group();
  const skin = mat(PIG_PINK, { roughness: 0.75 });
  const dark = mat(0xc98880, { roughness: 0.8 });
  const body = new THREE.Group(); // lowers when she lies down
  const trunk = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skin);
  trunk.scale.set(0.34, 0.34, 0.62);
  trunk.position.set(0, 0.52, 0);
  body.add(trunk);
  const head = new THREE.Group();
  head.position.set(0, 0.5, 0.55);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skin);
  skull.scale.set(1, 0.95, 1.05);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.17, 10), dark);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.05, 0.22);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 10), mat(0xb87068));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.05, 0.31);
  head.add(nose);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.15, 5), dark);
    ear.position.set(side * 0.13, 0.17, 0.0);
    ear.rotation.set(0.5, 0, -side * 0.6);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), mat(0x1a1a1a));
    eye.position.set(side * 0.12, 0.05, 0.16);
    head.add(eye);
  }
  body.add(head);
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 5, 10, Math.PI * 1.6), dark);
  tail.position.set(0, 0.6, -0.62);
  body.add(tail);
  g.add(body);
  const legs = [];
  for (const [x, z] of [[-0.17, 0.33], [0.17, 0.33], [-0.17, -0.33], [0.17, -0.33]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.3, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.3, 7), skin);
    leg.position.y = -0.15;
    pivot.add(leg);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.04, 7), mat(0x3a2e2a));
    hoof.position.y = -0.29;
    pivot.add(hoof);
    g.add(pivot);
    legs.push(pivot);
  }
  shadowed(g);
  return { group: g, body, head, legs };
}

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

function buildTrough(x: number, z: number, yaw: number, groundAt: GroundAt): THREE.Group {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.3), mat(0x5c5f63, { metalness: 0.4 }));
  t.position.y = 0.07;
  g.add(t);
  g.position.set(x, groundAt(x, z), z);
  g.rotation.y = yaw;
  return shadowed(g);
}

export class FarmAnimalsView {
  declare animals: Pick<FarmAnimals, 'pen' | 'sty' | 'hens' | 'pig'>;
  declare groundAt: GroundAt;
  declare root: THREE.Group;
  declare hens: HenBody[];
  declare pig: PigBody;
  declare time: number;

  constructor({ scene, animals, groundAt, physics, RAPIER }: {
    scene: THREE.Object3D, animals: Pick<FarmAnimals, 'pen' | 'sty' | 'hens' | 'pig'>, groundAt: GroundAt, physics: R.World, RAPIER: typeof R,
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
    this.root.add(buildTrough(spots.trough.x, spots.trough.z, 0, groundAt));
    this.hens = animals.hens.map((_h, i) => {
      const built = buildHen(HEN_COLOURS[i % HEN_COLOURS.length], i * 1.7);
      this.root.add(built.group);
      return built;
    });
    this.pig = buildPig();
    this.root.add(this.pig.group);
    this.time = 0;
    this.update(0);
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    this.animals.hens.forEach((h, i) => {
      const v = this.hens[i];
      v.group.position.set(h.x, this.groundAt(h.x, h.z), h.z);
      v.group.rotation.y = h.heading;
      const running = h.mode === 'run';
      const walking = h.mode === 'walk';
      // A peck is a quick nod forward from the shoulder, then up to look; a runner holds her head up, out in front.
      const peck = h.mode === 'peck' ? Math.max(0, Math.sin(t * 6 + v.phase)) ** 2 : 0;
      v.neck.rotation.x = running ? -0.2 : walking ? Math.sin(t * 5 + v.phase) * 0.12 : 0.15 + peck * 1.1;
      v.group.position.y += running ? Math.abs(Math.sin(t * 16 + v.phase)) * 0.06 : walking ? Math.abs(Math.sin(t * 5 + v.phase)) * 0.012 : 0;
      for (const w of v.wings) w.pivot.rotation.z = w.side * (running ? 0.5 + Math.sin(t * 28 + v.phase) * 0.6 : 0.05);
    });
    const pg = this.animals.pig;
    const v = this.pig;
    const lying = pg.mode === 'rest';
    v.group.position.set(pg.x, this.groundAt(pg.x, pg.z), pg.z);
    v.group.rotation.y = pg.heading;
    v.body.position.y = lying ? -0.14 : 0;
    const swing = pg.speed > 0 ? Math.sin(t * 6) * 0.45 : 0;
    v.legs.forEach((leg, i) => (leg.rotation.x = i === 0 || i === 3 ? swing : -swing));
    v.legs.forEach((leg) => leg.scale.setY(lying ? 0.45 : 1)); // folded under her
    // Rooting: the head goes down and swings from side to side; walking she bobs it.
    v.head.rotation.x = pg.mode === 'root' ? 0.5 + Math.sin(t * 3) * 0.1 : pg.mode === 'walk' ? Math.sin(t * 6) * 0.05 : 0;
    v.head.rotation.y = pg.mode === 'root' ? Math.sin(t * 1.7) * 0.4 : 0;
  }
}
