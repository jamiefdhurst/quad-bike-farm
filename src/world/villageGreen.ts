// Nether Thornby's green (#1547) as numbers: the old oak in its bed of flowers, the war memorial by the street, the bench, the notice board, the two bins, the white posts and
// chains round three sides with a gap to walk in by, and the grass mown inside them and trodden from the gap. Everything is an offset from the green's place in the layout, and what
// stands along the street is measured back from the pavement's edge, so it follows the street's bends. villageGreenProps.ts draws it, villagePlaces.ts lists what is solid.
// Pure: no Three.js, no DOM.

import { pavementEdgeAt, streetTurnAt } from './villageFronts.ts';
import type { VillageShape } from './village.ts';
import type { KitThing } from './yardPlaces.ts';

type Spot = { x: number; z: number };
type Placed = Spot & { yaw: number };
type Street = Pick<VillageShape, 'v' | 'road' | 'curb' | 'eastward'>;

/**
 * m: the war memorial (#716 carves its names, rails it and lays its wreath): three octagonal steps, each `r` from its middle to its flats and `h` high, a square plinth, an eight-sided
 * shaft tapering up to a collar, and the cross on it. 4.6 m in all, as a village's is.
 */
export const MEMORIAL = {
  steps: [{ r: 1.3, h: 0.2 }, { r: 1.0, h: 0.2 }, { r: 0.72, h: 0.2 }],
  plinth: { half: 0.36, h: 0.95 }, shaft: { from: 1.7, to: 3.42, foot: 0.2, head: 0.135 }, cross: { from: 3.42, top: 4.6, arm: 0.52, arms: 4.1, thick: 0.18 },
};

/** m: a white post and the chain between two of them: how high the post is and how thick, how high its chain is fixed and how far it hangs, how far apart posts are at most. */
export const POST = { h: 0.78, side: 0.09, eye: 0.62, sag: 0.17, apart: 2.15 };

/** m: the flags the bench stands on, in its own frame, and how high they lie: what they are laid over the ground by, and their top (#1566, which the wheels' ground is raised to). */
export const BENCH_FLAGS = { minX: -1.16, maxX: 1.16, minZ: -0.52, maxZ: 0.98, lift: 0.032, top: 0.074 };

/** m: the notice board: its papers' width and height, how high their middle is, its posts' spacing from the middle and their thickness, and the ridge of its roof. */
export const NOTICE_BOARD = { w: 1.24, h: 0.86, mid: 1.42, posts: 0.7, post: 0.1, ridge: 2.24 };

/** m: the flower bed round the oak: out to the outside of its stone edge, how thick that is and how high it stands. */
export const BED = { r: 1.9, edge: 0.22, h: 0.24 };

/** m: the engraved plate on the bench's back, and what it says: nobody real. */
export const PLAQUE = { w: 0.2, h: 0.05, thick: 0.004, lines: ['For all who stopped here', 'and stayed a little longer'] } as const;

/** m: the colliders' half sizes: the memorial's lowest step and its plinth, the bed, the oak's trunk, a chain across, the notice board, and each bin. */
export const GREEN_SOLID = { steps: 1.25, plinth: 0.42, bed: 1.6, trunk: 0.58, chain: 0.05, board: [0.76, 0.09], litterBin: 0.24, dogBin: 0.17 } as const;

/** m along the street from the green's middle: the gap in the chain, the corners of its street side, and where its two sides stop, back from the street. */
const GAP = { at: -2, half: 1.25 };
const SIDE = { west: -19.5, east: 21.5, westBack: [-20.4, 0.5], eastBack: [22.8, 3.5] } as const;
/** m behind the pavement's edge that the chain runs, and how far back from the green's middle it is mown. */
const BEHIND = 0.45;
const BACK = -8.5;

/** Where each thing on the green stands, turned (`yaw`) as the street is there, its face to the street. */
export function greenSpots(S: Street): { bench: Placed, memorial: Placed, board: Placed, litterBin: Placed, dogBin: Placed, bed: Spot } {
  const gr = S.v.green;
  const by = (along: number, back: number, turn = 0): Placed => {
    const x = gr.x + along;
    return { x, z: pavementEdgeAt(S, x, false) - back, yaw: streetTurnAt(S, x) + turn };
  };
  const oak = S.v.trees[0];
  return {
    bench: by(-8.6, 4.1, 0.22), // turned a little to the memorial
    memorial: by(5, 3),
    board: by(-4.55, 1.05),
    litterBin: by(0.15, 0.95),
    dogBin: by(-14.2, 0.95),
    bed: { x: oak.x, z: oak.z },
  };
}

/** The lines of posts, each a chain from its first to its last: up the west side and along the street to the gap, and on from the gap and up the east side. */
export function greenChain(S: Street): Spot[][] {
  const gr = S.v.green;
  const front = (along: number): Spot => ({ x: gr.x + along, z: pavementEdgeAt(S, gr.x + along, false) - BEHIND });
  const between = (a: number, b: number): Spot[] => {
    const n = Math.ceil(Math.abs(b - a) / POST.apart);
    return Array.from({ length: n + 1 }, (_, i) => front(a + ((b - a) * i) / n));
  };
  const side = (corner: Spot, [dx, dz]: readonly [number, number]): Spot[] => { // from the corner's next post back
    const end = { x: gr.x + dx, z: gr.z + dz };
    const n = Math.ceil(Math.hypot(end.x - corner.x, end.z - corner.z) / POST.apart);
    return Array.from({ length: n }, (_, i) => ({ x: corner.x + ((end.x - corner.x) * (i + 1)) / n, z: corner.z + ((end.z - corner.z) * (i + 1)) / n }));
  };
  const west = between(SIDE.west, GAP.at - GAP.half);
  const east = between(GAP.at + GAP.half, SIDE.east);
  return [[...side(west[0], SIDE.westBack).reverse(), ...west], [...east, ...side(east[east.length - 1], SIDE.eastBack)]];
}

/** The gap in the chain: the two posts either side of it. */
export function greenGap(S: Street): [Spot, Spot] {
  const [west, east] = greenChain(S);
  return [west[west.length - 1], east[0]];
}

/** The mown grass: from `minX` to `maxX`, and at each x from the back of it (`from`) to the pavement's edge (`to`); its two sides lean as the chains there do, so `sideAt(t)` is its ends at `t` of the way to the street. */
export function greenLawn(S: Street): { ends(t: number): [number, number], from(x: number): number, to(x: number): number } {
  const gr = S.v.green;
  const lean = (corner: number, [dx, dz]: readonly [number, number]): (t: number) => number => {
    const front = pavementEdgeAt(S, gr.x + corner, false) - gr.z;
    return (t) => { const z = BACK + (front - BACK) * t; return gr.x + corner + ((dx - corner) * (front - z)) / (front - dz); };
  };
  const [west, east] = [lean(SIDE.west, SIDE.westBack), lean(SIDE.east, SIDE.eastBack)];
  return {
    ends: (t) => [west(t) - 0.3, east(t) + 0.3],
    from: (x) => gr.z + BACK + 0.6 * Math.sin((x - gr.x) * 0.23), // the mower's turns
    to: (x) => pavementEdgeAt(S, x, false) + 0.04,
  };
}

/** The ways feet have worn from the gap, and how worn each is: straight in and round to the bench, on to the memorial's step, and to the oak. */
function trodden(S: Street): Array<{ line: Spot[], worn: number }> {
  const { bench, memorial, bed } = greenSpots(S);
  const x = S.v.green.x + GAP.at;
  const edge = pavementEdgeAt(S, x, false);
  const ahead = (p: Placed, d: number): Spot => ({ x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d });
  const inside = { x: x - 0.2, z: edge - 2.1 };
  return [
    { line: [{ x, z: edge + 0.3 }, { x, z: edge - 1.1 }, inside, { x: x - 1.5, z: edge - 3.3 }, { x: x - 3.4, z: edge - 3.8 }, ahead(bench, 0.9)], worn: 1 },
    { line: [inside, { x: x + 1.6, z: edge - 2.5 }, { x: x + 3.6, z: edge - 2.1 }, ahead(memorial, 1.45)], worn: 0.75 },
    { line: [inside, { x: x + 0.7, z: edge - 6 }, { x: bed.x, z: bed.z + BED.r }], worn: 0.5 },
  ];
}

/** 0..1 how worn the grass is at (x, z): the ways in, before the bench, and a little under the oak round its bed. */
export function greenWorn(S: Street): (x: number, z: number) => number {
  const ways = trodden(S);
  const { bed } = greenSpots(S);
  const off = (x: number, z: number, a: Spot, b: Spot): number => {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
  };
  return (x, z) => {
    const way = Math.max(...ways.flatMap(({ line, worn }) => line.slice(1).map((b, i) => worn * Math.min(1, (0.8 - off(x, z, line[i], b)) / 0.42))));
    const round = Math.hypot(x - bed.x, z - bed.z) - BED.r;
    return Math.max(0, way, 0.5 * Math.min(1, 1 - round / 1.4));
  };
}

const box = (kind: string, name: string, p: Spot, hx: number, hz: number, turn: number): KitThing => ({ kind, name, x: p.x, z: p.z, hx, hz, turn, solid: true });

/** A length of chain as its collider is: its middle, half its length and how it is turned. */
export function chainSpans(S: Street): Array<Placed & { half: number, a: Spot, b: Spot }> {
  return greenChain(S).flatMap((posts) => posts.slice(1).map((b, i) => {
    const a = posts[i];
    return { a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, half: Math.hypot(b.x - a.x, b.z - a.z) / 2 + POST.side / 2, yaw: Math.atan2(a.z - b.z, b.x - a.x) };
  }));
}

/** What is solid on the green but its bench and its memorial's steps, which come with the street's furniture: in the order villageGreenProps.ts makes their colliders. */
export function greenThings(S: Street): KitThing[] {
  const V = GREEN_SOLID;
  const { memorial, board, litterBin, dogBin, bed } = greenSpots(S);
  return [
    box('prop', "the village's memorial's plinth on the green", memorial, V.plinth, V.plinth, memorial.yaw),
    box('prop', "the village's flower bed on the green", bed, V.bed, V.bed, 0),
    box('prop', "the village's oak's trunk on the green", bed, V.trunk, V.trunk, 0),
    box('prop', "the village's notice board on the green", board, V.board[0], V.board[1], board.yaw),
    box('prop', "the village's litter bin on the green", litterBin, V.litterBin, V.litterBin, litterBin.yaw),
    box('prop', "the village's dog bin on the green", dogBin, V.dogBin, V.dogBin, dogBin.yaw),
    ...chainSpans(S).map((c) => box('fence', "the village's chain on the green", c, c.half, V.chain, c.yaw)),
  ];
}
