import { describe, it, expect } from 'vitest';
import * as specModule from '../src/vehicle/quadSpecs.js';
import { createRandom } from '../src/core/random.js';
import {
  DEFAULT_MARKET_PARAMS as P,
  FOR_SALE,
  NOT_FOR_SALE,
  Market,
  dealAds,
  dealPurse,
  moneyFacts,
  sellOffer,
  withoutSold,
  makeAd,
  unlistedSpecs,
  usedSpec,
  withBought,
  fleetShape,
  unitIdOf,
} from '../src/farm/classifieds.js';
import { mayDriveCar } from '../src/npc/carGo.js';
import { BigFleet } from '../src/vehicle/bigFleet.js';
import { unitStream } from '../src/farm/secondBigs.js';

// Every vehicle spec the game exports, found rather than listed, so a new one is caught here.
const allSpecs = Object.values(specModule).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && 'bodyColor' in s);
const byId = Object.fromEntries(allSpecs.map((s) => [s.id, s]));

describe('every vehicle is on the market or says why not', () => {
  it('finds the specs', () => {
    expect(allSpecs.length).toBeGreaterThanOrEqual(15);
  });

  it('has each spec in FOR_SALE or NOT_FOR_SALE (add a new vehicle to one of them in src/farm/classifieds.js)', () => {
    expect(unlistedSpecs(allSpecs)).toEqual([]);
  });

  it('lists nothing that is not a spec, and nothing in both', () => {
    for (const id of [...Object.keys(FOR_SALE), ...Object.keys(NOT_FOR_SALE)]) expect(byId[id], id).toBeTruthy();
    for (const id of Object.keys(FOR_SALE)) expect(id in NOT_FOR_SALE).toBe(false);
  });

  it('gives each excluded vehicle a reason and each one for sale a price and colours', () => {
    for (const why of Object.values(NOT_FOR_SALE)) expect(why.length).toBeGreaterThan(5);
    for (const [id, s] of Object.entries(FOR_SALE)) {
      expect(s.price, id).toBeGreaterThan(0);
      expect(s.colours.length, id).toBeGreaterThanOrEqual(3);
      expect(s.colours, id).toContain(byId[id].bodyColor);
    }
  });
});

describe('the board', () => {
  const days = Array.from({ length: 800 }, (_, i) => dealAds(createRandom(i), { specs: byId }));

  it('is empty on most days and has an ad on some', () => {
    const withAds = days.filter((d) => d.length).length / days.length;
    expect(withAds).toBeGreaterThan(0.2);
    expect(withAds).toBeLessThan(0.4);
  });

  it('never has more than three, or two of one model', () => {
    for (const d of days) {
      expect(d.length).toBeLessThanOrEqual(3);
      expect(new Set(d.map((a) => a.specId)).size).toBe(d.length);
    }
  });

  it('is the same for the same random numbers', () => {
    expect(dealAds(createRandom(9), { specs: byId })).toEqual(dealAds(createRandom(9), { specs: byId }));
  });

  it('offers a model the farm already has, the second-hand cars among them (#1343)', () => {
    const offered = new Set(days.flat().map((a) => a.specId));
    for (const id of ['farm300', 'bruin', 'hartley', 'tor', 'finch', 'griffin']) expect(offered).toContain(id);
  });

  it('has nothing once you have bought as many as you may', () => {
    const owned = Array.from({ length: P.maxBought }, () => ({ specId: 'tz65' }));
    for (let i = 0; i < 100; i++) expect(dealAds(createRandom(i), { specs: byId, owned })).toEqual([]);
  });

  it('only ever offers a colour from that model\'s list, and a readable price', () => {
    for (const a of days.flat()) {
      expect(FOR_SALE[a.specId].colours).toContain(a.colour);
      expect(a.price).toBeGreaterThan(0);
      expect(a.text).toContain(`£${a.price.toLocaleString('en-GB')}`);
    }
  });

  it('prices a more worn one lower than a good one of the same model', () => {
    const cheap = Array.from({ length: 200 }, (_, i) => makeAd(createRandom(i), 'hartley', byId.hartley, 0)).sort((a, b) => a.wear - b.wear);
    const avg = (xs) => xs.reduce((s, a) => s + a.price, 0) / xs.length;
    expect(avg(cheap.slice(-50))).toBeLessThan(avg(cheap.slice(0, 50)));
  });
});

describe('what an ad says (#1199)', () => {
  it('starts with the colour in a capital, as a sentence does', () => {
    for (const id of Object.keys(FOR_SALE).filter((k) => byId[k])) {
      const ad = makeAd(createRandom(5), id, byId[id], 0);
      expect(ad.text[0], ad.text).toBe(ad.text[0].toUpperCase());
    }
  });

  it('sells a vehicle on its hours, or on its miles where it counts no hours or is a road bike, never "0 hrs"', () => {
    for (const id of Object.keys(FOR_SALE).filter((k) => byId[k])) {
      const ad = makeAd(createRandom(9), id, byId[id], 0);
      if (byId[id].hoursRange?.[1] > 0 && !FOR_SALE[id].miles) expect(ad.text, id).toMatch(/ hrs\./);
      else expect(ad.text, id).toContain(`${ad.miles.toLocaleString('en-GB')} miles.`);
      expect(ad.text, id).not.toMatch(/\b0 hrs/);
    }
  });
});

describe('buying', () => {
  const ad = () => makeAd(createRandom(3), 'hartley', byId.hartley, 0);

  it('takes the price from the purse, takes the ad down and keeps a record', () => {
    const m = new Market();
    m.purse = 5000;
    const a = ad();
    m.ads = [a];
    const rec = m.buy(a);
    expect(rec.specId).toBe('hartley');
    expect(m.purse).toBe(5000 - a.price);
    expect(m.ads).toEqual([]);
    expect(m.bought).toHaveLength(1);
  });

  it('refuses when you are short, over the limit, or the ad has gone', () => {
    const m = new Market();
    const a = ad();
    m.ads = [a];
    expect(m.whyNot(a)).toMatch(/short/);
    expect(m.buy(a)).toBeNull();
    expect(m.purse).toBe(P.startPurseMin);
    expect(m.whyNot(ad())).toMatch(/gone/);
    m.purse = 99999;
    m.bought = Array.from({ length: P.maxBought }, () => ({ specId: 'tz65' }));
    expect(m.whyNot(a)).toMatch(/more than/);
  });

  it('is kept in the save and put back', () => {
    const m = new Market();
    m.purse = 5000;
    const a = ad();
    m.ads = [a];
    m.buy(a);
    const back = new Market();
    back.restore(JSON.parse(JSON.stringify(m.toJSON())));
    expect(back.purse).toBe(m.purse);
    expect(back.bought).toEqual(m.bought);
  });

  it('ignores a record for a model that is not for sale', () => {
    const m = new Market();
    m.restore({ purse: 10, bought: [{ specId: 'gone', colour: 1 }, { specId: 'tz65', colour: 0x123456 }, { specId: 'tz65', unitId: 'bruin-2', colour: 1 }] });
    expect(m.bought.map((b) => b.specId)).toEqual(['tz65']); // and one whose unit id is of another model
  });

  it('gives one of a model the farm has a second unit of its own, and the next a third (#1343)', () => {
    const m = new Market();
    m.purse = 99999;
    const bruin = () => makeAd(createRandom(5), 'bruin', byId.bruin, 0);
    const taken = ['farm300', 'bruin', 'hartley'];
    for (const want of ['bruin-2', 'bruin-3']) {
      const a = bruin();
      m.ads = [a];
      expect(m.buy(a, 4, taken).unitId).toBe(want);
    }
    const t = makeAd(createRandom(6), 'tor', byId.tor, 0);
    m.ads = [t];
    expect(m.buy(t, 4, taken).unitId).toBe('tor'); // none here: the first of its model
    const back = new Market();
    back.restore(JSON.parse(JSON.stringify(m.toJSON())));
    expect(back.bought.map(unitIdOf)).toEqual(['bruin-2', 'bruin-3', 'tor']);
  });

  it('never gives a bought car the id of a girl\'s own, even with her car at home today', () => {
    const m = new Market();
    m.purse = 99999;
    const a = makeAd(createRandom(7), 'finch', byId.finch, 0);
    m.ads = [a];
    expect(m.buy(a, 2, ['farm300', 'finch', 'griffin', 'vauclair']).unitId).toBe('finch-2');
  });
});

describe('what turns up next morning', () => {
  const rec = { specId: 'hartley', colour: 0x2c4f8a, hours: 3100, miles: 0, wear: 0.6, bodyWear: 0.6, price: 1000 };

  it('is the model in the colour and condition it was sold with, under its own id', () => {
    const u = usedSpec(byId.hartley, rec);
    expect(u.id).toBe('hartley');
    expect(u.bodyColor).toBe(0x2c4f8a);
    expect(u.hoursRange).toEqual([3100, 3101]);
    expect(u.bodyWear).toBe(0.6);
    expect(byId.hartley.bodyColor).not.toBe(0x2c4f8a); // the shared spec is untouched
  });

  it('arrives beside the first of its model as a unit of its own (#1343)', () => {
    const fleet = [byId.farm300, byId.bruin, byId.hartley];
    const out = withBought(fleet, [{ ...rec, specId: 'bruin', unitId: 'bruin-2' }, { ...rec, unitId: 'hartley-2' }], byId);
    expect(out.map((s) => [s.id, s.unitId])).toEqual([['farm300', undefined], ['bruin', undefined], ['hartley', undefined], ['bruin', 'bruin-2'], ['hartley', 'hartley-2']]);
    expect(out[1]).toBe(byId.bruin); // the farm's own is untouched
    const shape = fleetShape(out);
    expect(shape.quads.map((s) => s.unitId ?? s.id)).toEqual(['farm300', 'bruin', 'bruin-2']);
    expect(Object.keys(shape.firsts)).toEqual(['hartley']);
    expect(shape.seconds.map((s) => s.unitId)).toEqual(['hartley-2']);
    expect(unitStream('hartley')).toBe(0); // the first keeps the streams a seed always gave it...
    expect(unitStream('hartley-2')).not.toBe(0); // ...and a second has its own, so it isn't the first's twin
  });

  it('as a car, belongs to nobody, has no fixed spot and anyone can take it (#1343)', () => {
    const car = usedSpec(byId.finch, { specId: 'finch', unitId: 'finch-2', colour: 0x2e2e30, hours: 0, miles: 41000, wear: 0.4, bodyWear: 0.4, price: 1200 });
    expect(byId.finch.owner).toBe('amy');
    expect(car.owner).toBeUndefined();
    for (const who of ['amy', 'jess']) expect(mayDriveCar(who, car)).toBe(true);
    expect(mayDriveCar('jess', byId.finch)).toBe(false); // her own is still hers
    const shape = fleetShape(withBought([byId.farm300, byId.bruin], [{ specId: 'finch', unitId: 'finch-2', colour: 1, hours: 0, miles: 0, wear: 0, bodyWear: 0 }], byId));
    expect(shape.quads.map((s) => s.id)).toEqual(['farm300', 'bruin']);
    expect(shape.bigs.map((s) => s.unitId)).toEqual(['finch-2']); // it takes a big vehicle's spawn, not a spot on the pad
    expect(shape.seconds.map((s) => s.unitId)).toEqual(['finch-2']);
    // Amy's at home today: "the Finch" is still hers, and the bought one isn't taken for it.
    const bigs = new BigFleet();
    bigs.push({ kind: 'finch', spec: byId.finch, car: true, unit: null });
    const bought = bigs.push({ kind: 'finch', spec: car, car: true, unit: { id: 'finch-2' } });
    expect(bigs.first('finch').spec.owner).toBe('amy');
    expect(bigs.all('finch')).toEqual([bought]);
    expect(bigs.unitOf('finch-2')).toBe(bought.unit);
  });

  it('has every vehicle for sale (#1438)', () => {
    expect(NOT_FOR_SALE).toEqual({});
    for (const id of ['vauclair', 'ursa', 'plover']) expect(FOR_SALE[id]).toBeTruthy();
  });

  it('a Vauclair you buy is nobody\'s, like a bought Finch, and yours stays yours (#1438)', () => {
    const car = usedSpec(byId.vauclair, { specId: 'vauclair', unitId: 'vauclair-2', colour: 0x2e2e30, hours: 0, miles: 130000, wear: 0.4, bodyWear: 0.4 });
    expect(car.owner).toBeUndefined();
    for (const who of ['amy', 'jess']) expect(mayDriveCar(who, car)).toBe(true);
    expect(mayDriveCar('amy', byId.vauclair)).toBe(false);
    expect(fleetShape([car]).seconds).toEqual([car]); // a big spawn, not your spot on the pad
    const m = new Market();
    m.purse = 99999;
    const a = makeAd(createRandom(8), 'vauclair', byId.vauclair, 0);
    m.ads = [a];
    expect(m.buy(a, 2, ['farm300', 'finch', 'griffin', 'vauclair']).unitId).toBe('vauclair-2');
  });

  it('a Plover you buy is a running bike among the quads, not a second barn project (#1438)', () => {
    const a = makeAd(createRandom(9), 'plover', byId.plover, 0);
    expect(a.text).toMatch(/miles/); // an old bike is sold on its miles
    const m = new Market();
    m.purse = 99999;
    m.ads = [a];
    const rec = m.buy(a, 2, ['farm300', 'plover']);
    expect(rec.unitId).toBe('plover-2');
    const shape = fleetShape(withBought([byId.farm300], [rec], byId));
    expect(shape.quads.map((s) => s.unitId ?? s.id)).toEqual(['farm300', 'plover-2']); // built with the quads, which are never barn finds
    expect(shape.quads[1].bodyWear).toBe(a.bodyWear); // in the condition it was sold in, not the barn one's 0.8
  });

  it('a quad keeps who goes for it first, as only a car loses its owner', () => {
    const kids = Object.values(byId).find((s) => s.owner === 'jess' && !s.car && s.id in FOR_SALE);
    if (kids) expect(usedSpec(kids, { specId: kids.id, colour: 1 }).owner).toBe('jess');
  });

  it('replaces the dealt model in the fleet, or joins it', () => {
    const fleet = [byId.farm300, byId.hartley];
    const out = withBought(fleet, [rec, { ...rec, specId: 'yak', colour: 0x2e2e30 }], byId);
    expect(out.map((s) => s.id)).toEqual(['farm300', 'hartley', 'yak']);
    expect(out[1].bodyColor).toBe(0x2c4f8a);
    expect(out[2].bodyColor).toBe(0x2e2e30);
    expect(fleet[1]).toBe(byId.hartley);
  });
});

describe('the starting purse', () => {
  const purses = Array.from({ length: 500 }, (_, i) => dealPurse(createRandom(i), P));

  it('is a round number from £200 to £600, and not always the same', () => {
    for (const p of purses) {
      expect(p).toBeGreaterThanOrEqual(200);
      expect(p).toBeLessThanOrEqual(600);
      expect(p % 10).toBe(0);
    }
    expect(new Set(purses).size).toBeGreaterThan(20);
    expect(Math.min(...purses)).toBeLessThan(250);
    expect(Math.max(...purses)).toBeGreaterThan(550);
  });

  it('is the same for the same seed, and the market starts with it', () => {
    expect(dealPurse(createRandom(7), P)).toBe(dealPurse(createRandom(7), P));
    expect(new Market(P, createRandom(7)).purse).toBe(dealPurse(createRandom(7), P));
  });

  it('is replaced by a saved purse', () => {
    const m = new Market(P, createRandom(3));
    m.restore({ purse: 42 });
    expect(m.purse).toBe(42);
  });
});

describe('what a buyer offers', () => {
  const fine = { wear: 0, bodyWear: 0, faults: 0 };

  it('is less than a new one costs, and less again for a worse one', () => {
    for (const id of Object.keys(FOR_SALE)) {
      const best = sellOffer(id, fine);
      const worst = sellOffer(id, { wear: 1, bodyWear: 1, faults: 5 });
      expect(best.price).toBeLessThan(FOR_SALE[id].price);
      expect(worst.price).toBeLessThan(best.price);
      expect(worst.price).toBeGreaterThanOrEqual(Math.round((FOR_SALE[id].price * P.sellFloor) / 10) * 10 - 10);
    }
  });

  it('never pays more than the board charged for the same one, so buying to sell loses money', () => {
    for (const id of Object.keys(FOR_SALE)) {
      for (let i = 0; i < 300; i++) {
        const ad = makeAd(createRandom(i), id, byId[id], 0);
        if (ad.project) continue; // a project mended can sell for more than it cost: that is the work paying (#1695), tested below
        // the best case for the seller: the engine as little worn as the second-hand spec allows, no faults
        expect(sellOffer(id, { wear: ad.wear * 0.5, bodyWear: ad.bodyWear, faults: 0 }).price, `${id} ${i}`).toBeLessThanOrEqual(ad.price);
      }
    }
  });

  it('says what pulled it down', () => {
    expect(sellOffer('farm300', fine).notes).toEqual([]);
    expect(sellOffer('farm300', { wear: 0.7, bodyWear: 0.8, faults: 2 }).notes).toEqual(['engine tired', 'rough body', '2 faults']);
    expect(sellOffer('farm300', { wear: 0, bodyWear: 0, faults: 1 }).notes).toEqual(['a fault']);
  });

  it('is nothing for what is not for sale', () => {
    expect(sellOffer('gone', fine)).toBeNull();
  });
});

describe('selling', () => {
  const regulars = ['farm300', 'bruin', 'hornet', 'rb300', 'adder'];
  const ctx = (onFarm) => ({ onFarm, regulars });

  it('takes the money now and puts a dealt model on the list to go in the morning', () => {
    const m = new Market(P);
    const before = m.purse;
    const r = m.sell('hartley', { price: 1500 }, ctx(['farm300', 'bruin', 'hartley']));
    expect(r.price).toBe(1500);
    expect(m.purse).toBe(before + 1500);
    expect(m.sold).toEqual(['hartley']);
    expect(m.today.sold).toBe(1500);
  });

  it('removes a bought one from the bought list instead', () => {
    const m = new Market(P);
    m.bought = [{ specId: 'yak', colour: 1 }];
    m.sell('yak', { price: 900 }, ctx(['yak']));
    expect(m.bought).toEqual([]);
    expect(m.sold).toEqual([]);
  });

  it('will not sell the same one twice, one that is not for sale, or the last regular quads', () => {
    const m = new Market(P);
    m.sell('hartley', { price: 1 }, ctx(['hartley']));
    expect(m.sellWhyNot('hartley', ctx(['hartley']))).toMatch(/Already sold/);
    expect(m.sell('hartley', { price: 1 }, ctx(['hartley']))).toBeNull();
    expect(m.sellWhyNot('gone', ctx(['gone']))).toBeTruthy();
    expect(m.sellWhyNot('griffin', { ...ctx(['griffin']), owner: 'jess' })).toMatch(/Not ours/); // her own car
    expect(m.sellWhyNot('farm300', ctx(['farm300', 'bruin']))).toMatch(/Keep 2/);
    expect(m.sellWhyNot('farm300', ctx(['farm300', 'bruin', 'rb300']))).toBeNull();
    m.sold.push('rb300');
    expect(m.sellWhyNot('farm300', ctx(['farm300', 'bruin', 'rb300']))).toMatch(/Keep 2/); // green is already going
  });

  it('is kept in the save, and the sold list drops anything that is not a model for sale', () => {
    const m = new Market(P);
    m.sell('hartley', { price: 5 }, ctx(['hartley']));
    const back = new Market(P);
    back.restore(JSON.parse(JSON.stringify({ ...m.toJSON(), sold: [...m.sold, 'gone'] })));
    expect(back.sold).toEqual(['hartley']);
  });

  it('sells the one of two you chose, the second as well as the first (#1343)', () => {
    const m = new Market(P);
    m.bought = [{ specId: 'bruin', unitId: 'bruin-2', colour: 1 }];
    const here = ['farm300', 'bruin', 'bruin-2', 'hornet'];
    expect(m.sellWhyNot('bruin-2', ctx(here))).toBeNull();
    m.sell('bruin-2', { price: 300 }, ctx(here));
    expect(m.bought).toEqual([]); // the bought one went, and the dealt Bruin stays
    expect(m.sold).toEqual([]);
    m.collected('bruin-2'); // the mover has taken it (#1348), and another bruin-2 is bought
    m.bought = [{ specId: 'bruin', unitId: 'bruin-2', colour: 1 }];
    m.sell('bruin', { price: 300 }, ctx(here));
    expect(m.sold).toEqual(['bruin']);
    expect(m.bought).toHaveLength(1);
    expect(m.sellWhyNot('bruin-2', ctx(['bruin', 'bruin-2', 'farm300']))).toMatch(/Keep 2/); // the regulars count by unit
  });

  it('calls an Ursa you bought "the Ursa", as it is not on loan', () => {
    expect(byId.ursa.label).toBe('loan quad');
    expect(usedSpec(byId.ursa, { specId: 'ursa', unitId: 'ursa-2', colour: 1 }).label).toBe('Ursa');
    expect(usedSpec(byId.bruin, { specId: 'bruin', unitId: 'bruin-2', colour: 1 }).label).toBe(byId.bruin.label);
  });

  it('keeps the loan quad back, but sells an Ursa you bought (#1438)', () => {
    const m = new Market(P);
    const here = ['farm300', 'bruin', 'ursa', 'ursa-2'];
    expect(m.sellWhyNot('ursa', { ...ctx(here), dealt: ['farm300', 'bruin', 'ursa'] })).toMatch(/On loan/);
    m.bought = [{ specId: 'ursa', unitId: 'ursa-2', colour: 1 }];
    expect(m.sellWhyNot('ursa-2', { ...ctx(here), dealt: ['farm300', 'bruin', 'ursa'] })).toBeNull();
    m.bought = [{ specId: 'ursa', unitId: 'ursa', colour: 1 }]; // bought on a farm dealt none: it takes the model's id, and is still yours
    expect(m.sellWhyNot('ursa', { ...ctx(['farm300', 'bruin', 'ursa']), dealt: ['farm300', 'bruin'] })).toBeNull();
  });

  it('takes the sold models out of the fleet', () => {
    const out = withoutSold([byId.farm300, byId.hartley, byId.yak], ['hartley']);
    expect(out.map((x) => x.id)).toEqual(['farm300', 'yak']);
  });
});

describe('the day\'s money', () => {
  it('counts what came in, went out and was sold', () => {
    const m = new Market(P);
    m.earn(60);
    m.earn(60);
    expect(m.today).toEqual({ earned: 120, spent: 0, sold: 0 });
    expect(moneyFacts({ earned: 120, spent: 480, sold: 300 }, 1234)).toBe('£1,234 in the tin (earned £120, spent £480, sold for £300)');
    expect(moneyFacts({ earned: 0, spent: 0, sold: 0 }, 200)).toBe('£200 in the tin');
  });
});

describe('a brand-new one in the small ads (#1694)', () => {
  const ads = (P2) => Object.keys(FOR_SALE).flatMap((id) => Array.from({ length: 400 }, (_, i) => makeAd(createRandom(i * 7 + 1), id, byId[id], 0, P2)));

  it('turns up at about newAdChance, never for the vintage bike', () => {
    const all = ads(P);
    const share = all.filter((a) => a.brandNew).length / all.length;
    expect(share).toBeGreaterThan(P.newAdChance * 0.6);
    expect(share).toBeLessThan(P.newAdChance * 1.4);
    expect(ads({ ...P, newAdChance: 1 }).filter((a) => a.specId === 'plover').every((a) => !a.brandNew)).toBe(true);
  });

  it('has no wear, delivery readings, a price over the going rate and its own words', () => {
    const P1 = { ...P, newAdChance: 1 };
    for (const id of Object.keys(FOR_SALE).filter((k) => !FOR_SALE[k].vintage)) {
      const a = makeAd(createRandom(11), id, byId[id], 0, P1);
      expect(a.brandNew, id).toBe(true);
      expect(a.wear).toBe(0);
      expect(a.bodyWear).toBe(0);
      expect(a.hours).toBeLessThanOrEqual(2);
      expect(a.miles).toBeLessThan(20);
      expect(a.price).toBeGreaterThanOrEqual(Math.round((FOR_SALE[id].price * (1 - P.priceSpread) * (1 + P.newPremium)) / 10) * 10);
      expect(a.text).toMatch(/Brand new, (unregistered, \d+ miles|delivery hours only)\./);
      expect(a.text).not.toMatch(/ono|Good order|Some wear|Well used/);
    }
    expect(makeAd(createRandom(11), 'crag', byId.crag, 0, P1).text).toMatch(/unregistered/);
    expect(makeAd(createRandom(11), 'bruin', byId.bruin, 0, P1).text).toMatch(/delivery hours only/);
  });

  it('a second-hand ad never says brand new', () => {
    for (const a of ads({ ...P, newAdChance: 0 })) {
      expect(a.brandNew).toBeUndefined();
      expect(a.text).not.toMatch(/Brand new/);
    }
  });

  it('is kept with the bought record in the save, and an old record without it reads as second-hand', () => {
    const m = new Market();
    m.purse = 10000;
    const ad = makeAd(createRandom(11), 'bruin', byId.bruin, 0, { ...P, newAdChance: 1 });
    m.ads = [ad];
    const rec = m.buy(ad, 3);
    expect(rec.brandNew).toBe(true);
    const back = new Market();
    back.restore(JSON.parse(JSON.stringify(m.toJSON())));
    expect(back.bought[0].brandNew).toBe(true);
    expect(usedSpec(byId.bruin, back.bought[0]).brandNew).toBe(true);
    const old = new Market();
    old.restore({ purse: 100, bought: [{ specId: 'bruin', colour: 0x1d4fa3, hours: 300, miles: 0, wear: 0.4, bodyWear: 0.4, price: 400 }] });
    expect(usedSpec(byId.bruin, old.bought[0]).brandNew).toBeUndefined();
  });
});

describe('a project in the small ads (#1695)', () => {
  const ads = (P2) => Object.keys(FOR_SALE).flatMap((id) => Array.from({ length: 400 }, (_, i) => makeAd(createRandom(i * 7 + 3), id, byId[id], 0, P2)));

  it('turns up at about projectAdChance', () => {
    const all = ads(P);
    const share = all.filter((a) => a.project).length / all.length;
    expect(share).toBeGreaterThan(P.projectAdChance * 0.7);
    expect(share).toBeLessThan(P.projectAdChance * 1.3);
    expect(all.some((a) => a.project && a.brandNew)).toBe(false);
  });

  it('is worn near the top, read high, priced at projectPrice of the going rate and says so', () => {
    const P1 = { ...P, newAdChance: 0, projectAdChance: 1 };
    for (const id of Object.keys(FOR_SALE)) {
      const a = makeAd(createRandom(13), id, byId[id], 0, P1);
      const [hLo, hHi] = byId[id].hoursRange ?? [0, 0];
      expect(a.project, id).toBe(true);
      expect(a.wear).toBeGreaterThanOrEqual(0.85);
      expect(a.wear).toBeLessThanOrEqual(0.95);
      expect(a.bodyWear).toBe(a.wear);
      expect(a.hours).toBeGreaterThanOrEqual(Math.round(hLo + (hHi - hLo) * 0.8));
      expect(a.price).toBeLessThanOrEqual(Math.max(10, Math.round((FOR_SALE[id].price * (1 + P.priceSpread) * P.projectPrice) / 10) * 10));
      expect(a.text, id).toMatch(a.nonRunner ? /\. Project\. Non-runner, spares or repair, / : /\. Project\. Spares or repair, /);
      expect(a.text).not.toMatch(/Good order|Some wear|Well used|Brand new/);
    }
  });

  it('is kept with the bought record in the save, and an old record without it reads as an ordinary ad', () => {
    const m = new Market();
    m.purse = 10000;
    const ad = makeAd(createRandom(13), 'bruin', byId.bruin, 0, { ...P, newAdChance: 0, projectAdChance: 1 });
    m.ads = [ad];
    expect(m.buy(ad, 3).project).toBe(true);
    const back = new Market();
    back.restore(JSON.parse(JSON.stringify(m.toJSON())));
    expect(back.bought[0].project).toBe(true);
    expect(usedSpec(byId.bruin, back.bought[0]).project).toBe(true);
    const old = new Market();
    old.restore({ purse: 100, bought: [{ specId: 'bruin', colour: 0x1d4fa3, hours: 300, miles: 0, wear: 0.4, bodyWear: 0.4, price: 400 }] });
    expect(usedSpec(byId.bruin, old.bought[0]).project).toBeUndefined();
  });
});

describe('selling a project on (#1695)', () => {
  it('fetches less than it cost until it is mended, so one cannot be flipped, and more once it is (#1702)', () => {
    for (const id of Object.keys(FOR_SALE)) {
      for (let i = 0; i < 100; i++) {
        const ad = makeAd(createRandom(i), id, byId[id], 0, { ...P, newAdChance: 0, projectAdChance: 1 });
        const offer = sellOffer(id, { wear: 0.5, bodyWear: ad.bodyWear, faults: 3, needsWork: true });
        expect(offer.price, `${id} ${i}`).toBeLessThanOrEqual(ad.price);
        expect(offer.notes).toContain('needs work');
        const mended = sellOffer(id, { wear: 0.5, bodyWear: ad.bodyWear, faults: 2 });
        expect(mended.price, `${id} ${i}`).toBeGreaterThan(offer.price);
      }
    }
  });

  it('a non-runner is never offered more than nonRunnerPrice of the going rate, and a runner as before', () => {
    expect(sellOffer('bruin', { wear: 0, bodyWear: 0, faults: 0, nonRunner: true }).price).toBe(Math.round((FOR_SALE.bruin.price * P.nonRunnerPrice) / 10) * 10);
    expect(sellOffer('bruin', { wear: 0, bodyWear: 0, faults: 0 }).price).toBe(Math.round((FOR_SALE.bruin.price * P.sellCeil) / 10) * 10);
  });
});


describe('a project is a runner or a non-runner (#1705)', () => {
  const projects = (P2) => Object.keys(FOR_SALE).flatMap((id) => Array.from({ length: 200 }, (_, i) => makeAd(createRandom(i * 11 + 7), id, byId[id], 0, { ...P2, newAdChance: 0, projectAdChance: 1 })));

  it('is a non-runner at about projectNonRunnerChance, and its card says which', () => {
    const all = projects(P);
    const share = all.filter((a) => a.nonRunner).length / all.length;
    expect(share).toBeGreaterThan(P.projectNonRunnerChance * 0.85);
    expect(share).toBeLessThan(P.projectNonRunnerChance * 1.15);
    for (const a of all) expect(a.text).toMatch(a.nonRunner ? /\. Project\. Non-runner, spares or repair, / : /\. Project\. Spares or repair, /);
    expect(projects({ ...P, projectNonRunnerChance: 0 }).some((a) => a.nonRunner)).toBe(false);
    expect(projects({ ...P, projectNonRunnerChance: 1 }).every((a) => a.nonRunner)).toBe(true);
  });

  it('is kept with the bought record in the save, and an old project record without it runs', () => {
    const m = new Market();
    m.purse = 10000;
    const ad = makeAd(createRandom(3), 'bruin', byId.bruin, 0, { ...P, newAdChance: 0, projectAdChance: 1, projectNonRunnerChance: 1 });
    m.ads = [ad];
    expect(m.buy(ad, 3).nonRunner).toBe(true);
    const back = new Market();
    back.restore(JSON.parse(JSON.stringify(m.toJSON())));
    expect(usedSpec(byId.bruin, back.bought[0]).projectNonRunner).toBe(true);
    const old = new Market();
    old.restore({ purse: 100, bought: [{ specId: 'bruin', colour: 0x1d4fa3, hours: 900, miles: 0, wear: 0.9, bodyWear: 0.9, price: 140, project: true }] });
    expect(usedSpec(byId.bruin, old.bought[0]).projectNonRunner).toBeUndefined();
  });
});
