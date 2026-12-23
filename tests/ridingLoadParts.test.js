import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { chances, stream } from '../src/core/random.ts';
import { getTuningGroups } from '../src/core/tuning.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';
import { CRAG_REAR_SEATS } from '../src/vehicle/cabModel.ts';
import { YOU_ABOARD } from '../src/vehicle/benchSeat.ts';
import { addBedCargo, cabCargoSave, restoreCabCargo, CAB_LOADS } from '../src/vehicle/bedCargo.ts';
import {
  trailerOf, hitchBlock, loadBlock, handleLoadEvents, loadedPrompt, strapDown, updateLooseBed, looseOf, updateTrailerLoad,
} from '../src/vehicle/trailerLoads.ts';
import { DEFAULT_LOOSE_PARAMS } from '../src/vehicle/looseThings.ts';
import {
  benchSeatFor, canRideBench, canSitOnBack, getOffBack, hintHandbrake, mount, mountBench, mountPillion, throwOff, toggleParkBrake, tryDismount,
} from '../src/player/getOnOff.ts';
import { unitPrompt, unitPress, unitGetOn, unitHold } from '../src/interaction/unitPrompt.ts';
import {
  boardCab, cabContext, handleCabEvent, handleTidyLoad, handleTrailerGuide, tidyLoadContext, trailerGuideContext,
} from '../src/npc/ridingJobs.ts';
import { normalisePrompt } from '../src/interaction/prompt.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// What moved out of game.ts for getting on, off and about, the loads, cabs and trailers (#1890, last line: riding), each on a stand-in game
// of only what it reads. The trailers' models paint decals on a canvas, so a stand-in page comes first.
let buildRides, buildFieldTrailers, tipTrailerPrompt;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  ({ buildRides, buildFieldTrailers, tipTrailerPrompt } = await import('../src/npc/ridingKit.ts'));
});

const flat = { heightAt: () => 0, groundHeightAt: () => 0 };
const spot = (x, z, yaw = 0) => ({ x, z, yaw });
const namesSince = (n) => getTuningGroups().slice(n).map((g) => g.name);

describe('building what you and the girls ride on (buildRides)', () => {
  const game = () => {
    const bigs = new BigFleet();
    for (const kind of ['tor', 'tor', 'crag', 'finch']) bigs.push({ kind, spec: {}, car: kind === 'finch', unit: null, mount: null, ride: null });
    return {
      seed: 1234,
      scene: new THREE.Scene(),
      physics: new RAPIER.World({ x: 0, y: -9.81, z: 0 }),
      RAPIER,
      world: { ...flat, layout: { trailer: spot(10, 20, 0.5), tipTrailer: spot(-4, 6, 1) } },
      companions: [{}, {}],
      bigs,
    };
  };

  it('sets the trailers out where the layout says, hands the girls one set of moves, and gives game.ts all it keeps', () => {
    const g = game();
    const r = buildRides(g);
    expect([r.trailer.motion.x, r.trailer.motion.z, r.trailer.motion.yaw]).toEqual([10, 20, 0.5]);
    expect([r.tipTrailer.motion.x, r.tipTrailer.motion.z, r.tipTrailer.motion.yaw]).toEqual([-4, 6, 1]);
    for (const c of g.companions) {
      expect(c.hay).toBe(r.haySeat);
      expect(c.moveParams).toBe(r.moveParams);
      expect(c.idlePoseParams).toBe(r.idlePoseParams);
      expect(c.waitingParams).toBe(r.waitingParams);
    }
    expect(Object.keys(r).sort()).toEqual([
      'haySeat', 'idlePoseParams', 'moveParams', 'rearAccess', 'tipTrailer', 'towParams', 'trailer', 'utvBedParams', 'utvRideParams', 'waitingParams', 'woodLoadParams',
    ]);
  });

  it('deals each bench its own stream of the seed, as game.ts did, and a second of a kind shares the first\'s numbers', () => {
    const g = game();
    buildRides(g);
    const [tor, tor2, crag, finch] = g.bigs.list;
    const draws = (r) => [r(), r(), r()];
    expect(draws(tor.ride.random)).toEqual(draws(stream(1234, 'riders', 'tor', 0)));
    expect(draws(tor2.ride.random)).toEqual(draws(stream(1234, 'riders', 'tor', 1)));
    expect(draws(crag.ride.random)).toEqual(draws(stream(1234, 'riders', 'crag', 0)));
    expect(draws(finch.ride.random)).toEqual(draws(stream(1234, 'riders', 'finch', 0)));
    expect(tor2.ride.p).toBe(tor.ride.p);
    expect(tor.ride.p.jessBedChance).toBe(0);
    expect(crag.ride.rear).toEqual(Object.keys(CRAG_REAR_SEATS));
    expect(finch.ride.front).toEqual(['left']);
    expect(tor.mount).toBeNull(); // a car at home has no seats to get into
  });

  it('registers the tuning in the order the Tune tab has always listed it', () => {
    const before = getTuningGroups().length;
    buildRides(game());
    expect(namesSince(before)).toEqual([
      'Yak bed', 'Yak riders', 'Tor riders', 'Crag riders', 'Finch riders', 'Crag back seats', 'Bale trailer wear', 'Bale trailer mud',
      'Tipping trailer wear', 'Tipping trailer mud', 'Tipping trailer', 'Trailer tub', 'Wood on a trailer', 'Towing',
    ]);
  });
});

describe('the sprayer, the harrows and E at the tipping trailer (buildFieldTrailers)', () => {
  const game = (o = {}) => ({
    scene: new THREE.Scene(),
    physics: new RAPIER.World({ x: 0, y: -9.81, z: 0 }),
    RAPIER,
    world: { ...flat, layout: { sprayer: spot(1, 2, 0.1), harrows: spot(3, 4, 0.2) } },
    interaction: { add: vi.fn() },
    player: { isRiding: false },
    handsFull: false,
    tipTrailer: { proxy: {}, cargo: [], bed: { tip: 0 }, freeCargoSpot: () => 0, load: vi.fn() },
    heldLoad: () => null,
    loadName: () => 'jerry can',
    farmJobs: { canForkMuck: () => false, forkMuck: vi.fn() },
    muck: { full: false, empty: true },
    ...o,
  });

  it('sets them out, tunes them in order, and stands what you carry in the tub', () => {
    const before = getTuningGroups().length;
    const can = {};
    const g = game({ heldLoad: () => can });
    const { sprayer, harrows } = buildFieldTrailers(g);
    expect([sprayer.motion.x, sprayer.motion.z]).toEqual([1, 2]);
    expect([harrows.motion.x, harrows.motion.z]).toEqual([3, 4]);
    expect(namesSince(before)).toEqual(['Sprayer trailer wear', 'Sprayer trailer mud', 'Sprayer trailer', 'Harrows wear', 'Harrows mud', 'Harrows carrier']);
    const tub = g.interaction.add.mock.calls[0][0];
    expect(tub.target).toBe(g.tipTrailer.proxy);
    expect(tub.priority).toBe(-1);
    tub.interact();
    expect(g.tipTrailer.load).toHaveBeenCalledWith(can);
    tub.hold(0.5);
    expect(g.farmJobs.forkMuck).toHaveBeenCalledWith(0.5);
  });

  it('says what E there does', () => {
    const t = { cargo: [], bed: { tip: 0 }, freeCargoSpot: () => 0 };
    expect(tipTrailerPrompt(game(), t)).toEqual({ text: 'The little tipping trailer   ·   [T] to tip it' });
    expect(tipTrailerPrompt(game({ farmJobs: { canForkMuck: () => true } }), t)).toEqual({ text: 'Hold [E] to fork muck into the trailer' });
    expect(tipTrailerPrompt(game({ heldLoad: () => ({}) }), t)).toBe('Put the jerry can in the trailer');
    expect(tipTrailerPrompt(game({ heldLoad: () => ({}) }), { ...t, bed: { tip: 0.5 } })).toEqual({ text: 'The tub is up   ·   [G] put the jerry can down' });
    expect(tipTrailerPrompt(game({ heldLoad: () => ({}) }), { ...t, freeCargoSpot: () => null })).toEqual({ text: 'The trailer is full   ·   [G] put the jerry can down' });
  });
});

describe('a Tor\'s or Crag\'s back, kept in the save (bedCargo)', () => {
  const item = () => ({ held: false, model: new THREE.Object3D(), putDown: vi.fn() });
  const game = () => {
    const quad = { model: new THREE.Object3D(), luck: chances(1, 'test') }; // a dealer of the test's own, the same every run
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Object3D();
      a.name = `bedCargo${i}`;
      quad.model.add(a);
    }
    const proxy = new THREE.Object3D();
    proxy.name = 'bedProxy';
    quad.model.add(proxy);
    const g = {
      scene: new THREE.Scene(),
      world: flat,
      player: { isRiding: false },
      interaction: { add: vi.fn() },
      heldLoad: () => null,
      loadName: () => 'toolbox',
      rackLoads: { onRack: () => false },
      farm: { save: null },
      bigs: new BigFleet(),
    };
    for (const k of CAB_LOADS) g[k] = item();
    const unit = { id: 'tor', quad };
    g.bigs.push({ kind: 'tor', spec: {}, unit, mount: null, ride: null });
    g.bigs.list[0].cargo = addBedCargo(g, quad, { name: "Tor's tub", blocked: () => null, yawFor: () => 0, host: quad.model });
    return { g, unit };
  };

  it('saves what is in the tub by its key on the game, and puts it back in the same spot', () => {
    const { g, unit } = game();
    g.bigs.list[0].cargo.load(g.toolbox, 2);
    const saved = cabCargoSave(g, unit);
    expect(saved).toEqual([{ spot: 2, item: 'toolbox' }]);
    const next = game();
    next.g.farm.save = { vehicles: { tor: { cargo: [...saved, { spot: 0, item: 'nonsense' }] } } };
    restoreCabCargo(next.g);
    expect(next.g.bigs.list[0].cargo.holds(next.g.toolbox)).toBe(true);
    expect(next.g.toolbox.model.userData.spot).toBe(2);
    expect(cabCargoSave(next.g, {})).toEqual([]);
  });

  it('says what looking into it with something in your hands does', () => {
    const { g } = game();
    const look = g.interaction.add.mock.calls[0][0];
    expect(look.isAvailable()).toBe(false);
    g.heldLoad = () => g.toolbox;
    expect(look.isAvailable()).toBe(true);
    expect(look.prompt()).toBe("Put the toolbox in the Tor's tub");
    look.interact();
    expect(g.bigs.list[0].cargo.holds(g.toolbox)).toBe(true);
  });
});

describe('trailers and their loads (trailerLoads)', () => {
  const toast = () => ({ toast: vi.fn() });
  const q = (o = {}) => ({ speed: 0, isTipped: false, engine: { isRunning: false }, position: new THREE.Vector3(), ...o });

  it('knows which trailer is on which hook, and what else the hitch has on it', () => {
    const tractor = q();
    const quad = q();
    const tip = { hitched: true, puller: quad };
    const g = {
      trailer: { hitched: true, tractor }, tipTrailer: tip, sprayer: { hitched: false }, harrows: { hitched: false },
      bigs: Object.assign(new BigFleet(), { list: [{ kind: 'tractor', unit: { quad: tractor }, chain: { state: 'stowed' } }] }),
      baleRig: { held: true, tractor }, towRope: { state: 'hooked', puller: quad },
    };
    expect(trailerOf(g, quad)).toBe(tip);
    expect(trailerOf(g, tractor)).toBe(g.trailer);
    expect(trailerOf(g, q())).toBeNull();
    expect(hitchBlock(g, tractor)).toBe('Put the bale down first: it is on the spike');
    expect(hitchBlock(g, quad)).toBe('The tow rope is on the hitch');
  });

  it('won\'t load a quad that is running, ridden, hooked or not a quad', () => {
    const g = { companions: [], bigs: { chainOn: () => null }, winch: null, towRope: null };
    const unit = (o = {}, spec = {}) => ({ quad: q(o), spec });
    expect(loadBlock(g, unit())).toBeNull();
    expect(loadBlock(g, unit({ engine: { isRunning: true } }))).toMatch(/running/);
    expect(loadBlock(g, unit({ rider: {} }))).toMatch(/Somebody/);
    expect(loadBlock(g, unit({}, { utv: true }))).not.toBeNull();
  });

  it('says how the load went, a girl near by remarking from the seed\'s stream, and straps it down', () => {
    const say = vi.fn();
    const strap = { strapped: false, mode: 'aboard', toggleStrap() { this.strapped = !this.strapped; return null; } };
    const g = {
      seed: 7, hud: toast(), trailer: { model: { position: new THREE.Vector3() }, load: strap },
      companions: [{ root: { position: new THREE.Vector3(1, 0, 0) }, voice: { say } }, { root: { position: new THREE.Vector3(200, 0, 0) }, voice: { say: vi.fn() } }],
    };
    handleLoadEvents(g, ['aboard', 'released', 'slid']);
    expect(g.hud.toast.mock.calls.map((c) => c[0])).toEqual(['It is on: [E] on the quad to strap it down', 'Let go at the foot of the ramp', 'It slid off the back']);
    expect(say.mock.calls.map((c) => c[0])).toEqual(['loadAboard', 'loadSlid']);
    const quad = q();
    const units = [{ quad, label: 'Farm 300' }];
    expect(loadedPrompt({ trailer: g.trailer, units }, quad)).toBe('Strap the Farm 300 down');
    strapDown(g, quad);
    expect(strap.strapped).toBe(true);
    expect(say).toHaveBeenLastCalledWith('loadStrap', { urgent: false });
    expect(loadedPrompt({ trailer: g.trailer, units }, quad)).toBe('Undo the strap');
    expect(loadedPrompt({ trailer: { load: { mode: 'ramp' } }, units }, quad)).toEqual({ text: 'On the ramps   ·   hold [X] to wind it up (Shift [X] to pay out), [V] to push it up' });
  });

  it('hands the bale trailer the winch\'s way and the push: X winches the nearest quad on, Shift X pays out, and a forced load holds', () => {
    const foot = new THREE.Vector3(0, 0, -3);
    const quad = q({ position: new THREE.Vector3(0, 0, -5) });
    const t = {
      model: { localToWorld: (v) => v.copy(foot) }, geometry: { footZ: -3 }, rampsOpen: true, load: null, loaded: null, hitched: false,
      inReach: () => true, lineUp: () => ({ ok: false }),
      startLoad: vi.fn(function (qd) { this.load = { mode: 'ramp', facing: 1, held: true }; this.loaded = qd; }),
    };
    const keys = (down = [], pressed = []) => ({ isDown: (k) => down.includes(k), wasPressed: (k) => pressed.includes(k) });
    const g = {
      trailer: t, player: { isRiding: false, position: foot.clone() }, menu: { isOpen: false }, handsFull: false, hud: toast(),
      interaction: { focused: null }, units: [{ quad, spec: {} }], companions: [], bigs: { of: () => null, chainOn: () => null }, winch: { unit: null }, towRope: null,
    };
    expect(updateTrailerLoad(g, null, keys())).toEqual({ winch: 0, push: 0 });
    expect(updateTrailerLoad(g, null, keys(['KeyX'], ['KeyX']))).toEqual({ winch: 1, push: 0 });
    expect(t.startLoad).toHaveBeenCalledWith(quad, { winch: true, facing: 1 });
    expect(updateTrailerLoad(g, null, keys(['KeyX', 'ShiftLeft']))).toEqual({ winch: -1, push: 0 });
    g.player.isRiding = true;
    g.loadForced = 'down';
    expect(updateTrailerLoad(g, null, keys())).toEqual({ winch: -1, push: 0 });
  });

  it('shakes what stands in a bed about its spot, and sits a tipped can on its side', () => {
    const model = new THREE.Object3D();
    model.name = 'jerryCan';
    const item = { model };
    const hold = { items: [item], anchors: [], holds: () => true, yawFor: () => 0.3, dropOut: vi.fn() };
    const random = stream(1, 'test'); // a stream of the test's own, the same every run
    looseOf(model, random).tipped = true;
    updateLooseBed({ loose: { p: DEFAULT_LOOSE_PARAMS, random } }, hold, { unit: { vibration: { intensity: 0 } } }, 0.016);
    expect(model.position.y).toBeCloseTo(0.18);
    expect(model.rotation.y).toBeCloseTo(0.3);
    expect(model.rotation.z).toBeCloseTo(Math.PI / 2);
    expect(looseOf(model, random)).toBe(model.userData.loose);
  });
});

/** A vehicle you can get on, as these read one. */
const rideQuad = (o = {}) => ({
  position: new THREE.Vector3(), model: new THREE.Object3D(), yaw: 0, speed: 0, forwardSpeed: 0, steer: 0, throttle: 0, scale: 1, parkBrake: false,
  isTipped: false, tipHold: {}, setRider: vi.fn(), holdRev: vi.fn(), carryOn: vi.fn(), ...o,
});
const rideGame = (o = {}) => ({
  player: { isRiding: false, position: new THREE.Vector3(), params: { mountSpeed: 1, dismountSpeed: 1 }, mount: vi.fn(), dismount: vi.fn(), leapOff: vi.fn() },
  input: { takeWheelSteps: vi.fn() },
  hud: { toast: vi.fn() },
  interaction: { focusPoint: null, focused: null },
  companions: [],
  bigs: { of: () => null, cabs: () => [] },
  favour: { p: { favouriteQuad: 0.1, washPerSecond: 0.01 } },
  rearAccess: { holdSeconds: 2, backHalfZ: -0.5 },
  achievements: { note: vi.fn() },
  handsFull: false,
  favourQuad: vi.fn(),
  tooFastToMount: (quad) => quad.speed > 1,
  herAtTheFront: () => null,
  herOn: () => null,
  ...o,
});

describe('getting on and off (getOnOff)', () => {
  it('puts you on the seat, at its controls, and won\'t while a girl is at the wheel of her parked car', () => {
    const g = rideGame();
    const unit = { quad: rideQuad() };
    mount(g, unit);
    expect(g.player.mount).toHaveBeenCalledWith(unit.quad);
    expect(unit.quad.setRider).toHaveBeenCalledWith(g.player, g.input);
    expect(g.favourQuad).toHaveBeenCalledWith(unit, 0.1);
    expect(g.lastUnit).toBe(unit);
    const car = { quad: rideQuad() };
    const h = rideGame({ bigs: { of: () => null, cabs: () => [{ unit: car, mount: { slots: { driver: { girl: { name: 'Amy' } } } } }] } });
    mount(h, car);
    expect(h.player.mount).not.toHaveBeenCalled();
    expect(h.hud.toast).toHaveBeenCalledWith('Amy is in the driver\'s seat', 2);
  });

  it('sets and lets off the parking brake, and tells you about it once', () => {
    const g = rideGame();
    const quad = rideQuad();
    toggleParkBrake(g, quad);
    expect(quad.parkBrake).toBe(true);
    expect(g.achievements.note).toHaveBeenCalledWith('parkBrake');
    toggleParkBrake(g, quad);
    hintHandbrake(g, quad);
    hintHandbrake(g, quad);
    expect(g.hud.toast).toHaveBeenCalledTimes(1);
  });

  it('won\'t let you off the back until she has stopped', () => {
    const g = rideGame({ boardUnit: { quad: rideQuad({ speed: 5 }) } });
    expect(getOffBack(g)).toBe(false);
    expect(g.hud.toast).toHaveBeenCalledWith('Ask her to stop first');
    expect(tryDismount(rideGame())).toBeUndefined(); // not riding: nothing to get off
  });

  // A vehicle with step-off spots to try, on flat ground where nothing is in the way (or everything is).
  const physical = (o = {}) => rideQuad({
    scale: 1, velocity: new THREE.Vector3(0, 0, 9), localToWorld: (x, y, z) => ({ x, y, z }),
    physics: { layout: { chassis: { hx: 0.5, hz: 1 } }, body: { translation: () => ({ x: 0, y: 0.5, z: 0 }) }, collider: 'chassis' }, ...o,
  });
  const steppable = (blocked = false, o = {}) => rideGame({
    RAPIER, physics: { intersectionWithShape: () => (blocked ? {} : null), castRay: () => null },
    world: { terrain: { collider: { handle: 1 } }, heightAt: () => 0 }, camera: { getWorldDirection: (v) => v.set(0, 0, -1) }, ...o,
  });

  it('jumps you clear at speed and leaves it going, the throttle where it was and no time for the brake', () => {
    const quad = physical({ forwardSpeed: 9, speed: 9, throttle: 0.7 });
    const g = steppable(false, { riddenUnit: { quad } });
    tryDismount(g);
    expect(quad.setRider).toHaveBeenCalledWith(null, null);
    expect(quad.lastLeft).toEqual({ who: 'you', braked: false });
    expect(quad.carryOn).toHaveBeenCalledWith(0.7);
    expect(quad.holdRev).not.toHaveBeenCalled();
    const [spot, aim] = g.player.leapOff.mock.calls[0];
    expect(spot.y).toBeCloseTo(0.35);
    expect(aim).toMatchObject({ carry: quad.velocity, speed: 9, collider: 'chassis' });
    expect([aim.yaw, aim.pitch]).toEqual([expect.closeTo(0), expect.closeTo(0)]);
    expect(aim.push.x).toBeGreaterThan(0.9); // to the left, the outside when going straight
    const boxed = physical({ forwardSpeed: 9 });
    const h = steppable(true, { riddenUnit: { quad: boxed } });
    tryDismount(h);
    expect(h.hud.toast).toHaveBeenCalledWith('No room to jump off here');
    expect(boxed.setRider).not.toHaveBeenCalled();
  });

  it('throws you off a bike that went down, and the girl on the back with you, to the side it fell', () => {
    const quad = physical({ speed: 2, bike: { fallSide: -1 } });
    const pillion = { quad, seatKind: 'pillion', fsm: { is: (s) => s === 'seated', transition: vi.fn() }, root: { position: new THREE.Vector3(1, 0, 0) }, voice: { say: vi.fn() } };
    const g = steppable(false, { companions: [pillion] });
    throwOff(g, { quad, label: 'Trail 125' });
    expect(g.hud.toast).toHaveBeenCalledWith('You came off the Trail 125', 2.5);
    expect(pillion.fsm.transition).toHaveBeenCalledWith('thrown', { side: -1 });
    expect(g.player.leapOff.mock.calls[0][1]).toMatchObject({ speed: 6 });
    expect(pillion.voice.say).toHaveBeenCalledWith('youCameOff', { urgent: true });
    const h = steppable(true, { companions: [] });
    throwOff(h, { quad: physical(), label: 'Trail 125' });
    expect(h.hud.toast).toHaveBeenCalledWith('You came off the Trail 125', 2.5);
    expect(h.player.leapOff).not.toHaveBeenCalled();
  });

  it('puts you on the back behind her, or in the bench seat by the door', () => {
    const her = { voice: { onRequest: vi.fn() } };
    const quad = rideQuad({ hasPillion: true });
    const g = rideGame({ herAtTheFront: () => her });
    mountPillion(g, { quad });
    expect(g.player.mount).toHaveBeenCalledWith(quad, 'pillion');
    expect(quad.passenger).toBe(g.player);
    expect(her.voice.onRequest).toHaveBeenCalledWith('passengerOn');
    const slots = { left: { name: 'left', girl: null }, mid: { name: 'mid', girl: null } };
    const yak = rideQuad({ hasBench: true });
    const h = rideGame({ herAtTheFront: () => her, bigs: { of: () => ({ kind: 'utv', mount: { slots, rearSlots: [] } }), cabs: () => [] } });
    expect(benchSeatFor(h, yak)).toBe('left');
    expect(canRideBench(h, yak)).toBe(true);
    mountBench(h, { quad: yak });
    expect(h.player.mount).toHaveBeenCalledWith(yak, 'pillion', 'left');
    expect(slots.left.girl).toBe(YOU_ABOARD);
    expect(benchSeatFor(h, yak)).toBe('mid');
  });

  it('lets you sit on the back of a parked quad nobody is on, with your hands free', () => {
    const quad = rideQuad({ hasPillion: true });
    expect(canSitOnBack(rideGame(), quad)).toBe(true);
    expect(canSitOnBack(rideGame({ handsFull: true }), quad)).toBe(false);
    expect(canSitOnBack(rideGame({ herOn: () => ({}) }), quad)).toBe(false);
    expect(canSitOnBack(rideGame(), rideQuad({ hasPillion: true, speed: 2 }))).toBe(false);
  });
});

describe('E on a vehicle (unitPrompt)', () => {
  const quad = (o = {}) => rideQuad({
    proxy: {}, bog: { stuck: false }, engine: { isRunning: false, params: {} }, rightItself: vi.fn(),
    fuel: { level: 0.5, space: 4, params: {}, add: vi.fn(() => 1) }, ...o,
  });
  const unit = (o = {}, q = quad()) => ({ quad: q, label: 'Farm 300', spec: { engine: {} }, mud: { state: { body: 0.4, wheels: 0.1 }, params: {} }, ...o });
  const game = (o = {}) => rideGame({
    audioHub: { useCue: vi.fn() },
    camera: new THREE.PerspectiveCamera(),
    leads: { held: false, ends: [] },
    winch: null,
    towRope: { state: 'stowed' },
    bigs: { of: () => null, cabs: () => [], carriedChain: () => null, chainOn: () => null },
    hose: { held: false, params: { washRange: 3 } },
    tools: {
      seatPrompt: () => null, bonnetPrompt: () => null, bedPrompt: () => null, seatOffPrompt: () => null, stickKey: () => 'Dipstick', tankKey: () => 'Tank',
      pressAtSeat: () => false, pressAtBonnet: () => false, pressAtBed: () => false,
    },
    power: { heldBattery: () => null },
    toolbox: { held: false },
    coolantBottle: { held: false },
    antiGelBottle: { held: false },
    can: { held: false },
    trailer: { load: null },
    units: [],
    herDriving: () => null,
    herOnBack: () => null,
    sulkerIn: () => null,
    mixWrongFor: () => null,
    ...o,
  });

  it('offers a ride, with the vehicle\'s own keys', () => {
    const u = unit({}, quad({ engine: { isRunning: false, params: { pullStart: true } }, sump: {}, reverseStyle: 'none' }));
    expect(normalisePrompt(unitPrompt(game(), u))).toMatchObject({
      action: 'Ride the Farm 300',
      keys: [['K', 'Ignition'], ['R', 'Start'], ['O', 'Pull-start'], ['Q Z', 'Choke'], ['F', 'Fuel tap'], ['Y', 'Dipstick'], ['V', 'Push (no reverse)'], ['U', 'Tank']],
    });
    const tractor = unit({}, quad({ tractor: true }));
    expect(unitPrompt(game(), tractor).keys).toEqual([['K', 'Key'], ['R', 'Start'], ['Q Z', 'Hand throttle'], ['O', 'Stop knob'], ['Y', 'Dipstick'], ['U', 'Tank']]);
  });

  it('says what you are holding would do to it first', () => {
    expect(unitPrompt(game({ hose: { held: true } }), unit())).toEqual({ text: 'Hold [E] to wash the Farm 300 (40% muddy)   ·   [G] put the hose back' });
    expect(unitPrompt(game({ can: { held: true, litres: 5 } }), unit({}, quad({ fuel: { level: 1, space: 0, params: {} } })))).toEqual({ text: 'The Farm 300 is full   ·   [G] put the can down' });
    expect(unitPrompt(game({ leads: { held: true, ends: [] } }), unit())).toBe('Clamp the jump leads on the Farm 300   ·   [G] put them down');
    expect(unitPrompt(game(), unit({}, quad({ speed: 5 })))).toEqual({ text: 'The Farm 300 is going too fast to get on   ·   [K] ignition' });
    expect(unitPrompt(game({ herDriving: () => ({ name: 'Jess' }) }), unit({}, quad({ speed: 5 })))).toEqual({ action: 'Ask Jess to stop and let you on', key: 'Space' });
    expect(unitPrompt(game(), unit({}, quad({ isTipped: true })))).toBe('Right the Farm 300');
  });

  it('offers no ride or seat while a job by hand is on it or the toolbox stands open by it, and E on it does nothing; the seat, the bonnet and what you hold still work (#2118)', () => {
    const u = unit({}, quad({ hasPillion: true }));
    const onJob = (o = {}) => game({ bench: { hand: { active: true, unit: u } }, ...o });
    const byBox = (o = {}) => game({ yardPick: { unit: u }, ...o });
    expect(unitPrompt(onJob(), u)).toEqual({ info: 'The Farm 300: a job by hand is on', keys: [['B', 'Stop the job']] });
    expect(unitPrompt(byBox(), u)).toEqual({ info: 'The Farm 300: pick the toolbox up to ride it', keys: [] });
    for (const g of [onJob(), byBox()]) {
      unitPress(g, u);
      expect(g.player.mount).not.toHaveBeenCalled();
    }
    // Another vehicle, or the job on another, is no matter: it is ridden as before.
    expect(normalisePrompt(unitPrompt(game({ bench: { hand: { active: true, unit: {} } }, yardPick: { unit: {} } }), u))).toMatchObject({ action: 'Ride the Farm 300' });
    // The seat, the bonnet and the bed come first, as a job needs them; and what you hold still goes on it.
    const tools = { ...game().tools, seatPrompt: () => 'Take the seat off', pressAtSeat: vi.fn(() => true) };
    const seat = onJob({ tools });
    expect(unitPrompt(seat, u)).toBe('Take the seat off');
    unitPress(seat, u);
    expect(tools.pressAtSeat).toHaveBeenCalled();
    const bonnet = byBox({ tools: { ...game().tools, bonnetPrompt: () => 'Lift the bonnet' } });
    expect(unitPrompt(bonnet, u)).toBe('Lift the bonnet');
    const leads = onJob({ leads: { held: true, ends: [] }, tools: { ...game().tools, clampLeads: vi.fn() } });
    expect(unitPrompt(leads, u)).toBe('Clamp the jump leads on the Farm 300   ·   [G] put them down');
    unitPress(leads, u);
    expect(leads.tools.clampLeads).toHaveBeenCalledWith(u.quad);
  });

  it('gets you on with Space, and asks her to stop if she is driving it; E rights a tipped one', () => {
    const g = game();
    const u = unit();
    unitGetOn(g, u);
    expect(g.player.mount).toHaveBeenCalledWith(u.quad);
    const her = { requestMount: vi.fn(), voice: { onRequest: vi.fn() } };
    const h = game({ herDriving: () => her });
    const fast = unit({}, quad({ speed: 5 }));
    unitGetOn(h, fast);
    expect(her.requestMount).toHaveBeenCalledWith(fast.quad);
    expect(her.voice.onRequest).toHaveBeenCalledWith('back');
    expect(h.player.mount).not.toHaveBeenCalled();
    const tipped = unit({}, quad({ isTipped: true }));
    unitPress(game(), tipped);
    expect(tipped.quad.rightItself).toHaveBeenCalled();
  });

  it('gets you on or in with Space and never with E, with your hands empty; E still takes the seat off; Space with her driving asks her to pull up (#2119)', () => {
    // Riding it: the prompt names Space, E does nothing, Space gets you on.
    const g = game();
    const u = unit();
    expect(normalisePrompt(unitPrompt(g, u))).toMatchObject({ action: 'Ride the Farm 300', key: 'Space' });
    unitPress(g, u);
    expect(g.player.mount).not.toHaveBeenCalled();
    unitGetOn(g, u);
    expect(g.player.mount).toHaveBeenCalledWith(u.quad);
    // On the back while she drives.
    const jess = { name: 'Jess', voice: { onRequest: vi.fn() } };
    const back = unit({}, quad({ hasPillion: true, driver: {} }));
    const h = game({ herAtTheFront: () => jess });
    expect(unitPrompt(h, back)).toEqual({ action: 'Get on the back (Jess\'s driving)', key: 'Space' });
    unitPress(h, back);
    expect(h.player.mount).not.toHaveBeenCalled();
    unitGetOn(h, back);
    expect(h.player.mount).toHaveBeenCalledWith(back.quad, 'pillion');
    // On the back of a parked one, looking at its back seat.
    const parked = quad({ hasPillion: true });
    const at = (z) => {
      const anchor = new THREE.Object3D();
      anchor.position.set(0, 1, z);
      return anchor;
    };
    parked.cameraAnchor = at(0.2);
    parked.pillionCameraAnchor = at(-0.4);
    parked.model.add(parked.cameraAnchor, parked.pillionCameraAnchor);
    const sit = unit({}, parked);
    const s = game({ interaction: { focused: { unit: sit }, focusPoint: new THREE.Vector3(0, 1, -0.45) } });
    expect(unitPrompt(s, sit)).toEqual({ action: 'Sit on the back of the Farm 300', key: 'Space' });
    unitPress(s, sit);
    expect(s.player.mount).not.toHaveBeenCalled();
    unitGetOn(s, sit);
    expect(s.player.mount).toHaveBeenCalledWith(parked, 'pillion');
    // E still takes the seat off, and Space there leaves it on and doesn't get you on.
    const tools = { ...game().tools, seatPrompt: () => ({ action: 'Take the seat off' }), pressAtSeat: vi.fn(() => true) };
    const seat = game({ tools });
    unitGetOn(seat, u);
    expect(tools.pressAtSeat).not.toHaveBeenCalled();
    expect(seat.player.mount).not.toHaveBeenCalled();
    unitPress(seat, u);
    expect(tools.pressAtSeat).toHaveBeenCalled();
    expect(seat.player.mount).not.toHaveBeenCalled();
    // Her driving it too fast to get on: Space asks her to pull up, E doesn't.
    const her = { name: 'Amy', requestMount: vi.fn(), voice: { onRequest: vi.fn() } };
    const d = game({ herDriving: () => her });
    const fast = unit({}, quad({ speed: 5 }));
    unitPress(d, fast);
    expect(her.requestMount).not.toHaveBeenCalled();
    unitGetOn(d, fast);
    expect(her.requestMount).toHaveBeenCalledWith(fast.quad);
    // A tipped one is righted with E, and Space leaves it.
    const tipped = unit({}, quad({ isTipped: true }));
    const t = game();
    unitGetOn(t, tipped);
    expect(tipped.quad.rightItself).not.toHaveBeenCalled();
    expect(t.player.mount).not.toHaveBeenCalled();
    // A job on it (#2118): Space keeps you off as E did, and its prompt stays the worked-on one.
    const j = game({ bench: { hand: { active: true, unit: u } } });
    unitGetOn(j, u);
    expect(j.player.mount).not.toHaveBeenCalled();
    expect(unitPrompt(j, u)).toEqual({ info: 'The Farm 300: a job by hand is on', keys: [['B', 'Stop the job']] });
    // What you hold comes first: with the leads in your hands Space doesn't get you on.
    const leads = game({ leads: { held: true, ends: [] } });
    unitGetOn(leads, u);
    expect(leads.player.mount).not.toHaveBeenCalled();
    // At a crank-start's crank the prompt is the crank's, with no Space on it, so Space doesn't get you on there either.
    const cranked = unit({}, quad({ crank: {}, atCrank: true }));
    const c = game({ crankPrompt: () => 'Pull the crank' });
    expect(unitPrompt(c, cranked)).toEqual({ text: 'Pull the crank' });
    unitGetOn(c, cranked);
    expect(c.player.mount).not.toHaveBeenCalled();
    // But asking her to pull up comes before what you hold, in the prompt and so in Space: the key it names does what it says.
    const asking = game({ herDriving: () => her, leads: { held: true, ends: [] } });
    her.requestMount.mockClear();
    expect(unitPrompt(asking, fast)).toEqual({ action: 'Ask Amy to stop and let you on', key: 'Space' });
    unitGetOn(asking, fast);
    expect(her.requestMount).toHaveBeenCalledWith(fast.quad);
  });

  it('pours from the can while E is held, and notes a wrong mix', () => {
    const can = { held: true, litres: 5, oil: 0, diesel: 0, water: 0, additive: 0, params: { pourRate: 2 }, take: vi.fn((l) => l) };
    const g = game({ can, mixWrongFor: () => 'premix' });
    const u = unit();
    expect(unitHold(g, u, 0.5)).toBe(true);
    expect(can.take).toHaveBeenCalledWith(1);
    expect(g.wrongMix).toBe('premix');
    expect(g.achievements.note).toHaveBeenCalledWith('fuelPoured');
    expect(unitHold(game(), u, 0.5)).toBe(false);
  });
});

describe('the girls\' jobs around what you ride (ridingJobs)', () => {
  const girl = (id, o = {}) => ({
    character: { id }, root: { position: new THREE.Vector3() }, params: {}, fsm: { is: (s) => s === 'idle' }, voice: { say: vi.fn() },
    availability: () => ({ free: true }), boardTrailer: vi.fn(() => true), leaveTrailer: vi.fn(), hold: vi.fn(), release: vi.fn(), walkTo: vi.fn(), ...o,
  });
  const cab = (kind, id, o = {}) => {
    const quad = { position: new THREE.Vector3(5, 0, 6), speed: 0, isTipped: false, engine: { isRunning: false, setIgnition: vi.fn() }, ...o };
    const slots = { left: { girl: null }, mid: { girl: null } };
    return { kind, spec: {}, unit: { id, quad }, mount: { slots, freeSlot: () => slots.left }, ride: { ask: vi.fn(), dismiss: vi.fn() } };
  };
  const game = (o = {}) => {
    const bigs = new BigFleet();
    bigs.push(cab('tor', 'tor'));
    bigs.push(cab('crag', 'crag', { rider: {} }));
    return { companions: [girl('amy'), girl('jess')], bigs, cabShelter: { isSulkCab: () => false, drop: vi.fn() }, ...o };
  };

  it('says which cabs are free to shelter in, and puts her in one', () => {
    const g = game();
    expect(cabContext(g).map(({ id, open, seats, warm }) => ({ id, open, seats, warm }))).toEqual([
      { id: 'tor', open: true, seats: 2, warm: true }, { id: 'crag', open: false, seats: 2, warm: true },
    ]);
    const amy = g.companions[0];
    expect(boardCab(g, amy, 'tor')).toBe(true);
    expect(amy.boardTrailer).toHaveBeenCalledWith(g.bigs.list[0].mount, g.bigs.list[0].mount.slots.left);
    expect(g.bigs.list[0].ride.ask).toHaveBeenCalledWith('amy');
  });

  it('gets her out again, and switches off a cab left running with nobody in it', () => {
    const g = game();
    const jess = g.companions[1];
    handleCabEvent(g, { type: 'out', girl: 'jess', cab: 'tor', reason: 'rain' });
    expect(g.bigs.list[0].ride.dismiss).toHaveBeenCalledWith('jess');
    expect(jess.leaveTrailer).toHaveBeenCalled();
    expect(jess.voice.say).toHaveBeenCalledWith('cabOut', { chance: 0.6 });
    const tor = g.bigs.list[0].unit.quad;
    tor.engine.isRunning = true;
    handleCabEvent(g, { type: 'switchOff', girl: 'jess', cab: 'tor' });
    expect(tor.engine.setIgnition).toHaveBeenCalledWith(false);
  });

  it('loads the nearest loose thing into a Tor\'s back, and lets the job go when the girl or the vehicle is not there', () => {
    const scene = new THREE.Scene();
    const can = { held: false, model: new THREE.Object3D() };
    scene.add(can.model);
    can.model.position.set(3, 0, 0);
    const model = new THREE.Object3D();
    model.updateMatrixWorld();
    const quad = { position: new THREE.Vector3(), speed: 0, model, tailgate: { want: false, open: 1 } };
    const hold = { room: { z0: -1 }, items: [], freeSpot: () => 0, load: vi.fn(), dropOut: vi.fn() };
    const tor = { kind: 'tor', unit: { id: 'tor', quad }, cargo: hold };
    const later = [];
    const amy = girl('amy', { sneakTo: (p, then) => { amy.root.position.copy(p); then(); return true; } });
    const g = {
      companions: [amy], scene, petrolCan: can, rackLoads: { onRack: () => false }, units: [tor.unit], bigs: { of: (u) => (u === tor.unit ? tor : null) },
      tidyLoad: { p: { itemRange: 10, gateWait: 1, carrySeconds: 2, closeWait: 1, jobTimeout: 30 }, finished: vi.fn() },
      later: { add: (t, f) => later.push([t, f]) },
    };
    handleTidyLoad(g, { girl: 'amy', vehicle: 'tor', mode: 'load' });
    expect(quad.tailgate.want).toBe(true);
    expect(later[0][0]).toBe(3);
    later[0][1]();
    expect(hold.load).toHaveBeenCalledWith(can);
    later[1][1]();
    expect(quad.tailgate.want).toBe(false); // shut again, as it was
    expect(g.tidyLoad.finished).toHaveBeenCalledTimes(1);
    handleTidyLoad(g, { girl: 'amy', vehicle: 'nothing', mode: 'load' });
    handleTidyLoad(g, { girl: 'jess', vehicle: 'tor', mode: 'load' });
    expect(g.tidyLoad.finished).toHaveBeenCalledTimes(3);
  });

  it('tells the tidying and the guide what they need, with no trailer behind you', () => {
    const g = game({ riddenUnit: null, rackLoads: { onRack: () => false }, tidyLoad: { p: { itemRange: 10 } }, scene: new THREE.Scene() });
    expect(tidyLoadContext(g)).toEqual({ vehicles: [], girls: [{ id: 'amy', x: 0, z: 0, free: true, weight: 0 }, { id: 'jess', x: 0, z: 0, free: true, weight: 0 }] });
    const h = {
      ...g, camera: new THREE.PerspectiveCamera(), trailer: { hitched: false }, tipTrailer: { hitched: false }, sprayer: { hitched: false }, harrows: { hitched: false },
    };
    const ctx = trailerGuideContext(h, { quad: { forwardSpeed: -1, steer: 0, params: { maxSteerDeg: 30 } } });
    expect(ctx).toMatchObject({ hitched: false, speed: -1, angle: 0, jammed: false, limit: 1, steer: 0 });
    handleTrailerGuide(h, { type: 'done', girl: 'amy', why: 'finished' });
    expect(g.companions[0].release).toHaveBeenCalledWith('trailerGuide');
    expect(g.companions[0].voice.say).toHaveBeenCalledWith('guideDone', { chance: 1 });
  });
});
