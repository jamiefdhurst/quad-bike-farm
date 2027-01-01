// The ground through each gate in Back Lane's hedge (#1749, #1747, #1648): graded, so a quad rides up it, and worn, so it reads as a gateway. Pure, no
// Three.js: terrainHeight.ts lays the ground by `createLaneGateways`, groundTexture.ts paints the same wear, the verge's plants keep off it, and the way
// worn from the moor gate to the lane (`moorWayPoints`) runs up the middle of one.
//
// A gateway is laid level across, from the tarmac's edge to the hedge line no steeper than `GATEWAY.climb`, nearly flat where the open leaf stands over
// it, then on at the same easy climb until it meets the land as it lies. Either side the ground comes back to its own height on a bank
// (`GATEWAY.bank`), so the hedge beside the post still stands up on its bank and there is no cliff.

import { pointAt, GATE_HALF, type Road } from './roads.ts';
import { sidePoint, hedgeOffset, laneGates } from './laneHedges.ts';
import type { PoachSpot } from './poachedGround.ts';

type At = (x: number, z: number) => number;
type LaneRoad = Pick<Road, 'samples' | 'length' | 'halfWidth' | 'pavement' | 'verge' | 'bays' | 'gates' | 'gateAt'>;

/** How a gateway is laid and worn, in metres and metres a metre. */
export const GATEWAY = {
  climb: 0.185, // the steepest it is laid, from the tarmac on: a little under 1 in 5, so what eases into it stays under it too
  underLeaf: 0.03, // and where the open leaf stands over it
  fallUnder: 0.025, // or falls there, so the leaf's latch end is not left hanging in the air
  leaf: 3.9, // how far past the hedge line that is
  half: GATE_HALF + 0.35, // either side of its middle that is level: the opening, its two posts and the nettles at their feet
  bank: 0.6, // how steeply the ground comes back to its own height either side
  toe: 0.9, // over which the bank's foot and brow are rounded
  ease: 4, // past where it meets the land, over which levelling it across fades out
  reach: 30, // the furthest out from the lane's middle it may run before it does
};

/** A gate's ground, worked out once: the level every `STEP` m out from the lane's middle, from its tarmac's edge, and how far out it is laid. */
interface Graded { id: string; s: number; side: number; x: number; z: number; tx: number; tz: number; off: number; levels: number[]; meets: number; gate: number }

const STEP = 0.25;
const CREST = 6; // steps either way the ground beyond the leaf is rounded over
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A bank's rise `u` m out from its foot, its foot rounded over `GATEWAY.toe`. */
const bankAt = (u: number): number => (u <= 0 ? 0 : u < GATEWAY.toe ? (GATEWAY.bank * u * u) / (2 * GATEWAY.toe) : GATEWAY.bank * (u - GATEWAY.toe / 2));
/** The lesser of `a` and `b`, rounded over the last `r` m between them, so a bank's brow is no hard line. */
const softMin = (a: number, b: number, r: number): number => {
  const k = Math.max(0, r - Math.abs(a - b)) / r;
  return Math.min(a, b) - (k * k * r) / 4;
};

export interface LaneGateways {
  /** The ground at (x, z), given the height `h` it would have had there. */
  groundAt(x: number, z: number, h: number): number;
  /** Whether any gateway reaches near enough to (x, z) to ask about. */
  near(x: number, z: number): boolean;
}

/**
 * The gateways' ground. `laid(x, z)` is the ground before them: the land with the lane laid level across it and its ditch cut. Each gate's levels are worked out
 * the first time the ground near it is asked for.
 */
export function createLaneGateways(road: LaneRoad, laid: At): LaneGateways {
  const hw = road.halfWidth;
  const gates = laneGates(road).map((g) => {
    const p = pointAt(road, g.s);
    return { ...g, x: p.x, z: p.z, tx: p.tx, tz: p.tz, off: hedgeOffset(road, g.s, g.side) };
  });
  const graded = new Map<string, Graded>();

  function grade(g: (typeof gates)[number]): Graded {
    const old = graded.get(g.id);
    if (old) return old;
    const out = (d: number): number => laid(g.x + g.tz * g.side * d, g.z - g.tx * g.side * d);
    // The lane's own edge across the opening: the gateway climbs (or falls) from the whole of it, so its level at the hedge is one both ends can reach.
    const edges = [-GATE_HALF, -GATE_HALF / 2, 0, GATE_HALF / 2, GATE_HALF].map((a) => {
      const p = sidePoint(road, g.s + a, g.side, hw);
      return laid(p.x, p.z);
    });
    const run = (g.off - hw) * GATEWAY.climb * 0.95; // a little in hand, as the lane bends across some of them
    const gate = Math.min(Math.min(...edges) + run, Math.max(Math.max(...edges) - run, out(g.off)));
    // From the gate on: as the land lies along its middle, no steeper than it is let be.
    const levels = [gate];
    let meets = g.off;
    let met = false;
    for (let d = g.off + STEP; d <= GATEWAY.reach; d += STEP) {
      const last = levels[levels.length - 1] ?? gate;
      const under = d <= g.off + GATEWAY.leaf;
      const most = (under ? GATEWAY.underLeaf : GATEWAY.climb) * STEP;
      const fall = (under ? GATEWAY.fallUnder : GATEWAY.climb) * STEP;
      const natural = out(d);
      const level = Math.min(last + most, Math.max(last - fall, natural));
      levels.push(level);
      if (!met && d >= g.off + GATEWAY.leaf && Math.abs(level - natural) < 0.01) [met, meets] = [true, d];
    }
    // Rounded over the crest where a climb meets the land falling away, past the leaf's own ground.
    const first = Math.ceil(GATEWAY.leaf / STEP);
    const rounded = levels.map((v, i) => {
      const r = Math.min(CREST, i - first, levels.length - 1 - i);
      if (r <= 0) return v;
      const near = levels.slice(i - r, i + r + 1);
      return near.reduce((sum, q) => sum + q, 0) / near.length;
    });
    const made = { ...g, levels: rounded, meets: met ? meets : GATEWAY.reach - GATEWAY.ease, gate };
    graded.set(g.id, made);
    return made;
  }

  /** (x, z) in gate `g`'s frame: `a` along the lane from its middle, `d` out from the lane's middle on its side. */
  const inFrame = (g: (typeof gates)[number], x: number, z: number): { a: number; d: number } => {
    const [dx, dz] = [x - g.x, z - g.z];
    return { a: dx * g.tx + dz * g.tz, d: (dx * g.tz - dz * g.tx) * g.side };
  };
  const SIDE = GATEWAY.half + 7;
  const reaches = (a: number, d: number): boolean => d > hw - 1 && d < GATEWAY.reach + GATEWAY.ease && Math.abs(a) < SIDE;

  return {
    near: (x, z) => gates.some((g) => {
      const { a, d } = inFrame(g, x, z);
      return reaches(a, d);
    }),
    groundAt(x, z, h) {
      for (const g of gates) {
        const { a, d: straight } = inFrame(g, x, z);
        if (!reaches(a, straight)) continue;
        const { levels, meets, gate } = grade(g);
        // How far out from the lane's own line, which bends a little across the gateway.
        const p = pointAt(road, g.s + a);
        const own = ((x - p.x) * p.tz - (z - p.z) * p.tx) * g.side;
        const d = own + (straight - own) * smooth(g.off, g.off + GATEWAY.leaf, straight);
        if (d <= hw || d >= meets + GATEWAY.ease) continue;
        let level: number;
        if (d < g.off) {
          const edge = sidePoint(road, g.s + a, g.side, hw);
          const from = laid(edge.x, edge.z);
          level = from + ((gate - from) * (d - hw)) / (g.off - hw);
        } else {
          const i = (d - g.off) / STEP;
          const [lo, hi] = [levels[Math.floor(i)] ?? h, levels[Math.floor(i) + 1] ?? levels[levels.length - 1] ?? h];
          level = lo + (hi - lo) * (i - Math.floor(i));
        }
        const bank = bankAt(Math.abs(a) - GATEWAY.half);
        // A cut rises to the land on its bank, and made-up ground falls to it. Where the two are nowhere apart nothing is touched.
        const cut = level + bank;
        const fill = level - bank;
        const r = Math.min(0.5, bank);
        const to = h > level ? (r > 0.01 ? softMin(h, cut, r) : Math.min(h, cut)) : r > 0.01 ? -softMin(-h, -fill, r) : Math.max(h, fill);
        const k = 1 - smooth(meets, meets + GATEWAY.ease, d);
        return h + (to - h) * k;
      }
      return h;
    },
  };
}

/** m the wear runs on into the field from the hedge line, and back over the verge to just inside the tarmac. */
const WORN = { reach: 9, tarmac: 0.35 };

/** Each of Back Lane's gateways as ground worn to mud and stone by what goes through it (poachedGround.ts paints it): out through the gate to the tarmac's edge, and on into the field. */
export function laneGatewaySpots(road: LaneRoad): Array<PoachSpot & { kind: 'gateway' }> {
  return laneGates(road).map((g) => {
    const off = hedgeOffset(road, g.s, g.side);
    const p = sidePoint(road, g.s, g.side, off);
    return { kind: 'gateway', x: p.x, z: p.z, ux: p.tz * g.side, uz: -p.tx * g.side, half: GATE_HALF - 0.2, reach: WORN.reach, back: off - road.halfWidth + WORN.tarmac, lane: true };
  });
}

/**
 * 0 to 1, how worn the ground at (x, z) is by what goes through Back Lane's gates: bare between the posts and all across the verge, where wheels swing wide on
 * to the road, and drawing in to the ruts out in the field.
 */
export function gatewayWorn(road: LaneRoad): At {
  const spots = laneGatewaySpots(road);
  return (x, z) => {
    let worn = 0;
    for (const p of spots) {
      const [dx, dz] = [x - p.x, z - p.z];
      const out = dx * p.ux + dz * p.uz;
      if (out > p.reach || out < -p.back - 0.5) continue;
      const across = Math.abs(dx * p.uz - dz * p.ux);
      const half = out < 0 ? p.half + gatewayFlare(-out / p.back) : p.half * (1 - 0.3 * (out / p.reach));
      const k = (1 - smooth(half - 0.35, half + 0.25, across)) * (1 - smooth(p.reach * 0.5, p.reach, out));
      if (k > worn) worn = k;
    }
    return worn;
  };
}

/** m wider each side the worn ground is than the gate's opening, `t` of the way from the hedge line (0) to the tarmac (1), where wheels turn in and out. */
export const gatewayFlare = (t: number): number => 1.7 * Math.min(1, Math.max(0, t)) ** 1.4;

/**
 * The way worn from the moor gate in the pasture's wall out to Back Lane (#1648), as points for a road of the network: square out of the wall, across the
 * strip, and square through the gate in the lane's hedge to the tarmac's edge.
 */
export function moorWayPoints(road: LaneRoad, gate: { x: number; z: number; yaw: number }): number[][] {
  const g = laneGates(road).find((q) => q.id === 'moor');
  if (!g) throw new TypeError('Back Lane has no moor gate');
  const off = hedgeOffset(road, g.s, g.side);
  const at = (d: number): number[] => {
    const p = sidePoint(road, g.s, g.side, d);
    return [p.x, p.z];
  };
  const [hx = NaN, hz = NaN] = at(off);
  const towards = Math.sign((hx - gate.x) * Math.cos(gate.yaw) - (hz - gate.z) * Math.sin(gate.yaw));
  const out = (d: number): number[] => [gate.x + Math.cos(gate.yaw) * towards * d, gate.z - Math.sin(gate.yaw) * towards * d];
  return [out(0), out(2), out(4), at(off + 5), at(off + 2), at(off), at(road.halfWidth)];
}
