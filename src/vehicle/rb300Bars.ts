import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, blade, boot, box, clampRing, handsOn, hexBolt, merged, movingIn, onBar, plate, printed, put, rib, rod, screwCross, screwHead, standGrips, stave, thumbPaddle, turned, v3, wholeBar, type HalfBar } from './barPieces.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { agedSteel } from './dashParts.ts';
import { decalSheet } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { buildPlateTap } from './plateTap.ts';
import { onPanel } from './rb300Panel.ts';

// The RB300's handlebars and everything on them (#2366), in the bars' own frame, off close photos of two real ones and the parts drawings (the links
// are on the issue): black bars up in a V out of a low clamp. Against the left grip one rounded housing with the light slider under its label, a pale
// strip, the red engine stop over its name on the lip and the starter at the foot, and under that the choke's flat lever with a ribbed paddle on its
// end. Bare steel levers with a ball, on black clamps. On the right the brake's square reservoir with its glass and the throttle's housing, round
// over the bar and stepping out to a flat shelf. In the middle the maker's black panel, and over it the round speedo on its folded bracket.

/** Through the grips' two fixed points each side, straight on down to the bend, and round into the clamp. */
export const RB300_BAR: HalfBar = [[0.433, 0.1075, -0.055], [0.318, 0.0675, -0.042], [0.200, 0.0275, -0.024], [0.110, -0.0320, -0.012], [0.040, -0.0345, -0.012]];
const TUBE = 0.0112;
export const RB300_AT = { switches: 0.2860, perch: 0.2330, throttle: 0.2840, reservoir: 0.2320 } as const;
const RB300_THROTTLE: Vec3 = [-0.2840, 0.0580, -0.0480];
/** The fuel tap's plate, on the left of the tank in front of your knee. */
export const RB300_TAP: Vec3 = [0.2060, 0.7900, 0.1700];
const LEAN = 0.72;

const red = () => paletteMaterial('plastic', { colour: 0xc4202a });

/** All that is printed or cast in letters on the controls, one sheet. */
export const RB300_LETTERING = [
  { kind: 'label', opts: { text: 'LIGHTS|OFF LO HI', ink: '#e9e9e6' } }, { kind: 'sign', opts: { text: 'strip', ink: '#b9bcbb' } }, { kind: 'label', opts: { text: 'ENGINE STOP', ink: '#e9e9e6' } },
  { kind: 'label', opts: { text: 'START', ink: '#e9e9e6' } }, { kind: 'label', opts: { text: 'CHOKE', ink: '#c9cac6' } },
  { kind: 'label', opts: { text: 'USE ONLY DOT3 OR 4 BRAKE|FLUID FROM A SEALED CONTAINER.|CLEAN FILLER CAP|BEFORE REMOVING.|WARNING', ink: '#5c6063' } }, { kind: 'sign', opts: { text: 'glass', ink: '#7a4a14' } },
  { kind: 'label', opts: { text: 'OFF          ON', ink: '#8d9194' } }, { kind: 'label', opts: { text: 'IGNITION', ink: '#8d9194' } }, { kind: 'label', opts: { text: 'NEUTRAL      REVERSE', ink: '#8d9194' } },
  { kind: 'label', opts: { text: 'REVERSE', ink: '#8d9194' } },
] as const;

/** A grip: a wide flange against the switches, a band of small squares, then long blocks in three rows round it, and a fat domed end. */
export function rb300Grip(): THREE.BufferGeometry {
  const [r, long] = [0.0160, 0.122];
  const parts: THREE.BufferGeometry[] = [turned([0, 0, 0], [0, 1, 0], [[TUBE - 0.002, -0.0070], [0.0240, -0.0070], [0.0245, -0.0035], [0.0195, 0.0010], [r, 0.0040], [r, long - 0.0150], [0.0195, long - 0.0135], [0.0200, long - 0.0050], [0.0165, long - 0.0005], [0.0080, long + 0.0010], [0.0001, long + 0.0012]], 11)];
  for (let i = 0; i < 9; i++) parts.push(rib(0.0062, 0.0050, 0.0040, 0, 0.0105, r - 0.0006).rotateY((i / 9) * Math.PI * 2));
  for (const [from, to] of [[0.0215, 0.0470], [0.0500, 0.0755], [0.0785, 0.1040]]) for (let i = 0; i < 6; i++) parts.push(stave(r, 0.0020, from, to, (i / 6) * Math.PI * 2 + 0.2, 0.78));
  return merged(parts);
}

/** One of the two bare levers, from its pivot out to the ball: `s` +1 for the left. */
export const rb300Lever = (s: number): THREE.BufferGeometry =>
  blade(([[-0.010, 0, 0], [0.016, 0.003, 0.008], [0.048, 0.013, 0.014], [0.090, 0.026, 0.004], [0.130, 0.037, -0.008], [0.168, 0.048, -0.010]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => 0.0092 - 0.0042 * Math.min(1, t * 1.4), 0.66, 0.0086);

type Sheet = ReturnType<typeof decalSheet>;

function addLeft(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): void {
  const [lights, strip, stopWords, startWord, chokeWord] = sheet.places;
  const F = onBar(RB300_BAR, RB300_AT.switches, LEAN);
  const pod = new THREE.Group();
  pod.name = 'controlPod';
  pod.userData.keep = true;
  pod.applyMatrix4(F);
  bars.add(pod);
  // Its outline from the end, [out, up]: round over the bar, a slope with the label, the face, a step in under it, and the lip.
  put(merged([
    along([[-0.0200, -0.0060], [-0.0215, 0.0110], [-0.0140, 0.0220], [0.0010, 0.0265], [0.0105, 0.0245], [0.0205, 0.0125], [0.0235, 0.0040], [0.0232, -0.0095], [0.0200, -0.0100]], -0.0250, 0.0250, 0.0030),
    along([[-0.0195, -0.0050], [0.0195, -0.0050], [0.0195, -0.0195], [0.0205, -0.0205], [0.0165, -0.0290], [0.0060, -0.0325], [-0.0120, -0.0300], [-0.0195, -0.0180]], -0.0240, 0.0240, 0.0024),
  ]), MAT.plastic, pod, 'podBody');
  put(merged([rib(0.0390, 0.0118, 0.0010, 0, 0.0030, 0.0231), rib(0.0350, 0.0092, 0.0010, 0, -0.0150, 0.0193)]).applyMatrix4(F), MAT.hole, bars); // the slots of the two sliders
  // The lights: the slider turns about a line well behind the face, so its ridge runs along the slot, OFF to the left.
  const slider = new THREE.Group();
  slider.name = 'lightsRocker';
  slider.userData.sideways = true;
  slider.position.set(0, 0.0030, -0.0160);
  pod.add(slider);
  put(merged([box(0.0240, 0.0106, 0.0036, 0, 0, 0.0400, 0.0010), box(0.0070, 0.0096, 0.0090, 0, 0, 0.0445, 0.0012), ...[-0.0085, -0.0062, 0.0062, 0.0085].map((x) => rib(0.0010, 0.0092, 0.0016, x, 0, 0.0421))]), MAT.engineDark, slider, 'lightsRockerCap');
  // The engine stop: the red one below it, its tab at the outer end.
  const stop = new THREE.Group();
  stop.name = 'stopRocker';
  stop.position.set(0, -0.0150, -0.0160);
  pod.add(stop);
  put(merged([box(0.0230, 0.0086, 0.0050, 0, 0, 0.0365, 0.0010), box(0.0110, 0.0086, 0.0080, -0.0058, 0, 0.0415, 0.0016), ...[-0.0080, -0.0056, -0.0032].map((x) => rib(0.0010, 0.0074, 0.0014, x, 0, 0.0457))]), red(), stop, 'engineStop');
  // The starter, on the underside of the lip, pressed in along the frame's z.
  const starter = new THREE.Group();
  starter.name = 'startButton';
  starter.position.set(-0.0080, -0.0305, 0.0120);
  pod.add(starter);
  const tipped = new THREE.Matrix4().makeRotationX(0.62);
  put(box(0.0230, 0.0110, 0.0090, 0, 0, 0, 0.0016).applyMatrix4(tipped), MAT.engineDark, starter);
  const slope = new THREE.Matrix4().makeRotationX(-Math.atan2(0.0100, 0.0120)).setPosition(0, 0.0185, 0.0155);
  const lip = new THREE.Matrix4().makeRotationX(Math.atan2(0.0040, 0.0085)).setPosition(0, -0.0247, 0.0185);
  put(mergeGeometries([
    printed(lights, 0.0460, 0, 0, 0.0006).applyMatrix4(slope), printed(strip, 0.0300, 0, -0.0066, 0.0236), printed(stopWords, 0.0420, 0, 0, 0.0004).applyMatrix4(lip),
    printed(chokeWord, 0.0170, 0.0130, -0.0300, 0.0166),
  ]), sheet.material, pod, 'podLabels');
  put(printed(startWord, 0.0260, 0, 0, 0.0047).applyMatrix4(tipped), sheet.material, starter);
  // The choke: a plate under the housing with a slot in its edge, and the flat lever out of it to a fat ribbed paddle. It slides towards the grip.
  put(merged([box(0.0440, 0.0050, 0.0260, 0.0020, -0.0345, -0.0060, 0.0014), hexBolt([-0.0060, -0.0340, -0.0080], [-0.0060, -0.0400, -0.0080], 0.0048)]), MAT.frame, pod, 'chokePlate');
  put(rib(0.0420, 0.0022, 0.0010, 0.0020, -0.0345, 0.0072), MAT.hole, pod, 'chokeSlot');
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.position.set(0.0300, -0.0385, 0.0060);
  choke.userData.baseX = choke.position.x;
  pod.add(choke);
  put(merged([
    plate([[-0.0230, -0.0060], [-0.0060, -0.0050], [0.0100, 0.0040], [0.0100, 0.0110], [-0.0040, 0.0050], [-0.0230, 0.0020]], -0.0012, 0.0026, 0.0006).rotateX(-Math.PI / 2 + 0.5),
    box(0.0200, 0.0110, 0.0130, 0.0080, 0.0010, 0.0090, 0.0022), ...Array.from({ length: 5 }, (_, i) => rib(0.0016, 0.0110, 0.0030, 0.0004 + i * 0.0038, 0.0010, 0.0158)),
  ]), MAT.plastic, choke, 'chokeLeverKnob');

  // The perch: a clamp band with its pinch screw, an arm ahead to the pivot, the adjuster and a ribbed boot on to the cable.
  const P = onBar(RB300_BAR, RB300_AT.perch, 1.35);
  const at = (x: number, y: number, z: number): Vec3 => { const q = new THREE.Vector3(x, y, z).applyMatrix4(P); return [q.x, q.y, q.z]; };
  const pivot = at(-0.0040, 0.0330, 0.0020);
  const [adjusts, leaves] = [at(0.0220, 0.0300, 0.0020), at(0.0620, 0.0270, 0.0020)];
  put(merged([
    clampRing(0, 0.0200, 0.0166), box(0.0190, 0.0160, 0.0140, 0, 0.0160, 0.0010, 0.0030), plate([[-0.0130, 0.0180], [0.0160, 0.0190], [0.0180, 0.0370], [0.0020, 0.0430], [-0.0120, 0.0400]], -0.0060, 0.0155, 0.0024),
  ]).applyMatrix4(P), MAT.plastic, bars);
  put(merged([hexBolt([0, -0.0140, 0.0040], [0, -0.0190, 0.0040], 0.0052), hexBolt([-0.0040, 0.0330, 0.0070], [-0.0040, 0.0330, 0.0130], 0.0060)]).applyMatrix4(P), MAT.steel, bars);
  put(turned(adjusts, leaves, [[0.0001, -0.007], [0.0086, -0.007], [0.0086, -0.001], [0.0058, 0], [0.0058, 0.005], [0.0001, 0.005]], 12), agedSteel, bars);
  put(boot(v3(adjusts).lerp(v3(leaves), 0.08), leaves, 0.0086, 0.0050, 3, 8), MAT.rubber, bars);
  const lock = movingIn(bars, 'parkBrakeLever', new THREE.Matrix4().makeTranslation(...pivot));
  put(rb300Lever(1), MAT.alloy, lock);
  // The parking lock: a little black lever by the pivot, and the red pawl that stands out of its slot over the lever while it is held.
  put(plate([[-0.0050, 0], [0.0050, 0], [0.0040, 0.0190], [-0.0010, 0.0230], [-0.0050, 0.0190]], 0.0096, 0.0034, 0.0008).translate(-0.0040, 0.0300, 0).applyMatrix4(P), MAT.frame, bars);
  const slot = new THREE.Matrix4().makeTranslation(pivot[0] + 0.0030, pivot[1] + 0.0108, pivot[2] - 0.0150);
  put(rib(0.0140, 0.0016, 0.0060, 0, 0, 0).applyMatrix4(slot), MAT.hole, bars, 'parkBrakeSlot');
  const pawl = new THREE.Group();
  pawl.name = 'parkBrakeCatch';
  pawl.visible = false;
  pawl.applyMatrix4(slot);
  bars.add(pawl);
  put(merged([box(0.0080, 0.0070, 0.0040, 0, 0.0020, 0, 0.0010), box(0.0080, 0.0032, 0.0140, 0.0010, 0.0060, 0.0050, 0.0010)]), red(), pawl);
  put(cableGeometry([at(0.0570, 0.0274, 0.0020), [0.126, 0.010, 0.022], [0.080, -0.026, 0.024], [0.034, -0.062, 0.014], [0.010, -0.100, 0.002]], 0.0042, { sag: 0.004, steps: 4, radial: 5 }), MAT.rubber, bars, 'brakeCable');
}

function addRight(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): void {
  const [fluid, glass] = sheet.places.slice(5);
  // The throttle's housing: round over the bar, a step down to a flat shelf out towards you, and the lower half split from it all round.
  const T = onBar(RB300_BAR, -RB300_AT.throttle, 1.05);
  const back = new THREE.Matrix4().makeTranslation(-RB300_THROTTLE[0], -RB300_THROTTLE[1], -RB300_THROTTLE[2]);
  const arch: [number, number][] = [0, 1, 2, 3, 4, 5].map((i) => { const a = 0.35 + (i / 5) * 2.35; return [Math.sin(a) * 0.0215, Math.cos(a) * 0.0215]; });
  const upper: [number, number][] = [...arch, [0.0085, -0.0225], [0.0060, -0.0405], [-0.0030, -0.0425], [-0.0030, 0.0200]];
  const lower: [number, number][] = [[-0.0010, 0.0190], [-0.0010, -0.0415], [-0.0110, -0.0390], [-0.0170, -0.0240], [-0.0195, 0.0000], [-0.0150, 0.0160]];
  put(merged([along(upper, -0.0250, 0.0250, 0.0022), along(lower, -0.0242, 0.0242, 0.0022)]).applyMatrix4(T).applyMatrix4(back), MAT.plastic, bars, 'thumbHousing').position.set(...RB300_THROTTLE);
  // The paddle: a smooth rounded one under its outer end, on a pin, and the two screws up through the foot.
  const hang = new THREE.Vector3(0.0130, -0.0260, -0.0170).applyMatrix4(T);
  const lever = movingIn(bars, 'thumbThrottle', new THREE.Matrix4().makeRotationY(Math.PI).setPosition(hang));
  put(merged([rod([-0.0050, 0.0040, 0], [-0.0050, -0.0100, 0], 0.0062, 8), rod([-0.0050, -0.0070, 0], [0.0040, -0.0080, 0.0120], 0.0044, 7)]), MAT.frame, lever);
  const smooth: [number, number][] = [[-0.0100, 0.0040], [-0.0020, 0.0100], [0.0120, 0.0122], [0.0240, 0.0110], [0.0320, 0.0060], [0.0340, -0.0010], [0.0300, -0.0080], [0.0200, -0.0112], [0.0060, -0.0108], [-0.0060, -0.0080], [-0.0110, -0.0030]];
  put(thumbPaddle(smooth, 0.006, 8, 0.0060).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.70).setPosition(0.0030, -0.0090, 0.0170)), MAT.plastic, lever, 'thumbPad');

  // The front brake: the cylinder in its clamp with a bare hexagon bolt facing you, the square reservoir inboard with its lid and glass.
  const R = onBar(RB300_BAR, -RB300_AT.reservoir, 1.25);
  const at = (x: number, y: number, z: number): Vec3 => { const q = new THREE.Vector3(x, y, z).applyMatrix4(R); return [q.x, q.y, q.z]; };
  const lid: [number, number] = [-0.0230, 0.0380];
  put(merged([
    clampRing(0.0060, 0.0170, 0.0170), box(0.0160, 0.0120, 0.0140, 0.0060, -0.0165, 0.0050, 0.0026), box(0.0180, 0.0170, 0.0150, 0.0060, 0.0170, 0.0020, 0.0030),
    box(0.0520, 0.0370, 0.0270, lid[0], lid[1], 0.0130, 0.0030), box(0.0580, 0.0430, 0.0070, lid[0], lid[1], 0.0290, 0.0024),
    plate([[0, 0.0200], [0.0380, 0.0240], [0.0420, 0.0400], [0.0320, 0.0470], [0, 0.0500]], -0.0060, 0.0160, 0.0024), // out to the lever's pivot
  ]).applyMatrix4(R), MAT.plastic, bars);
  put(merged([hexBolt([0.0060, -0.0200, 0.0070], [0.0060, -0.0285, 0.0070], 0.0062), hexBolt([0.0330, 0.0360, 0.0080], [0.0330, 0.0360, 0.0130], 0.0060)]).applyMatrix4(R), MAT.steel, bars);
  const screws: Vec3[] = [[lid[0] - 0.0215, lid[1] - 0.0030, 0.0327], [lid[0] + 0.0215, lid[1] + 0.0030, 0.0327]];
  put(merged([...screws.map((s) => screwHead(...s, 0.0044)), turned([-0.0230, 0.0190, 0.0115], [-0.0230, 0, 0.0115], [[0.0100, 0], [0.0100, 0.0016], [0.0082, 0.0020]], 16)]).applyMatrix4(R), MAT.chrome, bars);
  put(merged(screws.flatMap((s) => screwCross(...s, 0.0044))).applyMatrix4(R), MAT.hole, bars);
  put(mergeGeometries([
    printed(fluid, 0.0370, lid[0], lid[1], 0.0330), printed(glass, 0.0172, 0, 0, 0).rotateX(Math.PI / 2).translate(-0.0230, 0.0176, 0.0115),
  ]).applyMatrix4(R), sheet.material, bars, 'controlLettering');
  put(rb300Lever(-1).translate(...at(0.0330, 0.0360, 0.0010)), MAT.alloy, bars);
  // A rubber cover over the lever's pivot, the throttle cable's long boot, and the hose off the end of the cylinder.
  const [from, to] = [new THREE.Vector3(-0.0240, -0.0330, 0.0000), new THREE.Vector3(-0.0780, -0.0360, -0.0040)].map((q) => q.applyMatrix4(T));
  put(merged([boot(from, to, 0.0092, 0.0056, 1, 8), box(0.0260, 0.0180, 0.0060, 0.0350, 0.0350, -0.0070, 0.0024).applyMatrix4(R)]), MAT.rubber, bars);
  put(cableGeometry([v3([to.x, to.y, to.z]).lerp(from, 0.08).toArray(), [-0.150, 0.004, -0.052], [-0.098, -0.036, -0.030], [-0.040, -0.064, -0.012], [-0.010, -0.100, 0]], 0.0036, { sag: 0.003, steps: 4, radial: 5 }), MAT.rubber, bars, 'throttleCable');
  put(rod(at(-0.0480, 0.0400, 0.0060), at(-0.0570, 0.0390, 0.0060), 0.0068, 8), MAT.steel, bars);
  put(cableGeometry([at(-0.0550, 0.0392, 0.0060), [-0.130, 0.012, 0.022], [-0.086, -0.026, 0.024], [-0.036, -0.062, 0.014], [-0.010, -0.100, 0.004]], 0.0044, { sag: 0.003, steps: 4, radial: 5 }), MAT.rubber, bars);
}

/** The middle: the clamp, the maker's panel with the key, the reverse knob and the lamps, and the speedo on its bracket. */
function addMiddle(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): { key: THREE.Group; knob: THREE.Group } {
  const [offOn, ignition, lamps, reverse] = sheet.places.slice(7);
  const N = onPanel();
  put(box(0.0700, 0.0340, 0.0500, 0, 0, 0, 0.0060), MAT.frame, bars, 'barClamp').position.set(0, -0.0345, -0.0120);
  put(rod([0, -0.1200, 0], [0, -0.0345, -0.0100], 0.0200, 10), MAT.steel, bars);
  // The panel: a flat face with its lower corners cut off and a boss round the key, wider in front than behind.
  const face: [number, number][] = [[-0.0650, 0.0330], [-0.0650, -0.0180], [-0.0430, -0.0410], [0.0430, -0.0410], [0.0650, -0.0180], [0.0650, 0.0330], [0.0230, 0.0350], [0.0150, 0.0420], [-0.0150, 0.0420], [-0.0230, 0.0350]];
  put(merged([
    plate(face, -0.0150, 0.0150, 0.0034), plate(face.map(([x, y]): [number, number] => [x * 0.88, y * 0.86]), -0.0360, 0.0230, 0.0020),
    turned([0, 0.0190, -0.0010], [0, 0.0190, 1], [[0.0195, 0], [0.0185, 0.0040], [0.0150, 0.0050], [0.0140, 0.0020], [0.0001, 0.0020]], 14),
    turned([0.0450, 0.0190, -0.0010], [0.0450, 0.0190, 1], [[0.0160, 0], [0.0150, 0.0040], [0.0125, 0.0046], [0.0118, 0.0020], [0.0001, 0.0020]], 12),
  ]).applyMatrix4(N), MAT.plastic, bars);
  const screws: Vec3[] = [[-0.0530, -0.0040, 0.0007], [0.0560, -0.0080, 0.0007]];
  put(merged(screws.map((s) => screwHead(...s, 0.0036))).applyMatrix4(N), MAT.chrome, bars);
  put(merged(screws.flatMap((s) => screwCross(...s, 0.0036))).applyMatrix4(N), MAT.hole, bars);
  put(mergeGeometries([
    printed(offOn, 0.0480, 0, 0.0378, 0.0004), printed(ignition, 0.0330, 0, -0.0035, 0.0004), printed(lamps, 0.0560, 0, -0.0092, 0.0004), printed(reverse, 0.0330, 0.0450, 0.0000, 0.0004),
  ]).applyMatrix4(N), sheet.material, bars);
  const key = movingIn(bars, 'ignitionKey', N, [0, 0.0190, 0.0010]);
  put(merged([rod([0, 0, 0], [0, 0, 0.0035], 0.0118, 14), box(0.0024, 0.0090, 0.0080, 0, 0, 0.0070, 0.0005), new THREE.TorusGeometry(0.0095, 0.0009, 4, 10).rotateY(1.2).translate(0.0010, -0.0120, 0.0290)]), agedSteel, key);
  put(plate([[-0.0085, 0.0080], [0.0085, 0.0080], [0.0135, 0.0170], [0.0135, 0.0290], [0.0085, 0.0350], [-0.0085, 0.0350], [-0.0135, 0.0290], [-0.0135, 0.0170]], -0.0035, 0.0070, 0.0016).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))), MAT.plastic, key);
  // The reverse knob: ribbed round, a flat grip across it.
  const knob = movingIn(bars, 'reverseKnob', N, [0.0450, 0.0190, 0.0010]);
  put(merged([rod([0, 0, 0], [0, 0, 0.0080], 0.0112, 12), box(0.0080, 0.0230, 0.0120, 0, 0, 0.0120, 0.0020), ...[-1, 1].flatMap((s) => [-0.0060, 0, 0.0060].map((y) => rib(0.0012, 0.0022, 0.0090, s * 0.0044, y, 0.0125)))]), MAT.plastic, knob);

  // The speedo's bracket: a steel strip up the back of the cup, folded over at its foot on to the clamp under two bolts, and the cup's two studs through it.
  const { pos, tilt } = DASH_PLACE.rb300;
  const D = new THREE.Matrix4().makeRotationX(tilt).setPosition(pos[0], pos[1], pos[2]);
  put(merged([box(0.0560, 0.0800, 0.0030, 0, -0.0200, 0.0375, 0.0008).applyMatrix4(D), box(0.0560, 0.0030, 0.0400, 0, -0.0165, -0.0010, 0.0008)]), MAT.frame, bars, 'speedoBracket');
  const bolt = (x: number, y: number, z0: number, z1: number, r: number) => { const [a, b] = [new THREE.Vector3(x, y, z0), new THREE.Vector3(x, y, z1)].map((q) => q.applyMatrix4(D)); return rod([a.x, a.y, a.z], [b.x, b.y, b.z], r, 6); };
  put(merged([...[-1, 1].flatMap((s) => [bolt(s * 0.0180, 0.0080, 0.0380, 0.0470, 0.0052), rod([s * 0.0170, -0.0160, 0.0100], [s * 0.0170, -0.0100, 0.0100], 0.0056, 6)]), bolt(0, -0.0060, 0.0310, 0.0500, 0.0080)]), MAT.steel, bars);
  put(merged([-1, 1].map((s) => bolt(s * 0.0180, 0.0080, 0.0310, 0.0420, 0.0084))), MAT.rubber, bars);
  const drive = new THREE.Vector3(0, -0.0060, 0.0460).applyMatrix4(D);
  put(cableGeometry([[drive.x, drive.y, drive.z], [0.004, -0.030, 0.082], [0.006, -0.075, 0.050], [0.002, -0.104, 0.004]], 0.0045, { sag: 0.002, steps: 4, radial: 5 }), MAT.rubber, bars, 'speedoCable');
  return { key, knob };
}

/** The bars, everything on them and the dash in the middle. */
export function buildRb300Bars(MAT: MatSet): { bars: THREE.Group; onBody: THREE.Group[] } {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(wholeBar(RB300_BAR, TUBE, 0.034), MAT.frame, bars);
  put(merged([1, -1].map((s) => clampRing(0, 0.0060, TUBE + 0.0040, 7).applyMatrix4(onBar(RB300_BAR, s * 0.176, 1)))), MAT.rubber, bars); // the straps on the bend
  standGrips(bars, RB300_BAR, rb300Grip(), MAT.rubber);
  const sheet = decalSheet(RB300_LETTERING, 0.5);
  addLeft(bars, MAT, sheet);
  addRight(bars, MAT, sheet);
  const { key, knob } = addMiddle(bars, MAT, sheet);
  const dash = buildDash('rb300');
  dash.group.position.set(...DASH_PLACE.rb300.pos);
  dash.group.rotation.x = DASH_PLACE.rb300.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  if (dash.lampStrip) bars.add(dash.lampStrip);
  bars.userData.dash = dash;
  bars.userData.podMount = dash.mount;
  bars.userData.chokeGroup = bars.getObjectByName('chokeLever');
  handsOn(bars);
  const turn = (on: boolean): void => { key.rotation.z = on ? -Math.PI / 4 : Math.PI / 4; };
  turn(false);
  const { update } = dash;
  dash.update = (s) => { update(s); turn(!!s.keyOn); knob.rotation.z = s.reverse ? -Math.PI / 3 : 0; };
  return { bars, onBody: [buildPlateTap(MAT, RB300_TAP, 0.034)] };
}
