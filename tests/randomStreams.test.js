import { describe, it, expect } from 'vitest';
import { stream, streamSeed } from '../src/core/random.ts';

const take = (random, n = 8) => Array.from({ length: n }, () => random());

describe('named streams (#1893)', () => {
  it('gives the same numbers for the same seed and name, and others for another of either', () => {
    expect(take(stream(7, 'quirks'))).toEqual(take(stream(7, 'quirks')));
    expect(take(stream(7, 'quirks'))).not.toEqual(take(stream(7, 'plates')));
    expect(take(stream(7, 'quirks'))).not.toEqual(take(stream(8, 'quirks')));
  });
  it('moves no stream when another is made or drawn from', () => {
    const alone = take(stream(7, 'quirks'));
    const quirks = stream(7, 'quirks');
    const other = stream(7, 'something new');
    expect(Array.from({ length: 8 }, () => (other(), quirks()))).toEqual(alone);
  });
  it('deals each day and each vehicle apart', () => {
    expect(take(stream(7, 'outfit', 1))).not.toEqual(take(stream(7, 'outfit', 2)));
    expect(take(stream(7, 'mot', 'bruin'))).not.toEqual(take(stream(7, 'mot', 'bruin-2')));
  });
  it('starts near seeds and near names far apart, with no two the same', () => {
    const starts = new Set();
    const firsts = [];
    for (let seed = 1; seed <= 200; seed++) for (const name of ['a', 'b', 'ab', 'ba', 'a/1', 'a/2']) {
      starts.add(streamSeed(seed, name));
      firsts.push(stream(seed, name)());
    }
    expect(starts.size).toBe(1200);
    expect(firsts.reduce((s, v) => s + v, 0) / firsts.length).toBeCloseTo(0.5, 1);
  });
});
