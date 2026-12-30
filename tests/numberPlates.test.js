import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { readRegistration, dealRegistration, THIS_YEAR } from '../src/world/registrations.ts';
import { LETTERING, PLATE_SIZES, plateCharacter, plateLetters, plateScrews, plateStyle } from '../src/world/numberPlateFace.ts';
import { PLATE_YEARS, KNOWN_REGISTRATIONS, registrationFor } from '../src/farm/registrations.ts';
import { Market, FOR_SALE, DEFAULT_MARKET_PARAMS, dealAds, makeAd, usedSpec } from '../src/farm/classifieds.ts';
import { OWN_PLATES } from '../src/vehicle/ownPlates.ts';
import { adSpec, pictureModel } from '../src/vehicle/vehiclePictures.ts';
import { quadOptions } from '../src/vehicle/quadUnit.ts';
import { numberPlate } from '../src/world/kits/numberPlates.ts';
import { bakeModelSteps } from '../src/vehicle/detail/wear.ts';
import { lookKey } from '../src/vehicle/looksAhead.ts';
import { adKey } from '../src/visitors/adPictures.ts';
import { stream } from '../src/core/random.ts';
import { ALL_SPECS, fakeCanvas } from './helpers/vehicleModels.js';

// Number plates (#2301): a registration of its own for every road vehicle that comes, in the real lettering, and none of the girls' things on it.

const specs = Object.fromEntries(ALL_SPECS.map((s) => [s.id, s]));
const market = (seed = 9, day = 4) => new Market({ ...DEFAULT_MARKET_PARAMS, maxBought: 20 }, null, stream(seed, 'registrations', day));
const NEW = { hours: 0, miles: 0, wear: 0, bodyWear: 0, price: 0, text: '' };
const spawn = (m, specId, extra = {}) => m.take({ id: `ad-${specId}`, specId, colour: 0x777777, ...NEW, ...extra }, 4, []);
const plates = (model) => {
  const found = [];
  model.traverse((o) => { if (o.name === 'registration') found.push(o); });
  return found;
};
const named = (model, test) => {
  const found = [];
  model.traverse((o) => { if (test(o.name)) found.push(o.name); });
  return found;
};
const built = (spec) => quadOptions(spec).build({ dashStyle: spec.dashStyle });

beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
afterAll(() => vi.unstubAllGlobals());

describe('reading and dealing a registration', () => {
  it('knows each age by where its letter is, and refuses one that was never issued', () => {
    expect(readRegistration('JNP 386')).toEqual({ kind: 'dateless', year: null, groups: ['JNP', '386'] });
    expect(readRegistration('KPB 412V')).toEqual({ kind: 'suffix', year: 1979, groups: ['KPB', '412V'] });
    expect(readRegistration('L238 FKR')).toEqual({ kind: 'prefix', year: 1993, groups: ['L238', 'FKR'] });
    expect(readRegistration('DV19 KXW')).toEqual({ kind: 'current', year: 2019, groups: ['DV19', 'KXW'] });
    expect(readRegistration('MK55 WRN').year).toBe(2005); // the half-year's figures are 50 on
    for (const bad of ['F52L KRP', 'A12B CDE', 'KPB 412Z', 'I123 ABC', 'KPB412V', '', 'KPB 412V X']) expect(() => readRegistration(bad), bad).toThrow(RangeError);
  });

  it('deals every model one of its own years, in letters a plate has, and never one that is taken', () => {
    const random = stream(3, 'test');
    for (const [model, { from, to }] of Object.entries(PLATE_YEARS)) {
      const taken = [];
      for (let i = 0; i < 300; i++) {
        const reg = registrationFor(random, model, false, taken);
        expect(taken).not.toContain(reg);
        expect(KNOWN_REGISTRATIONS).not.toContain(reg);
        const { year, kind } = readRegistration(reg);
        if (from < 1963) expect(kind).toBe('dateless');
        else expect(year >= from && year <= to, `${model} ${reg}`).toBe(true);
        expect(() => plateLetters(reg, 'long')).not.toThrow(); // every character it can be dealt is drawn
        taken.push(reg);
      }
    }
  });

  it('deals again when the one it drew is taken', () => {
    const draws = () => stream(3, 'again');
    const first = dealRegistration(draws(), { from: 1979, to: 1979 }, []);
    expect(dealRegistration(draws(), { from: 1979, to: 1979 }, [first])).not.toBe(first);
  });

  it('has every registration on the farm and its roads be a real one, and the farm\'s own all different', () => {
    for (const reg of KNOWN_REGISTRATIONS) expect(() => readRegistration(reg), reg).not.toThrow();
    expect(new Set(Object.values(OWN_PLATES)).size).toBe(Object.values(OWN_PLATES).length);
  });

  it('gives a plate to the vehicles sold on their miles and to nothing else', () => {
    expect(Object.keys(PLATE_YEARS).sort()).toEqual(Object.keys(FOR_SALE).filter((id) => FOR_SALE[id].miles || !(specs[id]?.hoursRange?.[1] > 0)).sort());
    expect(registrationFor(stream(1, 'test'), 'bruin', false, [])).toBeUndefined();
  });
});

describe('the lettering', () => {
  it('is Charles Wright\'s size: 79 mm tall, 57 wide until 2001 and 50 since, the 1 only its stroke', () => {
    const extent = (o, axis) => [Math.min(...o.flat().map((p) => p[axis])), Math.max(...o.flat().map((p) => p[axis]))];
    for (const [name, size] of Object.entries(LETTERING)) {
      for (const c of '0123456789ABCDEFGHJKLMNOPRSTUVWXY') {
        const { wide, outlines } = plateCharacter(c, size);
        const [x, y] = [extent(outlines, 0), extent(outlines, 1)];
        expect(wide, c).toBe(c === '1' ? size.stroke : size.wide);
        expect([x[0], x[1], y[0], y[1]].map((n) => Math.round(n * 10) / 10), `${name} ${c}`).toEqual([0, wide, 0, size.tall]);
      }
    }
    expect([LETTERING.old.tall, LETTERING.old.wide, LETTERING.current.wide, LETTERING.old.stroke]).toEqual([79, 57, 50, 14]);
    for (const c of 'IQZ') expect(() => plateCharacter(c, LETTERING.old), c).toThrow(RangeError);
  });

  it('puts 11 mm between characters and 33 between the groups, after the letters on an old plate and after the first letter\'s number on a later one', () => {
    const gaps = (reg) => {
      const l = plateLetters(reg, 'long');
      return l.slice(1).map((c, i) => c.from - l[i].to);
    };
    const near = (got, want) => got.forEach((g, i) => expect(g).toBeCloseTo(want[i], 6));
    near(gaps('KPB 412V'), [11, 11, 33, 11, 11, 11]);
    near(gaps('L238 FKR'), [11, 11, 11, 33, 11, 11]);
  });

  it('fits every registration on its plate with the margin round it, on the middle', () => {
    for (const [reg, shape] of [['MWH 888W', 'long'], ['M888 WHM', 'long'], ['WM26 HHH', 'long'], ['M888 WHM', 'square'], ['WMH 888', 'bike']]) {
      const l = plateLetters(reg, shape);
      const [from, to] = [Math.min(...l.map((c) => c.from)), Math.max(...l.map((c) => c.to))];
      for (const c of l) expect(Math.min(...c.outlines.flat().map((p) => p[0])), `${reg} ${c.character}`).toBeCloseTo(c.from, 6); // drawn where it is placed
      const y = l.flatMap((c) => c.outlines.flat().map((p) => p[1]));
      expect(from + to, reg).toBeCloseTo(0, 6);
      expect(Math.max(...y) + Math.min(...y), reg).toBeCloseTo(0, 6);
      expect(PLATE_SIZES[shape].wide / 2 - to, reg).toBeGreaterThanOrEqual(11);
      expect(PLATE_SIZES[shape].high / 2 - Math.max(...y), reg).toBeGreaterThanOrEqual(11);
    }
  });

  it('drills its two screws over gaps, clear of the characters and the line round the edge', () => {
    for (const [reg, shape] of [['KPB 412V', 'long'], ['L111 FKR', 'long'], ['DV19 KXW', 'long'], ['H471 DKP', 'square'], ['JNP 386', 'bike']]) {
      const [a, b] = plateScrews(reg, shape);
      expect(b.x - a.x, reg).toBeGreaterThan(40);
      for (const { x, y, wide } of [a, b]) {
        expect(plateLetters(reg, shape).slice(0, shape === 'long' ? 9 : reg.indexOf(' ')).some((c) => x > c.from && x < c.to), reg).toBe(false);
        expect(y + wide / 2, reg).toBeLessThan(PLATE_SIZES[shape].high / 2 - 4.6);
      }
    }
  });

  it('is silver on black before 1973, then white in front and yellow behind, with the black line round it only on a prefix one', () => {
    for (const reg of ['JNP 386', 'FRM 88L']) expect(plateStyle(reg, 'front')).toEqual(plateStyle(reg, 'rear'));
    expect(plateStyle('FRM 88L', 'rear').ground).toBe('#121314');
    const [white, yellow] = [plateStyle('KPB 412V', 'front'), plateStyle('KPB 412V', 'rear')];
    expect(white.ground).not.toBe(yellow.ground);
    expect(white.edge).toBeNull();
    expect(plateStyle('L238 FKR', 'front').edge.colour).toBe(white.ink);
    expect(plateStyle('DV19 KXW', 'rear')).toMatchObject({ ground: yellow.ground, edge: null });
  });
});

describe('the vehicles that come', () => {
  it('spawns two of each road vehicle with a registration each, right for the age, that come back from a save', () => {
    const m = market();
    const got = Object.keys(PLATE_YEARS).flatMap((model) => [spawn(m, model), spawn(m, model)]);
    const regs = got.map((r) => r.reg);
    expect(new Set(regs).size).toBe(regs.length);
    for (const { specId, reg } of got) {
      expect(KNOWN_REGISTRATIONS).not.toContain(reg);
      const { year } = readRegistration(reg);
      if (year !== null) expect(year >= PLATE_YEARS[specId].from && year <= PLATE_YEARS[specId].to, `${specId} ${reg}`).toBe(true);
      const shown = plates(built(usedSpec(specs[specId], got.find((r) => r.reg === reg))));
      expect(shown.length, specId).toBe(specId === 'plover' ? 3 : 2); // the old bike's front one is a pair, along each side of its mudguard as they were (#2340)
      for (const p of shown) expect(p.userData.reg, specId).toBe(reg);
    }
    const back = market(1);
    back.restore(JSON.parse(JSON.stringify(m.toJSON())));
    expect(back.bought.map((b) => b.reg)).toEqual(regs);
  });

  it('puts a brand-new one on this year\'s plates, and nothing on one that never goes on the road', () => {
    const m = market();
    expect(readRegistration(spawn(m, 'finch', { brandNew: true }).reg)).toMatchObject({ kind: 'current', year: THIS_YEAR });
    expect(spawn(m, 'bruin').reg).toBeUndefined();
  });

  it('pins up ads with the registration the vehicle then comes with, and no two alike', () => {
    const m = market();
    const P = { ...DEFAULT_MARKET_PARAMS };
    m.post(Object.keys(PLATE_YEARS).map((id, i) => makeAd(stream(2, 'ad', i), id, specs[id], i, P)));
    const regs = m.ads.map((a) => a.reg);
    expect(new Set(regs).size).toBe(Object.keys(PLATE_YEARS).length);
    m.purse = 1e6;
    const ad = m.ads.find((a) => a.specId === 'finch');
    for (const p of plates(pictureModel(adSpec(specs.finch, ad.reg)).model)) expect(p.userData.reg).toBe(ad.reg);
    expect(m.buy(ad, 4, [], 1).reg).toBe(ad.reg);
    expect(dealAds(stream(2, 'ads'), { specs, owned: [], P }).every((a) => a.reg === undefined)).toBe(true); // dealt by the market, so the ads' own chance is as it was
  });

  it('deals one to a vehicle bought before they had them, each its own', () => {
    const m = market();
    const old = market();
    const record = spawn(m, 'finch');
    delete record.reg;
    old.restore(JSON.parse(JSON.stringify({ ...m.toJSON(), bought: [record, { ...record, unitId: 'finch-9' }] })));
    const [a, b] = old.bought.map((x) => x.reg);
    expect(readRegistration(a).kind).toMatch(/suffix/);
    expect(b).not.toBe(a);
  });

  it('has ends to its back that face out, so it is solid from the side', () => {
    const back = numberPlate('KPB 412V', { end: 'rear' }).children[1];
    const { position, normal } = back.geometry.attributes;
    const ends = [];
    for (let i = 0; i < position.count; i += 3) {
      const xs = [0, 1, 2].map((j) => position.getX(i + j));
      if (xs.every((x) => Math.abs(Math.abs(x) - 0.26) < 1e-6)) ends.push(Math.sign(xs[0]) * normal.getX(i));
    }
    expect(ends).toHaveLength(4);
    for (const n of ends) expect(n).toBeCloseTo(1, 5);
  });

  it('gives one going by on the road the face alone, with the same registration', () => {
    const triangles = (o) => {
      let n = 0;
      o.traverse((m) => { if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; });
      return n;
    };
    const [full, plain] = [numberPlate('H471 DKP', { end: 'rear' }), numberPlate('H471 DKP', { end: 'rear', plain: true })];
    expect(plain.userData.reg).toBe(full.userData.reg);
    expect(triangles(plain)).toBe(2);
    expect(triangles(full)).toBeLessThanOrEqual(120);
  });

  it('deals a new one in place of a saved one no plate can show, and keeps the vehicle', () => {
    const m = market();
    const record = spawn(m, 'finch');
    for (const reg of ['A12B CDE', 7, null]) {
      const back = market();
      back.restore(JSON.parse(JSON.stringify({ ...m.toJSON(), bought: [{ ...record, reg }] })));
      expect(back.bought).toHaveLength(1);
      expect(() => readRegistration(back.bought[0].reg)).not.toThrow();
    }
  });

  it('gives two alike but for their registrations a look and a photo each', () => {
    const ad = { id: 'ad-1', specId: 'finch', colour: 1, hours: 1, miles: 1, wear: 0.1, bodyWear: 0.1 };
    const [a, b] = ['KPB 413V', 'KPB 414V'].map((reg) => ({ ...ad, reg }));
    expect(lookKey(a)).not.toBe(lookKey(b));
    expect(adKey(a)).not.toBe(adKey(b));
  });

  it('leaves a plate\'s back and screws out from across the farm, and keeps its face', () => {
    const steel = [0x1b1c1d, 0xa9aba9];
    for (const id of ['tor', 'crag', 'finch', 'griffin', 'vauclair', 'plover']) {
      const parts = [];
      const car = built(specs[id]);
      car.traverse((o) => o.isMesh && !Array.isArray(o.material) && steel.includes(o.material.color?.getHex()) && o.material.name?.includes('paintedSteel') && parts.push(o));
      expect(parts.length, id).toBeGreaterThanOrEqual(2);
      for (const p of parts) expect(p.userData.farOff, id).toBe(true);
      for (const p of plates(car)) expect(p.children[0].userData.farOff, id).toBeUndefined();
    }
  });

  it('keeps dried mud from burying a plate, as it does a crevice', () => {
    for (const id of ['tor', 'crag', 'finch', 'griffin', 'vauclair', 'plover']) {
      const car = built(specs[id]);
      const steps = bakeModelSteps(car);
      while (!steps.next().done);
      for (const p of plates(car)) {
        const nook = p.children[0].geometry.attributes.wearNook;
        expect(Math.max(...Array.from({ length: nook.count }, (_, i) => nook.getX(i))), id).toBeLessThanOrEqual(0.125);
      }
    }
  });

  it('leaves Amy\'s L plates and Jess\'s additions off every Finch and Griffin that isn\'t theirs', () => {
    const m = market();
    const hers = { finch: named(built(specs.finch), (n) => n === 'finchLPlate'), griffin: new Set(named(built(specs.griffin), Boolean)) };
    expect(hers.finch).toHaveLength(2);
    expect(named(built(specs.finch), (n) => n === 'amysAtlas')).toHaveLength(1);
    for (const n of ['jessSticker', 'jessStrip', 'jessSpoiler', 'primerWing', 'roadWheel_steel']) expect([...hers.griffin], n).toContain(n);
    for (const model of ['finch', 'griffin']) {
      const bought = built(usedSpec(specs[model], spawn(m, model)));
      const advertised = pictureModel(adSpec(specs[model], 'KPB 413V')).model;
      for (const car of [bought, advertised]) expect(named(car, (n) => n === 'finchLPlate' || n === 'amysAtlas' || n === 'primerWing' || n === 'roadWheel_steel' || n.startsWith('jess')), model).toEqual([]);
    }
  });

  it('gives a Griffin that isn\'t Jess\'s a plain exhaust and all four trims, not her chrome can and her missing one', () => {
    const across = (car) => new THREE.Box3().setFromObject(car.getObjectByName('silencer')).getSize(new THREE.Vector3()).x;
    const [hers, bought] = [built(specs.griffin), built(usedSpec(specs.griffin, spawn(market(), 'griffin')))];
    expect(across(hers)).toBeCloseTo(0.11, 2);
    expect(across(bought)).toBeLessThan(0.07);
    expect(bought.getObjectByName('silencer').material.color.getHex()).not.toBe(hers.getObjectByName('silencer').material.color.getHex());
    expect(named(hers, (n) => n === 'roadWheel_trim')).toHaveLength(3);
    expect(named(bought, (n) => n === 'roadWheel_trim')).toHaveLength(4);
  });

  it('keeps the farm\'s own, the girls\' and yours as they were', () => {
    const own = { tor: 'FRM 88L', crag: 'H471 DKP', finch: 'KPB 412V', griffin: 'L238 FKR', vauclair: 'E412 KTV' };
    for (const [id, reg] of Object.entries(own)) expect(plates(built(specs[id])).map((p) => p.userData.reg), id).toEqual([reg, reg]);
  });
});
