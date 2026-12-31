// What the console's commands need from the game: where things are, putting them somewhere else, the vehicle verbs, the girls' actions
// and the weather. Everything calls the same methods the debug panel and the game itself use.
import { seedLine, seedLink } from '../core/gameSeeds.ts';
import { loadSteps } from '../core/loadSteps.ts';
import { LORRY_PLAN, fromPlan } from '../world/layout.ts';
import { girlActions, type GirlActionsGame, type GirlsUnit } from '../debug/girlActions.ts';
import { jobActions, type JobsGame } from '../debug/jobActions.ts';
import { putRight, startWarm, switchOff, type PutRightGame } from '../debug/vehicleDebug.ts';
import { inABay, parkClear } from '../debug/parkClear.ts';
import { SCENES, runScene } from '../debug/scenes.ts';
import type { SceneGame } from '../debug/sceneSetups.ts';
import { WEATHER_KINDS } from '../world/weather.ts';
import { describeFieldNames } from '../world/fieldNames.ts';
import { plantSite, plantPoint } from '../world/plantSite.ts';
import { pitRide } from '../world/pitScrub.ts';
import type { Quarry } from '../world/quarry.ts';
import type { RoadSample } from '../world/roads.ts';
import { labelSpot, type Point, type Rect, type XZ } from '../hud/farmMap.ts';
import { BUILT_KINDS } from '../world/fieldLandmarks.ts';
import { neighbourGate, type NeighbourFarmData } from '../world/neighbourFarm.ts';
import { barnFrame, barnLocal, benchStand, outsideDoor, type BarnData } from '../world/barn.ts';
import { sAlong } from '../world/laneSigns.ts';
import { layByOf } from '../world/aRoadFittings.ts';
import { gridPlace } from '../world/moor.ts';
import { faceYaw } from '../world/trailProps.ts';
import { waterEdge } from '../world/riverPlaces.ts';
import { pointInPolygon } from '../world/polygons.ts';
import { addRadioMusic, type RadiosGame } from '../vehicle/radiosHost.ts';
import { debugBack, debugLoad, debugUnload, type LoadDebugGame } from '../debug/loadDebug.ts';
import type * as THREE from 'three';
import type { FeatureGuard } from '../core/featureGuard.ts';
import type { FeatureList } from '../core/feature.ts';
import type { FrameStats } from '../core/frameStats.ts';
import type { FrameBreakdown } from '../core/frameBreakdown.ts';
import type { PlayLogWatch } from '../core/playLogWatch.ts';
import type { StutterWatch } from '../core/stutters.ts';
import type { ShaderGame } from '../core/gameShaders.ts';
import type { TreeUnit } from './tree/vehicles.ts';
import type { TreeGirl } from './tree/girls.ts';
import type { CommandHost, Perf, Place } from './commands.ts';
import type { SnowBladeHost } from '../vehicle/snowBladeHost.ts';
import { needs } from '../core/needs.ts';
import { isFigure, setFigure, type FigureGame } from '../npc/figures.ts';
import { FOR_SALE } from '../farm/classifieds.ts';
import { SPAWN_CONDITIONS, spawnVehicle, removeVehicle, farmGame } from '../farm/spawnVehicle.ts';

/** A spot on the plan that may not be on this farm. */
type Maybe = Point | null | undefined;
/** A road as the places read it (world/roads.ts). */
interface Road { length: number, halfWidth: number, samples: RoadSample[], hairpins?: XZ[], ford?: { at: XZ } | null, footpath?: { at: XZ } | null }
/** The farm's roads, by id (world/roads.ts). */
export interface Roads { road(id: string): Road | null | undefined, pointAt(id: string, s: number): Point }
/** A place `tp` can go to: one this farm has, with a finite x and z. */
const isPlace = (p: unknown): p is Point => !!p && typeof p === 'object' && Number.isFinite(Reflect.get(p, 'x')) && Number.isFinite(Reflect.get(p, 'z'));

/** A road's length, from one the farm has. */
function lengthOf(roads: Roads, id: string): number {
  const road = roads.road(id);
  if (!road) throw new TypeError(`this farm has no road "${id}"`);
  return road.length;
}
/** A crossing's or a ford's landing: `side` of the water, `back` metres from it. */
interface Crossing { landing(side: number, back: number): Point }
/** The river or the east brook, as its places read it (world/brook.js). */
export interface Brook {
  riffles?(): { x: number, side: number }[];
  zAt(x: number): number;
  halfAt(x: number): number;
  waterAt(x: number, z: number): number;
  crossing(): Crossing | null; // the river has one
  ford?(): Crossing | null | undefined;
}
/** The wood, as its places read it. */
interface Woods { gate: Point, leadIn: XZ[], trail?: { entrance: Point } | null, circuit: { points: XZ[] }, oak?: Point | null }

/** The plan as the console's places read it: the old farm has only some of it, a stand-in layout less. */
export interface PlacesLayout {
  spawn: { player: Point };
  neighbourFarm?: NeighbourFarmData | null;
  barn?: BarnData | null;
  bench?: Point | null; // the barn's own things, in its frame when it is not turned (barnLocal)
  bottleShelf?: Point | null;
  barnLocal?: { bench?: Point | null, bottleShelf?: Point | null } | null;
  farmstead?: { stackyard: Rect, orchard: Rect, garden: Rect & { gate: { x: number } }, yard?: { wall: Point, gates: Point[], stack: Point } | null } | null;
  dutchBarn: Point & { halfZ: number };
  cars: Record<string, Point | undefined>; // the girls' cars' spots, by model
  laneFittings?: { cottages: Rect, postbox: Point } | null;
  aRoadFittings: { layBy: Parameters<typeof layByOf>[1] };
  moor?: { grids: { near: number[] }[], gate: Point, flushes: (Point & { rx: number })[], trig: { at: XZ }, stile: { at: XZ } } | null;
  farmBridge?: Point | null;
  headlands: { fields: { field: string, ring: XZ[] }[] };
  fields: { name: string, points: XZ[] }[];
  fieldLandmarks: { kind: string, at?: XZ }[]; // a built one has its spot
  yard: Maybe, bonfire: Maybe, bell: Maybe, jumpRamp: Maybe, dragStrip: Maybe, fieldShed: Maybe, muckHeap: Maybe, harrows: Maybe;
  coneCourse?: (Point & { yaw: number }) | null;
  generator?: { stand: Maybe } | null;
  farmAnimals?: { pen: Rect, sty: Rect } | null;
  road?: { pad?: Point | null, fromX: number, toX: number, z: number, grid?: { x: number } | null } | null;
  publicLane: { x: number, open: { minZ: number } };
  village?: { green: Maybe, pub?: { stop: Maybe } | null, approach?: { signs: { z: number }[], farm: { gateway: Point } } | null } | null;
  hill?: {
    lane: { x: number }, stream: { z: number }, river?: { steps?: unknown } | null, riverside?: { maxX: number } | null, viewpoint: Maybe, climb?: { points: XZ[] } | null,
    paddocks?: { east: { terraces?: { stand: Point } | null } } | null, pasture: Rect,
  } | null;
  woods?: Woods | null;
  logYard?: { scenery: unknown, park: Point } | null;
}

/** In front of the Fern Trail's marker post, which stands on the trail's entrance and faces the lead-in: `tp me fern` must not drop you inside it. */
export function fernMarkerSpot(woods: Pick<Woods, 'leadIn' | 'trail'>): Point {
  if (!woods.trail) throw new TypeError('this wood has no trail');
  const { x, z } = woods.trail.entrance;
  const yaw = faceYaw(x, z, woods.leadIn);
  return { x: x + Math.sin(yaw) * 1.5, z: z + Math.cos(yaw) * 1.5 };
}

const DEG = 180 / Math.PI;
const norm = (deg: number): number => ((deg % 360) + 360) % 360;
const round = (v: number, n = 1): number => Math.round(v * 10 ** n) / 10 ** n;

export const VEHICLE_VERBS: { name: string, help: string }[] = [
  { name: 'start', help: 'running and warm, fuel on (no cranking)' },
  { name: 'stop', help: 'ignition off, fuel tap off' },
  { name: 'warm', help: 'engine up to temperature' },
  { name: 'cool', help: 'engine stone cold' },
  { name: 'fill', help: 'fill the tank' },
  { name: 'load', help: 'winch it onto the bale trailer (ramps down at once; not the tractor, UTV or the Tor and the Crag)' },
  { name: 'unload', help: 'pay it back down the trailer\'s ramps' },
  { name: 'rackcan', help: 'stand the red jerry can on its rack, loose (quads with a rack)' },
  { name: 'racktoolbox', help: 'stand the toolbox on its rack, loose' },
  { name: 'strap', help: 'strap down what is on its rack, or undo the strap' },
  { name: 'backcan', help: 'stand the red jerry can in the back of a Tor or Crag, loose' },
  { name: 'backtoolbox', help: 'stand the toolbox in the back of a Tor or Crag, loose' },
  { name: 'clearback', help: 'tip whatever is in the back of a Tor or Crag out onto the ground' },
  { name: 'clearrack', help: 'take whatever is on its rack off, gone from the rack' },
  { name: 'soak', help: 'rain on its windscreen, as in a downpour (the cars, the Tor, the Crag and the UTV)' },
  { name: 'dry', help: 'its windscreen dried off' },
  { name: 'mist', help: 'the glass of its cab misted over, as after a cold wet drive with a full load (the cars, the Tor and the Crag)' },
  { name: 'demist', help: 'the glass of its cab cleared of mist' },
  { name: 'radiomusic', help: 'choose a folder of music to add to the station its radio is tuned to, for this session (the radios in the Tor, the Crag and the cars)' },
  { name: 'fix', help: 'put right, as the panel does: faults, plug, filter, wear, seizure, water, diesel, a flat or loose battery (quirks and the fuel stay)' },
];

/** In front of the workbench, inside the barn, whichever way the barn is turned. */
export function benchSpot(layout: Pick<PlacesLayout, 'barn' | 'bench' | 'barnLocal'>): Maybe {
  return benchStand(layout);
}

/** Where you stand to look at the bottle shelf (#246): 1.3 m out from the wall it stands against. */
export function shelfSpot(layout: Pick<PlacesLayout, 'barn' | 'bottleShelf' | 'barnLocal'>): Maybe {
  const s = barnLocal(layout).bottleShelf;
  return s && layout.barn ? barnFrame(layout).toWorld(s.x, s.z + 1.3) : null;
}

/** The farmstead's places (#682): the stackyard, the orchard, the garden's gate and the cars, and the yard's dressing (#817): the barn wall's gear, Home Ground's steel gate and the stackyard's bales. */
export function farmsteadPlaces(layout: Pick<PlacesLayout, 'farmstead' | 'dutchBarn' | 'cars'>): Partial<Record<string, Point>> {
  const f = layout.farmstead;
  if (!f) return {}; // (the places read as undefined, and are left out)
  const mid = (r: Rect): Point => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
  return {
    stackyard: { x: mid(f.stackyard).x, z: layout.dutchBarn.z + layout.dutchBarn.halfZ + 10 }, // in front of the Dutch barn
    orchard: mid(f.orchard),
    garden: { x: f.garden.gate.x, z: f.garden.maxZ + 3 }, // at its gate, on the yard side
    cars: (() => { const f = needs(layout.cars.finch, "the Finch's spot"); return { x: f.x, z: f.z + 5 }; })(), // in front of the girls' cars
    ...(f.yard && {
      barnwall: { x: f.yard.wall.x + 4, z: f.yard.wall.z + 3 }, // the hose reel, brush, shovel and bucket on the barn's east wall (#817)
      homegate: { x: f.yard.gates[0].x + 6, z: f.yard.gates[0].z + 3 }, // the steel gate at Home Ground's rail
      stackbales: { x: f.yard.stack.x + 6, z: f.yard.stack.z + 9 }, // the square bales under the Dutch barn, and the straw and bale spike beyond
    }),
  };
}

/**
 * Back Lane's places (#686), on the new farm: `backlane` 40 m in from the lane at the north end, `backlaneford` 12 m before the ford, `hairpins` on the road
 * between them, and `footpath` at the fingerpost. The road's own point, so you stand on the tarmac.
 */
export function backLanePlaces(layout: unknown, roads: Roads | null | undefined): Partial<Record<string, Point | null>> {
  const road = roads?.road('backLane');
  if (!road || !roads) return {};
  const onRoad = (s: number): Point => {
    const p = roads.pointAt('backLane', s);
    return { x: p.x, z: p.z };
  };
  const hairpin = road.hairpins?.[0] ? sAlong(road, road.hairpins[0][0], road.hairpins[0][1]) : null;
  const ford = road.ford ? sAlong(road, road.ford.at[0], road.ford.at[1]) : null;
  const path = road.footpath ? sAlong(road, road.footpath.at[0], road.footpath.at[1]) : null;
  return {
    backlane: onRoad(40),
    backlaneford: ford === null ? null : onRoad(ford - 12),
    hairpins: hairpin === null ? null : onRoad((hairpin + (road.hairpins?.[1] ? sAlong(road, road.hairpins[1][0], road.hairpins[1][1]) : hairpin)) / 2),
    footpath: path === null ? null : onRoad(path - 6),
  };
}

/**
 * The A-road's and the lane's places (#687), on the new farm: `junction` 14 m up the lane from the give-way line at the A-road, `villagejunction` the same on the
 * village street's end, `villagelane` the same again at the street's other end, on to the lane, `lanesouth` 30 m before the lane's southern line, `cottages` in front of the pair on the lane, `postbox` at the end of our drive and
 * `busstop` by the A-road's bus bay. Each on the road or its verge, so you stand where you can see the thing. None of them is on the A-road itself, which turns
 * you round.
 */
export function aRoadPlaces(layout: Pick<PlacesLayout, 'laneFittings' | 'aRoadFittings'>, roads: Roads | null | undefined): Partial<Record<string, Point | null>> {
  const lane = roads?.road('lane');
  const stub = roads?.road('streetEnd');
  if (!lane || !roads || !layout.laneFittings) return {};
  const on = (id: string, s: number): Point => {
    const p = roads.pointAt(id, s);
    return { x: p.x, z: p.z };
  };
  const F = layout.laneFittings;
  const by = layByOf(roads.road('aRoad'), layout.aRoadFittings.layBy);
  return {
    junction: on('lane', 17),
    villagejunction: stub ? on('streetEnd', stub.length - 17) : null,
    villagelane: roads.road('street') ? on('street', 17) : null,
    lanesouth: on('lane', lane.length - 45),
    cottages: { x: F.cottages.minX + 3, z: (F.cottages.minZ + F.cottages.maxZ) / 2 },
    postbox: { x: F.postbox.x - 2, z: F.postbox.z },
    busstop: by ? { x: by.flag.x, z: by.flag.z - 4 } : null,
  };
}

/**
 * The Moor's places (#713), on the new farm: `moor` 70 m out on the heather west of the moor gate, `ridge` beside the trig pillar on the ridge, `stile` 9 m
 * short of the ladder stile (the line that turns you round is 1.2 m from the wall), `moorgrid` on Back Lane 10 m before the first cattle grid, `flush` east of the spring's
 * wet flush and `moorsheep` on Back Lane by the summer flock (#821).
 */
export function moorPlaces(layout: Pick<PlacesLayout, 'moor'>, roads: Roads | null | undefined): Partial<Record<string, Point | null>> {
  const M = layout.moor;
  if (!M) return {}; // (a stand-in layout with no Moor)
  const lane = roads?.road('backLane');
  const grid = lane && M.grids[0] ? gridPlace(lane, M.grids[0].near) : null;
  const p = grid && roads ? roads.pointAt('backLane', Math.max(0, grid.s - 10)) : null;
  // The lane's own point nearest 30 m west of the moor gate and 25 m up it: where the summer flock grazes the verge (#821).
  const flockAt = lane?.samples.reduce((best, s) => (Math.hypot(s.x - (M.gate.x - 30), s.z - (M.gate.z - 25)) < Math.hypot(best.x - (M.gate.x - 30), best.z - (M.gate.z - 25)) ? s : best), lane.samples[0]);
  const f = M.flushes[0];
  return {
    flush: { x: f.x + f.rx + 6, z: f.z }, // just east of the spring's flush, to ride into it
    moorsheep: flockAt ? { x: flockAt.x, z: flockAt.z } : null, // on Back Lane beside where the summer flock grazes
    moor: { x: M.gate.x - 70, z: M.gate.z },
    ridge: { x: M.trig.at[0] + 5, z: M.trig.at[1] },
    stile: { x: M.stile.at[0] + 9, z: M.stile.at[1] },
    moorgrid: p ? { x: p.x, z: p.z } : null,
  };
}

/** `tp me to riffle` (#1000): on the gravel bar beside the first riffle below the crossing, a metre and a half up it from the water's edge. */
export function riffleSpot(brook: Brook): Point | null {
  const r = brook.riffles?.()[1];
  return r ? { x: r.x, z: brook.zAt(r.x) + r.side * (waterEdge(brook, r.x, r.side) + 1.5) } : null;
}

/** A gap in a boundary as the river gates' places read it: its two ends, and its gap, shut and with no gate where the river runs through it. */
export interface HostGateway { a?: string, b?: string, pa: Point, pb: Point, gap?: { half: number, shut?: boolean, gate?: unknown } | null }

/**
 * `tp me to rivergate` and `rivergateway` (#998). The first on the river's south bank 7 m upstream of the water gate at Brook Meadow's east end
 * (`eastEnd`, its x), 2 m back from the water, so `face me 90` looks at it; the second 6 m into Brook Meadow through the gateway from Hay Meadow,
 * beside its open leaf (`inMeadow` says which side that is). Either is null on a farm without it.
 */
export function brookMeadowPlaces(
  brook: Brook, gateways: readonly HostGateway[], eastEnd: number, inMeadow: (x: number, z: number) => boolean,
): { rivergate: Point | null, rivergateway: Point | null } {
  const mid = (w: HostGateway): Point => ({ x: (w.pa.x + w.pb.x) / 2, z: (w.pa.z + w.pb.z) / 2 });
  const gates = gateways.filter((w) => w.gap?.shut && !w.gap.gate && Math.abs(mid(w).z - brook.zAt(mid(w).x)) < 4);
  const gate = gates.reduce<HostGateway | null>((best, w) => (!best || Math.abs(mid(w).x - eastEnd) < Math.abs(mid(best).x - eastEnd) ? w : best), null);
  const x = gate ? mid(gate).x - 7 : NaN;
  const rivergate = gate ? { x, z: brook.zAt(x) + waterEdge(brook, x, 1) + 2 } : null;
  const way = gateways.find((w) => w.a === 'hay' && w.b === 'brook');
  let rivergateway = null;
  if (way) {
    const m = mid(way);
    const l = Math.hypot(way.pb.x - way.pa.x, way.pb.z - way.pa.z) || 1;
    const through = [-1, 1].map((s) => ({ x: m.x + (s * (way.pb.x - way.pa.x) * 6) / l, z: m.z + (s * (way.pb.z - way.pa.z) * 6) / l })); // pa to pb crosses the line
    rivergateway = through.find((p) => inMeadow(p.x, p.z)) ?? null;
  }
  return { rivergate, rivergateway };
}

/**
 * The farm's tracks' places (#689), on the new farm: `stonetrack` on the stone track north a third of the way to the pit, `farmbridge` 9 m up the south track from the
 * bridge, `boundarytrack` on the grass track in Lane Field, and `headland` on the headland inside Lane Field's north-west corner.
 */
export function trackPlaces(layout: Pick<PlacesLayout, 'farmBridge' | 'headlands' | 'fields'>, roads: Roads | null | undefined): Partial<Record<string, Point | null>> {
  const bridge = layout.farmBridge;
  if (!bridge || !roads) return {};
  const on = (id: string, f: number): Point => {
    const p = roads.pointAt(id, lengthOf(roads, id) * f);
    return { x: p.x, z: p.z };
  };
  const ring = layout.headlands.fields.find((h) => h.field === 'lanefield')?.ring[0];
  const edge = layout.fields.find((f) => f.name === 'lanefield')?.points[0];
  return {
    stonetrack: on('stoneNorth', 0.35),
    farmbridge: { x: bridge.x, z: bridge.z - 9 },
    boundarytrack: on('boundaryTrack', 0.33), // down the east side, where 0.3 put it before the loop lost 300 m on Hill Pasture (#1061)
    headland: ring && edge ? { x: (ring[0] + edge[0]) / 2, z: (ring[1] + edge[1]) / 2 } : null,
  };
}

/** Something you can carry that `tp` can move: where its model is, and putting it down. */
interface HostItem { model: THREE.Object3D, putDown(at: { x: number, z: number }, yaw: number): unknown }
type MaybeItem = HostItem | null | undefined;
type Describes = { describe(): unknown };
/** The village's sound spots (world/villageSound.js), to stand at each. */
export interface VillageSpots { bridge?: Maybe, pub?: Maybe, shop?: Maybe, pumps?: Maybe, street: Point[] }

/** The game as the console's host reads it: its own calls, and what the buttons it shares with the panel read (the radios, the loads, the shaders,
 * "Put it right", the jobs), each merged with the rest where both read the same thing. */
export type HostGame = HostOwnGame & RadiosGame & LoadDebugGame & Pick<ShaderGame, 'shaderPrep'> & PutRightGame & JobsGame & GirlActionsGame & SceneGame;

/** What the console's host reads of the game for its own calls. */
interface HostOwnGame {
  units: (TreeUnit & GirlsUnit)[]; // as the tree and the girls' actions read them
  trailerOf(quad: Parameters<LoadDebugGame['trailerOf']>[0]): (NonNullable<ReturnType<LoadDebugGame['trailerOf']>> & { motion: { jammed?: boolean } }) | null;
  companions: (TreeGirl & FigureGame['companions'][number])[];
  girlsFigure: FigureGame['girlsFigure'];
  petrolCan: LoadDebugGame['petrolCan'] & HostItem;
  toolbox: LoadDebugGame['toolbox'] & HostItem;
  premixCan: MaybeItem, dieselCan: MaybeItem, oilBottle: MaybeItem, coolantBottle: MaybeItem, antiGelBottle: MaybeItem, plugAdditive: MaybeItem;
  feedBucket: MaybeItem, leads: MaybeItem;
  world: {
    heightAt(x: number, z: number): number;
    layout: PlacesLayout;
    roads: Roads | null | undefined;
    heights: { brook: Brook | null }; // a farm with a river has one
    fields: {
      polygons: Record<string, XZ[]>;
      quarry?: Quarry | null;
      gateways?: HostGateway[]; // the river gates' and the gateway's places read them (#998)
    };
    hutShape?: { footOfSteps: Point } | null;
    spawn: { player: Point & { yaw: number } };
    terrain: { tileSet: { stats(): Perf['ground'] }, paintStats(): Perf['groundPainting'], poolStats(): unknown };
    wear: { stats(): unknown };
    groundFromWorkers: unknown;
    farDetail: { batchStats(): unknown, merge: { spares(): unknown }, standing: { stats(scenery?: boolean): { vehicles: number, still: number, parts: number, walked: number } } };
  };
  scene?: THREE.Object3D | null;
  trafficHost: { places: { rig: { stand: Maybe } }, mover: { status: unknown, bring(): unknown }, collector: { status: unknown, collectNow(): unknown } };
  villageHost: { spots?: VillageSpots | null, mot?: { bay: Maybe, stand(): Maybe } | null };
  pitGates: (Point & { tx: number, tz: number })[] | null; // a farm with the quarry has them
  player: { isRiding: boolean, position: THREE.Vector3, yaw: number, flying?: boolean, moveTo(at: { x: number, y: number, z: number }): unknown };
  riddenUnit: TreeUnit | null | undefined;
  settleGirl(girl: TreeGirl): unknown;
  debugScreenRain(unit: TreeUnit, what: string): unknown;
  debugCabMist(unit: TreeUnit, what: string): unknown;
  rackLoads: LoadDebugGame['rackLoads'] & { debugRack(unit: TreeUnit, what: string): unknown };
  keyBoard: Describes & { debugHangAll(): unknown, debugPut(id: string, at: string): unknown };
  toolBoard: Describes & { debugPut(id: string, where?: string): unknown, debugOpen(open: boolean): unknown };
  bench: {
    manual: { debugOpen(id: string, kind: string, how: { read: boolean }): unknown } | null; // made with the bench
    hand: { debugStep(): unknown, debugShow(tool?: string): unknown, debugYard(id: string | null, job: string): unknown, debugStart(kind: string): unknown };
    debugHoldPart(part: string, kind?: string): unknown;
  };
  tools: { debugDip(unit: TreeUnit | null | undefined, what: string): unknown };
  weather: { name: unknown, temperature: number, band: unknown, rain: number, wet: number, cover: number };
  weatherHost: { setKind(kind: string): unknown, yardCleared(): number, clearYard(): unknown, fillCleared(): unknown };
  snowBladeHost: Pick<SnowBladeHost, 'unit' | 'ploughBehind'>;
  farmBirdsHost?: { describe(): unknown, force(kind: string): unknown, describeFar(): unknown, forceFar(kind: string): unknown } | null;
  neighbourHost?: { describeDairy(): unknown, debugDairy(name: string): unknown } | null;
  farmText(): unknown;
  saveFarm(): unknown;
  farmKeeper: { captureFarm(): unknown, wipe(): unknown, loadJson(json: string): unknown };
  dayEnd: { callItADay(how: { force: boolean }): unknown };
  farm: { seeded: boolean, day: number };
  goingHome: { active: boolean };
  describeGoingHome(): unknown;
  sendGirlsHome(): unknown;
  discoveries: { list: { id: string, text: string }[], learnt: Set<string>, learn(id: string): unknown, forget(): unknown };
  hud: RadiosGame['hud'] & { bucketOpen: boolean };
  showBucketList(): unknown;
  playLog: PlayLogWatch;
  guard: FeatureGuard;
  features: Pick<FeatureList, 'schedule'>;
  renderer: THREE.WebGLRenderer;
  frameStats: FrameStats;
  frameBreakdown: FrameBreakdown;
  stutters: StutterWatch;
  aheadPrograms?: number;
  groundPrimed?: Perf['firstViewGround'];
  graphics: { maxFps: number };
}

/** The console's host: the commands' calls on the game, and the tree's position helpers. */
export function createHost(g: HostGame, { copy = (_text: string): void => {} } = {}): CommandHost {
  const unitOf = (id: string): TreeUnit | undefined => g.units.find((u) => u.id === id);
  const girlOf = (id: string): TreeGirl | undefined => g.companions.find((c) => c.character.id === id);
  const birds = (): NonNullable<HostGame['farmBirdsHost']> => {
    if (!g.farmBirdsHost) throw new TypeError('no birds on this farm');
    return g.farmBirdsHost;
  };
  // For an id the commands have already checked is one of the game's.
  const needUnit = (id: string): TreeUnit => {
    const u = unitOf(id);
    if (!u) throw new TypeError(`no vehicle "${id}"`);
    return u;
  };
  const needGirl = (id: string): TreeGirl => {
    const c = girlOf(id);
    if (!c) throw new TypeError(`no girl "${id}"`);
    return c;
  };
  const items: Record<string, MaybeItem> = {
    'petrol-can': g.petrolCan,
    'premix-can': g.premixCan,
    'diesel-can': g.dieselCan,
    toolbox: g.toolbox,
    'oil-bottle': g.oilBottle,
    'coolant-bottle': g.coolantBottle,
    'anti-gel': g.antiGelBottle,
    'plug-saver': g.plugAdditive,
    'feed-bucket': g.feedBucket,
    leads: g.leads,
  };
  const itemNames = Object.keys(items).filter((k) => items[k]);
  const ground = (x: number, z: number): number => g.world.heightAt(x, z);

  // Where each girl and item was at the start, for `reset`.
  const home: Record<string, Place> = {};
  for (const c of g.companions) home[c.character.id] = { x: c.root.position.x, z: c.root.position.z, heading: c.heading };
  for (const k of itemNames) {
    const item = items[k];
    if (item) home[k] = { x: item.model.position.x, z: item.model.position.z, heading: item.model.rotation.y };
  }

  const layout = g.world.layout;
  const places = (): Record<string, Point> => {
    const quarry = g.world.fields.quarry;
    const farmstead = farmsteadPlaces(layout);
    const backLane = backLanePlaces(layout, g.world.roads);
    const aRoad = aRoadPlaces(layout, g.world.roads);
    const moorSpots = moorPlaces(layout, g.world.roads);
    const trackSpots = trackPlaces(layout, g.world.roads);
    const heard = villageSoundPlaces(g.villageHost.spots); // where each of the village's sounds is its own (#1027)
    const brookMeadow = layout.hill?.river && layout.hill.riverside && g.world.fields.polygons.brook
      ? brookMeadowPlaces(needs(g.world.heights.brook, 'the brook'), g.world.fields.gateways ?? [], layout.hill.riverside.maxX,
        (x, z) => pointInPolygon(g.world.fields.polygons.brook ?? [], x, z))
      : null;
    const spots = {
      start: { x: layout.spawn.player.x, z: layout.spawn.player.z },
      yard: layout.yard,
      barn: layout.barn,
      barndoor: layout.barn && outsideDoor(layout, 8), // in the yard 8 m out of the barn's doors, to hear its swallows and bats (#1246)
      turningcircle: (([x, z]: number[]) => ({ x: x + 12, z: z + 14 }))(fromPlan([LORRY_PLAN.circle.at[0], LORRY_PLAN.circle.at[1]])), // beside the yard's turning circle, where the vehicle mover unloads (#1347)
      bench: benchSpot(layout), // stood in front of the workbench in the barn
      bottleshelf: shelfSpot(layout), // stood in front of the bottle shelf in the barn (#246)
      bonfire: layout.bonfire,
      generator: layout.generator?.stand, // the barn generator's cord end, where a girl stands to pull it
      bell: layout.bell,
      ramp: layout.jumpRamp,
      // Ten metres back from the cone course's START cones, where you ride up to it, with its board ahead on your left (#831).
      cones: layout.coneCourse && { x: layout.coneCourse.x - Math.sin(layout.coneCourse.yaw) * 10, z: layout.coneCourse.z - Math.cos(layout.coneCourse.yaw) * 10 },
      dragstrip: layout.dragStrip,
      dutchbarn: layout.dutchBarn,
      fieldshed: layout.fieldShed,
      muckheap: layout.muckHeap,
      harrows: layout.harrows, // the chain harrows, left at the harrow field's west edge
      backlane: backLane.backlane, // Back Lane, 40 m in from the lane at the north end: the new farm's
      backlaneford: backLane.backlaneford, // 12 m before its ford
      hairpins: backLane.hairpins, // between its two hairpins
      footpath: backLane.footpath, // at the fingerpost of the footpath to Upper Thornby
      junction: aRoad.junction, // up the lane from its give-way line at the A-road: the new farm's (#687)
      villagejunction: aRoad.villagejunction, // the same on the village street's end
      villagelane: aRoad.villagelane, // up the street from its give-way line at the lane (#2299)
      lanesouth: aRoad.lanesouth, // 30 m before the lane's southern line, where you are turned round
      cottages: aRoad.cottages, // in front of the pair of cottages on the lane
      postbox: aRoad.postbox, // the postbox and bin stand at the end of our drive
      busstop: aRoad.busstop, // the bus bay on the A-road and its bus stop flag
      moor: moorSpots.moor, // the common beyond Back Lane, on the heather west of the moor gate: the new farm's (#713)
      ridge: moorSpots.ridge, // beside the trig pillar on the ridge
      stile: moorSpots.stile, // short of the ladder stile in the ridge wall, where climbing it turns you round
      moorgrid: moorSpots.moorgrid, // Back Lane before the first cattle grid onto the common
      flush: moorSpots.flush, // east of the spring's wet flush on the Moor, to ride into it and bog
      moorsheep: moorSpots.moorsheep, // Back Lane by the Moor's summer flock
      stonetrack: trackSpots.stonetrack, // the stone track north of the yard, on the way to the pit: the new farm's (#689)
      farmbridge: trackSpots.farmbridge, // 9 m up the stone track south from the farm bridge over the river's head
      boundarytrack: trackSpots.boundarytrack, // the grass track round the boundary, in Lane Field
      headland: trackSpots.headland, // the grass headland inside Lane Field's north-west corner
      stackyard: farmstead.stackyard, // the new farm's: in front of the Dutch barn
      orchard: farmstead.orchard, // the hens' run and the pig's ark
      garden: farmstead.garden, // the garden plot's gate
      cars: farmstead.cars, // in front of the girls' cars
      barnwall: farmstead.barnwall, // the barn's east wall's gear: the new farm's (#817)
      homegate: farmstead.homegate, // the steel gate at Home Ground's rail
      stackbales: farmstead.stackbales, // the square bales, straw and spike in the stackyard
      sty: layout.farmAnimals ? { x: (layout.farmAnimals.sty.minX + layout.farmAnimals.sty.maxX) / 2, z: layout.farmAnimals.sty.minZ - 1.4 } : null, // outside the pig's sty, at its fence (#1398)
      animals: layout.farmAnimals ? { x: layout.farmAnimals.pen.maxX + 2.5, z: (layout.farmAnimals.pen.minZ + layout.farmAnimals.sty.maxZ) / 2 } : null,
      road: layout.road?.pad ?? (layout.road ? { x: (layout.road.fromX + layout.road.toX) / 2, z: layout.road.z } : null), // the pad, or halfway along the drive
      cattlegrid: layout.road?.grid ? { x: layout.road.grid.x - 8, z: layout.road.z } : null, // the drive's cattle grid, from the yard side
      lane: layout.publicLane ? { x: layout.publicLane.x, z: layout.publicLane.open.minZ + 100 } : null, // the public lane's tarmac, on the farm side of the village turning
      neighbour: neighbourGate(layout), // just inside her gateway, looking into her yard
      village: layout.village?.green, // the green, between the pub and the shop
      carpark: layout.village?.pub?.stop, // the pub's car park
      villagebridge: heard.villagebridge, // on the lane's verge by the bridge over the brook, to hear it under the arch (#1027)
      pubdoor: heard.pubdoor, // in front of the pub's door, for its murmur (#1027)
      shopdoor: heard.shopdoor, // in front of the shop's door, for its bell (#1027)
      pumps: heard.pumps, // on the garage's forecourt by the middle pump, for the pumps and the compressor (#1027)
      streetend: heard.streetend, // at the street's east end by the A-road, for its hum (#1027)
      approach: layout.village?.approach ? { x: layout.publicLane.x, z: layout.village.approach.signs[0].z - 40 } : null, // the lane 40 m before the 30 signs at the village's north approach: the new farm's, #819
      smallfarm: layout.village?.approach ? { x: layout.village.approach.farm.gateway.x - 9, z: layout.village.approach.farm.gateway.z } : null, // on the track in front of the small farm's gateway: the new farm's, #819
      rollingroad: g.trafficHost.places.rig.stand, // beside the tuner's trailer when it is set up (the Farm tab's "Send the tuner" brings it)
      motbay: g.villageHost.mot ? g.villageHost.mot.bay : null, // the MOT bay's middle at Hollis Motors (then `face <vehicle> 0` to sit it along the wall)
      mot: g.villageHost.mot ? g.villageHost.mot.stand() : null, // on foot before the MOT clipboard
      ford: layout.hill ? { x: layout.hill.lane.x, z: layout.hill.stream.z } : null,
      wood: layout.woods ? { x: layout.woods.gate.x, z: layout.woods.leadIn[1][1] } : null,
      fern: layout.woods?.trail ? fernMarkerSpot(layout.woods) : null, // 1.5 m in front of the marker post, which stands on the trail's entrance
      hollowrun: layout.woods ? { x: layout.woods.circuit.points[0][0], z: layout.woods.circuit.points[0][1] } : null,
      woodpile: layout.logYard?.scenery ? { x: layout.logYard.park.x, z: layout.logYard.park.z + 6 } : null, // the woodpile at the wood's gate, with its lean-to and block: the new farm's, #683
      veteranoak: layout.woods?.oak ? { x: layout.woods.oak.x, z: layout.woods.oak.z + 12 } : null, // the great oak in the glade by the pond, twelve metres south of it
      river: layout.hill?.river ? needs(needs(g.world.heights.brook, 'the brook').crossing(), "the river's crossing").landing(1, 8) : null, // on the crossing's south landing, 8 m back from the water: from its one anchor (#999)
      riffle: layout.hill?.river?.steps ? riffleSpot(needs(g.world.heights.brook, 'the brook')) : null, // on the gravel bar beside the first riffle below the crossing (#1000)
      rivergate: brookMeadow?.rivergate ?? null, // on the bank 7 m upstream of the water gate at Brook Meadow's east end (#998)
      rivergateway: brookMeadow?.rivergateway ?? null, // 6 m into Brook Meadow from the gateway from Hay Meadow, its field gate tied open (#998, #1448)
      brookford: g.world.heights?.brook?.ford?.()?.landing(-1, 6) ?? null, // on the boundary track 6 m north of its ford over the east brook (#1060)
      pit: quarry ? (() => { const r = quarry.roadPoints.find((p) => p.t > 0.02); return r ? { x: r.x, z: r.z } : null; })() : null,
      pitgate: quarry ? (() => { const w = quarry.way; return { x: w.x + w.inward[0] * 6, z: w.z + w.inward[1] * 6 }; })() : null, // just inside the gate you come in by: the farm gate on the new farm (#685)
      pitlane: quarry && quarry.gates.length > 1 ? (() => { const w = quarry.gate; return { x: w.x + w.inward[0] * 8, z: w.z + w.inward[1] * 8 }; })() : null, // inside the shut lane gate, looking out at it: the new farm only
      pitentrance: quarry && quarry.gates.length > 1 ? (() => { const w = quarry.gate; return { x: w.x - w.inward[0] * 13, z: w.z - w.inward[1] * 13 }; })() : null, // out on the lane gate's bellmouth by the lane, looking at the gate and the spoil bank (#1002)
      pitwall: quarry ? (() => { const w = needs(g.pitGates, "the pit's gates")[0]; return { x: w.x - w.tx * 4, z: w.z - w.tz * 4 }; })() : null,
      plant: (() => { const q = quarry; const s = q && plantSite(q, ground); return s ? plantPoint(s, -5, 0) : null; })(), // the pit's screening plant, behind its hopper on the pad's line
      pitpond: quarry ? (() => { const q = quarry; const p = q.pond; const a = Math.atan2(q.pit.z - p.z, q.pit.x - p.x); return { x: p.x + Math.cos(a) * (p.rx + 3), z: p.z + Math.sin(a) * (p.rz + 3) }; })() : null, // on the pit's floor by its pond, at the gap in the reeds where the drums were dumped (#1003)
      pitcontainer: (() => { const c = g.scene?.getObjectByName('quarrySite')?.getObjectByName('container'); return c ? { x: c.position.x + Math.cos(c.rotation.y) * 4.5, z: c.position.z - Math.sin(c.rotation.y) * 4.5 } : null; })(), // on the hardstanding's apron, a metre and a half off the doors of the pit's old container (#1003)
      // The pit's field and walls worn and grown over (#1004): on the ride where it passes the climb's finish, on the lip a quarter of the way round from
      // the climb (its topsoil, roots and the scree below), by a dead tree at the rim, and out in Top Field looking at the tree line along the fence.
      pitride: quarry ? (() => { const q = quarry; const [fx, fz] = q.climb.points[2]; const p = pitRide(q).loop.reduce((b: number[], c: number[]) => (Math.hypot(c[0] - fx, c[1] - fz) < Math.hypot(b[0] - fx, b[1] - fz) ? c : b)); return { x: p[0], z: p[1] }; })() : null,
      pitlip: quarry ? (() => { const q = quarry; const a = q.pit.climbAt + Math.PI / 2; return q.frameAt(a, q.rimAt(a) + 1); })() : null,
      pitdeadtree: (() => { const t = g.scene?.getObjectByName('quarrySite')?.userData.relics?.deadTrees[0]; const q = quarry; if (!t || !q) return null; const k = Math.hypot(t.x - q.pit.x, t.z - q.pit.z); return { x: t.x + ((t.x - q.pit.x) / k) * 5, z: t.z + ((t.z - q.pit.z) / k) * 5 }; })(),
      pittrees: quarry && quarry.gates.length > 1 ? (() => { const w = quarry.way; return { x: w.x - w.inward[0] * 16 + w.inward[1] * 40, z: w.z - w.inward[1] * 16 - w.inward[0] * 40 }; })() : null,
      viewpoint: layout.hill?.viewpoint, // the flat rock at the top of the pasture, where the flask is
      climb: layout.hill?.climb ? { x: layout.hill.climb.points[0][0], z: layout.hill.climb.points[0][1] } : null, // the foot of Hill Pasture's climb, the bank the hill climb runs up (#918)
      hut: g.world.hutShape?.footOfSteps ?? null, // the foot of its steps, not inside it
      terraces: layout.hill?.paddocks?.east.terraces?.stand ?? null, // the sheep field's top tread, looking down its banks
      pasture: layout.hill ? { x: (layout.hill.pasture.minX + layout.hill.pasture.maxX) / 2, z: (layout.hill.pasture.minZ + layout.hill.pasture.maxZ) / 2 } : null,
    };
    // On a plan that says what its fields are (the new farm), one place per field by its key (top, north, lanefield, hay ...), where it has the most room.
    // A place the game already has by that name wins (wood, pit): the wood and the pit have their own, at the wood's gate and the pit's lip.
    const inFields = Object.fromEntries(layout.fields.map((f) => [f.name, labelSpot(g.world.fields.polygons[f.name])]));
    // And the field landmarks (#815) by their kind in lower case (loneoak, oldgateposts, deadelm, farpond, castroller, loneash, brookalders, bigoaks), ten metres
    // south of each: the ones the game builds, so you stand where you can see them.
    const landmarks = Object.fromEntries(layout.fieldLandmarks.filter((l) => BUILT_KINDS.includes(l.kind)).map((l) => { const at = needs(l.at, `the ${l.kind}'s spot`); return [l.kind.toLowerCase(), { x: at[0], z: at[1] + 10 }]; }));
    return Object.fromEntries(Object.entries({ ...landmarks, ...inFields, ...spots }).filter((e): e is [string, Point] => isPlace(e[1])).map(([k, p]) => [k, { x: p.x, z: p.z }]));
  };

  const riding = () => (g.player.isRiding ? g.riddenUnit : null);

  const host: CommandHost = {
    vehicleVerbs: VEHICLE_VERBS,

    vehicles: () => g.units.map((u) => ({ id: u.id, name: u.name, summary: `${u.engine.state}, ${round(u.quad.speed * 2.237)} mph` })),
    girls: () => g.companions.map((c) => c.character.id),
    things: () => ['me', ...g.units.map((u) => u.id), ...g.companions.map((c) => c.character.id), ...itemNames],
    places,
    girlState: (id) => needGirl(id).state,

    locate(thing) {
      if (thing === 'me') {
        const r = riding();
        if (r) return { x: r.quad.position.x, y: r.quad.position.y, z: r.quad.position.z, heading: norm(r.quad.yaw * DEG) };
        const p = g.player.position;
        return { x: p.x, y: p.y, z: p.z, heading: norm((g.player.yaw + Math.PI) * DEG) };
      }
      const u = unitOf(thing);
      if (u) return { x: u.quad.position.x, y: u.quad.position.y, z: u.quad.position.z, heading: norm(u.quad.yaw * DEG) };
      const c = girlOf(thing);
      if (c) return { x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, heading: norm(c.heading * DEG) };
      const item = items[thing];
      if (item) return { x: item.model.position.x, y: item.model.position.y, z: item.model.position.z, heading: norm(item.model.rotation.y * DEG) };
      return null;
    },

    put(thing, { x, z, heading }) {
      const here = host.locate(thing);
      if (!here) throw new Error(`cannot tell where ${thing} is`);
      const rad = heading === undefined ? undefined : (heading / DEG);
      let moved = '';
      if (thing === 'me') {
        if (riding()) throw new Error('you are on a vehicle: get off first (or tp the vehicle itself)');
        const y = g.player.flying ? Math.max(here.y, ground(x, z) + 0.5) : ground(x, z) + 0.5;
        g.player.moveTo({ x, y, z });
        if (rad !== undefined) g.player.yaw = rad - Math.PI;
      } else if (unitOf(thing)) {
        const q = needUnit(thing).quad;
        if (q.rider || q.driver) throw new Error(`${thing} has someone on it: they would go too, so get them off first`);
        // In a painted bay nothing else is left standing where it goes (#2207), nor on the yard's one spot, where scene after scene puts one and the
        // pile pressed a vehicle through the ground (#1611); anywhere else they are put where you say, one on another or not.
        const { yard } = g.world.layout;
        const clear = (): string => parkClear(g, needUnit(thing), { x, z, yaw: rad ?? q.yaw }).map((u) => `; the ${u.label} moved out of its way`).join('');
        if (inABay(g.world.layout, x, z)) moved = clear();
        else if (yard && Math.hypot(yard.x - x, yard.z - z) < 0.01) {
          try {
            moved = clear();
          } catch (error) { // someone on the one in the way, or nowhere to move it to: put there all the same, as before, and said
            q.placeAt(x, z, rad ?? q.yaw);
            moved = `; ${error instanceof Error ? error.message : String(error)}`;
          }
        }
        else q.placeAt(x, z, rad ?? q.yaw);
      } else if (girlOf(thing)) {
        const c = needGirl(thing);
        const a = c.availability({ asked: true });
    if (!a.free) throw new Error(`${c.name} is busy (${a.why}). Call her back with the bell, or wait until she is stood about`);
        c.root.position.set(x, ground(x, z), z);
        if (rad !== undefined) {
          c.heading = rad;
          c.root.rotation.y = rad;
        }
      } else {
        const item = items[thing];
        if (item) item.putDown({ x, z }, rad ?? item.model.rotation.y);
      }
      // Say where it was sent rather than where it reads as now: a vehicle's body only moves on the next physics step.
      return `${thing} is at x ${round(x)}, z ${round(z)}, heading ${Math.round(norm(heading ?? here.heading))}°${moved}`;
    },

    resetThing(thing) {
      const u = unitOf(thing);
      if (u) {
        if (u.quad.rider || u.quad.driver) throw new Error(`${thing} has someone on it`);
        u.resetToSpawn(g.world);
        return `${thing} is back where it started`;
      }
      if (thing === 'me') {
        const s = g.world.spawn.player;
        return host.put('me', { x: s.x, z: s.z, heading: norm((s.yaw + Math.PI) * DEG) });
      }
      const c = girlOf(thing);
      if (c) {
        g.settleGirl(c); // not just moved: a girl mid-drive or sat on a quad is still busy where she lands
        return `${c.name} stops and stands about (${Math.round(c.params.settleSeconds)} s) ready for the next thing`;
      }
      return host.put(thing, home[thing]);
    },

    vehicleVerb(id, verb) {
      const u = needUnit(id);
      switch (verb) {
        case 'start': startWarm(u); break;
        case 'stop': switchOff(u); break;
        case 'warm': u.engine.setTemperature(1); break;
        case 'cool': u.engine.setTemperature(0); break;
        case 'fill': u.quad.fuel.litres = u.quad.fuel.params.tankCapacity; break;
        case 'fix': putRight(u, g); break;
        case 'radiomusic':
          if (!u.quad.radio) return `${id} has no radio`;
          addRadioMusic(g, u);
          return `${id}: choose the music in the dialog`;
        case 'soak': if (!g.debugScreenRain(u, 'soak')) return `${id} has no windscreen`; break;
        case 'dry': if (!g.debugScreenRain(u, 'clear')) return `${id} has no windscreen`; break;
        case 'mist': if (!g.debugCabMist(u, 'mist')) return `${id} has no cab to mist`; break;
        case 'demist': if (!g.debugCabMist(u, 'clear')) return `${id} has no cab to mist`; break;
        case 'load': return `${id}: ${debugLoad(g, u)}`;
        case 'unload': return `${id}: ${debugUnload(g, u)}`;
        case 'rackcan': return `${id}: ${g.rackLoads.debugRack(u, 'can')}`;
        case 'racktoolbox': return `${id}: ${g.rackLoads.debugRack(u, 'toolbox')}`;
        case 'strap': return `${id}: ${g.rackLoads.debugRack(u, 'strap')}`;
        case 'backcan': return `${id}: ${debugBack(g, u, 'can')}`;
        case 'backtoolbox': return `${id}: ${debugBack(g, u, 'toolbox')}`;
        case 'clearback': return `${id}: ${debugBack(g, u, 'clear')}`;
        case 'clearrack': return `${id}: ${g.rackLoads.debugRack(u, 'clear')}`;
        default: throw new Error(`no such thing as ${verb}`);
      }
      return `${id}: ${verb}`;
    },

    bonnet(id, open) {
      const u = needUnit(id);
      if (!u.quad.bonnet) return `${id} has no bonnet to lift: only the Tor, the Crag, the cars and the Yak have one`;
      u.quad.bonnet.set(open);
      return `${id}: the bonnet is ${open ? 'up on its stay' : 'shut'}`;
    },

    seat(id, off) {
      const u = needUnit(id);
      if (!u.quad.liftSeat) return `${id} has no seat that comes off: only the four-wheeled quads have one`;
      if (off && (u.quad.rider || u.quad.driver || u.quad.passenger)) return `${id}: someone is sat on it`;
      u.quad.liftSeat.set(off);
      return `${id}: the seat is ${off ? 'off, on the ground beside it' : 'back on'}`;
    },

    girlVerbs: (id) => girlActions(g).forGirl(id),
    girlVerb(id, verb, vehicleId) {
      const action = girlActions(g).find(id, verb);
      if (!action) throw new Error(`${id} cannot "${verb}"`);
      action.run(id, vehicleId ? g.units.find((u) => u.id === vehicleId) : undefined); // (the girls' actions read more of it than unitOf's tree reads)
    },

    jobs: () => jobActions(g).jobs.map((j) => ({ id: j.id, name: j.name, stage: j.describe(), verbs: j.actions.map((a) => ({ verb: a.verb, label: a.label })) })),
    jobVerb: (id, verb) => {
      const action = jobActions(g).find(id)?.actions.find((a) => a.verb === verb);
      if (!action) throw new Error(`no job "${id}" that can "${verb}"`);
      return action.run();
    },

    keysNow: () => g.keyBoard.describe(),
    keysHang: () => g.keyBoard.debugHangAll(),
    keyPut: (id, at) => g.keyBoard.debugPut(id, at),
    toolsNow: () => g.toolBoard.describe(),
    toolPut: (id, where) => g.toolBoard.debugPut(id, where),
    toolboxOpen: (open) => g.toolBoard.debugOpen(open),
    manual: (id, kind, read) => needs(g.bench.manual, 'the workshop manual').debugOpen(id, kind, { read }),
    byHand: (what, tool, job) => {
      const hand = g.bench.hand;
      if (what === 'next') return hand.debugStep();
      if (what === 'show') return hand.debugShow(tool);
      if (what === 'yard') return hand.debugYard(tool ?? null, job ?? 'plug');
      // Whether a look reaches each part (#2117): the report, the flash and a look turned to one part.
      if (what === 'targets') return hand.debugTargets(tool ?? null);
      if (what === 'flash') return hand.debugFlash(tool?.toLowerCase() === 'off');
      if (what === 'sound') return hand.debugSound(tool); // one of the workshop's sounds by name (#2191)
      if (what === 'aim') return hand.debugAim([tool, job].filter(Boolean).join(' ')); // "byhand aim plug cap", unquoted, is the plug cap
      return hand.debugStart(what);
    },
    partHold: (part, kind) => g.bench.debugHoldPart(part, kind),
    dip: (id, what) => g.tools.debugDip(id ? unitOf(id) : null, what),
    spawnModels: () => ({ models: Object.keys(FOR_SALE), conditions: [...SPAWN_CONDITIONS] }),
    spawnVehicle: (model, condition, options) => spawnVehicle(farmGame(g), model, condition, options).said, // (the smoke run's farm is seeded: it passes evenSeeded)
    removeVehicle: (id, options) => removeVehicle(farmGame(g), id, options).said,
    moverNow: () => `bringing: ${g.trafficHost.mover.status}; collecting: ${g.trafficHost.collector.status}`,
    moverBring: () => g.trafficHost.mover.bring(),
    moverCollect: () => g.trafficHost.collector.collectNow(),

    weatherKinds: () => Object.keys(WEATHER_KINDS),
    weatherNow: () => `${g.weather.name}, ${g.weather.temperature} °C (${g.weather.band}), rain ${round(g.weather.rain, 2)}, ground wetness ${round(g.weather.wet, 2)}, snow cover ${round(g.weather.cover, 2)}`,
    setWeather(kind) {
      g.weatherHost.setKind(kind);
      return host.weatherNow();
    },

    ploughNow: () => `the yard is ${Math.round(g.weatherHost.yardCleared() * 100)}% cleared of snow, under a cover of ${round(g.weather.cover, 2)}`,
    ploughYard: () => g.weatherHost.clearYard(),
    ploughFill: () => g.weatherHost.fillCleared(),
    ploughBehind(metres) {
      const unit = g.snowBladeHost.unit;
      if (!unit) throw new Error('this farm has no RB300 to push a snow blade');
      g.snowBladeHost.ploughBehind(unit, metres);
      return `cleared ${metres} m behind the RB300's blade, as if it had pushed it there`;
    },
    birdsNow: () => g.farmBirdsHost?.describe() ?? 'no birds on this farm',
    startBirds: (kind) => birds().force(kind),
    distantNow: () => g.farmBirdsHost?.describeFar() ?? 'nothing heard from beyond this farm',
    startDistant: (kind) => birds().forceFar(kind),
    dairyNow: () => g.neighbourHost?.describeDairy() ?? 'no dairy on this farm',
    startDairy: (name) => !!g.neighbourHost?.debugDairy(name),

    layoutNow: () => ['the farm on the plan (docs/farm-plan.md)', describeFieldNames(g.world.layout)].filter(Boolean).join('. '),

    dump(text) {
      copy(text);
    },

    farmText: () => g.farmText(),
    farmSave: () => g.saveFarm(),
    figureNow: () => g.girlsFigure,
    setFigure: (name) => {
      if (!isFigure(name)) throw new Error(`there is no "${name}" figure`);
      setFigure(g, name);
      const kept = g.saveFarm() ? 'saved with the farm' : g.farm.seeded ? 'not kept, as a seeded game has no save' : 'kept from the farm\'s next save';
      return `figure = ${name} (${kept})`;
    },
    farmJson: () => JSON.stringify(g.farmKeeper.captureFarm(), null, 2),
    farmWipe: () => g.farmKeeper.wipe(),
    farmEndDay: () => {
      g.dayEnd.callItADay({ force: true });
      return g.farm.seeded ? 'a seeded game does not carry on to another day' : `fading to black: day ${g.farm.day + 1} loads next`;
    },
    farmSendHome: () => {
      if (g.goingHome.active) return `already going: ${g.describeGoingHome()}`;
      return g.sendGirlsHome() ? `the girls are going home (the card comes up when they have gone): ${g.describeGoingHome()}` : 'nobody has a car here to go home in';
    },
    farmLoad: (json) => g.farmKeeper.loadJson(json),

    notebookLearnt: () => g.discoveries.list.map((d) => ({ id: d.id, text: d.text, learnt: g.discoveries.learnt.has(d.id) })),
    learnThing: (id) => g.discoveries.learn(id),
    learnAll: () => g.discoveries.list.forEach((d) => g.discoveries.learn(d.id)),
    forgetAll: () => {
      g.discoveries.forget();
      if (g.hud.bucketOpen) g.showBucketList();
    },

    scenes: () => SCENES.map(({ id, label }) => ({ id, label })),
    runScene: (id, shell) => {
      const scene = SCENES.find((s) => s.id === id);
      if (!scene) throw new TypeError(`no scene "${id}"`); // the scene command names only scenes on the list
      return runScene(scene, shell, g);
    },

    playLog: () => g.playLog.record.notes,
    playLogText: () => g.playLog.record.text(),
    clearPlayLog: () => g.playLog.record.clear(),

    seeds: () => ({ line: seedLine(g), link: seedLink(location.href, g) }),
    errors: () => g.guard.summary(),
    clearErrors: () => g.guard.clear(),

    perf() {
      const r = g.renderer;
      return { ...g.frameStats.summary(), stages: g.frameBreakdown.summary().map((x) => ({ name: x.name, ms: x.ms })), slowestFeatures: g.guard.slowest(5), featureTiers: g.features.schedule.stats.map((s) => ({ ...s })), ground: g.world.terrain.tileSet.stats(), groundPainting: g.world.terrain.paintStats(), groundPools: g.world.terrain.poolStats(), wornGround: g.world.wear.stats(), longFrameCauses: g.stutters.log.lines(), heapMb: g.stutters.heap.used / 1048576, allocMbPerSecond: g.stutters.heap.allocMbPerSecond, loadSteps: loadSteps().slice(0, 8), groundFromWorkers: g.world.groundFromWorkers, shaderPrep: g.shaderPrep, aheadPrograms: g.aheadPrograms ?? 0, firstViewGround: g.groundPrimed, farBatches: g.world.farDetail.batchStats(), mergeSpares: g.world.farDetail.merge.spares(), standing: g.world.farDetail.standing.stats(), sceneryStanding: g.world.farDetail.standing.stats(true), ...r.info.render, width: r.domElement.width, height: r.domElement.height, pixelRatio: r.getPixelRatio(), maxFps: g.graphics.maxFps };
    },
  };
  return host;
}

/** The places to stand to hear each of Nether Thornby's sounds as its own (#1027), from `villageSpots`: a few metres off each, clear of the walls. */
export function villageSoundPlaces(spots: VillageSpots | null | undefined): Partial<Record<string, Point | null>> {
  if (!spots) return {};
  const off = (p: Maybe, dx: number, dz: number): Point | null => (p ? { x: p.x + dx, z: p.z + dz } : null);
  return {
    villagebridge: off(spots.bridge, 1.5, 0), // on the bridge, on the lane's east half: either side of it is the brook's channel
    pubdoor: off(spots.pub, 0, 4), // in front of the pub's door
    shopdoor: off(spots.shop, 0, -3), // in front of the shop's door
    pumps: off(spots.pumps, 3, 0), // on the forecourt by the garage's middle pump, in its east bay
    streetend: off(spots.street[spots.street.length - 1], 0, 4), // at the street's east end, by the A-road
  };
}
