// What you hold, framed with your hand out of shot (#201). Your hands are never drawn (docs/decisions/ideas-turned-down.md): a thing you carry
// sits in front of the camera so the place you'd grip it is just outside the view and its working end (a spout, a nozzle, a lid, a hook's
// tip) is inside. Held things are children of the camera, so where you look doesn't change this; only the window's shape does, and zooming
// in only narrows the view. Pure: the items set their model's place from here, and tests/heldView.test.js checks every one against the view.

import { BATTERY_SIZES } from './batterySizes.ts';
import { TOOL_SHAPES } from './toolShapes.ts';

/** A point, or an XYZ Euler, as three numbers. */
export type Vec3 = [number, number, number];

/** Where a held thing's model is in the camera's space: `at` and `rot` (an XYZ Euler). */
export interface HeldPose {
  at: Vec3;
  rot: Vec3;
}

/** One thing you can carry (see HELD). */
export interface HeldEntry extends HeldPose {
  grip: Vec3[];
  show: Vec3[];
  tip?: number;
  still?: Vec3[];
  turn?: number;
}

/** A model or mesh to put where a thing is held. */
interface Placeable {
  position: { set(x: number, y: number, z: number): unknown };
  rotation: { set(x: number, y: number, z: number): unknown };
}

/** The camera the table is checked against: game.ts makes it with a 75 degree vertical field and a 0.05 m near plane, so change both together. */
export const VIEW = { fov: 75, near: 0.05, aspects: [4 / 3, 21 / 9] };

const hand = 0.045; // half a gloved hand's width: the grip points run this far either side of where the hand would close

/** A handle across `x`, from the hand's middle to either side of it. */
const across = (x: number, y: number, z: number): Vec3[] => [[x - hand, y, z], [x, y, z], [x + hand, y, z]];
const upright = (y: number, h = hand): Vec3[] => [[0, y - h, 0], [0, y, 0], [0, y + h, 0]];

const battery = (size: keyof typeof BATTERY_SIZES): { grip: Vec3[], show: Vec3[] } => {
  const { w, d, h } = BATTERY_SIZES[size];
  // Carried in both hands by its ends, low in front of you; the far edge of the lid shows over them.
  return { grip: [[-w / 2, h / 2, 0], [w / 2, h / 2, 0]], show: [[0, h, -d / 2]] };
};

/**
 * A hand tool held up by its handle (#517, toolShapes.ts), tipped away from you with its working end in view: `y` and `z` place it, a little
 * right of the middle.
 */
const TOOL_TIP: Vec3 = [-0.55, 0.35, 0.2];
const tool = (id: string, y: number, z: number, rot = TOOL_TIP): HeldEntry => {
  const { grip: [g0, g1], show } = TOOL_SHAPES[id];
  return { at: [0.14, y, z], rot, grip: [[0, g0, 0], [0, (g0 + g1) / 2, 0], [0, g1, 0], [-0.02, g1, 0], [0.02, g1, 0]], show: [[0, show, 0]] };
};
const TOOLS_HELD: Record<string, HeldEntry> = {
  plugSpanner: tool('plugSpanner', -0.305, -0.33),
  spanner10: tool('spanner10', -0.33, -0.33),
  spanner13: tool('spanner13', -0.335, -0.32),
  feelerGauge: tool('feelerGauge', -0.275, -0.32),
  pliers: tool('pliers', -0.395, -0.32),
  tyreGauge: tool('tyreGauge', -0.31, -0.33),
  flatScrewdriver: tool('flatScrewdriver', -0.39, -0.32),
  wireBrush: tool('wireBrush', -0.39, -0.33),
  tyreLevers: tool('tyreLevers', -0.37, -0.32),
  footPump: tool('footPump', -0.305, -0.33), // by its base, the pedal up in view
  // Carried by its handle low on the right like the toolbox, the case's top corner in view.
  socketSet: { at: [0.36, -0.48, -0.41], rot: [0.24, 2.1, 0.3], grip: across(0, 0.216, -0.003), show: [[0.15, 0.19, 0.03]] },
  crossScrewdriver: tool('crossScrewdriver', -0.39, -0.32),
  hammer: tool('hammer', -0.505, -0.32),
  pointsFile: tool('pointsFile', -0.335, -0.32),
};

/**
 * The sizes a new part off the spares shelf is held at (#2189): `r` is the most it reaches from its middle, `at` where that middle is held.
 * A plug or a jet is small; a core on its card, a piston, a boxed bearing or gasket, a tube or a belt middling; a quad's tyre large and a tractor's huge.
 */
export const NEW_PART_SIZES: Record<string, { r: number, at: Vec3, top?: number }> = {
  // Shot from the player's eye (#2220), each part at its own size: a plug or a jet in your fingers at the foot of the view, its hex in it;
  // the middling ones a little further; a tyre held up face on, only its top in view, the middle clear. With a `top`, each part is held by its
  // own height, its top there (newPartHeight), so a kid's tyre shows as a quad's does and a bearing's box is whole, its label in view.
  small: { r: 0.055, at: [0.07, -0.2, -0.3] },
  medium: { r: 0.22, at: [0.1, -0.3, -0.45], top: -0.165 },
  large: { r: 0.42, at: [0.1, -0.6, -0.7], top: -0.33 },
  huge: { r: 0.6, at: [0.12, -0.72, -0.85], top: -0.38 },
};

/** How high a new part of size `size` is held, in the camera's space, its own half-height `h` (as held) below the size's `top`. */
export function newPartHeight(size: string, h: number): number {
  const e = NEW_PART_SIZES[size];
  return e.top === undefined ? e.at[1] : e.top - h;
}

/** The size a new part of reach `r` is held at: the smallest that takes it. */
export function newPartSize(r: number): string {
  return Object.entries(NEW_PART_SIZES).find(([, e]) => r <= e.r)?.[0] ?? 'huge';
}

/**
 * Each thing you can carry: `at` and `rot` (an XYZ Euler, as three.js takes it) place its model in the camera's space, `grip` is where a
 * hand would hold it (every point must be out of shot) and `show` the part you see (at least one point in shot). `tip`, if any, is how far it
 * tips forward about its grip while you use it (the jerry can pouring), so the grip, where your hand would be, never moves; checked too.
 */
export const HELD: Record<string, HeldEntry> = {
  // The can's spout stands only 2 cm past the end of its handle, so a stub of handle beside the spout shows; the rest is out of shot.
  jerryCan: { at: [0.26, -0.74, -0.43], rot: [0, Math.PI / 2 + 0.25, 0.3], grip: across(0, 0.465, 0), show: [[0.14, 0.46, 0], [-0.13, 0.42, 0]], tip: -0.35 },
  // The toolbox's grip is out of shot, well past where your hand closes on it.
  toolbox: { at: [0.36, -0.77, -0.61], rot: [0.24, 1.85, 0.28], grip: [...across(0, 0.255, 0), [-0.12, 0.255, 0], [0.12, 0.255, 0]], show: [[0.25, 0.17, 0]] },
  hoseGun: { at: [0.17, -0.28, -0.35], rot: [0.32, -0.18, 0], grip: [[0, -0.03, -0.007], [0, -0.06, 0], [0, -0.1, 0.01]], show: [[0, 0, -0.2]] },
  // The bottles (bottleModels.ts): gripped round the body, the cap and shoulder in view; a small one in a narrower grip, as fingers wrap it.
  oilBottle: { at: [0.34, -0.62, -0.6], rot: [0.25, 0.5, 0], grip: upright(0.11), show: [[0, 0.265, 0]] },
  coolantBottle: { at: [0.34, -0.62, -0.62], rot: [0.25, 0.5, 0], grip: upright(0.1), show: [[0, 0.25, 0]] },
  antiGelBottle: { at: [0.34, -0.51, -0.53], rot: [0.25, 0.5, 0], grip: upright(0.07, 0.03), show: [[0, 0.175, 0]] },
  plugAdditive: { at: [0.32, -0.49, -0.53], rot: [0.25, 0.5, 0], grip: upright(0.05, 0.02), show: [[0, 0.135, 0]] },
  batterySmall: { at: [0.3, -0.52, -0.55], rot: [0.4, -0.3, 0.2], ...battery('small') },
  batteryBig: { at: [0.3, -0.63, -0.63], rot: [0.4, -0.3, 0], ...battery('big') },
  boosterPack: { at: [0.3, -0.53, -0.55], rot: [0.4, -0.3, 0.3], grip: [[-0.12, 0.085, 0], [0.12, 0.085, 0]], show: [[0, 0.141, -0.06]] },
  // Hung by its hoop the bucket is all below the view; tipped towards you its far rim shows (and the grain when there is some), not much more.
  feedBucket: { at: [0.36, -0.7, -0.67], rot: [0.65, 0.5, 0], grip: across(0, 0.41, 0), show: [[0, 0.26, -0.15]] },
  jumpLeads: { at: [0.32, -0.6, -0.63], rot: [0.35, 0.4, 0], grip: across(0, 0.032, 0.16), show: [[-0.14, 0.03, -0.25], [0.14, 0.03, -0.25]] },
  round: { at: [0.12, -0.61, -0.61], rot: [0.35, 0.6, 0.15], grip: [[-0.15, 0, 0], [0.15, 0, 0], [0, -0.15, 0]], show: [[0, 0.15, -0.15]] },
  log: { at: [0.12, -0.55, -0.63], rot: [0.3, 0.6, 0], grip: [[0, -0.14, -hand], [0, -0.14, 0], [0, -0.14, hand]], show: [[0, 0, -0.17]] },
  brushwood: { at: [0.1, -0.68, -0.63], rot: [0.08, 1.2, 0.2], grip: across(0, 0.155, 0), show: [[0.5, 0.07, 0]] },
  chainHook: { at: [-0.2, -0.32, -0.43], rot: [0, 0, 0], grip: [[0, -0.035, 0]], show: [[0, 0.035, 0]] },
  winchHook: { at: [-0.2, -0.29, -0.39], rot: [0, 0, 0], grip: [[0, -0.03, 0]], show: [[0, 0.03, 0]] },
  ropeHook: { at: [-0.2, -0.32, -0.43], rot: [0, 0, 0], grip: [[0, -0.035, 0]], show: [[0, 0.035, 0]] },
  // The parts you take off at the bench and hold up to look at (#223, workshop/partModels.ts). `turn` is how far each side the part turns
  // about its own upright axis to the light (heldPart.js turnToLight), so a part that turns keeps its Euler's z at 0 (see posesOf).
  // The plug stands up from below the view by its terminal, nose up; the feeler gauge's blade comes into the gap from your side, past the
  // near edge of the view (`still`: the gauge doesn't turn with the plug).
  plugPart: { at: [0.025, -0.116, -0.13], rot: [0.3, 0, 0], grip: upright(0.008, 0.004), still: [[0.059, 0.046, 0.098]], show: [[0, 0.081, 0]], turn: 0.9 },
  // The filter on your hand under its bottom edge, tipped back so its pleated face looks up at you.
  filterPart: { at: [0.06, -0.227, -0.26], rot: [-0.45, -0.2, 0], grip: across(0, 0, 0), show: [[0, 0.15, 0]], turn: 0.15 },
  // The piston on its con-rod, held by the rod's lower end below the view.
  pistonPart: { at: [0.04, -0.15, -0.24], rot: [0.25, 0, 0], grip: upright(-0.075, 0.01), show: [[0, 0.0625, 0], [0, 0.03, 0.033]], turn: 0.7 },
  // The chain held up by both ends above the view, hanging between your hands; the snuggest loop still shows (partModels.js CHAIN_HANG).
  chainPart: { at: [0.06, 0.3, -0.37], rot: [0, 0, 0], grip: [[-0.15, 0, 0], [0.15, 0, 0]], show: [[0, -0.12, 0.006]] },
  // Checking the oil and dipping the tank by eye (#224, items/dipView.ts). The dipstick's blade runs from its tip up to the handle at 0.3 m;
  // held up close by the handle, low and to the right out of shot, it slants up across the view with its tip and both marks in the middle. Its
  // flat face is turned to you, so the film shows against the marks.
  dipstick: { at: [-0.04, 0.01, -0.2], rot: [-0.384, -0.293, -2.319], grip: [[0, 0.3, 0], [-0.015, 0.32, 0], [0, 0.34, 0], [0.015, 0.32, 0]], show: [[0, 0, 0], [0, 0.07, 0]] },
  // The rag, bunched in your other hand at the bottom left of the view while you wipe the stick.
  dipRag: { at: [-0.12, -0.215, -0.3], rot: [0.3, 0.4, 0], grip: [[0, -0.04, 0]], show: [[0, 0.04, 0]] },
  // The stick you dip the tank with, held by its top end out of shot, the wet end up in the view: wet up to the tank's full depth shows.
  tankStick: { at: [-0.06, 0.06, -0.38], rot: [-0.459, -0.122, -2.727], grip: [[0, 0.34, 0], [0, 0.38, 0], [0, 0.42, 0]], show: [[0, 0, 0], [0, 0.2, 0]] },
  // A new part off the spares shelf (#2189), held low in front of you by its underside with its top in view, by how big it is
  // (`NEW_PART_SIZES`): the model is centred on its own middle (workshop/newParts.ts), so its underside is `r` below it.
  ...Object.fromEntries(Object.entries(NEW_PART_SIZES).map(([size, { r, at }]) => [`newPart:${size}`, { at, rot: [0.3, 0.3, 0], grip: [[0, -r, 0]], show: [[0, r * 0.5, 0]] }])),
  // The kit's hand tools (#517), as `tool:<id>`.
  ...Object.fromEntries(Object.entries(TOOLS_HELD).map(([id, e]) => [`tool:${id}`, e])),
};

/** `p` turned by an XYZ Euler `[x, y, z]` (three.js's default order: z first, then y, then x). */
export function turn([px, py, pz]: Vec3, [x, y, z]: Vec3): Vec3 {
  let a = px * Math.cos(z) - py * Math.sin(z);
  let b = px * Math.sin(z) + py * Math.cos(z);
  let c = pz;
  [a, c] = [a * Math.cos(y) + c * Math.sin(y), -a * Math.sin(y) + c * Math.cos(y)];
  [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
  return [a, b, c];
}

/** A point of the model in the camera's space, the model placed by `pose` (the entry itself, or its `use`). */
export function toCamera(pose: HeldPose, p: Vec3): Vec3 {
  const r = turn(p, pose.rot);
  return [r[0] + pose.at[0], r[1] + pose.at[1], r[2] + pose.at[2]];
}

/**
 * How far inside the view a camera-space point is, as a fraction of the view's half-height at that depth: positive inside, negative outside
 * (by that much past the nearest edge). Behind the near plane counts as well outside.
 */
export function inside([x, y, z]: Vec3, aspect: number, fov = VIEW.fov): number {
  const depth = -z;
  if (depth <= VIEW.near) return -1;
  const tv = Math.tan((fov * Math.PI) / 360);
  const th = tv * aspect;
  return Math.min(tv - Math.abs(y) / depth, th - Math.abs(x) / depth) / tv;
}

/**
 * For one thing at one window shape, placed by `pose`: the grip point nearest to showing, and the part furthest in (both as `inside`
 * measures). `still` grip points belong to something held with it that doesn't turn when it turns (the plug's feeler gauge), so they stay
 * where the entry itself puts them.
 */
export function framing(entry: HeldEntry, aspect: number, pose: HeldPose = entry): { grip: number, show: number } {
  const grip = Math.max(...entry.grip.map((p) => inside(toCamera(pose, p), aspect)), ...(entry.still ?? []).map((p) => inside(toCamera(entry, p), aspect)));
  const show = Math.max(...entry.show.map((p) => inside(toCamera(pose, p), aspect)));
  return { grip, show };
}

/** The middle of a thing's grip, in its own space: where your hand would be. */
const gripMiddle = (e: HeldEntry): Vec3 => e.grip.reduce<Vec3>((m, p) => [m[0] + p[0] / e.grip.length, m[1] + p[1] / e.grip.length, m[2] + p[2] / e.grip.length], [0, 0, 0]);

/** Where `kind` is when tipped `t` of the way (0..1) to its `tip` (the jerry can pouring): turned about its grip, which stays put. */
export function tipped(kind: string, t: number): HeldPose {
  const e = HELD[kind];
  const rot: Vec3 = [e.rot[0], e.rot[1], e.rot[2] + (e.tip ?? 0) * t]; // the Euler's z turns first, in the model's own space, as rotateZ would
  const g = gripMiddle(e);
  const was = turn(g, e.rot);
  const now = turn(g, rot);
  return { at: [e.at[0] + was[0] - now[0], e.at[1] + was[1] - now[1], e.at[2] + was[2] - now[2]], rot };
}

/**
 * Every place a thing is held in: carried, fully tipped if it tips, and turned to either end of its `turn` if it turns (with the Euler's z
 * at 0, turning its y is turning it about its own upright axis).
 */
export const posesOf = (entry: HeldEntry, kind: string): HeldPose[] => [
  entry,
  ...(entry.tip ? [tipped(kind, 1)] : []),
  ...(entry.turn ? [-1, 1].map((s): HeldPose => ({ at: entry.at, rot: [entry.rot[0], entry.rot[1] + s * (entry.turn ?? 0), entry.rot[2]] })) : []),
];

/** Puts `object` (a model or mesh) where `kind` is held. Call it when the thing comes into your hands (it should be the camera's child). */
export function holdInView(object: Placeable, kind: string): void {
  const e = HELD[kind];
  object.position.set(...e.at);
  object.rotation.set(...e.rot);
}
