// After a Yamaha YFS200 Blaster.
// The yellow quad's wheels, which the physics takes, and the numbers of the parts it had before it was built again from photos (#2334) that
// other machines still wear: the kids' quad its bars, footrests, carb and tap, the Adder and the Asp its bars and bumper. What the Hornet itself
// is made of was measured from photos and is in hornetDeck.ts, hornetChassis.ts and hornetBars.ts. Pure numbers, so a test can check them.

import { REAL_SIZES, realWheels } from './detail/realSizes.ts';

/**
 * The wheel centres and the tyres, as the model builds them, for what must stay inside what. Its own track and tyres, the real one's
 * (#235): narrower than the shared quads' and on smaller tyres. The spec carries them (quadSpecs.js `wheels`) to the physics. `y` is where the
 * body's arches are swept from, the shared wheel's centre: the smaller tyre's mount comes down instead, so the body rides at the same height.
 */
export const HORNET_WHEELS = { ...realWheels(REAL_SIZES.hornet), zFront: 0.62, zRear: -0.62, front: 0.22, rear: 0.29, y: 0.3 };

/** The tyres' outer edges: the widest the quad is. */
export const TYRE_OUTER = { front: HORNET_WHEELS.x + HORNET_WHEELS.front / 2, rear: HORNET_WHEELS.x + HORNET_WHEELS.rear / 2 };

/**
 * The headlamp fitting the Adder's is sized from, in the bars' frame: a black housing sitting straight on the clamp at the bars' middle (a small mounting block between
 * them), in front of the key's pod, and steering with the bars.
 */
export const HORNET_LAMP = { y: -0.015, z: 0.045, w: 0.15, h: 0.1, d: 0.07 };

/**
 * The bars (the bars' frame, one side, +x to the rider's left): a level
 * run across the middle, then a steep rise (about 50 degrees) up to the grips' fixed point, the grips splaying on a little. A straight
 * crossbar joins the two arms across the lower part of the rise, level, and goes no higher than the arms do; there is no hoop over them.
 */
export const HORNET_VBARS = {
  centreY: -0.07, // the level run's height (the clamp's top is just under it)
  run: 0.2, // the level run goes out to here, then the rise begins
  grip: [0.318, 0.0675, -0.042], // the grip's fixed point, where the rise ends
  end: [0.433, 0.1075, -0.055], // the grip's far end
  crossX: 0.25, // where the crossbar meets each arm
  perchX: 0.29, // the lever perch and the throttle housing: outboard of the crossbar, on the rise
  leverScale: 0.85, // the brake lever is a little shorter than the other quads', so its tip stays inside the grip's end
};

/** The arm's height and depth at `x` (0 to the grip) along the level run and the rise. */
export function barAt(x: number, V: typeof HORNET_VBARS = HORNET_VBARS): { y: number; z: number } {
  const ax = Math.abs(x);
  if (ax <= V.run) return { y: V.centreY, z: -0.012 - (0.008 * ax) / V.run };
  const t = Math.min(1, (ax - V.run) / (V.grip[0] - V.run));
  return { y: V.centreY + (V.grip[1] - V.centreY) * t, z: -0.02 + (V.grip[2] + 0.02) * t };
}

/** The bar's path from the grip's far end in to the middle (one side), for the bent tube. */
export const hornetBarHalf = (V: typeof HORNET_VBARS = HORNET_VBARS): number[][] => [V.end, V.grip, [V.run, V.centreY, barAt(V.run).z], [0.1, V.centreY, barAt(0.1).z]];

/** The crossbar's height and depth, level across between the arms. */
export const hornetCross = (V: typeof HORNET_VBARS = HORNET_VBARS): { y: number; z: number } => barAt(V.crossX, V);

/** The footrests: a plate on a tubular frame out of the lower rail (x 0.2), either side, round each peg (a fixed point at x 0.29). */
export const HORNET_FOOTREST = { x0: 0.2, x1: 0.5, y: 0.318, z0: -0.27, z1: 0.19, rail: { x: 0.2, y: 0.3 } };

/** The front bumper: a silver tube loop at the nose, tied back to the frame's lower rails, and the skid plate under the nose. */
export const HORNET_BUMPER = { x: 0.32, y: 0.42, z: 1.0, rail: { x: 0.19, y: 0.36, z: 0.92 } };

/**
 * The engine bay's visible parts, in the body's frame. The cylinder is at (0, 0.56, 0.1) leaning forward 0.12 rad (buildEngine in
 * quadModel.js), so its intake port is about (0, 0.67, 0.02). The carb is behind it: a mixing chamber along z, the slide cap on top, the
 * float bowl under; the choke plunger comes out of its left side and the throttle cable goes into its cap. The fuel tap is on the
 * tank's left edge, with a hose back to the bowl.
 */
export const HORNET_CARB = {
  x: 0,
  y: 0.665,
  z: -0.025, // so its front sits on the cylinder's rear face, at about z 0.03
  r: 0.03, // the mixing chamber's radius
  len: 0.11,
  bowlY: 0.622,
  capY: 0.708,
  plunger: { x: 0.05, y: 0.665, z: -0.055 }, // where its housing meets the carb's left side; the knob pulls out along +x
  airboxZ: -0.36,
};

/** The fuel tap on the tank's left-hand lower edge, just ahead of the cylinder's fins' end and beside the carb's line (quadModel's TAP_PLACE.carbLeft). */
export const HORNET_TAP = { pos: [0.17, 0.74, 0.17] };

/** The throttle cable from the right grip down the right of the tank into the carb's cap, in the body's frame (the bars' part is theirs). */
export const HORNET_THROTTLE = [[-0.05, 0.88, 0.46], [-0.14, 0.8, 0.38], [-0.15, 0.74, 0.2], [-0.08, 0.725, 0.02], [0, HORNET_CARB.capY + 0.012, HORNET_CARB.z]];
