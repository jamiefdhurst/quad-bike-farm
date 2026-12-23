// One hedge line laid out as numbers (#829): its leafy blocks and the boxes that are solid, so a test can check the boxes cover the leaves.
// props.ts turns these into instances and colliders. `h` is a line from `fields.hedges`: { x1, z1, dx, dz, length, gaps, height?, coarse?, alongX }.
import { HEDGE_SOLID_HALF, HEDGE_LEAF_SLACK, HEDGE_WOBBLE, blockWidth } from './hedgeSolid.ts';
import { sidePoint, hedgeOffset } from './laneHedges.ts';

const EDGE_BACK = 0.07; // m a gateway's edge block is set back from touching its gap (#1123)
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
 * `o` is { T, H, heightAt, random, blockReach (leafReach of the hedge model), bushDraws: whether to take the draws the bushes it no longer has took
 *   (below), waterAt(x, z): the water's depth there (waterAt.ts), so the hedge stops on the bank where its line runs into a stream or a pond (#1216) }.
 * Returns its blocks and solid boxes, and the point `across` m off its line `s` m along it.
 */
export function layHedge(h: HedgeLine, { T, H, heightAt, random, blockReach, bushDraws = true, waterAt = null }: {
  T: number, H: number, heightAt: At, random: () => number, blockReach: number, bushDraws?: boolean, waterAt?: At | null,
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
    const { x, z } = pointAt(s, across);
    const block = { s, across, x, z, y: heightAt(x, z) - 0.2, width, spin: random() * Math.PI * 2, tall: 0.8 + random() * 0.45 };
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
  for (const [a, b] of spans) {
    let lowest = Infinity;
    let highest = -Infinity;
    for (let s = a; s <= b; s += 2) {
      lowest = Math.min(lowest, groundAt(s));
      highest = Math.max(highest, groundAt(s));
    }
    const pieces = Math.max(1, Math.ceil((b - a) / 20), Math.ceil((highest - lowest) / 0.5));
    for (let k = 0; k < pieces; k++) {
      const pa = a + ((b - a) * k) / pieces;
      const pb = a + ((b - a) * (k + 1)) / pieces;
      const mid = pointAt((pa + pb) / 2);
      colliders.push({
        s0: pa, s1: pb, across: HEDGE_SOLID_HALF, x: mid.x, z: mid.z, y: heightAt(mid.x, mid.z) + H / 2 - 0.3, hx: h.alongX === false ? HEDGE_SOLID_HALF : (pb - pa) / 2, hy, hz: h.alongX === false ? (pb - pa) / 2 : HEDGE_SOLID_HALF,
        turn: h.alongX === null ? Math.atan2(-h.dz, h.dx) : 0,
      });
    }
  }
  return { blocks, colliders, pointAt };
}

const LANE_CHUNK = 6; // m a lane hedge's collider is at longest

/**
 * One run of a road's hedge laid out as numbers (Back Lane's and the A-road's, `laneHedgeRuns` in laneHedges.js): its leafy blocks and its solid boxes,
 * the draws from `random` in the order backLaneProps.ts has always taken them, so the farm's list of placed things (farmPlacement.js, #1187) sees what is drawn.
 * Returns its blocks, its solid boxes (`s0` to `s1` m along) and `at(s, across)`, the point on the run's line.
 */
export function layLaneHedge(road: Parameters<typeof sidePoint>[0] & Parameters<typeof hedgeOffset>[0], run: { from: number, to: number, side: number }, { T, H, heightAt, random, blockReach }: {
  T: number, H: number, heightAt: At, random: () => number, blockReach: number,
}): { blocks: HedgeBlock[], colliders: HedgeCollider[], at(s: number, across?: number): { x: number, z: number } } {
  const at = (s: number, across = 0): { x: number, z: number } => sidePoint(road, s, run.side, hedgeOffset(road, s, run.side) + across);
  const blocks: HedgeBlock[] = [];
  for (let s = run.from; s <= run.to; s += 1.1 + random() * 0.5) {
    const across = (random() - 0.5) * HEDGE_WOBBLE;
    const { x, z } = at(s, across);
    const width = blockWidth(T, random(), blockReach, across); // leaves stay within the solid part (hedgeSolid.js, #829)
    const tall = 0.8 + random() * 0.45;
    const spin = random() * Math.PI * 2;
    // A block's leaves stay inside the run, so none hangs into the gate, stile or ford at its end, past the collider (#1122). Its draws are taken all the same.
    if (s - blockReach * width < run.from || s + blockReach * width > run.to) continue;
    blocks.push({ s, across, x, z, y: heightAt(x, z) - 0.2, width, tall, spin });
  }
  // Colliders: straight boxes of at most LANE_CHUNK m along the curve, each as high as the ground under it climbs, overlapping the next by 0.2 m
  // either side so the hedge has no seam, but ending at the run's own ends, not 0.2 m into the gap beyond (#1187).
  const colliders: HedgeCollider[] = [];
  for (let s = run.from; s < run.to; s += LANE_CHUNK) {
    const e = Math.min(run.to, s + LANE_CHUNK);
    if (e - s < 0.5) continue;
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
  return { blocks, colliders, at };
}
