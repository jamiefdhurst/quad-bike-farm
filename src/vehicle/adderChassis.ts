import * as THREE from 'three';
import { bentTube, lathe, loftGeometry, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import type { KitFit } from './kitFit.ts';
import { box, cast, disc, flipX, kickFoot, merged, pair, put, weldedTube } from './quadPieces.ts';
import { bevelBox, type Vec3 } from './detail/moulded.ts';
import { otherSide } from './detail/plastics.ts';
import { expansionChamber, piercedSheet, roundHole, toothedPeg } from './detail/sports.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { partMark } from './partMarks.ts';
import { bolts } from './hornetChassis.ts';

// What shows under and between the Adder's plastics (#2335): the blue tube frame, the water-cooled two-stroke painted to match it, its radiator
// behind the nose, the chamber that loops out ahead of the engine and back over it to the black silencer, the arms, the feet, the bumper and
// the grab loop, all off the same photos and in the same frame as adderDeck.ts. The pegs, grips, seats and eyes are fixed points and are not
// moved here. Tubes are in the frame's material, which the model turns blue.

const TUBE = 0.0145;
/** The nose's blue, a little paler than the frame's. */
export const adderBlue = (): THREE.MeshStandardMaterial => paletteMaterial('plastic', { colour: 0x2c62ac });
/** The frame's, the engine's and the wheels' middles: thick paint that dulls, chips and goes chalky, worn as plastic is, as the wear's rust laid over this blue comes out mauve. */
export const adderFrameBlue = (): THREE.MeshStandardMaterial => paletteMaterial('plastic', { colour: 0x1e50ab });

// Frame ------------------------------------------------------------------------

/** Where the swingarm turns, in the frame's plates. */
export const ADDER_PIVOT: readonly [number, number, number] = [0, 0.355, -0.152];
/** Where the front arms' inner ends are, how far apart their legs' ends are either side of the wheel, and how far the arms fall to their outer ends as it stands. */
export const ADDER_ARMS = { inner: 0.112, lower: 0.300, upper: 0.424, spreadLower: 0.112, spreadUpper: 0.098, fallLower: 0.062, fallUpper: 0.030, z: 0.62 } as const;
/** Each front shock's top, and its foot on the lower arm: how far out along the arm, and how far below its hinge. */
export const ADDER_SHOCK = { top: [0.150, 0.618, 0.592], out: 0.150, down: -0.020 } as const;
/** The back shock's top, under the seat, and its foot on the swingarm from the pivot. */
export const ADDER_REAR_SHOCK = { top: [0, 0.640, -0.215], y: -0.012, z: -0.190 } as const;

/** The bottom tube of the left cradle, up at its front into the upright the arms hang on, and at its back to the pivot's plate. */
const CRADLE: readonly Vec3[] = [
  [0.088, 0.640, 0.560], [0.100, 0.585, 0.655], [0.090, 0.470, 0.765], [0.090, 0.330, 0.752], [0.096, 0.288, 0.700], [0.104, 0.284, 0.450], [0.108, 0.262, 0.200], [0.126, 0.255, -0.080], [0.134, 0.262, -0.160], [0.138, 0.330, -0.185],
];
/** The top tube, from the shock's bracket back past the column's head and over the engine to the top of the tube under the seat. */
const BACKBONE: readonly Vec3[] = [[0.088, 0.640, 0.560], [0.072, 0.700, 0.440], [0.050, 0.760, 0.330], [0.056, 0.735, 0.120], [0.074, 0.640, -0.100], [0.106, 0.520, -0.150], [0.137, 0.372, -0.190]];
/** Up from the pivot under the seat to the tail, where the grab loop bolts on. */
const SUBFRAME: readonly Vec3[] = [[0.1375, 0.350, -0.1875], [0.150, 0.505, -0.352], [0.146, 0.640, -0.470], [0.128, 0.722, -0.600], [0.120, 0.742, -0.720]];

/** The bumper's tube is this thick, and its front and the grab loop's back are where the machine's published length is measured. */
export const ADDER_ENDS = { front: 0.822, back: -0.906, r: 0.0180, grab: 0.0140 } as const;
/** What is behind each peg: the pierced plate, and the hoop with its upright bars that keeps a boot off the tyre. The left one's pieces. */
function heelGuard(): { outside: THREE.BufferGeometry[]; inside: THREE.BufferGeometry[] } {
  const hoop: Vec3[] = [[0.150, 0.505, -0.352], [0.230, 0.507, -0.346], [0.408, 0.474, -0.318], [0.446, 0.430, -0.302], [0.446, 0.302, -0.256], [0.405, 0.285, -0.215], [0.330, 0.285, -0.070], [0.290, 0.285, -0.030], [0.1236, 0.2563, -0.040]];
  const topAt = (x: number): Vec3 => (x < 0.230 ? [x, 0.506, -0.349] : [x, 0.507 - ((x - 0.230) / 0.178) * 0.033, -0.346 + ((x - 0.230) / 0.178) * 0.028]);
  const outside = [
    weldedTube(hoop, 0.0115, 0.016, { bend: 0.032, steps: 2, radial: 6 }),
    weldedTube([[0.1357, 0.290, -0.170], [0.400, 0.286, -0.206]], 0.0090, 0.011, { radial: 6 }),
    weldedTube([[0.1247, 0.2558, -0.060], [0.180, 0.306, -0.010], [0.290, 0.337, 0]], 0.0120, 0.016, { bend: 0.03 }), // the bracket the peg is bolted to
  ];
  const inside = [
    ...[0.196, 0.250, 0.304, 0.358].map((x) => weldedTube([topAt(x), [x, 0.345, -0.292], [x + 0.004, 0.290 - (x - 0.132) * 0.0151, -0.170 - (x - 0.132) * 0.1362]], 0.0070, 0.010, { bend: 0.045, steps: 2, radial: 6 })),
    piercedSheet([[0.150, 0.040], [0.288, 0.036], [0.326, 0.070], [0.394, 0.202], [0.150, 0.184]], [[0.182, 0.066], [0.222, 0.066], [0.262, 0.066], [0.182, 0.106], [0.222, 0.106], [0.262, 0.106], [0.302, 0.106], [0.202, 0.146], [0.242, 0.146], [0.282, 0.146], [0.322, 0.146], [0.240, 0.176], [0.340, 0.178]].map(([x, y]) => roundHole(x, y, 0.0115, 7)), 0.003).rotateX(-Math.PI / 2).translate(0, 0.283, 0),
    bentTube([[0.239, 0.340, 0.0135], [0.239, 0.392, 0.0115], [0.239, 0.392, -0.0115], [0.239, 0.340, -0.0135]], 0.0036, { bend: 0.016, steps: 3, radial: 6 }), // the hoop at the peg's root that stops a boot sliding in
  ];
  return { outside, inside };
}

/** The loop on the frame's two ends to pull it about by, and the silencer's two hangers. */
function grabLoop(): { grab: THREE.BufferGeometry; hangers: THREE.BufferGeometry[] } {
  const E = ADDER_ENDS;
  const grab: Vec3[] = [[0.121, 0.742, -0.700], [0.133, 0.752, -0.780], [0.133, 0.782, E.back + E.grab], [-0.133, 0.782, E.back + E.grab], [-0.133, 0.752, -0.780], [-0.121, 0.742, -0.700]];
  return { grab: bentTube(grab, E.grab, { bend: 0.040, steps: 2, radial: 6 }), hangers: [...[1, -1].map((s) => box(0.030, 0.036, 0.050, s * 0.121, 0.742, -0.700, 0.004)), ...[0.070, -0.090].flatMap((d) => [box(0.068, 0.008, 0.032, 0.160, 0.712, -0.632 + d, 0.002), box(0.006, 0.050, 0.030, 0.174, 0.690, -0.632 + d, 0.001)])] };
}

/** The frame: both cradles and backbones, the uprights the arms and the engine hang on, the tubes across, and the plates things bolt to, with the heel guards and the grab loop that are welded to it. */
export function addAdderFrame(root: THREE.Object3D, MAT: MatSet): void {
  const A = ADDER_ARMS;
  const lug = (y: number, z: number): THREE.BufferGeometry[] => [-0.024, 0.024].map((d) => new THREE.BoxGeometry(0.034, 0.040, 0.006).translate(A.inner - 0.004, y, z + d));
  const left: THREE.BufferGeometry[] = [
    bentTube([...CRADLE, ...BACKBONE.slice(1).reverse()], TUBE, { bend: 0.035, steps: 1, radial: 6, closed: true }), // one loop, all the way round
    weldedTube(SUBFRAME, 0.0130, 0.018, { bend: 0.03, steps: 2, radial: 6 }),
    weldedTube([[0.078, 0.678, 0.485], [0.098, 0.440, 0.420], [0.1052, 0.2788, 0.3885]], TUBE, 0.018, { steps: 2, radial: 6 }), // the upright behind the front wheels' arms
    weldedTube([[0.0620, 0.7268, 0.3893], [0.094, 0.500, 0.300], [0.100, 0.360, 0.238], [0.108, 0.262, 0.190]], 0.0130, 0.018, { steps: 2, radial: 6 }), // down in front of the engine
  ];
  const small: THREE.BufferGeometry[] = [
    weldedTube([[0.090, 0.424, 0.762], [0.0988, 0.415, 0.4140]], 0.0130, 0.016, { radial: 6 }), // the rail the upper arms hang on
    weldedTube([[0.0977, 0.5588, 0.680], [0.0945, 0.424, 0.560]], 0.0100, 0.014),
    ...lug(A.lower, A.z + A.spreadLower), ...lug(A.lower, A.z - A.spreadLower), ...lug(A.upper, A.z + A.spreadUpper), ...lug(A.upper, A.z - A.spreadUpper),
    // The shock's bracket on the top tube, and the plates round the pivot and at the seat's tube.
    ...[-0.022, 0.022].map((d) => new THREE.BoxGeometry(0.060, 0.050, 0.006).translate(0.130, 0.630, 0.592 + d)), bevelBox(0.040, 0.018, 0.050, 0.002).translate(0.108, 0.650, 0.592),
    cast([[-0.215, 0.372], [-0.190, 0.402], [-0.135, 0.396], [-0.112, 0.360], [-0.112, 0.282], [-0.140, 0.255], [-0.170, 0.262], [-0.205, 0.330]], 1, 0.128, 0.004),
    // The engine's front mounting plate.
    cast([[0.262, 0.420], [0.232, 0.352], [0.150, 0.356], [0.150, 0.392], [0.205, 0.420]], 1, 0.094, 0.003),
  ];
  const [guard, loop] = [heelGuard(), grabLoop()];
  const both = (g: THREE.BufferGeometry): THREE.BufferGeometry[] => [g, otherSide(g)];
  const across = (y: number, z: number, x: number, r = 0.0120) => weldedTube([[-x, y, z], [x, y, z]], r, TUBE, { radial: 6 });
  put(merged([...[...left, ...guard.outside].flatMap(both), loop.grab]), MAT.frame, root, 'frameTubes');
  // What is inside that outline: the tubes across, the lugs and plates, the bars of the heel guards. Too thin to show from where the far detail starts, so left out there.
  put(merged([
    ...[...small, ...guard.inside].flatMap(both), ...loop.hangers,
    across(0.284, 0.600, 0.100), across(0.284, 0.420, 0.104), across(0.258, 0.060, 0.120), across(0.424, 0.756, 0.090), across(0.676, 0.488, 0.079), across(0.740, 0.150, 0.056), across(0.560, -0.138, 0.096), across(0.640, -0.470, 0.146), across(0.732, -0.650, 0.124),
    rod([-0.137, ADDER_PIVOT[1], ADDER_PIVOT[2]], [0.137, ADDER_PIVOT[1], ADDER_PIVOT[2]], 0.012, 8),
    lathe([[0.0150, -0.060], [0.0270, -0.056], [0.0270, 0.056], [0.0150, 0.060]], 14).rotateX(-0.094).translate(0, 0.645, 0.4677), // the column's head
    bevelBox(0.150, 0.050, 0.016, 0.002).translate(0, 0.672, 0.462), across(0.292, 0.501, 0.102),
    ...[-0.024, 0.024].map((x) => bevelBox(0.006, 0.060, 0.050, 0.001).translate(x, 0.648, -0.205)), weldedTube([[0.1466, 0.6198, -0.4523], [0.110, 0.670, -0.225], [-0.110, 0.670, -0.225], [-0.1466, 0.6198, -0.4523]], 0.0115, 0.014, { bend: 0.03, steps: 2 }), ...[1, -1].map((x) => weldedTube([[x * 0.0985, 0.670, -0.2235], [x * 0.0717, 0.652, -0.070]], 0.0105, 0.013, { radial: 6 })), // what the shock hangs from
  ]), MAT.frame, root, 'frameFittings').userData.farOff = true;
  // The rubber bushes the arms turn in lie along the arms' own hinge, so they stay with the frame.
  const bushes: THREE.BufferGeometry[] = [];
  for (const [y, d] of [[A.lower, A.spreadLower], [A.upper, A.spreadUpper]]) for (const f of [1, -1]) bushes.push(new THREE.CylinderGeometry(0.0165, 0.0165, 0.040, 10).rotateX(Math.PI / 2).translate(A.inner, y, A.z + f * d));
  const column = lathe([[0.032, -0.022], [0.031, -0.004], [0.026, 0.004], [0.029, 0.010], [0.023, 0.017], [0.026, 0.023], [0.0175, 0.032]], 18).rotateX(-0.094).translate(0, 0.885, 0.4451);
  // The rubber round the steering column where it comes up through the blue.
  const collar = lathe([[0.026, -0.020], [0.025, 0.004], [0.020, 0.012], [0.016, 0.013]], 12).rotateX(-0.094).translate(0, 0.896, 0.4440);
  put(merged([...bushes.flatMap((g) => [g, otherSide(g)]), column, collar]), MAT.rubber, root);
  const heads: Vec3[] = [[0.1525, ADDER_PIVOT[1], ADDER_PIVOT[2]], [0.1615, 0.618, 0.6205], [0.1095, 0.380, 0.240], [0.1095, 0.372, 0.165]];
  root.add(bolts([...heads, ...flipX(heads)], [[1, 0, 0], [0, 0, 1], [1, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [-1, 0, 0], [-1, 0, 0]], MAT.chrome, { size: 0.016, kind: 'hex' }));
  // The steering column, up through the nose behind the lamp.
  put(rod([0, 0.290, 0.501], [0, 0.955, 0.4385], 0.0155, 10), MAT.steel, root);
}

/** One front arm, about its inner end: an A of tube falling to the ball joint at `long`, the lower with the shock's foot. */
export function adderArm(s: number, long: number, lower: boolean): { tubes: THREE.BufferGeometry; steel: THREE.BufferGeometry | null } {
  const A = ADDER_ARMS;
  const [spread, fall] = lower ? [A.spreadLower, A.fallLower] : [A.spreadUpper, A.fallUpper];
  const at = (x: number, y: number, z: number): Vec3 => [s * x, y, z];
  const leg = (d: number) => bentTube([at(0, 0, d * spread), at(long * 0.62, -fall * 0.62, d * spread * (lower ? 0.58 : 0.50)), at(long, -fall, 0)], 0.0125, { bend: 0.06, steps: 3, radial: 8 });
  const S = ADDER_SHOCK;
  const tubes = [leg(1), leg(-1), bevelBox(0.052, 0.012, 0.036, 0.003).translate(s * (long - 0.018), -fall + 0.002, 0)];
  const ball = new THREE.SphereGeometry(0.018, 10, 8).translate(s * long, -fall, 0);
  if (lower) {
    const y = -(fall * S.out) / long;
    tubes.push(rod(at(S.out, y, -0.082), at(S.out, y, 0.082), 0.0105, 8), ...[-0.018, 0.018].map((z) => bevelBox(0.040, 0.044, 0.005, 0.001).translate(s * S.out, y + 0.018, z)));
    return { tubes: merged(tubes), steel: merged([ball, rod(at(-0.060, 0.062, -0.076), at(long + 0.004, -fall + 0.066, -0.090), 0.0065, 6)]) }; // and the track rod
  }
  // The upper one carries the brake's hose up off the wheel on a wire bracket.
  tubes.push(bentTube([at(long * 0.62, -fall * 0.62, -0.038), at(long * 0.58, 0.050, -0.046), at(long * 0.44, 0.050, -0.056), at(long * 0.44, -fall * 0.44, -0.066)], 0.0035, { bend: 0.012, steps: 2, radial: 5 }));
  return { tubes: merged([...tubes, ball]), steel: null };
}
/** The brake's hose down the upper arm to the wheel, in its coiled guard: about the arm's inner end. */
export function adderArmHose(s: number, long: number): THREE.BufferGeometry {
  const pts: Vec3[] = [[s * 0.010, 0.006, -0.100], [s * long * 0.28, 0.030, -0.088], [s * long * 0.50, 0.040, -0.060], [s * long * 0.70, 0.000, -0.034], [s * long * 0.90, -0.046, -0.020], [s * (long + 0.022), -0.066, -0.026]];
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const rings = Array.from({ length: 11 }, (_, i): THREE.BufferGeometry => {
    const t = 0.20 + i * 0.062;
    const g = new THREE.CylinderGeometry(0.0072, 0.0072, 0.0060, 6, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(t)));
    const p = curve.getPointAt(t);
    return g.translate(p.x, p.y, p.z);
  });
  return merged([cableGeometry(pts, 0.0045, { sag: 0, steps: 5, radial: 5 }), ...rings]);
}

/** The swingarm, about its pivot, out to the axle at (0, `y`, `z`): one deep silver casting, the housing the axle runs in, the disc and its caliper on the right, and the guards under them. */
export function addAdderSwingarm(g: THREE.Object3D, MAT: MatSet, metal: THREE.Material, y: number, z: number): void {
  const arm: [number, number][] = [[0.026, 0.018], [0, 0.036], [-0.070, 0.042], [-0.190, 0.030], [-0.350, 0.004], [z + 0.055, y + 0.044], [z - 0.045, y + 0.044], [z - 0.045, y - 0.040], [z + 0.040, y - 0.040], [-0.350, -0.062], [-0.190, -0.044], [-0.070, -0.040], [0, -0.030], [0.026, -0.014]];
  const S = ADDER_REAR_SHOCK;
  put(merged([
    ...[1, -1].map((s) => cast(arm, s, 0.044, 0.022)),
    // The deck between its arms, open where the shock comes down through it.
    box(0.090, 0.012, 0.075, 0, 0.026, -0.075, 0.002), box(0.090, 0.012, 0.110, 0, -0.004, -0.345, 0.002), box(0.090, 0.075, 0.090, 0, y + 0.002, z + 0.010, 0.004),
    rod([-0.066, 0, 0], [0.066, 0, 0], 0.026, 12), rod([-0.090, y, z], [0.090, y, z], 0.034, 16),
    rod([-0.046, S.y, S.z], [0.046, S.y, S.z], 0.012, 8),
    ...[y + 0.046, y - 0.043].map((h) => bevelBox(0.078, 0.010, 0.050, 0.003).translate(0, h, z - 0.012)),
  ]), metal, g);
  put(rod([-0.375, y, z], [0.375, y, z], 0.0155, 12), MAT.steel, g);
  put(merged([
    ...[1, -1].flatMap((s) => [0.140, 0.165].map((x) => new THREE.CylinderGeometry(0.0265, 0.0265, 0.020, 6).rotateZ(Math.PI / 2).translate(s * x, y, z))),
    box(0.050, 0.070, 0.070, -0.128, y + 0.088, z + 0.052, 0.008), box(0.026, 0.040, 0.046, -0.164, y + 0.090, z + 0.050, 0.006),
    // the plates that guard the sprocket and the disc from below
    cast([[z + 0.080, y - 0.046], [z + 0.020, y - 0.118], [z - 0.070, y - 0.110], [z - 0.090, y - 0.046]], 1, 0.062, 0.003), cast([[z + 0.080, y - 0.046], [z + 0.020, y - 0.118], [z - 0.070, y - 0.110], [z - 0.090, y - 0.046]], -1, 0.104, 0.003), box(0.020, 0.012, 0.080, -0.096, y - 0.044, z, 0.002),
    rod([-0.128, y + 0.088, z + 0.088], [-0.066, 0.004, -0.150], 0.0085, 8), // the caliper's stay
  ]), MAT.engineDark, g);
  const holes = Array.from({ length: 12 }, (_, i) => roundHole(Math.cos((i / 12) * Math.PI * 2) * 0.078, Math.sin((i / 12) * Math.PI * 2) * 0.078, 0.0065, 6));
  put(piercedSheet(roundHole(0, 0, 0.095, 28), holes, 0.005).rotateY(Math.PI / 2).translate(-0.1265, y, z), MAT.alloy, g);
}

// Engine -----------------------------------------------------------------------

/** Where the carb is, behind the barrel. */
export const ADDER_BAY = { y: 0.540, z: -0.062, r: 0.029, len: 0.090 } as const;
/** The fuel tap, low under the tank's edge at the right knee, where the hand finds it (the real one is 9 cm further in, over the carb, where you could not see it from the seat). */
export const ADDER_TAP_AT: readonly number[] = [-0.166, 0.672, 0.060];
/** The radiator's cap, reached down through the top opening in the nose, and where it steams. */
export const ADDER_RADIATOR = { cap: [0.048, 0.818, 0.464], steam: { x: 0, y: 0.815, z: 0.530 } } as const;

/** The engine: blue cases with the flywheel's cover and the pierced sprocket's on the left and the clutch's on the right, the smooth water-cooled barrel and its head leaning forward, and a marker for each part a job by hand works on. */
export function buildAdderEngine(root: THREE.Object3D, MAT: MatSet, blue: THREE.Material): THREE.Group {
  const engine = new THREE.Group();
  engine.name = 'engine';
  root.add(engine);
  put(loftGeometry([{ z: 0.190, w: 0.120, y0: 0.335, y1: 0.440 }, { z: 0.160, w: 0.190, y0: 0.302, y1: 0.480 }, { z: 0.050, w: 0.206, y0: 0.292, y1: 0.500 }, { z: -0.070, w: 0.190, y0: 0.300, y1: 0.480 }, { z: -0.112, w: 0.130, y0: 0.330, y1: 0.440 }], { exponent: 4 }), blue, engine, 'crankcase');
  const pierced = piercedSheet([[0.070, 0.330], [0.104, 0.330], [0.118, 0.350], [0.132, 0.440], [0.120, 0.462], [0.046, 0.440], [0.040, 0.420], [0.050, 0.352]],
    [[0.066, 0.365], [0.090, 0.360], [0.062, 0.390], [0.086, 0.386], [0.109, 0.382], [0.060, 0.415], [0.083, 0.412], [0.106, 0.410], [0.096, 0.437], [0.119, 0.433]].map(([x, y]) => roundHole(x, y, 0.0075, 7)), 0.012);
  put(merged([
    disc([[0.090, 0], [0.090, 0.016], [0.082, 0.026], [0.072, 0.030], [0.066, 0.026], [0.001, 0.026]], 1, 0.112, 0.386, 0.055, 26),
    cast([[0.150, 0.350], [0.166, 0.414], [0.150, 0.470], [0.100, 0.505], [0.020, 0.512], [-0.040, 0.480], [-0.055, 0.420], [-0.050, 0.330], [0.020, 0.300], [0.100, 0.306]], 1, 0.098, 0.014),
    pierced.rotateY(Math.PI / 2).translate(0.112, 0, 0), // turned, its x runs back along the machine
    cast([[-0.122, 0.392], [-0.105, 0.440], [-0.055, 0.476], [0.020, 0.484], [0.080, 0.476], [0.130, 0.452], [0.152, 0.400], [0.146, 0.335], [0.110, 0.308], [0.040, 0.300], [-0.050, 0.304], [-0.105, 0.330]], -1, 0.100, 0.030),
    cast([[-0.090, 0.392], [-0.075, 0.430], [-0.030, 0.456], [0.030, 0.454], [0.064, 0.420], [0.066, 0.360], [0.036, 0.322], [-0.030, 0.318], [-0.078, 0.342]], -1, 0.134, 0.012),
    disc([[0.034, 0], [0.034, 0.018], [0.026, 0.026], [0.001, 0.026]], -1, -0.130, 0.396, 0.112, 18), // the water pump
  ]), blue, engine);
  const on = (s: number, x: number, pts: readonly (readonly [number, number])[]): Vec3[] => pts.map(([z, y]) => [s * x, y, z]);
  const heads = [...on(1, 0.1195, [[0.138, 0.470], [0.010, 0.500], [0.152, 0.360], [-0.040, 0.335]]), ...on(1, 0.1265, [[-0.052, 0.436], [-0.110, 0.440]]), ...on(-1, 0.1375, [[-0.100, 0.424], [0.080, 0.466], [0.134, 0.338], [0.000, 0.310], [-0.092, 0.334]])];
  engine.add(bolts(heads, heads.map(([x]): Vec3 => [Math.sign(x), 0, 0]), MAT.chrome, { size: 0.009, kind: 'hex', washer: false }));
  put(rod([-0.146, 0.424, -0.016], [-0.149, 0.424, -0.016], 0.0120, 14), MAT.hole, engine); // the oil's sight glass
  partMark(engine, 'drainPlug', 0, 0.296, 0.020);
  partMark(engine, 'sump', 0, 0.295, 0.120);
  partMark(engine, 'engineMounts', 0.104, 0.372, 0.172);
  partMark(engine, 'beltCover', 0.139, 0.386, 0.055); // the flywheel's cover, on the left
  partMark(engine, 'driveBelt', 0.112, 0.386, 0.055);
  partMark(engine, 'clutchCover', -0.148, 0.386, -0.017);
  partMark(engine, 'clutchPlates', -0.118, 0.386, -0.017);

  // The barrel and the head on it, leaning forward together.
  const cyl = new THREE.Group();
  cyl.position.set(0, 0.470, 0.085);
  cyl.rotation.x = 0.36;
  engine.add(cyl);
  put(merged([box(0.142, 0.118, 0.142, 0, 0.040, 0, 0.022), box(0.158, 0.016, 0.158, 0, 0.004, 0, 0.004), box(0.156, 0.014, 0.156, 0, 0.096, 0, 0.004), box(0.080, 0.058, 0.026, 0, 0.044, 0.076, 0.008), box(0.090, 0.062, 0.028, 0, 0.050, -0.076, 0.008), box(0.050, 0.050, 0.020, 0.073, 0.036, 0.024, 0.006)]), blue, cyl, 'cylinder').userData.farOff = true; // with its head, which is small: from far off they are dark behind the tank
  put(merged([box(0.154, 0.030, 0.154, 0, 0.118, 0, 0.012), lathe([[0.070, 0.128], [0.064, 0.150], [0.044, 0.160], [0.001, 0.162]], 20), box(0.050, 0.030, 0.046, 0.030, 0.146, 0.052, 0.008)]), blue, cyl, 'cylinderHead');
  const nuts: Vec3[] = [0, 1, 2, 3, 4].map((i): Vec3 => [Math.cos((i / 5) * Math.PI * 2 + 0.5) * 0.061, 0.1335, Math.sin((i / 5) * Math.PI * 2 + 0.5) * 0.061]);
  cyl.add(bolts(nuts, [0, 1, 0], MAT.chrome, { size: 0.013, kind: 'hex', washer: false }));
  partMark(cyl, 'engineTop', 0, 0.196, 0);
  partMark(cyl, 'piston', 0, 0.030, 0.070);
  partMark(cyl, 'headNuts', 0.053, 0.150, 0.030);
  // The plug, up out of the middle of the head, with its cap on it and the lead away to the coil under the tank.
  const [a, b]: [Vec3, Vec3] = [[0, 0.160, 0], [0, 0.200, -0.006]];
  put(merged([rod(a, b, 0.0105, 8), rod(b, [0.022, 0.206, -0.020], 0.0085, 6)]), MAT.rubber, cyl, 'plugCap');
  put(cableGeometry([[0.022, 0.206, -0.020], [0.052, 0.194, -0.070], [0.046, 0.176, -0.150]], 0.0035, { sag: 0.008, radial: 5 }), MAT.rubber, cyl);
  const seat = partMark(cyl, 'plugSeat', a[0], a[1], a[2]);
  seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
  partMark(cyl, 'thermostatHousing', 0.030, 0.158, 0.070); // where the top hose leaves the head
  partMark(engine, 'hoseClip', 0.072, 0.765, 0.476); // and its clip at the radiator
  partMark(engine, 'radiatorCap', ...ADDER_RADIATOR.cap);
  return engine;
}

/** The radiator's hoses: from the head under the exhaust and between the frame's tubes to its top, and from its foot back to the pump. */
export function adderHoses(): { top: { hose: THREE.BufferGeometry; clamps: THREE.BufferGeometry }; low: { hose: THREE.BufferGeometry; clamps: THREE.BufferGeometry } } {
  const top = hoseGeometry([[0.031, 0.594, 0.206], [0.045, 0.565, 0.250], [0.050, 0.600, 0.385], [0.104, 0.720, 0.420], [0.066, 0.768, 0.484]], 0.0145, { sag: 0, steps: 7, radial: 9 });
  const low = hoseGeometry([[-0.156, 0.396, 0.112], [-0.150, 0.396, 0.200], [-0.118, 0.420, 0.300], [-0.030, 0.530, 0.480], [-0.066, 0.690, 0.570]], 0.0155, { sag: 0, steps: 7, radial: 9 });
  return { top, low };
}

/** What goes to the engine: the radiator behind the nose with its cap and two hoses, the carb with its boots, the air box, the fuel's hose from the tap, and the two cables. */
export function addAdderBay(root: THREE.Object3D, MAT: MatSet): void {
  // The radiator leans with the nose, its tanks at its sides and its fins between them.
  const lean = -0.80;
  const core = new THREE.Group();
  core.position.set(0, 0.743, 0.5415);
  core.rotation.x = lean;
  root.add(core);
  const fins = Array.from({ length: 11 }, (_, i) => bevelBox(0.118, 0.0035, 0.026, 0.0005).translate(0, -0.074 + i * 0.0148, 0));
  put(merged([...fins, ...[-1, 1].map((s) => box(0.018, 0.176, 0.030, s * 0.066, 0, 0, 0.004)), rod([0.048, 0.086, 0], [0.048, 0.102, 0], 0.013, 12), box(0.150, 0.010, 0.032, 0, 0.088, 0, 0.002), box(0.150, 0.010, 0.032, 0, -0.088, 0, 0.002)]), MAT.engineDark, core);
  core.updateMatrix();
  put(merged([new THREE.CylinderGeometry(0.019, 0.019, 0.009, 14).translate(0.048, 0.105, 0), bevelBox(0.044, 0.005, 0.010, 0.001).translate(0.048, 0.1115, 0)]).applyMatrix4(core.matrix), MAT.steel, root); // its cap
  put(box(0.114, 0.172, 0.003, 0, 0, -0.0125, 0.001).applyMatrix4(core.matrix), MAT.plastic, root); // its back, with the big black parts, so that from far off it still stands dark behind the nose
  const { top, low } = adderHoses();
  put(merged([top.hose, low.hose]), MAT.rubber, root);
  put(merged([top.clamps, low.clamps]), MAT.steel, root);

  const C = ADDER_BAY;
  const carb = put(new THREE.CylinderGeometry(C.r, C.r, C.len, 16).rotateX(Math.PI / 2), MAT.engine, root, 'carb');
  carb.position.set(0, C.y, C.z);
  partMark(carb, 'floatBowl', 0, -0.072, 0);
  put(merged([
    box(0.052, 0.040, 0.060, 0, C.y - 0.046, C.z, 0.006), box(0.060, 0.008, 0.066, 0, C.y - 0.030, C.z, 0.002), box(0.044, 0.060, 0.046, 0, C.y + 0.036, C.z, 0.006), new THREE.CylinderGeometry(0.025, 0.025, 0.016, 14).translate(0, C.y + 0.072, C.z),
    new THREE.CylinderGeometry(0.006, 0.006, 0.012, 6).translate(0, C.y - 0.070, C.z), rod([0.028, C.y, C.z], [0.040, C.y, C.z], 0.009, 8),
  ]), MAT.engine, root);
  const inlet = hoseGeometry([[0, C.y, C.z + C.len / 2 - 0.004], [0, 0.522, 0.006], [0, 0.512, 0.028]], 0.030, { sag: 0, steps: 3, radial: 12 });
  const boot = hoseGeometry([[0, C.y, C.z - C.len / 2 + 0.004], [0, 0.565, -0.145], [0, 0.640, -0.160]], 0.031, { sag: 0, steps: 3, radial: 12 });
  put(merged([inlet.hose, boot.hose]), MAT.rubber, root, 'intakeBoot');
  put(merged([inlet.clamps, boot.clamps]), MAT.steel, root);
  put(box(0.176, 0.112, 0.230, 0, 0.7070, -0.372, 0.015), MAT.plastic, root, 'airbox');
  put(box(0.096, 0.060, 0.120, 0, 0.6920, -0.180, 0.012), MAT.plastic, root); // its front, over the carb's boot
  const [tx, ty, tz] = ADDER_TAP_AT;
  put(hoseGeometry([[tx, ty - 0.050, tz], [-0.150, 0.590, 0.020], [-0.090, 0.560, -0.030], [-0.024, C.y + 0.024, C.z]], 0.0045, { sag: 0.012, radial: 6, clamps: false }).hose, MAT.rubber, root, 'fuelHose');
  put(merged([box(0.004, 0.056, 0.044, tx + 0.0215, ty + 0.010, tz, 0.001), box(0.090, 0.006, 0.040, tx + 0.066, ty + 0.036, tz, 0.001)]), MAT.alloy, root);
  put(cableGeometry([[-0.040, 0.915, 0.450], [-0.075, 0.800, 0.400], [-0.062, 0.730, 0.200], [-0.035, 0.700, 0.000], [0, C.y + 0.080, C.z]], 0.0035, { sag: 0.01, steps: 6, radial: 5 }), MAT.rubber, root);
  put(cableGeometry([[0.040, 0.915, 0.450], [0.062, 0.800, 0.400], [0.110, 0.660, 0.420], [0.150, 0.430, 0.520], [0.112, 0.430, 0.524]], 0.0042, { sag: 0.01, steps: 6, radial: 5 }), MAT.rubber, root);
}

/** The exhaust's pipe and the welds round it, in the engine's frame: out of the front of the barrel, down and round in a fat loop on the right, back over the engine's left, and thin into the silencer. */
export function adderPipe(): { chamber: THREE.BufferGeometry; seams: THREE.BufferGeometry } {
  const path: Vec3[] = [[0, 0.500, 0.180], [-0.020, 0.450, 0.245], [-0.070, 0.385, 0.300], [-0.130, 0.372, 0.345], [-0.165, 0.440, 0.385], [-0.160, 0.550, 0.390], [-0.110, 0.630, 0.365], [-0.030, 0.655, 0.300], [0.050, 0.656, 0.200], [0.104, 0.642, 0.080], [0.113, 0.630, -0.050], [0.112, 0.622, -0.170], [0.116, 0.610, -0.310], [0.172, 0.594, -0.480]];
  const chamber = expansionChamber(path, [0.023, 0.026, 0.031, 0.037, 0.043, 0.049, 0.053, 0.055, 0.052, 0.043, 0.032, 0.021, 0.016, 0.016, 0.016], { steps: 28, radial: 11 });
  // The seams where its halves and its cones are welded, standing a little proud.
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const seam = (t: number, r: number): THREE.BufferGeometry => {
    const g = new THREE.TorusGeometry(r, 0.0028, 4, 14);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangent(t)));
    const p = curve.getPoint(t); // by the curve's own count, as the chamber's radii go
    return g.translate(p.x, p.y, p.z);
  };
  return { chamber, seams: merged([seam(0.30, 0.0435), seam(0.46, 0.0543), seam(0.60, 0.0480)]) };
}

/** The exhaust, in the engine's frame, with the black silencer under the left mudguard on its end. Returns where its smoke comes out. */
export function addAdderExhaust(engine: THREE.Object3D, MAT: MatSet): THREE.Vector3 {
  const [x, y, z] = [0.192, 0.584, -0.632];
  const { chamber, seams } = adderPipe();
  put(chamber, MAT.plastic, engine);
  put(merged([seams, box(0.014, 0.030, 0.022, -0.130, 0.668, 0.376, 0.003)]), MAT.rubber, engine); // with the hoses, which are left out from far off
  const can = put(merged([
    loftGeometry([{ z: 0.150, w: 0.050, y0: -0.026, y1: 0.030 }, { z: 0.136, w: 0.092, y0: -0.060, y1: 0.058 }, { z: 0.118, w: 0.112, y0: -0.076, y1: 0.070 }, { z: -0.118, w: 0.112, y0: -0.078, y1: 0.072 }, { z: -0.150, w: 0.098, y0: -0.062, y1: 0.064 }, { z: -0.182, w: 0.078, y0: -0.034, y1: 0.044 }], { exponent: 3.2, segments: 18 }),
    ...[1, -1].map((s) => box(0.006, 0.005, 0.250, s * 0.0560, -0.004, 0, 0.001)), // the seam its halves are folded together on
    ...[0.060, -0.020].flatMap((d) => [0.030, -0.034].map((h) => box(0.006, 0.012, 0.056, 0.0545, h, d, 0.002))), // the ribs pressed in its side
    ...[0.070, -0.090].map((d) => box(0.028, 0.046, 0.044, 0, 0.082, d, 0.003)),
  ]), MAT.plastic, engine, 'silencer');
  can.position.set(x, y, z);
  partMark(can, 'exhaustJoint', -0.012, 0.008, 0.150);
  can.add(bolts([[0.015, 0.092, 0.070], [0.015, 0.092, -0.090]], [1, 0, 0], MAT.steel, { size: 0.015, kind: 'hex' }));
  const tip = put(lathe([[0.036, 0], [0.036, 0.068], [0.032, 0.068], [0.032, 0.012]], 18).rotateX(-Math.PI / 2), MAT.plastic, engine);
  tip.position.set(x, y + 0.004, z - 0.176);
  partMark(engine, 'silencerTip', x, y + 0.004, z - 0.244);
  const baffle = put(merged([new THREE.RingGeometry(0.014, 0.0325, 18).rotateY(Math.PI)]), MAT.plastic, engine, 'silencerBaffle');
  baffle.position.set(x, y + 0.004, z - 0.200);
  put(new THREE.CircleGeometry(0.0325, 14).rotateY(Math.PI), MAT.hole, engine).position.set(x, y + 0.004, z - 0.190);
  return new THREE.Vector3(x, y + 0.006, z - 0.256);
}

// Feet -------------------------------------------------------------------------

/** Where a driver's boots rest, on the teeth of the pegs. */
export const ADDER_FOOT: readonly [number, number, number] = [0.290, 0.356, 0.0];

/** What the feet have: a toothed peg each side, the gear lever on the left, the brake pedal on the right and the kickstart. */
export function addAdderFeet(root: THREE.Object3D, engine: THREE.Object3D, MAT: MatSet, metal: THREE.Material): void {
  const peg = toothedPeg(0.110, 0.040, 8);
  for (const s of [1, -1]) put(peg, MAT.frame, root, s > 0 ? 'pegLeft' : 'pegRight').position.set(s * 0.290, 0.340, 0);
  // The gear lever's ribbed end, and the brake pedal with its toothed ring.
  put(merged([
    bentTube([[0.118, 0.336, -0.082], [0.158, 0.336, -0.082], [0.172, 0.334, -0.050], [0.182, 0.330, 0.098]], 0.0068, { bend: 0.018, steps: 2, radial: 6 }), rod([0.170, 0.330, 0.100], [0.236, 0.330, 0.104], 0.0095, 10),
    ...[0.186, 0.198, 0.210, 0.222].map((x) => rod([x, 0.330, 0.1012], [x + 0.005, 0.330, 0.1015], 0.0112, 10)),
    rod([-0.130, 0.316, -0.200], [-0.186, 0.316, -0.200], 0.0125, 10), bentTube([[-0.176, 0.316, -0.200], [-0.178, 0.316, -0.090], [-0.196, 0.312, 0.000], [-0.226, 0.326, 0.082]], 0.0085, { bend: 0.03, steps: 3, radial: 7 }),
    new THREE.TorusGeometry(0.0200, 0.0052, 6, 16).rotateX(Math.PI / 2).scale(1.25, 1, 1).translate(-0.236, 0.332, 0.100),
    ...Array.from({ length: 10 }, (_, i) => new THREE.ConeGeometry(0.0036, 0.007, 4).translate(-0.236 + Math.cos((i / 5) * Math.PI) * 0.025, 0.340, 0.100 + Math.sin((i / 5) * Math.PI) * 0.020)),
  ]), metal, root);
  // The kickstart, folded up beside the carb: its foot turns out as you put yours on it and it swings back and down (quad.ts poses it).
  const kick = new THREE.Group();
  kick.name = 'kickStart';
  kick.userData.keep = true;
  kick.userData.restAngle = 0;
  kick.userData.sweep = -2.3; // right down beside the peg, just ahead of the heel guard's bars
  kick.position.set(-0.156, 0.429, -0.108);
  put(merged([
    rod([0.036, 0, 0], [-0.014, 0, 0], 0.016, 12), rod([-0.014, 0, 0], [-0.018, 0, 0], 0.010, 10), bentTube([[-0.004, 0.004, 0.004], [-0.012, 0.046, 0.044], [-0.017, 0.072, 0.050], [-0.018, 0.162, 0.062]], 0.0082, { bend: 0.03, steps: 3, radial: 8 }),
    rod([-0.018, 0.148, 0.061], [-0.018, 0.157, 0.062], 0.0125, 10),
  ]), metal, kick);
  const foot = kickFoot(kick, [-0.018, 0.163, 0.062]);
  put(merged([rod([0, -0.0060, 0], [0, 0.0080, 0], 0.0125, 10), bentTube([[0, 0, 0], [-0.018, 0, 0.034], [-0.042, -0.002, 0.080]], 0.0080, { bend: 0.02, steps: 2, radial: 8 })]), metal, foot);
  engine.add(kick);
}

// Ends -------------------------------------------------------------------------

/** Its spotlamps stand on the bumper's bar: its headlamp is on the bars and turns with them, and nothing is beside it to bolt them to. */
export const ADDER_KIT: KitFit = { spot: { y: 0.552, z: ADDER_ENDS.front, rise: 0.082, back: -0.030 } };

/** The bumper's bar and the loop under it, the ribbed black guard behind them, and the tail lamp. */
export function addAdderEnds(root: THREE.Object3D, MAT: MatSet): void {
  const E = ADDER_ENDS;
  const bar: Vec3[] = [[0.176, 0.560, 0.728], [0.146, 0.552, E.front], [-0.146, 0.552, E.front], [-0.176, 0.560, 0.728]];
  const loop: Vec3[] = [[0.078, 0.552, E.front - 0.004], [0.072, 0.420, 0.795], [0, 0.396, 0.790], [-0.072, 0.420, 0.795], [-0.078, 0.552, E.front - 0.004]];
  put(merged([
    bentTube(bar, E.r, { bend: 0.050, steps: 3, radial: 7 }), bentTube(loop, 0.0135, { bend: 0.050, steps: 2, radial: 6 }), weldedTube([[0, 0.398, 0.790], [0, 0.300, 0.745], [0, 0.2874, 0.660]], 0.0105, 0.014), weldedTube([[-0.0973, 0.2874, 0.660], [0.0973, 0.2874, 0.660]], 0.0120, 0.016),
    ...pair([[0.142, 0.556, 0.806], [0.128, 0.586, 0.735], [0.0976, 0.596, 0.636]], 0.0105, { bend: 0.03, steps: 2, radial: 7 }),
  ]), MAT.frame, root, 'bumper');
  const caps = [1, -1].map((s) => rod([s * 0.1740, 0.5594, 0.734], [s * 0.1785, 0.5608, 0.7195], 0.0187, 12));
  // The black guard in front of the radiator's foot, behind the loop, with its finger-wide ribs.
  const guard = [box(0.150, 0.150, 0.012, 0, 0.486, 0.722, 0.010), ...[-0.050, -0.017, 0.017, 0.050].map((x) => box(0.019, 0.112, 0.014, x, 0.484, 0.729, 0.008))];
  // The lamp at the back, on its black mount.
  put(box(0.124, 0.052, 0.026, 0, 0.676, -0.788, 0.008), MAT.tail, root);
  put(merged([...caps, ...guard, box(0.132, 0.060, 0.030, 0, 0.676, -0.762, 0.006), box(0.060, 0.050, 0.100, 0, 0.7095, -0.700, 0.004)]), MAT.plastic, root);
}

/** The blue spider in the middle of a front wheel, and the round carrier in the middle of a back one: `out` from the wheel's middle, on the side `s`. */
export function adderHub(s: number, out: number, front: boolean): THREE.BufferGeometry {
  const star = Array.from({ length: front ? 40 : 22 }, (_, i): [number, number] => {
    const a = (i / (front ? 40 : 22)) * Math.PI * 2;
    const r = front ? 0.043 + 0.031 * Math.max(0, Math.cos(a * 4)) ** 0.7 : 0.058;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const holes = front ? [0, 1, 2, 3].map((i) => roundHole(Math.cos((i / 2) * Math.PI) * 0.047, Math.sin((i / 2) * Math.PI) * 0.047, 0.0095, 8)) : [];
  const g = merged([piercedSheet(star, holes, 0.010), new THREE.CylinderGeometry(0.024, 0.028, 0.020, 14).rotateX(Math.PI / 2).translate(0, 0, 0.018)]);
  g.rotateY((s * Math.PI) / 2).translate(s * out, 0, 0);
  return g;
}

