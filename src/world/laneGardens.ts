// What is in the gardens of the three houses on the lane (#1516), as numbers in each house's own frame (x along its front, z out from it to the lane): the ground's
// kinds (a bed dug along each hedge and under the windows, flags where you walk, lawn on all the rest) and everything that stands there, each house its own. The hedges
// round them are `gardenHedges` (village.ts) and the front path is villageHouses.ts's. laneGardenProps.ts draws it and villagePlaces.ts lists it. Pure: no Three.js.

import type { Bounds } from './polygons.ts';
import { frontDoorX, laneGardenBox, type GardenHouse } from './houseGarden.ts';

/** Something that stands in a garden: what it is, where, the way its front looks (`yaw`, 0 along +z) and its half sizes as it stands. */
export interface GardenThing { kind: string; x: number; z: number; yaw: number; hx: number; hz: number; tree?: true }

/** Flags laid over `r`: lying as the ground does, or `level` as a slab is. */
export interface GardenFlags { r: Bounds; level?: true }

/** m: how far a garden's flags stand over the drawn ground, for what draws them and for a wheel on them. */
export const GARDEN_FLAGS_LIFT = 0.042;

/** A bed dug over `r`, its tall plants along its `back` edge. */
export interface GardenBed { r: Bounds; back: 'minX' | 'maxX' | 'minZ' | 'maxZ'; /** the bare soil round a downpipe's gully, with nothing planted in it */ bare?: true }

/** A house's garden: `inner` is the ground between its hedges, `path` its front path's flags. */
export interface LaneGarden { inner: Bounds; house: Bounds; path: Bounds; beds: GardenBed[]; flags: GardenFlags[]; things: GardenThing[]; style: GardenStyle }

/** Each house's own colours: its bedding's first kind, its shrubs' blossom and its two bins' lids. */
export interface GardenStyle { bedding: number; blossom: readonly (string | null)[]; lids: readonly [string, string] }

/** m: how deep the beds are along the hedges and under the windows, and how far the lawn and the beds run in under a hedge. */
const BED = { front: 0.95, side: 0.8, back: 1, window: 1.5, under: 0.2 };
/** m: the walk along the front of the house to its side, past the porch's posts. */
const WALK = 0.85;
/** m: how far back from the front of the house the bins' flags run, and the way on round to the back starts. */
const BINS = 3.4;
/** m: a front path's half width, and how far either side of the door its apron of flags runs. */
const PATH = 0.55;

/** m: a downpipe's gully (villageKit.ts), in from the house's corner and out from its wall. `tests/villageGutters.test.js` finds the lawn over one that moved. */
const GULLY = { in: 0.2, out: 0.25 };

const box = (minX: number, maxX: number, minZ: number, maxZ: number): Bounds => ({ minX, maxX, minZ, maxZ });
const square = (kind: string, x: number, z: number, half: number, yaw = 0): GardenThing => ({ kind, x, z, yaw, hx: half, hz: half });

/** What each house has besides the beds: which `side` the bins and the walk round to them are, its furniture and trees, and any flags that go with them. */
const OWN: Record<string, { side: 1 | -1; style: GardenStyle; more(b: GardenHouse, g: Bounds): { flags: GardenFlags[]; things: GardenThing[] } }> = {
  // The gabled brick house: a shed on bearers in the corner, a water butt under the back downpipe by it, and a birch.
  gabled: {
    side: 1,
    style: { bedding: 0, blossom: ['#d0608a', null, '#e9e2ee'], lids: ['#2d5fa8', '#25552c'] },
    more: (b, g) => ({
      flags: [],
      things: [
        { kind: 'shed', x: g.maxX - 3.1, z: g.minZ + 2.1, yaw: 0, hx: 1.1, hz: 0.85 },
        square('water butt', b.halfX - 0.78, -b.halfZ - 0.4, 0.3),
        { ...square('birch', -3.9, -b.halfZ - 3, 0.12), tree: true },
      ],
    }),
  },
  // The thatched cottage: a washing line down the back lawn, a bench against the back wall between the windows, and an old apple tree.
  thatched: {
    side: -1,
    style: { bedding: 2, blossom: ['#e8d9c0', '#8a5fb0', null], lids: ['#5d3f2a', '#2d5fa8'] },
    more: (b, g) => ({
      flags: [{ r: box(-1.2, 1.2, -b.halfZ - 1.1, -b.halfZ - 0.01) }, { r: box(-b.halfX - 1.35, -1.2, -b.halfZ - 1.1, -b.halfZ - 0.3) }, { r: box(-b.halfX - 1.35, -b.halfX - 0.05, -b.halfZ - 0.3, b.halfZ - BINS) }],
      things: [
        { kind: 'bench', x: 0, z: -b.halfZ - 0.45, yaw: Math.PI, hx: 0.9, hz: 0.3 },
        square('washing line post', g.minX + 1.6, -b.halfZ - 3.4, 0.06),
        square('washing line post', 1.4, -b.halfZ - 3.4, 0.06),
        { ...square('apple tree', 6.1, -b.halfZ - 3, 0.13), tree: true },
      ],
    }),
  },
  // The bungalow: a flagged patio behind it, with a table and four chairs.
  bungalow: {
    side: -1,
    style: { bedding: 1, blossom: [null, '#d8b13a', '#c9584c'], lids: ['#25552c', '#5d3f2a'] },
    more: (b) => {
      const [x, z] = [-1.2, -b.halfZ - 1.75];
      return {
        flags: [{ r: box(-3.6, 1.6, -b.halfZ - 3.2, -b.halfZ - 0.01), level: true }, { r: box(-b.halfX - 1.35, -b.halfX - 0.05, -b.halfZ - 1.5, b.halfZ - BINS) }, { r: box(-b.halfX - 0.05, -3.6, -b.halfZ - 1.5, -b.halfZ - 0.6) }],
        things: [
          square('table', x, z, 0.46),
          ...[0.5, 2.1, 3.75, 5.3].map((a) => square('chair', x + Math.sin(a) * 0.95, z + Math.cos(a) * 0.95, 0.26, a + Math.PI)), // each facing the table, one pushed round a little
        ],
      };
    },
  },
};

/** The garden of a house on the lane, or null for any other house. */
export function laneGarden(b: GardenHouse, depth: number): LaneGarden | null {
  const outer = laneGardenBox(b, depth);
  const own = OWN[b.design ?? ''];
  if (!outer || !own) return null;
  const inner = box(outer.minX + 0.815, outer.maxX - 0.815, outer.minZ + 0.8, outer.maxZ - 0.8);
  const door = frontDoorX(b);
  const front = b.halfZ;
  const { side, style } = own;
  const apron = PATH + (b.design === 'bungalow' ? 1.15 : 0.9); // out past the pots either side of the door
  const path = box(door - PATH, door + PATH, front, outer.maxZ);
  const walk = front + BED.window + 0.05; // its near edge, past the porch's posts
  const corner = side * b.halfX;
  // The bins' flags beside the house, and the walk from the front path round to them.
  const bins = side > 0 ? box(corner + 0.05, corner + 1.35, front - BINS, walk) : box(corner - 1.35, corner - 0.05, front - BINS, walk);
  const flags: GardenFlags[] = [
    { r: box(door - PATH, door + PATH, front + 0.5, front + 0.79) }, // from under the doorstep to the path's first flag
    { r: box(door - apron, door - PATH, front + 0.01, walk) }, { r: box(door + PATH, door + apron, front + 0.01, walk) },
    { r: side > 0 ? box(door + PATH, corner + 1.35, walk, walk + WALK) : box(corner - 1.35, door - PATH, walk, walk + WALK) },
    { r: { ...bins, minZ: front - 0.9 } }, { r: { ...bins, maxZ: front - 0.9 }, level: true },
  ];
  const more = own.more(b, inner);
  const { under } = BED;
  const beds: GardenBed[] = [
    { r: box(inner.minX - under, door - 1.35, inner.maxZ - BED.front, inner.maxZ + under), back: 'maxZ' }, { r: box(door + 1.35, inner.maxX + under, inner.maxZ - BED.front, inner.maxZ + under), back: 'maxZ' },
    { r: box(inner.minX - under, inner.minX + BED.side, front + 3, inner.maxZ - BED.front), back: 'minX' }, { r: box(inner.maxX - BED.side, inner.maxX + under, front + 3, inner.maxZ - BED.front), back: 'maxX' },
    { r: box(-b.halfX, door - apron, front, walk), back: 'minZ' }, { r: box(door + apron, b.halfX, front, walk), back: 'minZ' },
    { r: box(inner.minX - under, inner.maxX + under, inner.minZ - under, inner.minZ + BED.back), back: 'minZ' },
  ];
  // The lawn is cut back round each gully, which stands less proud of the ground than the grass does (a thatched house has none).
  if (b.design !== 'thatched') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [x, z] = [sx * (b.halfX - GULLY.in), sz * (b.halfZ + GULLY.out)];
      beds.push({ r: box(x - 0.2, x + 0.2, sz > 0 ? b.halfZ : z - 0.2, sz > 0 ? z + 0.2 : -b.halfZ), back: 'minZ', bare: true });
    }
  }
  const out = Math.abs(corner) + 0.45; // a bin's middle: its wheels and handle out, its lid's front to the wall
  const things: GardenThing[] = [0, 0.78].map((dz) => ({ kind: 'wheelie bin', x: side * out, z: front - 2.75 + dz, yaw: (side * Math.PI) / 2, hx: 0.4, hz: 0.29 }));
  return { inner, house: box(-b.halfX, b.halfX, -b.halfZ, b.halfZ), path, beds, flags: [...flags, ...more.flags], things: [...things, ...more.things], style };
}

/** The water butt's radius where the rain comes in, m. */
export const BUTT_SHOULDER = 0.255;

/** The ends of a water butt's diverter: just inside its shoulder, and just inside the face of the downpipe at the house's back corner nearest it, 10 cm off the wall. */
export function diverterEnds(butt: GardenThing, house: Bounds): { from: readonly [number, number], to: readonly [number, number] } {
  const pipe = [Math.sign(butt.x) * (house.maxX - GULLY.in), house.minZ - 0.1] as const;
  const [dx, dz] = [pipe[0] - butt.x, pipe[1] - butt.z];
  const long = Math.hypot(dx, dz);
  const [inside, face] = [(BUTT_SHOULDER - 0.02) / long, (long - 0.031) / long]; // (the downpipe is 7 cm across)
  return { from: [butt.x + dx * inside, butt.z + dz * inside], to: [butt.x + dx * face, butt.z + dz * face] };
}

/** What the ground is at (x, z) of a garden: flags lie over a bed and a bed over the lawn; null under the house, its path or the hedges. */
export function gardenGround(g: LaneGarden, x: number, z: number): 'lawn' | 'bed' | 'flags' | null {
  const within = (r: Bounds): boolean => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
  if (within(g.house)) return null;
  if (within(g.path) || g.flags.some((q) => within(q.r))) return 'flags';
  if (g.beds.some((q) => within(q.r))) return 'bed';
  const m = BED.under;
  return x > g.inner.minX - m && x < g.inner.maxX + m && z > g.inner.minZ - m && z < g.inner.maxZ + m ? 'lawn' : null;
}
