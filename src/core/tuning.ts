// Central registry of tunable parameter groups. Each module owns its params
// object and a ranges table; the debug panel builds itself from this list, so
// adding a tunable is just adding a key to a params file.

/**
 * The Tune tab's categories. A group says which it goes in where it is registered, so the list of groups is kept by the modules that own
 * them and not in one file every pull request edits (#1886). Their order on the tab is CATEGORY_ORDER in debug/tuneCategories.js. A
 * vehicle's own groups ("Red quad/Engine") are `vehicle`: they live under the Vehicles tab, not the Tune tab.
 */
export const TUNE = Object.freeze({
  driving: 'Driving and towing',
  engines: 'Engines, fuel and faults',
  items: 'Items and workshop',
  world: 'World, weather and sound',
  girlsThemselves: 'Girls: themselves',
  girlsMoving: 'Girls: moving about',
  girlsAndYou: 'Girls: how they feel about you',
  girlsDo: 'Girls: things they do',
  vehicle: 'A vehicle\'s own',
});

/** A range for a numeric key, `[min, max, step]`, or the choices for one, `['a', 'b']`. */
export type TuningRange = readonly number[] | readonly string[];

/** A group's live values: any of a module's params, read and written by name. */
export type TuningParams = object;

/** One group in the panel, as registered. */
export interface TuningEntry {
  category: string;
  name: string;
  params: TuningParams;
  ranges: Record<string, TuningRange>;
  onChange: (() => void) | undefined;
}

const groups: TuningEntry[] = [];

/**
 * @param {string} category  Where it goes: one of TUNE.
 * @param {string} name      Folder name in the debug panel.
 * @param {object} params    Live params object; the panel writes into it directly.
 * @param {object} ranges    { key: [min, max, step] } for numeric keys, or { key: ['a', 'b'] } for a choice.
 *                           Keys without a range are left out.
 * @param {object} [options]
 * @param {() => void} [options.onChange]  Called after any value in the group changes.
 */
export function registerTuning(
  category: string, name: string, params: TuningParams, ranges: Record<string, TuningRange>, { onChange }: { onChange?: () => void } = {},
): void {
  groups.push({ category, name, params, ranges, onChange });
}

export function getTuningGroups(): TuningEntry[] {
  return groups;
}

/** Snapshot of every group's current values, for copying out a tuning session. */
export function exportTuning(): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const g of groups) {
    const values: Record<string, unknown> = {};
    for (const key of Object.keys(g.ranges)) values[key] = Reflect.get(g.params, key);
    out[g.name] = values;
  }
  return out;
}
