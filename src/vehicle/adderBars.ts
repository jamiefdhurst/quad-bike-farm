import * as THREE from 'three';
import { bentTube, lathe, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import { box, disc, merged, put } from './quadPieces.ts';
import { type Vec3 } from './detail/moulded.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';

// The Adder's handlebars (#2335), in the bars' own frame: black, low at the clamp, steep up to a crossbar and level out to the levers, with the
// square lamp in its tube cage ahead of them, the ribbed cover over the clamp with the key at its right end, the switches on the left and the
// front brake's master cylinder on the right. The grips are where the game's riders hold them, 25 cm further forward than the real one's.

/** The left half of the bar from the grip's end in to the clamp: the grip's two points are fixed. */
export const ADDER_BAR: readonly Vec3[] = [[0.433, 0.1075, -0.055], [0.318, 0.0675, -0.042], [0.176, 0.0520, -0.012], [0.100, -0.0560, -0.020], [0.046, -0.0600, -0.022]];
/** The crossbar, from arm to arm just under their upper bends. */
export const ADDER_CROSS = { x: 0.1605, y: 0.0330, z: -0.0135, r: 0.0075 } as const;
/** The lamp's lens. */
export const ADDER_LENS = { y: -0.006, z: 0.116, w: 0.178, h: 0.106 } as const;
/** How far out each lever's perch is, the throttle's housing, and the lights' switch against the left grip. */
export const ADDER_PERCH = 0.258;
export const ADDER_THUMB = 0.294;
const SWITCH_X = 0.298;
/** The choke's lever, on top of the switches' pod by the left grip (the real one's is on the carb, by your left knee). */
export const ADDER_CHOKE_AT: readonly [number, number, number] = [0.222, 0.0780, -0.032];

/** How high and how far forward the bar is at `x`. */
export function adderBarAt(x: number): { y: number; z: number } {
  const ax = Math.abs(x);
  const i = ADDER_BAR.findIndex((p, k) => k > 0 && ax >= p[0]);
  const [a, b] = [ADDER_BAR[Math.max(1, i) - 1], ADDER_BAR[i < 0 ? ADDER_BAR.length - 1 : i]];
  const t = a[0] === b[0] ? 0 : (a[0] - ax) / (a[0] - b[0]);
  return { y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t };
}

/** The bar itself, right across. */
export const adderBar = (): THREE.BufferGeometry => bentTube([...ADDER_BAR, ...ADDER_BAR.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0115, { bend: 0.038, steps: 3, radial: 6 });

/** What the bars carry: the clamp and its cover, the key, the crossbar, the lamp and its cage, the switches, the master cylinder and the cables. */
export function addAdderControls(bars: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material): void {
  const C = ADDER_CROSS;
  put(rod([-C.x, C.y, C.z], [C.x, C.y, C.z], C.r, 8), MAT.frame, bars, 'crossbar');
  // The clamp's two blocks on the column, and the ribbed cover over the middle of the bar with the fuses in it.
  put(merged([...[-0.030, 0.030].map((x) => box(0.026, 0.044, 0.044, x, -0.072, -0.022, 0.005)), box(0.120, 0.012, 0.060, 0, -0.098, -0.018, 0.004), box(0.050, 0.032, 0.070, 0, -0.080, 0.022, 0.006)]), MAT.engineDark, bars, 'clampBlock');
  put(merged([box(0.108, 0.052, 0.054, 0, -0.034, -0.030, 0.009), ...[-0.016, 0, 0.016].map((h) => box(0.112, 0.006, 0.058, 0, -0.034 + h, -0.030, 0.003)), box(0.034, 0.034, 0.036, -0.071, -0.036, -0.030, 0.006)]), MAT.plastic, bars);
  // The key, in its barrel at the cover's right end, turned towards you.
  put(merged([rod([-0.071, -0.0205, -0.032], [-0.071, -0.0125, -0.035], 0.0115, 14), box(0.0024, 0.024, 0.017, -0.071, -0.0015, -0.0385, 0.0008)]), MAT.alloy, bars);

  // The lamp: a square black shell drawn in to the back, a bright reflector, a bowed lens, and the tube cage over it, stayed back to the bar.
  const L = ADDER_LENS;
  const shell = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 0.72, 1, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2);
  put(merged([
    shell.scale(L.w * 0.98, L.h * 0.98, 0.066).translate(0, L.y, L.z - 0.046), box(L.w + 0.018, L.h + 0.018, 0.020, 0, L.y, L.z - 0.0095, 0.009),
    ...[1, -1].map((s) => rod([s * 0.070, L.y - 0.006, L.z - 0.044], [s * 0.1040, L.y - 0.006, L.z - 0.044], 0.0135, 8)),
  ]), MAT.plastic, bars, 'headlightHousing').userData.keepFar = true; // or the lamp's guard hangs empty from far off
  put(box(L.w, L.h, 0.004, 0, L.y, L.z + 0.0005, 0.001), MAT.reflector, bars, 'headlightReflector').userData.keepFar = true;
  const lens = new THREE.PlaneGeometry(L.w, L.h, 36, 2).toNonIndexed(); // bowed out a little, and fluted down its height as the photos' is
  const at = lens.attributes.position;
  const flute = L.w / 18;
  for (let i = 0; i < at.count; i++) at.setZ(i, (0.007 - 0.0022 * Math.abs(Math.cos((Math.PI * (at.getX(i) + L.w / 2)) / flute))) * (1 - ((2 * at.getX(i)) / L.w) ** 6) * (1 - ((2 * at.getY(i)) / L.h) ** 4));
  lens.computeVertexNormals();
  put(lens.translate(0, L.y, L.z + 0.0032), lensMat, bars, 'headlight'); // (left out from far off, where the pale reflector behind it is the lamp's face)
  const [hx, top] = [L.w / 2 + 0.0205, L.y + L.h / 2 + 0.0195];
  const hoop: Vec3[] = [[0.052, -0.090, -0.004], [hx, L.y - 0.030, L.z - 0.044], [hx, top, L.z - 0.012], [-hx, top, L.z - 0.012], [-hx, L.y - 0.030, L.z - 0.044], [-0.052, -0.090, -0.004]];
  put(merged([
    bentTube(hoop, 0.0062, { bend: 0.028, steps: 3, radial: 5 }),
    ...[1, -1].map((s) => bentTube([[s * 0.034, top, L.z - 0.012], [s * 0.034, top + 0.020, L.z - 0.045], [s * 0.034, top + 0.010, 0.026], [s * 0.034, -0.070, -0.004]], 0.0052, { bend: 0.024, steps: 2, radial: 5 })),
  ]), MAT.frame, bars);

  // The switches: a pod round the bar with the engine's switch hanging from it (the dash's own panel), and against the grip the lights' yellow slider.
  const pod = adderBarAt(0.206);
  put(merged([box(0.066, 0.036, 0.040, 0.206, pod.y + 0.004, pod.z - 0.006, 0.008), box(0.040, 0.084, 0.022, 0, 0, 0, 0.006).rotateX(0.52).translate(0.195, 0.016, -0.040)]), MAT.plastic, bars, 'controlPod');
  const S = adderBarAt(SWITCH_X);
  const [a, b] = [adderBarAt(SWITCH_X - 0.020), adderBarAt(SWITCH_X + 0.018)];
  put(merged([rod([SWITCH_X - 0.020, a.y, a.z], [SWITCH_X + 0.018, b.y, b.z], 0.0235, 16), box(0.036, 0.016, 0.034, SWITCH_X, S.y + 0.0170, S.z - 0.013, 0.004), box(0.030, 0.030, 0.034, SWITCH_X - 0.002, S.y - 0.022, S.z - 0.004, 0.006)]), MAT.plastic, bars, 'lightsSwitchHousing');
  const rocker = new THREE.Group();
  rocker.name = 'lightsRocker';
  rocker.userData.keep = true;
  rocker.position.set(SWITCH_X, S.y + 0.0265, S.z - 0.013);
  bars.add(rocker);
  put(box(0.024, 0.007, 0.028, 0, 0.002, 0, 0.002), paletteMaterial('plastic', { colour: 0xe8c21b }), rocker, 'lightsRockerCap');
  // The front brake's master cylinder on the right perch: a square reservoir with a lid, and its union with the hose.
  const R = adderBarAt(0.226);
  put(merged([box(0.062, 0.044, 0.050, -0.228, R.y + 0.036, R.z + 0.012, 0.006), box(0.068, 0.007, 0.056, -0.228, R.y + 0.0605, R.z + 0.012, 0.002), box(0.074, 0.026, 0.030, -0.222, R.y + 0.004, R.z + 0.012, 0.007)]), MAT.plastic, bars);
  put(disc([[0.0095, 0], [0.0095, 0.007], [0.0055, 0.010], [0.0055, 0.022]], 1, -0.187, R.y + 0.004, R.z + 0.014, 10), MAT.alloy, bars);

  // The cables: the clutch's on the left and the throttle's on the right, looping ahead of the bar and in behind the lamp to the column.
  const y = adderBarAt(ADDER_PERCH).y;
  put(cableGeometry([[ADDER_PERCH - 0.004, y + 0.002, -0.006], [0.196, 0.070, 0.036], [0.116, 0.022, 0.034], [0.062, -0.052, 0.022], [0.040, -0.090, -0.008]], 0.0042, { sag: 0.004, steps: 7, radial: 5 }), MAT.rubber, bars, 'brakeCable');
  put(cableGeometry([[-ADDER_THUMB + 0.010, adderBarAt(ADDER_THUMB).y + 0.012, -0.006], [-0.176, 0.090, 0.036], [-0.112, 0.024, 0.034], [-0.062, -0.052, 0.020], [-0.040, -0.090, -0.008]], 0.0035, { sag: 0.004, steps: 7, radial: 5 }), MAT.rubber, bars, 'throttleCable');
}

/** The filler cap: a wide black knob, ribbed round its edge, with a disc let into its top and the breather's hose up out of that to the clamp's cover. */
export function adderCapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [lathe([[0.038, -0.014], [0.0405, 0.002], [0.0405, 0.014], [0.036, 0.020], [0.027, 0.021], [0.026, 0.018], [0.001, 0.018]], 16)];
  for (let i = 0; i < 12; i++) {
    const a = (i / 6) * Math.PI;
    parts.push(new THREE.BoxGeometry(0.0050, 0.017, 0.0060).rotateY(-a).translate(Math.cos(a) * 0.0405, 0.0065, Math.sin(a) * 0.0405));
  }
  parts.push(rod([0, 0.016, 0], [0, 0.027, 0], 0.0075, 10), cableGeometry([[0, 0.025, 0], [0, 0.052, 0.030], [0.010, 0.064, 0.110], [0.014, 0.060, 0.215]], 0.0046, { sag: 0, steps: 5 }));
  return merged(parts);
}
