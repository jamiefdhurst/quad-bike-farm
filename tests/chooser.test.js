import { describe, it, expect } from 'vitest';
import { choose, nextThink, firstThink, scoreOffer, mainNeed, describeMind, OFFER_KINDS, DRY_SCORES } from '../src/npc/chooser.ts';
import { NEEDS } from '../src/npc/needs.ts';
import { DEFAULT_COMPANION_PARAMS as P } from '../src/npc/companionParams.ts';
import { DEFAULT_WARMING_PARAMS } from '../src/npc/warming.ts';
import { DEFAULT_HUT_STAY_PARAMS } from '../src/npc/hutStay.ts';
import { DEFAULT_FIRE_SIT_PARAMS } from '../src/npc/fireSit.ts';
import { DEFAULT_JUMPER_PARAMS } from '../src/npc/jumpers.ts';
import { DEFAULT_COAT_PARAMS } from '../src/npc/coats.ts';
import { DEFAULT_CAB_SHELTER_PARAMS } from '../src/npc/cabShelter.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

const needs = (o = {}) => ({ warmth: 0, company: 0, excitement: 0, rest: 0, purpose: 0, ...o });
const fixed = { ...P, chooseWhim: 0 };

describe('the chooser', () => {
  it('every kind of offer meets real needs and says what it is', () => {
    for (const [key, kind] of Object.entries(OFFER_KINDS)) {
      expect(kind.label, key).toBeTruthy();
      expect(Object.keys(kind.satisfies).length, key).toBeGreaterThan(0);
      for (const n of Object.keys(kind.satisfies)) expect(NEEDS, `${key} meets "${n}"`).toContain(n);
    }
  });

  it('scores an offer by the needs it meets, times her taste for it', () => {
    expect(scoreOffer({ key: 'warmHands', weight: 1 }, needs({ warmth: 0.6 }))).toBeCloseTo(0.6);
    expect(scoreOffer({ key: 'warmHands', weight: 2 }, needs({ warmth: 0.6 }))).toBeCloseTo(1.2);
    expect(scoreOffer({ key: 'warmHands', weight: 1 }, needs({ purpose: 1 }))).toBe(0);
    expect(scoreOffer({ key: 'nonsense' }, needs({ purpose: 1 }))).toBe(0);
  });

  it('picks what meets her most pressing need', () => {
    const offers = [{ key: 'warmHands', weight: 1 }, { key: 'drive', weight: 1 }];
    expect(choose(needs({ warmth: 0.9, purpose: 0.2 }), offers, fixed, luck).pick.key).toBe('warmHands');
    expect(choose(needs({ excitement: 0.9, purpose: 0.8 }), offers, fixed, luck).pick.key).toBe('drive');
  });

  it('does nothing while nothing presses, or when nothing on offer helps enough', () => {
    const offers = [{ key: 'drive', weight: 1 }];
    expect(choose(needs({ excitement: 0.2, purpose: 0.3 }), offers, fixed, luck).pick).toBe(null);
    expect(choose(needs({ warmth: 0.9 }), offers, fixed, luck).pick).toBe(null);
    expect(choose(needs({ purpose: 1 }), [], fixed, luck).pick).toBe(null);
  });

  it('keeps every score, best first, for the debug panel', () => {
    const { scored } = choose(needs({ warmth: 0.9, purpose: 0.6 }), [{ key: 'wander', weight: 1 }, { key: 'warmHands', weight: 1 }], fixed, luck);
    expect(scored.map((s) => s.offer.key)).toEqual(['warmHands', 'wander']);
    expect(scored[0].score).toBeGreaterThan(scored[1].score);
  });

  it('a whim now and then puts something else first', () => {
    let seed = 3;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const offers = [{ key: 'drive', weight: 1 }, { key: 'start', weight: 1 }];
    const picks = Array.from({ length: 300 }, () => choose(needs({ purpose: 1, excitement: 0.3 }), offers, P, random).pick?.key);
    expect(picks.filter((k) => k === 'start').length).toBeGreaterThan(20);
    expect(picks.filter((k) => k === 'drive').length).toBeGreaterThan(picks.filter((k) => k === 'start').length);
  });

  it('says what a choice was for: the need it met most', () => {
    expect(mainNeed({ key: 'drive' }, needs({ excitement: 0.9, purpose: 0.2 }))).toBe('excitement');
    expect(mainNeed({ key: 'drive' }, needs({ excitement: 0.1, purpose: 0.9 }))).toBe('purpose');
    expect(mainNeed({ key: 'nonsense' }, needs())).toBe(null);
  });

  it('describes her mind for the debug panel', () => {
    const d = describeMind({ last: { key: 'warmHands', need: 'warmth' }, since: 12.4, scored: [{ key: 'wander', score: 0.31 }], waiting: null, thinkIn: 1.23 });
    expect(d.chose).toBe('warm her hands on an engine, for warmth (12 s ago)');
    expect(d.nearly).toBe('wander off for a look round 0.31');
    expect(d.next).toBe('thinks again in 1.2 s');
    expect(describeMind({ last: null, since: 0, scored: [], waiting: 'driving', thinkIn: 0 })).toEqual({ chose: 'nothing yet', nearly: 'nothing on offer', next: 'not now: driving' });
  });
});

describe('a soaked girl gets dry first (#609)', () => {
  // Each offer at its module's plain weight (no rain, cold or dusk boost; the cab not running), so these are the closest calls.
  const hands = { key: 'warmHands', weight: DEFAULT_WARMING_PARAMS.warmWeight };
  const handsJoin = { key: 'warmHandsJoin', weight: DEFAULT_WARMING_PARAMS.joinWeight };
  const drying = {
    stove: { key: 'hut', weight: DEFAULT_HUT_STAY_PARAMS.weight },
    bonfire: { key: 'fire', weight: DEFAULT_FIRE_SIT_PARAMS.weight },
    jumper: { key: 'jumper', weight: DEFAULT_JUMPER_PARAMS.weight },
    'wax jacket': { key: 'coat', weight: DEFAULT_COAT_PARAMS.weight },
    'heated cab': { key: 'warmCab', weight: DEFAULT_CAB_SHELTER_PARAMS.coldWeight },
  };
  const soakedCold = needs({ warmth: 1, dry: 1 });
  const dryCold = needs({ warmth: 1, dry: 0 });

  for (const [name, offer] of Object.entries(drying)) {
    it(`soaked and cold, she takes the ${name} over warming her hands`, () => {
      expect(choose(soakedCold, [hands, offer], fixed, luck).pick.key).toBe(offer.key);
      expect(choose(soakedCold, [handsJoin, offer], fixed, luck).pick.key).toBe(offer.key);
    });
  }

  it('dry and cold, she still warms her hands rather than any of them', () => {
    for (const offer of Object.values(drying)) expect(choose(dryCold, [hands, offer], fixed, luck).pick.key, offer.key).toBe('warmHands');
  });

  it('every offer that dries her says so, and hand-warming counts for less the wetter she is', () => {
    for (const o of Object.values(drying)) expect(OFFER_KINDS[o.key].satisfies.dry, o.key).toBeGreaterThan(0);
    expect(OFFER_KINDS.warmHands.satisfies.dry).toBeUndefined();
    const wet = (d) => scoreOffer(hands, needs({ warmth: 1, dry: d }));
    expect(wet(0.5)).toBeLessThan(wet(0));
    expect(wet(1)).toBeLessThan(wet(0.5));
  });

  it("leaves a dry girl's score for every offer as it was", () => {
    // The score before dryness was a thing: the needs each offer meets times her taste for it.
    const before = (offer, n) => Object.entries(OFFER_KINDS[offer.key].satisfies).reduce((s, [k, a]) => (k === 'dry' ? s : s + (n[k] ?? 0) * a), 0) * offer.weight;
    const n = { warmth: 0.7, company: 0.4, excitement: 0.3, rest: 0.5, sleep: 0.2, purpose: 0.6, attention: 0.35, hunger: 0.45 };
    for (const key of Object.keys(OFFER_KINDS)) {
      const offer = { key, weight: 1.3 };
      expect(scoreOffer(offer, n), key).toBeCloseTo(before(offer, n), 12);
      expect(scoreOffer(offer, { ...n, dry: 0 }), key).toBeCloseTo(before(offer, n), 12);
    }
  });

  it('draws one whim for each offer, as before, soaked or not', () => {
    let draws = 0;
    const random = () => (draws++, 0.5);
    choose(soakedCold, [hands, ...Object.values(drying)], P, random);
    const soaked = draws;
    draws = 0;
    choose(dryCold, [hands, ...Object.values(drying)], P, random);
    expect(soaked).toBe(draws);
  });

  it('getting dry is a need, and hand-warming gives way to it', () => {
    expect(NEEDS).toContain('dry');
    expect(DRY_SCORES.hands).toBeGreaterThan(0);
  });

  it('reads the Getting dry tuning live', () => {
    const was = { ...DRY_SCORES };
    try {
      const stove = () => scoreOffer(drying.stove, soakedCold);
      const before = stove();
      DRY_SCORES.stove = 0;
      expect(stove()).toBeLessThan(before);
      DRY_SCORES.hands = 0;
      expect(scoreOffer(hands, soakedCold)).toBeCloseTo(scoreOffer(hands, dryCold));
    } finally {
      Object.assign(DRY_SCORES, was);
    }
  });
});

describe('when she thinks', () => {
  const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
  it('varies the gap between thoughts widely but never under a fifth of it', () => {
    const gaps = Array.from({ length: 200 }, (_, i) => nextThink(2, 0, seq(((i * 37) % 100) / 100 + 0.005, ((i * 53) % 100) / 100)));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0.4);
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(4);
  });
  it('is slower when sleepy', () => {
    expect(nextThink(2, 1, () => 0.5)).toBeCloseTo(nextThink(2, 0, () => 0.5) * 2);
  });
  it('lets her stand a while after the game starts, differently for each girl', () => {
    expect(firstThink(2, () => 0)).toBe(3);
    expect(firstThink(2, () => 0.999)).toBeGreaterThan(14);
    expect(firstThink(2, () => 0.2)).not.toBe(firstThink(2, () => 0.8));
  });
});
