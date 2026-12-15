import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { arrivalFeature } from '../src/farm/arrivalFeature.ts';
import { goingHomeFeature } from '../src/npc/goingHomeFeature.ts';
import { yourCarFeature } from '../src/npc/yourCarFeature.ts';
import { carsFeature } from '../src/npc/carsFeature.ts';
import { lPlatesFeature } from '../src/npc/lPlatesFeature.ts';
import { drivingTestFeature } from '../src/npc/drivingTestFeature.ts';
import { pushStartFeature } from '../src/npc/pushStartFeature.ts';
import { passengerFeature } from '../src/npc/passengerFeature.ts';
import { rideOfferFeature } from '../src/npc/rideOfferFeature.ts';
import { askAlongFeature } from '../src/npc/askAlongFeature.ts';
import { pillionCoachFeature } from '../src/npc/pillionCoachFeature.ts';
import { lessonsFeature } from '../src/npc/lessonsFeature.ts';
import { DEFAULT_CAR_GO_PARAMS } from '../src/npc/carGo.js';
import { DEFAULT_GOING_HOME_PARAMS, goneBeyond } from '../src/npc/goingHome.js';
import { LAYOUT } from '../src/world/layout.js';

// The plate is drawn on a canvas, which these tests haven't got: where it is shown is what is checked.
vi.mock('../src/vehicle/lPlateModel.js', () => ({ LPlateSet: class { showOn = vi.fn(); } }));

// Coming, going, the cars and riding with the girls as features on the list (#1890), each on a stand-in game that holds it to its needs. The
// logic each drives (when a girl gets out, how a lesson is judged) has its own tests; these check what the feature does with what it says.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as these features see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, ...more } = {}) {
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state), data: null },
    root: { position: at(x, z), visible: true },
    voice: { say: vi.fn(() => 'a line') },
    availability: () => ({ free: true, settled: false }),
    leaveTrailer: vi.fn(),
    release: vi.fn(),
    quad: null,
    onHayRide: false,
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null) => ({ dt, ridden, input: {}, auto: true });
const engine = (more = {}) => ({ isRunning: true, events: [], setIgnition: vi.fn(), ...more });
const car = (x = 0, more = {}) => ({ position: at(x), speed: 0, engine: engine(), ...more });
/** One of the big vehicles: a car with seats (its mount) and who is asked to ride in it. */
const entry = (owner, quad = car()) => ({ unit: { id: owner ?? 'car', quad }, spec: { owner }, mount: { seats: owner }, ride: { dismiss: vi.fn() } });
/** game.bigs over these entries, by kind. */
const bigsOf = (byKind) => ({
  first: (k) => byKind[k],
  cabs: () => Object.values(byKind),
  unitOf: (k) => byKind[k]?.unit ?? null,
  mountOf: (k) => byKind[k]?.mount ?? null,
});
/** Runs a feature on its stand-in game for `seconds`, `dt` at a time. */
const run = (feature, host, seconds, dt = 0.1, ridden = null) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) feature.update(host, frame(dt, ridden));
};

describe('the morning\'s arrival (updateArrival)', () => {
  it('counts who is sat in which car, and lets each out when her time comes: her own switched off, a lift with thanks', () => {
    const mine = entry('you');
    const finch = entry('amy');
    const amy = girl('amy', { state: 'onTrailer', onHayRide: true, trailer: finch.mount, traSlot: { name: 'driver' } });
    const jess = girl('jess', { state: 'onTrailer', onHayRide: true, trailer: mine.mount, traSlot: { name: 'back' } });
    let seen = null;
    const arrival = { done: false, update: (dt, ctx) => ((seen = ctx), [{ girl: 'amy', from: 'own' }, { girl: 'jess', from: 'lift' }]) };
    const game = standInGame(arrivalFeature, { arrival, bigs: bigsOf({ vauclair: mine, finch }), companions: [amy, jess], riddenUnit: mine.unit });
    arrivalFeature.update(arrivalFeature.setup(game), frame());
    expect(seen.youIn).toBe(true);
    expect([...seen.seated].sort()).toEqual(['amy', 'jess']);
    expect(finch.unit.quad.engine.setIgnition).toHaveBeenCalledWith(false);
    expect(said(amy)).toEqual([]);
    expect(said(jess)).toEqual(['liftThanks']);
    expect(finch.ride.dismiss).toHaveBeenCalledWith('amy');
    expect(mine.ride.dismiss).toHaveBeenCalledWith('jess');
    expect(amy.leaveTrailer).toHaveBeenCalled();
    expect(jess.leaveTrailer).toHaveBeenCalled();
  });

  it('does nothing on a morning you did not arrive in your car, or once everyone is out', () => {
    const update = vi.fn(() => []);
    const game = standInGame(arrivalFeature, { arrival: null, bigs: bigsOf({}), companions: [], riddenUnit: null });
    const h = arrivalFeature.setup(game);
    arrivalFeature.update(h, frame());
    game.arrival = { done: true, update };
    arrivalFeature.update(h, frame());
    expect(update).not.toHaveBeenCalled();
  });
});

describe('going home (updateGoingHome)', () => {
  /** A stand-in leaving with Jess getting a lift home in your car. */
  function leaving(events) {
    const mine = entry('you');
    const jess = girl('jess', { state: 'onTrailer', onHayRide: true, trailer: mine.mount });
    const goingHome = { active: true, p: {}, girls: { jess: { how: 'lift', state: 'going' } }, gone: vi.fn(), setOff: vi.fn(), update: vi.fn(() => events) };
    const gate = { set: vi.fn() };
    const game = standInGame(goingHomeFeature, {
      goingHome, companions: [jess], bigs: bigsOf({ vauclair: mine }), homeKinds: {}, homeVia: {}, world: { layout: {} },
      trafficHost: { gate: () => gate, blockers: () => ['a tractor'] }, driveHome: vi.fn(), girlGone: vi.fn(), finishCallingIt: vi.fn(),
    });
    return { game, goingHome, gate, jess };
  }

  it('counts a girl sat in your car gone, and once all have gone lets them go, opens the lane and brings up the card', () => {
    const { game, goingHome, gate, jess } = leaving([{ type: 'done' }]);
    goingHomeFeature.update(goingHomeFeature.setup(game), frame());
    expect(goingHome.gone).toHaveBeenCalledWith('jess');
    expect(jess.release).toHaveBeenCalledWith('goingHome');
    expect(gate.set).toHaveBeenCalledWith(false, ['a tractor']);
    expect(game.finishCallingIt).toHaveBeenCalled();
  });

  it('has Amy tut, sends a girl stood about again and gives up on one, and does nothing when nobody is leaving', () => {
    const { game, goingHome, jess } = leaving([{ type: 'tut', girl: 'jess' }, { type: 'again', girl: 'jess' }, { type: 'giveUp', girl: 'jess' }]);
    const h = goingHomeFeature.setup(game);
    goingHomeFeature.update(h, frame());
    expect(said(jess)).toEqual(['carJessFast']);
    expect(game.driveHome).toHaveBeenCalledWith(jess);
    expect(game.girlGone).toHaveBeenCalledWith('jess', { gaveUp: true });
    goingHome.active = false;
    goingHomeFeature.update(h, frame());
    expect(goingHome.update).toHaveBeenCalledTimes(1);
  });

  it('sees a girl driving home set off, and counts her gone once her car is past the end of the lane', () => {
    const p = { ...DEFAULT_GOING_HOME_PARAMS };
    const finch = entry('amy', car(0, { speed: 2 }));
    const goingHome = { active: true, p, girls: { amy: { how: 'drive', state: 'going' } }, gone: vi.fn(), setOff: vi.fn(), update: () => [] };
    const game = standInGame(goingHomeFeature, {
      goingHome, companions: [girl('amy')], bigs: bigsOf({ finch }), homeKinds: { amy: 'finch' }, homeVia: { amy: 'lane' }, world: { layout: LAYOUT },
      driveHome: vi.fn(), girlGone: vi.fn(), finishCallingIt: vi.fn(),
    });
    const h = goingHomeFeature.setup(game);
    goingHomeFeature.update(h, frame());
    expect(goingHome.setOff).toHaveBeenCalledWith('amy');
    expect(game.girlGone).not.toHaveBeenCalled();
    const away = goneBeyond(LAYOUT, p, 'lane');
    finch.unit.quad.position = at(away.x + 5, away.z);
    goingHomeFeature.update(h, frame());
    expect(game.girlGone).toHaveBeenCalledWith('amy');
  });

  it('puts its numbers in the Tune tab', () => {
    const { game, goingHome } = leaving([]);
    expect(goingHomeFeature.tuning(goingHomeFeature.setup(game))[0]).toMatchObject({ name: 'Going home', params: goingHome.p });
  });
});

describe('your car (updateYourCar)', () => {
  it('has a girl sat in it with you say something about it a while into the drive, and starts again on the next drive', () => {
    const mine = entry('you', car(0, { speed: 10 }));
    const amy = girl('amy', { state: 'onTrailer', onHayRide: true, trailer: mine.mount });
    const game = standInGame(yourCarFeature, { bigs: bigsOf({ vauclair: mine }), companions: [amy], riddenUnit: mine.unit, seed: 7 });
    const h = yourCarFeature.setup(game);
    run(yourCarFeature, h, 19);
    expect(said(amy)).toEqual([]);
    expect(h.remarkIn).toBeGreaterThan(0);
    run(yourCarFeature, h, 42);
    expect(said(amy)).toEqual(['yourCarRide']);
    expect(h.remarkIn).toBeGreaterThanOrEqual(60 - 1);
    amy.onHayRide = false;
    yourCarFeature.update(h, frame());
    expect(h.remarkIn).toBeNull();
  });

  it('says nothing while you are not driving it, or crawling', () => {
    const mine = entry('you', car(0, { speed: 2 }));
    const amy = girl('amy', { state: 'onTrailer', onHayRide: true, trailer: mine.mount });
    const game = standInGame(yourCarFeature, { bigs: bigsOf({ vauclair: mine }), companions: [amy], riddenUnit: mine.unit, seed: 7 });
    const h = yourCarFeature.setup(game);
    run(yourCarFeature, h, 200, 1);
    game.riddenUnit = null;
    mine.unit.quad.speed = 10;
    run(yourCarFeature, h, 200, 1);
    expect(said(amy)).toEqual([]);
    expect(h.remarkIn).toBeNull();
  });
});

describe('the girls\' cars (updateCars)', () => {
  /** Jess's Griffin and Amy's Finch, with what borrowing each says. */
  function cars({ events = [], ridden = null } = {}) {
    const finch = entry('amy', car(0, { faults: { levels: { a: 0.5, b: 0 } }, bog: { stuck: false } }));
    const griffin = entry('jess', car(5, { faults: { levels: {} }, bog: { stuck: true } }));
    const amy = girl('amy', { x: 200 });
    const jess = girl('jess');
    const seenBy = {};
    const borrowing = {
      finch: { update: vi.fn((s) => ((seenBy.finch = s), events)) },
      griffin: { update: vi.fn((s) => ((seenBy.griffin = s), [])) },
    };
    const carGo = { p: { ...DEFAULT_CAR_GO_PARAMS }, update: vi.fn() };
    const favour = { add: vi.fn() };
    const game = standInGame(carsFeature, { carGo, bigs: bigsOf({ finch, griffin }), companions: [amy, jess], riddenUnit: ridden, borrowing, favour });
    return { game, finch, griffin, amy, jess, seenBy, carGo, favour };
  }

  it('runs the go clock, tells each owner\'s borrowing what she can see, and acts on what she minds', () => {
    const { game, finch, amy, seenBy, carGo, favour } = cars({ events: [{ type: 'taken', favour: -2 }, { type: 'back', damaged: true, favour: -1 }] });
    game.riddenUnit = finch.unit;
    carsFeature.update(carsFeature.setup(game), frame());
    expect(carGo.update).toHaveBeenCalledWith(0.1);
    expect(seenBy.finch).toEqual({ driving: true, herIn: false, sees: false, faults: 1, bogged: false });
    expect(seenBy.griffin).toMatchObject({ driving: false, sees: true, faults: 0, bogged: true });
    expect(favour.add.mock.calls).toEqual([['amy', -2], ['amy', -1]]);
    expect(said(amy)).toEqual(['carTaken', 'carBackDamaged']);
  });

  it('has Amy beside you mind it fast and stalled, and Jess mind it slow after a while', () => {
    const { game, finch, griffin, amy, jess } = cars();
    amy.onHayRide = true;
    amy.trailer = finch.mount;
    jess.onHayRide = true;
    jess.trailer = griffin.mount;
    const h = carsFeature.setup(game);
    game.riddenUnit = finch.unit;
    Object.assign(finch.unit.quad, { speed: 20 });
    finch.unit.quad.engine.events = [{ type: 'stalled' }];
    carsFeature.update(h, frame());
    expect(said(amy)).toEqual(['carStalled', 'carTooFast']);
    game.riddenUnit = griffin.unit;
    griffin.unit.quad.speed = 4;
    run(carsFeature, h, 20, 0.5);
    expect(said(jess)).toEqual([]);
    run(carsFeature, h, 1, 0.5);
    expect(said(jess)).toEqual(['carTooSlow']);
    expect(carsFeature.tuning(h)[0]).toMatchObject({ name: 'Their cars', params: game.carGo.p });
  });
});

describe('the L plates (updateLPlates)', () => {
  it('acts on what the plates say, and shows them on Amy\'s quad or the tractor', () => {
    const amy = girl('amy', { claimedSpec: 'red' });
    const red = { id: 'red', quad: { bodyRoot: { name: 'red quad' } } };
    const tractor = { quad: { bodyRoot: { name: 'tractor' } } };
    const lPlates = { p: {}, where: 'quad', update: vi.fn(() => [{ type: 'jessTape' }]) };
    const handleLPlateEvent = vi.fn();
    let ctx = { amyFree: true };
    const game = standInGame(lPlatesFeature, {
      lPlates, companions: [amy], girlUnits: [red], bigs: { unitOf: (k) => (k === 'tractor' ? tractor : null) }, lPlatesContext: () => ctx, handleLPlateEvent,
    });
    const h = lPlatesFeature.setup(game);
    lPlatesFeature.update(h, frame());
    expect(lPlates.update).toHaveBeenCalledWith(0.1, ctx);
    expect(handleLPlateEvent).toHaveBeenCalledWith({ type: 'jessTape' });
    expect(h.plateSet.showOn).toHaveBeenLastCalledWith(red.quad.bodyRoot, 'quad');
    lPlates.where = 'tractor';
    lPlatesFeature.update(h, frame());
    expect(h.plateSet.showOn).toHaveBeenLastCalledWith(tractor.quad.bodyRoot, 'tractor');
    lPlates.where = null;
    lPlatesFeature.update(h, frame());
    expect(h.plateSet.showOn).toHaveBeenLastCalledWith(null, 'quad');
    ctx = null;
    lPlatesFeature.update(h, frame());
    expect(lPlates.update).toHaveBeenCalledTimes(3);
  });
});

describe('Amy\'s driving test (updateDrivingTest)', () => {
  it('tells the test whether you are sat beside her in the Finch, acts on what it says, and takes the plates off once she has passed', () => {
    const plate = { name: 'finchLPlate', visible: true };
    const other = { name: 'door', visible: true };
    const finchQuad = { passenger: {}, bodyRoot: { traverse: vi.fn((fn) => [plate, other].forEach(fn)) } };
    const amy = girl('amy', { state: 'driving', quad: finchQuad });
    let seen = null;
    const drivingTest = { p: {}, passed: false, update: vi.fn((dt, ctx) => ((seen = ctx), [{ type: 'practice' }])) };
    const handleDrivingTestEvent = vi.fn();
    const game = standInGame(drivingTestFeature, {
      companions: [amy], farm: { day: 3 }, daylight: { hour: 10 }, bigs: { first: (k) => (k === 'finch' ? { unit: { quad: finchQuad } } : undefined) },
      player: { isRiding: true, vehicle: finchQuad }, skills: { levels: { amy: { choke: 1, mud: 0 } } }, drivingTest, handleDrivingTestEvent,
    });
    const h = drivingTestFeature.setup(game);
    drivingTestFeature.update(h, frame());
    expect(seen).toEqual({ day: 3, hour: 10, besideHer: true, skill: 0.5 });
    expect(handleDrivingTestEvent).toHaveBeenCalledWith({ type: 'practice' });
    expect(plate.visible).toBe(true);
    drivingTest.passed = true;
    game.player.isRiding = false;
    drivingTestFeature.update(h, frame());
    expect(seen.besideHer).toBe(false);
    expect(plate.visible).toBe(false);
    expect(other.visible).toBe(true);
    drivingTestFeature.update(h, frame());
    expect(finchQuad.bodyRoot.traverse).toHaveBeenCalledTimes(1);
  });

  it('waits for Amy', () => {
    const drivingTest = { p: {}, update: vi.fn(() => []) };
    const game = standInGame(drivingTestFeature, { companions: [girl('jess')], drivingTest });
    drivingTestFeature.update(drivingTestFeature.setup(game), frame());
    expect(drivingTest.update).not.toHaveBeenCalled();
  });
});

describe('a push start (updatePushStart)', () => {
  it('has the girl pushing say each step once, and notes a bump start that caught', () => {
    const jess = girl('jess', { pushEvents: ['start', 'now', 'caught', 'tired'] });
    const quad = car(0, { engine: engine({ caughtBy: 'roll', events: [{ type: 'caught' }] }) });
    const achievements = { note: vi.fn() };
    const discoveries = { learn: vi.fn() };
    const game = standInGame(pushStartFeature, { riddenUnit: { quad }, achievements, discoveries, companions: [jess] });
    const h = pushStartFeature.setup(game);
    pushStartFeature.update(h, frame());
    pushStartFeature.update(h, frame());
    expect(said(jess)).toEqual(['pushStart', 'pushNow', 'pushCaught', 'pushTired']);
    expect(jess.pushEvents).toEqual([]);
    expect(achievements.note).toHaveBeenCalledWith('bumpStart');
    expect(discoveries.learn).toHaveBeenCalledWith('bumpStart');
  });
});

describe('on the back (updatePassenger)', () => {
  function onTheBack(plan, her = girl('amy')) {
    const quad = { speed: 0, passenger: 'you', setRider: vi.fn() };
    const game = standInGame(passengerFeature, {
      boardUnit: { quad }, player: { seat: 'pillion' }, passengerPlan: plan, passengerHer: her, input: 'keys', getOffBack: vi.fn(() => true),
    });
    return { game, quad, h: passengerFeature.setup(game) };
  }

  it('lets you off once she has stopped', () => {
    const { game, quad, h } = onTheBack('off');
    quad.speed = 1;
    passengerFeature.update(h, frame());
    expect(game.getOffBack).not.toHaveBeenCalled();
    quad.speed = 0;
    passengerFeature.update(h, frame());
    expect(game.getOffBack).toHaveBeenCalled();
    expect(game.passengerPlan).toBeNull();
  });

  it('swaps: she gets off the front to hop on the back, and you slide forward once she is off', () => {
    const amy = girl('amy', { state: 'driving', stopDriving: vi.fn(), requestMount: vi.fn() });
    const { game, quad, h } = onTheBack('swap', amy);
    passengerFeature.update(h, frame());
    expect(amy.stopDriving).toHaveBeenCalledWith('off', expect.any(Function));
    amy.stopDriving.mock.calls[0][1]();
    expect(amy.requestMount).toHaveBeenCalledWith(quad);
    expect(game.passengerPlan).toBe('swap');
    amy.fsm.is = (...s) => s.includes('mounting');
    passengerFeature.update(h, frame());
    expect(quad.passenger).toBeNull();
    expect(game.player.seat).toBe('rider');
    expect(quad.setRider).toHaveBeenCalledWith(game.player, 'keys');
    expect(game.passengerPlan).toBeNull();
  });
});

describe('sat on the back waiting (updateRideOffer)', () => {
  it('has a free girl come and offer you a ride after a while, and nobody again until she is done and rested', () => {
    const quad = { position: at(0), speed: 0 };
    const params = { offerRideWaitMin: 5, offerRideWaitMax: 5, offerRideRestMin: 30, offerRideRestMax: 30 };
    const amy = girl('amy', { x: 10, params, canOfferRide: () => true, offerRide: vi.fn() });
    const game = standInGame(rideOfferFeature, {
      companions: [amy], boardUnit: { quad }, player: { seat: 'pillion' }, menu: { isOpen: false }, favour: { offerWeight: () => 1 }, herOn: () => null,
    });
    const h = rideOfferFeature.setup(game);
    run(rideOfferFeature, h, 4.9);
    expect(amy.offerRide).not.toHaveBeenCalled();
    run(rideOfferFeature, h, 0.2);
    expect(amy.offerRide).toHaveBeenCalledWith(quad);
    expect(h.offeredBy).toBe(amy);
    amy.fsm.is = (...s) => s.includes('driving');
    run(rideOfferFeature, h, 10);
    amy.fsm.is = (...s) => s.includes('idle');
    run(rideOfferFeature, h, 29);
    expect(h.offeredBy).toBeNull();
    expect(amy.offerRide).toHaveBeenCalledTimes(1);
  });

  it('does not wait with you on a moving quad, with the wheel open or something asked for, and needs a girl', () => {
    const quad = { position: at(0), speed: 0 };
    const params = { offerRideWaitMin: 1, offerRideWaitMax: 1, offerRideRestMin: 1, offerRideRestMax: 1 };
    const amy = girl('amy', { params, canOfferRide: () => true, offerRide: vi.fn() });
    const game = standInGame(rideOfferFeature, {
      companions: [amy], boardUnit: { quad }, player: { seat: 'pillion' }, menu: { isOpen: true }, passengerPlan: null, favour: { offerWeight: () => 1 }, herOn: () => null,
    });
    const h = rideOfferFeature.setup(game);
    run(rideOfferFeature, h, 5);
    game.menu.isOpen = false;
    game.passengerPlan = 'off';
    run(rideOfferFeature, h, 5);
    expect(amy.offerRide).not.toHaveBeenCalled();
    const none = standInGame(rideOfferFeature, { companions: [] });
    const nh = rideOfferFeature.setup(none);
    rideOfferFeature.update(nh, frame());
    expect(nh.offer).toBeNull();
  });
});

describe('asking you along (updateAskAlong)', () => {
  it('answers an ask that ran out as a no, sends a girl who sulked alone after all, and drops an ask when she is given something else', () => {
    const amy = girl('amy');
    const jess = girl('jess', { state: 'walking' });
    const go = { alone: vi.fn() };
    const pending = new Set(['jess']);
    const askAlong = {
      p: {},
      update: vi.fn(() => [{ type: 'lapsed', girl: 'jess' }, { type: 'later', girl: 'amy' }]),
      pendingFor: (id) => pending.has(id),
      cancel: vi.fn((id) => pending.delete(id)),
    };
    const askGo = { amy: go, jess: { alone: vi.fn() } };
    const game = standInGame(askAlongFeature, { askAlong, companions: [amy, jess], askGo, answerAsk: vi.fn(), startAsked: vi.fn() });
    askAlongFeature.update(askAlongFeature.setup(game), frame());
    expect(game.answerAsk).toHaveBeenCalledWith(jess, false);
    expect(said(amy)).toEqual(['askLater']);
    expect(game.startAsked).toHaveBeenCalledWith(amy, go, go.alone);
    expect(askAlong.cancel).toHaveBeenCalledWith('jess');
    expect(jess.release).toHaveBeenCalledWith('askAlong');
    expect(askGo).toEqual({});
  });
});

describe('a girl coaching the other (updatePillionCoach)', () => {
  it('has the girl on the back of the one driving give her advice, and it teaches her', () => {
    const quad = {};
    const jess = girl('jess', { state: 'driving', quad, drive: { done: false, phase: 'go', coachable: () => ['choke'] } });
    const amy = girl('amy', { state: 'seated', quad, seatKind: 'pillion' });
    let seen = null;
    const pillionCoach = { p: {}, update: vi.fn((dt, share) => ((seen = share), share ? [{ key: 'chokeOff' }] : [])) };
    const game = standInGame(pillionCoachFeature, { companions: [jess, amy], pillionCoach, applyCoaching: vi.fn() });
    const h = pillionCoachFeature.setup(game);
    pillionCoachFeature.update(h, frame());
    expect(seen).toMatchObject({ coach: 'amy', driver: 'jess', moments: ['choke'] });
    expect(said(amy)).toEqual(['coachGive_chokeOff']);
    expect(game.applyCoaching).toHaveBeenCalledWith(jess, 'chokeOff', false);
    amy.seatKind = 'bench';
    pillionCoachFeature.update(h, frame());
    expect(seen).toBeNull();
    expect(game.applyCoaching).toHaveBeenCalledTimes(1);
  });
});

describe('driving lessons (updateLessons)', () => {
  it('judges a lesson on the manual you ride with who can teach you, and acts on what it says', () => {
    let seen = null;
    const lessons = { p: {}, update: vi.fn((dt, ctx) => ((seen = ctx), [{ type: 'begin', girl: 'amy' }])) };
    const game = standInGame(lessonsFeature, { lessons, lessonGirls: (r) => (r ? ['amy'] : []), handleLessonEvent: vi.fn() });
    const h = lessonsFeature.setup(game);
    const quad = {
      manual: true, drivetrain: { gear: 2, pedal: 0.5, clutch: 1 }, throttle: 0.3, forwardSpeed: 4, climb: 0.1,
      engine: { isRunning: true, rpm: 3000, params: { idleRpmWarm: 1000, maxRpm: 5000 } },
    };
    lessonsFeature.update(h, frame(0.1, { quad }));
    expect(seen).toEqual({ girls: ['amy'], sample: { running: true, gear: 2, pedal: 0.5, clutch: 1, throttle: 0.3, speed: 4, climb: 0.1, revs: 0.5 } });
    expect(game.handleLessonEvent).toHaveBeenCalledWith({ type: 'begin', girl: 'amy' });
    lessonsFeature.update(h, frame(0.1, { quad: { ...quad, manual: false } }));
    expect(seen.sample).toBeNull();
    lessonsFeature.update(h, frame());
    expect(seen).toEqual({ girls: [], sample: null });
  });
});
