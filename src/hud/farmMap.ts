// The farm map on M: what to draw and where, worked out from the layout, the fields and the track, with no canvas or Three.js, so it can
// be tested. North is -z and east is +x, so the map puts x across and z down the page, north up. hud/mapView.ts draws it.

import { createBrook } from '../world/brook.ts';
import type { BrookLayout } from '../world/brook.ts';
import { pointAlong, polygonBounds, polygonEdges, pointInPolygon, distanceToEdges } from '../world/polygons.ts';
import { dutchBarnShape, fieldShedShape, type OutbuildingsLayout } from '../world/outbuildings.ts';
import { neighbourFarmShape, type NeighbourFarmData } from '../world/neighbourFarm.ts';
import { stripPoint } from '../world/layout.ts';
import { STANDING_KINDS } from '../world/fieldPlan.ts';
import { barnFrame } from '../world/barn.ts';
import { nearestTrackFraction } from '../world/startLine.ts';
import { roadNetwork, type RoadDef } from '../world/roads.ts';
import { roadOn } from '../world/farLand.ts';
import { villageShape, type VillageData } from '../world/village.ts';
/** A point in metres, as [x, z]. */
export type XZ = readonly number[]; // x and z, as the plan and the world give them
/** A point in metres. */
export interface Point { x: number, z: number }
/** A round thing: its middle and radius in metres. */
export interface Disc { x: number, z: number, r: number }
/** A pond: its middle and its two half widths. */
export interface MapPond { x: number, z: number, rx: number, rz: number }
/** A building's footprint, by its middle and half sizes. */
interface Footprint { x: number, z: number, halfX: number, halfZ: number }
/** A line round a circuit or along a trail (world/track.ts): its points and length. */
interface Along { points: XZ[], totalLength: number }

/** What the map reads of the farm's layout (world/layout.ts), with what the brook reads for the stream's line. */
export interface MapLayout extends BrookLayout {
  roads?: RoadDef[] | null;
  village?: VillageData | null;
  publicLane?: { x: number, halfWidth: number } | null;
  neighbourFarm?: NeighbourFarmData | null;
  stubbleFields?: Record<string, { crop?: string } | undefined> | null;
  hedgeThickness?: number;
  bogs?: ({ track: number, radius: number, x?: undefined, z?: undefined } | { track?: undefined, x: number, z: number, radius: number })[]; // on the track by how far along it, or at a place
  dragStrip?: { x: number; z: number; yaw: number; length: number } | null;
  jumpRamp?: { x: number, z: number, yaw: number, length: number, width: number } | null;
  yard?: { x: number, z: number, radius: number } | null;
  hill?: ({ climb?: { points: XZ[] }, hut?: { x: number, z: number, width: number, length: number }, wood?: Rect | null } & NonNullable<BrookLayout['hill']>) | null;
  barn?: Footprint | null;
  farmhouse?: Footprint | null;
  anchors?: { yard?: { yaw?: number } };
  fuelTank?: Point | null;
  dieselBowser?: Point | null;
  muckHeap?: Footprint | null;
  paddock?: { x: number, z: number, half: number } | null;
  logYard?: { stack?: { x: number, z: number, yaw?: number }, piles?: number[][] } | null;
  road: { fromX: number, toX: number, hedgeTo?: number, z: number };
  dutchBarn: NonNullable<OutbuildingsLayout['dutchBarn']>;
  fieldShed: NonNullable<OutbuildingsLayout['fieldShed']>;
  trackName?: string;
  fields: { name: string, label?: string }[];
  trackHalfWidth: number;
  farmstead?: { garden?: Rect, orchard?: Rect } | null;
}

/** The hill's pasture and its stream and ford (world/hill.js). */
interface MapHill { pasture: Rect, lane: { x: number, toZ: number }, top: number, pond?: MapPond | null, streamZ(x: number): number, halfAt(x: number): number }
/** The wood, its circuit and its trail (world/woods.ts). */
export interface MapWoods {
  rect: Rect, track: Along, leadIn: XZ[], halfWidth: number, trail?: { name: string } | null, trailTrack: Along | null, trailHalf: number, circuitName: string,
  oaks?: { x: number, z: number, s: number }[] | null, bogs: { x: number, z: number, radius: number }[], pond?: MapPond | null, at(d: number): Point, trailAt(d: number): Point,
}
/** The gravel pit (world/quarry.ts). */
export interface MapQuarry {
  name: string, rect: Rect, climb: { points: XZ[] }, pond: MapPond, roadPoints: Point[], rampPoints: Point[], roadHalf: number, pit: { heaps: Disc[] },
  heapBuried(x: number, z: number): boolean,
  frameAt(a: number, r: number): Point, rimAt(a: number): number, floorEdge(a: number): number,
}
/** What the map reads of the farm's fields (world/fields.js createFields). */
export interface MapFields {
  farm: Rect;
  areas: Record<string, Rect>;
  polygons: Record<string, XZ[]>;
  kinds?: Record<string, string>;
  hedges: HedgeLine[];
  boundaries?: HedgeLine[];
  hill?: MapHill | null;
  woods?: MapWoods | null;
  quarry?: MapQuarry | null;
}
/** The lap's track (world/track.ts): its points and a point a share of the way round. */
export interface MapTrack { points: XZ[], sample(f: number): Point }

/** What the map reads of the road network (world/roads.ts roadNetwork). */
interface RoadNet {
  roads: { id: string, name?: string, map?: boolean, halfWidth: number, pads: { x: number, z: number, radius: number }[] }[];
  pointsAlong(id: string, o: { step: number }): Point[];
}
/** A road as the map draws it: its middle line, half width and any round hardstanding. `drawn` is the line with the way on past each end that carries on, off the sheet's edge (#1539). */
export interface MapRoad { id: string, name?: string, points: XZ[], drawn: XZ[], half: number, pads: Disc[] }
/** A building or a small thing in the yard, as a rectangle and its colour. */
export interface MapBuilding { name: string, rect: Rect, fill: string }
/** The pit as the map draws it (`quarryOutline`). */
export interface QuarryOutline { rim: XZ[], floor: XZ[], roads: XZ[][], roadHalf: number, pond: MapPond, heaps: Disc[], climb: XZ[] }

/** Everything fixed on the map, in metres (`farmMapFeatures`). */
export interface MapFeatures {
  bounds: Rect & { ground: Rect };
  ground: Rect;
  key: Rect;
  areas: { kind: string, rect: Rect, points: XZ[], fieldKind?: string, fill: string }[];
  hedges: { x1: number, z1: number, x2: number, z2: number, width: number, wall: boolean, fence?: boolean }[];
  gates: { from: Point, to: Point, shut: boolean }[];
  stream: { x: number, z: number, half: number }[];
  ford: { x: number, z: number, half: number } | null;
  pond: MapPond | null;
  roads: MapRoad[];
  track: { points: XZ[], half: number };
  bogs: Disc[];
  ramp: XZ[] | null;
  woodsTrack: { points: XZ[], leadIn: XZ[], half: number } | null;
  woodsTrail: { points: XZ[], half: number } | null;
  woodsBogs: Disc[];
  woodsOaks: { x: number, z: number, s: number }[];
  woodsPond: MapPond | null;
  woodland: Rect | null;
  quarryPit: QuarryOutline | null;
  buildings: MapBuilding[];
  small: MapBuilding[];
  muckHeap: { x: number, z: number, rx: number, rz: number } | null;
  paddock: Rect | null;
  yard: Disc | null;
  wood: Rect | null;
  woodpile: { stack: XZ[], rounds: Disc[] } | null;
  labels: MapLabel[];
  marks: { kind: 'start' | 'finish', x: number, z: number }[];
  neighbourYard: Rect | null;
  garden: Rect | null;
  orchard: Rect | null;
}
/** A hedge or wall along its line (world/fieldMap.js), with its gaps: gates or open. */
export interface HedgeLine { x1: number, z1: number, dx: number, dz: number, length: number, gaps: { at: number, half: number, gate?: boolean, shut?: boolean }[], kind?: string }
/** A rectangle in metres. */
export interface Rect { minX: number, maxX: number, minZ: number, maxZ: number }
/** A name to write on the map: a field's in a larger hand, a place's smaller; `reserve` is the most it can say, `dynamic` that the view adds a count. */
export interface MapLabel { text: string, x: number, z: number, kind: 'field' | 'place', reserve?: string, id?: string, dynamic?: boolean }
/** Something drawn where it is: you, a girl, a vehicle, an item. */
export interface MapMarker { x: number, z: number }
/** Metres to pixels and back, for a sheet `width` by `height`. */
export interface MapTransform {
  scale: number;
  width: number;
  height: number;
  toMap(x: number, z: number): [number, number];
  toWorld(u: number, v: number): [number, number];
}

export const DEFAULT_MAP_PARAMS = {
  size: 0.88, // the map's side as a share of the shorter side of the screen
  opacity: 0.96, // how solid the paper is over the game
  markerScale: 1, // the vehicles, items and people drawn this many times their usual size
};

export const MAP_PARAM_RANGES = {
  size: [0.4, 1, 0.01],
  opacity: [0.3, 1, 0.01],
  markerScale: [0.5, 2.5, 0.05],
};

// A muted Ordnance Survey palette: fields in their own colours, hedges dark green, the road grey, the track brown.
/** Metres of the neighbours' land shown round the farm and the hill. */
export const MAP_MARGIN = 6;
/** The least metres of paper added below the ground for the key (#360): it has a strip of its own and never stands on the map. */
export const MAP_KEY_STRIP = 31;
/** How much of the ground's height the key's strip is, when that is more than `MAP_KEY_STRIP`. */
export const MAP_KEY_SHARE = 0.16;

export const MAP_COLOURS = {
  paper: '#e9e4d4',
  outside: '#d5d8bd',
  grass: '#b9cf94',
  barley: '#e3dcae',
  wheat: '#e6d39c',
  verge: '#c3d6a0',
  lane: '#aac487',
  pasture: '#a9bf86',
  wood: '#7fa268',
  woodland: '#9cb87c', // the north wood's ground, under its sprinkle of trees
  quarryField: '#b3bf8c', // the gravel pit's rough field
  arable: '#e6d39c', // a field a plan calls arable, when it is not one of today's two stubble fields
  hay: '#cfd99a',
  ley: '#bfd48e',
  rough: '#c4c39a',
  pit: '#cdbf9a', // the pit's walls
  pitFloor: '#bfae86', // and its floor and haul road
  hedge: '#3f6b35',
  wall: '#8a8576', // a drystone wall, grey
  gate: '#7d7d7d',
  road: '#9a9893',
  roadEdge: '#6f6d68',
  track: '#a5835c',
  trail: '#d6bf8e', // the Fern Trail, paler than the tracks
  gravel: '#c6bba5',
  bog: '#6e5539',
  water: '#6f9cc0',
  building: '#5b4d42',
  shed: '#7d6c5c',
  muck: '#6b5236',
  fence: '#8a6a45',
  ink: '#2c2a26',
  label: '#4a4438',
  start: '#2e9a44', // a start (the cones are the same green)
  finish: '#1f6dcc', // and a finish
};

/** The rect a rect and another make together. */
const pick = (p: { x: number, z: number }): { x: number, z: number } => ({ x: p.x, z: p.z });
const union = (a: Rect, b: Rect): Rect => ({ minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX), minZ: Math.min(a.minZ, b.minZ), maxZ: Math.max(a.maxZ, b.maxZ) });
const centred = (x: number, z: number, hx: number, hz: number): Rect => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

/** The strip of paper under `ground` the key stands in: a share of its height, but never less than `MAP_KEY_STRIP` m. */
export const keyStripHeight = (ground: Rect): number => Math.max(MAP_KEY_STRIP, Math.round((ground.maxZ - ground.minZ) * MAP_KEY_SHARE));

/**
 * The ground the map covers: the farm (its outline's box if it has one), every field inside its hedges, and any `extra` rectangles (the places
 * across the lane, the roads), with `margin` metres round them. `ground` is that, and `bounds` is the whole sheet, with the key's strip added
 * below it, so the key never lands on the ground.
 */
export function mapBounds(fields: { farm: Rect, areas: Record<string, Rect> }, margin = MAP_MARGIN, extra: Rect[] = []): Rect & { ground: Rect } {
  let r: Rect = { ...fields.farm };
  for (const a of Object.values(fields.areas)) r = union(r, a);
  for (const e of extra) r = union(r, e);
  const ground = { minX: r.minX - margin, maxX: r.maxX + margin, minZ: r.minZ - margin, maxZ: r.maxZ + margin };
  return { ...ground, ground, maxZ: ground.maxZ + keyStripHeight(ground) };
}

/**
 * Fitting `bounds` into a `width` by `height` box, keeping its shape and centring it: metres to pixels and back. `scale` is pixels a metre.
 */
export function mapTransform(bounds: Rect, width: number, height: number): MapTransform {
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxZ - bounds.minZ;
  const scale = Math.min(width / w, height / h);
  const ox = (width - w * scale) / 2;
  const oy = (height - h * scale) / 2;
  return {
    scale,
    width,
    height,
    toMap: (x: number, z: number): [number, number] => [ox + (x - bounds.minX) * scale, oy + (z - bounds.minZ) * scale],
    toWorld: (u: number, v: number): [number, number] => [bounds.minX + (u - ox) / scale, bounds.minZ + (v - oy) / scale],
  };
}

/**
 * The lengths of hedge actually grown along a hedge line, between its gaps, as segments, and the gates in it. Open gaps are left out, gates
 * are drawn across their gap.
 */
export function hedgeRuns(h: HedgeLine): { runs: [Point, Point][], gates: { from: Point, to: Point, shut: boolean }[] } {
  const at = (s: number): Point => pointAlong(h, s);
  const gaps = [...h.gaps].sort((a, b) => a.at - b.at);
  const runs: [Point, Point][] = [];
  let from = 0;
  for (const g of gaps) {
    const a = Math.max(0, g.at - g.half);
    if (a > from) runs.push([at(from), at(a)]);
    from = Math.max(from, Math.min(h.length, g.at + g.half));
  }
  if (h.length > from) runs.push([at(from), at(h.length)]);
  const gates = gaps.filter((g) => g.gate).map((g) => ({ from: at(g.at - g.half), to: at(g.at + g.half), shut: !!g.shut }));
  return { runs, gates };
}

/** A rotated rectangle's corners: centred on (x, z), `along` m long the way `yaw` points (0 is +z), `across` m wide. */
export function boxCorners(x: number, z: number, yaw: number, along: number, across: number): XZ[] {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const a = along / 2;
  const c = across / 2;
  return [
    [x + fx * a - fz * c, z + fz * a + fx * c],
    [x + fx * a + fz * c, z + fz * a - fx * c],
    [x - fx * a + fz * c, z - fz * a - fx * c],
    [x - fx * a - fz * c, z - fz * a + fx * c],
  ];
}

/**
 * A road's line with the way on past each end that carries on (`roadOn`, world/farLand.ts), run off the edge of `ground` by more than the road is wide, as a road
 * leaves an Ordnance Survey sheet (#1539). An end that is really an end stays where it is. hud/mapView.ts cuts it at the sheet's edge.
 */
export function offTheSheet(points: XZ[], half: number, ground: Rect): XZ[] {
  const past = ([x, z]: XZ): number => Math.max(ground.minX - x, x - ground.maxX, ground.minZ - z, z - ground.maxZ);
  const on = (end: XZ): XZ[] => {
    const way = roadOn(end[0], end[1])?.slice(1) ?? [];
    const out = way.findIndex((p) => past(p) > half * 2);
    return out < 0 ? way : way.slice(0, out + 1);
  };
  return [...on(points[0]).reverse(), ...points, ...on(points[points.length - 1])];
}

/**
 * Everything fixed on the map, in metres: the fields, hedges and gates, the road and the track, the stream and the ford, the buildings and
 * the bits of the yard, and the names to write on it. `track` is the world's Track (its `points` and `sample`).
 */
export function farmMapFeatures(layout: MapLayout, fields: MapFields, track: MapTrack, margin = MAP_MARGIN): MapFeatures {
  const C = MAP_COLOURS;
  const A = fields.areas;
  // Everything else the map must hold: the roads (the lane runs past the farm's east hedge), the village and the neighbour across the lane.
  const net: RoadNet = roadNetwork(layout);
  // Every road in the network, unless it says `map: false`: its middle line, half width and any round hardstanding, drawn by hud/mapView.ts.
  const middles = net.roads.filter((r) => r.map !== false).map((r) => ({ id: r.id, name: r.name, points: net.pointsAlong(r.id, { step: 4 }).map((p): XZ => [p.x, p.z]), half: r.halfWidth, pads: r.pads.map((q) => ({ x: q.x, z: q.z, r: q.radius })) }));
  const extra: Rect[] = middles.map((r) => {
    const xs = r.points.map((p) => p[0]);
    const zs = r.points.map((p) => p[1]);
    return { minX: Math.min(...xs) - r.half, maxX: Math.max(...xs) + r.half, minZ: Math.min(...zs) - r.half, maxZ: Math.max(...zs) + r.half };
  });
  if (layout.village?.area) extra.push(layout.village.area);
  if (layout.village?.approach) extra.push(layout.village.approach.farm.yard); // the small farm on the lane's approach (#819) is north of the street's area
  if (layout.neighbourFarm?.yard) extra.push(layout.neighbourFarm.yard);
  const bounds = mapBounds(fields, margin, extra);
  const ground = bounds.ground;
  // The sheet is fitted to the roads as the game has them, and one that carries on runs off its edge.
  const roads: MapRoad[] = middles.map((r) => ({ ...r, drawn: offTheSheet(r.points, r.half, ground) }));
  const hill = fields.hill;
  const crop = (k: string): string | undefined => layout.stubbleFields?.[k]?.crop;
  const fieldFill: Record<string, string> = { grass: C.grass, road: C.verge, end: C.verge, north: crop('north') === 'barley' ? C.barley : C.wheat, south: crop('south') === 'barley' ? C.barley : C.wheat, lane: C.lane, hill: C.pasture, meadow: C.pasture, sheep: C.pasture, riverside: C.pasture, woods: C.woodland, quarry: C.quarryField };
  const kindFill: Record<string, string> = { grass: C.grass, arable: C.arable, hay: C.hay, ley: C.ley, wood: C.woodland, pasture: C.pasture, rough: C.rough, yard: C.gravel, lane: C.lane };
  const cropFill = (k: string): string | null => (crop(k) ? (crop(k) === 'barley' ? C.barley : C.wheat) : null);
  const kindOf = (k: string): string | undefined => fields.kinds?.[k];
  const kindColour = (k: string | undefined): string | undefined => (k === undefined ? undefined : kindFill[k]);
  const areas = Object.entries(A).map(([kind, rect]) => ({
    kind, rect, points: fields.polygons[kind], fieldKind: kindOf(kind), fill: fieldFill[kind] ?? cropFill(kind) ?? kindColour(kindOf(kind)) ?? C.grass,
  }));

  const hedges: MapFeatures['hedges'] = [];
  const gates: MapFeatures['gates'] = [];
  // What stands along the fields' edges (#1448): the hedges, Home Ground's rails and the pit's post and wire (`STANDING_KINDS`). A line the plan names that
  // has nothing built on it yet (the drystone walls, #696) is left off, so the map shows only what is on the ground.
  for (const h of fields.boundaries ? fields.boundaries.filter((b) => STANDING_KINDS.includes(b.kind ?? 'hedge')) : fields.hedges) {
    const { runs, gates: g } = hedgeRuns(h);
    const fence = h.kind === 'rail' || h.kind === 'fence';
    for (const [a, b] of runs) hedges.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width: fence ? 0.6 : layout.hedgeThickness ?? 1.8, wall: h.kind === 'wall', ...(fence && { fence }) });
    gates.push(...g);
  }

  // The stream across the bottom of the pasture, wider over the ford.
  const stream: MapFeatures['stream'] = [];
  let ford: MapFeatures['ford'] = null;
  if (hill) {
    for (let x = hill.pasture.minX; x <= hill.pasture.maxX + 1e-6; x += 2) stream.push({ x, z: hill.streamZ(x), half: hill.halfAt(x) });
    ford = { x: hill.lane.x, z: hill.streamZ(hill.lane.x), half: hill.halfAt(hill.lane.x) };
    // On under the hedge as the brook, as far as the map goes (it is out of sight in the culvert under the lane, so its width pinches there).
    for (const p of createBrook(layout)?.line(2) ?? []) if (p.x > hill.pasture.maxX && p.x <= bounds.maxX) stream.push(p);
  }

  const pond = hill?.pond ?? null;
  const woods = fields.woods;
  const quarry = fields.quarry;
  const woodsTrack = woods ? { points: woods.track.points, leadIn: woods.leadIn, half: woods.halfWidth } : null;
  const woodsTrail = woods?.trail ? { points: trailOf(woods).points, half: woods.trailHalf } : null;
  const woodsOaks = woods?.oaks ? woods.oaks.map((o) => ({ x: o.x, z: o.z, s: o.s })) : []; // one dot each, where the wood dealt them
  const woodsBogs = woods ? woods.bogs.map((b) => ({ x: b.x, z: b.z, r: b.radius })) : [];

  const bogs = (layout.bogs ?? []).map((b) => {
    const p = b.track !== undefined ? track.sample(b.track) : b;
    return { x: p.x, z: p.z, r: b.radius };
  });

  const strip = layout.dragStrip;
  const r = layout.jumpRamp;
  const ramp = r ? boxCorners(r.x + Math.sin(r.yaw) * r.length / 2, r.z + Math.cos(r.yaw) * r.length / 2, r.yaw, r.length, r.width) : null;

  // Every start (green) and finish (blue), so they can be found from across the farm: the lap's line by the yard (both in one, so a start), the
  // drag strip, the hill climb and the pit climb. Amy's cone course has START and FINISH cones of its own since #831 but isn't marked yet.
  const marks: MapFeatures['marks'] = [];
  const lap = layout.yard ? track.sample(nearestTrackFraction(track, layout.yard.x, layout.yard.z)) : null;
  if (lap) marks.push({ kind: 'start', x: lap.x, z: lap.z });
  if (strip) marks.push({ kind: 'start', ...pick(stripPoint(strip, 0, 0)) }, { kind: 'finish', ...pick(stripPoint(strip, strip.length, 0)) });
  for (const pts of [layout.hill?.climb?.points, quarry?.climb?.points]) {
    if (pts && pts.length > 1) marks.push({ kind: 'start', x: pts[0][0], z: pts[0][1] }, { kind: 'finish', x: pts[pts.length - 1][0], z: pts[pts.length - 1][1] });
  }

  const dutch = dutchBarnShape(layout);
  const shed = fieldShedShape(layout);
  const b = layout.barn;
  const buildings: MapBuilding[] = [];
  if (b) {
    const f = barnFrame(layout); // drawn in the barn's own frame and turned with it
    const mid = f.toWorld(b.x, b.z);
    const [hx, hz] = f.q % 2 ? [b.halfZ, b.halfX] : [b.halfX, b.halfZ];
    buildings.push({ name: 'barn', rect: centred(mid.x, mid.z, hx, hz), fill: C.building });
  }
  if (dutch) buildings.push({ name: 'dutchBarn', rect: dutch.roof, fill: C.building });
  if (shed) buildings.push({ name: 'fieldShed', rect: shed.outer, fill: C.building });
  const hut = layout.hill?.hut;
  if (hut) buildings.push({ name: 'hut', rect: centred(hut.x, hut.z, hut.width / 2, hut.length / 2), fill: C.building });
  const nf = neighbourFarmShape(layout);
  if (nf) buildings.push({ name: 'neighbourHouse', rect: nf.house.outer, fill: C.building }, ...[nf.house.wing, nf.house.leanTo].filter((d) => !!d).map((d, i) => ({ name: i ? 'neighbourLeanTo' : 'neighbourWing', rect: d.outer, fill: C.building })), { name: 'neighbourBarn', rect: nf.barn.outer, fill: C.building });
  if (nf?.parlour) {
    const { tankRoom, slurry } = nf;
    if (!tankRoom || !slurry) throw new TypeError('farmMap: a parlour without its tank room and slurry store');
    buildings.push({ name: 'neighbourParlour', rect: nf.parlour.outer, fill: C.building }, { name: 'neighbourTankRoom', rect: tankRoom.outer, fill: C.building }, { name: 'neighbourSlurry', rect: slurry.outer, fill: C.building });
  }
  const v = layout.village;
  if (v) {
    const built = villageShape(layout); // as the village builds them, turned the way each faces
    for (const k of ['pub', 'shop', 'garage'] as const) {
      const s = built?.[k];
      if (s) buildings.push({ name: k, rect: { ...s.outer }, fill: C.building });
    }
    for (const c of v.cottages ?? []) buildings.push({ name: `cottage ${c.id}`, rect: centred(c.x, c.z, c.halfX, c.halfZ), fill: C.building });
    // The lane's approach (#819): its three houses, the small farm's house and barn, as the village builds them (turned a quarter for those facing the lane).
    for (const b of built?.laneBuildings ?? []) buildings.push({ name: `lane ${b.id}`, rect: { ...b.outer }, fill: C.building });
  }
  const fh = layout.farmhouse; // the farm's own house, once it has one (#693)
  if (fh) buildings.push({ name: 'farmhouse', rect: centred(fh.x, fh.z, fh.halfX, fh.halfZ), fill: C.building });
  const small: MapBuilding[] = [];
  const yardTurned = Math.abs(Math.sin(layout.anchors?.yard?.yaw ?? 0)) > 0.7; // a quarter turn of the yard turns a tank's rectangle with it
  const side = (o: Point, w: number, l: number): [number, number] => (yardTurned ? [l, w] : [w, l]);
  if (layout.fuelTank) small.push({ name: 'fuelTank', rect: centred(layout.fuelTank.x, layout.fuelTank.z, ...side(layout.fuelTank, 0.8, 1.4)), fill: C.shed });
  if (layout.dieselBowser) small.push({ name: 'dieselBowser', rect: centred(layout.dieselBowser.x, layout.dieselBowser.z, ...side(layout.dieselBowser, 0.7, 1.2)), fill: C.shed });
  const m = layout.muckHeap;
  const muckHeap = m ? { x: m.x, z: m.z, rx: m.halfX, rz: m.halfZ } : null;
  const p = layout.paddock;
  const paddock = p ? centred(p.x, p.z, p.half, p.half) : null;
  // The woodpile (items/logSplitter.ts): the stack and the rounds lying by it. Its label carries the stack's count, which the view adds as it draws.
  const ly = layout.logYard;
  const woodpile = ly?.stack ? {
    stack: boxCorners(ly.stack.x, ly.stack.z, ly.stack.yaw ?? 0, WOODPILE_LENGTH, WOODPILE_WIDTH),
    rounds: (ly.piles ?? []).map(([x, z]) => ({ x, z, r: 1.3 })),
  } : null;
  const yard = layout.yard ? { x: layout.yard.x, z: layout.yard.z, r: layout.yard.radius } : null;
  const wood = layout.hill?.wood ?? null;

  // Names on the map. Fields in a larger hand, places smaller, each where there's room for it.
  const labels: MapLabel[] = [];
  const field = (text: string, x: number, z: number): number => labels.push({ text, x, z, kind: 'field' });
  const place = (text: string, x: number, z: number, dz = 0): number => labels.push({ text, x, z: z + dz, kind: 'place' });
  // A name written along a line (a road, a circuit, a trail) goes at the first of its spots that is clear of the names already written, so it is
  // placed once every name pinned to one spot is down; if none is clear, the first. `spots` are [x, z] in metres, most wanted first.
  const along: { text: string, spots: XZ[] }[] = [];
  const placeAlong = (text: string, spots: XZ[]): number => along.push({ text, spots });
  if (v) {
    // Nether Thornby across the lane: its name, and the three buildings you'd go to.
    if (v.green) place(v.name, v.green.x, v.green.z, -v.green.r - 45); // the street is 325 m long: the name is north of its green, above the pub's
    if (v.pub) place('Pub', v.pub.x, v.pub.z, -v.pub.halfZ - 3);
    if (v.shop) place('Shop', v.shop.x, v.shop.z, -v.shop.halfZ - 3);
    if (v.garage) place('Garage', v.garage.x - 46, v.garage.z); // beside it, over the lane: it is on the street's corner, among the names of the rest (#1520)
  }
  if (fh) place('Farmhouse', fh.x, fh.z, fh.halfZ + 3);
  if (woodpile && ly?.stack) labels.push({ text: 'Woodpile', reserve: WOODPILE_RESERVE, id: 'woodpile', dynamic: true, x: ly.stack.x, z: ly.stack.z - 5, kind: 'place' });
  // The other roads, named along their length (the farm road has its own, placed by hand below). A name is kept inside the ground, whatever the road's end.
  const sheet = 700 / Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ); // about how many pixels a metre, for how far to keep a name in
  for (const rd of roads) {
    const mid = rd.points[Math.floor(rd.points.length * 0.6)]; // a little past the middle: the middle of the lane is the farm road's junction
    const inVillage = v?.area && mid[0] >= v.area.minX && mid[0] <= v.area.maxX && mid[1] >= v.area.minZ && mid[1] <= v.area.maxZ;
    if (rd.id === 'farm' || !rd.name || inVillage) continue; // the village's own name stands for its street
    const text = cap(rd.name);
    const half = (text.length * 6) / 2 / sheet + 3;
    const beside = (pt: XZ): XZ => [Math.min(ground.maxX - half, Math.max(ground.minX + half, pt[0] - rd.half - half)), pt[1]];
    placeAlong(text, [0.6, 0.5, 0.7, 0.4, 0.8, 0.3, 0.9, 0.2].map((f) => beside(rd.points[Math.floor(rd.points.length * f)])));
  }
  if (hut) place('Hut', hut.x - 2, hut.z - 7.5);
  if (b) place('Barn', barnFrame(layout).toWorld(b.x - 5, b.z + b.halfZ + 6).x, barnFrame(layout).toWorld(b.x - 5, b.z + b.halfZ + 6).z); // south-west of it (turned with the barn), clear of the quads parked in the yard (which has no name: it's crowded)
  if (paddock && p) place('Paddock', p.x, p.z, p.half + 4);
  if (r) place('Jump', r.x, r.z, 10); // south of the ramp: the lap's name is north of it
  if (roads.some((r) => r.id === 'farm')) place('The drive', (layout.road.fromX + (layout.road.hedgeTo ?? layout.road.toX)) / 2 - 20, layout.road.z - 9);
  if (dutch) place('Dutch barn', layout.dutchBarn.x - 4, layout.dutchBarn.z - layout.dutchBarn.halfZ - 4);
  if (shed) place('Field shed', layout.fieldShed.x - 22, layout.fieldShed.z + 1); // west of it: the muck heap's name is east
  if (nf) place('Neighbour', nf.yard.minX + 14, nf.yard.minZ + 7);
  if (m) place('Muck heap', m.x, m.z, m.halfZ + 4);
  if (hill && ford) { // the ford is there whenever the hill is
    place('Lane', hill.lane.x + 9, (hill.top + hill.lane.toZ) / 2);
    place('Ford', hill.lane.x + 9, ford.z + 1);
    place('Stream', hill.pasture.maxX - 85, hill.streamZ(hill.pasture.maxX - 85) + 12); // below the water, well west of the river crossing's name
    const cr = layout.hill?.river?.crossing ? createBrook(layout)?.crossing() : null; // from the crossing's one anchor (#999)
    if (cr) { const p = cr.landing(1, 5); place('River crossing', p.x, p.z); }
  }
  if (wood) place('Wood', (wood.minX + wood.maxX) / 2, (wood.minZ + wood.maxZ) / 2);
  if (woods) {
    // On the way back to the junction, in the open by the gate, or further round where that is taken.
    placeAlong(woods.circuitName, [0.97, 0.9, 0.85, 0.8, 0.75, 0.7].map((f) => { const p = woods.at(woods.track.totalLength * f); return [p.x + 6, p.z - 10]; }));
    if (woods.trail) {
      placeAlong(woods.trail.name, [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.1].map((f) => { const t = woods.trailAt(trailOf(woods).totalLength * f); return [t.x, t.z - 9]; }));
    }
    if (woods.pond) place('Pond', woods.pond.x, woods.pond.z, woods.pond.rz + 4);
  }
  if (quarry) {
    field(quarry.name, quarry.rect.maxX - 26, quarry.rect.maxZ - 20);
    place('Pit climb', quarry.climb.points[2][0], quarry.climb.points[2][1], 34); // below where the line finishes, clear of its marks and inside the lip
    place('Pond', quarry.pond.x + 34, quarry.pond.z, quarry.pond.rz + 4); // to the east, clear of the pit climb's
  }
  const tp = track.sample(0.78);
  place(layout.trackName ?? 'Track', tp.x + 8, tp.z);
  for (const a of along) {
    const taken = labels.map((l) => nameBox(l, sheet));
    const clear = a.spots.find(([x, z]) => { const n = nameBox({ text: a.text, kind: 'place', x, z }, sheet); return !taken.some((r) => overlaps(r, n)); });
    const [x, z] = clear ?? a.spots[0];
    place(a.text, x, z);
  }
  // Each field's name where its field has the most room, clear of the buildings and of every name already written.
  const clear: Rect[] = [...buildings, ...small].map((b) => b.rect);
  for (const l of labels) clear.push(nameBox(l, sheet));
  for (const f of layout.fields) {
    const text = f.label ?? f.name;
    const at = labelSpot(fields.polygons[f.name], clear, nameBox({ text, kind: 'field', x: 0, z: 0 }, sheet));
    field(text, at.x, at.z);
    clear.push(nameBox({ text, kind: 'field', ...at }, sheet));
  }

  // The key, north arrow and scale bar have a strip of their own below the ground (`bounds` is the ground and that strip), at any size of ground.
  // This is the least of it: hud/mapView.ts lays the list out across the whole width of the sheet, which is more than the ground's.
  const key = { minX: bounds.minX + 4, maxX: bounds.maxX - 4, minZ: ground.maxZ + 3, maxZ: bounds.maxZ - 4 };

  return {
    bounds, ground, key, areas, hedges, gates, stream, ford, pond, roads, track: { points: track.points, half: layout.trackHalfWidth }, bogs, ramp,
    woodsTrack, woodsTrail, woodsBogs, woodsOaks, woodsPond: woods?.pond ?? null, woodland: woods ? { ...woods.rect } : null,
    quarryPit: quarry ? quarryOutline(quarry) : null,
    buildings, small, muckHeap, paddock, yard, wood, woodpile, labels, marks,
    neighbourYard: nf ? { ...nf.outline } : null,
    // The farmstead's green patches inside its yard, which the yard's field would otherwise draw as gravel: the walled garden and the orchard (#1199).
    garden: layout.farmstead?.garden ? { minX: layout.farmstead.garden.minX, maxX: layout.farmstead.garden.maxX, minZ: layout.farmstead.garden.minZ, maxZ: layout.farmstead.garden.maxZ } : null,
    orchard: layout.farmstead?.orchard ? { ...layout.farmstead.orchard } : null,
  };
}

/** The pit as the map draws it: its lip and the foot of its walls as outlines, the haul roads, the pond and the heaps. */
export function quarryOutline(quarry: MapQuarry): QuarryOutline {
  const ring = (radius: (a: number) => number): XZ[] => Array.from({ length: 72 }, (_, i): XZ => {
    const a = (i / 72) * Math.PI * 2;
    const p = quarry.frameAt(a, radius(a));
    return [p.x, p.z];
  });
  return {
    rim: ring((a) => quarry.rimAt(a)),
    floor: ring((a) => quarry.floorEdge(a)),
    roads: [quarry.roadPoints, quarry.rampPoints].map((pts) => pts.map((p): XZ => [p.x, p.z])),
    roadHalf: quarry.roadHalf,
    pond: quarry.pond,
    heaps: quarry.pit.heaps.filter((h) => !quarry.heapBuried(h.x, h.z)).map((h) => ({ x: h.x, z: h.z, r: h.r })),
    climb: quarry.climb.points,
  };
}

/** A name that carries a count, `Woodpile (12)`; the name alone while there is no count to say. */
export const countedName = (text: string, n?: number): string => (n === undefined ? text : `${text} (${n})`);

/** The log stack as the map draws it: about as long as 12 logs side by side (`STACK_SHAPE`), a little deeper than a log. */
const WOODPILE_LENGTH = 3.6;
const WOODPILE_WIDTH = 1.2;

/** The most `Woodpile (n)` can say, written out so the label's room is kept for it whatever the count is. */
const WOODPILE_RESERVE = 'Woodpile (99)';

/** The rectangle in metres a name takes, about 6 px a letter for a place and 8 for a field, 14 px tall, at `sheet` pixels a metre. */
export function nameBox(l: Pick<MapLabel, 'text' | 'kind' | 'x' | 'z' | 'reserve'>, sheet: number): Rect {
  const hw = ((l.reserve ?? l.text).length * (l.kind === 'field' ? 8 : 6)) / 2 / sheet;
  const hh = 7 / sheet;
  return { minX: l.x - hw, maxX: l.x + hw, minZ: l.z - hh, maxZ: l.z + hh };
}

/** The woods' trail as a line, which woods with a trail always has (world/woods.ts): the JavaScript threw without it. */
function trailOf(woods: MapWoods): Along {
  if (!woods.trailTrack) throw new TypeError('woods with a trail but no line for it');
  return woods.trailTrack;
}

/**
 * The point in a polygon furthest from its sides (searched on a grid) where a name as big as `box` (a rectangle round the origin) misses every
 * rectangle in `avoid`: somewhere the name has the most room. If there is nowhere clear, the roomiest point anyway.
 */
export function labelSpot(points: XZ[], avoid: Rect[] = [], box: Rect = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }): Point {
  const edges = polygonEdges(points);
  const b = polygonBounds(points);
  const step = Math.max(1, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 60);
  const hits = (x: number, z: number): boolean => avoid.some((r) => x + box.minX < r.maxX && r.minX < x + box.maxX && z + box.minZ < r.maxZ && r.minZ < z + box.maxZ);
  let best = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, d: -1 };
  let bestClear: { x: number, z: number, d: number } | null = null;
  for (let x = b.minX + step / 2; x < b.maxX; x += step) {
    for (let z = b.minZ + step / 2; z < b.maxZ; z += step) {
      if (!pointInPolygon(points, x, z, 0, edges)) continue;
      const d = distanceToEdges(edges, x, z);
      if (d > best.d) best = { x, z, d };
      if (d > (bestClear?.d ?? -1) && !hits(x, z)) bestClear = { x, z, d };
    }
  }
  const { x, z } = bestClear ?? best;
  return { x, z };
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const overlaps = (a: Rect, b: Rect): boolean => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/**
 * Where the markers (you, the girls, the vehicles and the items) go on the map, in pixels. A marker off the map is pinned to its edge,
 * `inset` pixels in, and flagged, so a quad that's gone through a hedge into the neighbours' still shows which way it went.
 */
export function placeMarkers<M extends MapMarker>(markers: M[], transform: Pick<MapTransform, 'toMap' | 'width' | 'height'>, inset = 8): (M & { u: number, v: number, off: boolean })[] {
  return markers.map((mk) => {
    const [u, v] = transform.toMap(mk.x, mk.z);
    const cu = Math.min(transform.width - inset, Math.max(inset, u));
    const cv = Math.min(transform.height - inset, Math.max(inset, v));
    return { ...mk, u: cu, v: cv, off: cu !== u || cv !== v };
  });
}

/** The angle to draw something facing `yaw` (0 is +z, south, down the page) at, clockwise from up the page, for canvas rotate(). */
export const mapAngle = (yaw: number): number => Math.PI - yaw;
