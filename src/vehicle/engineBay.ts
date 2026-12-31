import * as THREE from 'three';
import { loftGeometry, mergeStatic } from './quadGeometry.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import type { HoseOpts } from '../world/kits/cables.ts';
import { partMark, markBattery } from './partMarks.ts';
import { boltsMesh, boltRow, boltCircle } from '../world/kits/fixings.ts';
import { buildBonnetCatch } from './detail/fittings.ts';
import { rounded, merge, mesh, keepGroup } from './detail/parts.ts';
import { paintSurface } from './detail/paintSurface.ts';

type Xyz = readonly number[];
type Std = THREE.MeshStandardMaterial;
/** Which way a cylinder lies: up (null), across ('x') or along ('z'). */
type Lie = 'x' | 'z' | null;

// The Tor's and the Crag's bonnet on its hinges at the scuttle, its stay, and the engine bay under it (#920). The bonnet is a group
// turning about the hinges' line (poseBonnet lifts it from bonnet.js's `lift`); the bay is a group of its own, drawn only while the
// bonnet is off it. Built from the detail kit (hoses, cables, fixings, the catch) in the body's frame, +z forward and +x on the left.
//
// The Tor's bay is a Series petrol four's: the block and head in the middle with a painted rocker cover, the distributor on the left
// with its leads to the plugs and the coil on the wing, the carburettor on the right fed from the air cleaner's drum, the radiator at
// the front with its cap. The Crag's is a 200 diesel's: a black rocker cover, the four injectors along the left with their pipes to the
// pump, the intercooler on the left, the long air cleaner on the right and the expansion tank by the radiator. Both have the dipstick's
// loop, the oil filler cap, the battery in its tray on the left behind the headlamp, hoses and a loom along each inner wing. The rust and
// the oil are in the textures (detail/paintSurface.ts 'engine' and 'steel'), not in a brown material.

// Metalness under 0.3 on the big parts, so the wear layer grimes the bay rather than rusting it through (effects/wearLayer.ts wearKind): the
// little rust there is comes in the textures.
const std = (color: THREE.ColorRepresentation, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
/** The bays' shared materials, by name. */
export type BayMats = ReturnType<typeof makeBayMats>;
let bay: BayMats | null = null;
/** The bays' shared materials (engine paint, alloy, steel, rubber, the yellowed plastic of a tank...), for another bay built from them (yakBay.js). */
export function bayMats(): BayMats {
  bay ??= makeBayMats();
  return bay;
}

function makeBayMats() {
  return {
    block: std(0x2c332c, 0.75, 0.2, { map: paintSurface('engine') }), // engine paint gone dull with heat, oil running down it (the texture)
    tdiBlock: std(0x23272a, 0.7, 0.2, { map: paintSurface('engine') }),
    rocker: std(0x8a9089, 0.45, 0.25, { map: paintSurface('engine') }), // the Series' rocker cover: silver-grey paint, weeping oil at its gasket
    rockerTdi: std(0x141516, 0.5, 0.2, { map: paintSurface('engine') }), // the 200's: black
    alloy: std(0xa9aca8, 0.38, 0.28, { map: paintSurface('steel') }),
    tank: std(0x3a3c3a, 0.6, 0.3, { map: paintSurface('steel') }), // the radiator's tanks and the battery tray: painted steel, scratched and flecked with rust
    steel: std(0x585b5c, 0.5, 0.4),
    rubber: std(0x121212, 0.9),
    plastic: std(0x1b1c1d, 0.7),
    cream: std(0xd9d2b8, 0.5, 0, { transparent: true, opacity: 0.88 }), // the expansion tank: old translucent plastic gone yellow
    core: std(0x1a1b1a, 0.8, 0.2), // the radiator's core
    fin: std(0x3a3d3b, 0.7, 0.25),
    battery: std(0x161718, 0.6),
    red: std(0x8c1a14, 0.5),
    lead: std(0x1d1a17, 0.6), // the HT leads
    boot: std(0x4a1a14, 0.8), // the plug caps: a dark red rubber, gone dull
    bakelite: std(0x2a1710, 0.4), // the distributor's cap
    yellow: std(0xc89a1c, 0.45), // the 200's dipstick loop
  };
}

/** Box-projected UVs (the kit's rounded boxes have none), a quarter-metre to the texture's tile, so a textured part takes its rust and oil from the texture. */
export function boxUv<G extends THREE.BufferGeometry>(geo: G): G {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * 4;
    uv[i * 2 + 1] = v * 4;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** The bay's materials: a model lists them in its `cleanMaterials`, so the road's mud never reaches under the bonnet (effects/mudCoat.ts). */
export function bayMaterials(): THREE.Material[] {
  return [...Object.values(bayMats()), ...Object.values(carMats()), ...bayPaints.values()];
}

/**
 * Each vehicle's bay: the wings' faces (where the front starts), the inner wings, the bulkhead's face, the grille's back, the bonnet's hinge
 * line and how far it lifts. A car's (#921) gives only where its nose is, where its hinge is (a hand's width ahead of the screen, so the
 * scuttle with its vents and the wipers' spindles stays put) and how far it lifts: the rest comes from its body's own numbers (buildCarBay).
 */
/** A quad's or the Yak's bay (`bulkhead` and `front` on one with its engine under the bonnet, the Tor's and the Crag's). */
interface QuadBay {
  car?: undefined;
  face: number;
  inner: number;
  wall?: number; // the inner wing's face, where it is further out than `inner`: the bonnet stay's clip reaches it
  wingTop: number;
  bulkhead?: number;
  front?: number;
  hinge: { y: number; z: number };
  open: number;
  stayTop?: number; // how far under the hinge's height the stay hooks into the shut bonnet, where it isn't the usual 0.12
  engine: string;
}
/** A car's bay: where its nose and its hinge are, how far its bonnet lifts, and which engine. */
interface CarBay { car: true; face: number; hingeZ: number; open: number; engine: 'finch' | 'griffin' | 'vauclair' }
export type Bay = QuadBay | CarBay;

export const BAY: { tor: QuadBay; crag: QuadBay; finch: CarBay; griffin: CarBay; vauclair: CarBay; yak: QuadBay } = {
  tor: { face: 1.535, inner: 0.36, wall: 0.398, wingTop: 1.105, bulkhead: 0.42, front: 1.4, hinge: { y: 1.2, z: 0.44 }, open: 1.12, stayTop: 0.05, engine: 'petrol' },
  crag: { face: 1.72, inner: 0.4, wall: 0.412, wingTop: 1.06, bulkhead: 0.63, front: 1.67, hinge: { y: 1.19, z: 0.62 }, open: 1.22, engine: 'tdi' },
  finch: { car: true, face: 1.735, hingeZ: 0.86, open: 1.05, engine: 'finch' },
  griffin: { car: true, face: 1.88, hingeZ: 1.05, open: 1.05, engine: 'griffin' },
  vauclair: { car: true, face: 1.95, hingeZ: 1.03, open: 1.05, engine: 'vauclair' },
  yak: { face: 1.41, inner: 0.4, wingTop: 1.0, hinge: { y: 1.17, z: 0.765 }, open: 1.0, engine: 'yak' }, // (#924) over the cooling: its engine is under the bed (yakBay.js)
};

/** Which of BAY a vehicle's spec has: a car's own, the Crag's or the Tor's. */
export function bayKind(spec: { car?: unknown; utv?: unknown; crag?: unknown } | null | undefined): string {
  return typeof spec?.car === 'string' && BAYS[spec.car] ? spec.car : spec?.utv ? 'yak' : spec?.crag ? 'crag' : 'tor';
}

const BAYS: Record<string, Bay | undefined> = BAY;
/** A quad's bay (one with a hinge line), or a TypeError where JS would have met an undefined one. */
function quadBay(kind: string): QuadBay {
  const b = BAYS[kind];
  if (!b || b.car) throw new TypeError(`no quad's bay '${kind}'`);
  return b;
}
/** A car's bay. */
function carBay(kind: string): CarBay {
  const b = BAYS[kind];
  if (!b?.car) throw new TypeError(`no car's bay '${kind}'`);
  return b;
}

/**
 * The bonnet as a group pivoting on its hinges: `stations`/`exponent` the loft it is made of (in the body's frame), `paint` its colour,
 * `extras(group)` adds what rides on it (the Tor's spare wheel) in the body's frame. The group's own origin is the hinge line, so a turn
 * about x lifts it. `frame: false` leaves its underside the bare skin (the Yak's, whose deep moulded hood has no frame under it), `catchX`
 * sets where the two catches are across its front edge and `bay` names the group poseBonnet shows while it is up. Returns the group (named 'bonnet').
 */
export function buildBonnet(
  root: THREE.Object3D,
  kind: string,
  { stations, exponent = 3, paint, extras = null, frame = true, catchX = 0.24, bay = 'engineBay', skin = null, under: underAt = null }: {
    stations: { z: number; w: number; y0: number; y1: number }[];
    exponent?: number;
    paint: Std;
    skin?: ((inner: THREE.Group) => THREE.Mesh) | null;
    under?: ((z: number) => number) | null;
    extras?: ((inner: THREE.Group) => void) | null;
    frame?: boolean;
    catchX?: number;
    bay?: string;
  },
): THREE.Group {
  const b = quadBay(kind);
  const m = bayMats();
  const g = keepGroup('bonnet');
  g.position.set(0, b.hinge.y, b.hinge.z);
  g.userData.openAngle = b.open;
  g.userData.bay = bay;
  g.userData.mudRest = [0, b.hinge.y, b.hinge.z]; // the dirt on it lifts with it (effects/mudCoat.ts)
  root.add(g);
  const inner = new THREE.Group(); // in the body's frame, so the pieces are placed as they always were
  inner.position.set(0, -b.hinge.y, -b.hinge.z);
  g.add(inner);
  if (skin) skin(inner).name = 'bonnetSkin';
  else mesh(loftGeometry(stations, { exponent }), paint, inner, 'bonnetSkin');
  // The underside is the skin's own: bare painted metal, no lining. Its stiffening frame round the edge and the cross braces are a shade
  // darker (no sun on them), each a few millimetres into the skin.
  const under = std(new THREE.Color(paint.color).multiplyScalar(0.78).getHex(), 0.6, 0.2, { side: THREE.DoubleSide, map: paintSurface('paint') });
  const z0 = stations[0].z + 0.06;
  const z1 = stations[stations.length - 1].z - 0.05;
  const low = Math.min(...stations.map((s) => s.y0)) + 0.004;
  const y = (z: number) => underAt?.(z) ?? low; // where the frame meets the skin
  const hw = Math.min(...stations.map((s) => s.w)) / 2 - 0.09;
  if (frame) {
    const ribs: THREE.BufferGeometry[] = []; // plain boxes: they are seen only with it up, and every passing Tor carries them
    const slope = Math.atan2(y(z0) - y(z1), z1 - z0);
    for (const s of [-1, 1]) ribs.push(new THREE.BoxGeometry(0.04, 0.025, (z1 - z0) / Math.cos(slope)).rotateX(slope).translate(s * hw, (y(z0) + y(z1)) / 2 - 0.012, (z0 + z1) / 2)); // the side rails
    for (const z of [z0, (z0 + z1) / 2, z1]) ribs.push(new THREE.BoxGeometry(hw * 2 + 0.04, 0.025, 0.04).translate(0, y(z) - 0.012, z)); // the cross members
    mesh(merge(ribs), under, inner, 'bonnetFrame');
  }
  // Two catches on the front edge, the over-centre kind, their keepers on the grille panel below (fixed to the body, not the bonnet).
  const front = stations[stations.length - 1];
  for (const s of [-1, 1]) {
    const c = buildBonnetCatch({ mats: { steel: m.steel } });
    c.position.set(s * catchX, (front.y0 + front.y1) / 2 + 0.01, front.z + 0.002);
    inner.add(c);
    mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), m.steel, root).position.set(s * catchX, front.y0 - 0.012, front.z - 0.02); // the keeper, on the panel's top
  }
  if (frame) mesh(merge(boltRow([-0.3, y(z0) - 0.024, z0], [0.3, y(z0) - 0.024, z0], 2).map(([bx, by, bz]) => new THREE.CylinderGeometry(0.008, 0.008, 0.01, 6).translate(bx, by, bz))), m.steel, inner); // the hinges' bolts through the frame
  extras?.(inner);
  mergeStatic(g);
  addStay(root, kind);
  return g;
}

/** The thin steel stay: pinned on a clip at the top of the left inner wing, lying along it when the bonnet is shut, up into the bonnet's underside when it's open. */
function addStay(root: THREE.Object3D, kind: string) {
  const b = quadBay(kind);
  const m = bayMats();
  const clip = new THREE.Vector3(b.inner - 0.03, b.wingTop - 0.03, b.hinge.z + 0.18);
  stayRod(root, clip, stayTop(kind), b.hinge, b.open, [0, 0, 1]);
  const wide = b.wall ? b.wall + 0.005 - clip.x : 0.03; // out to the inner wing and just into it
  mesh(rounded(wide, 0.04, 0.05, 0.005), m.steel, root).position.set(clip.x - 0.003 + wide / 2, clip.y - 0.01, clip.z); // the clip on the wing
}

/**
 * The stay itself, pinned at `clip` (the body's frame), reaching `top` (where it goes into the bonnet's underside, in the bonnet's own frame)
 * with the bonnet `open` on its `hinge`, and lying along `rest` while the bonnet is shut.
 */
function stayRod(root: THREE.Object3D, clip: THREE.Vector3, top: Xyz, hinge: { y: number; z: number }, open: number, rest: Xyz) {
  const m = bayMats();
  const up = new THREE.Vector3(top[0], top[1], top[2]).applyAxisAngle(new THREE.Vector3(1, 0, 0), -open).add(new THREE.Vector3(0, hinge.y, hinge.z));
  const len = up.distanceTo(clip);
  const stay = keepGroup('bonnetStay');
  stay.visible = false; // folded away under the bonnet until it lifts (poseBonnet), so a parked or passing one costs nothing for it
  stay.position.copy(clip);
  stay.userData.mudRest = clip.toArray(); // its dirt swings up with it
  stay.userData.len = len;
  stay.userData.top = top;
  stay.userData.rest = rest;
  stay.userData.clip = clip.toArray();
  mesh(new THREE.CylinderGeometry(0.005, 0.005, len, 6).rotateX(Math.PI / 2).translate(0, 0, len / 2), m.steel, stay, 'stayRod');
  mesh(new THREE.TorusGeometry(0.012, 0.004, 5, 10).rotateY(Math.PI / 2), m.steel, stay, 'stayEye');
  mesh(new THREE.TorusGeometry(0.01, 0.003, 5, 10, Math.PI).rotateY(Math.PI / 2).translate(0, 0.01, len), m.steel, stay, 'stayHook');
  root.add(stay);
  return stay;
}

function stayTop(kind: string) {
  const b = quadBay(kind);
  return [b.inner - 0.06, -(b.stayTop ?? 0.12), 0.5];
}

/** Lifts the bonnet, 0 (shut) to 1 (up on its stay), swings the stay up into it, and shows the bay only while it is off. */
export function poseBonnet(model: THREE.Object3D, lift: number): void {
  const g = model.getObjectByName('bonnet');
  if (!g?.userData.openAngle) return;
  const angle = g.userData.openAngle * lift;
  g.rotation.x = -angle;
  const bay = model.getObjectByName(g.userData.bay ?? 'engineBay');
  if (bay) bay.visible = lift > 0.001;
  const stay = model.getObjectByName('bonnetStay');
  if (!stay) return;
  stay.visible = lift > 0.001;
  // It lies along the wing (on a car, along the slam panel) until the bonnet is most of the way up, then is swung up and hooked into it.
  const t = THREE.MathUtils.smoothstep(lift, 0.6, 1);
  const top = new THREE.Vector3(...stay.userData.top).applyAxisAngle(new THREE.Vector3(1, 0, 0), -angle).add(g.position);
  const toTop = top.sub(stay.position).normalize();
  const along = new THREE.Vector3(0, 0, 1);
  const rest = new THREE.Vector3(...(stay.userData.rest ?? [0, 0, 1]));
  stay.quaternion.setFromUnitVectors(along, rest.lerp(toTop, t).normalize());
}

/** The engine bay for `kind` ('tor' or 'crag'), into `root`, as one group (named 'engineBay') hidden while the bonnet is shut. */
/**
 * A car's spark plug under its cap (#1458), for the plug job by hand (workshop/handJob.ts carSpec): an empty `plugSeat<n>` on the head's
 * face, +y out along the plug, and the rubber cap over the plug's top named `plugCap<n>`, with the last few centimetres of its lead. The
 * cap's origin is where that lead joins the rest (returned, for the lead from the distributor or coil to end at), so pulling it off swings
 * it about there and the lead stays joined. `at` is the plug's centre on the head's face and `axis` the way it points out.
 */
export function plugAndCap(
  g: THREE.Object3D, n: number, at: Xyz, axis: Xyz, mats: { boot: THREE.Material; lead: THREE.Material }, side: Xyz = [0, 1, 0],
): number[] {
  const along = new THREE.Vector3(axis[0], axis[1], axis[2]).normalize();
  const perp = new THREE.Vector3(side[0], side[1], side[2]).normalize(); // the way the lead leaves the cap, clear of the plug spanner's tube
  const face = new THREE.Vector3(at[0], at[1], at[2]);
  const seat = new THREE.Object3D();
  seat.name = `plugSeat${n}`;
  seat.position.copy(face);
  seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  g.add(seat);
  const joint = face.clone().addScaledVector(along, 0.07).addScaledVector(perp, 0.025);
  const boot = new THREE.CylinderGeometry(0.0085, 0.011, 0.061, 12).translate(0, 0.0295, 0); // over the plug, from a millimetre into the head to 60 mm out
  boot.applyQuaternion(seat.quaternion).translate(face.x - joint.x, face.y - joint.y, face.z - joint.z);
  const cap = mesh(boot, mats.boot, g, `plugCap${n}`);
  cap.position.copy(joint);
  const top = face.clone().addScaledVector(along, 0.06).sub(joint);
  const bend = face.clone().addScaledVector(along, 0.072).addScaledVector(perp, 0.008).sub(joint);
  mesh(cableGeometry([[top.x, top.y, top.z], [bend.x, bend.y, bend.z], [0, 0, 0]], 0.0045, { sag: 0 }), mats.lead, cap); // the lead's end, out of the cap's top
  // Pulled off, it swings about the joint up off the plug, away from the head: the pose the job by hand puts it in (handJobHost.js).
  cap.userData.offQuaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(along, perp).normalize(), -0.9);
  return joint.toArray();
}

export function buildEngineBay(root: THREE.Object3D, kind: string): THREE.Group {
  const b = quadBay(kind);
  if (b.bulkhead === undefined || b.front === undefined) throw new TypeError(`buildEngineBay: '${kind}' has no engine under its bonnet`);
  const bulkhead = b.bulkhead;
  const front = b.front;
  const m = bayMats();
  const tdi = b.engine === 'tdi';
  const g = keepGroup('engineBay');
  g.visible = false;
  root.add(g);
  const box = (w: number, h: number, d: number, r: number, mat: Std, x: number, y: number, z: number) =>
    mesh(mat.map ? boxUv(rounded(w, h, d, r)) : rounded(w, h, d, r), mat, g).position.set(x, y, z);
  const cyl = (r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rot: Lie = null, seg = 14) => {
    const geo = new THREE.CylinderGeometry(r, r, h, seg);
    if (rot === 'x') geo.rotateZ(Math.PI / 2);
    if (rot === 'z') geo.rotateX(Math.PI / 2);
    return mesh(geo.translate(x, y, z), mat, g);
  };
  const hose = (pts: Xyz[], r: number, opts: HoseOpts = {}) => {
    const { hose: h, clamps } = hoseGeometry(pts, r, opts);
    mesh(h, m.rubber, g);
    if (clamps) mesh(clamps, m.steel, g);
  };

  // The engine: block, head and rocker cover down the middle, the sump under, the timing cover and the fan at the front.
  const z0 = bulkhead + 0.1;
  const len = tdi ? 0.62 : 0.58;
  const zc = z0 + len / 2;
  const top = b.wingTop - (tdi ? 0.08 : 0.09); // the rocker cover's top, under the bonnet's underside
  const yRock = top - 0.04;
  const yHead = yRock - 0.075;
  const yBlock = yHead - 0.16;
  box(0.3, 0.26, len, 0.02, tdi ? m.tdiBlock : m.block, 0, yBlock, zc); // the block
  for (let i = 0; i < 4; i++) box(0.32, 0.03, 0.04, 0.008, tdi ? m.tdiBlock : m.block, 0, yBlock - 0.02, z0 + 0.08 + i * (len - 0.16) / 3); // its webs, where the mains are
  box(0.26, 0.12, len - 0.04, 0.015, m.steel, 0, yBlock - 0.18, zc); // the sump
  box(0.27, 0.08, len - 0.02, 0.012, tdi ? m.tdiBlock : m.block, 0, yHead, zc); // the head
  box(0.22, 0.06, len - 0.1, 0.025, tdi ? m.rockerTdi : m.rocker, 0, yRock, zc - 0.01); // the rocker cover
  g.add(boltsMesh(boltRow([0.09, yRock + 0.03, zc - len / 2 + 0.1], [0.09, yRock + 0.03, zc + len / 2 - 0.12], 3).concat(boltRow([-0.09, yRock + 0.03, zc - len / 2 + 0.1], [-0.09, yRock + 0.03, zc + len / 2 - 0.12], 3)), [0, 1, 0], m.steel, { size: 0.008, name: '' })); // the rocker cover's bolts
  cyl(0.03, 0.03, m.plastic, 0, yRock + 0.04, zc + len / 2 - 0.12).name = 'oilFiller'; // the oil filler cap, on the rocker cover (named for topping up by hand, #1461)
  // Setting the valves by hand (#1464): the rocker cover, the adjusters under it and the crank nut on the pulley under the fan.
  partMark(g, 'rockerCover', 0.06, yRock + 0.03, zc - 0.1);
  partMark(g, 'valveAdjusters', -0.06, yRock + 0.03, zc + 0.05);
  partMark(g, 'crankNut', 0, yBlock - 0.08, z0 + len + 0.06);
  // The engine out and in by hand (#1465): the sump the jack goes under, the engine mounts' bolts on the block's side.
  partMark(g, 'sump', 0, yBlock - 0.14, zc);
  partMark(g, 'engineMounts', 0.16, yBlock - 0.05, zc);
  box(0.24, 0.22, 0.05, 0.02, tdi ? m.tdiBlock : m.block, 0, yBlock + 0.02, z0 + len + 0.02); // the timing cover
  const fanZ = z0 + len + 0.1;
  cyl(0.035, 0.06, m.steel, 0, yBlock + 0.03, fanZ, 'z'); // the fan's hub
  const blades = [];
  for (let i = 0; i < 4; i++) blades.push(new THREE.BoxGeometry(0.05, 0.15, 0.008).translate(0, 0.09, 0).rotateZ((i * Math.PI) / 2 + 0.4).translate(0, yBlock + 0.03, fanZ + 0.02));
  mesh(merge(blades), m.plastic, g); // and blades
  // The dipstick's loop handle, on the right of the block, out of its tube.
  const dipX = tdi ? -0.18 : -0.1475; // the Tor's stands up between its head and the air cleaner's drum
  const dip = [tdi ? -0.17 : dipX, yBlock + 0.08, zc + 0.12];
  mesh(cableGeometry([dip, [dipX, top - 0.02, zc + 0.14]], 0.007, { sag: 0 }), m.steel, g);
  mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 14).rotateY(Math.PI / 2).translate(dipX, top + 0.002, zc + 0.14), tdi ? m.yellow : m.steel, g, 'dipstickLoop');

  // The radiator at the front: its core with fins, the top tank and its cap, the cowl round the fan.
  const rz = front - 0.1;
  const rw = 0.46;
  const rTop = b.wingTop - 0.05; // its top tank level with the wings' tops, the cap where you can get a hand to it
  const rBot = rTop - 0.4;
  box(rw, rTop - rBot, 0.06, 0.008, m.core, 0, (rTop + rBot) / 2, rz);
  const fins = [];
  for (let i = 0; i < 14; i++) fins.push(new THREE.BoxGeometry(0.006, rTop - rBot - 0.06, 0.072).translate(-rw / 2 + 0.03 + i * (rw - 0.06) / 13, (rTop + rBot) / 2, rz));
  mesh(merge(fins), m.fin, g);
  box(rw + 0.02, 0.05, 0.08, 0.01, m.tank, 0, rTop + 0.02, rz); // the top tank
  cyl(0.025, 0.02, m.alloy, 0.12, rTop + 0.055, rz, null, 16).name = 'radiatorCap'; // the radiator's cap
  cyl(0.03, 0.005, m.alloy, 0.12, rTop + 0.066, rz, null, 16);
  box(rw + 0.02, 0.05, 0.08, 0.01, m.tank, 0, rBot - 0.02, rz); // the bottom tank
  box(rw - 0.06, rTop - rBot - 0.04, 0.012, 0.004, m.plastic, 0, (rTop + rBot) / 2, rz - 0.05); // the cowl's back plate
  // The hoses: the top hose from the thermostat at the head's front to the top tank, the bottom one from the water pump, and the heater's back to the bulkhead.
  hose([[0, yHead + 0.02, z0 + len - 0.02], [0.04, yHead + 0.04, (z0 + len + rz) / 2], [-0.08, rTop + 0.01, rz - 0.05]], 0.022, { ribbed: tdi });
  // Named for the coolant job by hand (#1461): the thermostat's housing where the top hose leaves the head, and its clip at the radiator.
  partMark(g, 'thermostatHousing', 0, yHead + 0.02, z0 + len - 0.02);
  partMark(g, 'hoseClip', -0.08, rTop + 0.01, rz - 0.05);
  hose([[0.06, yBlock - 0.05, z0 + len + 0.04], [0.14, rBot - 0.02, (z0 + len + rz) / 2], [0.16, rBot - 0.02, rz - 0.05]], 0.022);
  hose([[0.15, yHead - 0.02, z0 + 0.12], [0.25, yHead - 0.04, z0 + 0.02], [0.24, yHead - 0.08, bulkhead + 0.005]], 0.012);
  hose([[0.15, yBlock + 0.05, z0 + 0.2], [0.28, yBlock + 0.02, z0 + 0.05], [0.28, yBlock - 0.02, bulkhead + 0.005]], 0.012);

  // The battery in its tray on the left, behind the headlamp: the tray on the inner wing, rusty, the battery, its clamp and terminals.
  const bx = b.inner - 0.11;
  const bz = rz - 0.2;
  const by = b.wingTop - 0.34;
  box(0.2, 0.03, 0.27, 0.006, m.tank, bx, by - 0.01, bz);
  box(0.18, 0.18, 0.24, 0.01, m.battery, bx, by + 0.095, bz);
  box(0.03, 0.012, 0.26, 0.004, m.steel, bx, by + 0.19, bz); // the clamp bar across its top
  cyl(0.011, 0.025, m.red, bx - 0.05, by + 0.2, bz + 0.08, null, 10); // the terminals: positive with its red cover
  cyl(0.01, 0.022, m.steel, bx - 0.05, by + 0.2, bz - 0.08, null, 10);
  markBattery(g, { battery: [bx, by + 0.095, bz], red: [bx - 0.05, by + 0.2, bz + 0.08], black: [bx - 0.05, by + 0.2, bz - 0.08], holdDown: [bx, by + 0.195, bz] }); // by hand (#1468)
  mesh(cableGeometry([[bx - 0.05, by + 0.21, bz + 0.08], [bx - 0.12, by + 0.16, bz + 0.02], [0.13, yBlock - 0.02, z0 + len - 0.1]], 0.009), m.red, g); // to the starter
  mesh(cableGeometry([[bx - 0.05, by + 0.21, bz - 0.08], [bx - 0.04, by + 0.05, bz - 0.15], [bx + 0.06, by - 0.1, bz - 0.2]], 0.009), m.plastic, g); // the earth strap to the chassis

  // The wiring loom along each inner wing, clipped at four points, and the clips.
  for (const s of [-1, 1]) {
    const x = s * (b.inner - 0.025);
    const y = b.wingTop - 0.08;
    const pts = [[x, y, bulkhead + 0.01], [x, y - 0.01, bulkhead + 0.3], [x, y, bulkhead + 0.6], [x, y - 0.03, rz - 0.08], [s * 0.2, rTop - 0.05, rz - 0.06]];
    mesh(cableGeometry(pts, 0.008, { sag: 0.02 }), m.plastic, g);
    for (const p of pts.slice(1, 4)) box(0.012, 0.02, 0.02, 0.003, m.steel, x + s * 0.008, p[1], p[2]);
  }

  if (tdi) tdiParts();
  else petrolParts();

  // The Series four: the distributor on the left with its cap and four leads to the plugs along the head, the coil on the wing, the
  // carburettor on the right and the air cleaner's drum on the right inner wing, its hose to the carb.
  function petrolParts() {
    // What the hoses push on to: the thermostat's housing on the head, the top tank's stub and the heater's on the head's side.
    cyl(0.027, 0.05, m.alloy, 0, yHead + 0.02, z0 + len - 0.024, 'z', 14);
    cyl(0.0205, 0.05, m.tank, -0.08, rTop + 0.01, rz - 0.055, 'z', 14);
    cyl(0.0105, 0.05, m.steel, 0.14, yHead - 0.02, z0 + 0.12, 'x', 10);
    for (const s of [-1, 1]) cyl(0.014, 0.016, m.bakelite, s * (b.inner - 0.025), b.wingTop - 0.08, bulkhead + 0.007, 'z', 12); // the grommets the looms go through the bulkhead by
    const dx = 0.19;
    const dz = zc + 0.05;
    cyl(0.028, 0.12, m.block, dx, yBlock + 0.02, dz, null, 12); // the distributor's body
    cyl(0.04, 0.04, m.bakelite, dx, yBlock + 0.1, dz, null, 14); // its cap
    cyl(0.012, 0.03, m.bakelite, dx, yBlock + 0.13, dz, null, 8); // the king lead's tower
    for (let i = 0; i < 4; i++) {
      const pz = z0 + 0.08 + i * (len - 0.16) / 3;
      const end = plugAndCap(g, i + 1, [0.135, yHead + 0.02, pz], [1, 0, 0], { boot: m.boot, lead: m.lead }); // the plug, in the head's side, under its cap
      const a = (i / 4) * Math.PI * 2;
      mesh(cableGeometry([[dx + Math.cos(a) * 0.028, yBlock + 0.115, dz + Math.sin(a) * 0.028], [0.22, yHead + 0.06, (pz + dz) / 2], end], 0.005, { sag: 0.03 }), m.lead, g);
    }
    cyl(0.03, 0.12, m.steel, b.inner - 0.06, b.wingTop - 0.15, bulkhead + 0.12, null, 12); // the coil, bracketed to the wing
    mesh(new THREE.BoxGeometry(0.045, 0.026, 0.036).translate(b.inner - 0.02, b.wingTop - 0.15, bulkhead + 0.12), m.steel, g); // its bracket
    cyl(0.012, 0.034, m.bakelite, b.inner - 0.06, b.wingTop - 0.075, bulkhead + 0.12, null, 10); // its tower, the lead out of the top
    mesh(cableGeometry([[b.inner - 0.06, b.wingTop - 0.06, bulkhead + 0.12], [0.25, yHead + 0.08, (bulkhead + 0.12 + dz) / 2], [dx, yBlock + 0.145, dz]], 0.005, { sag: 0.04 }), m.lead, g); // the king lead
    box(0.08, 0.1, 0.09, 0.01, m.alloy, -0.19, yBlock + 0.1, zc - 0.02); // the carburettor
    cyl(0.03, 0.04, m.alloy, -0.19, yBlock + 0.17, zc - 0.02, null, 12); // its float chamber's top
    const ax = -(b.inner - 0.11);
    // Named for the carb jobs by hand (#1460): the carb, its float chamber's screws on top, and the air cleaner's wing nut at its end.
    partMark(partMark(g, 'carb', -0.19, yBlock + 0.1, zc - 0.02), 'floatBowl', 0, 0.09, 0);
    partMark(g, 'airCleaner', ax, b.wingTop - 0.2, rz - 0.46);
    // The air jobs by hand (#1462): the filter on the drum's top, the boot on its hose to the carb, the snorkel's clamp at the drum's front band.
    partMark(g, 'airFilter', ax, b.wingTop - 0.11, rz - 0.3);
    partMark(g, 'intakeBoot', ax + 0.05, yBlock + 0.2, zc + 0.04);
    partMark(g, 'throttleCable', -0.14, yBlock + 0.12, zc - 0.02); // where the throttle cable meets the carb's linkage, for the job by hand (#1466)
    partMark(g, 'snorkelClamp', ax, b.wingTop - 0.2, rz - 0.13);
    cyl(0.09, 0.3, m.plastic, ax, b.wingTop - 0.2, rz - 0.3, 'z', 18); // the air cleaner's drum, lying along the right wing
    cyl(0.094, 0.02, m.steel, ax, b.wingTop - 0.2, rz - 0.15, 'z', 18); // its band
    cyl(0.094, 0.02, m.steel, ax, b.wingTop - 0.2, rz - 0.45, 'z', 18);
    hose([[ax, b.wingTop - 0.2, rz - 0.452], [ax + 0.05, yBlock + 0.2, zc + 0.04], [-0.19, yBlock + 0.2, zc - 0.02]], 0.03, { ribbed: true });
  }

  // The 200 diesel: four injectors along the left of the head with their pipes down to the pump, the intercooler on the left, the turbo
  // and its pipe, the long air cleaner on the right, the expansion tank by the radiator.
  function tdiParts() {
    const pumpZ = zc + 0.1;
    box(0.08, 0.1, 0.16, 0.012, m.alloy, 0.2, yBlock + 0.02, pumpZ); // the injection pump
    partMark(g, 'throttleCable', 0.2, yBlock + 0.08, pumpZ - 0.08); // the throttle cable on the pump's lever, for the job by hand (#1466)
    for (let i = 0; i < 4; i++) {
      const pz = z0 + 0.08 + i * (len - 0.16) / 3;
      cyl(0.012, 0.07, m.steel, 0.1, yHead + 0.06, pz, null, 8); // the injector
      cyl(0.016, 0.015, m.steel, 0.1, yHead + 0.09, pz, null, 6); // its nut
      mesh(cableGeometry([[0.1, yHead + 0.1, pz], [0.15, yHead + 0.08, pz + 0.01], [0.2, yBlock + 0.08, pumpZ - 0.06 + i * 0.04]], 0.004, { sag: 0.01 }), m.steel, g); // its pipe
    }
    box(0.3, 0.04, 0.03, 0.006, m.alloy, 0.04, yHead + 0.05, zc - 0.3); // the inlet manifold's end
    const ix = b.inner - 0.09;
    const iz = bulkhead + 0.25;
    box(0.12, 0.2, 0.3, 0.012, m.alloy, ix, b.wingTop - 0.2, iz); // the intercooler, on the left
    const fins = [];
    for (let i = 0; i < 12; i++) fins.push(new THREE.BoxGeometry(0.124, 0.004, 0.27).translate(ix, b.wingTop - 0.29 + i * 0.016, iz)); // its fins, standing proud of the core's sides
    mesh(merge(fins), m.fin, g);
    hose([[ix - 0.06, b.wingTop - 0.22, iz + 0.13], [0.13, yHead + 0.1, zc], [0.04, yHead + 0.07, zc - 0.27]], 0.03); // the intercooler to the manifold
    cyl(0.06, 0.08, m.steel, -0.2, yBlock + 0.12, zc - 0.12, 'x', 14); // the turbo, on the right
    hose([[-0.2, yBlock + 0.17, zc - 0.12], [-0.05, yHead + 0.13, z0 - 0.02], [ix - 0.04, b.wingTop - 0.12, iz - 0.13]], 0.026); // and its pipe round to the intercooler
    const ax = -(b.inner - 0.1);
    cyl(0.085, 0.42, m.plastic, ax, b.wingTop - 0.2, bulkhead + 0.4, 'z', 18); // the air cleaner, long along the right wing
    cyl(0.088, 0.02, m.steel, ax, b.wingTop - 0.2, bulkhead + 0.22, 'z', 18);
    // The air jobs by hand (#1462): the cleaner's end cap at the back, the filter in it, and the snorkel's clamp at its front end.
    partMark(g, 'airCleaner', ax, b.wingTop - 0.2, bulkhead + 0.19);
    partMark(g, 'airFilter', ax, b.wingTop - 0.115, bulkhead + 0.4);
    partMark(g, 'snorkelClamp', ax, b.wingTop - 0.2, bulkhead + 0.61);
    hose([[ax, b.wingTop - 0.22, bulkhead + 0.18], [-0.24, yBlock + 0.16, zc - 0.2], [-0.2, yBlock + 0.14, zc - 0.16]], 0.035, { ribbed: true });
    const ex = -(b.inner - 0.1);
    const ez = rz - 0.17;
    box(0.13, 0.15, 0.15, 0.02, m.cream, ex, b.wingTop - 0.2, ez); // the expansion tank
    cyl(0.026, 0.03, m.plastic, ex, b.wingTop - 0.11, ez, null, 14); // its cap
    box(0.132, 0.004, 0.152, 0.001, m.plastic, ex, b.wingTop - 0.2, ez); // the moulded line round it at the level mark
    hose([[ex + 0.02, b.wingTop - 0.27, ez + 0.07], [-0.12, rTop - 0.02, rz - 0.06]], 0.01);
  }

  mergeStatic(g);
  return g; // its wear comes from its own edges and nooks, a little rust and grime where they meet (the wear layer), and no road mud (bayMaterials)
}

// The cars' bonnets and bays (#921) -----------------------------------------------------------------------------------------------------
//
// The Finch, the Griffin and the Vauclair lift theirs as the Tor and the Crag do, from a hinge a hand's width ahead of the windscreen (the
// scuttle behind it stays put with its vents and the wipers), onto a rod stay pinned on the left of the slam panel. Under each, a front-wheel
// drive bay: the engine across the car with its gearbox on the left, the radiator behind the grille, the inner wings in the body's colour up
// to their flanges with the strut tops on them, the brake servo and its fluid reservoir on the bulkhead on the driver's side (the right, -x),
// the battery on one side and the washer bottle (or the expansion tank) on the other, the dipstick's bright handle, hoses and a loom. The
// Finch's is a small petrol four under a round air cleaner, its leads to the plugs; the Griffin's an injected four under a black plastic
// cover; the Vauclair's a tall diesel with its four injectors and their pipes to the pump, and a big air box over the gearbox.

let carSet: ReturnType<typeof makeCarMats> | null = null;
function carMats() {
  carSet ??= makeCarMats();
  return carSet;
}

function makeCarMats() {
  return {
    finchBlock: std(0x3e5873, 0.72, 0.2, { map: paintSurface('engine') }), // the Finch's four in its maker's blue, gone dull and weeping oil
    griffinBlock: std(0x66696a, 0.78, 0.25, { map: paintSurface('engine') }), // bare cast iron, grey with grime
    dieselBlock: std(0x303336, 0.75, 0.2, { map: paintSurface('engine') }), // the diesel's, filmed with soot and oil
    cover: std(0x18191a, 0.55, 0, { map: paintSurface('engine') }), // black plastic: the Griffin's engine cover, the air boxes, the belt covers
    gearbox: std(0x77796f, 0.62, 0.28, { map: paintSurface('engine') }), // the gearbox's alloy casing, dull and filmed with oil
    tray: std(0x1d1e1f, 0.85, 0.1, { map: paintSurface('engine') }), // the subframe and the splash shield under it all, black and filthy
    servo: std(0x151617, 0.45, 0.28),
    washer: std(0xe2e8ea, 0.35, 0, { transparent: true, opacity: 0.82 }), // a washer bottle's white plastic, the screenwash showing through
    fluid: std(0x3d7cc0, 0.3),
    orange: std(0xd8711c, 0.45), // the Griffin's dipstick handle
    blue: std(0x2f5fa8, 0.5), // the washer bottle's cap
  };
}

const bayPaints = new Map<string, Std>();
/** The bay's own panels in the body's colour, darker out of the sun and dirtier with `grime` (0 to 1). One material per colour, kept clean of road mud. */
function bayPaint(color: THREE.ColorRepresentation, grime: number): Std {
  const key = `${new THREE.Color(color).getHex()}:${grime}`;
  let paint = bayPaints.get(key);
  if (!paint) {
    const c = new THREE.Color(color).multiplyScalar(0.85 - grime * 0.3);
    paint = std(c.getHex(), 0.55 + grime * 0.25, 0.15, { side: THREE.DoubleSide, map: paintSurface(grime > 0.4 ? 'engine' : 'paint') });
    bayPaints.set(key, paint);
  }
  return paint;
}

/** A panel lying in z and y, from `botAt(z)` up to `topAt(z)`, between x0 and x1: a flange or a wall that follows the body's line. With UVs, a quarter-metre to the tile. */
function zyPanel(z0: number, z1: number, botAt: (z: number) => number, topAt: (z: number) => number, x0: number, x1: number) {
  const s = new THREE.Shape();
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n;
    if (i === 0) s.moveTo(z, topAt(z));
    else s.lineTo(z, topAt(z));
  }
  for (let i = n; i >= 0; i--) {
    const z = z0 + ((z1 - z0) * i) / n;
    s.lineTo(z, botAt(z));
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false, curveSegments: 4 });
  geo.rotateY(-Math.PI / 2); // the shape's x becomes z, its depth runs along -x
  geo.translate(x1, 0, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
  return geo;
}

/** A box from a to b (the body's frame), `w` wide and `h` deep across it: a rail of the bonnet's frame that follows its slope. */
function beam(a: Xyz, b: Xyz, w: number, h: number) {
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dy, dz);
  return new THREE.BoxGeometry(w, h, len).rotateX(-Math.atan2(dy, dz)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/**
 * A car's bonnet (#921) as a group pivoting on its hinge: `skin(on)` builds the car's own panel into `on` in the body's frame, from the hinge
 * (BAY[kind].hingeZ) to the nose; `upperAt(z)` is the body's top line and `t` the skin's thickness, so the frame under it follows its slope;
 * `rail` is how far either side of the middle the frame's side rails run, `nose` the bonnet's front edge, `slam` the slam panel's top
 * ({ y, z }) the stay is pinned to, `spine` a rib down its middle too: the point you look at to lift it is the middle of what it draws, and under a
 * bonnet that curves that hung in the air (#2319). Returns the group (named 'bonnet').
 */
export function buildCarBonnet(
  root: THREE.Object3D,
  kind: string,
  { skin, upperAt, t, paint, rail, nose, slam, spine = false }: {
    skin: (on: THREE.Group) => void;
    upperAt: (z: number) => number;
    t: number;
    paint: Std;
    rail: number;
    nose: number;
    slam: { y: number; z: number };
    spine?: boolean;
  },
): THREE.Group {
  const b = carBay(kind);
  const m = bayMats();
  const hinge = { y: upperAt(b.hingeZ), z: b.hingeZ };
  const g = keepGroup('bonnet');
  g.position.set(0, hinge.y, hinge.z);
  g.userData.openAngle = b.open;
  g.userData.hinge = hinge;
  g.userData.mudRest = [0, hinge.y, hinge.z]; // the dirt on it lifts with it (effects/mudCoat.ts)
  root.add(g);
  const inner = new THREE.Group(); // in the body's frame, so the car's skin is placed where it always was
  inner.position.set(0, -hinge.y, -hinge.z);
  g.add(inner);
  skin(inner);
  // The frame under the skin: two side rails following its slope and three cross members, a shade darker (no sun on them), a few mm into it.
  const under = (z: number) => upperAt(z) - t - 0.011;
  const z0 = hinge.z + 0.06;
  const z1 = nose - 0.14;
  const zs = [0, 1, 2, 3].map((i) => z0 + ((z1 - z0) * i) / 3);
  const ribs: THREE.BufferGeometry[] = [];
  if (spine) for (let i = 0; i < 3; i++) ribs.push(beam([0, under(zs[i]), zs[i]], [0, under(zs[i + 1]), zs[i + 1]], 0.05, 0.02));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ribs.push(beam([s * rail, under(zs[i]), zs[i]], [s * rail, under(zs[i + 1]), zs[i + 1]], 0.04, 0.024));
  for (const z of [z0, (z0 + z1) / 2, z1]) ribs.push(new THREE.BoxGeometry(rail * 2 + 0.04, 0.024, 0.04).translate(0, under(z), z));
  mesh(merge(ribs), bayPaint(paint.color, 0.2), inner, 'bonnetFrame');
  // Its one catch: the striker's loop under the front edge, into the lock on the slam panel (the bay's).
  const sz = nose - 0.07;
  mesh(new THREE.TorusGeometry(0.014, 0.004, 5, 10, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0, upperAt(sz) - t - 0.004, sz), m.steel, inner, 'striker');
  mesh(merge(boltRow([-0.28, under(z0) - 0.012, z0], [0.28, under(z0) - 0.012, z0], 2).map(([bx, by, bz]) => new THREE.CylinderGeometry(0.008, 0.008, 0.01, 6).translate(bx, by, bz))), m.steel, inner); // the hinges' bolts through the frame
  mergeStatic(g);
  // The stay: pinned on the left of the slam panel, lying along it towards the middle while shut, up into the underside near the front.
  const clip = new THREE.Vector3(0.3, slam.y + 0.012, slam.z);
  const tz = nose - 0.26;
  stayRod(root, clip, [0.3, upperAt(tz) - t - 0.006 - hinge.y, tz - hinge.z], hinge, b.open, [-1, 0, 0]);
  return g;
}

/**
 * The bay under a car's bonnet (#921), into `root` as one group (named 'engineBay') hidden while the bonnet is shut. `body` gives the car's
 * numbers: `upperAt(z)` its top line and `t` the bonnet's thickness (so nothing reaches the bonnet's underside), `paint` the body's colour,
 * `grime` 0 to 1, `inner` the inner wings' inside face, `wing` the wings' inside face, `slam` the z of the slam panel's back (the radiator is
 * just behind it), `strut` the front axle's z, `slamPanel` true where the car has no slam panel of its own to pin the stay and the lock to
 * (the Griffin's apron is one piece), `wingAt(y, z)` how far out there is room inside the wing, where it draws in to the nose.
 */
export function buildCarBay(
  root: THREE.Object3D,
  kind: string,
  body: {
    upperAt: (z: number) => number; t: number; paint: Std; grime: number; inner: number; wing: number; slam: number; strut: number; slamPanel?: boolean;
    wingAt?: (y: number, z: number) => number;
  },
): THREE.Group {
  const b = carBay(kind);
  const m = bayMats();
  const cm = carMats();
  const { upperAt, t, inner, wing, slam, strut } = body;
  const hz = b.hingeZ;
  const under = (z: number) => upperAt(z) - t; // the bonnet's underside
  const g = keepGroup('engineBay');
  g.visible = false;
  root.add(g);
  const box = (w: number, h: number, d: number, r: number, mat: Std, x: number, y: number, z: number) =>
    mesh(mat.map ? boxUv(rounded(w, h, d, r)) : rounded(w, h, d, r), mat, g).position.set(x, y, z);
  const cyl = (r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rot: Lie = null, seg = 14) => {
    const geo = new THREE.CylinderGeometry(r, r, h, seg);
    if (rot === 'x') geo.rotateZ(Math.PI / 2);
    if (rot === 'z') geo.rotateX(Math.PI / 2);
    return mesh(geo.translate(x, y, z), mat, g);
  };
  const hose = (pts: Xyz[], r: number, opts: HoseOpts = {}) => {
    const { hose: h, clamps } = hoseGeometry(pts, r, opts);
    mesh(h, m.rubber, g);
    if (clamps) mesh(clamps, m.steel, g);
  };
  const panel = bayPaint(body.paint.color, body.grime);
  const yLow = 0.42;
  // The subframe and the splash shield under the engine, dark, so you look down on the bay's floor and not the yard through it.
  box(inner * 2 + 0.02, 0.025, slam - hz, 0.006, cm.tray, 0, 0.3, (slam + hz) / 2);
  for (const s of [-1, 1]) box(0.07, 0.07, slam - hz - 0.06, 0.012, cm.tray, s * (inner - 0.06), 0.35, (slam + hz) / 2);

  // The bay's walls in the body's paint: each inner wing up to its flange (the wing's top bolts to it) with the strut's top on it, and the
  // bulkhead under the scuttle.
  const inWing = (geo: THREE.BufferGeometry, s: number) => { // drawn in where the wing is narrower than it
    const { wingAt } = body;
    const p = geo.attributes.position;
    if (wingAt) for (let i = 0; i < p.count; i++) p.setX(i, s * Math.min(s * p.getX(i), wingAt(p.getY(i), p.getZ(i))));
    return geo;
  };
  for (const s of [-1, 1]) {
    const [a, c] = s > 0 ? [inner - 0.006, inner + 0.014] : [-inner - 0.014, -inner + 0.006];
    mesh(inWing(zyPanel(hz, slam, () => yLow, (z) => under(z) - 0.03, a, c), s), panel, g);
    const [fa, fc] = s > 0 ? [inner - 0.003, wing + 0.004] : [-wing - 0.004, -inner + 0.003];
    mesh(inWing(zyPanel(hz, slam, (z) => under(z) - 0.045, (z) => under(z) - 0.027, fa, fc), s), panel, g);
    const sy = under(strut) - 0.027;
    const sx = s * Math.min(inner + 0.09, body.wingAt ? body.wingAt(sy + 0.02, strut) - 0.066 : Infinity);
    cyl(0.07, 0.024, panel, sx, sy + 0.004, strut, null, 18); // the strut's turret, a raised boss on the flange
    cyl(0.018, 0.03, m.steel, sx, sy + 0.022, strut, null, 6); // the top nut
    g.add(boltsMesh(boltCircle(3, 0.05, 0.5).map(([px, pz]) => [sx + px, sy + 0.016, strut + pz]), [0, 1, 0], m.steel, { size: 0.007, name: '' }));
  }
  const bw = under(hz) + 0.004; // the bulkhead's top, a few mm into the scuttle above it
  mesh(new THREE.BoxGeometry(inner * 2, bw - yLow, 0.02).translate(0, (bw + yLow) / 2, hz - 0.012), panel, g);
  if (body.slamPanel) { // the slam panel's top rail across the front, under the bonnet's front edge
    const y = under(slam + 0.02) - 0.03;
    box(inner * 2 - 0.1, 0.04, 0.05, 0.008, panel, 0, y, slam + 0.02); // from lamp to lamp
  }
  const slamY = body.slamPanel ? under(slam + 0.02) - 0.01 : upperAt(slam + 0.02);
  box(0.07, 0.045, 0.035, 0.006, m.steel, 0, slamY - 0.03, slam - 0.015); // the bonnet's lock on the slam panel, its release cable to the cab
  mesh(cableGeometry([[0.03, slamY - 0.04, slam - 0.03], [0.25, slamY - 0.06, slam - 0.1], [inner - 0.01, under(slam - 0.3) - 0.08, slam - 0.3], [inner - 0.01, under(hz + 0.1) - 0.08, hz + 0.02]], 0.003, { sag: 0.01 }), m.plastic, g);

  // The radiator behind the grille: its core and fins, the top and bottom tanks, and the electric fan in its cowl behind.
  const rz = slam - 0.05;
  const rw = 0.56;
  const rTop = under(rz) - 0.06;
  const rBot = Math.max(yLow + 0.02, rTop - 0.3);
  box(rw, rTop - rBot, 0.04, 0.006, m.core, 0, (rTop + rBot) / 2, rz);
  const fins = [];
  for (let i = 0; i < 16; i++) fins.push(new THREE.BoxGeometry(0.005, rTop - rBot - 0.05, 0.052).translate(-rw / 2 + 0.03 + i * (rw - 0.06) / 15, (rTop + rBot) / 2, rz));
  mesh(merge(fins), m.fin, g);
  box(rw + 0.02, 0.04, 0.06, 0.008, m.tank, 0, rTop + 0.016, rz);
  box(rw + 0.02, 0.04, 0.06, 0.008, m.tank, 0, rBot - 0.016, rz);
  const fz = rz - 0.06;
  box(rw - 0.08, rTop - rBot - 0.02, 0.012, 0.004, m.plastic, 0, (rTop + rBot) / 2, fz); // the fan's cowl
  cyl(0.05, 0.06, cm.servo, 0, (rTop + rBot) / 2, fz - 0.035, 'z', 14); // its motor
  const blades = [];
  for (let i = 0; i < 5; i++) blades.push(new THREE.BoxGeometry(0.045, 0.11, 0.006).translate(0, 0.07, 0).rotateZ((i * Math.PI * 2) / 5 + 0.3).translate(0, (rTop + rBot) / 2, fz + 0.012));
  mesh(merge(blades), m.plastic, g);
  if (b.engine === 'finch') { // the Finch's cap is on the radiator itself
    cyl(0.024, 0.02, m.alloy, -0.18, rTop + 0.045, rz, null, 16).name = 'radiatorCap';
    cyl(0.03, 0.005, m.alloy, -0.18, rTop + 0.056, rz, null, 16);
  }

  // The engine, across the car: block, head and its cover, the gearbox on the left end, the exhaust manifold at the front.
  const diesel = b.engine === 'vauclair';
  const zc = hz + (diesel ? 0.38 : 0.36);
  const depth = diesel ? 0.26 : 0.22;
  const xw = diesel ? 0.48 : 0.44;
  const xc = -0.06;
  const ceil = under(zc) - 0.02;
  const rockTop = ceil - { finch: 0.07, griffin: 0.055, vauclair: 0.06 }[b.engine]; // room above for the air cleaner, the cover, the injectors' pipes
  const yHead = rockTop - 0.045 - 0.03;
  const blockMat = { finch: cm.finchBlock, griffin: cm.griffinBlock, vauclair: cm.dieselBlock }[b.engine];
  const blockTop = yHead - 0.03;
  box(xw, blockTop - 0.43, depth, 0.015, blockMat, xc, (blockTop + 0.43) / 2, zc);
  box(xw - 0.02, 0.06, depth - 0.02, 0.012, blockMat, xc, yHead, zc);
  box(xw - 0.06, 0.045, depth - 0.07, 0.015, b.engine === 'finch' ? cm.finchBlock : m.alloy, xc, rockTop - 0.0225, zc - 0.005); // the rocker (or cam) cover
  g.add(boltsMesh(boltRow([xc - xw / 2 + 0.06, rockTop + 0.001, zc - depth / 2 + 0.04], [xc + xw / 2 - 0.06, rockTop + 0.001, zc - depth / 2 + 0.04], 4), [0, 1, 0], m.steel, { size: 0.007, name: '' }));
  const gx0 = xc + xw / 2;
  const gx1 = inner - 0.1;
  cyl(0.13, gx1 - gx0, cm.gearbox, (gx0 + gx1) / 2, 0.5, zc, 'x', 18); // the gearbox and its bellhousing, on the left
  cyl(0.15, 0.03, cm.gearbox, gx0 + 0.02, 0.5, zc, 'x', 18);
  for (let i = 0; i < 4; i++) { // the exhaust manifold's four pipes, out of the front of the head and down
    const x = xc - xw / 2 + 0.08 + (i * (xw - 0.16)) / 3;
    mesh(cableGeometry([[x, yHead, zc + depth / 2 - 0.01], [x * 0.6 + xc * 0.4, yHead - 0.08, zc + depth / 2 + 0.06], [xc, 0.4, zc + depth / 2 + 0.08]], 0.018, { sag: 0 }), m.tank, g);
  }
  // The dipstick's bright handle at the front of the block, out of its tube, and the oil filler cap on top.
  const dx = xc + xw / 2 - 0.07;
  const dz = zc + depth / 2 + 0.03;
  mesh(cableGeometry([[dx, 0.46, zc + depth / 2 - 0.005], [dx, rockTop - 0.02, dz]], 0.005, { sag: 0 }), m.steel, g);
  const handle = b.engine === 'griffin' ? cm.orange : m.yellow;
  mesh(new THREE.TorusGeometry(0.018, 0.006, 6, 14).rotateY(Math.PI / 2).translate(dx, rockTop + 0.002, dz), handle, g, 'dipstickLoop');
  if (b.engine === 'griffin') {
    // Its filler cap through a hole in the cover, on a neck down to the cam cover, between the middle two plugs and forward of them (#1458:
    // seen with the cover off, it stands on the cam cover rather than over a plug).
    cyl(0.03, 0.012, m.yellow, xc, rockTop + 0.05, zc + 0.055, null, 16).name = 'oilFiller';
    cyl(0.021, 0.046, m.plastic, xc, rockTop + 0.022, zc + 0.055, null, 14);
  }
  else cyl(0.028, 0.025, m.plastic, xc - 0.12, rockTop + 0.008, zc + 0.02, null, 16).name = 'oilFiller';

  // Setting the valves by hand (#1464): the rocker cover, the adjusters under it and the crank nut at the timing belt's end, low.
  partMark(g, 'rockerCover', xc + 0.08, rockTop, zc - 0.005);
  partMark(g, 'valveAdjusters', xc + 0.15, rockTop - 0.02, zc + depth / 2 - 0.04);
  partMark(g, 'crankNut', xc - xw / 2 - 0.02, 0.52, zc);
  // The engine out and in by hand (#1465): the sump the jack goes under, the engine mounts' bolts on the block's side.
  partMark(g, 'sump', xc, 0.4, zc);
  partMark(g, 'engineMounts', xc + xw / 2 + 0.02, 0.5, zc);
  // The hoses: the top hose from the thermostat at the head's right end to the radiator, the bottom one from the water pump, and the heater's to the bulkhead.
  hose([[xc - xw / 2 + 0.03, yHead, zc + 0.05], [xc - xw / 2 - 0.04, yHead + 0.01, (zc + rz) / 2], [-rw / 2 + 0.05, rTop + 0.01, rz - 0.035]], 0.02, { ribbed: diesel });
  // Named for the coolant job by hand (#1461): the thermostat's housing at the head's end where the top hose leaves it, and its clip at the radiator.
  partMark(g, 'thermostatHousing', xc - xw / 2 + 0.03, yHead, zc + 0.05);
  partMark(g, 'hoseClip', -rw / 2 + 0.05, rTop + 0.01, rz - 0.035);
  hose([[xc - xw / 2 + 0.04, 0.47, zc + depth / 2], [-0.2, rBot + 0.02, (zc + rz) / 2], [-rw / 2 + 0.08, rBot - 0.01, rz - 0.035]], 0.02);
  hose([[xc - 0.1, yHead - 0.02, zc - depth / 2], [xc - 0.12, yHead - 0.04, hz + 0.08], [xc - 0.12, yHead - 0.06, hz - 0.001]], 0.011);
  hose([[xc - 0.02, 0.5, zc - depth / 2], [xc - 0.02, 0.48, hz + 0.08], [xc - 0.02, 0.47, hz - 0.001]], 0.011);

  // The brake servo on the bulkhead on the driver's side, the master cylinder out of it and the fluid's reservoir on top, its pipes down.
  const vx = -(inner - 0.15);
  cyl(0.1, 0.08, cm.servo, vx, 0.56, hz + 0.04, 'z', 20);
  cyl(0.024, 0.13, m.alloy, vx, 0.56, hz + 0.145, 'z', 10);
  box(0.09, 0.055, 0.08, 0.012, m.cream, vx, 0.61, hz + 0.15);
  cyl(0.02, 0.018, m.plastic, vx, 0.645, hz + 0.15, null, 12);
  for (const s of [-1, 1]) mesh(cableGeometry([[vx + s * 0.015, 0.545, hz + 0.19], [vx + s * 0.05, 0.5, hz + 0.24], [s > 0 ? vx + 0.12 : -inner + 0.01, 0.46, hz + 0.3]], 0.003, { sag: 0.01 }), m.steel, g);

  // The battery in its tray (rusted round the edges), its clamp, its terminals and leads; the washer bottle or the expansion tank opposite.
  const sb = b.engine === 'finch' ? -1 : 1;
  const bx = sb * (inner - 0.11);
  const bz = slam - 0.2;
  const bTop = under(bz) - 0.04;
  const by = bTop - 0.18;
  box(0.19, 0.025, 0.26, 0.005, m.tank, bx, by - 0.012, bz);
  box(0.17, 0.18, 0.24, 0.01, m.battery, bx, by + 0.09, bz);
  box(0.025, 0.012, 0.25, 0.004, m.steel, bx, bTop + 0.005, bz);
  cyl(0.011, 0.022, m.red, bx - sb * 0.05, bTop + 0.01, bz + 0.08, null, 10);
  cyl(0.01, 0.02, m.steel, bx - sb * 0.05, bTop + 0.01, bz - 0.08, null, 10);
  markBattery(g, { battery: [bx, by + 0.09, bz], red: [bx - sb * 0.05, bTop + 0.01, bz + 0.08], black: [bx - sb * 0.05, bTop + 0.01, bz - 0.08], holdDown: [bx, bTop + 0.01, bz] }); // by hand (#1468)
  mesh(cableGeometry([[bx - sb * 0.05, bTop + 0.02, bz + 0.08], [bx - sb * 0.12, bTop - 0.04, bz + 0.02], [xc + sb * 0.12, 0.47, zc - depth / 2 - 0.02]], 0.008), m.red, g);
  mesh(cableGeometry([[bx - sb * 0.05, bTop + 0.02, bz - 0.08], [bx - sb * 0.04, by, bz - 0.15], [sb * (inner - 0.006), by - 0.04, bz - 0.2]], 0.008), m.plastic, g);
  const side = (fn: (x: number, z: number) => void) => fn(-sb * (inner - 0.1), slam - 0.2);
  if (b.engine === 'finch') side(washer);
  else {
    side((ex, ez) => { // the expansion tank: old translucent plastic gone yellow, its cap and the level line, its hose to the radiator
      const top = under(ez) - 0.05;
      box(0.13, 0.15, 0.15, 0.02, m.cream, ex, top - 0.075, ez);
      cyl(0.026, 0.03, m.plastic, ex, top + 0.012, ez, null, 14).name = 'expansionCap'; // where the coolant goes in (#1461)
      box(0.132, 0.004, 0.152, 0.001, m.plastic, ex, top - 0.07, ez);
      hose([[ex, top - 0.14, ez + 0.06], [-rw / 2 + 0.06, rTop - 0.02, rz - 0.04]], 0.009);
    });
    washer(sb * (inner - 0.075), hz + 0.11);
  }
  function washer(wx: number, wz: number) { // the washer bottle: white plastic, the blue screenwash showing through, a blue cap, its pipe to the scuttle's jets
    const top = under(wz) - 0.05;
    box(0.11, 0.16, 0.16, 0.015, cm.washer, wx, top - 0.08, wz);
    box(0.09, 0.09, 0.14, 0.01, cm.fluid, wx, top - 0.115, wz);
    cyl(0.022, 0.02, cm.blue, wx, top + 0.01, wz - 0.03, null, 12);
    const ws = Math.sign(wx);
    const wallX = ws * (inner - 0.012);
    mesh(cableGeometry([[wx - ws * 0.03, top + 0.01, wz - 0.06], [wallX, under(wz - 0.12) - 0.1, wz - 0.12], [wallX, under(hz + 0.12) - 0.1, hz + 0.12], [ws * (inner - 0.1), under(hz) - 0.06, hz + 0.005]], 0.003, { sag: 0.01 }), m.plastic, g); // along the inner wing
  }

  // The loom along each inner wing under its flange, clipped, to the headlamps, and across the bulkhead.
  for (const s of [-1, 1]) {
    const x = s * (inner - 0.018);
    const y = (z: number) => under(z) - 0.08;
    const pts = [[x, y(hz + 0.02), hz + 0.02], [x, y(hz + 0.3) - 0.01, hz + 0.3], [x, y(slam - 0.3), slam - 0.3], [x * 0.8, y(slam - 0.06) - 0.05, slam - 0.06]];
    mesh(cableGeometry(pts, 0.007, { sag: 0.02 }), m.plastic, g);
    for (const p of pts.slice(1, 3)) box(0.012, 0.02, 0.02, 0.003, m.steel, x + s * 0.006, p[1], p[2]);
  }
  mesh(cableGeometry([[-inner + 0.02, under(hz) - 0.08, hz + 0.01], [0, under(hz) - 0.1, hz + 0.012], [inner - 0.02, under(hz) - 0.08, hz + 0.01]], 0.008, { sag: 0.03 }), m.plastic, g);

  ({ finch: finchParts, griffin: griffinParts, vauclair: dieselParts })[b.engine]();

  // The Finch's small four: the carburettor at the back of the head under the big round air cleaner, its snorkel forward to the cool air, the
  // distributor at the right end with its four leads over to the plugs along the front of the head.
  function finchParts() {
    const az = zc - 0.06;
    const ax = xc + 0.02;
    box(0.08, 0.07, 0.08, 0.01, m.alloy, ax, rockTop - 0.01, zc - depth / 2 - 0.035); // the carburettor
    const cy = rockTop + 0.012;
    const top = Math.min(under(az - 0.15), under(az + 0.15)) - 0.02;
    cyl(0.155, top - cy, cm.cover, ax, (cy + top) / 2, az, null, 28); // the air cleaner's drum
    cyl(0.16, 0.008, m.steel, ax, top - 0.004, az, null, 28); // its lid's rim
    cyl(0.012, 0.016, m.alloy, ax, top + 0.004, az, null, 8); // the wing nut's boss
    box(0.05, 0.008, 0.012, 0.003, m.alloy, ax, top + 0.01, az);
    // Named for the carb jobs by hand (#1460): the carb, the float bowl's screws under it, and the air cleaner's wing nut on its lid.
    partMark(partMark(g, 'carb', ax, rockTop - 0.01, zc - depth / 2 - 0.035), 'floatBowl', 0, -0.035, 0);
    partMark(g, 'airCleaner', ax, top + 0.012, az);
    partMark(g, 'airFilter', ax + 0.1, top - 0.01, az); // the ring of foam under the lid's rim (#1462)
    partMark(g, 'intakeBoot', ax - 0.08, rockTop - 0.01, zc - depth / 2 - 0.035); // the carb's throat up into the drum
    partMark(g, 'throttleCable', ax + 0.05, rockTop + 0.01, zc - depth / 2 - 0.035); // where the throttle cable meets the carb's linkage, for the job by hand (#1466)
    cyl(0.035, 0.18, cm.cover, ax + 0.05, (cy + top) / 2, az + 0.2, 'z', 12); // the snorkel, out of the drum's side and forward
    const ddx = xc - xw / 2 + 0.05;
    const ddz = zc - depth / 2 - 0.03;
    cyl(0.026, 0.1, blockMat, ddx, yHead - 0.02, ddz, null, 12); // the distributor
    cyl(0.038, 0.035, m.bakelite, ddx, yHead + 0.045, ddz, null, 14); // its cap
    for (let i = 0; i < 4; i++) {
      // A plug in the front of the head between two exhaust ports (the runners leave at `xc - xw / 2 + 0.08 + i * ...`) and above them,
      // angled up out of the head, under its cap (#1458).
      const px = xc - xw / 2 + 0.08 + (i * (xw - 0.16)) / 3 + 0.045;
      const end = plugAndCap(g, i + 1, [px, yHead + 0.016, zc + depth / 2 - 0.01], [0, 0.5, 1], { boot: m.boot, lead: m.lead });
      const a = (i / 4) * Math.PI * 2;
      mesh(cableGeometry([[ddx + Math.cos(a) * 0.026, yHead + 0.06, ddz + Math.sin(a) * 0.026], [px, rockTop + 0.005, zc], [px, rockTop + 0.01, zc + depth / 2 + 0.05], end], 0.0045, { sag: 0.02 }), m.lead, g);
    }
    cyl(0.028, 0.11, m.steel, -inner + 0.04, under(hz + 0.3) - 0.14, hz + 0.3, null, 12); // the coil, on the right inner wing
    mesh(cableGeometry([[-inner + 0.04, under(hz + 0.3) - 0.08, hz + 0.3], [ddx - 0.05, yHead + 0.09, (hz + 0.3 + ddz) / 2], [ddx, yHead + 0.065, ddz]], 0.0045, { sag: 0.03 }), m.lead, g);
  }

  // The Griffin's injected four under its black plastic cover (three ribs moulded across it), the inlet manifold's runners behind to the
  // throttle body, the ribbed hose to the air filter's box over the gearbox, and the coil pack at the right end.
  function griffinParts() {
    const cy = rockTop + 0.025;
    // The cover, named: the plug job by hand lifts it off (#1458), its ribs with it. Under it, the plugs down the middle of the cam cover,
    // each under its cap, and the leads to them from the coil pack.
    const cover = mesh(boxUv(rounded(xw - 0.03, 0.05, depth - 0.02, 0.018)), cm.cover, g, 'engineCover');
    cover.position.set(xc, cy, zc);
    for (let i = 0; i < 3; i++) mesh(boxUv(rounded(0.012, 0.012, depth - 0.08, 0.004)), cm.cover, cover, `engineCoverRib${i}`).position.set(-0.12 + i * 0.12, 0.028, 0);
    const coil = [xc - xw / 2 + 0.04, rockTop + 0.01, zc - depth / 2 + 0.03];
    for (let i = 0; i < 4; i++) {
      const px = xc - xw / 2 + 0.09 + (i * (xw - 0.18)) / 3;
      const end = plugAndCap(g, i + 1, [px, rockTop - 0.035, zc], [0, 1, 0], { boot: m.boot, lead: m.lead }, [0, 0, -1]); // in its well in the cam cover, its lead back to the coil pack's side
      cyl(0.015, 0.003, m.plastic, px, rockTop + 0.0005, zc, null, 14); // the well's dark mouth round the cap
      mesh(cableGeometry([[coil[0] + 0.01, coil[1] + 0.03, coil[2] + 0.02 + i * 0.008], [px - 0.03, rockTop + 0.05, zc - 0.05], end], 0.0045, { sag: 0.01 }), m.lead, g);
    }
    const pz = zc - depth / 2 - 0.08;
    box(xw - 0.08, 0.06, 0.06, 0.01, m.alloy, xc, yHead - 0.03, pz); // the plenum
    for (let i = 0; i < 4; i++) {
      const x = xc - xw / 2 + 0.09 + (i * (xw - 0.18)) / 3;
      mesh(cableGeometry([[x, yHead - 0.01, pz + 0.02], [x, yHead + 0.01, zc - depth / 2 + 0.005]], 0.016, { sag: 0 }), m.alloy, g); // a runner
    }
    cyl(0.035, 0.05, m.alloy, xc + xw / 2 - 0.02, yHead - 0.03, pz, 'x', 14); // the throttle body
    const fx = (gx0 + gx1) / 2;
    const ft = under(zc) - 0.03;
    box(0.2, 0.09, 0.24, 0.015, cm.cover, fx, ft - 0.045, zc - 0.02); // the air filter's box
    // The air jobs by hand (#1462): the box's lid clips on its side, the filter under its lid, the boot on the throttle body.
    partMark(g, 'airCleaner', fx + 0.1, ft - 0.02, zc - 0.02);
    partMark(g, 'airFilter', fx, ft, zc - 0.02);
    partMark(g, 'intakeBoot', xc + xw / 2 + 0.04, yHead - 0.03, pz);
    partMark(g, 'throttleCable', xc + xw / 2 - 0.02, yHead + 0.01, pz + 0.04); // the cable on the throttle body's quadrant (#1466)
    hose([[xc + xw / 2 + 0.01, yHead - 0.03, pz], [fx - 0.06, ft - 0.08, pz + 0.02], [fx - 0.05, ft - 0.06, zc - 0.13]], 0.03, { ribbed: true });
    box(0.06, 0.07, 0.1, 0.008, cm.cover, xc - xw / 2 + 0.04, rockTop + 0.01, zc - depth / 2 + 0.03); // the coil pack, its leads under the cover
  }

  // The Vauclair's tall diesel: the four injectors along the front of the head with their pipes round to the pump at the right end, the
  // timing belt's black cover there, the glow plugs' bus bar, and the big black air box over the gearbox with its duct forward and its hose
  // back to the inlet manifold.
  function dieselParts() {
    const px = xc - xw / 2 - 0.05;
    const pz = zc;
    box(0.08, 0.12, 0.18, 0.012, m.alloy, px, yHead - 0.08, pz); // the injection pump
    partMark(g, 'throttleCable', px, yHead - 0.01, pz - 0.06); // the throttle cable on the pump's lever, for the job by hand (#1466)
    box(0.05, blockTop - 0.45 + 0.08, depth + 0.02, 0.012, cm.cover, xc - xw / 2 - 0.004, (blockTop + 0.45 + 0.08) / 2, zc); // the timing belt's cover
    for (let i = 0; i < 4; i++) {
      const x = xc - xw / 2 + 0.08 + (i * (xw - 0.16)) / 3;
      const iz = zc + depth / 2 - 0.03;
      cyl(0.012, 0.06, m.steel, x, rockTop + 0.01, iz, null, 8); // the injector
      cyl(0.016, 0.014, m.steel, x, rockTop + 0.035, iz, null, 6); // its nut
      mesh(cableGeometry([[x, rockTop + 0.045, iz], [x - 0.02, rockTop + 0.05, iz + 0.03], [px + 0.03, yHead - 0.02, pz + 0.07 - i * 0.04]], 0.0035, { sag: 0.01 }), m.steel, g); // its pipe to the pump
    }
    mesh(cableGeometry([[xc - xw / 2 + 0.06, yHead + 0.02, zc + depth / 2 + 0.005], [xc + xw / 2 - 0.06, yHead + 0.02, zc + depth / 2 + 0.005]], 0.004, { sag: 0 }), m.alloy, g); // the glow plugs' bar
    const ax = (gx0 + gx1) / 2 - 0.01;
    const at = under(zc + 0.05) - 0.02;
    box(0.26, 0.13, 0.32, 0.02, cm.cover, ax, at - 0.065, zc + 0.04); // the air box
    box(0.262, 0.012, 0.322, 0.004, m.plastic, ax, at - 0.04, zc + 0.04); // its lid's seam
    for (const s of [-1, 1]) box(0.02, 0.03, 0.012, 0.003, m.steel, ax + s * 0.1, at - 0.04, zc + 0.205); // its clips
    partMark(g, 'airCleaner', ax, at - 0.04, zc + 0.205); // the air jobs by hand (#1462): between its clips, and the filter under its lid
    partMark(g, 'airFilter', ax, at, zc + 0.04);
    hose([[ax, at - 0.06, zc + 0.2], [ax - 0.02, at - 0.07, (zc + rz) / 2], [ax - 0.06, rTop - 0.02, rz - 0.08]], 0.035, { ribbed: true }); // the duct forward, for cool air
    hose([[ax - 0.13, at - 0.07, zc - 0.05], [xc + 0.05, yHead + 0.01, zc - depth / 2 - 0.05], [xc - 0.05, yHead - 0.02, zc - depth / 2 - 0.01]], 0.03); // to the inlet manifold
    box(xw - 0.08, 0.04, 0.03, 0.006, m.alloy, xc, yHead - 0.02, zc - depth / 2 - 0.012); // the inlet manifold's rail
  }

  mergeStatic(g);
  return g;
}
