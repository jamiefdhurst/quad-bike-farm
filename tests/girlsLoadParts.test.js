// Building the girls as the farm loads (#1890, npc/girlsHost.ts), on stand-in games: what each part puts on the game and on each girl, and
// that what the farm's seed deals (whose quad is whose, what each has on, her polo's buttons, the colours on the rail) is what game.ts dealt
// before the blocks moved. The pinned values were taken from main's code as it stood in Game.load.

import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CHARACTERS } from '../src/npc/characters.ts';
import { figureOf } from '../src/npc/figures.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { stream } from '../src/core/random.ts';

vi.mock('../src/npc/companion.ts', () => ({
  Companion: class {
    constructor(o) {
      this.made = o;
      this.chance = o.chance;
      this.name = o.name;
      this.params = o.params;
      this.proxy = { girl: o.name };
      this.state = 'idle';
      this.fsm = { is: (...s) => s.includes(this.state) };
      this.rig = { bodyShake: {} };
      this.outfit = { base: 1 };
      this.blink = {};
      this.expression = {};
      this.nap = {};
      this.opinion = { girl: null };
      this.spot = null;
    }
    currentSpot() { return this.spot; }
    mayRide() { return true; }
    setShirt(colour) { this.shirt = colour; }
    dress() { this.dressed = (this.dressed ?? 0) + 1; }
  },
}));
vi.mock('../src/npc/companionVoice.ts', () => ({
  CompanionVoice: class {
    constructor(o) {
      this.o = o;
      this.favourite = null;
      this.names = null;
      this.chatter = { lines: o.lines };
      this.practised = [];
    }
    onPractice(skill) { this.practised.push(skill); }
  },
}));
vi.mock('../src/audio/companionAudio.ts', () => ({ CompanionSounds: class { constructor(hub, o) { this.o = o; } }, Speech: class {} }));

const { buildGirls, settleGirls, girlsWays, hangGirlsKit, dressGirls } = await import('../src/npc/girlsHost.ts');

const MODELS = ['red', 'blue', 'yellow', 'green', 'orange']; // so each girl has a liking for every quad (the `like` lines are by colour)
const units = () => QUAD_SPECS.map((spec, i) => ({ id: spec.id, model: MODELS[i], spec, quad: { position: { x: i * 3, z: 0 } } }));

/** A game with what building the girls reads, before any of it is built. */
function standInGame(o = {}) {
  const girlUnits = units();
  return {
    scene: new THREE.Scene(), physics: {}, RAPIER: {}, models: { companion: {} }, audioHub: { params: { volume: 1 } }, hud: {},
    world: {
      layout: { strawBaleSpots: [[0, 0], [50, 0]], trackHalfWidth: 4, barn: LAYOUT.barn },
      track: { distanceTo: (x) => Math.abs(x) },
      fields: {},
      heightAt: () => 0,
    },
    interaction: { items: [], add(item) { this.items.push(item); } },
    menu: { isOpen: false }, dieselJob: null, girlUnits, homeUnit: girlUnits[2], riddenUnit: null,
    weather: { name: 'sunny', rain: 0, peak: 18 }, wind: {}, daylight: { darkness: 0 },
    farmSeed: 42, seed: 7, farm: { day: 1 }, girlsAuto: true,
    sunWarmth: () => 1, openCompanionMenu: vi.fn(), sightsFor: vi.fn(() => []), jumpLineClear: () => true,
    ...o,
  };
}

const spawns = (n) => Array.from({ length: n }, (_, i) => ({ where: i < 3 ? 'yard' : 'field' }));

describe('buildGirls', () => {
  it('builds each girl beside a quad in the yard, starting with the one you face, and talks to her with Enter', () => {
    const game = standInGame();
    let girlsWhenTimed = null;
    buildGirls(game, spawns(5), 2, '', () => (girlsWhenTimed = game.companions.length));
    expect(game.companions.map((c) => c.character.id)).toEqual(CHARACTERS.map((ch) => ch.id));
    expect(girlsWhenTimed).toBe(CHARACTERS.length); // timed once the girls themselves are made
    expect(game.companions[0].made.quad).toBe(game.homeUnit.quad);
    expect(game.companions[1].made.quad).toBe(game.girlUnits[0].quad); // then the others in the yard
    expect(game.companions[0].opinion.girl).toBe('amy');
    expect(game.companions[0].voice.o.floor).toBe(game.talkFloor);
    expect(game.companions[0].others()).toEqual([game.companions[1]]);
    const item = game.interaction.items[0];
    expect(item.person).toBe(game.companions[0]);
    expect(item.prompt()).toEqual({ action: 'Talk to Amy', key: 'Enter' });
    item.interact();
    expect(game.openCompanionMenu).toHaveBeenCalledWith(game.companions[0]);
  });

  it('gives each girl streams of her own off the day\'s seed (#1893)', () => {
    const game = standInGame();
    buildGirls(game, spawns(5), 2, '', () => {});
    const firsts = game.companions.map((c) => c.chance('fidget')());
    expect(firsts).toEqual(game.companions.map((c) => stream(game.seed, 'girl', c.character.id, 'fidget')()));
    expect(new Set(firsts).size).toBe(game.companions.length);
  });

  it('wires favour, rows, skills and places onto them, and leaves the straw bales by the track out of the spots', () => {
    const game = standInGame();
    buildGirls(game, spawns(5), 0, '', () => {});
    const amy = game.companions[0];
    expect(amy.worldHold()).toBe(null);
    game.menu.isOpen = true;
    expect(amy.worldHold()).toBe('you have a menu open');
    expect(amy.favourView().mood).toBe(game.favour.mood('amy'));
    expect(amy.fallenOut()).toBe(false);
    amy.onPractice('choke');
    expect(amy.voice.practised).toEqual(['choke']);
    expect(game.tryst).toBe(null);
    expect(game.restSpots.length).toBeGreaterThan(0);
    expect(game.restSpots.every((s) => s.kind !== 'bale' || Math.abs(s.x) >= 7)).toBe(true);
  });

  it('makes each girl once, already in the figure the save has, and natural without one (#2302)', () => {
    for (const [save, name] of [[{ girls: { figure: 'large' } }, 'large'], [{ girls: {} }, 'natural'], [null, 'natural']]) {
      const game = standInGame({ farm: { day: 2, save } });
      buildGirls(game, spawns(5), 0, '', () => {});
      expect(game.girlsFigure).toBe(name);
      expect(game.companions).toHaveLength(CHARACTERS.length);
      for (const c of game.companions) expect(c.made.params, `${c.name}, ${name}`).toMatchObject(figureOf(c.character.id, name));
    }
  });

  it('builds nobody, with autonomy off, in a game without the girls', () => {
    const game = standInGame();
    buildGirls(game, spawns(5), 0, '?vx=2', () => {});
    expect(game.companions).toEqual([]);
    expect(game.girlsAuto).toBe(false);
    expect(game.favour).toBeTruthy(); // the scores are still kept for everyone
  });
});

describe('settleGirls', () => {
  it('sends her to the nearest free spot on a fine day, and none in the rain', () => {
    const game = standInGame();
    buildGirls(game, spawns(5), 0, '', () => {});
    game.restSpots = [{ id: 'a', kind: 'fence', x: 2, z: 0 }, { id: 'b', kind: 'shelter', x: 1, z: 0 }];
    settleGirls(game);
    const [amy, jess] = game.companions;
    expect(amy.restSpotsNear({ x: 0, z: 0 }).map((s) => s.id)).toEqual(['a']);
    jess.spot = { id: 'a' };
    expect(amy.restSpotsNear({ x: 0, z: 0 })).toEqual([]); // her friend is sat there
    jess.spot = null;
    game.weather.name = 'rain';
    expect(amy.restSpotsNear({ x: 0, z: 0 })).toEqual([]);
    expect(amy.blink.p).toBe(game.blinkParams);
    expect(amy.nap.p).toBe(game.napParams);
    expect(game.bales).toEqual([{ x: 50, z: 0 }]); // the one by the track is left out
    expect(game.pranks && game.revOff && game.horns && game.requests && game.pubVisit && game.earlier).toBeTruthy();
  });

  it('costs you a little favour and a sulk when a girl who minds is startled awake', () => {
    const game = standInGame();
    buildGirls(game, spawns(5), 0, '', () => {});
    settleGirls(game);
    const amy = game.companions[0];
    amy.params.dozeMinds = true;
    const before = game.favour.scores.amy;
    amy.onWoken('gently');
    expect(game.favour.scores.amy).toBe(before);
    amy.onWoken('startled');
    expect(game.favour.scores.amy).toBeLessThan(before);
  });
});

describe('girlsWays', () => {
  it('puts the outings, sights, showing off and home parking on each girl', () => {
    const game = standInGame();
    buildGirls(game, spawns(5), 0, '', () => {});
    girlsWays(game);
    const amy = game.companions[0];
    expect(amy.outingParams).toBe(game.outingParams);
    expect(amy.homeParams).toBe(game.homeParams);
    expect(amy.showOffParams).toBe(game.showOffParams);
    amy.sightsNow();
    expect(game.sightsFor).toHaveBeenCalledWith(amy);
    expect(game.viewForward).toBeInstanceOf(THREE.Vector3);
    expect(game.quadNames && game.ownership && game.quadCare && game.lessons && game.pillionCoach && game.throttleGrab).toBeTruthy();
  });
});

describe('hangGirlsKit', () => {
  it('hangs the jumpers and coats in the colours this farm dealt, and the helmets on the hooks', () => {
    const colours = {
      1: { jumpers: ['#3f5a46', '#3d4a62'], coats: ['#2b3141', '#5a4630'] },
      42: { jumpers: ['#4b4c50', '#6b7c93'], coats: ['#5a4630', '#4b4a32'] },
      12345: { jumpers: ['#6d7442', '#8d5337'], coats: ['#6b6f52', '#5a4630'] },
    };
    for (const [seed, want] of Object.entries(colours)) {
      const game = standInGame({ farmSeed: +seed, world: { ...standInGame().world, layout: LAYOUT }, companions: [] }); // her helmet needs her model
      hangGirlsKit(game, () => 0.5);
      expect(game.jumpers.list.map((j) => j.color)).toEqual(want.jumpers);
      expect(game.coats.list.map((j) => j.color)).toEqual(want.coats);
      expect(game.helmetSeen).toEqual({});
      expect(game.layers).toBeTruthy();
    }
  });
});

describe('dressGirls', () => {
  /** A girl as dressing her reads her. */
  const girl = (character) => ({
    character, rig: { bodyShake: {} }, outfit: { base: 1 }, shirt: null, dressed: 0,
    voice: { chatter: { lines: character.lines } },
    mayRide: () => true, setShirt(c) { this.shirt = c; }, dress() { this.dressed++; },
  });
  const dressed = (seed, day, peak, search = '') => {
    const game = standInGame({ farmSeed: seed, farm: { day }, weather: { name: peak > 20 ? 'sunny' : 'overcast', rain: 0, temperature: peak, snow: 0, wet: 0, peak } });
    game.companions = CHARACTERS.map(girl);
    girlsWays(game);
    dressGirls(game, search);
    return game;
  };
  const fnv = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16);
  };

  // claimed quad : top : polo buttons undone, for Amy then Jess, by seed / day / the day's warmest
  const PINNED = {
    '1/1/6': 'bruin:doublePolo:0 hornet:polo:3', '1/1/14': 'bruin:doublePolo:0 hornet:polo:3', '1/1/26': 'bruin:doublePolo:0 hornet:polo:3',
    '1/6/6': 'bruin:doublePolo:0 hornet:polo:3', '1/6/14': 'bruin:doublePolo:0 hornet:polo:3', '1/6/26': 'bruin:doublePolo:0 hornet:polo:3',
    '42/1/6': 'hornet:polo:1 rb300:cardigan:4', '42/1/14': 'hornet:polo:1 rb300:cardigan:4', '42/1/26': 'hornet:polo:1 rb300:polo:4',
    '42/6/6': 'hornet:shirtTie:1 rb300:shirtTie:4', '42/6/14': 'hornet:shirtTie:1 rb300:shirtTie:4', '42/6/26': 'hornet:shirtTie:1 rb300:shirtTie:4',
    '12345/1/6': 'rb300:polo:0 hornet:plaid:1', '12345/1/14': 'rb300:polo:0 hornet:plaid:1', '12345/1/26': 'rb300:polo:0 hornet:plaid:1',
    '12345/6/6': 'rb300:rugby:0 hornet:polo:1', '12345/6/14': 'rb300:rugby:0 hornet:polo:1',
    '12345/6/26': 'rb300:doublePolo:0 hornet:polo:1',
    '987654/1/6': 'farm300:doublePolo:1 adder:polo:3', '987654/1/14': 'farm300:doublePolo:1 adder:polo:3', '987654/1/26': 'farm300:doublePolo:1 adder:polo:3',
    '987654/6/6': 'farm300:plaid:1 adder:polo:3', '987654/6/14': 'farm300:plaid:1 adder:polo:3', '987654/6/26': 'farm300:plaid:1 adder:polo:3',
  };

  it('deals whose quad is whose, what each has on and her polo\'s buttons as game.ts did, for each seed, day and weather', () => {
    const all = {};
    for (const key of Object.keys(PINNED)) {
      const [seed, day, peak] = key.split('/').map(Number);
      const game = dressed(seed, day, peak);
      all[key] = game.companions.map((c) => ({ id: c.character.id, claimed: c.claimedSpec, shirt: c.shirt, dressed: c.dressed, outfit: c.outfit }));
      expect(game.companions.map((c) => `${c.claimedSpec}:${c.outfit.style.kind}:${c.outfit.poloOpen}`).join(' '), key).toBe(PINNED[key]);
    }
    // Everything each girl has on, to the colour. (#2333: a girl whose quad is the RB300 wears its darker green, and nothing else changed.)
    expect(fnv(JSON.stringify(all))).toBe('6ea52d0c');
  });

  it('puts her shirt in her own quad\'s colour, and her voice, names and borrowing on her', () => {
    const game = dressed(42, 1, 18);
    const amy = game.companions[0];
    expect(amy.voice.favourite).toBe('hornet');
    expect(amy.shirt).toBe(game.girlUnits.find((u) => u.id === 'hornet').spec.bodyColor);
    expect(amy.voice.names).toBe(game.quadNames);
    expect(typeof amy.borrowPick).toBe('function');
    expect(amy.rig.bodyShake.params).toBe(game.bodyShakeParams);
    expect(game.roles).toBeTruthy();
  });

  it('puts both girls in the outfit ?outfit= names', () => {
    const game = dressed(42, 1, 18, '?outfit=plaid');
    expect(game.companions.map((c) => c.outfit.style.kind)).toEqual(['plaid', 'plaid']);
  });
});
