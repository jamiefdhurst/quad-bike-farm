import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { practisingFeature } from '../src/npc/practisingFeature.ts';
import { dontFixFeature } from '../src/npc/dontFixFeature.ts';
import { seatSlamsFeature } from '../src/npc/seatSlamsFeature.ts';
import { keepAliveFeature } from '../src/npc/keepAliveFeature.ts';
import { headStartFeature } from '../src/npc/headStartFeature.ts';
import { tarmacFeature } from '../src/npc/tarmacFeature.ts';
import { recallFeature } from '../src/npc/recallFeature.ts';
import { dashReadingFeature } from '../src/npc/dashReadingFeature.ts';
import { askFeature } from '../src/npc/askFeature.ts';
import { faultShoutFeature } from '../src/npc/faultShoutFeature.ts';
import { moneyTinFeature } from '../src/world/moneyTinFeature.ts';
import { marketTalkFeature } from '../src/farm/marketTalkFeature.ts';
import { showDayFeature } from '../src/farm/showDayFeature.ts';
import { briefingFeature } from '../src/npc/briefingFeature.ts';
import { shedTalkFeature } from '../src/farm/shedTalkFeature.ts';
import { ASK_PATIENCE } from '../src/npc/asking.ts';

// The girls' habits and the day's talk as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic each
// drives (when she practises, what she shouts, when the briefing is due) has its own tests; these check what the feature does with what it says.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as the habits see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, ...more } = {}) {
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state), transition: vi.fn() },
    root: { position: at(x, z) },
    voice: { say: vi.fn(() => 'a line') },
    availability: () => ({ free: true, canRemark: true }),
    quad: null,
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null, auto = true) => ({ dt, ridden, input: {}, auto });
const hud = () => ({ toast: vi.fn() });

describe('practising the clutch (updatePractising)', () => {
  it('puts her hands on the quad while she sits at it, and takes them off and gets her down when she has finished', () => {
    const q = { engine: { isRunning: true, temperature: 80, params: { warmLightThreshold: 40 }, stall: vi.fn(), setIgnition: vi.fn() }, helperThrottle: 0, helperStarter: false, choke: 0, practising: false };
    const jess = girl('jess', { state: 'seated', quad: q, seatKind: 'pillion' });
    let events = [];
    let seen = null;
    const practising = {
      p: { gainScale: 2 }, has: (id) => id === 'jess', sitting: () => true, controls: () => ({ throttle: 0.3, starter: true, choke: 0.5 }),
      update: (dt, ctx) => ((seen = ctx), events),
    };
    const skills = { level: () => 0.4, practice: vi.fn() };
    const practiseQuads = new Map([['jess', q]]);
    const game = standInGame(practisingFeature, { companions: [jess], practising, practiseQuads, skills, player: { position: at(3) } });
    const h = practisingFeature.setup(game);
    practisingFeature.update(h, frame(0.1, { id: 'red', quad: q }));
    expect(seen.girls[0]).toMatchObject({ id: 'jess', sat: true, running: true, cold: false, youDistance: 3, youOn: true });
    expect(q).toMatchObject({ helperThrottle: 0.3, helperStarter: true, choke: 0.5, practising: true });
    events = [{ type: 'bite', girl: 'jess' }, { type: 'off', girl: 'jess', keyOff: true }];
    practisingFeature.update(h, frame());
    expect(skills.practice).toHaveBeenCalledWith('jess', 'starting', 2);
    expect(said(jess)).toEqual(['practiseBite']);
    expect(q.engine.setIgnition).toHaveBeenCalledWith(false);
    expect(jess.fsm.transition).toHaveBeenCalledWith('dismounting');
    expect(practiseQuads.size).toBe(0);
    expect(q).toMatchObject({ helperThrottle: 0, helperStarter: false, choke: 0, practising: false });
  });
});

describe('minding a fix (updateDontFix)', () => {
  it('tells the girl whose favourite was fixed', () => {
    const amy = girl('amy', { x: 4 });
    amy.voice.favourite = 'red';
    amy.voice.onFixedFavourite = vi.fn();
    let seen = null;
    const dontFix = { p: {}, update: (dt, ctx) => ((seen = ctx), [{ girl: 'amy' }]) };
    const game = standInGame(dontFixFeature, { companions: [amy], girlUnits: [{ id: 'red', engine: { wear: 0.2 } }], player: { position: at(0) }, dontFix });
    dontFixFeature.update(dontFixFeature.setup(game), frame());
    expect(seen).toEqual({ units: [{ id: 'red', wear: 0.2 }], girls: [{ id: 'amy', favourite: 'red', distance: 4 }] });
    expect(amy.voice.onFixedFavourite).toHaveBeenCalledTimes(1);
  });
});

describe('seats that slam (updateSeatSlams)', () => {
  it('has whoever sits where the seat slammed react, and nobody else', () => {
    const q = { seatSlams: [{ kind: 'pillion', strength: 0.5 }] };
    const amy = girl('amy', { state: 'seated', quad: q, seatKind: 'pillion' });
    const jess = girl('jess', { state: 'seated', quad: {}, seatKind: 'pillion' });
    const bed = { seatSlams: [{ kind: 'bed', up: true, strength: 0.9 }] };
    const onBed = girl('kit', { state: 'onTrailer', quad: bed, trailer: { quad: bed }, traSlot: { name: 'bed' } });
    const game = standInGame(seatSlamsFeature, { units: [{ quad: q }, { quad: bed }], companions: [amy, jess, onBed] });
    seatSlamsFeature.update(seatSlamsFeature.setup(game), frame());
    expect(said(amy)).toEqual(['seatPillion']);
    expect(said(jess)).toEqual([]);
    expect(said(onBed)).toEqual(['seatBedAir']);
  });
});

describe('keeping a sick one alive (updateKeepAlive)', () => {
  const keepParams = { goChance: 1000, chargeGoJess: 0, weakBatteryBelow: 11, goRange: 30 };
  it('sends the girl who left a quad running to sit on it, never while the menu is up, and clears a hard start once it has stopped', () => {
    const unit = { id: 'red', engine: { isRunning: true, battery: 12 }, quad: { position: at(5), startTrouble: 2 } };
    const off = { id: 'blue', engine: { isRunning: false, battery: 12 }, quad: { position: at(9), startTrouble: 3 } };
    const amy = girl('amy', { keepAlive: { cool: vi.fn() } });
    const sendToKeepAlive = vi.fn(() => true);
    const menu = { isOpen: true };
    const wearWatch = { left: { lastWho: new Map([['red', 'amy']]) } };
    const game = standInGame(keepAliveFeature, { companions: [amy], girlUnits: [unit, off], menu, keepParams, wearWatch, seed: 7, sendToKeepAlive });
    const h = keepAliveFeature.setup(game);
    keepAliveFeature.update(h, frame());
    expect(off.quad.startTrouble).toBe(0);
    expect(unit.quad.startTrouble).toBe(2);
    expect(sendToKeepAlive).not.toHaveBeenCalled();
    menu.isOpen = false;
    keepAliveFeature.update(h, frame());
    expect(amy.keepAlive.cool).toHaveBeenCalledWith(0.1);
    expect(sendToKeepAlive).toHaveBeenCalledWith(amy, unit);
    expect(keepAliveFeature.when(game, frame(0.1, null, false))).toBe(false);
    expect(keepAliveFeature.when(game, frame())).toBe(true);
  });
});

describe('the head start (updateHeadStart)', () => {
  it('counts the quad you ride and runs the head start with its context, while the girls act on their own', () => {
    const headStart = { p: {}, ride: vi.fn(), update: vi.fn() };
    const ctx = { cold: true };
    const game = standInGame(headStartFeature, { headStart, headStartContext: () => ctx });
    const h = headStartFeature.setup(game);
    headStartFeature.update(h, frame(0.2, { id: 'red', quad: {} }));
    headStartFeature.update(h, frame(0.2));
    expect(headStart.ride).toHaveBeenCalledTimes(1);
    expect(headStart.ride).toHaveBeenCalledWith('red', 0.2);
    expect(headStart.update).toHaveBeenCalledWith(0.2, ctx);
    expect(headStartFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('the tarmac (updateTarmac)', () => {
  it('hands each girl its numbers for her own riding, and has the girl it names egg you on', () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const game = standInGame(tarmacFeature, { companions: [amy, jess], riddenUnit: null, world: { roads: { road: () => null }, squealParams: {} } });
    const h = tarmacFeature.setup(game);
    expect(amy.tarmacParams).toBe(h.watch.p);
    expect(jess.tarmacParams).toBe(h.watch.p);
    let seen = null;
    vi.spyOn(h.watch, 'update').mockImplementation((dt, ctx) => ((seen = ctx), [{ type: 'egg', girl: 'jess' }]));
    tarmacFeature.update(h, frame());
    expect(seen.you).toBeNull();
    expect(seen.girls.map((g) => g.onRoad)).toEqual([false, false]);
    expect(said(jess)).toEqual(['roadEgg']);
  });
});

describe('the bell\'s recall (updateRecall)', () => {
  it('nudges a girl not yet there off her ride and back, says it once, and ends when all are there', () => {
    const amy = girl('amy', { recall: vi.fn() });
    const jess = girl('jess', { recall: vi.fn() });
    const spots = [{ point: at(1), facing: 0 }, { point: at(2), facing: 0 }];
    const arrived = new Set(['jess']);
    const leaveRides = vi.fn();
    const g = { companions: [amy, jess], recalling: { left: 120, spots, said: false }, recallArrived: (c) => arrived.has(c.character.id), leaveRides };
    const game = standInGame(recallFeature, g);
    const h = recallFeature.setup(game);
    recallFeature.update(h, frame());
    expect(leaveRides).toHaveBeenCalledWith(amy);
    expect(amy.recall).toHaveBeenCalledWith(spots[0].point, 0);
    expect(jess.recall).not.toHaveBeenCalled();
    expect(said(amy)).toEqual(['recalled']);
    expect(said(jess)).toEqual(['recalled']);
    recallFeature.update(h, frame());
    expect(amy.recall).toHaveBeenCalledTimes(1); // the next nudge is 0.7 s on
    arrived.add('amy');
    recallFeature.update(h, frame());
    expect(game.recalling).toBeNull();
    expect(said(amy)).toEqual(['recalled']);
  });
});

describe('reading the dash out (updateDashReading)', () => {
  it('tells the reader who is on your back, and has her read out what it says', () => {
    const q = { lamps: { fuel: true }, fuel: { level: 0.1 }, engine: { isRunning: true, temperature: 70 }, forwardSpeed: -4, throttle: 0.5 };
    const amy = girl('amy', { state: 'seated', quad: q, seatKind: 'pillion' });
    const jess = girl('jess');
    const game = standInGame(dashReadingFeature, { companions: [amy, jess], menu: { isOpen: false } });
    const h = dashReadingFeature.setup(game);
    let seen = null;
    vi.spyOn(h.reader, 'update').mockImplementation((dt, ctx) => ((seen = ctx), [{ girl: 'amy', what: 'fuel' }]));
    dashReadingFeature.update(h, frame(0.1, { id: 'red', quad: q }));
    expect(seen).toMatchObject({ riding: true, speed: 4, throttle: 0.5, dash: { fuelLamp: true, tempLamp: false, fuelLevel: 0.1, temperature: 70 } });
    expect(seen.girls).toEqual([{ id: 'amy', onBack: true }, { id: 'jess', onBack: false }]);
    expect(amy.voice.say).toHaveBeenCalledWith('readFuel', { force: true });
  });
});

describe('your asking (updateAsk)', () => {
  const contest = (more = {}) => ({ active: false, forced: false, offers: () => [], take: (o) => o, ...more });
  const stand = (asking, more = {}) => standInGame(askFeature, {
    asking, race: contest(), drag: contest(), coneCourse: contest(), hillClimb: contest(), hud: hud(), seed: 3,
    climbContext: () => ({}), startConeCourse: vi.fn(), startHillClimb: vi.fn(), askNow: () => ['nobody is free'], ...more,
  });

  it('sends a girl to run the cones, and ends the ask once they are off', () => {
    const offer = { girl: 'jess' };
    const coneCourse = contest({ forced: true, offers: () => [offer] });
    const game = stand({ kind: 'cones', age: 0, tried: 0 }, { coneCourse });
    const h = askFeature.setup(game);
    askFeature.update(h, frame());
    expect(game.startConeCourse).toHaveBeenCalledWith(offer);
    coneCourse.active = true;
    askFeature.update(h, frame());
    expect(game.asking).toBeNull();
  });

  it('gives up after its patience, saying why', () => {
    const race = contest({ forced: true });
    const game = stand({ kind: 'race', age: 0, tried: 0 }, { race });
    const h = askFeature.setup(game);
    askFeature.update(h, frame());
    expect(game.asking).not.toBeNull();
    expect(game.hud.toast).not.toHaveBeenCalled();
    askFeature.update(h, frame(ASK_PATIENCE));
    expect(race.forced).toBe(false);
    expect(game.asking).toBeNull();
    expect(game.lastAsk).toContain('nobody is free');
    expect(game.hud.toast).toHaveBeenCalledWith(game.lastAsk, 5);
  });
});

describe('shouting a fault (updateFaultShout)', () => {
  it('tells the shout what your running quad shows and who is watching, and has her shout it', () => {
    const q = { position: at(0), yaw: 0, forwardSpeed: 3, faults: { levels: { puncture: 0.6 } }, engine: { isRunning: true, oilRich: 0, steam: 1, dieselSoak: 0, silencerBlown: false } };
    const jess = girl('jess', { state: 'walking', x: 5 });
    const amy = girl('amy', { state: 'seated', quad: q, isSeated: true });
    const game = standInGame(faultShoutFeature, { riddenUnit: { quad: q }, companions: [jess, amy], menu: { isOpen: false } });
    const h = faultShoutFeature.setup(game);
    let seen = null;
    vi.spyOn(h.shout, 'update').mockImplementation((dt, ctx) => ((seen = ctx), [{ girl: 'jess', what: 'steam' }]));
    faultShoutFeature.update(h, frame());
    expect(seen.signs).toEqual({ oil: 0, steam: 1, diesel: 0, tyre: 0.6, hanging: false });
    expect(seen.quad).toEqual({ x: 0, z: 0, yaw: 0, speed: 3 });
    expect(seen.girls.map((g) => g.watching)).toEqual([true, false]);
    expect(said(jess)).toEqual(['shoutSteam']);
  });
});

describe('the money tin (updateMoneyTin)', () => {
  it('moves its lid each frame, once the load has made it', () => {
    const moneyTin = { update: vi.fn() };
    const h = moneyTinFeature.setup(standInGame(moneyTinFeature, { moneyTin }));
    moneyTinFeature.update(h, frame(0.25));
    expect(moneyTin.update).toHaveBeenCalledWith(0.25);
    expect(() => moneyTinFeature.update(moneyTinFeature.setup(standInGame(moneyTinFeature)), frame())).not.toThrow();
  });
});

describe('the money talk (updateMarketTalk)', () => {
  it('has the nearest girl say what the talk picked, and marks the ads said', () => {
    const amy = girl('amy', { x: 2 });
    let seen = null;
    const marketTalk = { update: (dt, ctx) => ((seen = ctx), 'moneyAd'), said: vi.fn(), saidAds: vi.fn() };
    const market = { purse: 300, ads: [{ id: 'ad' }], arrivals: () => [] };
    const you = at(0);
    const saySomethingAboutMoney = vi.fn(() => amy);
    const game = standInGame(marketTalkFeature, {
      companions: [amy], player: { position: you }, market, farm: { day: 4 }, units: [], marketTalkParams: { arrivedRange: 20 }, marketTalk,
      moneyTin: { position: at(6) }, saySomethingAboutMoney,
    });
    marketTalkFeature.update(marketTalkFeature.setup(game), frame());
    expect(seen).toMatchObject({ atTin: 6, girlNear: true, purse: 300, arrivals: 0, arrivalGirlNear: false });
    expect(saySomethingAboutMoney).toHaveBeenCalledWith('moneyAd', { at: you, within: 15 });
    expect(marketTalk.saidAds).toHaveBeenCalledWith(market.ads);
    expect(marketTalk.said).not.toHaveBeenCalled();
  });
});

describe('the show (updateShowDay)', () => {
  it('keeps the quad you rode last, and has a girl say the show is today once, after its wait', () => {
    const amy = girl('amy');
    const h0 = hud();
    const red = { id: 'red' };
    const game = standInGame(showDayFeature, {
      companions: [amy], date: new Date(2026, 6, 1), farm: { seeded: false }, hud: h0, isShowToday: () => true, paused: false, riddenUnit: red,
      showForced: false, showParams: { showEveAfter: 1 },
    });
    const h = showDayFeature.setup(game);
    showDayFeature.update(h, frame(0.6));
    expect(game.lastRiddenUnit).toBe(red);
    expect(said(amy)).toEqual([]);
    showDayFeature.update(h, frame(0.6));
    showDayFeature.update(h, frame(0.6));
    expect(said(amy)).toEqual(['showToday']);
    expect(h0.toast).toHaveBeenCalledTimes(1);
  });

  it('says nothing while paused, or on a farm already under way unless the show is made', () => {
    const run = (more) => {
      const amy = girl('amy');
      const game = standInGame(showDayFeature, {
        companions: [amy], date: new Date(2026, 6, 1), farm: { seeded: false }, hud: hud(), isShowToday: () => true, paused: false, riddenUnit: null,
        showForced: false, showParams: { showEveAfter: 1 }, ...more,
      });
      const h = showDayFeature.setup(game);
      for (let i = 0; i < 5; i++) showDayFeature.update(h, frame(0.6));
      return said(amy);
    };
    expect(run({ paused: true })).toEqual([]);
    expect(run({ farm: { seeded: true } })).toEqual([]);
    expect(run({ farm: { seeded: true }, showForced: true })).toEqual(['showToday']);
  });
});

describe('the briefing (updateBriefing)', () => {
  it('starts it when due, has the girl whose part it is say it, and covers the weather', () => {
    const amy = girl('amy', { agenda: { mention: vi.fn() } });
    amy.voice.floor = { left: 0 };
    const startBriefing = vi.fn();
    const briefing = { p: {}, steps: null, due: () => true, next: () => ({ girl: 'amy', key: 'briefingRain', agenda: true }) };
    const game = standInGame(briefingFeature, { briefing, companions: [amy], firstFrameDone: true, paused: false, startBriefing });
    briefingFeature.update(briefingFeature.setup(game), frame());
    expect(startBriefing).toHaveBeenCalled();
    expect(amy.voice.say).toHaveBeenCalledWith('briefingRain', { force: true, chance: 1 });
    expect(amy.agenda.mention).toHaveBeenCalled();
    expect(amy.voice).toMatchObject({ weatherSaid: true, forecastSaid: true, weatherAt: 0 });
  });

  it('waits for the first frame, and while the game is paused', () => {
    const briefing = { p: {}, steps: null, due: vi.fn(), next: vi.fn() };
    const game = standInGame(briefingFeature, { briefing, companions: [], firstFrameDone: false, paused: false, startBriefing: vi.fn() });
    briefingFeature.update(briefingFeature.setup(game), frame());
    expect(briefing.due).not.toHaveBeenCalled();
  });
});

describe('the shed\'s arrivals (updateShedTalk)', () => {
  it('waits ten seconds, then has a girl remark on what turned up, once', () => {
    const saySomethingAboutShed = vi.fn(() => ({}));
    const game = standInGame(shedTalkFeature, { shed: { arrivals: () => ['bench'] }, farm: { day: 2 }, saySomethingAboutShed });
    const h = shedTalkFeature.setup(game);
    shedTalkFeature.update(h, frame(9));
    expect(saySomethingAboutShed).not.toHaveBeenCalled();
    shedTalkFeature.update(h, frame(2));
    shedTalkFeature.update(h, frame(2));
    expect(saySomethingAboutShed).toHaveBeenCalledTimes(1);
    expect(saySomethingAboutShed).toHaveBeenCalledWith('shedArrived', { within: 25, chance: 0.5 });
  });
});
