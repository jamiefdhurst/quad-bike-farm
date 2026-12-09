import { describe, it, expect } from 'vitest';
import { Sleeves, DEFAULT_SLEEVE_PARAMS, isHot, isWorking, rollsUp } from '../src/npc/sleeves.js';

// Sleeves pushed or rolled up when she's working or hot (#186).

const P = { ...DEFAULT_SLEEVE_PARAMS, upAfter: 5, downAfter: 20 };
const girl = (over = {}) => ({ id: 'amy', working: false, hot: false, ...over });

function run(s, secs, girls) {
  const out = [];
  for (let t = 0; t < secs; t++) out.push(...s.update(1, { girls }));
  return out;
}

describe('sleeves up', () => {
  it('go up once she has been working a little while', () => {
    const s = new Sleeves({ ...P });
    expect(run(s, 4, [girl({ working: true })])).toEqual([]);
    expect(run(s, 2, [girl({ working: true })])).toEqual([{ girl: 'amy', up: true }]);
    expect(s.up('amy')).toBe(true);
  });

  it('go up once she is hot, and come down after a good while neither', () => {
    const s = new Sleeves({ ...P });
    expect(run(s, 6, [girl({ hot: true })])).toEqual([{ girl: 'amy', up: true }]);
    expect(run(s, 19, [girl()])).toEqual([]);
    expect(run(s, 2, [girl()])).toEqual([{ girl: 'amy', up: false }]);
  });

  it('a moment of work or warmth resets the wait to come down', () => {
    const s = new Sleeves({ ...P });
    run(s, 6, [girl({ working: true })]);
    run(s, 15, [girl()]);
    run(s, 1, [girl({ working: true })]);
    expect(run(s, 15, [girl()])).toEqual([]);
  });

  it('set by hand, stays that way for the hold and then follows her again', () => {
    const s = new Sleeves({ ...P });
    s.set('amy', true, 60);
    expect(run(s, 70, [girl()])).toEqual([]);
    expect(run(s, 15, [girl()])).toEqual([{ girl: 'amy', up: false }]);
    s.set('amy', false, 30);
    expect(run(s, 30, [girl({ working: true })])).toEqual([]);
    expect(run(s, 10, [girl({ working: true })])).toEqual([{ girl: 'amy', up: true }]);
  });

  it('never for a girl doing neither', () => {
    expect(run(new Sleeves({ ...P }), 300, [girl()])).toEqual([]);
  });

  it('is hot in a jumper once the cold has gone, or on a warm day in anything', () => {
    expect(isHot({ jumper: true, cold: false, temperature: 8 }, P)).toBe(true);
    expect(isHot({ jumper: true, cold: true, temperature: 8 }, P)).toBe(false);
    expect(isHot({ jumper: false, cold: false, temperature: 12 }, P)).toBe(false);
    expect(isHot({ jumper: false, cold: false, temperature: P.hotFrom }, P)).toBe(true);
  });

  it('is working at the bench, the compressor or washer, the hay, or carrying something', () => {
    expect(isWorking(['benchWork'])).toBe(true);
    expect(isWorking(['shedWork'])).toBe(true);
    expect(isWorking(['hay'])).toBe(true);
    expect(isWorking([], { carrying: { what: 'can' } })).toBe(true);
    expect(isWorking(['flask', 'eyes'], { warmingAt: true })).toBe(false);
  });

  it('only where there is a long sleeve to push up: a jumper, or a shirt and tie done up', () => {
    expect(rollsUp({ jumper: '#777', style: { kind: 'polo' } })).toBe(true);
    expect(rollsUp({ style: { kind: 'shirtTie', tieLoose: false } })).toBe(true);
    expect(rollsUp({ style: { kind: 'shirtTie', tieLoose: true } })).toBe(false); // already rolled
    expect(rollsUp({ style: { kind: 'polo' } })).toBe(false);
    expect(rollsUp({ style: { kind: 'cardigan' } })).toBe(true); // a cardigan's pushed up as a jumper's is (#868)
    expect(rollsUp({ coat: '#444', style: { kind: 'cardigan' } })).toBe(false);
    expect(rollsUp({ style: { kind: 'plaid' } })).toBe(false); // already rolled
    expect(rollsUp({ jumper: '#777', coat: '#333', style: { kind: 'polo' } })).toBe(false); // under a wax jacket's storm cuffs
    expect(rollsUp({ jumper: '#777', overalls: '#223', style: { kind: 'polo' } })).toBe(false); // the suit's are rolled already
  });
});
