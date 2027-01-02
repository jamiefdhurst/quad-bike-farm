// One hedge line laid out as numbers (#829): its leafy blocks and the boxes that are solid, so a test can check the boxes cover the leaves.
// props.ts turns these into instances and colliders. `h` is a line from `fields.hedges`: { x1, z1, dx, dz, length, gaps, height?, coarse?, alongX }.
import { HEDGE_SOLID_HALF, HEDGE_LEAF_SLACK, HEDGE_WOBBLE, blockWidth, widestBlock } from './hedgeSolid.ts';
import { sidePoint, hedgeOffset, type HedgeRun } from './laneHedges.ts';
import { streamFor } from './propStreams.ts';

const END_ROOM = 3.5; // m past a line's end that its laying reaches: its first block a metre short of it and a block's leaves up to about 1.3 m, its box 2 m
const THIN_HALF = 0.12; // m either side of its line a box is solid where no block can stand between two gateways (#1476), as the cattle grid's wing is
const EDGE_BACK = 0.07; // m a gateway's edge block is set back from touching its gap (#1123)
const POST_HUG = 0.04; // m a block's leaves stand into a gate's gap on the line running on from its end, to the post's face 0.05 in, so no slot shows (#1476)
const WET = 0.05; // m of water that counts as in it (farmPlacement.js `waterBreak`)
const SHORE_STEP = 0.1; // m between the points a hedge's solid part is tried against the water, so it stops within that of the edge (#1216)
const COARSE_STEP = 0.5; // m between the first tries, refined to SHORE_STEP only beside water

type At = (x: number, z: number) => number;

/** A hedge line as `layHedge` reads it: a line from `fields.hedges`. */
export interface HedgeLine {
  x1: number;
  z1: number;
  dx: number;
  dz: number;
  length: number;
  gaps: Array<{ at: number, half: number, gate?: unknown }>;
  coarse?: unknown;
  alongX: boolean | null;
}

/** A leafy block of a hedge: how far along and across its line, where, how wide, its spin and how tall. */
export interface HedgeBlock { s: number; across: number; x: number; z: number; y: number; width: number; spin: number; tall: number }

/** A solid box of a hedge, from `s0` to `s1` along it, `turn` its yaw and its middle x, y, z. */
export interface HedgeCollider { s0: number; s1: number; across?: number; x: number; z: number; y: number; hx: number; hy: number; hz: number; turn: number }

/**
 * The gates' gaps on the lines that run straight on from either end of `h`, in `h`'s own metres along (#1476). A line lays its first block a metre short
 * of its start and its box two, so a gate on the next line within that of the corner (the field gate beside the drive's cattle grid) had leaves and a
 * box over it; `layHedge` keeps clear of these (`ends`).
 */
export function endGaps(h: HedgeLine, lines: readonly HedgeLine[]): HedgeLine['gaps'] {
  const ends: HedgeLine['gaps'] = [];
  const tips = (l: HedgeLine): number[][] => [[l.x1, l.z1], [l.x1 + l.dx * l.length, l.z1 + l.dz * l.length]];
  for (const o of lines) {
    if (o === h || Math.abs(o.dx * h.dz - o.dz * h.dx) > 1e-6) continue; // only a line running the same way
    if (!tips(o).some(([x, z]) => tips(h).some(([a, c]) => Math.hypot(x - a, z - c) < 0.01))) continue; // and on from one of its ends
    const along = (o.x1 - h.x1) * h.dx + (o.z1 - h.z1) * h.dz;
    const dir = o.dx * h.dx + o.dz * h.dz;
    for (const g of o.gaps) {
      const at = along + dir * g.at;
      if (g.gate && ((at < 0 && at + g.half > -END_ROOM) || (at > h.length && at - g.half < h.length + END_ROOM))) ends.push({ at, half: g.half, gate: g.gate });
    }
  }
  return ends;
}

/**
 * `o` is { T, H, heightAt, random, blockReach (leafReach of the hedge model), bushDraws: whether to take the draws the bushes it no longer has took
 *   (below), waterAt(x, z): the water's depth there (waterAt.ts), so the hedge stops on the bank where its line runs into a stream or a pond (#1216),
 *   ends: the gates on the lines running on from its ends (`endGaps`) }.
 * Returns its blocks and solid boxes, and the point `across` m off its line `s` m along it.
 */
export function layHedge(h: HedgeLine, { T, H, heightAt, random, blockReach, bushDraws = true, waterAt = null, ends = [] }: {
  T: number, H: number, heightAt: At, random: () => number, blockReach: number, bushDraws?: boolean, waterAt?: At | null, ends?: HedgeLine['gaps'],
}): { blocks: HedgeBlock[], colliders: HedgeCollider[], pointAt(s: number, across?: number): { x: number, z: number } } {
  const flip = h.dx - h.dz < 0 ? -1 : 1;
  const side = { x: -h.dz * flip, z: h.dx * flip };
  const pointAt = (s: number, across = 0): { x: number, z: number } => ({ x: h.x1 + h.dx * s + side.x * across, z: h.z1 + h.dz * s + side.z * across });
  const blocks: HedgeBlock[] = [];
  // A disc of leaves in the water, tried at its middle and eight points round its edge. One in it is left out, its draws taken all the same, so
  // no other hedge's blocks move (#1216).
  // Asked only near a half-metre try of the line's solid width that is wet: leaves stay inside that width, and water is never narrower than a metre.
  // (Only asked at all when there is water to ask.)
  const wetLine = (s: number): boolean => [-HEDGE_SOLID_HALF, 0, HEDGE_SOLID_HALF].some((a) => {
    const p = pointAt(s, a);
    return (waterAt?.(p.x, p.z) ?? 0) > WET;
  });
  const wetTries: number[] = [];
  if (waterAt) for (let s = -2.5; s <= h.length + 2.5; s += COARSE_STEP) if (wetLine(s)) wetTries.push(s);
  const wetDisc = (x: number, z: number, r: number, s: number): boolean => {
    if (!waterAt || !wetTries.some((w) => Math.abs(w - s) <= r + COARSE_STEP)) return false;
    if (waterAt(x, z) > WET) return true;
    for (let k = 0; k < 8; k++) if (waterAt(x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4)) > WET) return true;
    return false;
  };
  // A block's leaves stay out of a gateway: no nearer to its middle than the block reaches along the hedge (a gate's leaf needs room too).
  const clearOf = (g: HedgeLine['gaps'][number], width: number): number => g.half + Math.max(blockReach * width, g.gate ? 0.9 : 0);
  // The gap edges with box beyond them inside the laid stretch, each to get a block right at it (#1123): `${i}-` before gap i, `${i}+` after it.
  const open = new Set(h.gaps.flatMap((g, i) => [...(g.at - g.half > -1 ? [`${i}-`] : []), ...(g.at + g.half < h.length + 1 ? [`${i}+`] : [])]));
  for (let s = -1; s <= h.length + 1; s += h.coarse ? 2.2 + random() * 0.6 : 1.1 + random() * 0.5) {
    const across = (random() - 0.5) * HEDGE_WOBBLE;
    const width = blockWidth(T, random(), blockReach, across, h.coarse ? 1.5 : 1);
    const i = h.gaps.findIndex((g) => Math.abs(s - g.at) < clearOf(g, width));
    if (i >= 0) {
      // A step into a gateway's clearance puts its block at the gap's edge instead, first the near one, then the far, so the box either side
      // ends in leaves rather than a bare stretch of up to a step and a half (#1123). The next step goes on from there.
      const key = open.has(`${i}-`) ? `${i}-` : open.has(`${i}+`) ? `${i}+` : null;
      if (!key) continue;
      open.delete(key);
      const g = h.gaps[i];
      // Set back from touching the gap: farmPlacement.js draws a block's leaves as an octagon round its reach, about 0.1 m wider at its corners.
      const at = g.at + (key.endsWith('-') ? -1 : 1) * (clearOf(g, width) + EDGE_BACK);
      if (h.gaps.some((o) => o !== g && Math.abs(at - o.at) < clearOf(o, width))) continue; // two gateways too close for a block between
      s = at;
    }
    // A gate on the line running on from this one's end (#1476): the block stands clear of it, and the next step goes on from where this one was, so
    // no draw moves. Its leaves come up to the gate's post rather than #1123's set-back, which left a slot you could see the field through from the
    // lane: the post stands 0.05 m inside the gap's edge and the gate swings across the line, not along it, and farmPlacement.ts allows 0.05 m.
    const e = ends.find((g) => Math.abs(s - g.at) < clearOf(g, width));
    const bs = e ? e.at + (e.at < 0 ? 1 : -1) * (e.half + blockReach * width - POST_HUG) : s;
    const { x, z } = pointAt(bs, across);
    const block = { s: bs, across, x, z, y: heightAt(x, z) - 0.2, width, spin: random() * Math.PI * 2, tall: 0.8 + random() * 0.45 };
    if (!wetDisc(x, z, blockReach * width, s)) blocks.push(block);
    // The hedges had a bush in about a third of their blocks until #1124 dropped them: capped to stay inside the solid part (#829), every one was
    // hidden in the blocks. Its draws are still taken and thrown away, as the builder's stream runs on through every hedge and a draw dropped here
    // would move every block after it. A bush took its chance, where it stood across and along, and its height; then its turn, but only where
    // it stood clear of a gateway by its reach and 0.3 m. Every bush was cut to the height that brought its reach to the solid part and a hand
    // (the bush model's reach, 0.95 m a metre of height, was over that at its least height of 2.3 m), so the reach is that, less how far across.
    // (farmPlacement.ts once laid them with a stand-in reach of 0.5 when given no models, which didn't always cap; it now lays what the game does.)
    if (bushDraws && !h.coarse && random() < 0.3) {
      const off = (random() - 0.5) * T * 0.8;
      const bs = s + (random() - 0.5);
      random(); // its height
      if (!h.gaps.some((g) => Math.abs(bs - g.at) < g.half + (HEDGE_SOLID_HALF + HEDGE_LEAF_SLACK - Math.abs(off)) + 0.3)) random(); // its turn
    }
  }

  // Colliders: boxes between the gaps, at most 20 m long and shorter where the ground climbs (the hill's), so they follow it to within about half
  // a metre. They are `HEDGE_SOLID_HALF` either side of the line. A hedge along x or z gets a box square to the axes; a slanted one a turned box.
  const hy = H / 2 + 0.5;
  const cuts = [-2, ...h.gaps.flatMap((g) => [g.at - g.half, g.at + g.half]).sort((a, b) => a - b), h.length + 2];
  const groundAt = (s: number): number => {
    const p = pointAt(s);
    return heightAt(p.x, p.z);
  };
  // Where the line runs into water the solid part stops at its edge: each stretch between gaps is split into its dry runs, a run being dry across
  // the whole solid thickness, and a run shorter than half a metre is dropped (#1216).
  const wetAt = (s: number): boolean => !!waterAt && wetLine(s); // used only as `!wetAt(s)`
  const spans: Array<[number, number]> = [];
  for (let i = 0; i < cuts.length; i += 2) {
    if (!waterAt) {
      spans.push([cuts[i], cuts[i + 1]]);
      continue;
    }
    // Tried every half metre, and every SHORE_STEP only between two of those where either is wet, so a dry hedge costs a fifth as many asks
    // (the water is never narrower than a metre).
    const a = cuts[i];
    const b = cuts[i + 1];
    const n = Math.ceil((b - a) / COARSE_STEP);
    const at = (k: number): number => (k === n ? b : a + ((b - a) * k) / n);
    const samples = [{ s: a, dry: !wetAt(a) }];
    for (let k = 1; k <= n; k++) {
      const next = { s: at(k), dry: !wetAt(at(k)) };
      const prev = samples[samples.length - 1];
      if (!prev.dry || !next.dry) {
        const m = Math.ceil((next.s - prev.s) / SHORE_STEP);
        for (let j = 1; j < m; j++) {
          const s = prev.s + ((next.s - prev.s) * j) / m;
          samples.push({ s, dry: !wetAt(s) });
        }
      }
      samples.push(next);
    }
    let from: number | null = null;
    samples.forEach(({ s, dry }, k) => {
      if (dry && from === null) from = s;
      const last = k === samples.length - 1;
      if ((!dry || last) && from !== null) {
        const to = dry ? s : samples[k - 1].s; // the last dry sample
        if (to - from >= 0.5 || (from === a && to === b)) spans.push([from, to]); // a whole stretch is kept, however short
        from = null;
      }
    });
  }
  const colliders: HedgeCollider[] = [];
  // A stretch between two gateways too short for a block (under half a metre, as where the drive's mouth meets the field gate beside its grid) has no
  // leaves, so its box is only a post's thickness: it closes the line without standing a hedge's width out where nothing grows (#1476).
  const thin = (a: number, b: number): boolean => b - a < 0.5 && a > -2 && b < h.length + 2;
  for (const [a, b] of spans) {
    let lowest = Infinity;
    let highest = -Infinity;
    for (let s = a; s <= b; s += 2) {
      lowest = Math.min(lowest, groundAt(s));
      highest = Math.max(highest, groundAt(s));
    }
    const pieces = Math.max(1, Math.ceil((b - a) / 20), Math.ceil((highest - lowest) / 0.5));
    for (let k = 0; k < pieces; k++) colliders.push(boxOf(a + ((b - a) * k) / pieces, a + ((b - a) * (k + 1)) / pieces, thin(a, b) ? THIN_HALF : HEDGE_SOLID_HALF));
  }
  function boxOf(pa: number, pb: number, half = HEDGE_SOLID_HALF): HedgeCollider {
    const mid = pointAt((pa + pb) / 2);
    return {
      s0: pa, s1: pb, across: half, x: mid.x, z: mid.z, y: heightAt(mid.x, mid.z) + H / 2 - 0.3, hx: h.alongX === false ? half : (pb - pa) / 2, hy, hz: h.alongX === false ? (pb - pa) / 2 : half,
      turn: h.alongX === null ? Math.atan2(-h.dz, h.dx) : 0,
    };
  }
  // Clear of a gate on the line running on from either end (#1476): the box over it is cut back to the gap's edge, the rest stand as they were.
  const cut = (c: HedgeCollider): HedgeCollider[] => {
    let [s0, s1] = [c.s0, c.s1];
    for (const g of ends) {
      if (g.at < 0 && s0 < g.at + g.half) s0 = g.at + g.half;
      if (g.at > h.length && s1 > g.at - g.half) s1 = g.at - g.half;
    }
    return s1 <= s0 ? [] : s0 === c.s0 && s1 === c.s1 ? [c] : [boxOf(s0, s1)];
  };
  return { blocks, colliders: ends.length ? colliders.flatMap(cut) : colliders, pointAt };
}

const END_OPEN = 0.25; // m of a lane hedge's end at a gate that may have no dealt block's leaves over it before one more stands there (#1748)
const END_BACK = 0.1; // m that block's leaves keep back from the run's end, which the leaves into the post cover
const END_PAST = 0.02; // m past the run's end that the gate's post's hedge-side face is (lanePlaces.ts: a post 0.24 m wide, 0.1 m in from the gap's edge)
const END_TALL = 0.86; // of the hedge's height that the leaves into the post stand, cut a little lower where they are trimmed off the gate
const LANE_CHUNK = 6; // m a lane hedge's collider is at longest
const LANE_BOW = 0.2; // m the hedge's line may stand off its collider's middle before the collider is laid in shorter pieces (#1751)
const LANE_STEP = [1.1, 0.5]; // m from one of a lane hedge's blocks to the next on a straight: the least, and how much more it may be
const LANE_SLACK = 0.1; // m more than that two may be along a gentle bend before one more stands between them

/**
 * One run of a road's hedge laid out as numbers (Back Lane's and the A-road's, `laneHedgeRuns` in laneHedges.js): its leafy blocks and its solid boxes,
 * the draws from `random` in the order backLaneProps.ts has always taken them, so the farm's list of placed things (farmPlacement.js, #1187) sees what is drawn.
 * Its blocks are dealt along the road, and where its own line is the longer, swinging out round a passing place or round the outside of a bend, one more stands
 * between any two that would be further apart along it than on a straight (#1751), from a stream of its own so every other stands where it was dealt. A road
 * with no passing places (the A-road) has none such: its bends are too gentle to open its hedge.
 * Where an end of the run is at a gate (`posts`, #1748) the hedge runs into the gate's post, drawn and solid: a block stands right up to the run's end where the dealt
 * ones stop short of it, from a stream of its own, and `ends` has the leaves carried on into the post itself (`postLeaves`, as at the farm's own gates).
 * Returns its blocks, its solid boxes (`s0` to `s1` m along), its `ends` and `at(s, across)`, the point on the run's line.
 */
export function layLaneHedge(road: Parameters<typeof sidePoint>[0] & Parameters<typeof hedgeOffset>[0], run: HedgeRun, { T, H, heightAt, random: dealt, blockReach }: {
  T: number, H: number, heightAt: At, random: () => number, blockReach: number,
}): { blocks: HedgeBlock[], colliders: HedgeCollider[], ends: LaneHedgeEnd[], at(s: number, across?: number): { x: number, z: number } } {
  const at = (s: number, across = 0): { x: number, z: number } => sidePoint(road, s, run.side, hedgeOffset(road, s, run.side) + across);
  const blocks: HedgeBlock[] = [];
  const [least, more] = LANE_STEP;
  const block = (s: number, from: () => number): HedgeBlock => {
    const across = (from() - 0.5) * HEDGE_WOBBLE;
    const { x, z } = at(s, across);
    const width = blockWidth(T, from(), blockReach, across); // leaves stay within the solid part (hedgeSolid.js, #829)
    const tall = 0.8 + from() * 0.45;
    const spin = from() * Math.PI * 2;
    return { s, across, x, z, y: heightAt(x, z) - 0.2, width, tall, spin };
  };
  let random = dealt;
  if (run.grown) { // hedge where there was none (#1760): what stood in its place was dealt these, so what comes after is dealt as it was
    for (let s = run.grown.from; s <= run.grown.to; s += least + dealt() * more) block(s, dealt);
    random = streamFor('laneHedgeGrown:' + run.side + ':' + run.from.toFixed(1));
  }
  const between = streamFor('laneHedgeSwing:' + run.side + ':' + run.from.toFixed(1));
  for (let s = run.from; s <= run.to; s += least + random() * more) {
    const next = block(s, random);
    // A block's leaves stay inside the run, so none hangs into the gate, stile or ford at its end, past the collider (#1122). Its draws are taken all the same.
    if (s - blockReach * next.width < run.from || s + blockReach * next.width > run.to) continue;
    const last = blocks[blocks.length - 1];
    if (road.bays.length && last && s - last.s <= least + more && lineLength(at, last.s, s) > least + more + LANE_SLACK) blocks.push(block((last.s + s) / 2, between));
    blocks.push(next);
  }
  const ends: LaneHedgeEnd[] = [];
  for (const which of ['from', 'to'] as const) {
    if (!run.posts?.[which]) continue;
    const own = streamFor('laneHedgeEnd:' + run.side + ':' + run[which].toFixed(1));
    const dir = which === 'from' ? 1 : -1; // into the hedge
    const end = run[which];
    const last = which === 'from' ? blocks[0] : blocks[blocks.length - 1];
    const open = last ? (last.s - end) * dir - blockReach * last.width : Infinity;
    if (open > END_OPEN) {
      const b = block(end, own);
      const s = end + dir * (blockReach * b.width + END_BACK);
      const p = at(s, b.across);
      const filled = { ...b, s, x: p.x, z: p.z, y: heightAt(p.x, p.z) - 0.2 };
      if (which === 'from') blocks.unshift(filled);
      else blocks.push(filled);
    }
    // The post stands across the run's end, its far face END_PAST into the hedge.
    const [face, on] = [at(end + dir * END_PAST), at(end + dir * (END_PAST + 1))];
    const len = Math.hypot(on.x - face.x, on.z - face.z);
    const leaves = postLeaves(face, { x: (on.x - face.x) / len, z: (on.z - face.z) / len }, blockReach, T);
    ends.push({ ...leaves, s: end, face, y: Math.min(heightAt(face.x, face.z), heightAt(leaves.x, leaves.z)) - 0.2, tall: END_TALL * (0.94 + own() * 0.12) });
  }
  // Colliders: straight boxes of at most LANE_CHUNK m along the curve, shorter where it bends away from them (`pieces`), each as high as the ground under it
  // climbs, overlapping the next by 0.2 m either side so the hedge has no seam, but ending at the run's own ends, not 0.2 m into the gap beyond (#1187).
  const colliders: HedgeCollider[] = [];
  for (const [s, e] of pieces(at, run)) {
    const s0 = Math.max(run.from, s - 0.2);
    const s1 = Math.min(run.to, e + 0.2);
    const a = at(s0);
    const b = at(s1);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const lo = Math.min(heightAt(a.x, a.z), heightAt(mid.x, mid.z), heightAt(b.x, b.z));
    const hi = Math.max(heightAt(a.x, a.z), heightAt(mid.x, mid.z), heightAt(b.x, b.z));
    colliders.push({ s0, s1, x: mid.x, z: mid.z, y: (lo + hi) / 2 + H / 2 - 0.3, hx: len / 2, hy: (hi - lo) / 2 + H / 2, hz: HEDGE_SOLID_HALF, turn: Math.atan2(-(b.z - a.z), b.x - a.x) });
  }
  return { blocks, colliders, ends, at };
}

type OnLine = (s: number) => { x: number, z: number };

/** m along a hedge's own line from `a` to `b` m along its road, by quarters. */
function lineLength(at: OnLine, a: number, b: number): number {
  const p = [0, 0.25, 0.5, 0.75, 1].map((t) => at(a + (b - a) * t));
  return p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q.x - p[i].x, q.z - p[i].z), 0);
}

/** The stretches, [from, to] m along, a lane hedge's run is solid in: LANE_CHUNK m each, in two or three where its line bows more than LANE_BOW m off the straight between their ends. */
function pieces(at: OnLine, run: HedgeRun): Array<[number, number]> {
  const bow = (a: number, b: number): number => {
    const [p, q] = [at(a), at(b)];
    const len = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    return Math.max(...[1, 2, 3, 4, 5].map((i) => {
      const m = at(a + ((b - a) * i) / 6);
      return Math.abs((m.x - p.x) * (q.z - p.z) - (m.z - p.z) * (q.x - p.x)) / len;
    }));
  };
  const out: Array<[number, number]> = [];
  for (let s = run.from; s < run.to; s += LANE_CHUNK) {
    let e = Math.min(run.to, s + LANE_CHUNK);
    if (e - s < 0.5) continue;
    if (run.posts?.to && run.to - e < 0.5) e = run.to; // a last bit too short for a box of its own goes with the one before, so it is solid up to the gate's post (#1748)
    const split = (n: number): Array<[number, number]> => Array.from({ length: n }, (_, i) => [s + ((e - s) * i) / n, s + ((e - s) * (i + 1)) / n]);
    out.push(...(split(1).every(([a, b]) => bow(a, b) <= LANE_BOW) ? split(1) : split(2).every(([a, b]) => bow(a, b) <= LANE_BOW) ? split(2) : split(3)));
  }
  return out;
}

const BOARD_RUN = 0.6; // m a gate post's boards run into the hedge from its face (#1476)
const BOARD_INTO = 0.03; // m they start inside the post's face, nailed to it, so no seam of light shows between them
const BOARD_TALL = 0.25; // m each board's height, edge to edge with the next, close-boarded, so no field shows between them
const BOARD_FIRST = 0.03; // m the lowest board's foot stands off the post's ground, the grass hiding the rest
const BOARD_COUNT = 7; // boards, up to 1.78 m, just under the post's top, under the leaves carried to it
export const BOARD_THICK = 0.035; // m each board's thickness across the hedge

/** A lane hedge's leaves carried into a gate's post (#1748): `postLeaves` of them, the run's end `s` they are at, the post's `face`, the foot they stand on and their height, of the hedge's. */
export interface LaneHedgeEnd extends PostLeaves { s: number; face: { x: number, z: number }; y: number; tall: number }

/** A gate post's hedge-side face, the way along the line into the hedge and `ground`, the height the post stands on. */
export interface PostFace { face: { x: number, z: number }; into: { x: number, z: number }; ground: number }

/**
 * The cattle grid field gate's far post (#1476): its hedge-side face (its posts are 0.3 m, props.ts `buildSteelGate`), the way along the line
 * into the hedge, and the post's own ground, the gate's middle, where `buildSteelGate` stands both posts: the boards and leaves matched to the
 * post's top stand there too, not on the ground under themselves, which rises 0.1 m towards the hedge and stood the boards 0.2 m over it.
 */
export function bypassPostFace(road: { z?: number, bypass?: { x: number, z: number, width: number } | null }, heightAt: (x: number, z: number) => number): PostFace | null {
  const b = road.bypass;
  if (!b) return null;
  const into = Math.sign(b.z - (road.z ?? b.z)) || 1;
  return { face: { x: b.x, z: b.z + into * (b.width / 2 + 0.3) }, into: { x: 0, z: into }, ground: heightAt(b.x, b.z) };
}

/** A board nailed from a gate's post into the hedge's end: its middle along the line `x`, `z`, height `y` above the post's ground, length and height. */
export interface PostBoard { x: number; z: number; y: number; run: number; tall: number }

/**
 * Boards closing the slot between a gate's post and the hedge's end (#1476): a hedge's own leaves, cut and stood into the post, still thinned to
 * nothing at its face and left the field showing from the lane, so a farmer's patch of boards runs from the post's face (`x`, `z`) along the line
 * `into` the hedge, the leaves round and over them.
 */
export function postBoards(face: { x: number, z: number }, into: { x: number, z: number }): PostBoard[] {
  const mid = BOARD_RUN / 2 - BOARD_INTO;
  return Array.from({ length: BOARD_COUNT }, (_, i) => ({
    x: face.x + into.x * mid, z: face.z + into.z * mid, y: BOARD_FIRST + i * BOARD_TALL + BOARD_TALL / 2, run: BOARD_RUN, tall: BOARD_TALL,
  }));
}

export const POST_TOP = 1.8; // m a steel gate's timber post's top stands off its ground: its 2.1 m stands with its middle at 0.75 (kits/gates.ts `squarePost`)
const LEAVES_DEEP = 1.0; // m along the line the leaf block over a gate post's boards runs
// The near 0.14 of the hedge model's depth is only loose tips (5% of its points, public/models/hedge.glb), so the leaves read from there: that is
// set 0.05 m off the post's face, a sliver of board showing, and the tips go into the timber, still 0.2 m clear of its gap side.
export const LEAVES_THIN = 0.14;
const LEAVES_OFF_POST = 0.05; // m off the post's face where its leaves read
/** A hedge block carried over a gate post's boards: its middle `x`, `z`, its `spin`, `width` across the line, `deep` along it and `top` above the post's ground. */
export interface PostLeaves { x: number; z: number; spin: number; width: number; deep: number; top: number }

/**
 * The hedge's own leaves carried forward over the outer half of a gate post's boards and up to the post's top (#1476), so the boards' far ends
 * sit in the leaves and no sky shows over them: one block of the hedge model, `reach` its leaves' reach (hedgeSolid.ts `leafReach`), set along
 * `into` from the post's face so its leaves read from just off the face and its tips end in the timber, never in its gap, and no wider than a
 * hedge block may be (`T`). The hedge model is centred along its depth, so its near tips are half `deep` short of the middle.
 */
export function postLeaves(face: { x: number, z: number }, into: { x: number, z: number }, reach: number, T: number): PostLeaves {
  const mid = LEAVES_DEEP * (0.5 - LEAVES_THIN) + LEAVES_OFF_POST;
  return { x: face.x + into.x * mid, z: face.z + into.z * mid, spin: Math.atan2(into.x, into.z), width: Math.min(T, widestBlock(reach, 0)), deep: LEAVES_DEEP, top: POST_TOP };
}
