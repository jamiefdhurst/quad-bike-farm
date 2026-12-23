import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { addCars, arriveInCar, describeArrival } from '../src/farm/arrivalHost.ts';
import { setUpCarsDay, CarsHost, CAB_KINDS } from '../src/npc/carsHost.ts';
import { setUpJumps, setUpContests, tuneContests, addRecordsReading, addConeTidy } from '../src/npc/contestsHost.ts';
import { RacesHost } from '../src/npc/racesHost.ts';
import { TimedRunsHost } from '../src/npc/timedRunsHost.ts';
import { CONE_ASK_MESSAGE } from '../src/npc/coneCourse.ts';
import { PadHost } from '../src/input/padHost.ts';
import { getTuningGroups } from '../src/core/tuning.ts';
import { CAR_KINDS } from '../src/npc/carGo.ts';
import { VAUCLAIR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { formatValue } from '../src/world/records.ts';
import { formatChallenge } from '../src/world/challenges.ts';

// The contests', the cars' and the pad's parts of game.ts's load and the methods that served them (#1890, the last line): each on a stand-in
// game. What a seed deals is pinned to what main's own code dealt before the move (seed 99 gives both girls a lift, 4242 neither).

beforeAll(() => {
  globalThis.location ??= { search: '' }; // the load reads ?nogirls= (npc/leftOut.ts)
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null }); // the line-up bays' sleepers are drawn on a canvas
});

const point = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);

/** A girl with what the hosts ask of her. */
function girl(id, extra = {}) {
  return {
    character: { id },
    name: id === 'amy' ? 'Amy' : 'Jess',
    params: { driveConfidence: 0.5 },
    root: { position: point(), visible: true },
    voice: { say: vi.fn(() => true), whichOf: vi.fn() },
    fsm: { is: () => false, data: null },
    memory: { note: vi.fn() },
    availability: () => ({ free: true, canRemark: true }),
    mayRide: () => true,
    canDrive: () => true,
    takenByOther: () => false,
    requestDrive: vi.fn(),
    hold: vi.fn(),
    release: vi.fn(),
    ...extra,
  };
}

describe('the cars in the load (farm/arrivalHost.ts)', () => {
  const standIn = (seed) => {
    const list = [];
    return { seed, world: { layout: LAYOUT }, bigs: { list, push: (e) => list.push(e) }, addCab: vi.fn((at, spec) => ({ at, spec, quad: {} })) };
  };

  it('deals the morning as before, and leaves at home the car of each girl who came with you', () => {
    const g = standIn(4);
    addCars(g);
    expect(g.arrivalDeal).toEqual({ lift: ['jess', 'amy'], sit: {}, follow: { jess: 2.909015370765701, amy: 4.610603995621204 }, running: [] });
    expect([...g.carsAway].sort()).toEqual(['finch', 'griffin']);
    expect(g.bigs.list.map((l) => [l.kind, !!l.unit, l.car])).toEqual([['finch', false, true], ['griffin', false, true], ['vauclair', true, true]]);
    expect(g.addCab).toHaveBeenCalledOnce();
    expect(g.addCab.mock.calls[0][1]).toBe(VAUCLAIR_SPEC);
  });

  it('builds every car on a day nobody came with you', () => {
    const g = standIn(4242);
    addCars(g);
    expect(g.arrivalDeal.lift).toEqual([]);
    expect(g.arrivalDeal.sit).toEqual({ amy: 36.10123924165964, jess: 48.705714516341686 });
    expect(g.carsAway).toEqual([]);
    expect(g.addCab).toHaveBeenCalledTimes(3);
    expect(g.arrivalParams.oneLiftChance).toBeGreaterThan(0);
  });

  it('sits you in yours and each girl you gave a lift beside you, and starts the morning', () => {
    const slots = { driver: { name: 'driver' }, left: { name: 'left' }, rearLeft: { name: 'rearLeft' } };
    const mine = { kind: 'vauclair', car: true, spec: { owner: 'you' }, unit: { quad: { position: point(5, 5), engine: { runWarm: vi.fn() }, belts: { buckledIn: vi.fn() } } }, mount: { slots }, ride: { ask: vi.fn() } };
    const amy = girl('amy', { rig: { settle: vi.fn() }, sitInNow: vi.fn(() => true) });
    const jess = girl('jess', { rig: { settle: vi.fn() }, sitInNow: vi.fn(() => true) });
    const g = {
      world: { layout: LAYOUT }, bigs: { first: () => mine, cabs: () => [mine] }, companions: [amy, jess], drivingTest: { away: false },
      arrivalDeal: { lift: ['jess', 'amy'], sit: {}, follow: { jess: 1, amy: 2 }, running: [] }, carsHost: { startTestMorning: vi.fn() }, mount: vi.fn(),
    };
    expect(describeArrival(g)).toBe('you did not arrive in your car today');
    arriveInCar(g);
    expect(g.mount).toHaveBeenCalledWith(mine.unit);
    expect(mine.unit.quad.engine.runWarm).toHaveBeenCalledOnce();
    expect(g.carsHost.startTestMorning).toHaveBeenCalledOnce();
    expect(jess.sitInNow).toHaveBeenCalledWith(mine.mount, slots.left);
    expect(amy.sitInNow).toHaveBeenCalledWith(mine.mount, slots.rearLeft);
    expect(mine.ride.ask.mock.calls.map((c) => c[0])).toEqual(['amy', 'jess']);
    expect(g.arrival.done).toBe(false);
    expect(describeArrival(g)).not.toBe('you did not arrive in your car today');
  });
});

describe('the goes, the cars, the L plates and the test in the load (npc/carsHost.ts)', () => {
  it('deals each from its own stream, as before', () => {
    const g = { seed: 4242, farmSeed: 777, farm: { day: 3 } };
    setUpCarsDay(g);
    expect(g.carGo.random()).toBe(0.38792261434718966);
    expect(g.tractorGo.random()).toBe(0.31794015131890774);
    expect(g.lPlates.random()).toBe(0.3550449113827199);
    expect(g.drivingTest.random()).toBe(0.9745199272874743);
    expect(Object.keys(g.borrowing)).toEqual(CAR_KINDS);
    expect(g.borrowing.finch.p).toBe(g.carGo.p);
    expect(g.homeKinds).toEqual({});
    expect(g.carsHost).toBeInstanceOf(CarsHost);
    for (const k of ['tractorDrive', 'tractorStartParams', 'noviceParams', 'utvDrive', 'cabDrive']) expect(g[k], k).toBeTypeOf('object');
  });

  it('counts the cars and yours among the cabs', () => {
    expect(CAB_KINDS).toEqual(['tor', 'crag', ...CAR_KINDS, 'vauclair']);
  });

  const fleet = (entries) => ({
    get: (x) => entries.find((e) => e.kind === x || e.unit?.id === x),
    first: (k) => entries.find((e) => e.kind === k),
    of: (q) => entries.find((e) => e.unit?.quad === q),
    unitOf: (x) => entries.find((e) => e.kind === x || e.unit?.id === x)?.unit ?? null,
    allOf: (kinds) => entries.filter((e) => e.unit && kinds.includes(e.kind)),
  });
  const quad = (extra = {}) => ({ position: point(), speed: 0, ...extra });

  it('says a Tor is free only while nobody is in it or going to it, and lets her take the wheel with you sat beside', () => {
    const tor = { kind: 'tor', spec: {}, unit: { id: 'tor', quad: quad() }, mount: {} };
    const jess = girl('jess');
    const host = new CarsHost({ bigs: fleet([tor]), companions: [jess], tractorFree: () => true });
    expect(host.goFree('tor')).toBe(true);
    expect(host.goKindOf(tor.unit.quad)).toBe('tor');
    tor.unit.quad.passenger = {};
    expect(host.goFree('tor')).toBe(false);
    expect(host.driveFree('tor')).toBe(true);
    Object.assign(jess, { quad: tor.unit.quad, fsm: { is: (s) => s === 'driving' } });
    expect(host.driveFree('tor')).toBe(false);
  });

  it('starts a go on her own car on the car clock, and on anything else on the tractor go clock', () => {
    const finch = { kind: 'finch', spec: { owner: 'amy', car: true }, unit: { id: 'finch', quad: quad() } };
    const tor = { kind: 'tor', spec: {}, unit: { id: 'tor', quad: quad() } };
    const g = { bigs: fleet([finch, tor]), tractorSeen: {}, carGo: { started: vi.fn() }, tractorGo: { started: vi.fn() } };
    const host = new CarsHost(g);
    const amy = girl('amy');
    host.startGo(amy, 'finch');
    expect(g.carGo.started).toHaveBeenCalledWith('amy');
    expect(amy.requestDrive).toHaveBeenCalledWith(finch.unit.quad);
    host.startGo(amy, 'tor');
    expect(g.tractorGo.started).toHaveBeenCalledWith('amy');
    expect(g.tractorSeen.amy.vehicle).toBe('tor');
  });

  it('brings Amy back from her test passed, with favour, and has Jess say so after', () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const g = {
      companions: [amy, jess], hayLater: [], hud: { toast: vi.fn() }, dayEvents: { add: vi.fn() }, favour: { add: vi.fn() }, achievements: { note: vi.fn() },
      drivingTest: { p: { passFavour: 7 } }, bigs: fleet([]), world: { layout: LAYOUT, heightAt: () => 1 },
    };
    new CarsHost(g).handleDrivingTestEvent({ type: 'passed', fails: 1 });
    expect(amy.release).toHaveBeenCalledWith('drivingTest');
    expect(amy.root.position.x).toBeCloseTo(LAYOUT.cars.finch.x + 2.5);
    expect(g.favour.add).toHaveBeenCalledWith('amy', 7);
    expect(g.dayEvents.add).toHaveBeenCalledWith('passedTest', { fails: 1 });
    expect(amy.voice.say).toHaveBeenCalledWith('testPassed', { force: true });
    expect(g.hayLater).toEqual([{ left: 5, girl: jess, key: 'jessTestPassed' }]);
    expect(g.hud.toast).toHaveBeenCalledWith('Amy passed her driving test');
  });

  it('answers a knock on the window by revving, for her blip', () => {
    const jess = girl('jess', { quad: {} });
    const g = { sulking: { p: { revSeconds: 3 }, knock: () => ({ kind: 'rev' }) }, favour: { mood: () => 'fine' }, hud: { toast: vi.fn() } };
    new CarsHost(g).knockOnWindow(jess);
    expect(g.sulkRev).toEqual({ quad: jess.quad, left: 3 });
    expect(jess.voice.say).toHaveBeenCalledWith('sulkAnswer', { force: true });
  });

  it('finds her own car for lunch only while it is parked', () => {
    const finch = { kind: 'finch', spec: {}, unit: { id: 'finch', quad: quad() } };
    const host = new CarsHost({ bigs: fleet([finch]) });
    expect(host.lunchCar('amy')).toBe(finch.unit.quad);
    finch.unit.quad.speed = 2;
    expect(host.lunchCar('amy')).toBeNull();
    expect(host.lunchCar('you')).toBeNull();
  });

  it('keeps a spot inside the field she is in, facing what she lights', () => {
    const fields = { areaOf: () => 'yard', clampToArea: () => ({ x: 1, z: 0 }) };
    const host = new CarsHost({ world: { fields } });
    expect(host.clampedSpot({ x: 9, z: 0 }, { x: 1, z: 5 })).toEqual({ x: 1, z: 0, yaw: 0 });
    expect(new CarsHost({ world: { fields: { areaOf: () => 'out' } } }).clampedSpot({ x: 9, z: 0 }, { x: 0, z: 0 })).toEqual({ x: 9, z: 0 });
  });

  it('says what it lacks when the game has not got it', () => {
    expect(() => new CarsHost({}).goKindOf({})).toThrow(/bigs/);
  });
});

describe('the contests in the load (npc/contestsHost.ts)', () => {
  const standIn = (quarry = null) => ({
    scene: new THREE.Scene(), seed: 4242, farm: { day: 3 },
    world: { track: new Track(LAYOUT.trackPoints), layout: LAYOUT, fields: { quarry }, heightAt: () => 0 },
  });

  it('deals the hill climb and the cone course from their own streams, as before, and builds the hosts', () => {
    const g = standIn();
    setUpContests(g);
    expect(g.hillClimb.random()).toBe(0.34843158395960927);
    expect(g.coneCourse.random()).toBe(0.7615598004776984);
    expect(g.coneField.p).toBe(g.coneCourse.p);
    expect(g.pitClimb).toBeNull();
    expect(g.scene.children).toContain(g.coneProxy);
    expect(g.coneKnocking).toBe(false);
    expect(g.ranToday.size).toBe(0);
    expect(g.coldRun.p ?? g.challengeParams).toBeTruthy();
    expect(g.racesHost).toBeInstanceOf(RacesHost);
    expect(g.timedRuns).toBeInstanceOf(TimedRunsHost);
    for (const k of ['convoy', 'race', 'drag', 'records', 'challenges', 'cleanWatch', 'lineUpBays', 'climbGates', 'coneGates']) expect(g[k], k).toBeTruthy();
  });

  it('builds the pit climb when the farm has a gravel pit', () => {
    const g = standIn({ climb: LAYOUT.hill.climb });
    setUpContests(g);
    expect(g.pitClimb).toBeTruthy();
    expect(g.pitGates.length).toBeGreaterThan(1);
  });

  it('registers the contests\' tuning in the Tune tab\'s old order', () => {
    tuneContests({ race: { p: {} }, drag: { p: {} }, convoy: { p: {} }, doughnutWatch: { p: {} } });
    expect(getTuningGroups().slice(-4).map((t) => t.name)).toEqual(['Racing', 'Drag race', 'Follow the leader', 'Doughnuts']);
  });

  it('hands the girls the jump\'s and the doughnuts\' numbers, and asks the races whether her line is clear only once they are built', () => {
    const amy = girl('amy');
    const g = { seed: 1, companions: [amy] };
    setUpJumps(g);
    expect(amy.doughnutParams).toBe(g.doughnutWatch.p);
    expect(amy.jumpParams).toBe(g.jumpWatch.p);
    expect(amy.jumpClear({ length: 5 }, { runUp: 10 })).toBe(false);
    g.racesHost = { jumpLineClear: vi.fn(() => true) };
    expect(amy.jumpClear({ length: 5 }, { runUp: 10 })).toBe(true);
    expect(g.racesHost.jumpLineClear).toHaveBeenCalledWith(amy, { length: 5 }, { runUp: 10 });
  });

  it('offers to stand the cones up only when some are down and no run is on, and reads the records up close', () => {
    const added = [];
    const g = {
      interaction: { add: (e) => added.push(e) }, coneProxy: {}, coneField: { downCount: 2 }, coneCourse: { active: false }, player: { isRiding: false },
      standCones: vi.fn(), jobBoardView: { recordsProxy: {}, recordsPrompt: () => 'Read the records', open: vi.fn() },
    };
    addRecordsReading(g);
    addConeTidy(g);
    const [records, cones] = added;
    expect(records.prompt()).toBe('Read the records');
    records.interact();
    expect(g.jobBoardView.open).toHaveBeenCalledOnce();
    expect(cones.isAvailable()).toBe(true);
    g.coneCourse.active = true;
    expect(cones.isAvailable()).toBe(false);
    cones.interact();
    expect(g.standCones).toHaveBeenCalledOnce();
  });
});

describe('the races (npc/racesHost.ts)', () => {
  const track = new Track(LAYOUT.trackPoints);
  const standIn = (extra = {}) => {
    const amy = girl('amy');
    const jess = girl('jess');
    const units = [{ id: 'q1', quad: { position: point(), forwardSpeed: 0, yaw: 0, engine: { isRunning: true }, bog: { stuck: false } } }, { id: 'q2', quad: { position: point(50, 50), forwardSpeed: 0, yaw: 0, engine: { isRunning: true }, bog: { stuck: false } } }];
    const g = {
      companions: [amy, jess], girlUnits: units, player: { position: point(500, 500) }, raceStart: 0.1,
      world: { layout: LAYOUT, heights: { puddles: [] }, track, bogHazards: () => [] },
      race: { p: { routeSpacing: 10, hazardMargin: 1.4, nearLine: 12, gridSpacing: 3, cruiseBase: 8, cruiseConfidence: 4, cruiseSpread: 1, throttle: 0.9, keepRidingChance: 0.5 }, active: false, phase: 'idle', picks: null, go: vi.fn(), grid: vi.fn(), finish: vi.fn(), abort: vi.fn() },
      drag: { p: { nearStrip: 10, gridBack: 6 }, active: false, phase: 'idle', grid: vi.fn(), abort: vi.fn(), blipping: vi.fn(), cancel: vi.fn() },
      convoy: { passFailed: vi.fn() }, fallingOut: { active: false }, ownership: { claims: {} }, asking: null,
      hud: { toast: vi.fn() }, later: { add: (s, fn) => fn() }, dayEvents: { add: vi.fn() }, achievements: { note: vi.fn() },
      askGirls: vi.fn(), askedGirls: () => [], askedOptions: () => ({}), sendToDrive: vi.fn(), noteRecord: vi.fn(), noteOutcome: vi.fn(), noteFriction: vi.fn(), herOn: () => null,
      ...extra,
    };
    return { g, amy, jess, units, host: new RacesHost(g, 4242) };
  };

  it('knows you are at the start line, and asks the girls for a race from there', () => {
    const { g, host, units } = standIn();
    const line = track.sample(g.raceStart);
    units[0].quad.position.set(line.x, 0, line.z);
    expect(host.raceYou(units[0])).toEqual({ riding: 'q1', near: true, still: true });
    expect(host.raceYou(null).riding).toBeNull();
    host.askForRace(units[0]);
    expect(g.askGirls).toHaveBeenCalledWith('race');
    host.askForRace(units[1]);
    expect(g.hud.toast).toHaveBeenCalledWith('Ride up to the start line by the yard first', 2);
  });

  it('sends each girl round the lap on her side of the grid, at a pace from the game\'s seed', () => {
    const { g, host, amy, jess } = standIn();
    host.handleRaceEvent({ type: 'invite', challenger: 'jess', other: 'amy', youIn: false, picks: { jess: 'q1', amy: 'q2' } });
    expect(jess.voice.say).toHaveBeenCalledWith('raceInvite', { force: true });
    expect(amy.voice.say).toHaveBeenCalledWith('raceAccept', { force: true });
    const [[toJess, quad, { race }], [toAmy]] = g.sendToDrive.mock.calls;
    expect([toJess, toAmy]).toEqual([jess, amy]);
    expect(quad).toBe(g.girlUnits[0].quad);
    expect(race.gridIndex).toBe(1);
    expect(race.route.length).toBeGreaterThan(8);
    const again = standIn();
    again.host.handleRaceEvent({ type: 'invite', challenger: 'jess', other: 'amy', youIn: false, picks: { jess: 'q1', amy: 'q2' } });
    expect(again.g.sendToDrive.mock.calls[0][2].race.cruise).toBe(race.cruise); // the same seed, the same pace
    race.onFinish();
    expect(g.race.finish).toHaveBeenCalledWith('jess');
  });

  it('puts your win on the board and the result in the girls\' memories and the day', () => {
    const { g, host } = standIn();
    g.race.picks = { you: 'q1' };
    host.handleRaceEvent({ type: 'finish', girl: 'you', place: 1, time: 61 });
    expect(g.noteRecord).toHaveBeenCalledWith('lap', 'you', 61, 'q1');
    expect(g.hud.toast).toHaveBeenCalledWith('You won!', 3);
    expect(g.achievements.note).toHaveBeenCalledWith('raceWins');
    host.handleRaceEvent({ type: 'result', winner: 'jess', loser: 'amy' });
    expect(g.raceResult).toEqual({ winner: 'jess', loser: 'amy' });
    expect(g.noteOutcome).toHaveBeenCalledWith('amy', 'raceLost');
    expect(g.noteFriction).toHaveBeenCalledWith('race', 'amy');
  });

  it('calls a drag challenge off with nobody to challenge, and pulls up beside you to make one', () => {
    const { g, host, jess, units } = standIn();
    host.dragApproach({ girl: 'jess', pick: 'q2' }, null);
    expect(g.drag.cancel).toHaveBeenCalledWith([], true);
    host.dragApproach({ girl: 'jess', pick: 'q2' }, units[0]);
    const [quad, { race }] = jess.requestDrive.mock.calls[0];
    expect(quad).toBe(units[1].quad);
    expect(race.route).toEqual([{ x: -3.2, z: 0 }]);
    expect(host.dragYou(units[0]).riding).toBe('q1');
    expect(host.dragRoute(0)).toHaveLength(3);
  });

  it('starts follow the leader with one leading and the other following her, and is busy while a race is on', () => {
    const { g, host, amy, jess } = standIn();
    host.handleConvoyEvent({ type: 'invite', leader: 'amy', follower: 'jess', picks: { amy: 'q1', jess: 'q2' } });
    expect(amy.requestDrive).toHaveBeenCalledWith(g.girlUnits[0].quad, { convoyLead: true });
    expect(jess.requestDrive.mock.calls[0][1].followWho()).toBe(g.girlUnits[0].quad);
    expect(host.convoyContext(null).busy).toBe(false);
    g.race.active = true;
    expect(host.convoyContext(null).busy).toBe(true);
  });

  it('keeps her off the ramp while something stands on the line, and eases a girl on the grid onto her spot', () => {
    const { g, host, amy } = standIn();
    const ramp = { x: 0, z: 10, yaw: 0, length: 6 };
    expect(host.jumpLineClear(amy, ramp, { runUp: 20 })).toBe(false); // the first quad stands in the run-up
    g.girlUnits[0].quad.position.set(200, 0, 0);
    g.girlUnits[1].quad.position.set(200, 0, 0);
    g.companions[1].root.position.set(200, 0, 0);
    expect(host.jumpLineClear(amy, ramp, { runUp: 20 })).toBe(true);
    const q = { position: point(1, 0), forwardSpeed: 0, yaw: 0, placeAt: vi.fn() };
    Object.assign(amy, { quad: q, drive: { phase: 'grid', race: { route: [{ x: 9, z: 9 }, { x: 0, z: 0 }], gridIndex: 1, assistYaw: 0.5 } } });
    g.race.phase = 'gather';
    host.helpOnGrid(0.1);
    expect(q.placeAt).toHaveBeenCalledOnce();
    expect(q.placeAt.mock.calls[0][0]).toBeCloseTo(0.75);
  });
});

describe('the timed runs and the board (npc/timedRunsHost.ts)', () => {
  const standIn = (extra = {}) => {
    const amy = girl('amy');
    const jess = girl('jess');
    const units = [{ id: 'q1', engine: { isRunning: false }, quad: { position: point(), yaw: 0, speed: 0 } }];
    const gate = { x: 0, z: 0, tx: 0, tz: 1 };
    const run = () => ({ active: false, p: { nearStart: 5, cruise: 6, cruiseJess: 7, cruiseAmy: 5 }, arm: vi.fn(), stand: vi.fn(), go: vi.fn(), grid: vi.fn(), abort: vi.fn(), knocksOnPurpose: () => true });
    const g = {
      companions: [amy, jess], girlUnits: units,
      world: { layout: { hill: { lane: { x: 0, z: 0 }, stream: { z: 0 } } }, fields: { route: () => [{ x: 1, z: 1 }, { x: 2, z: 2 }] } },
      records: { submit: vi.fn(() => ({ record: true })) }, challenges: { submit: vi.fn(() => ({ best: true })), lines: () => [{ label: 'Cold start', text: '1:00' }] },
      challengeParams: { coldMin: 3, coldLimit: 120 }, coldRun: { active: false, time: 0, total: 0, left: new Set(), cancel: vi.fn(), start: vi.fn(() => false) },
      ranToday: new Set(), lineUpBays: { bays: [] }, jobBoardView: { refresh: vi.fn() }, hillClimb: run(), climbGates: [gate, gate], pitClimb: null,
      coneCourse: run(), coneField: { standUp: vi.fn() }, coneGates: [gate, gate], coneKnocking: false,
      race: { active: false, p: { keepRidingChance: 0.5 } }, drag: { active: false }, fallingOut: { active: false }, daylight: { darkness: 0 },
      ownership: { claims: {} }, asking: null, hud: { toast: vi.fn() }, achievements: { note: vi.fn() },
      askGirls: vi.fn(), askedGirls: () => [], askedOptions: () => ({}), sendToDrive: vi.fn(),
      ...extra,
    };
    return { g, amy, jess, host: new TimedRunsHost(g, 4242) };
  };

  it('tells you of a record you set and puts it on the board', () => {
    const { g, host } = standIn();
    host.noteRecord('lap', 'you', 61.2, 'q1');
    expect(g.jobBoardView.refresh).toHaveBeenCalledOnce();
    expect(g.achievements.note).toHaveBeenCalledWith('records');
    expect(g.hud.toast).toHaveBeenCalledWith(`New record on the board: Lap of the track, ${formatValue('lap', 61.2)}`, 4);
  });

  it('asks for your run round the cones: stands them up, arms the course, asks the girls and says what to ride (#831)', () => {
    const { g, host } = standIn();
    host.askForCones();
    expect(g.coneField.standUp).toHaveBeenCalledOnce();
    expect(g.coneCourse.arm).toHaveBeenCalledOnce();
    expect(g.askGirls).toHaveBeenCalledWith('cones');
    expect(g.hud.toast).toHaveBeenCalledWith(CONE_ASK_MESSAGE, 5);
    expect(CONE_ASK_MESSAGE).toMatch(/green START.*numbered gates in order.*blue FINISH/);
  });

  it('has the girl remember how it went for her', () => {
    const { host, amy } = standIn();
    host.noteOutcome('amy', 'raceWon');
    expect(amy.memory.note).toHaveBeenCalledWith('raceWon', amy.params);
    host.noteOutcome('you', 'raceWon'); // you have no memory to note it in
  });

  it('says why the cold start cannot run, and what the challenges stand at', () => {
    const { g, host } = standIn();
    host.startColdStart();
    expect(g.coldRun.start).toHaveBeenCalledWith(['q1']);
    expect(g.hud.toast.mock.calls[0][0]).toBe('Cold start: only 1 quad is cold, it needs 3. They have been run today');
    expect(host.describeChallenges()).toBe('Cold start: 1:00. 1 quads are cold');
  });

  it('puts a challenge on the board with a girl\'s word on it', () => {
    const { g, host, amy } = standIn();
    host.finishChallenge('lineUp', 80);
    expect(g.challenges.submit).toHaveBeenCalledWith('lineUp', 80);
    expect(g.jobBoardView.refresh).toHaveBeenCalledOnce();
    expect(g.hud.toast).toHaveBeenCalledWith(`Line-up: ${formatChallenge('lineUp', 80)}. Your best!`, 4);
    expect(amy.voice.say).toHaveBeenCalledWith('challengeBest', { force: true });
  });

  it('stands the climb down with nobody to run it, and sends her to the cones and through the gates', () => {
    const { g, host, jess } = standIn();
    host.startHillClimb({ girl: 'nobody', pick: 'q1' });
    expect(g.hillClimb.stand).toHaveBeenCalledOnce();
    host.startHillClimb({ girl: 'jess', pick: 'q1' });
    expect(jess.voice.say).toHaveBeenCalledWith('climbOff', { force: true });
    const [who, quad, { race }] = g.sendToDrive.mock.calls[0];
    expect([who, quad]).toEqual([jess, g.girlUnits[0].quad]);
    expect(race.route.slice(0, 2)).toEqual([{ x: 1, z: 1 }, { x: 0, z: 9 }]); // the way there, then down the lane and over the ford
    expect(race.cruise).toBe(6 + 3 * 0.5);
  });

  it('has Jess run the cones to knock them, at her own pace', () => {
    const { g, host, jess } = standIn();
    host.startConeCourse({ girl: 'jess', pick: 'q1' });
    expect(g.coneKnocking).toBe(true);
    expect(g.coneField.standUp).toHaveBeenCalledOnce();
    expect(jess.voice.say).toHaveBeenCalledWith('coneKnock', { force: true });
    expect(g.sendToDrive.mock.calls[0][2].race.cruise).toBe(7 + 0.5);
  });

  it('is busy for a climb while the cones are run, and says it is dark unless asked', () => {
    const { g, host } = standIn();
    g.coneCourse.active = true;
    expect(host.climbContext(null).busy).toBe(true);
    expect(host.climbContext(null, 'cones').busy).toBe(false);
    g.daylight.darkness = 0.9;
    expect(host.climbContext(null).dark).toBe(true);
    g.asking = { kind: 'climb' };
    expect(host.climbContext(null).dark).toBe(false);
  });
});

describe('the gamepad (input/padHost.ts)', () => {
  const standIn = (extra = {}) => ({
    hud: { bucketOpen: false }, menu: { isOpen: false }, player: { isRiding: false, seat: null },
    input: { padPlaying: true, pointerLocked: false, poll: vi.fn(() => ({ radial: 'r', start: true })), requestPointerLock: vi.fn(), exitPointerLock: vi.fn() },
    radialPad: { update: vi.fn() }, card: { playable: true }, audioHub: { unlock: vi.fn() },
    isPaused: () => false, closeMenu: vi.fn(), startFromPad: vi.fn(), pauseFromPad: vi.fn(),
    ...extra,
  });

  it('says what the buttons mean: paused, a menu, the saddle or on foot', () => {
    const g = standIn();
    const pad = new PadHost(g);
    expect(pad.context()).toEqual({ mode: 'foot', bucketOpen: false });
    g.notebook = { isOpen: true };
    expect(pad.context()).toEqual({ mode: 'menu', menu: 'notebook' });
    g.menu.isOpen = true;
    expect(pad.context()).toEqual({ mode: 'menu', menu: 'wheel' });
    g.isPaused = () => true;
    expect(pad.context()).toEqual({ mode: 'paused' });
  });

  it('pauses through the game\'s own pause, so the frame report can stand one in', () => {
    const g = standIn();
    new PadHost(g).poll(0.016);
    expect(g.radialPad.update).toHaveBeenCalledWith('r');
    expect(g.pauseFromPad).toHaveBeenCalledOnce();
    expect(g.startFromPad).not.toHaveBeenCalled();
  });

  it('pauses: the card back and the wheel shut when the mouse is not held', () => {
    const g = standIn();
    new PadHost(g).pause();
    expect(g.input.padPlaying).toBe(false);
    expect(g.closeMenu).toHaveBeenCalledOnce();
  });
});
