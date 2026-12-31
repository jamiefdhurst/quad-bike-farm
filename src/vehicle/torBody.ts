// After a Land Rover Series III 88-inch pick-up with the truck cab.
import type { BoxSeat, Pad } from './detail/carSeats.ts';
import type { FloorFeet } from './footMarks.ts';

// The Tor's numbers (TODO 100, #2345): a short 1970s pick-up in flat aluminium, with a small cab and an open tub. Every point is in the model's own frame
// (ground at y 0, +z forward, +x the driver's left; the driver sits on the right, at -x). Pure numbers and a few pure functions, no materials, so a test can check them.
//
// Measured off photos of one 1971 truck from nine places: the same thirty points marked in each, the cameras worked out from them with the wheelbase
// (2.235 m) as the rule, and every line below read back through the two side cameras, the front one and the two corners. Its cab is a canvas one, so the
// truck cab (its roof, its back and its corner windows) is a 1975 truck's, seen through two more cameras set on the same tub and door.
// The photos' truck stands 2 cm lower at the front than the wheels here do, so a side photo laid over the model is right for the body and not for both hubs.

/** The back of the body: the tub's corner panels and the tailgate's outer face when it is shut. */
export const TOR_END = -1.835;

/** The front: the bumper's face, the panel round the grille (set back between the wings) and the wings' fronts. */
export const TOR_FRONT = { bumper: 1.721, panel: 1.39, wingFace: 1.535, bumperLow: 0.572, bumperHigh: 0.684, bumperHalf: 0.79 };

/** How the body's side goes up, the same all along it: flat to `turn`, rolled in over the shoulder to `neck`, and flat again up to the capping. */
export const TOR_SIDE = { x: 0.836, turn: 1.122, neck: 1.184, in: 0.795, foot: 0.614, sill: 0.55 };

/** The wings: the flat top and where its edge is, the body side's outer face, the walls beside the engine, and where the wing stops at the door's pillar. */
export const TOR_WING = { top: 1.105, outer: TOR_SIDE.x, inner: 0.388, roll: 0.06, taper: 0.026, rear: 0.405, scuttle: 0.68, bottom: 0.655 };

/** The wheel arches' edges, from the front foot over to the back one: [z, y]. */
export const TOR_ARCH: { front: readonly (readonly [number, number])[]; rear: readonly (readonly [number, number])[] } = {
  front: [[1.458, 0.655], [1.443, 0.725], [1.428, 0.779], [1.403, 0.834], [1.365, 0.883], [1.309, 0.923], [1.229, 0.944], [1.11, 0.95], [0.996, 0.942], [0.914, 0.925], [0.849, 0.898], [0.795, 0.863], [0.746, 0.812], [0.704, 0.754], [0.672, 0.696], [0.63, 0.614], [0.621, 0.578], [0.585, 0.55]],
  rear: [[-0.7, 0.55], [-0.722, 0.575], [-0.736, 0.614], [-0.745, 0.654], [-0.77, 0.725], [-0.799, 0.783], [-0.836, 0.826], [-0.888, 0.864], [-0.966, 0.89], [-1.066, 0.901], [-1.153, 0.902], [-1.252, 0.893], [-1.339, 0.873], [-1.407, 0.841], [-1.463, 0.796], [-1.517, 0.734], [-1.56, 0.668], [-1.597, 0.608], [-1.635, 0.57], [-1.678, 0.553]],
};

/** The bonnet: from its back edge at the hinges to its rounded front, half as wide at each, and how high its middle and its edges are. It overhangs the wings' tops all round. */
export const TOR_BONNET = { back: 0.44, front: 1.405, halfBack: 0.655, halfFront: 0.445, crown: 1.21, edge: 1.17, foot: 1.112, roll: 0.03 };

/** The bulkhead's face behind the bonnet, up to the windscreen's foot, with the two vents' flaps in it, and the spare wheel lying on the bonnet. */
export const TOR_SCUTTLE = { top: 1.385, face: 0.42, vent: { x0: 0.03, x1: 0.69, y0: 1.272, y1: 1.366 } };
export const TOR_SPARE = { z: 1.0, y: 1.312 }; // forward enough that it clears the windscreen with the bonnet up (#920)

/** The windscreen's frame, bolted down on the bulkhead: the front face's foot, how far it leans back, its top under the roof, and half its width at each. */
export const TOR_SCREEN = { baseY: 1.385, baseZ: 0.334, rake: 0.483, topY: 1.768, half: 0.752, halfTop: 0.713 };
const screenH = (TOR_SCREEN.topY - TOR_SCREEN.baseY) / Math.cos(TOR_SCREEN.rake);
export const TOR_SCREEN_H = screenH;
export const TOR_SCREEN_TOP_Z = TOR_SCREEN.baseZ - screenH * Math.sin(TOR_SCREEN.rake);
/** Where the screen's raked face is at height y (z), for the door's top that shuts against its back. */
export const screenZ = (y: number): number => TOR_SCREEN.baseZ - (y - TOR_SCREEN.baseY) * Math.tan(TOR_SCREEN.rake);

/** The doors: hinged on the front edge, swinging out `open` radians; the lower half up to the capping, and the top bolted on it with its sliding glass. */
export const TOR_DOOR = {
  hinge: 0.352, rear: -0.52, y0: TOR_SIDE.foot, y1: 1.252, open: 1.25, x: TOR_SIDE.x, top: 1.772,
  glass: { y0: 1.336, y1: 1.72, front: 0.0, back: -0.47, bar: -0.205 }, glassTop: 1.72, handle: { z0: -0.437, z1: -0.338, y0: 0.925, y1: 1.05 },
};
/** The cab's sides lean in as they go up: half its width at height y, over the capping. */
export const cabX = (y: number): number => 0.77 - (y - 1.25) * 0.052;

/** The cab behind the doors: its back, how round its corners are, and the window in each corner and the sliding one between them. */
export const TOR_CAB = { rear: -0.735, corner: 0.1, top: 1.792, window: { y0: 1.342, y1: 1.718, z: -0.632, x: 0.572 }, back: { half: 0.512, y0: 1.262, y1: 1.768, glassHalf: 0.466, glass0: 1.418, glass1: 1.726 } };
/** The roof: a shallow dome with a rolled gutter round its foot (z from, z to, the gutter's height and the dome's top). */
export const TOR_ROOF = { z0: 0.158, z1: -0.758, y: 1.814, top: 1.952, w: 1.5 };

/** The tub: its floor, the boxes over the wheels (their tops and inner faces), the sides' top, the tailgate between the corner panels, and its chains' pins and how far in from its outer face they are fixed to it. */
export const TOR_TUB = { floor: 0.7, top: 1.25, front: TOR_CAB.rear, side: TOR_SIDE.in, box: 0.952, boxIn: 0.462, gateHalf: 0.462 };
export const TOR_GATE = { hingeY: 0.69, height: 0.545, half: 0.456, pinY: 1.12, chainX: 0.42, inside: 0.03 };

/** Where cargo stands in the tub (two rows of three between the wheel boxes) and the box to look at to put something in. */
export const TOR_TUB_SPOTS = [-0.23, 0.23].flatMap((x) => [-1.0, -1.28, -1.56].map((z) => ({ x, z })));
export const TOR_TUB_ROOM = { x0: -0.45, x1: 0.45, z0: TOR_END, z1: TOR_CAB.rear }; // between the boxes, from the cab to the tailgate's hinge
export const TOR_TUB_PROXY = { w: 1.4, h: 0.5, d: 1.0, y: 1.17, z: (TOR_CAB.rear + TOR_END) / 2 };

/** The fuel filler let in to the offside behind the door: its middle along, half the hole's length and the hole's foot (it goes up to the capping). */
export const TOR_FILLER = { z: -0.69, half: 0.062, y0: 1.055, y: 1.13 };

/** The tow jaw under the tail, a fixed point: every trailer's ring drops into it. */
export const TOR_HITCH = { x: 0, y: 0.56, z: -1.84 };

/** The lamps and the plates, [half across, up, radius]. */
export const TOR_LAMPS = {
  head: [0.532, 0.931, 0.079], side: [0.695, 1.018, 0.03], indicator: [0.695, 0.861, 0.034], recess: [0.428, 0.645, 0.81, 1.043], plate: [0.404, 0.746, 0.735, 1.06],
  rearIndicator: [0.768, 1.112, 0.038], tail: [0.768, 1.018, 0.042], reflector: [0.752, 0.705, 0.027], reverse: [0.64, 1.129, 0.034],
} as const;

/**
 * The dash, after the 1971 truck's (its instruments moved to the other side, as it is a left-hooker): a padded shelf the width of the cab with an open
 * parcel shelf under it, a fluted black panel with two dials ahead of the driver, leaning back by `tilt` about its foot (y, z), and the heater and the radio
 * hung underneath. The choke is on the panel's outer end and the hand throttle beside the radio, each at `knobY`, their faces at `knobZ`.
 */
export const TOR_DASH = {
  y: 1.0, z: 0.285, tilt: 0.45, panel: { x0: -0.76, x1: -0.1, y0: 0.0, y1: 0.25 },
  pad: { y: 1.379, z0: 0.17, z1: 0.41, half: 0.745 }, shelf: { x0: -0.1, x1: 0.745, lip: 1.17, floor: 1.09, z0: 0.2, z1: 0.41 },
  radio: { x: 0.24, w: 0.24, h: 0.075, y: 1.02, z0: 0.225, z1: 0.4 },
  knobX: [-0.68, 0.05], knobY: 0.97, knobZ: 0.255,
};

/** The floor's rubber, the gearbox's cover on it (its top, half its width, from the bulkhead to the seat box), and the seats' pads (carSeats.ts). */
export const TOR_FLOOR_TOP = 0.634;
const CUSHION: Pad = { w: 0.405, len: 0.45, corner: [0.03, 0.055], roll: 0.03, soft: 0.05, swell: 0.003, bow: 0.012, thick: [0.07, 0.075, 0.08], cloth: [[-0.135, 0.135]], cord: 4 };
const BACK: Pad = { w: 0.405, len: 0.42, corner: [0.03, 0.05], roll: 0.026, soft: 0.05, swell: 0.003, bow: 0.012, thick: [0.045, 0.05, 0.04], cloth: [[-0.135, 0.135]], cord: 4, footless: true };
export const TOR_CABIN = {
  tunnel: { top: 0.825, half: 0.19, from: 0.4, to: -0.05 },
  seat: { cushion: CUSHION, back: BACK, hinge: [-0.006, -0.015], lean: 0.1, below: 0.03, out: 0.035 } satisfies BoxSeat,
  pleat: 0.05, // the stitched rolls across the seats, one to the next
};
/** Where the girls' boots go on the floor (footMarks.ts). */
export const TOR_FEET: Record<string, FloorFeet> = {
  seatMid: { x: 0.28, z: 0.29, apart: 0.05, kneesOut: -0.03, kneesOver: 0.21 },
  seatLeft: { x: 0.51, z: 0.3, apart: 0.075, kneesOut: 0, kneesOver: 0.05 },
};
