import { describe, it, expect, vi } from 'vitest';
import { stream } from '../src/core/random.ts';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { teaFeature } from '../src/npc/teaFeature.ts';
import { looseMugsFeature } from '../src/npc/looseMugsFeature.ts';
import { steamFeature } from '../src/npc/steamFeature.ts';
import { rackLoadsFeature } from '../src/items/rackLoadsFeature.ts';
import { flaskFeature } from '../src/npc/flaskFeature.ts';
import { lunchFeature } from '../src/npc/lunchFeature.ts';
import { bonfireFeature } from '../src/npc/bonfireFeature.ts';
import { girlBenchFeature } from '../src/npc/girlBenchFeature.ts';
import { phoneCallFeature } from '../src/npc/phoneCallFeature.ts';
import { jumpersFeature } from '../src/npc/jumpersFeature.ts';
import { coatsFeature } from '../src/npc/coatsFeature.ts';
import { sleevesFeature } from '../src/npc/sleevesFeature.ts';
import { headgearFeature } from '../src/npc/headgearFeature.ts';
import { dieselMistakeFeature } from '../src/npc/dieselMistakeFeature.ts';
import { DEFAULT_LOOSE_PARAMS } from '../src/vehicle/looseThings.ts';
import { workSpot } from '../src/npc/girlBench.ts';

// Food, drink, the fire and what the girls wear as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic
// each drives (when tea goes on a rack, how a flask is offered, what a phone call does) has its own tests; these check what the feature does
// with what that logic says, and when it runs.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as these features see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, ...more } = {}) {
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state) },
    root: { position: at(x, z) },
    voice: { say: vi.fn() },
    availability: () => ({ free: true, canRemark: true }),
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null, auto = true, input = {}) => ({ dt, ridden, input, auto });
/** Sets the feature up on a stand-in game of `values` and returns [game, host]. */
const made = (feature, values) => {
  const game = standInGame(feature, values);
  return [game, feature.setup(game)];
};

describe('tea on the rack (updateTea)', () => {
  it('acts on each of the tea\'s events with what it was told, moves the mugs, and runs only on its own or when forced', () => {
    const handled = [];
    const tea = { forced: false, p: {}, update: vi.fn(() => [{ type: 'put' }]) };
    const mugs = { update: vi.fn() };
    const [game, h] = made(teaFeature, { tea, mugs, teaContext: (r) => ({ ridden: r }), handleTeaEvent: (e) => handled.push(e) });
    teaFeature.update(h, frame(0.1, 'quad'));
    expect(tea.update).toHaveBeenCalledWith(0.1, { ridden: 'quad' });
    expect(handled).toEqual([{ type: 'put' }]);
    expect(mugs.update).toHaveBeenCalledWith(0.1);
    expect(teaFeature.when(game, frame(0.1, null, false))).toBe(false);
    tea.forced = true;
    expect(teaFeature.when(game, frame(0.1, null, false))).toBe(true);
    expect(teaFeature.tuning(h).map((t) => t.name)).toEqual(['Tea on the rack']);
  });
});

describe('a mug creeping on a rack (updateLooseMugs)', () => {
  it('walks a mug on its quad\'s rack with the shake, and says it has gone over once it is off the edge', () => {
    const anchor = {};
    const mug = { parent: anchor, position: new THREE.Vector3() };
    const unit = { id: 'red', quad: { mugAnchor: anchor }, vibration: { intensity: 5 } };
    const handled = [];
    const loose = { x: 0.3, z: 0, dir: 0 };
    const tea = { mugOf: () => ({ spec: 'red' }), shaken: vi.fn(() => ({ type: 'fell' })) };
    const [, h] = made(looseMugsFeature, {
      teaMugs: { amy: mug }, tea, units: [unit], loose: { p: { ...DEFAULT_LOOSE_PARAMS, rackX: 0.2 }, random: stream(1, 'test') }, looseOf: () => loose,
      handleTeaEvent: (e) => handled.push(e),
    });
    looseMugsFeature.update(h, frame(0.1));
    expect(mug.position.x).toBeCloseTo(loose.x);
    expect(tea.shaken).toHaveBeenCalledWith('amy');
    expect(handled).toEqual([{ type: 'fell' }]);
  });

  it('leaves a mug alone once it is off the rack', () => {
    const mug = { parent: {}, position: new THREE.Vector3(9, 0, 9) };
    const unit = { id: 'red', quad: { mugAnchor: {} }, vibration: { intensity: 5 } };
    const [, h] = made(looseMugsFeature, {
      teaMugs: { amy: mug }, tea: { mugOf: () => ({ spec: 'red' }) }, units: [unit], loose: { p: DEFAULT_LOOSE_PARAMS, random: stream(1, 'test') }, looseOf: () => ({}),
      handleTeaEvent: () => {},
    });
    looseMugsFeature.update(h, frame());
    expect(mug.position.x).toBe(9);
  });
});

describe('steam off the tea (updateSteam)', () => {
  it('steams each mug by its age, ages the flask\'s tea, and blows the steam with the wind', () => {
    const mugs = { setSteam: vi.fn(), updateSteam: vi.fn() };
    const rackMug = {};
    const flaskSet = { userData: { age: 1, mugs: [{}, {}], hers: {} } };
    const wind = { x: 1, z: 0 };
    const [, h] = made(steamFeature, { weather: { temperature: 10 }, teaMugs: { amy: rackMug }, tea: { ageOf: () => 0 }, flaskSet, mugs, wind });
    steamFeature.update(h, frame(0.5));
    expect(mugs.setSteam.mock.calls[0][0]).toBe(rackMug);
    expect(mugs.setSteam.mock.calls[0][1]).toBeGreaterThan(0);
    expect(mugs.setSteam).toHaveBeenCalledTimes(4);
    expect(flaskSet.userData.age).toBe(1.5);
    expect(mugs.updateSteam).toHaveBeenCalledWith(0.5, wind);
  });
});

describe('the loads on the racks (updateRackLoads)', () => {
  it('asks for the racks each frame, as they are built after the list, and hands them the keys', () => {
    const game = standInGame(rackLoadsFeature);
    const h = rackLoadsFeature.setup(game);
    const rackLoads = { updateRackLoads: vi.fn() };
    game.rackLoads = rackLoads;
    const input = { isDown: () => false };
    rackLoadsFeature.update(h, frame(0.2, null, true, input));
    expect(rackLoads.updateRackLoads).toHaveBeenCalledWith(0.2, input);
  });
});

describe('tea from the flask (updateFlask)', () => {
  it('tells the flask whether she is sat on the rock, how far you are and whether she is sweet on you, and acts on what it says', () => {
    const spot = { x: 10, z: 0 };
    const amy = girl('amy', { x: 10, isResting: true, restPhase: 'sat', restSpot: spot });
    let seen = null;
    const handled = [];
    const flask = { active: true, girl: 'amy', p: {}, update: (dt, ctx) => ((seen = ctx), [{ type: 'pour' }]) };
    const [game, h] = made(flaskFeature, {
      flask, flaskSpot: spot, companions: [amy], player: { position: at(13, 4) }, favour: { mood: () => 'favoured' },
      flaskWeather: () => ({ rain: 0 }), handleFlaskEvent: (e) => handled.push(e),
    });
    flaskFeature.update(h, frame());
    expect(seen).toMatchObject({ girl: { free: true, seated: true, x: 10, z: 0 }, youDistance: 5, favoured: true, weather: { rain: 0 } });
    expect(handled).toEqual([{ type: 'pour' }]);
    expect(flaskFeature.when(game, frame(0.1, null, false))).toBe(true);
    flask.active = false;
    expect(flaskFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('lunch and a biscuit (updateLunch)', () => {
  it('has a girl sat by her bag eat, and tells lunch the hour, the day, how far you are and how hungry each is', () => {
    const spot = {};
    const amy = girl('amy', { x: 3, z: 4, isResting: true, restPhase: 'sat', restSpot: spot, needs: { hunger: 0.6 } });
    const eatLunch = vi.fn();
    let seen = null;
    const lunch = { p: {}, phase: () => 'go', update: (dt, ctx) => ((seen = ctx), []) };
    const biscuitTin = { update: vi.fn() };
    const [, h] = made(lunchFeature, {
      biscuitTin, companions: [amy], lunchWhere: { amy: { spot } }, lunch, camera: { position: at(0) }, daylight: { hour: 13 }, farm: { day: 4 },
      eatLunch, handleLunchEvent: () => {},
    });
    lunchFeature.update(h, frame());
    expect(biscuitTin.update).toHaveBeenCalledWith(0.1);
    expect(eatLunch).toHaveBeenCalledWith('amy');
    expect(seen).toEqual({ hour: 13, day: 4, youDistance: { amy: 5 }, girls: { amy: 0.6 } });
  });
});

describe('the bonfire (updateBonfire)', () => {
  const fireGame = (more = {}) => {
    const hud = { toast: vi.fn() };
    const bonfire = { burning: true, blazing: true, p: { dangerRange: 2 }, update: () => [{ type: 'out', why: 'rain' }] };
    const fireSit = { sessions: new Map(), p: { youRange: 5 }, seatOf: () => 0, update: vi.fn(() => []) };
    const values = {
      bonfire, bonfireView: { update: vi.fn() }, weather: { rain: 1 }, wind: { x: 0, z: 0 }, world: { layout: { bonfire: { x: 0, z: 0 } } },
      player: { position: at(5) }, hud, daylight: null, fireSpots: [{}], companions: [], fireSit, favour: { mood: () => 'fine' }, handleFireEvent: () => {},
      ...more,
    };
    return { values, hud, fireSit };
  };

  it('says the rain put it out, and tells you to mind it no more than every eight seconds', () => {
    const { values, hud } = fireGame();
    const game = standInGame(bonfireFeature);
    const h = bonfireFeature.setup(game);
    Object.assign(game, values); // built after the list is set up, as the fire's host does
    const ridden = { quad: { position: at(1) } };
    bonfireFeature.update(h, frame(1, ridden));
    bonfireFeature.update(h, frame(1, ridden));
    const toasts = hud.toast.mock.calls.map((c) => c[0]);
    expect(toasts.filter((t) => t === 'The rain has put the fire out')).toHaveLength(2);
    expect(toasts.filter((t) => t === 'Mind the fire!')).toHaveLength(1);
    for (let i = 0; i < 8; i++) bonfireFeature.update(h, frame(1, ridden));
    expect(hud.toast.mock.calls.filter((c) => c[0] === 'Mind the fire!')).toHaveLength(2);
  });

  it('tells the sit by the fire about each girl in it', () => {
    const spot = {};
    const amy = girl('amy', { x: 6, isResting: true, restPhase: 'sat', restSpot: spot });
    const { values, fireSit } = fireGame({ companions: [amy], fireSpots: [spot] });
    fireSit.sessions.set('amy', {});
    const [, h] = made(bonfireFeature, values);
    bonfireFeature.update(h, frame());
    expect(fireSit.update).toHaveBeenCalledWith(0.1, { blazing: true, girls: { amy: { free: true, seated: true, youNear: true, favoured: false } } });
  });
});

describe('a girl at the bench (updateGirlBench)', () => {
  it('has her work on the quad in the bay once she is there, and runs while she has a job on even when the girls are held', () => {
    const bay = { x: 0, z: 0, halfX: 2, halfZ: 3, yaw: 0 };
    const spot = workSpot(bay);
    const unit = { id: 'red', quad: {}, engine: { isRunning: false, state: 'off' } };
    const amy = girl('amy', { x: spot.x, z: spot.z, benchAt: null, workAtBench: vi.fn() });
    let seen = null;
    const girlBench = { active: true, pending: null, session: { unit: 'red', phase: 'work' }, girl: 'amy', update: (dt, ctx) => ((seen = ctx), []) };
    const [game, h] = made(girlBenchFeature, {
      girlBench, units: [unit], companions: [amy], world: { layout: { bay } }, bench: { isOpen: false, unitInBay: () => unit }, handleGirlBench: () => {},
    });
    girlBenchFeature.update(h, frame());
    expect(seen).toEqual({ girl: { there: true }, unitOk: true, benchOpen: false });
    expect(amy.benchAt).toEqual(spot);
    expect(amy.workAtBench).toHaveBeenCalledWith(girlBench.session, unit.quad);
    expect(girlBenchFeature.when(game, frame(0.1, null, false))).toBe(true);
    Object.assign(girlBench, { active: false, pending: { unit: 'red' } });
    expect(girlBenchFeature.when(game, frame(0.1, null, false))).toBe(true);
    Object.assign(girlBench, { active: false, pending: null });
    expect(girlBenchFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('a phone call (updatePhoneCall)', () => {
  it('keeps the phone at her ear while she talks, and tells the call whether she is at her spot and how far you are', () => {
    const idles = { name: 'stretch', left: 0, force: vi.fn() };
    const amy = girl('amy', { x: 1, callSpot: { x: 1, z: 0 }, standingIdles: idles });
    let seen = null;
    const phoneCalls = { active: true, girl: 'amy', session: { phase: 'talking' }, update: (dt, ctx) => ((seen = ctx), []) };
    const [game, h] = made(phoneCallFeature, { phoneCalls, companions: [amy], player: { position: at(4) }, handlePhoneCall: () => {} });
    phoneCallFeature.update(h, frame());
    expect(idles.force).toHaveBeenCalledWith('phoneCall');
    expect(idles.left).toBe(2);
    expect(seen).toEqual({ girl: { free: true, there: true, youDistance: 3 } });
    expect(phoneCallFeature.when(game, frame(0.1, null, false))).toBe(true);
    phoneCalls.active = false;
    expect(phoneCallFeature.when(game, frame(0.1, null, false))).toBe(false);
  });
});

describe('what the girls wear (updateJumpers, updateCoats, updateSleeves)', () => {
  it('runs the jumpers only while the girls act on their own, the coats told whether they do, and the sleeves every frame', () => {
    const layers = { updateJumpers: vi.fn(), updateCoats: vi.fn(), updateSleeves: vi.fn() };
    const [jg, jh] = made(jumpersFeature, { layers, jumpers: { p: {} } });
    const [, ch] = made(coatsFeature, { layers, coats: { p: {} } });
    const [, sh] = made(sleevesFeature, { layers });
    expect(jumpersFeature.when(jg, frame(0.1, null, false))).toBe(false);
    jumpersFeature.update(jh, frame(0.2));
    coatsFeature.update(ch, frame(0.2, null, false));
    sleevesFeature.update(sh, frame(0.2));
    expect(layers.updateJumpers).toHaveBeenCalledWith(0.2);
    expect(layers.updateCoats).toHaveBeenCalledWith(0.2, false);
    expect(layers.updateSleeves).toHaveBeenCalledWith(0.2);
    expect(coatsFeature.when).toBeNull();
    expect([...jumpersFeature.tuning(jh), ...coatsFeature.tuning(ch)].map((t) => t.name)).toEqual(['Jumpers', 'Wax jackets']);
  });
});

describe('helmets and goggles (updateHeadgear)', () => {
  const headgearGame = (watched) => {
    const amy = girl('amy', { x: 3, params: { helmetNags: 1 } });
    const headgear = { p: { praiseFavour: 0.2 }, you: { goggles: true }, update: vi.fn(() => [{ type: 'drop', girl: 'amy' }]), watch: vi.fn(() => watched) };
    const values = {
      headgear, companions: [amy], player: { isRiding: false, position: at(0) }, favour: { add: vi.fn() }, gogglesOverlay: { update: vi.fn() },
      menu: { isOpen: false }, headgearContext: () => ({}), handleHeadgearEvent: vi.fn(), syncHelmets: vi.fn(), girlRide: () => null,
    };
    return { amy, values };
  };

  it('acts on the helmets, draws them, and tells Amy how far you are on foot', () => {
    const { amy, values } = headgearGame({ type: 'nag', girl: 'amy' });
    const [, h] = made(headgearFeature, values);
    headgearFeature.update(h, frame());
    expect(values.handleHeadgearEvent).toHaveBeenCalledWith({ type: 'drop', girl: 'amy' });
    expect(values.syncHelmets).toHaveBeenCalled();
    expect(values.headgear.watch.mock.calls[0][1]).toEqual({ riding: false, speed: 0, girls: [{ id: 'amy', nags: true, canRemark: true, dist: 3 }] });
    expect(said(amy)).toEqual(['helmetNag']);
    expect(values.gogglesOverlay.update).toHaveBeenCalledWith(values.headgear.you, false);
  });

  it('has her pleased when you wear one, and likes you for it', () => {
    const { amy, values } = headgearGame({ type: 'praise', girl: 'amy' });
    const [, h] = made(headgearFeature, values);
    headgearFeature.update(h, frame());
    expect(said(amy)).toEqual(['helmetPraise']);
    expect(values.favour.add).toHaveBeenCalledWith('amy', 0.2);
  });
});

describe('red diesel by mistake (updateDieselMistake)', () => {
  const dieselGame = (job, quadMore = {}) => {
    const jess = girl('jess', { x: 1 });
    const quad = { position: at(0), speed: 0, fuel: { add: vi.fn() }, ...quadMore };
    const dieselMistake = { forced: false, p: {}, update: vi.fn(() => [{ type: 'go' }]), finished: vi.fn() };
    const values = {
      companions: [jess], dieselMistake, girlUnits: [{ id: 'red', quad }], dieselJob: job, dieselContext: (r) => ({ r }), handleDieselEvent: vi.fn(),
    };
    return { quad, values };
  };

  it('pours into the tank while she is beside it and nobody has it', () => {
    const job = { spec: 'red', left: 2, rate: 3, girl: 'jess' };
    const { quad, values } = dieselGame(job);
    const [game, h] = made(dieselMistakeFeature, values);
    dieselMistakeFeature.update(h, frame(0.5));
    expect(values.handleDieselEvent).toHaveBeenCalledWith({ type: 'go' });
    expect(quad.fuel.add).toHaveBeenCalledWith(1.5, 0, 1);
    expect(job.left).toBe(1.5);
    expect(game.dieselJob).toBe(job);
    expect(dieselMistakeFeature.when(game, frame(0.1, null, false))).toBe(false);
    values.dieselMistake.forced = true;
    expect(dieselMistakeFeature.when(game, frame(0.1, null, false))).toBe(true);
  });

  it('ends the pour when someone gets on', () => {
    const { quad, values } = dieselGame({ spec: 'red', left: 2, rate: 3, girl: 'jess' }, { rider: {} });
    const [game, h] = made(dieselMistakeFeature, values);
    dieselMistakeFeature.update(h, frame(0.5));
    expect(quad.fuel.add).not.toHaveBeenCalled();
    expect(game.dieselJob).toBeNull();
    expect(values.dieselMistake.finished).toHaveBeenCalled();
  });
});
