import { timed } from '../core/loadSteps.ts';
import { createRiver, describeRiverZone } from './river.ts';
import { yardHeard, tapAt, tapHeard, tinAt } from './yardBed.ts';
import { moorHeard, moorBirds } from './moorBed.ts';
import { createMoorSense } from './moorSense.ts';
import { createCattleGrid, createLaneGrid, gridNear } from './cattleGrid.ts';
import { moorGrids, MOOR_GRID_LENGTH, MOOR_GRID_PITCH } from './moorProps.ts';
import { roadNetwork, EDGE } from './roads.ts';
import { LAYOUT } from './layout.ts';
import { Track } from './track.ts';
import { createTerrainHeight } from './terrainHeight.ts';
import { createTerrain } from './terrain.ts';
import { DEFAULT_GROUND_PARAMS, GROUND_PARAM_RANGES, groundBounds } from './groundTiles.ts';
import { DrawDistance } from './tiledInstances.ts';
import { FarDetail, pixelsPerRadian } from './farDetail.ts';
import { farSwapsIn } from './kits/inNumbers.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../core/graphics.ts';
import { buildProps } from './props.ts';
import { streamFor } from './propStreams.ts';
import { SLAB_TOP } from './barnBuild.ts';
import { DEFAULT_BARN_PARAMS, BARN_PARAM_RANGES, underRoof, insideBarn, indoorLevel } from './barn.ts';
import { buildingsWalkedRound, walledBuildings } from './walkedRound.ts';
import { DEFAULT_WEAR_PARAMS, WEAR_PARAM_RANGES, hardGround } from './groundWear.ts';
import { WearTiles } from './wearTiles.ts';
import { farFog } from './farLand.ts';
import { Sky, SKY_PARAMS, SKY_RANGES } from './sky.ts';
import { createFields } from './fields.ts';
import { detourVia, DEFAULT_DETOUR_PARAMS, DETOUR_PARAM_RANGES, type Building, type Spot } from '../npc/detour.ts';
import { createOutbuildings, dutchBarnScreens } from './outbuildings.ts';
import { hutShape } from './hut.ts';
import { RoadWet, DEFAULT_ROAD_WET_PARAMS, ROAD_WET_PARAM_RANGES } from './roadWet.ts';
import { rememberedLie } from './groundMemo.ts';
import { RoadMud, RoadMudSet, DEFAULT_ROAD_MUD_PARAMS, ROAD_MUD_PARAM_RANGES } from './roadMud.ts';
import { DEFAULT_DUST_PARAMS, DUST_PARAM_RANGES } from './dust.ts';
import { leafCover, WINTER_TINTS } from './autumn.ts';
import { applyAutumnTint } from './autumnView.ts';
import { surfaceFeel, DEFAULT_SURFACE_PARAMS, SURFACE_PARAM_RANGES } from './surfaces.ts';
import { DEFAULT_SQUEAL_PARAMS, SQUEAL_PARAM_RANGES } from '../vehicle/tyreSqueal.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { skyAt } from './daylight.ts';
import { StreamLevel, STREAM_PARAM_RANGES } from './streamLevel.ts';
import { riverHeard, DEFAULT_RIVER_SOUND_PARAMS, RIVER_SOUND_RANGES } from './riverBed.ts';
import { woodsHeard, travelSpeed, DEFAULT_WOODS_SOUND_PARAMS, WOODS_SOUND_RANGES } from './woodsBed.ts';
import { pitHeard, DEFAULT_PIT_SOUND_PARAMS, PIT_SOUND_RANGES } from './pitBed.ts';
import { PuddleIce, DEFAULT_PUDDLE_ICE_PARAMS, PUDDLE_ICE_PARAM_RANGES } from './puddleIce.ts';
import { PuddleIceView } from './puddleIceView.ts';
import { PondIce, RiverIce, IceSet, farmPonds, farmRivers, DEFAULT_POND_ICE_PARAMS, POND_ICE_PARAM_RANGES, DEFAULT_RIVER_ICE_PARAMS, RIVER_ICE_PARAM_RANGES } from './pondIce.ts';
import { PondIceView, RiverIceView, REED_FROST } from './waterIceView.ts';
import { DETAIL_SNOW } from './kits/detailLayer.ts';
import { WATER_MOVES, mirrorSky } from './kits/water.ts';
import * as THREE from 'three';
import { busStops, underShelter, type BusStop } from './busStops.ts';
import { villageMudBounds, villageShape } from './village.ts';
import type { FarmLayout } from './buildContext.ts';
import type { PropsInput } from './props.ts';
import type { TerrainInput, Terrain } from './terrain.ts';
import type { BarnLayout, BarnParams } from './barn.ts';
import type { Fields } from './fields.ts';
import type { RoadNetwork } from './roads.ts';
import type { River } from './river.ts';
import type { CattleGrid, LaneGrid } from './cattleGrid.ts';
import type { Outbuildings } from './outbuildings.ts';
import type { HutShape } from './hut.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { MoorSense, SenseFlock } from './moorSense.ts';
import type { Way } from './fieldMap.ts';
import type { Weather } from './weather.ts';
import type { Daylight } from './daylight.ts';
import type { GraphicsParams } from '../core/graphics.ts';
import type { FeatureGuard } from '../core/featureGuard.ts';
import type { LoadedModels } from './assets.ts';

/** The farm's layout as the World reads it: the plan's, and the barn the plan's anchors give it (untyped by key, `isBarnLayout`). */
export type WorldLayout = FarmLayout & BarnLayout & { dealtFieldNames?: Record<string, string> }; // the names this farm's fields were dealt (world/fieldNames.ts)

/** What the World is built from: the scene and the physics, the renderer and the models, and the farm's layout. */
export interface WorldInput {
  scene: THREE.Scene;
  physics: PropsInput['physics'] & TerrainInput['physics'];
  RAPIER: PropsInput['RAPIER'] & TerrainInput['RAPIER'];
  renderer: THREE.WebGLRenderer;
  models: LoadedModels;
  layout?: WorldLayout;
  graphics?: GraphicsParams;
  autumn?: boolean;
  winter?: boolean;
  groundHeights?: Float32Array | null;
}

/** A date as the sound beds read it (seasons.ts). */
interface FarmMonth { month: number }

/** A listener (the camera) on the ground. */
interface At { x: number; z: number }

/** The farm: terrain, track, sky and static props. */
const GRID_MARGIN = 1 - EDGE; // a road's bounds already include its soft edge: a grid reaches a metre past the tarmac

export class World {
  /** The yard's loose tin, once `yardTinAt` has worked it out (#1408). */
  declare tinSpot?: { x: number, y: number, z: number } | null;
  declare layout: WorldLayout;
  /** What the lie of the land alone says of a spot, which never changes in play, kept for the spots last asked about: under each parked wheel (#2289). */
  declare lie: ReturnType<typeof rememberedLie>;
  declare autumn: boolean;
  declare drawDistance: DrawDistance;
  declare farDetail: FarDetail;
  declare track: Track;
  declare heights: TerrainHeight;
  declare fields: Fields;
  declare river: River | null;
  declare roads: RoadNetwork;
  declare cattleGrid: CattleGrid | null;
  declare cattleGrids: Array<CattleGrid | LaneGrid>;
  declare outbuildings: Outbuildings;
  declare hutShape: HutShape | null;
  declare busStops: BusStop[];
  declare streamLevel: StreamLevel;
  declare riverSoundParams: typeof DEFAULT_RIVER_SOUND_PARAMS;
  declare woodsSoundParams: typeof DEFAULT_WOODS_SOUND_PARAMS;
  declare pitSoundParams: typeof DEFAULT_PIT_SOUND_PARAMS;
  declare streamStarted: boolean;
  declare streamEvent: ReturnType<StreamLevel['update']> | null;
  declare surfaceParams: typeof DEFAULT_SURFACE_PARAMS;
  declare dustParams: typeof DEFAULT_DUST_PARAMS;
  declare squealParams: typeof DEFAULT_SQUEAL_PARAMS;
  declare barnParams: BarnParams;
  declare detourParams: typeof DEFAULT_DETOUR_PARAMS;
  declare detourBuildings: Building[];
  declare pitBox: Building | null;
  declare pitDrop: ((x: number, z: number) => number) | null;
  declare pitWay: ((from: Spot, to: Spot) => Spot | null) | null;
  declare sightBuildings: Building[];
  declare sky: Sky;
  declare wearParams: typeof DEFAULT_WEAR_PARAMS;
  declare wear: WearTiles;
  declare roadMudParams: typeof DEFAULT_ROAD_MUD_PARAMS;
  declare roadMud: RoadMudSet | null;
  declare roadWetParams: typeof DEFAULT_ROAD_WET_PARAMS;
  declare roadWet: RoadWet;
  declare roadWetStarted: boolean;
  declare groundParams: typeof DEFAULT_GROUND_PARAMS;
  declare terrain: Terrain;
  declare groundFromWorkers: boolean;
  declare props: ReturnType<typeof buildProps>;
  declare puddleIceParams: typeof DEFAULT_PUDDLE_ICE_PARAMS;
  declare puddleIce: PuddleIce;
  declare puddleIceView: PuddleIceView;
  declare puddleIceStarted: boolean;
  declare pondIceParams: typeof DEFAULT_POND_ICE_PARAMS;
  declare pondIce: PondIce;
  declare riverIceParams: typeof DEFAULT_RIVER_ICE_PARAMS;
  declare riverIce: RiverIce;
  declare ice: IceSet;
  declare pondIceView: PondIceView;
  declare riverIceView: RiverIceView;
  declare builtLater?: Promise<void>;
  declare weather?: Weather;
  declare daylight?: Pick<Daylight, 'sun' | 'p'> | null;
  declare snowCoverAt?: ((x: number, z: number) => number) | null;
  declare moorSenseOf?: MoorSense;
  declare woodsLast?: At;
  declare streamLastDt?: number;

  constructor(
    { scene, physics, RAPIER, renderer, models, layout = LAYOUT, graphics = { ...DEFAULT_GRAPHICS_PARAMS }, autumn = false, winter = false, groundHeights = null }: WorldInput,
  ) {
    this.layout = layout;
    this.autumn = autumn; // an autumn day (autumn.js): turned leaves, leaf litter, conkers and a slippery wood floor
    this.drawDistance = new DrawDistance(graphics); // hides far tiles of grass, stubble, tussocks and bracken (tiledInstances.ts)
    this.farDetail = new FarDetail(scene, graphics); // leaves out set pieces, small vehicle parts and far shadows (farDetail.ts)
    this.farDetail.drawShadowsWith(renderer); // and draws the still things' shadows a call or two each (#1041)
    if (renderer) this.farDetail.standing.drawWith(renderer, scene); // and leaves the parts of a vehicle that aren't drawn out of the renderer's walk (#2289)
    this.track = new Track(layout.trackPoints);
    this.heights = timed('world · heights', () => createTerrainHeight(layout, this.track));
    this.fields = timed('world · fields', () => createFields(layout));
    this.river = createRiver(layout, this.heights.brook); // the river's crossing and what zone a point is in (river.js)
    this.roads = roadNetwork(layout); // every road: world/roads.ts
    this.cattleGrid = createCattleGrid(layout); // across the drive by the lane, or null
    const moorLane = this.roads.road('backLane');
    this.cattleGrids = [this.cattleGrid, ...(moorLane ? moorGrids(moorLane, layout).map((g) => createLaneGrid({ id: g.id, x: g.x, z: g.z, tx: g.tx, tz: g.tz, length: MOOR_GRID_LENGTH, width: 2 * moorLane.halfWidth + 0.5, pitch: MOOR_GRID_PITCH })) : [])].filter((g) => !!g); // every grid a wheel can cross: the drive's and the Moor's two (#821)
    this.outbuildings = createOutbuildings(layout); // the Dutch barn, the field shed and the muck heap round the farmstead
    this.hutShape = hutShape(layout); // the shepherd's hut on the hill (hut.js), or null
    const village = villageShape(layout);
    this.busStops = village ? busStops(village) : []; // whose shelters keep the rain off

    this.streamLevel = new StreamLevel(); // how high the stream stands after rain (streamLevel.ts)
    registerTuning(TUNE.world, 'Stream', this.streamLevel.params, STREAM_PARAM_RANGES);
    this.riverSoundParams = { ...DEFAULT_RIVER_SOUND_PARAMS }; // how the river sounds (riverBed.js, #999)
    registerTuning(TUNE.world, 'River sound', this.riverSoundParams, RIVER_SOUND_RANGES);
    this.woodsSoundParams = { ...DEFAULT_WOODS_SOUND_PARAMS }; // how Hollow Wood sounds (woodsBed.ts, #980)
    registerTuning(TUNE.world, 'Woods sound', this.woodsSoundParams, WOODS_SOUND_RANGES);
    this.pitSoundParams = { ...DEFAULT_PIT_SOUND_PARAMS }; // how the gravel pit sounds (pitBed.js, #1005)
    registerTuning(TUNE.world, 'Pit sound', this.pitSoundParams, PIT_SOUND_RANGES);
    this.streamStarted = false;
    this.streamEvent = null; // 'up' or 'down' on the frame the stream crossed the line, for the girls

    this.surfaceParams = { ...DEFAULT_SURFACE_PARAMS };
    registerTuning(TUNE.world, 'Surfaces', this.surfaceParams, SURFACE_PARAM_RANGES);
    this.dustParams = { ...DEFAULT_DUST_PARAMS }; // the cloud a quad throws up on dry stubble (dust.js)
    registerTuning(TUNE.world, 'Dust', this.dustParams, DUST_PARAM_RANGES);
    this.squealParams = { ...DEFAULT_SQUEAL_PARAMS }; // tyres squealing on the tarmac (vehicle/tyreSqueal.ts), for the ride sounds
    registerTuning(TUNE.driving, 'Tyre squeal', this.squealParams, SQUEAL_PARAM_RANGES);

    this.barnParams = { ...DEFAULT_BARN_PARAMS };
    registerTuning(TUNE.world, 'Barn', this.barnParams, BARN_PARAM_RANGES);

    // The buildings she walks round rather than into (npc/detour.ts, world/walkedRound.ts): the barn with its doorway, the field shed, the hut
    // and the Dutch barn with its open front.
    this.detourParams = { ...DEFAULT_DETOUR_PARAMS };
    registerTuning(TUNE.girlsMoving, 'Walking round buildings', this.detourParams, DETOUR_PARAM_RANGES);
    this.detourBuildings = buildingsWalkedRound(layout);
    this.pitBox = null; // the inspection pit's open part while it stands, walked round too (workshop/pitHost.ts)
    this.pitDrop = null; // (x, z) => how far below the floor you stand there, in the pit (standAt)
    this.pitWay = null; // (from, to) => the head or foot of the pit's steps on the way in or out, or null (detour)

    // What hides you from a girl as well (npc/sight.ts): the walled ones of those, the Dutch barn's clad back and east end (its front and west end are open) and
    // its bale stack, and the neighbour's house, barn, parlour, tank room and slurry store. The muck heap and the neighbour's parked vehicles are too low or too varied.
    const db = this.outbuildings.barn;
    const nb = this.outbuildings.neighbour?.shape;
    this.sightBuildings = [
      ...walledBuildings(layout),
      ...dutchBarnScreens(db),
      ...(nb ? [nb.house.outer, ...[nb.house.wing, nb.house.leanTo].filter((d) => !!d).map((d) => d.outer), nb.barn.outer, ...[nb.parlour, nb.tankRoom, nb.slurry].filter((d) => !!d).map((d) => d.outer)] : []),
    ];

    this.sky = new Sky(scene, renderer, { ...SKY_PARAMS });
    this.sky.graphics = graphics;
    registerTuning(TUNE.world, 'Sky', this.sky.params, SKY_RANGES);

    // Tyres wear the fields (groundWear.js); the yard, the barn floors, the roads and the stone tracks are hard and never do.
    const exempt = hardGround({ yard: layout.yard, tarmacAt: this.fields.tarmacAt, stoneAt: this.fields.stoneAt, built: (x, z) => this.inBarn(x, z, 1) || this.outbuildings.builtAt(x, z, 0.5) });
    this.wearParams = { ...DEFAULT_WEAR_PARAMS };
    registerTuning(TUNE.world, 'Ground wear', this.wearParams, WEAR_PARAM_RANGES);
    this.wear = timed('world · wear', () => new WearTiles({ bounds: this.fields.wearBounds, ground: groundBounds(layout), exempt, soak: this.fields.soakAt, lane: this.fields.laneAt, params: this.wearParams }));

    // Mud the tyres carry onto the road (roadMud.js), on a fine grid over the tarmac.
    this.roadMudParams = { ...DEFAULT_ROAD_MUD_PARAMS };
    registerTuning(TUNE.world, 'Road mud', this.roadMudParams, ROAD_MUD_PARAM_RANGES);
    const grid = (bounds: { minX: number, maxX: number, minZ: number, maxZ: number }): RoadMud => new RoadMud({ bounds, tarmacAt: this.fields.tarmacAt, params: this.roadMudParams });
    // One grid for each stretch of road you can ride: the farm road with its hardstanding, the lane you can ride (its `open` stretch), and the
    // village's ground (the lane's grid takes the mouth of its street). The first is `main`, the grid the ground shader shows.
    const grids: RoadMud[] = [];
    const farm = this.roads.road('farm');
    const lane = this.roads.road('lane');
    const street = this.roads.road('street');
    if (farm) grids.push(grid(this.roads.boundsOf('farm', GRID_MARGIN)));
    if (farm && lane) grids.push(grid(this.roads.boundsOf('lane', GRID_MARGIN, layout.publicLane.open)));
    const slab = layout.farmstead?.slab; // the farmstead's concrete (#1404): mud brought onto it is shed and lies there as on the roads
    if (farm && slab) grids.push(grid({ minX: slab.minX - GRID_MARGIN, maxX: slab.maxX + GRID_MARGIN, minZ: slab.minZ - GRID_MARGIN, maxZ: slab.maxZ + GRID_MARGIN }));
    const vArea = layout.village?.area;
    if (farm && street && lane && vArea) {
      for (const b of villageMudBounds(layout, this.roads, GRID_MARGIN)) grids.push(grid(b));
    }
    this.roadMud = grids.length ? new RoadMudSet(grids) : null;
    // How wet the tarmac is, for the shine (roadWet.js): rain wets it at once and it dries over many minutes, in patches.
    this.roadWetParams = { ...DEFAULT_ROAD_WET_PARAMS };
    registerTuning(TUNE.world, 'Wet road', this.roadWetParams, ROAD_WET_PARAM_RANGES);
    this.roadWet = new RoadWet({ params: this.roadWetParams });
    this.roadWetStarted = false;

    if (autumn) applyAutumnTint(models);
    else if (winter) applyAutumnTint(models, WINTER_TINTS); // the leaves dull and dark in winter (seasons.ts) // before anything is built from the models
    // The ground is drawn in tiles (groundTiles.js): those round where you start are built now, behind the start screen, and the rest as you move.
    this.groundParams = { ...DEFAULT_GROUND_PARAMS };
    registerTuning(TUNE.world, 'Ground tiles', this.groundParams, GROUND_PARAM_RANGES);
    const ctx = { scene, physics, RAPIER, renderer, models, layout, grid: this.cattleGrid, heights: this.heights, track: this.track, wear: this.wear, fields: this.fields, roads: this.roads, roadMud: this.roadMud?.main, drawDistance: this.drawDistance, autumn, winter, params: this.groundParams, groundHeights }; // groundHeights: the 1 m grid, if the workers worked it out (groundSampler.js)
    this.terrain = timed('world · terrain', () => createTerrain(ctx));
    this.groundFromWorkers = !!groundHeights; // the 1 m grid came from the workers (groundSampler.js), for the panel and `perf`
    timed('world · ground tiles primed', () => this.terrain.prime(layout.spawn.player.x, layout.spawn.player.z));
    this.props = timed('world · props', () => buildProps(ctx));
    this.farDetail.hedgeSwaps = this.props.hedgeSwaps; // the hedges' and the sheep field wall's far strips swap in by distance (hedgeFar.ts)
    this.farDetail.treeSwaps = this.props.treeSwaps; // and so do the oaks and bushes, every builder's (scatter.ts, treeFar.ts)
    this.farDetail.pieceSwaps = farSwapsIn(scene); // and every kit piece placed in numbers with a far version, wherever it was placed (kits/inNumbers.ts, #2029)
    timed('world · far batches', () => this.farDetail.batchFar(layout.spawn.player)); // and every far one is drawn a big tile at a time, 300 m for the strips and 240 to 960 m for the trees (farBatch.ts, #1076, #1490)

    // A skin of ice on the track's puddles on a frosty day (puddleIce.js): wheels crack it and break it.
    this.puddleIceParams = { ...DEFAULT_PUDDLE_ICE_PARAMS };
    registerTuning(TUNE.world, 'Puddle ice', this.puddleIceParams, PUDDLE_ICE_PARAM_RANGES);
    this.puddleIce = new PuddleIce([...this.heights.puddles, ...(this.props.potholes ?? [])], layout.puddleRadius, this.puddleIceParams); // and the stone tracks' potholes, each its own size (#1447)
    this.puddleIceView = new PuddleIceView(this.props.puddles ?? [], this.puddleIce, streamFor('puddleCracks')); // the cracks, the same on every farm as the puddles
    this.puddleIceStarted = false;
    // And on the ponds, and along the edges of the river and the stream in a hard frost, never their middles (pondIce.js, #248).
    this.pondIceParams = { ...DEFAULT_POND_ICE_PARAMS };
    registerTuning(TUNE.world, 'Pond ice', this.pondIceParams, POND_ICE_PARAM_RANGES);
    this.pondIce = new PondIce(farmPonds(layout, this.heights), this.pondIceParams);
    this.riverIceParams = { ...DEFAULT_RIVER_ICE_PARAMS };
    registerTuning(TUNE.world, 'River ice', this.riverIceParams, RIVER_ICE_PARAM_RANGES);
    this.riverIce = new RiverIce(farmRivers(this.heights), this.riverIceParams);
    this.ice = new IceSet([this.puddleIce, this.pondIce, this.riverIce]); // what a wheel reads (vehicle/quad.ts)
    this.pondIceView = new PondIceView(scene, this.pondIce, this.heights);
    this.riverIceView = new RiverIceView(scene, this.riverIce, this.heights, this.props.stream);
    this.lie = rememberedLie(this.heights, this.fields);
  }

  /**
   * Builds what the props left for later (the grass, the stubble and the Moor's plants: props.ts `later`, #1107), behind the start screen, one a
   * task so a click still gets through between them. Once: every call has the same promise, which the frame budget's count waits for too.
   */
  buildLater(): Promise<void> {
    this.builtLater ??= (async () => {
      for (const { build } of this.props.later ?? []) {
        await new Promise((r) => setTimeout(r, 0));
        build();
      }
    })();
    return this.builtLater;
  }

  heightAt(x: number, z: number): number {
    return this.heights.heightAt(x, z);
  }

  /** How muddy it is: the track and the bogs, any ground the tyres have worn soft, and mud they've carried onto the road. */
  mudAt(x: number, z: number): number {
    const m = Math.max(this.lie.mudAt(x, z), this.wear.softAt(x, z) * 0.8, Math.min(1, this.wear.bogAt(x, z, this.wet) * 1.5));
    return this.roadMud ? Math.max(m, this.roadMud.mudAt(x, z)) : m;
  }

  /** 0..1 tarmac (the farm road) and stubble (the fields either side of it) under (x, z); the rest is grass. */
  tarmacAt(x: number, z: number): number {
    return this.lie.tarmacAt(x, z);
  }

  /** 0..1 how much of (x, z) is one of the farm's stone tracks (the footsteps and the ride sounds read it). */
  stoneAt(x: number, z: number): number {
    return this.lie.stoneAt(x, z);
  }

  stubbleAt(x: number, z: number): number {
    return this.lie.stubbleAt(x, z);
  }

  /** Grip and rolling drag here as factors on grass, in today's wetness and the snow lying here (surfaces.ts; `snowCoverAt` is set by weatherHost.ts). */
  surfaceFeelAt(x: number, z: number, chains = 0): ReturnType<typeof surfaceFeel> {
    return surfaceFeel(this.surfaceParams, this.lie.tarmacAt(x, z), this.lie.stubbleAt(x, z), this.wet, this.snowCoverAt ? this.snowCoverAt(x, z) : (this.weather?.cover ?? 0), this.autumn ? leafCover(this.fields.woods, x, z) : 0, Math.max(this.fields.quarry?.gravelAt(x, z) ?? 0, this.lie.stoneAt(x, z) * this.surfaceParams.stoneLoose), chains);
  }

  /**
   * The next point on the way from `from` to `to` that doesn't go through a hedge (fields.js): `to` itself in the same field. `way`
   * ({ climb }) lets a way on foot go over a shut gate (npc/gateClimb.ts).
   */
  nextWaypoint<P extends At>(from: P, to: P, way?: Way): At {
    return this.fields.nextWaypoint(from, to, 1.5, 1.5, way);
  }

  /** The first point to head for from `from` to `to` so as not to walk into a building (npc/detour.ts), or null if the way is clear. */
  detour(from: Spot, to: Spot, prefer: Spot | null = null): Spot | null {
    const byTheSteps = this.pitWay?.(from, to); // in or out of the barn's pit by its steps (workshop/pitHost.ts)
    if (byTheSteps) return byTheSteps;
    return detourVia(from, to, this.pitBox ? [...this.detourBuildings, this.pitBox] : this.detourBuildings, this.detourParams, prefer);
  }

  /**
   * The height of what you stand on at (x, z): the ground, or down in the barn's inspection pit where it is open (#329). The pit's host sets
   * `pitDrop` (how far below the floor) and `pitBox` (its open part, walked round) while the pit stands.
   */
  standAt(x: number, z: number): number {
    return this.heightAt(x, z) + (this.pitDrop?.(x, z) ?? 0);
  }

  /** How deep a bog: the three on the farm, and any the wear has made. */
  /** The cattle grid within a few metres of (x, z), or null (the drive's, or one of the Moor's on Back Lane). */
  gridNear(x: number, z: number): CattleGrid | LaneGrid | null {
    return gridNear(this.cattleGrids, x, z);
  }

  bogAt(x: number, z: number): number {
    return Math.max(this.lie.bogAt(x, z), this.wear.bogAt(x, z, this.wet));
  }

  /** Bogs for the girls to plan round: the three on the farm and the ones wear has made. */
  bogHazards(): Array<{ x: number, z: number, radius: number, depth?: number }> {
    return [...(this.heights.bogs ?? []).map((b) => ({ x: b.x, z: b.z, radius: b.radius })), ...this.wear.hazards(this.wet)];
  }

  puddleAt(x: number, z: number): number {
    return this.heights.puddleAt(x, z);
  }

  /** The river's, the brook's, the stream's and the ponds' share of that, and no puddle's. */
  waterBodyAt(x: number, z: number): number {
    return this.heights.waterBodyAt(x, z);
  }

  /** The water at (x, z) that is open, 0..1: what isn't under ice (#248). */
  openWaterAt(x: number, z: number): number {
    return this.heights.puddleAt(x, z) * (1 - this.ice.coverAt(x, z));
  }

  /**
   * Height of the drawn ground, read off the 1 m grid the terrain already holds (heightAt only off its edge). The read for anything in play that
   * needs only the surface (smoke, dust, mud, animals): heightAt works the ground out afresh each time and allocates as it does. The two agree to
   * 5 cm wherever the ground is a plane over its metre; on what is narrower (a ditch's lip, the river's channel, the pit's wall) this is the
   * ground you see, which heightAt is not (tests/groundGridHeight.test.js, #1782).
   */
  groundHeightAt(x: number, z: number): number {
    const h = this.terrain.meshHeightAt(x, z);
    return Number.isNaN(h) ? this.heights.heightAt(x, z) : h;
  }

  /** Under a roof (the barn's, the Dutch barn's, the field shed's, the hut's or a bus shelter's): out of the rain. */
  covered(x: number, z: number): boolean {
    return this.snowCovered(x, z) || underShelter(this.busStops, x, z);
  }

  /** Under a roof whose low meshes are indoors, so take no snow. Not a bus shelter's: its own roof is low enough to be taken for one of them. */
  snowCovered(x: number, z: number): boolean {
    return underRoof(this.layout, x, z) || this.outbuildings.covered(x, z) || !!this.hutShape?.covered(x, z);
  }

  /** In the barn: a quad parked here keeps its warmth (the open-sided Dutch barn and the draughty shed don't). */
  warmCover(x: number, z: number): boolean {
    return underRoof(this.layout, x, z);
  }

  /** The floor's height here: the ground's, or the barn slab's top inside the barn, which stands proud of it (what lies on the floor lies on this, #1525). */
  floorTopAt(x: number, z: number): number {
    return this.heightAt(x, z) + (this.inBarn(x, z) ? SLAB_TOP : 0);
  }

  /** Inside the barn's walls (`margin` metres in from them). */
  inBarn(x: number, z: number, margin = 0): boolean {
    return insideBarn(this.layout, x, z, margin);
  }

  /** 0..1 how far indoors (for the light and the sound of rain on the roof). */
  indoor(x: number, z: number): number {
    return indoorLevel(this.layout, x, z, this.barnParams);
  }

  get spawn(): WorldLayout['spawn'] {
    return this.layout.spawn;
  }

  /** Sets this game's weather (weather.ts) and bakes the reflections for its sky. */
  setWeather(weather: Weather): void {
    this.weather = weather;
    Object.assign(this.sky.params, this.skyNow());
    this.sky.update(0, new THREE.Vector3(), { position: new THREE.Vector3() });
    this.sky.buildEnvironment();
  }

  /** The sky for the weather and, if the day is running (daylight.js), the time of day: golden at dusk, dark at night. */
  skyNow(): ReturnType<Weather['skyParams']> {
    const w = this.weather;
    if (!w) throw new TypeError('the sky before the weather is set'); // reading its sky threw
    const base = w.skyParams();
    const sky = this.daylight ? skyAt(base, this.daylight.sun, this.daylight.p) : base;
    return { ...sky, fogDensity: farFog(sky.fogDensity, this.sky.graphics?.viewDistance) }; // the far landscape (#708) is there to be seen on a clear day, as far as `viewDistance` (#820)
  }

  /** 0..1 how warm the day is: full sun on a sunny day, nothing much in the rain. */
  get warmth(): number {
    return this.weather?.warmth ?? 0.5;
  }

  /** The day's temperature in degrees C. */
  get temperature(): number {
    return this.weather?.temperature ?? 12;
  }

  /** 0..1 how cold the day is for an engine (the weather's chill). */
  get chill(): number {
    return this.weather?.chill ?? 0;
  }

  /** 0..1 how damp the air is: the rain and the wet ground (weather.ts). */
  get damp(): number {
    return this.weather?.damp ?? 0.4;
  }

  /** 0..1 how wet the ground is. */
  get wet(): number {
    return this.weather?.wet ?? 0;
  }

  /** How much more water an engine gulps at (x, z) than usual: the stream, when it is up, is deeper and its bow wave bigger. */
  gulpBoostAt(x: number, z: number): number {
    const hill = this.heights.hill;
    const brook = this.heights.brook;
    if (brook && brook.waterAt(x, z) > 0.5) return this.streamLevel.gulp;
    return hill && hill.waterAt(x, z) > 0.5 && Math.abs(z - hill.streamZ(x)) <= hill.halfAt(x) + 1 ? this.streamLevel.gulp : 1;
  }

  /** 0..1 how deep the river's water is at (x, z): over the intake, so an engine in it floods at any speed (0 on the crossing, in the brook and everywhere else). */
  deepWaterAt(x: number, z: number): number {
    return this.heights.brook?.deepAt(x, z) ?? 0;
  }

  /** The tarmac takes the rain at once and dries in the sun and wind; the ground shader draws it dark and shining by `roadWet.value`. */
  updateRoadWet(dt: number): void {
    const w = this.weather;
    if (!w) throw new TypeError('the road wet before the weather is set'); // reading its rain threw
    if (!this.roadWetStarted) {
      this.roadWetStarted = true;
      this.roadWet.set(Math.max(0, w.wet - w.groundWet)); // a game that starts on a wet day starts with the road wet
    }
    const sun = Math.min(1, w.def.sky.sunIntensity / 2.6) * (1 - w.rain) * w.sunUp;
    this.roadWet.update(dt, { rain: w.rain, sun, wind: Math.min(1, w.wind / 1.5), temperature: w.temperature });
    this.terrain.roadWet.value = this.roadWet.value;
    this.terrain.skyTint.value.copy(this.sky.uniforms.horizonColor.value);
    mirrorSky(this.sky.uniforms);
  }

  /** The stream follows the rain: its surface lifts, browns and runs faster as the level rises. */
  updateStream(dt: number): void {
    const s = this.streamLevel;
    const w = this.weather;
    if (!w) throw new TypeError('the stream before the weather is set'); // reading its rain threw
    if (!this.streamStarted) {
      this.streamStarted = true;
      s.start(w.wet);
    }
    this.streamEvent = s.update(dt, w.rain);
    this.setStreamLevel();
  }

  /** What a girl on the back can see coming on the Moor (moorSense.js) with the game's `flocks`, or null with no Moor. */
  moorSense(flocks: SenseFlock[]): MoorSense | null {
    const moor = this.heights.moor;
    if (!moor) return null;
    this.moorSenseOf ??= createMoorSense(moor);
    this.moorSenseOf.flocks = flocks;
    return this.moorSenseOf;
  }

  /** The Moor's sound at (x, z): { level, birds } (`moorHeard`, `moorBirds` for the farm's date and the darkness), or null with no Moor. */
  moorHeard(x: number, z: number, date: FarmMonth, darkness: number): { level: number, birds: ReturnType<typeof moorBirds> } | null {
    const level = moorHeard(this.heights.moor, x, z);
    return level > 0 ? { level, birds: moorBirds(date, darkness) } : null;
  }

  /**
   * The river's sound at (x, z) (`riverHeard`, riverBed.js) with the stream's level and the rain as they are now: null on a farm whose river has no shaped
   * banks (today's), which has no sound of its own. `darkness` and `wind` (0..1) are the day's and the weather's.
   */
  riverHeard(x: number, z: number, darkness = 0, wind = 0): ReturnType<typeof riverHeard> | null {
    const brook = this.heights.brook;
    if (!brook?.banks) return null;
    return riverHeard(brook, x, z, { streamLevel: this.streamLevel.level, rain: this.weather?.rain ?? 0, darkness, wind }, this.riverSoundParams);
  }

  /** The river's sound for a listener at `at` ({ x, z }, the camera), at the day's `darkness` and the weather's `windiness` (its wind, 0 to about 1.5). */
  riverHeardFrom(at: At, darkness = 0, windiness: number | null = 0): ReturnType<typeof riverHeard> | null {
    return this.riverHeard(at.x, at.z, darkness, Math.min(1, (windiness ?? 0) / 1.5));
  }

  /**
   * Hollow Wood's sound (`woodsHeard`, woodsBed.ts) for a listener at `at` ({ x, z }, the camera) `dt` seconds after the last call, so the autumn leaves
   * hear how fast you move through them: null on a farm with no wood. `date` is the farm's, `darkness` the day's, `windiness` the weather's wind (0 to about 1.5).
   */
  woodsHeardFrom(at: At, dt: number, date: FarmMonth | null | undefined, darkness = 0, windiness: number | null = 0): ReturnType<typeof woodsHeard> | null {
    const woods = this.fields.woods;
    if (!woods) return null;
    const last = this.woodsLast;
    const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
    this.woodsLast ??= { x: 0, z: 0 };
    this.woodsLast.x = at.x;
    this.woodsLast.z = at.z;
    const state = { darkness, wind: Math.min(1, (windiness ?? 0) / 1.5), month: date?.month ?? 4, autumn: this.autumn, speed: travelSpeed(moved, dt), rain: this.weather?.rain ?? 0 };
    return woodsHeard(woods, at.x, at.z, state, this.woodsSoundParams);
  }

  /**
   * The gravel pit's sound (`pitHeard`, pitBed.js) for a listener at `at` ({ x, z }, the camera): null on a farm with no pit. `date` is the farm's,
   * `darkness` the day's, `windiness` the weather's wind (0 to about 1.5).
   */
  pitHeardFrom(at: At, date: FarmMonth | null | undefined, darkness = 0, windiness: number | null = 0): ReturnType<typeof pitHeard> | null {
    const quarry = this.fields.quarry;
    if (!quarry) return null;
    const state = { darkness, wind: Math.min(1, (windiness ?? 0) / 1.5), month: date?.month ?? 4, rain: this.weather?.rain ?? 0 };
    return pitHeard(quarry, at.x, at.z, state, this.pitSoundParams);
  }

  /** Where `at` is at the river (on the crossing, on a riffle, in a deep pool, on the bank) and how far up it is, for the panel and the console. */
  describeRiver(at: At): string {
    const river = this.river;
    if (!river) return 'no river on this farm';
    return describeRiverZone(river.zoneAt(at.x, at.z), this.streamLevel.level);
  }

  /** What the river sounds like for a listener at `at`, for the panel and the console (#999). */
  describeRiverSound(at: At, darkness = 0, windiness = 0): string {
    const h = this.riverHeardFrom(at, darkness, windiness);
    if (!h) return 'no river sound on this farm';
    if (!h.level) return 'out of earshot of the river';
    const pc = (v: number): string => `${(v * 100).toFixed(0)}%`;
    return `heard at ${pc(h.level)}: babble ${pc(h.babble)}, murmur ${pc(h.murmur)}, willows ${pc(h.willows)}; ${h.birdsEvery === Infinity ? 'no birds (night or rain)' : `a bird every ${h.birdsEvery.toFixed(0)} s or so`}`;
  }

  /** 0..1 how much of the yard's sound bed to play at (x, z): see `yardHeard`. */
  yardHeard(x: number, z: number, indoor = 0): number {
    return yardHeard(this.layout, x, z, indoor);
  }

  /** The loose sheet of tin on the barn roof's eaves (`tinAt`, #1408), in the world, or null with no barn. */
  yardTinAt(): { x: number, y: number, z: number } | null {
    if (this.tinSpot !== undefined) return this.tinSpot; // it never moves, so it is worked out once
    const at = tinAt(this.layout);
    this.tinSpot = at ? { ...at, y: this.groundHeightAt(at.x, at.z) + at.y } : null;
    return this.tinSpot;
  }

  /** The dripping tap at the barn wall (`tapAt`) and how loud it is at (x, z) (`tapHeard`), or null with no yard kit. */
  tapHeard(x: number, z: number, indoor = 0): { at: { x: number, y: number, z: number }, level: number } | null {
    const at = tapAt(this.layout);
    return at ? { at: { ...at, y: this.groundHeightAt(at.x, at.z) + at.y }, level: tapHeard(this.layout, x, z, indoor) } : null;
  }

  /** The puddles freeze and thaw with the day's temperature; they start as a night at that temperature would leave them. */
  updatePuddleIce(dt: number): void {
    const w = this.weather;
    if (!w) throw new TypeError('the ice before the weather is set'); // reading its temperature threw
    if (!this.puddleIceStarted) {
      this.puddleIceStarted = true;
      this.puddleIce.settle(w.temperature);
      this.pondIce.settle(w.temperature);
      this.riverIce.settle(w.temperature);
    }
    this.puddleIce.update(dt, w.temperature, w.rain);
    this.pondIce.update(dt, w.temperature, w.rain);
    this.riverIce.update(dt, w.temperature, w.rain);
    this.ice.take();
    this.puddleIceView.sync();
    this.pondIceView.sync(w.frost);
    WATER_MOVES.uWaterRain.value = w.rain; // its drops on the river and the ponds
    this.riverIceView.sync(w.frost);
    this.props.yard?.userData.setWet(this.wet); // the water standing in the yard's low spots (#817)
    this.props.pitEntrance?.userData.setWet(this.wet); // and in the ruts of the pit's lane entrance (#1002)
  }

  /** Gives the hill, and the water drawn, the stream's level as it is now. */
  setStreamLevel(): void {
    const s = this.streamLevel;
    this.heights.hill?.setRise(s.rise);
    this.fields.hill?.setRise(s.rise);
    this.props.stream?.update(this.streamLastDt ?? 0, s.level, s.rise, s.flow);
  }

  /** `guard` (the game's FeatureGuard) times the ground's tiles as a feature of their own, `updateGround`. */
  update(dt: number, focus: THREE.Vector3, camera: THREE.PerspectiveCamera, guard: Pick<FeatureGuard, 'run'> | null = null): void {
    this.streamLastDt = dt;
    this.wear.update(dt, this.wet);
    if (this.wear.packed) this.terrain.wearTexture.needsUpdate = this.terrain.wearIndexTexture.needsUpdate = true;
    this.wear.packed = false;
    if (this.roadMud) {
      this.roadMud.update(dt, this.weather?.rain ?? 0);
      if (this.roadMud.main.packed) this.terrain.roadMudTexture.needsUpdate = true;
      this.roadMud.main.packed = false;
    }
    if (this.weather) {
      this.terrain.frost.value = this.weather.frost;
      REED_FROST.value = this.weather.frost; // and on the reeds round the ponds (waterIceView.ts)
      this.terrain.snow.value = this.weather.cover;
      DETAIL_SNOW.value = this.weather.cover; // and the stone tracks' hardcore and the drive's tarmac fade under it (kits/detailLayer.ts)
      this.weather.update(dt);
      this.updateRoadWet(dt);
      this.updateStream(dt);
      this.updatePuddleIce(dt);
      Object.assign(this.sky.params, this.skyNow());
      // Wet ground looks darker, and a little glossier.
      this.terrain.setWet(this.weather.wet);
    }
    this.sky.update(dt, focus, camera);
    const ground = () => this.terrain.update(camera.position.x, camera.position.z); // the tiles as fine as their distance wants, a few built a frame
    if (guard) guard.run('updateGround', ground);
    else ground();
    this.drawDistance.update(camera.position);
    this.farDetail.pixelsPerRadian = pixelsPerRadian(camera.fov, this.farDetail.viewHeight || window.innerHeight);
    const far = () => this.farDetail.update(camera.position, dt); // timed by name, so the far batches' rebuilds show in `perf`'s slowest features (#1076)
    if (guard) guard.run('farDetail.update', far);
    else far();
  }
}
