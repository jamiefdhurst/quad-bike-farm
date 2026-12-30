// After a Yamaha YFM660F Grizzly.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { boltsMesh } from '../world/kits/fixings.ts';
import { bentTube, bootGeometry, lathe, rod, sweepGeometry } from './quadGeometry.ts';
import { decalMesh, MAKER_FOR } from './detail/decals.ts';
import { bevelBox, paddedSlab, type Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { bothFaces, fairLine, fairNet, netSkin, otherSide, type Net } from './detail/plastics.ts';
import type { KitFit } from './kitFit.ts';
import { bar, box, cast, curledSheet, disc, flipX, archSide, laid, merged, pair, put, sizeOf, strip, type BarDecay } from './quadPieces.ts';
import {
  archLining,
  BOARD, LAMP, cowlGeometry, dashCoverGeometry, dashCowlGeometry, frontFenderGeometry, frontPanelGeometry, grooveBacks, lampBowls, rearFenderGeometry, rearPanelGeometry, seatGeometry, seatSeam, sideAt, sidePanelGeometry,
  tankGeometry, trayGeometry, TANK_CAP,
} from './bruinDeck.ts';

// What stands on and round the Bruin's plastics (#2332): the lamps deep in its nose and the grille between them, the bumper, the racks, the tail, the
// footwells and the engine's cases. Each is placed by its marks in the photos the plastics were measured from (bruinDeck.ts). Pieces of one
// material are made as one mesh, as the quad has a draw budget to keep to.

// Plastics -----------------------------------------------------------------------

/** A plain plate where nobody sees its edges: no bevel to pay for. */
const plate = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => strip(new THREE.BoxGeometry(w, h, d)).translate(x, y, z);

/** The painted mouldings and the black ones under and between them. `paint` is drawn both sides. */
export function addBruinPlastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const black = bothFaces(MAT.plastic);
  put(merged([frontPanelGeometry(), cowlGeometry()]), paint, root, 'frontPanel');
  put(rearPanelGeometry(), paint, root, 'rearPanel');
  put(tankGeometry(), paint, root, 'tank');
  const walls: THREE.BufferGeometry[] = [lampBowls(), dashCoverGeometry(), dashCowlGeometry()];
  const dark: THREE.BufferGeometry[] = [grooveBacks()];
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(frontFenderGeometry(s), paint, root, `flare_f${tag}`);
    put(rearFenderGeometry(s), paint, root, `flare_r${tag}`);
    put(merged([sidePanelGeometry(s), ...sideRibs(s)]), black, root, 'sidePanel');
    // The wheel arches' inner walls, up under the paint from the shields to the nose and the tail.
    walls.push(
      archSide([[0.255, 0.400], [0.268, 0.690], [0.300, 0.770], [0.350, 0.840], [0.430, 0.872], [0.560, 0.872], [0.740, 0.832], [0.800, 0.800], [0.800, 0.680], [0.740, 0.580], [0.600, 0.540], [0.420, 0.440]], s * 0.255),
      archSide([[-0.215, 0.400], [-0.190, 0.660], [-0.215, 0.735], [-0.310, 0.764], [-0.500, 0.800], [-0.600, 0.832], [-0.912, 0.822], [-0.922, 0.738], [-0.700, 0.560], [-0.400, 0.440]], s * 0.225),
    );
    walls.push(archLining(s));
    dark.push(...sideSlots(s));
    // Between the shield behind the front wheel and the side cover, and under the crack between the tank and the mudguard: dark, not daylight.
    dark.push(plate(0.010, 0.400, 0.130, s * 0.218, 0.575, 0.257), plate(0.050, 0.420, 0.030, s * 0.244, 0.575, 0.305));
    // The same behind: from the engine's cases up behind the side cover to the seat, across to the shield ahead of the wheel, and under the footboard's inner corners.
    dark.push(plate(0.010, 0.440, 0.130, s * 0.198, 0.585, -0.215), plate(0.060, 0.375, 0.010, s * 0.232, 0.5625, -0.250));
    dark.push(plate(0.050, 0.008, 0.090, s * 0.235, 0.384, 0.255), plate(0.050, 0.008, 0.070, s * 0.235, 0.384, -0.245));
    walls.push(pickSide(netSkin(fairNet(VALLEY, { along: 1, across: 1 })), s));
    dark.push(plate(0.006, 0.130, 0.170, s * 0.162, 0.820, -0.080)); // where the tank, the seat and the side cover meet
    // What shows between the engine's cases and the side cover: nothing you can see through.
    dark.push(plate(0.012, 0.330, 0.470, s * 0.176, 0.535, 0.005));
  }
  dark.push(plate(0.280, 0.004, 0.120, 0, 0.872, 0.500)); // under the dash cover
  dark.push(plate(0.316, 0.125, 0.006, 0, 0.745, 0.895).translate(0, -0.745, -0.895).rotateX(-0.36).translate(0, 0.742, 0.912)); // behind the grille
  put(merged(walls), black, root, 'innerWings');
  dark.push(lathe([[0.074, -0.014], [0.074, -0.001], [0.067, 0.004], [0.036, 0.003]], 18).rotateX(TANK_CAP.lean).translate(0, TANK_CAP.y, TANK_CAP.z)); // the black ring its filler cap stands in
  put(merged(dark), bothFaces(MAT.hole), root, 'darkParts');
  // Where the mudguards are bolted to the shields, a bright head at each foot, and the black shields' own.
  const heads: Vec3[] = [[0.470, 0.617, 0.2645], [0.300, 0.620, 0.2655], [0.520, 0.620, -0.2335], [0.310, 0.620, -0.2125]];
  const looks: Vec3[] = [[0, 0, -1], [0, 0, -1], [0, 0, 1], [0, 0, 1]];
  root.add(boltsMesh([...heads, ...flipX(heads)], [...looks, ...looks], MAT.steel, { size: 0.010, kind: 'rivet', washer: false, name: 'plasticBolts' }));
}

/** The four cooling slots in the front of each side cover, as [z, y] down the middle of each, and their half-widths. They follow the cover's curve. */
const SLOTS: readonly (readonly [number, number][])[] = [
  [[0.206, 0.752], [0.196, 0.710], [0.192, 0.668]], [[0.158, 0.754], [0.143, 0.712], [0.136, 0.676]], [[0.110, 0.754], [0.091, 0.716], [0.082, 0.684]], [[0.068, 0.746], [0.046, 0.714], [0.035, 0.692]],
];
const SLOT_HALF = 0.0115;

/** The sheet under the crack between the tank and the front mudguard, front to back, from under the one out to under the other. */
const VALLEY: Net = [
  [[0.150, 0.744, 0.292], [0.205, 0.748, 0.292], [0.262, 0.750, 0.300]], [[0.150, 0.790, 0.350], [0.200, 0.792, 0.350], [0.262, 0.796, 0.352]],
  [[0.140, 0.838, 0.430], [0.190, 0.840, 0.430], [0.250, 0.850, 0.440]], [[0.110, 0.848, 0.560], [0.150, 0.850, 0.560], [0.220, 0.856, 0.560]],
];
const pickSide = (g: THREE.BufferGeometry, s: number): THREE.BufferGeometry => (s > 0 ? g : otherSide(g));

const onSide = (s: number, z: number, y: number, out: number): Vec3 => [s * (sideAt(z, y)[0] + out), y, z];

/** The dark of one side's slots, a millimetre proud of the cover, between the ribs. */
function sideSlots(s: number): THREE.BufferGeometry[] {
  return SLOTS.map((line) => {
    const fine = fairLine(line.map(([z, y]): Vec3 => [0, y, z]), 4);
    const pos: number[] = [];
    for (let i = 1; i < fine.length; i++) {
      const q = [fine[i - 1], fine[i]].flatMap(([, y, z]) => [onSide(s, z - SLOT_HALF, y, 0.0012), onSide(s, z + SLOT_HALF, y, 0.0012)]);
      for (const k of s > 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]) pos.push(...q[k]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  });
}

/** The raised ribs round them and the brow over them that runs back along the cover. */
function sideRibs(s: number): THREE.BufferGeometry[] {
  const run = (line: readonly (readonly [number, number])[], r: number, steps = 2) => strip(sweepGeometry(fairLine(line.map(([z, y]): Vec3 => onSide(s, z, y, 0.0015)), steps).map((p) => new THREE.Vector3(...p)), r, { radial: 5 }));
  const ribs = SLOTS.flatMap((line, i) => {
    const edge = (d: number) => line.map(([z, y]): [number, number] => [z + d, y]);
    return i === 0 ? [run(edge(SLOT_HALF + 0.003), 0.0035), run(edge(-SLOT_HALF - 0.003), 0.0035)] : [run(edge(-SLOT_HALF - 0.003), 0.0035)];
  });
  const brow: [number, number][] = [[0.222, 0.768], [0.150, 0.772], [0.090, 0.768], [0.030, 0.750], [-0.030, 0.738], [-0.100, 0.746], [-0.158, 0.752]];
  const sill: [number, number][] = [[0.214, 0.655], [0.120, 0.665], [0.022, 0.682]];
  return [...ribs, run(brow, 0.0045), run(sill, 0.0045)];
}

// Nose --------------------------------------------------------------------------

/** How far the grille leans back at its top. */
const GRILLE_LEAN = 0.36;
/** A point on the grille's face: how far down it from its top edge, and how far out from it. */
const onGrille = (down: number, out: number): [number, number] => [0.812 - down * Math.cos(GRILLE_LEAN) + out * Math.sin(GRILLE_LEAN), 0.905 + down * Math.sin(GRILLE_LEAN) + out * Math.cos(GRILLE_LEAN)];

/** The lamps at the bottom of their black bowls, the grille's upright slats between them with the maker's badge, and the black panel below. */
export function addBruinNose(root: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material): void {
  const rims: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    // A round lens cut in facets, as the real one's reflector shows through it.
    const glass = lathe([[LAMP.r, 0], [LAMP.r * 0.86, 0.006], [LAMP.r * 0.52, 0.011], [LAMP.r * 0.18, 0.013], [0.0005, 0.013]], 18).rotateX(Math.PI / 2).toNonIndexed();
    glass.computeVertexNormals();
    const lens = put(strip(glass).translate(s * LAMP.x, LAMP.y, LAMP.z), lensMat, root, s > 0 ? 'headlightLeft' : 'headlightRight');
    lens.userData.keep = true;
    rims.push(new THREE.TorusGeometry(LAMP.r + 0.001, 0.0028, 5, 22).translate(s * LAMP.x, LAMP.y, LAMP.z + 0.001));
  }
  put(merged(rims), MAT.alloy, root, 'lampRims');

  const grille = new THREE.Group();
  grille.name = 'grille';
  root.add(grille);
  const slats: THREE.BufferGeometry[] = [];
  const slab = (w: number, h: number, d: number, x: number, down: number, out: number, c = 0.003) => {
    const [y, z] = onGrille(down, out);
    return strip(bevelBox(w, h, d, c)).rotateX(-GRILLE_LEAN).translate(x, y, z);
  };
  const wire = (w: number, x: number, i: number) => {
    const [y, z] = onGrille(0.030 + i * 0.028, -0.012);
    return strip(new THREE.BoxGeometry(w, 0.003, 0.006)).rotateX(-GRILLE_LEAN).translate(x, y, z);
  };
  for (const s of [1, -1]) {
    slats.push(slab(0.040, 0.138, 0.016, s * 0.064, 0.072, 0.004, 0.005), slab(0.024, 0.138, 0.014, s * 0.143, 0.072, 0));
    for (let i = 0; i < 4; i++) slats.push(wire(0.050, s * 0.108, i));
  }
  for (let i = 0; i < 4; i++) slats.push(wire(0.090, 0, i));
  slats.push(slab(0.310, 0.014, 0.018, 0, 0.004, -0.004), strip(new THREE.PlaneGeometry(0.310, 0.018)).rotateX(-GRILLE_LEAN).translate(0, ...onGrille(0.146, 0.010))); // (its bottom rail a face alone: the headlamps' light starts behind it and lit its top)
  const [by, bz] = onGrille(0.058, 0);
  slats.push(strip(new THREE.CylinderGeometry(0.027, 0.029, 0.014, 22)).rotateX(Math.PI / 2 - GRILLE_LEAN).translate(0, by, bz)); // what the badge is on
  // Below it the black panel over the radiator, drawn in at its foot.
  slats.push(strip(paddedSlab(0.300, 0.100, 0.016, 0.020)).rotateX(0.30).translate(0, 0.622, 0.936), box(0.260, 0.150, 0.060, 0, 0.660, 0.850));
  put(merged(slats), MAT.plastic, grille, 'grilleSlats');
  const badge = decalMesh('badge', { maker: MAKER_FOR.bruin }, { width: 0.046, name: 'badge' });
  const [y, z] = onGrille(0.058, 0.0078);
  badge.position.set(0, y, z);
  badge.rotation.x = -GRILLE_LEAN;
  root.add(badge);
}

/** The bumper: two satin curved uprights from the rack's blocks down past the grille to the frame, a bright bar across them, and the black brackets that hold it. */
export const BUMPER = { x: 0.165, y: 0.705, z: 0.9655, r: 0.0150, low: 0.592, endX: 0.385, top: [0.880, 0.915], foot: [0.462, 0.866] } as const;

export function addBruinBumper(root: THREE.Object3D, MAT: MatSet): void {
  const B = BUMPER;
  const upright: Vec3[] = [[B.x, B.top[0], B.top[1]], [B.x, 0.800, 0.946], [B.x, B.y, B.z - 0.003], [B.x, 0.630, 0.960], [B.x, 0.555, 0.930], [B.x, B.foot[0], B.foot[1]]];
  put(merged([...pair(upright, 0.0165, { bend: 0.06, steps: 3 }), rod([-B.x, B.low, B.z - 0.014], [B.x, B.low, B.z - 0.014], 0.0115, 10)]), MAT.alloy, root, 'bumperUprights');
  put(rod([-B.endX, B.y, B.z], [B.endX, B.y, B.z], B.r, 12), MAT.alloy, root, 'bumperBar');
  const black: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    // A bracket on each upright holds both bars; an arm runs from its foot out and up to the cap on the top bar's end, and a stay from there in to the frame.
    black.push(strip(bevelBox(0.046, 0.158, 0.046, 0.008)).rotateX(-0.05).translate(s * B.x, 0.652, B.z - 0.004));
    black.push(strip(bevelBox(0.044, 0.062, 0.050, 0.010)).translate(s * (B.endX - 0.004), B.y - 0.006, B.z - 0.004));
    black.push(bentTube([[s * (B.x + 0.012), 0.594, B.z - 0.006], [s * 0.330, 0.640, 0.958], [s * (B.endX - 0.006), B.y - 0.016, B.z - 0.010]], 0.0165, { bend: 0.08, steps: 3 }));
    black.push(bentTube([[s * (B.endX - 0.004), B.y, B.z - 0.012], [s * 0.396, 0.706, 0.900], [s * 0.250, 0.690, 0.775]], 0.0110, { bend: 0.05, steps: 3 }));
    black.push(rod([s * B.x, B.foot[0] + 0.004, B.foot[1]], [s * 0.1725, 0.449, 0.842], 0.012, 7));
  }
  put(merged(black), MAT.plastic, root, 'bumperBlocks');
  // What the suspension's arms turn on: a plate inside each pair of bosses, on a web out to the frame's lower rail (0.2, 0.3).
  put(merged([1, -1].flatMap((s) => [0.62, -0.62].flatMap((z) => [0.11, -0.11].flatMap((d) => {
    const y = z + d > 0.7 ? 0.318 : 0.302;
    return [plate(0.012, 0.176, 0.056, s * 0.134, 0.310, z + d), plate(0.072, 0.014, 0.050, s * 0.168, y, z + d)];
  })))), MAT.frame, root, 'armBrackets');
  put(curledSheet([[0.472, 0.890], [0.420, 0.930], [0.360, 0.946], [0.308, 0.925], [0.286, 0.860], [0.284, 0.540]], (i) => 0.150 + 0.020 * Math.min(1, i / 3)), bothFaces(MAT.plastic), root, 'skidPlate'); // under the frame's nose
  root.add(boltsMesh([1, -1].flatMap((s): Vec3[] => [[s * B.x, 0.678, B.z + 0.020], [s * B.x, 0.622, B.z + 0.022], [s * (B.endX - 0.004), B.y - 0.006, B.z + 0.021]]), [0, 0, 1], MAT.chrome, { size: 0.011, kind: 'hex', washer: false, name: 'bumperBolts' }));
}

// Racks -------------------------------------------------------------------------

/** The front rack: its tubes' middles at the front and at the back, how far it reaches, and its bars. Its top is 7 cm over the fixed point a girl sits on it by (RACK_PERCH). */
export const FRONT_RACK = { y: 0.895, rear: 0.930, z0: 0.488, z1: 0.955, half: 0.362, r: 0.0125 } as const;
/** The rear rack: 2 cm above the real one's, as a mug and a crate stand on it at a fixed height. */
export const REAR_RACK = { y: 0.9225, front: 0.908, z0: -0.535, z1: -1.0925, half: 0.520, r: 0.0125, lip: 0.966 } as const;
/** How far below its fixed point a girl sits on the front rack (up, so less than nothing): on its bars, which are the real one's height. */
export const RACK_PERCH = { drop: -(FRONT_RACK.y + 0.012 - 0.853) };

/** Its fitted kit's places: the spotlamps on the bumper's bar, the light bar's feet on the rack's outer slats, its wire tied along one. */
export const BRUIN_KIT: KitFit = {
  spot: { y: BUMPER.y, z: BUMPER.z + 0.004, rise: 0.138, back: 0.010 }, // over the headlamps, ahead of the rack
  rail: { x: 0.190, y: FRONT_RACK.y + 0.0155, z: 0.900 },
  wire: [[0.190, 0.955, 0.850], [0.190, 0.9185, 0.760], [0.190, 0.9255, 0.665], [0.060, 0.950, 0.470]],
};

/** The racks in matt black tube with flat slats fore and aft, on brackets bolted through the plastic. */
export function addBruinRacks(root: THREE.Object3D, MAT: MatSet, rackMat: THREE.Material, decay: { front?: BarDecay | null; rear?: BarDecay | null } | null | undefined): void {
  const F = FRONT_RACK;
  const R = REAR_RACK;
  const tubes: THREE.BufferGeometry[] = [];
  const beads: Vec3[] = [];
  const mirrored = (half: readonly Vec3[]): Vec3[] => [...half, ...flipX(half).reverse()];
  const frontY = (z: number) => F.y + (F.rear - F.y) * Math.min(1, Math.max(0, (F.z1 - 0.1 - z) / (F.z1 - 0.1 - F.z0)));
  // Front: a rail right round it, its sides rising as they run back either side of the cowl.
  tubes.push(bentTube(mirrored([[F.half, F.y, F.z1], [F.half, F.y + 0.004, 0.830], [F.half - 0.008, F.rear, F.z0], [0.212, F.rear, F.z0], [0.182, frontY(0.620), 0.622]]), F.r, { bend: 0.055, steps: 3, closed: true, radial: 7 }));
  for (let i = 1; i <= 5; i++) {
    const z = 0.672 + (i - 1) * 0.0545;
    const y = frontY(z);
    tubes.push(...bar(i, [-F.half + 0.002, y, z], [F.half - 0.002, y, z], 0.0085, decay?.front));
    if (!decay?.front?.skip?.includes(i)) beads.push([F.half - 0.003, y, z], [-F.half + 0.003, y, z]);
  }
  const slat = (x: number, w: number, a: readonly [number, number], b: readonly [number, number]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return strip(bevelBox(w, 0.006, long, 0.0015)).rotateX(Math.atan2(a[0] - b[0], b[1] - a[1])).translate(x, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  };
  for (const s of [1, -1]) {
    tubes.push(slat(s * 0.190, 0.040, [frontY(0.625) + 0.011, 0.625], [frontY(0.830) + 0.011, 0.830]), slat(s * 0.190, 0.040, [F.y + 0.0118, 0.826], [F.y + 0.0118, F.z1]));
    // Its two feet at the back, on the mudguards beside the cowl.
    tubes.push(rod([s * 0.330, F.rear, 0.500], [s * 0.330, 0.890, 0.520], 0.0085, 7), box(0.040, 0.005, 0.040, s * 0.330, 0.8935, 0.522, 0.0015));
  }
  tubes.push(bentTube([[0.105, frontY(0.622), 0.622], [0.100, 0.968, 0.618], [-0.100, 0.968, 0.618], [-0.105, frontY(0.622), 0.622]], 0.0095, { bend: 0.035, steps: 3, radial: 7 })); // the grab hoop ahead of the cowl

  // Rear: a rail round the back and out over the mudguards, in beside the seat and across behind it.
  tubes.push(bentTube(mirrored([[0.440, R.y, R.z1], [R.half, R.y, -0.980], [0.500, R.y, -0.740], [0.405, R.front, R.z0], [0.300, R.front, R.z0], [0.258, R.y - 0.004, -0.742]]), R.r, { bend: 0.055, steps: 3, closed: true, radial: 7 }));
  for (let i = 1; i <= 3; i++) {
    const z = -0.840 - (i - 1) * 0.0875;
    const w = i === 3 ? R.half - 0.026 : 0.500 + (R.half - 0.500) * ((-0.740 - z) / 0.240);
    tubes.push(...bar(i, [-w, R.y + 0.002, z], [w, R.y + 0.002, z], 0.0085, decay?.rear));
    if (!decay?.rear?.skip?.includes(i)) beads.push([w - 0.002, R.y + 0.002, z], [-w + 0.002, R.y + 0.002, z]);
  }
  for (const s of [1, -1]) {
    tubes.push(slat(s * 0.190, 0.040, [R.y + 0.0095, -1.090], [R.y + 0.0095, -0.742]));
    const [post, side]: [Vec3, Vec3] = [[s * 0.440, 0.884, -0.640], [s * 0.470, 0.884, -0.860]];
    tubes.push(rod([s * 0.452, R.front + 0.006, -0.640], post, 0.0085, 7), box(0.040, 0.005, 0.040, post[0], 0.8895, post[2], 0.0015));
    tubes.push(rod([s * 0.507, R.y, -0.860], [s * 0.490, 0.878, -0.860], 0.0085, 7), box(0.036, 0.005, 0.040, 0, 0, 0, 0.0015).rotateX(-0.28).rotateZ(-s * 0.16).translate(side[0] + s * 0.016, 0.8805, side[2]));
    tubes.push(bentTube([[s * 0.200, R.y, R.z1 + 0.002], [s * 0.200, 0.745, -0.992], [s * 0.195, 0.655, -0.950], [s * 0.190, 0.590, -0.817]], 0.0105, { bend: 0.05, steps: 3, radial: 6 })); // the stay down to the frame's end, round the tail
  }
  tubes.push(bentTube([[0.400, R.y, R.z1], [0.385, R.lip, R.z1 + 0.004], [-0.385, R.lip, R.z1 + 0.004], [-0.400, R.y, R.z1]], 0.0095, { bend: 0.035, steps: 3, radial: 7 })); // the hoop along its back edge
  put(merged(tubes), rackMat, root, 'racks');
  const bead = strip(new THREE.OctahedronGeometry(0.0125, 0)).scale(1, 0.85, 1);
  put(mergeGeometries(beads.map(([x, y, z]) => bead.clone().translate(x, y, z))), rackMat, root, 'rackWelds');

  // The two black blocks on the front rail that the bumper's uprights hang from, bolted through it.
  put(merged([1, -1].map((s) => strip(bevelBox(0.090, 0.066, 0.070, 0.010)).translate(s * BUMPER.x, F.y - 0.013, F.z1 - 0.022))), MAT.plastic, root, 'rackBlocks');
  root.add(boltsMesh([1, -1].flatMap((s): Vec3[] => [-0.028, 0.028].map((d): Vec3 => [s * BUMPER.x + d, F.y + 0.021, F.z1 - 0.022])), [0, 1, 0], MAT.chrome, { size: 0.012, kind: 'hex', washer: false, name: 'rackBlockBolts' }));

  // Where a girl can leave her wax jacket (items/slungCoat.ts): the front rail.
  const mark = new THREE.Object3D();
  mark.name = 'frontRackTop';
  mark.position.set(0, F.y + F.r, F.z1);
  mark.userData = { depth: F.z1 - 0.622, lip: 0 };
  root.add(mark);
}

// Tail --------------------------------------------------------------------------

/** The tail lamp on the painted face, in its black housing, and the hitch: a plate on the frame's end, a drawbar out from its foot and a ball. */
export function addBruinTail(root: THREE.Object3D, MAT: MatSet): void {
  put(merged([paddedSlab(0.150, 0.096, 0.040, 0.016).translate(0, 0.790, -0.955)]), MAT.plastic, root, 'tailPanel');
  put(strip(paddedSlab(0.122, 0.068, 0.014, 0.010)).translate(0, 0.790, -0.979), MAT.tail, root, 'tailLamp');
  put(merged([
    box(0.160, 0.170, 0.014, 0, 0.450, -0.900), box(0.076, 0.018, 0.200, 0, 0.405, -0.990),
    ...pair([[0.195, 0.480, -0.780], [0.150, 0.480, -0.840], [0.072, 0.480, -0.897]], 0.011, { bend: 0.03 }), ...pair([[0.070, 0.500, -0.905], [0.030, 0.412, -1.040]], 0.0075),
  ]), MAT.frame, root, 'hitch');
  put(merged([rod([0, 0.400, -1.075], [0, 0.440, -1.075], 0.012, 10), new THREE.SphereGeometry(0.024, 14, 10).translate(0, 0.460, -1.075)]), MAT.chrome, root, 'hitchBall');
}

// Seat, footwells ----------------------------------------------------------------

/** Part of the one long seat, with the piping sewn along the edge of its top: the part that lifts off, or (`back`) the part a girl sits on behind you. */
export function bruinSeat(back: boolean): THREE.BufferGeometry {
  const seam = seatSeam(back);
  return merged([seatGeometry(back), ...[seam, flipX(seam)].map((line) => sweepGeometry(line.map((p) => new THREE.Vector3(...p)), 0.0026, { radial: 3 }))]);
}

/** The grab rails either side of her seat, up from the rear rack: not the real one's, which carries nobody; her hands are at their fixed points on them. */
export const grabRails = (): THREE.BufferGeometry => merged(pair([[0.300, REAR_RACK.front, REAR_RACK.z0], [0.250, 0.990, -0.480], [0.250, 0.990, -0.720], [0.2585, REAR_RACK.y - 0.004, -0.742]], 0.0115, { bend: 0.05, steps: 3, radial: 7 }));

/** Where the ball of a driver's left foot goes: on the blocks in the footwell. */
export const RIDER_FOOT: [number, number, number] = [0.385, BOARD.y + 0.008, 0.060];

/** And her left foot, riding on the back: on the top of the mudguard beside the seat, clear of the rack's corner behind it. */
export const PILLION_FOOT: [number, number, number] = [0.448, 0.878, -0.405];

/** A box with no bottom: what stands on something. */
function openBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const index = [...(g.index?.array ?? [])];
  g.setIndex([...index.slice(0, 18), ...index.slice(24)]); // its faces run right, left, top, bottom, front, back
  return strip(g);
}

/** The footwells: a deep black tray each side between the wheels, its floor all raised blocks. Each stands at its fixed point (`at`). */
export function addBruinFootwells(root: THREE.Object3D, MAT: MatSet, at: Vec3 = [0.445, 0.325, -0.01]): void {
  const black = bothFaces(MAT.plastic);
  for (const s of [1, -1]) {
    const parts = [trayGeometry(s)];
    // Rows of blocks set on the slant, turn about, between a plain strip across the middle and the edges.
    for (let i = 0; i < 9; i++) {
      const z = -0.200 + i * 0.0475;
      if (i === 4) { parts.push(box(0.200, 0.008, 0.016, s * 0.395, BOARD.y + 0.003, z, 0.002)); continue; }
      const wide = BOARD.to[0] + ((BOARD.from[0] - BOARD.to[0]) * (z + 0.262)) / 0.524 - 0.052;
      for (let k = 0; k < 6; k++) {
        const x = 0.306 + (k * (wide - 0.306)) / 5;
        parts.push(openBox(0.024, 0.010, 0.013).rotateY(((i + k) % 2 ? 1 : -1) * 0.6).translate(s * x, BOARD.y + 0.004, z));
      }
    }
    const foot = put(merged(parts).translate(-s * at[0], -at[1], -at[2]), black, root, s > 0 ? 'footwellLeft' : 'footwellRight');
    foot.position.set(s * at[0], at[1], at[2]);
  }
}

// Engine ------------------------------------------------------------------------

/** The cases' outlines in [z, y], off the photos of each side: a round front run into a long back, sloping up. */
const LEFT_CASE: readonly (readonly [number, number])[] = [[0.150, 0.475], [0.140, 0.527], [0.113, 0.570], [0.050, 0.595], [-0.067, 0.622], [-0.174, 0.636], [-0.215, 0.618], [-0.222, 0.560], [-0.222, 0.445], [-0.205, 0.405], [-0.150, 0.385], [-0.054, 0.375], [0.049, 0.362], [0.108, 0.382], [0.140, 0.424]];
const RIGHT_CASE: readonly (readonly [number, number])[] = [[-0.215, 0.586], [-0.195, 0.622], [-0.117, 0.632], [0.024, 0.611], [0.120, 0.575], [0.165, 0.520], [0.172, 0.460], [0.122, 0.390], [-0.035, 0.374], [-0.205, 0.392], [-0.222, 0.470]];

/** The engine's black covers: on the left the starter's big round one with its bright cap, on the right the belt's two domes, each on a long case. */
export function addBruinEngine(engine: THREE.Object3D, MAT: MatSet): void {
  const long = (z0: number, y0: number, deep: number, tall: number, s: number, x: number) => strip(paddedSlab(deep, tall, 0.014, 0.030)).rotateY(s * (Math.PI / 2)).translate(s * x, y0, z0);
  put(merged([
    cast(LEFT_CASE, 1, 0.180, 0.022),
    disc([[0.104, 0], [0.103, 0.014], [0.096, 0.024], [0.080, 0.028], [0.074, 0.022], [0.060, 0.022]], 1, 0.206, 0.458, 0.053, 20),
    long(-0.150, 0.505, 0.130, 0.115, 1, 0.212), disc([[0.012, 0], [0.011, 0.008], [0.001, 0.009]], 1, 0.206, 0.606, -0.165, 12),
    cast(RIGHT_CASE, -1, 0.180, 0.022),
    disc([[0.100, 0], [0.097, 0.016], [0.086, 0.030], [0.064, 0.038], [0.034, 0.041], [0.001, 0.042]], -1, -0.206, 0.482, 0.064, 20),
    long(-0.120, 0.500, 0.165, 0.150, -1, 0.212),
    ...[-0.045, 0, 0.045].map((d) => box(0.006, 0.005, 0.120, -0.224, 0.500 + d, -0.120, 0.002)),
    bentTube([[0, 0.770, 0.250], [-0.055, 0.760, 0.400], [-0.055, 0.720, 0.560], [0, 0.660, 0.690], [0, 0.660, 0.835]], 0.016, { bend: 0.06, steps: 3, radial: 7 }), // its top hose, from the thermostat round the column to the radiator
    bootGeometry(0.060, 0.050, 0.038, 4).translate(0, 0.965, 0.462), // round the column where the bars come up out of the cover
  ]), MAT.plastic, engine, 'engineCovers');
  const heads = (outline: readonly (readonly [number, number])[], s: number): Vec3[] => outline.filter((_, i) => i % 2 === 0).map(([z, y]): Vec3 => [s * 0.2095, y + (0.500 - y) * 0.13, z + (-0.030 - z) * 0.09]);
  const all = [...heads(LEFT_CASE, 1), ...heads(RIGHT_CASE, -1)];
  put(merged([
    new THREE.CylinderGeometry(0.0185, 0.0185, 0.010, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0.660, 0.740), // the clip on it
    disc([[0.057, 0], [0.055, 0.006], [0.044, 0.008], [0.001, 0.008]], 1, 0.224, 0.458, 0.053, 20),
    boltsMesh(all, all.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.engine, { size: 0.010, kind: 'hex', washer: false }).geometry,
  ]), MAT.engine, engine, 'engineCap');
}

// Lettering ----------------------------------------------------------------------

/** The model's name along each side of the tank, climbing to the back, and a warning label low on the front of each rear mudguard, where you see it getting on. */
export function addBruinDecals(root: THREE.Object3D): void {
  const find = (name: string) => root.getObjectsByProperty('name', name)[0];
  root.updateWorldMatrix(true, true);
  const maker = decalMesh('badge', { maker: MAKER_FOR.bruin }, { width: 0.062, name: 'cowlBadge' });
  const face = laid(sizeOf(maker), find('frontPanel'), [0, 1.040, 0.660], [0, -0.6, -1], [1, 0, 0], [2, 2]);
  if (face) maker.geometry = face;
  root.add(maker); // on the cowl's sloping face, ahead of the bars
  for (const s of [1, -1]) {
    const name = decalMesh('number', { text: 'BRUIN 660', ground: 'rgba(0,0,0,0)', ink: '#eef0f2' }, { width: 0.300, name: 'tankDecal' });
    const flat = laid([0.285, 0.068], find('tank'), [s * 0.6, 1.33, 0.175], [-s, -0.68, 0], [0, s * 0.20, -s], [12, 4], { crop: [0.40, 0.60], slant: 0.25 });
    if (flat) name.geometry = flat;
    root.add(name);
    const warn = decalMesh('warning', {}, { width: 0.100, name: 'warningDecal' });
    const label = laid(sizeOf(warn), find(s > 0 ? 'flare_rl' : 'flare_rr'), [s * 0.420, 1.02, 0.360], [0, -0.5, -1], [1, 0, 0], [5, 4]);
    if (label) warn.geometry = label;
    root.add(warn);
  }
}

// Wheels, exhaust ----------------------------------------------------------------

/** How far out of a wheel's middle its disc's face stands: well in from the rim's lip. */
export const bruinHubFace = (width: number): number => width / 2 - 0.044;

/** Its pressed steel wheel: a stepped barrel, the disc set back in it with five slots round it, four nuts on raised bosses and a black cap over the hub. `width` the tyre's, `side` which way it faces. */
export function bruinRim(rimR: number, width: number, side: number): { rim: THREE.BufferGeometry; dark: THREE.BufferGeometry; nuts: THREE.BufferGeometry } {
  const h = width / 2;
  const face = bruinHubFace(width);
  const rim = [toCreasedNormals(lathe([
    [rimR + 0.014, -h * 0.84], [rimR - 0.010, -h * 0.56], [rimR - 0.020, face - 0.030], [rimR - 0.012, h * 0.62], [rimR - 0.002, h * 0.70], [rimR + 0.013, h * 0.86], [rimR + 0.008, h * 0.92], [rimR - 0.002, h * 0.86],
    [rimR - 0.010, h * 0.74], [rimR - 0.017, h * 0.72], [rimR - 0.022, face + 0.004], [rimR - 0.030, face - 0.003], [0.104, face], [0.074, face + 0.005], [0.066, face + 0.001], [0.034, face + 0.003], [0.001, face + 0.003],
  ], 20), 0.5)];
  const dark: THREE.BufferGeometry[] = [lathe([[0.029, face + 0.002], [0.028, face + 0.018], [0.022, face + 0.024], [0.001, face + 0.025]], 12)];
  const nuts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    // A slot wider at its outer edge, its corners rounded.
    const slot = new THREE.Shape([[-0.014, -0.0095], [-0.010, -0.0135], [0.010, -0.0135], [0.014, -0.0095], [0.0225, 0.0060], [0.0190, 0.0110], [-0.0190, 0.0110], [-0.0225, 0.0060]].map(([x, y]) => new THREE.Vector2(x, y)));
    dark.push(new THREE.ShapeGeometry(slot).translate(0, 0.0905, 0).rotateZ((i / 5) * Math.PI * 2).rotateX(-Math.PI / 2).translate(0, face + 0.0042, 0));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [x, z] = [Math.sin(a) * 0.052, Math.cos(a) * 0.052];
    rim.push(lathe([[0.0185, 0], [0.0145, 0.008], [0.001, 0.009]], 6).translate(x, face + 0.001, z));
    nuts.push(new THREE.CylinderGeometry(0.0085, 0.0095, 0.012, 6).translate(x, face + 0.014, z));
  }
  const out = { rim: merged(rim), dark: merged(dark), nuts: merged(nuts) };
  for (const g of [out.rim, out.dark, out.nuts]) g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return out;
}

/** The exhaust: hidden behind the covers till it comes out over the back axle, to a long can tucked up under the right rear mudguard. Each part of the can that comes off with it is named. */
export function addBruinExhaust(engine: THREE.Object3D, MAT: MatSet): THREE.Vector3 {
  const both = bothFaces(MAT.exhaust);
  const at: Vec3 = [-0.288, 0.700, -0.700];
  put(bentTube([[-0.030, 0.660, 0.250], [-0.110, 0.620, 0.290], [-0.135, 0.600, 0.120], [-0.135, 0.620, -0.200], [-0.200, 0.680, -0.360], [at[0], at[1], -0.460], [at[0], at[1], -0.520]], 0.021, { bend: 0.07, steps: 2, radial: 7 }), MAT.exhaust, engine, 'exhaustPipe');
  const can = put(lathe([[0.022, 0.190], [0.046, 0.190], [0.057, 0.176], [0.0605, 0.150], [0.0605, -0.170], [0.055, -0.188], [0.044, -0.194], [0.042, -0.180], [0.022, -0.176]], 22).rotateX(Math.PI / 2), both, engine, 'silencer');
  can.position.set(...at);
  const joint = new THREE.Object3D();
  joint.name = 'exhaustJoint';
  joint.position.set(0, 0, 0.190);
  can.add(joint);
  const shield = put(new THREE.CylinderGeometry(0.066, 0.066, 0.220, 14, 1, true, 0.5, 2.1), bothFaces(MAT.engineDark), engine, 'silencerShield');
  shield.rotation.x = Math.PI / 2;
  shield.position.set(at[0], at[1], at[2] + 0.020);
  const tip = put(lathe([[0.024, 0.020], [0.024, -0.018], [0.018, -0.018], [0.018, 0.020]], 14).rotateX(Math.PI / 2), both, engine, 'silencerTip');
  tip.position.set(at[0], at[1], -0.905);
  const baffle = put(new THREE.CircleGeometry(0.0185, 12), MAT.hole, engine, 'silencerBaffle');
  baffle.rotation.y = Math.PI;
  baffle.position.set(at[0], at[1], -0.900);
  return new THREE.Vector3(at[0], at[1], -0.930);
}
