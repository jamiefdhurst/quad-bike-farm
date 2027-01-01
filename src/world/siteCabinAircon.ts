// The Old Pit cabin's air-conditioning unit (#1593): the outdoor half of an old split unit, hung on the cabin's end wall. A grey steel case under a folded
// lid, a round fan down a dark throat behind a guard of rings and spokes, a service panel with a blank plate and louvres, the coil's louvres up its blind end,
// its valves, lagged pipes and cable into the wall at the other, and two channel feet bolted to angle brackets that are bolted to the wall. In the wall's own
// frame: x along the wall, y up from the cabin's foot, z = 0 the wall's face and +z out from it. Shape after a weathered one on a wall (Wikimedia Commons).

import * as THREE from 'three';
import { Parts } from './parts.ts';
import { addBolts } from './entranceKit.ts';
import { sweepGeometry } from './kits/cables.ts';
import type { CabinMaterials } from './siteCabinModel.ts';

/** m: the unit's case (its width, height, how far its back and its face are from the wall) and the top of the bracket's arms its feet stand on. */
export const AIRCON = { w: 0.78, h: 0.54, back: 0.08, face: 0.33, arm: 1.4, foot: 0.032, bracketX: 0.26 };
/** Where the case's bottom is. */
const Y0 = AIRCON.arm + AIRCON.foot;
/** The fan: its middle along the case and up it, and the throat's radius and depth. */
const FAN = { x: -0.13, y: Y0 + 0.265, r: 0.196, deep: 0.1, seam: 0.15 };
/** Radians: how far the sloping parts lean from square, so a test can turn each square and look for faces on one plane (tests/helpers/coplanar.js). */
export const AIRCON_LEANS = { brace: Math.atan2(0.24, 0.25), louvre: 0.5 };

/** Paints a part of the case where it stands: the texture's tile runs 0.8 m along it and once up it, so the rust is at its foot and its runs go down. */
function painted(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const [p, n] = [flat.getAttribute('position'), flat.getAttribute('normal')];
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const level = Math.abs(n.getY(i)) > 0.7;
    uv[i * 2] = (Math.abs(n.getX(i)) > 0.7 ? p.getZ(i) + 0.31 : p.getX(i)) / 0.8 + 0.5;
    uv[i * 2 + 1] = level ? 0.55 + p.getZ(i) : THREE.MathUtils.clamp((p.getY(i) - Y0) / (AIRCON.h + 0.02), 0.01, 0.99);
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return flat;
}

/** The case's outline seen from above, out to `grow` past it, its two front corners rounded, pushed up `h` from `y`. */
function planSlab(x0: number, x1: number, z0: number, z1: number, round: number, y: number, h: number, left = round): THREE.BufferGeometry {
  const s = new THREE.Shape(); // drawn in x and -z, as the extrusion is turned up on end
  s.moveTo(x0, -z0);
  s.lineTo(x0, -(z1 - left));
  if (left) s.quadraticCurveTo(x0, -z1, x0 + left, -z1);
  s.lineTo(x1 - round, -z1);
  s.quadraticCurveTo(x1, -z1, x1, -(z1 - round));
  s.lineTo(x1, -z0);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, y, 0);
}

/** A swept pipe with the texture coordinates a merge wants: a tile to 2.5 m of height, so no edge of one crosses a pipe. */
function pipe(points: number[][], r: number, radial = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3().fromArray(p)), false, 'centripetal');
  const geo = sweepGeometry(curve.getPoints(points.length * 4), r, { radial });
  const p = geo.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([p.getZ(i) * 2, p.getY(i) * 0.4], i * 2);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** The fan: three broad blades round a hub, down the throat. */
function addFan(p: Parts, m: CabinMaterials, z: number): void {
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Shape();
    s.absarc(0, 0, FAN.r - 0.014, -0.5, 0.75, false);
    s.absarc(0, 0, 0.035, 0.45, -0.45, true);
    s.closePath();
    const blade = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false, curveSegments: 7 }).rotateX(0.32).rotateZ(0.4 + (i * TAU) / 3).translate(FAN.x, FAN.y, z);
    p.add(m.relic.plastic, blade);
  }
  p.wheel(m.dark, 0.05, 0.046, FAN.x, FAN.y, z + 0.006, 16);
  p.wheel(m.relic.fixing, 0.011, 0.012, FAN.x, FAN.y, z + 0.033, 6);
}
const TAU = Math.PI * 2;

/** The guard over the fan: rings on spokes, standing a little off the case, its outer ring's four lugs screwed to it. */
function addGuard(p: Parts, m: CabinMaterials): void {
  const z = AIRCON.face + 0.012;
  const rings = 7;
  const out = FAN.r + 0.014;
  for (let i = 0; i < rings; i++) p.add(m.bar, new THREE.TorusGeometry(0.036 + ((out - 0.036) * i) / (rings - 1), i === rings - 1 ? 0.0045 : 0.0026, 5, 30), FAN.x, FAN.y, z);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    p.rod(m.bar, [FAN.x + Math.cos(a) * 0.036, FAN.y + Math.sin(a) * 0.036, z - 0.003], [FAN.x + Math.cos(a) * out, FAN.y + Math.sin(a) * out, z - 0.003], 0.0026, 0.0026, 5);
  }
  p.wheel(m.bar, 0.037, 0.005, FAN.x, FAN.y, z + 0.001, 16);
  const lugs = [0, 1, 2, 3].map((i) => [FAN.x + Math.cos((i * TAU) / 4 + TAU / 8) * (out + 0.008), FAN.y + Math.sin((i * TAU) / 4 + TAU / 8) * (out + 0.008)]);
  for (const [x = 0, y = 0] of lugs) p.add(m.bar, new THREE.CylinderGeometry(0.011, 0.011, 0.016, 10).rotateX(Math.PI / 2), x, y, AIRCON.face + 0.007);
  addBolts(p, m.relic.fixing, lugs.map(([x = 0, y = 0]): [number, number, number] => [x, y, AIRCON.face + 0.014]), [0, 0, 1], 0.011, { washer: false, kind: 'rivet' });
}

/** The case: a body behind, the fan's panel with its throat through it, the service panel beside it, the lid, the base's tray and their screws. */
function addCase(p: Parts, m: CabinMaterials): void {
  const { w, h, back, face } = AIRCON;
  const [x0, x1, top] = [-w / 2, w / 2, Y0 + h];
  const throat = face - FAN.deep;
  const put = (geo: THREE.BufferGeometry): Parts => p.add(m.unit, painted(geo));
  put(new THREE.BoxGeometry(w, h, throat - back).translate(0, Y0 + h / 2, (throat + back) / 2));
  const panel = new THREE.Shape();
  panel.moveTo(x0, Y0);
  panel.lineTo(FAN.seam - 0.0025, Y0);
  panel.lineTo(FAN.seam - 0.0025, top);
  panel.lineTo(x0, top);
  panel.closePath();
  panel.holes.push(new THREE.Path().absarc(FAN.x, FAN.y, FAN.r, 0, TAU, true));
  put(new THREE.ExtrudeGeometry(panel, { depth: FAN.deep, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, throat));
  put(planSlab(FAN.seam + 0.0025, x1, throat, face, 0.045, Y0, h, 0)); // the seam between the two is a real one, 5 mm of dark
  p.box(m.dark, 0.02, h - 0.03, 0.08, FAN.seam, Y0 + h / 2, face - 0.052);
  p.add(m.dark, new THREE.CircleGeometry(FAN.r + 0.01, 28), FAN.x, FAN.y, throat + 0.004); // the dark at the throat's end
  // The lid, folded down over the top, and the base's tray turned up round the foot, each 4 mm proud.
  put(planSlab(x0 - 0.004, x1 + 0.004, back - 0.004, face + 0.004, 0.047, top - 0.022, 0.03, 0.008));
  put(planSlab(x0 - 0.004, x1 + 0.004, back - 0.004, face + 0.004, 0.047, Y0 - 0.004, 0.032, 0.008));
  const screws: Array<[number, number, number]> = [-0.35, -0.13, 0.1, 0.19, 0.31].flatMap((x): Array<[number, number, number]> => [[x, top - 0.011, face + 0.003], [x, Y0 + 0.014, face + 0.003]]);
  addBolts(p, m.relic.fixing, screws, [0, 0, 1], 0.009, { washer: false, kind: 'rivet' });
  // The service panel: a blank plate where the maker's was, a lifting recess under it and louvres low down.
  const sx = (FAN.seam + x1 - 0.03) / 2;
  p.box(m.bar, 0.12, 0.034, 0.006, sx, top - 0.085, face + 0.002, 0, 0.5);
  addBolts(p, m.relic.fixing, [[sx - 0.052, top - 0.085, face + 0.004], [sx + 0.052, top - 0.085, face + 0.004]], [0, 0, 1], 0.006, { washer: false, kind: 'rivet' });
  p.box(m.dark, 0.14, 0.158, 0.006, sx, Y0 + 0.165, face + 0.001);
  for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(0.146, 0.021, 0.004).rotateX(-AIRCON_LEANS.louvre).translate(sx, Y0 + 0.101 + i * 0.026, face + 0.007));
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.01, 0.17, 0.016).translate(sx + s * 0.075, Y0 + 0.165, face + 0.005));
  // The coil's louvres up its blind end.
  const [lz, ly] = [(back + face) / 2 - 0.01, Y0 + h / 2];
  p.box(m.dark, 0.006, h - 0.13, 0.17, x0 - 0.001, ly, lz);
  for (let i = 0; i < 14; i++) put(new THREE.BoxGeometry(0.004, 0.024, 0.176).rotateZ(-AIRCON_LEANS.louvre).translate(x0 - 0.007, Y0 + 0.08 + i * 0.0292, lz));
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.016, h - 0.115, 0.01).translate(x0 - 0.005, ly, lz + s * 0.09));
}

/** The valves at the unit's other end, the lagged pipes off them down and back into the wall through a collar, the cable tied in with them, and the drain under it. */
function addPipes(p: Parts, m: CabinMaterials): void {
  const x1 = AIRCON.w / 2;
  p.box(m.dark, 0.008, 0.15, 0.1, x1 + 0.002, Y0 + 0.12, 0.2); // the plate the valves come through
  for (const [y, r] of [[Y0 + 0.165, 0.011], [Y0 + 0.085, 0.014]] as const) {
    p.rod(m.bar, [x1 - 0.012, y, 0.2], [x1 + 0.05, y, 0.2], r, r, 8);
    p.rod(m.bar, [x1 + 0.036, y - 0.022, 0.2], [x1 + 0.036, y + 0.026, 0.2], r * 0.8, r * 0.8, 6);
  }
  // The two lagged pipes and the cable run down side by side, each in its own way, and back into the wall through one plate.
  const [ax, bx, cx, iy] = [x1 + 0.096, x1 + 0.05, x1 + 0.128, Y0 - 0.16];
  p.add(m.relic.plastic, pipe([[x1 + 0.046, Y0 + 0.165, 0.2], [ax - 0.006, Y0 + 0.155, 0.2], [ax, Y0 + 0.03, 0.195], [ax, Y0 - 0.1, 0.15], [ax, iy, 0.05], [ax, iy - 0.002, -0.01]], 0.02));
  p.add(m.relic.plastic, pipe([[x1 + 0.03, Y0 + 0.085, 0.2], [bx - 0.002, Y0 + 0.075, 0.2], [bx, Y0 + 0.01, 0.195], [bx, Y0 - 0.1, 0.15], [bx, iy, 0.05], [bx, iy - 0.002, -0.01]], 0.017));
  p.rod(m.bar, [x1 - 0.004, Y0 + 0.361, 0.17], [x1 + 0.016, Y0 + 0.356, 0.173], 0.014, 0.014, 8); // the gland the cable comes out through
  p.add(m.dark, pipe([[x1 - 0.004, Y0 + 0.36, 0.17], [x1 + 0.05, Y0 + 0.345, 0.18], [cx, Y0 + 0.2, 0.2], [cx, Y0 + 0.02, 0.195], [cx, Y0 - 0.1, 0.15], [cx, iy, 0.05], [cx, iy - 0.002, -0.01]], 0.007, 6));
  for (const y of [Y0 + 0.02, Y0 - 0.05]) p.add(m.dark, new THREE.TorusGeometry(0.023, 0.003, 4, 16).rotateX(Math.PI / 2).scale(2.2, 1, 1), x1 + 0.084, y, y > Y0 ? 0.195 : 0.177); // the ties round all three
  p.box(m.bar, 0.15, 0.08, 0.008, x1 + 0.086, iy, 0.003, 0, 0.5); // the plate they go through
  p.add(m.dark, pipe([[-0.06, Y0, 0.19], [-0.06, Y0 - 0.05, 0.185], [-0.055, Y0 - 0.1, 0.12], [-0.05, Y0 - 0.15, 0.022], [-0.05, Y0 - 0.24, 0.016]], 0.009, 6)); // the drain, back to the wall and down it
}

/** The two angle brackets bolted to the wall, a brace under each, and the unit's channel feet bolted down on their arms. */
function addBrackets(p: Parts, m: CabinMaterials): void {
  const { arm, back, foot } = AIRCON;
  const reach = 0.36;
  for (const s of [-1, 1]) {
    const x = s * AIRCON.bracketX;
    p.box(m.rust, 0.06, 0.36, 0.006, x, arm - 0.155, 0.002, 0, 0.9); // the leg, its back a millimetre into the wall
    p.box(m.rust, 0.006, 0.35, 0.034, x + s * 0.022, arm - 0.157, 0.0185, 0, 0.9);
    p.box(m.rust, 0.066, 0.006, reach - 0.0045, x, arm - 0.003, reach / 2 + 0.00225, 0, 0.9); // the arm
    p.box(m.rust, 0.006, 0.034, reach - 0.014, x + s * 0.034, arm - 0.0235, reach / 2 + 0.003, 0, 0.9);
    const [by, bz] = [0.25, 0.24]; // the brace, from the arm's far end down to the leg
    p.add(m.rust, new THREE.BoxGeometry(0.03, Math.hypot(by, bz), 0.007).rotateX(AIRCON_LEANS.brace), x, arm - 0.016 - by / 2, 0.014 + bz / 2);
    p.box(m.relic.rust, 0.06, 0.004, 0.27, x, arm + 0.002, 0.207, 0, 0.5); // the foot: its flange flat on the arm, and its channel up to the base
    p.box(m.relic.rust, 0.03, foot - 0.0035, 0.25, x, arm + foot / 2 + 0.00175, 0.205, 0, 0.5);
    const down: Array<[number, number, number]> = [back + 0.02, 0.325].flatMap((z): Array<[number, number, number]> => [[x - 0.0225, arm + 0.003, z], [x + 0.0225, arm + 0.003, z]]);
    addBolts(p, m.relic.fixing, down, [0, 1, 0], 0.013, { washer: false });
    addBolts(p, m.relic.fixing, down.map(([bx, , z]): [number, number, number] => [bx, arm - 0.005, z]), [0, -1, 0], 0.013, { washer: false, kind: 'nut' });
    addBolts(p, m.relic.fixing, [0.05, 0.3].map((d): [number, number, number] => [x - s * 0.012, arm - d, 0.004]), [0, 0, 1], 0.016, { washer: false });
  }
}

/** The whole unit in the wall's frame. `m.unit` is its case's paint. */
export function buildAircon(m: CabinMaterials): Parts {
  const p = new Parts();
  addCase(p, m);
  addFan(p, m, AIRCON.face - 0.055);
  addGuard(p, m);
  addPipes(p, m);
  addBrackets(p, m);
  return p;
}
