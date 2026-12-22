// The ruts worn along a track, dealt from the farm's seed (#833). Jamie found the Home Loop's painted as two stripes the same width, darkness and
// gap all the way round, which read as a tiled texture at speed; the green lane's were the same. Real ones wander: a quad's wheels are about 1 m
// apart and a tractor's 1.5 to 1.8 m, so the pair's gap changes; they deepen in the wet and fade where the ground is hard; one wheel runs dry on
// the high side for a stretch; and now and then another vehicle's line cuts across them. Pure numbers: groundTexture.ts paints them.

import { stream } from '../core/random.ts';
import type { Random } from '../core/saveData.ts';

/**
 * How the ruts are dealt. Not tunables: they are painted into the ground once, as each tile is painted, so a slider would change nothing you
 * could see until the farm was loaded again.
 */
export const RUT_SHAPE = {
  knotMin: 10, // metres between the points where the pair changes its line, gap, depth and width, at least: a wheel can't swing in less
  knotMax: 24, // and at most
  wander: 0.3, // how far either side of the track's middle the pair may run (m), as far as the track has room
  gapMin: 1.05, // from one wheel line's middle to the other's (m): a quad's about 1 m
  gapMax: 1.75, // a tractor's 1.5 to 1.8 m
  depthMin: 0.55, // the shallowest a worn wheel line is, where 1 is the deepest
  widthMin: 0.3, // a wheel line's width (m), at least
  widthMax: 0.6, // and at most
  dryEvery: [30, 80], // metres from one stretch where a wheel runs dry to the next
  dryLength: [6, 18], // how long such a stretch is (m)
  crossEvery: [40, 110], // metres from one place another vehicle's line crosses the pair to the next
  crossLength: [7, 16], // how long its crossing is (m)
  wobbleStep: 4, // metres between the small wobbles of each line
  wobble: 0.03, // how far a line wobbles either way (m): more zigzags down a lane seen end on
} as const;

/** Where the pair is at a knot: its middle across the track, its gap, each wheel line's depth (0 dry to 1) and width, and the crown's grass (0 bare to 1). */
export interface RutKnot { s: number; centre: number; gap: number; depth: [number, number]; width: [number, number]; crown: number }
/** A stretch where wheel `wheel` (0 the one at `centre - gap / 2`, 1 the other) runs dry. */
export interface RutDry { s: number; length: number; wheel: 0 | 1 }
/** Another vehicle's pair, sliding across the main one from `from` to `to` (metres from its middle) over `length` metres from `s`. */
export interface RutCrossing { s: number; length: number; from: number; to: number; gap: number; depth: number; width: number }

/** The ruts of one track, dealt once: see `rutLine`. */
export interface RutLine {
  length: number;
  closed: boolean;
  knots: RutKnot[];
  dry: RutDry[];
  crossings: RutCrossing[];
  wobble: Float32Array; // each wheel line's wobble every `wobbleStep` metres, the two lines' in turn
  wobbleStep: number; // about RUT_SHAPE.wobbleStep, a whole number of them to the track's length
}

/** One wheel line where it is: `off` metres across the track from its middle (to the left of the way along), its depth 0..1 and its width. */
export interface RutWheel { off: number; depth: number; width: number }
/** The pair at one point along the track. */
export interface RutsHere { centre: number; gap: number; wheels: [RutWheel, RutWheel]; crown: number }

const between = (random: Random, [lo, hi]: readonly [number, number]): number => lo + random() * (hi - lo);
const ease = (t: number): number => t * t * (3 - 2 * t);

/**
 * The ruts along a track `length` metres long, dealt from `random`. `closed` for a loop, whose ruts at its end run on into those at its start;
 * `room` is the track's half width, so the pair keeps inside it.
 */
export function rutLine(random: Random, length: number, { closed = false, room = 2 }: { closed?: boolean, room?: number } = {}): RutLine {
  const R = RUT_SHAPE;
  const knots: RutKnot[] = [];
  for (let s = 0; s < length; s += between(random, [R.knotMin, R.knotMax])) {
    const gap = R.gapMin + random() * (R.gapMax - R.gapMin);
    const reach = Math.max(0, Math.min(R.wander, room - gap / 2 - R.widthMax / 2 - 0.15));
    knots.push({
      s,
      centre: (random() * 2 - 1) * reach,
      gap,
      depth: [R.depthMin + random() * (1 - R.depthMin), R.depthMin + random() * (1 - R.depthMin)],
      width: [between(random, [R.widthMin, R.widthMax]), between(random, [R.widthMin, R.widthMax])],
      crown: random(),
    });
  }
  const dry: RutDry[] = [];
  for (let s = between(random, [5, R.dryEvery[0]]); s < length - R.dryLength[0]; s += between(random, R.dryEvery)) {
    const run = between(random, R.dryLength);
    const wheel = random() < 0.5 ? 0 : 1;
    if (s + run < length) dry.push({ s, length: run, wheel }); // ending before the track does, so a loop's end runs into its start
  }
  const crossings: RutCrossing[] = [];
  for (let s = between(random, [10, R.crossEvery[0]]); s < length - R.crossLength[1]; s += between(random, R.crossEvery)) {
    const side = random() < 0.5 ? -1 : 1;
    const gap = R.gapMin + random() * (R.gapMax - R.gapMin);
    crossings.push({ s, length: between(random, R.crossLength), from: side * gap * (0.55 + random() * 0.35), to: -side * gap * (0.55 + random() * 0.35), gap, depth: 0.35 + random() * 0.3, width: between(random, [R.widthMin, 0.45]) });
  }
  // A whole number of wobbles, so a loop's last runs into its first with no step.
  const count = Math.max(1, Math.round(length / R.wobbleStep));
  const wobble = new Float32Array(2 * (count + 1));
  for (let i = 0; i < wobble.length; i++) wobble[i] = (random() * 2 - 1) * R.wobble;
  return { length, closed, knots, dry, crossings, wobble, wobbleStep: length / count };
}

/** The index of the last knot at or before `s`. */
function knotBefore(knots: RutKnot[], s: number): number {
  let lo = 0;
  let hi = knots.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (knots[mid].s <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** 0..1 how far into a stretch from `s0` `length` long the point `s` is, easing up over its first and last quarter. */
function plateau(s: number, s0: number, length: number): number {
  const t = (s - s0) / length;
  if (t <= 0 || t >= 1) return 0;
  return ease(Math.min(1, t * 4, (1 - t) * 4));
}

/** A wheel line's wobble at `s`: between its two nearest wobbles. */
function wobbleAt(line: RutLine, wheel: number, s: number): number {
  const count = line.wobble.length / 2 - 1;
  const f = s / line.wobbleStep;
  const i = Math.floor(f);
  const t = ease(f - i);
  const at = (k: number): number => line.wobble[2 * (line.closed ? ((k % count) + count) % count : Math.max(0, Math.min(count, k))) + wheel];
  return at(i) + (at(i + 1) - at(i)) * t;
}

/** The pair `s` metres along the track. */
export function rutsAt(line: RutLine, s: number): RutsHere {
  const { knots, length, closed } = line;
  const at = closed ? ((s % length) + length) % length : Math.max(0, Math.min(length, s));
  const i = knotBefore(knots, at);
  const a = knots[i];
  const last = i === knots.length - 1;
  const b = last ? (closed ? { ...knots[0], s: length } : a) : knots[i + 1];
  const t = b.s > a.s ? ease((at - a.s) / (b.s - a.s)) : 0;
  const mix = (p: number, q: number): number => p + (q - p) * t;
  const centre = mix(a.centre, b.centre);
  const gap = mix(a.gap, b.gap);
  const depth = [mix(a.depth[0], b.depth[0]), mix(a.depth[1], b.depth[1])];
  for (const d of line.dry) depth[d.wheel] *= 1 - 0.9 * plateau(at, d.s, d.length);
  const wheel = (k: 0 | 1): RutWheel => ({ off: centre + (k ? 1 : -1) * gap / 2 + wobbleAt(line, k, at), depth: depth[k], width: mix(a.width[k], b.width[k]) });
  return { centre, gap, wheels: [wheel(0), wheel(1)], crown: mix(a.crown, b.crown) };
}

/** Another vehicle's pair crossing the main one `s` metres along, or null where none does. */
export function crossingAt(line: RutLine, s: number): [RutWheel, RutWheel] | null {
  for (const c of line.crossings) {
    if (s <= c.s || s >= c.s + c.length) continue;
    const t = (s - c.s) / c.length;
    const middle = rutsAt(line, s).centre + c.from + (c.to - c.from) * ease(t);
    const depth = c.depth * Math.sin(Math.PI * t) ** 0.5;
    return [{ off: middle - c.gap / 2, depth, width: c.width }, { off: middle + c.gap / 2, depth, width: c.width }];
  }
  return null;
}

/** What the layout holds of the farm's ruts: the farm's seed they are dealt from, as the ground is painted where no game is to hand. */
export interface RutsDealt { rutSeed: number }

/** The seed of the ruts of a layout no farm has dealt (the tests, the tools that build the farm without a game): the same every time. */
export const UNDEALT_RUT_SEED = 833;

/** The layout with this farm's seed in it for its tracks' ruts (the farm's seed keeps them the same day after day). */
export function dealRuts<L extends object>(layout: L, farmSeed: number): L & RutsDealt {
  return { ...layout, rutSeed: farmSeed };
}

/** The ruts of track `id` (`loop`, `lane` or a road's id) on the farm of `rutSeed` (`dealRuts`), each track's a stream of its own. */
export function trackRuts(rutSeed: number | null | undefined, id: string, length: number, opts?: { closed?: boolean, room?: number }): RutLine {
  return rutLine(stream(rutSeed ?? UNDEALT_RUT_SEED, 'trackRuts', id), length, opts);
}
