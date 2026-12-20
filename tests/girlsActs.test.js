// The girls' acts moved out of game.ts (#1890): falling out and making up, the pair, the romance, the dares, warming hands, the head start,
// sitting on it while it warms, practising, places, requests and lessons, pranks, nicking a quad, conkers and helmets (npc/rowActs.ts,
// romanceActs.ts, dareActs.ts, warmActs.ts, talkActs.ts, prankActs.ts, helmetActs.ts), each on a stand-in game.

import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as rows from '../src/npc/rowActs.ts';
import * as romance from '../src/npc/romanceActs.ts';
import * as dares from '../src/npc/dareActs.ts';
import * as warm from '../src/npc/warmActs.ts';
import * as talk from '../src/npc/talkActs.ts';
import * as prankActs from '../src/npc/prankActs.ts';
import * as helmetActs from '../src/npc/helmetActs.ts';
import { DEFAULT_PLACE_PARAMS } from '../src/npc/places.ts';
import { chances } from '../src/core/random.ts';

/** A girl, as the acts reach her: her states, where she stands, her voice and what she can be asked to do. */
function girl(id, o = {}) {
  const c = {
    character: { id }, name: id[0].toUpperCase() + id.slice(1), state: 'idle', heading: 0,
    fsm: { is: (...s) => s.includes(c.state), data: null },
    root: { position: new THREE.Vector3(o.x ?? 0, 0, o.z ?? 0), localToWorld: (v) => v.clone() },
    voice: { said: [], say(key) { this.said.push(key); }, favourite: o.favourite ?? null },
    params: { pairWeight: 1, tagWeight: 2, dareWeight: 3 }, intent: { current: null }, quad: null,
    free: true, canRemark: true,
    availability() { return { free: c.free, canRemark: c.canRemark, why: 'busy' }; },
    others: () => [],
    standWith: vi.fn(), tagAlong: vi.fn(), hold: vi.fn(), release: vi.fn(), endCarry: vi.fn(), putDownCarry: vi.fn(),
    startCarry: vi.fn(() => true), sneakTo: vi.fn((at, arrived) => { c.arrived = arrived; return true; }),
    canDrive: () => true, takenByOther: () => false, mayRide: () => true, canRidePillion: () => true,
    requestDrive: vi.fn(), requestMount: vi.fn(), requestStart: vi.fn(), startFromSeat: vi.fn(), requestStandBeside: vi.fn(),
    interrupt: vi.fn(), leaveTrailer: vi.fn(), goWarm: vi.fn(() => true), stopWarming: vi.fn(),
    ...o,
  };
  return c;
}

/** A quad nobody is on, parked. */
function unit(id, o = {}) {
  const u = { id };
  u.quad = {
    position: new THREE.Vector3(o.x ?? 2, 0, 0), speed: 0, isTipped: false, rider: null, driver: null, passenger: null, isGhostRiding: false,
    hasPillion: true, choke: 0, unit: u, engine: { isRunning: !!o.running }, faults: { hasClutch: o.clutch ?? true },
  };
  return u;
}

const later = () => {
  const due = [];
  return { due, add: (s, fn) => due.push(fn), run() { while (due.length) due.shift()(); } };
};

describe('falling out and making up', () => {
  const rowGame = (o = {}) => {
    const amy = girl('amy', { favourite: 'red' });
    const jess = girl('jess', { x: 1 });
    amy.others = () => [jess];
    jess.others = () => [amy];
    return {
      amy, jess, companions: [amy, jess], girlUnits: [unit('red')], riddenUnit: null,
      fallingOut: { active: true, elapsed: 5, fault: 'jess', p: { sideFavour: 2 }, add: vi.fn(() => ({ type: 'fellOut', kind: 'race', fault: 'jess' })), wantsToTell: () => false, sideWith: () => true, nudge: vi.fn(() => null), end: vi.fn() },
      fallingOutEvents: [], dayEvents: { add: vi.fn() }, sulking: { fellOut: vi.fn() }, race: { stand: vi.fn() }, convoy: { stand: vi.fn() },
      makeUp: { cancel: vi.fn(), offered: vi.fn(() => true) }, mugs: { make: () => new THREE.Object3D(), remove: vi.fn() }, pair: { p: { near: 1 } },
      favour: { add: vi.fn() }, later: later(), herOn: () => null,
      ...o,
    };
  };

  it('notes friction only with a girl to blame, or for digs, and raises the row for the banter and the day', () => {
    const g = rowGame();
    rows.noteFriction(g, 'race', 'you');
    expect(g.fallingOut.add).not.toHaveBeenCalled();
    rows.noteFriction(g, 'race', 'jess');
    expect(g.fallingOut.add).toHaveBeenCalledWith('race', 'jess');
    expect(g.fallingOutEvents).toEqual([{ when: 'fellOut', edge: true, roles: { kind: 'race', fault: 'jess' } }]);
    expect(g.sulking.fellOut).toHaveBeenCalledWith('race', 'jess', ['amy', 'jess']);
    expect(g.race.stand).toHaveBeenCalled();
    rows.handleFallingOut(g, { type: 'madeUp', sorry: 'amy' });
    expect(g.dayEvents.add).toHaveBeenLastCalledWith('madeUp');
  });

  it('tells making up whose own quad is spare to give', () => {
    const ctx = rows.makeUpContext(rowGame());
    expect(ctx.girls.map((g) => g.quad)).toEqual(['red', null]);
    expect(ctx.since).toBe(5);
  });

  it('walks a mug of tea over, and her friend takes it and the row ends', () => {
    const g = rowGame();
    rows.handleMakeUp(g, { girl: 'amy', friend: 'jess', how: 'tea' });
    expect(g.amy.startCarry).toHaveBeenCalled();
    g.amy.arrived();
    expect(g.amy.voice.said).toEqual(['makeUpTea']);
    g.later.run();
    expect(g.jess.voice.said).toEqual(['makeUpTaken']);
    expect(g.fallingOut.end).toHaveBeenCalled();
    expect(g.jess.startCarry).toHaveBeenCalled(); // the mug changes hands
  });

  it('gives up and cancels when her friend has gone', () => {
    const g = rowGame();
    rows.handleMakeUp(g, { girl: 'amy', friend: 'nobody', how: 'tea' });
    expect(g.makeUp.cancel).toHaveBeenCalledWith('amy');
  });

  it('offers your side or making it up on the wheel while they are fallen out', () => {
    const g = rowGame();
    const [side, makeUp] = rows.fallingOutWheelOptions(g, g.amy);
    side.run();
    expect(g.favour.add).toHaveBeenCalledWith('amy', 2);
    expect(g.favour.add).toHaveBeenCalledWith('jess', -2);
    makeUp.run();
    expect(g.amy.voice.said).toEqual(['sideThanks', 'nudged']);
    g.fallingOut.active = false;
    expect(rows.fallingOutWheelOptions(g, g.amy)).toEqual([]);
  });

  it('pairs them up or has one tag along, and says which for the panel', () => {
    const g = rowGame();
    expect(rows.pairContext(g).girls[1]).toMatchObject({ id: 'jess', x: 1, pairWeight: 1, tagWeight: 2, settled: true });
    rows.handlePairEvent(g, { type: 'pairUp', girl: 'amy', friend: 'jess' });
    expect(g.amy.standWith).toHaveBeenCalledWith(g.jess, g.pair.p);
    rows.handlePairEvent(g, { type: 'tag', girl: 'jess', friend: 'amy', side: 'left' });
    expect(g.jess.tagAlong).toHaveBeenCalledWith(g.amy, 'left', g.pair.p);
    expect(rows.pairState(g, 'amy')).toBe('no');
    g.amy.pairFacing = 1;
    expect(rows.pairState(g, 'amy')).toBe('stood with Jess');
  });
});

describe('the romance', () => {
  const romanceGame = () => {
    const amy = girl('amy', { favourite: 'red' });
    const jess = girl('jess');
    return {
      amy, jess, seed: 3, companions: [amy, jess], girlUnits: [unit('red', { running: true })],
      player: { position: new THREE.Vector3(), isRiding: false, moveEnabled: true, lookEnabled: true },
      menu: { isOpen: false }, race: { active: false }, drag: { active: false }, recalling: false, tryst: null,
      favour: { scores: { amy: 9, jess: 1 }, mood: (id) => (id === 'amy' ? 'favoured' : 'fine'), add: vi.fn(), lock: vi.fn() },
      fallingOut: { active: false },
      romance: { p: { settleAt: 0.5, lockScore: 8 }, pendingFor: vi.fn(() => ({ kind: 'barn' })), cancel: vi.fn(), decline: vi.fn(), accept: vi.fn(), complete: () => ({ type: 'lockedIn' }) },
      hud: { toast: vi.fn(), setFade: vi.fn() }, later: later(), herOn: () => null, onHerQuad: () => false, closeMenu: vi.fn(),
    };
  };

  it('reads her score, her favourite quad and whether you are free', () => {
    const ctx = romance.romanceContext(romanceGame());
    expect(ctx.youFree).toBe(true);
    expect(ctx.girls[0]).toMatchObject({ id: 'amy', score: 9, favoured: true, quadOk: true });
    expect(ctx.girls[1].quadOk).toBe(false);
  });

  it('asks you round the back, or to her quad, which she gets on', () => {
    const g = romanceGame();
    expect(romance.handleRomanceEvent(g, { type: 'invite', girl: 'amy', kind: 'quad' })).toBe(true);
    expect(g.amy.voice.said).toEqual(['inviteQuad']);
    expect(g.amy.requestMount).toHaveBeenCalledWith(g.girlUnits[0].quad); // it was running already
    expect(romance.handleRomanceEvent(g, { type: 'invite', girl: 'jess', kind: 'quad' })).toBe(false); // she has no favourite to sit on
    expect(g.romance.cancel).toHaveBeenCalledWith('jess');
  });

  it('starts and ends the scene, locking her in and her friend sulking', () => {
    const g = romanceGame();
    const [yes, no] = romance.romanceWheelOptions(g, g.amy);
    expect(no.label).toBe('Not now');
    yes.run();
    expect(g.tryst.girl).toBe(g.amy);
    expect(g.player.moveEnabled).toBe(false);
    expect(romance.romanceWheelOptions(g, g.amy)).toEqual([]); // not while it plays
    romance.endTryst(g, g.amy, 'barn');
    expect(g.tryst).toBe(null);
    expect(g.favour.lock).toHaveBeenCalledWith('amy', 8);
    g.later.run();
    expect(g.jess.voice.said).toEqual(['sulkLockedOut']);
  });
});

describe('the dares', () => {
  const dareGame = () => {
    const jess = girl('jess');
    const amy = girl('amy', { x: 5 });
    return {
      jess, amy, seed: 9, world: { layout: { jumpRamp: {} } }, fence: null, units: [{ model: 'tz65' }],
      player: { position: { x: 0, z: 0 } }, companions: [amy, jess],
      dares: { active: false, p: { favourWin: 3, favourAmy: 1 }, describe: () => 'a dare on', begin: (id, kind) => ({ type: 'dared', girl: id, kind }), cancel: vi.fn() },
      hud: { toast: vi.fn() }, favour: { add: vi.fn() }, achievements: { note: vi.fn() },
    };
  };

  it('dares what this farm has, and none it has not', () => {
    const g = dareGame();
    expect(dares.dareKinds(g)).toEqual(['ramp', 'ford', 'bank']);
    expect(dares.daresContext(g).girls[0]).toMatchObject({ id: 'amy', distance: 5, weight: 3 });
    dares.startDare(g, 'jess', 'fence');
    expect(g.hud.toast).toHaveBeenCalledWith(expect.stringContaining('There is nothing to'));
    dares.startDare(g, 'jess', 'ford');
    expect(g.jess.voice.said).toEqual(['dareFord']);
    dares.startDare(g, 'jess'); // one of the farm's, picked
    expect(g.jess.voice.said[1]).toMatch(/^dare(Ramp|Ford|Bank)$/);
  });

  it('cheers a dare done, pays the favour and notes it, and Amy remarks if she is near', () => {
    const g = dareGame();
    dares.handleDare(g, { type: 'done', girl: 'jess', kind: 'ramp' });
    expect(g.favour.add).toHaveBeenCalledWith('jess', 3);
    expect(g.favour.add).toHaveBeenCalledWith('amy', 1);
    expect(g.achievements.note).toHaveBeenCalledWith('dareRamp');
    expect(g.amy.voice.said).toEqual(['dareAmyRamp']);
    dares.handleDare(g, { type: 'dared', girl: 'nobody', kind: 'ramp' });
    expect(g.dares.cancel).toHaveBeenCalled();
  });
});

describe('warming up and practising', () => {
  const warmGame = () => {
    const amy = girl('amy', { claimedSpec: 'red' });
    const jess = girl('jess');
    return {
      amy, jess, companions: [amy, jess], girlUnits: [unit('red', { running: true, x: 3 }), unit('blue', { x: 9 })],
      player: { position: new THREE.Vector3(), isRiding: false }, weather: { warmth: -1 }, menu: { isOpen: false }, recalling: false,
      favour: { mood: () => 'fine' }, warming: { p: {} }, skills: { level: () => 0.4 },
      warmSit: { begin: vi.fn(), drop: vi.fn() }, warmSitQuads: new Map(),
      practising: { p: { goRange: 6 }, drop: vi.fn(), has: () => false, take: (o) => o }, practiseQuads: new Map(),
      bigs: { rideOf: () => ({ dismiss: vi.fn() }) }, herOn: () => null, boardCab: vi.fn(() => true), warmUpFor: vi.fn(),
    };
  };

  it('finds the idling quads to warm her hands at, and sends her to one', () => {
    const g = warmGame();
    expect(warm.warmingContext(g).quads.map((q) => q.idling)).toEqual([true, false]);
    warm.handleWarmingEvent(g, { type: 'go', girl: 'amy', spec: 'red' });
    expect(g.amy.goWarm).toHaveBeenCalledWith(g.girlUnits[0].quad);
    expect(g.amy.voice.said).toEqual(['warmGo']);
    warm.handleWarmingEvent(g, { type: 'leave', girl: 'amy', off: true });
    expect(g.amy.stopWarming).toHaveBeenCalled();
  });

  it('gives the head start the startable quads and warms yours, or starts her own', () => {
    const g = warmGame();
    const ctx = warm.headStartContext(g);
    expect(ctx.quads.map((q) => q.startable)).toEqual([false, true]);
    expect(ctx.girls[0].own).toBe('red');
    warm.handleHeadStartEvent(g, { type: 'warmFor', girl: 'amy', spec: 'blue' });
    expect(g.warmUpFor).toHaveBeenCalledWith(g.amy, g.girlUnits[1]);
    warm.handleHeadStartEvent(g, { type: 'snub', girl: 'jess', spec: 'blue' });
    expect(g.jess.requestStart).toHaveBeenCalledWith(g.girlUnits[1].quad);
    expect(g.jess.voice.said).toEqual(['snubGo']);
  });

  it('sits on the back of a running one while it warms, and climbs into a cab and starts it there', () => {
    const g = warmGame();
    warm.warmSitGo(g, g.amy, g.girlUnits[0], { back: true });
    expect(g.amy.requestMount).toHaveBeenCalledWith(g.girlUnits[0].quad);
    expect(g.warmSitQuads.get('amy')).toBe(g.girlUnits[0].quad);
    warm.warmSitGo(g, g.jess, g.girlUnits[1], { cab: 'tor' });
    expect(g.boardCab).toHaveBeenCalledWith(g.jess, 'tor', { passenger: true });
    expect(g.jess.startFromSeat).toHaveBeenCalled();
  });

  it('practises on the nearest parked manual within reach, and drops it if there is none', () => {
    const g = warmGame();
    expect(warm.practiseUnitFor(g, g.jess)?.id).toBe('red');
    expect(warm.practiseContext(g).girls[0]).toMatchObject({ id: 'amy', free: true, unit: 'red', level: 0.4 });
    expect(warm.practiseNow(g, g.jess)).toBe(true);
    expect(g.practiseQuads.get('jess')).toBe(g.girlUnits[0].quad);
    expect(g.jess.voice.said).toEqual(['practiseGo']);
    expect(warm.practiseUnitFor(g, g.amy)).toBe(null); // the one in reach is taken
    warm.handlePractiseGo(g, { girl: 'amy', unit: 'none' });
    expect(g.practising.drop).toHaveBeenCalledWith('amy');
  });
});

describe('places, favours, coaching, lessons and the quads', () => {
  const talkGame = () => {
    const amy = girl('amy', { favourite: 'red', selfEvents: [], content: { buzz: 0.3 }, chance: chances(1, 'test'), goRest: vi.fn(() => true), leaveRest: vi.fn((then) => then?.()), currentSpot: () => null });
    const jess = girl('jess', { x: 2, selfEvents: [], content: { buzz: 0.6 }, chance: chances(1, 'test'), goRest: vi.fn(() => false), leaveRest: vi.fn(), currentSpot: () => null });
    amy.others = () => [jess];
    jess.others = () => [amy];
    const red = Object.assign(unit('red'), { spec: { id: 'red' } });
    return {
      amy, jess, seed: 4, companions: [amy, jess], girlUnits: [red],
      weather: { name: 'sunny', rain: 0 }, daylight: { darkness: 0 }, places: { p: { ...DEFAULT_PLACE_PARAMS } }, restSpots: [{ id: 'bale', kind: 'bale' }],
      favour: { add: vi.fn(), mood: () => 'favoured' },
      requests: { p: { doneFavour: 2, ignoredFavour: -1 }, openFor: (id) => (id === 'amy' ? { kind: 'wash' } : null), grudge: () => ({ kind: 'can' }) },
      skills: { p: { taughtFavour: 1, nagFavour: -1 }, coach: vi.fn(() => 'taught') },
      lessons: { p: { passFavour: 2, graduateFavour: 5 }, graduated: {}, offers: () => [{ girl: 'amy', key: 'lesson' }, { girl: 'jess' }], take: (o) => ({ type: 'begin', girl: o.girl }) },
      talkFloor: { left: 0 }, banter: null, gossip: { busy: false }, menu: { isOpen: false },
      hud: { toast: vi.fn() }, achievements: { note: vi.fn() }, later: later(), sunWarmth: () => 0.8,
    };
  };

  it('reads the places and sends her in from the rain, or leaves her be when she cannot get there', () => {
    const g = talkGame();
    expect(talk.placesContext(g)).toMatchObject({ fine: true, sun: 0.8, spots: g.restSpots });
    g.amy.isResting = true;
    talk.handlePlaceAction(g, { girl: 'amy', do: 'shelter', spot: { id: 'door' }, dark: true });
    expect(g.amy.leaveRest).toHaveBeenCalled();
    expect(g.amy.selfEvents).toEqual(['goInDark']);
    talk.handlePlaceAction(g, { girl: 'jess', do: 'doze', spot: { id: 'bale' } });
    expect(g.jess.pendingSpot).toBe(null);
  });

  it('thanks you for a favour done, and reminds you of an open one or holds a lapsed one against you once', () => {
    const g = talkGame();
    talk.handleRequestEvent(g, { type: 'done', request: { girl: 'amy', kind: 'wash' } });
    expect(g.favour.add).toHaveBeenCalledWith('amy', 2);
    expect(g.amy.voice.said).toEqual(['thanksWash']);
    talk.remindOfFavour(g, g.amy);
    expect(g.amy.voice.said[1]).toBe('remindWash');
    const grudge = { kind: 'can' };
    g.requests.grudge = () => grudge;
    talk.remindOfFavour(g, g.jess);
    talk.remindOfFavour(g, g.jess);
    expect(g.jess.voice.said).toEqual(['grudgeCan']);
    talk.favourQuad(g, { id: 'red' }, 3);
    expect(g.favour.add).toHaveBeenLastCalledWith('amy', 3);
  });

  it('coaches her by you at once, by her friend a moment later', () => {
    const g = talkGame();
    g.amy.quad = { choke: 1 };
    g.jess.quad = { choke: 1 };
    talk.applyCoaching(g, g.amy, 'chokeOff', true);
    expect(g.amy.quad.choke).toBe(0);
    expect(g.amy.voice.said).toEqual(['taught_choke']);
    expect(g.favour.add).toHaveBeenCalledWith('amy', 1);
    talk.applyCoaching(g, g.jess, 'chokeOff', false);
    expect(g.jess.voice.said).toEqual([]);
    g.later.run();
    expect(g.jess.voice.said).toEqual(['taught_choke']);
  });

  it('coaches a girl on a tow or waiting in a bog as one with no moment to fit, not a fault (#1891)', () => {
    const g = talkGame();
    const tow = { done: false, isMoment: () => false, coachable: () => [] }; // towSteer.ts and strandedWait.ts: no pullUp, no boost
    g.amy.quad = { choke: 1 };
    g.amy.drive = tow;
    expect(() => talk.applyCoaching(g, g.amy, 'keepGoing', true)).not.toThrow();
    expect(tow.boost).toBeUndefined();
  });

  it('only teaches you from the back of a manual, and pays a drill passed', () => {
    const g = talkGame();
    const q = { manual: true };
    g.amy.quad = q;
    g.amy.state = 'seated';
    g.amy.seatKind = 'pillion';
    expect(talk.lessonGirls(g, { quad: q })).toEqual(['amy']);
    expect(talk.lessonGirls(g, { quad: {} })).toEqual([]);
    const [offer] = talk.lessonOffers(g, 'amy', { quad: q });
    offer.take();
    expect(g.amy.voice.said).toEqual(['lessonBegin']);
    talk.handleLessonEvent(g, { type: 'passed', girl: 'amy', drill: 'pullAway' });
    expect(g.hud.toast).toHaveBeenCalledWith('Amy: pulling away without revving it, passed');
    expect(g.amy.voice.said[1]).toBe('lessonPassed_pullAway');
  });

  it('lets the girls compare notes only while nobody else is talking', () => {
    const g = talkGame();
    const ctx = talk.comparingContext(g);
    expect(ctx.girls.map((c) => c.buzz)).toEqual([0.3, 0.6]);
    expect(ctx.floorFree).toBe(true);
    expect(ctx.only('red')).toBe(true);
    g.gossip.busy = true;
    expect(talk.comparingContext(g).floorFree).toBe(false);
  });
});

describe('pranks, nicking a quad and conkers', () => {
  const thing = (x) => {
    const model = new THREE.Object3D();
    model.position.set(x, 0.8, 0);
    return { model, held: false, carried: null, putDown: vi.fn((at) => model.position.set(at.x, 0, at.z)) };
  };
  const prankGame = (o = {}) => {
    const amy = girl('amy', { x: -1, throwConker: vi.fn(() => true), attend: vi.fn(), nickQuad: vi.fn() });
    const jess = girl('jess', { x: 1, throwConker: vi.fn(() => true), attend: vi.fn(), nickQuad: vi.fn(), params: { nickChance: 0.3 } });
    const red = unit('red', { x: 4 });
    Object.assign(red.quad, { fuel: { tap: 'on', params: {} }, engine: { isRunning: false, temperature: 12, params: { choke: true } } });
    return {
      seed: 7, amy, jess, red, companions: [amy, jess], girlUnits: [red],
      player: { position: new THREE.Vector3(10, 0, 0) }, camera: { position: new THREE.Vector3(0, 1.6, 0) }, scene: new THREE.Scene(),
      favour: { mood: () => 'fine' }, petrolCan: thing(3), toolbox: thing(-3), itemHome: {},
      world: { layout: { jerryCanSpots: [] }, fields: { woods: { inWoods: (x) => x < 5 } } },
      pranks: { active: [], cancel: vi.fn(), apply: vi.fn() }, nicking: { p: { returnSpeed: 4 }, awayFor: () => 90 },
      autumn: true, weather: { wet: 0 }, conkers: { windup: {}, offers: () => [{ girl: 'jess' }, { girl: 'amy' }], take: () => ({ type: 'remark', girl: 'amy', kind: 'slippery' }) },
      conkerMesh: null, conkerAudio: { thock: vi.fn() }, later: later(), herOn: () => null,
      carryThing: vi.fn((c, t, kind, home, done) => { t.model.position.set(home.x, 0, home.z); done?.(); return true; }),
      ...o,
    };
  };

  it('reads the quads, the girls and the items for the pranks', () => {
    const g = prankGame();
    const ctx = prankActs.prankContext(g, { id: 'red' });
    expect(ctx.you).toEqual({ x: 10, z: 0, riding: 'red' });
    expect(ctx.quads[0]).toMatchObject({ id: 'red', x: 4, tap: 'on', hasTap: true, temperature: 12, taken: false });
    expect(ctx.items.can).toMatchObject({ x: 3, held: false });
    expect(ctx.girls.map((c) => c.mood)).toEqual(['fine', 'fine']);
  });

  it('turns the tap off when she gets to the quad, and leaves it if you are on it by then', () => {
    const g = prankGame();
    const a = { girl: 'jess', kind: 'tap', quad: 'red', spot: { x: 0, z: 0 } };
    prankActs.startPrank(g, a, g.jess);
    g.jess.arrived();
    expect(g.red.quad.fuel.tap).toBe('off');
    expect(g.pranks.apply).toHaveBeenCalledWith(a);
    g.red.quad.rider = {};
    prankActs.startPrank(g, a, g.jess);
    g.jess.arrived();
    expect(g.pranks.cancel).toHaveBeenCalledWith(a);
    prankActs.startPrank(g, a, undefined);
    expect(g.pranks.cancel).toHaveBeenCalledTimes(2);
  });

  it('hides the can and remembers where it was, the same way for the same seed, and fetches it back', () => {
    const hide = () => {
      const g = prankGame();
      const a = { girl: 'jess', kind: 'hide', item: 'can', spot: { x: 20, z: 5 } };
      g.pranks.active.push(a);
      prankActs.startPrank(g, a, g.jess);
      g.jess.arrived();
      return g;
    };
    const g = hide();
    expect(g.itemHome.can).toMatchObject({ x: 3, z: 0, y: 0.8 });
    expect(g.petrolCan.model.position.x).toBe(20);
    expect(g.pranks.apply).toHaveBeenCalled();
    expect(hide().carryThing.mock.calls[0][3].yaw).toBe(g.carryThing.mock.calls[0][3].yaw);
    prankActs.restoreItem(g, undefined, g.petrolCan, 'can', g.itemHome.can);
    expect(g.petrolCan.putDown).toHaveBeenCalled();
    expect(g.petrolCan.model.position.y).toBe(0.8);
  });

  it('lets Jess nick a free quad, Amy objecting if she sees it go', () => {
    const g = prankGame();
    const ctx = prankActs.nickContext(g, null);
    expect(ctx.quads[0].free).toBe(true);
    expect(ctx.girls.map((c) => c.chance)).toEqual([0, 0.3]);
    prankActs.handleNickEvent(g, { girl: 'jess', spec: 'red' });
    expect(g.jess.nickQuad).toHaveBeenCalledWith(g.red.quad, { seconds: 90, returnSpeed: 4 });
    g.later.run();
    expect(g.amy.voice.said).toContain('nickWatch');
    expect(() => prankActs.handleNickEvent(g, { girl: 'nobody', spec: 'red' })).not.toThrow();
  });

  it('throws a conker: wind-up, the conker in flight, the thock and a line', () => {
    const g = prankGame();
    const ctx = prankActs.conkerContext(g, null);
    expect(ctx).toMatchObject({ autumn: true, youInWoods: true, youRiding: false, amyCanRemark: true });
    expect(prankActs.conkerOffers(g, g.jess, null).map((o) => o.girl)).toEqual(['jess']);
    prankActs.handleConkerEvent(g, { type: 'windup', girl: 'jess', facing: 0, seconds: 1 });
    expect(g.jess.voice.said).toContain('conkerGo');
    prankActs.handleConkerEvent(g, { type: 'release', girl: 'jess', from: { x: 1, y: 1.5, z: 0 } });
    expect(g.conkerMesh.visible).toBe(true);
    prankActs.handleConkerEvent(g, { type: 'land', girl: 'jess', at: { x: 0, y: 0, z: 0 }, hit: true });
    expect(g.conkerMesh.visible).toBe(false);
    expect(g.conkerAudio.thock).toHaveBeenCalledWith({ x: 0, y: 0, z: 0 }, 1);
    expect(g.jess.voice.said).toContain('conkerHit');
    prankActs.conkerOffers(g, g.amy, null)[0].take();
    expect(g.amy.voice.said).toContain('conkerSlippery');
    g.jess.throwConker.mockReturnValue(false);
    prankActs.handleConkerEvent(g, { type: 'windup', girl: 'jess', facing: 0, seconds: 1 });
    expect(g.conkers.windup).toBe(null);
  });
});

describe('helmets and goggles', () => {
  const helmetGame = () => {
    const amy = girl('amy', { helmetOnHead: () => 1, params: { helmetSize: 1, helmetRaise: 0, helmetWeight: 2 } });
    const jess = girl('jess', { x: 3, helmetOnHead: () => 0, params: { helmetSize: 1.1, helmetRaise: 0.01 } });
    const anchor = new THREE.Object3D();
    const model = new THREE.Object3D();
    model.add(anchor);
    const places = { amy: { place: 'head', riding: true, x: 0, z: 0 }, jess: { place: 'seat', vehicle: 'red', x: 0, z: 0 } };
    return {
      amy, jess, companions: [amy, jess], places,
      units: [{ id: 'red', quad: { speed: 3, position: new THREE.Vector3(5, 0, 1), model, riderAnchor: anchor } }, { id: 'bare', quad: { speed: 0, position: new THREE.Vector3(8, 0, 2), model: new THREE.Object3D(), riderAnchor: null } }],
      player: { position: new THREE.Vector3(1, 0, 0) },
      world: { layout: { helmetHooks: { stand: { x: 9, z: 9 }, door: { in: 'in', out: 'out' } } } },
      headgear: {
        p: { helmetFit: 1, helmetLift: 0.1 }, girl: (id) => places[id], put: vi.fn(), leave: vi.fn(), cancel: vi.fn(), onHooks: () => ['you'],
        toggleHelmet: () => true, toggleGoggles: () => true,
      },
      helmetHooks: { show: vi.fn() }, helmetView: { setWorn: vi.fn(), setLoose: vi.fn() }, helmetCarried: null, helmetSeen: {},
      hud: { toast: vi.fn() }, girlRide: (c) => (c === amy ? { id: 'red' } : null),
    };
  };

  it('tells headgear who is riding what and how fast each vehicle goes', () => {
    const ctx = helmetActs.headgearContext(helmetGame());
    expect(ctx.girls.map((c) => c.vehicle)).toEqual(['red', null]);
    expect(ctx.girls[0].weight).toBe(2);
    expect(ctx.vehicles.red).toEqual({ speed: 3, x: 5, z: 1 });
    expect(ctx.hooks.stand).toEqual({ x: 9, z: 9 });
  });

  it('sends her to the hooks for hers and says so when it is on', () => {
    const g = helmetGame();
    helmetActs.handleHeadgearEvent(g, { type: 'fetch', girl: 'jess' });
    expect(g.jess.sneakTo.mock.calls[0][3]).toEqual({ via: 'in', out: 'out' });
    g.jess.arrived();
    expect(g.headgear.put).toHaveBeenCalledWith('jess');
    expect(g.jess.voice.said).toContain('helmetOn');
    helmetActs.handleHeadgearEvent(g, { type: 'drop', girl: 'amy' });
    expect(g.amy.voice.said).toContain('helmetFell');
    expect(() => helmetActs.handleHeadgearEvent(g, { type: 'drop', girl: 'nobody' })).not.toThrow();
  });

  it('puts each helmet on her head, on the seat, or on the ground when the vehicle has no seat for it, telling the view only of a change', () => {
    const g = helmetGame();
    helmetActs.syncHelmets(g);
    expect(g.helmetView.setWorn).toHaveBeenCalledWith('amy', true, false, 1, 0.1, 1);
    expect(g.helmetView.setLoose).toHaveBeenCalledWith('jess', expect.objectContaining({ yaw: 0 }));
    expect(g.helmetSeen).toEqual({ amy: '', jess: 'sred' });
    const calls = g.helmetView.setLoose.mock.calls.length;
    helmetActs.syncHelmets(g);
    expect(g.helmetView.setLoose.mock.calls.length).toBe(calls);
    g.places.jess = { place: 'seat', vehicle: 'bare', x: 0, z: 0 };
    helmetActs.syncHelmets(g);
    expect(g.places.jess).toMatchObject({ place: 'ground', x: 8, z: 2 });
  });

  it('puts your goggles on at the hooks, and a girl nearby remarks on it', () => {
    const g = helmetGame();
    expect(helmetActs.toggleYourGear(g, 'goggles')).toBe(true);
    expect(g.hud.toast).toHaveBeenCalledWith('Put your goggles on', 1.4);
    expect(g.amy.voice.said).toContain('gogglesOn');
  });
});
