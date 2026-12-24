// A vehicle the vehicle mover brings in the day (#1347): built from its bought record when she sets off, carried on her trailer, and handed to the farm when it
// is down on the yard, with everything the load gives one of its kind. visitors/deliveryHost.ts calls these; they use the load's own builders (`addTractor`,
// `addUtv` of farm/vehicleDeal.ts, the game's `addCab`) as its `secondBigs` does, so a delivered vehicle is the same machine as one bought the day before. Smoke delivers a quad and a tractor
// through them (tools/smokeActions.mjs deliverEach).

import { QuadUnit, type UnitLook } from '../vehicle/quadUnit.ts';
import { applyIdle, applyTopRpm, applyVariation, pickIdle } from '../vehicle/quadVariation.ts';
import { pickReading } from '../vehicle/dashState.ts';
import { TyreSet, dealTyres } from '../vehicle/tyres.ts';
import { BrakeState } from '../vehicle/brakeState.ts';
import { FrozenCable } from '../vehicle/frozenCable.ts';
import { QuirkSet, featuresOf, pickQuirks } from '../vehicle/quirks.ts';
import { Sump, startLevel } from '../vehicle/sump.ts';
import { pickFaultChance } from '../vehicle/history.ts';
import { kindOf, type BigFleet } from '../vehicle/bigFleet.ts';
import { TractorMount } from '../vehicle/tractorMount.ts';
import { UtvBed, type DEFAULT_UTV_BED_PARAMS } from '../vehicle/utvBed.ts';
import { UtvMount } from '../vehicle/utvMount.ts';
import { CARS, CAR_STAND } from '../vehicle/carModel.ts';
import { CAB_STAND, CRAG_REAR_STAND, CRAG_REAR_SEATS } from '../vehicle/cabModel.ts';
import { Tailgate } from '../vehicle/tailgate.ts';
import { TRACTOR_GROUND_OFFSET } from '../vehicle/tractorModel.ts';
import { snowChainTarget } from '../vehicle/snowChainsModel.ts';
import { UtvRide, DEFAULT_UTV_RIDE_PARAMS } from '../npc/utvRide.ts';
import { Chain, type ChainParams } from '../items/chain.ts';
import type { TowedQuad } from '../items/towShapes.ts';
import type { Object3D } from 'three';
import { stream } from '../core/random.ts';
import { hasAll } from '../core/lateGame.ts';
import { usedSpec, type Bought } from './classifieds.ts';
import { boughtLookKey } from '../vehicle/looksAhead.ts';
import { dealBoughtCondition } from './boughtCondition.ts';
import { VehicleDeal, type DealGame, type DealUnit, type DealSpec, type DealSpawn, type DealBig } from './vehicleDeal.ts';
import type { TuneSettings } from '../vehicle/tuneUp.ts';

/** A big vehicle's entry in `bigs` (vehicle/bigFleet.ts), as the delivery fits it out. */
export interface Big {
  kind: string;
  spec: DealSpec;
  unit: DealUnit;
  car?: boolean;
  mount: unknown;
  ride: unknown;
  chain: Chain | null;
  bed: unknown;
  cargo: unknown;
  petrolSaid?: boolean;
}

/** What the delivery reads and sets on the game, beyond what the load's deal does. */
export interface DeliveryGame extends DealGame {
  specsById: Record<string, DealSpec>;
  looksAhead?: { take(key: string): UnitLook | null } | null; // (vehicle/looksAhead.ts's buildLookAhead makes each)
  workshop: { params: TyreSet['tune'], settingsFor(unit: DealUnit): TuneSettings | null };
  weather: { frost: number, seatFrost: number, temperature: number };
  history: NonNullable<DealGame['history']>;
  quirkParams: NonNullable<DealGame['quirkParams']>;
  tyreParams: NonNullable<DealGame['tyreParams']>;
  brakeParams: NonNullable<DealGame['brakeParams']>;
  sumpParams: NonNullable<DealGame['sumpParams']>;
  bigs: BigFleet<DealBig>;
  podRack: NonNullable<DealGame['podRack']>;
  world: DealGame['world'] & { heightAt(x: number, z: number): number };
  spareChain?: Chain | null;
  scene: Object3D;
  chainParams: ChainParams;
  utvBedParams: typeof DEFAULT_UTV_BED_PARAMS;
  utvRideParams: typeof DEFAULT_UTV_RIDE_PARAMS;
  snowChainsHost: { addWheels(unit: DealUnit, target: unknown): void };
  addUtvCargo(b: Big): void;
  addCabCargo(b: Big): void;
  addUnitPrompt(unit: DealUnit): void;
  girlUnits: DealUnit[];
  stockedIds: string[];
  achievements: { fleet?: string[] };
  market: { delivered(record: Bought, day: number): void };
  saveFarm?: () => unknown;
  refreshMarketViews(): unknown;
}

/** The running game, as the delivery's own join reads it: it has all of it, so a stand-in without (a test's) gives its own build and join. */
export const isDeliveryGame = (g: object): g is DeliveryGame =>
  hasAll(g, ['seed', 'farmSeed', 'farm', 'farmStorage', 'farmParams', 'bodyAgeParams', 'units', 'world', 'scene', 'physics', 'RAPIER', 'audioHub', 'input', 'addCab',
    'specsById', 'workshop', 'weather', 'history', 'quirkParams', 'tyreParams', 'brakeParams', 'sumpParams', 'bigs', 'podRack', 'chainParams', 'utvBedParams',
    'utvRideParams', 'snowChainsHost', 'addUtvCargo', 'addCabCargo', 'addUnitPrompt', 'girlUnits', 'stockedIds', 'achievements', 'market', 'refreshMarketViews']);
/** ...or, without it, the TypeError that says so (the mover's, and the console's spawn, #2006). */
export function deliveryGame(g: object, who = 'the mover\'s own build and join'): DeliveryGame {
  if (!isDeliveryGame(g)) throw new TypeError(`${who} need the running game`);
  return g;
}

/** The cars' rear seats, by kind (vehicle/carModel.ts). */
const CAR_REARS: Record<string, { rear: Record<string, { door: string }> }> = CARS;
/**
 * The vehicle the mover is bringing (#1347), built from its bought record at `spawn` (where the pickup sets off) to ride on her trailer: in the colour and
 * condition it was sold in, with its idle, quirks, tyres and faults dealt from a stream of its own. It is in `units`, so it is drawn and held where the
 * trailer puts it (`quad.pinned`), but it is no one's to use (`delivering`: no prompt, not in the girls' list or `bigs`) until joinDelivered hands it over.
 */
export function buildDelivery(game: DeliveryGame, record: Bought, spawn: DealSpawn): DealUnit | null {
  const base = game.specsById[record.specId];
  if (!base) return null;
  const spec = usedSpec(base, record);
  const id = spec.unitId;
  const kind = kindOf(spec);
  const look = game.looksAhead?.take(boughtLookKey(record)) ?? null; // its model, coat and smoke, built behind a card (vehicle/looksAhead.ts, #1801)
  const deal = new VehicleDeal(game);
  const unit = kind === 'tractor' ? deal.addTractor(spawn, spec, id, look) : kind === 'utv' ? deal.addUtv(spawn, spec, id, look) : kind ? game.addCab(spawn, spec, id, look) : addLateQuad(game, spawn, spec, id, look);
  unit.delivering = true;
  dealBoughtCondition(unit, game); // bought brand new (#1694) or as a project (#1695)
  unit.quad.parkBrake = true;
  unit.quad.tyres.tune = game.workshop.params; // as every vehicle's at the load
  unit.quad.physics.tyres = unit.quad.tyres;
  unit.quad.physics.applyParams();
  unit.quad.seatFrost = game.weather.seatFrost;
  unit.quad.fuel.waterParams = game.fuelWaterParams;
  unit.where = 'on the mover\'s trailer';
  return unit;
}

/** A quad, bike or mower that turns up in the day (#1347): dealt as the load deals the fleet's, on its own stream (the load's are shared by the whole fleet in order). */
export function addLateQuad(game: DeliveryGame, spawn: DealSpawn, spec: DealSpec, id: string, look: UnitLook | null = null): DealUnit {
  const random = stream(game.farmSeed, 'lateQuad', id);
  const unit: DealUnit = new QuadUnit({ spec, id, spawn, scene: game.scene, physics: game.physics, RAPIER: game.RAPIER, world: game.world, audioHub: game.audioHub, seed: game.seed, look });
  const range = spec.idleRange ?? [unit.engine.params.idleRpmWarm, unit.engine.params.idleRpmWarm];
  unit.idleRpm = unit.dealtIdle = applyIdle(unit.engine.params, unit.quad.params, pickIdle(range, random));
  unit.variation = applyVariation(spec, unit.engine.params, unit.quad.fuel, random);
  unit.topRpm = applyTopRpm(spec, unit.engine.params, random);
  unit.quad.usage.hours = pickReading(spec.hoursRange ?? [0, 0], random);
  unit.quad.usage.odoMiles = pickReading(spec.odoRange ?? [0, 0], random);
  new VehicleDeal(game).applyHistory(unit, random, pickFaultChance(random));
  unit.quad.tyres = new TyreSet(dealTyres(random, 4, game.tyreParams), game.tyreParams);
  unit.quad.tyres.useLayout(unit.quad.layout.wheels);
  unit.quad.tyres.useStock(unit.quad.tyrePsi); // a bike's or a mower's own pressures (#2183)
  unit.quad.brakes = new BrakeState(game.brakeParams, random);
  unit.quad.brakes.setBinding(random() < game.brakeParams.bindChance);
  unit.quad.iceCable = new FrozenCable(game.frozenCableParams, random);
  unit.quad.waxParams = game.dieselWaxParams;
  unit.quad.bleedParams = game.bleedParams;
  unit.quad.quirks = new QuirkSet(pickQuirks(featuresOf(spec, false), random, game.quirkParams), game.quirkParams, unit.quad.luck('quirks'));
  unit.quad.stickyParams = game.stickyParams;
  unit.quad.giveSticky(false);
  if (unit.quad.sump) unit.quad.sump = new Sump({ level: startLevel(false, random, game.sumpParams), burner: false, params: game.sumpParams });
  unit.quad.faults.roll(random);
  unit.quad.parkBrake = true;
  game.units = [...game.units, unit];
  unit.where = spawn.where;
  return unit;
}

/**
 * A big vehicle that joins in the day (#1347) gets what the load gives each of its kind: a tractor its wheel-arch seat, tow chain and a place in the pod rack;
 * a UTV its bed, riders and load; a Tor, Crag or car its benches, riders and load space or hatch; and the snow chains' wheels where they fit. A second of a
 * kind shares the first's tunings, as one bought the day before does.
 */
/** A tractor's tow chain, on its drawbar's pin. */
export const tractorChain = (game: { scene: Object3D, chainParams?: ChainParams }, tractor: TowedQuad | null): Chain =>
  new Chain({ scene: game.scene, tractor, anchor: (q) => q.localToWorld(0, TRACTOR_GROUND_OFFSET + 0.52, -1.5), params: game.chainParams });

export function fitOutBig(game: DeliveryGame, b: Big): void {
  const quad = b.unit.quad;
  const ground = (x: number, z: number): number => game.world.heightAt(x, z);
  const nth = game.bigs.list.filter((x) => x.kind === b.kind).indexOf(b);
  if (b.kind === 'tractor') {
    b.mount = new TractorMount(quad, ground);
    const chain = game.spareChain ?? tractorChain(game, quad); // the spare made behind a card (start/propsAhead.ts, #1806)
    b.chain = chain;
    chain.tractor = quad;
    game.spareChain = null;
    game.podRack.allow(b.unit.id);
  } else if (b.kind === 'utv') {
    b.bed = new UtvBed(game.utvBedParams);
    b.ride = new UtvRide(game.utvRideParams, stream(game.seed, 'riders', b.kind, nth));
    b.mount = new UtvMount(quad, ground);
    b.petrolSaid = false;
    game.addUtvCargo(b);
  } else if (game.bigs.cabs().includes(b)) {
    const rear = b.car ? CAR_REARS[b.kind].rear : b.kind === 'tor' ? {} : CRAG_REAR_SEATS;
    const first = game.bigs.first(b.kind) !== b ? game.bigs.first(b.kind)?.ride : null;
    b.ride = new UtvRide((first instanceof UtvRide ? first.p : null) ?? { ...DEFAULT_UTV_RIDE_PARAMS, jessBedChance: 0, amyBedChance: 0, jessBedLoseChance: 0, amyBedLoseChance: 0 }, stream(game.seed, 'riders', b.kind, nth), { rear: Object.keys(rear), front: b.car ? ['left'] : undefined });
    b.mount = new UtvMount(quad, ground, b.car ? CAR_STAND : { ...CAB_STAND, ...CRAG_REAR_STAND }, rear, { driver: !!b.car });
    quad.tipHold = { left: 0, driver: 0 };
    if (b.kind === 'tor' || b.kind === 'crag') game.addCabCargo(b);
    else quad.tailgate ??= new Tailgate();
  }
  if (quad.snowChains?.canFit) game.snowChainsHost.addWheels(b.unit, snowChainTarget);
}

/**
 * The delivered vehicle is down on the yard (#1347): it joins the farm as one bought yesterday would have at the load, the girls' list for a quad or a `bigs`
 * entry for a big one, with its prompt, and the market marks it delivered (kept by the save) so the board and the girls know it came today.
 */
export function joinDelivered(game: DeliveryGame, unit: DealUnit, record: Bought): void {
  unit.delivering = false;
  unit.where = 'in the yard';
  const kind = kindOf(unit.spec);
  if (kind) {
    const b: Big = { kind, spec: unit.spec, unit, car: unit.spec.car ? true : undefined, mount: null, ride: null, chain: null, bed: null, cargo: null };
    game.bigs.push(b);
    fitOutBig(game, b);
  } else game.girlUnits = [...game.girlUnits, unit];
  game.addUnitPrompt(unit);
  game.stockedIds = [...game.stockedIds, unit.id];
  game.achievements.fleet = [...new Set([...(game.achievements.fleet ?? []), unit.model])];
  game.market.delivered(record, game.farm.day);
  game.saveFarm?.();
  game.refreshMarketViews();
}
