// The garage's corner of the village (#1520), where the lane meets the street: the one flat level its floor, its MOT bay and the whole forecourt stand on,
// the ramps in off the lane and out onto the street, the walls that hold the land up beside the slab, and the footway from the lane's bridge round the
// corner to the street's own pavement. Pure: no Three.js, no DOM. village.ts asks it for the ground and the hard standing; garageCornerProps.ts draws it.

import type { Bounds } from './polygons.ts';
import { awayFrom, FOOTWAY, kerbSlope as slope, narrowed, paces as steps, type FootwayStation } from './laneFootway.ts';
import type { RoadSample } from './roads.ts';
import type { WallSide } from './wallLay.ts';

type GroundAt = (x: number, z: number) => number;
type Pt = [number, number];

/** A ramp between the forecourt and a road: the rectangle it runs over, from the road's edge to the slab, and how far its dropped `kerb` runs along the road. */
export interface Ramp extends Bounds { kerb: Bounds }

/** What the garage's corner is laid from (`layout.village.garage`, layout.ts `VILLAGE_PLAN`). */
export interface CornerGarage {
  forecourt: Bounds;
  level: { x: number, z: number };
  wayIn: Ramp;
  wayOut: Ramp;
  footway: Bounds;
}

/** The street the footway turns into, as far as its mouth: its samples, half its width, its pavement's, and how much wider its tarmac is at sample `i`. */
export interface CornerStreet { road: readonly RoadSample[]; half: number; pavement: number; flareAt(i: number): number; from: number }

/** m: how the level eases into the land round it. West, and south as far as the way out, it is a step a wall stands in; east and north a bank of grass, done by the car park and the brook. */
const EASE = { west: 0.7, south: 1, east: 3.9, north: 3.45, southEast: 4 }; // (`southEast`: past the way out, where no wall holds it)
/** m the level runs past the slab: 0.4 west and 0.6 south to the metre the wall stands in, 0.4 north, to the ground's next metre, and 1.4 east, past the middle of the garage, whose north wall goes down to the bank and whose back wall to its last half metre, near enough level for its gullies. */
const PAST = { west: 0.4, south: 0.6, east: 1.4, north: 0.4 };
const RAMP_EASE = { in: 1.5, out: 1 }; // m a ramp's sides take to run out into the ground beside it
const OUT_SPLAY = 0.1; // m the way out runs past the slab's side by at the pavement, towards the A-road
const CORNER = 1.2; // m the footway's kerb is cut back from the corner of the lane and the street
/** The wall round the forecourt: how thick, how far it stands over the footway's side, and how far down past it, to the slab's own ground; and how wide and how much higher the piers it ends on are (#1533). */
export const CORNER_WALL = { thick: 0.5, high: 0.5, sink: 1.15, piece: 2.6, pier: 0.64, pierOver: 0.12 };
/** m the east wall's middle is past the slab's edge: on the level's last half metre, over the car park's bank, clear of what drives round the pumps. The concrete is carried out to it. */
const EAST_WALL = 0.92;
const NORTH_WALL = 0.25; // and the north one's, its face along the slab's edge
const OUT_TURN = Math.PI / 15; // how far the way out's sign is turned to who comes along the street from the A-road
/** m: how wide the kerb across the mouth of each way is, and how far it stands over the ground: a thumb over the road, as a dropped kerb does. */
export const MOUTH_KERB = { wide: 0.14, lift: 0.086 };

/** What a plate at a way in or out says: the regulations' "no entry", or which way it is. */
export type ForecourtFace = 'noEntry' | 'wayIn' | 'wayOut';
/** A post by a way in or out (#1533) and the plates on it, each facing along its `yaw`. */
export interface ForecourtSign { name: string; x: number; z: number; plates: Array<{ face: ForecourtFace, yaw: number }> }
/** A length of the forecourt's wall, or a pier at the end of one (one piece, square). */
export interface CornerWall { sides: WallSide[]; high: number; thick: number; foot(x: number, z: number): Pt }

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const outside = (r: Bounds, x: number, z: number): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

/** A garage with everything its corner is laid from, or null: a farm's garage without a forecourt of its own has none of it. */
export function cornerOf(g: Partial<CornerGarage>): CornerGarage | null {
  const { forecourt, level, wayIn, wayOut, footway } = g;
  return forecourt && level && wayIn && wayOut && footway ? { forecourt, level, wayIn, wayOut, footway } : null;
}

export interface GarageCorner {
  /** The level's rectangle, and the box that holds all the ground it changes. */
  flat: Bounds;
  box: Bounds;
  levelOf(ground: GroundAt): number;
  /** The ground at (x, z), `h` before the garage was laid out there (`ground` is the land's own lie). */
  laid(x: number, z: number, h: number, ground: GroundAt): number;
  /** The footway in three runs: from the bridge to the way in, from there round the corner to the way out, and from that to the street's pavement. */
  footway: FootwayStation[][];
  footwayBox: Bounds;
  /** m from (x, z) to the footway, 0 on it. */
  footwayAway(x: number, z: number): number;
  /** The kerb round the north of the street's mouth, from the lane's edge to where the street is its own width: the edge of the mouth's tarmac there (village.ts `laneMouth`). */
  mouthEdge: Pt[];
  /** The way in's concrete from the lane's edge to the slab, and the way out's from the slab to the street's. */
  apronIn: Ramp;
  apronOut: Bounds;
  /** The wall round the forecourt, each length and each pier it ends on: how high it stands over a footway's top at its `foot`, the footway's back edge beside a place along it or, away from that, the level. */
  walls: CornerWall[];
  /** The road's edge across the mouth of the way in and of the way out, where a flush kerb is laid (#1533). */
  mouths: [Pt[], Pt[]];
  /** The z of the edge of the street's tarmac at `x`. */
  streetEdge(x: number): number;
  /** The z of the back of the street's pavement at `x`. */
  pavedAt(x: number): number;
  /** The x of the concrete's east side, inside the wall there. */
  eastX: number;
  /** The x of the wall that turns in to the garage's north-west corner, past which no concrete is laid along its side. */
  turnX: number;
  /** The garage's own outside, which the wall runs up to. */
  building: Bounds;
  /** The posts by the two ways, with what each says to whom. */
  signs: ForecourtSign[];
  /** The way out's concrete at `z`: from x to x, splayed towards the A-road up to the pavement, which stands aside for it no further than its own dropped kerb. */
  outAcross(z: number): Pt;
  /** The z of that pavement's back edge there. */
  pavedZ: number;
}

/** The garage's corner, from the layout's `garage`, the `street` it stands on and the `building`'s outside, which the wall runs up to. */
export function garageCorner(g: CornerGarage, street: CornerStreet, building: Bounds): GarageCorner {
  const fc = g.forecourt;
  const flat: Bounds = { minX: fc.minX - PAST.west, maxX: fc.maxX + PAST.east, minZ: fc.minZ - PAST.north, maxZ: fc.maxZ + PAST.south };
  const { wayIn, wayOut } = g;
  const box: Bounds = { minX: wayIn.minX, maxX: flat.maxX + EASE.east, minZ: flat.minZ - EASE.north, maxZ: wayOut.maxZ };
  const levelOf = (ground: GroundAt): number => ground(g.level.x, g.level.z);

  /**
   * The ground at (x, z), `h` before the garage was laid out there: level under it and its forecourt, banked or stepped into the land round it, with a
   * ramp up to the lane and one up to the street. `ground` is the land's own lie.
   */
  function laid(x: number, z: number, h: number, ground: GroundAt): number {
    if (x <= box.minX || x >= box.maxX || z <= box.minZ || z >= box.maxZ) return h;
    const L = levelOf(ground);
    const dx = x < flat.minX ? (flat.minX - x) / EASE.west : Math.max(0, x - flat.maxX) / EASE.east;
    const dz = z < flat.minZ ? (flat.minZ - z) / EASE.north : Math.max(0, z - flat.maxZ) / mix(EASE.south, EASE.southEast, clamp01((x - wayOut.minX) / (fc.maxX - wayOut.minX)));
    let y = mix(h, L, 1 - smooth(clamp01(Math.hypot(dx, dz))));
    if (x < wayIn.maxX) {
      const w = 1 - smooth(clamp01(Math.max(wayIn.minZ - z, 0, z - wayIn.maxZ) / RAMP_EASE.in));
      if (w > 0) y = mix(y, mix(L, ground(wayIn.minX, z), (wayIn.maxX - x) / (wayIn.maxX - wayIn.minX)), w);
    }
    if (z > wayOut.minZ) {
      const t = (z - wayOut.minZ) / (wayOut.maxZ - wayOut.minZ);
      const [from, to] = [mix(wayOut.minX, wayOut.kerb.minX, t), mix(fc.maxX, wayOut.kerb.maxX, t)];
      const w = 1 - smooth(clamp01(Math.max(from - x, 0, x - to) / RAMP_EASE.out));
      if (w > 0) y = mix(y, mix(L, ground(x, wayOut.maxZ), t), w);
    }
    return y;
  }

  // The kerb: down the lane's edge, round the corner and along the edge of the street's tarmac, which is laid straight between its samples.
  const edge = street.road.map((p, i): Pt => { const o = street.half + street.flareAt(i); return [p.x + p.tz * o, p.z - p.tx * o]; });
  const back = street.road.map((p, i): Pt => { const o = street.half + street.flareAt(i) + street.pavement; return [p.x + p.tz * o, p.z - p.tx * o]; });
  /** The z of a line of points at `x`. */
  const lineAt = (line: readonly Pt[], x: number): number => {
    const i = Math.max(1, line.findIndex((p) => p[0] >= x));
    const [a, b] = [line[i - 1], line[i]];
    return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  };
  const laneX = g.footway.minX;
  const backX = g.footway.maxX;
  const cornerZ = lineAt(edge, laneX);
  const inner: Pt = [backX, lineAt(back, backX)]; // where its back edge turns the corner
  const onLane = (z: number, lift: number): FootwayStation => ({ kerb: [laneX, z], back: [backX, Math.min(z, inner[1])], lift });
  /** The same in its last metres before the bridge, narrowing to the road. */
  const loose = (z: number, lift: number): FootwayStation => narrowed(onLane(z, lift), z - g.footway.minZ);
  const onStreet = (x: number, lift: number): FootwayStation => ({ kerb: [x, lineAt(edge, x)], back: x < backX ? inner : [x, Math.max(inner[1], lineAt(back, x))], lift });
  const { lift, dropped, drop } = FOOTWAY;
  const bend: FootwayStation[] = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const end: Pt = [laneX + CORNER, lineAt(edge, laneX + CORNER)];
    const at = (k: 0 | 1): number => (1 - t) ** 2 * [laneX, cornerZ - CORNER][k] + 2 * t * (1 - t) * [laneX, cornerZ][k] + t * t * end[k];
    return { kerb: [at(0), at(1)], back: inner, lift };
  });
  const [inK, outK] = [wayIn.kerb, wayOut.kerb];
  const joinX = street.road[street.from].x;
  /** The footway in three runs: from the bridge to the way in, from there round the corner to the way out, and from that to the street's pavement. */
  const footway: FootwayStation[][] = [
    [...slope(g.footway.minZ, g.footway.minZ + drop, dropped, lift).map(([z, l]) => loose(z, l)), ...steps(g.footway.minZ + FOOTWAY.taper, inK.minZ).map((z) => onLane(z, lift)),
      ...slope(inK.minZ, wayIn.minZ, lift, dropped).slice(1).map(([z, l]) => onLane(z, l))],
    [...slope(wayIn.maxZ, inK.maxZ, dropped, lift).map(([z, l]) => onLane(z, l)), ...steps(inK.maxZ, cornerZ - CORNER).slice(1, -1).map((z) => onLane(z, lift)), ...bend,
      ...steps(laneX + CORNER, outK.minX).slice(1).map((x) => onStreet(x, lift)), ...slope(outK.minX, wayOut.minX, lift, dropped).slice(1).map(([x, l]) => onStreet(x, l))],
    [...slope(wayOut.maxX, outK.maxX, dropped, lift).map(([x, l]) => onStreet(x, l)), ...steps(outK.maxX, joinX).slice(1, -1).map((x) => onStreet(x, lift)), { kerb: edge[street.from], back: back[street.from], lift }],
  ];
  const own = street.road.findIndex((_, i) => street.flareAt(i) === 0);
  const mouthEdge = [...bend.map((s) => s.kerb), ...edge.slice(0, own + 1).filter((p) => p[0] > laneX + CORNER + 0.1)];
  const quads = footway.flatMap((run) => run.slice(1).map((s, i): Pt[] => [run[i].kerb, run[i].back, s.back, s.kerb]));
  /** Each length of it with the box it is in: the ground's paint asks how far off it is at every half metre of the corner, 20 ms in one frame when every length was worked out (#1518). */
  const lengths = quads.map((q) => {
    const [xs, zs] = [q.map((p) => p[0]), q.map((p) => p[1])];
    return { q, r: { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) } };
  });
  const footwayBox: Bounds = { minX: laneX, maxX: joinX, minZ: g.footway.minZ, maxZ: Math.max(...quads.flat().map((p) => p[1])) };

  // The way in's concrete from the lane's edge to the slab, and the way out's from the slab to the street's.
  const apronIn: Ramp = { minX: wayIn.minX, maxX: fc.minX, minZ: wayIn.minZ, maxZ: wayIn.maxZ, kerb: inK };
  const apronOut: Bounds = { minX: wayOut.minX, maxX: wayOut.maxX, minZ: fc.maxZ, maxZ: wayOut.maxZ };

  // The wall, its lengths beside the footway in the metre the ground falls in: from the way in to the corner and along the south to the way out; then (#1533) from the
  // way in north past the garage's front, along the north to its corner, and down the east, over the car park, from its south wall to the street's pavement.
  const wallX = flat.minX - 0.32;
  const wallZ = flat.maxZ + 0.34;
  const northZ = fc.minZ - NORTH_WALL;
  const eastX = fc.maxX + EAST_WALL;
  const cornerX = building.minX + 0.5; // where the north wall turns in to the garage's own
  const endZ = lineAt(back, eastX) - 0.82; // the east wall's last pier's middle: it stops half a metre short of the pavement, or it hides the 20 sign behind it from who comes off the lane
  const over = CORNER_WALL.thick / 2 + 0.02; // a corner is filled by one of its two lengths
  const { thick, high, pier, pierOver } = CORNER_WALL;
  const onLevel = (): Pt => [g.level.x, g.level.z];
  const beside = (_x: number, z: number): Pt => [backX, Math.min(z, inner[1])];
  const by = (x: number): Pt => [Math.max(x, backX), lineAt(back, Math.max(x, backX))];
  /** A pier `pier` m square about (x, z), as one piece of wall. */
  const pierAt = (x: number, z: number, foot: CornerWall['foot'], up = high): CornerWall => ({ sides: [{ from: [x, z - pier / 2], to: [x, z + pier / 2] }], high: up + pierOver, thick: pier, foot });
  const low = high - 0.05; // over the level, which has no footway's fall to it, as high as the length beside the footway comes to the corner
  const [northEnd, southEnd] = [inK.minZ - 0.1 - pier / 2, inK.maxZ + 0.07 + pier / 2]; // (a thumb past the wall's own end, so the two never lie in one plane)
  const walls: CornerWall[] = [
    { sides: [{ from: [wallX, inK.maxZ + 0.1], to: [wallX, wallZ + over] }], high, thick, foot: beside },
    { sides: [{ from: [wallX, wallZ], to: [outK.minX + 0.2, wallZ] }], high: high - 0.02, thick, foot: by }, // 2 cm lower, so the copings never lie in one plane at the corner
    { sides: [{ from: [wallX, northZ - over], to: [wallX, northEnd] }], high, thick, foot: beside },
    { sides: [{ from: [wallX, northZ], to: [cornerX, northZ] }], high: low - 0.02, thick, foot: onLevel },
    { sides: [{ from: [cornerX, northZ - over], to: [cornerX, building.minZ - 0.01] }], high: low, thick, foot: onLevel }, // up to the garage's brick, as the east one is
    { sides: [{ from: [eastX, building.maxZ + 0.01], to: [eastX, endZ] }], high: low, thick, foot: onLevel },
    pierAt(wallX, southEnd, beside), pierAt(outK.minX + 0.2, wallZ, by), pierAt(wallX, northEnd, beside), pierAt(eastX, endZ, onLevel, low),
  ];
  const mouths: GarageCorner['mouths'] = [
    steps(wayIn.minZ, wayIn.maxZ).map((z): Pt => [laneX, z]), steps(wayOut.minX, wayOut.maxX).map((x): Pt => [x, lineAt(edge, x)]),
  ];
  // Each post is beside its gap, by the wall's end: the way in's at the near side of it as you come down the lane, the way out's on the bank before the pavement.
  const signs: ForecourtSign[] = [
    { name: 'way in', x: fc.minX - 0.05, z: northEnd, plates: [{ face: 'wayIn', yaw: -Math.PI / 2 }, { face: 'noEntry', yaw: Math.PI / 2 }] },
    { name: 'way out', x: wayOut.minX - 0.7, z: lineAt(back, wayOut.minX) - 0.7, plates: [{ face: 'noEntry', yaw: OUT_TURN }, { face: 'wayOut', yaw: OUT_TURN + Math.PI }] },
  ];

  /** m from (x, z) to the footway, 0 on it. */
  function footwayAway(x: number, z: number): number {
    if (outside(footwayBox, x, z) > 2) return Infinity;
    let best = Infinity;
    for (const { q, r } of lengths) {
      const dx = Math.max(r.minX - x, 0, x - r.maxX);
      const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
      if (dx * dx + dz * dz < best * best) best = Math.min(best, awayFrom(q, x, z));
    }
    return best;
  }

  return {
    flat, box, levelOf, laid, footway, footwayBox, footwayAway, mouthEdge, apronIn, apronOut, walls, mouths, signs, building, eastX: eastX - CORNER_WALL.thick / 2 + 0.02, turnX: cornerX,
    streetEdge: (x: number): number => lineAt(edge, x),
    pavedAt: (x: number): number => lineAt(back, x),
    outAcross: (z: number): Pt => {
      const paved = lineAt(back, wayOut.maxX);
      return [wayOut.minX, z > paved ? wayOut.maxX : fc.maxX + OUT_SPLAY * clamp01((z - fc.maxZ) / (paved - fc.maxZ))];
    },
    pavedZ: lineAt(back, wayOut.maxX),
  };
}
