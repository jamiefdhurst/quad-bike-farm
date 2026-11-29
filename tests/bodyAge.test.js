import { describe, it, expect } from 'vitest';
import { BodyAge, grow, bodyWearOf, DEFAULT_BODY_AGE_PARAMS as P } from '../src/vehicle/bodyAge.js';
import { sellOffer } from '../src/farm/classifieds.js';
import { judgeQuad } from '../src/farm/showDay.js';

describe('a body wearing with use (#123)', () => {
  it('grows with the hours the engine runs', () => {
    const b = new BodyAge(0.3);
    b.update({ hours: 100, covered: true });
    expect(b.wear).toBe(0.3); // the first look only notes the meter
    b.update({ hours: 102, covered: true });
    expect(b.wear).toBeCloseTo(0.3 + 2 * P.perHour);
    b.update({ hours: 102, covered: true });
    expect(b.wear).toBeCloseTo(0.3 + 2 * P.perHour); // standing under a roof, nothing more
  });

  it('wears faster out in the rain than under cover, and fades out in the sun', () => {
    const night = { hours: 0, gameHours: 10, rain: 1, sun: 0 };
    const out = new BodyAge(0.2);
    const under = new BodyAge(0.2);
    out.update({ ...night, covered: false });
    under.update({ ...night, covered: true });
    expect(out.wear).toBeCloseTo(0.2 + 10 * P.rainHour);
    expect(under.wear).toBe(0.2);
    expect(out.outside).toBe(true);
    expect(under.outside).toBe(false);
    const sunny = new BodyAge(0.2);
    sunny.update({ hours: 0, gameHours: 10, rain: 0, sun: 1 });
    expect(sunny.wear).toBeCloseTo(0.2 + 10 * P.sunHour);
    expect(sunny.wear).toBeLessThan(out.wear); // rain brings the rust on faster than the sun fades
  });

  it('is capped at 1, never below what was dealt, and a fortnight of use shows', () => {
    expect(grow(0.95, 0.5, { ridden: 1000 })).toBe(1);
    expect(grow(0.1, 0.5, {})).toBe(0.5);
    // About an hour and a half ridden a day, out in the open half the daylight, a wet third of it, and every night outside.
    const fortnight = grow(0, 0, { ridden: 14 * 1.5, rain: 14 * 5 * 0.35, sun: 14 * 5 * 0.5, nights: 14 });
    expect(fortnight).toBeGreaterThan(0.15);
    expect(fortnight).toBeLessThan(0.3);
  });

  it('is set from the panel or the console, and keeps and restores what it has come to', () => {
    const b = new BodyAge(0.4);
    b.set(0.1);
    expect(b.wear).toBe(0.1);
    b.update({ hours: 0, covered: true });
    expect(b.wear).toBe(0.1); // set below what was dealt, it stays there and grows on from it
    b.set(2);
    expect(b.wear).toBe(1);
    const c = new BodyAge(0.4);
    c.restore({ wear: 0.2, outside: false });
    expect(c.wear).toBe(0.4); // a save is never taken below what was dealt
    c.restore({ wear: 0.7, outside: false });
    expect(c.capture()).toEqual({ wear: 0.7, outside: false });
    c.restore(null);
    expect(c.wear).toBe(0.7);
  });

  it('is what a buyer and the show judge go by, not the spec', () => {
    const unit = { spec: { id: 'farm300', bodyWear: 0.2 }, bodyAge: new BodyAge(0.2) };
    expect(bodyWearOf(unit)).toBe(0.2);
    expect(bodyWearOf({ spec: { bodyWear: 0.3 } })).toBe(0.3);
    const fresh = sellOffer('farm300', { wear: 0, bodyWear: bodyWearOf(unit), faults: 0 }).price;
    const fresh2 = judgeQuad({ bodyWear: bodyWearOf(unit) }).tidy;
    unit.bodyAge.set(0.9);
    expect(sellOffer('farm300', { wear: 0, bodyWear: bodyWearOf(unit), faults: 0 }).price).toBeLessThan(fresh);
    expect(judgeQuad({ bodyWear: bodyWearOf(unit) }).tidy).toBeLessThan(fresh2);
  });
});
