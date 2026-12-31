import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { box, flipX, merged, pair, put, strip } from './quadPieces.ts';
import { along, barAt, blade, boot, capRibs, clampRing, hexBolt, movingIn, onBar, plate, rib, roundedOutline, standGrips, stave, turned, wholeBar } from './barPieces.ts';
import { inFrame } from './sportControls.ts';
import { ringAt } from './ploverPanels.ts';
import { AMBER } from './shepherdPanels.ts';
import { partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { AG_BAR, AG_BARS, AG_BARS_AT, AG_FORK, AG_FRONT_INDICATOR, AG_FRONT_RACK, AG_LAMP, AG_RAKE, forkZ } from './shepherdBody.ts';

// The farm bike's bars and all that turns with them (#2339), in the bars' own frame, each control off a close photo of a real one: silver bars with a brace
// across, a loop of tube round each lever, the lights, the indicators and the horn in the pod on the left, the stop and the start on the right by the twist
// grip with its cable's black elbow, a ribbed dust boot on each lever, and the headlamp on its two plates under the small front rack.

const BAR = AG_BAR;
/** How far out each control's middle is. */
export const SHEPHERD_AT = { pod: 0.2660, clutch: 0.2160, throttle: 0.2810, stop: 0.2480, brake: 0.2090 } as const;
const [, OY, OZ] = AG_BARS_AT;
/** A point at height y in the world, `ahead` of the fork's axis there, in the bars' frame. */
const local = (x: number, y: number, ahead = 0): Vec3 => [x, y - OY, forkZ(y) + ahead - OZ];
/** One given in the world, with the wheels straight. */
const here = ([x, y, z]: Vec3): Vec3 => [x, y - OY, z - OZ];
/** A frame square to the fork at height y: x across, y back, z up the legs. */
const square = (y: number): THREE.Matrix4 => {
  const up = new THREE.Vector3(0, 1, -AG_RAKE).normalize();
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0)), up).setPosition(...local(0, y));
};

/** A grip: a flange inboard with fine rings outside it, then a body in long raised blocks, and a closed end. */
function grip(): THREE.BufferGeometry {
  const [r, long] = [0.0152, 0.118];
  return merged([
    turned([0, 0, 0], [0, 1, 0], [[0.0110, -0.0030], [0.0235, -0.0030], [0.0240, 0], [0.0205, 0.0030], [r + 0.0014, 0.0065], [r + 0.0014, 0.0230], [r, 0.0240], [r, long - 0.008], [0.0170, long - 0.006], [0.0165, long], [0.0001, long]], 14),
    ...Array.from({ length: 7 }, (_, i) => stave(r, 0.0013, 0.0270, long - 0.0100, (i / 7) * Math.PI * 2, 0.62)),
  ]);
}

/** A lever's perch round the bar at `x`: its clamp, the arm out ahead with the pivot's bolt, the ribbed boot over the pivot inboard, and the blade; `s` +1 on the left. */
function addPerch(bars: THREE.Object3D, MAT: MatSet, silver: THREE.Material, s: number, x: number): Vec3 {
  const F = onBar(BAR, s * x, 1.30);
  const to = inFrame(F);
  const outline: [number, number][] = [[-0.0110, 0.0100], [0.0120, 0.0100], [0.0170, 0.0280], [0.0150, 0.0440], [0.0040, 0.0480], [-0.0100, 0.0440], [-0.0150, 0.0280]].map(([u, v]): [number, number] => [-s * u, v]);
  put(merged([
    clampRing(0, 0.0220, 0.0185, 12), plate(outline, -0.0090, 0.0180, 0.0020), hexBolt([-s * 0.0060, 0.0360, 0.0080], [-s * 0.0060, 0.0360, 0.0130], 0.0060), rod([0, -0.0060, 0.0120], [0, -0.0060, 0.0360], 0.0100, 8), // the boss a mirror would screw into
    boot([s * 0.0080, 0.0360, 0], [s * 0.0560, 0.0340, -0.0040], 0.0105, 0.0056, 4, 8),
  ]).applyMatrix4(F), MAT.plastic, bars).userData.part = s > 0 ? 'clutchPerch' : 'brakePerch';
  // Its blade runs out past the grip to a ball.
  const at = to(-s * 0.0060, 0.0360, 0);
  put(blade(([[-0.004, 0, 0], [0.030, 0.0010, 0.007], [0.075, -0.0010, 0.004], [0.120, -0.0050, -0.010], [0.158, -0.0070, -0.020], [0.176, -0.0050, -0.019]] as const).map(([u, y, z]): Vec3 => [at[0] + s * u, at[1] + y, at[2] + z]), (t) => 0.0088 - t * 0.0032, 0.62, 0.0074, 8), silver, bars);
  partMark(bars, s > 0 ? 'clutchLever' : 'brakeLever', at[0] + s * 0.080, at[1], at[2] + 0.004);
  return to(s * 0.0540, 0.0342, -0.0038);
}

function addControls(bars: THREE.Object3D, MAT: MatSet, silver: THREE.Material): void {
  const clutch = addPerch(bars, MAT, silver, 1, SHEPHERD_AT.clutch);
  const brake = addPerch(bars, MAT, silver, -1, SHEPHERD_AT.brake);
  // The left pod: the lights' grey rocker at the top, the indicators' slide across the middle and the horn's red button at the foot.
  const L = onBar(BAR, SHEPHERD_AT.pod, 0.42);
  put(merged([
    along([[-0.0200, 0.0150], [-0.0120, 0.0240], [0.0120, 0.0330], [0.0230, 0.0310], [0.0260, 0.0060], [0.0240, -0.0310], [0.0100, -0.0390], [-0.0140, -0.0300], [-0.0210, -0.0120]], -0.0235, 0.0235, 0.0030),
    rib(0.0360, 0.0110, 0.0030, 0, -0.0020, 0.0255), box(0.0125, 0.0120, 0.0080, 0.0020, -0.0020, 0.0285, 0.0018), // the slide in its slot
    plate(roundedOutline(0.0300, 0.0150, 0.0030, 1, [0, -0.0215]), 0.0235, 0.0035, 0.0008), ...[-1, 1].map((k) => hexBolt([k * 0.0175, -0.0335, 0.0150], [k * 0.0175, -0.0345, 0.0215], 0.0030)),
  ]).applyMatrix4(L), MAT.plastic, bars, 'lightsSwitchHousing');
  const lights = movingIn(bars, 'lightsRocker', L, [-0.0050, 0.0185, 0.0235]);
  put(merged([box(0.0205, 0.0215, 0.0090, 0, 0, 0.0020, 0.0022), ...capRibs(0.0150, 0.0110, 3, 0, 0.0040, 0.0066)]), MAT.engine, lights, 'lightsRockerCap');
  // What each is for, in white: an arrow either side of the slide, a lamp over it.
  put(merged([...[1, -1].map((k) => strip(new THREE.CircleGeometry(0.0034, 3)).rotateZ(k > 0 ? 0 : Math.PI).translate(k * 0.0125, -0.0020, 0.0274)), strip(new THREE.CircleGeometry(0.0026, 6)).translate(0.0140, 0.0100, 0.0261)]).applyMatrix4(L), silver, bars);
  put(merged([box(0.0240, 0.0110, 0.0070, 0, -0.0215, 0.0285, 0.0018)]).applyMatrix4(L), RED(), bars, 'hornButton');
  // The right pod, narrower: the stop's red rocker over the start's grey button.
  const Q = onBar(BAR, -SHEPHERD_AT.stop, 0.42);
  put(merged([
    along([[-0.0180, 0.0160], [0.0120, 0.0330], [0.0225, 0.0310], [0.0255, 0.0040], [0.0230, -0.0270], [0.0080, -0.0310], [-0.0190, -0.0140]], -0.0140, 0.0140, 0.0028),
    plate(roundedOutline(0.0200, 0.0130, 0.0025, 1, [0, -0.0170]), 0.0235, 0.0032, 0.0007),
  ]).applyMatrix4(Q), MAT.plastic, bars);
  put(box(0.0150, 0.0230, 0.0090, 0, 0, 0.0020, 0.0022), RED(), movingIn(bars, 'stopRocker', Q, [0, 0.0120, 0.0245]), 'stopRockerCap');
  put(box(0.0145, 0.0085, 0.0070, 0, 0, 0.0020, 0.0016), MAT.engine, movingIn(bars, 'startButton', Q, [0, -0.0170, 0.0270]), 'startButtonCap');
  // The twist grip's drum against the grip, with the black elbow its cable comes out of and the long boot on that.
  const T = onBar(BAR, -SHEPHERD_AT.throttle, 1.30);
  const elbow: Vec3[] = [[0, 0.0060, 0.0180], [-0.0030, 0.0120, 0.0330], [-0.0200, 0.0170, 0.0400], [-0.0340, 0.0190, 0.0400]];
  put(merged([
    clampRing(0.0010, 0.0280, 0.0225, 14), clampRing(0.0140, 0.0040, 0.0245, 14), bentTube(elbow, 0.0062, { bend: 0.012, steps: 2, radial: 7 }), hexBolt([0, 0.0170, -0.0060], [0, 0.0190, -0.0240], 0.0040),
  ]).applyMatrix4(T), MAT.plastic, bars, 'throttleHousing');
  const at = inFrame(T);
  const run = (pts: readonly Vec3[], r = 0.0034): THREE.BufferGeometry => cableGeometry(pts, r, { sag: 0, steps: 4, radial: 5 });
  const t0 = at(-0.0300, 0.0190, 0.0400);
  const t1 = at(-0.0760, 0.0230, 0.0370);
  put(merged([
    boot(t0, t1, 0.0105, 0.0058, 2, 8), run([at(-0.0740, 0.0229, 0.0371), [-0.120, t1[1] - 0.010, 0.044], [-0.052, 0.050, 0.046], [-0.044, -0.010, 0.034], [-0.034, -0.080, 0.024], [-0.012, -0.150, 0.030]]),
  ]), MAT.rubber, bars, 'throttleCable');
  put(run([clutch, [clutch[0] - 0.050, clutch[1] + 0.004, clutch[2] + 0.012], [0.066, 0.046, 0.048], [0.050, -0.010, 0.036], [0.036, -0.080, 0.024], [0.014, -0.150, 0.030]]), MAT.rubber, bars, 'clutchCable');
  // The front brake's goes down in front of the yokes and behind the left leg, where it meets the wire up from the drum (buildShepherdFork).
  put(merged([
    run([brake, [brake[0] + 0.050, brake[1] + 0.004, brake[2] + 0.012], [-0.040, 0.026, 0.078], [0.050, -0.070, 0.062], local(AG_FORK.x - 0.008, 0.800, -0.040), local(AG_FORK.x, 0.700, -0.0330), local(AG_FORK.x, 0.560, -0.0300)]),
    ...[local(AG_FORK.x, 0.600, -0.0308)].map((p) => clampRing(0, 0.0120, 0.0070, 6).rotateZ(Math.PI / 2).rotateX(-0.42).translate(...p)),
  ]), MAT.rubber, bars, 'brakeCable');
}

/** The yokes, the stanchions and the gaiters. Returns the gaiters, hung from the lower yoke, for the springs. */
function addFork(bars: THREE.Object3D, MAT: MatSet): THREE.Object3D {
  const F = AG_FORK;
  const leg = (s: number, y: number): Vec3 => local(s * F.x, y);
  const yoke = (out: number, waist: number, back: number): [number, number][] => {
    const half: [number, number][] = [[0, -waist], [0.040, -waist], [F.x - 0.012, -out], [F.x + out * 0.6, -out * 0.8], [F.x + out, 0], [F.x + out * 0.6, out * 0.8], [F.x - 0.012, out], [0.036, back], [0, back + 0.006]];
    return [...half, ...half.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  };
  put(merged([
    plate(yoke(0.0270, 0.026, 0.054), -0.0110, 0.0200, 0.0030).applyMatrix4(square(F.yoke)), plate(yoke(0.0280, 0.024, 0.056), -0.0170, 0.0300, 0.0035).applyMatrix4(square(F.lowerYoke)), rod(local(0, F.lowerYoke, -F.stem), local(0, F.yoke, -F.stem), 0.0140, 10),
    // The bars' two clamps on the top yoke.
    ...[1, -1].flatMap((s) => [box(0.030, 0.026, 0.034, s * 0.046, -0.020, -0.006, 0.004), clampRing(0, 0.030, 0.0190, 12).translate(s * 0.046, -0.010, -0.006), ...[-1, 1].map((k) => hexBolt([s * 0.046, 0.004, -0.006 + k * 0.0130], [s * 0.046, 0.0125, -0.006 + k * 0.0130], 0.0058))]),
  ]), MAT.frame, bars);
  put(merged([1, -1].flatMap((s) => [rod(leg(s, F.gaiter[1] - 0.05), leg(s, F.upperTop), 0.0180, 14), rod(leg(s, F.upperTop - 0.001), leg(s, F.upperTop + 0.004), 0.0125, 6)])), MAT.chrome, bars);
  const [lo, hi] = F.gaiter;
  const long = new THREE.Vector3(...leg(1, hi)).distanceTo(new THREE.Vector3(...leg(1, lo)));
  const folds = 16;
  const bellows: [number, number][] = [[0.0190, 0], [0.0255, 0.001], [0.0255, 0.012], ...Array.from({ length: folds }, (_, i): [number, number][] => { const t = (k: number) => 0.014 + ((i + k) / folds) * (long - 0.028); return [[0.0215, t(0.04)], [0.0300, t(0.5)]]; }).flat(), [0.0215, long - 0.013], [0.0255, long - 0.012], [0.0255, long - 0.001], [0.0190, long]];
  const g = new THREE.Group();
  g.name = 'gaiters';
  g.userData.keep = true;
  g.position.set(...local(0, hi));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, AG_RAKE).normalize());
  put(merged([1, -1].map((s) => turned([s * F.x, 0, 0], [s * F.x, 1, 0], bellows, 7))), GAITER(), g);
  bars.add(g);
  return g;
}

/** The headlamp's glass, clear over a bright dish: a dark bulb in its middle, a ring round that and the dish, painted on its points. */
function lampGlass(r: number): THREE.BufferGeometry {
  const rings = [[0.10, 0.0180, 0.50, 0.50], [0.16, 0.0180, 0.24, 0.24], [0.22, 0.0175, 0.90, 0.46], [0.40, 0.0156, 0.56, 0.16], [0.50, 0.0140, 0.92, 0.30], [0.86, 0.0050, 0.56, 0.12], [1, 0, 0.22, 0.14]] as const;
  const n = 24;
  const pos: number[] = [];
  const colour: number[] = [];
  const point = (j: number, i: number, k: number): void => {
    const [at, z, a, b] = rings[j];
    pos.push(Math.cos((i / n) * Math.PI * 2) * at * r, Math.sin((i / n) * Math.PI * 2) * at * r, z);
    const light = b + (a - b) * Math.abs(Math.cos((k / n) * Math.PI * 2 - 0.35)) ** 1.5; // bright to either side, darker above and below, as a dish is
    colour.push(light * 0.96, light * 0.98, light);
  };
  for (let i = 0; i < n; i++) {
    point(0, i, i); point(0, i + 1, i + 1); pos.push(0, 0, rings[0][1]); colour.push(0.70, 0.72, 0.76);
    for (let j = 1; j < rings.length; j++) { point(j, i, i); point(j, i + 1, i + 1); point(j - 1, i + 1, i + 1); point(j, i, i); point(j - 1, i + 1, i + 1); point(j - 1, i, i); }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  // Round, not in flats: each point's normal leans out from the middle as the glass does.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, (_, i) => new THREE.Vector3(pos[i * 3] * 5, pos[i * 3 + 1] * 5, 1).normalize().toArray()).flat(), 3));
  return g;
}

/** The headlamp in its two bright plates with the small rack over it, and the indicators out on their stalks. */
function addLamp(bars: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material, silver: THREE.Material): void {
  const L = AG_LAMP;
  const y = L.y - OY;
  const rim = L.rimZ - OZ;
  put(ringAt([[0.0001, rim - 0.096], [0.0300, rim - 0.095], [0.0600, rim - 0.078], [0.0780, rim - 0.050], [L.r - 0.0010, rim - 0.012], [L.r - 0.0010, rim - 0.002]], y, 18), MAT.plastic, bars, 'lampShell');
  put(ringAt([[L.r - 0.0010, rim - 0.006], [L.r + 0.0020, rim - 0.004], [L.r + 0.0020, rim + 0.004], [L.r - 0.0030, rim + 0.0085], [L.r - 0.0080, rim + 0.0060]], y, 24), MAT.chrome, bars);
  put(lampGlass(L.r - 0.0015).translate(0, y, rim + 0.0030), lensMat, bars, 'headlight');
  // A plate each side from the stanchions forward to the lamp, with a hole in it.
  const outline = new THREE.Shape([[0.010, 0.010], [-0.030, 0.012], [-0.098, -0.008], [-0.112, -0.030], [-0.100, -0.048], [-0.058, -0.062], [-0.052, -0.110], [-0.026, -0.112], [0.002, -0.050]].map(([u, v]) => new THREE.Vector2(u, v)));
  outline.holes.push(new THREE.Path(roundedOutline(0.034, 0.026, 0.010, 2, [-0.056, -0.022]).map(([u, v]) => new THREE.Vector2(u, v)).reverse()));
  const ear = new THREE.ExtrudeGeometry(outline, { depth: 0.0030, bevelEnabled: false }).toNonIndexed().rotateY(Math.PI / 2);
  ear.deleteAttribute('uv');
  const [ix, iy, iz] = here(AG_FRONT_INDICATOR);
  const K = AG_FRONT_RACK;
  const f: Vec3 = here([K.front.x, K.y, K.front.z]);
  const b: Vec3 = here([K.back.x, K.y - 0.006, K.back.z]);
  const foot: Vec3 = here([K.foot[0] + 0.012, K.foot[1], K.foot[2] - 0.030]);
  const loop: Vec3[] = [foot, [b[0], b[1] - 0.070, b[2] - 0.004], b, f];
  put(merged([
    ...[1, -1].map((s) => ear.clone().translate(s * 0.1060 - 0.0015, 0, 0)),
    // Its loop: up from the lower yoke, forward and across the front; a rail across the back and one between, and a stay down to the plate each side.
    bentTube([...loop, ...flipX(loop).reverse()], 0.0078, { bend: 0.034, steps: 2, radial: 7 }), rod([-b[0], b[1] - 0.020, b[2] + 0.002], [b[0], b[1] - 0.020, b[2] + 0.002], 0.0072, 6), rod([-0.090, b[1] + 0.003, 0.142], [0.090, b[1] + 0.003, 0.142], 0.0050, 7),
    ...pair([[0.086, f[1] - 0.001, f[2] - 0.030], [0.094, 0.030, 0.150], [0.104, -0.030, 0.092]], 0.0056, { bend: 0.03, steps: 2, radial: 6 }),
    ...pair([[0.036, b[1] - 0.016, b[2] + 0.002], [0.036, f[1], f[2]]], 0.0040, { radial: 5 }), // two thin ones fore and aft
  ]), silver, bars);
  put(merged([
    ...[1, -1].map((s) => rod([s * 0.020, b[1] + 0.010, 0.142], [s * 0.030, f[1] + 0.012, f[2] - 0.012], 0.0026, 4)), rod([-0.030, f[1] + 0.012, f[2] - 0.012], [0.030, f[1] + 0.012, f[2] - 0.012], 0.0026, 4), rod([-0.034, b[1] + 0.010, 0.142], [0.034, b[1] + 0.010, 0.142], 0.0065, 6), // the sprung clip that holds a load down
    ...[1, -1].flatMap((s) => [hexBolt([s * 0.0780, y, 0.090], [s * 0.1130, y, 0.090], 0.0085), rod([s * 0.0700, foot[1] + 0.004, foot[2] - 0.010], [s * 0.1175, foot[1] + 0.004, foot[2]], 0.0090, 7), rod([s * 0.1040, 0.004, 0.030], [s * (ix - 0.018), iy, iz - 0.014], 0.0085, 7), box(0.042, 0.042, 0.032, s * ix, iy, iz - 0.012, 0.006)]),
    ...[1, -1].flatMap((s) => [rod([s * 0.080, 0.002, 0.016], [s * 0.1105, 0.002, 0.016], 0.0100, 7), rod([s * 0.080, -0.100, 0.044], [s * 0.1105, -0.100, 0.044], 0.0090, 7)]), // the plates' rubbers on the legs
  ]), MAT.plastic, bars);
  put(merged([1, -1].map((s) => box(0.042, 0.042, 0.022, s * ix, iy, iz + 0.014, 0.005))), AMBER(), bars, 'indicator');
}

/** The bars and all that turns with them but the mudguard; the speedo and its key are shepherdDash.ts's. Returns the gaiters, for the springs. */
export function addShepherdBars(bars: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material, silver: THREE.Material): THREE.Object3D {
  const { brace } = AG_BARS;
  const end = barAt(BAR, 0.400);
  put(merged([
    wholeBar(BAR, 0.0112, 0.045, 8), ...pair([barAt(BAR, 0.165).toArray(), [0.150, 0.052, 0.012], [0, 0.052, 0.012]], 0.0062, { bend: 0.02, steps: 2, radial: 7 }),
  ]), silver, bars);
  // The loops round the levers: from the bar's end out and forward, in ahead of the lever, and back to the bar by the brace.
  const loop: Vec3[] = [[0.420, end.y + 0.002, end.z - 0.008], [0.446, 0.072, -0.040], [0.440, 0.058, 0.060], [0.370, 0.046, 0.112], [0.250, 0.040, 0.116], [0.188, 0.044, 0.070], [brace.x, 0.040, 0.004]];
  for (const s of [1, -1]) {
    const guard = new THREE.Group();
    guard.name = 'handGuard';
    bars.add(guard);
    put(merged([bentTube(s > 0 ? loop : loop.map(([x, y, z]): Vec3 => [-x, y, z]), 0.0072, { bend: 0.045, steps: 3, radial: 6 }), rod([s * 0.4150, end.y + 0.001, end.z - 0.006], [s * 0.4290, end.y + 0.003, end.z - 0.010], 0.0135, 8), clampRing(0, 0.022, 0.0165, 8).applyMatrix4(onBar(BAR, s * brace.x, 1.2))]), silver, guard);
  } // merged in with the bars, so from far off they are one small thing that goes as one (world/farDetail.ts)
  standGrips(bars, BAR, grip(), MAT.rubber);
  addControls(bars, MAT, silver);
  addLamp(bars, MAT, lensMat, silver);
  return addFork(bars, MAT);
}

/** The stop's rocker and the horn's button. */
const RED = (): THREE.Material => paletteMaterial('plastic', { colour: 0xd8231c });
/** The gaiters' blue rubber. */
const GAITER = (): THREE.Material => paletteMaterial('rubber', { colour: 0x1b3180 });
