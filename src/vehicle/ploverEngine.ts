import * as THREE from 'three';
import { bentTube, rod, sweepGeometry } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { hexBolt, plate, rib, roundedOutline, turned } from './barPieces.ts';
import { netSkin } from './detail/plastics.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { CHOKE_KNOB, CHOKE_MARK } from './tz65Detail.ts';
import { chokeSymbol } from './hornetDetail.ts';
import { markBelow, partMark } from './partMarks.ts';
import { BAKELITE, buildPloverPoints } from './ploverDetail.ts';
import { PLOVER_CARB, PLOVER_CHAIN, PLOVER_ENGINE, PLOVER_EXHAUST, PLOVER_KICK, PLOVER_TAP } from './ploverBody.ts';

// The old bike's engine (#2340), off close photos of a real one from both sides: a two-stroke single with its gearbox in the one egg-shaped casing, a domed
// alloy cover each side, a black iron barrel leaning forward with its fins square about it, an alloy head finned fore and aft, the carb with its round
// filter behind, and a bright pipe curling down the right to a fishtail.

/** A thin fin off its outline, its edges square: too thin for more. */
const sheet = (outline: Flat, from: number, deep: number): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v))), { depth: deep, bevelEnabled: false }).translate(0, 0, from);

const E = PLOVER_ENGINE;
type Flat = readonly (readonly [number, number])[];

/** A cover domed out from the engine's side `s`: its outline in [z, y], drawn in towards (cz, cy) by each step's scale as it comes out to x. */
export function domed(outline: Flat, [cz, cy]: readonly [number, number], s: number, steps: readonly (readonly [scale: number, x: number])[]): THREE.BufferGeometry {
  const ring = [...outline, outline[0]];
  const rows = steps.map(([k, x]): Vec3[] => ring.map(([z, y]): Vec3 => [s * x, cy + (y - cy) * k, cz + (z - cz) * k]));
  const g = netSkin(rows, { crease: 0.55 });
  const { position: p, normal: n } = g.attributes;
  let out = 0;
  for (let i = 0; i < p.count; i++) out += n.getX(i) * s;
  return out > 0 ? g : netSkin(rows, { crease: 0.55, flip: true });
}
/** The primary cover's outline: an egg, blunt ahead and drawn out behind. */
const EGG: Flat = Array.from({ length: 22 }, (_, i): [number, number] => {
  const a = (i / 22) * Math.PI * 2;
  return [E.primary.z + Math.cos(a) * E.primary.long, E.primary.y + Math.sin(a) * E.primary.high * (1 + 0.17 * Math.cos(a))];
});

/** A slotted screw's head in a face looking out of the side `s` at x, and its slot, which is dark. */
const screw = (s: number, x: number, y: number, z: number, r = 0.0062): THREE.BufferGeometry => turned([s * (x - 0.003), y, z], [s, y, z], [[r, 0], [r, 0.0045], [0.0001, 0.0060]], 8);
const slot = (s: number, x: number, y: number, z: number, turn: number, r = 0.0062): THREE.BufferGeometry => rib(0.0008, r * 1.6, 0.0014, 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(turn)).translate(s * (x + 0.0030), y, z);

/** How far out on the side `s` a cover is at (y, z), for a screw let into it. */
function onto(cover: THREE.Mesh, s: number, y: number, z: number): Vec3 {
  const hit = new THREE.Raycaster(new THREE.Vector3(s, y, z), new THREE.Vector3(-s, 0, 0)).intersectObject(cover, false)[0];
  if (!hit) throw new TypeError('ploverEngine: a screw is off its cover');
  return [Math.abs(hit.point.x) - 0.001, y, z];
}

/** The maker's made-up name cast on the primary cover, each letter in strokes on a 4 by 6 grid. */
const LETTERS: Record<string, readonly (readonly [number, number, number, number])[]> = {
  A: [[0, 0, 2, 6], [4, 0, 2, 6], [1, 2, 3, 2]], S: [[0, 0, 4, 0], [4, 0, 4, 3], [4, 3, 0, 3], [0, 3, 0, 6], [0, 6, 4, 6]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  B: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0], [0, 3, 4, 3]], Y: [[2, 0, 2, 3], [2, 3, 0, 6], [2, 3, 4, 6]],
};
function castName(word: string, x: number, y: number, z: number, high: number): THREE.BufferGeometry[] {
  const k = high / 6;
  const wide = 6 * k;
  return [...word].flatMap((c, i) => LETTERS[c].map(([z0, y0, z1, y1]) => {
    const long = Math.hypot(z1 - z0, y1 - y0) * k + 0.0025;
    // Seen from the right the front is on your right, so the word runs forward.
    return rib(0.0026, 0.0025, long, 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.atan2(y1 - y0, z1 - z0))).translate(-x, y + ((y0 + y1) / 2 - 3) * k, z + (i - (word.length - 1) / 2) * wide + ((z0 + z1) / 2 - 2) * k);
  }));
}

function addCases(root: THREE.Object3D, MAT: MatSet): void {
  const h = E.half;
  put(merged([
    ...[1, -1].map((s) => domed(E.case, [-0.060, 0.318], s, [[1, 0], [1, h - 0.020], [0.96, h - 0.005], [0.12, h]])), // its edges rolled round to the covers
    box(0.092, 0.024, 0.100, 0, 0.396, E.barrel.z, 0.006), // the deck the barrel is bolted down to
    rod([-0.030, 0.348, 0.112], [0.030, 0.348, 0.112], 0.0165, 12), rod([0.040, PLOVER_CHAIN.front.y, PLOVER_CHAIN.front.z], [0.0735, PLOVER_CHAIN.front.y, PLOVER_CHAIN.front.z], 0.0130, 8), // and the shaft the chain's sprocket is on
  ]), MAT.engine, root, 'crankcase');
  // The magneto's cover on the left, a pear with its tail to the gearbox. Named: the points job by hand takes it off (#1458), the caps and its screws with it.
  const mg = E.magneto;
  const cover = put(merged([domed(E.cover, [-0.005, 0.322], 1, [[1, 0.0705], [1, 0.0960], [0.975, 0.1030], [0.91, 0.1080], [0.80, 0.1100], [0.001, 0.1110]])]), MAT.alloy, root, 'magnetoCover');
  put(merged([
    turned([0.108, 0.319, 0.016], [1, 0.319, 0.016], [[0.0440, 0], [0.0440, 0.0120], [0.0425, 0.0150], [0.0380, 0.0165], [0.0001, 0.0175]], 20), turned([0.106, 0.314, -0.089], [1, 0.314, -0.089], [[0.0215, 0], [0.0215, 0.0060], [0.0195, 0.0085], [0.0001, 0.0090]], 12),
  ]), MAT.engineDark, cover, 'magnetoCoverBoss');
  const screws = ([[0.374, 0.052], [0.311, -0.137], [0.264, 0.030]] as const).map(([y, z]) => onto(cover, 1, y, z));
  screws.forEach(([x, y, z], i) => put(merged([screw(1, x, y, z)]), MAT.steel, cover, `magnetoCoverScrew${i}`));
  root.add(buildPloverPoints(MAT, { ...mg, r: 0.06 }));
  cover.traverse((o) => { o.userData.comesOff = true; }); // no rust patch on it, to be left floating when it comes off (rustyDamage.ts)
  // The primary cover on the right with the name cast on it, a line round its middle and its five screws.
  const P = E.primary;
  const clutch = put(merged([
    domed(EGG, [P.z, P.y], -1, [[1, 0.0705], [1, 0.0880], [0.975, 0.1000], [0.90, 0.1105], [0.68, 0.1195], [0.001, 0.1230]]),
    plate(roundedOutline(0.066, 0.021, 0.004, 2, [P.z - 0.004, P.y - 0.022]), 0.112, 0.0085, 0.001).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0))),
    ...castName('ASHBY', 0.1212, P.y - 0.022, P.z - 0.004, 0.0115),
    turned([-0.112, 0.323, -0.185], [-1, 0.323, -0.185], [[0.0190, 0], [0.0190, 0.004], [0.0130, 0.006], [0.0001, 0.006]], 14), turned([-0.108, 0.307, -0.154], [-1, 0.307, -0.154], [[0.0165, 0], [0.0165, 0.004], [0.0001, 0.005]], 12),
  ]), MAT.alloy, root, 'primaryCover');
  const round = ([[0.372, -0.130], [0.366, -0.012], [0.283, -0.012], [0.275, -0.128], [0.340, -0.216]] as const).map(([y, z]) => onto(clutch, -1, y, z));
  put(merged([...round.map(([x, y, z]) => screw(-1, x, y, z)), ...[0.4, 1.9].map((a) => rod([0.030, 0.372 + a * 0.004, 0.100], [0.0335, 0.372 + a * 0.004, 0.100], 0.004, 6))]), MAT.steel, root).userData.farOff = true;
  put(merged(round.map(([x, y, z], i) => slot(-1, x, y, z, i * 1.3))), MAT.plastic, root).userData.farOff = true;
  // The clutch is in the primary drive (#1466): the cover's middle and the plates behind it, for fitting a new plate by hand.
  partMark(root, 'clutchCover', -0.123, P.y, P.z);
  partMark(root, 'clutchPlates', -0.103, P.y, P.z);
  // The engine out and in by hand (#1465): the sump the jack goes under, the engine mounts' bolts at the front of the case.
  partMark(root, 'sump', 0, 0.240, -0.040);
  partMark(root, 'engineMounts', 0.030, 0.344, 0.112);
}

function addBarrel(root: THREE.Object3D, MAT: MatSet): void {
  const B = E.barrel;
  const barrel = new THREE.Group();
  barrel.position.set(0, B.y0, B.z);
  barrel.rotation.x = B.lean;
  root.add(barrel);
  const up = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);
  put(merged([
    turned([0, 0, 0], [0, 1, 0], [[0.0001, 0], [0.0400, 0], [0.0400, 0.008], [0.0340, 0.010], [0.0340, 0.1115]], 9),
    ...Array.from({ length: B.fins }, (_, i) => up(sheet(roundedOutline(0.108 + i * 0.0014, 0.108 + i * 0.0014, 0.034, 2), 0.0125 + i * B.gap, 0.0028))),
    turned([-0.0174, 0.0674, 0.0270], [-0.0440, 0.0529, 0.0960], [[0.0250, 0], [0.0240, 0.034], [0.0001, 0.035]], 14), box(0.040, 0.046, 0.030, 0, 0.056, -0.044, 0.004), // the ports' stubs, the exhaust's ahead to the right in line with its pipe, and the inlet's behind
  ]), MAT.frame, barrel);
  // The head: a flat joint, and nine fins running fore and aft over a dome, the middle ones the highest and the longest.
  const fins = Array.from({ length: 9 }, (_, i) => {
    const x = (i - 4) * 0.0136;
    const k = 1 - (Math.abs(x) / 0.0544) ** 2 * 0.42;
    const hump: [number, number][] = ([[-0.060, 0], [-0.060, 0.0080], [-0.048, 0.0210], [-0.022, 0.0320], [0.008, 0.0350], [0.034, 0.0310], [0.054, 0.0180], [0.061, 0.0060], [0.061, 0]] as const).map(([z, y]): [number, number] => [-z * (0.86 + 0.14 * k), E.head + 0.004 + y * k]);
    return sheet(hump, x - 0.0018, 0.0036).rotateY(Math.PI / 2);
  });
  const G = E.plug;
  const lean = new THREE.Matrix4().makeRotationX(G.lean).setPosition(0, G.up - 0.012, G.back);
  put(merged([
    up(plate(roundedOutline(0.120, 0.122, 0.036, 3), E.head - 0.0005, 0.0080, 0.0012)), turned([0, E.head + 0.006, 0], [0, 1, 0], [[0.0460, 0], [0.0400, 0.012], [0.0240, 0.020], [0.0001, 0.021]], 12), ...fins,
    turned([0, 0, 0], [0, 1, 0], [[0.0150, -0.012], [0.0150, 0.010], [0.0130, 0.012], [0.0001, 0.012]], 12).applyMatrix4(lean),
  ]), MAT.engine, barrel);
  // The plug, leaning back out of the head, and its cap, an elbow with the lead looping down behind the barrel to the magneto. Named: the plug job by hand pulls the cap off (#1458).
  const seat = new THREE.Object3D();
  seat.name = 'plugSeat';
  seat.position.setFromMatrixPosition(lean.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.012, 0)));
  seat.rotation.x = G.lean;
  barrel.add(seat);
  put(merged([rod([0, 0.010, 0], [0, 0.018, 0], 0.0096, 6), rod([0, 0.016, 0], [0, 0.030, 0], 0.0058, 8)]).applyMatrix4(lean), MAT.steel, barrel).userData.farOff = true;
  const cap = put(merged([bentTube([[0, 0.022, 0], [0, 0.046, 0], [0, 0.058, 0.018]], 0.0088, { bend: 0.012, steps: 3, radial: 9 }), turned([0, 0.020, 0], [0, 1, 0], [[0.0085, 0], [0.0102, 0.001], [0.0102, 0.006], [0.0088, 0.007]], 10)]).applyMatrix4(new THREE.Matrix4().makeRotationX(G.lean)), BAKELITE, barrel, 'plugCap');
  cap.position.setFromMatrixPosition(lean);
  const p = new THREE.Vector3(0, 0.0575, 0.0130).applyMatrix4(lean);
  put(cableGeometry([[p.x, p.y, p.z], [0.012, p.y + 0.002, p.z + 0.030], [0.046, p.y - 0.022, 0.012], [0.064, 0.110, -0.036], [0.063, 0.030, -0.042], [0.041, -0.010, -0.042]], 0.0032, { sag: 0, steps: 5, radial: 4 }), MAT.rubber, barrel).userData.farOff = true;
  put(turned([0.041, -0.014, -0.042], [0.041, 1, -0.042], [[0.0085, 0], [0.0085, 0.0100], [0.0060, 0.0145], [0.0001, 0.0150]], 7), MAT.rubber, barrel).userData.farOff = true; // the lead goes in through a rubber boot
  // The jobs inside the engine by hand (#1464): the barrel itself, the head's nuts and the piston, low in the barrel's front.
  partMark(barrel, 'cylinder', 0.048, 0.085, -0.005);
  partMark(barrel, 'headNuts', 0.040, E.head + 0.010, 0.040);
  partMark(barrel, 'piston', 0, 0.030, 0.045);
}

function addCarb(root: THREE.Object3D, MAT: MatSet): void {
  const C = PLOVER_CARB;
  const [bx, by, bz] = C.bowl;
  const carb = merged([
    turned([C.x, C.y - 0.030, C.z], [C.x, 1, C.z], [[0.0001, 0], [0.0070, 0], [0.0070, 0.008], [0.0125, 0.010], [0.0125, 0.058], [0.0155, 0.060], [0.0155, 0.068], [0.0120, 0.072], [0.0050, 0.074], [0.0050, 0.082], [0.0001, 0.082]], 9),
    rod([C.x, C.y, 0.000], [C.x, C.y, C.filter.z + 0.010], 0.0115, 12), rod([C.x, C.y, -0.026], [C.x, C.y, -0.020], 0.0175, 14),
    turned([bx, by - 0.024, bz], [bx, 1, bz], [[0.0001, 0], [0.0040, 0], [0.0050, 0.004], [0.0135, 0.006], [0.0150, 0.009], [0.0150, 0.036], [0.0165, 0.037], [0.0165, 0.042], [0.0120, 0.044], [0.0001, 0.045]], 10), rod([C.x, by, bz], [bx, by, bz], 0.0080, 8),
  ]);
  markBelow(put(carb, MAT.engine, root, 'carb'), 'floatBowl'); // the float bowl's screws under it, for the carb jobs by hand (#1460)
  // The round filter behind it, a pressed dish with its gauze in it.
  const f = C.filter;
  put(turned([C.x, C.y, f.z + 0.016], [C.x, C.y, -1], [[0.0001, 0], [0.0140, 0], [0.0290, 0.004], [f.r, 0.012], [f.r + 0.0010, 0.016], [f.r, 0.021], [0.0300, 0.026], [0.0120, 0.029], [0.0001, 0.030]], 18), MAT.engine, root);
  partMark(root, 'airFilter', C.x, C.y, f.z - 0.010); // the air jobs by hand (#1462): the filter on the carb's mouth, the boot on to the cylinder
  partMark(root, 'intakeBoot', C.x, C.y, -0.018);
  // The tickler: a small sprung plunger through the bowl's lid; the game presses it (it is named `tickler`).
  const tick = new THREE.Group();
  tick.name = 'tickler';
  tick.userData.keep = true;
  tick.userData.travel = 0.012;
  tick.position.set(bx + 0.004, by + 0.034, bz);
  root.add(tick);
  put(turned([0, -0.018, 0], [0, 1, 0], [[0.0001, 0], [0.0022, 0], [0.0022, 0.021], [0.0060, 0.021], [0.0062, 0.0255], [0.0050, 0.0268], [0.0001, 0.0270]], 10), MAT.chrome, tick, 'ticklerButton');
  // The strangler's plunger at the filter's right-hand side, pulled out towards your boot (the game moves it along its own y).
  put(turned([C.choke + 0.028, C.y, f.z], [-1, C.y, f.z], [[0.0095, 0], [0.0095, 0.010], [0.0070, 0.012], [0.0070, 0.022], [0.0088, 0.023], [0.0088, 0.028], [0.0001, 0.028]], 12), MAT.engineDark, root);
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.position.set(C.choke, C.y, f.z);
  mount.rotation.z = -Math.PI / 2; // its +y is towards the carb, so pulling down is pulling out (-x, away)
  root.add(mount);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.userData.baseY = 0;
  choke.userData.travel = 0.07;
  mount.add(choke);
  put(rod([0, -0.004, 0], [0, 0.040, 0], 0.0034, 8), MAT.chrome, choke);
  put(turned([0, -0.002, 0], [0, -1, 0], [[0.0030, 0], [0.0060, 0.002], [0.0125, 0.004], [0.0135, 0.006], [0.0135, 0.011], [0.0120, 0.013], [0.0001, 0.0135]], 14), CHOKE_KNOB, choke, 'chokeKnob');
  const symbol = chokeSymbol(CHOKE_MARK);
  symbol.rotation.x = Math.PI / 2;
  symbol.position.set(0, -0.0160, 0);
  symbol.scale.setScalar(0.78);
  choke.add(symbol);
}

/** The tap under the tank at the back on the left, a small union with a lever, and the pipe from it to the bowl. */
function addTap(root: THREE.Object3D, MAT: MatSet): void {
  const [x, y, z] = PLOVER_TAP.pos;
  put(merged([rod([x, y + 0.028, z], [x, y - 0.012, z], 0.0062, 8), rod([x, y + 0.012, z], [x, y + 0.020, z], 0.0105, 6), rod([x - 0.012, y, z], [x + 0.014, y, z], 0.0085, 10), rod([x, y - 0.012, z], [x, y - 0.022, z], 0.0040, 7)]), MAT.chrome, root, 'fuelTapBody');
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(x + 0.014, y, z);
  root.add(tap);
  put(merged([rod([-0.002, 0, 0], [0.004, 0, 0], 0.0070, 10), plate([[-0.0045, -0.0050], [0.0045, -0.0050], [0.0036, 0.0260], [0, 0.0280], [-0.0036, 0.0260]], 0.0020, 0.0030, 0.0006).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)))]), MAT.steel, tap);
  const [bx, by, bz] = PLOVER_CARB.bowl;
  put(hoseGeometry([[x, y - 0.008, z], [x + 0.002, y - 0.060, z + 0.008], [bx + 0.012, by + 0.060, bz + 0.016], [bx + 0.004, by + 0.016, bz + 0.008]], 0.0042, { sag: 0.002, steps: 3, radial: 6, clamps: false }).hose, MAT.rubber, root, 'fuelHose');
}

function addExhaust(root: THREE.Object3D, MAT: MatSet): void {
  const X = PLOVER_EXHAUST;
  const line = new THREE.CatmullRomCurve3(X.path.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  put(sweepGeometry(line.getPoints(18), X.radii[0], { radial: 10 }), MAT.chrome, root, 'exhaustPipe');
  const [a, b] = [X.path[0], X.path[1]];
  put(turned([a[0], a[1], a[2]], [b[0], b[1], b[2]], [[0.0180, 0.004], [0.0240, 0.004], [0.0245, 0.006], [0.0245, 0.022], [0.0225, 0.025], [0.0180, 0.025]], 13), MAT.steel, root, 'exhaustFlange');
  const rows = X.body.map(([z, x, y, w, h], i): Vec3[] => {
    const last = i === X.body.length - 1;
    return Array.from({ length: 17 }, (_, j): Vec3 => {
      const t = (j / 16) * Math.PI * 2;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const sq = h > w * 1.2 ? 0.86 : 1; // its sides are a little flat
      const dy = Math.sign(s) * Math.abs(s) ** sq * h;
      return [x + Math.sign(c) * Math.abs(c) ** sq * w, y + dy, z - (last ? dy * 0.42 : i > 5 ? dy * 0.16 : 0)]; // the tail is cut slanting, its top the further back
    });
  });
  const can = new THREE.Group();
  root.add(can);
  const body = netSkin(rows, { crease: 0.7 });
  let out = 0;
  const { position: p, normal: n } = body.attributes;
  for (let i = 0; i < p.count; i++) out += (p.getY(i) - 0.25) * n.getY(i);
  const seam = (side: number): THREE.BufferGeometry => bentTube(X.body.slice(0, -1).map(([z, x, y, , h], i): Vec3 => [x, y + side * h, z - (i > 5 ? side * h * 0.16 : 0)]), 0.0022, { bend: 0.02, steps: 1, radial: 3 });
  put(merged([out > 0 ? body : netSkin(rows, { crease: 0.7, flip: true }), seam(1), seam(-1)]), MAT.chrome, can, 'silencer');
  partMark(can, 'exhaustJoint', X.can.from[0], X.can.from[1], X.can.from[2]); // where the pipe slides into the can under its clamp, for the exhaust jobs by hand (#1463)
  const [jx, jy, jz] = X.can.from;
  put(merged([turned([jx, jy, jz + 0.006], [jx, jy, -1], [[0.0215, 0], [0.0240, 0.001], [0.0240, 0.015], [0.0215, 0.016]], 16), box(0.010, 0.014, 0.012, jx, jy - 0.029, jz - 0.002, 0.002), hexBolt([jx - 0.005, jy - 0.030, jz - 0.002], [jx - 0.013, jy - 0.030, jz - 0.002], 0.0050)]), MAT.steel, can, 'silencerBand'); // named: kept apart, off with the can (#1615)
  const [tz, tx, ty] = X.body[X.body.length - 1];
  const tail = rows[rows.length - 1].map(([x, y, z]): Vec3 => [tx + (x - tx) * 0.93, ty + (y - ty) * 0.96, z + 0.007]);
  const dark = netSkin([tail, tail.map((): Vec3 => [tx, ty, tz + 0.012])], { crease: 0.7 });
  put(dark.attributes.normal.getZ(0) < 0 ? dark : netSkin([tail, tail.map((): Vec3 => [tx, ty, tz + 0.012])], { crease: 0.7, flip: true }), MAT.hole, can, 'silencerBaffle');
  put(merged([bentTube([[jx, jy + 0.022, jz + 0.012], [-0.100, 0.230, -0.262], [-0.056, 0.204, -0.262]], 0.0055, { bend: 0.02, steps: 2, radial: 6 }), box(0.004, 0.030, 0.022, -0.1085, 0.252, -0.610, 0.001), rod([-0.110, 0.246, -0.606], [-0.082, 0.232, -0.602], 0.0060, 7)]), MAT.steel, root); // its stays, to the frame and to the column's foot
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.set(tx, ty, tz - 0.012);
  root.add(tip);
}

/** The kickstart, a bright crank standing up from its shaft with a rubber out along its foot; named `kickStart` (the game swings it back and down). */
function addKickStart(root: THREE.Object3D, MAT: MatSet): void {
  const K = PLOVER_KICK;
  const [ux, uy, uz] = K.up;
  const pivot = new THREE.Group();
  pivot.name = 'kickStart';
  pivot.userData.keep = true;
  pivot.userData.restAngle = K.restAngle;
  pivot.userData.sweep = K.sweep;
  pivot.position.set(K.x, K.y, K.z);
  pivot.rotation.x = K.restAngle;
  root.add(pivot);
  put(merged([
    turned([0.010, 0, 0], [-1, 0, 0], [[0.0001, 0], [0.0145, 0], [0.0155, 0.002], [0.0155, 0.022], [0.0140, 0.024], [0.0001, 0.024]], 14), hexBolt([-0.006, -0.012, 0.016], [-0.006, -0.012, -0.020], 0.0050),
    sweepGeometry(new THREE.CatmullRomCurve3([[-0.004, 0.004, 0], [-0.008, 0.040, 0.004], [ux * 0.45, uy * 0.60, -0.006], [ux * 0.86, uy * 0.93, uz * 0.9], [ux - 0.006, uy, uz]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal').getPoints(9), (t) => 0.0088 - t * 0.0018, { radial: 8 }),
    hexBolt([ux - K.foot, uy, uz], [ux - K.foot - 0.006, uy, uz], 0.0060),
  ]), MAT.chrome, pivot);
  put(turned([ux - 0.002, uy, uz], [-1, uy, uz], [[0.0110, 0], [0.0125, 0.002], ...Array.from({ length: 5 }, (_, i): [number, number][] => [[0.0112, 0.007 + i * 0.0120], [0.0126, 0.0130 + i * 0.0120]]).flat(), [0.0112, 0.068], [0.0135, 0.070], [0.0135, K.foot - 0.001], [0.0001, K.foot]], 9), MAT.rubber, pivot, 'kickRubber');
}

/** The engine in the open, with its carb, its tap, its exhaust and its kickstart. */
export function addPloverEngine(root: THREE.Object3D, MAT: MatSet): void {
  addCases(root, MAT);
  addBarrel(root, MAT);
  addCarb(root, MAT);
  addTap(root, MAT);
  addExhaust(root, MAT);
  addKickStart(root, MAT);
}
