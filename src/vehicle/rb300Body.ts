// After a Kawasaki KLF300 Bayou 4x4.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boltsMesh } from '../world/kits/fixings.ts';
import { bentTube, lathe, rod, sweepGeometry } from './quadGeometry.ts';
import { decalMesh, MAKER_FOR } from './detail/decals.ts';
import { fluteLens } from './detail/lamps.ts';
import { paddedSlab, type Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { bothFaces } from './detail/plastics.ts';
import type { KitFit } from './kitFit.ts';
import { bar, box, cast, disc, flipX, archSide, laid, merged, pair, put, sizeOf, strip, weldedTube, type BarDecay } from './quadPieces.ts';
import { flapNet, frontFlareGeometry, frontFlareNet, frontPanelGeometry, grooveBacks, rearFlareGeometry, rearFlareNet, rearPanelGeometry, seatGeometry, seatSeam, sidePanelGeometry, tankGeometry, SHIELD } from './rb300Deck.ts';

// What stands on and round the RB300's plastics (#2333): the grey guard with the two lamps in it, the racks, the leaning back with its lamps and
// toolbox, the pegs and side steps and the engine's cases. Each is placed by its marks in the photos the plastics were measured from
// (rb300Deck.ts). Pieces of one material are made as one mesh, as the quad has a draw budget to keep to.

/** A plain plate where nobody sees its edges: no bevel to pay for. */
const plate = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => strip(new THREE.BoxGeometry(w, h, d)).translate(x, y, z);
const both = (pts: readonly Vec3[]): Vec3[] => [...pts, ...flipX(pts)];

// Plastics -----------------------------------------------------------------------

/** The painted mouldings, the black extensions bolted on round the wheels and across the nose, and the black tank cover. `paint` is drawn both sides. */
export function addRb300Plastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const black = bothFaces(MAT.plastic);
  put(frontPanelGeometry(), paint, root, 'frontPanel');
  put(rearPanelGeometry(), paint, root, 'rearPanel');
  put(tankGeometry(), black, root, 'tank');
  const walls: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [grooveBacks()];
  const bolts: Vec3[] = [];
  const looks: Vec3[] = [];
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(sidePanelGeometry(s), paint, root, 'sidePanel');
    put(frontFlareGeometry(s), black, root, `flare_f${tag}`);
    put(rearFlareGeometry(s), black, root, `flare_r${tag}`);
    // The wheel arches' inner walls, up under the paint.
    walls.push(
      archSide([[0.222, 0.555], [0.262, 0.615], [0.305, 0.680], [0.350, 0.735], [0.418, 0.780], [0.540, 0.802], [0.680, 0.786], [0.742, 0.755], [0.780, 0.700], [0.700, 0.600], [0.560, 0.540], [0.400, 0.500], [0.250, 0.440]], s * 0.245),
      archSide([[-0.230, 0.545], [-0.252, 0.612], [-0.290, 0.680], [-0.360, 0.735], [-0.435, 0.758], [-0.530, 0.782], [-0.620, 0.805], [-0.730, 0.808], [-0.775, 0.785], [-0.800, 0.730], [-0.832, 0.672], [-0.720, 0.600], [-0.550, 0.540], [-0.380, 0.470], [-0.225, 0.440]], s * 0.244),
    );
    // What is behind the side panel and at the feet of the mudguards: dark, not daylight.
    dark.push(plate(0.006, 0.150, 0.300, s * 0.165, 0.640, -0.200), plate(0.070, 0.240, 0.006, s * 0.200, 0.530, -0.262), plate(0.060, 0.170, 0.006, s * 0.198, 0.600, 0.285), plate(0.040, 0.050, 0.004, s * 0.230, 0.545, 0.2275), plate(0.050, 0.004, 0.130, s * 0.160, 0.740, -0.485), plate(0.036, 0.004, 0.090, s * 0.158, 0.770, 0.455));
  }
  dark.push(plate(0.244, 0.004, 0.130, 0, 0.812, 0.520), plate(0.230, 0.026, 0.002, 0, 0.823, 0.5470)); // and under the cowl's foot, where it stands over the front mudguard
  put(merged(walls), black, root, 'innerWings');
  put(merged(dark), bothFaces(MAT.hole), root, 'darkParts');
  // The big round-headed bolts that hold the black on, where the photos have them: along each edge, across the nose, along the flaps and the shields' feet.
  const along = (net: readonly (readonly Vec3[])[], rows: readonly number[], up: readonly Vec3[]) => rows.forEach((i, k) => {
    const [a, b] = [net[i][1], net[i][2]];
    bolts.push([a[0] + (b[0] - a[0]) * 0.35, a[1] + (b[1] - a[1]) * 0.35 + 0.001, a[2] + (b[2] - a[2]) * 0.35]);
    looks.push(up[Math.min(k, up.length - 1)]);
  });
  along(frontFlareNet(), [3, 6, 9, 12, 14, 17, 20, 24, 29], [[0.45, 0.4, -0.75], [0.35, 0.7, -0.6], [0.35, 0.9, -0.2], [0.2, 1, 0], [0.2, 1, 0], [0.2, 1, 0.2], [0.1, 0.95, 0.35], [0, 0.95, 0.35]]);
  along(rearFlareNet(), [2, 5, 8, 11, 14, 17, 20], [[0.3, 0.8, -0.5], [0.2, 1, 0], [0.2, 1, 0], [0.2, 1, 0], [0.2, 1, 0], [0.3, 0.7, 0.6], [0.4, 0.4, 0.8]]);
  const top = flapNet(1);
  for (const j of [1, 4]) { const p = top[top.length - 1][j]; bolts.push([p[0], p[1] - 0.022, p[2] - 0.010]); looks.push([0, 0.4, -1]); }
  for (const j of [1, 3]) { const p = SHIELD[3][j]; bolts.push([p[0], p[1] - 0.022, p[2] - 0.004]); looks.push([0.2, 0.1, -1]); }
  root.add(boltsMesh(both(bolts), [...looks, ...looks.map(([x, y, z]): Vec3 => [-x, y, z])], MAT.steel, { size: 0.0105, kind: 'rivet', washer: false, name: 'plasticBolts' }));
}

// The guard ----------------------------------------------------------------------

/** The two lamps in the guard and the slatted panel between them: middles and sizes. */
export const RB300_FACE = { z: 0.852, lampX: 0.204, lampY: 0.656, lampW: 0.118, lampH: 0.088, grilleW: 0.2, grilleH: 0.108 } as const;
/** The guard: a grey steel loop round the lamps, `x` out either side, with two posts between them, and a basket tapering down from it to the frame. */
export const RB300_CAGE = {
  x: 0.287, inner: 0.117, topY: 0.757, midY: 0.607, z: 0.888, // the loop and its posts
  basketX: 0.154, lowX: 0.122, lowY: 0.322, lowZ: 0.800, // the basket, and its foot, welded to the frame's front cross-tube
  r: 0.0125,
} as const;
/** The frame's front cross-tube, which the basket's foot is welded to (quadModel's buildFrame). */
export const RB300_FRAME_NOSE = { x: 0.125, y: 0.310, z: 0.780, r: 0.016 } as const;
/** The winch's brackets: the photos' winch was an owner's own, bolted on the rack; the farm's keeps its place out ahead of the guard, on two arms of its own. */
const WINCH = { x: 0.105, y: 0.412, z: 1.045 } as const;

/** One tube of the guard, by name, through its corners. */
export interface CagePiece { name: string; pts: Vec3[]; r: number }

/** A point on the basket's side at height y, on the left. */
export function basketAt(y: number): Vec3 {
  const C = RB300_CAGE;
  const k = (C.midY - y) / (C.midY - C.lowY);
  return [C.basketX + (C.lowX - C.basketX) * k, y, C.z + (C.lowZ - C.z) * k];
}

/**
 * The guard as a list of tubes, both sides of it. Every tube's ends are on another tube, on the front rack's rail or on the frame, which
 * `tests/rb300Body.test.js` checks.
 */
export function cagePieces(): CagePiece[] {
  const C = RB300_CAGE;
  const F = FRONT_RACK;
  const pieces: CagePiece[] = [
    { name: 'topRail', pts: [[-C.x, C.topY, C.z], [C.x, C.topY, C.z]], r: C.r },
    { name: 'midRail', pts: [[-C.x, C.midY, C.z], [C.x, C.midY, C.z]], r: C.r },
    { name: 'lowRail', pts: [[-C.lowX, C.lowY, C.lowZ], [C.lowX, C.lowY, C.lowZ]], r: C.r },
  ];
  for (const y of [0.514, 0.426]) { const p = basketAt(y); pieces.push({ name: 'crossBar', pts: [[-p[0], y, p[2]], p], r: 0.0105 }); }
  for (const s of [-1, 1]) {
    const on = (y: number): Vec3 => { const p = basketAt(y); return [s * p[0], y, p[2]]; };
    pieces.push(
      { name: 'upright', pts: [[s * C.x, C.topY, C.z], [s * C.x, C.midY, C.z]], r: C.r },
      { name: 'post', pts: [[s * C.inner, C.topY, C.z], [s * C.inner, C.midY, C.z]], r: 0.0115 },
      { name: 'basketSide', pts: [[s * C.basketX, C.midY, C.z], [s * C.lowX, C.lowY, C.lowZ]], r: C.r },
      { name: 'rackBrace', pts: [[s * C.inner, F.y, F.z1], [s * C.inner, C.topY, C.z]], r: 0.0095 },
      { name: 'frameStrut', pts: [on(0.560), [s * 0.113, 0.575, 0.7135]], r: 0.0105 }, // back to the frame's front uprights
      { name: 'winchArm', pts: [on(0.426), [s * WINCH.x, WINCH.y, WINCH.z]], r: 0.0105 },
    );
  }
  pieces.push({ name: 'winchBar', pts: [[-WINCH.x, WINCH.y, WINCH.z], [WINCH.x, WINCH.y, WINCH.z]], r: 0.0105 });
  return pieces;
}

/** The front: the guard, the two lamps in it, and the slatted black panel between them with the maker's badge. The lamps share the model's lens material, so the headlight code finds them. */
export function addRb300Front(root: THREE.Object3D, MAT: MatSet, lensMat: THREE.MeshStandardMaterial, grey: THREE.Material): void {
  const face = RB300_FACE;
  const C = RB300_CAGE;
  const own = new Set(['topRail', 'midRail', 'upright', 'lowRail', 'basketSide', 'winchArm', 'winchBar']); // bent in one piece each
  const arm = basketAt(0.426);
  put(merged([
    bentTube([[-C.x, C.topY, C.z], [C.x, C.topY, C.z], [C.x, C.midY, C.z], [-C.x, C.midY, C.z]], C.r, { bend: 0.055, steps: 4, closed: true }),
    weldedTube([[C.basketX, C.midY, C.z], [C.lowX, C.lowY, C.lowZ], [-C.lowX, C.lowY, C.lowZ], [-C.basketX, C.midY, C.z]], C.r, C.r, { bend: 0.045, steps: 3 }),
    weldedTube([arm, [WINCH.x, WINCH.y, WINCH.z], [-WINCH.x, WINCH.y, WINCH.z], [-arm[0], arm[1], arm[2]]], 0.0105, C.r, { bend: 0.025, steps: 3 }), // the winch's arms and the bar between them
    ...cagePieces().filter((p) => !own.has(p.name)).map((p) => weldedTube(p.pts, p.r, C.r)),
    box(0.386, 0.006, 0.120, 0.015, WINCH.y + 0.0115, WINCH.z + 0.045, 0.0015), // the plate the winch is bolted to
  ]), grey, root, 'cageLoop');
  const [w, h] = [face.lampW - 0.014, face.lampH - 0.014];
  const rims: THREE.BufferGeometry[] = [];
  const shells: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const x = s * face.lampX;
    rims.push(paddedSlab(face.lampW, face.lampH, 0.014, 0.030, false).translate(x, face.lampY, face.z - 0.010));
    shells.push(paddedSlab(face.lampW - 0.020, face.lampH - 0.020, 0.016, 0.060, false).translate(x, face.lampY, face.z - 0.048));
    const lens = put(fluteLens(paddedSlab(w, h, 0.012, 0.009, false), lensMat, 'rect').translate(x, face.lampY, face.z + 0.006), lensMat, root, s > 0 ? 'headlightLeft' : 'headlightRight');
    lens.userData.keep = true;
    // Each stands on two short brackets from the guard's lower tube, and is held behind by a stay in to the post.
    for (const dx of [-0.036, 0.036]) shells.push(rod([x + dx, C.midY, C.z], [x + dx, face.lampY - face.lampH / 2 + 0.012, face.z - 0.014], 0.0065, 6));
    shells.push(rod([s * C.inner, 0.700, C.z], [x - s * 0.022, 0.684, face.z - 0.052], 0.0065, 6));
  }
  put(merged(rims), MAT.alloy, root, 'lampRims');
  // The panel between them: a dark back, and black slats in two banks with a rail across the middle.
  const g = new THREE.Group();
  g.name = 'grille';
  root.add(g);
  const slats: THREE.BufferGeometry[] = [...shells];
  const n = 11;
  for (let i = 0; i < n; i++) slats.push(plate(0.0095, face.grilleH, 0.022, -face.grilleW / 2 + (face.grilleW * (i + 0.5)) / n, face.lampY + 0.004, face.z - 0.014));
  for (const y of [face.grilleH / 2, -0.012, -face.grilleH / 2]) slats.push(box(face.grilleW + 0.004, 0.009, 0.026, 0, face.lampY + 0.004 + y, face.z - 0.014, 0.002));
  slats.push(plate(0.216, 0.130, 0.050, 0, face.lampY, face.z - 0.052)); // the cooler's shroud behind it
  slats.push(plate(0.190, 0.012, 0.050, 0, 0.712, face.z - 0.052), ...pair([[0.095, 0.600, face.z - 0.060], [0.113, 0.560, 0.7165]], 0.008)); // and its stays to the frame
  put(merged(slats), MAT.plastic, g, 'grilleSlats');
  const badge = decalMesh('badge', { maker: MAKER_FOR.rb300 }, { width: 0.1, name: 'badge' });
  badge.position.set(0, face.lampY + 0.004, face.z - 0.002 + 0.0002);
  put(box(0.108, 0.030, 0.006, 0, face.lampY + 0.004, face.z - 0.0052, 0.001), MAT.plastic, g, 'badgePlate');
  root.add(badge);
  // What the front suspension's arms turn on: a plate inside each pair of bosses, on a web to the frame's lower rail.
  put(merged([1, -1].flatMap((s) => [0.11, -0.11].flatMap((d) => [plate(0.012, 0.176, 0.056, s * 0.134, 0.310, 0.62 + d), plate(0.034, 0.014, 0.050, s * 0.148, 0.305, 0.62 + d)]))), MAT.frame, root, 'armBrackets');
}

// Racks -------------------------------------------------------------------------

/** The front rack: its tubes' middles, how far it reaches at the front and the back, 1 cm above the real one's, which a girl sits on (rackAnchor, 0.84). */
export const FRONT_RACK = { y: 0.828, rear: 0.838, z0: 0.522, z1: 0.872, half: 0.322, back: 0.364, r: 0.0120 } as const;
/** The rear rack: the real one's bars low over the mudguards, and the deck its raised hoop is made up into, where the mug and the crate stand. */
export const REAR_RACK = { y: 0.864, z0: -0.504, z1: -0.955, half: 0.442, r: 0.0120, deck: 0.9235, deckFrom: -0.805, deckTo: -0.985, deckHalf: 0.385 } as const;

/** The middle of the rear rack's inner rail at `z`, on the left: straight behind its front corner, whose bend ends 5 cm back. */
function rearRail(z: number): Vec3 {
  const k = (z + 0.632) / (REAR_RACK.z1 + 0.632);
  return [0.225 + 0.010 * k, REAR_RACK.y - 0.014 + 0.026 * k, z];
}

/** Its fitted kit's places: the spotlamps on the front of the guard's top tube, the light bar's feet on the rack's outer bars, its wire tied along one. */
export const RB300_KIT: KitFit = {
  spot: { y: RB300_CAGE.topY, z: RB300_CAGE.z - 0.003, rise: 0.037, back: 0.016 },
  rail: { x: 0.230, y: FRONT_RACK.y + 0.0085, z: 0.845 },
  wire: [[0.230, 0.900, 0.810], [0.230, 0.8445, 0.740], [0.230, 0.8480, 0.620], [0.070, 0.940, 0.500]],
  toggle: { x: 0.2, y: 0.0515, z: -0.024, tubeY: 0.0275 }, // its bars dip to the middle (RB300_BAR)
};

/** The racks in tube, welded, on feet bolted through the plastic. */
export function addRb300Racks(root: THREE.Object3D, MAT: MatSet, grey: THREE.Material, decay: { front?: BarDecay | null; rear?: BarDecay | null } | null | undefined): void {
  const F = FRONT_RACK;
  const R = REAR_RACK;
  const tubes: THREE.BufferGeometry[] = [];
  const mirrored = (half: readonly Vec3[]): Vec3[] => [...half, ...flipX(half).reverse()];
  const frontY = (z: number) => F.y + ((F.rear - F.y) * (F.z1 - z)) / (F.z1 - F.z0);
  // Front: a rail round it, wider at the back, where it runs in either side of the cowl to the grab hoop; five bars fore and aft, one across.
  // Every tube runs to the middle of the rail that holds it, where the rail's bends really go (tests/helpers/tubeEnds.js).
  tubes.push(bentTube(mirrored([[F.half, F.y, F.z1], [F.back, F.rear, F.z0], [0.236, F.rear, F.z0], [0.150, frontY(0.605), 0.605]]), F.r, { bend: 0.05, steps: 3, closed: true, radial: 8 }));
  const bars = [[-0.230, 0.5355], [-0.115, 0.6031], [0, 0.605], [0.115, 0.6031], [0.230, 0.5355]];
  bars.forEach(([x, z], k) => tubes.push(...bar(k + 1, [x, frontY(z) - 0.002, z], [x, F.y - 0.002, F.z1], 0.0085, decay?.front)));
  const acrossY = frontY(0.735) - 0.0042; // under the five, which lie over it
  tubes.push(rod([-0.3384, acrossY, 0.735], [0.3384, acrossY, 0.735], 0.0065, 6));
  tubes.push(weldedTube([[0.201, F.y, F.z1], [0.148, 0.876, 0.884], [-0.148, 0.876, 0.884], [-0.201, F.y, F.z1]], 0.0092, 0.016, { bend: 0.03, radial: 10 })); // the stop along its front
  tubes.push(weldedTube([[0.1318, frontY(0.6011), 0.6011], [0.112, 0.925, 0.577], [-0.112, 0.925, 0.577], [-0.1318, frontY(0.6011), 0.6011]], 0.0092, F.r, { bend: 0.04, radial: 10 })); // the hoop up over the cowl's face
  for (const s of [1, -1]) tubes.push(weldedTube([[s * 0.300, acrossY, 0.735], [s * 0.300, 0.812, 0.692], [s * 0.300, 0.7965, 0.692]], 0.0070, [0.0065, 0.003], { bend: 0.008, steps: 1, radial: 6 }), box(0.040, 0.006, 0.040, s * 0.300, 0.7965, 0.692, 0.0015)); // its feet, on the mudguards

  // Rear: a loop over each mudguard, slanting in behind the seat, a bar between the two behind it and one along the back.
  const outerRail = (z: number): Vec3 => { const k = (z - R.z0) / (R.z1 - R.z0); return [0.433 + (R.half - 0.433) * k, R.y - 0.008 + 0.020 * k, z]; };
  const barY = (z: number) => (rearRail(z)[1] + outerRail(z)[1]) / 2;
  for (const s of [1, -1]) {
    const on = ([x, y, z]: Vec3): Vec3 => [s * x, y, z];
    tubes.push(bentTube([[s * 0.235, R.y + 0.012, R.z1], [s * 0.225, R.y - 0.014, -0.632], [s * 0.433, R.y - 0.008, R.z0], [s * R.half, R.y + 0.012, R.z1]], R.r, { bend: 0.045, steps: 2, closed: true, radial: 7 }));
    for (const z of [-0.690, -0.755, -0.850]) tubes.push(rod(on(rearRail(z)), on(outerRail(z)), 0.0080, 6));
    for (const z of [-0.690, -0.755]) tubes.push(box(0.014, 0.040, 0.012, s * 0.350, 0.846, z, 0.002), box(0.036, 0.006, 0.036, s * 0.350, 0.8345, z, 0.0015)); // feet, on the plastic, each up into the bar over it
    tubes.push(rod(on(rearRail(-0.850)), [s * 0.190, 0.655, -0.843], 0.0090, 6)); // the stay down to the frame's end
  }
  tubes.push(rod([-0.300, R.y + 0.012, R.z1], [0.300, R.y + 0.012, R.z1], 0.0102, 7), rod(rearRail(-0.720), flipX([rearRail(-0.720)])[0], 0.0090, 6));
  // The stop along its back stands on four posts; the farm's has a deck welded between it and a bar ahead of it.
  const w = R.deckHalf;
  tubes.push(bentTube([[w, R.deck, R.deckFrom], [w, R.deck, R.deckTo], [-w, R.deck, R.deckTo], [-w, R.deck, R.deckFrom]], 0.0110, { bend: 0.045, steps: 2, closed: true, radial: 7 }));
  for (const x of [w - 0.050, 0.145, -0.145, 0.050 - w]) {
    const foot: Vec3 = Math.abs(x) > 0.2 ? [x, barY(-0.850), -0.850] : [x, R.y + 0.012, R.z1];
    tubes.push(rod([x, R.y + 0.012, R.z1], [x, R.deck, R.deckTo], 0.0085, 6), rod(foot, [x, R.deck, R.deckFrom], 0.0070, 6));
  }
  for (let i = 1; i < 4; i++) {
    const z = R.deckFrom + ((R.deckTo - R.deckFrom) * i) / 4;
    tubes.push(...bar(i, [-w, R.deck, z], [w, R.deck, z], 0.0075, decay?.rear));
  }
  put(merged(tubes), grey, root, 'racks');
  // The two brackets the guard hangs from, bolted to the front rail.
  put(merged([1, -1].map((s) => box(0.040, 0.060, 0.006, s * RB300_CAGE.inner, 0.792, F.z1 + 0.0115, 0.0015))), MAT.frame, root, 'rackBlock');
  root.add(boltsMesh([1, -1].flatMap((s): Vec3[] => [0.808, 0.778].map((y): Vec3 => [s * RB300_CAGE.inner, y, F.z1 + 0.015])), [0, 0, 1], MAT.chrome, { size: 0.010, kind: 'hex', washer: false, name: 'rackBlockBolts' }));

  // Where a girl can leave her wax jacket (items/slungCoat.ts): the top of the front stop, over the bars it lies on.
  const mark = new THREE.Object3D();
  mark.name = 'frontRackTop';
  mark.position.set(0, 0.876 + 0.0100, 0.884);
  mark.userData = { depth: F.z1 - F.z0, lip: 0.048 };
  root.add(mark);
}

// Tail --------------------------------------------------------------------------

/** The middle of each tail lamp on the leaning back. */
export const RB300_TAIL = { x: 0.320, y: 0.734, z: -0.818, lean: 0.30 } as const;
/** The hitch's place behind the frame's end: its plate, the drawbar and the pin through it. */
const HITCH = { z: -0.88 } as const;

/** The back: a square red lamp set in each side, the toolbox with its two rubber catches between them under a black hoop, and the farm's tow hitch, a drawbar with a pin dropped through it. The lamps' lens is `MAT.tail`, which the tail light code finds. */
export function addRb300Rear(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const T = RB300_TAIL;
  const black: THREE.BufferGeometry[] = [];
  const set = (g: THREE.BufferGeometry, s: number, out: number) => strip(g).rotateY(Math.PI).rotateX(T.lean).translate(s * T.x, T.y + out * Math.sin(T.lean), T.z - out * Math.cos(T.lean)); // lying on the back, looking behind
  for (const s of [1, -1]) {
    black.push(set(paddedSlab(0.126, 0.070, 0.008, 0.026, false), s, 0));
    const lamp = put(set(paddedSlab(0.112, 0.056, 0.007, 0.012, false), s, 0.014).translate(-s * T.x, -T.y, -T.z), MAT.tail, root, 'tailLamp');
    lamp.position.set(s * T.x, T.y, T.z);
  }
  // The toolbox: a lid across the middle in the body's colour, its grooved top bar, and the box hanging under it.
  put(merged([
    paddedSlab(0.390, 0.034, 0.008, 0.030, false).rotateX(-0.42).translate(0, 0.742, -0.814), paddedSlab(0.390, 0.058, 0.008, 0.026, false).rotateX(-0.42).translate(0, 0.694, -0.838),
    box(0.200, 0.080, 0.150, 0, 0.622, -0.770, 0.008),
  ]), paint, root, 'toolBox');
  for (const s of [1, -1]) black.push(box(0.022, 0.062, 0.012, 0, 0, 0, 0.003).rotateX(0.42).translate(s * 0.118, 0.708, -0.852), box(0.030, 0.014, 0.014, 0, 0, 0, 0.003).rotateX(0.42).translate(s * 0.118, 0.680, -0.866));
  put(merged(black), MAT.plastic, root, 'tailHousing');
  const z = HITCH.z;
  put(merged([
    bentTube([[0.190, 0.645, -0.849], [0.203, 0.690, -0.880], [0.196, 0.816, -0.892], [-0.196, 0.816, -0.892], [-0.203, 0.690, -0.880], [-0.190, 0.645, -0.849]], 0.0110, { bend: 0.04, steps: 3, radial: 8 }), // the hoop round it
    weldedTube([[0.190, 0.660, -0.840], [0.190, 0.500, z - 0.060], [-0.190, 0.500, z - 0.060], [-0.190, 0.660, -0.840]], 0.0145, 0.014, { bend: 0.03, steps: 2, radial: 7 }),
    box(0.140, 0.200, 0.016, 0, 0.380, z - 0.075), ...pair([[0.190, 0.570, -0.8965], [0.055, 0.460, z - 0.075]], 0.0075, { radial: 7 }),
  ]), MAT.frame, root, 'hitchPlate');
  put(box(0.060, 0.016, 0.110, 0, 0.300, z - 0.115), MAT.frame, root, 'drawbar');
  // The hole through the drawbar, and the pin standing in it with a head on top and a linch pin through its end below.
  put(plate(0.022, 0.0168, 0.022, 0, 0, 0), MAT.hole, root, 'drawbarHole').position.set(0, 0.300, z - 0.150);
  const pin = put(merged([
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.075, 10), new THREE.CylinderGeometry(0.0155, 0.0155, 0.007, 12).translate(0, 0.041, 0), new THREE.TorusGeometry(0.011, 0.0017, 5, 12).translate(0, -0.043, 0), rod([0, -0.043, -0.011], [0, -0.043, 0.011], 0.0022, 4),
  ]), MAT.chrome, root, 'hitchPin');
  pin.position.set(0, 0.315, z - 0.150);
}

// Seat, pegs --------------------------------------------------------------------

/** The rider's seat, one piece, the stitching round its top raised out of the same cover. */
export function rb300Seat(): THREE.BufferGeometry {
  const seam = seatSeam();
  return merged([seatGeometry(), ...[seam, flipX(seam)].map((line) => sweepGeometry(line.map((p) => new THREE.Vector3(...p)), 0.0026, { radial: 3 }))]);
}

/** The grab rails either side of a passenger, up from the rear rack: not the real one's, which carries nobody. */
export const rb300GrabRails = (): THREE.BufferGeometry => {
  const left: Vec3[] = [rearRail(-0.682), [0.235, 0.990, -0.500], [0.235, 0.990, -0.780], rearRail(-0.850)];
  return merged([left, flipX(left)].map((pts) => weldedTube(pts, 0.0120, REAR_RACK.r + 0.002, { bend: 0.035, radial: 7 })));
};

/** Where the ball of a driver's left foot goes: on her peg's teeth. */
export const RIDER_FOOT: [number, number, number] = [0.385, 0.340, -0.030];
/** And her left foot, riding on the back: flat on the rear rack's bars, the ball of it on the slanted one at the front. */
export const PILLION_FOOT: [number, number, number] = [0.385, REAR_RACK.y + 0.0055, -0.545];

/** The pegs, folded steel with teeth along both edges, and the half-round tube step behind each with its three bars. Each step stands at its fixed point (`at`). */
export function addRb300Pegs(root: THREE.Object3D, MAT: MatSet, at: Vec3 = [0.445, 0.325, -0.01]): void {
  const steel: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const flip = (pts: readonly Vec3[]) => (s > 0 ? [...pts] : flipX(pts));
    const step = [
      bentTube(flip([[0.180, 0.301, -0.030], [0.498, 0.318, -0.030], [0.536, 0.306, -0.100], [0.520, 0.300, -0.170], [0.440, 0.302, -0.205], [0.186, 0.302, -0.205]]), 0.0105, { bend: 0.04, steps: 2, radial: 7 }), // out under the teeth, round and back in to the frame
      ...[[0.350, -0.205], [0.400, -0.205]].map(([x, z]) => rod([s * x, 0.3105, -0.030], [s * x, 0.302, z], 0.0065, 6)), rod([s * 0.462, 0.316, -0.030], [s * 0.462, 0.3015, -0.1955], 0.0065, 6),
    ];
    const foot = put(merged(step).translate(-s * at[0], -at[1], -at[2]), MAT.frame, root, s > 0 ? 'footwellLeft' : 'footwellRight');
    foot.position.set(s * at[0], at[1], at[2]);
    steel.push(box(0.180, 0.010, 0.050, s * 0.390, 0.326, -0.030, 0.002));
    for (let i = 0; i < 11; i++) for (const z of [-0.052, -0.008]) steel.push(new THREE.ConeGeometry(0.0055, 0.011, 4, 1, true).translate(s * (0.309 + i * 0.0162), 0.3345, z));
  }
  put(merged(steel), MAT.steel, root, 'pegs');
}

// Engine ------------------------------------------------------------------------

/** The cast cases' outlines in [z, y], off the photos of each side. */
const LEFT_CASE: readonly (readonly [number, number])[] = [[0.150, 0.420], [0.150, 0.500], [0.120, 0.540], [0.050, 0.552], [-0.030, 0.548], [-0.095, 0.530], [-0.120, 0.490], [-0.122, 0.410], [-0.090, 0.355], [0.000, 0.335], [0.095, 0.345], [0.135, 0.378]];
const RIGHT_CASE: readonly (readonly [number, number])[] = [[-0.150, 0.400], [-0.150, 0.500], [-0.115, 0.565], [-0.040, 0.600], [0.030, 0.575], [0.110, 0.545], [0.145, 0.490], [0.145, 0.400], [0.100, 0.345], [-0.020, 0.330], [-0.110, 0.350]];

/** The rubber gaiter round the steering column where it comes up out of the cowl's face: four soft rolls, each narrower than the one below, bending from square to the face at its foot to square to the column at its top. */
function columnGaiter(): THREE.BufferGeometry {
  const rolls = 4;
  const [low, high] = [0.050, 0.030];
  const outline: [number, number][] = [];
  for (let i = 0; i < rolls; i++) {
    const [y, r] = [i * 0.022, low + ((high - low) * i) / (rolls - 1)];
    outline.push([r * 0.86, y], [r, y + 0.006], [r, y + 0.014]);
  }
  const top = rolls * 0.022 + 0.004;
  outline.push([high * 0.80, rolls * 0.022], [0.010, top]);
  const g = lathe(outline, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [y, z] = [p.getY(i), p.getZ(i)];
    const lean = 0.34 - 0.71 * (y / top);
    p.setXYZ(i, p.getX(i), 0.874 + y * 0.95 - z * Math.sin(lean), 0.503 - y * 0.36 + z * Math.cos(lean));
  }
  g.computeVertexNormals();
  return g;
}

/** What shows of the engine through the open sides: on the left the case with the starter's black round cover and the gear lever's boss, on the right the clutch's big silver one with the reverse knob over it. */
export function addRb300Engine(engine: THREE.Object3D, MAT: MatSet): void {
  const heads = (outline: readonly (readonly [number, number])[], s: number): Vec3[] => outline.map(([z, y]): Vec3 => [s * 0.1605, y + (0.445 - y) * 0.15, z + (0.010 - z) * 0.12]);
  const all = [...heads(LEFT_CASE, 1), ...heads(RIGHT_CASE, -1)];
  put(merged([
    cast(LEFT_CASE, 1, 0.125, 0.028), disc([[0.040, 0], [0.038, 0.016], [0.026, 0.022], [0.001, 0.022]], 1, 0.158, 0.455, -0.074, 16), box(0.012, 0.070, 0.016, 0.182, 0.455, -0.074, 0.004),
    cast(RIGHT_CASE, -1, 0.125, 0.028), disc([[0.072, 0], [0.071, 0.026], [0.062, 0.036], [0.044, 0.038], [0.001, 0.038]], -1, -0.158, 0.450, 0.058, 22), disc([[0.046, 0], [0.044, 0.018], [0.034, 0.026], [0.001, 0.028]], -1, -0.158, 0.545, -0.045, 18),
    boltsMesh(all, all.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.engine, { size: 0.0105, kind: 'hex', washer: false }).geometry,
  ]), MAT.engine, engine, 'engineCases');
  put(merged([
    disc([[0.066, 0], [0.065, 0.020], [0.058, 0.026], [0.054, 0.022], [0.001, 0.022]], 1, 0.158, 0.455, 0.055, 16), // the starter's cover
    disc([[0.030, 0], [0.030, 0.026], [0.024, 0.030], [0.001, 0.030]], 1, 0.150, 0.560, 0.120, 12), // the knob ahead of it, high range and low
    rod([0.150, 0.566, 0.040], [0.196, 0.572, -0.010], 0.0085, 6), // the pull handle
    columnGaiter(),
    // What is behind and round it all, so that no daylight shows where the real one has its hoses, coils and ducts.
    plate(0.326, 0.370, 0.130, 0, 0.495, 0.265), plate(0.180, 0.200, 0.200, 0, 0.600, -0.050),
    ...pair([[0.150, 0.700, 0.250], [0.172, 0.560, 0.262], [0.166, 0.430, 0.235], [0.120, 0.350, 0.200]], 0.014, { bend: 0.04, steps: 1, radial: 5 }), // a hose down each side of it
  ]), MAT.rubber, engine, 'engineCovers');
}

// Lettering ----------------------------------------------------------------------

/** Its lettering, each laid on the surface where the photos have the real one's: the maker and the model on the tank cover's sides, "Farmhand" under it, the engine's size on the side panels, the drive on the seat and the warnings on the mudguards. */
export function addRb300Decals(root: THREE.Object3D): void {
  const find = (name: string) => root.getObjectsByProperty('name', name);
  root.updateWorldMatrix(true, true);
  const clear = 'rgba(0,0,0,0)';
  const stick = (decal: THREE.Mesh, geo: THREE.BufferGeometry | null, onto: THREE.Object3D = root) => {
    if (!geo) return;
    decal.geometry = geo;
    onto.add(decal);
  };
  const sides = [1, -1];
  for (const s of sides) {
    const name = decalMesh('badge', { maker: MAKER_FOR.rb300, model: 'RB300' }, { width: 0.15, name: 'tankDecal' });
    stick(name, laid(sizeOf(name), find('tank')[0], [s * 0.6, 0.874 + 0.24, 0.340], [-s, -0.53, 0], [0, 0, -s], [8, 5]));
    const nick = decalMesh('stripes', { colours: [], text: 'Farmhand', ink: '#e8efe2' }, { width: 0.19, name: 'nickDecal' });
    stick(nick, laid(sizeOf(nick), find('sidePanel')[s > 0 ? 0 : 1], [s * 0.6, 0.755 + 0.13, 0.225], [-s, -0.33, 0], [0, 0, -s], [8, 3]));
  }
  const size = decalMesh('number', { text: '300', ground: clear, ink: '#f4f4f0' }, { width: 0.1, name: 'sizeDecal' });
  stick(size, mergeGeometries(sides.flatMap((s) => laid([0.082, 0.030], find('sidePanel')[s > 0 ? 0 : 1], [s * 0.6, 0.655, -0.168], [-s, 0, 0], [0, 0, -s], [4, 2], { crop: [0.18, 0.76], slant: 0.15 }) ?? [])));
  const seat = find('seat')[0];
  const drive = decalMesh('number', { text: '4x4', ground: clear, ink: '#cfcfc6' }, { width: 0.1, name: 'fourDecal' });
  stick(drive, mergeGeometries(sides.flatMap((s) => laid([0.100, 0.042], seat, [s * 0.6, 0.812, -0.410], [-s, 0, 0], [0, 0, -s], [4, 2], { crop: [0.18, 0.76], slant: 0.22 }) ?? [])), seat);
  for (const [on, from, way, wide] of [['frontPanel', [0.322, 1.00, 0.02], [0, -1, 0.80], 0.100], ['rearPanel', [0.352, 1.02, -0.02], [0, -1, -0.95], 0.085]] satisfies [string, Vec3, Vec3, number][]) {
    const warn = decalMesh('warning', {}, { width: wide, name: 'warningDecal' });
    stick(warn, laid(sizeOf(warn), find(on)[0], from, way, [way[2] > 0 ? -1 : 1, 0, 0], [4, 4]));
  }
}

/** Where its left rear extension has cracked, for the ties that hold it (rb300Detail.ts): the fine net's row over the wheel, from the paint's edge out to the lip. */
export const crackLine = (): Vec3[] => { const net = rearFlareNet(); return net[Math.round(net.length * 0.44)].slice(1); };
