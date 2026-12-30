import * as THREE from 'three';
import { mergeStatic, sweepGeometry } from './quadGeometry.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { buildWinchUnit } from './detail/winches.ts';
import { boltsMesh, boltRow } from '../world/kits/fixings.ts';
import { decalMesh } from './detail/decals.ts';
import { chequerPlate, addRearLights, addJockeyWheel, beam, PART_MAT } from './trailerParts.ts';
import { galvanised } from '../world/kits/metal.ts';
import { OWN_PLATES } from './ownPlates.ts';
import { numberPlate } from '../world/kits/numberPlates.ts';

// After a 14 ft by 6 ft 6 in twin-axle tilt-bed plant trailer (no real make: the TB3 is Fenwick's, the farm's trailer maker).
// The vehicle mover's trailer (#1345), towed by its pickup (pickupModel.ts; transporterModel.ts hitches the two and straps a vehicle on). Galvanised all over: an
// A-frame drawbar to a ball coupling with its jockey wheel and tilt pump, a chassis on two close-coupled axles of small wheels under the deck, steel mudguards and
// rubber flaps over them, and the bed, a chequer-plate deck in galvanised side rails with tie-down rings along both edges and a winch on a post at its front.
// The bed is its own group turning about a pivot behind the axles (`bed`, parked level), so a later item can tip it to load. +Z is toward the pickup, y = 0 the
// ground, the origin halfway between the axles.

export const PLANT_TRAILER = {
  wheelR: 0.295, wheelW: 0.185, rimR: 0.165, wheelX: 0.8, axleZ: 0.38, // 185 R13 tyres on two axles 0.76 m apart
  deckY: 0.72, // the deck's top, the chequer plate a vehicle stands on
  deckW: 2.0, deckFront: 2.0, deckRear: -2.27, // 6 ft 6 in by 14 ft, over its side rails
  railH: 0.16, // the side rails' depth, from their foot to 2 cm proud of the deck
  pivot: { y: 0.6, z: -0.95 }, // where the bed turns, under it behind the rear axle
  coupling: { y: 0.45, z: 3.4 }, // the coupling's ball cup, sat on a tow ball at this height
  winchZ: 1.86, // the winch post's middle
  rings: [1.72, 1.12, 0.52, -0.08, -0.68, -1.28, -1.88], // the tie-down rings along each edge, z in the trailer's frame
};
export const PLANT_TRAILER_LAYOUT = {
  wheels: [-1, 1].flatMap((s) => [1, -1].map((f) => ({ name: `wheel_${f > 0 ? 'f' : 'r'}${s > 0 ? 'l' : 'r'}`, x: s * PLANT_TRAILER.wheelX, z: f * PLANT_TRAILER.axleZ, radius: PLANT_TRAILER.wheelR }))),
};

const std = (color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

/** A wheel of the layout: its name, where it is and its radius. */
interface PlantWheel { name: string; x: number; z: number; radius: number }

type PlantMats = Record<'galv' | 'guard' | 'deck' | 'dark' | 'rim' | 'tyre' | 'rubber' | 'ring' | 'red' | 'amber' | 'chrome', THREE.MeshStandardMaterial>;

function add<G extends THREE.BufferGeometry>(geo: G, mat: THREE.Material, parent: THREE.Object3D, name?: string): THREE.Mesh<G, THREE.Material> {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string): THREE.Mesh {
  const m = add(new THREE.BoxGeometry(w, h, d), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

function cyl(r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, axis = 'y', segments = 14, name?: string): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r, r, len, segments);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  const m = add(g, mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** A box with its UVs stretched to its size, a tile to `tile` metres, so a galvanised texture keeps its grain on a long rail. */
function tiled(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string, tile = 0.5): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const n = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = Math.abs(n.getX(i)) > 0.5 ? [d, h] : Math.abs(n.getY(i)) > 0.5 ? [w, d] : [w, h];
    uv.setXY(i, (uv.getX(i) * a) / tile, (uv.getY(i) * b) / tile);
  }
  const m = add(geo, mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** The bed's tie-down rings, level in the trailer's frame (the bed's `deck` group, whatever the tilt): { x, y, z, side } of each ring's middle, where a strap's hook takes hold. */
export function tieDownPoints(): { x: number; y: number; z: number; side: number }[] {
  const P = PLANT_TRAILER;
  const x = P.deckW / 2 - 0.12;
  return [-1, 1].flatMap((s) => P.rings.map((z) => ({ x: s * x, y: P.deckY + 0.012, z, side: s })));
}

function buildWheel(w: PlantWheel, M: PlantMats): THREE.Group {
  const P = PLANT_TRAILER;
  const side = Math.sign(w.x);
  const g = new THREE.Group();
  g.name = w.name;
  g.position.set(w.x, w.radius, w.z);
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  g.add(spin);
  add(treadTyre('road', { radius: P.wheelR, width: P.wheelW, rimR: P.rimR }), M.tyre, spin, 'tyre');
  spin.add(buildRoadWheel('steel', { rimR: P.rimR, width: P.wheelW * 0.82, side, nuts: 5, mats: { rim: M.rim } }));
  return g;
}

/** A steel mudguard over one wheel: a curved sheet from in front of it to behind, its lip rolled, under the deck's edge. */
function mudguard(parent: THREE.Object3D, x: number, z: number, M: PlantMats): void {
  const P = PLANT_TRAILER;
  const r = P.wheelR + 0.05;
  const span = 1.0; // radians either side of the top
  const geo = new THREE.CylinderGeometry(r, r, 0.26, 18, 1, true, -span, 2 * span).rotateZ(Math.PI / 2);
  geo.rotateX(-Math.PI / 2); // the open arc over the top
  const guard = add(geo, M.guard, parent, 'mudguard');
  guard.position.set(x, P.wheelR, z);
  const lip = add(new THREE.TorusGeometry(r, 0.012, 5, 18, 2 * span).rotateY(Math.PI / 2).rotateX(Math.PI / 2 - span), M.galv, parent);
  lip.position.set(x + Math.sign(x) * 0.13, P.wheelR, z);
}

export function buildPlantTrailerModel({ reg = OWN_PLATES.pickup }: { reg?: string } = {}): THREE.Group {
  const P = PLANT_TRAILER;
  const galv: THREE.MeshStandardMaterial = galvanised();
  const M: PlantMats = {
    galv,
    guard: galv.clone(),
    deck: chequerPlate(),
    dark: std(0x232425, 0.7, 0.3),
    rim: std(0xb9bec1, 0.4, 0.7),
    tyre: std(0x1a1918, 0.95),
    rubber: std(0x151515, 0.9),
    ring: std(0x8c9194, 0.35, 0.8),
    red: std(0xa31b12, 0.5, 0.2), // the tilt pump and its handle
    amber: std(0xff8a1a, 0.15, 0, { transparent: true, opacity: 0.85 }),
    chrome: std(0xd8dadc, 0.16, 1),
  };
  M.guard.side = THREE.DoubleSide;
  const trailer = new THREE.Group();
  trailer.name = 'plantTrailer';
  const chassis = new THREE.Group();
  chassis.name = 'chassis';
  trailer.add(chassis);

  // The chassis: two main rails the deck rests on, the A-frame drawbar out to the coupling, cross members, and the axles' torsion tubes with their arms.
  for (const s of [-1, 1]) {
    tiled(0.08, 0.12, 4.3, galv, s * 0.48, 0.52, -0.12, chassis, 'chassisRail');
    beam(chassis, [s * 0.48, 0.52, 2.0], [s * 0.05, 0.48, P.coupling.z - 0.2], 0.08, 0.1, galv);
  }
  for (const z of [1.9, 0.9, -1.2, -2.2]) tiled(1.0, 0.08, 0.08, galv, 0, 0.52, z, chassis, 'crossMember');
  for (const f of [-1, 1]) {
    const az = f * P.axleZ;
    tiled(1.56, 0.09, 0.09, galv, 0, 0.42, az + 0.16, chassis, 'axle'); // the torsion tube, ahead of its wheels
    for (const s of [-1, 1]) {
      beam(chassis, [s * 0.66, 0.42, az + 0.16], [s * 0.7, P.wheelR, az], 0.06, 0.06, galv); // the trailing arm down to the stub
      box(0.11, 0.16, 0.1, galv, s * 0.48, 0.44, az + 0.16, chassis); // the bracket clamping the tube to the rail, wider than it
      mudguard(chassis, s * P.wheelX, az, M);
    }
  }
  // The rubber flaps behind the rear wheels, on a bracket off the chassis.
  for (const s of [-1, 1]) {
    box(0.3, 0.42, 0.012, M.rubber, s * P.wheelX, 0.33, -P.axleZ - 0.4, chassis, 'mudFlap');
    box(0.32, 0.05, 0.05, galv, s * P.wheelX, 0.55, -P.axleZ - 0.4, chassis);
    beam(chassis, [s * 0.48, 0.52, -P.axleZ - 0.4], [s * (P.wheelX - 0.16), 0.55, -P.axleZ - 0.4], 0.04, 0.04, galv);
  }

  // The coupling: a cast head on the drawbar's point with its ball cup and handle, the breakaway cable's ring, the jockey wheel wound up, and the tilt's hand pump.
  const head = new THREE.Group();
  head.name = 'coupling';
  head.position.set(0, P.coupling.y, P.coupling.z);
  chassis.add(head);
  box(0.1, 0.09, 0.34, M.dark, 0, 0.06, -0.12, head, 'couplingHead');
  add(new THREE.SphereGeometry(0.045, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.dark, head, 'ballCup').position.set(0, 0.0, 0);
  const handle = add(sweepGeometry([[0, 0.1, -0.2], [0, 0.17, -0.05], [0, 0.14, 0.04]], 0.012, { radial: 8 }), M.red, head, 'couplingHandle');
  handle.castShadow = true;
  add(new THREE.TorusGeometry(0.02, 0.005, 6, 12), M.ring, head, 'breakawayRing').position.set(0.06, 0.04, -0.18);
  addJockeyWheel(chassis, 0.12, 0.53, P.coupling.z - 0.55, 0.25);
  box(0.16, 0.2, 0.12, M.red, -0.2, 0.62, 2.45, chassis, 'tiltPump');
  add(sweepGeometry([[-0.2, 0.72, 2.45], [-0.2, 0.86, 2.5], [-0.2, 0.92, 2.75]], 0.012, { radial: 8 }), M.dark, chassis, 'tiltPumpHandle');
  add(sweepGeometry([[-0.14, 0.58, 2.42], [-0.06, 0.56, 2.1], [0, 0.6, 2.0]], 0.008, { radial: 6 }), M.rubber, chassis, 'tiltHose');
  cyl(0.04, 0.12, M.dark, 0, 0.6, 1.95, chassis, 'y', 12, 'tiltRam'); // the ram under the bed's front, closed while it is level

  // The lights at the back, on the chassis under the deck's end, and the plate (the pickup's own, as the law wants) with its lamp.
  const lights = addRearLights(chassis, 0.82, 0.48, P.deckRear + 0.05, false); // its board just behind the last cross member's face
  lights.traverse((o) => { if (o instanceof THREE.Mesh && o.material === PART_MAT.paint) o.material = galv; }); // galvanised like the rest, not the farm trailers' green
  box(0.36, 0.13, 0.012, galv, 0, 0.36, P.deckRear + 0.07, chassis, 'plateHolder');
  const rear = numberPlate(reg, { end: 'rear' });
  rear.position.set(0, 0.36, P.deckRear + 0.061);
  rear.rotation.y = Math.PI;
  chassis.add(rear);
  for (const s of [-1, 1]) {
    box(0.03, 0.12, 0.02, galv, s * 0.16, 0.45, P.deckRear + 0.095, chassis); // the holder's stays, behind it
    for (const z of [1.5, -1.6]) { // the amber side markers along the rails
      const marker = add(new THREE.BoxGeometry(0.012, 0.035, 0.07), M.amber, chassis, 'sideMarker');
      marker.position.set(s * (P.deckW / 2 + 0.008), 0.6, z);
    }
  }

  // The bed: its own group about the pivot. Inside it the parts are placed in the trailer's frame, shifted back by the pivot.
  const bed = new THREE.Group();
  bed.name = 'bed';
  bed.userData.keep = true;
  bed.position.set(0, P.pivot.y, P.pivot.z);
  trailer.add(bed);
  const deck = new THREE.Group();
  deck.position.set(0, -P.pivot.y, -P.pivot.z);
  bed.add(deck);
  bed.userData.deck = deck;
  const len = P.deckFront - P.deckRear;
  const midZ = (P.deckFront + P.deckRear) / 2;
  const inner = P.deckW - 0.16;
  const floor = add(new THREE.PlaneGeometry(inner, len).rotateX(-Math.PI / 2), M.deck, deck, 'deckPlate');
  const fuv = floor.geometry.attributes.uv;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, (fuv.getX(i) * inner) / 0.24, (fuv.getY(i) * len) / 0.24);
  floor.position.set(0, P.deckY, midZ);
  tiled(inner, 0.05, len - 0.16, galv, 0, P.deckY - 0.03, midZ, deck, 'deckBase'); // the steel sheet the chequer plate is on, its top 5 mm under it
  for (const s of [-1, 1]) {
    // The side rails: a channel along each edge standing 2 cm proud of the plate, a lip along its top.
    tiled(0.08, P.railH, len, galv, s * (P.deckW / 2 - 0.04), P.deckY + 0.02 - P.railH / 2, midZ, deck, 'sideRail');
    box(0.1, 0.012, len - 0.012, galv, s * (P.deckW / 2 - 0.05), P.deckY + 0.026, midZ, deck);
  }
  for (const z of [P.deckFront - 0.04, P.deckRear + 0.04]) tiled(P.deckW - 0.16, P.railH - 0.01, 0.08, galv, 0, P.deckY + 0.015 - P.railH / 2, z, deck, 'endRail'); // between the side rails, a centimetre lower
  for (let z = P.deckFront - 0.5; z > P.deckRear + 0.3; z -= 0.55) tiled(P.deckW - 0.1, 0.08, 0.06, galv, 0, P.deckY - 0.09, z, deck, 'bedBearer'); // the bearers under the plate
  // The tie-down rings: a bolted plate in the rail's inside edge and a ring lying on the deck, at each of `rings`.
  for (const t of tieDownPoints()) {
    const at = [t.x + t.side * 0.02, t.y, t.z];
    box(0.05, 0.004, 0.09, M.dark, at[0], P.deckY + 0.003, at[2], deck, 'ringPlate');
    deck.add(boltsMesh([[at[0], P.deckY + 0.006, at[2] - 0.03], [at[0], P.deckY + 0.006, at[2] + 0.03]], [0, 1, 0], M.chrome, { size: 0.008, kind: 'dome', name: 'ringBolts' }));
    const ring = add(new THREE.TorusGeometry(0.03, 0.006, 6, 14).rotateX(Math.PI / 2), M.ring, deck, 'tieDown');
    ring.position.set(at[0] - t.side * 0.02, P.deckY + 0.012, at[2]);
  }
  // The tail: a rubber strip along the deck's end where it meets the ground when tipped.
  box(P.deckW - 0.1, 0.05, 0.04, M.rubber, 0, P.deckY - 0.08, P.deckRear - 0.005, deck, 'tailRubber'); // standing 2.5 cm out behind the end rail
  // The front: a post on the end rail carrying the winch, braced back to the rail, and the maker's plate on it.
  const postH = 0.42;
  tiled(0.12, postH, 0.1, galv, 0, P.deckY + postH / 2, P.winchZ, deck, 'winchPost');
  for (const s of [-1, 1]) beam(deck, [s * 0.05, P.deckY + postH - 0.08, P.winchZ], [s * 0.5, P.deckY + 0.02, P.deckFront - 0.06], 0.04, 0.04, galv);
  box(0.4, 0.014, 0.16, galv, 0, P.deckY + postH + 0.007, P.winchZ, deck, 'winchPlate');
  const winch = buildWinchUnit({ mats: { steel: M.ring, dark: M.dark, plate: galv, rubber: M.rubber, brass: std(0xb08a3a, 0.4, 0.8) }, drumR: 0.04, drumW: 0.18 });
  winch.rotation.y = Math.PI; // the rope pays out backwards, onto the deck
  const flangeR = winch.userData.parts.flangeR;
  winch.position.set(0, P.deckY + postH + 0.014 + flangeR + 0.012, P.winchZ);
  deck.add(winch);
  bed.userData.winch = winch;
  const badge = decalMesh('badge', { maker: 'fenwick', model: 'TB3' }, { width: 0.18 });
  badge.rotation.y = Math.PI;
  badge.position.set(0, P.deckY + 0.2, P.winchZ - 0.051);
  deck.add(badge);
  const plateBolts = boltRow([-0.15, P.deckY + postH + 0.015, P.winchZ - 0.06], [0.15, P.deckY + postH + 0.015, P.winchZ - 0.06], 3);
  deck.add(boltsMesh(plateBolts, [0, 1, 0], M.chrome, { size: 0.009, name: 'winchPlateBolts' }));
  mergeStatic(deck);

  mergeStatic(chassis);
  for (const w of PLANT_TRAILER_LAYOUT.wheels) trailer.add(buildWheel(w, M));
  trailer.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return trailer;
}
