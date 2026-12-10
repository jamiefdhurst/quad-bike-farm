import { timed } from '../core/loadSteps.js';
import { createRiver, describeRiverZone } from './river.js';
import { yardHeard, tapAt, tapHeard } from './yardBed.js';
import { moorHeard, moorBirds } from './moorBed.js';
import { createMoorSense } from './moorSense.js';
import { createCattleGrid, createLaneGrid, gridNear } from './cattleGrid.js';
import { moorGrids, MOOR_GRID_LENGTH, MOOR_GRID_PITCH } from './moorProps.js';
import { roadNetwork, EDGE } from './roads.js';
import { LAYOUT } from './layout.js';
import { Track } from './track.js';
import { createTerrainHeight } from './terrainHeight.js';
import { createTerrain } from './terrain.js';
import { DEFAULT_GROUND_PARAMS, GROUND_PARAM_RANGES, groundBounds } from './groundTiles.js';
import { DrawDistance } from './tiledInstances.js';
import { FarDetail, pixelsPerRadian } from './farDetail.js';
import { YARD_ROOTS, compileCell, sortCell, takeOut } from './cellCompiler.js';
import { MERGED_LAYER } from './staticMerge.js';
import { DEFAULT_GRAPHICS_PARAMS } from '../core/graphics.js';
import { buildProps } from './props.js';
import { SLAB_TOP } from './barnBuild.js';
import { DEFAULT_BARN_PARAMS, BARN_PARAM_RANGES, underRoof, insideBarn, indoorLevel, detourBoxes } from './barn.js';
import { DEFAULT_WEAR_PARAMS, WEAR_PARAM_RANGES } from './groundWear.js';
import { WearTiles } from './wearTiles.js';
import { farFog } from './farLand.js';
import { Sky, SKY_PARAMS, SKY_RANGES } from './sky.js';
import { createFields } from './fields.js';
import { detourVia, DEFAULT_DETOUR_PARAMS, DETOUR_PARAM_RANGES } from '../npc/detour.js';
import { createOutbuildings, dutchBarnScreens } from './outbuildings.js';
import { hutShape } from './hut.js';
import { RoadWet, DEFAULT_ROAD_WET_PARAMS, ROAD_WET_PARAM_RANGES } from './roadWet.js';
import { RoadMud, RoadMudSet, DEFAULT_ROAD_MUD_PARAMS, ROAD_MUD_PARAM_RANGES } from './roadMud.js';
import { DEFAULT_DUST_PARAMS, DUST_PARAM_RANGES } from './dust.js';
import { leafCover, WINTER_TINTS } from './autumn.js';
import { applyAutumnTint } from './autumnView.js';
import { surfaceFeel, DEFAULT_SURFACE_PARAMS, SURFACE_PARAM_RANGES } from './surfaces.js';
import { DEFAULT_SQUEAL_PARAMS, SQUEAL_PARAM_RANGES } from '../vehicle/tyreSqueal.js';
import { registerTuning } from '../core/tuning.js';
import { skyAt } from './daylight.js';
import { StreamLevel, STREAM_PARAM_RANGES } from './streamLevel.js';
import { riverHeard, DEFAULT_RIVER_SOUND_PARAMS, RIVER_SOUND_RANGES } from './riverBed.js';
import { woodsHeard, travelSpeed, DEFAULT_WOODS_SOUND_PARAMS, WOODS_SOUND_RANGES } from './woodsBed.js';
import { pitHeard, DEFAULT_PIT_SOUND_PARAMS, PIT_SOUND_RANGES } from './pitBed.js';
import { PuddleIce, DEFAULT_PUDDLE_ICE_PARAMS, PUDDLE_ICE_PARAM_RANGES } from './puddleIce.js';
import { PuddleIceView } from './puddleIceView.js';
import { PondIce, RiverIce, IceSet, farmPonds, farmRivers, DEFAULT_POND_ICE_PARAMS, POND_ICE_PARAM_RANGES, DEFAULT_RIVER_ICE_PARAMS, RIVER_ICE_PARAM_RANGES } from './pondIce.js';
import { PondIceView, RiverIceView, REED_FROST } from './waterIceView.js';
import * as THREE from 'three';
import { villageMudBounds } from './village.js';

/** The farm: terrain, track, sky and static props. */
const GRID_MARGIN = 1 - EDGE; // a road's bounds already include its soft edge: a grid reaches a metre past the tarmac

export class World {
  constructor({ scene, physics, RAPIER, renderer, models, layout = LAYOUT, graphics = { ...DEFAULT_GRAPHICS_PARAMS }, autumn = false, winter = false, groundHeights = null }) {
    this.layout = layout;
    this.autumn = autumn; // an autumn day (autumn.js): turned leaves, leaf litter, conkers and a slippery wood floor
    this.drawDistance = new DrawDistance(graphics); // hides far tiles of grass, stubble, tussocks and bracken (tiledInstances.js)
    this.farDetail = new FarDetail(scene, graphics); // leaves out set pieces, small vehicle parts and far shadows (farDetail.js)
    this.farDetail.drawShadowsWith(renderer); // and draws the still things' shadows a call or two each (#1041)
    this.track = new Track(layout.trackPoints);
    this.heights = timed('world · heights', () => createTerrainHeight(layout, this.track));
    this.fields = timed('world · fields', () => createFields(layout));
    this.river = createRiver(layout, this.heights.brook); // the river's crossing and what zone a point is in (river.js)
    this.roads = roadNetwork(layout); // every road: world/roads.js
    this.cattleGrid = createCattleGrid(layout); // across the drive by the lane, or null
    const moorLane = this.roads.road('backLane');
    this.cattleGrids = [this.cattleGrid, ...(moorLane ? moorGrids(moorLane, layout).map((g) => createLaneGrid({ id: g.id, x: g.x, z: g.z, tx: g.tx, tz: g.tz, length: MOOR_GRID_LENGTH, width: 2 * moorLane.halfWidth + 0.5, pitch: MOOR_GRID_PITCH })) : [])].filter(Boolean); // every grid a wheel can cross: the drive's and the Moor's two (#821)
    this.outbuildings = createOutbuildings(layout); // the Dutch barn, the field shed and the muck heap round the farmstead
    this.hutShape = hutShape(layout); // the shepherd's hut on the hill (hut.js), or null

    this.streamLevel = new StreamLevel(); // how high the stream stands after rain (streamLevel.js)
    registerTuning('Stream', this.streamLevel.params, STREAM_PARAM_RANGES);
    this.riverSoundParams = { ...DEFAULT_RIVER_SOUND_PARAMS }; // how the river sounds (riverBed.js, #999)
    registerTuning('River sound', this.riverSoundParams, RIVER_SOUND_RANGES);
    this.woodsSoundParams = { ...DEFAULT_WOODS_SOUND_PARAMS }; // how Hollow Wood sounds (woodsBed.js, #980)
    registerTuning('Woods sound', this.woodsSoundParams, WOODS_SOUND_RANGES);
    this.pitSoundParams = { ...DEFAULT_PIT_SOUND_PARAMS }; // how the gravel pit sounds (pitBed.js, #1005)
    registerTuning('Pit sound', this.pitSoundParams, PIT_SOUND_RANGES);
    this.streamStarted = false;
    this.streamEvent = null; // 'up' or 'down' on the frame the stream crossed the line, for the girls

    this.surfaceParams = { ...DEFAULT_SURFACE_PARAMS };
    registerTuning('Surfaces', this.surfaceParams, SURFACE_PARAM_RANGES);
    this.dustParams = { ...DEFAULT_DUST_PARAMS }; // the cloud a quad throws up on dry stubble (dust.js)
    registerTuning('Dust', this.dustParams, DUST_PARAM_RANGES);
    this.squealParams = { ...DEFAULT_SQUEAL_PARAMS }; // tyres squealing on the tarmac (vehicle/tyreSqueal.js), for the ride sounds
    registerTuning('Tyre squeal', this.squealParams, SQUEAL_PARAM_RANGES);

    this.barnParams = { ...DEFAULT_BARN_PARAMS };
    registerTuning('Barn', this.barnParams, BARN_PARAM_RANGES);

    // The buildings she walks round rather than into (npc/detour.js): the barn, with its doorway, and the field shed.
    this.detourParams = { ...DEFAULT_DETOUR_PARAMS };
    registerTuning('Walking round buildings', this.detourParams, DETOUR_PARAM_RANGES);
    const sh = layout.fieldShed;
    this.detourBuildings = [
      ...detourBoxes(layout),
      ...(sh ? [{ minX: sh.x - sh.halfX, maxX: sh.x + sh.halfX, minZ: sh.z - sh.halfZ, maxZ: sh.z + sh.halfZ }] : []),
      ...(this.hutShape ? [this.hutShape.box()] : []),
    ];
    this.pitBox = null; // the inspection pit's open part while it stands, walked round too (workshop/pitHost.js)
    this.pitDrop = null; // (x, z) => how far below the floor you stand there, in the pit (standAt)
    this.pitWay = null; // (from, to) => the head or foot of the pit's steps on the way in or out, or null (detour)

    // What hides you from a girl as well (npc/sight.js): those, the Dutch barn's clad back and east end (its front and west end are open) and
    // its bale stack, and the neighbour's house, barn, parlour, tank room and slurry store. The muck heap and the neighbour's parked vehicles are too low or too varied.
    const db = this.outbuildings.barn;
    const nb = this.outbuildings.neighbour?.shape;
    this.sightBuildings = [
      ...this.detourBuildings,
      ...dutchBarnScreens(db),
      ...(nb ? [nb.house.outer, ...[nb.house.wing, nb.house.leanTo].filter(Boolean).map((d) => d.outer), nb.barn.outer, ...[nb.parlour, nb.tankRoom, nb.slurry].filter(Boolean).map((d) => d.outer)] : []),
    ];

    this.sky = new Sky(scene, renderer, { ...SKY_PARAMS });
    this.sky.graphics = graphics;
    registerTuning('Sky', this.sky.params, SKY_RANGES);

    // Tyres wear the fields (groundWear.js); the yard, the barn floors, the roads and the stone tracks are hard and never do.
    const exempt = (x, z) => {
      if (Math.hypot(x - layout.yard.x, z - layout.yard.z) < layout.yard.radius) return true;
      if (this.fields.tarmacAt(x, z) > 0.3 || this.fields.stoneAt(x, z) > 0.3) return true; // the stone tracks are hardcore (#689)
      return this.inBarn(x, z, 1) || this.outbuildings.builtAt(x, z, 0.5);
    };
    this.wearParams = { ...DEFAULT_WEAR_PARAMS };
    registerTuning('Ground wear', this.wearParams, WEAR_PARAM_RANGES);
    this.wear = timed('world · wear', () => new WearTiles({ bounds: this.fields.wearBounds, ground: groundBounds(layout), exempt, soak: this.fields.soakAt, lane: this.fields.laneAt, params: this.wearParams }));

    // Mud the tyres carry onto the road (roadMud.js), on a fine grid over the tarmac.
    this.roadMudParams = { ...DEFAULT_ROAD_MUD_PARAMS };
    registerTuning('Road mud', this.roadMudParams, ROAD_MUD_PARAM_RANGES);
    const grid = (bounds) => new RoadMud({ bounds, tarmacAt: this.fields.tarmacAt, params: this.roadMudParams });
    // One grid for each stretch of road you can ride: the farm road with its hardstanding, the lane you can ride (its `open` stretch), and the
    // village's ground (the lane's grid takes the mouth of its street). The first is `main`, the grid the ground shader shows.
    const grids = [];
    const farm = this.roads.road('farm');
    const lane = this.roads.road('lane');
    const street = this.roads.road('street');
    if (farm) grids.push(grid(this.roads.boundsOf('farm', GRID_MARGIN)));
    if (farm && lane) grids.push(grid(this.roads.boundsOf('lane', GRID_MARGIN, layout.publicLane.open)));
    const vArea = layout.village?.area;
    if (farm && street && lane && vArea) {
      for (const b of villageMudBounds(layout, this.roads, GRID_MARGIN)) grids.push(grid(b));
    }
    this.roadMud = grids.length ? new RoadMudSet(grids) : null;
    // How wet the tarmac is, for the shine (roadWet.js): rain wets it at once and it dries over many minutes, in patches.
    this.roadWetParams = { ...DEFAULT_ROAD_WET_PARAMS };
    registerTuning('Wet road', this.roadWetParams, ROAD_WET_PARAM_RANGES);
    this.roadWet = new RoadWet({ params: this.roadWetParams });
    this.roadWetStarted = false;

    if (autumn) applyAutumnTint(models);
    else if (winter) applyAutumnTint(models, WINTER_TINTS); // the leaves dull and dark in winter (seasons.js) // before anything is built from the models
    // The ground is drawn in tiles (groundTiles.js): those round where you start are built now, behind the start screen, and the rest as you move.
    this.groundParams = { ...DEFAULT_GROUND_PARAMS };
    registerTuning('Ground tiles', this.groundParams, GROUND_PARAM_RANGES);
    const ctx = { scene, physics, RAPIER, renderer, models, layout, grid: this.cattleGrid, heights: this.heights, track: this.track, wear: this.wear, fields: this.fields, roads: this.roads, roadMud: this.roadMud?.main, drawDistance: this.drawDistance, autumn, params: this.groundParams, groundHeights }; // groundHeights: the 1 m grid, if the workers worked it out (groundSampler.js)
    this.terrain = timed('world · terrain', () => createTerrain(ctx));
    this.groundFromWorkers = !!groundHeights; // the 1 m grid came from the workers (groundSampler.js), for the panel and `perf`
    timed('world · ground tiles primed', () => this.terrain.prime(layout.spawn.player.x, layout.spawn.player.z));
    this.props = timed('world · props', () => buildProps(ctx));
    this.farDetail.hedgeSwaps = this.props.hedgeSwaps; // the hedges' and the sheep field wall's far strips swap in by distance (hedgeFar.js)
    this.farDetail.treeSwaps = this.props.treeSwaps; // and so do the oaks and bushes, every builder's (scatter.js, treeFar.js)
    timed('world · far batches', () => this.farDetail.batchFar(layout.spawn.player)); // and every far one is drawn a big tile at a time, 300 m for the strips and 240 m for the trees (farBatch.js, #1076)

    // A skin of ice on the track's puddles on a frosty day (puddleIce.js): wheels crack it and break it.
    this.puddleIceParams = { ...DEFAULT_PUDDLE_ICE_PARAMS };
    registerTuning('Puddle ice', this.puddleIceParams, PUDDLE_ICE_PARAM_RANGES);
    this.puddleIce = new PuddleIce(this.heights.puddles, layout.puddleRadius, this.puddleIceParams);
    this.puddleIceView = new PuddleIceView(this.props.puddles ?? [], this.puddleIce);
    this.puddleIceStarted = false;
    // And on the ponds, and along the edges of the river and the stream in a hard frost, never their middles (pondIce.js, #248).
    this.pondIceParams = { ...DEFAULT_POND_ICE_PARAMS };
    registerTuning('Pond ice', this.pondIceParams, POND_ICE_PARAM_RANGES);
    this.pondIce = new PondIce(farmPonds(layout, this.heights), this.pondIceParams);
    this.riverIceParams = { ...DEFAULT_RIVER_ICE_PARAMS };
    registerTuning('River ice', this.riverIceParams, RIVER_ICE_PARAM_RANGES);
    this.riverIce = new RiverIce(farmRivers(this.heights), this.riverIceParams);
    this.ice = new IceSet([this.puddleIce, this.pondIce, this.riverIce]); // what a wheel reads (vehicle/quad.js)
    this.pondIceView = new PondIceView(scene, this.pondIce, this.heights);
    this.riverIceView = new RiverIceView(scene, this.riverIce, this.heights, this.props.stream);
  }

  /**
   * Builds what the props left for later (the grass, the stubble and the Moor's plants: props.js `later`, #1107), behind the start screen, one a
   * task so a click still gets through between them. Once: every call has the same promise, which the frame budget's count waits for too.
   */
  /**
   * The yard drawn from one compiled cell (`?compiled=yard`, #1775): its roots' still meshes merged into one mesh a material and taken out of the scene,
   * their shadows a mesh or two drawn in the sun's pass (cellCompiler.js). Done once, before the first frame. `compiled` says what it made and what it cost.
   */
  compileYard() {
    const t0 = performance.now();
    const scene = this.farDetail.scene;
    const { still, live } = sortCell(scene.children.filter((c) => YARD_ROOTS.includes(c.name)));
    const made = compileCell(still, { shadows: !!this.farDetail.shadowsWrapped });
    for (const g of Object.values(made.groups)) scene.add(g);
    this.farDetail.merge.addFixed(made.shadowMeshes);
    const out = takeOut(still, MERGED_LAYER);
    const meshes = Object.values(made.groups).reduce((n, g) => n + g.children.length, 0);
    this.compiled = { cell: 'yard', ms: Math.round((performance.now() - t0) * 10) / 10, still: still.length, out, live: live.length, meshes, triangles: made.triangles };
    return this.compiled;
  }

  buildLater() {
    this.builtLater ??= (async () => {
      for (const { build } of this.props.later ?? []) {
        await new Promise((r) => setTimeout(r, 0));
        build();
      }
    })();
    return this.builtLater;
  }

  heightAt(x, z) {
    return this.heights.heightAt(x, z);
  }

  /** How muddy it is: the track and the bogs, any ground the tyres have worn soft, and mud they've carried onto the road. */
  mudAt(x, z) {
    const m = Math.max(this.heights.mudAt(x, z), this.wear.softAt(x, z) * 0.8, Math.min(1, this.wear.bogAt(x, z, this.wet) * 1.5));
    return this.roadMud ? Math.max(m, this.roadMud.mudAt(x, z)) : m;
  }

  /** 0..1 tarmac (the farm road) and stubble (the fields either side of it) under (x, z); the rest is grass. */
  tarmacAt(x, z) {
    return this.fields.tarmacAt(x, z);
  }

  /** 0..1 how much of (x, z) is one of the farm's stone tracks (the footsteps and the ride sounds read it). */
  stoneAt(x, z) {
    return this.fields.stoneAt(x, z);
  }

  stubbleAt(x, z) {
    return this.fields.stubbleAt(x, z);
  }

  /** Grip and rolling drag here as factors on grass, in today's wetness and the snow lying here (surfaces.js; `snowCoverAt` is set by weatherHost.js). */
  surfaceFeelAt(x, z, chains = 0) {
    return surfaceFeel(this.surfaceParams, this.fields.tarmacAt(x, z), this.fields.stubbleAt(x, z), this.wet, this.snowCoverAt ? this.snowCoverAt(x, z) : (this.weather?.cover ?? 0), this.autumn ? leafCover(this.fields.woods, x, z) : 0, Math.max(this.fields.quarry?.gravelAt(x, z) ?? 0, this.fields.stoneAt(x, z) * this.surfaceParams.stoneLoose), chains);
  }

  /**
   * The next point on the way from `from` to `to` that doesn't go through a hedge (fields.js): `to` itself in the same field. `way`
   * ({ climb }) lets a way on foot go over a shut gate (npc/gateClimb.js).
   */
  nextWaypoint(from, to, way) {
    return this.fields.nextWaypoint(from, to, 1.5, 1.5, way);
  }

  /** The first point to head for from `from` to `to` so as not to walk into a building (npc/detour.js), or null if the way is clear. */
  detour(from, to, prefer = null) {
    const byTheSteps = this.pitWay?.(from, to); // in or out of the barn's pit by its steps (workshop/pitHost.js)
    if (byTheSteps) return byTheSteps;
    return detourVia(from, to, this.pitBox ? [...this.detourBuildings, this.pitBox] : this.detourBuildings, this.detourParams, prefer);
  }

  /**
   * The height of what you stand on at (x, z): the ground, or down in the barn's inspection pit where it is open (#329). The pit's host sets
   * `pitDrop` (how far below the floor) and `pitBox` (its open part, walked round) while the pit stands.
   */
  standAt(x, z) {
    return this.heightAt(x, z) + (this.pitDrop?.(x, z) ?? 0);
  }

  /** How deep a bog: the three on the farm, and any the wear has made. */
  /** The cattle grid within a few metres of (x, z), or null (the drive's, or one of the Moor's on Back Lane). */
  gridNear(x, z) {
    return gridNear(this.cattleGrids, x, z);
  }

  bogAt(x, z) {
    return Math.max(this.heights.bogAt(x, z), this.wear.bogAt(x, z, this.wet));
  }

  /** Bogs for the girls to plan round: the three on the farm and the ones wear has made. */
  bogHazards() {
    return [...(this.heights.bogs ?? []).map((b) => ({ x: b.x, z: b.z, radius: b.radius })), ...this.wear.hazards(this.wet)];
  }

  puddleAt(x, z) {
    return this.heights.puddleAt(x, z);
  }

  /** The water at (x, z) that is open, 0..1: what isn't under ice (#248). */
  openWaterAt(x, z) {
    return this.heights.puddleAt(x, z) * (1 - this.ice.coverAt(x, z));
  }

  /** Height of the drawn ground: cheaper than heightAt, and exact for things laid on it. */
  groundHeightAt(x, z) {
    const h = this.terrain.meshHeightAt(x, z);
    return Number.isNaN(h) ? this.heights.heightAt(x, z) : h;
  }

  /** Under a roof (the barn's, the Dutch barn's or the field shed's): out of the rain. */
  covered(x, z) {
    return underRoof(this.layout, x, z) || this.outbuildings.covered(x, z) || !!this.hutShape?.covered(x, z);
  }

  /** In the barn: a quad parked here keeps its warmth (the open-sided Dutch barn and the draughty shed don't). */
  warmCover(x, z) {
    return underRoof(this.layout, x, z);
  }

  /** The floor's height here: the ground's, or the barn slab's top inside the barn, which stands proud of it (what lies on the floor lies on this, #1525). */
  floorTopAt(x, z) {
    return this.heightAt(x, z) + (this.inBarn(x, z) ? SLAB_TOP : 0);
  }

  /** Inside the barn's walls (`margin` metres in from them). */
  inBarn(x, z, margin = 0) {
    return insideBarn(this.layout, x, z, margin);
  }

  /** 0..1 how far indoors (for the light and the sound of rain on the roof). */
  indoor(x, z) {
    return indoorLevel(this.layout, x, z, this.barnParams);
  }

  get spawn() {
    return this.layout.spawn;
  }

  /** Sets this game's weather (weather.js) and bakes the reflections for its sky. */
  setWeather(weather) {
    this.weather = weather;
    Object.assign(this.sky.params, this.skyNow());
    this.sky.update(0, new THREE.Vector3(), { position: new THREE.Vector3() });
    this.sky.buildEnvironment();
  }

  /** The sky for the weather and, if the day is running (daylight.js), the time of day: golden at dusk, dark at night. */
  skyNow() {
    const base = this.weather.skyParams();
    const sky = this.daylight ? skyAt(base, this.daylight.sun, this.daylight.p) : base;
    return { ...sky, fogDensity: farFog(sky.fogDensity, this.sky.graphics?.viewDistance) }; // the far landscape (#708) is there to be seen on a clear day, as far as `viewDistance` (#820)
  }

  /** 0..1 how warm the day is: full sun on a sunny day, nothing much in the rain. */
  get warmth() {
    return this.weather?.warmth ?? 0.5;
  }

  /** The day's temperature in degrees C. */
  get temperature() {
    return this.weather?.temperature ?? 12;
  }

  /** 0..1 how cold the day is for an engine (the weather's chill). */
  get chill() {
    return this.weather?.chill ?? 0;
  }

  /** 0..1 how damp the air is: the rain and the wet ground (weather.js). */
  get damp() {
    return this.weather?.damp ?? 0.4;
  }

  /** 0..1 how wet the ground is. */
  get wet() {
    return this.weather?.wet ?? 0;
  }

  /** How much more water an engine gulps at (x, z) than usual: the stream, when it is up, is deeper and its bow wave bigger. */
  gulpBoostAt(x, z) {
    const hill = this.heights.hill;
    const brook = this.heights.brook;
    if (brook && brook.waterAt(x, z) > 0.5) return this.streamLevel.gulp;
    return hill && hill.waterAt(x, z) > 0.5 && Math.abs(z - hill.streamZ(x)) <= hill.halfAt(x) + 1 ? this.streamLevel.gulp : 1;
  }

  /** 0..1 how deep the river's water is at (x, z): over the intake, so an engine in it floods at any speed (0 on the crossing, in the brook and everywhere else). */
  deepWaterAt(x, z) {
    return this.heights.brook?.deepAt(x, z) ?? 0;
  }

  /** The tarmac takes the rain at once and dries in the sun and wind; the ground shader draws it dark and shining by `roadWet.value`. */
  updateRoadWet(dt) {
    const w = this.weather;
    if (!this.roadWetStarted) {
      this.roadWetStarted = true;
      this.roadWet.set(Math.max(0, w.wet - w.groundWet)); // a game that starts on a wet day starts with the road wet
    }
    const sun = Math.min(1, w.def.sky.sunIntensity / 2.6) * (1 - w.rain) * w.sunUp;
    this.roadWet.update(dt, { rain: w.rain, sun, wind: Math.min(1, w.wind / 1.5), temperature: w.temperature });
    this.terrain.roadWet.value = this.roadWet.value;
    this.terrain.skyTint.value.copy(this.sky.uniforms.horizonColor.value);
  }

  /** The stream follows the rain: its surface lifts, browns and runs faster as the level rises. */
  updateStream(dt) {
    const s = this.streamLevel;
    if (!this.streamStarted) {
      this.streamStarted = true;
      s.start(this.weather.wet);
    }
    this.streamEvent = s.update(dt, this.weather.rain);
    this.setStreamLevel();
  }

  /** What a girl on the back can see coming on the Moor (moorSense.js) with the game's `flocks`, or null with no Moor. */
  moorSense(flocks) {
    const moor = this.heights.moor;
    if (!moor) return null;
    this.moorSenseOf ??= createMoorSense(moor);
    this.moorSenseOf.flocks = flocks;
    return this.moorSenseOf;
  }

  /** The Moor's sound at (x, z): { level, birds } (`moorHeard`, `moorBirds` for the farm's date and the darkness), or null with no Moor. */
  moorHeard(x, z, date, darkness) {
    const level = moorHeard(this.heights.moor, x, z);
    return level > 0 ? { level, birds: moorBirds(date, darkness) } : null;
  }

  /**
   * The river's sound at (x, z) (`riverHeard`, riverBed.js) with the stream's level and the rain as they are now: null on a farm whose river has no shaped
   * banks (today's), which has no sound of its own. `darkness` and `wind` (0..1) are the day's and the weather's.
   */
  riverHeard(x, z, darkness = 0, wind = 0) {
    const brook = this.heights.brook;
    if (!brook?.banks) return null;
    return riverHeard(brook, x, z, { streamLevel: this.streamLevel.level, rain: this.weather?.rain ?? 0, darkness, wind }, this.riverSoundParams);
  }

  /** The river's sound for a listener at `at` ({ x, z }, the camera), at the day's `darkness` and the weather's `windiness` (its wind, 0 to about 1.5). */
  riverHeardFrom(at, darkness = 0, windiness = 0) {
    return this.riverHeard(at.x, at.z, darkness, Math.min(1, (windiness ?? 0) / 1.5));
  }

  /**
   * Hollow Wood's sound (`woodsHeard`, woodsBed.js) for a listener at `at` ({ x, z }, the camera) `dt` seconds after the last call, so the autumn leaves
   * hear how fast you move through them: null on a farm with no wood. `date` is the farm's, `darkness` the day's, `windiness` the weather's wind (0 to about 1.5).
   */
  woodsHeardFrom(at, dt, date, darkness = 0, windiness = 0) {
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
  pitHeardFrom(at, date, darkness = 0, windiness = 0) {
    const quarry = this.fields.quarry;
    if (!quarry) return null;
    const state = { darkness, wind: Math.min(1, (windiness ?? 0) / 1.5), month: date?.month ?? 4, rain: this.weather?.rain ?? 0 };
    return pitHeard(quarry, at.x, at.z, state, this.pitSoundParams);
  }

  /** Where `at` is at the river (on the crossing, on a riffle, in a deep pool, on the bank) and how far up it is, for the panel and the console. */
  describeRiver(at) {
    const river = this.river;
    if (!river) return 'no river on this farm';
    return describeRiverZone(river.zoneAt(at.x, at.z), this.streamLevel.level);
  }

  /** What the river sounds like for a listener at `at`, for the panel and the console (#999). */
  describeRiverSound(at, darkness = 0, windiness = 0) {
    const h = this.riverHeardFrom(at, darkness, windiness);
    if (!h) return 'no river sound on this farm';
    if (!h.level) return 'out of earshot of the river';
    const pc = (v) => `${(v * 100).toFixed(0)}%`;
    return `heard at ${pc(h.level)}: babble ${pc(h.babble)}, murmur ${pc(h.murmur)}, willows ${pc(h.willows)}; ${h.birdsEvery === Infinity ? 'no birds (night or rain)' : `a bird every ${h.birdsEvery.toFixed(0)} s or so`}`;
  }

  /** 0..1 how much of the yard's sound bed to play at (x, z): see `yardHeard`. */
  yardHeard(x, z, indoor = 0) {
    return yardHeard(this.layout, x, z, indoor);
  }

  /** The dripping tap at the barn wall (`tapAt`) and how loud it is at (x, z) (`tapHeard`), or null with no yard kit. */
  tapHeard(x, z, indoor = 0) {
    const at = tapAt(this.layout);
    return at ? { at: { ...at, y: this.groundHeightAt(at.x, at.z) + at.y }, level: tapHeard(this.layout, x, z, indoor) } : null;
  }

  /** The puddles freeze and thaw with the day's temperature; they start as a night at that temperature would leave them. */
  updatePuddleIce(dt) {
    if (!this.puddleIceStarted) {
      this.puddleIceStarted = true;
      this.puddleIce.settle(this.weather.temperature);
      this.pondIce.settle(this.weather.temperature);
      this.riverIce.settle(this.weather.temperature);
    }
    this.puddleIce.update(dt, this.weather.temperature, this.weather.rain);
    this.pondIce.update(dt, this.weather.temperature, this.weather.rain);
    this.riverIce.update(dt, this.weather.temperature, this.weather.rain);
    this.ice.take();
    this.puddleIceView.sync();
    this.pondIceView.sync(this.weather.frost);
    this.riverIceView.sync(this.weather.frost);
    this.props.yard?.userData.setWet(this.wet); // the water standing in the yard's low spots (#817)
    this.props.pitEntrance?.userData.setWet(this.wet); // and in the ruts of the pit's lane entrance (#1002)
  }

  /** Gives the hill, and the water drawn, the stream's level as it is now. */
  setStreamLevel() {
    const s = this.streamLevel;
    this.heights.hill?.setRise(s.rise);
    this.fields.hill?.setRise(s.rise);
    this.props.stream?.update(this.streamLastDt ?? 0, s.level, s.rise, s.flow);
  }

  /** `guard` (the game's FeatureGuard) times the ground's tiles as a feature of their own, `updateGround`. */
  update(dt, focus, camera, guard = null) {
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
      REED_FROST.value = this.weather.frost; // and on the reeds round the ponds (waterIceView.js)
      this.terrain.snow.value = this.weather.cover;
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
