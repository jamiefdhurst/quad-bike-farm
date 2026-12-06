import { describe, it, expect } from 'vitest';
import { dealBottoms, bottomsDay, bottomsOf, feetOf, mudRemark, describeBottoms, DEFAULT_BOTTOM_PARAMS, SOCK_COLOURS, BOTTOM_KINDS } from '../src/npc/bottoms.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { createRandom } from '../src/core/random.js';
import { mudKindOfPart } from '../src/effects/girlMud.js';
import { completeStyle, describeOutfit } from '../src/npc/outfits.js';
import { BOTTOM_LOOKS, wardrobeLook, styleFor, LOOK_COUNT } from '../src/debug/wardrobe.js';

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

describe('the long bottoms take mud', () => {
  it('as cloth, and the trainers and welly socks caked from the foot up as the wellies are', () => {
    for (const n of ['jeans', 'leggings', 'joggers']) expect(mudKindOfPart(n, true)).toBe('cloth');
    for (const n of ['leftTrainer', 'rightTrainer', 'leftSock', 'rightSock']) expect(mudKindOfPart(n, false)).toBe('welly');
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
