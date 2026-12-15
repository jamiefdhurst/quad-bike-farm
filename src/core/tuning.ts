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

const groups = [];

/**
 * @param {string} category  Where it goes: one of TUNE.
 * @param {string} name      Folder name in the debug panel.
 * @param {object} params    Live params object; the panel writes into it directly.
 * @param {object} ranges    { key: [min, max, step] } for numeric keys, or { key: ['a', 'b'] } for a choice.
 *                           Keys without a range are left out.
 * @param {object} [options]
 * @param {() => void} [options.onChange]  Called after any value in the group changes.
 */
export function registerTuning(category, name, params, ranges, { onChange } = {}) {
  groups.push({ category, name, params, ranges, onChange });
}

export function getTuningGroups() {
  return groups;
}

/** Snapshot of every group's current values, for copying out a tuning session. */
export function exportTuning() {
  const out = {};
  for (const g of groups) {
    out[g.name] = {};
    for (const key of Object.keys(g.ranges)) out[g.name][key] = g.params[key];
  }
  return out;
}
