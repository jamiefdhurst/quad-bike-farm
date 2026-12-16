// A vehicle the vehicle mover brings in the day (#1347): built from its bought record when she sets off, carried on her trailer, and handed to the farm when it
// is down on the yard, with everything the load gives one of its kind. world/deliveryHost.js calls these; they use the load's own builders (`addTractor`,
// `addUtv` of farm/vehicleDeal.ts, the game's `addCab`) as its `secondBigs` does, so a delivered vehicle is the same machine as one bought the day before. Smoke delivers a quad and a tractor
// through them (tools/smokeActions.mjs deliverEach).

import { QuadUnit } from '../vehicle/quadUnit.js';
import { applyIdle, applyTopRpm, applyVariation, pickIdle } from '../vehicle/quadVariation.js';
import { pickReading } from '../vehicle/dashState.js';
import { TyreSet, dealTyres } from '../vehicle/tyres.js';
import { BrakeState } from '../vehicle/brakeState.js';
import { FrozenCable } from '../vehicle/frozenCable.js';
import { QuirkSet, featuresOf, pickQuirks } from '../vehicle/quirks.js';
import { Sump, startLevel } from '../vehicle/sump.js';
import { pickFaultChance } from '../vehicle/history.js';
import { kindOf } from '../vehicle/bigFleet.js';
import { TractorMount } from '../vehicle/tractorMount.js';
import { UtvBed } from '../vehicle/utvBed.js';
import { UtvMount } from '../vehicle/utvMount.js';
import { CARS, CAR_STAND } from '../vehicle/carModel.js';
import { CAB_STAND, CRAG_REAR_STAND, CRAG_REAR_SEATS } from '../vehicle/cabModel.js';
import { Tailgate } from '../vehicle/tailgate.js';
import { TRACTOR_GROUND_OFFSET } from '../vehicle/tractorModel.js';
import { snowChainTarget } from '../vehicle/snowChainsModel.js';
import { UtvRide, DEFAULT_UTV_RIDE_PARAMS } from '../npc/utvRide.js';
import { Chain } from '../items/chain.js';
import { createRandom } from '../core/random.ts';
import { usedSpec } from './classifieds.js';
import { boughtLookKey } from '../vehicle/looksAhead.js';
import { dealBoughtCondition } from './boughtCondition.js';
import { unitStream } from './secondBigs.js';
import { VehicleDeal } from './vehicleDeal.ts';

/**
 * The vehicle the mover is bringing (#1347), built from its bought record at `spawn` (where the pickup sets off) to ride on her trailer: in the colour and
 * condition it was sold in, with its idle, quirks, tyres and faults dealt from a stream of its own. It is in `units`, so it is drawn and held where the
 * trailer puts it (`quad.pinned`), but it is no one's to use (`delivering`: no prompt, not in the girls' list or `bigs`) until joinDelivered hands it over.
 */
export function buildDelivery(game, record, spawn) {
  const base = game.specsById[record.specId];
  if (!base) return null;
  const spec = usedSpec(base, record);
  const id = spec.unitId;
  const kind = kindOf(spec);
  const look = game.looksAhead?.take(boughtLookKey(record)) ?? null; // its model, coat and smoke, built behind a card (vehicle/looksAhead.js, #1801)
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
export function addLateQuad(game, spawn, spec, id, look = null) {
  const random = createRandom(game.farmSeed ^ (0x1a7e0 + unitStream(id)) ^ [...String(id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7));
  const unit = new QuadUnit({ spec, id, spawn, scene: game.scene, physics: game.physics, RAPIER: game.RAPIER, world: game.world, audioHub: game.audioHub, look });
  const range = spec.idleRange ?? [unit.engine.params.idleRpmWarm, unit.engine.params.idleRpmWarm];
  unit.idleRpm = unit.dealtIdle = applyIdle(unit.engine.params, unit.quad.params, pickIdle(range, random));
  unit.variation = applyVariation(spec, unit.engine.params, unit.quad.fuel, random);
  unit.topRpm = applyTopRpm(spec, unit.engine.params, random);
  unit.quad.usage.hours = pickReading(spec.hoursRange ?? [0, 0], random);
  unit.quad.usage.odoMiles = pickReading(spec.odoRange ?? [0, 0], random);
  new VehicleDeal(game).applyHistory(unit, random, pickFaultChance(random));
  unit.quad.tyres = new TyreSet(dealTyres(random, 4, game.tyreParams), game.tyreParams);
  unit.quad.tyres.useLayout(unit.quad.layout.wheels);
  unit.quad.brakes = new BrakeState(game.brakeParams, random);
  unit.quad.brakes.setBinding(random() < game.brakeParams.bindChance);
  unit.quad.iceCable = new FrozenCable(game.frozenCableParams, random);
  unit.quad.waxParams = game.dieselWaxParams;
  unit.quad.bleedParams = game.bleedParams;
  unit.quad.quirks = new QuirkSet(pickQuirks(featuresOf(spec, false), random, game.quirkParams), game.quirkParams);
  unit.quad.stickyParams = game.stickyParams;
  unit.quad.giveSticky(false, random);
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
export const tractorChain = (game, tractor) =>
  new Chain({ scene: game.scene, tractor, anchor: (q) => q.localToWorld(0, TRACTOR_GROUND_OFFSET + 0.52, -1.5), params: game.chainParams });

export function fitOutBig(game, b) {
  const quad = b.unit.quad;
  const ground = (x, z) => game.world.heightAt(x, z);
  const nth = game.bigs.list.filter((x) => x.kind === b.kind).indexOf(b);
  if (b.kind === 'tractor') {
    b.mount = new TractorMount(quad, ground);
    b.chain = game.spareChain ?? tractorChain(game, quad); // the spare made behind a card (start/propsAhead.js, #1806)
    b.chain.tractor = quad;
    game.spareChain = null;
    game.podRack.allow(b.unit.id);
  } else if (b.kind === 'utv') {
    b.bed = new UtvBed(game.utvBedParams);
    b.ride = new UtvRide(game.utvRideParams, createRandom(game.seed ^ (0x07c9 + nth * 0x100)));
    b.mount = new UtvMount(quad, ground);
    b.petrolSaid = false;
    game.addUtvCargo(b);
  } else if (game.bigs.cabs().includes(b)) {
    const rear = b.car ? CARS[b.kind].rear : b.kind === 'tor' ? {} : CRAG_REAR_SEATS;
    const seed = { tor: 0x1a4d, crag: 0x1a5d, finch: 0x1a6d, griffin: 0x1a7d, vauclair: 0x1a8d }[b.kind] + nth * 0x100;
    const first = game.bigs.first(b.kind) !== b ? game.bigs.first(b.kind)?.ride : null;
    b.ride = new UtvRide(first?.p ?? { ...DEFAULT_UTV_RIDE_PARAMS, jessBedChance: 0, amyBedChance: 0, jessBedLoseChance: 0, amyBedLoseChance: 0 }, createRandom(game.seed ^ seed), { rear: Object.keys(rear), front: b.car ? ['left'] : undefined });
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
export function joinDelivered(game, unit, record) {
  unit.delivering = false;
  unit.where = 'in the yard';
  const kind = kindOf(unit.spec);
  if (kind) {
    const b = { kind, spec: unit.spec, unit, car: unit.spec.car ? true : undefined, mount: null, ride: null, chain: null, bed: null, cargo: null };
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
