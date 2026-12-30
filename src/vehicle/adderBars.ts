import * as THREE from 'three';
import { along, barAt, boot, clampRing, handsOn, hexBolt, onBar, plate, printed, rib, standGrips, stave, turned } from './barPieces.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { decalSheet, MAKER_FOR, MAKERS } from './detail/decals.ts';
import { bentTube, lathe, rod, sweepGeometry } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import { box, merged, put } from './quadPieces.ts';
import { type Vec3 } from './detail/moulded.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { addGrommets, addPaddle, addParkingLock, addPerch, addScrews, addSwitchDrum, inFrame, sportLever, type Sheet } from './sportControls.ts';

// The Adder's handlebars (#2335), in the bars' own frame: black, low at the clamp, steep up to a crossbar and level out to the levers, with the
// square lamp in its tube cage ahead of them and the ribbed cover over the clamp with the key at its right end. The grips are where the game's
// riders hold them, 25 cm further forward than the real one's. The controls (#2367) are off close photos of both sides of a real one's bars: black
// levers with a ball, the clutch's on a cast perch with two mirror bosses, the yellow slider and the red engine stop on one drum by the left grip,
// the front brake's tall square reservoir with its glass, and the throttle's flat cover with the maker's name on it and the long boot on its cable.
// The choke's lever and the tether are the game's own: the real one's choke is on its carb, and it has no tether.

/** The left half of the bar from the grip's end in to the clamp: the grip's two points are fixed. */
export const ADDER_BAR: readonly Vec3[] = [[0.433, 0.1075, -0.055], [0.318, 0.0675, -0.042], [0.176, 0.0520, -0.012], [0.100, -0.0560, -0.020], [0.046, -0.0600, -0.022]];
/** The crossbar, from arm to arm just under their upper bends. */
export const ADDER_CROSS = { x: 0.1605, y: 0.0330, z: -0.0135, r: 0.0075 } as const;
/** The lamp's lens. */
export const ADDER_LENS = { y: -0.006, z: 0.116, w: 0.178, h: 0.106 } as const;
/** How far out the clutch's perch is, the switches, the tether, the reservoir and the throttle. */
const AT = { perch: 0.2600, switches: 0.2960, tether: 0.1960, reservoir: 0.2240, throttle: 0.2920 } as const;
/** The choke's lever, on its own clamp by the clutch's (the real one's is on the carb, by your left knee). */
export const ADDER_CHOKE_AT: readonly [number, number, number] = [0.222, 0.0780, -0.032];
/** Where the throttle's housing is worked on (the bench points at its cable and its stop from here). */
const THROTTLE: Vec3 = [-0.2940, 0.0669, -0.0300];

/** All that is printed or cast in letters on the controls, one sheet. */
export const ADDER_LETTERING = [
  { kind: 'label', opts: { text: 'HI|LO|OFF', ink: '#e9e9e6' } }, { kind: 'label', opts: { text: 'ENGINE STOP|OFF        RUN', ink: '#e9e9e6' } },
  { kind: 'label', opts: { text: 'WARNING|CLEAN FILLER CAP|BEFORE REMOVING.|USE ONLY DOT3 OR 4 BRAKE|FLUID FROM A SEALED CONTAINER.', ink: '#5c6063' } }, { kind: 'sign', opts: { text: 'glass', ink: '#7a4a14' } },
  { kind: 'label', opts: { text: MAKERS[MAKER_FOR.adder ?? '']?.name.toUpperCase(), ink: '#6a6e71' } },
] as const;

/** How high and how far forward the bar is at `x`. */
export const adderBarAt = (x: number): THREE.Vector3 => barAt(ADDER_BAR, x);

/** A grip: a wide flange, then blocks in three rows with a groove round between them, and a flat flanged end. */
export function adderGrip(): THREE.BufferGeometry {
  const [r, long] = [0.0156, 0.1220];
  const parts: THREE.BufferGeometry[] = [turned([0, 0, 0], [0, 1, 0], [[0.0095, -0.0045], [0.0210, -0.0045], [0.0215, -0.0015], [0.0190, 0.0030], [r, 0.0070], [r, long - 0.0110], [0.0200, long - 0.0080], [0.0212, long - 0.0020], [0.0200, long], [0.0001, long + 0.0004]], 12)];
  for (const [from, to] of [[0.0100, 0.0400], [0.0435, 0.0735], [0.0770, 0.1075]]) for (let i = 0; i < 6; i++) parts.push(stave(r, 0.0018, from, to, (i / 6) * Math.PI * 2, 0.86));
  return merged(parts);
}

/** The bar itself, right across. */
export const adderBar = (): THREE.BufferGeometry => bentTube([...ADDER_BAR, ...ADDER_BAR.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0115, { bend: 0.038, steps: 3, radial: 6 });

/** What the bars carry in the middle: the clamp and its cover, the key, the crossbar, and the lamp in its cage. */
function addMiddle(bars: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material): void {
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
}

type Mat = THREE.Material;

/** The choke's lever and the tether cut-out, the game's own two: a clamp each on the bar inboard of the clutch's. */
function addInner(bars: THREE.Object3D, MAT: MatSet, red: Mat): THREE.Group {
  // The choke: a boss on its clamp with a cross pin, a flat cast lever on it with a ribbed thumb pad, and a cable off the lever's tail.
  const [cx, cy, cz] = ADDER_CHOKE_AT;
  const C = onBar(ADDER_BAR, cx, 1.35);
  const T = onBar(ADDER_BAR, AT.tether, 1.35);
  const { pos, tilt } = DASH_PLACE.adder;
  const D = new THREE.Matrix4().makeRotationX(tilt).setPosition(...pos).multiply(new THREE.Matrix4().makeRotationY(Math.PI)); // the tether's own frame: x to your right, y up its face, z out of it
  const inD = inFrame(D);
  const arm = [barAt(ADDER_BAR, AT.tether).toArray(), inD(0, 0.0060, -0.0010)] as const;
  put(merged([
    clampRing(0, 0.0170, 0.0164).applyMatrix4(C), ...[-1, 1].map((s) => box(0.0040, 0.0230, 0.0170, cx + s * 0.0062, cy - 0.0050, cz, 0.0012)), // the two ears the lever stands between
    box(0.0160, 0.0120, 0.0180, cx, cy - 0.0150, cz + 0.0020, 0.0020), clampRing(0, 0.0160, 0.0164).applyMatrix4(T),
    bentTube([arm[0], [pos[0], 0.0160, -0.0420], arm[1]], 0.0080, { bend: 0.020, steps: 3, radial: 7 }),
  ]), MAT.plastic, bars, 'controlPod');
  put(merged([hexBolt([cx + 0.0080, cy, cz], [cx + 0.0112, cy, cz], 0.0046), hexBolt([cx - 0.0080, cy, cz], [cx - 0.0108, cy, cz], 0.0040), hexBolt([cx, cy - 0.0350, cz + 0.0040], [cx, cy - 0.0400, cz + 0.0040], 0.0042)]), MAT.alloy, bars);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.position.set(cx, cy, cz);
  bars.add(choke);
  // Drawn from the side, [ahead, up], and stood on edge: its eye round the pin, the arm, and the tail with the cable's nipple.
  const edge = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  put(merged([
    plate([[-0.0070, 0.0040], [-0.0030, 0.0420], [0.0040, 0.0420], [0.0070, 0.0040], [0.0060, -0.0040], [0, -0.0072], [-0.0060, -0.0040]], -0.0026, 0.0052, 0.0010).applyMatrix4(edge),
  ]), MAT.alloy, choke, 'chokeLeverArm');
  put(merged([box(0.0170, 0.0190, 0.0110, 0, 0.0500, 0, 0.0026), ...[0.0440, 0.0480, 0.0520, 0.0560].map((h) => rib(0.0150, 0.0017, 0.0130, 0, h, 0))]), MAT.plastic, choke, 'chokeLeverKnob');
  put(cableGeometry([[cx, cy - 0.0120, cz + 0.0100], [cx - 0.0060, cy - 0.0080, cz + 0.0420], [0.166, 0.058, 0.040], [0.104, 0.000, 0.036], [0.056, -0.066, 0.020], [0.034, -0.096, -0.004]], 0.0032, { sag: 0.003, steps: 6, radial: 5 }), MAT.rubber, bars);
  // The tether: a red cap in the foot of its housing, and the coiled lanyard from it up round the bar, where its clip is kept when nobody is wearing it.
  put(merged([
    turned(inD(0, -0.0215, 0.0205), inD(0, -0.0215, 0.0355), [[0.0112, 0], [0.0112, 0.0030], [0.0088, 0.0040], [0.0088, 0.0100], [0.0066, 0.0122], [0.0001, 0.0124]], 12),
    lanyard(inD(0, -0.0215, 0.0320), [0.1880, 0.0480, -0.0320]), clampRing(0, 0.0060, 0.0152, 10).applyMatrix4(onBar(ADDER_BAR, 0.1840, 1.35)),
  ]), red, bars, 'tetherCord');
  return choke;
}

/** The tether's coiled cord from its cap to its clip, hanging in a loop beside the words. */
function lanyard(from: Vec3, to: Vec3): THREE.BufferGeometry {
  const hang = new THREE.CatmullRomCurve3([from, [from[0] + 0.0160, from[1] - 0.0020, from[2] - 0.0060], [from[0] + 0.0320, from[1] + 0.0200, from[2] - 0.0060], [from[0] + 0.0270, from[1] + 0.0600, from[2] + 0.0060], to].map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const turns = 16;
  const n = turns * 6;
  const path = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const p = hang.getPoint(t);
    const [out, up] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)].map((v) => v.projectOnPlane(hang.getTangent(t)).normalize());
    const r = 0.0034 * Math.min(1, Math.sin(t * Math.PI) * 4);
    return p.addScaledVector(out, Math.cos(t * turns * Math.PI * 2) * r).addScaledVector(up, Math.sin(t * turns * Math.PI * 2) * r);
  });
  return sweepGeometry(path, () => 0.0013, { radial: 4 });
}

function addLeft(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet, red: Mat, others: THREE.BufferGeometry[]): THREE.Group {
  const [words, stopWords] = sheet.places;
  const stop = addSwitchDrum(bars, MAT, sheet, ADDER_BAR, { at: AT.switches, lean: 0.95, slider: paletteMaterial('plastic', { colour: 0xe8c21b }), stop: red, words, stopWords, others });
  const perch = addPerch(bars, MAT, ADDER_BAR, 1, AT.perch, { knurl: MAT.alloy });
  addParkingLock(bars, MAT, perch, sportLever(1, 0.0104), MAT.frame);
  // The two bosses a mirror would screw into: one over the clamp, one out past the pivot.
  const mirror = (i: number, a: number): [THREE.BufferGeometry, THREE.BufferGeometry] => [
    turned(perch.at(i, a, 0.0060), perch.at(i, a, 0.0200), [[0.0086, 0], [0.0086, 0.0130], [0.0076, 0.0140], [0.0050, 0.0140], [0.0050, 0.0100]], 10), turned(perch.at(i, a, 0.0060), perch.at(i, a, 0.0200), [[0.0050, 0.0105], [0.0001, 0.0105]], 10)];
  const [near, far] = [mirror(0.0040, 0.0170), mirror(-0.0165, 0.0430)];
  put(merged([near[0], far[0], box(0.0160, 0.0120, 0.0100, 0, 0, 0, 0.0020).translate(-0.0130, 0.0400, 0.0040).applyMatrix4(perch.frame)]), MAT.plastic, bars);
  put(merged([near[1], far[1]]), MAT.hole, bars);
  put(cableGeometry([perch.leaves, [0.180, 0.088, 0.040], [0.116, 0.026, 0.040], [0.062, -0.052, 0.022], [0.040, -0.090, -0.008]], 0.0040, { sag: 0.003, steps: 6, radial: 5 }), MAT.rubber, bars, 'brakeCable');
  return stop;
}

/** The right side. Returns what is printed on it, to be drawn with the left's. */
function addRight(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): THREE.BufferGeometry[] {
  const [fluid, glass, maker] = sheet.places.slice(2);
  // The front brake: x is outboard, y ahead and z up. The cylinder in its clamp, the tall square reservoir over it, and the arm out to the pivot.
  const R = onBar(ADDER_BAR, -AT.reservoir, 1.35);
  const at = inFrame(R);
  const lid: [number, number] = [-0.0060, 0.0300];
  put(merged([
    clampRing(0.0060, 0.0180, 0.0170), box(0.0180, 0.0150, 0.0160, 0.0060, 0.0170, 0.0020, 0.0030), box(0.0560, 0.0190, 0.0190, -0.0060, 0.0290, 0.0030, 0.0040),
    box(0.0440, 0.0400, 0.0330, lid[0], lid[1], 0.0270, 0.0024), box(0.0480, 0.0440, 0.0060, lid[0], lid[1], 0.0465, 0.0016),
    plate([[0.0100, 0.0200], [0.0300, 0.0220], [0.0400, 0.0320], [0.0380, 0.0430], [0.0260, 0.0480], [0.0100, 0.0420]], -0.0070, 0.0064, 0.0014), plate([[0.0100, 0.0200], [0.0300, 0.0220], [0.0400, 0.0320], [0.0380, 0.0430], [0.0260, 0.0480], [0.0100, 0.0420]], 0.0064, 0.0060, 0.0014),
  ]).applyMatrix4(R), MAT.plastic, bars);
  addScrews(bars, MAT, R, [[lid[0] - 0.0165, lid[1] + 0.0140, 0.0497], [lid[0] + 0.0165, lid[1] - 0.0140, 0.0497]], 0.0040);
  put(merged([
    turned([lid[0], 0.0110, 0.0240], [lid[0], 0, 0.0240], [[0.0104, 0], [0.0104, 0.0020], [0.0086, 0.0026]], 14), hexBolt([0.0300, 0.0360, 0.0120], [0.0300, 0.0360, 0.0166], 0.0062), hexBolt([0.0300, 0.0360, -0.0066], [0.0300, 0.0360, -0.0112], 0.0054),
    hexBolt([0.0060, 0, -0.0160], [0.0060, 0, -0.0190], 0.0050),
    // the hose's union on the end of the cylinder, under its banjo bolt
    rod([-0.0330, 0.0290, 0.0030], [-0.0410, 0.0290, 0.0030], 0.0088, 10), hexBolt([-0.0410, 0.0290, 0.0030], [-0.0465, 0.0290, 0.0030], 0.0068), rod([-0.0370, 0.0330, 0.0040], [-0.0400, 0.0560, 0.0110], 0.0060, 8),
  ]).applyMatrix4(R), MAT.alloy, bars);
  put(sportLever(-1, 0.0104).translate(...at(0.0300, 0.0360, 0.0030)), MAT.frame, bars);
  put(cableGeometry([at(-0.0388, 0.0470, 0.0082), [-0.158, 0.070, 0.056], [-0.112, 0.014, 0.044], [-0.062, -0.052, 0.026], [-0.034, -0.092, -0.004]], 0.0046, { sag: 0.003, steps: 6, radial: 6 }), MAT.rubber, bars);

  // The throttle: a flat stepped cover with two screws across its corners over a body that is round under the bar, the joint a line between them.
  const T = onBar(ADDER_BAR, -AT.throttle, 1.20);
  const back = new THREE.Matrix4().makeTranslation(-THROTTLE[0], -THROTTLE[1], -THROTTLE[2]);
  const top: [number, number][] = [[-0.0260, -0.0260], [-0.0190, -0.0350], [0.0150, -0.0350], [0.0250, -0.0260], [0.0260, 0.0130], [0.0170, 0.0220], [-0.0180, 0.0220], [-0.0260, 0.0140]];
  put(merged([
    plate(top, 0.0150, 0.0110, 0.0026), plate([[-0.0190, -0.0180], [0.0180, -0.0180], [0.0190, 0.0060], [0.0120, 0.0130], [-0.0130, 0.0130], [-0.0190, 0.0070]], 0.0240, 0.0042, 0.0016), // the raised panel with the name on it
    plate(top.map(([x, y]): [number, number] => [x * 0.95, y * 0.95]), -0.0060, 0.0220, 0.0020),
    along([[0.0020, -0.0195], [0.0150, -0.0140], [0.0200, 0], [0.0150, 0.0150], [-0.0040, 0.0150], [-0.0180, 0.0080], [-0.0200, -0.0060], [-0.0120, -0.0170]].map(([a, b]): [number, number] => [b, a]), -0.0220, 0.0240, 0.0024),
    rod([0.0080, -0.0260, -0.0040], [0.0080, -0.0260, -0.0200], 0.0085, 9), // the pin's boss, under it
  ]).applyMatrix4(T).applyMatrix4(back), MAT.plastic, bars, 'thumbHousing').position.set(...THROTTLE);
  addScrews(bars, MAT, T, [[-0.0205, 0.0165, 0.0262], [0.0195, -0.0285, 0.0262]], 0.0038);
  addPaddle(bars, MAT, new THREE.Vector3(0.0130, -0.0260, -0.0190).applyMatrix4(T), 0.0520);
  const seat = inFrame(T);
  const leaves = seat(-0.0700, -0.0270, 0.0100);
  put(boot(seat(-0.0210, -0.0250, 0.0100), leaves, 0.0092, 0.0054, 0, 9), MAT.rubber, bars);
  put(cableGeometry([seat(-0.0680, -0.0269, 0.0100), [-0.180, 0.082, -0.036], [-0.138, 0.074, 0.018], [-0.092, 0.010, 0.040], [-0.050, -0.066, 0.016], [-0.040, -0.094, -0.008]], 0.0034, { sag: 0.003, steps: 6, radial: 5 }), MAT.rubber, bars, 'throttleCable');
  return [
    printed(fluid, 0.0290, lid[0], lid[1], 0.0498).applyMatrix4(R), printed(glass, 0.0172, 0, 0, 0).rotateX(Math.PI / 2).translate(lid[0], 0.0084, 0.0240).applyMatrix4(R), printed(maker, 0.0330, 0, -0.0020, 0.0285).applyMatrix4(T),
  ];
}

/** The bars, everything on them and the tether's plate. */
export function buildAdderBars(MAT: MatSet, lensMat: Mat): THREE.Group {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(adderBar(), MAT.frame, bars);
  standGrips(bars, ADDER_BAR, adderGrip(), MAT.rubber);
  const dash = buildDash('adder');
  dash.group.position.set(...DASH_PLACE.adder.pos);
  dash.group.rotation.x = DASH_PLACE.adder.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  const sheet = decalSheet(ADDER_LETTERING, 0.5);
  const red = paletteMaterial('plastic', { colour: 0xb01414 });
  addMiddle(bars, MAT, lensMat);
  const stop = addLeft(bars, MAT, sheet, red, addRight(bars, MAT, sheet));
  addGrommets(bars, MAT, [[0.040, -0.090, -0.008], [0.034, -0.096, -0.004], [-0.034, -0.092, -0.004], [-0.040, -0.094, -0.008]]);
  bars.userData.chokeGroup = addInner(bars, MAT, red);
  bars.userData.dash = dash;
  handsOn(bars);
  const turn = (on: boolean): void => { stop.rotation.y = on ? 0.14 : -0.14; };
  turn(false);
  const { update } = dash;
  dash.update = (s) => { update(s); turn(!!s.keyOn); };
  return bars;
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
