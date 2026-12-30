import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, blade, box, capRibs, clampRing, hexBolt, merged, movingIn, onBar, plate, printed, put, rib, rod, screwCross, screwHead, thumbPaddle, turned, type HalfBar } from './barPieces.ts';
import type { decalSheet, SheetPlace } from './detail/decals.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';

// The controls the Hornet and the Adder both have (#2367), off close photos of each real one's (the links are on the issue): a lever on a cast perch
// with a knurled adjuster, the drum of switches against the left grip in two halves with the lights' slider over the top of it and the engine
// stop's under it, and the paddle on its pin. What each has of its own is in hornetBars.ts and adderBars.ts.

export type Sheet = ReturnType<typeof decalSheet>;
/** A point of a frame of `onBar`, in the bars' own. */
export const inFrame = (F: THREE.Matrix4) => (x: number, y: number, z: number): Vec3 => {
  const q = new THREE.Vector3(x, y, z).applyMatrix4(F);
  return [q.x, q.y, q.z];
};

/** Where a perch's frame, its pivot and its adjuster's end are, for what else is on it. */
export interface Perch { frame: THREE.Matrix4; pivot: Vec3; leaves: Vec3; at: (inboard: number, ahead: number, up: number) => Vec3 }

/**
 * A lever's perch, `side` +1 on the left bar: a clamp with its cap's two screws in their bosses, a cast arm ahead to the pivot bolt, and the cable's
 * adjuster, a thin knurled wheel and a barrel, inboard. In its frame x is inboard, y ahead and z up.
 */
export function addPerch(bars: THREE.Object3D, MAT: MatSet, bar: HalfBar, side: number, x: number, { knurl, cable = true }: { knurl: THREE.Material; cable?: boolean }): Perch {
  const frame = onBar(bar, side * x, 1.35);
  const to = inFrame(frame);
  const at = (i: number, a: number, u: number): Vec3 => to(side * i, a, u);
  const flat = (outline: readonly (readonly [number, number])[]): [number, number][] => outline.map(([u, v]) => [side * u, v]);
  put(merged([
    clampRing(0, 0.0200, 0.0166), rib(0.0190, 0.0180, 0.0170, 0, 0.0165, 0.0010),
    plate(flat([[-0.0130, 0.0180], [0.0140, 0.0190], [0.0200, 0.0270], [0.0190, 0.0380], [0.0020, 0.0440], [-0.0110, 0.0410]]), -0.0062, 0.0056, 0.0014), // the arm's two cheeks, the lever between them
    plate(flat([[-0.0130, 0.0180], [0.0140, 0.0190], [0.0200, 0.0270], [0.0190, 0.0380], [0.0020, 0.0440], [-0.0110, 0.0410]]), 0.0058, 0.0056, 0.0014),
    rib(0.0090, 0.0200, 0.0150, side * 0.0155, 0.0285, 0.0020),
    ...[-0.0145, 0.0145].map((h) => rod([0, -0.0060, h], [0, -0.0165, h], 0.0056, 8)), // the bosses the cap is screwed up by
  ]).applyMatrix4(frame), MAT.plastic, bars);
  put(merged([hexBolt([side * -0.0040, 0.0330, 0.0110], [side * -0.0040, 0.0330, 0.0158], 0.0062), hexBolt([side * -0.0040, 0.0330, -0.0060], [side * -0.0040, 0.0330, -0.0115], 0.0054), ...[-0.0145, 0.0145].map((h) => rod([0, -0.0160, h], [0, -0.0182, h], 0.0040, 6))]).applyMatrix4(frame), MAT.alloy, bars);
  const leaves = at(0.0410, 0.0290, 0.0020); // inside the barrel's end
  if (cable) {
    const teeth = Array.from({ length: 10 }, (_, i) => rib(0.0032, 0.0024, 0.0016, side * 0.0258, 0, 0.0110).applyMatrix4(new THREE.Matrix4().makeRotationX((i / 5) * Math.PI)).translate(0, 0.0290, 0.0020));
    put(merged([
      turned([side * 0.0190, 0.0290, 0.0020], [side * 0.0480, 0.0290, 0.0020], [[0.0001, 0], [0.0040, 0], [0.0040, 0.0050], [0.0112, 0.0050], [0.0112, 0.0086], [0.0040, 0.0088], [0.0040, 0.0120], [0.0066, 0.0125], [0.0066, 0.0220], [0.0052, 0.0290], [0.0001, 0.0290]], 10), ...teeth,
    ]).applyMatrix4(frame), knurl, bars);
  }
  return { frame, pivot: at(-0.0040, 0.0330, 0.0020), leaves, at };
}

/** A lever from its pivot out to the ball: broad where it is bored, drawn in at the bend and long and thin past it. `s` +1 on the left. */
export const sportLever = (s: number, ball: number): THREE.BufferGeometry => merged([
  blade(([[-0.0060, -0.0005, 0], [0.0140, 0, 0.0030], [0.0320, 0.0020, 0.0085], [0.0520, 0.0060, 0.0110], [0.0760, 0.0135, 0.0045], [0.1080, 0.0240, -0.0010], [0.1400, 0.0350, -0.0040], [0.1680, 0.0450, -0.0060]] as const).map(([x, y, z]): Vec3 => [s * x, y, z]),
    (t) => (t < 0.16 ? 0.0098 : t < 0.42 ? 0.0098 - (t - 0.16) * 0.0135 : 0.0063 - (t - 0.42) * 0.0030), 0.58, ball, 9),
  box(0.0170, 0.0068, 0.0110, s * 0.0040, -0.0005, 0.0070, 0.0016), // the heel the cable pulls by
]);

/** The parking brake on the left perch: the lever that squeezes, a cast stop with its button, and the pressed hook that swings out over the lever while it is held. */
export function addParkingLock(bars: THREE.Object3D, MAT: MatSet, perch: Perch, lever: THREE.BufferGeometry, metal: THREE.Material): void {
  const [x, y, z] = perch.pivot;
  put(lever, metal, movingIn(bars, 'parkBrakeLever', new THREE.Matrix4().makeTranslation(x, y, z)));
  const at = (ahead: number, up: number, out: number): Vec3 => [x + out, y + up, z + ahead];
  put(merged([box(0.0150, 0.0130, 0.0110, x + 0.0100, y + 0.0085, z + 0.0125, 0.0024), rod(at(0.0125, 0.0140, 0.0125), at(0.0125, 0.0195, 0.0125), 0.0046, 8), rod(at(0.0125, 0.0140, 0.0035), at(0.0125, 0.0165, 0.0035), 0.0052, 8)]), MAT.plastic, bars);
  put(rib(0.0080, 0.0012, 0.0070, x + 0.0135, y + 0.0154, z + 0.0050), MAT.hole, bars); // the slot it folds away into
  // Pressed steel, bored at one end, with the notch and the folded thumb tab at the other.
  const hook = put(merged([plate([[-0.0055, 0.0060], [0.0055, 0.0060], [0.0060, -0.0140], [0.0020, -0.0165], [0.0030, -0.0215], [-0.0040, -0.0215], [-0.0055, -0.0130]], 0, 0.0022, 0.0004).rotateX(Math.PI / 2), box(0.0100, 0.0090, 0.0022, 0, 0.0030, -0.0215, 0.0006)]), MAT.steel, bars, 'parkBrakeCatch');
  hook.position.set(x + 0.0135, y + 0.0158, z + 0.0050);
  hook.visible = false;
}

export interface SwitchLook { at: number; lean: number; slider: THREE.Material; stop: THREE.Material; words: SheetPlace; stopWords: SheetPlace; onSlider?: SheetPlace; others?: THREE.BufferGeometry[] }

/**
 * The switches against the left grip: a drum round the bar in two halves with the joint and its screw, a wide lip by the grip, HI, LO and OFF on the
 * flat beside the lights' slider, and under it the tab with the engine stop's words and its red slider. The lights' slider is posed as a plain on and off
 * switch is (farm300Controls.ts poseBarPod), about the bar; the engine stop is handed back, for the key to turn.
 */
export function addSwitchDrum(bars: THREE.Object3D, MAT: MatSet, sheet: Sheet, bar: HalfBar, look: SwitchLook): THREE.Group {
  const F = onBar(bar, look.at, look.lean);
  // Seen from the end, [out, up]. The half towards you has the flat the letters are on; the joint is a dark line all round between them.
  const near: [number, number][] = [[0.0008, 0.0232], [0.0130, 0.0205], [0.0222, 0.0100], [0.0222, -0.0100], [0.0150, -0.0205], [0.0008, -0.0232]];
  const far: [number, number][] = [[-0.0008, -0.0232], [-0.0130, -0.0196], [-0.0215, -0.0090], [-0.0215, 0.0090], [-0.0130, 0.0196], [-0.0008, 0.0232]];
  const tab: [number, number][] = [[0.0020, -0.0180], [0.0205, -0.0125], [0.0225, -0.0150], [0.0275, -0.0315], [0.0225, -0.0380], [0.0010, -0.0340]];
  put(merged([
    along(near, -0.0160, 0.0200, 0.0020), along(far, -0.0160, 0.0200, 0.0020), along(tab, -0.0180, 0.0200, 0.0022),
    clampRing(-0.0178, 0.0050, 0.0262, 14), // the lip against the grip
  ]).applyMatrix4(F), MAT.plastic, bars, 'lightsSwitchHousing');
  // The tab's face, tipped up to your eye, in a frame of its own.
  const T = F.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(0.0050, 0.0165)).setPosition(0, -0.0232, 0.0250));
  const foot = new THREE.Matrix4().makeRotationX(0.655).setPosition(0, -0.03475, 0.0250); // and the slope under it, with the slider's slot between two screws
  put(merged([along([[-0.0010, 0.0224], [0.0010, 0.0224], [0.0010, -0.0224], [-0.0010, -0.0224]], -0.0155, 0.0195, 0.0002), rib(0.0230, 0.0050, 0.0008, 0, 0, 0).applyMatrix4(foot)]).applyMatrix4(F), MAT.hole, bars);
  addScrews(bars, MAT, F.clone().multiply(foot), [[-0.0148, 0, 0.0001], [0.0158, 0, 0.0001]], 0.0024);

  // The lights: the slider rides round the drum about the bar, its ribbed end the thumb's.
  const middle = new THREE.Vector3().setFromMatrixPosition(F);
  const facing = F.clone().setPosition(0, 0, 0);
  const slider = new THREE.Group();
  slider.name = 'lightsRocker';
  slider.userData.keep = true;
  slider.position.copy(middle);
  bars.add(slider);
  put(merged([box(0.0160, 0.0120, 0.0040, -0.0060, 0.0070, 0.0236, 0.0010), box(0.0160, 0.0100, 0.0072, -0.0060, -0.0040, 0.0246, 0.0014), ...capRibs(0.0140, 0.0090, 4, -0.0060, -0.0040, 0.0284)]).applyMatrix4(facing), look.slider, slider, 'lightsRockerCap');
  // The engine stop: red, along under the tab's lower edge.
  const stop = movingIn(bars, 'engineStop', F, [0, -0.0350, -0.0140]);
  put(merged([box(0.0110, 0.0062, 0.0120, 0, 0, 0.0020, 0.0014), ...[-0.0034, 0, 0.0034].map((x) => rib(0.0014, 0.0054, 0.0014, x, 0, 0.0084))]).applyMatrix4(new THREE.Matrix4().makeRotationX(0.655).setPosition(0, 0, 0.0390)), look.stop, stop);
  put(mergeGeometries([
    printed(look.words, 0.0310, 0.0105, -0.0008, 0.0226, 0, 0.32).applyMatrix4(F), printed(look.stopWords, 0.0310, 0, 0, 0.0004).applyMatrix4(T), ...(look.others ?? []), // what else is printed on the bars, all one draw
  ]), sheet.material, bars, 'controlDecals');
  if (look.onSlider) put(printed(look.onSlider, 0.0300, -0.0060, 0.0072, 0.0259, 0, 0.45).applyMatrix4(facing), sheet.material, slider);
  return stop;
}

/** A thumb throttle's paddle on its pin, standing at `hang` in the bars' frame: a cranked arm and a smooth pad dished to the thumb, `long` metres of it. */
export function addPaddle(bars: THREE.Object3D, MAT: MatSet, hang: THREE.Vector3, long: number): void {
  const lever = movingIn(bars, 'thumbThrottle', new THREE.Matrix4().makeRotationY(Math.PI).setPosition(hang));
  const k = long / 0.0440;
  const pad: [number, number][] = ([[-0.0100, 0.0040], [-0.0020, 0.0092], [0.0120, 0.0104], [0.0240, 0.0112], [0.0320, 0.0074], [0.0340, 0], [0.0310, -0.0080], [0.0220, -0.0108], [0.0060, -0.0096], [-0.0060, -0.0076], [-0.0110, -0.0030]] as const).map(([x, y]) => [x * k, y]);
  put(merged([
    rod([-0.0050, 0.0060, 0], [-0.0050, -0.0110, 0], 0.0070, 9), rod([-0.0050, -0.0080, 0], [0.0060, -0.0100, 0.0140], 0.0048, 7), // the pin and its crank
    thumbPaddle(pad, 0.006, 7, 0.0064).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.70).setPosition(0.0040, -0.0110, 0.0180)),
  ]), MAT.plastic, lever, 'thumbPad');
}

/** Where the cables leave the bars for the body's own under the clamp: a rubber grommet round each end, so none is seen cut. */
export function addGrommets(bars: THREE.Object3D, MAT: MatSet, ends: readonly Vec3[]): void {
  put(merged(ends.map(([x, y, z]) => rod([x, y + 0.0090, z + 0.0020], [x, y - 0.0080, z - 0.0020], 0.0084, 8))), MAT.rubber, bars);
}

/** Screws let into a face of a frame, heads and crosses: they are two materials. */
export function addScrews(bars: THREE.Object3D, MAT: MatSet, F: THREE.Matrix4, at: readonly Vec3[], r: number): void {
  put(merged(at.map((s) => screwHead(...s, r))).applyMatrix4(F), MAT.alloy, bars);
  put(merged(at.flatMap((s) => screwCross(...s, r))).applyMatrix4(F), MAT.hole, bars);
}
