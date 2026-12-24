import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { addUnitPrompt, unitHoldSound } from '../src/interaction/unitPrompt.ts';
import { Interaction } from '../src/interaction/interaction.ts';
import { AudioHub } from '../src/audio/engineAudio.ts';
import { DEFAULT_AUDIO_PARAMS } from '../src/audio/audioParams.ts';
import { BOOSTER_ID } from '../src/items/boosterPack.ts';
import { VillageHost } from '../src/world/villageHost.ts';
import { PUMP_FUELS } from '../src/world/villageShop.ts';
import { HoldSounds, holdSoundOf } from '../src/audio/holdSounds.ts';
import { holdSoundFeature } from '../src/audio/holdSoundFeature.ts';
import {
  HAND_SOUNDS, HOLD_SOUNDS, LIQUIDS, BURSTS, GRAINS, DEFAULT_WORKSHOP_SOUND_PARAMS, WORKSHOP_SOUND_PARAM_RANGES, PourPlan, grainSamples, renderHold,
} from '../src/audio/workshopAudio.ts';
import { stream } from '../src/core/random.ts';
import { standInGame } from './helpers/standInGame.js';
import { sourceFiles, readSource } from '../tools/sourceFiles.mjs';

// What holding E on a thing sounds like (#2230): each hold names its sound where it is added, a pour of a liquid is #2191's pour of it told how
// full its vessel is, and the one glug every hold used to make has gone.

/** A vehicle E is held on, as the hold's sound reads it. */
const vehicle = (level = 0.25) => ({ id: 'farm300', label: 'Farm 300', quad: { proxy: {}, fuel: { level, antiGel: 0.6 } }, engine: { coolant: 0.5 } });
/** A game with the jerry can in your hands, as E on a vehicle reads it. */
const canInHand = () => {
  const items = [];
  const game = {
    interaction: { add: (i) => (items.push(i), i) },
    can: { held: true, litres: 10, params: { capacity: 20 } },
    coolantBottle: { held: false }, antiGelBottle: { held: false }, hose: { held: false }, power: { heldBattery: () => null },
  };
  return { game, items };
};
const now = (item) => (typeof item.holdSound === 'function' ? item.holdSound() : item.holdSound);

describe('the jerry can at a vehicle\'s tank (#2230)', () => {
  it('asks for the petrol pour by name', () => {
    const { game, items } = canInHand();
    addUnitPrompt(game, vehicle());
    expect(items).toHaveLength(1);
    expect(now(items[0])).toEqual({ sound: 'pourPetrol', full: 0.25 });
  });

  it('and nothing asks for the glug: setPouring has gone from the sound and from the game', () => {
    expect('setPouring' in AudioHub.prototype).toBe(false);
    expect('pourVolume' in DEFAULT_AUDIO_PARAMS).toBe(false);
    const callers = sourceFiles('src').filter((f) => readSource(f).includes('setPouring'));
    expect(callers).toEqual([]);
  });

  it('pours each other thing held by a vehicle as what it is, told how full', () => {
    const { game } = canInHand();
    const v = vehicle(0.25);
    game.can.held = false;
    game.coolantBottle.held = true;
    expect(unitHoldSound(game, v)).toEqual({ sound: 'pourCoolant', full: 0.5 });
    game.coolantBottle.held = false;
    game.antiGelBottle.held = true;
    expect(unitHoldSound(game, v)).toEqual({ sound: 'pourOil', full: 0.6 }); // an additive, poured as oil
    game.antiGelBottle.held = false;
    game.power.heldBattery = () => ({ unitId: BOOSTER_ID });
    expect(unitHoldSound(game, v)).toBe('none'); // a boost: nothing poured
    game.power.heldBattery = () => null;
    game.hose.held = true;
    expect(unitHoldSound(game, v)).toBe('own'); // the hose's own spray
  });
});

// Every object handed to the interaction with a `hold`, found in the source as the game adds them, with the braces round it.
const holds = () => {
  const found = [];
  for (const file of sourceFiles('src')) {
    const text = readSource(file);
    for (const m of text.matchAll(/\bhold: \(/g)) {
      let depth = 0;
      let a = m.index;
      for (; a > 0; a--) {
        const c = text[a];
        if (c === '}') depth++;
        else if (c === '{') {
          if (depth === 0) break;
          depth--;
        }
      }
      let b = m.index;
      for (depth = 0; b < text.length; b++) {
        const c = text[b];
        if (c === '{') depth++;
        else if (c === '}') {
          if (depth === 0) break;
          depth--;
        }
      }
      found.push({ where: `${file}:${text.slice(0, m.index).split('\n').length}`, block: text.slice(a, b + 1) });
    }
  }
  return found;
};

describe('every hold on E names its sound where it is added (#2230)', () => {
  it('finds every interactable with a hold, and each says a sound\'s name, \'own\' or \'none\'', () => {
    const all = holds();
    expect(all.length).toBeGreaterThanOrEqual(19); // the 19 listed on #2230
    const unnamed = all.filter((h) => !/\bholdSound: /.test(h.block)).map((h) => h.where);
    expect(unnamed, 'a hold with no holdSound makes no sound: name one, or say \'own\' or \'none\'').toEqual([]);
    const allowed = new Set([...HOLD_SOUNDS, 'own', 'none']);
    for (const h of all) {
      const said = /holdSound: ([^\n]*)/.exec(h.block)[1];
      for (const [, name] of said.matchAll(/(?:sound: |^)'(\w+)'/g)) expect(allowed.has(name), `${h.where}: ${name}`).toBe(true);
    }
  });

  it('finds every hold handed to the interaction in any form, and each names its sound', () => {
    const missing = [];
    for (const file of sourceFiles('src')) {
      const text = readSource(file);
      for (const m of text.matchAll(/interaction\.add\(\{/g)) {
        let depth = 0;
        let b = m.index + m[0].length - 1;
        for (; b < text.length; b++) {
          if (text[b] === '{') depth++;
          else if (text[b] === '}' && --depth === 0) break;
        }
        const block = text.slice(m.index, b + 1);
        if (/\bhold\s*[:(,]/.test(block) && !/\bholdSound: /.test(block)) missing.push(`${file}:${text.slice(0, m.index).split('\n').length}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('is fed by the game: holding E works the thing through the interaction, which keeps it for its sound', () => {
    expect(readSource('src/game.ts')).toContain("if (input.isDown('KeyE') && this.interaction.hold(focused, dt)) pouring = true;");
  });

  it('plays nothing for a hold that names nothing, or says it is its own or none', () => {
    for (const holdSound of [undefined, 'own', 'none', 'glug', () => 'own']) expect(holdSoundOf({ holdSound }), String(holdSound)).toBeNull();
    expect(holdSoundOf({ holdSound: 'muck' })).toEqual({ sound: 'muck', full: 0 });
    expect(holdSoundOf({ holdSound: () => ({ sound: 'pourWater', full: 1.4 }) })).toEqual({ sound: 'pourWater', full: 1 });
  });

  it('a stand-in village names the pumps\' pour, told how full the can is', () => {
    const items = [];
    const fuels = Object.keys(PUMP_FUELS);
    const game = {
      interaction: { add: (i) => items.push(i) }, market: { purse: 100 }, spares: {}, sparesShelf: { paintCrates: () => {} }, hud: { toast: () => {} },
      handsFull: false, player: { isRiding: false }, can: { held: true, litres: 15, params: { capacity: 20 } }, companions: [], favour: { add: () => {} },
      camera: { position: { x: 150, y: 2, z: 186 } }, audioHub: {},
      world: { props: { village: { pumpProxies: fuels.map((fuel) => ({ fuel, mesh: { id: fuel } })), partProxies: [], shopProxies: [] } } },
    };
    new VillageHost(game);
    const pumps = items.filter((i) => i.hold);
    expect(pumps).toHaveLength(fuels.length);
    for (const p of pumps) expect(now(p)).toEqual({ sound: 'pourPetrol', full: 0.75 }); // petrol and diesel alike
  });
});

/** The workshop's voices as the holds play them, recording what they are asked. */
const voices = () => ({ held: null, fills: [], attach: vi.fn(() => true), hold: vi.fn(function (kind, r) { this.held = kind; this.fills.push(r.fill); }), release: vi.fn(function () { this.held = null; }) });
const thing = (holdSound, at = new THREE.Vector3(3, 1, -2)) => ({ holdSound, hold: () => true, target: { getWorldPosition: (v) => v.copy(at) } });

describe('the one place that plays a hold\'s sound (#2230)', () => {
  it('tells a liquid\'s pour how full its vessel is each frame, where the thing is', () => {
    const v = voices();
    const sounds = new HoldSounds(new THREE.Vector3());
    let full = 0.2;
    const tank = thing(() => ({ sound: 'pourWater', full }));
    sounds.frame(v, tank, 1 / 60);
    full = 0.7;
    sounds.frame(v, tank, 1 / 60);
    expect(v.hold.mock.calls.map((c) => c[0])).toEqual(['pourWater', 'pourWater']);
    expect(v.fills).toEqual([0.2, 0.7]); // the reading is one object, filled in again each frame
    expect(v.hold.mock.calls[0][3]).toMatchObject({ x: 3, y: 1, z: -2 }); // heard at the thing
  });

  it('lets it go when the hold stops, once, so a pour drips', () => {
    const v = voices();
    const sounds = new HoldSounds(new THREE.Vector3());
    sounds.frame(v, thing({ sound: 'pourPetrol', full: 0.5 }), 1 / 60);
    sounds.frame(v, null, 1 / 60);
    sounds.frame(v, null, 1 / 60);
    expect(v.release).toHaveBeenCalledTimes(1);
  });

  it('plays nothing for a hold with its own sound, and leaves a job by hand\'s own sound alone', () => {
    const v = voices();
    const sounds = new HoldSounds(new THREE.Vector3());
    sounds.frame(v, thing('own'), 1 / 60);
    sounds.frame(v, thing(undefined), 1 / 60);
    expect(v.hold).not.toHaveBeenCalled();
    sounds.frame(v, thing('feed'), 1 / 60);
    v.held = 'screw'; // a job by hand took the voices over
    sounds.frame(v, null, 1 / 60);
    expect(v.release).not.toHaveBeenCalled();
  });

  it('runs as a feature on what the interaction held this frame, and clears it', () => {
    const interaction = new Interaction();
    const item = interaction.add({ target: new THREE.Object3D(), prompt: () => 'Fill it', feedback: 'hold', hold: () => true, holdSound: 'pourWater' });
    const bench = { hand: { sounds: voices() } };
    const game = standInGame(holdSoundFeature, { interaction, bench });
    const host = holdSoundFeature.setup(game);
    expect(interaction.hold(item, 1 / 60)).toBe(true);
    holdSoundFeature.update(host, { dt: 1 / 60 });
    expect(bench.hand.sounds.hold).toHaveBeenCalledWith('pourWater', expect.objectContaining({ fill: 0 }), 1 / 60, expect.anything());
    expect(interaction.holding).toBeNull();
    holdSoundFeature.update(host, { dt: 1 / 60 });
    expect(bench.hand.sounds.release).toHaveBeenCalledTimes(1);
    expect(interaction.hold({ ...item, hold: () => false }, 1 / 60)).toBe(false); // a hold that did nothing is not held
    expect(interaction.holding).toBeNull();
  });
});

describe('the sounds new to #2230', () => {
  it('has water as a liquid of its own, its note rising as the tank fills, with bubbles and drips rather than a bottle\'s glugs', () => {
    expect(LIQUIDS.pourWater.grain).toBe('drip');
    for (const k of ['pourOil', 'pourCoolant', 'pourPetrol']) expect(LIQUIDS[k].grain).toBe('glug'); // #2191's pours as they were
    const plan = new PourPlan('pourWater', stream(1, 'water'));
    const low = plan.step({ fill: 0.1, band: null, zone: null }, 1 / 60).stream.centre;
    const high = plan.step({ fill: 0.9, band: null, zone: null }, 1 / 60).stream.centre;
    expect(high).toBeGreaterThan(low);
    expect(plan.end().length).toBe(LIQUIDS.pourWater.drips);
  });

  it('has each in the Tune tab with a range, plays each by name, and makes each as samples', () => {
    for (const k of ['pourWater', 'feed', 'muck']) {
      expect(HAND_SOUNDS).toContain(k);
      expect(HOLD_SOUNDS).toContain(k);
      expect(DEFAULT_WORKSHOP_SOUND_PARAMS[k]).toBeGreaterThan(0);
      expect(WORKSHOP_SOUND_PARAM_RANGES[k]).toEqual([0, 1, 0.01]);
      expect(BURSTS[k].length).toBeGreaterThan(0);
      const out = renderHold(k, 22050, stream(1, k), { need: 2, limit: 0, seconds: 1.5 });
      expect(Math.max(...out.map(Math.abs))).toBeGreaterThan(0.01);
    }
    for (const g of ['rattle', 'forkful']) {
      expect(GRAINS).toContain(g);
      const s = grainSamples(g, 22050);
      expect(s.every(Number.isFinite)).toBe(true);
      expect(Math.max(...s.map(Math.abs))).toBeCloseTo(0.8, 2);
    }
  });
});

describe('the FAQ (#2230)', () => {
  it('says a pour sounds of what is poured', () => {
    expect(readSource('src/faq/sections/basics.ts')).toContain('a pour sounds of what is poured');
  });
});
