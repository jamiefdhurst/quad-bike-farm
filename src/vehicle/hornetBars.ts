import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bentTube, lathe, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import type { HornetTrim } from './hornetPlastics.ts';
import { box, merged, put } from './quadPieces.ts';
import { type Vec3 } from './detail/moulded.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';

// The Hornet's handlebars (#2334), in the bars' own frame: steep arms out of a low clamp, a crossbar with a fat silver pad on it, the lamp in its
// black shell under a tube hoop, the lights' switch by the left grip and the front brake's reservoir on the right. The grips are where the game's
// riders hold them, 29 cm further forward than the real one's, so the whole of it stands that much nearer the nose.

/** The left half of the bar from the grip's end in to the clamp: the grip's two points are fixed. */
export const HORNET_BAR: readonly Vec3[] = [[0.433, 0.1075, -0.055], [0.318, 0.0675, -0.042], [0.158, 0.0560, -0.002], [0.046, -0.0560, -0.022]];
/** The crossbar between the arms, and the pad round it. */
export const HORNET_PAD = { x: 0.139, y: 0.0400, z: -0.0045, r: 0.0265, half: 0.112 } as const;
/** The lamp's lens. */
export const HORNET_LENS = { y: 0.035, z: 0.118, w: 0.134, h: 0.098 } as const;
/** The oil light, on the flat back of the lamp's shell. */
const OIL = { y: 0.0590, z: 0.0430 } as const;
/** How far out the brake lever's perch is, either side, and the lights' switch beside the left grip. */
export const HORNET_PERCH = 0.262;
const SWITCH_X = 0.298;

/** How high and how far forward the bar is at `x`. */
export function hornetBarAt(x: number): { y: number; z: number } {
  const ax = Math.abs(x);
  const i = HORNET_BAR.findIndex((p, k) => k > 0 && ax >= p[0]);
  const [a, b] = [HORNET_BAR[Math.max(1, i) - 1], HORNET_BAR[i < 0 ? HORNET_BAR.length - 1 : i]];
  const t = a[0] === b[0] ? 0 : (a[0] - ax) / (a[0] - b[0]);
  return { y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t };
}

/** The bar itself, right across. */
export const hornetBar = (): THREE.BufferGeometry => bentTube([...HORNET_BAR, ...HORNET_BAR.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0115, { bend: 0.045, steps: 4, radial: 8 });

/** A patch bent round the pad with the maker's name on it, across the bar as you read it from the seat. */
function namePatch(bent: THREE.BufferGeometry, { print, pad }: HornetTrim, [x, y, z]: Vec3): THREE.Mesh {
  const { position: pos, uv } = bent.attributes;
  bent.computeBoundingBox();
  const box = bent.boundingBox ?? new THREE.Box3();
  const mid = Math.PI * 0.80; // up and back, towards your eye
  for (let i = 0; i < pos.count; i++) {
    const t = uv.getX(i); // round the pad
    const a = mid + (t - 0.5) * 1.15;
    const r = Math.hypot(pos.getY(i), pos.getZ(i));
    const along = pos.getX(i);
    pos.setXYZ(i, along + x, y + Math.sin(a) * r, z + Math.cos(a) * r);
    uv.setXY(i, pad.u[0] + ((box.max.x - along) / (box.max.x - box.min.x)) * (pad.u[1] - pad.u[0]), pad.v[1] + (pad.v[0] - pad.v[1]) * t);
  }
  bent.computeVertexNormals();
  const mesh = new THREE.Mesh(bent, print);
  mesh.name = 'padName';
  return mesh;
}

/** What the bars carry: the clamp, the crossbar and its pad, the lamp, the lights' switch, the reservoir and the cables. */
export function addHornetControls(bars: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material, trim: HornetTrim): void {
  put(merged([box(0.112, 0.030, 0.044, 0, -0.056, -0.022, 0.006), box(0.112, 0.004, 0.046, 0, -0.056, -0.022, 0.001)]), MAT.engineDark, bars, 'clampBlock');
  const P = HORNET_PAD;
  put(rod([-P.x, P.y, P.z], [P.x, P.y, P.z], 0.0085, 8), MAT.alloy, bars, 'crossbar');
  put(rod([-P.half, P.y, P.z], [P.half, P.y, P.z], P.r, 20), trim.silver, bars, 'barPad');
  // The maker's name round the pad, facing you, the right way up from the seat.
  const name = new THREE.CylinderGeometry(P.r + 0.0012, P.r + 0.0012, 0.132, 10, 1, true, 0, 1.15).rotateZ(Math.PI / 2);
  // The lamp: a black shell drawn in to the back, the reflector and its lens, and the hoop over it off the clamp.
  const L = HORNET_LENS;
  put(box(0.054, 0.036, 0.070, 0, -0.038, 0.022, 0.006), MAT.engineDark, bars, 'lampMount');
  const shell = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2 * 0.76, 1, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2);
  put(merged([
    shell.scale(L.w * 0.96, L.h * 0.96, 0.060).translate(0, L.y, L.z - 0.045), box(L.w + 0.014, L.h + 0.014, 0.020, 0, L.y, L.z - 0.009, 0.008),
    rod([0, OIL.y, OIL.z + 0.006], [0, OIL.y, OIL.z - 0.0022], 0.0112, 16), // the oil light's rim
    ...[1, -1].map((s) => rod([s * 0.050, L.y, L.z - 0.036], [s * 0.0835, L.y, L.z - 0.036], 0.0145, 12)),
  ]), MAT.plastic, bars, 'headlightHousing');
  put(box(L.w, L.h, 0.004, 0, L.y, L.z + 0.0005, 0.001), MAT.reflector, bars);
  // The oil light on the shell's back, facing you, with its label under it. It never lights: the game's Hornet runs on pre-mix, so there is no oil level to warn of.
  put(rod([0, OIL.y, OIL.z], [0, OIL.y, OIL.z - 0.0042], 0.0088, 16), paletteMaterial('plastic', { colour: 0xb01414 }), bars, 'oilLight');
  const label = new THREE.PlaneGeometry(0.0225, 0.0126).rotateY(Math.PI).translate(0, OIL.y - 0.0195, OIL.z - 0.0008);
  const luv = label.attributes.uv;
  for (let i = 0; i < luv.count; i++) luv.setXY(i, trim.oil.u[0] + luv.getX(i) * (trim.oil.u[1] - trim.oil.u[0]), trim.oil.v[0] + luv.getY(i) * (trim.oil.v[1] - trim.oil.v[0]));
  const printed = namePatch(name, trim, [0, P.y, P.z]);
  printed.geometry = mergeGeometries([printed.geometry, label]); // one draw for the two
  bars.add(printed);
  const lens = new THREE.PlaneGeometry(L.w, L.h, 8, 6); // glass bowed out a little from a square edge
  const at = lens.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, 0.007 * (1 - ((2 * at.getX(i)) / L.w) ** 4) * (1 - ((2 * at.getY(i)) / L.h) ** 4));
  lens.computeVertexNormals();
  put(lens.translate(0, L.y, L.z + 0.0032), lensMat, bars, 'headlight');
  const [hx, hy] = [L.w / 2 + 0.0225, L.h / 2 + 0.022];
  put(bentTube([[0.040, -0.050, 0.010], [hx, -0.040, 0.050], [hx, L.y, L.z - 0.030], [hx, L.y + hy, L.z - 0.006], [-hx, L.y + hy, L.z - 0.006], [-hx, L.y, L.z - 0.030], [-hx, -0.040, 0.050], [-0.040, -0.050, 0.010]], 0.0065, { bend: 0.030, steps: 4, radial: 8 }), MAT.plastic, bars);
  // The lights' switch, a black drum round the bar against the left grip with its grey slider on top (the game's poses find it by name).
  const S = hornetBarAt(SWITCH_X);
  const drum = rod([SWITCH_X - 0.020, hornetBarAt(SWITCH_X - 0.020).y, hornetBarAt(SWITCH_X - 0.020).z], [SWITCH_X + 0.018, hornetBarAt(SWITCH_X + 0.018).y, hornetBarAt(SWITCH_X + 0.018).z], 0.0235, 16);
  put(merged([drum, box(0.034, 0.018, 0.034, SWITCH_X, S.y + 0.0165, S.z - 0.013, 0.004)]), MAT.plastic, bars, 'lightsSwitchHousing');
  const rocker = new THREE.Group();
  rocker.name = 'lightsRocker';
  rocker.userData.keep = true;
  rocker.position.set(SWITCH_X, S.y + 0.0265, S.z - 0.013);
  bars.add(rocker);
  put(box(0.020, 0.007, 0.026, 0, 0.002, 0, 0.002), MAT.engine, rocker, 'lightsRockerCap');
  // The front brake's reservoir, low on the right perch under its lid, 5.6 cm to the top over the bar's middle as the photos have it.
  const R = hornetBarAt(0.232);
  put(merged([box(0.078, 0.036, 0.046, -0.232, R.y + 0.030, R.z + 0.012, 0.007), box(0.086, 0.008, 0.054, -0.232, R.y + 0.052, R.z + 0.012, 0.002), box(0.022, 0.034, 0.034, -0.246, R.y + 0.002, R.z + 0.004, 0.006)]), MAT.plastic, bars);
  // The cables, looping ahead of the bar and down past the lamp to the column.
  const y = hornetBarAt(HORNET_PERCH).y;
  put(cableGeometry([[HORNET_PERCH - 0.004, y + 0.002, -0.010], [0.190, 0.082, 0.052], [0.110, 0.020, 0.052], [0.050, -0.055, 0.030], [0.040, -0.088, -0.006]], 0.0042, { sag: 0.004 }), MAT.rubber, bars, 'brakeCable');
  put(cableGeometry([[-0.286, hornetBarAt(0.286).y + 0.012, -0.006], [-0.190, 0.092, 0.046], [-0.108, 0.026, 0.048], [-0.050, -0.055, 0.024], [-0.040, -0.088, -0.008]], 0.0035, { sag: 0.004 }), MAT.rubber, bars, 'throttleCable');
}

/** The filler cap: a wide black knob with a scalloped edge, and the breather's hose up out of its middle to the bars. */
export function hornetCapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [lathe([[0.034, -0.010], [0.036, 0.006], [0.036, 0.020], [0.031, 0.026], [0.014, 0.027], [0.012, 0.024], [0.001, 0.024]], 24)];
  for (let i = 0; i < 10; i++) parts.push(new THREE.CylinderGeometry(0.0080, 0.0080, 0.019, 8).translate(Math.cos((i / 5) * Math.PI) * 0.034, 0.0105, Math.sin((i / 5) * Math.PI) * 0.034));
  parts.push(cableGeometry([[0, 0.022, 0], [0, 0.050, 0.018], [0.012, 0.050, 0.085], [0.020, 0.012, 0.165], [0.020, -0.036, 0.232]], 0.0045, { sag: 0, steps: 6 }));
  return merged(parts);
}
