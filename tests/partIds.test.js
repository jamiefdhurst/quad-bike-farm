// A spares part renamed off a real make (#1166): a save written before it, at either version, keeps its count of that part under the new id.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SAVE_KEY, readSave, migrateSave, OLD_PART_IDS } from '../src/farm/farmSave.js';
import { Spares, ALL_PART_IDS } from '../src/workshop/spares.js';

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/saves/v2.json', import.meta.url), 'utf8'));
const storageOf = (save) => ({ getItem: (k) => (k === SAVE_KEY ? JSON.stringify(save) : null), setItem() {}, removeItem() {} });

/** The version 2 fixture as a save from before the rename: three Moorland tyres on the rack, two ordered and one in the parcel. */
function beforeRename() {
  const save = fixture();
  save.spares = { ...save.spares, counts: { ...save.spares.counts, tyreLandrover: 3 }, ordered: { ...save.spares.ordered, tyreLandrover: 2 }, waiting: { tyreLandrover: 1 } };
  return save;
}

describe('a save from before the Moorland tyre was renamed', () => {
  it('loads with its Moorland tyres on the rack, on order and in the parcel', () => {
    const save = readSave(storageOf(beforeRename()));
    const spares = new Spares();
    spares.restore(save.spares);
    expect(spares.count('tyreMoorland')).toBe(3);
    expect(spares.ordered.tyreMoorland).toBe(2);
    expect(spares.waiting.tyreMoorland).toBe(1);
    expect(spares.count('plug')).toBe(fixture().spares.counts.plug); // the rest is as it was
    expect(spares.ordered.belt).toBe(1);
  });

  it('keeps no part under an old id, and every new id is a part the shelf counts', () => {
    const { spares } = migrateSave(beforeRename());
    for (const k of ['counts', 'ordered', 'waiting']) for (const old of Object.keys(OLD_PART_IDS)) expect(spares[k], k).not.toHaveProperty(old);
    for (const now of Object.values(OLD_PART_IDS)) expect(ALL_PART_IDS).toContain(now);
  });

  it('is carried across from a version 1 save too', () => {
    const save = migrateSave({ version: 1, day: 2, farmSeed: 1, spares: { counts: { tyreLandrover: 4 } } });
    expect(save.version).toBe(2);
    expect(save.spares.counts).toEqual({ tyreMoorland: 4 });
  });

  it('leaves a save with no old part id as it is', () => {
    const save = fixture();
    expect(migrateSave(save)).toBe(save);
  });
});
