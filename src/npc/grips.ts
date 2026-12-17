// How a girl's hand holds each thing (#198, was TODO 307). Pure: no Three.js.
//
// Before this, a carried thing was hung from her wrist, so the handle sat where her hand joins her arm and her fingers, which reach on
// past the wrist, stuck out beside it or through it. Now each thing names where it is held (`at`, in the thing's own frame: x, y, z in
// metres from its origin, as its model is built), which way her fingers point there (`fingers`, before they curl) and which way her palm
// faces (`palm`, towards what she holds), and how far her fingers close (`curl`, radians at each finger joint). The wrist is then aimed
// so that the inside of her closed hand, a little way along the fingers and just off the palm (`HOLD`), lands on `at`
// (companionGrip.js does it on her bones).

/** Where the inside of her closed hand is from her wrist, as fractions of her hand's own size (companionGrip.js measures it). */
export const HOLD = {
  along: 0.5, // past her knuckles (the first finger bone) towards the next finger joint, as a fraction of that segment
  depth: 0.22, // off her palm towards what she holds, as a fraction of wrist to knuckles
};

/** One hand's grip on a thing: which hand, where on it, which ways her fingers and palm point, and how far her fingers close. */
export interface Grip { side: number, at: number[], fingers: number[], palm: number[], curl: number }

/** How far the inside of her closed hand is from her wrist: `reach` along her fingers, `depth` off her palm. */
export interface HoldReach { reach: number, depth: number }

const n = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * One hand: `side` 1 for her left, -1 for her right. Directions are normalised here so the table can be written loosely, and the palm
 * squared to the fingers (as a hand is), keeping the way it faces.
 */
const hand = (side: number, at: number[], fingers: number[], palm: number[], curl: number): Grip => {
  const f = n(fingers);
  const d = f[0] * palm[0] + f[1] * palm[1] + f[2] * palm[2];
  return { side, at, fingers: f, palm: n([palm[0] - f[0] * d, palm[1] - f[1] * d, palm[2] - f[2] * d]), curl };
};

/**
 * Each thing she holds, by the kind its holder uses: the `CARRY_ITEMS` kinds (carrying.js, all in her right hand, hung beside her with
 * their yaw), a mug or the flask in both hands (`cup`, `flask`: companionCupping.js, their frame turned with her, x to her left, z
 * forward), and her phone (`phone`: companionWaiting.js, x across the screen to its right, y up it, z out of the screen).
 */
export const GRIPS = {
  // The jerry can's moulded handle along the top (jerryCan.ts: the bar above the middle finger slot, 0.47 m up). It hangs with its
  // length (x) along her stride and its +z away from her: her hand outside the bar, palm in, fingers over it and curled under.
  can: { hands: [hand(-1, [0, 0.47, 0], [0, -1, 0.15], [0, 0, -1], 0.75)] },
  // The toolbox's handle along its lid (toolbox.ts), held the same way.
  toolbox: { hands: [hand(-1, [0, 0.255, 0], [0, -1, 0.15], [0, 0, -1], 0.75)] },
  // A square bale by its two strings on top, its middle the model's origin.
  squareBale: { hands: [hand(-1, [0, 0.19, 0], [0, -1, 0.2], [0, 0, -1], 0.85)] },
  // A bottle (bottleModels.ts: the oil bottle 0.235 m tall, 0.11 m along x, 0.068 m across z) round its body under the shoulder: her
  // palm on its outer face, fingers round its front (x, her forward as it hangs).
  bottle: { hands: [hand(-1, [0.025, 0.16, 0.012], [1, -0.3, 0], [0, 0, -1], 0.6)] },
  // Jump leads by the clamps, bunched in her fist.
  leads: { hands: [hand(-1, [0, 0.05, 0], [0, -1, 0.2], [0, 0, -1], 0.9)] },
  // The lunch bag by the tops of its two handles together (lunchBag.ts: 0.4 m up).
  bag: { hands: [hand(-1, [0, 0.4, 0], [0, -1, 0.15], [0, 0, -1], 0.8)] },
  // A mug by its handle (mug.ts: a half ring on +x, its hole round [0.052, 0.047]), carried with the handle to her right: her fingers
  // through it, pointing forward (the mug's -z once it is turned to her), the palm against the handle's outside, her thumb over the top.
  // The grip is on the handle's outer bar, so her knuckles stay outside the mug's rim.
  mug: { hands: [hand(-1, [0.068, 0.047, 0], [0, 0, -1], [-1, 0, 0], 0.55)] },
  // A mug in both hands to warm them: palms flat on its sides (mug.ts: 0.038 m round), fingers just round the front, so its body shows
  // between them.
  cup: {
    hands: [
      hand(1, [0.05, 0.045, -0.005], [-0.1, 0.2, 1], [-1, 0, 0], 0.25),
      hand(-1, [-0.05, 0.045, -0.005], [0.1, 0.2, 1], [1, 0, 0], 0.25),
    ],
  },
  // The flask in both hands to pour, lower down its body, the same way round a wider tube.
  flask: {
    hands: [
      hand(1, [0.042, 0.1, 0.026], [-0.15, 0.15, 1], [-1, 0, 0], 0.4),
      hand(-1, [-0.042, 0.13, 0.026], [0.15, 0.15, 1], [1, 0, 0], 0.4),
    ],
  },
  // Her phone in her right hand: its back in her palm, her fingers up it and round its far edge (so its top points on past her
  // fingers, as you hold one to read it), the thumb by the screen.
  phone: { hands: [hand(-1, [-0.012, -0.03, -0.012], [-0.7, 1, 0], [0, 0, 1], 0.35)] },
};

/** Where the inside of her closed hand is from her wrist, in metres: `reach` along her fingers and `depth` off her palm. */
export function holdOffset(palmLength: number, segment: number, hold: { along: number, depth: number } = HOLD): HoldReach {
  return { reach: palmLength + segment * hold.along, depth: palmLength * hold.depth };
}

/** Where her wrist goes, in the thing's frame (as [x, y, z]), for one hand's grip, so the inside of her closed hand is on `at`. */
export function wristFor(grip: Grip, { reach, depth }: HoldReach): number[] {
  const { at, fingers: f, palm: p } = grip;
  return [at[0] - f[0] * reach - p[0] * depth, at[1] - f[1] * reach - p[1] * depth, at[2] - f[2] * reach - p[2] * depth];
}

/** The inside of her closed hand, from where her wrist is and which ways her fingers and palm point (all [x, y, z]). */
export function holdPoint(wrist: number[], fingers: number[], palm: number[], { reach, depth }: HoldReach): number[] {
  return [0, 1, 2].map((i) => wrist[i] + fingers[i] * reach + palm[i] * depth);
}
