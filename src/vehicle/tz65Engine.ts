import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { box, kickFoot, merged, put } from './quadPieces.ts';
import { hexBolt, plate, rib, roundedOutline, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { expansionChamber, piercedSheet, roundHole } from './detail/sports.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { CHOKE_KNOB, CHOKE_MARK } from './tz65Detail.ts';
import { chokeSymbol } from './hornetDetail.ts';
import { markBelow, partMark } from './partMarks.ts';
import { TZ_CARB, TZ_ENGINE, TZ_EXHAUST, TZ_RADIATOR, TZ_TAP } from './tz65Body.ts';

// The mini moto's water-cooled two-stroke (#2338), off close photos of a real one from both sides: the crankcase between two round covers, a square
// finless barrel leaning forward under its head, the carb with its choke plunger and hoses behind, one radiator on the left and the fat black chamber
// curled over the right.

const E = TZ_ENGINE;
/** Bolt heads round a cover, `n` of them on a circle of `r` about (y, z), standing out at x. */
const ring = (n: number, r: number, y: number, z: number, x: number, turn = 0): THREE.BufferGeometry[] => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2;
  return hexBolt([x - Math.sign(x) * 0.008, y + Math.sin(a) * r, z + Math.cos(a) * r], [x, y + Math.sin(a) * r, z + Math.cos(a) * r], 0.0052);
});

/** The bottom end: the cases, the flywheel's cover with the sprocket's guard on the left, the clutch's, the water pump's and the gear's covers on the right. */
function addCases(root: THREE.Object3D, MAT: MatSet): void {
  const { case: c, flywheel: f, clutch: k, sprocket: s } = E;
  const side: [number, number][] = [[-0.070, -0.034], [-0.052, -0.066], [0.040, -0.072], [0.088, -0.040], [0.104, 0.010], [0.092, 0.062], [0.040, 0.082], [-0.040, 0.074], [-0.084, 0.034]];
  put(merged([
    plate(side.map(([z, y]): [number, number] => [-(c.z + z), c.y + y]), -0.064, 0.114, 0.008).rotateY(Math.PI / 2),
    // On the right the cover's casting stands out all round behind the round ones.
    plate([[0.080, 0.322], [0.050, 0.316], [-0.020, 0.320], [-0.056, 0.352], [-0.062, 0.408], [-0.030, 0.436], [0.040, 0.446], [0.112, 0.442], [0.164, 0.400], [0.170, 0.352], [0.130, 0.330]].map(([z, y]): [number, number] => [-z, y]), -0.104, 0.046, 0.006).rotateY(Math.PI / 2),
  ]), MAT.engine, root, 'crankcase');
  const flat = (r: number, deep: number, out: number): [number, number][] => [[r, 0], [r, deep * 0.66], [r - 0.004, deep * 0.80], [r - 0.020, deep], [0.0001, deep + out]];
  put(turned([0.046, f.y, f.z], [1, f.y, f.z], flat(f.r, f.x - 0.046, 0.0004), 24), MAT.engine, root, 'flywheelCover');
  put(merged([
    turned([-0.100, k.y, k.z], [-1, k.y, k.z], flat(k.r, 0.0215, 0), 24), turned([-0.100, 0.430, 0.094], [-1, 0.430, 0.094], [[0.0270, 0], [0.0270, 0.009], [0.0240, 0.013], [0.0135, 0.0135], [0.0135, 0.0165], [0.0001, 0.0165]], 16),
    turned([-0.100, 0.362, 0.142], [-1, 0.362, 0.142], [[0.0240, 0], [0.0230, 0.010], [0.0160, 0.016], [0.0001, 0.018]], 16),
  ]), MAT.alloy, root);
  put(merged([...ring(6, k.r + 0.0065, k.y, k.z, -0.1100, 0.3), ...ring(5, f.r + 0.0040, f.y, f.z, 0.0620, 0.5), ...ring(4, 0.0290, 0.362, 0.142, -0.1070, 0.6)]), MAT.steel, root);
  // The guard over the front sprocket, pierced, bolted on behind the flywheel's cover.
  const guard = piercedSheet([[-0.052, 0.446], [-0.012, 0.430], [0.020, 0.404], [0.030, 0.378], [0.020, 0.336], [-0.002, 0.330], [-0.010, 0.354], [-0.020, 0.372], [-0.052, 0.380], [-0.060, 0.404]].map(([z, y]): [number, number] => [-z, y]),
    [[[0.040, 0.402], [0.040, 0.426], [0.020, 0.420], [0.018, 0.404]], roundHole(0.000, 0.392, 0.012, 7), [[-0.006, 0.374], [-0.014, 0.350], [0.000, 0.350], [0.006, 0.366]]], 0.004).rotateY(Math.PI / 2).translate(0.076, 0, 0);
  put(merged([guard, rod([0.040, 0.420, 0.004], [0.077, 0.420, 0.004], 0.0060, 8), rod([0.040, 0.342, 0.012], [0.077, 0.342, 0.012], 0.0060, 8)]), MAT.alloy, root);
  partMark(root, 'sump', 0, c.y - 0.074, c.z + 0.02);
  partMark(root, 'engineMounts', 0.060, 0.346, 0.110);
  // Its belt is under the clutch's cover (#1466).
  partMark(root, 'beltCover', k.x, k.y, k.z);
  partMark(root, 'driveBelt', k.x + 0.014, k.y, k.z);
  put(merged([box(0.122, 0.018, 0.022, 0, 0.318, 0.140, 0.004), rod([-0.066, 0.346, 0.110], [0.066, 0.346, 0.110], 0.0060, 8), rod([s.x - 0.030, s.y, s.z], [s.x + 0.006, s.y, s.z], 0.0100, 10)]), MAT.steel, root);
}

/** The barrel and its head on their studs, square with soft corners, the water's union on top and the plug's cap. */
function addBarrel(root: THREE.Object3D, MAT: MatSet): void {
  const cy = E.cylinder;
  const barrel = new THREE.Group();
  barrel.position.set(0, cy.y, cy.z);
  barrel.rotation.x = cy.lean;
  root.add(barrel);
  const [lo, hi] = [-cy.h / 2, cy.h / 2];
  const slab = (w: number, d: number, from: number, deep: number, r = 0.016) => plate(roundedOutline(w, d, r), from, deep, 0.0025).rotateX(-Math.PI / 2);
  put(merged([slab(0.098, 0.106, lo - 0.030, 0.034), slab(0.082, 0.088, lo + 0.002, cy.h - 0.012), slab(0.096, 0.098, hi - 0.014, 0.012), rod([0, 0.004, cy.r - 0.004], [0, 0.004, cy.r + 0.0120], 0.0230, 12), rod([0, -0.014, -cy.r + 0.004], [0, -0.014, -cy.r - 0.016], 0.0220, 12)]), MAT.engine, barrel);
  put(merged([slab(0.092, 0.094, hi, 0.022), slab(0.060, 0.062, hi + 0.020, 0.016, 0.012), turned([0.012, hi + 0.030, 0.026], [0.012, hi + 0.066, 0.038], [[0.0120, 0], [0.0120, 0.022], [0.0140, 0.024], [0.0140, 0.030], [0.0001, 0.030]], 10)]), MAT.alloy, barrel);
  put(merged([-1, 1].flatMap((x) => [-1, 1].map((z) => hexBolt([x * 0.0375, hi + 0.018, z * 0.0385], [x * 0.0375, hi + 0.031, z * 0.0385], 0.0062)))), MAT.chrome, barrel);
  put(merged([turned([0, hi + 0.034, -0.012], [0, hi + 0.080, -0.016], [[0.0085, 0], [0.0105, 0.010], [0.0100, 0.030], [0.0060, 0.042], [0.0001, 0.043]], 10), rod([0, hi + 0.066, -0.014], [0, hi + 0.068, -0.040], 0.0070, 8)]), MAT.plastic, barrel, 'plugCap');
  const seat = new THREE.Object3D(); // where the plug sits on the head's face, +y out along it (workshop/handJob.ts, #1458)
  seat.name = 'plugSeat';
  seat.position.set(0, hi + 0.036, -0.012);
  barrel.add(seat);
  partMark(barrel, 'cylinder', 0, 0, 0);
  partMark(barrel, 'headNuts', 0.0375, hi + 0.031, 0.0385);
  partMark(barrel, 'piston', 0, -cy.h / 4, 0.047);
}

/** The carb with its bowl and cap, the choke's plunger out of its left side, the boot back to the air box, and the tap with its hose. */
function addCarb(root: THREE.Object3D, MAT: MatSet): void {
  const C = TZ_CARB;
  const [front, back] = [C.z + C.len / 2, C.z - C.len / 2];
  markBelow(put(merged([rod([C.x, C.y, front], [C.x, C.y, back], C.r, 14), box(0.046, 0.052, 0.034, C.x, C.y + 0.004, C.z, 0.005), rod([C.x, C.y + 0.010, C.z], [C.x, C.capY, C.z], 0.0165, 14)]), MAT.engine, root, 'carb'), 'floatBowl');
  put(merged([plate(roundedOutline(0.044, 0.048, 0.010), 0, 0.028, 0.004).rotateX(-Math.PI / 2).translate(C.x, C.bowlY - 0.018, C.z), rod([C.x, C.bowlY - 0.026, C.z], [C.x, C.bowlY - 0.016, C.z], 0.0085, 8)]), MAT.engineDark, root);
  put(turned([C.x, C.capY - 0.002, C.z], [C.x, 1, C.z], [[0.0185, 0], [0.0185, 0.010], [0.0165, 0.013], [0.0060, 0.014], [0.0050, 0.024], [0.0001, 0.024]], 14), MAT.plastic, root);
  const boot = hoseGeometry([[C.x, C.y, back + 0.008], [C.x, C.y + 0.012, back - 0.022], [0.004, C.y + 0.040, C.airboxZ + 0.048]], 0.0245, { sag: 0, steps: 4 });
  put(boot.hose, MAT.rubber, root, 'intakeBoot');
  put(rod([C.x, C.y, front - 0.004], [C.x, C.y + 0.004, front + 0.032], 0.0235, 12), MAT.rubber, root);
  partMark(root, 'airFilter', 0.020, 0.622, C.airboxZ + 0.030); // the filter under the air box's top (#1462)

  const pz = C.plungerZ;
  put(merged([rod([C.x + 0.018, C.y, pz], [C.r + 0.030, C.y, pz], 0.0100, 10), hexBolt([C.r + 0.026, C.y, pz], [C.r + 0.035, C.y, pz], 0.0130)]), MAT.chrome, root);
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.position.set(C.r + 0.036, C.y, pz);
  mount.rotation.z = Math.PI / 2; // its +y is towards the carb, so pulling down is pulling out
  root.add(mount);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.userData.baseY = 0;
  choke.userData.travel = 0.09; // it comes out well clear of its barrel, so you can see it is on
  mount.add(choke);
  put(rod([0, 0, 0], [0, 0.056, 0], 0.0042, 8), MAT.chrome, choke);
  put(turned([0, 0.003, 0], [0, -1, 0], [[0.0090, 0], [0.0165, 0.004], [0.0180, 0.008], [0.0165, 0.012], [0.0180, 0.016], [0.0160, 0.0195], [0.0001, 0.0200]], 16), CHOKE_KNOB, choke, 'chokeKnob');
  const symbol = chokeSymbol(CHOKE_MARK);
  symbol.rotation.x = Math.PI / 2;
  symbol.position.set(0, -0.0172, 0);
  choke.add(symbol);

  // The tap: a bright plate on the frame, the body behind and the lever on its face.
  const [tx, ty, tz] = TZ_TAP.pos;
  put(merged([plate(roundedOutline(0.034, 0.028, 0.005), 0, 0.004, 0.0008).rotateY(Math.PI / 2).translate(tx + 0.006, ty, tz), box(0.024, 0.022, 0.024, tx - 0.004, ty, tz, 0.003), rod([tx - 0.008, ty, tz - 0.010], [tx - 0.008, ty + 0.002, tz - 0.030], 0.0050, 7)]), MAT.alloy, root, 'fuelTapBody');
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(tx + 0.010, ty, tz);
  root.add(tap);
  put(merged([rod([-0.002, 0, 0], [0.004, 0, 0], 0.0095, 14), box(0.0080, 0.0060, 0.0230, 0.0070, 0, 0.0045, 0.0016)]), MAT.engineDark, tap);
  const pink = paletteMaterial('plastic', { colour: 0xa8688f });
  put(merged([
    hoseGeometry([[tx - 0.008, ty + 0.002, tz - 0.028], [0.046, ty - 0.016, tz - 0.066], [0.036, C.y + 0.030, C.z - 0.034], [0.016, C.bowlY - 0.002, C.z - 0.018]], 0.0045, { sag: 0, steps: 5, radial: 6, clamps: false }).hose,
  ]), MAT.rubber, root, 'fuelHose');
  put(merged([0.014, 0.022].map((x, i) => cableGeometry([[x, C.y + 0.024, C.z - 0.012], [x + 0.022, C.y + 0.052, C.z - 0.010 + i * 0.012], [x + 0.034, C.y + 0.010, C.z + 0.022], [x + 0.020, C.y - 0.050, C.z + 0.020 - i * 0.012]], 0.0028, { sag: 0, steps: 4, radial: 4 }))), pink, root, 'breatherHoses');
}

/** The radiator on the left with its cap and hoses, in the slatted white guard that keeps the mud out of it. */
function addRadiator(root: THREE.Object3D, MAT: MatSet, white: THREE.Material): void {
  const { x: [x0, x1], y: [y0, y1], z: [z0, z1], guard: G } = TZ_RADIATOR;
  const [xm, zm, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
  const fins = Array.from({ length: 13 }, (_, i) => rib(w - 0.006, 0.0022, d + 0.0015, xm, y0 + 0.030 + i * ((y1 - y0 - 0.060) / 12), zm));
  put(merged([box(w, 0.030, d + 0.004, xm, y1 - 0.013, zm, 0.004), box(w, 0.026, d + 0.004, xm, y0 + 0.013, zm, 0.004), ...fins, box(0.004, y1 - y0 - 0.03, d, x0 + 0.002, (y0 + y1) / 2, zm, 0.001), box(0.004, y1 - y0 - 0.03, d, x1 - 0.002, (y0 + y1) / 2, zm, 0.001), turned([x0 + 0.024, y1, zm], [x0 + 0.024, 1, zm], [[0.0140, -0.002], [0.0140, 0.010], [0.0190, 0.011], [0.0190, 0.016], [0.0150, 0.0185], [0.0001, 0.0190]], 14)]), MAT.alloy, root);
  put(box(w - 0.008, y1 - y0 - 0.044, d - 0.010, xm, (y0 + y1) / 2, zm, 0.002), MAT.engineDark, root);
  put(merged([box(0.005, G.y[1] - G.y[0], 0.022, x0 + 0.001, (G.y[0] + G.y[1]) / 2, G.z - 0.010, 0.0015), box(0.005, G.y[1] - G.y[0], 0.022, x1 + 0.003, (G.y[0] + G.y[1]) / 2, G.z - 0.010, 0.0015), ...Array.from({ length: 8 }, (_, i) => box(w + 0.006, 0.0030, 0.018, 0, 0, 0, 0.0008).rotateX(0.6).translate(xm + 0.002, G.y[0] + 0.006 + i * ((G.y[1] - G.y[0] - 0.012) / 7), G.z - 0.006))]), white, root, 'radiatorCover');
  // Its brackets to the frame, and its hoses: the hot one off the head, the cold one down to the pump across the front of the cases.
  put(merged([0.500, 0.660].map((y) => rod([0.020, y - 0.010, y > 0.6 ? 0.225 : 0.205], [x0 + 0.006, y, zm + 0.006], 0.0055, 6))), MAT.steel, root);
  put(merged([
    hoseGeometry([[0.012, 0.564, 0.186], [0.020, 0.604, 0.180], [0.034, 0.655, 0.180], [x0 + 0.008, y1 - 0.026, zm]], 0.0105, { sag: 0, steps: 3, radial: 7, clamps: false }).hose,
    hoseGeometry([[x0 + 0.010, y0 + 0.010, zm], [0.026, 0.446, 0.196], [-0.030, 0.404, 0.190], [-0.074, 0.370, 0.166], [-0.098, 0.362, 0.146]], 0.0100, { sag: 0, steps: 3, radial: 7, clamps: false }).hose,
  ]), MAT.rubber, root);
}

/**
 * The kickstart on the right behind the clutch's cover, folded up as the photos have it: its foot turns out as a boot goes on it and it swings back and
 * down beside the peg (quad.ts poses it). Its arm stands 14 mm further out than the real one's, to clear the swingarm's pivot and the stay's bolt.
 */
function addKick(root: THREE.Object3D, MAT: MatSet): void {
  const kick = new THREE.Group();
  kick.name = 'kickStart';
  kick.userData.keep = true;
  kick.userData.restAngle = 0;
  kick.userData.sweep = -2.92;
  kick.position.set(-0.104, 0.410, -0.053);
  put(merged([
    rod([0.030, 0, 0], [-0.0230, 0, 0], 0.0100, 10), rod([-0.0080, 0, 0], [-0.0240, 0, 0], 0.0135, 10), // the splined shaft and the boss on it, pinched by a bolt
    bentTube([[-0.0160, 0, 0], [-0.0165, 0.045, 0.002], [-0.0190, 0.100, 0.012], [-0.0190, 0.128, 0.0190]], 0.0068, { bend: 0.03, steps: 3, radial: 8 }), rod([-0.0190, 0.1215, 0.0190], [-0.0190, 0.1270, 0.0190], 0.0105, 8),
  ]), MAT.alloy, kick);
  const foot = kickFoot(kick, [-0.0190, 0.1310, 0.0190]);
  put(merged([rod([0, -0.0045, 0], [0, 0.0060, 0], 0.0105, 8), box(0.0105, 0.0100, 0.0500, -0.002, 0.0015, 0.0250, 0.003), ...[0.018, 0.028, 0.038].map((z) => box(0.0125, 0.0030, 0.0040, -0.002, 0.0072, z, 0.0008))]), MAT.alloy, foot);
  root.add(kick);
}

/** The engine in the open, all that shows of it. */
export function addTzEngine(root: THREE.Object3D, MAT: MatSet, white: THREE.Material): void {
  addCases(root, MAT);
  addBarrel(root, MAT);
  addCarb(root, MAT);
  addRadiator(root, MAT, white);
  addKick(root, MAT);
}

/** The header, the chamber it is sprung to and the silencer inside the right number board; the smoke leaves by `exhaustTip`. */
export function addTzExhaust(root: THREE.Object3D, MAT: MatSet): void {
  const X = TZ_EXHAUST;
  put(merged([expansionChamber(X.path, X.radii, { steps: 30, radial: 12 }), bentTube(X.header, 0.0170, { bend: 0.022, steps: 2, radial: 9 }), rod([-0.088, 0.500, -0.012], [-0.060, 0.505, -0.018], 0.0055, 6)]), MAT.frame, root, 'chamber');
  const [fx, fy, fz] = X.header[0];
  put(new THREE.CylinderGeometry(0.0245, 0.0245, 0.009, 12).rotateX(Math.PI / 2 + E.cylinder.lean).translate(fx, fy, fz), MAT.steel, root);
  // The two springs that hold the chamber on the header, and the stay on the frame's loop.
  const [ex, ey, ez] = X.path[0];
  put(merged([...[1, -1].map((s) => rod([ex + s * 0.0235, ey + 0.036, ez - 0.004], [ex + s * 0.0215, ey - 0.010, ez + 0.001], 0.0034, 6)), rod([-0.062, 0.337, 0.162], [ex + 0.004, 0.330, ez - 0.010], 0.0055, 6)]), MAT.chrome, root);

  const [a, b] = [X.can.from, X.can.to].map((p) => new THREE.Vector3(...p));
  const dir = b.clone().sub(a);
  const long = dir.length();
  const can = new THREE.Group();
  can.position.copy(a).addScaledVector(dir, 0.5);
  can.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  root.add(can);
  const h = long / 2;
  put(turned([0, -h, 0], [0, 1, 0], [[0.0135, -0.004], [0.0200, 0.004], [X.can.r - 0.002, 0.016], [X.can.r, 0.020], [X.can.r + 0.0018, 0.022], [X.can.r + 0.0018, 0.031], [X.can.r, 0.033], [X.can.r, long - 0.036]], 20), MAT.alloy, can, 'silencer'); // rolled up to a band where the pipe goes in
  partMark(can, 'exhaustJoint', 0, -h, 0); // where the pipe slides into the can, for the exhaust jobs by hand (#1463)
  put(turned([0, h - 0.038, 0], [0, 1, 0], [[X.can.r + 0.0012, 0], [X.can.r + 0.0012, 0.012], [0.0250, 0.040], [0.0150, 0.041], [0.0150, 0.034]], 20), MAT.plastic, can, 'silencerCap');
  put(new THREE.CircleGeometry(0.0152, 12).rotateX(-Math.PI / 2).translate(0, h - 0.003, 0), MAT.hole, can, 'silencerBaffle');
  const lug: Vec3 = [-0.090, 0.622, -0.330];
  put(merged([rod([-0.062, 0.634, -0.320], lug, 0.0060, 7)]), MAT.alloy, root);
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.copy(b).addScaledVector(dir.normalize(), 0.012);
  root.add(tip);
}
