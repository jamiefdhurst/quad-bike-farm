import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boot, box, clampRing, handsOn, merged, onBar, plate, printed, put, rib, rod, roundedOutline, standGrips, stave, turned, v3, wholeBar, type HalfBar } from './barPieces.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { decalSheet, MAKERS } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { fairNet, netSkin } from './detail/plastics.ts';
import { brakeReservoir, lockingPerch, switchHousing, tamuraPaddle, turningKey } from './tamuraBars.ts';
import { cableGeometry } from '../world/kits/cables.ts';

// The loan quad's handlebars and everything on them (#2337), in the bars' own frame, each control off close photos of two real ones (the links are on
// the issue): black bars out of a moulded cover with a hump at each end and the key standing in its back, ribbed rubber grips flared at both ends, the
// left switch housing with its light slider, green starter and red stop, and on the right the throttle's box under a flat lid with three screws, the
// paddle under it and the front brake's reservoir inboard. The switch housing, the perches, the reservoir, the paddle and the key are the castings the
// Bruin has too, as the real ones' are (tamuraBars.ts). The gear lever in its tall gaiter by your left knee is made here as well. The real one has a
// choke, a drive switch with a lock button, and an override: ours is fuel injected and always in four-wheel drive, so it has none of the first three.

export const URSA_BAR: HalfBar = [[0.433, 0.0725, -0.070], [0.318, 0.0675, -0.042], [0.202, 0.0630, -0.0115], [0.120, 0.0340, -0.0075], [0.050, 0.0080, -0.0060]];
/** Where the model stands the bars, in the quad's own frame. */
const BARS_AT: Vec3 = [0, 0.96, 0.46];
const TUBE = 0.0112;
/** Where along the bar each thing's middle is: the switches hard against the grip, the perches and the reservoir inboard of them. */
export const URSA_AT = { switches: 0.2850, perch: 0.2425, throttle: 0.2850, reservoir: 0.2260 } as const;
/** The middle of the throttle's box, which the bench finds its cable's stop by. */
const THROTTLE: Vec3 = [-0.2870, 0.0870, -0.0330];
/** How far the switches' faces are laid back from facing you, so you look straight at them from the seat. */
const LEAN = 0.72;

/** All that is printed or cast in letters on the controls, one sheet: the first eight are the switch housing's. */
export const URSA_LETTERING = [
  { kind: 'sign', opts: { text: 'beam' } }, { kind: 'sign', opts: { text: 'dip' } }, { kind: 'label', opts: { text: 'OFF', ink: '#e9e9e6' } },
  { kind: 'sign', opts: { text: 'start' } }, { kind: 'sign', opts: { text: 'off' } }, { kind: 'sign', opts: { text: 'run' } },
  { kind: 'label', opts: { text: 'OVERRIDE', ink: '#e9e9e6' } },
  { kind: 'label', opts: { text: MAKERS.tamura?.name.toUpperCase() ?? '', ink: '#55585b' } },
  { kind: 'sign', opts: { text: 'glass', ink: '#7a5216' } },
  { kind: 'label', opts: { text: 'USE ONLY DOT 4 BRAKE FLUID|FROM A SEALED CONTAINER.|WARNING|CLEAN FILLER CAP|BEFORE REMOVING.', ink: '#54575a' } },
  { kind: 'label', opts: { text: 'H|L', ink: '#c9cac6' } },
  { kind: 'label', opts: { text: 'DRIVE SELECT LEVER|STOP BEFORE SHIFTING.|H FORWARD, L BACK.', ink: '#1a1a1a', ground: '#e9ebea' } },
  { kind: 'label', opts: { text: 'OFF', ink: '#9da0a3' } }, { kind: 'label', opts: { text: 'ON', ink: '#9da0a3' } },
] as const;
type Sheet = ReturnType<typeof decalSheet>;

/** A grip: a wide flange against the switches, long raised ribs all along it in fours, and a flat flanged end with a hole in it. */
export function ursaGrip(): THREE.BufferGeometry {
  const [r, long] = [0.0168, 0.117];
  const parts: THREE.BufferGeometry[] = [turned([0, 0, 0], [0, 1, 0], [[TUBE - 0.002, -0.0085], [0.0240, -0.0085], [0.0245, -0.0045], [0.0215, 0.002], [0.0185, 0.012], [r, 0.020], [r, long - 0.010], [0.0205, long - 0.006], [0.0225, long - 0.003], [0.0215, long], [0.004, long], [0.0035, long - 0.004], [0.0001, long - 0.004]], 12)];
  for (let i = 0; i < 8; i++) parts.push(stave(r, 0.0016, 0.024, long - 0.014, (i / 8) * Math.PI * 2 + 0.1, 0.42));
  return merged(parts);
}

/** The moulded cover over the clamp: a long flat-topped pad raised at each end over the bar, running down towards you, and a scoop between them that the key stands in the back of. */
export function ursaBarCover(): THREE.BufferGeometry {
  // Each row runs from your left to your right at one place from its front edge over the top to its lower back edge.
  const PAD = { at: [0.0590, 0.0300, -0.0200], up: Math.cos(0.2), down: Math.sin(0.2) } as const; // how high the pads' tops are at their middles, and their fall towards you
  const row = (mid: [number, number], hump: [number, number], end: [number, number], tuck = 1): Vec3[] => {
    const half: Vec3[] = [[0.0860, 0.0205 + (end[0] - 0.0205) * tuck, -0.0068 + (end[1] + 0.0068) * tuck], [0.0830, end[0], end[1]], [0.0720, hump[0], hump[1]], [0.0480, hump[0], hump[1]], [0.0310, mid[0] + (hump[0] - mid[0]) * 0.2, mid[1]], [0.0170, mid[0], mid[1]]];
    return [...half, [0, mid[0], mid[1]], ...half.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])];
  };
  const body = netSkin(fairNet([
    row([-0.0080, 0.0320], [-0.0070, 0.0320], [-0.0030, 0.0180], 0.65),
    row([0.0185, 0.0290], [0.0240, 0.0240], [0.0300, 0.0130], 0.65),
    row([0.0215, 0.0040], [0.0290, 0.0000], [0.0290, -0.0040], 0.65),
    row([0.0160, -0.0320], [0.0240, -0.0340], [0.0240, -0.0280], 0.65),
    row([0.0070, -0.0620], [0.0140, -0.0660], [0.0130, -0.0460], 0.65),
    row([0.0045, -0.0790], [0.0045, -0.0770], [0.0040, -0.0500], 0.65),
  ], { along: 2, across: 2 }), { crease: 0.6 });
  const pad = (s: number) => plate(roundedOutline(0.0350, 0.0860, 0.0165, 4), -0.0140, 0.0180, 0.0035)
    .applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, PAD.down, PAD.up), new THREE.Vector3(0, PAD.up, -PAD.down)).setPosition(s * PAD.at[0], PAD.at[1], PAD.at[2]));
  return merged([body, pad(1), pad(-1)]);
}

/** The key's switch: standing out of the back of the bars' cover beside its right pad, as the real one's does, so it turns with the bars. Its frame looks along +z, up out of the cover towards you. */
export const URSA_KEY = { at: [-0.0185, 0.0110, -0.0520], out: [0, 0.82, -0.57] } as const;

/** The key in its round barrel, and what turns it: OFF and ON a quarter of a turn apart, the words cast ahead of it. */
function addKey(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): (on: boolean) => void {
  const [off, on] = sheet.places.slice(12);
  const group = new THREE.Group();
  group.name = 'keySwitch';
  const out = v3(URSA_KEY.out).normalize();
  const right = new THREE.Vector3(-1, 0, 0);
  group.applyMatrix4(new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(out, right), out).setPosition(...URSA_KEY.at));
  bars.add(group);
  put(turned([0, 0, 0], [0, 0, 1], [[0.0178, -0.016], [0.0172, 0.0060], [0.0155, 0.0080], [0.0122, 0.0084], [0.0112, 0.0068], [0.0001, 0.0068]], 18), MAT.plastic, group);
  // The words lie on the barrel's own rim of the cover, on a flat cast in it ahead of the key: OFF to your left.
  put(plate(roundedOutline(0.0450, 0.0110, 0.0030, 2, [0, 0.0250]), -0.0100, 0.0132, 0.0010), MAT.plastic, group, 'keyWords');
  put(mergeGeometries([printed(off, 0.0360, -0.0125, 0.0250, 0.0035, 0, 0.55), printed(on, 0.0360, 0.0125, 0.0250, 0.0035, 0, 0.55)]), sheet.material, group);
  return turningKey(group, MAT, 0.0068);
}

function addRight(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): void {
  const [maker, glass, fluid] = sheet.places.slice(7);
  const F = onBar(URSA_BAR, -URSA_AT.throttle, LEAN);
  // The box under the lid, facing you: its lower half a step proud, and the rounded rib the cable's drum turns behind.
  const upper: [number, number][] = [[-0.0250, -0.0040], [0.0235, -0.0040], [0.0235, 0.0200], [-0.0215, 0.0200], [-0.0250, 0.0150]];
  const lower: [number, number][] = [[-0.0265, 0.0010], [0.0250, 0.0010], [0.0250, -0.0200], [0.0200, -0.0270], [-0.0180, -0.0290], [-0.0240, -0.0240]];
  put(merged([
    plate(upper, -0.0180, 0.0350, 0.0024), plate(lower, -0.0160, 0.0372, 0.0026), rod([-0.0040, 0.0165, 0.0135], [-0.0040, -0.0130, 0.0165], 0.0078, 10),
    rib(0.0016, 0.0170, 0.0020, 0.0130, -0.0110, 0.0215), rib(0.0016, 0.0170, 0.0020, 0.0170, -0.0110, 0.0215), // two ribs cast in the blank where a real one's drive switch is
  ]).applyMatrix4(F), MAT.plastic, bars, 'throttleBox');
  // Its lid: flat, its corners cut back, one screw inboard and two by the grip, the maker's name cast in it.
  const T = onBar(URSA_BAR, -URSA_AT.throttle - 0.0015, 1.22).multiply(new THREE.Matrix4().makeTranslation(0, 0.0080, 0));
  const lid: [number, number][] = [[-0.0310, 0.0030], [-0.0290, -0.0165], [-0.0230, -0.0215], [0.0210, -0.0255], [0.0275, -0.0215], [0.0310, -0.0140], [0.0270, 0.0165], [0.0200, 0.0225], [-0.0150, 0.0235], [-0.0215, 0.0205]];
  put(merged([plate(lid.map(([u, v]): [number, number] => [u * 0.90, v * 0.90]), 0.0060, 0.0240, 0.0020), plate(lid, 0.0295, 0.0058, 0.0020)]).applyMatrix4(T).translate(-THROTTLE[0], -THROTTLE[1], -THROTTLE[2]), MAT.plastic, bars, 'thumbHousing').position.set(...THROTTLE);
  tamuraPaddle(bars, MAT, F);
  const front = brakeReservoir(bars, MAT, URSA_BAR, URSA_AT.reservoir, [glass, fluid], [[-0.0235, 0.0030, 0.0353], [0.0195, 0.0145, 0.0353], [0.0225, -0.0130, 0.0353]], T);
  put(mergeGeometries([printed(maker, 0.0440, 0.0010, 0.0010, 0.0357).applyMatrix4(T), ...front.letters]), sheet.material, bars, 'controlLettering');
  // The throttle's cable out of the lid's inner end through its fat boot, and the brake's hose, down together under the cover.
  const [from, to] = [new THREE.Vector3(-0.0260, 0.0020, 0.0180), new THREE.Vector3(-0.0720, -0.0120, 0.0160)].map((q) => q.applyMatrix4(T));
  put(boot(from, to, 0.0100, 0.0056, 1), MAT.rubber, bars);
  put(cableGeometry([[to.x, to.y, to.z], [-0.166, 0.072, -0.026], [-0.118, 0.048, -0.024], [-0.078, 0.024, -0.022], [-0.040, 0.004, -0.010], [-0.012, -0.008, -0.004]], 0.0036, { sag: 0.003, steps: 5, radial: 5 }), MAT.rubber, bars, 'throttleCable');
  front.hose([[-0.158, 0.064, 0.010], [-0.118, 0.045, 0.008], [-0.078, 0.022, 0.008], [-0.040, 0.004, 0.005], [-0.012, -0.008, 0.002]]);
}

/** The handlebars with everything the game works on them, and what is worked from the seat but stands on the body: the dash in its cowl and the gear lever. */
export function buildUrsaBars(MAT: MatSet): { bars: THREE.Group; onBody: THREE.Group[] } {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(wholeBar(URSA_BAR, TUBE, 0.036), MAT.frame, bars);
  put(ursaBarCover(), MAT.plastic, bars, 'columnShroud'); // over the clamp and the top of the column
  put(rod([0, -0.030, 0.000], [0, 0.012, -0.004], 0.0200, 10), MAT.steel, bars);
  // The bands that hold the cables to the bar.
  put(merged([1, -1].map((s) => clampRing(0, 0.0060, TUBE + 0.0042, 9).applyMatrix4(onBar(URSA_BAR, s * 0.176, 1)))), MAT.rubber, bars);
  standGrips(bars, URSA_BAR, ursaGrip(), MAT.rubber);
  const sheet = decalSheet(URSA_LETTERING, 0.5);
  switchHousing(bars, MAT, sheet, URSA_BAR, { x: URSA_AT.switches, lean: LEAN, stopAt: 0.0050 });
  lockingPerch(bars, MAT, URSA_BAR, URSA_AT.perch, [[0.158, 0.066, 0.012], [0.118, 0.045, 0.008], [0.078, 0.022, 0.008], [0.040, 0.004, 0.005], [0.012, -0.008, 0.002]]);
  addRight(bars, MAT, sheet);
  const turnKey = addKey(bars, MAT, sheet);
  const dash = buildDash('ursa');
  // The dash is the body's, in its cowl (ursaDeck.ts), as the real one's is: it stays where it is as the bars turn under it.
  const [x, y, z] = DASH_PLACE.ursa.pos;
  dash.group.position.set(x, y + BARS_AT[1], z + BARS_AT[2]);
  dash.group.rotation.x = DASH_PLACE.ursa.tilt;
  dash.group.userData.keep = true;
  bars.userData.dash = dash;
  bars.userData.podMount = dash.mount;
  bars.userData.chokeGroup = null; // fuel injected: there is no choke to fit
  handsOn(bars);
  const { update } = dash;
  dash.update = (s) => { update(s); turnKey(!!s.keyOn); };
  return { bars, onBody: [dash.group, buildUrsaRange(MAT, sheet)] };
}

/** Where the gear lever's gaiter stands, in the front moulding beside the tank by your left knee, and which way the paint it comes out of faces there. */
export const URSA_RANGE = { at: [0.2800, 0.7880, 0.2900], out: [-0.28, 1, -0.80], lean: 0.3 } as const;

/** The gear lever: a tall square gaiter in six steps out of a collar on the sloping paint, and a cube of a knob on a waisted neck. Ours has the two ranges only, as the reverse is a button. */
export function buildUrsaRange(MAT: MatSet, sheet: Sheet): THREE.Group {
  const [letters, label] = sheet.places.slice(10);
  const g = new THREE.Group();
  g.name = 'rangeLeverMount';
  g.position.set(...URSA_RANGE.at);
  // A frame lying on the paint `up` its normal, reading from the seat.
  const lying = (out: readonly number[], at: Vec3): THREE.Matrix4 => {
    const n = v3(out).normalize();
    const right = new THREE.Vector3(-1, 0, 0).projectOnPlane(n).normalize();
    return new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(n, right), n).setPosition(...at);
  };
  put(plate(roundedOutline(0.1080, 0.1420, 0.0260, 3), -0.0200, 0.0260, 0.0040).applyMatrix4(lying(URSA_RANGE.out, [0, 0, 0])), MAT.plastic, g, 'rangeGate');
  const step = (w: number, l: number, y: number, h: number) => plate(roundedOutline(w, l, Math.min(w, l) * 0.26, 2), y, h, 0.0040).rotateX(-Math.PI / 2);
  put(merged([step(0.0880, 0.1020, -0.0420, 0.0320), step(0.0790, 0.0920, -0.0110, 0.0170), step(0.0690, 0.0800, 0.0050, 0.0160)]), MAT.rubber, g);
  put(printed(label, 0.0720, 0, 0, 0.0026).applyMatrix4(lying([-0.10, 1, -0.41], [0.0300, 0.0550, 0.0950])), sheet.material, g, 'rangeLabels'); // on the mudguard ahead of it
  const lever = new THREE.Group();
  lever.name = 'rangeLever';
  lever.userData.keep = true;
  g.add(lever);
  put(merged([step(0.0590, 0.0680, 0.0190, 0.0160), step(0.0480, 0.0550, 0.0330, 0.0150), step(0.0360, 0.0420, 0.0460, 0.0130), turned([0, 0.0560, 0], [0, 1, 0], [[0.0120, 0], [0.0095, 0.0060], [0.0090, 0.0140], [0.0115, 0.0260], [0.0125, 0.0300], [0.0001, 0.0300]], 10)]), MAT.rubber, lever);
  const knob = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.42)).setPosition(0, 0.1010, 0);
  put(merged([plate(roundedOutline(0.0460, 0.0440, 0.0130, 3), -0.0190, 0.0200, 0.0070), plate(roundedOutline(0.0440, 0.0420, 0.0125, 3), -0.0010, 0.0140, 0.0050)]).applyMatrix4(knob), MAT.frame, lever, 'rangeGrip');
  put(merged([rib(0.0016, 0.0240, 0.0010, -0.0075, 0, 0.0131), rib(0.0060, 0.0016, 0.0010, -0.0052, 0.0100, 0.0131), rib(0.0060, 0.0016, 0.0010, -0.0052, -0.0100, 0.0131)]).applyMatrix4(knob), MAT.hole, lever); // the gate cut in its top
  put(printed(letters, 0.0900, 0.0070, 0, 0.0134, 0, 0.18).applyMatrix4(knob), sheet.material, lever, 'rangeLetters');
  lever.rotation.x = URSA_RANGE.lean; // forward, in H
  return g;
}

/** The 12 volt socket under its rubber cap on the right mudguard, and the small round plug beside the filler. */
export const ursaSocket = (): THREE.BufferGeometry => merged([
  turned([0, 0, 0], [0, 1, 0], [[0.0230, -0.012], [0.0230, 0.0030], [0.0205, 0.0055], [0.0175, 0.0055], [0.0165, 0.0095], [0.0140, 0.0110], [0.0001, 0.0112]], 14), box(0.0080, 0.0040, 0.0150, 0, 0.0065, -0.0210, 0.0014),
]);
