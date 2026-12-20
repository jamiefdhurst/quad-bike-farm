import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { favourFeature } from '../src/npc/favourFeature.ts';
import { pranksFeature } from '../src/npc/pranksFeature.ts';
import { cabShelterFeature } from '../src/npc/cabShelterFeature.ts';
import { sulkingFeature } from '../src/npc/sulkingFeature.ts';
import { comparingFeature } from '../src/npc/comparingFeature.ts';
import { strengthOpinionsFeature } from '../src/npc/strengthOpinionsFeature.ts';
import { nickingFeature } from '../src/npc/nickingFeature.ts';
import { daresFeature } from '../src/npc/daresFeature.ts';
import { throttleGrabFeature } from '../src/npc/throttleGrabFeature.ts';
import { backNapsFeature } from '../src/npc/backNapsFeature.ts';
import { rockPrankFeature } from '../src/npc/rockPrankFeature.ts';
import { drownOutFeature } from '../src/npc/drownOutFeature.ts';
import { fallingOutFeature } from '../src/npc/fallingOutFeature.ts';
import { romanceFeature } from '../src/npc/romanceFeature.ts';
import { banterFeature } from '../src/npc/banterFeature.ts';
import { mindsFeature, MindsHost } from '../src/npc/mindsHost.ts';
import { pairFeature } from '../src/npc/pairFeature.ts';
import { DEFAULT_PAIR_PARAMS } from '../src/npc/pair.ts';
import { Banter } from '../src/npc/banter.ts';
import { TUNE } from '../src/core/tuning.ts';

// How the girls feel about you and each other, as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic
// each drives (when a sulk starts, which banter is said) has its own tests; these check what the feature does with what that logic says, and
// that it runs under the condition its line in frame() had.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as these features see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, ...more } = {}) {
  const root = { position: at(x, z), rotation: { y: 0 } };
  root.getWorldPosition = (v) => v.copy(root.position);
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state) },
    root,
    tmpV: new THREE.Vector3(),
    voice: { say: vi.fn(() => 'a line') },
    availability: () => ({ free: true, canRemark: true }),
    quad: null,
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null, auto = true) => ({ dt, ridden, input: {}, auto });
const runs = (feature, game, fr) => !feature.when || feature.when(game, fr);
/** A cold, running engine that takes a choke. */
const coldQuad = () => ({ engine: { isRunning: true, temperature: 10, params: { warmLightThreshold: 50 } }, choke: 0, helperThrottle: 0 });

describe('favour (updateFavour)', () => {
  it('fades the scores each frame, and the girl giving you a ride earns it while her friend on foot loses it', () => {
    const quad = {};
    const jess = girl('jess', { state: 'driving', quad });
    const amy = girl('amy');
    const favour = { update: vi.fn(), add: vi.fn(), p: { ridePerSecond: 1, ignoredPerSecond: 2 } };
    const player = { seat: 'pillion' };
    const game = standInGame(favourFeature, { favour, player, companions: [jess, amy] });
    const host = favourFeature.setup(game);
    favourFeature.update(host, frame(0.5, { quad }));
    expect(favour.update).toHaveBeenCalledWith(0.5);
    expect(favour.add.mock.calls).toEqual([['jess', 0.5], ['amy', -1]]);
    player.seat = 'rider';
    favourFeature.update(host, frame(0.5, { quad }));
    expect(favour.add).toHaveBeenCalledTimes(2);
    expect(favourFeature.stage).toBe('farm features: faults');
  });
});

describe('pranks (updatePranks)', () => {
  it('runs only while the girls act on their own, and hands each event to the game', () => {
    const pranks = { update: vi.fn(() => [{ type: 'start' }]) };
    const prankContext = vi.fn(() => ({ ctx: true }));
    const handlePrankEvent = vi.fn();
    const game = standInGame(pranksFeature, { pranks, prankContext, handlePrankEvent });
    const host = pranksFeature.setup(game);
    const ridden = { quad: {} };
    expect(runs(pranksFeature, game, frame(0.1, ridden, false))).toBe(false);
    expect(runs(pranksFeature, game, frame(0.1, ridden, true))).toBe(true);
    pranksFeature.update(host, frame(0.1, ridden));
    expect(prankContext).toHaveBeenCalledWith(ridden);
    expect(pranks.update).toHaveBeenCalledWith(0.1, { ctx: true });
    expect(handlePrankEvent).toHaveBeenCalledWith({ type: 'start' });
  });
});

describe('shelter in a cab (updateCabShelter)', () => {
  it('runs on its own or for a sulk, and with autonomy off no weather sends anyone', () => {
    const ctxs = [];
    const cabShelter = { update: vi.fn((dt, ctx) => (ctxs.push({ ...ctx }), [{ type: 'in' }])) };
    const handleCabEvent = vi.fn();
    const sulking = { who: null };
    const game = standInGame(cabShelterFeature, { sulking, cabShelter, cabShelterContext: () => ({ rain: 0.8, warmth: 0.2 }), handleCabEvent });
    const host = cabShelterFeature.setup(game);
    expect(runs(cabShelterFeature, game, frame(0.1, null, false))).toBe(false);
    sulking.who = 'amy';
    expect(runs(cabShelterFeature, game, frame(0.1, null, false))).toBe(true);
    cabShelterFeature.update(host, frame(0.1, null, true));
    cabShelterFeature.update(host, frame(0.1, null, false));
    expect(ctxs).toEqual([{ rain: 0.8, warmth: 0.2 }, { rain: 0, warmth: 1 }]);
    expect(handleCabEvent).toHaveBeenCalledWith({ type: 'in' });
  });
});

describe('sulking in the cab (updateSulking)', () => {
  /** A stand-in with Amy sulking in the Tor, its engine `quad`. */
  function sulkGame(quad, events = []) {
    const amy = girl('amy');
    const sulking = { who: 'amy', isIn: () => true, update: vi.fn(() => events), drop: vi.fn() };
    const cabShelter = { of: () => ({ reason: 'sulk', state: 'in', cab: 'tor' }), drop: vi.fn() };
    const values = {
      companions: [amy], sulking, cabShelter, favour: { mood: () => 'neglected' }, bigs: { unitOf: () => ({ quad }) },
      sendToCab: vi.fn(() => true), handleCabEvent: vi.fn(),
    };
    const game = standInGame(sulkingFeature, values);
    return { game, amy, values, host: sulkingFeature.setup(game) };
  }

  it('sends her to a cab saying so, and runs on its own or while she sulks', () => {
    const { game, amy, values, host } = sulkGame(coldQuad(), [{ type: 'go', girl: 'amy' }]);
    sulkingFeature.update(host, frame());
    expect(values.sendToCab).toHaveBeenCalledWith('amy', 'sulk');
    expect(said(amy)).toEqual(['sulkGo']);
    expect(values.sulking.update.mock.calls[0][1].girls[0]).toMatchObject({ id: 'amy', neglected: true, cab: 'in' });
    expect(runs(sulkingFeature, game, frame(0.1, null, false))).toBe(true);
    values.sulking.who = null;
    expect(runs(sulkingFeature, game, frame(0.1, null, false))).toBe(false);
  });

  it('minds a cold engine while she sits in it and lets go once it is warm, and blips it while Jess revs', () => {
    const quad = coldQuad();
    const { game, host } = sulkGame(quad);
    sulkingFeature.update(host, frame());
    expect(quad.choke).toBeGreaterThan(0);
    expect(quad.helperThrottle).toBeGreaterThan(0);
    quad.engine.temperature = 80;
    sulkingFeature.update(host, frame());
    expect(quad.choke).toBe(0);
    expect(quad.helperThrottle).toBe(0);
    game.sulkRev = { quad, left: 0.15 };
    sulkingFeature.update(host, frame());
    expect(quad.helperThrottle).toBe(1);
    sulkingFeature.update(host, frame());
    expect(quad.helperThrottle).toBe(0);
    expect(game.sulkRev).toBeNull();
  });
});

describe('comparing notes (updateComparing)', () => {
  it('runs only on their own, and hands its steps to the game', () => {
    const comparing = { update: vi.fn(() => [{ type: 'say' }]) };
    const runComparing = vi.fn();
    const game = standInGame(comparingFeature, { comparing, comparingContext: () => ({ floorFree: true }), runComparing });
    const host = comparingFeature.setup(game);
    expect(runs(comparingFeature, game, frame(0.1, null, false))).toBe(false);
    comparingFeature.update(host, frame());
    expect(comparing.update).toHaveBeenCalledWith(0.1, { floorFree: true });
    expect(runComparing).toHaveBeenCalledWith([{ type: 'say' }]);
  });
});

describe('what each quad is good at (updateStrengthOpinions)', () => {
  it('teaches a girl riding a quad up a hill a little of what that one is good at, and nothing off it', () => {
    const quad = { unit: { id: 'red', spec: { strength: 'hill' } }, groundUnder: () => ({ climb: 0.5, mud: 0, tarmac: 0, speed: 5 }) };
    const ride = vi.fn();
    const amy = girl('amy', { state: 'driving', quad, opinion: { ride } });
    const jess = girl('jess', { quad, opinion: { ride } });
    const game = standInGame(strengthOpinionsFeature, { companions: [amy, jess] });
    strengthOpinionsFeature.update(strengthOpinionsFeature.setup(game), frame());
    expect(ride.mock.calls).toEqual([[0.1, 'red', 'hill']]);
  });
});

describe('nicking your quad (updateNicking)', () => {
  it('tears it up, burns fuel and laughs while she has it, and drops a job that came to nothing', () => {
    const job = { phase: 'away', quad: { churn: 0, fuel: { litres: 5 } }, laughed: 0 };
    const jess = girl('jess', { state: 'driving', nickJob: job });
    const amy = girl('amy', { nickJob: { phase: 'away' } });
    const nicking = { p: { churn: 0.8, extraBurn: 1, laughGap: 0.05 }, update: vi.fn() };
    const nickContext = vi.fn(() => ({}));
    const game = standInGame(nickingFeature, { companions: [jess, amy], nicking, nickContext });
    const ridden = { quad: {} };
    expect(runs(nickingFeature, game, frame(0.1, ridden, false))).toBe(false);
    nickingFeature.update(nickingFeature.setup(game), frame(0.1, ridden));
    expect(nickContext).toHaveBeenCalledWith(ridden);
    expect(job.quad.churn).toBe(0.8);
    expect(job.quad.fuel.litres).toBeCloseTo(4.9);
    expect(said(jess)).toEqual(['nickLaugh']);
    expect(amy.nickJob).toBeNull();
  });
});

describe('Jess\'s dares (updateDares)', () => {
  it('tells the dares how far you are from the ramp\'s lip and whether you are at the ford, riding', () => {
    const dares = { update: vi.fn(() => [{ type: 'dare' }]) };
    const handleDare = vi.fn();
    const layout = { jumpRamp: { x: 0, z: 0, yaw: 0, length: 2 }, hill: { lane: { x: 50 }, stream: { z: 50, halfWidth: 1, ford: { halfWidth: 2 } } } };
    const quad = { speed: -4, airborne: false, isTipped: false, position: new THREE.Vector3(0, 0, 3) };
    const player = { seat: 'rider' };
    const game = standInGame(daresFeature, { dares, boardUnit: { model: 'red', quad }, player, world: { layout }, handleDare });
    const host = daresFeature.setup(game);
    daresFeature.update(host, frame());
    expect(dares.update.mock.calls[0][1]).toMatchObject({ rider: true, moto: false, speed: 4, nearRamp: 1, atFord: false });
    expect(handleDare).toHaveBeenCalledWith({ type: 'dare' });
    quad.position.set(50, 0, 50);
    daresFeature.update(host, frame());
    expect(dares.update.mock.calls[1][1].atFord).toBe(true);
    player.seat = 'pillion';
    daresFeature.update(host, frame());
    expect(dares.update.mock.calls[2][1]).toBeNull();
  });
});

describe('a hand on the throttle (updateThrottleGrab)', () => {
  it('says the grab and the letting go, reaches her hand round and opens the quad you ride, and lets go of any other', () => {
    const quad = { engine: { isRunning: true }, forwardSpeed: 3, handThrottle: 0 };
    const other = { handThrottle: 0.5 };
    const seat = { seatKind: 'pillion', nap: { asleep: false }, pillion: { throttleReach: 0 } };
    const jess = girl('jess', { state: 'seated', quad, ...seat });
    const amy = girl('amy', { ...seat, pillion: { throttleReach: 0.3 } });
    let ctx = null;
    const throttleGrab = {
      update: (dt, c) => ((ctx = c), [{ type: 'start', girl: 'jess' }, { type: 'end', girl: 'amy' }]),
      grab: { girl: 'jess' }, reach: 0.7, throttle: 0.4,
    };
    const game = standInGame(throttleGrabFeature, { companions: [jess, amy], menu: { isOpen: false }, throttleGrab, girlUnits: [{ quad }, { quad: other }], seed: 1 });
    throttleGrabFeature.update(throttleGrabFeature.setup(game), frame(0.1, { quad }));
    expect(ctx).toEqual({ riding: true, speed: 3, girls: [{ id: 'jess', onBack: true }, { id: 'amy', onBack: false }] });
    expect(said(jess)).toEqual(['grabGo']);
    expect(said(amy)).toEqual(['grabSorry']);
    expect([jess.pillion.throttleReach, amy.pillion.throttleReach]).toEqual([0.7, 0]);
    expect([quad.handThrottle, other.handThrottle]).toEqual([0.4, 0]);
  });
});

describe('asleep on the back (updateBackNaps)', () => {
  it('drops her off to one side and wakes her through the game, on the back of the quad you ride', () => {
    const quad = { engine: { isRunning: true }, forwardSpeed: 6 };
    const events = [[{ type: 'asleep' }], [{ type: 'wake', how: 'jolt' }]];
    const ctxs = [];
    const nap = { side: 0, depth: 0.6, update: vi.fn((dt, ctx) => (ctxs.push(ctx), events.shift() ?? [])) };
    const amy = girl('amy', {
      state: 'seated', quad, seatKind: 'pillion', nap, voice: { say: vi.fn(), level: 0.2 }, needs: { sleep: 0.7 }, params: { napProne: 1 },
      pillion: { dynamics: { accel: { forward: 0.5, up: -2 } }, nap: 0, napSide: 0 },
    });
    const napWoke = vi.fn();
    const game = standInGame(backNapsFeature, { companions: [amy], menu: { isOpen: false }, napWoke, seed: 1 });
    const host = backNapsFeature.setup(game);
    backNapsFeature.update(host, frame(0.1, { quad }));
    expect(ctxs[0]).toMatchObject({ onBack: true, riding: true, speed: 6, accel: 0.5, jolt: 2, shake: 0.2, sleepy: 0.7, prone: 1 });
    expect([-1, 1]).toContain(nap.side);
    expect([amy.pillion.nap, amy.pillion.napSide]).toEqual([0.6, nap.side]);
    backNapsFeature.update(host, frame(0.1, { quad }));
    expect(napWoke).toHaveBeenCalledWith(amy, 'jolt');
  });

  it('leans her either way as she drops off, from the game\'s seed', () => {
    const sides = new Set();
    for (let seed = 1; seed <= 12; seed++) {
      const nap = { side: 0, depth: 0.5, update: () => [{ type: 'asleep' }] };
      const amy = girl('amy', {
        nap, voice: { say: vi.fn(), level: 0 }, needs: { sleep: 1 }, params: { napProne: 1 },
        pillion: { dynamics: { accel: { forward: 0, up: 0 } }, nap: 0, napSide: 0 },
      });
      const game = standInGame(backNapsFeature, { companions: [amy], menu: { isOpen: false }, napWoke: vi.fn(), seed });
      backNapsFeature.update(backNapsFeature.setup(game), frame());
      sides.add(nap.side);
    }
    expect([...sides].sort()).toEqual([-1, 1]);
  });
});

describe('the rock prank (updateRockPrank)', () => {
  it('makes its state the first time it runs, counts to the next, and lets go of the blip once it is over', () => {
    const revOff = { clock: 10 };
    const game = standInGame(rockPrankFeature, { revOff });
    const host = rockPrankFeature.setup(game);
    expect(runs(rockPrankFeature, game, frame(0.1, null, false))).toBe(false);
    rockPrankFeature.update(host, frame(0.5));
    expect(game.rockPrank).toEqual({ until: 0, quad: null, next: -0.5 });
    const quad = { helperThrottle: 1 };
    Object.assign(game.rockPrank, { quad, until: 10.4, next: 120 });
    rockPrankFeature.update(host, frame(0.1));
    expect(quad.helperThrottle).toBe(1);
    revOff.clock = 10.5;
    rockPrankFeature.update(host, frame(0.1));
    expect(quad.helperThrottle).toBe(0);
    expect(game.rockPrank.quad).toBeNull();
  });
});

describe('drowning her out (updateDrownOut)', () => {
  /** Jess sat on a running quad and Amy mid-sentence; the drown-out's own logic stood in for. */
  function drownGame(more = {}) {
    const quad = { helperThrottle: 0 };
    const jess = girl('jess', { state: 'seated', quad });
    const amy = girl('amy', { x: 3, voice: { say: vi.fn(), cut: vi.fn(), chatter: { speakingUntil: 5, time: 3 } } });
    const game = standInGame(drownOutFeature, {
      companions: [jess, amy], menu: { isOpen: false }, revOff: { answering: () => false }, revOffQuad: (c) => c.quad, ...more,
    });
    const host = drownOutFeature.setup(game);
    let ctx = null;
    host.drownOut = { update: (dt, c) => ((ctx = c), [{ type: 'rev' }]), throttleFor: () => 1 };
    return { quad, jess, amy, host, ctx: () => ctx };
  }

  it('has Jess rev over Amy, who is cut off, and keeps its tuning', () => {
    const { quad, jess, amy, host, ctx } = drownGame();
    drownOutFeature.update(host, frame());
    expect(ctx()).toEqual({ jessCanRev: true, amyLeft: 2, distance: 3 });
    expect(amy.voice.cut).toHaveBeenCalled();
    expect(said(jess)).toEqual(['drownRev']);
    expect(quad.helperThrottle).toBe(1);
    const groups = drownOutFeature.tuning(drownOutFeature.setup(standInGame(drownOutFeature, { companions: [], menu: {}, revOff: {}, revOffQuad: () => null })));
    expect(groups.map((t) => [t.category, t.name])).toEqual([[TUNE.girlsAndYou, 'Drowning out']]);
  });

  it('leaves the quad alone while the rock prank has it', () => {
    const quad = { helperThrottle: 0 };
    const { host, ctx } = drownGame({ rockPrank: { quad } });
    host.game.companions[0].quad = quad;
    drownOutFeature.update(host, frame());
    expect(ctx().jessCanRev).toBe(false);
    expect(quad.helperThrottle).toBe(0);
  });
});

describe('falling out (updateFallingOut)', () => {
  function fallGame(active = true) {
    const walk = vi.fn();
    const more = { others: () => [], walkTo: walk };
    const amy = girl('amy', more);
    const jess = girl('jess', { x: 2, ...more });
    const fallingOut = {
      p: { togetherRange: 6, togetherNearYou: 8, sideRange: 5, apartRange: 5 }, active, clock: 20, cause: { kind: 'race' },
      update: vi.fn(() => 'event'), wantsToTell: (id) => id === 'amy', tell: vi.fn(),
    };
    const values = {
      companions: [amy, jess], fallingOut, makeUp: { update: vi.fn(), busy: () => false }, player: { position: at(1, 1) },
      talkFloor: { left: 0 }, menu: { isOpen: false }, world: { fields: null, heightAt: () => 2 }, handleFallingOut: vi.fn(),
    };
    const game = standInGame(fallingOutFeature, values);
    return { game, amy, walk, values, host: fallingOutFeature.setup(game) };
  }

  it('runs on its own or while they are fallen out', () => {
    const { game, values } = fallGame(false);
    expect(runs(fallingOutFeature, game, frame(0.1, null, false))).toBe(false);
    values.fallingOut.active = true;
    expect(runs(fallingOutFeature, game, frame(0.1, null, false))).toBe(true);
  });

  it('has each tell you her side, runs it down faster stood together by you, and sends each further off, not every frame', () => {
    const { amy, walk, values, host } = fallGame();
    fallingOutFeature.update(host, frame());
    expect(values.makeUp.update).toHaveBeenCalledWith(0.1);
    expect(values.fallingOut.update).toHaveBeenCalledWith(0.1, true);
    expect(values.handleFallingOut).toHaveBeenCalledWith('event');
    expect(said(amy)).toEqual(['sideRace']);
    expect(walk).toHaveBeenCalledTimes(2);
    const [target] = walk.mock.calls[0];
    expect([target.x, target.y, target.z]).toEqual([-8, 2, 0]);
    fallingOutFeature.update(host, frame());
    expect(walk).toHaveBeenCalledTimes(2);
  });
});

describe('round the back of the barn (updateRomance)', () => {
  function romanceGame(tryst = null) {
    const amy = girl('amy');
    const quad = { isTipped: false };
    const values = {
      companions: [amy],
      romance: { lockedGirl: 'amy', p: { betrayScore: -5 }, update: vi.fn(() => [{ type: 'ask' }]), betray: vi.fn() },
      favour: { unlock: vi.fn() }, tryst, riddenUnit: { quad }, world: { layout: {}, heightAt: () => 0 }, player: { moveTo: vi.fn() },
      hud: { setFade: vi.fn() }, herOn: () => amy, romanceContext: () => ({}), handleRomanceEvent: vi.fn(), lookAtHer: vi.fn(), endTryst: vi.fn(),
    };
    const game = standInGame(romanceFeature, values);
    return { game, amy, quad, values, host: romanceFeature.setup(game) };
  }

  it('asks the romance each frame on its own, and runs while a scene plays', () => {
    const { game, values, host } = romanceGame();
    expect(runs(romanceFeature, game, frame(0.1, null, false))).toBe(false);
    romanceFeature.update(host, frame());
    expect(values.handleRomanceEvent).toHaveBeenCalledWith({ type: 'ask' });
    game.tryst = {};
    expect(runs(romanceFeature, game, frame(0.1, null, false))).toBe(true);
  });

  it('never forgives you tipping the quad you share with the girl you are locked in with', () => {
    const { amy, quad, values, host } = romanceGame();
    romanceFeature.update(host, frame());
    quad.isTipped = true;
    romanceFeature.update(host, frame());
    expect(values.romance.betray).toHaveBeenCalledWith('amy');
    expect(values.favour.unlock).toHaveBeenCalledWith('amy', -5);
    expect(said(amy)).toEqual(['betrayed']);
  });

  it('plays the scene through its moment and its end, with the fade, and asks nothing new meanwhile', () => {
    const scene = { kind: 'quad', fade: 0.5, update: () => ['moment', 'done'] };
    const { game, amy, values, host } = romanceGame();
    game.tryst = { scene, girl: amy };
    romanceFeature.update(host, frame());
    expect(values.lookAtHer).toHaveBeenCalledWith(amy);
    expect(said(amy)).toEqual(['trystQuad']);
    expect(values.endTryst).toHaveBeenCalledWith(amy, 'quad');
    expect(values.hud.setFade).toHaveBeenCalledWith(0.5);
    expect(values.romance.update).not.toHaveBeenCalled();
  });
});

describe('the girls bickering (updateBanter)', () => {
  function banterGame() {
    const voice = () => ({ say: vi.fn(), speak: vi.fn(() => 1), cut: vi.fn(), head: at(0) });
    const amy = girl('amy', { state: 'walking', opinion: {}, params: { voice: 'a' }, voice: voice() });
    const jess = girl('jess', { state: 'walking', x: 30, opinion: {}, params: { voice: 'b' }, voice: voice() });
    const values = {
      companions: [amy, jess], banterWatch: { triggers: () => [] }, camera: { position: at(0) }, menu: { isOpen: false },
      player: { isRiding: false, position: at(100), velocity: { x: 0, z: 0 } }, world: { props: {} }, units: [], favour: { rivalry: () => null },
      pubVisit: { triggers: () => [] }, raceResult: { winner: 'jess', loser: 'amy' }, convoySwapped: null, race: { rivalry: () => null },
      strengthTruth: () => 0, strengthIds: () => [], earlier: { triggers: () => [], spoke: vi.fn() }, dayEvents: { list: [] },
      fallingOut: { active: false }, fallingOutEvents: [{ when: 'fellOut', edge: true }], talkFloor: { left: 0, banter: true },
      gossip: { busy: false, p: { noticeRange: 20 }, update: vi.fn(() => []) }, comparing: { busy: false }, noteFriction: vi.fn(),
      girlSees: () => false, notice: vi.fn(),
    };
    const game = standInGame(banterFeature, values);
    return { game, values, host: banterFeature.setup(game) };
  }

  it('makes banter the first time it runs, as it was', () => {
    const { game, host } = banterGame();
    expect(game.banter).toBeUndefined();
    banterFeature.update(host, frame());
    expect(game.banter).toBeInstanceOf(Banter);
  });

  it('raises what has just happened, notes the friction a dig makes, and has them gossip', () => {
    const { game, values, host } = banterGame();
    const update = vi.fn(() => ({ when: 'strengths' }));
    game.banter = { busy: false, update };
    banterFeature.update(host, frame());
    expect(update.mock.calls[0][1].map((t) => t.when)).toEqual(['raced', 'fellOut']);
    expect(update.mock.calls[0][3]).toBe(true);
    expect(game.raceResult).toBeNull();
    expect(values.earlier.spoke).toHaveBeenCalledWith({ when: 'strengths' });
    expect(values.noteFriction).toHaveBeenCalledWith('digs');
    expect(host.strengthTurn).toBe(true);
    expect(values.talkFloor.banter).toBe(false);
    expect(values.gossip.update.mock.calls[0][1]).toMatchObject({ you: { x: 100, z: 0, onFoot: true }, loud: false, floorFree: true });
  });
});

describe('the girls\' minds (updateMinds)', () => {
  it('is made as game.mindsHost and runs her needs and choices with the frame\'s step and the quad you ride', () => {
    expect([mindsFeature.field, mindsFeature.stage]).toEqual(['mindsHost', 'girls: village']);
    const guard = { run: vi.fn() };
    const game = standInGame(mindsFeature, { companions: [], guard, seed: 1 });
    const host = mindsFeature.setup(game);
    expect(host).toBeInstanceOf(MindsHost);
    const ridden = { quad: {} };
    mindsFeature.update(host, frame(0.2, ridden));
    expect(host.ridden).toBe(ridden);
    expect(guard.run.mock.calls.map((c) => c[0])).toEqual(['updateGirlShed', 'updateMoverWatch']);
  });
});

describe('the two stood together (updatePair)', () => {
  it('turns each to the other while both are free and together, and neither while they are fallen out', () => {
    const more = { freeToTurn: () => true, pairFacing: null };
    const amy = girl('amy', more);
    const jess = girl('jess', { x: 1.5, ...more });
    const pair = { p: DEFAULT_PAIR_PARAMS, update: vi.fn(), together: () => true };
    const fallingOut = { active: false };
    const game = standInGame(pairFeature, { companions: [amy, jess], pair, camera: { position: at(50, 50) }, player: { isRiding: true }, fallingOut });
    const host = pairFeature.setup(game);
    pairFeature.update(host, frame());
    expect(pair.update).toHaveBeenCalledWith(0.1);
    expect(amy.pairFacing).toBeCloseTo(Math.PI / 2);
    expect(jess.pairFacing).toBeCloseTo(-Math.PI / 2);
    fallingOut.active = true;
    pairFeature.update(host, frame());
    expect([amy.pairFacing, jess.pairFacing]).toEqual([null, null]);
  });
});
