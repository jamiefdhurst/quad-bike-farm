import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game.ts';
import { createHost } from '../src/console/gameHost.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { HARTLEY_SPEC, TOR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { unitIdFor } from '../src/vehicle/unitIds.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';
import { TractorWorkHost } from '../src/items/tractorWorkHost.ts';
import { BaleSpikeRig } from '../src/items/baleSpikeRig.ts';
import { DEFAULT_SPIKE_PARAMS } from '../src/items/baleSpike.ts';
import { DEFAULT_TOW_PARAMS } from '../src/vehicle/towing.ts';
import { DEFAULT_WOOD_LOAD_PARAMS } from '../src/items/woodLoad.ts';

// Two of one model on one farm (#1341): a stand-in game, since game.ts is never built in a test, holding two tractors and two Tors as
// `bigs` entries, with the game's own code run on it (Game.prototype). Each starts from the console by its own id, is driven with its
// own bale spike, and tows on its own: the bale trailer goes on the one backed up to it, and each has its own tow chain.

function unitFor(spec, n) {
  const engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 });
  const model = new THREE.Group();
  for (const name of ['baleSpike', 'spikeLever', 'spikeCarriage']) model.add(Object.assign(new THREE.Group(), { name })); // what the spike poses
  const quad = {
    engine,
    model,
    tractor: !!spec.tractor,
    fuel: { tap: 'off', litres: 20, bowl: 0, params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel } },
    tow: { driveFactor: 1, brakeFactor: 1 },
    rider: null,
    driver: null,
    speed: 0,
    localToWorld: (x, y, z) => model.localToWorld(new THREE.Vector3(x, y, z)),
    updateWorldMatrix: () => model.updateMatrixWorld(true),
  };
  const unit = { id: unitIdFor(spec.id, n), model: spec.id, spec, engine, quad };
  quad.unit = unit;
  return unit;
}

// The bale trailer, as far as hitching goes: it takes the tractor whose drawbar is at its ring (`atRing`).
const baleTrailer = () => ({
  hitched: false,
  tractor: null,
  atRing: null,
  canHitch(q) { return !this.hitched && q === this.atRing; },
  hitch(q) { Object.assign(this, { hitched: true, tractor: q }); },
  unhitch() { Object.assign(this, { hitched: false, tractor: null }); },
  gap: () => 20,
});
const noTrailer = () => ({ hitched: false, puller: null, canHitch: () => false, gap: () => 20 });

function standIn() {
  const tractors = [unitFor(HARTLEY_SPEC, 1), unitFor(HARTLEY_SPEC, 2)];
  const tors = [unitFor(TOR_SPEC, 1), unitFor(TOR_SPEC, 2)];
  const chain = (q) => ({ tractor: q, state: 'stowed', target: null, hookOn(t) { Object.assign(this, { state: 'hooked', target: t }); }, take() { this.state = 'carried'; } });
  const h = Object.create(Game.prototype); // the game's own methods and getters, on a stand-in's state
  Object.assign(h, {
    units: [...tractors, ...tors],
    bigs: new BigFleet(),
    player: { isRiding: false, seat: 'rider', vehicle: null },
    menu: { isOpen: false },
    trailer: baleTrailer(),
    tipTrailer: noTrailer(),
    sprayer: noTrailer(),
    harrows: noTrailer(),
    towRope: { state: 'stowed', puller: null },
    hud: { toast: vi.fn() },
    achievements: { note: vi.fn() },
    farmJobs: { saySomethingAboutBale: vi.fn(), baleSettled: vi.fn() },
    spikeParams: { ...DEFAULT_SPIKE_PARAMS },
    towParams: {},
    splitterFitted: false,
    world: { heightAt: () => 0, layout: {} },
    companions: [],
  });
  for (const unit of tractors) h.bigs.push({ kind: 'tractor', spec: HARTLEY_SPEC, unit, mount: {}, chain: chain(unit.quad) });
  for (const unit of tors) h.bigs.push({ kind: 'tor', spec: TOR_SPEC, unit, mount: { name: unit.id, slots: {}, rearSlots: [] }, ride: {} }); // a UTV mount's rows, as every real one has
  h.baleRig = new BaleSpikeRig({ physics: {}, RAPIER: {}, silage: [], groundAt: () => 0, tractor: tractors[0].quad, params: h.spikeParams });
  h.tractorWork = new TractorWorkHost(h);
  const ride = (unit) => Object.assign(h.player, { isRiding: !!unit, vehicle: unit?.quad ?? null });
  const keys = (down = []) => ({ isDown: (k) => down.includes(k), wasPressed: () => false });
  return { h, tractors, tors, ride, keys };
}

describe('two of one model', () => {
  it('finds each of two tractors and two Tors, the farm\'s own first, and which one a unit, quad or seat is', () => {
    const { h, tractors, tors } = standIn();
    expect(h.bigs.all('tractor').map((b) => b.unit.id)).toEqual(['hartley', 'hartley-2']);
    expect(h.bigs.unitOf('tractor')).toBe(tractors[0]);
    expect(h.bigs.of(tractors[1].quad).unit).toBe(tractors[1]);
    expect(h.bigs.isTractor(tractors[1].quad)).toBe(true);
    expect(h.bigs.isTractor(tors[1].quad)).toBe(false);
    expect(h.benchMountOf(tors[1].quad).name).toBe('tor-2'); // you sit in the second Tor's own seats
    expect(h.benchMountOf(tors[0].quad).name).toBe('tor');
    expect(h.benchMountOf(tractors[0].quad)).toBeNull();
  });

  it('starts each by its own id, leaving the other as it was', () => {
    const { h, tractors, tors } = standIn();
    const consoleHost = createHost(h);
    consoleHost.vehicleVerb('hartley-2', 'start');
    expect(tractors[1].engine.isRunning).toBe(true);
    expect(tractors[0].engine.isRunning).toBe(false);
    consoleHost.vehicleVerb('tor-2', 'start');
    expect(tors[1].engine.isRunning).toBe(true);
    expect(tors[0].engine.isRunning).toBe(false);
  });

  it('drives each with its own bale spike: ] raises the arms of the one you are on, and the other keeps its own', () => {
    const { h, tractors, ride, keys } = standIn();
    for (const u of tractors) createHost(h).vehicleVerb(u.id, 'start');
    ride(tractors[1]);
    h.tractorWork.updateBaleSpike(0.5, tractors[1], keys(['BracketRight']));
    expect(h.baleRig.tractor).toBe(tractors[1].quad);
    const second = h.baleRig.lift.lift;
    expect(second).toBeGreaterThan(DEFAULT_SPIKE_PARAMS.startLift);
    ride(tractors[0]);
    h.tractorWork.updateBaleSpike(0.1, tractors[0], keys());
    expect(h.baleRig.tractor).toBe(tractors[0].quad);
    expect(h.baleRig.lift.lift).toBe(DEFAULT_SPIKE_PARAMS.startLift); // the first's arms are where they were
    ride(tractors[1]);
    h.tractorWork.updateBaleSpike(0.1, tractors[1], keys());
    expect(h.baleRig.lift.lift).toBe(second); // and the second's where you left them
  });

  it('hides the spike on the other tractor when the bale trailer is hooked on it on foot', () => {
    const { h, tractors, keys } = standIn();
    const spike = (u) => u.quad.model.getObjectByName('baleSpike');
    h.trailer.hitch(tractors[1].quad); // the rig is on the first
    h.tractorWork.updateBaleSpike(0.1, null, keys());
    expect(spike(tractors[1]).visible).toBe(false);
    expect(spike(tractors[0]).visible).toBe(true);
  });

  it('keeps a bale on the spike of the tractor carrying it, so getting on the other does not take it across', () => {
    const { h, tractors } = standIn();
    Object.defineProperty(h.baleRig.yard, 'held', { value: { id: 'b1' } }); // a bale on the first's spike
    expect(h.baleRig.useTractor(tractors[1].quad)).toBe(false);
    expect(h.baleRig.tractor).toBe(tractors[0].quad);
  });

  it('hitches the bale trailer to the tractor backed up to it, either one, and unhitches it only from that one', () => {
    const { h, tractors, ride } = standIn();
    const [a, b] = tractors;
    h.trailer.atRing = b.quad;
    ride(a);
    h.toggleHitch();
    expect(h.trailer.hitched).toBe(false); // the first isn't at the ring
    ride(b);
    h.toggleHitch();
    expect(h.trailer.tractor).toBe(b.quad);
    ride(a);
    h.toggleHitch(); // J on the first does not take it off the second
    expect(h.trailer.tractor).toBe(b.quad);
    ride(b);
    h.toggleHitch();
    expect(h.trailer.hitched).toBe(false);
    h.trailer.atRing = a.quad;
    ride(a);
    h.toggleHitch();
    expect(h.trailer.tractor).toBe(a.quad);
  });

  it('gives each its own tow chain: one hooked on a quad blocks that tractor\'s drawbar, not the other\'s', () => {
    const { h, tractors } = standIn();
    const [a, b] = tractors;
    const [chainA, chainB] = h.bigs.chains();
    expect(chainA.tractor).toBe(a.quad);
    expect(chainB.tractor).toBe(b.quad);
    const dead = { id: 'dead' };
    chainB.take();
    expect(h.bigs.carriedChain()).toBe(chainB);
    chainB.hookOn(dead);
    expect(h.bigs.chainOn(dead)).toBe(chainB);
    expect(h.hitchBlock(b.quad)).toBe('The tow chain is on the drawbar');
    expect(h.hitchBlock(a.quad)).toBeNull();
    expect(chainA.state).toBe('stowed');
  });

  it('puts the bale trailer\'s weight on the tractor pulling it, and takes it off the one that drops it', () => {
    const { h, tractors } = standIn();
    const [a, b] = tractors;
    Object.assign(h.trailer, { loaded: { params: { mass: 290 } }, wood: { count: 0 } }); // a quad strapped on the back
    Object.assign(h, { towParams: { ...DEFAULT_TOW_PARAMS }, woodLoadParams: { ...DEFAULT_WOOD_LOAD_PARAMS } });
    h.trailer.hitch(b.quad);
    h.weighBaleTrailer(h.trailer);
    expect(b.quad.tow.driveFactor).toBeLessThan(1);
    expect(a.quad.tow.driveFactor).toBe(1);
    h.trailer.unhitch();
    h.trailer.hitch(a.quad);
    h.weighBaleTrailer(h.trailer);
    expect(b.quad.tow.driveFactor).toBe(1);
    expect(a.quad.tow.driveFactor).toBeLessThan(1);
    h.trailer.unhitch();
    h.weighBaleTrailer(h.trailer);
    expect(a.quad.tow.driveFactor).toBe(1);
  });
});
