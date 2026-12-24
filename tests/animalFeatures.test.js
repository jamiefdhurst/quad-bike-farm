import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { flockFeature } from '../src/world/flockFeature.ts';
import { wildlifeFeature } from '../src/world/wildlifeFeature.ts';
import { farmBirdsFeature } from '../src/world/farmBirdsHost.ts';
import { catFeature } from '../src/world/catFeature.ts';
import { dogFeature } from '../src/world/dogFeature.ts';
import { farmAnimalsFeature } from '../src/world/farmAnimalsFeature.ts';
import { fenceFeature } from '../src/world/fenceFeature.ts';
import { sprayerFeature } from '../src/world/sprayerFeature.ts';
import { harrowsFeature } from '../src/world/harrowsFeature.ts';
import { hayFeature } from '../src/world/hayFeature.ts';
import { mowingFeature } from '../src/world/mowingFeature.ts';
import { snowJobFeature } from '../src/world/snowJobFeature.ts';
import { baleSpikeFeature } from '../src/items/baleSpikeFeature.ts';
import { logSplitterFeature } from '../src/items/logSplitterFeature.ts';
import { DEFAULT_FLOCK_PARAMS } from '../src/world/flock.ts';
import { DEFAULT_CAT_PARAMS } from '../src/world/cat.ts';
import { DEFAULT_DOG_PARAMS } from '../src/world/dog.ts';
import { DEFAULT_FENCE_PARAMS } from '../src/world/electricFence.ts';
import { TUNE } from '../src/core/tuning.ts';

// The animals and the field work as features on the list (#1890), each on a stand-in game that holds it to its needs. The animals' own rules
// (when a sheep bleats, where the cat lies) have their own tests; these check what each feature does with what those rules say.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as the animals see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, canRemark = true, ...more } = {}) {
  return {
    character: { id },
    fsm: { is: (...s) => s.includes(state) },
    root: { position: at(x, z), rotation: { y: 0 } },
    voice: { say: vi.fn() },
    availability: () => ({ free: true, canRemark }),
    react: vi.fn(),
    quad: null,
    nap: { asleep: false },
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null, input = {}) => ({ dt, ridden, input, auto: true });
const unitAt = (id, x, z = 0, more = {}) => ({ id, quad: { position: at(x, z), speed: 0, yaw: 0, ...more }, engine: { isRunning: false } });
const you = (x = 0, z = 0) => ({ position: at(x, z), isRiding: false, velocity: { x: 0, z: 0 }, yaw: 0 });
const flat = { groundHeightAt: () => 2 };

describe('the flocks (updateFlock)', () => {
  it('tells each flock what threatens it, plays its bleats on the ground with their pitch, and tunes the sheep', () => {
    let threats = null;
    const flock = { update: (dt, t) => ((threats = t), [{ x: 5, z: 6, pitch: 1.2, loud: true }]) };
    const view = { update: vi.fn() };
    const sheepAudio = { bleat: vi.fn() };
    const game = standInGame(flockFeature, {
      flocks: [{ flock, view }], flockParams: { ...DEFAULT_FLOCK_PARAMS }, units: [unitAt('red', 10)], player: you(), companions: [girl('amy', { x: 3 })],
      sheepAudio, world: flat,
    });
    const h = flockFeature.setup(game);
    flockFeature.update(h, frame());
    expect(threats).toHaveLength(3);
    expect(sheepAudio.bleat).toHaveBeenCalledWith({ x: 5, z: 6, pitch: 1.2, loud: true, y: 2.7 });
    expect(view.update).toHaveBeenCalled();
    expect(flockFeature.tuning(h)[0]).toMatchObject({ category: TUNE.world, name: 'Sheep' });
  });

  it('does nothing and tunes nothing on a farm with no hill', () => {
    const game = standInGame(flockFeature, { flocks: [], units: [], player: you(), companions: [], world: flat });
    const h = flockFeature.setup(game);
    expect(() => flockFeature.update(h, frame())).not.toThrow();
    expect(flockFeature.tuning(h)).toEqual([]);
  });
});

/** A stand-in for the wildlife, with a pheasant that bursts out each step. */
function wildlifeGame(more = {}) {
  const amy = girl('amy');
  const notice = vi.fn();
  const wildlifeAudio = { thump: vi.fn(), call: vi.fn(), burst: vi.fn() };
  const game = standInGame(wildlifeFeature, {
    rabbits: { update: () => [{ x: 1, z: 1, thump: true }] },
    pheasants: { update: (dt, threats, first) => (first.x === 7 ? [{ kind: 'burst', x: 4, z: 4, strength: 0.8 }] : []) },
    wildlifeView: { update: vi.fn() }, wildlifeAudio, wildlifeParams: {}, daylight: { darkness: 0.5 }, units: [unitAt('red', 20)], player: you(7),
    companions: [amy], world: flat, notice, ...more,
  });
  return { game, notice, wildlifeAudio };
}

describe('the rabbits and pheasants (updateWildlife)', () => {
  it('thumps a rabbit, bursts a pheasant (you first among what it shies from) and tells the girls', () => {
    const { game, notice, wildlifeAudio } = wildlifeGame();
    const h = wildlifeFeature.setup(game);
    wildlifeFeature.update(h, frame());
    expect(wildlifeAudio.thump).toHaveBeenCalledWith({ x: 1, y: 2.3, z: 1 });
    expect(wildlifeAudio.burst).toHaveBeenCalledWith({ x: 4, y: 2.5, z: 4, strength: 0.8 });
    expect(notice).toHaveBeenCalledWith('pheasant', { x: 4, y: 2.5, z: 4 }, { key: 'pheasant', strength: 0.8 });
    expect(game.wildlifeView.update).toHaveBeenCalledWith(0.1, 0.5);
  });

  it('plays a call with no notice', () => {
    const { game, notice, wildlifeAudio } = wildlifeGame();
    const h = wildlifeFeature.setup(game);
    h.firePheasant({ kind: 'call', x: 1, z: 2 });
    expect(wildlifeAudio.call).toHaveBeenCalledWith({ x: 1, y: 2.5, z: 2 });
    expect(notice).not.toHaveBeenCalled();
  });
});

const BARN = { x: -64, z: 60, yaw: 0, halfX: 5.2, halfZ: 4.6, wall: 0.2, wallHeight: 4.2, ridge: 6.3, door: { halfWidth: 2.3, height: 3.2 } };

describe('the farm\'s birds (updateFarmBirds)', () => {
  it('is set up on the list, as the panel finds it, with its two groups in the Tune tab', () => {
    const hub = { ctx: null };
    const game = standInGame(farmBirdsFeature, {
      world: { fields: { hedges: [], inGap: () => false }, layout: { hill: null, fieldLandmarks: [], barn: BARN }, groundHeightAt: () => 0 },
      seed: 1, wildlifeAudio: { out: () => null }, audioHub: hub, camera: { position: at(0) }, daylight: { hour: 12, p: {} }, date: { month: 6 },
      weather: { rain: 0, snow: 0, peak: 15 },
    });
    expect(farmBirdsFeature.field).toBe('farmBirdsHost');
    const h = farmBirdsFeature.setup(game);
    expect(farmBirdsFeature.tuning(h).map((t) => t.name)).toEqual(['Farm birds', 'Far sounds']);
    h.update = vi.fn();
    farmBirdsFeature.update(h, frame(0.2));
    expect(h.update).toHaveBeenCalledWith(0.2);
  });
});

/** A stand-in for the cat, and what its update was told. */
function catGame({ events = [], enabled = 1, units = [] } = {}) {
  const amy = girl('amy', { x: 2 });
  const seen = [];
  const cat = { update: (dt, ctx) => (seen.push(ctx), events), at: () => ({ x: 0, z: 0 }), purring: 0 };
  const catAudio = { mew: vi.fn(), update: vi.fn() };
  const game = standInGame(catFeature, {
    cat, catView: { root: { visible: true }, update: vi.fn() }, catAudio, catParams: { ...DEFAULT_CAT_PARAMS, enabled }, catForceShelter: false,
    weather: { warmth: 0.5, rain: 0, snow: 0, temperature: 15 }, daylight: { darkness: 0 }, units, boardUnit: null, player: you(), companions: [amy],
    world: { inBarn: () => false },
  });
  return { game, amy, seen, catAudio };
}

describe('the cat (updateCat)', () => {
  it('offers a warm, open quad standing still as a perch, and a girl stood about as a friend', () => {
    const model = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    model.position.y = 0.5; // its top a metre up
    const quad = unitAt('red', 5, 0, { model });
    quad.engine = { isRunning: false, rpm: 0, soak: 0.8, params: {} };
    const { game, seen } = catGame({ units: [quad] });
    const h = catFeature.setup(game);
    catFeature.update(h, frame());
    expect(seen[0].perches).toEqual([expect.objectContaining({ id: 'red', y: 0.62, taken: false })]);
    expect(seen[0].friends).toEqual([expect.objectContaining({ id: 'amy', free: true })]);
    expect(h.perchHeight(quad)).toBeCloseTo(0.62);
  });

  it('cries and has a girl say so when it flees, and is hidden and still while switched off', () => {
    const { game, amy, catAudio } = catGame({ events: [{ kind: 'fled', x: 1, z: 1 }] });
    const h = catFeature.setup(game);
    catFeature.update(h, frame());
    expect(catAudio.mew).toHaveBeenCalledWith({ kind: 'fled', x: 1, z: 1 }, 'cry');
    expect(said(amy)).toEqual(['catFled']);
    const off = catGame({ enabled: 0, events: [{ kind: 'fled', x: 1, z: 1 }] });
    catFeature.update(catFeature.setup(off.game), frame());
    expect(off.game.catView.root.visible).toBe(false);
    expect(off.seen).toEqual([]);
  });
});

/** A stand-in for the dog. */
function dogGame({ events = [], catchUp = false, boardUnit = null, companions = [girl('amy', { state: 'walking', x: 4 })] } = {}) {
  const dog = { update: vi.fn(() => events), at: () => ({ x: 0, z: 0 }), panting: 0, catchUp: () => catchUp, place: vi.fn() };
  const dogAudio = { bark: vi.fn(), yelp: vi.fn(), update: vi.fn() };
  const game = standInGame(dogFeature, {
    dog, dogView: { root: { visible: true }, update: vi.fn(), bark: vi.fn() }, dogAudio, snoreAudio: { update: vi.fn() },
    dogParams: { ...DEFAULT_DOG_PARAMS }, places: { p: { dozeSnoreRange: 12 } }, units: boardUnit ? [boardUnit] : [], boardUnit, player: you(), companions,
    herOnBack: () => null, quadUser: () => null,
  });
  return { game, dog, dogAudio };
}

describe('the dog (updateDog)', () => {
  it('puts her down beside you on the first frame, then follows on, and keeps what she was told for the panel', () => {
    const { game, dog } = dogGame();
    const h = dogFeature.setup(game);
    dogFeature.update(h, frame());
    dogFeature.update(h, frame());
    expect(dog.place).toHaveBeenCalledTimes(1);
    expect(dog.place).toHaveBeenCalledWith(3, 3);
    expect(h.ctx.girls).toEqual([expect.objectContaining({ id: 'amy', x: 4 })]);
    expect(game.snoreAudio.update).toHaveBeenCalledTimes(2);
  });

  it('offers the rack of the quad you ride, and barks and has a girl remark when she hops up', () => {
    const anchor = new THREE.Object3D();
    anchor.position.set(1, 1, 1);
    anchor.updateMatrixWorld();
    const red = unitAt('red', 0, 0, { mugAnchor: anchor });
    const amy = girl('amy');
    const { game, dogAudio } = dogGame({ boardUnit: red, companions: [amy], events: [{ kind: 'bark', x: 0, z: 0 }, { kind: 'mounted', x: 0, z: 0 }] });
    const h = dogFeature.setup(game);
    dogFeature.update(h, frame(0.1, red));
    expect(h.ctx.rack).toMatchObject({ id: 'red', x: 1, y: 1, z: 1, ok: true });
    expect(h.ctx.owner.riding).toBe(true);
    expect(dogAudio.bark).toHaveBeenCalled();
    expect(game.dogView.bark).toHaveBeenCalled();
    expect(said(amy)).toEqual(['dogMounted']);
  });

  it('keeps her off a rack with a girl on the back or on a tipped quad', () => {
    const red = unitAt('red', 0, 0, { mugAnchor: new THREE.Object3D() });
    const { game } = dogGame({ boardUnit: red, companions: [] });
    let onBack = girl('jess');
    const g = new Proxy(game, { get: (t, n) => (n === 'herOnBack' ? () => onBack : t[n]), has: (t, n) => n in t });
    const h = dogFeature.setup(g);
    dogFeature.update(h, frame(0.1, red));
    expect(h.ctx.rack.ok).toBe(false);
    onBack = null;
    red.quad.isTipped = true;
    dogFeature.update(h, frame(0.1, red));
    expect(h.ctx.rack.ok).toBe(false);
    red.quad.isTipped = false;
    dogFeature.update(h, frame(0.1, red));
    expect(h.ctx.rack.ok).toBe(true);
  });
});

describe('the hens and the pig (updateFarmAnimals)', () => {
  it('scatters the hens with a squawk and a word from the farm jobs, and grunts', () => {
    const say = vi.fn();
    let ctx = null;
    const farmAnimals = { pig: { x: 10, z: 0 }, update: (dt, c) => ((ctx = c), [{ type: 'scatter', x: 1, z: 2 }, { type: 'grunt', x: 10, z: 0 }, { type: 'snort', x: 10, z: 0 }, { type: 'snuffle', x: 10, z: 0 }]) };
    const animalAudio = { cluck: vi.fn(), squawk: vi.fn(), squeal: vi.fn(), grunt: vi.fn(), snort: vi.fn(), snuffle: vi.fn() };
    const game = standInGame(farmAnimalsFeature, {
      farmAnimals, farmAnimalsView: { update: vi.fn() }, animalAudio, animalParams: {}, units: [unitAt('red', 3)], boardUnit: null, player: you(),
      farmJobs: { say }, feedBucket: { settle: vi.fn() },
    });
    const h = farmAnimalsFeature.setup(game);
    farmAnimalsFeature.update(h, frame());
    expect(ctx).toMatchObject({ you: { x: 0, z: 0 }, near: true, threats: [{ x: 3, z: 0, running: false, speed: 0 }] });
    expect(animalAudio.squawk).toHaveBeenCalled();
    expect(animalAudio.grunt).toHaveBeenCalled();
    expect(animalAudio.snort).toHaveBeenCalledWith({ type: 'snort', x: 10, z: 0 }); // each from where she stands (#1398)
    expect(animalAudio.snuffle).toHaveBeenCalledWith({ type: 'snuffle', x: 10, z: 0 });
    expect(say).toHaveBeenCalledWith('hensScatter', false, at(1, 2));
    expect(game.feedBucket.settle).toHaveBeenCalledWith(frame().dt); // the bucket comes back upright after a pour (#1399)
    expect(farmAnimalsFeature.tuning(h)[0].name).toBe('Farm animals');
  });
});

/** A stand-in for the fence: the wire's events are what `events` gives each step. */
function fenceGame(events, more = {}) {
  const led = { material: { color: { setHex: vi.fn() } } };
  const fenceAudio = { tick: vi.fn(), zap: vi.fn() };
  const notice = vi.fn();
  const dares = { zap: vi.fn() };
  const hud = { toast: vi.fn() };
  const game = standInGame(fenceFeature, {
    fence: { fence: { to: [5, 6] }, update: () => events }, fenceParams: { ...DEFAULT_FENCE_PARAMS }, fenceAudio,
    scene: { getObjectByName: (n) => (n === 'fence led' ? led : undefined) }, units: [], boardUnit: null, player: you(), companions: [], hud, dares,
    world: flat, notice, herAtTheFront: () => null, herOnBack: () => null, ...more,
  });
  return { game, led, fenceAudio, notice, dares, hud };
}

describe('the electric fence (updateFence)', () => {
  it('ticks from the energiser and lights its light, which goes out again', () => {
    const events = [{ type: 'tick' }];
    const { game, led, fenceAudio } = fenceGame(events);
    const h = fenceFeature.setup(game);
    fenceFeature.update(h, frame());
    expect(fenceAudio.tick).toHaveBeenCalledWith({ x: 5, y: 3.1, z: 6 }, DEFAULT_FENCE_PARAMS.hearWithin);
    expect(led.material.color.setHex).toHaveBeenLastCalledWith(0xff2a1a);
    events.length = 0;
    fenceFeature.update(h, frame(0.2));
    expect(led.material.color.setHex).toHaveBeenLastCalledWith(0x400000);
  });

  it('zaps you on foot: the snap, the notice, the toast, Jess\'s dare and a word from a girl who saw', () => {
    const amy = girl('amy', { x: 3 });
    const { game, fenceAudio, notice, dares, hud } = fenceGame([{ type: 'zap', id: 'you', kind: 'foot', x: 1, z: 0 }], { companions: [amy] });
    const h = fenceFeature.setup(game);
    fenceFeature.update(h, frame());
    expect(fenceAudio.zap).toHaveBeenCalledWith({ x: 1, y: 2.8, z: 0 });
    expect(notice).toHaveBeenCalledWith('zap', { x: 1, y: 2.8, z: 0 }, { key: 'fence', strength: 1 });
    expect(hud.toast).toHaveBeenCalledWith('Ow! That fence is live.', 2);
    expect(dares.zap).toHaveBeenCalled();
    expect(said(amy)).toEqual(['fenceZapSeen']);
  });

  it('jolts and slows a quad on the wire, and the girl driving it yelps and flinches', () => {
    const body = { linvel: () => ({ x: 4, y: 1, z: 2 }), setLinvel: vi.fn() };
    const red = unitAt('red', 0, 0, { speed: 3, physics: { body } });
    red.vibration = { zap: vi.fn() };
    const jess = girl('jess', { state: 'driving' });
    const { game } = fenceGame([{ type: 'zap', id: 'red', kind: 'vehicle', x: 0, z: 0 }], { units: [red], companions: [jess], herAtTheFront: () => jess });
    fenceFeature.update(fenceFeature.setup(game), frame());
    const p = DEFAULT_FENCE_PARAMS;
    expect(red.vibration.zap).toHaveBeenCalledWith(p.zapKick);
    expect(body.setLinvel).toHaveBeenCalledWith({ x: 4 * p.zapSlow, y: 1, z: 2 * p.zapSlow }, true);
    expect(said(jess)).toEqual(['fenceZap']);
    expect(jess.react).toHaveBeenCalledWith('flinch', expect.objectContaining({ strength: 1.2 }));
  });
});

describe('the field work (updateSprayer, updateHarrows, updateHay, updateMowing, updateSnowJob)', () => {
  const ridden = { id: 'tractor' };
  const input = { wasPressed: () => false };

  it('each runs only while its work is on the farm, and hands its host the frame', () => {
    const fieldWork = { updateSprayer: vi.fn(), updateHarrows: vi.fn(), updateHay: vi.fn() };
    const cases = [
      [sprayerFeature, 'spray', { fieldWork }, () => expect(fieldWork.updateSprayer).toHaveBeenCalledWith(0.1, ridden, input)],
      [harrowsFeature, 'harrow', { fieldWork }, () => expect(fieldWork.updateHarrows).toHaveBeenCalledWith(0.1, ridden, input)],
      [hayFeature, 'hay', { fieldWork }, () => expect(fieldWork.updateHay).toHaveBeenCalledWith(0.1)],
    ];
    const mow = { update: vi.fn() };
    cases.push([mowingFeature, 'mowGrid', { mow }, () => expect(mow.update).toHaveBeenCalledWith(0.1, ridden, input)]);
    const farmJobs = { updateSnowJob: vi.fn() };
    cases.push([snowJobFeature, 'snowJob', { farmJobs }, () => expect(farmJobs.updateSnowJob).toHaveBeenCalledWith(0.1)]);
    for (const [feature, on, hosts, check] of cases) {
      const fr = frame(0.1, ridden, input);
      expect(feature.when(standInGame(feature, { [on]: null }), fr), feature.name).toBe(false);
      const game = standInGame(feature, { [on]: {}, ...hosts });
      expect(feature.when(game, fr), feature.name).toBe(true);
      feature.update(feature.setup(game), fr);
      check();
    }
  });

  it('finds its host on the game each frame, as it is made after the list is set up, and says so if it is missing', () => {
    const values = { spray: {} };
    const game = standInGame(sprayerFeature, values);
    const h = sprayerFeature.setup(game);
    expect(() => sprayerFeature.update(h, frame())).toThrow('updateSprayer needs the field work');
    values.fieldWork = { updateSprayer: vi.fn() };
    const later = standInGame(sprayerFeature, values);
    sprayerFeature.update(sprayerFeature.setup(later), frame());
    expect(values.fieldWork.updateSprayer).toHaveBeenCalled();
  });
});

describe('the tractor\'s work (updateBaleSpike, updateLogSplitter)', () => {
  it('runs the bale spike while there is a tractor and the splitter while there is a log stack', () => {
    const tractorWork = { updateBaleSpike: vi.fn(), updateLogSplitter: vi.fn() };
    const ridden = { id: 'tractor' };
    const input = {};
    const fr = frame(0.1, ridden, input);
    const none = standInGame(baleSpikeFeature, { bigs: { unitOf: () => null }, tractorWork });
    expect(baleSpikeFeature.when(none, fr)).toBe(false);
    const spike = standInGame(baleSpikeFeature, { bigs: { unitOf: (k) => (k === 'tractor' ? ridden : null) }, tractorWork });
    expect(baleSpikeFeature.when(spike, fr)).toBe(true);
    baleSpikeFeature.update(baleSpikeFeature.setup(spike), fr);
    expect(tractorWork.updateBaleSpike).toHaveBeenCalledWith(0.1, ridden, input);
    expect(logSplitterFeature.when(standInGame(logSplitterFeature, { logStack: null }), fr)).toBe(false);
    const split = standInGame(logSplitterFeature, { logStack: {}, tractorWork });
    expect(logSplitterFeature.when(split, fr)).toBe(true);
    logSplitterFeature.update(logSplitterFeature.setup(split), fr);
    expect(tractorWork.updateLogSplitter).toHaveBeenCalledWith(0.1);
  });
});
