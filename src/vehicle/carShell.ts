// What the three cars' bodies share (#1883): the Finch, the Griffin and the Vauclair were each built from the one before, and repeated the same
// helpers with only their numbers changed. Their skins are their own now (finchPanels.ts and the others); the wheels' places, the hatch's pose, the
// doors' hinges, the steering column, the grips, the anchors and the end of the build are here.

import * as THREE from 'three';
import { part } from './part.ts';
import { add, rbox as roundedBox, tube } from './cabModel.ts';
import { addHeadlightBeams, addSignalLamps, addSignalStalk } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { addWiperStalk } from './wiperModel.ts';
import { addIgnitionKey } from './dash.ts';
import type { DashState } from './dash.ts';
import { addFootMarks } from './footMarks.ts';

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

/** A door's group, hinged on its front edge at the side's middle (`face` out from the centre line), on side `s`; the dirt on it goes with it. */
export function doorGroup(s: number, door: Pick<Door, 'hinge'>, face: number): THREE.Group {
  const d = new THREE.Group();
  d.name = s > 0 ? 'doorLeft' : 'doorRight';
  d.userData.keep = true;
  d.position.set(s * face, 0, door.hinge);
  d.userData.mudRest = [s * face, 0, door.hinge];
  return d;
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
