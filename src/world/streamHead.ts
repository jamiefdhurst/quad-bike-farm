// Where the Moor's stream rises (#1760's batch): a trickle from the spring's seep, a hand wide and a few centimetres deep, widening as it goes until it fills its channel
// some twenty metres on. Pure: hillProps.ts lays the water by it, moorProps.ts the wet earth it runs over, and moorPaint.ts the dark bed painted under it. The channel's
// own ground is as it was, full depth from the spring itself, so what runs down the middle of it has low banks of its own until it is as wide as the bed.

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** All in m, `d` being how far east of the spring. */
export const STREAM_HEAD = {
  from: 0.62, // the first of the water, under the edge of the spring's pool, running out over its lip
  shown: 0.85, // and where it shows in full
  to: 24, // the channel is full from here on
  lipTo: 1.2, // the lip has run out, and the trickle's own bed begins
  half: 0.13, // half the trickle's width where it starts
  depth: 0.075, // the trickle's height over the ground
  step: 0.5,
  banksFrom: 9, // its own low banks fade into the channel's sides from here
  banksTo: 18, // to here
};

/** The spring's pool, m: how far across it is from its middle, and how far down the slope of the ring of stones' middle that is, as the water gathers to the low side. */
export const SPRING = { radius: 0.55, down: 0.12, sides: 22 };
/** How far out the water reaches at `a` round the spring (radians, east at 0 and south a quarter on): a hollow worn by water, not a circle. */
export const springEdge = (a: number): number => SPRING.radius * (1 + 0.08 * Math.sin(2 * a + 1) + 0.05 * Math.sin(5 * a));

/** The spring's water's height about its middle `at`: level with the highest ground round its edge, so none of it stands up through the water. */
export function springLevel(heightAt: (x: number, z: number) => number, [x, z]: readonly [number, number]): number {
  let level = -Infinity;
  for (let i = 0; i < SPRING.sides; i++) {
    const a = (i / SPRING.sides) * Math.PI * 2;
    level = Math.max(level, heightAt(x + Math.cos(a) * springEdge(a), z + Math.sin(a) * springEdge(a)) + 0.045);
  }
  return level;
}

/** How high the water stands `d` m from the spring where it runs out over the pool's lip, a skin of it down the outside (moorProps.ts `springLip`, on the east); nothing past the lip. */
export function overLip(heightAt: (x: number, z: number) => number, [sx, sz]: readonly [number, number], d: number): number {
  const r = d - SPRING.down;
  const crest = springEdge(0) + 0.07;
  const foot = crest + 0.77;
  if (r > foot) return -Infinity;
  const at = (q: number): number => heightAt(sx + SPRING.down + q, sz);
  const top = springLevel(heightAt, [sx + SPRING.down, sz]) + 0.012;
  const down = smooth(crest, foot, r);
  return Math.max(top + (at(foot) - top) * down, at(r) + 0.03) + 0.014;
}

/** How wide the painted bed is `d` m from the spring, as a share of its full width. */
export const headBed = (d: number): number => 0.14 + 0.86 * smooth(1, 20, d);

/** One cross-section of the water at the head: how wide each side of its middle, how high over the ground there, how much of it shows, and how much of a rise after rain it takes. */
export interface HeadSection { half: number; depth: number; shows: number; lift: number }

/** The water `d` m from the spring, where the channel carries it `full.depth` deep and `full.half` wide each side; `bank(y)` is how far out the channel's sides are y m up. */
export function headSection(d: number, full: { half: number, depth: number }, bank: (up: number) => number): HeadSection {
  const H = STREAM_HEAD;
  const deep = smooth(8, 23, d);
  const depth = H.depth + (full.depth - H.depth) * smooth(3, 15, d); // sooner than it widens, or the drawn ground, flat between its corners, comes up through it
  const wide = smooth(1.5, 16, d);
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
