// The vehicles dealt at the top of Game.load (#1890, from game.ts): which are here, the purse and what was bought and sold, where each starts,
// its idle, roughness, revs, meters, history, tyres, brakes, fuel, quirks, the farm's one-offs (a blown bulb, a bodge, a sticky starter, a
// burner), the big fleet, the barn find, the dripping carb, the coolant, the worn gearbox and the frost. Each is a step the load calls at its old
// place, as the world's set-up comes between them. A seed deals as it did: each stream hangs on its name (core/random.ts), and
// `random` (the day's, for where they stand, their idles and their roughness) is handed in. What each
// step makes is set on the game, as the load set it, for the console, the panel, the market, the toolbox and the save to read.
// Tested on a stand-in game in tests/dealLoadParts.test.js.

import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { PAD_RANGES } from '../input/gamepad.ts';
import { pickLeak, pickThermostat, levelText } from '../engine/coolant.ts';
import type { EngineParams } from '../engine/engineParams.ts';
import { leftKeepOut, clearFixedPlaces, spawnKeepOut, randomiseQuadSpawns, spawnBlocked, type SpawnPlan, type SpawnLayout } from '../world/spawns.ts';
import type { Track } from '../world/track.ts';
import { villageShape, type VillageShapeLayout } from '../world/village.ts';
import { neighbourLandShape } from '../world/neighbourLand.ts';
import { clearMoved, type Channel } from './garageMoved.ts';
import { QuadUnit, type UnitOpts, type UnitLook } from '../vehicle/quadUnit.ts';
import type { Quad } from '../vehicle/quad.ts';
import { EXTRA_SPECS, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, QUAD_SPECS, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC, PLOVER_SPEC } from '../vehicle/quadSpecs.ts';
import { pickFleet } from '../vehicle/fleet.ts';
import { pickIdle, applyIdle, applyVariation, applyTopRpm } from '../vehicle/quadVariation.ts';
import { pickReading, pickRelatedReading, DEFAULT_BULB_CHECK_PARAMS, BULB_CHECK_PARAM_RANGES } from '../vehicle/dashState.ts';
import { pickHistory, pickFaultChance, type QuadHistory, DEFAULT_PROJECT_PARAMS, PROJECT_PARAM_RANGES } from '../vehicle/history.ts';
import { PodRack } from '../vehicle/pods.ts';
import { buildPod } from '../vehicle/dashPod.ts';
import { DEFAULT_TYRE_PARAMS, TYRE_PARAM_RANGES, dealTyres, TyreSet, type TyrePsi } from '../vehicle/tyres.ts';
import { DEFAULT_FUEL_WATER_PARAMS, FUEL_WATER_RANGES } from '../vehicle/fuelWater.ts';
import { DEFAULT_BRAKE_PARAMS, BRAKE_PARAM_RANGES, BrakeState } from '../vehicle/brakeState.ts';
import { DEFAULT_CARB_ICE_PARAMS, CARB_ICE_PARAM_RANGES } from '../vehicle/carbIcing.ts';
import { DEFAULT_FROZEN_CABLE_PARAMS, FROZEN_CABLE_PARAM_RANGES, FrozenCable } from '../vehicle/frozenCable.ts';
import { DEFAULT_DIESEL_WAX_PARAMS, DIESEL_WAX_PARAM_RANGES, dealWax } from '../vehicle/dieselWax.ts';
import { DEFAULT_BLEED_PARAMS, BLEED_PARAM_RANGES } from '../vehicle/bleeding.ts';
import { HEADLIGHT_PARAMS, HEADLIGHT_PARAM_RANGES } from '../vehicle/headlight.ts';
import { LIGHT_SWITCH_PARAMS, LIGHT_SWITCH_PARAM_RANGES } from '../vehicle/lightSwitch.ts';
import { SPOTLAMP_PARAMS, SPOTLAMP_PARAM_RANGES } from '../vehicle/spotlamps.ts';
import { SNORKEL_PARAMS, SNORKEL_PARAM_RANGES } from '../vehicle/snorkel.ts';
import { SNOW_BLADE_PARAMS, SNOW_BLADE_PARAM_RANGES } from '../vehicle/snowBlade.ts';
import { SNOW_CHAIN_PARAMS, SNOW_CHAIN_PARAM_RANGES } from '../vehicle/snowChains.ts';
import { INDICATOR_PARAMS, INDICATOR_PARAM_RANGES } from '../vehicle/indicators.ts';
import { WIPER_PARAMS, WIPER_PARAM_RANGES } from '../vehicle/wipers.ts';
import { SEAT_BELT_PARAMS, SEAT_BELT_PARAM_RANGES } from '../vehicle/seatBelts.ts';
import { DEFAULT_BIKE_PARAMS, BIKE_PARAM_RANGES } from '../vehicle/bikeLean.ts';
import { DEFAULT_RIDER_LEAN_PARAMS, RIDER_LEAN_RANGES } from '../vehicle/riderLean.ts';
import { DEFAULT_QUIRK_PARAMS, QUIRK_PARAM_RANGES, pickQuirks, featuresOf, QuirkSet, dealBlownBulb } from '../vehicle/quirks.ts';
import { isBrandNew, DEFAULT_PRISTINE_PARAMS, PRISTINE_PARAM_RANGES } from '../vehicle/pristine.ts';
import { BODGE_PARAMS, BODGE_PARAM_RANGES, dealBodges, BODGE_KINDS } from '../vehicle/bodges.ts';
import { DEFAULT_STICKY_PARAMS, STICKY_PARAM_RANGES, TrickLearner, dealSticky, canStick } from '../vehicle/stickyStarter.ts';
import { DEFAULT_SUMP_PARAMS, SUMP_PARAM_RANGES, pickBurner, Sump, startLevel } from '../vehicle/sump.ts';
import { DEFAULT_DIP_PARAMS, DIP_PARAM_RANGES } from '../vehicle/tankDip.ts';
import { BigFleet, bigKindOf, type BigEntry } from '../vehicle/bigFleet.ts';
import { type DEFAULT_BODY_AGE_PARAMS } from '../vehicle/bodyAge.ts';
import { DEFAULT_BARN_FIND_PARAMS, BARN_FIND_RANGES, pickBarnFind, RUSTY_ID, BarnFind } from '../vehicle/barnFind.ts';
import { planDamage } from '../vehicle/rustyDamage.ts';
import { weatherModel, buildTarp } from '../vehicle/rustyLook.ts';
import { CarbDrip } from '../vehicle/carbDrip.ts';
import { pickWornGearbox } from '../vehicle/manualDrivetrain.ts';
import { captureStock, tuneTarget, applyTune, clampSettings, stockSettings, type TuneSettings } from '../vehicle/tuneUp.ts';
import type { DEFAULT_VEHICLE_PARAMS } from '../vehicle/vehicleParams.ts';
import { openFarm, browserStorage, fleetFromSave, type DEFAULT_FARM_PARAMS, type FarmOpen, type SaveStorage } from './farmSave.ts';
import { isFiniteNumber, isObjectLike, prop } from '../core/saveData.ts';
import type { MotWear } from './mot.ts';
import type { TowedQuad, PulledBody } from '../items/towShapes.ts';
import { DEFAULT_MARKET_PARAMS, MARKET_PARAM_RANGES, Market, withoutSold, withBought, fleetShape } from './classifieds.ts';
import { DEFAULT_SHED_PARAMS, SHED_PARAM_RANGES, Shed } from './shed.ts';
import { GAINED_A_RADIATOR, savedFor, restoreVehicle, overnight, savedFaults, type KeptFaults, type KeptUnit } from './farmState.ts';
import { dealBoughtCondition } from './boughtCondition.ts';

type Random = () => number;

/** A spec, as the deal reads it (vehicle/quadSpecs.ts). */
interface Spec {
  id: string;
  unitId?: string;
  name: string;
  label: string;
  plateNumbers?: string[];
  idleRange?: number[];
  roughnessRange?: number[];
  fuelRange?: number[];
  topRpmRange?: number[];
  hoursRange?: number[];
  odoRange?: number[];
  wearRange?: number[];
  handStartRange?: number[];
  dashStyle?: string;
  car?: string;
  owner?: string; // a girl's own car
  project?: unknown;
  projectNonRunner?: unknown;
}

/** Where a vehicle starts (world/spawns.ts). */
interface Spawn { x: number; z: number; yaw: number; where?: string }

/** A manual's gearbox, which every manual has: the deal stops on one without, as the JavaScript did reading it. */
function gearboxOf(u: { id: string, quad: { gearbox: { gears: number } | null } }): { gears: number } {
  if (!u.quad.gearbox) throw new TypeError(`${u.id} is a manual with no gearbox`);
  return u.quad.gearbox;
}

/** A range a big vehicle's spec always has: the deal stops on one without, as the JavaScript did reading it. */
export function rangeOf(range: number[] | undefined, what: string): number[] {
  if (!range) throw new TypeError(`a big vehicle's spec has no ${what}`);
  return range;
}

/** A big vehicle's entry in `bigs` (vehicle/bigFleet.ts), as the deal and a delivery (farm/deliveryJoin.ts) make it. */
export interface DealBig extends BigEntry {
  kind: string;
  spec: Spec;
  unit: DealUnit | null;
  car?: boolean;
  bed?: unknown;
  cargo?: unknown;
  petrolSaid?: boolean;
}

export type { Spec as DealSpec, Spawn as DealSpawn };

/** A vehicle as the deal sets it up: its engine and quad, and what is dealt onto it. */
export interface DealUnit {
  id: string;
  model: string;
  name: string;
  spec: Spec;
  idleRpm?: number;
  dealtIdle?: number;
  delivering?: boolean;
  topRpm?: number;
  variation?: unknown;
  where?: string;
  leftovers?: { stock: unknown, settings: TuneSettings } | null;
  barnFind?: { restore(s: unknown): void, startBlocked: boolean, tarpOff?: boolean } | null;
  tarp?: { visible: boolean } | null;
  rustyLook?: { sync(b: unknown, o: { instant: boolean }): void } | null;
  engine: DealEngine;
  quad: DealQuad;
  mud: { coat: { look: { wear: number } }, state?: { body: number, wheels: number } | null };
  engineOut?: boolean;
  bodyAge?: KeptUnit['bodyAge'];
  smoke: { params: { warmDensity: number } }; // what someone's tinkering left in reaches (vehicle/tuneUp.ts)
  audio: { params: object }; // a swapped engine's sound, put back from the save (vehicle/engineSwap.ts)
}

interface DealEngine {
  params: EngineParams; // its idle, top revs and tuning are dealt on it (vehicle/quadVariation.ts, vehicle/tuneUp.ts)
  wear: number;
  silencerBlown?: number;
  coolantLeak?: number;
  coolant?: number;
  thermostat?: unknown;
  startBlocked?: boolean;
  battery?: number;
  fouling?: number;
}

/** A quad as the deal reads it, and as a tractor's tow chain pulls it (items/chain.ts). */
interface DealQuad extends TowedQuad {
  params: typeof DEFAULT_VEHICLE_PARAMS;
  tyrePsi: TyrePsi | null; // its kind's own tyre pressures, none on a quad (#2183)
  engine: DealEngine;
  model: Quad['model'];
  bodyRoot: { add(o: unknown): void };
  poseWheelsSettled(): ReturnType<Quad['poseWheelsSettled']>;
  fuel: { waterParams?: unknown, wax?: unknown, params: { noTap?: boolean, burnPerRev: number }, water?: number, bowlWater?: number, litres: number, tap: string, setLitres(l: number): void };
  usage: { hours: number, odoMiles: number };
  layout: { wheels: Parameters<TyreSet['useLayout']>[0] };
  position: Quad['position'];
  yaw: number; // (where the tractor's and the UTV's seats face: vehicle/tractorMount.ts, vehicle/utvMount.ts)
  speed: number;
  manual?: boolean;
  gearbox: { gears: number } | null; // (a manual's)
  drivetrain: object;
  faults: {
    leave(kind: string, level: number): void, begin(kind: string): void, levels: Record<string, number>, canHave(kind: string): boolean,
    kinds: Iterable<string>, has(kind: string): boolean, roll(r: Random): void, plasticPieces?: unknown[], fix(kind: string): unknown, // a project is cleared first
  } & Pick<KeptFaults, 'started' | 'caps' | 'kept' | 'wheelOf'>;
  tyres: TyreSet;
  physics: { tyres?: unknown, applyParams(): void, body: PulledBody };
  parkBrake?: boolean;
  brakes: BrakeState;
  tipHold?: unknown;
  tailgate?: unknown;
  snowChains?: { canFit?: boolean, capture(): unknown, restore(s: unknown): void } | null;
  iceCable?: { deal(r: Random, frost: number, covered: boolean): void };
  waxParams?: unknown;
  bleedParams?: unknown;
  quirks?: QuirkSet;
  canBodge?: boolean;
  stickyParams?: unknown;
  sump?: Sump | null;
  seatFrost?: number;
  handSetting?: number;
  motWear?: MotWear | null;
  fitPod(pod: unknown): void;
  removePod(): void;
  giveBodges(kinds: unknown, tyre: unknown): void;
  giveSticky(on: boolean): void;
  luck: Quad['luck'];
}

/** One vehicle's past, as `pickHistory` deals it (vehicle/history.ts). */
export type History = QuadHistory;

/** What the load's deal reads and sets on the game. */
export interface DealGame {
  seed: number;
  farmSeed: number;
  farm: FarmOpen; // the save's parts are read as it kept them (farm/farmSave.ts)
  farmStorage: SaveStorage | null;
  farmParams: typeof DEFAULT_FARM_PARAMS;
  bodyAgeParams: typeof DEFAULT_BODY_AGE_PARAMS;
  units: DealUnit[];
  girlUnits?: DealUnit[];
  world: UnitOpts['world'] & {
    spawn: SpawnPlan;
    layout: SpawnLayout & VillageShapeLayout & Parameters<typeof neighbourLandShape>[0] & { trackHalfWidth: number, rusty: Spawn };
    track: Pick<Track, 'distanceTo'>;
    covered?: (x: number, z: number) => boolean;
    heights?: { brook?: Channel | null , quarry?: { relaid(x: number, z: number): boolean } | null };
    wear: { fromJSON(saved: unknown, kept: number): void };
  };
  // What every vehicle is built in (vehicle/quadUnit.ts).
  scene: UnitOpts['scene'];
  physics: UnitOpts['physics'];
  RAPIER: UnitOpts['RAPIER'];
  audioHub: UnitOpts['audioHub'];
  input: { padParams: object };
  weather?: { frost: number, seatFrost: number, temperature: number };
  workshop?: { settingsFor(unit: DealUnit): TuneSettings | null } | null;
  history?: { quads: Record<string, History>, settingsFor(unit: DealUnit): TuneSettings | null };
  bigs?: BigFleet<DealBig>;
  bigSpecs?: Record<string, Spec>;
  pendingLooks?: { unit: DealUnit, damage: unknown }[];
  podRack?: PodRack;
  pods?: Record<string, unknown>;
  rustyUnit?: DealUnit | null;
  ploverUnit?: DealUnit | null;
  addCab(spawn: unknown, spec: Spec, id?: string | null, look?: UnitLook | null): DealUnit;
  // Set by the deal, and read by the rest of the game.
  marketParams?: object;
  market?: unknown;
  shedParams?: object;
  shed?: unknown;
  fleetIds?: string[];
  stockedIds?: string[];
  specsById?: Record<string, Spec>;
  tyreParams?: typeof DEFAULT_TYRE_PARAMS;
  fuelWaterParams?: object;
  brakeParams?: typeof DEFAULT_BRAKE_PARAMS;
  frozenCableParams?: typeof DEFAULT_FROZEN_CABLE_PARAMS;
  frozenCableRandom?: Random;
  dieselWaxParams?: typeof DEFAULT_DIESEL_WAX_PARAMS;
  dieselWaxRandom?: Random;
  bleedParams?: object;
  quirkParams?: typeof DEFAULT_QUIRK_PARAMS;
  stickyParams?: object;
  trick?: unknown;
  sumpParams?: typeof DEFAULT_SUMP_PARAMS;
  dipParams?: object;
  barnFindParams?: typeof DEFAULT_BARN_FIND_PARAMS;
  carbDrip?: unknown;
}

/** Whether a drivetrain is a manual's, which can have a worn gear (vehicle/manualDrivetrain.ts). */
const wears = (d: object): d is { wear(gear: number, wear: number): void } => 'wear' in d && typeof d.wear === 'function';

/** The load's deal, a step at a time, on the game it is handed. */
export class VehicleDeal {
  game: DealGame;

  constructor(game: DealGame) {
    this.game = game;
  }

  /**
   * The farm, its purse, its shed and which vehicles are here, where each starts and what each idles at, its roughness, top revs, meters and
   * past. Draws `random`, the day's, for the spawns, the idles and the roughness, as the load did. Returns what the later steps need.
   */
  fleet(random: Random): { spawns: Spawn[], home: number, bigSpawn: (spec: Spec) => Spawn, seconds: Spec[] } {
    const g = this.game;
    g.farmStorage = browserStorage();
    g.farm = openFarm({ search: location.search, storage: g.farmStorage });
    g.farmSeed = g.farm.farmSeed ?? g.seed;
    const kept = g.farm.save?.vehicles ?? {}; // vehicle id -> what it was like when the last day was saved
    // Which vehicles are here (its own random stream, so the rest of a seed's layout doesn't depend on it).
    // The tractor, UTV, Tor and Crag are in the same pool as the quads and are dealt a place the same way, but they aren't the girls' quads (`girlUnits`).
    const pool: Spec[] = [...EXTRA_SPECS, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC];
    // The purse and what you bought and sold (farm/classifieds.ts). A new farm's purse is dealt from the farm seed; a saved one is put back over it.
    const marketParams = (g.marketParams = { ...DEFAULT_MARKET_PARAMS });
    registerTuning(TUNE.items, 'Second-hand market', marketParams, MARKET_PARAM_RANGES);
    registerTuning(TUNE.items, 'Projects off the cork board', DEFAULT_PROJECT_PARAMS, PROJECT_PARAM_RANGES); // what a project comes with (farm/boughtCondition.ts, #1695)
    registerTuning(TUNE.engines, 'Brand new', DEFAULT_PRISTINE_PARAMS, PRISTINE_PARAM_RANGES); // how smooth a brand-new one runs, from the next one dealt (vehicle/pristine.ts, #2124)
    const market = new Market(marketParams, stream(g.farmSeed, 'market'), stream(g.farmSeed, 'registrations', g.farm.day));
    g.market = market;
    market.restore(g.farm.save?.market);
    const shedParams = (g.shedParams = { ...DEFAULT_SHED_PARAMS }); // the barn's compressor, parts washer and pit, bought from the catalogue (farm/shed.ts)
    registerTuning(TUNE.items, 'Shed kit', shedParams, SHED_PARAM_RANGES);
    const shed = new Shed(shedParams);
    g.shed = shed;
    shed.restore(g.farm.save?.shed);
    // What you sold yesterday has gone this morning (its saved condition goes with it: it isn't in the next save).
    const dealt = fleetFromSave(g.farm.save?.fleet, [...QUAD_SPECS, ...pool]) ?? pickFleet<Spec>(QUAD_SPECS, pool, stream(g.farmSeed, 'fleet'));
    const chosen = withoutSold(dealt, market.sold);
    market.sold = [];
    g.fleetIds = chosen.map((s: Spec) => s.id); // as dealt: what you bought is added to it each morning
    // What you bought turns up this morning, in the colour and condition it was sold in, in place of the dealt one of the model.
    const bySpecId = Object.fromEntries([...QUAD_SPECS, ...pool, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC, PLOVER_SPEC].map((s) => [s.id, s])); // the cars and the old bike are never dealt, but can be bought (#1343, #1438)
    const stocked: Spec[] = withBought(chosen, market.bought, bySpecId);
    g.stockedIds = stocked.map((s) => s.unitId ?? s.id); // each by its unit id: a second bought is `bruin-2` (#1343)
    g.specsById = bySpecId;
    const { quads: fleet, bigs: bigSpecs, firsts, seconds }: { quads: Spec[], bigs: Spec[], firsts: Record<string, Spec>, seconds: Spec[] } = fleetShape(stocked);
    g.bigSpecs = firsts; // the first tractor, UTV, Tor and Crag as they are this game (some bought, in their own colour); `seconds` are built after the cars
    // Nothing starts on a trailer, the tank, the doorway, a bale, the track or a bale you left; one on a car's pad or the trailer's spot is moved (#1385).
    const left = this.leftOut();
    const keepOut = spawnKeepOut(g.world.layout, left);
    const { placed: spawns, home }: { placed: Spawn[], home: number } = randomiseQuadSpawns(g.world.spawn, stocked.length, random, {
      homeCount: fleet.length,
      left,
      big: stocked.map((_, i) => i >= fleet.length),
      blocked: (x: number, z: number) => spawnBlocked(keepOut, x, z, { track: g.world.track, trackHalfWidth: g.world.layout.trackHalfWidth }),
    });
    const bigSpawn = (spec: Spec): Spawn => spawns[fleet.length + bigSpecs.indexOf(spec)];

    const plateRandom = stream(g.farmSeed, 'plates');
    g.units = fleet.map((spec, i): DealUnit => new QuadUnit({
      spec: spec.plateNumbers ? { ...spec, plateNumber: spec.plateNumbers[Math.floor(plateRandom() * spec.plateNumbers.length)] } : spec,
      spawn: spawns[i], id: spec.unitId, // a second of a model is its own unit (#1343)
      scene: g.scene,
      physics: g.physics,
      RAPIER: g.RAPIER,
      world: g.world,
      audioHub: g.audioHub,
      seed: g.seed,
    }));
    // Each quad idles differently every game, within its spec's idleRange (same seed, same idles); on a farm that remembers, as it did
    // on the first day (still drawn, so the rest of today's stream is the same).
    for (const unit of g.units) {
      const range = unit.spec.idleRange ?? [unit.engine.params.idleRpmWarm, unit.engine.params.idleRpmWarm];
      const idle = pickIdle(range, random);
      const keptIdle = prop(prop(kept, unit.id), 'idle');
      unit.idleRpm = unit.dealtIdle = applyIdle(unit.engine.params, unit.quad.params, isFiniteNumber(keptIdle) ? keptIdle : idle);
    }
    // Then roughness and starting fuel, after the idles so a seed keeps its idles.
    for (const unit of g.units) {
      unit.variation = applyVariation(unit.spec, unit.engine.params, unit.quad.fuel, random);
    }
    // Each quad's top revs, on their own stream so a seed keeps everything above.
    const topRpmRandom = stream(g.farmSeed, 'topRpm');
    for (const unit of g.units) unit.topRpm = applyTopRpm(unit.spec, unit.engine.params, topRpmRandom);
    g.units.forEach((u, i) => (u.where = spawns[i].where));
    // What the hour meters and odometers show, the dash clock, and where the two accessory pods start. Each has its own seeded
    // stream, so a seed keeps its layout and these repeat too.
    const usageRandom = stream(g.seed, 'usage');
    for (const unit of g.units) {
      unit.quad.usage.hours = pickReading(unit.spec.hoursRange ?? [0, 0], usageRandom);
      unit.quad.usage.odoMiles = pickReading(unit.spec.odoRange ?? [0, 0], usageRandom);
    }
    // Where each quad has been: some wear already on it, perhaps a fault starting, perhaps the last person's tinkering left in.
    g.history = { quads: {}, settingsFor: (unit) => g.workshop?.settingsFor(unit) ?? unit.leftovers?.settings ?? null };
    const historyRandom = stream(g.seed, 'history');
    const faultChance = pickFaultChance(historyRandom);
    for (const unit of g.units) this.applyHistory(unit, historyRandom, faultChance, prop(kept, unit.id));
    return { spawns, home, bigSpawn, seconds };
  }

  /** Gives a quad its past: wear, any starting faults and any tinkering left in (the toolbox opens on it as it is, with stock the factory's). */
  applyHistory(unit: DealUnit, random: Random, faultChance: number, kept: unknown = null): void {
    const g = this.game;
    const [lo, hi] = unit.spec.hoursRange ?? [0, 0];
    const h: History = pickHistory(unit.spec, random, { faultChance, hoursT: hi > lo ? (unit.quad.usage.hours - lo) / (hi - lo) : 0.5 });
    const history = g.history;
    if (!history) throw new Error('applyHistory comes after the history is set up (fleet)');
    // A Tor's or Crag's bulbs, rubbers and horn start a little worn, dealt from the farm's seed on a stream of their own (the MOT, farm/mot.ts).
    unit.quad.motWear?.deal(stream(g.farmSeed, 'motWear', unit.id));
    if (kept) {
      // The farm remembers this one: its wear, faults and tuning are put back by restoreVehicles, and nobody else has tinkered with it.
      // It was still drawn above so the stream stays in step; who had it out yesterday is still dealt.
      Object.assign(h, { faults: [], tinker: null });
      history.quads[unit.id] = h;
      return;
    }
    unit.engine.wear = h.wear;
    if (unit.engine.params.strokes === 2) unit.engine.silencerBlown = Math.min(0.6, h.wear * 0.8); // an old two-stroke's packing has started to go
    for (const f of h.faults) unit.quad.faults.leave(f.kind, f.level);
    if (h.tinker) {
      const stock = captureStock(tuneTarget(unit));
      const settings = applyTune(tuneTarget(unit), stock, clampSettings({ ...stockSettings(stock), ...h.tinker }, stock));
      unit.leftovers = { stock, settings };
    }
    history.quads[unit.id] = h;
  }

  /** Where the two accessory pods start, the tyres, the brakes, water in the fuel, the frozen cables' and the diesels' tuning. */
  parts(): void {
    const g = this.game;
    const podRack = new PodRack(g.units.map((u) => u.id));
    g.podRack = podRack;
    podRack.place(stream(g.farmSeed, 'pods'));
    const pods: Record<string, unknown> = { analogue: buildPod('analogue'), digital: buildPod('digital') };
    g.pods = pods;
    for (const unit of g.units) {
      const kind = podRack.podOn(unit.id);
      if (kind) unit.quad.fitPod(pods[kind]);
    }
    // Tyres: pressures a bit off, mismatched brands, a worn rear (the toolbox's psi tunables are given to them once it exists, below).
    const tyreParams = (g.tyreParams = { ...DEFAULT_TYRE_PARAMS });
    registerTuning(TUNE.driving, 'Tyres', tyreParams, TYRE_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Gamepad', g.input.padParams, PAD_RANGES);
    const tyreRandom = stream(g.seed, 'tyres');
    for (const unit of g.units) {
      const tyres = new TyreSet(dealTyres(tyreRandom, 4, tyreParams), tyreParams);
      tyres.useLayout(unit.quad.layout.wheels);
      tyres.useStock(unit.quad.tyrePsi); // dealt on the quads' scale, put on its kind's own (#2183)
      unit.quad.tyres = tyres;
    }
    // Every quad starts parked properly, with its brake on; after that it's down to whoever gets off one (vehicle/handbrake.ts).
    for (const unit of g.units) unit.quad.parkBrake = true;
    // Wet brakes after the ford, and the odd quad that has stood so long its brake binds until a few metres free it (vehicle/brakeState.ts).
    // Water in the fuel: cans left out in the rain collect it, and the sediment bowl on each tap catches it (vehicle/fuelWater.ts).
    const fuelWaterParams = (g.fuelWaterParams = { ...DEFAULT_FUEL_WATER_PARAMS });
    registerTuning(TUNE.engines, 'Water in the fuel', fuelWaterParams, FUEL_WATER_RANGES);
    for (const unit of g.units) unit.quad.fuel.waterParams = fuelWaterParams;
    const brakeParams = (g.brakeParams = { ...DEFAULT_BRAKE_PARAMS });
    registerTuning(TUNE.driving, 'Brakes', brakeParams, BRAKE_PARAM_RANGES);
    const brakeRandom = stream(g.seed, 'brakes');
    for (const unit of g.units) {
      const brakes = new BrakeState(brakeParams, brakeRandom);
      unit.quad.brakes = brakes;
      brakes.setBinding(brakeRandom() < brakeParams.bindChance);
    }
    // A throttle cable frozen on a frosty morning (vehicle/frozenCable.ts); dealt once the day's weather is known (frost).
    registerTuning(TUNE.engines, 'Carb icing', DEFAULT_CARB_ICE_PARAMS, CARB_ICE_PARAM_RANGES); // the quads share this object (vehicle/carbIcing.ts)
    const frozenCableParams = (g.frozenCableParams = { ...DEFAULT_FROZEN_CABLE_PARAMS });
    registerTuning(TUNE.driving, 'Frozen throttle cable', frozenCableParams, FROZEN_CABLE_PARAM_RANGES);
    // Diesel waxing in a hard frost (vehicle/dieselWax.ts): one set of tuning for every diesel; dealt with the weather (frost).
    const dieselWaxParams = (g.dieselWaxParams = { ...DEFAULT_DIESEL_WAX_PARAMS });
    registerTuning(TUNE.driving, 'Diesel waxing', dieselWaxParams, DIESEL_WAX_PARAM_RANGES);
    g.dieselWaxRandom = stream(g.seed, 'dieselWax');
    for (const unit of g.units) unit.quad.waxParams = dieselWaxParams;
    const bleedParams = (g.bleedParams = { ...DEFAULT_BLEED_PARAMS });
    registerTuning(TUNE.driving, 'Bleeding a diesel', bleedParams, BLEED_PARAM_RANGES);
    for (const unit of g.units) unit.quad.bleedParams = bleedParams;
    const frozenCableRandom = stream(g.seed, 'frozenCable');
    g.frozenCableRandom = frozenCableRandom;
    for (const unit of g.units) unit.quad.iceCable = new FrozenCable(frozenCableParams, frozenCableRandom);
  }

  /** The lights' and the bikes' tuning, then each quad's quirks and the farm's one-offs: a blown bulb, a bodge and a sticky starter. */
  quirks(): void {
    const g = this.game;
    registerTuning(TUNE.driving, 'Headlights', HEADLIGHT_PARAMS, HEADLIGHT_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Yak lights', LIGHT_SWITCH_PARAMS, LIGHT_SWITCH_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Spotlamps', SPOTLAMP_PARAMS, SPOTLAMP_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Snorkel', SNORKEL_PARAMS, SNORKEL_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Snow blade', SNOW_BLADE_PARAMS, SNOW_BLADE_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Snow chains', SNOW_CHAIN_PARAMS, SNOW_CHAIN_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Indicators', INDICATOR_PARAMS, INDICATOR_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Wipers', WIPER_PARAMS, WIPER_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Seat belts', SEAT_BELT_PARAMS, SEAT_BELT_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Two-wheeler lean', DEFAULT_BIKE_PARAMS, BIKE_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Three-wheeler rider lean', DEFAULT_RIDER_LEAN_PARAMS, RIDER_LEAN_RANGES);
    const podRack = g.podRack;
    if (!podRack) throw new Error('the quirks come after the parts');
    // One to three quirks each, from the parts the quad has (a gauge quirk needs a dash or pod that shows it, so this comes after the pods).
    const quirkParams = (g.quirkParams = { ...DEFAULT_QUIRK_PARAMS });
    registerTuning(TUNE.engines, 'Quirks', quirkParams, QUIRK_PARAM_RANGES);
    const quirkRandom = stream(g.farmSeed, 'quirks');
    for (const unit of g.units) {
      const kinds = pickQuirks(featuresOf(unit.spec, !!podRack.podOn(unit.id)), quirkRandom, quirkParams);
      unit.quad.quirks = new QuirkSet(kinds, quirkParams, unit.quad.luck('quirks')); // a needle sticking, a horn cutting out: the day's
    }
    // And one blown bulb on the farm: one warning lamp on one vehicle's dash that never lights (quirks.js dealBlownBulb), from its own stream
    // so the other deals stay as they were. Not on a vehicle with a pod fitted, whose own lamps would show the warning the dash hides.
    const blownCandidates = g.units.filter((u) => !podRack.podOn(u.id) && !isBrandNew(u)).map((u) => ({ id: u.id, dashStyle: u.spec.dashStyle }));
    const blown = dealBlownBulb(blownCandidates, stream(g.farmSeed, 'blownBulb'));
    const blownQuirks = blown ? g.units.find((u) => u.id === blown.id)?.quad.quirks : null;
    if (blown && blownQuirks) blownQuirks.blownLamp = blown.lamp;
    registerTuning(TUNE.engines, 'Bulb check', DEFAULT_BULB_CHECK_PARAMS, BULB_CHECK_PARAM_RANGES);
    // And one quad a previous owner bodged (vehicle/bodges.ts): a loud can, a light bar wired past the key and an odd tyre, from its own
    // stream so the other deals stay as they were. Dealt each load, like the blown bulb, so the save keeps nothing of it.
    registerTuning(TUNE.engines, 'A previous owner\'s bodges', BODGE_PARAMS, BODGE_PARAM_RANGES);
    const bodged = dealBodges(g.units.filter((u) => u.quad.canBodge && !isBrandNew(u)).map((u) => u.id), stream(g.farmSeed, 'bodges'));
    if (bodged) g.units.find((u) => u.id === bodged.id)?.quad.giveBodges(BODGE_KINDS, bodged.tyre);
    // Some games one electric-start petrol vehicle has worn starter brushes (vehicle/stickyStarter.ts); Jess learns to tap it free.
    const stickyParams = (g.stickyParams = { ...DEFAULT_STICKY_PARAMS });
    registerTuning(TUNE.driving, 'Sticky starter', stickyParams, STICKY_PARAM_RANGES);
    g.trick = new TrickLearner(['jess'], stickyParams); // Amy never learns it
    const stickyId = dealSticky(g.units.filter((u) => canStick(u.engine.params) && !isBrandNew(u)).map((u) => u.id), stream(g.farmSeed, 'stickyStarter'), stickyParams);
    for (const unit of g.units) {
      unit.quad.stickyParams = stickyParams;
      unit.quad.giveSticky(unit.id === stickyId);
    }
    // Engine oil: each four-stroke's sump starts at its own level, and one of them burns oil this game (sumps, vehicle/sump.ts).
    g.sumpParams = { ...DEFAULT_SUMP_PARAMS };
    registerTuning(TUNE.engines, 'Engine oil', g.sumpParams, SUMP_PARAM_RANGES);
    g.dipParams = { ...DEFAULT_DIP_PARAMS };
    registerTuning(TUNE.engines, 'Tank dip', g.dipParams, DIP_PARAM_RANGES);
  }

  /** What you left yesterday that no vehicle may be dealt on, once a bale on your car's pad (#1385) and anything where the garage and the lane's houses stand (#1520) or the brook runs now (#1534) are put beside it, in the save itself. */
  leftOut(): ReturnType<typeof leftKeepOut> {
    const { farm, world } = this.game;
    const herHedges = (neighbourLandShape(world.layout)?.stretches ?? []).filter((s) => s.own).map((s) => ({ minX: s.x - s.hx, maxX: s.x + s.hx, minZ: s.z - s.hz, maxZ: s.z + s.hz }));
    const save = clearMoved(farm.save, villageShape(world.layout), (x, z) => world.heightAt(x, z), herHedges, world.heights?.brook, world.heights?.quarry?.relaid);
    return leftKeepOut(clearFixedPlaces(save, world.layout), world.layout);
  }

  /** Each four-stroke's sump level, and the one that burns oil this game. */
  sumps(): void {
    const g = this.game;
    const sumpRandom = stream(g.farmSeed, 'sumps');
    const sumpUnits = g.units.filter((u) => u.quad.sump);
    const burnerId = pickBurner(sumpUnits.map((u) => u.id), sumpRandom);
    for (const u of sumpUnits) u.quad.sump = new Sump({ level: startLevel(u.id === burnerId, sumpRandom, g.sumpParams), burner: u.id === burnerId, params: g.sumpParams });
  }

  /**
   * The big vehicles are a list, not a slot each (vehicle/bigFleet.ts, #1341): an entry { kind, spec, unit, mount, ride, ... } for each tractor,
   * UTV, Tor, Crag and car, with what belongs to that one vehicle, so a second of a kind is another entry with its own. This adds the farm's
   * tractor, UTV, Tor and Crag; the cars come after (the arrival). Each is null when it isn't on the farm, and everything that uses it checks.
   */
  bigVehicles(bigSpawn: (spec: Spec) => Spawn): void {
    const g = this.game;
    const specs = g.bigSpecs ?? {};
    // The tractor is a unit like the quads (you ride it, fuel it, hear it), but `girlUnits` is what the girls know about: they leave it alone.
    g.girlUnits = g.units;
    const bigs = new BigFleet<DealBig>();
    g.bigs = bigs;
    if (specs.hartley) bigs.push({ kind: bigKindOf(HARTLEY_SPEC), spec: HARTLEY_SPEC, unit: this.addTractor(bigSpawn(specs.hartley)), mount: null, chain: null });
    // The diesel UTV (vehicle/quadSpecs.ts YAK_SPEC): another unit that isn't one of the girls' quads, which they ride in but don't drive.
    if (specs.yak) bigs.push({ kind: bigKindOf(YAK_SPEC), spec: YAK_SPEC, unit: this.addUtv(bigSpawn(specs.yak)), mount: null, ride: null, bed: null, cargo: null });
    // The Tor and the Crag, the old pick-up and the station wagon (TOR_SPEC, CRAG_SPEC), either, both or neither: units like the UTV with a
    // petrol or diesel quad's quirks, that the girls ride in and take for a go.
    const cabs: [string, Spec][] = [['tor', TOR_SPEC], ['crag', CRAG_SPEC]];
    for (const [kind, spec] of cabs) {
      const mine = specs[spec.id];
      bigs.push({ kind, spec, unit: mine ? g.addCab(bigSpawn(mine), mine) : null, mount: null, ride: null });
    }
  }

  /**
   * A second big vehicle of a model, and a bought car (#1343, farm/secondBigs.ts): each spec in `seconds` (`fleetShape` in farm/classifieds.ts)
   * built as its own unit and `bigs` entry after the farm's own, on the spawn `spawnOf` gives it.
   */
  secondBigs(seconds: Spec[], spawnOf: (spec: Spec) => Spawn): void {
    const g = this.game;
    for (const spec of seconds) {
      const kind = bigKindOf(spec); // every second is a big one (fleetShape)
      const spawn = spawnOf(spec);
      const id = spec.unitId ?? spec.id;
      const unit = kind === 'tractor' ? this.addTractor(spawn, spec, id) : kind === 'utv' ? this.addUtv(spawn, spec, id) : g.addCab(spawn, spec, id);
      g.bigs?.push({ kind, spec, unit, car: spec.car ? true : undefined, mount: null, ride: null, chain: null, bed: null, cargo: null });
    }
  }

  /** A tractor's or UTV's idle, roughness, top revs and hours, each on the streams the load gave it. */
  private bigUnit(spawn: Spawn, spec: Spec, id: string | null, look: UnitLook | null) {
    const g = this.game;
    const own = id ?? spec.id; // a second has its own streams (#1343)
    const random = stream(g.farmSeed, 'vehicle', own);
    const unit: DealUnit = new QuadUnit({ spec, id, spawn, scene: g.scene, physics: g.physics, RAPIER: g.RAPIER, world: g.world, audioHub: g.audioHub, seed: g.seed, look });
    unit.idleRpm = applyIdle(unit.engine.params, unit.quad.params, pickIdle(rangeOf(spec.idleRange, 'idle range'), random));
    unit.variation = applyVariation(spec, unit.engine.params, unit.quad.fuel, random);
    unit.topRpm = applyTopRpm(spec, unit.engine.params, stream(g.farmSeed, 'vehicleTopRpm', own));
    unit.quad.usage.hours = pickReading(rangeOf(spec.hoursRange, 'hours range'), random);
    // Its odometer isn't on the dash, but it counts from a start that goes with its hours (more hours, more miles).
    const [hoursLo, hoursHi] = spec.hoursRange ?? [0, 1];
    unit.quad.usage.odoMiles = pickRelatedReading(rangeOf(spec.odoRange, 'odometer range'), (unit.quad.usage.hours - hoursLo) / (hoursHi - hoursLo), random);
    return { unit, random };
  }

  /** Builds the tractor, with its own seeded idle, roughness, fuel and hours, and adds it to `units` (not `girlUnits`). */
  addTractor(spawn: Spawn, spec = this.game.bigSpecs?.hartley, id: string | null = null, look: UnitLook | null = null): DealUnit {
    const g = this.game;
    if (!spec) throw new Error('no tractor this game');
    const { unit, random } = this.bigUnit(spawn, spec, id, look); // the spec as it is this game: bought, it has its own colour and hours
    unit.quad.handSetting = pickReading(rangeOf(spec.handStartRange, 'hand throttle range'), random); // the last driver left the hand throttle wherever
    g.units = [...g.units, unit];
    unit.where = spawn.where;
    return unit;
  }

  /** Builds the UTV, with its own seeded idle, roughness, fuel and hours, and adds it to `units` (not `girlUnits`). */
  addUtv(spawn: Spawn, spec = this.game.bigSpecs?.yak, id: string | null = null, look: UnitLook | null = null): DealUnit {
    const g = this.game;
    if (!spec) throw new Error('no UTV this game');
    const { unit } = this.bigUnit(spawn, spec, id, look);
    unit.quad.parkBrake = true;
    g.units = [...g.units, unit];
    unit.where = spawn.where;
    return unit;
  }

  /** Perhaps an old quad under a tarp at the back of the barn (vehicle/barnFind.ts): a unit like the tractor, not one of the girls' quads. */
  barnFind(): void {
    const g = this.game;
    g.barnFindParams = { ...DEFAULT_BARN_FIND_PARAMS };
    registerTuning(TUNE.engines, 'Barn find', g.barnFindParams, BARN_FIND_RANGES);
    g.pendingLooks = []; // the barn finds' rust, cracks and webs, put on once the game is ready (dressFinds)
    g.rustyUnit = this.addRusty();
  }

  /** The barn find, if this game has one: a brown copy of a regular quad, under a tarp, with its jobs picked from the seed. Returns its unit or null. */
  addRusty(): DealUnit | null {
    const g = this.game;
    const P = g.barnFindParams;
    if (!P) throw new Error('the rusty quad comes after the barn find\'s tuning');
    const plan = pickBarnFind(stream(g.farmSeed, 'barnFind'), QUAD_SPECS, P);
    if (!plan) return null;
    const random = stream(g.farmSeed, 'barnFindCondition');
    const damage = planDamage(stream(g.farmSeed, 'barnFindDamage'), plan.donor.id); // which rack bars are gone, how many patches, cracks and webs (vehicle/rustyDamage.ts)
    const spec = {
      ...plan.donor,
      decay: damage,
      id: RUSTY_ID,
      label: 'rusty quad',
      name: 'Rusty quad',
      bodyColor: 0x6b4426, // brown, with the rust coming through
      hoursRange: P.hours,
      odoRange: P.odoMiles,
      wearRange: P.wear,
      owner: undefined,
      plateNumber: undefined,
    };
    const unit: DealUnit = new QuadUnit({ spec, spawn: g.world.layout.rusty, scene: g.scene, physics: g.physics, RAPIER: g.RAPIER, world: g.world, audioHub: g.audioHub, seed: g.seed });
    const ranges: Spec = spec; // its donor's idle, roughness, fuel and top revs
    unit.idleRpm = applyIdle(unit.engine.params, unit.quad.params, pickIdle(ranges.idleRange ?? [unit.engine.params.idleRpmWarm, unit.engine.params.idleRpmWarm], random));
    unit.variation = applyVariation(ranges, unit.engine.params, unit.quad.fuel, random);
    unit.topRpm = applyTopRpm(ranges, unit.engine.params, random);
    unit.quad.usage.hours = pickReading(P.hours, random);
    unit.quad.usage.odoMiles = pickReading(P.odoMiles, random);
    unit.engine.wear = P.wear[0] + (P.wear[1] - P.wear[0]) * random();
    const tyres = new TyreSet(dealTyres(random, 4, g.tyreParams), g.tyreParams);
    tyres.useLayout(unit.quad.layout.wheels);
    tyres.useStock(unit.quad.tyrePsi);
    unit.quad.tyres = tyres;
    unit.quad.parkBrake = true;
    unit.quad.seatFrost = 0;
    unit.where = 'at the back of the barn';
    // What's wrong with it. The engine can't catch until every job is done (startBlocked); the rest shows as it would on any quad.
    unit.barnFind = new BarnFind(plan, P);
    unit.engine.startBlocked = true;
    unit.quad.fuel.waterParams = g.fuelWaterParams;
    if (random() < P.waterChance) unit.quad.fuel.water = unit.quad.fuel.bowlWater = P.tankWater; // years of damp air have left water in the old tank
    unit.engine.battery = P.startBattery;
    if (plan.jobs.includes('tyre')) {
      unit.quad.faults.begin('puncture');
      unit.quad.faults.levels.puncture = 0.9;
      tyres.level(1);
    }
    if (plan.jobs.includes('fuel')) unit.engine.fouling = 0.35; // the varnish: it would only foul the plug
    if (plan.jobs.includes('carb')) {
      unit.quad.faults.begin('carb');
      unit.quad.faults.levels.carb = 0.9;
    }
    // Dust and rust, and the tarp over the lot.
    weatherModel(unit.quad.model, { rust: 0.5, dust: 0.25 }); // the metal well on its way to rust
    unit.mud.coat.look.wear = P.bodyWear; // and the wear layer turned right up: rust in every fold, the edges rubbed bare
    unit.tarp = buildTarp(unit.quad.poseWheelsSettled()); // draped over this donor's own shape, its wheels where they stand (#1618)
    unit.quad.bodyRoot.add(unit.tarp);
    unit.rustyLook = null; // rust patches, cracks, webs, cracked tyres and (on the yellow) a mouse nest: put on after the load (dressFinds), under the tarp
    g.pendingLooks?.push({ unit, damage });
    g.units = [...g.units, unit];
    return unit;
  }

  /**
   * What the farm's vehicles bring with them after the cars: a pod can go on the tractor and the barn finds, a sticky float, the coolant, the
   * worn gearbox, a bought one's condition, then what the farm remembers over it all and the lane's ruts.
   */
  wear(): void {
    const g = this.game;
    const podRack = g.podRack;
    if (!podRack) throw new Error('the wear comes after the parts');
    for (const b of g.bigs?.all('tractor') ?? []) podRack.allow(b.unit.id); // the tractor is added after the pods are dealt
    if (g.rustyUnit) podRack.allow(g.rustyUnit.id); // placed after the pods were dealt, but you can fit one at the bench
    if (g.ploverUnit) podRack.allow(g.ploverUnit.id);
    // A sticky float on some of the quads (vehicle/carbDrip.ts): a parked one with the tap on drips petrol and floods. Own random stream.
    g.carbDrip = new CarbDrip(g.units.filter((u) => !u.quad.fuel.params.noTap && !u.quad.engine.params.compressionIgnition && !isBrandNew(u)).map((u) => u.id), stream(g.farmSeed, 'carbDrip'));
    // The water-cooled ones' coolant leaks, and some have a thermostat stuck shut (engine/coolant.ts): how fast and how full it starts are picked from the seed, on their own stream.
    const coolantRandom = stream(g.farmSeed, 'coolant');
    const gainedRandom = stream(g.farmSeed, 'coolantGained'); // the ones that gained a radiator later (the Bruin, #861) draw on their own, so the rest keep what a seed gave them
    for (const u of g.units) {
      if (!u.engine.params.waterCooled) continue;
      const r = GAINED_A_RADIATOR.includes(u.model) ? gainedRandom : coolantRandom;
      const pick = pickLeak(r, u.engine.params);
      u.engine.coolantLeak = pick.leak;
      u.engine.coolant = pick.level;
      u.engine.thermostat = pickThermostat(r, u.engine.params);
      console.info(pick.leak > 0 ? `${u.name}: leaking coolant, ${levelText(pick.level)} (${pick.level.toFixed(2)}) at ${pick.leak.toFixed(2)} times the usual rate` : `${u.name}: coolant fine this game`);
    }
    this.wearGearbox();
    for (const u of g.units) dealBoughtCondition(u, g); // bought brand new (#1694) or as a project (#1695): then what the farm remembers goes on top
    this.restoreVehicles();
    g.world.wear.fromJSON(g.farm.save?.lane, g.farmParams.laneKept); // the green lane's ruts, half dried out overnight
  }

  /** One manual gearbox on the farm with a worn gear (vehicle/manualDrivetrain.ts), from its own stream. */
  wearGearbox(): void {
    const g = this.game;
    const manual = g.units.filter((u) => u.quad.manual && !isBrandNew(u)); // a brand-new one has no worn gear (#1694)
    const pick = pickWornGearbox(manual.map((u) => ({ id: u.id, gears: gearboxOf(u).gears })), stream(g.farmSeed, 'wornGearbox'));
    const drivetrain = pick && g.units.find((u) => u.id === pick.id)?.quad.drivetrain;
    if (pick && drivetrain && wears(drivetrain)) drivetrain.wear(pick.gear, pick.wear);
  }

  /**
   * The farm remembers (farm/farmState.ts): each vehicle's condition from the last day, after the night, over what was dealt this
   * morning; its tuning; the barn find's progress; and where the pods are. Nothing on a new farm or a seeded game.
   */
  restoreVehicles(): void {
    const g = this.game;
    const save = g.farm.save;
    if (!save) return;
    for (const unit of g.units) {
      const s = savedFor(save, unit);
      if (!s) continue;
      restoreVehicle(unit, overnight(s, g.farmParams, g.bodyAgeParams));
      if (s.settings) {
        const stock = captureStock(tuneTarget(unit));
        const settings = applyTune(tuneTarget(unit), stock, clampSettings({ ...stockSettings(stock), ...s.settings }, stock));
        unit.leftovers = { stock, settings };
        unit.idleRpm = settings.idle;
      }
      if (unit.barnFind && s.barnFind) {
        unit.barnFind.restore(s.barnFind);
        unit.engine.startBlocked = unit.barnFind.startBlocked;
        if (unit.barnFind.tarpOff && unit.tarp) unit.tarp.visible = false; // (its look is not on yet: dressFinds lays the tarp folded on the floor, visible again)
        unit.rustyLook?.sync(unit.barnFind, { instant: true });
      }
      const h = g.history?.quads[unit.id];
      if (h) Object.assign(h, { wear: unit.engine.wear, faults: savedFaults(s, unit.quad.faults) });
    }
    const podRack = g.podRack;
    if (!podRack) return;
    const isPod = (kind: string): kind is keyof typeof podRack.at => kind in podRack.at;
    const pods = save.pods ?? {};
    for (const [kind, at] of Object.entries(isObjectLike(pods) ? pods : {})) { // a string's letters, the one other thing it could list, are no pod's kind
      if (!isPod(kind) || podRack.at[kind] === at) continue;
      const from = g.units.find((u) => u.id === podRack.at[kind]);
      if (from && podRack.takeOff(from.id)) from.quad.removePod();
      const to = g.units.find((u) => u.id === at);
      if (to?.quad.model.userData.podMount && podRack.fit(kind, to.id)) to.quad.fitPod(g.pods?.[kind]);
    }
  }

  /** The seats' frost, the diesels' wax and the frozen cables, dealt once the day's weather is known, on the streams `parts` made. */
  frost(): void {
    const g = this.game;
    const { weather, world, frozenCableRandom, dieselWaxRandom } = g;
    if (!weather || !frozenCableRandom || !dieselWaxRandom) throw new Error('the frost comes after the parts and the weather'); // (parts makes both streams)
    for (const unit of g.units) unit.quad.seatFrost = weather.seatFrost;
    for (const unit of g.units) {
      const q = unit.quad;
      if (q.engine.params.compressionIgnition) q.fuel.wax = dealWax(dieselWaxRandom, weather.temperature, !!world.covered?.(q.position.x, q.position.z), g.dieselWaxParams);
    }
    for (const unit of g.units) unit.quad.iceCable?.deal(frozenCableRandom, weather.frost, !!world.covered?.(unit.quad.position.x, unit.quad.position.z));
  }
}
