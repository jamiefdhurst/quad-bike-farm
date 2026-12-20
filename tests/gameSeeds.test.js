import { describe, it, expect } from 'vitest';
import { seedLine, seedLink, seedMark, linkedFarm } from '../src/core/gameSeeds.ts';
import { openFarm } from '../src/farm/farmSave.ts';
import { startSeed } from '../src/core/random.ts';
import { FeatureGuard } from '../src/core/featureGuard.ts';

const game = { seed: 123, farmSeed: 456, farm: { day: 12 } };

describe('which game this is (#1893)', () => {
  it('says the seeds and the day, and nothing before they are dealt', () => {
    expect(seedLine(game)).toBe("day's seed 123, farm's seed 456, day 12");
    expect(seedMark(game)).toBe('123/456/12');
    for (const g of [{}, { seed: 1 }, { seed: 1, farmSeed: 2 }]) expect([seedLine(g), seedMark(g)]).toEqual(['', '']);
  });

  it('makes a link that opens the same farm on the same day, leaving the save alone', () => {
    const link = new URL(seedLink('http://localhost:5173/?weather=rain&report&seed=9', game));
    expect(link.searchParams.get('weather')).toBe('rain');
    expect(link.searchParams.has('report')).toBe(false);
    const storage = { getItem: () => { throw new Error('the save was read'); } };
    expect(openFarm({ search: link.search, storage })).toEqual({ seeded: true, continuing: false, save: null, day: 12, farmSeed: 456 });
    const was = globalThis.location;
    globalThis.location = link;
    try {
      expect(startSeed()).toBe(123);
    } finally {
      globalThis.location = was;
    }
  });

  it('takes a plain ?seed= as a first day on its own farm, and nonsense as not said', () => {
    expect(linkedFarm('?seed=4')).toEqual({ farmSeed: null, day: 1 });
    expect(linkedFarm('?seed=4&farm=x&day=0')).toEqual({ farmSeed: null, day: 1 });
    expect(linkedFarm('?seed=4&farm=&day=2.5')).toEqual({ farmSeed: null, day: 1 });
    expect(linkedFarm('?seed=4&farm=0&day=3')).toEqual({ farmSeed: 0, day: 3 });
  });

  it('is in the first line the frame guard logs for an error', () => {
    const lines = [];
    const guard = new FeatureGuard((l) => lines.push(l), undefined, undefined, () => seedLine(game));
    const bad = () => { throw new Error('no'); };
    guard.run('updateCat', bad);
    guard.run('updateCat', bad);
    expect(lines).toHaveLength(1);
    expect(lines[0].split('\n')[0]).toBe("updateCat threw (logged once, counted after; day's seed 123, farm's seed 456, day 12): Error: no");
  });
});
