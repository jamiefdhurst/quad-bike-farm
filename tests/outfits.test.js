import { describe, it, expect } from 'vitest';
import { dealOutfit, describeOutfit, outfitsFor, OVER_POLO_COLOURS, PLAID_PALETTE } from '../src/npc/outfits.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { createRandom } from '../src/core/random.js';

const ODDS = { polo: 0.5, plaid: 0.3, doublePolo: 0.15, cropTop: 0.05 };

function tally(odds, opts, n = 4000) {
  const random = createRandom(7);
  const count = {};
  for (let i = 0; i < n; i++) {
    const o = dealOutfit(random, odds, opts);
    count[o.kind] = (count[o.kind] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(count).map(([k, v]) => [k, v / n]));
}

describe('dealing the day\'s outfit', () => {
  it('follows the odds: mostly a polo, then plaid, then two polos, and the odd crop-top on a warm day', () => {
    const t = tally(ODDS, { warm: true });
    expect(t.polo).toBeCloseTo(0.5, 1);
    expect(t.plaid).toBeCloseTo(0.3, 1);
    expect(t.doublePolo).toBeCloseTo(0.15, 1);
    expect(t.cropTop).toBeGreaterThan(0.02);
    expect(t.cropTop).toBeLessThan(0.09);
  });

  it('never deals a crop-top on a day that is not warm: its share goes to the polo', () => {
    const t = tally(ODDS, { warm: false });
    expect(t.cropTop ?? 0).toBe(0);
    expect(t.polo).toBeCloseTo(0.55, 1);
  });

  it('gives Amy no crop-top even on a warm day, and Jess the odd one', () => {
    const amy = CHARACTERS.find((c) => c.id === 'amy');
    const jess = CHARACTERS.find((c) => c.id === 'jess');
    expect(tally(amy.outfitOdds, { warm: true }).cropTop ?? 0).toBe(0);
    expect(tally(jess.outfitOdds, { warm: true }).cropTop).toBeGreaterThan(0);
  });

  it('is the same for the same stream, and deals a white or black over-polo and a plaid from the palette', () => {
    const a = dealOutfit(createRandom(3), ODDS, { warm: true, popped: 0.5 });
    expect(dealOutfit(createRandom(3), ODDS, { warm: true, popped: 0.5 })).toEqual(a);
    expect(OVER_POLO_COLOURS).toContain(a.over);
    expect(PLAID_PALETTE.map((q) => q.colours)).toContainEqual(a.plaid);
  });

  it('never pops a crop-top\'s collar (it has none), and says what she has on', () => {
    const random = createRandom(11);
    for (let i = 0; i < 200; i++) {
      const o = dealOutfit(random, { cropTop: 1 }, { warm: true, popped: 1 });
      expect(o.popped).toBe(false);
    }
    expect(describeOutfit({ kind: 'plaid', plaid: PLAID_PALETTE[0].colours, plaidOpen: true })).toBe('a red and black plaid shirt, open over her polo');
    expect(describeOutfit({ kind: 'doublePolo', over: OVER_POLO_COLOURS[1], popped: true })).toBe('two polos (black over hers), collars popped');
  });
});

describe('buttons and who may wear what', () => {
  it('deals the polo under a second one and a buttoned plaid their own buttons, each within her range', () => {
    const random = createRandom(5);
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      const o = dealOutfit(random, ODDS, { underOpen: [0, 4], shirtButtons: [0, 3] });
      expect(o.underOpen).toBeGreaterThanOrEqual(0);
      expect(o.underOpen).toBeLessThanOrEqual(4);
      expect(o.shirtButtons).toBeLessThanOrEqual(3);
      seen.add(o.shirtButtons);
    }
    expect(seen.has(0)).toBe(true); // done right up, sometimes
  });

  it('only lets a girl with a chance of it wear the crop-top', () => {
    const amy = CHARACTERS.find((c) => c.id === 'amy');
    const jess = CHARACTERS.find((c) => c.id === 'jess');
    expect(outfitsFor(amy.outfitOdds)).not.toContain('cropTop');
    expect(outfitsFor(jess.outfitOdds)).toContain('cropTop');
  });
});

describe('a shirt and tie', () => {
  it('is dealt about one day in ten for each girl, white or pale blue', async () => {
    const { SHIRT_COLOURS } = await import('../src/npc/outfits.js');
    for (const g of CHARACTERS.filter((c) => c.outfitOdds)) expect(tally(g.outfitOdds, { warm: false }).shirtTie).toBeCloseTo(0.1, 1);
    const random = createRandom(9);
    const colours = new Set();
    for (let i = 0; i < 200; i++) colours.add(dealOutfit(random, { shirtTie: 1 }).shirt);
    expect([...colours].sort()).toEqual(SHIRT_COLOURS.map((s) => s.colour).sort());
  });

  it('is mostly done right up on Amy and mostly loosened on Jess, with the knot 2 to 3 cm down', () => {
    const loose = (id) => {
      const g = CHARACTERS.find((c) => c.id === id);
      const random = createRandom(4);
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        const o = dealOutfit(random, { shirtTie: 1 }, { tieLoose: g.tieLooseChance });
        expect(o.tieDrop).toBeGreaterThanOrEqual(0.02);
        expect(o.tieDrop).toBeLessThanOrEqual(0.03);
        expect(o.popped).toBe(false);
        if (o.tieLoose) n++;
      }
      return n / 1000;
    };
    expect(loose('amy')).toBeLessThan(0.35);
    expect(loose('jess')).toBeGreaterThan(0.65);
  });

  it('is worn over the polo about half the time, and says what she has on', () => {
    const random = createRandom(13);
    let over = 0;
    for (let i = 0; i < 1000; i++) if (dealOutfit(random, { shirtTie: 1 }).shirtOverPolo) over++;
    expect(over / 1000).toBeCloseTo(0.5, 1);
    expect(describeOutfit({ kind: 'shirtTie', shirt: '#c4d7ec', shirtOverPolo: true, tieLoose: true })).toBe('a pale blue shirt and tie over her polo, the tie loosened');
    expect(describeOutfit({ kind: 'shirtTie', shirt: '#f4f3ef' })).toBe('a white shirt and tie, done right up');
  });

  it('takes its place from its own stream, so every other day she wears what she always would have', () => {
    const a = createRandom(21);
    const b = createRandom(21);
    const extra = createRandom(99);
    let swapped = 0;
    for (let i = 0; i < 500; i++) {
      const before = dealOutfit(a, ODDS, { warm: true, extra: Math.random });
      const after = dealOutfit(b, { ...ODDS, shirtTie: 0.1 }, { warm: true, extra });
      if (after.kind === 'shirtTie') swapped++;
      else expect(after.kind).toBe(before.kind);
    }
    expect(swapped / 500).toBeCloseTo(0.1, 1);
  });

  it('opens a shirt and tie past its second button only on a day warm enough for a crop-top (#1626)', () => {
    const jess = CHARACTERS.find((c) => c.id === 'jess');
    const most = (warm) => {
      let top = 0;
      const random = createRandom(11);
      for (let i = 0; i < 400; i++) {
        const o = dealOutfit(random, { shirtTie: 1 }, { warm, shirtButtons: jess.shirtButtons, tieLoose: 1, extra: random });
        expect(o.kind).toBe('shirtTie');
        top = Math.max(top, o.shirtButtons);
      }
      return top;
    };
    expect(most(false)).toBeLessThanOrEqual(2); // done right up or loosened
    expect(most(true)).toBeGreaterThan(2); // her style, on a hot day
    // A buttoned plaid keeps her own range whatever the weather: the limit is the shirt and tie's.
    const random = createRandom(5);
    let plaidTop = 0;
    for (let i = 0; i < 400; i++) plaidTop = Math.max(plaidTop, dealOutfit(random, { plaid: 1 }, { shirtButtons: jess.shirtButtons }).shirtButtons);
    expect(plaidTop).toBeGreaterThan(2);
  });

  it('shares one "shirt buttons undone" with the plaid: none with the tie done up, at least the top one loosened', async () => {
    const { shirtButtonsUndone, withShirtButtons } = await import('../src/npc/outfits.js');
    expect(shirtButtonsUndone({ kind: 'plaid', shirtButtons: 2 })).toBe(2);
    expect(shirtButtonsUndone({ kind: 'shirtTie', shirtButtons: 2, tieLoose: false })).toBe(0);
    expect(shirtButtonsUndone({ kind: 'shirtTie', shirtButtons: 0, tieLoose: true })).toBe(1);
    expect(shirtButtonsUndone({ kind: 'shirtTie', shirtButtons: 3, tieLoose: true })).toBe(3);
    // Setting it on a shirt and tie loosens the tie or does it up to match; on a plaid it's only the buttons.
    expect(withShirtButtons({ kind: 'shirtTie', tieLoose: false }, 2)).toMatchObject({ shirtButtons: 2, tieLoose: true });
    expect(withShirtButtons({ kind: 'shirtTie', tieLoose: true }, 0)).toMatchObject({ shirtButtons: 0, tieLoose: false });
    expect(withShirtButtons({ kind: 'plaid', tieLoose: false }, 2)).toEqual({ kind: 'plaid', tieLoose: false, shirtButtons: 2 });
    // Dealt from her range on a hot day: loosened, Amy has the top one undone and Jess one to all seven of a shirt's (#1497, #1626).
    const jess = CHARACTERS.find((c) => c.id === 'jess');
    const amy = CHARACTERS.find((c) => c.id === 'amy');
    const random = createRandom(17);
    const seen = { amy: new Set(), jess: new Set() };
    for (let i = 0; i < 400; i++) {
      for (const g of [amy, jess]) {
        const o = dealOutfit(random, { shirtTie: 1 }, { warm: true, tieLoose: 1, shirtButtons: g.shirtButtons });
        seen[g.id].add(shirtButtonsUndone(o));
      }
    }
    expect([...seen.amy]).toEqual([1]);
    expect([...seen.jess].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('is offered to both girls in the outfit picker', () => {
    for (const g of CHARACTERS.filter((c) => c.outfitOdds)) expect(outfitsFor(g.outfitOdds)).toContain('shirtTie');
  });

  it('has her say why the first time you talk to her that day, and only then', async () => {
    const { outfitRemark } = await import('../src/npc/outfits.js');
    const { AMY_OUTFIT_LINES, JESS_OUTFIT_LINES } = await import('../src/npc/outfitLines.js');
    expect(outfitRemark({ kind: 'shirtTie' }, 3, undefined)).toBe('shirtTie');
    expect(outfitRemark({ kind: 'shirtTie' }, 3, 3)).toBe(null);
    expect(outfitRemark({ kind: 'shirtTie' }, 4, 3)).toBe('shirtTie');
    expect(outfitRemark({ kind: 'polo' }, 3, undefined)).toBe(null);
    expect(AMY_OUTFIT_LINES.shirtTie.lines.every((l) => /town/.test(l))).toBe(true);
    expect(JESS_OUTFIT_LINES.shirtTie.length).toBeGreaterThan(0);
  });
});

// A cardigan on a cool day (#868), from a stream of its own.
describe('a cardigan', () => {
  const girl = (id) => CHARACTERS.find((c) => c.id === id);
  const optsFor = (g, more = {}) => ({
    popped: g.poppedChance,
    underOpen: g.underOpen,
    shirtButtons: g.shirtButtons,
    tieLoose: g.tieLooseChance,
    cardiganOpenChance: g.cardiganOpenChance,
    cardiganButtons: g.cardiganButtons,
    cardiganPushed: g.cardiganPushed,
    ...more,
  });

  it('calls a day cool for one when its warmest is under cardiganBelow, a tuning with a range', async () => {
    const { cardiganDay, DEFAULT_OUTFIT_PARAMS, OUTFIT_PARAM_RANGES } = await import('../src/npc/outfits.js');
    const below = DEFAULT_OUTFIT_PARAMS.cardiganBelow;
    expect(typeof below).toBe('number');
    expect(OUTFIT_PARAM_RANGES.cardiganBelow).toHaveLength(3);
    expect(cardiganDay(below - 0.5)).toBe(true);
    expect(cardiganDay(below)).toBe(false);
    expect(cardiganDay(22)).toBe(false);
    expect(cardiganDay(20, { ...DEFAULT_OUTFIT_PARAMS, cardiganBelow: 21 })).toBe(true);
  });

  it('comes to Amy about one cool day in eight and Jess about one in twenty-five, and never on a day that is not cool', () => {
    const share = (id, cool) => {
      const g = girl(id);
      const random = createRandom(31);
      const knit = createRandom(32);
      let n = 0;
      for (let i = 0; i < 6000; i++) if (dealOutfit(random, g.outfitOdds, optsFor(g, { cool, knit, extra: random })).kind === 'cardigan') n++;
      return n / 6000;
    };
    expect(share('amy', true)).toBeGreaterThan(0.1);
    expect(share('amy', true)).toBeLessThan(0.15);
    expect(share('jess', true)).toBeGreaterThan(0.028);
    expect(share('jess', true)).toBeLessThan(0.052);
    expect(share('amy', false)).toBe(0);
    expect(share('jess', false)).toBe(0);
  });

  it('is buttoned on Amy with one or two undone, mostly open on Jess with her sleeves pushed up, in its four colours over a polo, a shirt or a plaid', async () => {
    const { CARDIGAN_COLOURS } = await import('../src/npc/outfits.js');
    expect(CARDIGAN_COLOURS.map((c) => c.name)).toEqual(['oatmeal', 'bottle green', 'navy', 'mustard']);
    const deals = (id) => {
      const g = girl(id);
      const random = createRandom(41);
      const knit = createRandom(42);
      return Array.from({ length: 1500 }, () => dealOutfit(random, { cardigan: 1 }, optsFor(g, { cool: true, knit, warm: false })));
    };
    const amy = deals('amy');
    const jess = deals('jess');
    for (const o of [...amy, ...jess]) {
      expect(o.kind).toBe('cardigan');
      expect(o.popped).toBe(false);
      if (o.cardiganOver !== 'polo') expect(o.shirtButtons).toBeLessThanOrEqual(2); // a cool day, as a shirt and tie's (#1626)
    }
    const openShare = (list) => list.filter((o) => o.cardiganOpen).length / list.length;
    expect(openShare(amy)).toBeLessThan(0.2);
    expect(openShare(jess)).toBeGreaterThan(0.65);
    expect([...new Set(amy.map((o) => o.cardiganButtons))].sort()).toEqual([1, 2]);
    expect(amy.every((o) => !o.cardiganPushed)).toBe(true);
    expect(jess.every((o) => o.cardiganPushed)).toBe(true);
    expect([...new Set(amy.map((o) => o.cardigan))].sort()).toEqual(CARDIGAN_COLOURS.map((c) => c.colour).sort());
    expect([...new Set(amy.map((o) => o.cardiganOver))].sort()).toEqual(['plaid', 'polo', 'shirt']);
  });

  it('takes its days from its own stream: on the same seed and day every other deal is as it was, both girls\' and on its own days all but her top', () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const own = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('cardigan')));
    let days = 0;
    for (let day = 0; day < 400; day++) {
      const seed = 0x51 + day * 7919;
      const run = (knit) => {
        const random = createRandom(seed);
        const extra = createRandom(seed ^ 0x7e1e);
        const out = [amy, jess].map((g) => dealOutfit(random, g.outfitOdds, optsFor(g, { cool: true, extra, knit })));
        return { out, next: random() }; // the main stream drawn as far either way, so whatever is dealt from it next is unchanged too
      };
      const before = run(null);
      const after = run(createRandom(seed ^ 0xca2d));
      expect(after.next).toBe(before.next);
      after.out.forEach((o, k) => {
        if (o.kind !== 'cardigan') return expect(own(o)).toEqual(own(before.out[k]));
        days++;
        const { kind, popped, shirtButtons, ...rest } = own(o);
        const { kind: k0, popped: p0, shirtButtons: s0, ...was } = own(before.out[k]);
        expect(rest).toEqual(was);
      });
    }
    expect(days).toBeGreaterThan(30);
  });

  it('says what she has on, and is in both girls\' outfit picker', () => {
    expect(describeOutfit({ kind: 'cardigan', cardigan: '#2b3550', cardiganOpen: false, cardiganOver: 'polo' })).toBe('a navy cardigan buttoned over her polo');
    expect(describeOutfit({ kind: 'cardigan', cardigan: '#d6c8a8', cardiganOpen: true, cardiganOver: 'shirt', shirt: '#c4d7ec' })).toBe('an oatmeal cardigan worn open over a pale blue shirt');
    expect(describeOutfit({ kind: 'cardigan', cardigan: '#c29a2f', cardiganOpen: false, cardiganOver: 'plaid', plaid: PLAID_PALETTE[1].colours })).toBe('a mustard cardigan buttoned over a green and navy plaid shirt');
    for (const g of CHARACTERS.filter((c) => c.outfitOdds)) expect(outfitsFor(g.outfitOdds)).toContain('cardigan');
  });
});

// A hooped rugby shirt in place of her polo (#869), from a stream of its own.
describe('a rugby shirt', () => {
  const girl = (id) => CHARACTERS.find((c) => c.id === id);
  const optsFor = (g, more = {}) => ({
    popped: g.poppedChance,
    underOpen: g.underOpen,
    shirtButtons: g.shirtButtons,
    tieLoose: g.tieLooseChance,
    cardiganOpenChance: g.cardiganOpenChance,
    cardiganButtons: g.cardiganButtons,
    cardiganPushed: g.cardiganPushed,
    rugbyButtons: g.rugbyButtons,
    ...more,
  });

  it('comes to Jess about one day in eight and Amy about one in twenty, never on a crop-top day, and a cardigan on a cool day still wins', () => {
    const share = (id, more = {}) => {
      const g = girl(id);
      const random = createRandom(51);
      const rugger = createRandom(52);
      const knit = createRandom(53);
      let n = 0;
      for (let i = 0; i < 6000; i++) if (dealOutfit(random, g.outfitOdds, optsFor(g, { rugger, knit, extra: random, ...more })).kind === 'rugby') n++;
      return n / 6000;
    };
    expect(share('jess')).toBeGreaterThan(0.105);
    expect(share('jess')).toBeLessThan(0.145);
    expect(share('amy')).toBeGreaterThan(0.038);
    expect(share('amy')).toBeLessThan(0.062);
    expect(share('jess', { warm: true })).toBe(0);
    expect(share('amy', { warm: true })).toBe(0);
    // On a cool day her cardigan comes first: a little less of the rugby shirt, never both.
    expect(share('amy', { cool: true })).toBeLessThan(share('amy'));
  });

  it('has both its buttons undone on Jess and done up on Amy, in its four colour pairs, its collar never popped', async () => {
    const { RUGBY_COLOURS } = await import('../src/npc/outfits.js');
    expect(RUGBY_COLOURS.map((c) => c.name)).toEqual(['navy and gold', 'bottle green and white', 'red and navy', 'burgundy and sky blue']);
    for (const c of RUGBY_COLOURS) expect(c.colours).toHaveLength(2);
    const deals = (id) => {
      const g = girl(id);
      const random = createRandom(61);
      const rugger = createRandom(62);
      return Array.from({ length: 1500 }, () => dealOutfit(random, { rugby: 1 }, optsFor(g, { rugger })));
    };
    const amy = deals('amy');
    const jess = deals('jess');
    for (const o of [...amy, ...jess]) {
      expect(o.kind).toBe('rugby');
      expect(o.popped).toBe(false);
    }
    expect(jess.every((o) => o.rugbyButtons === 2)).toBe(true);
    expect(amy.every((o) => o.rugbyButtons === 0)).toBe(true);
    expect([...new Set(jess.map((o) => o.rugby))].length).toBe(4);
    expect([...new Set(amy.map((o) => o.rugby))].sort()).toEqual(RUGBY_COLOURS.map((c) => c.colours).sort());
  });

  it("takes its days from its own stream: on the same seed and day every other deal is as it was, both girls' and on its own days all but her top", () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const own = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('rugby')));
    let days = 0;
    for (let day = 0; day < 400; day++) {
      const seed = 0x69 + day * 7919;
      for (const cool of [false, true]) {
        const run = (rugger) => {
          const random = createRandom(seed);
          const extra = createRandom(seed ^ 0x7e1e);
          const knit = createRandom(seed ^ 0xca2d);
          const out = [amy, jess].map((g) => dealOutfit(random, g.outfitOdds, optsFor(g, { cool, extra, knit, rugger })));
          return { out, next: random(), extra: extra(), knit: knit() }; // every other stream drawn as far either way
        };
        const before = run(null);
        const after = run(createRandom(seed ^ 0x2b9e));
        expect([after.next, after.extra, after.knit]).toEqual([before.next, before.extra, before.knit]);
        after.out.forEach((o, k) => {
          if (o.kind !== 'rugby') return expect(own(o)).toEqual(own(before.out[k]));
          days++;
          // (and the cap on a shirt's buttons, which follows what she has on: the shirt and tie's she isn't wearing)
          const { kind, popped, shirtButtons, ...rest } = own(o);
          const { kind: k0, popped: p0, shirtButtons: s0, ...was } = own(before.out[k]);
          expect(rest).toEqual(was);
        });
      }
    }
    expect(days).toBeGreaterThan(40);
  });

  it("says what she has on, and is in both girls' outfit picker", () => {
    expect(describeOutfit({ kind: 'rugby', rugby: ['#1f2d4f', '#d8a93a'], rugbyButtons: 0 })).toBe('a navy and gold rugby shirt, done up');
    expect(describeOutfit({ kind: 'rugby', rugby: ['#7a1f33', '#9cc3e4'], rugbyButtons: 2 })).toBe('a burgundy and sky blue rugby shirt, both buttons undone');
    expect(describeOutfit({ kind: 'rugby', rugby: ['#a3262c', '#1f2d4f'], rugbyButtons: 1 })).toBe('a red and navy rugby shirt, one button undone');
    for (const g of CHARACTERS.filter((c) => c.outfitOdds)) expect(outfitsFor(g.outfitOdds)).toContain('rugby');
  });
});

// Dungarees in place of her long bottoms (#870), from a stream of their own, over a polo, a plaid, two polos or a rugby shirt.
describe('dungarees', () => {
  const girl = (id) => CHARACTERS.find((c) => c.id === id);
  const optsFor = (g, more = {}) => ({
    popped: g.poppedChance,
    underOpen: g.underOpen,
    shirtButtons: g.shirtButtons,
    tieLoose: g.tieLooseChance,
    cardiganOpenChance: g.cardiganOpenChance,
    cardiganButtons: g.cardiganButtons,
    cardiganPushed: g.cardiganPushed,
    rugbyButtons: g.rugbyButtons,
    dungarees: g.bottomOdds.dungarees,
    strapDown: g.strapDownChance,
    sideOpen: g.sideOpenChance,
    ...more,
  });

  it('come to Jess more often than Amy, only over a polo, a plaid, two polos or a rugby shirt, with her own strap and side', () => {
    const deals = (id, more = {}) => {
      const g = girl(id);
      const random = createRandom(71);
      const bib = createRandom(72);
      const rugger = createRandom(73);
      const knit = createRandom(74);
      return Array.from({ length: 6000 }, () => dealOutfit(random, g.outfitOdds, optsFor(g, { bib, rugger, knit, extra: random, ...more })));
    };
    const amy = deals('amy');
    const jess = deals('jess');
    const share = (list) => list.filter((o) => o.dungarees).length / list.length;
    expect(share(jess)).toBeGreaterThan(share(amy));
    expect(share(amy)).toBeGreaterThan(0.04);
    expect(share(jess)).toBeGreaterThan(0.09);
    for (const o of [...amy, ...jess].filter((x) => x.dungarees)) expect(['polo', 'plaid', 'doublePolo', 'rugby']).toContain(o.kind);
    expect(deals('jess', { cool: true }).some((o) => o.kind === 'cardigan' && o.dungarees)).toBe(false);
    // Amy both straps up and both sides done; Jess often a strap down and a side undone, never either out of them.
    expect(amy.some((o) => o.strapDown || o.sideOpen)).toBe(false);
    const in_ = jess.filter((o) => o.dungarees);
    expect(in_.filter((o) => o.strapDown).length / in_.length).toBeGreaterThan(0.5);
    expect(in_.filter((o) => o.sideOpen).length / in_.length).toBeGreaterThan(0.35);
    expect(jess.some((o) => !o.dungarees && (o.strapDown || o.sideOpen))).toBe(false);
    // In both cloths.
    expect(new Set(in_.map((o) => o.dungareesColour)).size).toBe(2);
  });

  it('take the place of her long bottoms, never her shorts, tucked into her wellies', async () => {
    const { bottomsOf, feetOf, withDungarees } = await import('../src/npc/bottoms.js');
    expect(bottomsOf({ dungarees: true, bottoms: 'jeans' })).toBe('dungarees');
    expect(bottomsOf({ dungarees: true, bottoms: 'joggers' })).toBe('dungarees');
    expect(bottomsOf({ dungarees: true, bottoms: 'shorts' })).toBe('shorts');
    expect(bottomsOf({ dungarees: false, bottoms: 'jeans' })).toBe('jeans');
    expect(feetOf({ dungarees: true, bottoms: 'leggings', trainers: true, socks: '#d8cfbd' })).toEqual({ trainers: false, wellies: true, socks: null });
    expect(bottomsOf(withDungarees({ bottoms: 'shorts' }))).toBe('dungarees');
    expect(bottomsOf(withDungarees({ bottoms: 'dungarees' }, false))).toBe('jeans');
  });

  it("take their days from their own stream: on the same seed and day every other deal is as it was, both girls'", () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const own = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !['dungarees', 'strapDown', 'sideOpen', 'dungareesColour'].includes(k)));
    let days = 0;
    for (let day = 0; day < 400; day++) {
      const seed = 0x87 + day * 7919;
      for (const cool of [false, true]) {
        const run = (bib) => {
          const random = createRandom(seed);
          const extra = createRandom(seed ^ 0x7e1e);
          const knit = createRandom(seed ^ 0xca2d);
          const rugger = createRandom(seed ^ 0x2b9e);
          const out = [amy, jess].map((g) => dealOutfit(random, g.outfitOdds, optsFor(g, { cool, extra, knit, rugger, bib })));
          return { out, next: [random(), extra(), knit(), rugger()] }; // every other stream drawn as far either way
        };
        const before = run(null);
        const after = run(createRandom(seed ^ 0xd06a));
        expect(after.next).toEqual(before.next);
        after.out.forEach((o, k) => {
          expect(own(o)).toEqual(own(before.out[k]));
          if (o.dungarees) days++;
        });
        expect(before.out.some((o) => o.dungarees)).toBe(false);
      }
    }
    expect(days).toBeGreaterThan(40);
  });

  it('say what she has on', () => {
    expect(describeOutfit({ kind: 'polo', bottoms: 'jeans', dungarees: true, dungareesColour: '#4f6f9a' })).toBe('her polo, mid-blue denim dungarees tucked into her wellies');
    expect(describeOutfit({ kind: 'polo', bottoms: 'joggers', dungarees: true, dungareesColour: '#3b4868', strapDown: true, sideOpen: true })).toBe(
      'her polo, faded navy drill dungarees tucked into her wellies, a strap down, a side undone',
    );
  });
});
