import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { boltsMesh } from '../world/kits/fixings.ts';
import { bentTube, bootGeometry, lathe, rod, sweepGeometry } from './quadGeometry.ts';
import { decalMesh, MAKER_FOR } from './detail/decals.ts';
import { fluteLens } from './detail/lamps.ts';
import { bevelBox, paddedSlab, type Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { bothFaces, fairLine } from './detail/plastics.ts';
import { speedoStand } from './farm300Pod.ts';
import type { KitFit } from './kitFit.ts';
import {
  BOLTS, FACE_Z, LAMP, SLOTS, frontFlareGeometry, frontPanelGeometry, grooveBacks, heelGeometry, rearFlareGeometry, rearPanelGeometry, seatGeometry, seatSeam, sidePanelGeometry, tankGeometry,
} from './farm300Deck.ts';

// What stands on and round the Farm 300's plastics (#2331): the lamps and grille in its nose, the bumper and skid plate, the racks, the tail with
// its lamp and tool box, the pegs and heel guards, the engine's cases, the silencer and the wheels. Each is placed by its marks in the photos the
// plastics were measured from (farm300Deck.ts). Pieces of one material are made as one mesh, as the quad has a draw budget to keep to.

const strip = <G extends THREE.BufferGeometry>(g: G): THREE.BufferGeometry => {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k);
  return o;
};
const merged = (geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(geos.map(strip));

function put(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/** The same corners on the quad's other side. */
const flipX = (pts: readonly Vec3[]): Vec3[] => pts.map(([x, y, z]): Vec3 => [-x, y, z]);
/** Both sides' tubes through `pts`, which are the left's. */
const pair = (pts: readonly Vec3[], r: number, opts?: Parameters<typeof bentTube>[2]): THREE.BufferGeometry[] => [bentTube(pts, r, opts), bentTube(flipX(pts), r, opts)];
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c = 0.003): THREE.BufferGeometry => bevelBox(w, h, d, c).translate(x, y, z);

// Plastics -----------------------------------------------------------------------

/** The red mouldings, their black extensions bolted on, the tank cover and the side covers. `paint` is drawn both sides. */
export function addFarm300Plastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  put(frontPanelGeometry(), paint, root, 'frontPanel');
  put(rearPanelGeometry(), paint, root, 'rearPanel');
  put(tankGeometry(), paint, root, 'tank');
  const black = bothFaces(MAT.plastic);
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(sidePanelGeometry(s), paint, root, 'sidePanel');
    put(frontFlareGeometry(s), black, root, `flare_f${tag}`);
    put(rearFlareGeometry(s), black, root, `flare_r${tag}`);
    // The wheel arches' inner walls, body-coloured, their outlines close up under the plastic from the leg to the shock absorber.
    put(innerWall([[0.260, 0.552], [0.269, 0.609], [0.297, 0.662], [0.332, 0.718], [0.365, 0.763], [0.396, 0.785], [0.437, 0.788], [0.500, 0.787], [0.560, 0.784], [0.570, 0.640], [0.530, 0.560], [0.440, 0.535]], s * 0.247), paint, root, `innerWing_f${tag}`);
    put(innerWall([[-0.284, 0.505], [-0.296, 0.548], [-0.320, 0.614], [-0.352, 0.668], [-0.392, 0.706], [-0.442, 0.727], [-0.512, 0.742], [-0.620, 0.755], [-0.620, 0.660], [-0.420, 0.530], [-0.305, 0.458], [-0.277, 0.460]], s * 0.262), paint, root, `innerWing_r${tag}`);
  }
  // Where the extensions are bolted on, their heads bright with wear.
  const both = (pts: readonly Vec3[]) => [...pts, ...flipX(pts)];
  const facing = (pts: readonly Vec3[], n: Vec3) => [...pts.map((): Vec3 => n), ...pts.map((): Vec3 => [-n[0], n[1], n[2]])];
  const all: [readonly Vec3[], Vec3][] = [
    [BOLTS.front.slice(0, 2), [0.35, 0.45, -0.8]], [BOLTS.front.slice(2), [0.25, 1, 0]], [BOLTS.rear.slice(0, 1), [0.5, 0.35, 0.8]], [BOLTS.rear.slice(1), [0.3, 1, 0]],
    [BOLTS.tail, [0, 0.12, -1]], [BOLTS.flap, [0, 0.3, -1]], [BOLTS.heel, [0, 0.1, 1]],
  ];
  root.add(boltsMesh(all.flatMap(([pts]) => both(pts)), all.flatMap(([pts, n]) => facing(pts, n)), MAT.steel, { size: 0.0085, kind: 'rivet', washer: false, name: 'plasticBolts' }));
}

/** A flat wall standing fore and aft at `x`, its outline in [z, y], 3 mm thick. */
function innerWall(outline: readonly (readonly [number, number])[], x: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.003, bevelEnabled: false });
  return g.rotateY(-Math.PI / 2).translate(x, 0, 0);
}

// Nose --------------------------------------------------------------------------

/** The lamps set in the nose and the grille between them. */
export function addFarm300Nose(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material, lensMat: THREE.MeshStandardMaterial): void {
  const [w, h] = [LAMP.w - 0.008, LAMP.h - 0.008];
  const bowls: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const lens = put(fluteLens(paddedSlab(w, h, 0.008, 0.008, false), lensMat, 'rect').translate(s * LAMP.x, LAMP.y, FACE_Z - 0.006), lensMat, root, s > 0 ? 'headlightLeft' : 'headlightRight');
    lens.userData.keep = true;
    for (const [dx, dy, bw, bh] of [[0, h / 2, w, 0.002], [0, -h / 2, w, 0.002], [w / 2, 0, 0.002, h], [-w / 2, 0, 0.002, h]]) bowls.push(box(bw + 0.003, bh + 0.003, 0.007, s * LAMP.x + dx, LAMP.y + dy, FACE_Z - 0.006, 0.0008)); // the reflector's bright rim
  }
  put(merged(bowls), MAT.alloy, root, 'lampRims');

  const grille = new THREE.Group();
  grille.name = 'grille';
  root.add(grille);
  // Diamond mesh in each slot, body-coloured, over the dark.
  const wires: THREE.BufferGeometry[] = [];
  for (const slot of SLOTS) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      for (const lean of [1, -1]) {
        const x = slot.x - slot.w / 2 + (slot.w * (i + 0.5)) / n;
        const half = Math.min(slot.w / n, slot.w / 2 - Math.abs(x)) * 0.96;
        wires.push(strip(rod([x - lean * half, slot.y - slot.h / 2, FACE_Z - 0.008], [x + lean * half, slot.y + slot.h / 2, FACE_Z - 0.008], 0.0016, 4)));
      }
    }
  }
  put(mergeGeometries(wires), paint, grille, 'grilleMesh');
  put(box(0.19, 0.086, 0.004, 0, 0.662, FACE_Z - 0.036), MAT.hole, grille, 'grilleHousing');
}

/** The bumper: one loop of tube round the lamps, two uprights down to a perforated skid plate under the nose, and its two hangers from the rack. */
export function addFarm300Bumper(root: THREE.Object3D, MAT: MatSet): void {
  const loop: Vec3[] = [[0.285, 0.742, 0.930], [0.285, 0.590, 0.936], [0.060, 0.574, 0.945], [-0.060, 0.574, 0.945], [-0.285, 0.590, 0.936], [-0.285, 0.742, 0.930]];
  const tubes = [
    bentTube(loop, 0.0115, { bend: 0.055, steps: 5, closed: true }),
    ...pair([[0.057, 0.742, 0.930], [0.057, 0.574, 0.946], [0.086, 0.446, 0.910], [0.100, 0.370, 0.880]], 0.0105, { bend: 0.05 }), // in behind the plate to the frame
    ...[1, -1].flatMap((s) => [[[0.146, 0.232, 0.738], [0.146, 0.570, 0.735], [0.108, 0.622, 0.702]], [[0.146, 0.232, 0.506], [0.146, 0.612, 0.512], [0.062, 0.770, 0.468]]].flatMap(([foot, knee, top]) =>
      [rod([s * foot[0], foot[1], foot[2]], [s * knee[0], knee[1] + 0.004, knee[2]], 0.011, 6), rod([s * knee[0], knee[1], knee[2]], [s * top[0], top[1], top[2]], 0.011, 6)])), // the frame's own uprights, which the wheels' arms hang on, in to its rails at the top
    ...pair([[0.262, 0.742, 0.930], [0.262, FRONT_RACK.y, FRONT_RACK.z1]], 0.008), // up to the rack's front rail
  ];
  put(merged(tubes), MAT.frame, root, 'bumper');
  // The skid plate: a sheet curling back under the frame, with a flange down each side and three rows of holes.
  const curl: [number, number][] = [[0.436, 0.923], [0.380, 0.925], [0.330, 0.911], [0.298, 0.878], [0.285, 0.860], [0.283, 0.760]];
  const sheet = new THREE.BufferGeometry();
  const pos: number[] = [];
  const idx: number[] = [];
  curl.forEach(([y, z], i) => {
    const half = 0.104 + 0.012 * Math.min(1, i / 3);
    for (const [x, back] of [[-half, 0.02], [-half + 0.006, 0], [half - 0.006, 0], [half, 0.02]]) pos.push(x, y + (i > 3 ? back : back * 0.3), z - (i > 3 ? 0 : back));
    if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  });
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sheet.setIndex(idx);
  const plate = sheet.toNonIndexed();
  plate.computeVertexNormals();
  put(plate, bothFaces(MAT.plastic), root, 'skidPlate');
}

/** What is dark inside: the lamps' bodies behind their glass, the skid plate's holes and the slots in the footboards. One mesh. */
export function addFarm300Dark(root: THREE.Object3D, MAT: MatSet): void {
  const holes: THREE.BufferGeometry[] = [];
  for (const [y, z, tip] of [[0.408, 0.9245, 0], [0.380, 0.9255, -0.12], [0.352, 0.9178, 0.27], [0.322, 0.9035, 0.75]]) {
    for (const x of [-0.06, 0, 0.06]) holes.push(new THREE.CircleGeometry(0.009, 10).rotateX(tip).translate(x, y - Math.sin(tip) * 0.0014, z + Math.cos(tip) * 0.0014));
  }
  for (const s of [1, -1]) {
    holes.push(box(LAMP.w + 0.012, LAMP.h + 0.012, 0.05, s * LAMP.x, LAMP.y, FACE_Z - 0.04)); // filling the hole round the glass
    for (let i = 0; i < 4; i++) holes.push(box(0.130, 0.0016, 0.009, s * 0.378, 0.3364, -0.112 - i * 0.026, 0.0004));
  }
  put(merged([...holes, grooveBacks()]), bothFaces(MAT.hole), root, 'darkParts');
}

// Racks -------------------------------------------------------------------------

/** A rack's bars lost to rust (`skip`) and the one left hanging (`hang`), by number: the barn find's (rustyDamage.ts planDamage). */
export interface BarDecay { skip?: readonly number[]; hang?: number | null }

/** One bar of a rack from `a` to `b`, unless it has rusted away; the one left hanging has broken at its middle and drops. */
function bar(i: number, a: Vec3, b: Vec3, r: number, decay: BarDecay | null | undefined): THREE.BufferGeometry[] {
  if (decay?.skip?.includes(i)) return [];
  if (decay?.hang !== i) return [rod(a, b, r, 7)];
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const past: Vec3 = [a[0] + (b[0] - a[0]) * 0.62, mid[1] - 0.09, a[2] + (b[2] - a[2]) * 0.62];
  return [rod(a, mid, r, 7), rod(mid, past, r, 7)];
}

/** The front rack's height, its tubes' middles: 1 cm above the real one's, which a girl sits on (rackAnchor, 0.84). */
export const FRONT_RACK = { y: 0.823, rear: 0.832, z0: 0.462, z1: 0.930, half: 0.366 };
/** The rear rack: the real one's bars low round the seat, and the deck its hoop is made up into, where the mug and the crate stand. */
export const REAR_RACK = { y: 0.802, z0: -0.462, z1: -0.935, half: 0.474, deck: 0.905, deckFrom: -0.800, deckTo: -0.985, deckHalf: 0.408 };

/** Its fitted kit's places: the spotlamps on the bumper's top tube ahead of the rack, the light bar's feet on the rack's outer bars, its wire tied along them. */
export const FARM300_KIT: KitFit = {
  spot: { y: 0.742, z: 0.942, rise: 0.066, back: 0.006 },
  rail: { x: 0.235, y: 0.8285, z: 0.9 },
  wire: [[0.235, 0.95, 0.85], [0.235, 0.8365, 0.76], [0.084, 0.8395, 0.61], [0.05, 0.93, 0.5]],
  lPlateY: 0.575, // on the tool box under the tail lamp
};

/** The racks in black tube, welded, on feet bolted through the plastic. */
export function addFarm300Racks(root: THREE.Object3D, MAT: MatSet, decay: { front?: BarDecay | null; rear?: BarDecay | null } | null | undefined): void {
  const F = FRONT_RACK;
  const R = REAR_RACK;
  const tubes: THREE.BufferGeometry[] = [];
  const beads: Vec3[] = [];
  // Front: the rail round it runs in at the back either side of the cowl; four bars fore and aft, one across, and a hoop at the front.
  const rail: Vec3[] = [
    [F.half, F.y, F.z1], [F.half, F.rear, F.z0 + 0.02], [0.250, F.rear, F.z0], [0.150, F.rear - 0.003, 0.600],
    [-0.150, F.rear - 0.003, 0.600], [-0.250, F.rear, F.z0], [-F.half, F.rear, F.z0 + 0.02], [-F.half, F.y, F.z1],
  ];
  tubes.push(bentTube(rail, 0.0125, { bend: 0.055, steps: 4, closed: true }));
  [-0.235, -0.080, 0.080, 0.235].forEach((x, k) => {
    const from: Vec3 = [x, F.rear - 0.004, Math.abs(x) > 0.15 ? 0.484 : 0.602];
    const to: Vec3 = [x, F.y - 0.002, F.z1];
    tubes.push(...bar(k + 1, from, to, 0.0085, decay?.front));
    if (!decay?.front?.skip?.includes(k + 1)) beads.push(...(Math.abs(x) > 0.15 ? [to] : [from, to])); // (not where the rail bends away)
  });
  tubes.push(rod([-F.half + 0.004, F.rear - 0.010, 0.700], [F.half - 0.004, F.rear - 0.010, 0.700], 0.0085, 7), ...[1, -1].map((s) => rod([s * 0.142, F.rear - 0.004, 0.588], [s * F.half, F.rear - 0.002, 0.600], 0.0085, 7)));
  const hoop: Vec3[] = [[0.300, F.y, F.z1 - 0.002], [0.300, F.y + 0.056, F.z1 - 0.006], [-0.300, F.y + 0.056, F.z1 - 0.006], [-0.300, F.y, F.z1 - 0.002]];
  tubes.push(bentTube(hoop, 0.0105, { bend: 0.035, steps: 4 }), rod([0, F.y, F.z1], [0, F.y + 0.056, F.z1 - 0.006], 0.009, 7));
  beads.push(hoop[0], hoop[3], [0, F.y + 0.004, F.z1]);
  for (const s of [1, -1]) for (const [x, y, z, top] of [[0.291, 0.7785, 0.600, 0.829], [0.235, 0.7645, 0.835, 0.8225]]) tubes.push(rod([s * x, top, z], [s * x, y - 0.004, z], 0.008, 7), box(0.036, 0.005, 0.036, s * x, y + 0.004, z, 0.0015)); // feet, on the plastic, each up into the bar over it

  // Rear: the bar across the back, a rail out round each side of the seat and back in beside it, bars between the two.
  for (const s of [1, -1]) {
    const side: Vec3[] = [[s * 0.300, R.y, R.z1], [s * 0.300, R.y, -0.500], [s * 0.345, R.y, R.z0], [s * 0.440, R.y, R.z0], [s * 0.488, R.y, -0.560], [s * R.half, R.y, R.z1]];
    tubes.push(bentTube(side, 0.0125, { bend: 0.055, steps: 3, closed: true })); // one tube, bent round its corners
    for (const z of [-0.585, -0.700, -0.822]) {
      tubes.push(rod([s * 0.300, R.y, z], [s * 0.482, R.y, z], 0.0085, 7));
      beads.push([s * 0.300, R.y, z], [s * 0.480, R.y, z]);
    }
    for (const [x, y, z] of [[0.360, 0.779, -0.700], [0.360, 0.774, -0.822]]) tubes.push(box(0.026, R.y - y, 0.012, s * x, (R.y + y) / 2, z), box(0.036, 0.005, 0.036, s * x, y + 0.002, z, 0.0015));
    tubes.push(bentTube([[s * 0.190, R.y, R.z1], [s * 0.190, 0.680, -0.925], [s * 0.180, 0.640, -0.840]], 0.0115, { bend: 0.06, steps: 4 })); // the stay down to the frame's end
  }
  tubes.push(rod([0.372, R.y, R.z1], [-0.372, R.y, R.z1], 0.0108, 8)); // its ends inside the side loops', so a shade thinner
  // Its hoop, on four posts, and the deck welded between it and a bar ahead of it.
  const d = R.deck;
  const w = R.deckHalf;
  const deck: Vec3[] = [[w, d, R.deckFrom], [w, d, R.deckTo], [-w, d, R.deckTo], [-w, d, R.deckFrom]];
  tubes.push(bentTube(deck, 0.0115, { bend: 0.05, steps: 4, closed: true }));
  for (const x of [w, 0.145, -0.145, -w]) {
    tubes.push(rod([x, R.y, R.z1], [x, d, R.z1 - 0.012], 0.0105, 7));
    if (Math.abs(x) === w) tubes.push(rod([x, R.y, -0.822], [x, d, -0.822], 0.0095, 7));
    beads.push([x, R.y + 0.008, R.z1]);
  }
  for (let i = 1; i < 3; i++) {
    const z = R.deckFrom + ((R.deckTo - R.deckFrom) * i) / 3;
    tubes.push(...bar(i, [-w, d, z], [w, d, z], 0.0085, decay?.rear));
    if (!decay?.rear?.skip?.includes(i)) beads.push([w, d, z], [-w, d, z]);
  }
  for (const x of [-0.145, 0.145]) tubes.push(rod([x, d - 0.004, R.deckFrom], [x, d - 0.004, R.deckTo], 0.0085, 7));
  tubes.push(...speedoStand());
  put(merged(tubes), MAT.frame, root, 'racks');
  const bead = strip(new THREE.IcosahedronGeometry(0.0125, 0)).scale(1, 0.85, 1);
  put(mergeGeometries(beads.map(([x, y, z]) => bead.clone().translate(x, y, z))), MAT.frame, root, 'rackWelds');

  // Where a girl can leave her wax jacket (items/slungCoat.ts): the top of the front hoop, over the bars it lies on.
  const mark = new THREE.Object3D();
  mark.name = 'frontRackTop';
  mark.position.set(0, F.y + 0.056 + 0.0105, F.z1 - 0.006);
  mark.userData = { depth: F.z1 - F.z0, lip: 0.056 };
  root.add(mark);
}

// Tail --------------------------------------------------------------------------

/** The tail: the lamp in its red housing, the tool box under it with its strap, and the drawbar and ball the farm has bolted below. */
export function addFarm300Tail(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const housing = paddedSlab(0.344, 0.086, 0.014, 0.05).translate(0, 0.718, -0.876);
  put(strip(housing), paint, root, 'tailHousing');
  put(strip(paddedSlab(0.176, 0.080, 0.016, 0.024)).translate(0, 0.716, -0.902), MAT.plastic, root, 'tailBezel');
  put(strip(paddedSlab(0.158, 0.062, 0.010, 0.012)).translate(0, 0.716, -0.911), MAT.tail, root, 'tailLens');
  // The tool box hangs under the deck on the left of the silencer, wider at its top.
  const box4 = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 0.93, 1, 4, 1).rotateY(Math.PI / 4).scale(0.226, 0.135, 0.200).translate(0.014, 0.608, -0.764);
  const flat = box4.toNonIndexed();
  flat.computeVertexNormals();
  put(strip(flat), paint, root, 'toolBox');
  put(merged([box(0.022, 0.062, 0.004, 0.014, 0.648, -0.8655, 0.001), box(0.030, 0.020, 0.008, 0.014, 0.626, -0.866, 0.002), box(0.2275, 0.005, 0.2015, 0.014, 0.652, -0.764, 0.001)]), MAT.plastic, root, 'toolBoxStrap');
  // The hitch: a plate on the frame's back cross-tube, clear below the box, a drawbar out from its foot and a ball.
  put(merged([
    box(0.150, 0.150, 0.014, 0, 0.440, -0.890), box(0.076, 0.018, 0.210, 0, 0.405, -0.990),
    rod([0.190, 0.460, -0.780], [0.070, 0.470, -0.885], 0.011, 7), rod([-0.190, 0.460, -0.780], [-0.070, 0.470, -0.885], 0.011, 7),
    rod([0.066, 0.495, -0.895], [0.030, 0.410, -1.040], 0.0075, 6), rod([-0.066, 0.495, -0.895], [-0.030, 0.410, -1.040], 0.0075, 6),
  ]), MAT.frame, root, 'hitch');
  put(merged([rod([0, 0.400, -1.075], [0, 0.440, -1.075], 0.012, 10), new THREE.SphereGeometry(0.024, 14, 10).translate(0, 0.460, -1.075)]), MAT.chrome, root, 'hitchBall');
}

// Seat, pegs --------------------------------------------------------------------

/** The rider's seat, one piece, the piping sewn round it raised out of the same cover. */
export function farm300Seat(): THREE.BufferGeometry {
  const seam = seatSeam();
  const piping = [seam, flipX(seam)].map((line) => sweepGeometry(line.map((p) => new THREE.Vector3(...p)), 0.0028, { radial: 5 }));
  return merged([seatGeometry(), ...piping]);
}

/** Where the ball of a driver's left foot goes: on her peg's teeth, her heel back over the slotted board. */
export const RIDER_FOOT: [number, number, number] = [0.385, 0.340, -0.012];

/** The pegs and the footboards behind them with their heel guards: where the rider's boots stay (`at`, a fixed point). */
export function addFarm300Pegs(root: THREE.Object3D, MAT: MatSet, at: Vec3 = [0.445, 0.325, -0.01]): void {
  const black = bothFaces(MAT.plastic);
  const steel: THREE.BufferGeometry[] = [];
  const frame: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const foot = put(heelGeometry(s).translate(-s * at[0], -at[1], -at[2]), black, root, s > 0 ? 'footwellLeft' : 'footwellRight');
    foot.position.set(s * at[0], at[1], at[2]);
    // The peg: a folded steel tread with teeth along both its edges, on an arm out from the frame.
    steel.push(box(0.200, 0.010, 0.052, s * 0.395, 0.325, -0.018, 0.002));
    for (let i = 0; i < 12; i++) for (const z of [-0.040, 0.004]) steel.push(new THREE.ConeGeometry(0.0055, 0.011, 4, 1, true).translate(s * (0.306 + i * 0.0162), 0.3345, z));
    frame.push(rod([s * 0.190, 0.302, -0.018], [s * 0.480, 0.316, -0.018], 0.011, 8), rod([s * 0.190, 0.302, -0.200], [s * 0.460, 0.322, -0.190], 0.009, 7), rod([s * 0.470, 0.318, -0.018], [s * 0.462, 0.322, -0.200], 0.008, 7));
  }
  put(merged(steel), MAT.steel, root, 'pegs');
  put(merged(frame), MAT.frame, root, 'pegArms');
}

// Engine ------------------------------------------------------------------------

/** The cast cases' outlines in [z, y], off the photos: the generator's on the left, the clutch's on the right. */
const LEFT_CASE: readonly (readonly [number, number])[] = [[0.150, 0.413], [0.131, 0.490], [0.100, 0.514], [0.054, 0.529], [0.010, 0.523], [-0.031, 0.552], [-0.073, 0.556], [-0.100, 0.529], [-0.104, 0.494], [-0.097, 0.459], [-0.112, 0.436], [-0.112, 0.375], [-0.074, 0.352], [0.015, 0.332], [0.092, 0.336], [0.131, 0.367]];
const RIGHT_CASE: readonly (readonly [number, number])[] = [[-0.170, 0.387], [-0.176, 0.470], [-0.160, 0.544], [-0.063, 0.554], [-0.019, 0.519], [0.044, 0.505], [0.089, 0.466], [0.098, 0.392], [0.064, 0.328], [-0.044, 0.323], [-0.142, 0.348]];

/** How far (z, y) is from the nearest edge of an outline. */
function edgeAway(outline: readonly (readonly [number, number])[], z: number, y: number): number {
  return Math.min(...outline.map(([az, ay], i) => {
    const [bz, by] = outline[(i + 1) % outline.length];
    const t = Math.min(1, Math.max(0, ((z - az) * (bz - az) + (y - ay) * (by - ay)) / ((bz - az) ** 2 + (by - ay) ** 2)));
    return Math.hypot(z - az - (bz - az) * t, y - ay - (by - ay) * t);
  }));
}

/** What shows of the engine through the open sides: the cases on its left with the black drive shaft along them, the clutch cover on its right, the barrel's fins. */
export function addFarm300Engine(engine: THREE.Object3D, barrel: THREE.Object3D, MAT: MatSet): void {
  const disc = (points: readonly (readonly number[])[], s: number, x: number, y: number, z: number, n = 22) => strip(toCreasedNormals(lathe(points, n), 0.7).rotateZ(-s * (Math.PI / 2)).translate(x, y, z));
  /** A cast case standing out from the engine's side at `x`, its outline in [z, y] off the photo, its edge bevelled. */
  const cast = (outline: readonly (readonly [number, number])[], s: number, x: number, deep: number) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-s * z, y))), { depth: deep, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelOffset: -0.007, bevelSegments: 1 });
    return strip(g.rotateY(s * (Math.PI / 2)).translate(s * x, 0, 0));
  };
  const bright: THREE.BufferGeometry[] = [
    // Left: the case round the generator with the reduction gear's hump, the bevel box and its flange at the front of the shaft, the drum and its flange at the back.
    cast(LEFT_CASE, 1, 0.100, 0.026),
    disc([[0.064, 0], [0.062, 0.014], [0.052, 0.022], [0.001, 0.022]], 1, 0.130, 0.388, 0.020), disc([[0.029, 0], [0.028, 0.012], [0.020, 0.018], [0.001, 0.018]], 1, 0.130, 0.527, -0.062, 14), disc([[0.030, 0], [0.029, 0.010], [0.001, 0.013]], 1, 0.130, 0.488, 0.045, 14),
    box(0.075, 0.122, 0.052, 0.135, 0.424, 0.212, 0.012), box(0.088, 0.138, 0.012, 0.135, 0.424, 0.180, 0.004), new THREE.CylinderGeometry(0.029, 0.033, 0.030, 14).rotateX(Math.PI / 2).translate(0.144, 0.394, 0.160),
    new THREE.CylinderGeometry(0.043, 0.047, 0.062, 18).rotateX(Math.PI / 2).translate(0.135, 0.392, -0.152), new THREE.CylinderGeometry(0.054, 0.054, 0.010, 18).rotateX(Math.PI / 2).translate(0.135, 0.392, -0.156),
    // Right: the case, and on it the big round clutch cover, stepped in the middle.
    cast(RIGHT_CASE, -1, 0.100, 0.024),
    disc([[0.080, 0], [0.079, 0.026], [0.071, 0.036], [0.050, 0.038], [0.048, 0.046], [0.001, 0.047]], -1, -0.128, 0.392, 0.015, 26), disc([[0.038, 0], [0.037, 0.022], [0.030, 0.026], [0.029, 0.012], [0.001, 0.012]], -1, -0.128, 0.480, -0.068, 16),
  ];
  put(merged([
    new THREE.CylinderGeometry(0.025, 0.025, 0.300, 16).rotateX(Math.PI / 2).translate(0.146, 0.394, 0.022), // the shaft's cover
    disc([[0.027, 0], [0.026, 0.014], [0.021, 0.018], [0.016, 0.018], [0.014, 0.012], [0.001, 0.012]], 1, 0.130, 0.456, -0.030, 16), // the starter's gear
    bootGeometry(0.085, 0.036, 0.046, 5).rotateX(-Math.PI / 2).translate(0.135, 0.388, -0.184), // the rubber boot behind the drum
    // What is behind and round it all, so that no daylight shows where the real one has its hoses, coils and ducts.
    box(0.030, 0.150, 0.110, 0.158, 0.605, 0.262), box(0.030, 0.150, 0.110, -0.158, 0.605, 0.262), box(0.226, 0.006, 0.150, 0, 0.838, 0.430), box(0.140, 0.240, 0.225, 0, 0.585, -0.028),
    box(0.110, 0.085, 0.100, 0, 0.912, 0.412), box(0.146, 0.004, 0.104, 0, 0.990, 0.412), // round the column under the grey cover, and the floor of the hollow the bars come up out of
  ]), MAT.rubber, engine, 'shaftCover');
  const heads: Vec3[] = [];
  for (const [z, y] of [[0.138, 0.480], [0.096, 0.505], [-0.100, 0.510], [-0.104, 0.380], [-0.060, 0.350], [0.100, 0.345]]) heads.push([0.133, y, z]);
  for (const [z, y] of [[-0.160, 0.470], [-0.120, 0.540], [-0.030, 0.524], [0.084, 0.450], [0.060, 0.338], [-0.130, 0.355]]) heads.push([-0.131, y, z]);
  for (const y of [0.460, 0.388]) heads.push([0.1725, y, 0.214]); // on the bevel box's face
  const inTo = (h: Vec3): Vec3 => { // each whole on the flat of its case, 18 mm in from the outline
    const outline = h[0] > 0 ? LEFT_CASE : RIGHT_CASE;
    const [cy, cz] = [0.440, h[0] > 0 ? 0.010 : -0.040];
    let [y, z] = [h[1], h[2]];
    for (let i = 0; i < 40 && edgeAway(outline, z, y) < 0.018; i++) [y, z] = [y + (cy - y) * 0.03, z + (cz - z) * 0.03];
    return [h[0] * 1.025, y, z];
  };
  heads.splice(0, 12, ...heads.slice(0, 12).map(inTo));
  bright.push(boltsMesh(heads, heads.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.engine, { size: 0.0125, kind: 'hex', washer: false }).geometry);
  put(merged(bright), MAT.engine, engine, 'engineCases');
  // The barrel's fins, closer than a gap apart, each a shade narrower towards its foot.
  const fins: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) fins.push(box(0.206 + 0.026 * Math.min(1, i / 5), 0.0042, 0.200 + 0.022 * Math.min(1, i / 5), 0, 0.006 + i * 0.0160, 0, 0.0016));
  put(merged(fins), MAT.engineDark, barrel, 'barrelFins');
}

/** The exhaust: down from the head's front, back along the right behind a black shield, to a plain black can beside the tool box. Each part of the can that comes off with it is named. */
export function addFarm300Exhaust(engine: THREE.Object3D, MAT: MatSet): void {
  const both = bothFaces(MAT.exhaust);
  put(bentTube([[-0.030, 0.660, 0.250], [-0.120, 0.600, 0.300], [-0.168, 0.490, 0.205], [-0.166, 0.585, 0.140], [-0.142, 0.600, -0.040], [-0.170, 0.574, -0.300], [-0.202, 0.574, -0.470], [-0.202, 0.574, -0.530]], 0.019, { bend: 0.07, steps: 4 }), MAT.exhaust, engine, 'exhaustPipe');
  put(sweepGeometry(fairLine([[-0.146, 0.541, 0.248], [-0.161, 0.518, 0.206], [-0.167, 0.549, 0.165], [-0.165, 0.586, 0.112], [-0.154, 0.599, 0.040], [-0.142, 0.604, -0.030], [-0.138, 0.604, -0.115]], 2).map((p) => new THREE.Vector3(...p)), (t: number) => 0.0255 - 0.006 * Math.max(0, 1 - t / 0.08), { radial: 9 }), MAT.frame, engine, 'pipeShield');
  const can = put(lathe([[0.020, 0.180], [0.040, 0.180], [0.052, 0.168], [0.056, 0.145], [0.056, -0.150], [0.051, -0.168], [0.042, -0.174], [0.040, -0.160], [0.020, -0.156]], 22).rotateX(Math.PI / 2), both, engine, 'silencer');
  can.position.set(-0.202, 0.574, -0.700);
  const joint = new THREE.Object3D();
  joint.name = 'exhaustJoint';
  joint.position.set(0, 0, 0.180);
  can.add(joint);
  const shieldMat = bothFaces(MAT.plastic);
  const shield = put(new THREE.CylinderGeometry(0.062, 0.062, 0.170, 14, 1, true, 0.4, 2.0), shieldMat, engine, 'silencerShield');
  shield.rotation.x = Math.PI / 2;
  shield.position.set(-0.202, 0.574, -0.660);
  const tip = put(lathe([[0.022, 0.016], [0.022, -0.014], [0.016, -0.014], [0.016, 0.016]], 14).rotateX(Math.PI / 2), both, engine, 'silencerTip');
  tip.position.set(-0.202, 0.574, -0.866);
  const baffle = put(new THREE.CircleGeometry(0.0165, 12), MAT.hole, engine, 'silencerBaffle');
  baffle.position.set(-0.202, 0.574, -0.856);
  baffle.rotation.y = Math.PI;
  const smoke = engine.getObjectByName('exhaustTip');
  smoke?.position.set(-0.202, 0.574, -0.900);
}

// Wheels ------------------------------------------------------------------------

/** How far out from the wheel's middle its hub's face stands, where the wheel nuts are: deep in the rim at the back. */
export const hubFace = (width: number, front: boolean): number => width / 2 - (front ? 0.052 : 0.112) + 0.014;

/**
 * A pressed-steel wheel, its axle along x and dished towards `side`: a wide rolled lip, a barrel, and a disc with a ring of round holes near its
 * edge, set just inside the lip at the front and deep in at the back.
 */
export function farm300Rim(rimR: number, width: number, side: number, front: boolean): { rim: THREE.BufferGeometry; dark: THREE.BufferGeometry; nuts: THREE.BufferGeometry } {
  const h = width / 2;
  const face = hubFace(width, front) - 0.014;
  const deep = front ? [rimR - 0.026, face + 0.006] : [rimR - 0.034, face + 0.008]; // where the barrel meets the disc: the back's narrows on its way in
  const rim = toCreasedNormals(lathe([
    [rimR + 0.014, -h * 0.84], [rimR - 0.012, -h * 0.56], [rimR - 0.022, Math.min(face - 0.004, h * 0.1)], [rimR - 0.020, h * 0.56],
    [rimR - 0.004, h * 0.70], [rimR + 0.014, h * 0.86], [rimR + 0.009, h * 0.91], [rimR - 0.001, h * 0.86], [rimR - 0.010, h * 0.72], [rimR - 0.021, h * 0.66],
    [deep[0], deep[1]], [deep[0] - 0.004, face], [0.092, face - 0.001], [0.082, face + 0.011], [0.074, face + 0.011], [0.067, face + 0.002], [0.036, face + 0.002], [0.034, face + 0.014], [0.001, face + 0.014],
  ], 28), 0.5);
  const dark: THREE.BufferGeometry[] = [];
  const holes = 14;
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2;
    const r = (deep[0] - 0.004 + 0.092) / 2;
    dark.push(new THREE.CircleGeometry(front ? 0.0088 : 0.0070, 10).rotateX(-Math.PI / 2).translate(Math.sin(a) * r, face + 0.0010, Math.cos(a) * r));
  }
  const nuts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    nuts.push(new THREE.CylinderGeometry(0.0085, 0.0095, 0.016, 6).translate(Math.sin(a) * 0.052, face + 0.009, Math.cos(a) * 0.052));
  }
  dark.push(lathe([[0.026, face + 0.012], [0.025, face + 0.034], [0.018, face + 0.040], [0.001, face + 0.040]], 14)); // the black cap over the axle's nut
  const out = { rim: strip(rim), dark: merged(dark), nuts: merged(nuts) };
  for (const g of [out.rim, out.dark, out.nuts]) g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return out;
}

/** Lays a strip of tape `w` by `l` on the seat's own top at (x, z), turned by `turn`, `up` metres over the last. */
export function onSeat(seat: THREE.Object3D): (w: number, l: number, x: number, z: number, turn: number, up?: number) => THREE.BufferGeometry[] {
  seat.updateWorldMatrix(true, true);
  return (w, l, x, z, turn, up = 0) => {
    const g = laid([w, l], seat, [x, 1.3, z], [0, -1, 0], [Math.cos(turn), 0, Math.sin(turn)], [2, 5]);
    return g ? [strip(g.translate(0, up - 0.0008, 0))] : [];
  };
}

// Decals ------------------------------------------------------------------------

/** How a patch shows its decal: the part of the picture's height it takes, from the bottom up, and how far it leans forwards for its height. */
interface Cut { crop?: readonly [number, number]; slant?: number }

/** A patch `size` metres laid onto a surface, 2 mm off it: `from` a point ahead of its middle, looking `way`, `across` the direction its words run. Null where it would hang over an edge. */
function laid(size: readonly [number, number], onto: THREE.Object3D, from: Vec3, way: Vec3, across: Vec3, steps: readonly [number, number], { crop: [v0, v1] = [0, 1], slant = 0 }: Cut = {}): THREE.BufferGeometry | null {
  const dir = new THREE.Vector3(...way).normalize();
  const u = new THREE.Vector3(...across).normalize();
  const v = new THREE.Vector3().crossVectors(u, dir).normalize();
  const ray = new THREE.Raycaster();
  const g = new THREE.PlaneGeometry(...size, ...steps);
  const { position: pos, uv } = g.attributes;
  for (let i = 0; i < pos.count; i++) {
    const at = new THREE.Vector3(...from).addScaledVector(u, pos.getX(i) + slant * pos.getY(i)).addScaledVector(v, pos.getY(i));
    ray.set(at, dir);
    const hit = ray.intersectObject(onto, false)[0];
    if (!hit) return null;
    pos.setXYZ(i, hit.point.x - dir.x * 0.002, hit.point.y - dir.y * 0.002, hit.point.z - dir.z * 0.002);
    uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  }
  g.computeVertexNormals();
  return g;
}

/** How big a decal is, from the mesh the kit made. */
function sizeOf(decal: THREE.Mesh): [number, number] {
  decal.geometry.computeBoundingBox();
  const size = decal.geometry.boundingBox?.getSize(new THREE.Vector3());
  if (!size) throw new TypeError('farm300Body: a decal with no size');
  return [size.x, size.y];
}

/**
 * Its lettering: the maker and the model on the tank's sides and the maker again on the tail (one sheet, cut below the first line), the
 * engine's size on the side covers, the drive on the cowl's face and the white bands running up the rear mudguards.
 */
export function addFarm300Decals(root: THREE.Object3D): void {
  const find = (name: string) => root.getObjectsByProperty('name', name);
  const clear = 'rgba(0,0,0,0)';
  root.updateWorldMatrix(true, true);
  const stick = (name: string, decal: THREE.Mesh, geos: readonly (THREE.BufferGeometry | null)[]) => {
    const on = geos.flatMap((g) => (g ? [g] : []));
    if (!on.length) return;
    decal.geometry = mergeGeometries(on);
    decal.name = name;
    root.add(decal);
  };
  const sides = [1, -1];
  const badge = decalMesh('badge', { maker: MAKER_FOR.farm300, model: 'Farm 300' }, { width: 0.210 });
  const tail = laid([0.130, 0.0325], find('rearPanel')[0], [0.345, 0.728, -1.2], [0, 0, 1], [-1, 0, 0], [4, 2], { crop: [0.29, 0.957] });
  stick('badge', badge, [...sides.map((s) => laid(sizeOf(badge), find('tank')[0], [s * 0.6, 0.762 + 0.18, 0.188], [-s, -0.3, 0], [0, 0, -s], [8, 4])), tail]);
  const digits: Cut = { crop: [0.18, 0.76], slant: 0.22 }; // the middle of the sheet, spread to the real one's broad figures
  const size = decalMesh('number', { text: '300', ground: clear, ink: '#f4f4f0' }, { width: 0.112 });
  stick('sizeDecal', size, sides.map((s) => laid([0.108, 0.038], find('sidePanel')[s > 0 ? 0 : 1], [s * 0.6, 0.612, -0.240], [-s, 0, 0], [0, 0, -s], [5, 2], digits)));
  const drive = decalMesh('number', { text: '4x4', ground: clear, ink: '#f4f4f0' }, { width: 0.100 });
  stick('driveDecal', drive, [laid([0.108, 0.044], find('frontPanel')[0], [0, 0.893, 0.900], [0, -0.09, -1], [1, 0, 0], [4, 2], digits),
    laid([0.046, 0.016], find('shaftCover')[0], [0.6, 0.394, 0.022], [-1, 0, 0], [0, 0, -1], [1, 2], digits)]); // (small on the shaft's cover too)
  const bands = decalMesh('stripes', { colours: ['#f2eee4', '#f2eee4', '#f2eee4'] }, { width: 0.300 });
  stick('bands', bands, sides.map((s) => laid([0.300, 0.062], find('rearPanel')[0], [s * 0.392, 0.695 + 0.4, -0.375 + 0.4], [0, -1, -1], [0, 1, -1], [12, 2])));
}
