// After a Yamaha YFM450 Kodiak.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { boltsMesh } from '../world/kits/fixings.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { bentTube, bootGeometry, lathe, rod } from './quadGeometry.ts';
import { decalMesh, MAKER_FOR } from './detail/decals.ts';
import { paddedSlab, type Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { bothFaces, fairNet, netSkin } from './detail/plastics.ts';
import { diamondMesh } from './detail/sports.ts';
import type { KitFit } from './kitFit.ts';
import { archSide, bar, box, cast, disc, flipX, laid, merged, pair, put, sizeOf, strip, type BarDecay, type Cut } from './quadPieces.ts';
import {
  archLining, BOARD, bumperGeometry, dashCoverGeometry, dashCowlGeometry, frontFenderGeometry, frontPanelGeometry, GRILLE, grilleGeometry, grooveBacks, LAMP, lampBowls, rearFenderGeometry, rearPanelGeometry,
  seatGeometry, sideAt, sidePanelGeometry, TANK_CAP, tankGeometry, trayTopGeometry, wellGeometry,
} from './ursaDeck.ts';
import { ursaSocket } from './ursaBars.ts';

// What stands on and round the Ursa's plastics (#2337): the lamps deep in its nose and the grey panel between them, the moulded bumper with its two
// posts, the racks, the tail, the footwells and the engine's covers. Each is placed by its marks in the photos the plastics were measured from
// (ursaDeck.ts). Pieces of one material are made as one mesh, as the quad has a draw budget to keep to.

/** A plain plate where nobody sees its edges: no bevel to pay for. */
const plate = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => strip(new THREE.BoxGeometry(w, h, d)).translate(x, y, z);

// Plastics -----------------------------------------------------------------------

/** The painted mouldings and the black ones under and between them. `paint` is drawn both sides. */
export function addUrsaPlastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const black = bothFaces(MAT.plastic);
  put(frontPanelGeometry(), paint, root, 'frontPanel');
  put(rearPanelGeometry(), paint, root, 'rearPanel');
  put(tankGeometry(), paint, root, 'tank');
  put(merged([trayTopGeometry(), dashCowlGeometry(), dashCoverGeometry(), bootGeometry(0.044, 0.049, 0.034, 4).translate(0, 0.936, 0.4650)]), black, root, 'noseCover'); // with the boot round the column where the bars come up out of it
  const walls: THREE.BufferGeometry[] = [lampBowls()];
  const dark: THREE.BufferGeometry[] = [grooveBacks()];
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(frontFenderGeometry(s), paint, root, `flare_f${tag}`).userData.crackOnTop = 0.440; // too shallow a side at its front to show one
    put(rearFenderGeometry(s), paint, root, `flare_r${tag}`);
    put(merged([sidePanelGeometry(s), ...sideRibs(s)]), black, root, 'sidePanel');
    // The wheel arches' inner walls, up under the paint from the shields to the nose and the tail.
    walls.push(
      archSide([[0.222, 0.400], [0.232, 0.680], [0.300, 0.760], [0.360, 0.815], [0.430, 0.850], [0.560, 0.862], [0.770, 0.855], [0.790, 0.820], [0.800, 0.700], [0.790, 0.620], [0.700, 0.560], [0.400, 0.440]], s * 0.246),
      archSide([[-0.215, 0.400], [-0.225, 0.690], [-0.300, 0.745], [-0.400, 0.800], [-0.500, 0.828], [-0.640, 0.850], [-0.870, 0.850], [-0.890, 0.835], [-0.700, 0.600], [-0.400, 0.440]], s * 0.222),
      archLining(s),
    );
    // Dark, not daylight: between the shields and the engine, under the tank's lower edge, and up behind the side covers.
    dark.push(plate(0.095, 0.430, 0.010, s * 0.2025, 0.515, 0.242), plate(0.095, 0.390, 0.010, s * 0.2025, 0.560, -0.216));
    dark.push(plate(0.006, 0.420, 0.450, s * 0.172, 0.560, 0.010), plate(0.006, 0.090, 0.300, s * 0.140, 0.780, 0.080), plate(0.006, 0.120, 0.160, s * 0.150, 0.730, -0.110), plate(0.095, 0.004, 0.080, s * 0.2025, 0.352, 0.205), plate(0.080, 0.004, 0.330, s * 0.1300, 0.800, 0.015));
    dark.push(plate(0.110, 0.004, 0.070, s * 0.190, 0.735, 0.277), ...slots(s));
  }
  dark.push(plate(0.440, 0.004, 0.440, 0, 0.838, 0.640)); // under the tray and the dash's cover
  dark.push(plate(0.300, 0.150, 0.004, 0, 0.720, 0.905)); // behind the mesh
  dark.push(plate(0.350, 0.004, 0.120, 0, 0.800, -0.620)); // under the back of the seat
  dark.push(lathe([[0.058, -0.012], [0.058, 0.0005], [0.052, 0.004], [0.036, 0.003]], 24).rotateX(TANK_CAP.lean).translate(0, TANK_CAP.y, TANK_CAP.z)); // the black ring its filler cap stands in
  put(merged(walls), black, root, 'innerWings');
  // The 12 volt socket under its rubber cap on the right mudguard, and the small round plug in the tank cover ahead of the filler.
  const standing = (g: THREE.BufferGeometry, out: Vec3, at: Vec3) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...out).normalize())).translate(...at);
  put(merged([
    standing(ursaSocket(), [0.1, 1, -0.47], [-0.262, 0.835, 0.370]),
    standing(lathe([[0.0165, -0.006], [0.0165, 0.0015], [0.0130, 0.0030], [0.0070, 0.0030], [0.0060, 0.0060], [0.0001, 0.0062]], 14), [-0.2, 1, 0.25], [-0.070, 0.9765, 0.285]),
  ]), black, root, 'powerSocket');
  put(merged(dark), bothFaces(MAT.hole), root, 'darkParts');
  // Where the paint is bolted to the shields: two bright heads up each foot, and one at each outer corner.
  const heads: Vec3[] = [[0.356, 0.561, 0.2045], [0.300, 0.561, 0.2105], [0.4925, 0.560, 0.2290], [0.350, 0.602, -0.2335], [0.300, 0.602, -0.2270], [0.4855, 0.600, -0.2660]];
  const looks: Vec3[] = [[0, 0, -1], [0, 0, -1], [0.8, 0, -0.6], [0, 0, 1], [0, 0, 1], [0.8, 0, 0.6]];
  root.add(boltsMesh([...heads, ...flipX(heads)], [...looks, ...flipX(looks)], MAT.steel, { size: 0.011, kind: 'rivet', washer: false, name: 'plasticBolts' }));
}

const onSide = (s: number, z: number, y: number, out: number): Vec3 => [s * (sideAt(z, y)[0] + out), y, z];

/** The three ribs raised across each side cover, slanting down to the back. */
const sideRibs = (s: number): THREE.BufferGeometry[] =>
  [[[0.190, 0.752], [0.090, 0.742], [-0.030, 0.752]], [[0.176, 0.722], [0.080, 0.714], [-0.036, 0.728]], [[0.166, 0.692], [0.070, 0.687], [-0.040, 0.704]]]
    .map((line) => bentTube(line.map(([z, y]) => onSide(s, z, y, 0.0002)), 0.0032, { bend: 0.03, steps: 2, radial: 5 }));

/** The two three-cornered slots low in the front of each. */
function slots(s: number): THREE.BufferGeometry[] {
  return [[[0.222, 0.690], [0.198, 0.690], [0.206, 0.668]], [[0.190, 0.684], [0.166, 0.680], [0.176, 0.664]]].map((tri) => {
    const g = new THREE.BufferGeometry();
    const p = tri.map(([z, y]) => onSide(s, z, y, 0.0014));
    g.setAttribute('position', new THREE.Float32BufferAttribute((s > 0 ? p : [p[0], p[2], p[1]]).flat(), 3));
    g.computeVertexNormals();
    return g;
  });
}

// Nose --------------------------------------------------------------------------

/** A point on the grey panel's face, at a width and a height. */
function onGrille(x: number, y: number): Vec3 {
  const near = fairNet(GRILLE, { along: 6, across: 4 }).flat().reduce((a, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a));
  return [x, y, near[2]];
}
/** How far the panel leans back where its badge is. */
const BADGE = { y: 0.712, lean: 0.20, r: 0.026 } as const;

/** The lamps at the bottom of their black bowls, the grey panel with its mesh and the maker's round badge, the intake under it, and the louvres along the tray's rails. */
export function addUrsaNose(root: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material): void {
  const rims: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const lie = (g: THREE.BufferGeometry) => strip(g).rotateX(Math.PI / 2 - LAMP.up).translate(s * LAMP.x, LAMP.y, LAMP.z);
    const lens = put(lie(toCreasedNormals(lathe([[LAMP.r, 0], [LAMP.r * 0.88, 0.007], [LAMP.r * 0.6, 0.013], [LAMP.r * 0.3, 0.016], [0.0005, 0.017]], 22), 0.9)), lensMat, root, s > 0 ? 'headlightLeft' : 'headlightRight');
    lens.userData.keep = true;
    rims.push(lie(new THREE.TorusGeometry(LAMP.r + 0.001, 0.0028, 5, 22).rotateX(Math.PI / 2).translate(0, 0.001, 0)));
  }
  put(merged(rims), MAT.alloy, root, 'lampRims');

  put(grilleGeometry(), bothFaces(paletteMaterial('plastic', { colour: 0x4d5052 })), root, 'nose').userData.crackAt = 0.06; // cracks on its brow, between the bumper's posts
  const mesh: THREE.BufferGeometry[] = [];
  const holes: THREE.BufferGeometry[] = [];
  const corner = (x: number, y: number, out: number): Vec3 => { const [, , z] = onGrille(Math.abs(x), y); return [x, y, z + out]; };
  for (const s of [1, -1]) {
    // The opening either side of the badge's tongue, wider at its top: dark, with the mesh a hair ahead of it.
    const [a, b, c, d] = [[0.052, 0.780], [0.100, 0.786], [0.090, 0.672], [0.040, 0.664]].map(([x, y]): [number, number] => [s * x, y]);
    const quad = (out: number): [Vec3, Vec3, Vec3, Vec3] => [corner(...a, out), corner(...b, out), corner(...c, out), corner(...d, out)];
    const [tl, tr, br, bl] = quad(0.0040);
    holes.push(netSkin(s > 0 ? [[bl, br], [tl, tr]] : [[br, bl], [tr, tl]], {}));
    mesh.push(diamondMesh(quad(0.0060), 0.0125, 0.0013));
    // Six louvres down the rail beside the tray.
    for (let i = 0; i < 6; i++) {
      const z = 0.585 + i * 0.043;
      holes.push(strip(new THREE.PlaneGeometry(0.040, 0.013)).rotateX(-Math.PI / 2).rotateZ(-s * 0.02).translate(s * 0.196, 0.8895 - Math.max(0, z - 0.68) * 0.045, z));
    }
  }
  const slats: THREE.BufferGeometry[] = [box(0.250, 0.010, 0.030, 0, 0.622, 0.930), box(0.250, 0.010, 0.030, 0, 0.560, 0.925), plate(0.250, 0.110, 0.006, 0, 0.590, 0.900)];
  for (let i = 0; i < 6; i++) slats.push(plate(0.005, 0.056, 0.026, -0.105 + i * 0.042, 0.591, 0.926));
  put(merged([...mesh, ...slats]), MAT.plastic, root, 'grille');
  put(merged(holes), MAT.hole, root, 'grilleHoles');
  const [, by, bz] = onGrille(0, BADGE.y);
  const badge = decalMesh('badge', { maker: MAKER_FOR.ursa }, { width: 0.044, name: 'badge' });
  badge.position.set(0, by, bz + 0.0085);
  badge.rotation.x = -BADGE.lean;
  root.add(badge);
  put(strip(new THREE.CylinderGeometry(BADGE.r, BADGE.r + 0.002, 0.012, 24)).rotateX(Math.PI / 2 - BADGE.lean).translate(0, by, bz + 0.001), MAT.plastic, root, 'badgeBoss');
}

/** The two black posts that curve up out of the bumper to the front of the rack. */
export const POST = { x: 0.146, r: 0.0205, top: [0.872, 0.886], face: 0.973 } as const;

/** The moulded bumper and its posts, the bars across between them, the plate under the frame's nose, and what the suspension's arms turn on. */
export function addUrsaBumper(root: THREE.Object3D, MAT: MatSet): void {
  const P = POST;
  put(merged([
    bumperGeometry(),
    curl([[0.470, 0.945], [0.420, 0.950], [0.360, 0.945], [0.308, 0.915], [0.286, 0.860], [0.284, 0.540]], (i) => 0.108 + 0.020 * Math.min(1, i / 3)),
  ]), bothFaces(MAT.plastic), root, 'bumper');
  const post: Vec3[] = [[P.x, P.top[0], P.top[1] - 0.030], [P.x + 0.001, 0.868, 0.914], [P.x, 0.800, 0.962], [P.x, 0.690, P.face], [P.x - 0.002, 0.600, 0.965], [P.x - 0.006, 0.450, 0.925]];
  put(merged([
    ...pair(post, P.r, { bend: 0.07, steps: 4, radial: 10 }),
    rod([-P.x, 0.522, 0.945], [P.x, 0.522, 0.945], 0.0130, 9),
    ...pair([[P.x - 0.005, 0.470, 0.930], [0.140, 0.432, 0.880], [0.133, 0.420, 0.800]], 0.013, { bend: 0.03, radial: 7 }), // back to the frame's nose
    // What the suspension's arms turn on: a plate inside each pair of bosses, on a web out to the frame's lower rail.
    ...[1, -1].flatMap((s) => [0.62, -0.62].flatMap((z) => [0.11, -0.11].flatMap((d) => [plate(0.012, 0.176, 0.056, s * 0.134, 0.310, z + d), plate(0.072, 0.014, 0.050, s * 0.168, z + d > 0.7 ? 0.318 : 0.302, z + d)]))),
  ]), MAT.frame, root, 'armBrackets');
  put(rod([-P.x, 0.640, 0.984], [P.x, 0.640, 0.984], 0.0130, 9), MAT.frame, root, 'bumperBar'); // the upper one, which a girl on the rack has her feet on
  root.add(boltsMesh([1, -1].map((s): Vec3 => [s * P.x, 0.8945, 0.893]), [0, 1, 0], MAT.chrome, { size: 0.012, kind: 'hex', washer: false, name: 'postBolts' }));
}

/** A plate curled under the frame's nose: through `line` ([y, z]), `half` its half-width at each. */
function curl(line: readonly (readonly [number, number])[], half: (i: number) => number): THREE.BufferGeometry {
  return netSkin(line.map(([y, z], i): Vec3[] => [[half(i), y, z], [-half(i), y, z]]), { crease: 0.5 });
}

// Racks -------------------------------------------------------------------------

/** The front rack: its height, where its front bar, its back bar and the back of its two side loops are, and how far out it goes. */
export const FRONT_RACK = { y: 0.914, z0: 0.590, z1: 0.905, loop: 0.440, half: 0.448, r: 0.0125 } as const;
/** The rear rack, whose loops run forward over the mudguards either side of the seat. */
export const REAR_RACK = { y: 0.9225, z0: -0.735, z1: -0.983, loop: -0.540, half: 0.452, r: 0.0125, lip: 0.968 } as const;
/** How far below its fixed point a girl sits on the front rack (up, so less than nothing): on its bars. */
export const RACK_PERCH = { drop: -(FRONT_RACK.y + 0.010 - 0.853) };

/** Its fitted kit's places: the spotlamps on the front rack's bar, the light bar's feet on its outer slats, its wire tied along one. */
export const URSA_KIT: KitFit = {
  spot: { y: FRONT_RACK.y, z: FRONT_RACK.z1, rise: 0.075, back: 0.014 },
  rail: { x: 0.190, y: FRONT_RACK.y + 0.0085, z: 0.860 },
  wire: [[0.190, 0.952, 0.820], [0.190, 0.935, 0.730], [0.190, 0.935, 0.620], [0.090, 0.930, 0.480]],
};

/** The racks in plain black steel tube with their slats fore and aft, on feet that stand on the mudguards. */
export function addUrsaRacks(root: THREE.Object3D, MAT: MatSet, rackMat: THREE.Material, decay: { front?: BarDecay | null; rear?: BarDecay | null } | null | undefined): void {
  const [F, R] = [FRONT_RACK, REAR_RACK];
  const tubes: THREE.BufferGeometry[] = [];
  const beads: Vec3[] = [];
  const mirrored = (half: readonly Vec3[]): Vec3[] => [...half, ...flipX(half).reverse()];
  const rail = (corners: readonly Vec3[], bend: number) => bentTube(mirrored(corners), F.r, { bend, steps: 4, closed: true, radial: 7 });
  // Front: right round the outside, its loops running back over the mudguards to either side of the cowl, and its back bar across ahead of it.
  tubes.push(rail([[F.half - 0.030, F.y, F.z1], [F.half, F.y, 0.800], [F.half - 0.020, F.y, F.loop], [0.236, F.y, F.loop], [0.226, F.y, F.z0]], 0.080));
  // Rear the same, the loops running forward, and a low hoop along its back edge.
  tubes.push(rail([[R.half - 0.025, R.y, R.z1], [R.half, R.y, -0.880], [R.half, R.y, R.loop], [0.275, R.y, R.loop], [0.262, R.y, R.z0]], 0.075));
  const slats = (rack: { y: number; z0: number; z1: number }, xs: readonly number[], lost: BarDecay | null | undefined, reach: (x: number) => number) => xs.forEach((x, i) => {
    const from = reach(x);
    tubes.push(...bar(i + 1, [x, rack.y + 0.001, from], [x, rack.y + 0.001, rack.z1], 0.0088, lost));
    if (!lost?.skip?.includes(i + 1)) beads.push([x, rack.y + 0.001, from], [x, rack.y + 0.001, rack.z1]);
  });
  const across = [-0.330, -0.190, -0.062, 0.062, 0.190, 0.330];
  slats(F, across, decay?.front, (x) => (Math.abs(x) > 0.3 ? F.loop + 0.002 : F.z0));
  slats(R, across, decay?.rear, (x) => (Math.abs(x) > 0.3 ? R.loop - 0.002 : R.z0));
  for (const s of [1, -1]) {
    // Its feet: two each side on the flat of the mudguard at the front, two on the rear one's.
    for (const [x, y, z, top] of [[0.330, 0.866, 0.620, F.y], [0.330, 0.866, 0.800, F.y], [0.330, 0.850, -0.590, R.y], [0.330, 0.857, -0.830, R.y]]) tubes.push(rod([s * x, top, z], [s * x, y, z], 0.0095, 7), box(0.032, 0.005, 0.038, s * x, y + 0.004, z, 0.0015));
    tubes.push(rod([s * 0.150, F.y, F.z1], [s * 0.147, 0.874, 0.900], 0.0095, 7)); // the front bar down to the bumper's post
    tubes.push(bentTube([[s * 0.200, R.y, R.z1 + 0.002], [s * 0.200, 0.770, -0.965], [s * 0.195, 0.655, -0.930], [s * 0.190, 0.590, -0.817]], 0.0105, { bend: 0.05, steps: 3, radial: 6 })); // the stay down to the frame's end, round the tail
  }
  tubes.push(bentTube([[0.118, F.y, F.z0 + 0.002], [0.112, 0.990, F.z0 + 0.008], [-0.112, 0.990, F.z0 + 0.008], [-0.118, F.y, F.z0 + 0.002]], 0.0088, { bend: 0.045, steps: 3, radial: 7 })); // the hoop round the front of the dash's cowl
  tubes.push(bentTube([[0.300, R.y, R.z1], [0.262, R.lip, R.z1 - 0.004], [-0.262, R.lip, R.z1 - 0.004], [-0.300, R.y, R.z1]], 0.0088, { bend: 0.040, steps: 3, radial: 7 }));
  put(merged(tubes), rackMat, root, 'racks');
  const bead = strip(new THREE.OctahedronGeometry(0.0128, 0)).scale(1, 0.85, 1);
  put(mergeGeometries(beads.map(([x, y, z]) => bead.clone().translate(x, y, z))), rackMat, root, 'rackWelds');

  // Where a girl can leave her wax jacket (items/slungCoat.ts): the front rail.
  const mark = new THREE.Object3D();
  mark.name = 'frontRackTop';
  mark.position.set(0, F.y + F.r, F.z1);
  mark.userData = { depth: F.z1 - F.z0, lip: 0 };
  root.add(mark);
}

// Tail --------------------------------------------------------------------------

/** The red lamp let into the middle of the painted tail, in its black surround, and the hitch: a plate on the frame's end, a drawbar out from its foot and a ball. */
export function addUrsaTail(root: THREE.Object3D, MAT: MatSet): void {
  put(paddedSlab(0.124, 0.074, 0.030, 0.012).translate(0, 0.852, -0.906), MAT.plastic, root, 'tailPanel');
  put(strip(paddedSlab(0.110, 0.060, 0.016, 0.010)).translate(0, 0.852, -0.926), MAT.tail, root, 'tailLamp');
  put(merged([
    box(0.160, 0.170, 0.014, 0, 0.450, -0.900), box(0.076, 0.018, 0.200, 0, 0.405, -0.990),
    ...pair([[0.195, 0.480, -0.780], [0.150, 0.480, -0.840], [0.072, 0.480, -0.897]], 0.011, { bend: 0.03 }), ...pair([[0.070, 0.500, -0.905], [0.030, 0.412, -1.040]], 0.0075),
  ]), MAT.frame, root, 'hitch');
  put(merged([rod([0, 0.400, -1.075], [0, 0.440, -1.075], 0.012, 10), new THREE.SphereGeometry(0.024, 14, 10).translate(0, 0.460, -1.075)]), MAT.chrome, root, 'hitchBall');
}

// Seat, footwells ----------------------------------------------------------------

/** Part of the one long seat: the part that lifts off, or (`back`) the part a girl sits on behind you. */
export const ursaSeat = seatGeometry;

/** The grab rails either side of her seat, up from the rear rack's loops: not the real one's, which carries nobody; her hands are at their fixed points on them. */
export const ursaGrabRails = (): THREE.BufferGeometry =>
  merged(pair([[0.300, REAR_RACK.y, REAR_RACK.loop], [0.250, 0.990, -0.490], [0.250, 0.990, -0.690], [0.262, REAR_RACK.y, REAR_RACK.z0 + 0.010]], 0.0115, { bend: 0.05, steps: 3, radial: 7 }));

/** Where the ball of a driver's left foot goes: on the blocks in the footwell. */
export const RIDER_FOOT: [number, number, number] = [0.370, BOARD.y + 0.008, 0.050];
/** And her left foot, riding on the back: on the crown of the mudguard beside the seat, inside the rack's loop. */
export const PILLION_FOOT: [number, number, number] = [0.400, 0.836, -0.400];

/** The footwells: a black tray each side between the wheels, its floor all small raised blocks with slots to drain it, and a toothed steel bar across it. Each stands at its fixed point (`at`). */
export function addUrsaFootwells(root: THREE.Object3D, MAT: MatSet, at: Vec3 = [0.445, 0.325, -0.01]): void {
  const holes: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const parts = [wellGeometry(s)];
    for (let i = 0; i < 8; i++) {
      const z = -0.186 + i * 0.0505;
      if (i === 4) continue; // where the bar is
      for (let k = 0; k < 5; k++) {
        const x = s * (0.285 + k * 0.040);
        if ((i + k) % 3 === 1 && k < 4) holes.push(strip(new THREE.PlaneGeometry(0.017, 0.020)).rotateX(-Math.PI / 2).translate(x, BOARD.y + 0.0012, z));
        else parts.push(strip(new THREE.CylinderGeometry(0.009, 0.0115, 0.008, 4, 1, false)).rotateY(Math.PI / 4).translate(x, BOARD.y + 0.004, z));
      }
    }
    steel.push(box(0.200, 0.005, 0.026, s * 0.368, BOARD.y + 0.004, 0.016, 0.0015));
    for (let k = 0; k < 6; k++) steel.push(plate(0.014, 0.008, 0.003, s * (0.285 + k * 0.033), BOARD.y + 0.010, 0.0275), plate(0.014, 0.008, 0.003, s * (0.285 + k * 0.033), BOARD.y + 0.010, 0.0045));
    const foot = put(merged(parts).translate(-s * at[0], -at[1], -at[2]), bothFaces(MAT.plastic), root, s > 0 ? 'footwellLeft' : 'footwellRight');
    foot.position.set(s * at[0], at[1], at[2]);
  }
  put(merged(holes), MAT.hole, root, 'boardHoles');
  put(merged(steel), MAT.steel, root, 'boardBars');
}

// Engine ------------------------------------------------------------------------

/** The covers' outlines in [z, y], off the photos of each side: on the right the belt's long one, its top edge sloping up from the front dome to the back. */
const RIGHT_CASE: readonly (readonly [number, number])[] = [[-0.172, 0.560], [-0.155, 0.618], [-0.114, 0.668], [-0.050, 0.690], [0.030, 0.690], [0.110, 0.676], [0.165, 0.645], [0.196, 0.586], [0.200, 0.510], [0.182, 0.452], [0.140, 0.420], [0.083, 0.424], [0.030, 0.450], [-0.050, 0.470], [-0.130, 0.488], [-0.165, 0.520]];
const LEFT_CASE: readonly (readonly [number, number])[] = [[0.196, 0.470], [0.180, 0.530], [0.130, 0.566], [0.040, 0.572], [-0.011, 0.602], [-0.074, 0.624], [-0.150, 0.632], [-0.196, 0.592], [-0.205, 0.525], [-0.188, 0.460], [-0.150, 0.420], [0.000, 0.404], [0.130, 0.396], [0.180, 0.420]];

/** The engine's black covers: on the right the belt's long case with a dome at its front, on the left the flywheel's round cover with the drive's behind it. */
export function addUrsaEngine(engine: THREE.Object3D, MAT: MatSet): void {
  const long = (z: number, y: number, deep: number, tall: number, s: number, x: number) => strip(paddedSlab(deep, tall, 0.018, 0.055)).rotateY(s * (Math.PI / 2)).translate(s * x, y, z);
  put(merged([
    cast(RIGHT_CASE, -1, 0.176, 0.030),
    long(-0.040, 0.590, 0.230, 0.150, -1, 0.214),
    disc([[0.094, 0], [0.093, 0.012], [0.084, 0.026], [0.060, 0.034], [0.030, 0.037], [0.001, 0.038]], -1, -0.206, 0.538, 0.105, 24),
    cast(LEFT_CASE, 1, 0.176, 0.026),
    disc([[0.076, 0], [0.075, 0.016], [0.068, 0.024], [0.056, 0.026], [0.052, 0.020], [0.001, 0.020]], 1, 0.206, 0.473, 0.123, 24),
    long(-0.095, 0.520, 0.150, 0.150, 1, 0.208),
  ]), MAT.engineDark, engine, 'engineCovers');
  const heads = (line: readonly (readonly [number, number])[], s: number, x: number): Vec3[] => line.filter((_, i) => i % 2 === 0).map(([z, y]): Vec3 => [s * x, y + (0.530 - y) * 0.13, z + (0.010 - z) * 0.09]);
  const all = [...heads(RIGHT_CASE, -1, 0.2135), ...heads(LEFT_CASE, 1, 0.2095)];
  put(merged([
    boltsMesh(all, all.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.engine, { size: 0.010, kind: 'hex', washer: false }).geometry,
    disc([[0.018, 0], [0.017, 0.006], [0.012, 0.008], [0.001, 0.008]], 1, 0.224, 0.473, 0.123, 12),
  ]), MAT.engine, engine, 'engineCap');
}

// Lettering ----------------------------------------------------------------------

/** The model's name along each side of the tank, climbing to the back, the maker's ahead of it, the dealer's sticker under the seat on the left and a warning label where you see it getting on. */
export function addUrsaDecals(root: THREE.Object3D): void {
  const find = (name: string) => root.getObjectsByProperty('name', name)[0];
  root.updateWorldMatrix(true, true);
  const lay = (decal: THREE.Mesh, onto: string, from: Vec3, way: Vec3, across: Vec3, steps: [number, number], size = sizeOf(decal), cut?: Cut) => {
    const flat = laid(size, find(onto), from, way, across, steps, cut);
    if (!flat) throw new TypeError(`ursaBody: ${decal.name} hangs over an edge`);
    decal.geometry = flat;
    root.add(decal);
  };
  for (const s of [1, -1]) {
    lay(decalMesh('number', { text: 'URSA 450', ground: '#22262b', ink: '#eef0f2' }, { width: 0.250, name: 'tankDecal' }), 'tank', [s * 0.6, 0.990, 0.180], [-s, -0.33, 0], [0, s * 0.30, -s], [12, 3], [0.235, 0.046], { crop: [0.38, 0.62], slant: 0.35 });
    lay(decalMesh('badge', { maker: MAKER_FOR.ursa }, { width: 0.070, name: 'makerDecal' }), 'tank', [s * 0.6, 1.045, 0.350], [-s, -0.42, 0], [0, s * 0.22, -s], [4, 2]);
  }
  lay(decalMesh('dealer', {}, { width: 0.075, name: 'dealerDecal' }), 'rearPanel', [0.700, 0.830, -0.050], [-1, -0.22, -0.20], [0.2, 0, -1], [4, 3]);
  lay(decalMesh('warning', {}, { width: 0.085, name: 'warningDecal' }), 'frontPanel', [0.330, 0.780, 0.050], [0, -0.55, 1], [-1, 0, 0], [4, 3]);
}

// Wheels, exhaust ----------------------------------------------------------------

/** How far out of a wheel's middle its disc's face stands. */
export const ursaHubFace = (width: number): number => width / 2 - 0.040;

/** Its pressed steel wheel, in black: a dish with small slots round its rim, and in it a star of five wedge slots between four nuts, with a cap over the hub. `width` the tyre's, `side` which way it faces. */
export function ursaRim(rimR: number, width: number, side: number): { rim: THREE.BufferGeometry; dark: THREE.BufferGeometry; nuts: THREE.BufferGeometry } {
  const h = width / 2;
  const face = ursaHubFace(width);
  const rim = [toCreasedNormals(lathe([
    [rimR + 0.014, -h * 0.84], [rimR - 0.010, -h * 0.56], [rimR - 0.018, face - 0.030], [rimR - 0.010, h * 0.62], [rimR - 0.001, h * 0.72], [rimR + 0.013, h * 0.86], [rimR + 0.008, h * 0.92], [rimR - 0.003, h * 0.86],
    [rimR - 0.010, face + 0.010], [rimR - 0.016, face - 0.002], [0.106, face + 0.004], [0.096, face - 0.004], [0.090, face - 0.013], [0.040, face - 0.012], [0.034, face - 0.004], [0.001, face - 0.004],
  ], 22), 0.5)];
  const dark: THREE.BufferGeometry[] = [];
  const nuts: THREE.BufferGeometry[] = [lathe([[0.026, face - 0.004], [0.025, face + 0.010], [0.019, face + 0.015], [0.001, face + 0.016]], 14)];
  const cut = (points: readonly (readonly number[])[], a: number, out: number) => dark.push(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))).rotateZ(a).rotateX(-Math.PI / 2).translate(0, out, 0));
  for (let i = 0; i < 7; i++) cut([[-0.016, 0.1125], [0.016, 0.1125], [0.0185, 0.1165], [0.016, 0.1215], [-0.016, 0.1215], [-0.0185, 0.1165]], (i / 7) * Math.PI * 2, face + 0.0042);
  for (let i = 0; i < 5; i++) cut([[-0.0035, 0.046], [0.0035, 0.046], [0.0100, 0.078], [0.0075, 0.082], [-0.0075, 0.082], [-0.0100, 0.078]], (i / 5) * Math.PI * 2, face - 0.0108);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.32;
    nuts.push(new THREE.CylinderGeometry(0.0080, 0.0095, 0.016, 6).translate(Math.sin(a) * 0.056, face - 0.005, Math.cos(a) * 0.056));
  }
  const out = { rim: merged(rim), dark: merged(dark), nuts: merged(nuts) };
  for (const g of [out.rim, out.dark, out.nuts]) g.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return out;
}

/** The exhaust: silver from the engine back inside the right side cover, which hides it but from behind (the photographed one has lost its cover, so it shows there), in to a short round can tucked under the tail on the right, its small outlet turned down. Each part of the can that comes off with it is named. */
export function addUrsaExhaust(engine: THREE.Object3D, MAT: MatSet): THREE.Vector3 {
  const at: Vec3 = [-0.240, 0.732, -0.700];
  put(bentTube([[-0.030, 0.660, 0.250], [-0.110, 0.660, 0.290], [-0.150, 0.690, 0.180], [-0.158, 0.722, -0.060], [-0.175, 0.700, -0.260], [at[0], at[1], -0.420], [at[0], at[1], -0.500]], 0.021, { bend: 0.07, steps: 2, radial: 7 }), MAT.exhaust, engine, 'exhaustPipe');
  const can = put(lathe([[0.022, 0.205], [0.040, 0.200], [0.050, 0.178], [0.0520, 0.160], [0.0520, -0.180], [0.0490, -0.196], [0.0460, -0.196], [0.0440, -0.186], [0.018, -0.184]], 22).rotateX(Math.PI / 2), bothFaces(MAT.alloy), engine, 'silencer');
  can.position.set(...at);
  const joint = new THREE.Object3D();
  joint.name = 'exhaustJoint';
  joint.position.set(0, 0, 0.205);
  can.add(joint);
  const tip = put(bentTube([[0, 0.004, 0.020], [0, 0.002, -0.020], [0, -0.020, -0.042]], 0.0165, { bend: 0.02, steps: 3, radial: 12 }), MAT.chrome, engine, 'silencerTip');
  tip.position.set(at[0], at[1] - 0.004, -0.890);
  const baffle = put(new THREE.CircleGeometry(0.0140, 12), MAT.hole, engine, 'silencerBaffle');
  baffle.rotation.set(0.78, Math.PI, 0);
  baffle.position.set(at[0], at[1] - 0.0246, -0.9326);
  return new THREE.Vector3(at[0], at[1] - 0.026, -0.945);
}

