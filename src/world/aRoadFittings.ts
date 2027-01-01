// Where things stand along the A-road and at the lane's junctions (#687). Pure: no Three.js. The A-road runs south on the map, so its side 1 is east and
// side -1 west (laneHedges.js `sidePoint`); a minor road meets it end to side at `mouth`, and everything here is placed from that, in game metres.

import { mouthsOf, pointAt, type RoadSample } from './roads.ts';
import { sAlong, outsideOf } from './laneSigns.ts';
import { laneHedgeRuns } from './laneHedges.ts';
import { advanceFace, flagFace, type Side, type SignFace } from './directionFaces.ts';
import type { RoadMouth } from './roadMouth.ts';

/** How far the A-road's edge patch reaches in over its edge and out past it (m): under the 0.1 m that the side road's give-way line keeps off it. */
export const A_ROAD_PATCH: readonly [number, number] = [0.16, 0.05];

/** The way (dx, dz) is facing, as the yaw a sign built to face +z is turned by. */
export const yawFacing = (dx: number, dz: number): number => Math.atan2(dx, dz);

type XZ = { x: number, z: number };
type Bell = { width: number, length: number };

/** A junction of the plan: the minor road, which of its ends meets which road, and the fingerpost's names. */
export interface Junction { id: string; road: string; onto: string; end: string; lines?: string[]; place?: string; advance?: number }

/** A road of the network (roads.js), as what stands along it reads it. */
export interface FittingRoad {
  id: string;
  length: number;
  halfWidth: number;
  bellmouth?: Bell | null;
  mouth?: RoadMouth | null;
  farMouth?: RoadMouth | null;
  number?: string; // what its signs call it (the A-road's)
  samples: RoadSample[];
  junctions?: Array<{ end: string; onto: string }> | null; // its own ends that meet another road (roads.js `RoadJunction`)
}

/** The road network (roads.js), as the junctions read it. */
export interface FittingNet {
  roads: FittingRoad[];
  road(id: string): FittingRoad | null | undefined;
}

/** A junction laid on the network: see `junctionSites`. */
export interface JunctionSite {
  id: string;
  road: string;
  end: string;
  mouth: XZ;
  out: XZ;
  left: XZ;
  aS: number;
  aDir: XZ;
  aHalf: number;
  lines: string[] | undefined;
  place: string | null; // what the A-road's signs call the way in here, and how far before it the first of them stands (#1532)
  advance: number;
  minorHalf: number;
  bell: Bell;
}

/** A break in the A-road's edge, or a gap in its hedge (on one `side` only when it has one). */
export interface RoadGap { s: number; half: number; side?: number }

/**
 * Each junction of the plan (`layout.junctions`) laid on the network: `{ id, road, end, mouth, out, left, aS, aDir, fingerArm }`. `mouth` is where the minor
 * road's end meets the A-road's middle, `out` the unit way a driver is heading as they come to it, `left` the unit way to their left, `aDir` the A-road's
 * direction of increasing s there, and `lines` the place names on the fingerpost.
 */
export function junctionSites(net: Pick<FittingNet, 'road'>, junctions: Junction[]): JunctionSite[] {
  const sites: JunctionSite[] = [];
  for (const j of junctions) {
    const r = net.road(j.road);
    const a = net.road(j.onto);
    if (!r || !a) continue;
    const p = pointAt(r, j.end === 'start' ? 0 : r.length);
    const sign = j.end === 'start' ? -1 : 1; // the way a driver heads as they come in to the junction, along the road's s
    const out = { x: p.tx * sign, z: p.tz * sign };
    const aS = sAlong(a, p.x, p.z);
    const ap = pointAt(a, aS);
    sites.push({
      id: j.id, road: j.road, end: j.end, mouth: { x: p.x, z: p.z }, out, left: { x: out.z, z: -out.x }, aS, aDir: { x: ap.tx, z: ap.tz }, aHalf: a.halfWidth,
      lines: j.lines, place: j.place ?? null, advance: j.advance ?? 0, minorHalf: r.halfWidth, bell: r.bellmouth ?? { width: 2.2, length: 8 },
    });
  }
  return sites;
}

/** The A-road's `edgeBreaks` for its junctions: [{ s, half }]. */
export function junctionBreaks(net: Pick<FittingNet, 'roads'>, a: Pick<FittingRoad, 'id' | 'samples'>): RoadGap[] {
  const out: RoadGap[] = [];
  for (const r of net.roads) {
    for (const j of r.junctions ?? []) {
      if (j.onto !== a.id) continue;
      const p = pointAt(r, j.end === 'start' ? 0 : r.length);
      out.push({ s: sAlong(a, p.x, p.z), half: r.halfWidth + (r.bellmouth?.width ?? 0) + 1.5 });
    }
  }
  return out;
}

/**
 * What stands at each junction: [{ kind, x, z, yaw, ... }]. A give-way sign on the left of the way in, 7 m before the line, facing the driver; a fingerpost on
 * the right corner, its arm pointing along the A-road, or where the A-road's signs name the way in (`place`) a flag there pointing up it (#1532); a grit bin (the first junction) or a grit heap (the others) on the left beyond the sign.
 */
export interface JunctionFitting { kind: string; x: number; z: number; yaw: number; site: string; lines?: string[]; place?: string }

/** Where a side road's give-way sign stands, 7 m back from the main road's middle on the left of who comes out, and faces them. The street's lane end takes it too (#2299, villagePlaces.ts). */
export function giveWayStand(s: { mouth: XZ, out: XZ, halfWidth: number, bell: Pick<Bell, 'width'> }): XZ & { yaw: number } {
  const [back, side] = [7, s.halfWidth + s.bell.width - 0.8];
  return { x: s.mouth.x - s.out.x * back + s.out.z * side, z: s.mouth.z - s.out.z * back - s.out.x * side, yaw: yawFacing(-s.out.x, -s.out.z) };
}

export function junctionFittings(sites: JunctionSite[]): JunctionFitting[] {
  const out: JunctionFitting[] = [];
  sites.forEach((s, i) => {
    const at = (back: number, side: number): XZ => ({ x: s.mouth.x - s.out.x * back + s.left.x * side, z: s.mouth.z - s.out.z * back + s.left.z * side });
    const edge = s.minorHalf + s.bell.width + 1.3;
    out.push({ kind: 'giveWay', ...giveWayStand({ mouth: s.mouth, out: s.out, halfWidth: s.minorHalf, bell: s.bell }), site: s.id });
    // The fingerpost's arm points to the place along the A-road: `Kelby` up the road (north), `Ashwell` down it (south). Its board reads from the way in.
    // Where there's a `place` it is a flag, pointing back up the way in and read from the A-road both ways.
    const north = i === 0;
    const dir = { x: s.aDir.x * (north ? -1 : 1), z: s.aDir.z * (north ? -1 : 1) };
    out.push(s.place ? { kind: 'placeFlag', ...at(6, -edge), yaw: Math.atan2(s.out.z, -s.out.x), place: s.place, site: s.id }
      : { kind: 'fingerpost', ...at(6, -edge), yaw: Math.atan2(-dir.z, dir.x), lines: s.lines, site: s.id });
    out.push({ kind: i === 0 ? 'gritBin' : 'gritHeap', ...at(13, edge + 0.4), yaw: yawFacing(-s.out.x, -s.out.z), site: s.id });
  });
  return out;
}

/** A direction sign (directionSigns.ts): its face, the middle of its board, the way it looks and how high its foot is. `posts` are its two posts' x and z, the left as it is read first. */
export interface DirectionSign { kind: 'advance' | 'towns'; site: string; faces: SignFace[]; x: number; z: number; yaw: number; foot: number; posts: [XZ, XZ] }

const OVER_HEDGE = 3.2; // m: the foot of a board that stands in the A-road's hedge line, clear over its top
const ADVANCE_FOOT = 1.5; // m: and of one in the open
const TOWNS_FOOT = 1.1;
const VERGE_CLEAR = 0.6; // m from the tarmac to a board's near edge

/**
 * The A-road's own direction signs at each junction its signs name (#1532): one before the turning for each way along it, on that driver's left, and a pair
 * of flags across the road from the turning, one to each town, facing who comes out of it. `hedged(s, side)` says whether the A-road's hedge runs there.
 */
export function directionSigns(sites: JunctionSite[], a: Pick<FittingRoad, 'samples' | 'halfWidth' | 'length'>, number: string, hedged: (s: number, side: number) => boolean): DirectionSign[] {
  const north = sites[0]?.lines?.[0]; // (the first junction's sign gives the town up the road, the others' the one down it: `junctionFittings`)
  const out: DirectionSign[] = [];
  const stand = (kind: DirectionSign['kind'], site: string, faces: SignFace[], mid: XZ, look: XZ, foot: number): void => {
    const w = Math.max(...faces.map((f) => f.w));
    const apart = w * 0.29; // each post, from the board's middle
    const right = { x: look.z, z: -look.x }; // to who reads it
    out.push({ kind, site, faces, ...mid, yaw: yawFacing(look.x, look.z), foot, posts: [{ x: mid.x - right.x * apart, z: mid.z - right.z * apart }, { x: mid.x + right.x * apart, z: mid.z + right.z * apart }] });
  };
  for (const s of sites) {
    const south = s.lines?.[0];
    if (!s.place || !north || !south) continue;
    const towns = [{ town: north, way: -1 }, { town: south, way: 1 }];
    const sideOf = (d: XZ, left: XZ): Side => (d.x * left.x + d.z * left.z > 0 ? 'left' : 'right');
    for (const { town, way } of towns) {
      const at = s.aS - way * s.advance; // before the turning, to who is heading for `town`
      const p = pointAt(a, at);
      const heading = { x: p.tx * way, z: p.tz * way };
      const left = { x: heading.z, z: -heading.x };
      const face = advanceFace(`${s.id}-${way < 0 ? 'north' : 'south'}`, { number, town: town.replace(/ \d+$/, ''), place: s.place, side: sideOf({ x: -s.out.x, z: -s.out.z }, left) });
      const off = a.halfWidth + VERGE_CLEAR + face.w / 2;
      stand('advance', s.id, [face], { x: p.x + left.x * off, z: p.z + left.z * off }, { x: -heading.x, z: -heading.z }, hedged(at, way) ? OVER_HEDGE : ADVANCE_FOOT);
    }
    const flags = towns.map(({ town, way }) => flagFace(`${s.id}-to-${way < 0 ? 'north' : 'south'}`, { place: town, number, sw: 0.03, end: sideOf({ x: s.aDir.x * way, z: s.aDir.z * way }, s.left) }));
    const off = s.aHalf + 2.4;
    stand('towns', s.id, flags, { x: s.mouth.x + s.out.x * off, z: s.mouth.z + s.out.z * off }, { x: -s.out.x, z: -s.out.z }, TOWNS_FOOT);
  }
  return out;
}

export const PLACE_FLAG_FOOT = 1.85; // m: how high the flag at the turning stands

/** The two faces of the flag at a turning, as `standFlag` takes them: white with a black border, as the road it points along isn't a primary route. */
export const placeFlagFaces = (site: string, place: string): [SignFace, SignFace] => [
  flagFace(`${site}-flag-right`, { end: 'right', place, sw: 0.025 }), flagFace(`${site}-flag-left`, { end: 'left', place, sw: 0.025 }),
];

/** The direction signs as the farm lays them out: none without an A-road or a number on it. */
export function directionSignsOf(net: FittingNet, layout: Parameters<typeof aRoadGaps>[2] & { junctions: Junction[] }): DirectionSign[] {
  const a = net.road('aRoad');
  if (!a?.number) return [];
  const runs = laneHedgeRuns(a, aRoadGaps(net, a, layout));
  return directionSigns(junctionSites(net, layout.junctions), a, a.number, (s, side) => runs.some((r) => r.side === side && s > r.from - 1 && s < r.to + 1));
}

/** Where the A-road's edge is patched across each side road's mouth (`buildRoadMesh`'s `mouths`): metres along it, to just past where the corners' kerbs come down to it, and the side it is on (1 for roadStrip's positive offsets). */
export function junctionMouths(net: Pick<FittingNet, 'roads'>, a: Pick<FittingRoad, 'id' | 'samples' | 'length'>): Array<{ from: number, to: number, side: number }> {
  return net.roads.flatMap((r) => {
    if (!r.junctions?.some((j) => j.onto === a.id)) return [];
    return mouthsOf(r).map((m) => {
      const on = sAlong(a, m.x, m.z);
      const p = pointAt(a, on);
      const s = on + m.lean * m.half * Math.sign(m.tx * p.tx + m.tz * p.tz); // where its middle crosses the edge, which is further along where the two aren't square
      const half = m.halfWidth + m.radius + 0.8; // past where each corner's kerb comes down to it, and the sliver of verge there
      return { from: s - half, to: s + half, side: Math.sign(m.nx * -p.tz + m.nz * p.tx) };
    });
  });
}

/** The cat's eyes down the A-road's middle: [{ x, z, yaw }] every `every` m, a metre short of it so each is in the gap between two dashes (every other one was hard against a dash's end, as a stray mark), none within `half` of a junction's mouth (`breaks`). */
export function catsEyes(a: Pick<FittingRoad, 'length' | 'samples'>, every: number, breaks: RoadGap[] = []): Array<XZ & { yaw: number }> {
  const out: Array<XZ & { yaw: number }> = [];
  for (let s = every - 1; s < a.length - 1; s += every) {
    if (breaks.some((b) => Math.abs(s - b.s) < b.half)) continue;
    const p = pointAt(a, s);
    out.push({ x: p.x, z: p.z, yaw: Math.atan2(p.tx, p.tz) });
  }
  return out;
}

/** The bus bay of the plan on the A-road: { s, length, width, side } with `s` the metres along nearest its plan z, and where the bus stop flag stands. */
export interface LayBy { s: number; length: number; width: number; side: number; flag: XZ & { yaw: number } }

export function layByOf(
  a: Pick<FittingRoad, 'samples' | 'halfWidth' | 'length'> | null | undefined, layBy: { z: number, length: number, width: number, side: number } | null | undefined,
): LayBy | null {
  if (!layBy) return null;
  if (!a) throw new TypeError('a bus bay needs the A-road'); // as reading its samples always did
  const zGame = layBy.z; // game metres
  let s = 0;
  let best = Infinity;
  for (const p of a.samples) {
    const d = Math.abs(p.z - zGame);
    if (d < best) [best, s] = [d, p.s];
  }
  const end = s + layBy.length / 2;
  const q = pointAt(a, end);
  const off = a.halfWidth + layBy.width + 0.8;
  return { s, length: layBy.length, width: layBy.width, side: layBy.side, flag: { x: q.x + q.tz * layBy.side * off, z: q.z - q.tx * layBy.side * off, yaw: Math.atan2(-q.tz * layBy.side, q.tx * layBy.side) } };
}

/** The grit bins at a bend: [{ x, z, yaw }] on the outside of the lane's bend at each planned point, facing the road. */
export function bendBins(road: Pick<FittingRoad, 'halfWidth' | 'samples' | 'length'>, points: number[][]): Array<XZ & { yaw: number }> {
  return points.map(([x, z]): XZ & { yaw: number } => {
    const s = sAlong(road, x, z);
    const side = outsideOf(road, s);
    const p = pointAt(road, s);
    const off = road.halfWidth + 1.4;
    const bx = p.x + p.tz * side * off;
    const bz = p.z - p.tx * side * off;
    return { x: bx, z: bz, yaw: Math.atan2(-p.tz * side, p.tx * side) };
  });
}

/** Whether (x, z) is within `margin` m of the lane's cottages and their gardens, the postbox or the bin stand (layout.laneFittings), where no tree stands. */
export function inLaneFittings(
  layout: { laneFittings?: { cottages: { minX: number, maxX: number, minZ: number, maxZ: number }, postbox: XZ, binStand: XZ } | null },
  x: number, z: number, margin = 0,
): boolean {
  const F = layout.laneFittings;
  if (!F) return false;
  const c = F.cottages;
  if (x > c.minX - margin && x < c.maxX + margin && z > c.minZ - margin && z < c.maxZ + margin) return true;
  return [F.postbox, F.binStand].some((p) => Math.hypot(p.x - x, p.z - z) < margin);
}

/** The A-road's hedge gaps: both sides open at each junction's mouth, the west side open along her land (she has her own hedge there), the bus bay's east side. */
export function aRoadGaps(
  net: Pick<FittingNet, 'roads'>, a: Pick<FittingRoad, 'id' | 'samples' | 'halfWidth' | 'length'>,
  layout: { neighbourLand?: { fields: Array<{ minZ: number, maxZ: number }> } | null, aRoadFittings: { layBy: Parameters<typeof layByOf>[1] } },
): RoadGap[] {
  const gaps: RoadGap[] = junctionBreaks(net, a).map((b) => ({ s: b.s, half: b.half + 3 }));
  const land = layout.neighbourLand;
  if (land) {
    const zs = land.fields.map((f) => [f.minZ, f.maxZ]).flat();
    const s0 = sAlong(a, a.samples[0].x, Math.min(...zs) - 1);
    const s1 = sAlong(a, a.samples[0].x, Math.max(...zs) + 1);
    gaps.push({ s: (s0 + s1) / 2, half: (s1 - s0) / 2 + 2, side: -1 });
  }
  const by = layByOf(a, layout.aRoadFittings.layBy);
  if (by) gaps.push({ s: by.s, half: by.length / 2 + 3, side: by.side });
  return gaps;
}
