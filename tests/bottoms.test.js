import { describe, it, expect } from 'vitest';
import { dealBottoms, bottomsDay, bottomsOf, feetOf, mudRemark, describeBottoms, DEFAULT_BOTTOM_PARAMS, SOCK_COLOURS, BOTTOM_KINDS } from '../src/npc/bottoms.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { createRandom } from '../src/core/random.js';
import { mudKindOfPart } from '../src/effects/girlMud.js';
import { completeStyle, describeOutfit } from '../src/npc/outfits.js';
import { BOTTOM_LOOKS, wardrobeLook, styleFor, LOOK_COUNT } from '../src/debug/wardrobe.js';
import { CompanionVoice } from '../src/npc/companionVoice.js';
import { weatherWear, dealAccessories, accessoryDay, DEFAULT_ACCESSORY_PARAMS } from '../src/npc/accessories.js';
import { dealGilet, giletDay } from '../src/npc/gilet.js';
import { VOICE_LINES } from '../src/npc/voiceLines.js';
import { JESS_LINES } from '../src/npc/jessLines.js';

// Bottoms for the weather (#183): dealt by the day's warmest, never shorts in the cold or the snow, socks over the wellies and trainers on a
// dry warm day; and they take mud.

const girls = CHARACTERS;
const amy = CHARACTERS.find((c) => c.id === 'amy');
const jess = CHARACTERS.find((c) => c.id === 'jess');
const deal = (weather, odds, n = 400, seed = 7) => {
  const random = createRandom(seed);
  const day = bottomsDay(weather);
  return Array.from({ length: n }, () => dealBottoms(random, day, odds));
};

describe('bottoms for the weather', () => {
  it('never deals shorts on a day colder than shortsFrom, or on a snowy day however warm', () => {
    for (const g of girls) {
      for (const peak of [-4, 2, 8, DEFAULT_BOTTOM_PARAMS.shortsFrom - 0.5]) {
        for (const kind of ['sunny', 'overcast', 'rain', 'snow']) {
          expect(deal({ peak, kind }, g.bottomOdds).some((b) => b.bottoms === 'shorts'), `${g.id} ${peak} ${kind}`).toBe(false);
        }
      }
      expect(deal({ peak: 22, kind: 'snow' }, g.bottomOdds).some((b) => b.bottoms === 'shorts')).toBe(false);
    }
  });

  it('deals jeans, leggings and joggers on a cold day, by her shares', () => {
    for (const g of girls) {
      const kinds = new Set(deal({ peak: 3, kind: 'overcast' }, g.bottomOdds).map((b) => b.bottoms));
      expect([...kinds].sort(), g.id).toEqual(['jeans', 'joggers', 'leggings']);
    }
    // Amy (the cold one) in jeans most.
    const amys = deal({ peak: 3, kind: 'overcast' }, amy.bottomOdds);
    const share = (k) => amys.filter((b) => b.bottoms === k).length / amys.length;
    expect(share('jeans')).toBeGreaterThan(share('leggings'));
  });

  it('deals shorts more the warmer the day, and nearly always on a hot one for Jess', () => {
    const shorts = (peak) => deal({ peak, kind: 'overcast' }, jess.bottomOdds).filter((b) => b.bottoms === 'shorts').length / 400;
    expect(shorts(DEFAULT_BOTTOM_PARAMS.shortsFrom)).toBeGreaterThan(0.1);
    expect(shorts(DEFAULT_BOTTOM_PARAMS.shortsFrom)).toBeLessThan(shorts(16));
    expect(shorts(25)).toBe(1);
    expect(bottomsDay({ peak: DEFAULT_BOTTOM_PARAMS.shortsSure, kind: 'fair' }).shorts).toBe(1);
  });

  it('puts trainers on only on a dry warm day, and never socks with trainers or over jeans', () => {
    for (const g of girls) {
      for (const [peak, kind] of [[24, 'rain'], [24, 'drizzle'], [24, 'overcast'], [DEFAULT_BOTTOM_PARAMS.trainersFrom - 1, 'sunny'], [24, 'snow']]) {
        expect(deal({ peak, kind }, g.bottomOdds).some((b) => b.trainers), `${g.id} ${peak} ${kind}`).toBe(false);
      }
      const dry = deal({ peak: 22, kind: 'sunny' }, g.bottomOdds);
      expect(dry.some((b) => b.trainers), g.id).toBe(true);
      for (const b of [...dry, ...deal({ peak: 6, kind: 'overcast' }, g.bottomOdds)]) {
        if (b.trainers || b.bottoms === 'jeans') expect(b.socks).toBe(null);
        else if (b.socks) expect(SOCK_COLOURS.map((s) => s.colour)).toContain(b.socks);
      }
    }
    // Jess far likelier in trainers than Amy.
    const trainers = (g) => deal({ peak: 22, kind: 'sunny' }, g.bottomOdds).filter((b) => b.trainers).length;
    expect(trainers(jess)).toBeGreaterThan(trainers(amy) * 2);
  });

  it('draws the same number of randoms whatever is dealt, so one girl\'s deal never moves the other\'s', () => {
    const count = (weather) => {
      let n = 0;
      const random = () => (n++, 0.3);
      dealBottoms(random, bottomsDay(weather), jess.bottomOdds);
      return n;
    };
    expect(count({ peak: 25, kind: 'sunny' })).toBe(count({ peak: -2, kind: 'snow' }));
  });

  it('reads a style without bottoms as her shorts and wellies, and tells what she has on', () => {
    expect(bottomsOf({})).toBe('shorts');
    expect(bottomsOf({ bottoms: 'kilt' })).toBe('shorts');
    expect(feetOf({ trainers: true, socks: '#d8cfbd' })).toEqual({ trainers: true, wellies: false, socks: null });
    expect(feetOf({ socks: '#d8cfbd' })).toEqual({ trainers: false, wellies: true, socks: '#d8cfbd' });
    expect(completeStyle({}).bottoms).toBe('shorts');
    expect(describeBottoms({})).toBe(null);
    expect(describeBottoms({ bottoms: 'jeans' })).toBe('jeans tucked into her wellies');
    expect(describeBottoms({ bottoms: 'leggings', socks: SOCK_COLOURS[0].colour })).toBe('leggings, cream socks over her wellies');
    expect(describeBottoms({ bottoms: 'joggers', trainers: true })).toBe('joggers and white trainers');
    expect(describeOutfit({ kind: 'polo', bottoms: 'jeans' })).toBe('her polo, jeans tucked into her wellies');
  });

  it('has her notice the mud on her trainers rather than her clothes when she has them on', () => {
    expect(mudRemark('mud', { trainers: true })).toBe('trainers');
    expect(mudRemark('mud', {})).toBe('mud');
    expect(mudRemark('dust', { trainers: true })).toBe('dust');
  });

  it('gives each girl odds for every kind', () => {
    for (const g of girls) for (const k of [...Object.keys(BOTTOM_KINDS), 'socks', 'trainers']) expect(g.bottomOdds?.[k], `${g.id} ${k}`).toBeGreaterThanOrEqual(0);
  });
});

describe('what they wear for the weather, dealt for the day', () => {
  it('deals each girl her accessories, bottoms and gilet from their own streams, as dealing each straight from its stream does', () => {
    const weather = { peak: 17, kind: 'sunny' };
    const deal = weatherWear(1234, 5, weather);
    const acc = createRandom((1234 ^ 0xacc5) + 5 * 7919);
    const bot = createRandom((1234 ^ 0xb077) + 5 * 7919);
    const gil = createRandom((1234 ^ 0x9113) + 5 * 7919);
    for (const g of girls) {
      const want = { ...dealAccessories(acc, accessoryDay(weather), g.accessoryOdds), ...dealBottoms(bot, bottomsDay(weather), g.bottomOdds), ...dealGilet(gil, giletDay(weather), g.giletOdds) };
      expect(deal(g), g.id).toEqual(want);
    }
    // The same farm and day replay the same.
    const day = () => weatherWear(1234, 5, weather);
    const [one, two] = [day(), day()];
    expect(girls.map((g) => one(g))).toEqual(girls.map((g) => two(g)));
  });
});

describe('the trainers line', () => {
  // onMuddy as the game calls it with mudRemark's kind, on a stand-in voice that says the situation it is given.
  const said = (lines, kind) => CompanionVoice.prototype.onMuddy.call({ head: { distanceTo: () => 0 }, listener: {}, params: { voiceRange: 30 }, chatter: { lines }, say: (x) => x }, kind);

  it('is said by both girls when they are muddy in trainers, and the usual mud line when not', () => {
    for (const lines of [VOICE_LINES, JESS_LINES]) {
      expect(lines.trainers).toBeTruthy();
      expect(said(lines, mudRemark('mud', { trainers: true }))).toBe('trainers');
      expect(said(lines, mudRemark('mud', {}))).toBe('muddy');
      expect(said(lines, 'dust')).toBe('dusty');
    }
  });

  it('falls back to the usual mud line for a voice with no trainers lines', () => {
    expect(said({ muddy: ['x'] }, 'trainers')).toBe('muddy');
  });
});

describe('the long bottoms take mud', () => {
  it('as cloth, and the trainers and welly socks caked from the foot up as the wellies are', () => {
    for (const n of ['jeans', 'leggings', 'joggers']) expect(mudKindOfPart(n, true)).toBe('cloth');
    for (const n of ['leftTrainer', 'rightTrainer', 'leftWelly', 'rightWelly']) expect(mudKindOfPart(n, false)).toBe('welly'); // welly socks are drawn with the shaft
  });
});

describe('the wardrobe scene', () => {
  it('brings every kind of bottoms, socks and trainers in turn', () => {
    const seen = Array.from({ length: LOOK_COUNT }, (_, n) => styleFor(wardrobeLook(n), 'amy', () => true, 0));
    for (const k of Object.keys(BOTTOM_KINDS)) expect(seen.some((s) => s.bottoms === k), k).toBe(true);
    expect(seen.some((s) => s.socks)).toBe(true);
    expect(seen.some((s) => s.trainers)).toBe(true);
    expect(BOTTOM_LOOKS.length).toBeGreaterThan(4);
  });
});
