import { describe, it, expect } from 'vitest';
import { TUNE } from '../src/core/tuning.ts';
import { tuneCategories, categoryOf, sortTuneGroups, OTHER_CATEGORY, CATEGORY_ORDER } from '../src/debug/tuneCategories.js';
import { tuningCalls, categoryInSource } from './helpers/tuneSource.js';

const calls = tuningCalls();

describe('tune tab categories', () => {
  it('gives every group the game registers a category the tab knows (#1886)', () => {
    expect(calls.filter((c) => c.name).length).toBeGreaterThan(50);
    const without = calls.filter((c) => !Object.values(TUNE).includes(c.category)).map((c) => `${c.file} ${c.name ?? '(a name built in the call)'}`);
    expect(without, 'give these a category as registerTuning(TUNE.<category>, ...) (src/core/tuning.ts)').toEqual([]);
  });

  it('fails a group registered without a category, or with one that does not exist', () => {
    const planted = {
      'a.js': [
        "registerTuning('Dust', p, R);", "registerTuning(TUNE.world, 'Mist', p, R);", "tuningGroup(TUNE.weather, 'Rain', p, R)",
        'registerTuning(c.name, p, R);', "registerTuning(cat, 'Hail', p, R);", 'registerTuning(NAME, p, R);', "tuningGroup(\n  TUNE.world,\n  'Fog', p, R)",
        '// registerTuning(nothing, here)', 'export function registerTuning(category, name) {}',
      ].join('\n'),
    };
    const found = tuningCalls(Object.keys(planted), (f) => planted[f]);
    expect(found.map((c) => [c.name, c.category])).toEqual([
      ['Dust', null], ['Mist', TUNE.world], ['Rain', 'TUNE.weather'], [null, null], [null, null], [null, null], ['Fog', TUNE.world],
    ]);
    expect(found.filter((c) => !Object.values(TUNE).includes(c.category)).map((c) => c.name)).toEqual(['Dust', 'Rain', null, null, null]);
  });

  it('registers no name twice', () => {
    const names = calls.map((c) => c.name).filter(Boolean);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it('orders every category but a vehicle\'s own, which the Vehicles tab shows', () => {
    expect(Object.values(TUNE).filter((c) => !CATEGORY_ORDER.includes(c))).toEqual([TUNE.vehicle]);
    expect(CATEGORY_ORDER.at(-1)).toBe(OTHER_CATEGORY);
  });

  it('builds the categories from what is registered, in the tab\'s order', () => {
    const built = tuneCategories([{ name: 'Racing', category: TUNE.girlsDo }, { name: 'Dust', category: TUNE.world }, { name: 'Red quad/Engine', category: TUNE.vehicle }]);
    expect(Object.keys(built)).toEqual(CATEGORY_ORDER);
    expect(built[TUNE.world]).toEqual(['Dust']);
    expect(built[TUNE.girlsDo]).toEqual(['Racing']);
    expect(Object.values(built).flat()).not.toContain('Red quad/Engine');
  });

  it("lists the chooser's scores for getting dry, each with a range round its default (#609)", async () => {
    const { DRY_SCORES, DRY_SCORE_RANGES } = await import('../src/npc/chooser.ts');
    expect(categoryInSource('Getting dry')).toBe(TUNE.girlsDo);
    expect(Object.keys(DRY_SCORES).length).toBeGreaterThan(0);
    for (const [key, v] of Object.entries(DRY_SCORES)) {
      const [min, max, step] = DRY_SCORE_RANGES[key] ?? [];
      expect(step, key).toBeGreaterThan(0);
      expect(v, key).toBeGreaterThanOrEqual(min);
      expect(v, key).toBeLessThanOrEqual(max);
    }
  });

  it('sorts by category then name', () => {
    const g = (name, category) => ({ name, category });
    const sorted = sortTuneGroups([g('Racing', TUNE.girlsDo), g('Tyres', TUNE.driving), g('Zzz'), g('Dust', TUNE.world), g('Handbrake', TUNE.driving)]).map((x) => x.name);
    expect(sorted).toEqual(['Handbrake', 'Tyres', 'Dust', 'Racing', 'Zzz']);
    expect(categoryOf(g('Zzz'))).toBe(OTHER_CATEGORY);
  });
});
