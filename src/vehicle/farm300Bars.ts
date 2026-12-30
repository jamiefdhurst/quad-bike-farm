import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, blade, boot, box, clampRing, handsOn, hexBolt, merged, movingIn, onBar, plate, printed, put, rib, rod, roundedOutline, screwCross, screwHead, standGrips, switchKey, thumbPaddle, turned, wholeBar, type HalfBar } from './barPieces.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { agedSteel, blackMat } from './dashParts.ts';
import { decalSheet } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { farm300Face, KEY_WELL, LAMP_WELL } from './farm300Pod.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { buildPlateTap } from './plateTap.ts';

// The Farm 300's handlebars and everything on them (#2366), in the bars' own frame, off the close photos of the one real machine its plastics were
// measured from (the links are on the issue): black bars, level out through the grips and then steep down into the grey cover. Against the left grip
// a tall black housing in two steps, its lettering orange: yellow lights rocker, pale grey dip rocker, the wide winged red engine stop, and at the
// foot the starter beside the choke's plate with its slider under it. Black levers with a ball, on a black perch with two cross-head screws facing
// you. On the right the brake's low square reservoir and the throttle's round-shouldered housing under a lid held by three lugs. The grey cover's
// lamps stand in black rings and its key is a real one (farm300Pod.ts has the cover, dash.ts what is drawn on it).

/** Through the grips' two fixed points each side, straight on in to the bend, and down into the clamp inside the cover. */
export const FARM300_BAR: HalfBar = [[0.433, 0.0725, -0.070], [0.318, 0.0675, -0.042], [0.166, 0.0620, -0.0080], [0.058, -0.0100, -0.0180]];
const TUBE = 0.0112;
export const FARM300_AT = { switches: 0.2870, perch: 0.2390, throttle: 0.2840, reservoir: 0.2330, drive: 0.1890 } as const;
const FARM300_THROTTLE: Vec3 = [-0.2840, 0.0720, -0.0350];
/** The fuel tap's plate, under the tank cover's edge and over the barrel. */
export const FARM300_TAP: Vec3 = [0.1790, 0.6400, 0.1120];
const LEAN = 0.72;

const red = () => paletteMaterial('plastic', { colour: 0xc4202a });
const yellow = () => paletteMaterial('plastic', { colour: 0xe3b20c });
const pale = () => paletteMaterial('plastic', { colour: 0xb9c0c2 });
const ORANGE = '#e56a24';
const WHITE = '#e9e9e6';

/** All that is printed or cast in letters on the controls, one sheet. */
export const FARM300_LETTERING = [
  { kind: 'label', opts: { text: 'LIGHTS', ink: ORANGE, frame: true } }, { kind: 'label', opts: { text: 'OFF', ink: ORANGE } }, { kind: 'label', opts: { text: 'ON', ink: ORANGE } },
  { kind: 'label', opts: { text: 'HI', ink: ORANGE } }, { kind: 'label', opts: { text: 'LO', ink: ORANGE } }, { kind: 'label', opts: { text: 'RUN', ink: WHITE, frame: true } },
  { kind: 'label', opts: { text: 'O|F|F', ink: WHITE } }, { kind: 'label', opts: { text: 'START', ink: ORANGE } }, { kind: 'label', opts: { text: '\u25c4\u2013 CHOKE', ink: ORANGE } },
  { kind: 'label', opts: { text: 'KESTREL', ink: '#5c6063' } }, { kind: 'label', opts: { text: 'CLEAN FILLER CAP|BEFORE REMOVING.|USE ONLY DOT3 OR DOT4|BRAKE FLUID', ink: '#54585b' } }, { kind: 'sign', opts: { text: 'glass', ink: '#b98a2c' } },
  { kind: 'label', opts: { text: '4WD', ink: ORANGE } }, { kind: 'label', opts: { text: '2WD', ink: ORANGE } },
] as const;

/** A grip: a wide flange against the switches, a plain shoulder, then a grid of raised lines along it and round it, and a fat end with a ring. */
export function farm300Grip(): THREE.BufferGeometry {
  const [r, long] = [0.0162, 0.120];
  const rings = [0.0225, 0.0385, 0.0545, 0.0705, 0.0865].flatMap((y): [number, number][] => [[r, y - 0.0011], [r + 0.0014, y], [r, y + 0.0011]]);
  const parts: THREE.BufferGeometry[] = [turned([0, 0, 0], [0, 1, 0], [[TUBE - 0.002, -0.0070], [0.0245, -0.0070], [0.0250, -0.0035], [0.0205, 0.0010], [0.0180, 0.0040], [0.0176, 0.0125], [r, 0.0140], ...rings, [r, long - 0.0170], [0.0205, long - 0.0160], [0.0205, long - 0.0110], [0.0185, long - 0.0100], [0.0180, long - 0.0020], [0.0120, long + 0.0010], [0.0001, long + 0.0012]], 10)];
  for (let i = 0; i < 6; i++) parts.push(rib(0.0011, long - 0.0310, 0.0026, 0, 0.0585, r + 0.0001).rotateY((i / 6) * Math.PI * 2 + 0.26));
  return merged(parts);
}

/** One of the two black levers, from its pivot out to the ball: `s` +1 for the left. It runs out nearly level and drops a little at the end. */
export const farm300Lever = (s: number): THREE.BufferGeometry =>
  blade(([[-0.010, 0, 0], [0.018, 0.001, 0.010], [0.052, 0, 0.016], [0.096, -0.004, 0.006], [0.138, -0.010, -0.008], [0.172, -0.014, -0.014]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => 0.0094 - 0.0040 * Math.min(1, t * 1.3), 0.70, 0.0090, 7);

/** A rocker's cap, `w` by `h`, standing out of its slot by 6 mm with its top half falling back, and the nine pips on it. Its own middle at the origin, +z out. */
export function pippedCap(w: number, h: number): THREE.BufferGeometry {
  const pips = [-1, 0, 1].flatMap((i) => [0, 1, 2].map((j) => pip(i * w * 0.27, -h * 0.40 + j * h * 0.175)));
  return merged([along([[-0.0030, -h / 2], [0.0062, -h / 2], [0.0070, -h * 0.40], [0.0062, h * 0.10], [0.0036, h * 0.20], [0.0042, h / 2], [-0.0030, h / 2]], -w / 2, w / 2, 0.0008), ...pips]);
}
const pip = (x: number, y: number): THREE.BufferGeometry => turned([x, y, 0.0062], [x, y, 1], [[0.0011, 0], [0.0001, 0.0013]], 5);

type Sheet = ReturnType<typeof decalSheet>;

function addLeft(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): void {
  const [lights, off, on, hi, lo, run, offDown, startWord, chokeWord] = sheet.places;
  const F = onBar(FARM300_BAR, FARM300_AT.switches, LEAN);
  const pod = new THREE.Group();
  pod.name = 'controlPod';
  pod.userData.keep = true;
  pod.applyMatrix4(F);
  bars.add(pod);
  // Its outlines from the end, [out, up]: the taller half against the grip, the half beside it stepped back, both chamfered over the top, the foot they
  // share, and the choke's plate standing out under that.
  const top = (out: number): [number, number][] => [[-0.0200, -0.0120], [-0.0200, 0.0200], [-0.0120, 0.0330], [0.0020, 0.0365], [out - 0.0070, 0.0355], [out, 0.0275], [out, -0.0120]];
  put(merged([
    along(top(0.0225), -0.0235, 0.0030, 0.0016), along(top(0.0185), 0.0020, 0.0235, 0.0016),
    along([[-0.0190, -0.0110], [0.0225, -0.0090], [0.0225, -0.0335], [-0.0130, -0.0345], [-0.0190, -0.0280]], -0.0235, 0.0235, 0.0016),
    box(0.0150, 0.0100, 0.0150, 0.0300, -0.0300, 0.0020, 0.0030),
  ]), MAT.plastic, pod, 'podBody');
  put(box(0.0320, 0.0120, 0.0240, 0.0130, -0.0395, 0.0120, 0.0020), MAT.plastic, pod, 'chokePlate');
  put(merged([rib(0.0172, 0.0200, 0.0010, 0.0135, 0.0190, 0.0181), rib(0.0168, 0.0250, 0.0010, -0.0095, 0.0055, 0.0221), rib(0.0308, 0.0200, 0.0010, -0.0010, -0.0215, 0.0221)]).applyMatrix4(F), MAT.hole, bars); // the slots they stand in
  const rocker = (name: string, x: number, y: number, z: number, cap: THREE.BufferGeometry, mat: THREE.Material): void => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    pod.add(g);
    put(cap, mat, g, `${name}Cap`);
  };
  rocker('lightsRocker', 0.0135, 0.0190, 0.0185, pippedCap(0.0156, 0.0186), yellow());
  rocker('beamRocker', -0.0095, 0.0055, 0.0225, pippedCap(0.0152, 0.0236), pale());
  // The engine stop: two wings and a ridge between them with a white line down it, turning a little to each side.
  const stop = new THREE.Group();
  stop.name = 'stopRocker';
  stop.position.set(-0.0010, -0.0215, 0.0205);
  pod.add(stop);
  put(plate([[-0.0146, 0], [0.0146, 0], [0.0146, 0.0062], [0.0085, 0.0050], [0.0028, 0.0078], [0.0010, 0.0112], [-0.0010, 0.0112], [-0.0028, 0.0078], [-0.0085, 0.0050], [-0.0146, 0.0062]], -0.0092, 0.0184, 0.0007).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)), red(), stop);
  put(rib(0.0009, 0.0170, 0.0008, 0, 0, 0.0113), pale(), stop);
  // The starter, at the foot under the engine stop, pressed in along the frame's z.
  const starter = new THREE.Group();
  starter.name = 'startButton';
  starter.position.set(-0.0125, -0.0395, 0.0185);
  pod.add(starter);
  put(box(0.0170, 0.0112, 0.0130, 0, 0, 0, 0.0016), MAT.engineDark, starter);
  put(printed(startWord, 0.0210, 0, 0, 0.0068), sheet.material, starter);
  const slope = new THREE.Matrix4().makeRotationX(-Math.atan2(0.0070, 0.0080));
  const sloped = (p: typeof lights, wide: number, x: number, out: number) => printed(p, wide, 0, 0, 0).applyMatrix4(slope).translate(x, 0.0320, out - 0.0030);
  put(mergeGeometries([
    sloped(lights, 0.0190, -0.0100, 0.0225), sloped(off, 0.0270, 0.0135, 0.0185), printed(on, 0.0290, 0.0140, 0.0056, 0.0187), printed(hi, 0.0290, -0.0095, 0.0205, 0.0227), printed(lo, 0.0290, -0.0095, -0.0095, 0.0227),
    printed(run, 0.0120, 0.0110, -0.0056, 0.0227 - 0.0038), ...[-1, 1].map((s) => printed(offDown, 0.0190, s * 0.0195, -0.0215, 0.0227)), printed(chokeWord, 0.0290, 0.0130, -0.0385, 0.0242),
  ]), sheet.material, pod, 'podLabels');
  // The choke's slider, along the underside of its plate and past the starter's foot, and its cable's ferrule leaving inboard.
  put(rib(0.0310, 0.0010, 0.0100, 0.0130, -0.0457, 0.0130), MAT.hole, pod, 'chokeSlot');
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.position.set(0.0240, -0.0490, 0.0170);
  choke.userData.baseX = choke.position.x;
  pod.add(choke);
  put(merged([box(0.0165, 0.0070, 0.0190, 0, 0, 0, 0.0016), box(0.0060, 0.0040, 0.0120, 0, 0.0045, -0.0060, 0.0008), ...[-0.0050, 0, 0.0050].map((x) => rib(0.0012, 0.0058, 0.0014, x, 0, 0.0096))]), MAT.plastic, choke, 'chokeLeverKnob');
  put(turned([0.0370, -0.0300, 0.0020], [0.0700, -0.0300, 0.0020], [[0.0050, 0], [0.0050, 0.0090], [0.0036, 0.0095], [0.0036, 0.0200], [0.0001, 0.0200]], 8), agedSteel, pod, 'chokeFerrule');

  // The perch: a clamp round the bar, its cap facing you with a screw above the bar and one below, an arm ahead to the pivot, and the cable's boot.
  const P = onBar(FARM300_BAR, FARM300_AT.perch, LEAN);
  const at = (x: number, y: number, z: number): Vec3 => { const q = new THREE.Vector3(x, y, z).applyMatrix4(P); return [q.x, q.y, q.z]; };
  const pivot = at(-0.0060, 0.0235, -0.0270);
  put(merged([
    clampRing(0, 0.0160, 0.0162), plate(roundedOutline(0.0150, 0.0420, 0.0060, 2), 0.0080, 0.0085, 0.0018), box(0.0150, 0.0400, 0.0090, 0, 0, 0.0030, 0.0020),
    box(0.0290, 0.0130, 0.0300, -0.0010, 0.0230, -0.0250, 0.0030), box(0.0170, 0.0200, 0.0160, 0, 0.0140, -0.0120, 0.0030),
  ]).applyMatrix4(P), MAT.plastic, bars);
  const screws: Vec3[] = [[0, 0.0148, 0.0170], [0, -0.0148, 0.0170]];
  put(merged([...screws.map((s) => screwHead(...s, 0.0040)), hexBolt([-0.0060, 0.0280, -0.0270], [-0.0060, 0.0330, -0.0270], 0.0056)]).applyMatrix4(P), MAT.steel, bars);
  put(merged(screws.flatMap((s) => screwCross(...s, 0.0040))).applyMatrix4(P), MAT.hole, bars);
  const leaves = at(0.0540, 0.0200, -0.0240);
  put(boot(at(0.0120, 0.0230, -0.0250), leaves, 0.0088, 0.0050, 3, 8), MAT.rubber, bars);
  const lock = movingIn(bars, 'parkBrakeLever', new THREE.Matrix4().makeTranslation(...pivot));
  put(farm300Lever(1), MAT.frame, lock);
  // The parking lock: a red button on the perch, and the red pawl it drops over the lever while that is held.
  put(rod(at(0.0090, 0.0270, -0.0270), at(0.0090, 0.0345, -0.0270), 0.0050, 10), red(), bars);
  const slot = new THREE.Matrix4().makeTranslation(pivot[0] + 0.0060, pivot[1] + 0.0092, pivot[2] - 0.0120);
  put(rib(0.0120, 0.0016, 0.0060, 0, 0, 0).applyMatrix4(slot), MAT.hole, bars, 'parkBrakeSlot');
  const pawl = new THREE.Group();
  pawl.name = 'parkBrakeCatch';
  pawl.visible = false;
  pawl.applyMatrix4(slot);
  bars.add(pawl);
  put(box(0.0090, 0.0060, 0.0170, 0, 0.0024, 0.0040, 0.0012), red(), pawl);
  put(cableGeometry([at(0.0500, 0.0203, -0.0242), [0.140, 0.0750, 0.0160], [0.082, 0.0560, -0.0020], [0.040, 0.0140, -0.0200], [0.034, -0.0140, -0.0180]], 0.0040, { sag: 0.004, steps: 3, radial: 5 }), MAT.rubber, bars, 'brakeCable');
  const ferrule = new THREE.Vector3(0.0560, -0.0300, 0.0020).applyMatrix4(F);
  put(cableGeometry([[ferrule.x, ferrule.y, ferrule.z], [0.170, 0.0440, -0.0360], [0.090, 0.0440, -0.0100], [0.030, 0.0100, -0.0220], [0.022, -0.0140, -0.0180]], 0.0030, { sag: 0.003, steps: 3, radial: 5 }), MAT.rubber, bars);
}

function addRight(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet): void {
  const [maker, fluid, glass, fourWord, twoWord] = sheet.places.slice(9);
  // The throttle's housing, standing on the bar: a round-shouldered body, a flat lid over it held down by three lugs, and the foot under the bar.
  const T = onBar(FARM300_BAR, -FARM300_AT.throttle, 1.22);
  const back = new THREE.Matrix4().makeTranslation(-FARM300_THROTTLE[0], -FARM300_THROTTLE[1], -FARM300_THROTTLE[2]);
  const oval = (w: number, h: number): [number, number][] => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * w, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 * h]; });
  const lugs: Vec3[] = [[-0.0235, 0.0060, 0.0300], [0.0205, 0.0160, 0.0300], [0.0190, -0.0165, 0.0300]];
  put(merged([
    plate(oval(0.0235, 0.0205), -0.0170, 0.0380, 0.0024), plate(oval(0.0250, 0.0218), 0.0215, 0.0075, 0.0022), plate(oval(0.0205, 0.0172), 0.0280, 0.0030, 0.0010),
    ...lugs.map(([x, y]) => rod([x, y, 0.0060], [x, y, 0.0290], 0.0050, 8)), box(0.0240, 0.0200, 0.0100, 0.0030, -0.0040, -0.0190, 0.0026),
  ]).applyMatrix4(T).applyMatrix4(back), MAT.plastic, bars, 'thumbHousing').position.set(...FARM300_THROTTLE);
  put(merged([...lugs.map((l) => screwHead(...l, 0.0038)), hexBolt([0.0060, -0.0060, -0.0220], [0.0060, -0.0060, -0.0300], 0.0050)]).applyMatrix4(T), MAT.chrome, bars);
  put(merged(lugs.flatMap((l) => screwCross(...l, 0.0038))).applyMatrix4(T), MAT.hole, bars);
  // The paddle: a little black lever with a bean of an end, down off a bright pin under the housing.
  const hang = new THREE.Vector3(0.0060, -0.0060, -0.0270).applyMatrix4(T);
  const lever = movingIn(bars, 'thumbThrottle', new THREE.Matrix4().makeRotationY(Math.PI).setPosition(hang));
  put(merged([rod([0, 0.0010, 0], [0, -0.0080, 0], 0.0064, 8), rod([0, -0.0050, 0], [0.0030, -0.0120, 0.0140], 0.0046, 7)]), MAT.frame, lever);
  const bean: [number, number][] = [[-0.0080, 0.0050], [0.0010, 0.0092], [0.0140, 0.0086], [0.0250, 0.0084], [0.0320, 0.0040], [0.0325, -0.0040], [0.0260, -0.0092], [0.0140, -0.0082], [0.0010, -0.0070], [-0.0080, -0.0040]];
  put(thumbPaddle(bean, 0.004, 10, 0.0064).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.62).setPosition(0.0020, -0.0130, 0.0180)), MAT.plastic, lever, 'thumbPad');
  const [from, to] = [new THREE.Vector3(-0.0200, 0.0040, 0.0100), new THREE.Vector3(-0.0720, 0.0080, 0.0060)].map((q) => q.applyMatrix4(T));
  put(boot(from, to, 0.0090, 0.0048, 2, 8), MAT.rubber, bars);
  put(cableGeometry([to.clone().lerp(from, 0.08).toArray(), [-0.150, 0.0800, -0.0060], [-0.086, 0.0580, -0.0060], [-0.040, 0.0140, -0.0200], [-0.034, -0.0140, -0.0180]], 0.0036, { sag: 0.003, steps: 3, radial: 5 }), MAT.rubber, bars, 'throttleCable');

  // The front brake: its cylinder on the bar, a low square reservoir ahead of it with a lid and a round glass in its front, and the hose off a banjo.
  const R = onBar(FARM300_BAR, -FARM300_AT.reservoir, 1.30);
  const at = (x: number, y: number, z: number): Vec3 => { const q = new THREE.Vector3(x, y, z).applyMatrix4(R); return [q.x, q.y, q.z]; };
  const lid: [number, number] = [-0.0060, 0.0390];
  put(merged([
    clampRing(0, 0.0170, 0.0164), box(0.0170, 0.0180, 0.0170, 0, 0.0170, 0.0020, 0.0030), box(0.0560, 0.0170, 0.0170, -0.0060, 0.0330, 0.0010, 0.0040),
    box(0.0600, 0.0380, 0.0220, lid[0], lid[1], 0.0290, 0.0030), box(0.0650, 0.0430, 0.0050, lid[0], lid[1], 0.0420, 0.0018), box(0.0580, 0.0360, 0.0030, lid[0], lid[1], 0.0453, 0.0012),
    rod([lid[0], 0.0350, 0.0060], [lid[0], 0.0350, 0.0200], 0.0110, 8),
    plate([[0.0100, 0.0220], [0.0360, 0.0250], [0.0400, 0.0400], [0.0300, 0.0460], [0.0100, 0.0440]], -0.0070, 0.0140, 0.0024), // out to the lever's pivot
  ]).applyMatrix4(R), MAT.plastic, bars);
  put(merged([hexBolt([0.0300, 0.0350, 0.0060], [0.0300, 0.0350, 0.0110], 0.0056), rod([-0.0330, 0.0330, 0.0010], [-0.0430, 0.0330, 0.0010], 0.0068, 8)]).applyMatrix4(R), MAT.steel, bars);
  put(mergeGeometries([
    printed(fluid, 0.0400, lid[0], lid[1], 0.0470), printed(glass, 0.0150, 0, 0, 0).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(lid[0] - 0.0100, lid[1] + 0.0193, 0.0285),
  ]).applyMatrix4(R).toNonIndexed(), sheet.material, bars, 'controlLettering');
  put(printed(maker, 0.0290, 0, 0, 0.0312).applyMatrix4(T), sheet.material, bars);
  put(farm300Lever(-1).translate(...at(0.0300, 0.0350, 0)), MAT.frame, bars);
  put(cableGeometry([at(-0.0400, 0.0332, 0.0010), [-0.146, 0.0760, 0.0200], [-0.086, 0.0540, 0.0010], [-0.034, 0.0120, -0.0190], [-0.022, -0.0140, -0.0180]], 0.0044, { sag: 0.003, steps: 3, radial: 5 }), MAT.rubber, bars);

  // Two or four wheels driven, which the real one has no switch for: a rocker of the maker's kind in a little housing of its own, inboard of the brake.
  const D = onBar(FARM300_BAR, -FARM300_AT.drive, LEAN);
  put(merged([along([[-0.0170, -0.0180], [-0.0170, 0.0160], [-0.0090, 0.0225], [0.0110, 0.0225], [0.0170, 0.0165], [0.0170, -0.0215], [-0.0110, -0.0215]], -0.0125, 0.0125, 0.0016), clampRing(-0.0150, 0.0060, 0.0150)]).applyMatrix4(D), MAT.plastic, bars, 'driveSwitchHousing');
  const turn = movingIn(bars, 'driveSwitchRocker', D, [0, -0.0010, 0.0160]);
  put(merged([along([[-0.0030, -0.0095], [0.0048, -0.0095], [0.0034, 0], [0.0048, 0.0095], [-0.0030, 0.0095]], -0.0075, 0.0075, 0.0008), ...[-0.0070, -0.0048, 0.0048, 0.0070].map((y) => rib(0.0130, 0.0009, 0.0014, 0, y, 0.0048))]), MAT.engineDark, turn, 'driveSwitchRockerCap');
  put(mergeGeometries([printed(twoWord, 0.0250, 0, 0.0136, 0.0171), printed(fourWord, 0.0250, 0, -0.0168, 0.0171)]).applyMatrix4(D), sheet.material, bars);
}

/** The middle: the clamp under the cover, the rings its lamps stand in, and the key in its well. */
function addMiddle(bars: THREE.Object3D, MAT: MatSet): THREE.Group {
  const C = farm300Face().premultiply(new THREE.Matrix4().makeTranslation(0, -0.96, -0.46)); // from the quad's own frame, which the cover is measured in
  put(box(0.1150, 0.0280, 0.0400, 0, 0, 0, 0.0060), MAT.frame, bars, 'barClamp').position.set(0, -0.0120, -0.0180);
  put(merged([
    box(0.1240, 0.0040, 0.0640, 0, -0.0060, -0.0170, 0.0010).applyMatrix4(C.clone().invert()), // the dark floor of the opening they come up out of
    ...LAMP_WELL.x.map((x) => turned([x, LAMP_WELL.y, -LAMP_WELL.deep], [x, LAMP_WELL.y, 1], [[0.0096, 0], [0.0092, 0.0058], [0.0078, 0.0066], [0.0068, 0.0058], [0.0068, 0.0048]], 11)),
    turned([KEY_WELL.x, KEY_WELL.y, -0.0140], [KEY_WELL.x, KEY_WELL.y, 1], [[0.0136, 0], [0.0136, 0.0130], [0.0124, 0.0145], [0.0118, 0.0130]], 14),
  ]).applyMatrix4(C), blackMat, bars);
  const key = movingIn(bars, 'ignitionKey', C, [KEY_WELL.x, KEY_WELL.y, -0.0040]);
  const { steel, head } = switchKey();
  put(steel, agedSteel, key);
  put(head, MAT.plastic, key);
  return key;
}

/** The bars, everything on them and the grey cover in the middle, with the tap that stands on the body where it has one (a quad on fuel injection doesn't). */
export function buildFarm300Bars(MAT: MatSet, tapped = true): { bars: THREE.Group; onBody: THREE.Group[] } {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(wholeBar(FARM300_BAR, TUBE, 0.030, 8), MAT.frame, bars);
  put(merged([1, -1].map((s) => clampRing(0, 0.0050, TUBE + 0.0036, 7).applyMatrix4(onBar(FARM300_BAR, s * 0.128, 1)))), MAT.rubber, bars); // the straps on the bend
  standGrips(bars, FARM300_BAR, farm300Grip(), MAT.rubber);
  const sheet = decalSheet(FARM300_LETTERING, 0.5);
  addLeft(bars, MAT, sheet);
  addRight(bars, MAT, sheet);
  const key = addMiddle(bars, MAT);
  const dash = buildDash('farm300');
  dash.group.position.set(...DASH_PLACE.farm300.pos);
  dash.group.userData.keep = true;
  bars.add(dash.group);
  bars.userData.dash = dash;
  bars.userData.podMount = dash.mount;
  bars.userData.chokeGroup = bars.getObjectByName('chokeLever');
  handsOn(bars);
  const turn = (on: boolean): void => { key.rotation.z = on ? -Math.PI / 4 : Math.PI / 4; };
  turn(false);
  const { update } = dash;
  dash.update = (s) => { update(s); turn(!!s.keyOn); };
  return { bars, onBody: tapped ? [buildPlateTap(MAT, FARM300_TAP, 0.040)] : [] };
}
