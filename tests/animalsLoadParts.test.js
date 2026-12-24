import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { setUpAnimals, setUpFence, shooCat, debugCat, debugDog, debugZapFence } from '../src/world/animalsHost.ts';
import { setUpFarmAnimals, feedPrompt, feedAnimals, debugAnimals } from '../src/items/feedingHost.ts';
import { troughSpot } from '../src/world/farmAnimals.ts';
import { normalisePrompt } from '../src/interaction/prompt.ts';
import { setAllRadios, describeRadioStation, addRadioMusic } from '../src/vehicle/radiosHost.ts';
import { loadSounds } from '../src/audio/loadSounds.ts';
import { logStart } from '../src/debug/startLog.ts';
import { debugLoad, debugUnload, debugJackknife, debugBack, backSummary } from '../src/debug/loadDebug.ts';
import { sourceFiles, readSource } from '../tools/sourceFiles.mjs';

// What moved out of Game.load and the game for the animals, the radios, the sounds and the start (#1890), each on a stand-in game. The
// dealing is held to what main's game.ts dealt for the same seeds before it moved: the numbers below came from running that code.

// The feed bin and bucket and the pens' look need the physics and a real floor; the feeding reads only what these stand-ins have.
vi.mock('../src/world/farmAnimalsView.ts', () => ({ FarmAnimalsView: class { constructor(o) { this.o = o; } } }));
vi.mock('../src/items/feedBucket.ts', () => {
  class Item {
    constructor({ position }) {
      this.model = { position: new THREE.Vector3(position.x, 0, position.z) };
      this.proxy = new THREE.Object3D();
      this.held = false;
      this.feed = 0;
    }
    get full() { return this.feed >= 1; }
    get empty() { return this.feed <= 0; }
    setFeed(v) { this.feed = v; }
    fill(dt) { this.feed = Math.min(1, this.feed + dt); return true; }
    use(v) { this.feed -= v; }
    pickUp() { this.held = true; }
    pour() { this.poured = (this.poured ?? 0) + 1; }
  }
  return { FeedBin: Item, FeedBucket: class extends Item {}, FEED_BUCKET_PARAM_RANGES: {} };
});
vi.mock('../src/audio/pickMusic.ts', () => ({ pickMusicFiles: vi.fn(async () => ['a.mp3', 'b.mp3']) }));

const fields = createFields(LAYOUT);
const r = (n) => Math.round(n * 1000) / 1000;
const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
function girl(id, x = 0) {
  return { character: { id }, root: { position: at(x), rotation: { y: 0 } }, voice: { say: vi.fn() }, availability: () => ({ canRemark: true }), fsm: { is: () => false }, quad: null };
}
/** A game as the animals are made on it: the real layout and fields, flat ground, nothing built, and the interactions kept. */
function animalGame(seed = 7, farmSeed = 11) {
  const added = [];
  return {
    world: { layout: LAYOUT, fields, heights: {}, groundHeightAt: () => 0, inBarn: () => false, outbuildings: { builtAt: () => false } },
    scene: new THREE.Scene(), audioHub: {}, seed, farmSeed, farm: { day: 3 },
    interaction: { add: (o) => added.push(o) }, added,
    player: { position: at(0), isRiding: false }, companions: [girl('amy')], riddenUnit: null,
  };
}

describe('the animals made in the load (world/animalsHost.ts)', () => {
  it('deals the flocks, the pheasants and the cat where main dealt them for a seed', () => {
    const deal = (seed, farmSeed) => {
      const g = animalGame(seed, farmSeed);
      setUpAnimals(g);
      return {
        flocks: g.flocks.map(({ flock }) => [flock.sheep.length, r(flock.sheep[0].x), r(flock.sheep[0].z)]),
        pheasants: g.pheasants.birds.slice(0, 2).map((b) => [b.spot, r(b.x), r(b.z)]),
        cat: [r(g.cat.x), r(g.cat.z)],
      };
    };
    expect(deal(7, 11)).toEqual({
      flocks: [[9, -151.404, 459.948], [5, -286.505, 184.898]],
      pheasants: [[154, 121.5, 460], [165, 296.119, 289.313]],
      cat: [7.196, -17.301],
    });
    expect(deal(12345, 678)).toEqual({
      flocks: [[9, -276.414, 466.612], [5, -141.034, 126.271]],
      pheasants: [[206, 363.5, 354], [58, -135.689, -336.747]],
      cat: [-9.723, -7.1],
    });
  });

  it('keeps each animal, its look, its sound and its numbers on the game, for its feature, the panel and the console', () => {
    const g = animalGame();
    setUpAnimals(g);
    setUpFence(g);
    for (const name of ['flock', 'flockView', 'sheepAudio', 'flockParams', 'hillFlockAllowed', 'rabbits', 'wildlifeView', 'wildlifeAudio', 'wildlifeParams', 'catView',
      'catAudio', 'catParams', 'dog', 'dogView', 'dogAudio', 'snoreAudio', 'dogParams', 'fence', 'fenceAudio', 'fenceParams', 'thunderAudio', 'phoneAudio']) {
      expect(g[name], name).toBeTruthy();
    }
    expect(g.catForceShelter).toBe(false);
    expect(g.fence.fence).toBeTruthy(); // the wire across the hill pasture
  });

  it('shoos the cat with E: it hisses, runs, and a girl near you remarks; not while you ride', () => {
    const g = animalGame();
    setUpAnimals(g);
    g.catAudio.hiss = vi.fn();
    const e = g.added.find((o) => o.target === g.catView.proxy);
    expect(e.prompt()).toBe(g.cat.perched ? 'Shoo the cat off' : 'Shoo the cat');
    expect(e.isAvailable()).toBe(true);
    g.riddenUnit = {};
    expect(e.isAvailable()).toBe(false);
    g.riddenUnit = null;
    e.interact();
    expect(g.catAudio.hiss).toHaveBeenCalled();
    expect(g.companions[0].voice.say).toHaveBeenCalledWith('catShooed');
    expect(g.cat.mode).toBe('flee');
    expect(shooCat(g)).toBe(false); // already running
  });

  it('works the panel\'s and console\'s cat, dog and fence buttons', () => {
    const g = animalGame();
    setUpAnimals(g);
    setUpFence(g);
    g.camera = new THREE.PerspectiveCamera(); // looking down -z
    g.units = [];
    g.catWatch = { perchHeight: () => 0 };
    g.dogWatch = { ctx: null, fire: vi.fn() };
    g.fenceWatch = { zap: vi.fn() };
    debugCat(g, 'call');
    expect([r(g.cat.x), r(g.cat.z)]).toEqual([0, -2.5]);
    expect(debugCat(g, 'perch')).toBe(false); // nothing to lie on
    debugCat(g, 'shelter');
    expect(g.catForceShelter).toBe(true);
    debugCat(g, 'shelter', false);
    expect(g.catForceShelter).toBe(false);
    debugDog(g, 'call');
    expect([r(g.dog.x), r(g.dog.z)]).toEqual([0, -2.5]);
    expect(debugDog(g, 'ride')).toBe(false); // no rack under you
    debugDog(g, 'bark');
    expect(g.dogWatch.fire).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bark', excited: true }));
    expect(debugZapFence(g)).toBe(true);
    const [e, unit] = g.fenceWatch.zap.mock.calls[0];
    expect(e).toMatchObject({ type: 'zap', id: 'you', kind: 'foot' });
    expect(unit).toBe(null);
  });
});

describe('the hens and the pig, and feeding them (items/feedingHost.ts)', () => {
  /** A game with the feeding set up and the job on the board. */
  function feedGame() {
    const g = {
      ...animalGame(),
      physics: null, RAPIER: null, camera: new THREE.PerspectiveCamera(), handsFull: false, hud: { toast: vi.fn() },
      jobBoard: { has: (id) => id === 'feed', finished: new Set(), add: vi.fn() }, jobBoardView: { refresh: vi.fn() }, jobDefs: { feed: {} },
      farmJobs: { say: vi.fn(), tickOff: vi.fn((id) => g.jobBoard.finished.add(id)) },
    };
    setUpFarmAnimals(g);
    return g;
  }

  it('says pour the feed in the trough, on a held E, only at the fence by the trough, and tips the bucket to pour (#1399)', () => {
    const g = feedGame();
    const sty = LAYOUT.farmAnimals.sty;
    const trough = troughSpot(sty);
    g.farmAnimals.hunger.pig = 1;
    g.feedBucket.pickUp(g.camera);
    g.feedBucket.setFeed(1);
    g.player.position.set(sty.minX + 0.3, 0, sty.minZ - 0.5); // at her fence, the far end from the trough
    expect(feedPrompt(g, 'pig')).toEqual({ text: 'Go along the fence to the trough to feed the pig' });
    expect(normalisePrompt(feedPrompt(g, 'pig')).action).toBeUndefined(); // nothing to press there
    expect(feedAnimals(g, 'pig', 0.1)).toBe(false);
    expect(g.farmAnimals.troughFeed).toBe(0);
    g.player.position.set(trough.x, 0, sty.minZ - 0.5); // outside her fence, by the trough
    const prompt = normalisePrompt(feedPrompt(g, 'pig'));
    expect(prompt).toEqual({ action: 'Pour the feed in the trough', hold: true, keys: [] });
    expect(prompt.key).toBeUndefined(); // an act with no key of its own is E's (interaction/prompt.ts)
    expect(feedAnimals(g, 'pig', 0.1)).toBe(true);
    expect(g.farmAnimals.troughFeed).toBeGreaterThan(0);
    expect(g.feedBucket.poured).toBe(1); // tipped over the rails (tests/feedBucket.test.js has the tip)
    g.player.position.set(trough.x, 0, sty.minZ - 6); // too far from the fence
    expect(feedPrompt(g, 'pig')).toEqual({ text: 'Go right up to the fence to feed the pig' });
  });

  it('deals the hens where main dealt them for the farm\'s seed', () => {
    const g = feedGame();
    expect(g.farmAnimals.hens.map((h) => [r(h.x), r(h.z)])).toEqual([[-32.432, -88.762], [-30.163, -92.956], [-30.856, -89.008], [-31.886, -89.365]]);
  });

  it('says at the run what to do, and feeding both lots ticks the job off the board', () => {
    const g = feedGame();
    const pen = LAYOUT.farmAnimals.pen;
    g.farmAnimals.hunger.hens = g.farmAnimals.hunger.pig = 1;
    expect(feedPrompt(g, 'hens').text).toContain('bring the feed bucket');
    g.feedBucket.held = true;
    expect(feedPrompt(g, 'hens').text).toBe('The bucket is empty: fill it at the feed bin by the barn');
    g.feedBucket.setFeed(1);
    g.player.position.set((pen.minX + pen.maxX) / 2, 0, pen.minZ - 0.3);
    expect(feedPrompt(g, 'hens').text).toBe('Hold [E] to feed the hens');
    for (let i = 0; i < 200 && !g.farmAnimals.fed.hens; i++) feedAnimals(g, 'hens', 0.1);
    expect(g.hud.toast).toHaveBeenCalledWith('The hens swarm the feed', 2.5);
    expect(g.farmJobs.say).toHaveBeenCalledWith('feedStart', false, g.feedBin.model.position);
    expect(g.farmJobs.tickOff).not.toHaveBeenCalled(); // the pig is still hungry
    debugAnimals(g, 'fed');
    expect(g.farmJobs.tickOff).toHaveBeenCalledWith('feed', 'Everyone fed. Ticked off the board on the barn door');
    expect(g.farmJobs.say).toHaveBeenCalledWith('feedDone', false, g.feedBin.model.position);
  });

  it('works the panel\'s and console\'s buttons, and offers the bucket and the bin', () => {
    const g = feedGame();
    expect(debugAnimals(g, 'bucket')).toBe(true);
    expect(g.feedBucket.feed).toBe(1);
    debugAnimals(g, 'hungry');
    expect(g.farmAnimals.hunger).toEqual({ hens: 1, pig: 1 });
    debugAnimals(g, 'day');
    expect(g.feedBucket.feed).toBe(0);
    debugAnimals(g, 'job');
    expect(g.jobBoardView.refresh).toHaveBeenCalled();
    expect(debugAnimals(g, 'nonsense')).toBe(false);
    const bucket = g.added.find((o) => o.target === g.feedBucket.proxy);
    expect(bucket.prompt()).toBe('Pick up the feed bucket (0% full)');
    bucket.interact();
    expect(g.feedBucket.held).toBe(true);
    const bin = g.added.find((o) => o.target === g.feedBin.proxy);
    expect(bin.prompt()).toEqual({ text: 'Hold [E] to fill the bucket with feed' });
    expect(g.added).toHaveLength(4); // the run, the sty, the bin and the bucket
  });
});

describe('the radios (vehicle/radiosHost.ts)', () => {
  const set = (station) => ({ quad: { radio: { station, on: false, set(on) { this.on = on; } } } });
  it('switches every set together, says what one is playing and adds music to its station', async () => {
    const units = [set('farm'), set('talk')];
    const g = {
      radioUnits: () => units, hud: { toast: vi.fn() },
      radioAudio: { nowPlaying: () => ({ kind: 'music', title: 'A Song', left: 61.4 }), addMusic: vi.fn(async () => 2) },
    };
    setAllRadios(g, true);
    expect(units.every((u) => u.quad.radio.on)).toBe(true);
    expect(describeRadioStation(g, units[0])).toMatch(/: a song, A Song \(61 s left\)$/);
    g.radioAudio.nowPlaying = () => null;
    expect(describeRadioStation(g, units[0])).toMatch(/: nothing yet$/);
    const text = await addRadioMusic(g, units[0]);
    expect(g.radioAudio.addMusic).toHaveBeenCalledWith('farm', ['a.mp3', 'b.mp3']);
    expect(text).toMatch(/^2 songs added to /);
    expect(g.hud.toast).toHaveBeenCalledWith(text, 3);
  });
});

describe('loading the sounds (audio/loadSounds.ts)', () => {
  const sounds = () => ({ ensure: vi.fn(), loading: Promise.resolve() });
  it('loads the engine banks, each girl\'s voice and the ride sounds, counting them on the card', async () => {
    const reports = [];
    const hub = { prepare: (onBank, names) => (names.forEach(() => onBank()), Promise.resolve()), rideBuffers: { loading: Promise.resolve() } };
    const amy = { sounds: sounds() };
    const game = {
      audioHub: hub, player: { position: at(0), vehicle: null },
      units: [{ spec: {}, quad: { position: at(3), engine: { state: 'running' } } }], companions: [amy, { sounds: sounds() }],
    };
    await loadSounds(game, (t) => reports.push(t));
    expect(amy.sounds.ensure).toHaveBeenCalled();
    expect(reports.at(-1)).toMatch(/^Loading sounds… (\d+)\/\1$/); // ends with all of them done
    expect(reports.at(-1)).toBe('Loading sounds… 4/4'); // the one bank near you, two voices and the ride sounds
  });
  it('loads nothing more with no Web Audio in the browser', async () => {
    const amy = { sounds: sounds() };
    await loadSounds({ audioHub: { prepare: () => null }, player: { position: at(0) }, units: [], companions: [amy] }, () => {});
    expect(amy.sounds.ensure).not.toHaveBeenCalled();
  });
});

describe('the start\'s report (debug/startLog.ts)', () => {
  it('writes a block for every vehicle to the console', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const unit = (id, name) => ({
      id, name, where: 'in the yard', spec: { plateNumber: 4 }, idleRpm: 1500, topRpm: 8000, engine: { params: { redlineRpm: 8500 }, wear: 0.2 },
      variation: { roughness: 0.1, litres: 5 },
      quad: { drivetrain: { worn: null }, fuel: { tap: 'on' }, usage: { hours: 120, odoMiles: 900 }, tripMiles: 0, quirks: { kinds: [] }, tyres: null, parkBrake: false, handSetting: 0 },
    });
    logStart({ units: [unit('red', 'Red quad'), unit('blue', 'Blue quad')], history: { quads: { red: { faults: [], tinker: null, lastRider: 'amy' } } }, podRack: { podOn: () => null } });
    expect(info).toHaveBeenCalledTimes(2);
    expect(info.mock.calls[0][0]).toContain('Red quad');
    info.mockRestore();
  });
});

describe('what left the game', () => {
  it('is called from its module everywhere, never as a method of the game', () => {
    const gone = ['debugCat', 'debugDog', 'debugAnimals', 'debugZapFence', 'shooCat', 'feedPrompt', 'feedAnimals', 'setAllRadios', 'describeRadioStation',
      'addRadioMusic', 'debugLoad', 'debugUnload', 'debugBack', 'backSummary', 'inspectedUnit', 'focusedUnit', 'logStart', 'loadSounds', 'setUpFarmAnimals'];
    const called = new RegExp(`\\b(?:g|game|this\\.game|this)\\.(${gone.join('|')})\\b`);
    const found = sourceFiles('src').filter((f) => called.test(readSource(f)));
    expect(found).toEqual([]);
  });
});

describe('the load and back buttons (debug/loadDebug.ts)', () => {
  function loadGame() {
    const quad = { yaw: 0, model: new THREE.Object3D(), currPos: at(1, 2), currQuat: new THREE.Quaternion(), placeAt: vi.fn() };
    const trailer = {
      load: null, loaded: null, wood: { count: 0 }, rampWant: false, ramp: 0, refreshRamps: vi.fn(), model: new THREE.Object3D(), geometry: { footZ: -4 },
      motion: { yaw: 0.5 }, startLoad: vi.fn((q) => { trailer.load = { strapped: true }; trailer.loaded = q; }),
    };
    const hitched = { motion: { p: { jackknifeAngle: 1.2 }, setHitchAngle: vi.fn() }, pinOf: () => 'pin', apply: vi.fn() };
    const back = { items: [], dropOut: vi.fn(), load: vi.fn((i) => (back.items.push(i), true)) };
    const unit = { quad };
    const toolbox = { held: false, name: 'toolbox' };
    const can = { held: false, name: 'jerry can' };
    const g = {
      trailer, loadForced: null, loadBlock: () => null, trailerOf: () => hitched, bigs: { cabs: () => [{ unit, cargo: back }] },
      toolbox, petrolCan: can, rackLoads: { onRack: () => false }, loadName: (i) => i.name,
    };
    return { g, unit, quad, trailer, hitched, back };
  }

  it('winches a quad on and pays it off again, or says why not', () => {
    const { g, unit, quad, trailer } = loadGame();
    expect(debugUnload(g, unit)).toBe('it is not on the trailer');
    g.loadBlock = () => 'Its engine is running';
    expect(debugLoad(g, unit)).toBe('Its engine is running');
    g.loadBlock = () => null;
    expect(debugLoad(g, unit)).toBe('winching it on');
    expect(trailer.rampWant).toBe(true);
    expect(quad.placeAt).toHaveBeenCalledWith(0, -7, 0.5);
    expect(g.loadForced).toBe('up');
    expect(debugLoad(g, unit)).toBe('The trailer already has a quad on it');
    expect(debugUnload(g, unit)).toBe('paying it out');
    expect(trailer.load.strapped).toBe(false);
    expect(g.loadForced).toBe('down');
  });

  it('folds the trailer on its hook and straightens it', () => {
    const { g, unit, hitched } = loadGame();
    expect(debugJackknife(g, unit)).toBe('Trailer folded against it');
    expect(hitched.motion.setHitchAngle).toHaveBeenLastCalledWith(1.25, 0, 'pin');
    expect(debugJackknife(g, unit, false)).toBe('Trailer straightened');
    g.trailerOf = () => null;
    expect(debugJackknife(g, unit)).toBe('Nothing hitched to it');
  });

  it('stands the can or the toolbox in the back, says what is there, and tips it out', () => {
    const { g, unit, back } = loadGame();
    expect(backSummary(g, unit)).toBe('empty');
    expect(debugBack(g, unit, 'clear')).toBe('nothing in the back');
    g.toolbox.held = true;
    expect(debugBack(g, unit, 'toolbox')).toBe('you are holding the toolbox: put it down first');
    g.toolbox.held = false;
    expect(debugBack(g, unit, 'toolbox')).toBe('the toolbox is in the back');
    expect(debugBack(g, unit, 'can')).toBe('the can is in the back');
    expect(backSummary(g, unit)).toBe('toolbox, jerry can');
    expect(debugBack(g, unit, 'clear')).toBe('back emptied onto the ground');
    expect(back.dropOut).toHaveBeenCalledTimes(2);
    g.bigs.cabs = () => [];
    expect(debugBack(g, unit, 'can')).toBe('it has no tub or load space');
    expect(backSummary(g, unit)).toBe('no tub or load space');
  });
});
