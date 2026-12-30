import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blade, boot, box, capRibs, clampRing, hexBolt, merged, movingIn, onBar, plate, printed, put, rib, rod, roundedOutline, screwCross, screwHead, thumbPaddle, turned, v3, type HalfBar } from './barPieces.ts';
import { agedSteel } from './dashParts.ts';
import type { decalSheet } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';

// What the two Tamura utility quads have the same on their bars (#2337): the real ones, of one maker and a year or two apart, share the castings, so
// both the Bruin's (bruinBars.ts) and the Ursa's (ursaBars.ts) take them from here. The left switch housing, the left lever's perch with its
// parking lock, the front brake with its reservoir, the throttle's paddle and the key. Each is stood on whichever bar it is given.

type Places = ReturnType<typeof decalSheet>['places'];
type Sheet = ReturnType<typeof decalSheet>;

const grey = () => paletteMaterial('plastic', { colour: 0xa9aca9 });
export const switchRed = (): THREE.Material => paletteMaterial('plastic', { colour: 0xc4202a });
const green = () => paletteMaterial('plastic', { colour: 0x0f9a5c });

/** One of the two bare alloy levers, from its pivot out to the ball: `s` +1 for the left. */
export const tamuraLever = (s: number): THREE.BufferGeometry =>
  blade(([[-0.008, 0, 0.001], [0.018, 0.001, 0.006], [0.052, 0.003, 0.012], [0.092, 0.002, 0.004], [0.132, 0, -0.012], [0.168, -0.001, -0.018]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]), (t) => 0.0098 - 0.0045 * Math.min(1, t * 1.5), 0.62, 0.0088);

/** The left switch housing in its two halves: the light slider, the starter, the stop and the override, and with `choke` the lettering of a choke under it (switchChoke). The words are the sheet's first eight. */
export function switchHousing(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet, bar: HalfBar, { x, lean, stopAt = 0, choke: hasChoke = false }: { x: number; lean: number; /** How far inboard of its middle the stop slides. */ stopAt?: number; choke?: boolean }): THREE.Group {
  const [beam, dip, off, start, stopSign, run, override, choke] = sheet.places;
  const F = onBar(bar, x, lean);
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
    rib(0.0125, 0.0300, 0.0010, -0.0135, 0.0135, 0.0202), rib(0.0215, 0.0125, 0.0010, stopAt, -0.0133, 0.0157), // the slots the two sliders run in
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
  stop.position.set(stopAt, -0.0133, -0.014);
  pod.add(stop);
  put(merged([box(0.0155, 0.0112, 0.0060, 0, 0, 0.0315, 0.0012), box(0.0034, 0.0112, 0.0050, 0, 0, 0.0360, 0.0010), ...[-0.0056, -0.0034, 0.0034, 0.0056].map((x) => rib(0.0011, 0.0100, 0.0020, x, 0, 0.0347))]), switchRed(), stop);
  const starter = new THREE.Group();
  starter.name = 'startButton';
  starter.position.set(0.0105, 0.0115, 0.0200);
  pod.add(starter);
  put(turned([0, 0, 0], [0, 0, 1], [[0.0052, -0.002], [0.0052, 0.0044], [0.0043, 0.0054], [0.0001, 0.0056]], 14), green(), starter);
  put(box(0.0100, 0.0082, 0.0040, -0.0140, -0.0268, 0.0165, 0.0010), grey(), pod); // the override
  put(mergeGeometries([
    printed(beam, 0.0062, -0.0030, 0.0275, 0.0203), printed(dip, 0.0062, -0.0030, 0.0200, 0.0203), printed(off, 0.0330, -0.0020, 0.0055, 0.0203), printed(start, 0.0072, 0.0105, 0.0250, 0.0203),
    printed(stopSign, 0.0050, stopAt - 0.0062, -0.0042, 0.0231), printed(run, 0.0050, stopAt + 0.0062, -0.0042, 0.0231),
  ]), sheet.material, pod, 'podLabels');
  put(mergeGeometries([printed(override, 0.0200, 0.0004, -0.0265, 0.0158), ...(hasChoke ? [printed(choke, 0.0044, 0.0130, -0.0275, 0.0158)] : [])]), sheet.material, pod, 'podStepLabels');
  return pod;
}

/** The choke under the left switch housing, where a quad has one. */
export function switchChoke(pod: THREE.Object3D, MAT: MatSet): void {
  // The choke: a stub down out of the housing and a fat thumb tab, ribbed across.
  const lever = new THREE.Group();
  lever.name = 'chokeLever';
  lever.userData.keep = true;
  lever.position.set(0.0140, -0.0330, 0.0030);
  pod.add(lever);
  put(merged([rod([0, 0.004, 0], [0, -0.0130, 0.0040], 0.0042, 7), rod([-0.008, 0.0005, 0], [0.008, 0.0005, 0], 0.0050, 8)]), MAT.frame, lever);
  const tab: [number, number][] = [[-0.0085, -0.0100], [0.0085, -0.0100], [0.0100, -0.0150], [0.0088, -0.0245], [-0.0088, -0.0245], [-0.0100, -0.0150]];
  put(merged([plate(tab, 0.0015, 0.0085, 0.0014), ...Array.from({ length: 6 }, (_, i) => rib(0.0013, 0.0118, 0.0020, -0.0066 + i * 0.00264, -0.0172, 0.0103))]), MAT.plastic, lever, 'chokeLeverKnob');
}

/** The left lever on its perch, with the parking lock's slot and pawl, and its cable `down` under the cover. */
export function lockingPerch(bars: THREE.Object3D, MAT: MatSet, bar: HalfBar, x: number, down: readonly Vec3[]): void {
  // The perch: a black clamp round the bar with its screw on top, an arm forward to the lever's pivot, the knurled adjuster and the cable's boot.
  const P = onBar(bar, x, 1.35); // stood nearly upright, so its arm lies level and ahead (-y)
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
  put(tamuraLever(1), MAT.alloy, lock);
  // The parking lock: a slot in the perch's top, and the pawl that stands up out of it over the lever while it is held.
  const slot = new THREE.Matrix4().makeTranslation(pivot[0] + 0.0040, pivot[1] + 0.0112, pivot[2] - 0.0145);
  put(rib(0.0150, 0.0016, 0.0060, 0, 0, 0).applyMatrix4(slot), MAT.hole, bars, 'parkBrakeSlot');
  const pawl = new THREE.Group();
  pawl.name = 'parkBrakeCatch';
  pawl.visible = false;
  pawl.applyMatrix4(slot);
  bars.add(pawl);
  put(merged([box(0.0080, 0.0070, 0.0040, 0, 0.0020, 0, 0.0010), box(0.0080, 0.0032, 0.0140, 0.0010, 0.0060, 0.0050, 0.0010)]), switchRed(), pawl);
  put(cableGeometry([arm(0.0510, 0.0305, 0.0038), ...down], 0.0042, { sag: 0.004, steps: 5, radial: 5 }), MAT.rubber, bars, 'brakeCable');
}

/** The throttle's paddle, hung under its box: `F` is the box's own frame, facing you. */
export function tamuraPaddle(bars: THREE.Object3D, MAT: MatSet, F: THREE.Matrix4): void {
  // The paddle: a curved spoon hung under the box on a short arm. Its frame is turned about so that its own turn pushes it away from you and down.
  const H = F.clone().multiply(new THREE.Matrix4().makeTranslation(0.0050, -0.0260, -0.0040));
  put(merged([rod([0, 0.0060, 0], [0, -0.0050, 0], 0.0072, 9)]).applyMatrix4(H), MAT.plastic, bars);
  const hang = new THREE.Vector3(0.0050, -0.0310, -0.0040).applyMatrix4(F);
  const lever = movingIn(bars, 'thumbThrottle', new THREE.Matrix4().makeRotationY(Math.PI).setPosition(hang));
  put(rod([0, 0.0020, 0], [0.0080, -0.0080, 0.0130], 0.0042, 7), MAT.frame, lever);
  const spoon: [number, number][] = [[-0.0070, 0], [-0.0055, 0.0060], [0.0010, 0.0092], [0.0120, 0.0106], [0.0235, 0.0096], [0.0305, 0.0060], [0.0330, 0], [0.0305, -0.0060], [0.0235, -0.0096], [0.0120, -0.0106], [0.0010, -0.0092], [-0.0055, -0.0060]];
  put(thumbPaddle(spoon, 0.012).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.62).setPosition(0.0060, -0.0120, 0.0160)), MAT.plastic, lever, 'thumbPad');
}

/** The front brake: its lever, cylinder and square reservoir on the right of the bar. `lid` is where the throttle's lid has its screws, in the frame `T`, as they are the same screws. Hands back its lettering, and what runs its hose `down` under the cover. */
export function brakeReservoir(bars: THREE.Object3D, MAT: MatSet, bar: HalfBar, x: number, [glass, fluid]: Places, lid: readonly Vec3[], T: THREE.Matrix4): { letters: THREE.BufferGeometry[]; hose: (down: readonly Vec3[]) => void } {
  // The front brake: its lever's perch and square reservoir, inboard and ahead, the lid's two screws in opposite corners and the glass in the side you see.
  const R = onBar(bar, -x, 1.30);
  const at = (u: number, v: number, w: number): Vec3 => { const q = new THREE.Vector3(u, v, w).applyMatrix4(R); return [q.x, q.y, q.z]; };
  put(merged([
    clampRing(0.0020, 0.0200, 0.0168), box(0.0180, 0.0140, 0.0140, 0.0020, 0.0160, 0, 0.0030), box(0.0160, 0.0120, 0.0090, 0.0020, -0.0170, 0, 0.0020), box(0.0500, 0.0360, 0.0240, -0.0060, 0.0390, 0.0140, 0.0030), box(0.0550, 0.0405, 0.0062, -0.0060, 0.0390, 0.0290, 0.0022),
    plate([[0.0100, 0.0180], [0.0560, 0.0260], [0.0590, 0.0400], [0.0460, 0.0480], [0.0100, 0.0480]], -0.0050, 0.0150, 0.0024), // the cylinder's arm out to the lever's pivot
  ]).applyMatrix4(R), MAT.plastic, bars);
  const caps: Vec3[] = [[-0.0270, 0.0530, 0.0321], [0.0150, 0.0250, 0.0321], [0.0500, 0.0380, 0.0101]];
  put(merged([
    ...caps.map(([u, v, w]) => screwHead(u, v, w, 0.0040).applyMatrix4(R)), ...lid.map(([u, v, w]) => screwHead(u, v, w, 0.0040).applyMatrix4(T)),
    turned([-0.0100, 0.0210, 0.0120], [-0.0100, 0, 0.0120], [[0.0082, 0], [0.0082, 0.0018], [0.0066, 0.0022]], 14).applyMatrix4(R), // the sight glass's ring
  ]), MAT.chrome, bars);
  put(merged([...caps.flatMap(([u, v, w]) => screwCross(u, v, w, 0.0040)).map((g) => g.applyMatrix4(R)), ...lid.flatMap(([u, v, w]) => screwCross(u, v, w, 0.0040)).map((g) => g.applyMatrix4(T))]), MAT.hole, bars);
  const letters = [printed(glass, 0.0138, 0, 0, 0).rotateX(Math.PI / 2).translate(-0.0100, 0.0194, 0.0120).applyMatrix4(R), printed(fluid, 0.0400, -0.0060, 0.0390, 0.0325).applyMatrix4(R)];
  put(tamuraLever(-1).translate(...at(0.0500, 0.0380, 0.0020)), MAT.alloy, bars);
  const hose = (down: readonly Vec3[]): void => {
    const banjo = at(-0.0320, 0.0400, 0.0060);
    put(merged([rod(banjo, at(-0.0410, 0.0380, 0.0060), 0.0066, 8), hexBolt([0.0020, -0.0170, -0.0060], [0.0020, -0.0170, 0.0060], 0.0050).applyMatrix4(R)]), MAT.steel, bars);
    put(cableGeometry([at(-0.0390, 0.0380, 0.0060), ...down], 0.0044, { sag: 0.003, steps: 5, radial: 5 }), MAT.rubber, bars);
  };
  return { letters, hose };
}

/** The key standing in its switch, `up` the switch's own z, and what turns it: OFF and ON a quarter of a turn apart. */
export function turningKey(group: THREE.Object3D, MAT: MatSet, up: number): (on: boolean) => void {
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.z = up;
  group.add(key);
  put(merged([rod([0, 0, 0], [0, 0, 0.0022], 0.0072, 12), box(0.0022, 0.0080, 0.0100, 0, 0, 0.0060, 0.0005), new THREE.TorusGeometry(0.0090, 0.0009, 5, 14).rotateY(1.1).translate(0.0030, -0.0040, 0.0270)]), agedSteel, key);
  put(merged([plate(roundedOutline(0.0250, 0.0180, 0.0060, 3), -0.0030, 0.0060, 0.0014).rotateY(Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 0.0180)]), MAT.plastic, key);
  const turn = (on: boolean): void => { key.rotation.z = on ? -Math.PI / 4 : Math.PI / 4; };
  turn(false);
  return turn;
}
