// What the three cars' bodies share (#1883): the Finch, the Griffin and the Vauclair were each built from the one before, and repeated the same
// shell helpers with only their numbers changed. Each car takes its own from `carShell` with its body's numbers (finchBody.js, griffinBody.js,
// vauclairBody.js), and the wheels' places, the hatch's pose, the steering column, the grips, the anchors
// and the end of the build from here.

import * as THREE from 'three';
import { part } from './part.ts';
import { add, post, rbox as roundedBox, tube } from './cabModel.ts';
import { addHeadlightBeams, addSignalLamps, addSignalStalk } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { addRainGlassBetween, addWiperStalk, markWiper } from './wiperModel.ts';
import { buildWiper } from './detail/fittings.ts';
import { addIgnitionKey } from './dash.ts';
import type { DashState } from './dash.ts';
import { addFootMarks, CAR_FLOOR_TOP } from './footMarks.ts';

type Xyz = readonly number[];
type Seat = { x: number; y: number; z: number };

/** What the shell reads of a car's body numbers (finchBody.js and the others have them all). */
export interface ShellBody {
  width: number;
  wheelbase: number;
  track: number;
  R: number;
  lift: number;
  sill: number;
  nose: number;
  tail: number;
  upper: number[][];
  screenBase: number[];
  screenTop: number[];
  roofRear: number[];
  hatchBottom: number[];
  tumble: number;
  bPillar: number;
  columnY: number;
  wheelOut: number;
  seats: { driver: Seat; left: Seat };
  rear: Record<string, Seat>;
}

/** A car's wheel arch: its centre's height and its radius. */
export interface Arch { y: number; r: number }
/** A car's front door: its hinge's z, its rear edge's and its bottom's height. */
export interface Door { hinge: number; rear: number; bottom: number }
/** A wheel's place on a car's model. */
export interface CarWheel { name: string; x: number; z: number; front: boolean; radius: number; y: number; driven?: boolean }

/** A box with its edges rounded, or, up to a 12 mm radius, a plain one: watertight where boxes butt (rounded ones leave pinholes at the corners, see cragModel.js). */
export function rbox(
  w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string,
): THREE.Mesh {
  if (r > 0.012) return roundedBox(w, h, d, r, mat, x, y, z, parent, name);
  const m = add(new THREE.BoxGeometry(w, h, d), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** A shape in (z, y) extruded `depth` along x, centred on `x`. */
export function extrudeZY(shape: THREE.Shape, depth: number, x: number, mat: THREE.Material, parent: THREE.Object3D, name?: string): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 });
  geo.rotateY(-Math.PI / 2);
  geo.translate(x + depth / 2, 0, 0);
  return add(geo, mat, parent, name);
}

/** A flat quad through four points, its two triangles facing whichever way the corners wind. */
export function quadMesh(a: Xyz, b: Xyz, c2: Xyz, d: Xyz, mat: THREE.Material, parent: THREE.Object3D): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c2, ...a, ...c2, ...d], 3));
  g.computeVertexNormals();
  return add(g, mat, parent);
}

/** A car's shell helpers (what `carShell` returns). */
export interface Shell {
  upperAt(z: number): number;
  halfAt(y: number): number;
  archDz(): number;
  sidePiece(which: string): THREE.Shape;
  skin(z0: number, z1: number, t: number, width: number, mat: THREE.Material, parent: THREE.Object3D): THREE.Mesh;
}

/**
 * One car's shell helpers, from its body's numbers. `body` is the car's *_BODY, `arch` its *_ARCH, `door` its *_DOOR, `noseLow` the body's lower edge at
 * the nose and the tail. `line` is the upper line the side follows, from the nose back ([[z, y], ...]; the body's own `upper` unless the car
 * smooths it), `wingEnd` where the front wing stops short of the nose (the Griffin's apron wraps the corner), and `valance` the Vauclair's step:
 * the lower edge sloping from `rise` above the sill, `dz` out from each arch, under its bumpers' ends.
 */
export function carShell({ body: c, arch, door, noseLow, line = c.upper, wingEnd = null, valance = null }: {
  body: ShellBody;
  arch: Arch;
  door: Door;
  noseLow: number;
  line?: number[][];
  wingEnd?: number | null;
  valance?: { dz: number; rise: number } | null;
}): Shell {
  const W = c.width;
  const zF = c.wheelbase / 2;
  const ys = c.screenBase[1];

  /** The top of the body's side at z (the line runs from the nose back). */
  function upperAt(z: number) {
    if (z >= line[0][0]) return line[0][1];
    for (let i = 1; i < line.length; i++) {
      const [z0, y0] = line[i - 1];
      const [z1, y1] = line[i];
      if (z >= z1) return y0 + ((y1 - y0) * (z0 - z)) / (z0 - z1 || 1);
    }
    return line[line.length - 1][1];
  }

  /** The glasshouse's half width at height y: the body's at the waist, drawn in (tumblehome) towards the roof. */
  const halfAt = (y: number) => W / 2 - 0.05 - (y - ys) * c.tumble;

  /** How far either side of the arch's centre it meets the sill. */
  const archDz = () => Math.sqrt(Math.max(0, arch.r * arch.r - (c.sill - arch.y) ** 2));

  /** A body side piece: the front wing (from the nose back to the door's front edge) or the rear quarter (from the door's rear edge to the tail), arches cut in. */
  function sidePiece(which: string) {
    const dz = archDz();
    const start = Math.atan2(c.sill - arch.y, dz);
    const s = new THREE.Shape();
    if (which === 'front') {
      s.moveTo(wingEnd ?? c.nose, noseLow); // the valance's lower edge is higher than the sill and slopes down to it along the wing
      if (valance) s.lineTo(zF + dz + valance.dz, c.sill + valance.rise);
      s.lineTo(zF + dz, c.sill);
      s.absarc(zF, arch.y, arch.r, start, Math.PI - start, false);
      s.lineTo(zF - dz, c.sill);
      s.lineTo(door.hinge, c.sill);
      s.lineTo(door.hinge, upperAt(door.hinge));
      if (wingEnd === null) {
        for (const [z, y] of line.filter(([z]) => z > door.hinge).reverse()) s.lineTo(z, y); // up the line from the door's edge to the nose
      } else {
        for (const [z, y] of line.filter(([z]) => z > door.hinge && z < wingEnd).reverse()) s.lineTo(z, y);
        s.lineTo(wingEnd, upperAt(wingEnd)); // the wing stops at the corner; the front apron carries on round it
      }
    } else {
      s.moveTo(door.rear, c.sill);
      s.lineTo(-zF + dz, c.sill);
      s.absarc(-zF, arch.y, arch.r, start, Math.PI - start, false);
      s.lineTo(-zF - dz, c.sill);
      if (valance) s.lineTo(-zF - dz - valance.dz, c.sill + valance.rise);
      s.lineTo(c.tail, noseLow); // and rises again to the tail
      for (let i = line.length - 1; i >= 0; i--) if (line[i][0] < door.rear) s.lineTo(line[i][0], line[i][1]);
      s.lineTo(door.rear, upperAt(door.rear));
    }
    s.closePath();
    return s;
  }

  /** A strip of skin `t` thick under the upper line from z0 back to z1, `width` across, for the bonnet. */
  function skin(z0: number, z1: number, t: number, width: number, mat: THREE.Material, parent: THREE.Object3D) {
    const s = new THREE.Shape();
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      if (i === 0) s.moveTo(z, upperAt(z));
      else s.lineTo(z, upperAt(z));
    }
    for (let i = n; i >= 0; i--) {
      const z = z0 + ((z1 - z0) * i) / n;
      s.lineTo(z, upperAt(z) - t);
    }
    s.closePath();
    return extrudeZY(s, width, 0, mat, parent);
  }

  return { upperAt, halfAt, archDz, sidePiece, skin };
}

/** A car's wheels' places (the layout's, without importing it, so carModel.js can import the models): the front two steer. */
export function carWheels(c: Pick<ShellBody, 'wheelbase' | 'R' | 'track'>): CarWheel[] {
  const zF = c.wheelbase / 2;
  const wheelY = c.R + 0.16 - 0.45; // radius plus the suspension's rest length plus the chassis-to-ground offset
  return [
    { name: 'wheel_fl', x: c.track / 2, z: zF, front: true, radius: c.R, y: wheelY },
    { name: 'wheel_fr', x: -c.track / 2, z: zF, front: true, radius: c.R, y: wheelY },
    { name: 'wheel_rl', x: c.track / 2, z: -zF, front: false, radius: c.R, y: wheelY, driven: false },
    { name: 'wheel_rr', x: -c.track / 2, z: -zF, front: false, radius: c.R, y: wheelY, driven: false },
  ];
}

/** The inside of a car's wheel: a pressed steel disc across the barrel on the inner side with the hub standing out of it, so it is not hollow from behind. */
export function wheelBack(
  axleCyl: (r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => unknown,
  steel: THREE.Material, rimR: number, tyreW: number, side: number, spin: THREE.Object3D,
): void {
  axleCyl(rimR - 0.006, 0.012, steel, -side * (tyreW / 2 - 0.045), 0, 0, spin);
  axleCyl(0.05, 0.05, steel, -side * (tyreW / 2 - 0.06), 0, 0, spin);
}

/** Lifts a car's hatch, 0 (shut) to 1 (swung up and back `openAngle` on its hinge), and stretches the two gas struts between the body and it. */
export function poseCarHatch(model: THREE.Object3D, open: number, openAngle: number): void {
  const hatch = part(model, 'hatch');
  if (!hatch || !hatch.userData.keep) return;
  hatch.rotation.x = openAngle * open;
  hatch.updateMatrix();
  for (const name of ['hatchStrutLeft', 'hatchStrutRight']) {
    const strut = part(model, name);
    if (!strut) continue;
    const end = new THREE.Vector3(...strut.userData.hatchEnd).applyMatrix4(hatch.matrix); // the hatch end in the body's frame (the hatch's parent is the body root)
    const way = end.sub(strut.position);
    strut.scale.z = Math.max(0.001, way.length());
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.normalize());
  }
}

/**
 * The steering column with its stalks and its key, and the wheel's group on it (`handlebars`, which Quad turns), for a car's own rim to go on.
 * `black` is the column's and the stalks' plastic, `shroud` the box by the dash ({ size: [w, h, d], mat }), `modern` the stalks' style, and `key`
 * the key's place on the shroud ({ at: [x, y, z], turn }: turned about y to face the driver). The key turns with the dash's update.
 */
export function addSteeringColumn({ quad, root, c, face, black, shroud, modern, key }: {
  quad: THREE.Object3D;
  root: THREE.Object3D;
  c: Pick<ShellBody, 'seats' | 'columnY' | 'wheelOut'>;
  face: number;
  black: THREE.Material;
  shroud: { size: Xyz; mat: THREE.Material };
  modern?: boolean;
  key: { at: Xyz; turn: number };
}): THREE.Group {
  const column = new THREE.Group();
  column.name = 'steeringColumn';
  column.userData.keep = true;
  column.position.set(c.seats.driver.x, c.columnY, face);
  column.rotation.x = -1.12;
  tube([0, -0.02, 0], [0, c.wheelOut - 0.02, 0], 0.03, black, column);
  rbox(shroud.size[0], shroud.size[1], shroud.size[2], 0.025, shroud.mat, 0, 0.05, 0, column); // the shroud by the dash
  root.add(column);
  addSignalStalk(column, c.wheelOut - 0.06, black, { modern });
  addWiperStalk(column, c.wheelOut - 0.06, black, { modern }); // and the wipers' on the right
  // The key in the column's side, a real one (as the UTV's): on the shroud, facing the driver, turned by the dash's update.
  const keyHolder = new THREE.Group();
  keyHolder.position.set(key.at[0], key.at[1], key.at[2]);
  keyHolder.rotation.y = key.turn;
  column.add(keyHolder);
  const ignitionKey = addIgnitionKey(keyHolder, { ox: 0, oy: 0 }, { x: 0, y: 0 }, 0.6);
  const podUpdate = quad.userData.dash.update;
  let keyAngle = 0;
  quad.userData.dash.update = (state: DashState) => {
    podUpdate(state);
    const to = state.cranking ? 1.45 : state.keyOn ? 0.72 : 0;
    keyAngle += (to - keyAngle) * 0.5;
    ignitionKey.rotation.z = keyAngle;
  };
  const wheel = new THREE.Group();
  wheel.name = 'handlebars';
  wheel.userData.keep = true;
  wheel.position.set(0, c.wheelOut, 0);
  column.add(wheel);
  return wheel;
}

/** Where your hands go on a steering wheel of radius `rimR` (`gripLeft`, `gripRight`), and the hidden group the rider's hands are drawn in. */
export function addGrips(wheel: THREE.Object3D, rimR: number): void {
  for (const side of [1, -1]) {
    const grip = new THREE.Object3D();
    grip.name = side > 0 ? 'gripLeft' : 'gripRight';
    grip.userData.keep = true;
    grip.position.set(side * rimR, 0, 0);
    wheel.add(grip);
  }
  const hands = new THREE.Group();
  hands.name = 'riderHands';
  hands.userData.keep = true;
  hands.visible = false;
  wheel.add(hands);
}

/** Hidden, named stand-ins for the parts Quad poses on a quad that a car hasn't got (a fuel tap, a choke lever), so the lookups find something. */
export function addStandIns(root: THREE.Object3D, names: readonly string[], extra: Record<string, unknown> = {}): void {
  for (const name of names) {
    const g = new THREE.Group();
    g.name = name;
    g.userData.keep = true;
    g.visible = false;
    Object.assign(g.userData, extra);
    root.add(g);
  }
}

/**
 * The anchors Quad and the girls use: the exhaust's tip at `exhaust`, a point at each seat (riderAnchor, seatLeft and seat<Rear...>), a camera over
 * each, and where the girls' feet go (#610, the back seats #1608): the floor, at `matTop`, and the pedals.
 */
export function addCarAnchors(root: THREE.Object3D, c: Pick<ShellBody, 'seats' | 'rear'>, exhaust: Xyz, matTop: number): void {
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.set(exhaust[0], exhaust[1], exhaust[2]);
  root.add(tip);
  const cap = (n: string) => n[0].toUpperCase() + n.slice(1);
  const seats: [string, Seat][] = [['riderAnchor', c.seats.driver], ['seatLeft', c.seats.left], ...Object.entries(c.rear).map(([n, s]): [string, Seat] => [`seat${cap(n)}`, s])];
  for (const [name, seat] of seats) {
    const a = new THREE.Object3D();
    a.name = name;
    a.position.set(seat.x, seat.y, seat.z);
    root.add(a);
  }
  const cameras: [string, Seat][] = [['cameraAnchor', c.seats.driver], ['cameraLeft', c.seats.left], ...Object.entries(c.rear).map(([n, s]): [string, Seat] => [`camera${cap(n)}`, s])];
  for (const [name, seat] of cameras) {
    const a = new THREE.Object3D();
    a.name = name;
    a.position.set(seat.x, seat.y + 0.66, seat.z + 0.02);
    root.add(a);
  }
  addFootMarks(root, { seats: c.seats, rear: c.rear, matTop });
}

/**
 * The end of a car's build: its wheels (`wheelFor(w)` builds each of `wheels`), the headlamps' beams and the indicators (`amber`, `smoke`), the tail
 * lamps' material for the light code, the body merged, the materials the mud coat keeps clean (`clean`, effects/mudCoat.ts), the cabin's box as
 * the body stands on its wheels, and shadows cast by `casts` (never the `glass`). Returns the car.
 */
export function finishCar<Q extends THREE.Object3D>(
  quad: Q,
  root: THREE.Object3D,
  c: Pick<ShellBody, 'width' | 'sill' | 'lift' | 'hatchBottom' | 'screenTop' | 'screenBase'>,
  { wheels, wheelFor, amber, smoke, tailMat, clean, casts, glass }: {
    wheels: CarWheel[];
    wheelFor: (w: CarWheel) => THREE.Object3D;
    amber: THREE.MeshStandardMaterial;
    smoke: THREE.MeshStandardMaterial; // (lit when it reverses, so a standard material with a glow)
    tailMat: THREE.Material;
    clean: THREE.Material[];
    casts: THREE.Material[];
    glass: THREE.Material;
  },
): Q {
  for (const w of wheels) {
    const wheelModel = wheelFor(w);
    wheelModel.name = w.name;
    quad.add(wheelModel);
  }
  addHeadlightBeams(quad);
  addSignalLamps(quad, amber, smoke);
  quad.userData.tailMaterial = tailMat;
  quad.userData.tailHaloMaterial = new THREE.SpriteMaterial({ transparent: true, opacity: 0 });
  quad.userData.tailHalos = [];
  mergeStatic(root);
  quad.userData.cleanMaterials = clean; // the cab's inside and the engine bay never get muddy
  quad.userData.cabin = { min: [-c.width / 2, c.sill + c.lift, c.hatchBottom[0]], max: [c.width / 2, c.screenTop[1] + c.lift + 0.05, c.screenBase[0]] };
  const casting = new Set<THREE.Material>(casts);
  quad.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.material === glass) return;
    o.castShadow = casting.has(o.material);
    o.receiveShadow = true;
  });
  return quad;
}

/**
 * The floor under the seats and the pedals (to z -0.75, in front of the rear wheels, then only 1.1 m wide between the rear tyres, to `back`), the bulkhead,
 * the low tunnel, the rear arches inside beside the back seat and the rear quarters' trim above them (it was a tall panel the tyre passed through).
 */
export function addCarFloor(
  root: THREE.Object3D,
  c: Pick<ShellBody, 'width' | 'screenBase' | 'hatchBottom' | 'wheelbase' | 'tail' | 'seats' | 'bPillar'>,
  { floor, under, arch, quarter, back = c.tail + 0.1, quarterX = c.width / 2 - 0.06, quarterTo = c.hatchBottom[0] + 0.05 }: { floor: THREE.Material; under: THREE.Material; arch: THREE.Material; quarter: THREE.Material; back?: number; quarterX?: number; quarterTo?: number },
): void {
  const W = c.width;
  const zs = c.screenBase[0];
  const zF = c.wheelbase / 2;
  rbox(W - 0.1, 0.03, zs - 0.1 + 0.75, 0.01, floor, 0, CAR_FLOOR_TOP - 0.015, (zs - 0.1 - 0.75) / 2, root);
  rbox(1.12, 0.03, -0.75 - back, 0.01, floor, 0, CAR_FLOOR_TOP - 0.015, (-0.75 + back) / 2, root);
  rbox(W - 0.1, 0.5, 0.04, 0.01, under, 0, 0.5, zs - 0.06, root); // the bulkhead
  rbox(0.16, 0.12, zs - 0.1 - (c.seats.driver.z - 0.2), 0.04, floor, 0, 0.32, (zs - 0.1 + c.seats.driver.z - 0.2) / 2, root); // the low tunnel
  for (const s of [-1, 1]) {
    rbox(0.08, 0.3, 0.7, 0.03, arch, s * 0.5, 0.42, -zF, root);
    rbox(0.03, 0.17, c.bPillar - 0.15 - quarterTo, 0.01, quarter, s * quarterX, 0.785, (c.bPillar - 0.15 + quarterTo) / 2, root);
  }
}

/** A door's group, hinged on its front edge at the side's middle (`face` out from the centre line), on side `s`; the dirt on it goes with it. */
export function doorGroup(s: number, door: Pick<Door, 'hinge'>, face: number): THREE.Group {
  const d = new THREE.Group();
  d.name = s > 0 ? 'doorLeft' : 'doorRight';
  d.userData.keep = true;
  d.position.set(s * face, 0, door.hinge);
  d.userData.mudRest = [s * face, 0, door.hinge];
  return d;
}

/**
 * A door's window: the glass leaning in as the glasshouse does, between the A pillar's line and the door's rear edge, in its frame (a front upright up
 * the raked edge, the top rail and the rear upright, `frame.size` thick in `frame.mat`, in the window's own leaning frame), and the seal along its
 * foot. In the door `d` on side `s`, its foot `halfAt(ys)` out.
 */
export function doorWindow(d: THREE.Object3D, s: number, { c, halfAt, face, door, frame, glass, seal }: {
  c: Pick<ShellBody, 'screenBase' | 'screenTop' | 'tumble'>;
  halfAt: (y: number) => number;
  face: number;
  door: Door;
  frame: { size: Xyz; mat: THREE.Material };
  glass: THREE.Material;
  seal: THREE.Material;
}): THREE.Group {
  const ys = c.screenBase[1];
  const [zt, yt] = c.screenTop;
  const len = door.hinge - door.rear;
  const win = new THREE.Group();
  const x0 = s * (halfAt(ys) - 0.01) - s * face; // the glass's foot, relative to the door's middle
  win.position.set(x0, ys, 0);
  win.rotation.z = s * Math.atan(c.tumble);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(zt - door.hinge, yt - ys);
  shape.lineTo(-len, yt - ys);
  shape.lineTo(-len, 0);
  shape.closePath();
  add(new THREE.ShapeGeometry(shape).rotateY(-Math.PI / 2), glass, win);
  d.add(win);
  const fr = (a: Xyz, b: Xyz) => post([0, ...a], [0, ...b], frame.size[0], frame.size[1], frame.mat, win);
  fr([0, 0], [yt - ys, zt - door.hinge]); // the front upright, up the A pillar's line
  fr([yt - ys + 0.005, zt - door.hinge], [yt - ys + 0.005, -len]); // the top rail
  fr([0, -len + 0.015], [yt - ys, -len + 0.015]); // the rear upright
  rbox(0.026, 0.026, len - 0.02, 0.01, seal, x0 + s * 0.003, ys + 0.008, -len / 2, d); // the seal along the glass's foot
  return win;
}

/**
 * The windscreen in its black rubber (`glass`, `seal`) with its top rail in `paint`, and the roof: an arched sheet from the screen's top back to the
 * roof's rear edge, `crown` the rise of its top and its underside in the middle and `lift` how far it sits over the rails. Returns the roof (its tilt
 * is the headlining's), its width and its length.
 */
export function addScreenAndRoof(
  root: THREE.Object3D,
  c: Pick<ShellBody, 'screenBase' | 'screenTop' | 'roofRear'>,
  halfAt: (y: number) => number,
  { glass, seal, paint, crown = [0.05, 0.02], lift = 0.015 }: { glass: THREE.Material; seal: THREE.Material; paint: THREE.Material; crown?: Xyz; lift?: number },
): { roof: THREE.Mesh; roofW: number; roofLen: number } {
  const [zs, ys] = c.screenBase;
  const [zt, yt] = c.screenTop;
  const [zr, yr] = c.roofRear;
  quadMesh([-halfAt(ys), ys, zs], [halfAt(ys), ys, zs], [halfAt(yt), yt, zt], [-halfAt(yt), yt, zt], glass, root);
  tube([-halfAt(ys), ys, zs], [halfAt(ys), ys, zs], 0.03, seal, root, 6); // the screen's bottom seal
  tube([-halfAt(yt), yt, zt], [halfAt(yt), yt, zt], 0.03, paint, root, 6); // and its top rail
  const roofW = 2 * halfAt(yt) + 0.06;
  const roofLen = Math.hypot(zt - zr, yt - yr);
  const arc = new THREE.Shape();
  arc.moveTo(-roofW / 2, 0);
  arc.quadraticCurveTo(0, crown[0], roofW / 2, 0);
  arc.lineTo(roofW / 2, -0.03);
  arc.quadraticCurveTo(0, crown[1], -roofW / 2, -0.03);
  arc.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(arc, { depth: roofLen + 0.06, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -(roofLen + 0.06) / 2);
  const roof = add(roofGeo, paint, root, 'roof');
  roof.position.set(0, (yt + yr) / 2 + lift, (zt + zr) / 2);
  roof.rotation.x = Math.atan2(yt - yr, zt - zr) * -1;
  return { roof, roofW, roofLen };
}

/**
 * The hatch's group, hinged along the roof's rear edge (its origin is the hinge; the dirt on it goes with it), with its glass from the roof's edge
 * down to hatchBottom in a black rubber frame (`glass`, `rubber`). Returns the group, `hz` and `hy` (a car z and y to the hatch's own) and the
 * glass's half width at its foot.
 */
export function hatchWithGlass(
  c: Pick<ShellBody, 'roofRear' | 'hatchBottom'>,
  halfAt: (y: number) => number,
  { glass, rubber }: { glass: THREE.Material; rubber: THREE.Material },
): { hatch: THREE.Group; hz: (z: number) => number; hy: (y: number) => number; half: number } {
  const [zr, yr] = c.roofRear;
  const [zh, yh] = c.hatchBottom;
  const hatch = new THREE.Group();
  hatch.name = 'hatch';
  hatch.userData.keep = true;
  hatch.position.set(0, yr, zr);
  hatch.userData.mudRest = [0, yr, zr];
  const hz = (z: number) => z - zr;
  const hy = (y: number) => y - yr;
  const half = halfAt(yh) - 0.02;
  quadMesh([-halfAt(yr) + 0.02, 0, 0], [halfAt(yr) - 0.02, 0, 0], [half, hy(yh), hz(zh)], [-half, hy(yh), hz(zh)], glass, hatch);
  const edge = (a: Xyz, b: Xyz, r = 0.016) => tube(a, b, r, rubber, hatch, 6);
  edge([-halfAt(yr) + 0.02, 0, 0], [halfAt(yr) - 0.02, 0, 0]);
  edge([-half, hy(yh), hz(zh)], [half, hy(yh), hz(zh)]);
  edge([-halfAt(yr) + 0.02, 0, 0], [-half, hy(yh), hz(zh)]);
  edge([halfAt(yr) - 0.02, 0, 0], [half, hy(yh), hz(zh)]);
  return { hatch, hz, hy, half };
}

/** A door's lower panel in its own (z, y): from the hinge back to the rear edge, between the door's bottom and the top of the side line. */
export function doorPanelShape(door: Door, upperAt: (z: number) => number): THREE.Shape {
  const len = door.hinge - door.rear;
  const panel = new THREE.Shape();
  panel.moveTo(0, door.bottom);
  panel.lineTo(-len, door.bottom);
  panel.lineTo(-len, upperAt(door.rear));
  panel.lineTo(0, upperAt(door.hinge));
  panel.closePath();
  return panel;
}

/** The card inside a door on side `s`: the panel in `card` with the arm rest and its pull, a map pocket under, the winder and the lock button. */
export function doorCard(
  d: THREE.Object3D, s: number, c: Pick<ShellBody, 'screenBase'>, door: Door, upperAt: (z: number) => number,
  { card, black, chrome }: { card: THREE.Material; black: THREE.Material; chrome: THREE.Material },
): void {
  const ys = c.screenBase[1];
  const len = door.hinge - door.rear;
  const back = door.rear - door.hinge; // the rear edge in the door's own z
  const inside = -s * 0.03;
  rbox(0.02, upperAt(door.rear) - door.bottom - 0.05, len - 0.1, 0.01, card, inside, (door.bottom + upperAt(door.rear)) / 2 - 0.01, -len / 2, d);
  rbox(0.05, 0.05, len - 0.3, 0.02, card, inside - s * 0.02, ys - 0.2, -len / 2 - 0.02, d); // the arm rest along the top
  tube([inside - s * 0.03, ys - 0.28, -0.5], [inside - s * 0.03, ys - 0.28, -0.3], 0.012, black, d, 6); // the pull handle's bar, set in the arm rest
  rbox(0.04, 0.12, 0.38, 0.015, black, inside - s * 0.018, door.bottom + 0.14, -len / 2 - 0.02, d); // the map pocket
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6).rotateZ(Math.PI / 2), chrome, d).position.set(inside - s * 0.04, ys - 0.12, back + 0.32); // the window winder's shaft...
  add(new THREE.SphereGeometry(0.018, 8, 6), black, d).position.set(inside - s * 0.07, ys - 0.12, back + 0.32); // ...its knob
  rbox(0.012, 0.03, 0.012, 0.004, chrome, inside, ys + 0.015, back + 0.1, d); // the lock button on the sill
}

/**
 * The screen's fittings: the kit's wipers parked along its foot (`wipers`, each [x, angle], their spindles in the scuttle below the glass), where the
 * rain lands on it, and the rear-view mirror at its top, in the middle, on its stem from the header.
 */
export function addScreenFittings(
  root: THREE.Object3D,
  c: Pick<ShellBody, 'screenBase' | 'screenTop'>,
  halfAt: (y: number) => number,
  { wipers, black }: { wipers: readonly (readonly number[])[]; black: THREE.Material },
): void {
  const [zs, ys] = c.screenBase;
  const [zt, yt] = c.screenTop;
  for (const [x, ang] of wipers) {
    const wiper = buildWiper({ len: 0.5, mats: { arm: black } });
    wiper.position.set(x, ys + 0.022, zs + 0.03);
    wiper.rotation.set(-Math.atan2(yt - ys, zs - zt), 0, ang);
    wiper.rotation.order = 'YXZ';
    root.add(markWiper(wiper, 1.85)); // sweeping up from the foot of the screen, past upright (#103)
  }
  addRainGlassBetween(root, { foot: [zs, ys], top: [zt, yt], halfFoot: halfAt(ys), halfTop: halfAt(yt) });
  rbox(0.2, 0.06, 0.02, 0.01, black, 0, yt - 0.15, zt - 0.06, root, 'mirrorGlass');
  tube([0, yt - 0.01, zt - 0.03], [0, yt - 0.12, zt - 0.06], 0.008, black, root, 5);
}

/** The gear lever's gaiter on the tunnel, and the handbrake behind it (`parkBrakeLever`, which Quad pulls). */
export function addGaiterAndHandbrake(
  root: THREE.Object3D,
  c: Pick<ShellBody, 'screenBase' | 'seats'>,
  { rubber, black, chrome }: { rubber: THREE.Material; black: THREE.Material; chrome: THREE.Material },
): void {
  add(new THREE.CylinderGeometry(0.03, 0.06, 0.06, 12), rubber, root).position.set(0, 0.38, c.screenBase[0] - 0.62);
  addHandbrake(root, c, { black, chrome });
}

/** The handbrake alone, between the seats. */
export function addHandbrake(root: THREE.Object3D, c: Pick<ShellBody, 'seats'>, { black, chrome }: { black: THREE.Material; chrome: THREE.Material }): void {
  const hb = new THREE.Group();
  hb.name = 'parkBrakeLever';
  hb.userData.keep = true;
  hb.position.set(0, 0.405, c.seats.driver.z - 0.1);
  rbox(0.035, 0.03, 0.26, 0.012, black, 0, 0, 0.13, hb);
  rbox(0.014, 0.014, 0.02, 0.004, chrome, 0, 0.005, 0.27, hb);
  root.add(hb);
}

/** Puts a flat (z, y) shape on side `s` of the glasshouse, leaning in as it does, `inset` in from its foot: the quarter glass and the C pillar. */
export function leaner(
  root: THREE.Object3D, s: number, c: Pick<ShellBody, 'screenBase' | 'tumble'>, halfAt: (y: number) => number,
): (shape: THREE.Shape, inset: number, mat: THREE.Material, name?: string) => void {
  const ys = c.screenBase[1];
  return (shape, inset, mat, name) => {
    const g = new THREE.Group();
    g.position.set(s * (halfAt(ys) - inset), ys, 0);
    g.rotation.z = s * Math.atan(c.tumble);
    add(new THREE.ShapeGeometry(shape).rotateY(-Math.PI / 2).translate(0, -ys, 0), mat, g, name);
    root.add(g);
  };
}
