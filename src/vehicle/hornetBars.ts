import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { barAt, boot, clampRing, handsOn, hexBolt, movingIn, onBar, plate, rib, standGrips, switchKey, turned } from './barPieces.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { agedSteel } from './dashParts.ts';
import { decalSheet } from './detail/decals.ts';
import { bentTube, lathe, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import type { HornetTrim } from './hornetPlastics.ts';
import { box, merged, put } from './quadPieces.ts';
import { type Vec3 } from './detail/moulded.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { addGrommets, addPaddle, addParkingLock, addPerch, addScrews, addSwitchDrum, inFrame, sportLever, type Sheet } from './sportControls.ts';

// The Hornet's handlebars (#2334), in the bars' own frame: steep arms out of a low clamp, a crossbar with a fat silver pad on it and the lamp in its
// black shell under a tube hoop. The grips are where the game's riders hold them, 29 cm further forward than the real one's, so the whole of it
// stands that much nearer the nose. The controls (#2367) are after the real one's: bare levers on cast perches with knurled adjusters, a cable to
// each front drum so no reservoir anywhere, the lights' slider and the engine stop on one drum by the left grip, and on the right the throttle's
// stepped black box up over the bar, with its limiter screw, the paddle hanging under it.

/** The left half of the bar from the grip's end in to the clamp: the grip's two points are fixed. */
export const HORNET_BAR: readonly Vec3[] = [[0.433, 0.1075, -0.055], [0.318, 0.0675, -0.042], [0.158, 0.0560, -0.002], [0.046, -0.0560, -0.022]];
/** The crossbar between the arms, and the pad round it. */
export const HORNET_PAD = { x: 0.139, y: 0.0400, z: -0.0045, r: 0.0265, half: 0.112 } as const;
/** The lamp's lens. */
export const HORNET_LENS = { y: 0.035, z: 0.118, w: 0.134, h: 0.098 } as const;
/** The oil light, on the flat back of the lamp's shell. */
const OIL = { y: 0.0590, z: 0.0430 } as const;
/** How far out the perches are, left and right, the switches beside the left grip, and the throttle's box and its paddle. */
const AT = { left: 0.2560, right: 0.2280, switches: 0.2960, box: 0.2640, paddle: 0.2920 } as const;
/** Where the throttle's housing is worked on (the bench points at its cable and its stop from here). */
const THROTTLE: Vec3 = [-0.2960, 0.0680, -0.0300];

/** All that is printed on the controls, one sheet. */
export const HORNET_LETTERING = [
  { kind: 'label', opts: { text: 'HI|LO|OFF', ink: '#e2572b' } }, { kind: 'label', opts: { text: 'ENG. STOP|OFF        RUN', ink: '#e2572b' } }, { kind: 'label', opts: { text: 'LIGHTS', ink: '#f2f2ee' } },
] as const;

/** How high and how far forward the bar is at `x`. */
export const hornetBarAt = (x: number): THREE.Vector3 => barAt(HORNET_BAR, x);

/** The bar itself, right across. */
export const hornetBar = (): THREE.BufferGeometry => bentTube([...HORNET_BAR, ...HORNET_BAR.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], 0.0115, { bend: 0.045, steps: 4, radial: 8 });

/** A grip: a flange at each end, raised rings between its three knurled lengths. */
export function hornetGrip(): THREE.BufferGeometry {
  const [r, long] = [0.0158, 0.1220];
  const ring = (y: number): [number, number][] => [[r, y - 0.0030], [0.0178, y], [r, y + 0.0030]];
  return turned([0, 0, 0], [0, 1, 0], [[0.0095, -0.0040], [0.0235, -0.0040], [0.0240, -0.0010], [0.0185, 0.0040], [r, 0.0080], ...ring(0.0420), ...ring(0.0800), [r, long - 0.0170], [0.0190, long - 0.0120], [0.0215, long - 0.0060], [0.0200, long - 0.0020], [0.0120, long], [0.0001, long + 0.0004]], 10);
}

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

/** What the bars carry in the middle: the clamp, the crossbar and its pad, and the lamp. */
function addMiddle(bars: THREE.Object3D, MAT: MatSet, lensMat: THREE.Material, trim: HornetTrim): void {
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
  put(bentTube([[0.040, -0.050, 0.010], [hx, -0.040, 0.050], [hx, L.y, L.z - 0.030], [hx, L.y + hy, L.z - 0.006], [-hx, L.y + hy, L.z - 0.006], [-hx, L.y, L.z - 0.030], [-hx, -0.040, 0.050], [-0.040, -0.050, 0.010]], 0.0065, { bend: 0.030, steps: 3, radial: 6 }), MAT.plastic, bars);
}

function addLeft(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): THREE.Group {
  const [words, stopWords, onSlider] = sheet.places;
  const stop = addSwitchDrum(bars, MAT, sheet, HORNET_BAR, { at: AT.switches, lean: 0.95, slider: MAT.engine, stop: paletteMaterial('plastic', { colour: 0xb01414 }), words, stopWords, onSlider });
  const perch = addPerch(bars, MAT, HORNET_BAR, 1, AT.left, { knurl: MAT.alloy });
  addParkingLock(bars, MAT, perch, sportLever(1, 0.0088), MAT.alloy);
  put(cableGeometry([perch.leaves, [0.176, 0.086, 0.046], [0.110, 0.020, 0.052], [0.050, -0.055, 0.030], [0.040, -0.088, -0.006]], 0.0040, { sag: 0.003, steps: 4, radial: 5 }), MAT.rubber, bars, 'brakeCable');
  return stop;
}

function addRight(bars: THREE.Object3D, MAT: MatSet): void {
  // The front brake's lever, on the left one's perch turned over: a cable to the drums, no fluid.
  const perch = addPerch(bars, MAT, HORNET_BAR, -1, AT.right, { knurl: MAT.alloy });
  put(sportLever(-1, 0.0088).translate(...perch.pivot), MAT.alloy, bars);
  put(cableGeometry([perch.leaves, [-0.150, 0.070, 0.046], [-0.100, 0.010, 0.054], [-0.046, -0.058, 0.030], [-0.034, -0.090, -0.004]], 0.0040, { sag: 0.003, steps: 4, radial: 5 }), MAT.rubber, bars);
  // The throttle's box, over the bar and ahead of it, its cover stepped in three lobes and screwed on from the front: x is outboard, y ahead, z up.
  const T = onBar(HORNET_BAR, -AT.box, 1.35);
  const to = inFrame(T);
  const lobes: [number, number][] = [[-0.0420, 0.0165], [-0.0420, 0.0330], [-0.0340, 0.0410], [-0.0100, 0.0400], [-0.0060, 0.0450], [0.0130, 0.0450], [0.0180, 0.0380], [0.0330, 0.0350], [0.0370, 0.0280], [0.0370, 0.0165]];
  const face = new THREE.Matrix4().makeRotationX(Math.PI / 2); // an outline of (outboard, up), its thickness going back towards you
  const cast = (outline: [number, number][], from: number, deep: number, edge: number) => plate(outline, -from - deep, deep, edge).applyMatrix4(face);
  const P = onBar(HORNET_BAR, -AT.paddle, 1.05);
  const hang = new THREE.Vector3(0.0130, -0.0250, -0.0160).applyMatrix4(P);
  const back = new THREE.Matrix4().makeTranslation(-THROTTLE[0], -THROTTLE[1], -THROTTLE[2]);
  const under = hornetBarAt(hang.x + 0.0080);
  put(merged([
    merged([
      cast(lobes, -0.0080, 0.0420, 0.0024), cast(lobes.map(([x, z]): [number, number] => [x * 1.02 - 0.0004, z + (z > 0.02 ? 0.0010 : -0.0010)]), 0.0352, 0.0070, 0.0016), // the body, and its cover over the joint
      clampRing(0.0150, 0.0280, 0.0172), rib(0.0280, 0.0160, 0.0120, 0.0150, 0.0060, 0.0130),
    ]).applyMatrix4(T),
    rod([hang.x + 0.0050, hang.y + 0.0030, hang.z], [hang.x + 0.0050, hang.y + 0.0150, hang.z], 0.0085, 9), rod([hang.x + 0.0050, hang.y + 0.0140, hang.z], [under.x + 0.0060, under.y - 0.0060, under.z], 0.0078, 8), // the pin's boss, out from the clamp
  ]).applyMatrix4(back), MAT.plastic, bars, 'thumbHousing').position.set(...THROTTLE);
  addScrews(bars, MAT, T.clone().multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))), [[0.0345, 0.0230, 0.0422], [-0.0305, 0.0225, 0.0422], [0.0060, 0.0400, 0.0422]], 0.0036);
  // Its clamp's two bolts behind, and the limiter's long screw standing up out of the top through its locknut.
  put(merged([
    hexBolt(to(0.0150, -0.0120, 0.0110), to(0.0150, -0.0205, 0.0110), 0.0050), hexBolt(to(0.0150, -0.0120, -0.0110), to(0.0150, -0.0205, -0.0110), 0.0050),
    hexBolt(to(0.0265, 0.0140, 0.0340), to(0.0265, 0.0140, 0.0400), 0.0050), rod(to(0.0265, 0.0140, 0.0390), to(0.0265, 0.0140, 0.0610), 0.0024, 6), rod(to(0.0265, 0.0140, 0.0605), to(0.0265, 0.0140, 0.0635), 0.0050, 8),
  ]), MAT.alloy, bars);
  addPaddle(bars, MAT, hang, 0.0440);
  const [from, leaves] = [to(-0.0400, 0.0160, 0.0270), to(-0.0760, 0.0190, 0.0300)];
  put(boot(from, leaves, 0.0080, 0.0050, 2, 8), MAT.rubber, bars);
  put(cableGeometry([to(-0.0740, 0.0188, 0.0298), [-0.136, 0.092, 0.040], [-0.090, 0.030, 0.056], [-0.050, -0.055, 0.024], [-0.040, -0.088, -0.008]], 0.0035, { sag: 0.003, steps: 4, radial: 5 }), MAT.rubber, bars, 'throttleCable');
}

/** The key in its switch on the clamp, over the plate the dash prints OFF and ON on (dash.ts): it turns. */
function addKey(bars: THREE.Object3D, MAT: MatSet): THREE.Group {
  const { pos, tilt } = DASH_PLACE.hornet;
  const plateUp = new THREE.Matrix4().makeRotationX(tilt).setPosition(...pos).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  const key = movingIn(bars, 'switchKey', plateUp, [0, -0.0075, 0.0350]);
  const { steel, head } = switchKey();
  put(merged([steel, head]).scale(0.72, 0.72, 0.72), agedSteel, key);
  put(merged([0, 1, 2, 3, 4, 5, 6, 7].map((i) => rib(0.0040, 0.0020, 0.0030, 0.0098, 0, 0.0008).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 4) * Math.PI)))).translate(0, -0.0075, 0.0350).applyMatrix4(plateUp), MAT.plastic, bars); // the ribs of the ring round it
  return key;
}

/** The bars, everything on them and the key in the middle. The choke is on the carb: the empty group for it is handed to the model to fit there. */
export function buildHornetBars(MAT: MatSet, lensMat: THREE.Material, trim: HornetTrim): THREE.Group {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(hornetBar(), MAT.alloy, bars);
  put(rod([0, -0.115, 0.018], [0, -0.056, -0.022], 0.0165, 10), MAT.alloy, bars);
  standGrips(bars, HORNET_BAR, hornetGrip(), MAT.rubber);
  const dash = buildDash('hornet');
  dash.group.position.set(...DASH_PLACE.hornet.pos);
  dash.group.rotation.x = DASH_PLACE.hornet.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  const sheet = decalSheet(HORNET_LETTERING, 0.5);
  addMiddle(bars, MAT, lensMat, trim);
  const stop = addLeft(bars, MAT, sheet);
  addRight(bars, MAT);
  addGrommets(bars, MAT, [[0.040, -0.088, -0.006], [-0.034, -0.090, -0.004], [-0.040, -0.088, -0.008]]);
  const key = addKey(bars, MAT);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  bars.userData.chokeGroup = choke;
  bars.userData.chokeElsewhere = true;
  bars.userData.dash = dash;
  handsOn(bars);
  const turn = (on: boolean): void => { key.rotation.z = on ? -Math.PI / 4 : Math.PI / 4; stop.rotation.y = on ? 0.14 : -0.14; };
  turn(false);
  const { update } = dash;
  dash.update = (s) => { update(s); turn(!!s.keyOn); };
  return bars;
}

/** The choke's knob on the carb (quadModel.ts buildCarbPlunger), in the frame it pulls down in: a thin shaft and a knob ribbed round, all black. */
export function hornetChoke(choke: THREE.Object3D, MAT: MatSet): void {
  put(merged([
    rod([0, 0, 0], [0, 0.090, 0], 0.0048, 7),
    turned([0, 0.0060, 0], [0, -1, 0], [[0.0070, 0], [0.0085, 0.0040], [0.0150, 0.0060], [0.0165, 0.0080], [0.0165, 0.0170], [0.0145, 0.0195], [0.0060, 0.0200], [0.0055, 0.0185], [0.0001, 0.0185]], 10),
    ...Array.from({ length: 10 }, (_, i) => rib(0.0030, 0.0085, 0.0030, 0.0162, -0.0068, 0).applyMatrix4(new THREE.Matrix4().makeRotationY((i / 5) * Math.PI))),
  ]), MAT.plastic, choke, 'chokeKnob');
}

/** The filler cap: a wide black knob with a scalloped edge, and the breather's hose up out of its middle to the bars. */
export function hornetCapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [lathe([[0.034, -0.010], [0.036, 0.006], [0.036, 0.020], [0.031, 0.026], [0.014, 0.027], [0.012, 0.024], [0.001, 0.024]], 18)];
  for (let i = 0; i < 10; i++) parts.push(new THREE.CylinderGeometry(0.0080, 0.0080, 0.019, 6).translate(Math.cos((i / 5) * Math.PI) * 0.034, 0.0105, Math.sin((i / 5) * Math.PI) * 0.034));
  parts.push(cableGeometry([[0, 0.022, 0], [0, 0.050, 0.018], [0.012, 0.050, 0.085], [0.020, 0.012, 0.165], [0.020, -0.036, 0.232]], 0.0045, { sag: 0, steps: 4 }));
  return merged(parts);
}
