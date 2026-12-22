import * as THREE from 'three';
import { buildPickupModel, PICKUP_TOWBALL } from './pickupModel.ts';
import { buildPlantTrailerModel, PLANT_TRAILER, tieDownPoints } from './plantTrailerModel.ts';
import { addWinchHook } from './detail/winches.ts';
import { addCable, PART_MAT } from './trailerParts.ts';

type Xyz = readonly number[];

/** A tie-down ring on the deck: its middle and its side (+1 left). */
export interface TieDown { x: number; y: number; z: number; side: number }

/** A strap's run over one tyre, and the rings it hooks to. */
export interface StrapRun { points: number[][]; front: TieDown; rear: TieDown }

/** A wheel to strap down: its name, its middle across and along the deck, and its radius. */
interface StrapWheel { name: string; x: number; z: number; radius: number }

/** The trailer's bed group and what the model keeps on it: the deck its load stands on and the winch. */
function bedOf(trailer: THREE.Object3D): { deck: THREE.Object3D; winch: THREE.Object3D } {
  const bed = trailer.getObjectByName('bed');
  if (!bed) throw new TypeError('the plant trailer has no bed');
  return { deck: bed.userData.deck, winch: bed.userData.winch };
}

// The vehicle mover's rig (#1345): the pickup (pickupModel.ts) with the tilt-bed trailer (plantTrailerModel.ts) on its tow ball, the breakaway cable and the
// lights' lead between them, and `strapOn`, which stands a vehicle model on the deck with a ratchet strap over each of its tyres and the winch's rope on its front.
// The `transporter` scene parks it on the yard's turning circle; visitors/deliveryHost.ts drives the trailer in behind the traffic's pickup with what you bought on it (#1347). +Z is the way it faces,
// y = 0 the ground, the origin halfway between the trailer's axles.

export const STRAP = { width: 0.045, wrap: 0.95, clear: 0.012 }; // a 45 mm strap; it wraps the tyre `wrap` radians either side of its top, `clear` off the tread

export const strapMat = new THREE.MeshStandardMaterial({ color: 0xe0661a, roughness: 0.85, side: THREE.DoubleSide }); // orange polyester webbing
export const ratchetMat = new THREE.MeshStandardMaterial({ color: 0x8a8f93, roughness: 0.35, metalness: 0.8 });
const hookMat = new THREE.MeshStandardMaterial({ color: 0xb3a13a, roughness: 0.4, metalness: 0.7 }); // the J hooks' yellow passivate

/** Where the trailer's coupling sits on the pickup, in the rig's frame: the pickup's origin. */
export function pickupPlace(): { x: number; y: number; z: number } {
  return { x: 0, y: PLANT_TRAILER.coupling.y - PICKUP_TOWBALL.y, z: PLANT_TRAILER.coupling.z - PICKUP_TOWBALL.z };
}

/**
 * The path a strap takes over one tyre, in the deck's frame: from the ring ahead of it, over the tread from `wrap` in front of the top to `wrap` behind, down to
 * the ring behind. `wheel` is { x, y, z, r } (its centre and radius), `rings` the deck's tie-down points. Returns { points, front, rear } or null if the deck has
 * no ring ahead of or behind the tyre on its side. Pure.
 */
export function strapPath(
  wheel: { x: number; y: number; z: number; r: number },
  rings: TieDown[] = tieDownPoints(),
  { wrap = STRAP.wrap, clear = STRAP.clear, steps = 10 }: { wrap?: number; clear?: number; steps?: number } = {},
): StrapRun | null {
  const side = Math.sign(wheel.x) || 1;
  const mine = rings.filter((r) => r.side === side);
  const ahead = mine.filter((r) => r.z > wheel.z + wheel.r * 0.6).sort((a, b) => a.z - b.z)[0];
  const behind = mine.filter((r) => r.z < wheel.z - wheel.r * 0.6).sort((a, b) => b.z - a.z)[0];
  if (!ahead || !behind) return null;
  const R = wheel.r + clear;
  const points = [[ahead.x, ahead.y, ahead.z]];
  for (let i = 0; i <= steps; i++) {
    const a = wrap - (2 * wrap * i) / steps; // from in front of the top to behind it
    points.push([wheel.x, wheel.y + Math.cos(a) * R, wheel.z + Math.sin(a) * R]);
  }
  points.push([behind.x, behind.y, behind.z]);
  return { points, front: ahead, rear: behind };
}

/** A flat strap along `points`, `width` wide, lying across the way it runs as near to sideways (x) as it can. */
export function ribbonGeometry(points: readonly Xyz[], width = STRAP.width): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(points.length * 6), 3));
  g.setIndex(ribbonIndex(points.length));
  return writeRibbon(g, points, width);
}

/** The triangles of a ribbon of `n` points, two to a span. */
export function ribbonIndex(n: number): number[] {
  const idx: number[] = [];
  for (let i = 1; i < n; i++) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  return idx;
}

/** Lays the ribbon `g` (made by `ribbonGeometry` for as many points) along `points` in place: the mover's straps are refitted to each load, never made again (#1801). */
export function writeRibbon(g: THREE.BufferGeometry, points: readonly Xyz[], width = STRAP.width): THREE.BufferGeometry {
  const P = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const pos = g.attributes.position;
  const X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < P.length; i++) {
    const t = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const u = X.clone().addScaledVector(t, -X.dot(t));
    if (u.lengthSq() < 1e-4) u.set(0, 1, 0).cross(t);
    u.normalize().multiplyScalar(width / 2);
    const a = P[i].clone().add(u);
    const b = P[i].clone().sub(u);
    pos.setXYZ(2 * i, a.x, a.y, a.z);
    pos.setXYZ(2 * i + 1, b.x, b.y, b.z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  if (g.attributes.normal) g.attributes.normal.needsUpdate = true;
  g.computeBoundingSphere();
  return g;
}

// The buckles' and hooks' shapes, made once and shared by every strap: the mover's are refitted to each load rather than made again (#1801).
let parts: Record<'body' | 'handle' | 'spool' | 'shank' | 'bend', THREE.BufferGeometry> | null = null;
const strapParts = () =>
  (parts ??= {
    body: new THREE.BoxGeometry(0.06, 0.03, 0.1),
    handle: new THREE.BoxGeometry(0.05, 0.012, 0.13),
    spool: new THREE.CylinderGeometry(0.014, 0.014, 0.07, 10).rotateZ(Math.PI / 2),
    shank: new THREE.BoxGeometry(0.05, 0.008, 0.07),
    bend: new THREE.TorusGeometry(0.016, 0.005, 6, 10, Math.PI),
  });

/** A ratchet buckle, unplaced: its body along the leg (+z) and its handle folded on it. */
export function ratchetModel(): THREE.Group {
  const P = strapParts();
  const g = new THREE.Group();
  g.name = 'ratchet';
  g.add(new THREE.Mesh(P.body, ratchetMat));
  const handle = new THREE.Mesh(P.handle, ratchetMat);
  handle.position.set(0, 0.022, 0.02);
  g.add(handle);
  const spool = new THREE.Mesh(P.spool, ratchetMat);
  spool.position.set(0, 0, -0.035);
  g.add(spool);
  return g;
}

/** A J hook, unplaced: its mouth at the origin and its shank along +z. */
export function hookModel(): THREE.Group {
  const P = strapParts();
  const g = new THREE.Group();
  g.name = 'strapHook';
  const shank = new THREE.Mesh(P.shank, hookMat);
  shank.position.z = 0.04;
  g.add(shank);
  const bend = new THREE.Mesh(P.bend, hookMat);
  bend.rotation.y = Math.PI / 2;
  g.add(bend);
  return g;
}

/** Stands `g` (in `parent`) at `at` facing `toward`, both in `parent`'s frame. */
export function placeFacing(parent: THREE.Object3D, g: THREE.Object3D, at: Xyz, toward: Xyz): void {
  g.position.set(at[0], at[1], at[2]);
  if (g.parent !== parent) parent.add(g);
  parent.updateMatrixWorld(true);
  g.lookAt(parent.localToWorld(new THREE.Vector3(toward[0], toward[1], toward[2]))); // lookAt wants the point in the world's frame
}

/** Where a strap's ratchet sits on its leg from `a` (the ring) to `b`: a third of the way up. */
export const ratchetAt = (a: Xyz, b: Xyz): number[] => new THREE.Vector3(a[0], a[1], a[2]).lerp(new THREE.Vector3(b[0], b[1], b[2]), 0.35).toArray();

/** The ratchet buckle on a strap's leg, a third of the way from `a` (the ring) to `b`. */
function ratchet(parent: THREE.Object3D, a: Xyz, b: Xyz): THREE.Group {
  const g = ratchetModel();
  placeFacing(parent, g, ratchetAt(a, b), b);
  return g;
}

/** A J hook on a ring at `p`, its mouth over the ring and its shank up the strap toward `toward`. */
function hook(parent: THREE.Object3D, p: Xyz, toward: Xyz): void {
  placeFacing(parent, hookModel(), p, toward);
}

/**
 * Ratchet straps over `wheels` ([{ name, x, z, radius }], each tyre's middle across and along the deck, standing on it), to the rings ahead of and behind each, in a
 * group named 'straps' on the bed's deck, so they tip with it and come off together. Returns { group, straps: [{ wheel, points, front, rear }] }.
 */
export function strapWheels(trailer: THREE.Object3D, wheels: readonly StrapWheel[]): { group: THREE.Group; straps: (StrapRun & { wheel: string })[] } {
  const { deck } = bedOf(trailer);
  const P = PLANT_TRAILER;
  const group = new THREE.Group();
  group.name = 'straps';
  deck.add(group);
  const straps: (StrapRun & { wheel: string })[] = [];
  for (const w of wheels) {
    const wheel = { x: w.x, y: P.deckY + w.radius, z: w.z, r: w.radius };
    const path = strapPath(wheel, tieDownPoints());
    if (!path) continue;
    const strap = new THREE.Mesh(ribbonGeometry(path.points), strapMat);
    strap.name = 'strap';
    strap.castShadow = true;
    group.add(strap);
    ratchet(group, path.points[0], path.points[1]);
    hook(group, path.points[0], path.points[1]);
    hook(group, path.points[path.points.length - 1], path.points[path.points.length - 2]);
    straps.push({ wheel: w.name, ...path });
  }
  return { group, straps };
}

/** The winch's rope from under its drum to a vehicle's front `front` m along the deck, `height` m above it, in `parent` (the deck, or a strap group on it). Returns its hook. */
export function winchRope(trailer: THREE.Object3D, front: number, height: number, parent: THREE.Object3D = bedOf(trailer).deck): THREE.Mesh {
  const { winch } = bedOf(trailer);
  const from = [0, winch.position.y - 0.02, winch.position.z - 0.08];
  const to = [0, PLANT_TRAILER.deckY + height, front + 0.02];
  return addWinchHook(parent, from, to, { steel: ratchetMat }, 'winchHook').hook;
}

/**
 * Stands `vehicle` (a model whose tyres are at y = `offset` in its own frame, as trafficView.ts's bodies are) on the trailer's deck facing forward with its
 * middle at `z` along the deck, puts a ratchet strap over each of its `layout.wheels` to the rings ahead and behind it, and runs the winch's rope to its front.
 * Everything goes in the bed's deck group, so it tips with the bed. Returns { straps: [{ wheel, points, front, rear }], hook }.
 */
export function strapOn(
  trailer: THREE.Object3D,
  vehicle: THREE.Object3D,
  layout: { wheels: readonly StrapWheel[] },
  offset: number,
  { z = -0.25 }: { z?: number } = {},
): { straps: (StrapRun & { wheel: string })[]; hook: THREE.Mesh; front: number } {
  const { deck } = bedOf(trailer);
  const P = PLANT_TRAILER;
  vehicle.position.set(0, P.deckY - offset, z);
  vehicle.rotation.set(0, 0, 0);
  deck.add(vehicle);
  const { straps } = strapWheels(trailer, layout.wheels.map((w) => ({ name: w.name, x: w.x, z: z + w.z, radius: w.radius })));
  // The winch's rope from under its drum to the vehicle's front, at its bumper's height.
  deck.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(deck.matrixWorld).invert();
  const box = new THREE.Box3();
  vehicle.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && !o.material.transparent) box.union(new THREE.Box3().setFromObject(o, true).applyMatrix4(inv));
  });
  const winchHook = winchRope(trailer, box.max.z, Math.min(0.42, (box.max.y - P.deckY) * 0.4), deck);
  return { straps, hook: winchHook, front: box.max.z };
}

/** The pickup with the trailer on its ball, as one group named 'transporter': `pickup` and `trailer` in its userData. */
export function buildTransporter({ bodyColor, reg }: { bodyColor?: THREE.ColorRepresentation; reg?: string } = {}): THREE.Group {
  const rig = new THREE.Group();
  rig.name = 'transporter';
  const trailer = buildPlantTrailerModel({ reg });
  const pickup = buildPickupModel({ bodyColor, reg });
  const at = pickupPlace();
  pickup.position.set(at.x, at.y, at.z);
  rig.add(trailer, pickup);
  // The breakaway cable from the coupling to the towbar, and the lights' lead looped from the coupling to the socket.
  const C = PLANT_TRAILER.coupling;
  const bar = [0, 0.36 + at.y, at.z - 2.92];
  const socket = [0.14, 0.38 + at.y, at.z - 3.0];
  addCable(rig, [[0.06, C.y + 0.04, C.z - 0.18], bar], 0.004, 0.08, PART_MAT.chain);
  addCable(rig, [[-0.04, C.y + 0.07, C.z - 0.3], [0.1, C.y + 0.02, C.z - 0.05], socket], 0.007, 0.12, PART_MAT.cable);
  rig.userData.pickup = pickup;
  rig.userData.trailer = trailer;
  return rig;
}
