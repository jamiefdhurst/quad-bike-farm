import * as THREE from 'three';
import { bentTube, rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { blade, boot, clampRing, hexBolt, movingIn, onBar, plate, rib, roundedOutline, standGrips, stave, thumbPaddle, turned, wholeBar } from './barPieces.ts';
import { inFrame } from './sportControls.ts';
import { partMark } from './partMarks.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { forkZ, T185_BAR, T185_BARS_AT, T185_FORK, T185_LAMP, T185_RAKE, T185_STOOD } from './t185Body.ts';

// The old three-wheeler's bars and all that turns with them (#2341), in the bars' own frame, each control off the photos of a real one: chrome bars held in two
// clamps over the top bridge, ribbed grips, a bright cast perch each side with a slim alloy lever, the thumb throttle's round black box with the red stop button
// on it, a black lights switch, the two red tubes the fork's legs slide up into, and the oblong headlamp in its red shell between two black brackets.

const BAR = T185_BAR;
const TUBE = 0.0112;
/** How far out each control's middle is. */
export const T185_AT = { lights: 0.2900, perch: 0.2480, throttle: 0.2900, brakePerch: 0.2440 } as const;
const [, OY, OZ] = T185_BARS_AT;
/** A point off the ground and forward of the middle of the wheelbase, in the bars' frame. */
const local = ([x, y, z]: Vec3): Vec3 => [x, y + T185_STOOD - OY, z - OZ];
/** A point `ahead` of the fork's axis at height y off the ground, in the bars' frame. */
const onFork = (x: number, y: number, ahead = 0): Vec3 => local([x, y, forkZ(y) + ahead]);
/** A frame square to the fork at height y: x across, y back, z up the legs. */
const square = (y: number): THREE.Matrix4 => {
  const up = new THREE.Vector3(0, 1, -T185_RAKE).normalize();
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0)), up).setPosition(...onFork(0, y));
};

/** A grip: a flange inboard, fine ribs right round it, and a domed end. */
function grip(): THREE.BufferGeometry {
  const [r, long] = [0.0152, 0.1185];
  const rings: [number, number][] = Array.from({ length: 9 }, (_, i) => 0.0150 + i * 0.0104).flatMap((y): [number, number][] => [[r, y], [r + 0.0014, y + 0.0014], [r + 0.0014, y + 0.0054], [r, y + 0.0068]]);
  return merged([
    turned([0, 0, 0], [0, 1, 0], [[0.0108, -0.0020], [0.0225, -0.0020], [0.0232, 0.0006], [0.0215, 0.0032], [r + 0.0010, 0.0050], [r, 0.0070], ...rings, [r, long - 0.0080], [r + 0.0016, long - 0.0060], [r - 0.0010, long - 0.0008], [0.0060, long], [0.0001, long]], 14),
    ...[0.4, -0.4].map((a) => stave(r, 0.0011, 0.0120, 0.1080, a, 0.30)),
  ]);
}

/** A slim cast lever, from its pivot out past the grip to a round end; `s` +1 on the left. */
const lever = (s: number): THREE.BufferGeometry => merged([
  blade(([[-0.006, 0, 0], [0.018, 0.0010, 0.010], [0.046, 0.0010, 0.012], [0.092, -0.0030, -0.004], [0.128, -0.0070, -0.016], [0.150, -0.0060, -0.018]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => 0.0086 - t * 0.0028, 0.66, 0.0072, 12),
  rod([0, -0.0062, 0], [0, 0.0062, 0], 0.0108, 12),
]);

/** A cast perch round the bar at `x`: its clamp with the bolt under it, a slotted arm ahead with the lever's pivot, and the cable's adjuster out of its inner end. Gives where the cable leaves it. */
function addPerch(bars: THREE.Object3D, MAT: MatSet, s: number, x: number): Vec3 {
  const F = onBar(BAR, s * x, 1.35);
  const to = inFrame(F);
  const outline = ([[-0.0130, 0.0060], [0.0120, 0.0060], [0.0170, 0.0180], [0.0290, 0.0240], [0.0300, 0.0340], [0.0140, 0.0420], [-0.0120, 0.0440], [-0.0190, 0.0380], [-0.0170, 0.0220]] as const).map(([a, b]): [number, number] => [s * a, b]);
  put(merged([
    clampRing(0, 0.0230, 0.0160, 14), plate(outline, 0.0062, 0.0040, 0.0010), plate(outline, -0.0102, 0.0040, 0.0010), box(0.0250, 0.0140, 0.0160, s * 0.0010, 0.0140, 0, 0.0020), box(0.0180, 0.0130, 0.0130, s * 0.0230, 0.0290, 0, 0.0020),
    turned([s * 0.0290, 0.0300, 0], [s, 0.0300, 0], [[0.0044, 0], [0.0044, 0.0060], [0.0085, 0.0065], [0.0085, 0.0130], [0.0052, 0.0140], [0.0052, 0.0200], [0.0001, 0.0205]], 10),
  ]).applyMatrix4(F), MAT.alloy, bars).userData.part = s > 0 ? 'clutchPerch' : 'brakePerch';
  put(merged([hexBolt([-s * 0.0070, 0.0350, -0.0130], [-s * 0.0070, 0.0350, 0.0140], 0.0052), hexBolt([0, -0.0130, -0.0110], [0, -0.0130, 0.0150], 0.0044)]).applyMatrix4(F), MAT.steel, bars);
  put(lever(s).applyMatrix4(new THREE.Matrix4().setPosition(...to(-s * 0.0070, 0.0350, 0))), MAT.alloy, bars);
  partMark(bars, s > 0 ? 'clutchLever' : 'brakeLever', ...to(-s * 0.0640, 0.0420, 0));
  return to(s * 0.0480, 0.0300, 0);
}

function addControls(bars: THREE.Object3D, MAT: MatSet): void {
  const clutch = addPerch(bars, MAT, 1, T185_AT.perch);
  const brake = addPerch(bars, MAT, -1, T185_AT.brakePerch);
  // The lights, in a black box round the bar against the grip with a rocker you press across (P).
  const L = onBar(BAR, T185_AT.lights, 0.80);
  put(merged([clampRing(0, 0.0260, 0.0158, 12), box(0.0270, 0.0270, 0.0200, 0, 0, 0.0150, 0.0040), box(0.0220, 0.0100, 0.0100, 0, -0.0160, 0.0060, 0.0020)]).applyMatrix4(L), MAT.plastic, bars, 'lightsSwitchHousing');
  const rocker = movingIn(bars, 'lightsRocker', L, [0, 0, 0.0245]);
  put(merged([box(0.0120, 0.0190, 0.0070, 0, 0, 0.0020, 0.0016), ...[-0.0060, -0.0030, 0.0030, 0.0060].map((y) => rib(0.0090, 0.0012, 0.0012, 0, y, 0.0058))]), MAT.engineDark, rocker, 'lightsRockerCap');
  // The throttle: a round black box on the bar with a lid screwed on it, the stop button let into its face, and the paddle hung under it for your thumb.
  const T = onBar(BAR, -T185_AT.throttle, 1.05);
  const at = inFrame(T);
  put(merged([
    clampRing(0, 0.0280, 0.0165, 12), turned([0, 0.0020, 0.0060], [0, 0.0020, 1], [[0.0001, 0], [0.0215, 0], [0.0225, 0.0020], [0.0225, 0.0150], [0.0235, 0.0156], [0.0235, 0.0200], [0.0215, 0.0222], [0.0001, 0.0222]], 18), box(0.0260, 0.0220, 0.0140, 0, -0.0040, -0.0180, 0.0030),
  ]).applyMatrix4(T), MAT.plastic, bars, 'thumbHousing');
  put(merged([rod([0, 0.0020, 0.0270], [0, 0.0020, 0.0345], 0.0082, 14)]).applyMatrix4(T), MAT.tail, bars, 'stopButton');
  put(merged([
    ...[0.6, 2.7, 4.8].map((a) => rod([Math.cos(a) * 0.0165, 0.0020 + Math.sin(a) * 0.0165, 0.0270], [Math.cos(a) * 0.0165, 0.0020 + Math.sin(a) * 0.0165, 0.0296], 0.0030, 7)), hexBolt([0, -0.0040, -0.0240], [0, -0.0040, -0.0300], 0.0050),
  ]).applyMatrix4(T), MAT.steel, bars).userData.farOff = true;
  const paddle = movingIn(bars, 'thumbThrottle', new THREE.Matrix4().makeRotationY(Math.PI).setPosition(...at(0.0040, -0.0060, -0.0250)));
  put(merged([rod([0, 0.0030, 0], [0, -0.0090, 0], 0.0060, 9), rod([0, -0.0060, 0], [0.0040, -0.0130, 0.0150], 0.0044, 7)]), MAT.steel, paddle);
  const spoon: [number, number][] = [[-0.0070, 0.0050], [0.0040, 0.0085], [0.0200, 0.0100], [0.0330, 0.0090], [0.0385, 0.0030], [0.0385, -0.0040], [0.0320, -0.0090], [0.0190, -0.0085], [0.0040, -0.0065], [-0.0070, -0.0045]];
  put(thumbPaddle(spoon, 0.010, 8, 0.0058).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.66).setPosition(0.0030, -0.0140, 0.0180)), MAT.plastic, paddle, 'thumbPad');
  // The cables, each out of its adjuster in a sweep over the lamp and down behind it by the frame's head.
  const run = (pts: readonly Vec3[], steps = 4): THREE.BufferGeometry => cableGeometry(pts, 0.0034, { sag: 0, steps, radial: 6 });
  const [cx, cy, cz] = clutch;
  put(merged([run([clutch, [cx - 0.050, cy + 0.004, cz + 0.030], [0.082, 0.050, 0.074], [0.046, -0.020, 0.068], [0.036, -0.100, 0.060], [0.030, -0.180, 0.058]])]), MAT.rubber, bars, 'clutchCable');
  const [from, to] = [at(-0.0210, 0.0040, 0.0120), at(-0.0560, 0.0080, 0.0140)];
  put(merged([boot(from, to, 0.0080, 0.0048, 2, 8), run([to, [to[0] + 0.050, to[1] + 0.004, to[2] + 0.020], [-0.092, 0.066, 0.046], [-0.046, 0.000, 0.060], [-0.034, -0.090, 0.054], [-0.028, -0.180, 0.058]])]), MAT.rubber, bars, 'throttleCable');
  const [bx, by, bz] = brake;
  put(merged([run([brake, [bx + 0.050, by + 0.004, bz + 0.026], [-0.074, 0.040, 0.082], [-0.034, -0.030, 0.076], [-0.018, -0.100, 0.066], [-0.012, -0.180, 0.060]])]), MAT.rubber, bars, 'brakeCable');
}

/** The two red tubes with the bridges that hold them, the bars' clamps, and the stem through the frame's head. */
function addFork(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const { tube: T, bridge, clamp } = T185_FORK;
  put(merged([
    ...[1, -1].flatMap((s) => [
      rod(onFork(s * T.x, T.y0), onFork(s * T.x, T.y1), T.r + 0.0025, 16), turned(onFork(s * T.x, T.y0 - 0.002), onFork(s * T.x, 1), [[T.r - 0.001, 0], [T.r + 0.0060, 0.001], [T.r + 0.0060, 0.018], [T.r + 0.0025, 0.020]], 16), // a collar at its foot, where the leg goes in
    ]),
    plate([[-0.112, -0.020], [-0.060, -0.030], [0.060, -0.030], [0.112, -0.020], [0.126, 0], [0.112, 0.022], [0.040, 0.064], [-0.040, 0.064], [-0.112, 0.022], [-0.126, 0]], -0.012, 0.024, 0.0040).applyMatrix4(square(bridge)),
  ]), paint, bars);
  const top = square(clamp);
  put(merged([
    plate([[-0.114, -0.026], [-0.040, -0.034], [0.040, -0.034], [0.114, -0.026], [0.134, 0], [0.114, 0.026], [0.050, 0.070], [-0.050, 0.070], [-0.114, 0.026], [-0.134, 0]], -0.012, 0.026, 0.0045).applyMatrix4(top),
  ]), paint, bars, 'clampBlock');
  const [, by, bz] = BAR[BAR.length - 1];
  put(merged([rod(onFork(0, bridge, -0.046), onFork(0, clamp, -0.046), 0.0140, 10), ...[1, -1].map((s) => plate(roundedOutline(0.040, 0.074, 0.010, 2, [0, 0]), -0.0170, 0.0340, 0.0040).rotateY(Math.PI / 2).rotateX(0.10).translate(s * 0.038, by - 0.026, bz + 0.004))]), MAT.engineDark, bars);
  put(merged([
    ...[1, -1].map((s) => rod([s * T.x, 0, 0.0130], [s * T.x, 0, 0.0220], 0.0135, 6).applyMatrix4(top)), rod([0, 0.046, 0.0130], [0, 0.046, 0.0230], 0.0150, 6).applyMatrix4(top),
    ...[1, -1].flatMap((s) => [1, -1].flatMap((k) => [hexBolt([s * 0.038 + k * 0.0100, by + 0.0090, bz + 0.0180 - 0.002], [s * 0.038 + k * 0.0100, by + 0.0180, bz + 0.0180], 0.0052)])),
  ]), MAT.steel, bars);
}

/** A closed skin over rings of points, each as many as the next, its faces outward: a shell off its cross sections. */
function shellOf(rings: readonly (readonly Vec3[])[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [a, b] = [rings[i], rings[i + 1]];
    for (let j = 0; j < a.length; j++) { const k = (j + 1) % a.length; pos.push(...a[j], ...a[k], ...b[j], ...b[j], ...a[k], ...b[k]); }
  }
  const end = rings[rings.length - 1];
  const mid = [0, 1, 2].map((axis) => end.reduce((sum, p) => sum + p[axis], 0) / end.length);
  end.forEach((p, j) => pos.push(...p, ...end[(j + 1) % end.length], ...mid));
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** The headlamp's oblong glass, a little domed and pressed in upright flutes, with the bright bowl behind it painted on. */
function flutedGlass(w: number, h: number): THREE.BufferGeometry {
  const [cols, rows] = [20, 6];
  const g = new THREE.PlaneGeometry(2, 2, cols, rows);
  const { position: p } = g.attributes;
  const colour = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i), p.getY(i)];
    const inset = Math.max(0, Math.abs(v) - 0.72) / 0.28; // the corners are rounded
    const flute = (i % (cols + 1)) % 2;
    p.setXYZ(i, u * (w / 2) * (1 - inset * inset * 0.10), v * (h / 2), 0.010 * (1 - u * u) * (1 - v * v * 0.6) + (flute ? 0.0012 : 0) * (1 - u ** 8));
    const k = Math.hypot(u * 0.9, v);
    const light = (0.30 + 0.40 * Math.exp(-(((k - 0.66) / 0.28) ** 2)) + 0.10 * v) * (flute ? 1.10 : 0.80);
    colour.set([light, light * 0.97, light * 0.88], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  const flat = g.toNonIndexed(); // each flute's two sides catch the light apart
  flat.computeVertexNormals();
  return flat;
}

/** The headlamp: a red shell drawn in behind, a chrome rim round an oblong glass (the lens the game lights), two black brackets off the tubes and a black cap on top. */
function addLamp(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material, lensMat: THREE.Material): void {
  const L = T185_LAMP;
  const ring = (w: number, h: number, y: number, z: number, r = 0.022): Vec3[] => roundedOutline(w, h, Math.min(r, h * 0.45), 4).map(([x, v]): Vec3 => local([x, y + v, z]));
  put(shellOf(L.rings.map(([z, y, w, h]) => ring(w, h, y, z))), paint, bars, 'lampHousing');
  const { z, y, w, h } = L.rim;
  const lip = (a: number, d: number): Vec3[] => ring(w - a * 2, h - a * 2, y, z + d, 0.026 - a);
  put(shellOf([lip(0.0100, 0.0050), lip(0.0060, 0.0085), lip(0.0015, 0.0065), lip(0, 0.0005), lip(0.0015, -0.0090), lip(0.0100, -0.0100)].reverse().map((r) => r.slice().reverse())), MAT.chrome, bars, 'lampRim');
  put(flutedGlass(w - 0.018, h - 0.018).translate(...local([0, y, z + 0.0050])), lensMat, bars, 'headlight');
  const [bx, by, bz] = L.bolt;
  const arm: [number, number][] = ([[bz + 0.014, by + 0.010], [bz + 0.016, by - 0.006], [bz + 0.006, by - 0.016], [0.424, 0.806], [0.396, 0.798], [0.376, 0.812], [0.374, 0.856], [0.396, 0.866], [0.424, 0.850], [bz + 0.004, by + 0.016]] as const).map(([a, b]): [number, number] => [-(a - OZ), b + T185_STOOD - OY]);
  put(merged([1, -1].map((s) => plate(arm, s * (bx + 0.0040) - 0.0020, 0.0040, 0.0008).rotateY(Math.PI / 2))), MAT.frame, bars);
  put(merged([1, -1].flatMap((s) => [hexBolt(local([s * (bx - 0.006), by, bz]), local([s * (bx + 0.0145), by, bz]), 0.0085)])), MAT.steel, bars);
  put(turned(local([0, 0.896, 0.450]), local([0, 1.2, 0.450]), [[0.0170, 0], [0.0170, 0.0080], [0.0140, 0.0090], [0.0140, 0.0220], [0.0120, 0.0245], [0.0001, 0.0250]], 14), MAT.plastic, bars);
  put(bentTube([local([0, 0.866, 0.408]), local([0.004, 0.850, 0.384]), local([0.010, 0.800, 0.392])], 0.0060, { bend: 0.02, steps: 3, radial: 7 }), MAT.rubber, bars); // its wires
}

/** The bars and all that turns with them; the key is t185Key.ts's. */
export function addT185Bars(bars: THREE.Object3D, MAT: MatSet, paint: THREE.Material, lensMat: THREE.Material): void {
  put(wholeBar(BAR, TUBE, 0.040, 10), MAT.chrome, bars);
  standGrips(bars, BAR, grip(), MAT.rubber);
  addControls(bars, MAT);
  addFork(bars, MAT, paint);
  addLamp(bars, MAT, paint, lensMat);
  // The bracket the key's switch stands on, a bent strap up from the clamps.
  const [, by, bz] = BAR[BAR.length - 1];
  put(merged([box(0.066, 0.0036, 0.030, 0, by + 0.0150, bz + 0.004, 0.0008), plate([[-0.016, 0], [0.016, 0], [0.013, 0.044], [-0.013, 0.044]], -0.0018, 0.0036, 0.0008).rotateX(0.62).translate(0, by + 0.0140, bz + 0.014)]), MAT.frame, bars);
}
