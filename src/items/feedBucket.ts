import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { labelMaterial, mouldedPlasticMaterial, stainMaterial, tiledUVs, tubeUVs, workshopMaterial } from '../world/kits/workshop.ts';
import { galvanised } from '../world/kits/metal.ts';
import { feedMaterial } from '../world/orchardKit.ts';
import { holdInView } from './heldView.ts';
import type { ItemWorld, GroundSpot } from './itemShapes.ts';

// The feed bucket and the bin it is filled from (the feeding job, world/farmAnimals.js). The bucket starts empty beside the bin against the
// barn's north wall; hold E at the bin with it in your hands to fill it, carry it to the hens' run or the pig's sty and hold E there to
// feed them over the fence. One full bucket does both. G puts it down.

export const DEFAULT_FEED_BUCKET_PARAMS = {
  fillSeconds: 3, // holding E at the bin fills an empty bucket in this long
};

/** The bucket's tunings. */
export type FeedBucketParams = typeof DEFAULT_FEED_BUCKET_PARAMS;

export const FEED_BUCKET_PARAM_RANGES: Record<keyof FeedBucketParams, [number, number, number]> = {
  fillSeconds: [0.5, 20, 0.5],
};

const BUCKET_H = 0.26;
const POUR_TILT = 1.4; // rad the bucket tips forward pouring into the pig's trough (#1399)
const POUR_RATE = 3; // how fast it tips and comes back: a full tip in a third of a second
const GRAIN_TOP = 0.2; // how high the feed lies in a full bucket

const BASE = 0.01; // the bottom's thickness: the floor inside is its top
const WALL = 0.004; // the wall's thickness
/** The wall's inside radius at height `y` (the bucket widens from 0.12 at its foot to 0.15 at its lip). */
export const innerRadius = (y: number): number => 0.12 - WALL + (0.03 * y) / BUCKET_H;

/** An open cylinder from `y0` to `y1` at the bucket's inside radius, turned inside out so its faces look in: the wall you see into a bucket. */
function insideWall(y0: number, y1: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(innerRadius(y1), innerRadius(y0), y1 - y0, 18, 1, true).translate(0, (y0 + y1) / 2, 0);
  const index = geo.getIndex();
  if (index) for (let i = 0; i < index.count; i += 3) { // each triangle wound the other way, so it faces in
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  const normal = geo.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return geo;
}

/** The galvanised texture to scale on the bucket: its uvs, 0 to 1 over `round` by `up` metres, as tiles of 15 cm, so the spangle is a centimetre or two. */
function toScale(geo: THREE.BufferGeometry, round: number, up: number): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * round) / 0.15, (uv.getY(i) * up) / 0.15);
  return geo;
}

/** The feed in the bucket: a shallow mound a metre across, scaled to the wall's inside where it lies (`setFeed`), its uvs in tiles of the feed's texture. */
function feedMound(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(1, 18, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  geo.getAttribute('position').setY(0, 0.012); // heaped a little in the middle
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 0.3) / 0.1, (uv.getY(i) * 0.3) / 0.1);
  geo.computeVertexNormals();
  return geo;
}

function buildBucket(): { group: THREE.Group, level: THREE.Mesh } {
  const g = new THREE.Group();
  g.name = 'feedBucket';
  const tin = galvanised(); // the metal kit's galvanised steel, its spangle inside and out
  const rim = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.5, metalness: 0.5 });
  const body = new THREE.Mesh(toScale(new THREE.CylinderGeometry(0.15, 0.12, BUCKET_H, 18, 1, true), 0.85, BUCKET_H), tin);
  body.position.y = BUCKET_H / 2;
  g.add(body);
  g.add(new THREE.Mesh(toScale(insideWall(BASE, BUCKET_H), 0.75, BUCKET_H - BASE), tin)); // the wall from inside, down to the floor
  const base = new THREE.Mesh(toScale(new THREE.CylinderGeometry(0.12, 0.12, BASE, 18), 0.24, 0.24), tin); // to scale on its top, the floor
  base.position.y = BASE / 2;
  g.add(base);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 6, 20), rim);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = BUCKET_H;
  g.add(lip);
  // The handle, a half hoop over the top.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.007, 6, 16, Math.PI), rim);
  handle.position.y = BUCKET_H;
  g.add(handle);
  // The feed: a mound whose height follows how much there is, out to the wall where it lies (the bucket is open-topped, so it shows from above).
  const level = new THREE.Mesh(feedMound(), feedMaterial());
  level.name = 'feed';
  g.add(level);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return { group: g, level };
}

/** Where the bucket or the bin stands, and which way it faces. */
interface FeedOptions {
  scene: THREE.Object3D;
  world: ItemWorld;
  position: GroundSpot;
  yaw?: number;
}

export class FeedBucket {
  declare params: FeedBucketParams;
  declare model: THREE.Group;
  declare level: THREE.Mesh;
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare held: boolean;
  declare feed: number;
  declare proxy: THREE.Mesh;
  declare tip: number;
  declare pouring: number;
  declare heldTilt: number;

  constructor({ scene, world, position, yaw = 0, params = { ...DEFAULT_FEED_BUCKET_PARAMS } }: FeedOptions & { params?: FeedBucketParams }) {
    this.params = params;
    const built = buildBucket();
    this.model = built.group;
    this.level = built.level;
    this.scene = scene;
    this.world = world;
    this.held = false;
    this.feed = 0; // 0 empty .. 1 full
    this.tip = 0; // 0 carried upright .. 1 tipped to pour into the pig's trough (#1399)
    this.pouring = 0; // s left of a pour since the last step of it
    this.heldTilt = 0;
    this.putDown(position, yaw);
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.2;
    this.model.add(this.proxy);
    this.setFeed(0);
  }

  get full(): boolean {
    return this.feed >= 0.999;
  }

  get empty(): boolean {
    return this.feed <= 0.0001;
  }

  setFeed(v: number): void {
    this.feed = Math.max(0, Math.min(1, v));
    this.level.visible = this.feed > 0.001;
    this.level.position.y = 0.02 + (GRAIN_TOP - 0.02) * this.feed;
    const r = innerRadius(this.level.position.y);
    this.level.scale.set(r, 1, r);
  }

  /** Holding E at the bin: fills it. Returns whether any went in. */
  fill(dt: number): boolean {
    if (this.full) return false;
    this.setFeed(this.feed + dt / this.params.fillSeconds);
    return true;
  }

  /** Takes `amount` out (it went to the animals). */
  use(amount: number): void {
    this.setFeed(this.feed - amount);
  }

  /** A step of pouring into the pig's trough (#1399): the bucket in your hands tips forward over the rails, and `settle` brings it back once you let go. */
  pour(dt: number): void {
    this.pouring = 0.2;
    this.tip = Math.min(1, this.tip + dt * POUR_RATE);
    this.tilt();
  }

  /** Every frame: once nothing has poured for a moment, the bucket comes back upright in your hands. */
  settle(dt: number): void {
    if (!this.held || (this.tip === 0 && this.pouring === 0)) return;
    this.pouring = Math.max(0, this.pouring - dt);
    if (this.pouring === 0) this.tip = Math.max(0, this.tip - dt * POUR_RATE);
    this.tilt();
  }

  /** The bucket held as carried, tipped forward away from you by `tip`. */
  tilt(): void {
    if (this.held) this.model.rotation.x = this.heldTilt - this.tip * POUR_TILT;
  }

  putDown(position: GroundSpot, yaw: number): void {
    this.held = false;
    this.tip = 0;
    this.pouring = 0;
    this.scene.add(this.model);
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + 0.005, position.z);
    this.model.rotation.set(0, yaw, 0);
  }

  /** Carried low in front of the camera, to the right, where the cans go. */
  pickUp(camera: THREE.Object3D): void {
    this.held = true;
    camera.add(this.model);
    holdInView(this.model, 'feedBucket'); // its grip just out of shot (heldView.ts)
    this.heldTilt = this.model.rotation.x;
    this.tip = 0;
    this.pouring = 0;
  }

  worldPosition(): THREE.Vector3 {
    return this.model.getWorldPosition(new THREE.Vector3());
  }
}

/**
 * A rounded box's side, lofted through `rows` of [y, out]: at each height a rounded rectangle `halfX(y)` by `halfZ(y)` with corners of radius `r`,
 * all pushed `out` metres outwards, so a step in `out` is a band moulded round it. Its u goes twice round it and its v is y over `tall`. With
 * `cap`, the last row is closed with a flat top (its uvs laid flat from above, kept in the canvas's middle).
 */
function roundedLoft(rows: readonly (readonly [number, number])[], halfX: (y: number) => number, halfZ: (y: number) => number, r: number, tall: number, cap = false): THREE.BufferGeometry {
  const ring = (y: number, out: number): [number, number][] => {
    const hx = halfX(y) - r;
    const hz = halfZ(y) - r;
    const pts: [number, number][] = [];
    for (const [cx, cz, a0] of [[hx, hz, 0], [hx, -hz, Math.PI / 2], [-hx, -hz, Math.PI], [-hx, hz, (3 * Math.PI) / 2]] as const) {
      // Each corner's quarter round, from +z round to +x and on, with a point a centimetre along the flat either side of it so the flat's
      // shading stays flat and doesn't run across it from the corner's.
      const at = (a: number): [number, number] => [cx + Math.sin(a) * (r + out), cz + Math.cos(a) * (r + out)];
      const [sx, sz] = at(a0);
      pts.push([sx - 0.01 * Math.cos(a0), sz + 0.01 * Math.sin(a0)]);
      for (let k = 0; k <= 6; k++) pts.push(at(a0 + (k / 6) * (Math.PI / 2)));
      const a1 = a0 + Math.PI / 2;
      const [ex, ez] = at(a1);
      pts.push([ex + 0.01 * Math.cos(a1), ez - 0.01 * Math.sin(a1)]);
    }
    pts.push(pts[0]);
    return pts;
  };
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let width = 0;
  rows.forEach(([y, out]) => {
    const pts = ring(y, out);
    let s = 0;
    pts.forEach(([x, z], k) => {
      if (k > 0) s += Math.hypot(x - pts[k - 1][0], z - pts[k - 1][1]);
      position.push(x, y, z);
      uv.push(s, y / tall);
    });
    width = pts.length;
  });
  const total = uv[(width - 1) * 2] || 1;
  for (let i = 0; i < uv.length; i += 2) uv[i] = (uv[i] / total) * 2;
  for (let j = 0; j < rows.length - 1; j++) {
    for (let k = 0; k < width - 1; k++) {
      const a = j * width + k;
      const b = a + width;
      index.push(a, a + 1, b, a + 1, b + 1, b); // wound so the side faces outwards
    }
  }
  if (cap) { // a fan from the middle of the last row
    const [y] = rows[rows.length - 1];
    const mid = position.length / 3;
    position.push(0, y, 0);
    uv.push(0.5, 0.55);
    const last = (rows.length - 1) * width;
    for (let k = 0; k < width; k++) uv.splice((last + k) * 2, 2, 0.5 + position[(last + k) * 3] / 0.8, 0.55 + (position[(last + k) * 3 + 2] / 0.8) * 0.3);
    for (let k = 0; k < width - 1; k++) index.push(mid, last + k, last + k + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The feed bin: a moulded plastic bin with a hinged lid, stood against the wall. Hold E at it with the bucket to fill it. */
/**
 * The feed bin's look (#1358), after a rotomoulded polyethylene feed bin (the Horsemen's Pride bin): an oblong green body, its corners well
 * rounded, tapering a little to its foot, with two strengthening bands moulded round it and a lip under the lid; a lid with a skirt down over
 * the lip and a raised panel on top, hinged at the back on two steel strap hinges, with a moulded grip and a hasp at its front; a hand-written
 * tape label, dust and chaff on the lid, scuffs low down and feed spilt round its foot, most of it in front where the scoop comes out. About
 * the size of the tin bin it replaces (0.63 m wide, 0.5 m deep, 0.84 m to the top of the lid), inside the same box; its front is +z.
 */
function feedBinModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'feedBin';
  const shell = mouldedPlasticMaterial('#4c6a3c');
  const top = mouldedPlasticMaterial('#4c6a3c', 0.45);
  const steel = workshopMaterial('steel', { oil: 0.1, dust: 0.3 });
  const halfX = (y: number): number => 0.295 + (0.02 * y) / 0.76; // wider at the top, as it comes out of the mould
  const halfZ = (y: number): number => 0.235 + (0.015 * y) / 0.76;
  const R = 0.09;
  // The body: a rounded foot, two bands moulded round it standing 12 mm proud, and the lip at the top the lid's skirt closes over.
  const band = (y0: number, y1: number): [number, number][] => [[y0, 0], [y0 + 0.006, 0.012], [y1 - 0.006, 0.012], [y1, 0]];
  const sideRows: [number, number][] = [[0, -0.012], [0.012, 0], ...band(0.2, 0.25), ...band(0.47, 0.52), [0.735, 0], [0.742, 0.014], [0.765, 0.014], [0.77, 0]];
  // Its sides ribbed: upright ribs moulded down the front, the back and the ends between the bands, standing 7 mm proud and leaning with the
  // taper, clear of the label's patch on the front.
  const ribs: THREE.BufferGeometry[] = [];
  const rib = (y0: number, y1: number, at: (y: number) => THREE.Vector3): void => {
    const a = at(y0);
    const b = at(y1);
    const len = a.distanceTo(b);
    const geo = tubeUVs(new THREE.CapsuleGeometry(0.009, len - 0.018, 3, 8), 0.009, len).scale(1, 1, 0.8);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    ribs.push(geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).toNonIndexed());
  };
  const spans: [number, number][] = [[0.03, 0.2], [0.25, 0.47], [0.52, 0.735]];
  for (const [y0, y1] of spans) {
    for (const sz of [-1, 1]) for (const x of [-0.2, 0.2, ...(sz < 0 || y1 < 0.5 ? [-0.06, 0.06] : [])]) rib(y0, y1, (y) => new THREE.Vector3(x, y, sz * (halfZ(y) - 0.002)));
    for (const sx of [-1, 1]) for (const z of [-0.08, 0.08]) rib(y0, y1, (y) => new THREE.Vector3(sx * (halfX(y) - 0.002), y, z));
  }
  const body = new THREE.Mesh(mergeGeometries([roundedLoft(sideRows, halfX, halfZ, R, 0.79).toNonIndexed(), ...ribs]), shell);
  body.name = 'feedBinBody';
  g.add(body);
  // The lid: its skirt down over the lip, the top stepped up to a raised panel. Its top's uvs laid flat from above, so the dust on it doesn't
  // streak to its middle.
  const lidRows: [number, number][] = [[0.735, 0.024], [0.79, 0.024], [0.797, 0.017], [0.8, 0], [0.81, -0.03], [0.815, -0.035]];
  const lidParts: THREE.BufferGeometry[] = [roundedLoft(lidRows, () => halfX(0.77), () => halfZ(0.77), R, 0.79, true).toNonIndexed()];
  // The grip moulded under the lid's front edge.
  lidParts.push(tubeUVs(new THREE.CapsuleGeometry(0.012, 0.15, 4, 10), 0.012, 0.17).rotateZ(Math.PI / 2).translate(0, 0.742, halfZ(0.77) + 0.036).toNonIndexed());
  // The lug moulded on the body's front under the hasp, for its staple.
  lidParts.push(tiledUVs(new THREE.BoxGeometry(0.05, 0.035, 0.03), 0.2, 0.14).translate(0.2, 0.712, halfZ(0.712) + 0.01).toNonIndexed());
  const lid = new THREE.Mesh(mergeGeometries(lidParts, false), top);
  lid.name = 'feedBinLid';
  g.add(lid);
  // Steel: two strap hinges at the back, each a leaf on the lid's margin, one down its skirt, the knuckle under the skirt and a leaf down the
  // body; and the hasp down the front of the skirt over a staple on the body.
  const steelParts: THREE.BufferGeometry[] = [];
  const back = -(halfZ(0.77) + 0.024);
  for (const hx of [-0.17, 0.17]) {
    // The strap bent over the lid's edge: its top leaf from the edge onto the margin, its down leaf up to meet it, so they close into an L.
    steelParts.push(tiledUVs(new THREE.BoxGeometry(0.035, 0.004, 0.034), 0.14, 0.14).translate(hx, 0.7995, back + 0.013).toNonIndexed());
    steelParts.push(tiledUVs(new THREE.BoxGeometry(0.035, 0.056, 0.004), 0.14, 0.22).translate(hx, 0.7695, back - 0.002).toNonIndexed());
    // The knuckle just under the skirt, against the down leaf's foot, and a web from it back to the body's leaf, so the two read as one hinge.
    steelParts.push(tubeUVs(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 10), 0.008, 0.04).rotateZ(Math.PI / 2).translate(hx, 0.738, back + 0.009).toNonIndexed());
    steelParts.push(tiledUVs(new THREE.BoxGeometry(0.035, 0.006, 0.006), 0.14, 0.03).translate(hx, 0.735, -(halfZ(0.735) + 0.0055)).toNonIndexed());
    steelParts.push(tiledUVs(new THREE.BoxGeometry(0.035, 0.07, 0.004), 0.14, 0.28).translate(hx, 0.7, -(halfZ(0.7) + 0.002)).toNonIndexed());
  }
  const front = halfZ(0.77) + 0.024;
  steelParts.push(tiledUVs(new THREE.BoxGeometry(0.03, 0.065, 0.004), 0.12, 0.26).translate(0.2, 0.76, front + 0.002).toNonIndexed()); // the hasp
  const lug = halfZ(0.712) + 0.025; // the face of the moulded lug the staple is on, out under the skirt
  steelParts.push(tiledUVs(new THREE.BoxGeometry(0.03, 0.025, 0.004), 0.12, 0.1).translate(0.2, 0.712, lug + 0.0015).toNonIndexed()); // its staple's plate
  steelParts.push(new THREE.TorusGeometry(0.008, 0.0025, 6, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0.2, 0.712, lug + 0.003).toNonIndexed()); // and loop, standing out
  const fittings = new THREE.Mesh(mergeGeometries(steelParts, false), steel);
  fittings.name = 'feedBinFittings';
  g.add(fittings);
  // A strip of tape on the front between the upper band and the lip, written on in marker gone pale in the sun.
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.07), labelMaterial('NUTS', { ground: 'tape', ink: '#7c7f8e', aspect: 1.45 }));
  label.position.set(-0.08, 0.63, halfZ(0.63) + 0.0035);
  label.rotation.x = -Math.atan(0.015 / 0.76);
  label.name = 'feedBinLabel';
  g.add(label);
  // The feed spilt round its foot, a plane a few millimetres up.
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI / 2).translate(0, 0.004, 0.06), stainMaterial('feed'));
  spill.name = 'feedBinSpill';
  spill.renderOrder = 1;
  g.add(spill);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== spill) o.castShadow = o.receiveShadow = true;
  });
  spill.receiveShadow = true;
  return g;
}

export class FeedBin {
  declare model: THREE.Group;
  declare proxy: THREE.Mesh;

  constructor({ scene, world, position, yaw = 0 }: FeedOptions) {
    const g = feedBinModel();
    this.model = g;
    this.model.position.set(position.x, world.heightAt(position.x, position.z), position.z);
    this.model.rotation.y = yaw;
    scene.add(g);
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.5;
    this.model.add(this.proxy);
  }
}
