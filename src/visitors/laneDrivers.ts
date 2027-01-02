// Whoever drives what goes by on the lane, Back Lane and the A-road (#1740): women on the girls' model in plain clothes, sat in each vehicle's own seat with
// their hands on its wheel and their feet on its floor. There are a few of them (`DRIVERS`), each a whole rig, dressed once for the day behind the start
// card, and the nearest vehicle each is driving has her in it. Further off, or out of your view, a still figure takes her place: the model's own body,
// before it is smoothed and dressed, in the pose her rig takes in that seat and painted in her clothes' colours, one mesh in a copy of her paint.
// They are passing by, so they have no name, no voice and nothing to say.

import * as THREE from 'three';
import { CharacterRig, type CharacterModel } from '../npc/characterRig.ts';
import { applyOutfit, bodyMesh, isOutfit, standardOf } from '../npc/outfit.ts';
import { dealRole, roleOutfit, roleRandom, type Role, type RolesToday } from '../npc/roles.ts';
import { ARMS, curlHand } from '../npc/companionGrip.ts';
import { reachForGrips } from '../npc/gripReach.ts';
import { solveTwoBone, orientHand } from '../npc/armIK.ts';
import { placeFeet, type FootMarks } from '../npc/carFeet.ts';
import { wheelFingers, WHEEL_CURL } from '../npc/wheelHold.ts';

/** What every passing driver has in common: a polo, and a jumper over it on a cold day. */
const PLAIN = {
  label: 'a passing driver', height: 1.66, odds: { polo: 1 }, coats: [], popped: 0, poloOpen: [0, 0], jumperBelow: 10, coatBelow: null,
};
/** The drivers there are: each her own colours and hair, so two vehicles passing are not driven by the same woman. */
export const DRIVERS: readonly Role[] = [
  { ...PLAIN, stream: 'passingDriverA', polos: ['#5d6670', '#2b3447'], jumpers: ['#3a3a3a', '#2b3447'], colors: { hair: '#a5794f', trousers: '#6a7a9e', shoes: '#4a4a4a' } },
  { ...PLAIN, stream: 'passingDriverB', polos: ['#7a6a58', '#4f5d3a'], jumpers: ['#4a3a4c', '#4f5d3a'], colors: { hair: '#d0b48a', trousers: '#93846f', shoes: '#6b5a48' } },
];

const FIGURES = 14; // still figures made ahead: three on the lane, three on Back Lane and the A-road's eight
const CELL = 0.07; // m: how near two points of a still figure are made one, under four pixels at the nearest she is one
const FACE_CELL = 0.045; // on her head
const EYE_CELL = 0.016; // and for her eyes and brows
const SEAT_RAISE = 0.06; // m her hips are over the body's seat node, which is 2 cm under the seat's own place: as high as the girls sit (`driveSeatRaise`)
const LEAN = 0.1; // radians she leans to the wheel
const KEEP = 1.15; // a rig stays with its vehicle this much further out than it came, so one at the edge isn't swapped to and fro
const AHEAD = 0.2; // the least cosine of the angle from where you look that counts as in view: 78 degrees to either side, past the edge of any window
const BESIDE = 7; // m: this near, a vehicle is in view whichever way its middle lies
const STEP = 1 / 60; // s: her clip is moved on by a frame to pose her, as the mixer writes no bone it thinks it has left where it was, and her lean would add up
const POSE_EVERY = 0.1; // s: she sits still in a vehicle that carries her along, so her breathing is moved on ten times a second: two of them posed every frame were 1.7 ms of a laptop's
const OPEN = ['tractor']; // what has no roof over her, where her shadow shows
const SIDES = [1, -1] as const; // her left and her right
const AXIS_X = new THREE.Vector3(1, 0, 0);

/** What sits her in a body: the view's own (trafficView.ts). */
export interface DriverBody { model: string; object: THREE.Object3D; seat: THREE.Object3D }

/** Where you look from: the game's camera. */
export type DriverEye = THREE.Object3D;

/** What she holds and stands on in a body. */
interface Controls { grips: readonly THREE.Object3D[]; feet: FootMarks | null }

/** One of the drivers: her rig, how she sits, whether her arms are covered, and the vehicle her rig is in. */
export interface Driver { rig: CharacterRig; sitHips: THREE.Vector3; wears: string[]; sleeves: boolean; paint: THREE.Material; halved: boolean; at: DriverBody | null; owed: number }

/** Who is driving a body that is out, and the still figure of her in it. */
interface Sat { who: number; figure: THREE.Mesh }

const _targets = [new THREE.Vector3(), new THREE.Vector3()];
const _pole = new THREE.Vector3();
const _out = new THREE.Vector3();
const _fingers = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _at = new THREE.Vector3();
const _look = new THREE.Vector3();
const _way = new THREE.Vector3();

/** What a body gives its driver to hold and stand on, or null for one with no wheel. */
function controlsOf(body: DriverBody): Controls | null {
  const grips = ['gripLeft', 'gripRight'].map((n) => body.object.getObjectByName(n)).filter((o) => o !== undefined);
  if (grips.length < 2) return null;
  const L = body.object.getObjectByName('footL_riderAnchor');
  const R = body.object.getObjectByName('footR_riderAnchor');
  return { grips, feet: L && R ? { L, R, kneesOut: L.userData.kneesOut, kneesOver: L.userData.kneesOver } : null };
}

/** Her hands on the wheel and her feet on the floor, in the pose her clip has just sat her in, as the girls drive (npc/companionDriving.ts `poseDriving`). */
function holdWheel(rig: CharacterRig, { grips, feet }: Controls, vehicle: THREE.Quaternion): void {
  const b = rig.bones;
  rig.rotateAboutRootAxis(b.Spine1, AXIS_X, LEAN);
  for (const [i, grip] of grips.entries()) {
    grip.updateWorldMatrix(true, false);
    grip.localToWorld(_targets[i].set(0, 0.055, 0));
  }
  reachForGrips(rig, SIDES.map((s) => ARMS[s]), _targets);
  for (const [i, side] of SIDES.entries()) {
    const a = ARMS[side];
    // Her elbow a little out and down.
    b[a.arm].getWorldPosition(_pole).add(_out.set(side * 0.3, -0.3, -0.1).applyQuaternion(vehicle));
    solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _targets[i], _pole);
    wheelFingers(_fingers, grips[i], side, vehicle).applyQuaternion(vehicle);
    _palm.set(-side * 0.4, -1, 0).normalize().applyQuaternion(vehicle);
    orientHand(b[a.hand], b[a.fingers[0]], b[a.thumb[0]], _fingers, _palm, side);
    _palm.addScaledVector(_fingers, -_palm.dot(_fingers)).normalize();
    curlHand(rig, side, _fingers, _palm, WHEEL_CURL, 1);
  }
  if (feet) {
    feet.L.updateWorldMatrix(true, false);
    feet.R.updateWorldMatrix(true, false);
    placeFeet(rig, feet);
  }
}

export class LaneDrivers {
  declare gltf: CharacterModel;
  declare scene: THREE.Object3D;
  declare roles: RolesToday;
  declare prepare: ((object: THREE.Object3D) => unknown) | null;
  declare drivers: Driver[];
  declare shapes: Map<string, THREE.BufferGeometry[]>;
  declare figures: THREE.Mesh[];
  declare sat: Map<DriverBody, Sat>;
  declare controls: WeakMap<THREE.Object3D, Controls | null>;

  /** `gltf` the girls' model, `scene` where a rig waits hidden, `roles` the day and its weather, `prepare` asks for an object's shaders ahead. */
  constructor(gltf: CharacterModel, scene: THREE.Object3D, roles: RolesToday, prepare: ((object: THREE.Object3D) => unknown) | null = null) {
    this.gltf = gltf;
    this.scene = scene;
    this.roles = roles;
    this.prepare = prepare;
    this.drivers = [];
    this.shapes = new Map(); // model -> the still figure's shape in its seat, by driver
    this.figures = []; // the still figures not in a vehicle
    this.sat = new Map(); // body out on a road -> who drives it
    this.controls = new WeakMap(); // body's object -> its wheel and floor, looked up once
  }

  /** Whether every driver is dressed and posed in every one of `models`. */
  finished(models: ReadonlyMap<string, string>): boolean {
    return this.drivers.length === DRIVERS.length && this.shapes.size >= models.size;
  }

  /** Builds the next driver, or her still figures for the next of `models` (model -> the key `bodyOf` finds a built body of it by), and says whether there was one. */
  buildNext(models: ReadonlyMap<string, string>, bodyOf: (key: string) => DriverBody | undefined): boolean {
    if (this.drivers.length < DRIVERS.length) {
      this.drivers.push(this.dressed(DRIVERS[this.drivers.length]));
      return true;
    }
    for (const [model, key] of models) {
      if (this.shapes.has(model)) continue;
      const body = bodyOf(key);
      this.shapes.set(model, body ? this.drivers.map((d) => this.shapeIn(d, body)) : []);
      if (!this.figures.length) this.stock();
      return true;
    }
    return false;
  }

  /** The still figures, made together. */
  stock(): void {
    const [shape] = [...this.shapes.values()].flat();
    if (!shape) return;
    for (let i = 0; i < FIGURES; i++) this.figures.push(this.figure(shape, this.drivers[i % this.drivers.length].paint));
    for (const f of this.figures.slice(0, this.drivers.length)) this.prepare?.(f);
  }

  figure(shape: THREE.BufferGeometry, paint: THREE.Material): THREE.Mesh {
    const f = new THREE.Mesh(shape, paint);
    f.name = 'laneDriver';
    f.receiveShadow = true;
    return f;
  }

  /** One of the drivers, dressed for the day from her own deal, sat and waiting out of sight. */
  dressed(role: Role): Driver {
    const rig = new CharacterRig(this.gltf, role.height);
    const { outfit, wears } = roleOutfit(role, dealRole(role, roleRandom(this.roles.farmSeed, this.roles.day, role)), this.roles.weather());
    const sleeves = typeof outfit.jumper === 'string';
    if (typeof outfit.jumper === 'string') outfit.colors = { ...outfit.colors, shirt: outfit.jumper }; // her body's own paint, which the still figure shows, is what she has on top
    if (!isOutfit(outfit)) throw new TypeError('A driver\'s outfit has a colour that is not one');
    applyOutfit(rig, outfit);
    const sitHips = rig.measureHips('SitIdle', 0);
    rig.play('SitIdle', { fade: 0 });
    rig.root.visible = false;
    const body = bodyMesh(rig);
    if (!body) throw new TypeError('a driver with no body');
    rig.model.traverse((o) => {
      o.castShadow = o === body; // one shadow, not one for each of her clothes
      o.receiveShadow = true; // her clothes too, as her still figure's are: lit as if the cab had no roof, they went dark as the one took the other's place
    });
    rig.model.getObjectByName('poloButtons')?.removeFromParent(); // a centimetre across, in a vehicle going by, for 1,200 triangles
    this.scene.add(rig.root);
    this.prepare?.(rig.root);
    // Her still figures have a copy of her paint: with one between them, three.js looked its program up again each time it went from her bones to none.
    const own = standardOf(body);
    const paint = own.clone();
    paint.onBeforeCompile = own.onBeforeCompile;
    paint.customProgramCacheKey = own.customProgramCacheKey;
    const driver: Driver = { rig, sitHips, wears, sleeves, paint, halved: widened(paint, this.gltf), at: null, owed: 0 };
    rig.posers.push(() => {
      const c = driver.at && this.controlsIn(driver.at);
      if (driver.at && c) holdWheel(rig, c, driver.at.seat.getWorldQuaternion(_turn));
    });
    return driver;
  }

  controlsIn(body: DriverBody): Controls | null {
    let c = this.controls.get(body.object);
    if (c === undefined) this.controls.set(body.object, c = controlsOf(body));
    return c;
  }

  /** Her rig into a body's seat, posed there at once. */
  into(d: Driver, body: DriverBody): void {
    d.at = body;
    body.seat.add(d.rig.root);
    body.seat.updateWorldMatrix(true, false);
    d.rig.root.position.set(-d.sitHips.x, -d.sitHips.y + SEAT_RAISE, -d.sitHips.z);
    d.rig.root.rotation.set(0, 0, 0);
    d.rig.root.visible = true;
    const hers = bodyMesh(d.rig);
    if (hers) hers.castShadow = OPEN.includes(body.model);
    d.rig.update(STEP);
    d.owed = 0;
  }

  /** Her rig out of whatever it is in, back out of sight. */
  out(d: Driver): void {
    d.at = null;
    d.rig.root.visible = false;
    this.scene.add(d.rig.root);
  }

  /** The shape of her still figure in `body`'s seat, in the seat's own frame: the model's body as it was loaded, its points where her posed bones put them. */
  shapeIn(d: Driver, body: DriverBody): THREE.BufferGeometry {
    this.into(d, body);
    const hers = bodyMesh(d.rig);
    const raw = bodyMesh({ model: this.gltf.scene });
    if (!hers || !raw) throw new TypeError('a driver with no body');
    d.rig.root.updateMatrixWorld(true);
    const from = raw.geometry;
    const { position, normal, uv, skinIndex, skinWeight } = from.attributes;
    const n = position.count;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const uvs = new Float32Array(n * 2);
    const toSeat = new THREE.Matrix4().copy(body.seat.matrixWorld).invert().multiply(hers.matrixWorld);
    const smoothed = hers.geometry;
    const arm = new Set(['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map((b) => hers.skeleton.bones.indexOf(d.rig.bones[b])));
    const chest = hers.skeleton.bones.indexOf(d.rig.bones.Spine1);
    const boneOf = (i: number): number => skinIndex.getComponent(i, [0, 1, 2, 3].reduce((a, k) => (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, a) ? k : a), 0));
    const shirt = Array.from({ length: n }, (_, i) => i).find((i) => boneOf(i) === chest) ?? 0;
    hers.geometry = from; // the same bones, over the model's own fewer points
    const tip = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      hers.applyBoneTransform(i, _at.fromBufferAttribute(position, i));
      hers.applyBoneTransform(i, tip.fromBufferAttribute(position, i).add(_way.fromBufferAttribute(normal, i)));
      _at.applyMatrix4(toSeat).toArray(pos, i * 3);
      tip.applyMatrix4(toSeat).sub(_at).normalize().toArray(nor, i * 3);
      const from = d.sleeves && arm.has(boneOf(i)) ? shirt : i; // a jumper's sleeves, painted down the bare arms
      uvs[i * 2] = uv.getX(from) * (d.halved ? 0.5 : 1);
      uvs[i * 2 + 1] = uv.getY(from);
    }
    hers.geometry = smoothed;
    const head = hers.skeleton.bones.indexOf(d.rig.bones.Head);
    const order = from.index ? Array.from(from.index.array) : Array.from({ length: n }, (_, i) => i);
    this.out(d);
    // Her eyes and brows are kept finer, or they are gathered into her cheeks and she has no face: on her head, what is painted neither as her hair nor as her skin.
    const bandOf = (i: number): string => uvs[i * 2 + 1].toFixed(1);
    const spans = new Map<string, THREE.Box3>();
    for (let i = 0; i < n; i++) if (boneOf(i) === head) spans.set(bandOf(i), (spans.get(bandOf(i)) ?? new THREE.Box3()).expandByPoint(_at.fromArray(pos, i * 3)));
    const size = (b: THREE.Box3): number => b.getSize(_way).length();
    const [eyes] = [...spans].sort((a, b) => size(a[1]) - size(b[1]))[0] ?? [];
    return coarser({ pos, nor, uvs, order, cell: (i) => (boneOf(i) !== head ? CELL : bandOf(i) === eyes ? EYE_CELL : FACE_CELL) });
  }

  /** Someone at the wheel of a body setting off: the driver with fewest vehicles out, as her still figure until it is near. */
  sit(body: DriverBody): void {
    const shapes = this.shapes.get(body.model);
    if (!shapes?.length) return;
    const busy = this.drivers.map(() => 0);
    for (const s of this.sat.values()) busy[s.who]++;
    const who = busy.indexOf(Math.min(...busy));
    const figure = this.figures.pop() ?? this.figure(shapes[who], this.drivers[who].paint);
    figure.geometry = shapes[who];
    figure.material = this.drivers[who].paint;
    figure.visible = true;
    body.seat.add(figure);
    this.sat.set(body, { who, figure });
  }

  /** And out of one that has gone. */
  leave(body: DriverBody): void {
    const s = this.sat.get(body);
    if (!s) return;
    const d = this.drivers[s.who];
    if (d.at === body) this.out(d);
    s.figure.removeFromParent();
    this.figures.push(s.figure);
    this.sat.delete(body);
  }

  /** Each driver's rig in the nearest vehicle she is driving that is within `near` metres of `eye` and in its view, and moved on; the rest are still figures. */
  update(dt: number, eye: DriverEye | null, near: number): void {
    if (!this.sat.size) return;
    if (eye) {
      eye.updateWorldMatrix(true, false);
      _look.setFromMatrixColumn(eye.matrixWorld, 2).negate(); // a camera looks down its own -z
    }
    for (const [who, d] of this.drivers.entries()) {
      let best: DriverBody | null = null;
      let least = Infinity;
      if (eye) {
        for (const [body, s] of this.sat) {
          if (s.who !== who) continue;
          const far = _way.copy(body.object.position).sub(_at.setFromMatrixPosition(eye.matrixWorld)).length();
          if (far > near * (d.at === body ? KEEP : 1) || far >= least) continue;
          if (far > BESIDE && _way.dot(_look) < AHEAD * far) continue;
          best = body;
          least = far;
        }
      }
      if (best !== d.at) {
        const was = d.at && this.sat.get(d.at);
        if (was) was.figure.visible = true;
        if (!best) this.out(d);
        else {
          this.into(d, best);
          const now = this.sat.get(best);
          if (now) now.figure.visible = false;
        }
      }
      if (!d.at) continue;
      d.owed += dt;
      if (d.owed < POSE_EVERY) continue;
      d.rig.update(d.owed);
      d.owed = 0;
    }
  }

  /** Who is out driving, and which are near enough to be their whole selves, for the panel and the console. */
  describe(): string {
    if (!this.drivers.length) return 'no drivers yet';
    return `${this.sat.size} at the wheel, ${this.drivers.filter((d) => d.at).length} of ${this.drivers.length} near; ${this.drivers.map((d) => d.wears.join(' and ')).join('; ')}`;
  }
}

/**
 * A shape with its points gathered into cells of `cell(i)` metres: each cell one point at the middle of its own, lit by their normals together, and the
 * triangles that close up left out. A point keeps its own colour (its place in the paint), so a cell on the edge of a sleeve has one of each in one place.
 */
function coarser({ pos, nor, uvs, order, cell }: { pos: Float32Array, nor: Float32Array, uvs: Float32Array, order: number[], cell: (i: number) => number }): THREE.BufferGeometry {
  const n = pos.length / 3;
  const cells = new Map<string, { at: THREE.Vector3; way: THREE.Vector3; count: number }>();
  const points = new Map<string, number>();
  const made: Array<{ cell: string; u: number; v: number }> = [];
  const to = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const size = cell(i);
    const key = [0, 1, 2].map((k) => Math.round(pos[i * 3 + k] / size)).join() + `:${size}`;
    const c = cells.get(key) ?? { at: new THREE.Vector3(), way: new THREE.Vector3(), count: 0 };
    c.at.add(_at.fromArray(pos, i * 3));
    c.way.add(_way.fromArray(nor, i * 3));
    c.count++;
    cells.set(key, c);
    const point = `${key}:${uvs[i * 2].toFixed(2)}:${uvs[i * 2 + 1].toFixed(2)}`;
    let p = points.get(point);
    if (p === undefined) {
      points.set(point, p = made.length);
      made.push({ cell: key, u: uvs[i * 2], v: uvs[i * 2 + 1] });
    }
    to[i] = p;
  }
  const index: number[] = [];
  const laid = new Set<string>(); // the two sides of a lock of hair thinner than a cell come out one on the other, and one is enough
  for (let t = 0; t < order.length; t += 3) {
    const [a, b, c] = [to[order[t]], to[order[t + 1]], to[order[t + 2]]];
    const [ka, kb, kc] = [made[a].cell, made[b].cell, made[c].cell];
    const where = [ka, kb, kc].sort().join('|');
    if (ka === kb || kb === kc || kc === ka || laid.has(where)) continue;
    laid.add(where);
    index.push(a, b, c);
  }
  const attribute = (size: number, fill: (m: { cell: string; u: number; v: number }) => number[]): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(made.flatMap(fill)), size);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', attribute(3, (m) => { const c = cells.get(m.cell); return c ? _at.copy(c.at).divideScalar(c.count).toArray() : [0, 0, 0]; }));
  shape.setAttribute('normal', attribute(3, (m) => _way.copy(cells.get(m.cell)?.way ?? THREE.Object3D.DEFAULT_UP).normalize().toArray()));
  shape.setAttribute('uv', attribute(2, (m) => [m.u, m.v]));
  shape.setIndex(index);
  return shape;
}

/** Whether her paint has the neckline's strip beside it (outfit.ts `withNecklineStrip`), which puts the model's own picture in its left half. */
function widened(paint: THREE.MeshStandardMaterial, gltf: CharacterModel): boolean {
  const own = bodyMesh({ model: gltf.scene });
  const width = (m: THREE.MeshStandardMaterial | null): number => {
    const image: unknown = m?.map?.image;
    return typeof image === 'object' && image !== null && 'width' in image && typeof image.width === 'number' ? image.width : 0;
  };
  return width(paint) > width(own && standardOf(own)) * 1.5;
}
