import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blade, boot, box, capRibs, clampRing, handsOn, hexBolt, merged, movingIn, onBar, plate, printed, put, rib, rod, roundedOutline, screwCross, screwHead, standGrips, stave, thumbPaddle, turned, v3, wholeBar, type HalfBar } from './barPieces.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { agedSteel, blackMat } from './dashParts.ts';
import { decalSheet, MAKERS } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { fairNet, netSkin } from './detail/plastics.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';

// The Bruin's handlebars and everything on them (#2366), in the bars' own frame, each control off close photos of two real ones (the links are on the
// issue): black bars that come up out of a moulded cover, fluted rubber grips, and against the left one the switch housing with its grey light
// slider, green starter, red stop and grey override, the choke's lever under it. On the right the drive switch's tab and its red lock button,
// the throttle's box with its five-sided lid above them, the paddle under them and the front brake's reservoir inboard. Both levers are bare
// alloy with a ball on the end. The drive lever in its gaiter by your left knee, and the key on the mudguard, are not on the bars but are here
// too, as they are worked from the seat. The grips' two points each side are the game's: a rider's hands are fixed to them.

export const BRUIN_BAR: HalfBar = [[0.433, 0.0725, -0.070], [0.318, 0.0675, -0.042], [0.196, 0.0625, -0.0115], [0.105, 0.0150, -0.0080], [0.040, 0.0100, -0.0080]];
/** Where the model stands the bars, in the quad's own frame. */
const BARS_AT: Vec3 = [0, 1.0, 0.46];
const TUBE = 0.0112;
/** Where along the bar each thing's middle is: the switches hard against the grip, the perches and the reservoir inboard of them. */
export const BRUIN_AT = { switches: 0.2850, perch: 0.2425, drive: 0.2840, reservoir: 0.2260 } as const;
/** The middle of the throttle's box, which the bench finds its cable's stop by. */
const BRUIN_THROTTLE: Vec3 = [-0.2870, 0.0870, -0.0330];
/** How far the switches' faces are laid back from facing you, so you look straight at them from the seat. */
const LEAN = 0.72;

const grey = () => paletteMaterial('plastic', { colour: 0xa9aca9 });
const red = () => paletteMaterial('plastic', { colour: 0xc4202a });
const green = () => paletteMaterial('plastic', { colour: 0x0f9a5c });

/** All that is printed or cast in letters on the controls, one sheet. */
export const BRUIN_LETTERING = [
  { kind: 'sign', opts: { text: 'beam' } }, { kind: 'sign', opts: { text: 'dip' } }, { kind: 'label', opts: { text: 'OFF', ink: '#e9e9e6' } },
  { kind: 'sign', opts: { text: 'start' } }, { kind: 'sign', opts: { text: 'off' } }, { kind: 'sign', opts: { text: 'run' } },
  { kind: 'label', opts: { text: 'OVERRIDE', ink: '#e9e9e6' } }, { kind: 'sign', opts: { text: 'choke' } },
  { kind: 'label', opts: { text: '2WD', ink: '#d8d8d2' } }, { kind: 'label', opts: { text: '4WD', ink: '#d8d8d2' } }, { kind: 'label', opts: { text: 'LOCK', ink: '#d8d8d2' } },
  { kind: 'label', opts: { text: MAKERS.tamura?.name.toUpperCase() ?? '', ink: '#55585b' } },
  { kind: 'label', opts: { text: 'USE ONLY DOT 4 BRAKE FLUID|FROM A SEALED CONTAINER.|WARNING|CLEAN FILLER CAP|BEFORE REMOVING.', ink: '#54575a' } },
  { kind: 'label', opts: { text: 'H|L', ink: '#c9cac6' } },
  { kind: 'label', opts: { text: 'DRIVE SELECT LEVER|STOP BEFORE SHIFTING.|H FORWARD, L BACK.', ink: '#1a1a1a', ground: '#e9ebea' } },
  { kind: 'label', opts: { text: 'OFF          ON', ink: '#c9cac6' } }, { kind: 'label', opts: { text: '-----', ink: '#c9cac6' } },
  { kind: 'label', opts: { text: 'ON', ink: '#9da0a3' } }, { kind: 'label', opts: { text: 'RES', ink: '#9da0a3' } }, { kind: 'label', opts: { text: 'OFF', ink: '#9da0a3' } },
  { kind: 'sign', opts: { text: 'glass', ink: '#7a5216' } },
] as const;

/** A grip: a flared collar against the switches, two rows of long flutes round it and a flat flanged end with a hole in it. */
export function bruinGrip(): THREE.BufferGeometry {
  const [r, long] = [0.0165, 0.117];
  const parts: THREE.BufferGeometry[] = [turned([0, 0, 0], [0, 1, 0], [[TUBE - 0.002, -0.0085], [0.0225, -0.0085], [0.0230, -0.004], [0.0195, 0.006], [r, 0.018], [r, long - 0.012], [0.0195, long - 0.007], [0.0215, long - 0.004], [0.0205, long], [0.004, long], [0.0035, long - 0.004], [0.0001, long - 0.004]], 12)];
  // What stands between the flutes: raised staves, two rows of six, their ends rounded off by the row's gap.
  for (const [from, to] of [[0.021, 0.060], [0.066, 0.104]]) for (let i = 0; i < 6; i++) {
    parts.push(stave(r, 0.0026, from, to, (i / 6) * Math.PI * 2 + 0.17, 0.72));
  }
  return merged(parts);
}

/** The moulded cover over the clamp, a bulge at each end where the bar comes out and a shallow dish in its middle. */
export function bruinBarCover(): THREE.BufferGeometry {
  // Each row runs from your left to your right at one place from its front edge over the top to its lower back edge.
  const row = (mid: [number, number], dish: number, shoulder: [number, number], end: [number, number], close: number): Vec3[] => {
    const half: Vec3[] = [[0.128, 0.0270 + (end[0] - 0.0270) * close, -0.0088 + (end[1] + 0.0088) * close], [0.121, end[0], end[1]], [0.098, shoulder[0], shoulder[1]], [0.060, mid[0], mid[1]], [0.030, mid[0] - dish, mid[1]]];
    return [...half, [0, mid[0] - dish * 1.2, mid[1]], ...half.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])];
  };
  return netSkin(fairNet([
    row([-0.004, 0.026], 0, [-0.002, 0.024], [0.006, 0.014], 0.62),
    row([0.030, 0.026], 0, [0.035, 0.022], [0.037, 0.013], 0.62),
    row([0.040, 0.004], 0.003, [0.0455, 0.000], [0.0455, -0.006], 0.62),
    row([0.038, -0.032], 0.008, [0.0450, -0.036], [0.0440, -0.030], 0.62),
    row([0.024, -0.064], 0.003, [0.034, -0.068], [0.026, -0.046], 0.62),
    row([-0.008, -0.066], 0, [-0.012, -0.070], [-0.002, -0.034], 0.62),
  ], { along: 2, across: 2 }), { crease: 0.7 });
}

/** One of the two bare alloy levers, from its pivot out to the ball: `s` +1 for the left. */
export const bruinLever = (s: number): THREE.BufferGeometry =>
  blade(([[-0.008, 0, 0.001], [0.018, 0.001, 0.006], [0.052, 0.003, 0.012], [0.092, 0.002, 0.004], [0.132, 0, -0.012], [0.168, -0.001, -0.018]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => 0.0098 - 0.0045 * Math.min(1, t * 1.5), 0.62, 0.0088);

function addLeft(bars: THREE.Object3D, MAT: MatSet, sheet: ReturnType<typeof decalSheet>): void {
  const [beam, dip, off, start, stopSign, run, override, choke] = sheet.places;
  const F = onBar(BRUIN_BAR, BRUIN_AT.switches, LEAN);
  const pod = new THREE.Group();
  pod.name = 'controlPod';
  pod.userData.keep = true;
  pod.applyMatrix4(F);
  bars.add(pod);
  // The housing in its two halves, split round the bar, the upper standing a step proud of the lower with a curved lip between them.
  const upper: [number, number][] = [[-0.0225, -0.001], [0.0225, -0.001], [0.0225, 0.020], [0.0205, 0.027], [0.0140, 0.0315], [-0.0190, 0.0315], [-0.0225, 0.0275]];
  const lower: [number, number][] = [[-0.0215, -0.004], [0.0215, -0.004], [0.0215, -0.026], [0.0150, -0.033], [-0.0150, -0.0345], [-0.0215, -0.028]];
  put(merged([plate(upper, -0.0010, 0.0210, 0.0022), plate(upper.map(([u, v]): [number, number] => [u * 0.97, v * 0.96]), -0.0205, 0.0195, 0.0022)]), MAT.plastic, pod, 'podBody');
  const lip = Array.from({ length: 7 }, (_, i): [number, number] => [-0.0230 + (i / 6) * 0.0460, -0.0062 - 0.0014 * Math.sin((i / 6) * Math.PI)]);
  put(merged([plate(lower, -0.0190, 0.0345, 0.0022), plate([...lip, [0.0230, -0.0016], [-0.0230, -0.0016]], 0.0100, 0.0128, 0.0010)]), MAT.plastic, pod, 'podStep');
  put(screwHead(0.0150, -0.0215, 0.0155, 0.0032).applyMatrix4(F), MAT.chrome, bars);
  put(merged([
    ...screwCross(0.0150, -0.0215, 0.0155, 0.0032),
    turned([0.0105, 0.0115, 0.0195], [0.0105, 0.0115, 0.0215], [[0.0066, 0], [0.0075, 0.0018], [0.0058, 0.0019], [0.0056, 0.0008], [0.0001, 0.0008]], 12), // the starter's deep black surround
    rib(0.0125, 0.0300, 0.0010, -0.0135, 0.0135, 0.0202), rib(0.0215, 0.0125, 0.0010, 0, -0.0133, 0.0157), // the slots the two sliders run in
  ]).applyMatrix4(F), MAT.hole, bars);
  // The light slider: it turns about the bar, so its cap runs up and down the face, a smooth block above and a ribbed one below.
  const lights = new THREE.Group();
  lights.name = 'lightsRocker';
  lights.position.set(-0.0135, 0.0135, -0.004);
  pod.add(lights);
  put(merged([box(0.0110, 0.0125, 0.0050, 0, 0.0052, 0.0255, 0.0012), box(0.0110, 0.0110, 0.0080, 0, -0.0066, 0.0270, 0.0014), ...capRibs(0.0094, 0.0096, 5, 0, -0.0066, 0.0315)]), grey(), lights, 'lightsRockerCap');
  // The stop slides along the bar, off outboard and run inboard, a ridge down its middle.
  const stop = new THREE.Group();
  stop.name = 'stopRocker';
  stop.position.set(0, -0.0133, -0.014);
  pod.add(stop);
  put(merged([box(0.0155, 0.0112, 0.0060, 0, 0, 0.0315, 0.0012), box(0.0034, 0.0112, 0.0050, 0, 0, 0.0360, 0.0010), ...[-0.0056, -0.0034, 0.0034, 0.0056].map((x) => rib(0.0011, 0.0100, 0.0020, x, 0, 0.0347))]), red(), stop);
  const starter = new THREE.Group();
  starter.name = 'startButton';
  starter.position.set(0.0105, 0.0115, 0.0200);
  pod.add(starter);
  put(turned([0, 0, 0], [0, 0, 1], [[0.0052, -0.002], [0.0052, 0.0044], [0.0043, 0.0054], [0.0001, 0.0056]], 14), green(), starter);
  put(box(0.0100, 0.0082, 0.0040, -0.0140, -0.0268, 0.0165, 0.0010), grey(), pod); // the override
  put(mergeGeometries([
    printed(beam, 0.0062, -0.0030, 0.0275, 0.0203), printed(dip, 0.0062, -0.0030, 0.0200, 0.0203), printed(off, 0.0330, -0.0020, 0.0055, 0.0203), printed(start, 0.0072, 0.0105, 0.0250, 0.0203),
    printed(stopSign, 0.0050, -0.0062, -0.0042, 0.0231), printed(run, 0.0050, 0.0062, -0.0042, 0.0231),
  ]), sheet.material, pod, 'podLabels');
  put(mergeGeometries([printed(override, 0.0200, 0.0004, -0.0265, 0.0158), printed(choke, 0.0044, 0.0130, -0.0275, 0.0158)]), sheet.material, pod, 'podStepLabels');
  // The choke: a stub down out of the housing and a fat thumb tab, ribbed across.
  const lever = new THREE.Group();
  lever.name = 'chokeLever';
  lever.userData.keep = true;
  lever.position.set(0.0140, -0.0330, 0.0030);
  pod.add(lever);
  put(merged([rod([0, 0.004, 0], [0, -0.0130, 0.0040], 0.0042, 7), rod([-0.008, 0.0005, 0], [0.008, 0.0005, 0], 0.0050, 8)]), MAT.frame, lever);
  const tab: [number, number][] = [[-0.0085, -0.0100], [0.0085, -0.0100], [0.0100, -0.0150], [0.0088, -0.0245], [-0.0088, -0.0245], [-0.0100, -0.0150]];
  put(merged([plate(tab, 0.0015, 0.0085, 0.0014), ...Array.from({ length: 6 }, (_, i) => rib(0.0013, 0.0118, 0.0020, -0.0066 + i * 0.00264, -0.0172, 0.0103))]), MAT.plastic, lever, 'chokeLeverKnob');

  // The perch: a black clamp round the bar with its screw on top, an arm forward to the lever's pivot, the knurled adjuster and the cable's boot.
  const P = onBar(BRUIN_BAR, BRUIN_AT.perch, 1.35); // stood nearly upright, so its arm lies level and ahead (-y)
  const arm = (x: number, y: number, z: number): Vec3 => { const q = new THREE.Vector3(x, y, z).applyMatrix4(P); return [q.x, q.y, q.z]; };
  const pivot = arm(0.0060, 0.0350, 0.0020);
  const adjusts = arm(0.0300, 0.0330, 0.0020);
  const leaves = arm(0.0560, 0.0300, 0.0040); // (its cable starts 5 mm inside the boot's end)
  put(merged([
    clampRing(0, 0.0260, 0.0172), box(0.0230, 0.0160, 0.0150, 0, 0.0170, 0.0020, 0.0030), plate([[-0.0140, 0.0180], [0.0220, 0.0200], [0.0240, 0.0380], [0.0060, 0.0460], [-0.0080, 0.0420]], -0.0070, 0.0170, 0.0025),
    rod([-0.0050, -0.0010, 0.0100], [-0.0050, 0.0000, 0.0215], 0.0060, 8), // the lug the clamp's screw goes down
  ]).applyMatrix4(P), MAT.plastic, bars);
  put(merged([screwHead(-0.0050, 0.0000, 0.0218, 0.0046), screwHead(0.0060, 0.0350, 0.0102, 0.0056)]).applyMatrix4(P), MAT.chrome, bars);
  put(merged([...screwCross(-0.0050, 0.0000, 0.0218, 0.0046), ...screwCross(0.0060, 0.0350, 0.0102, 0.0056)]).applyMatrix4(P), MAT.hole, bars);
  put(merged([turned(adjusts, leaves, [[0.0001, -0.008], [0.0090, -0.008], [0.0090, -0.002], [0.0060, -0.001], [0.0060, 0.004], [0.0001, 0.004]], 12)]), agedSteel, bars);
  put(boot(v3(adjusts).lerp(v3(leaves), 0.12), leaves, 0.0072, 0.0050, 1), MAT.rubber, bars);
  const lock = movingIn(bars, 'parkBrakeLever', new THREE.Matrix4().makeTranslation(...pivot));
  put(bruinLever(1), MAT.alloy, lock);
  // The parking lock: a slot in the perch's top, and the pawl that stands up out of it over the lever while it is held.
  const slot = new THREE.Matrix4().makeTranslation(pivot[0] + 0.0040, pivot[1] + 0.0112, pivot[2] - 0.0145);
  put(rib(0.0150, 0.0016, 0.0060, 0, 0, 0).applyMatrix4(slot), MAT.hole, bars, 'parkBrakeSlot');
  const pawl = new THREE.Group();
  pawl.name = 'parkBrakeCatch';
  pawl.visible = false;
  pawl.applyMatrix4(slot);
  bars.add(pawl);
  put(merged([box(0.0080, 0.0070, 0.0040, 0, 0.0020, 0, 0.0010), box(0.0080, 0.0032, 0.0140, 0.0010, 0.0060, 0.0050, 0.0010)]), red(), pawl);
  put(cableGeometry([arm(0.0510, 0.0305, 0.0038), [0.152, 0.057, 0.012], [0.122, 0.031, -0.004], [0.088, 0.016, 0.000], [0.050, -0.002, 0.006], [0.030, -0.040, 0.004]], 0.0042, { sag: 0.004, steps: 5, radial: 5 }), MAT.rubber, bars, 'brakeCable');
}

function addRight(bars: THREE.Object3D, MAT: MatSet, sheet: ReturnType<typeof decalSheet>): void {
  const [two, four, lockWord, maker, fluid] = sheet.places.slice(8);
  const glass = sheet.places[20];
  const F = onBar(BRUIN_BAR, -BRUIN_AT.drive, LEAN);
  const letters: THREE.BufferGeometry[] = [];
  // The drive switch's box, square with its top corners cut back, facing you under the throttle's.
  const face: [number, number][] = [[-0.0245, -0.0215], [-0.0205, -0.0255], [0.0205, -0.0255], [0.0245, -0.0215], [0.0245, 0.0130], [0.0185, 0.0205], [-0.0185, 0.0205], [-0.0245, 0.0130]];
  put(plate(face, -0.0160, 0.0350, 0.0026).applyMatrix4(F), MAT.plastic, bars, 'driveSwitchHousing');
  // The tab hangs from a round boss at the top. Built swung out by as much as the game swings it in for 2WD, so that there it lies down the face and in 4WD it stands out from it.
  const tab = movingIn(bars, 'driveSwitchRocker', F, [-0.0065, 0.0120, 0.0230]);
  put(merged([
    rod([-0.0085, 0, 0], [0.0085, 0, 0], 0.0072, 12),
    plate([[-0.0085, 0.0010], [0.0085, 0.0010], [0.0064, -0.0290], [0.0030, -0.0315], [-0.0030, -0.0315], [-0.0064, -0.0290]], -0.0020, 0.0070, 0.0016).rotateX(-0.42),
  ]), MAT.engineDark, tab, 'driveSwitchRockerCap');
  letters.push(printed(two, 0.0300, -0.0190, -0.0004, 0.0193, Math.PI / 2, 0.5).applyMatrix4(F), printed(four, 0.0300, -0.0190, -0.0158, 0.0193, Math.PI / 2, 0.5).applyMatrix4(F));
  // The lock's red button in its black ring, down by the grip. The quad presses it down its own y, so it stands in a frame whose y is out of the face.
  put(turned([0.0130, -0.0085, 0.0180], [0.0130, -0.0085, 1], [[0.0108, 0], [0.0104, 0.0040], [0.0086, 0.0044], [0.0084, 0.0012]], 16).applyMatrix4(F), blackMat, bars, 'diffLockHousing');
  const out = F.clone().multiply(new THREE.Matrix4().makeTranslation(0.0130, -0.0085, 0.0180)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  const lock = movingIn(bars, 'diffLockButton', out, [0, 0.0020, 0]);
  lock.userData.baseY = lock.position.y;
  put(turned([0, 0, 0], [0, 1, 0], [[0.0080, -0.004], [0.0080, 0.0058], [0.0070, 0.0072], [0.0001, 0.0074]], 16), red(), lock);
  letters.push(printed(lockWord, 0.0300, 0.0130, -0.0222, 0.0193).applyMatrix4(F));

  // The throttle's box over it and ahead, under a five-sided lid with three screws and the maker's name cast in it.
  const T = onBar(BRUIN_BAR, -BRUIN_AT.drive - 0.0015, 1.22).multiply(new THREE.Matrix4().makeTranslation(0, 0.0080, 0));
  const lid: [number, number][] = [[-0.0290, -0.0120], [-0.0130, -0.0225], [0.0200, -0.0225], [0.0290, -0.0130], [0.0270, 0.0165], [0.0190, 0.0235], [-0.0180, 0.0235], [-0.0270, 0.0165]];
  put(merged([plate(lid.map(([u, v]): [number, number] => [u * 0.90, v * 0.90]), 0.0060, 0.0240, 0.0020), plate(lid, 0.0295, 0.0062, 0.0022)]).applyMatrix4(T).translate(-BRUIN_THROTTLE[0], -BRUIN_THROTTLE[1], -BRUIN_THROTTLE[2]), MAT.plastic, bars, 'thumbHousing').position.set(...BRUIN_THROTTLE);
  const screws: Vec3[] = [[-0.0215, 0.0140, 0.0357], [0.0205, 0.0150, 0.0357], [0.0205, -0.0140, 0.0357]];
  letters.push(printed(maker, 0.0500, -0.0010, 0.0010, 0.0361).applyMatrix4(T));
  // The paddle: a curved spoon hung under the box on a short arm. Its frame is turned about so that its own turn pushes it away from you and down.
  const H = F.clone().multiply(new THREE.Matrix4().makeTranslation(0.0050, -0.0260, -0.0040));
  put(merged([rod([0, 0.0060, 0], [0, -0.0050, 0], 0.0072, 9)]).applyMatrix4(H), MAT.plastic, bars);
  const hang = new THREE.Vector3(0.0050, -0.0310, -0.0040).applyMatrix4(F);
  const lever = movingIn(bars, 'thumbThrottle', new THREE.Matrix4().makeRotationY(Math.PI).setPosition(hang));
  put(rod([0, 0.0020, 0], [0.0080, -0.0080, 0.0130], 0.0042, 7), MAT.frame, lever);
  const spoon: [number, number][] = [[-0.0070, 0], [-0.0055, 0.0060], [0.0010, 0.0092], [0.0120, 0.0106], [0.0235, 0.0096], [0.0305, 0.0060], [0.0330, 0], [0.0305, -0.0060], [0.0235, -0.0096], [0.0120, -0.0106], [0.0010, -0.0092], [-0.0055, -0.0060]];
  put(thumbPaddle(spoon, 0.012).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.62).setPosition(0.0060, -0.0120, 0.0160)), MAT.plastic, lever, 'thumbPad');

  // The front brake: its lever's perch and square reservoir, inboard and ahead, the lid's two screws in opposite corners and the glass in the side you see.
  const R = onBar(BRUIN_BAR, -BRUIN_AT.reservoir, 1.30);
  const at = (x: number, y: number, z: number): Vec3 => { const q = new THREE.Vector3(x, y, z).applyMatrix4(R); return [q.x, q.y, q.z]; };
  put(merged([
    clampRing(0.0020, 0.0200, 0.0168), box(0.0180, 0.0140, 0.0140, 0.0020, 0.0160, 0, 0.0030), box(0.0160, 0.0120, 0.0090, 0.0020, -0.0170, 0, 0.0020), box(0.0500, 0.0360, 0.0240, -0.0060, 0.0390, 0.0140, 0.0030), box(0.0550, 0.0405, 0.0062, -0.0060, 0.0390, 0.0290, 0.0022),
    plate([[0.0100, 0.0180], [0.0560, 0.0260], [0.0590, 0.0400], [0.0460, 0.0480], [0.0100, 0.0480]], -0.0050, 0.0150, 0.0024), // the cylinder's arm out to the lever's pivot
  ]).applyMatrix4(R), MAT.plastic, bars);
  const caps: Vec3[] = [[-0.0270, 0.0530, 0.0321], [0.0150, 0.0250, 0.0321], [0.0500, 0.0380, 0.0101]];
  put(merged([
    ...caps.map(([x, y, z]) => screwHead(x, y, z, 0.0040).applyMatrix4(R)), ...screws.map(([x, y, z]) => screwHead(x, y, z, 0.0040).applyMatrix4(T)),
    turned([-0.0100, 0.0210, 0.0120], [-0.0100, 0, 0.0120], [[0.0082, 0], [0.0082, 0.0018], [0.0066, 0.0022]], 14).applyMatrix4(R), // the sight glass's ring
  ]), MAT.chrome, bars);
  put(merged([...caps.flatMap(([x, y, z]) => screwCross(x, y, z, 0.0040)).map((g) => g.applyMatrix4(R)), ...screws.flatMap(([x, y, z]) => screwCross(x, y, z, 0.0040)).map((g) => g.applyMatrix4(T))]), MAT.hole, bars);
  letters.push(printed(glass, 0.0138, 0, 0, 0).rotateX(Math.PI / 2).translate(-0.0100, 0.0194, 0.0120).applyMatrix4(R));
  letters.push(printed(fluid, 0.0400, -0.0060, 0.0390, 0.0325).applyMatrix4(R));
  put(bruinLever(-1).translate(...at(0.0500, 0.0380, 0.0020)), MAT.alloy, bars);
  put(mergeGeometries(letters), sheet.material, bars, 'controlLettering');

  // The throttle's cable out of the box's inner side through a fat boot, and the brake's hose from the end of its cylinder, down together under the cover.
  const [from, to] = [new THREE.Vector3(-0.0240, 0.0020, 0.0180), new THREE.Vector3(-0.0700, -0.0120, 0.0160)].map((q) => q.applyMatrix4(T));
  put(boot(from, to, 0.0100, 0.0052, 1), MAT.rubber, bars);
  put(cableGeometry([[to.x, to.y, to.z], [-0.158, 0.064, -0.026], [-0.108, 0.030, -0.026], [-0.060, 0.008, -0.020], [-0.030, -0.040, -0.004]], 0.0036, { sag: 0.003, steps: 5, radial: 5 }), MAT.rubber, bars, 'throttleCable');
  const banjo = at(-0.0320, 0.0400, 0.0060);
  put(merged([rod(banjo, at(-0.0410, 0.0380, 0.0060), 0.0066, 8), hexBolt([0.0020, -0.0170, -0.0060], [0.0020, -0.0170, 0.0060], 0.0050).applyMatrix4(R)]), MAT.steel, bars);
  put(cableGeometry([at(-0.0390, 0.0380, 0.0060), [-0.150, 0.056, 0.010], [-0.122, 0.031, -0.004], [-0.086, 0.016, 0.000], [-0.050, -0.002, 0.008], [-0.026, -0.040, 0.006]], 0.0044, { sag: 0.003, steps: 5, radial: 5 }), MAT.rubber, bars);
}

/** The handlebars with everything the game works on them, and what is worked from the seat but stands on the body: the drive lever, and the key, which turns with the dash's readings. */
export function buildBruinBars(MAT: MatSet): { bars: THREE.Group; onBody: THREE.Group[] } {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(wholeBar(BRUIN_BAR, TUBE, 0.036), MAT.frame, bars);
  put(bruinBarCover(), MAT.plastic, bars, 'columnShroud'); // over the clamp and the top of the column
  put(rod([0, -0.030, 0.000], [0, 0.030, -0.006], 0.0200, 10), MAT.steel, bars);
  // The bands that hold the cables to the bar.
  put(merged([1, -1].map((s) => clampRing(0, 0.0060, TUBE + 0.0042, 9).applyMatrix4(onBar(BRUIN_BAR, s * 0.172, 1)))), MAT.rubber, bars);
  standGrips(bars, BRUIN_BAR, bruinGrip(), MAT.rubber);
  const sheet = decalSheet(BRUIN_LETTERING, 0.5);
  addLeft(bars, MAT, sheet);
  addRight(bars, MAT, sheet);
  const dash = buildDash('bruin');
  // The dash is the body's, in its cowl (bruinDeck.ts), as the real one's is: it stays where it is as the bars turn under it.
  const [x, y, z] = DASH_PLACE.bruin.pos;
  dash.group.position.set(x, y + BARS_AT[1], z + BARS_AT[2]);
  dash.group.rotation.x = DASH_PLACE.bruin.tilt;
  dash.group.userData.keep = true;
  bars.userData.dash = dash;
  bars.userData.podMount = dash.mount;
  bars.userData.chokeGroup = bars.getObjectByName('chokeLever');
  handsOn(bars);
  const key = buildBruinKey(MAT, sheet);
  const { update } = dash;
  dash.update = (s) => { update(s); key.turn(!!s.keyOn); };
  return { bars, onBody: [dash.group, buildBruinRange(MAT, sheet), key.group, buildBruinTap(MAT, sheet)] };
}

/** Where the drive lever's gaiter stands, between the tank's side cover and the mudguard by your left knee, and how far it leans to H and back to L (poseRangeLever). */
export const BRUIN_RANGE = { at: [0.2800, 0.7820, 0.2020], lean: 0.3 } as const;

/** The drive lever: a stepped rubber gaiter on a black shelf, and a rounded square knob with the gate cut in its top. Ours has the two ranges only, as the reverse is a button. */
export function buildBruinRange(MAT: MatSet, sheet: ReturnType<typeof decalSheet>): THREE.Group {
  const [letters, label, , line] = sheet.places.slice(13);
  const g = new THREE.Group();
  g.name = 'rangeLeverMount';
  g.position.set(...BRUIN_RANGE.at);
  const oblong = (w: number, l: number, y: number, h: number, edge = 0.0024, z = 0) => plate(roundedOutline(w, l, Math.min(w, l) * 0.34, 2), y, h, edge).rotateX(-Math.PI / 2).translate(0, 0, z);
  put(merged([oblong(0.0880, 0.1480, -0.0360, 0.0320, 0.0060), oblong(0.1000, 0.1600, -0.0070, 0.0090, 0.0030)]), MAT.plastic, g, 'rangeGate');
  put(merged([oblong(0.0880, 0.1380, 0.0010, 0.0240, 0.0060), oblong(0.0770, 0.1160, 0.0230, 0.0220, 0.0060)]), MAT.rubber, g);
  const tag = put(printed(label, 0.0720, 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)), sheet.material, g, 'rangeLabels');
  tag.position.set(-0.0050, 0.0850, 0.1580); // lying on the mudguard ahead of it
  tag.rotation.x = 0.963;
  const lever = new THREE.Group();
  lever.name = 'rangeLever';
  lever.userData.keep = true;
  g.add(lever);
  put(merged([oblong(0.0650, 0.0920, 0.0380, 0.0260, 0.0064), oblong(0.0500, 0.0680, 0.0620, 0.0230, 0.0060), oblong(0.0340, 0.0430, 0.0830, 0.0200, 0.0056), rod([0, 0.0980, 0], [0, 0.1300, 0], 0.0105, 9)]), MAT.rubber, lever);
  const knob = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.42)).setPosition(0, 0.1450, 0);
  put(merged([plate(roundedOutline(0.0520, 0.0560, 0.0170, 3), -0.0170, 0.0200, 0.0066), plate(roundedOutline(0.0494, 0.0534, 0.0165, 3), 0.0000, 0.0110, 0.0052)]).applyMatrix4(knob), MAT.frame, lever, 'rangeGrip');
  put(mergeGeometries([printed(letters, 0.1040, 0.0052, 0, 0.0113), ...[[-0.0090, 0.0163], [-0.0090, -0.0085]].map(([u, v]) => printed(line, 0.0080, u, v, 0.0113, Math.PI / 2))]).applyMatrix4(knob), sheet.material, lever);
  lever.rotation.x = BRUIN_RANGE.lean; // forward, in H
  return g;
}

/** The key's switch: let into the mudguard to the right of the tank, below the bar. Its frame looks along +z, out of the paint. */
export const BRUIN_KEY = { at: [-0.2620, 0.8620, 0.3600], out: [0.02, 0.82, -0.57] } as const;

/** The key and its barrel, and what turns it: OFF and ON a quarter of a turn apart. */
export function buildBruinKey(MAT: MatSet, sheet: ReturnType<typeof decalSheet>): { group: THREE.Group; turn: (on: boolean) => void } {
  const words = sheet.places[15];
  const group = new THREE.Group();
  group.name = 'keySwitch';
  const out = v3(BRUIN_KEY.out).normalize();
  const right = new THREE.Vector3(-1, 0, 0).projectOnPlane(out).normalize();
  group.applyMatrix4(new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(out, right), out).setPosition(...BRUIN_KEY.at));
  put(turned([0, 0, 0], [0, 0, 1], [[0.0220, -0.012], [0.0220, 0.0020], [0.0200, 0.0044], [0.0128, 0.0050], [0.0118, 0.0084], [0.0100, 0.0090], [0.0001, 0.0088]], 16), MAT.plastic, group);
  put(printed(words, 0.0420, 0, 0.0150, 0.0053), sheet.material, group);
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.z = 0.0090;
  group.add(key);
  put(merged([rod([0, 0, 0], [0, 0, 0.0022], 0.0072, 12), box(0.0022, 0.0080, 0.0100, 0, 0, 0.0060, 0.0005), new THREE.TorusGeometry(0.0090, 0.0009, 5, 14).rotateY(1.1).translate(0.0030, -0.0040, 0.0270)]), agedSteel, key);
  put(merged([plate(roundedOutline(0.0250, 0.0180, 0.0060, 3), -0.0030, 0.0060, 0.0014).rotateY(Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 0.0180)]), MAT.plastic, key);
  const turn = (on: boolean): void => { key.rotation.z = on ? -Math.PI / 4 : Math.PI / 4; };
  turn(false);
  return { group, turn };
}

/** Where the fuel tap is let into the cover under the tank, on the right. */
export const BRUIN_TAP: Vec3 = [-0.224, 0.795, 0.225];
/** How far out its sediment bowl hangs: in behind the cover, as the real one shows nothing under its tap. */
export const BRUIN_BOWL_X = -0.2060;

/** The fuel tap: a round recess in a raised ring, ON, RES and OFF round it, and a winged knob that turns in it, its long end pointing at the word. */
export function buildBruinTap(MAT: MatSet, sheet: ReturnType<typeof decalSheet>): THREE.Group {
  const [on, reserve, off] = sheet.places.slice(17);
  const g = new THREE.Group();
  g.position.set(BRUIN_TAP[0] - 0.0135, BRUIN_TAP[1], BRUIN_TAP[2]); // its floor clear of the tank's swell behind it
  put(turned([0, 0, 0], [-1, 0, 0], [[0.0330, -0.022], [0.0330, 0.0060], [0.0310, 0.0085], [0.0285, 0.0085], [0.0265, 0.0040], [0.0240, 0], [0.0001, 0]], 20), MAT.plastic, g, 'fuelTapBody');
  const face = new THREE.Matrix4().makeRotationY(-Math.PI / 2); // the words read from the right of the quad: +x of the frame is ahead
  put(mergeGeometries([printed(on, 0.0400, 0.0205, 0, 0.0002, -Math.PI / 2), printed(reserve, 0.0400, 0, -0.0205, 0.0002), printed(off, 0.0400, -0.0205, 0, 0.0002, Math.PI / 2)]).applyMatrix4(face), sheet.material, g);
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  g.add(tap);
  put(merged([
    turned([0, 0, 0], [-1, 0, 0], [[0.0125, -0.002], [0.0125, 0.0050], [0.0110, 0.0065], [0.0001, 0.0068]], 14),
    plate([[-0.0110, -0.0035], [0.0100, -0.0042], [0.0165, 0], [0.0100, 0.0042], [-0.0110, 0.0035]], 0.0030, 0.0190, 0.0014).applyMatrix4(face),
  ]), MAT.engineDark, tap);
  return g;
}
