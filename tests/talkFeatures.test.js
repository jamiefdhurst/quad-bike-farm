import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { requestsFeature } from '../src/npc/requestsFeature.ts';
import { placesFeature } from '../src/npc/placesFeature.ts';
import { conkersFeature } from '../src/npc/conkersFeature.ts';
import { revOffFeature } from '../src/npc/revOffFeature.ts';
import { hornsFeature } from '../src/npc/hornsFeature.ts';
import { riverWatchFeature } from '../src/npc/riverWatchFeature.ts';
import { quarryWatchFeature } from '../src/npc/quarryWatchFeature.ts';
import { radiosFeature } from '../src/npc/radiosFeature.ts';
import { discoveriesFeature } from '../src/achievements/discoveriesFeature.ts';
import { watchingFeature } from '../src/npc/watchingFeature.ts';
import { quadTalkFeature } from '../src/npc/quadTalkFeature.ts';
import { warmingFeature } from '../src/npc/warmingFeature.ts';
import { readyFeature } from '../src/npc/readyFeature.ts';
import { warmSitFeature } from '../src/npc/warmSitFeature.ts';
import { chances } from '../src/core/random.ts';

// What the girls ask for and remark on as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic each
// drives (when she asks a favour, when a horn is answered) has its own tests; these check what the feature does with what that logic says.

const at = (x, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const engine = (more = {}) => ({
  isRunning: true, temperature: 80, wear: 0, rpm: 2000, water: 0, events: [], caughtBy: null,
  params: { redlineRpm: 8000, warmLightThreshold: 50, waterStallAt: 1 }, setIgnition: vi.fn(), stall: vi.fn(), ...more,
});
const quad = (x = 0, more = {}) => ({
  position: at(x), yaw: 0, speed: 0, throttle: 0, choke: 0, helperThrottle: 0, engine: engine(), fuel: { litres: 5, params: { tankCapacity: 10 } }, ...more,
});
/** A girl as the talk sees her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, ...more } = {}) {
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state), transition: vi.fn() },
    root: { position: at(x) },
    voice: { say: vi.fn(() => true), sayQuad: vi.fn(() => true) },
    availability: () => ({ free: true, canRemark: true }),
    quad: quad(x),
    params: { radioKeen: 1 },
    requestMount: vi.fn(),
    requestStart: vi.fn(),
    leaveTrailer: vi.fn(),
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null, auto = true) => ({ dt, ridden, input: {}, auto });
/** game.later, run by hand */
const laterQueue = () => {
  const fns = [];
  return { add: (s, fn) => fns.push(fn), runAll: () => fns.splice(0).forEach((fn) => fn()) };
};

describe('the favours she asks (updateRequests)', () => {
  it('has the one who asked climb on the back once you ride, reminds you, and hands the rest to the game, only while the girls act alone', () => {
    const amy = girl('amy');
    const ridden = { id: 'red', quad: quad() };
    const handleRequestEvent = vi.fn();
    const requests = { joiner: vi.fn(() => 'amy'), openFor: () => ({ kind: 'bales' }), update: () => [{ type: 'ask' }] };
    const requestContext = vi.fn(() => ({ you: {}, girls: [], quads: [{ id: 'red', ridden: true }] }));
    const game = standInGame(requestsFeature, { companions: [amy], player: { isRiding: true }, requests, requestContext, handleRequestEvent });
    const h = requestsFeature.setup(game);
    requestsFeature.update(h, frame(0.1, ridden));
    expect(requestContext).toHaveBeenCalledWith(ridden);
    expect(requests.joiner.mock.calls[0][1].ridden).toEqual({ id: 'red', ridden: true });
    expect(amy.requestMount).toHaveBeenCalledWith(ridden.quad);
    expect(said(amy)).toEqual(['remindBales']);
    expect(handleRequestEvent).toHaveBeenCalledWith({ type: 'ask' });
    expect(requestsFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('places to be (updatePlaces)', () => {
  it('hands each of the places\' actions to the game, only while the girls act alone', () => {
    const handlePlaceAction = vi.fn();
    const ctx = { fine: true };
    const places = { update: vi.fn(() => [{ do: 'doze', girl: 'amy' }]) };
    const game = standInGame(placesFeature, { places, placesContext: () => ctx, handlePlaceAction });
    placesFeature.update(placesFeature.setup(game), frame(0.5));
    expect(places.update).toHaveBeenCalledWith(0.5, ctx);
    expect(handlePlaceAction).toHaveBeenCalledWith({ do: 'doze', girl: 'amy' });
    expect(placesFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('conkers (updateConkers)', () => {
  it('throws from Jess\'s hand, hands the throw\'s events to the game and moves the conker, in autumn only', () => {
    const hand = new THREE.Object3D();
    hand.position.set(1, 2, 3);
    const jess = girl('jess', { rig: { bones: { RightHand: hand } } });
    let seen = null;
    const conkers = { update: (dt, ctx) => ((seen = ctx), [{ type: 'land' }]), position: () => ({ x: 4, y: 5, z: 6 }) };
    const conkerMesh = new THREE.Object3D();
    const handleConkerEvent = vi.fn();
    const values = { autumn: true, companions: [jess], conkers, conkerMesh, conkerContext: () => ({ you: { x: 0 } }), handleConkerEvent };
    const game = standInGame(conkersFeature, values);
    conkersFeature.update(conkersFeature.setup(game), frame());
    expect(seen).toMatchObject({ you: { x: 0 }, hand: { x: 1, y: 2, z: 3 } });
    expect(handleConkerEvent).toHaveBeenCalledWith({ type: 'land' });
    expect(conkerMesh.position.toArray()).toEqual([4, 5, 6]);
    expect(conkersFeature.when(game, frame())).toBe(true);
    expect(conkersFeature.when(game, frame(0.1, null, false))).toBe(false);
    expect(conkersFeature.when(standInGame(conkersFeature, { ...values, autumn: false }), frame())).toBe(false);
  });
});

describe('rev-offs (updateRevOff)', () => {
  it('blips her quad as the rev-off says, has her answer, and Jess stalls it when Amy is not the one to complain', () => {
    const jess = girl('jess', { state: 'seated' });
    const revOff = {
      update: vi.fn(() => [{ type: 'answer', girl: 'jess', round: 2 }, { type: 'complain', girl: 'jess', by: 'jess' }]),
      throttleFor: () => 0.7,
      stalls: () => true,
    };
    const game = standInGame(revOffFeature, {
      companions: [jess], menu: { isOpen: false }, player: { position: at(0) }, revOff, revOffQuad: (c) => c.quad, rockPrank: undefined,
    });
    const ridden = { id: 'red', quad: quad(0, { speed: -3, throttle: 1 }) };
    revOffFeature.update(revOffFeature.setup(game), frame(0.1, ridden));
    expect(revOff.update.mock.calls[0][1].you).toMatchObject({ riding: true, running: true, speed: 3, throttle: 1 });
    expect(jess.quad.helperThrottle).toBe(0.7);
    expect(said(jess)).toEqual(['revAnswerMore', 'revStall']);
    expect(jess.quad.engine.stall).toHaveBeenCalledWith('revOff');
    expect(revOffFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('horns (updateHorns)', () => {
  it('sounds your horn while L is held, has the girl answer, and sounds hers while she beeps', () => {
    const amy = girl('amy', { state: 'driving' });
    const setHorn = vi.fn();
    const yours = { id: 'red', quad: quad(0, { quirks: { horn: (dt, held) => held }, signalClick: 'on' }), ride: { setHorn } };
    const hers = { id: 'blue', quad: amy.quad, ride: { setHorn: vi.fn() } };
    Object.assign(amy.quad, { quirks: { horn: (dt, held) => held } });
    const horns = { update: vi.fn(() => [{ type: 'answer', girl: 'amy' }]), beeping: () => true };
    const achievements = { note: vi.fn() };
    const audioHub = { indicatorClick: vi.fn() };
    const game = standInGame(hornsFeature, {
      achievements, audioHub, companions: [amy], horns, input: { isDown: (k) => k === 'KeyL' }, menu: { isOpen: false }, player: { position: at(0) }, units: [yours, hers],
    });
    hornsFeature.update(hornsFeature.setup(game), frame(0.1, yours));
    expect(horns.update.mock.calls[0][1].you.honking).toBe(true);
    expect(said(amy)).toEqual(['hornAnswer']);
    expect(achievements.note).toHaveBeenCalledWith('hornAnswered');
    expect(setHorn).toHaveBeenCalledWith(true);
    expect(hers.ride.setHorn).toHaveBeenCalledWith(true);
    expect(audioHub.indicatorClick).toHaveBeenCalledWith(true, yours.quad.position);
    expect(yours.quad.signalClick).toBeNull();
  });
});

describe('the river\'s remarks (updateRiverWatch)', () => {
  it('has her say it when the watch says, and tells the watch when she could not', () => {
    const amy = girl('amy', { root: new THREE.Object3D(), tmpV: new THREE.Vector3() }); // where she is in the world is read off her root
    amy.voice.say = vi.fn(() => false);
    const world = { river: { cross: { x: 10 }, zoneAt: () => 'deep' }, heights: { brook: { zAt: () => 5 } } };
    const riddenUnit = { id: 'red', quad: quad(0, { engine: engine({ water: 2 }) }) };
    const game = standInGame(riverWatchFeature, { boardUnit: riddenUnit, camera: { position: at(0) }, companions: [amy], riddenUnit, seed: 1, world });
    const h = riverWatchFeature.setup(game);
    expect(riverWatchFeature.tuning(h)[0].name).toBe('River remarks');
    let seen = null;
    h.watch = { update: (dt, ctx) => ((seen = ctx), [{ type: 'stall', girl: 'amy' }]), missed: vi.fn() };
    riverWatchFeature.update(h, frame());
    expect(seen).toMatchObject({ crossing: { x: 10, z: 5 }, drowned: true });
    expect(said(amy)).toEqual(['riverStall']);
    expect(h.watch.missed).toHaveBeenCalledWith('stall');
  });
});

describe('why she did or didn\'t warn you at the crossing (updateRiverWatch, #1684)', () => {
  /** Amy on the back of your quad, riding down to a crossing at the origin, and what the console's river.warn reads. */
  function ride(voice) {
    const red = { id: 'red', quad: quad(40) };
    const amy = girl('amy', { state: 'seated', root: new THREE.Object3D(), tmpV: new THREE.Vector3(), availability: () => ({ free: false, canRemark: false }) });
    amy.state = 'seated';
    Object.assign(amy.voice, voice);
    const world = { river: { cross: { x: 0 }, zoneAt: () => 'bank' }, heights: { brook: { zAt: () => 0 } } };
    const game = standInGame(riverWatchFeature, { boardUnit: red, camera: { position: at(0) }, companions: [amy], riddenUnit: red, seed: 1, world });
    const h = riverWatchFeature.setup(game);
    const to = (x, dt = 0.1) => {
      red.quad.position = at(x);
      amy.root.position.set(x, 0, 0.4);
      riverWatchFeature.update(h, frame(dt));
    };
    return { h, amy, to };
  }

  it('is kept on the game as riverRemarks, and says she said it once you have ridden down to it with her on the back', () => {
    expect(riverWatchFeature.field).toBe('riverRemarks');
    const { h, amy, to } = ride({});
    for (let x = 40; x > 20; x -= 2) to(x);
    expect(h.describe()).toBe('you have not come within reach of the crossing yet');
    for (let x = 20; x > 2; x -= 2) to(x);
    expect(said(amy)).toEqual(['riverNear']);
    expect(h.describe()).toBe('1 s ago you came within reach: Amy said it. Amy 0 m, seated, could warn');
  });

  it('says what kept her quiet, as her voice tells it, and that she said it once she could', () => {
    let why = { why: 'mid-line', left: 0 };
    const whyQuiet = vi.fn(() => why);
    const { h, amy, to } = ride({ say: vi.fn(() => !why), whyQuiet });
    to(40);
    to(15);
    expect(whyQuiet).toHaveBeenCalledWith('riverNear');
    expect(h.describe()).toMatch(/Amy mid-line, to be tried again/);
    why = { why: 'cooling', left: 200 };
    to(14);
    expect(h.describe()).toMatch(/Amy's own line cooling down, 200 s left, to be tried again/);
    why = null;
    to(13);
    expect(h.describe()).toMatch(/Amy said it/);
    expect(amy.voice.say).toHaveBeenCalledTimes(3);
  });

  it('clears the warning\'s cooldown and each girl\'s own on that line, so the next ride down is warned again', () => {
    const ready = vi.fn();
    const { h, amy, to } = ride({ chatter: { ready } });
    to(40);
    to(10);
    to(40);
    h.clearWarning();
    expect(ready).toHaveBeenCalledWith('riverNear');
    to(10);
    expect(said(amy)).toEqual(['riverNear', 'riverNear']);
  });
});

describe('the gravel pit\'s remarks (updateQuarryWatch)', () => {
  it('says how far you are from the lip and has her say it', () => {
    const jess = girl('jess');
    const quarry = { polar: () => ({ a: 0, s: 30 }), inQuarry: () => true, inPit: () => false, rimAt: () => 25 };
    const game = standInGame(quarryWatchFeature, { boardUnit: null, camera: { position: at(0) }, companions: [jess], seed: 1, world: { fields: { quarry } } });
    const h = quarryWatchFeature.setup(game);
    expect(quarryWatchFeature.tuning(h)[0].name).toBe('Pit remarks');
    let seen = null;
    h.watch = { update: (dt, ctx) => ((seen = ctx), [{ type: 'near', girl: 'jess' }]) };
    quarryWatchFeature.update(h, frame());
    expect(seen).toMatchObject({ fromLip: 5, inPit: false, running: false });
    expect(said(jess)).toEqual(['pitNear']);
  });
});

describe('the radios (updateRadios)', () => {
  it('sets each radio\'s sound by where you are, and keeps a taste for each girl in each vehicle', () => {
    const amy = girl('amy', { state: 'driving' });
    amy.chance = chances(1, 'test');
    const unit = { id: 'tor', quad: { ...amy.quad, position: at(3, 4, 0), radio: { on: true } } };
    amy.quad = unit.quad;
    const radioAudio = { update: vi.fn() };
    const game = standInGame(radiosFeature, {
      bigs: { cabs: () => [{ unit, mount: {} }] }, boardUnit: unit, camera: { position: at(0) }, companions: [amy], radioAudio, radioUnits: () => [unit],
    });
    const h = radiosFeature.setup(game);
    radiosFeature.update(h, frame());
    expect(radioAudio.update.mock.calls[0][0]).toEqual([{ key: 'tor', radio: unit.quad.radio, distance: 5, inside: true }]);
    expect(Object.keys(h.taste)).toEqual(['amy:tor']);
    expect(h.girlsIn(unit, null)).toEqual([amy]);
  });
});

describe('what a stall teaches you (updateDiscoveries)', () => {
  it('learns a stall\'s lesson from the vehicle you are on', () => {
    const discoveries = { learn: vi.fn() };
    const riddenUnit = { quad: { choke: 0.5, engine: { events: [{ type: 'stalled', reason: 'flooded' }, { type: 'caught' }] } } };
    discoveriesFeature.update(discoveriesFeature.setup(standInGame(discoveriesFeature, { discoveries, riddenUnit })), frame());
    expect(discoveries.learn.mock.calls).toEqual([['chokeFlood']]);
    discoveriesFeature.update(discoveriesFeature.setup(standInGame(discoveriesFeature, { discoveries, riddenUnit: null })), frame());
    expect(discoveries.learn).toHaveBeenCalledTimes(1);
  });
});

describe('watching you (updateWatching)', () => {
  it('turns her to look and, when you show her, says whether she learnt it', () => {
    const amy = girl('amy', { lookPick: { key: 'you' }, attend: vi.fn(), release: vi.fn() });
    const watching = {
      sessions: new Map([['amy', {}]]), p: { watchWeight: 2 }, cancel: vi.fn(),
      update: vi.fn((dt, looking) => (looking('amy') ? [] : [{ id: 'amy', type: 'gaveUp' }])),
      shown: () => [{ id: 'amy', skill: 'bumpStart', saw: true }],
    };
    const skills = { watch: () => 'learnt', p: { taughtFavour: 3 } };
    const favour = { add: vi.fn() };
    const riddenUnit = { id: 'red', quad: quad(0, { engine: engine({ caughtBy: 'roll', events: [{ type: 'caught' }] }) }) };
    const game = standInGame(watchingFeature, { companions: [amy], favour, player: { isRiding: true, position: at(9) }, riddenUnit, skills, watching });
    watchingFeature.update(watchingFeature.setup(game), frame());
    expect(amy.attend).toHaveBeenCalledWith({ x: 0, y: 0.8, z: 0 }, { weight: 2, seconds: 0.3 });
    expect(favour.add).toHaveBeenCalledWith('amy', 3);
    expect(said(amy)).toEqual(['watchLearnt']);
  });
});

describe('the talk about the quads (updateQuadTalk)', () => {
  it('has Jess name one and Amy refuse it, the owner claim hers, the care and the hearing said', () => {
    const jess = girl('jess');
    const amy = girl('amy', { x: 2 });
    const later = laterQueue();
    const unit = { id: 'red', quad: quad() };
    const quadNames = { p: { nameRange: 20 }, update: () => ({ specId: 'red', nick: 'Bessie' }) };
    const ownership = { p: { teaseChance: 1 }, claims: { amy: 'red' }, update: () => [{ type: 'claim', girl: 'amy', spec: 'red' }], ownerOf: () => 'amy' };
    const quadCare = { update: () => [{ type: 'dry', girl: 'amy', spec: 'red' }], thrashFavour: () => 0, washFavour: () => 1, wash: () => true, stopWash: vi.fn() };
    const favour = { add: vi.fn() };
    const game = standInGame(quadTalkFeature, {
      companions: [jess, amy], favour, girlUnits: [unit], later, noteFriction: vi.fn(), ownership, player: { isRiding: false, position: at(0) },
      quadCare, quadNames, quadUser: () => null, seed: 1, washing: unit,
    });
    const h = quadTalkFeature.setup(game);
    expect(quadTalkFeature.tuning(h)[0].name).toBe('Hearing a quad');
    h.hearing = { update: () => [{ girl: 'jess', spec: 'red', sound: 'idle' }] };
    quadTalkFeature.update(h, frame());
    expect(said(jess)[0]).toMatch(/^nameQuad:/);
    later.runAll();
    expect(said(amy)).toEqual(['nameAmy']);
    expect(amy.voice.sayQuad.mock.calls.map((c) => c[0])).toEqual(['claim', 'quadDry', 'quadProud']);
    expect(favour.add).toHaveBeenCalledWith('amy', 1);
    expect(jess.voice.sayQuad.mock.calls.map((c) => c[0])).toEqual(['earIdle']);
  });
});

describe('warming hands (updateWarming)', () => {
  it('hands each of the warming\'s events to the game', () => {
    const handleWarmingEvent = vi.fn();
    const ctx = { weather: {} };
    const warming = { update: vi.fn(() => [{ type: 'go', girl: 'amy' }]) };
    warmingFeature.update(warmingFeature.setup(standInGame(warmingFeature, { warming, warmingContext: () => ctx, handleWarmingEvent })), frame());
    expect(warming.update).toHaveBeenCalledWith(0.1, ctx);
    expect(handleWarmingEvent).toHaveBeenCalledWith({ type: 'go', girl: 'amy' });
  });
});

describe('ready and waiting (updateReady)', () => {
  const setUp = (events, q) => {
    const jess = girl('jess', { state: 'seated', seatKind: 'pillion' });
    jess.quad = q;
    const readyWaiting = { waiting: () => true, has: () => true, update: vi.fn(() => events) };
    const horns = { toot: vi.fn() };
    const game = standInGame(readyFeature, {
      companions: [jess], horns, player: { position: at(5) }, practising: { sitting: () => false }, readyQuads: new Map([['jess', q]]),
      readyWaiting, riddenUnit: null, warmSit: { sitting: () => false }, warmSitQuads: new Map(),
    });
    return { jess, readyWaiting, horns, h: readyFeature.setup(game) };
  };

  it('revs and toots for you, holding her quad, and keeps a cold engine going', () => {
    const q = quad(0, { engine: engine({ temperature: 10, params: { redlineRpm: 8000, warmLightThreshold: 50, chokeMax: 1 } }) });
    const { jess, readyWaiting, horns, h } = setUp([{ type: 'rev', girl: 'jess', seconds: 1 }, { type: 'toot', girl: 'jess', length: 0.5 }], q);
    readyFeature.update(h, frame());
    expect(jess.readyHolding).toBe(true);
    expect(readyWaiting.update.mock.calls[0][1].girls[0]).toMatchObject({ id: 'jess', ready: true, youDistance: 5, youOn: false });
    expect(horns.toot).toHaveBeenCalledWith('jess', 0.5);
    expect(said(jess)).toEqual(['readyToot']);
    expect(h.rev.quad).toBe(q);
    expect(q.helperThrottle).toBe(1);
    expect(h.cared.has(q)).toBe(true);
  });

  it('gives up, keys off and gets down, and lets go of the quad', () => {
    const q = quad();
    const { jess, h } = setUp([{ type: 'giveUp', girl: 'jess', keyOff: true }], q);
    readyFeature.update(h, frame());
    expect(q.engine.setIgnition).toHaveBeenCalledWith(false);
    expect(said(jess)).toEqual(['readyGiveUp']);
    expect(jess.fsm.transition).toHaveBeenCalledWith('dismounting');
    expect(h.game.readyQuads.size).toBe(0);
  });
});

describe('sitting on it while it warms (updateWarmSit)', () => {
  it('starts it if you closed her question unanswered, says how it warms and gets down when she is done', () => {
    const q = quad();
    const amy = girl('amy', { state: 'seated', seatKind: 'pillion' });
    amy.quad = q;
    const warmAsk = { c: amy, unit: { id: 'red', quad: q }, done: false };
    const warmSit = { has: () => true, update: vi.fn(() => [{ type: 'smooth', girl: 'amy' }, { type: 'off', girl: 'amy' }]) };
    const warmSitQuads = new Map([['amy', q]]);
    const game = standInGame(warmSitFeature, {
      bigs: { allOf: () => [], mountOf: () => null, rideOf: () => ({ dismiss: vi.fn() }) }, companions: [amy], menu: { isOpen: false }, player: { position: at(0) },
      warmAsk, warmSit, warmSitQuads,
    });
    warmSitFeature.update(warmSitFeature.setup(game), frame(0.1, { id: 'red', quad: q }));
    expect(warmAsk.done).toBe(true);
    expect(amy.requestStart).toHaveBeenCalledWith(q);
    expect(warmSit.update.mock.calls[0][1].girls[0]).toMatchObject({ id: 'amy', ready: true, warm: true, youOn: true });
    expect(said(amy)).toEqual(['warmSitSmooth']);
    expect(amy.fsm.transition).toHaveBeenCalledWith('dismounting');
    expect(warmSitQuads.size).toBe(0);
  });
});
