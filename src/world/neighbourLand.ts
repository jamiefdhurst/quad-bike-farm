// The neighbour's land across the lane (layout.neighbourLand, #569): her fields, their hedges, her cows, the gates in her gaps and the troughs and ring
// feeders by them (#1490). Pure: no Three.js. Her hedges are leafy blocks near and plain strips far (the farm's own, hedgeFar.ts), with a collider along
// each stretch (so you can't ride through them) and a gate in every gap her track doesn't go through (`landGateways`); the ground's tones and the dark line along each hedge are patchwork.ts `landColor`.

import { HEDGE_SOLID_HALF, HEDGE_WOBBLE } from './hedgeSolid.ts';
import type { KitThing } from './yardPlaces.ts';

/** One of her hedge lines: along `axis` at `at`, from `from` to `to`, with its gaps `[a, b]`; `own` if its leaves are dealt from a stream of their own (#1520). */
export interface LandLine { axis: string; at: number; from: number; to: number; gaps: number[][]; own?: boolean }
/** One of her fields. */
export interface LandField { name: string; minX: number; maxX: number; minZ: number; maxZ: number }
/** A field's water trough (turned `yaw`, 0 lying along x) and its ring feeder (#1490). */
export interface LandStock { field: string; trough: { x: number; z: number; yaw: number }; feeder: { x: number; z: number } }
/** Her land as the layout has it (`layout.neighbourLand`): `open` is the middle of each gap whose gate is tied open. */
export interface NeighbourLand {
  hedge: { width: number }; lines: LandLine[]; fields: LandField[]; gate?: { x: number; z: number; width: number } | null;
  open?: Array<{ x: number; z: number }>; stock?: LandStock[];
}
/** What her gateways are worked out from: her land, the roads (her track among them) and the lane's own field gateways. */
export interface LandGatewayLayout {
  neighbourLand?: Pick<NeighbourLand, 'lines' | 'gate' | 'open'> | null;
  roads?: ReadonlyArray<{ points: number[][] }> | null;
  laneFittings?: { gateways: ReadonlyArray<{ x: number; z: number }> } | null;
}
/**
 * A gap in one of her hedges: its middle, the way its hedge runs (`axis` 'x' stands at one x and runs along z), its width, and what is in it: a `track`,
 * her working `north` field gate (neighbourLandProps.ts), the `lane`'s own gateway (laneFittingsProps.ts) or a `field` gate, scenery, shut or tied `open`.
 */
export interface LandGateway { x: number; z: number; axis: string; width: number; kind: 'track' | 'north' | 'lane' | 'field'; open: boolean }
/** A hedge stretch's box, before its corners are known. */
interface StretchBox { axis: string; at: number; from: number; to: number; x: number; z: number; hx: number; hz: number; hw: number; gapBefore: boolean; gapAfter: boolean; own?: boolean }
/** A hedge stretch of her land (`hedgeStretches`). */
export interface LandStretch extends StretchBox { cornerBefore: boolean; cornerAfter: boolean; pastBefore: number; pastAfter: number }
/** A leafy block along a stretch (`layLandStretch`). */
export interface LandBlock { t: number; across: number; width: number; tall: number; spin: number }

/** The stretches of one line between its gaps: [{ from, to }] along its axis, in order, none shorter than a metre. */
export function stretchesOf(line: Pick<LandLine, 'from' | 'to' | 'gaps'>): Array<{ from: number; to: number }> {
  const gaps = [...line.gaps].sort((a, b) => a[0] - b[0]);
  const out: Array<{ from: number; to: number }> = [];
  let from = line.from;
  for (const [a, b] of gaps) {
    if (a - from >= 1) out.push({ from, to: a });
    from = Math.max(from, b);
  }
  if (line.to - from >= 1) out.push({ from, to: line.to });
  return out;
}

/**
 * Every hedge stretch of her land: { axis, at, from, to, x, z, hx, hz, hw, gapBefore, gapAfter, cornerBefore, cornerAfter }, the box that is its
 * collider (`hw` m either side of its line) as well as where it runs. At each end it stops at a gap, at a corner (its line's end inside another
 * stretch's box) or free (its line's end, with nothing beyond, as the lane's hedge at the village).
 */
export function hedgeStretches(land: Pick<NeighbourLand, 'hedge' | 'lines'>): LandStretch[] {
  const hw = Math.max(land.hedge.width / 2, HEDGE_SOLID_HALF); // solid as far as its leaves reach (hedgeSolid.js, #829)
  const boxes = land.lines.flatMap((line) => stretchesOf(line).map(({ from, to }): StretchBox => {
    const mid = (from + to) / 2;
    const half = (to - from) / 2;
    const ends = { gapBefore: from > line.from, gapAfter: to < line.to, ...(line.own ? { own: true } : {}) };
    return line.axis === 'x'
      ? { axis: 'x', at: line.at, from, to, x: line.at, z: mid, hx: hw, hz: half, hw, ...ends }
      : { axis: 'z', at: line.at, from, to, x: mid, z: line.at, hx: half, hz: hw, hw, ...ends };
  }));
  // How far another stretch's box goes on past this one's end at `t` (`dir` -1 at its start, 1 at its end): 0 where none holds the end.
  const beyond = (b: StretchBox, t: number, dir: number): number => {
    const [x, z] = b.axis === 'x' ? [b.at, t] : [t, b.at];
    let most = 0;
    for (const o of boxes) {
      if (o.axis === b.axis || Math.abs(x - o.x) > o.hx + 1e-6 || Math.abs(z - o.z) > o.hz + 1e-6) continue;
      const [c, h] = b.axis === 'x' ? [o.z, o.hz] : [o.x, o.hx]; // the other box along this stretch's own direction
      most = Math.max(most, dir * (c + dir * h - t));
    }
    return most;
  };
  return boxes.map((b) => {
    const pastBefore = b.gapBefore ? 0 : beyond(b, b.from, -1);
    const pastAfter = b.gapAfter ? 0 : beyond(b, b.to, 1);
    return { ...b, cornerBefore: pastBefore > 0, cornerAfter: pastAfter > 0, pastBefore, pastAfter };
  });
}

const EDGE_BACK = 0.07; // m a block at a gap's edge is set back from touching it, as the farm's own (hedgeLay.js)

/**
 * Where a stretch's leafy blocks go, along it from its start (`t`): a block's leaves are kept out of a gap at either end, with a block set right at the
 * gap's edge so the box there ends in leaves (#1123), run on past the line's end at a corner so it closes (no further than the other box reaches),
 * and to the box's own end at a free end. `width(r, across)` is a block's width (blockWidth).
 * Draws from `random` in the order neighbourLandProps.ts has always taken them: across and width for every step, its height and turn for a block kept.
 * @returns {{ t, across, width, tall, spin }[]}
 */
export function layLandStretch(
  s: Pick<LandStretch, 'from' | 'to' | 'gapBefore' | 'gapAfter'> & { pastBefore?: number; pastAfter?: number },
  { random, blockReach, width: widthOf }: { random: () => number; blockReach: number; width: (r: number, across: number) => number },
): LandBlock[] {
  const length = s.to - s.from;
  const blocks: LandBlock[] = [];
  // How far the leaves may run at each end: to just short of a gap's edge, on into the other stretch's box at a corner (`pastBefore`, `pastAfter`),
  // and to the box's own end at a free one. The first step past a limit puts its block right at it, so every end finishes in leaves.
  const lo = s.gapBefore ? EDGE_BACK : -(s.pastBefore ?? 0);
  const hi = s.gapAfter ? length - EDGE_BACK : length + (s.pastAfter ?? 0);
  let startDone = false;
  let endDone = false;
  for (let t = 0; !endDone && t <= length + 3; t += 1.1 + random() * 0.5) {
    const across = (random() - 0.5) * HEDGE_WOBBLE;
    const width = widthOf(random(), across);
    const reach = blockReach * width;
    if (hi - lo < 2 * reach) continue; // too short a stretch for a block
    let at = t;
    if (at - reach < lo) {
      if (startDone) continue;
      startDone = true;
      at = lo + reach;
    }
    if (at + reach > hi) {
      endDone = true;
      at = hi - reach;
    }
    blocks.push({ t: at, across, width, tall: 0.8 + random() * 0.45, spin: random() * Math.PI * 2 });
    t = Math.max(t, at);
  }
  return blocks;
}

/** Which of her fields (x, z) is in, by name, or null. */
export function landFieldAt(land: Pick<NeighbourLand, 'fields'>, x: number, z: number): string | null {
  return land.fields.find((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ)?.name ?? null;
}

/** Whether a line has a gap at `along` (a gateway or a way through), for the routes and the tests. */
export function gapAt(line: Pick<LandLine, 'gaps'>, along: number): boolean {
  return line.gaps.some(([a, b]) => along > a && along < b);
}

/** Her land's shape from a layout, or null on a farm without it. */
export function neighbourLandShape<L extends NeighbourLand>(layout: { neighbourLand?: L | null }): (L & { stretches: LandStretch[] }) | null {
  const land = layout.neighbourLand;
  return land ? { ...land, stretches: hedgeStretches(land) } : null;
}

/** Every gap in her hedges and what stands in it, in the order of `lines` and their `gaps` (#1490). */
export function landGateways(layout: LandGatewayLayout): LandGateway[] {
  const land = layout.neighbourLand;
  if (!land) return [];
  return land.lines.flatMap((line) => line.gaps.map(([a, b]): LandGateway => {
    const mid = (a + b) / 2;
    const [x, z] = line.axis === 'x' ? [line.at, mid] : [mid, line.at];
    const inGap = (p: { x: number; z: number }): boolean => {
      const [across, along] = line.axis === 'x' ? [p.x, p.z] : [p.z, p.x];
      return Math.abs(across - line.at) < 1 && along > a && along < b;
    };
    /** Whether a road goes through the gap: a leg of its line crosses the hedge's line between the gap's edges. */
    const crossed = (r: { points: number[][] }): boolean => r.points.some((q, i) => {
      const p = r.points[i - 1];
      if (!p) return false;
      const [k, along] = line.axis === 'x' ? [0, 1] : [1, 0]; // which of [x, z] is across the hedge, and which along it
      if ((p[k] - line.at) * (q[k] - line.at) > 0 || p[k] === q[k]) return false;
      const at = p[along] + ((q[along] - p[along]) * (line.at - p[k])) / (q[k] - p[k]);
      return at > a && at < b;
    });
    const kind = (layout.roads ?? []).some(crossed) ? 'track'
      : land.gate && inGap(land.gate) ? 'north'
        : (layout.laneFittings?.gateways ?? []).some(inGap) ? 'lane' : 'field';
    return { x, z, axis: line.axis, width: b - a, kind, open: kind === 'field' && (land.open ?? []).some(inGap) };
  }));
}

/** m: a field gate's posts' half-width, and how far short of each post's face the leaf stops, for its hinges and its chain. */
export const LAND_GATE = { post: 0.1, clear: 0.02 };
/** How far past square an open leaf is swung, radians. */
export const LAND_GATE_SWING = Math.PI / 2 + 0.08;
/** A field gate's leaf's length in a gap `width` m wide. */
export const landLeafLength = (width: number): number => width - 2 * (LAND_GATE.post + LAND_GATE.clear);

/**
 * Where a field gate stands in its gap: `yaw` turns the gate's own frame (its hinge post at -x, its shutting post at +x, swinging open to +z) into the
 * gap, so an open leaf lies in the field on the far side of the hedge from the lane or the yard; its two posts; and its leaf's box, `half` m long each way.
 */
export function landGatePlan(g: Pick<LandGateway, 'x' | 'z' | 'axis' | 'width' | 'open'>): {
  x: number; z: number; yaw: number; posts: Array<{ x: number; z: number }>; leaf: { x: number; z: number; half: number; turn: number };
} {
  const yaw = g.axis === 'x' ? Math.PI / 2 : 0;
  const out = (lx: number, lz: number): { x: number; z: number } => ({ x: g.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: g.z - lx * Math.sin(yaw) + lz * Math.cos(yaw) });
  const half = landLeafLength(g.width) / 2;
  const hinge = -g.width / 2 + LAND_GATE.post + LAND_GATE.clear;
  const swing = g.open ? LAND_GATE_SWING : 0;
  return {
    x: g.x, z: g.z, yaw, posts: [out(-g.width / 2, 0), out(g.width / 2, 0)],
    leaf: { ...out(hinge + half * Math.cos(swing), half * Math.sin(swing)), half, turn: yaw - swing },
  };
}

/** m: half a field trough's length and depth, a ring feeder's radius to its outside, and how high each is solid. */
export const LAND_STOCK = { troughX: 0.95, troughZ: 0.33, feeder: 1.1, troughTop: 0.5, feederTop: 1.15 };

/** Her field gates, troughs and ring feeders as the farm's list of placed things takes them (farmPlacement.ts), each by its collider. */
export function landThings(layout: LandGatewayLayout & { neighbourLand?: Pick<NeighbourLand, 'stock'> | null }): KitThing[] {
  const out: KitThing[] = [];
  for (const g of landGateways(layout).filter((k) => k.kind === 'field')) {
    const p = landGatePlan(g);
    const gate = { kind: 'gate', solid: true, gate: true };
    for (const q of p.posts) out.push({ ...gate, name: "a post of the neighbour's field gate", x: q.x, z: q.z, hx: LAND_GATE.post, hz: LAND_GATE.post, turn: 0 });
    out.push({ ...gate, name: `the neighbour's field gate, ${g.open ? 'tied open' : 'shut'}`, x: p.leaf.x, z: p.leaf.z, hx: p.leaf.half, hz: 0.06, turn: p.leaf.turn });
  }
  for (const k of layout.neighbourLand?.stock ?? []) {
    out.push({ kind: 'trough', name: `the water trough in the neighbour's ${k.field} field`, x: k.trough.x, z: k.trough.z, hx: LAND_STOCK.troughX, hz: LAND_STOCK.troughZ, turn: k.trough.yaw, solid: true });
    out.push({ kind: 'prop', name: `the ring feeder in the neighbour's ${k.field} field`, x: k.feeder.x, z: k.feeder.z, hx: LAND_STOCK.feeder, hz: LAND_STOCK.feeder, turn: 0, solid: true, round: true });
  }
  return out;
}
