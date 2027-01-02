// Where the Moor's stream rises (#1760's batch): a trickle from the spring's seep, a hand wide and a few centimetres deep, widening as it goes until it fills its channel
// some fourteen metres on. Pure: hillProps.ts lays the water by it, moorProps.ts the wet earth it runs over, and moorPaint.ts the dark bed painted under it. The channel's
// own ground is as it was, full depth from the spring itself, so what runs down the middle of it has low banks of its own until it is as wide as the bed.

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** All in m, `d` being how far east of the spring. */
export const STREAM_HEAD = {
  from: 1.35, // the first of the water, on the spring's lip
  shown: 2.4, // and where it shows in full
  to: 16, // the channel is full from here on
  half: 0.13, // half the trickle's width where it starts
  depth: 0.075, // the trickle's height over the ground
  step: 0.5,
  banksFrom: 4.5, // its own low banks sink into the bed from here
  banksTo: 8, // to here
};

/** How wide the painted bed is `d` m from the spring, as a share of its full width. */
export const headBed = (d: number): number => 0.14 + 0.86 * smooth(1, 13, d);

/** One cross-section of the water at the head: how wide each side of its middle, how high over the ground there, how much of it shows, and how much of a rise after rain it takes. */
export interface HeadSection { half: number; depth: number; shows: number; lift: number }

/** The water `d` m from the spring, where the channel carries it `full.depth` deep and `full.half` wide each side; `bank(y)` is how far out the channel's sides are y m up. */
export function headSection(d: number, full: { half: number, depth: number }, bank: (up: number) => number): HeadSection {
  const H = STREAM_HEAD;
  const deep = smooth(4, 14, d);
  const depth = H.depth + (full.depth - H.depth) * deep;
  const wide = smooth(1.5, 8, d);
  const out = Math.min(full.half, bank(depth) + 0.05);
  const filled = out + (full.half - out) * deep;
  const wander = 1 + 0.16 * Math.sin(d * 2.3) * (1 - wide); // no trickle keeps one width
  return { half: (H.half + (filled - H.half) * wide) * wander, depth, shows: smooth(H.from, H.shown, d), lift: deep * deep };
}

/** How high the ground stands over the bed's middle at x, looked for outwards: m out to where it is `up` m higher, at most `most`. */
export const bankAt = (heightAt: (x: number, z: number) => number, x: number, z: number, most: number) => (up: number): number => {
  const bed = heightAt(x, z);
  let was = 0;
  for (let r = 0.1; r < most; r += 0.1) {
    const rise = Math.min(heightAt(x, z - r), heightAt(x, z + r)) - bed;
    if (rise > up) return r - 0.1 * ((rise - up) / (rise - was)); // between the two looked at, or the water's edge goes along in steps
    was = rise;
  }
  return most;
};
