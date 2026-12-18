// Where each registered tuning group goes on the debug panel's Tune tab. Each group names its category where it is registered
// (`registerTuning(TUNE.world, 'Dust', ...)`, core/tuning.ts), so only the categories' order is written here (#1886); a group with a
// category not in the order lands in "Other" at the bottom, and tests/tuneCategories.test.js fails a group registered without one.
// Vehicles' own groups ("Red quad/Engine", TUNE.vehicle) are not here: they live under the Vehicles tab.

import { TUNE, getTuningGroups, type TuningEntry } from '../core/tuning.ts';

export const OTHER_CATEGORY = 'Other';

/** The categories in the order they show, with "Other" last. */
export const CATEGORY_ORDER: string[] = [
  TUNE.driving, TUNE.engines, TUNE.items, TUNE.world, TUNE.girlsThemselves, TUNE.girlsMoving, TUNE.girlsAndYou, TUNE.girlsDo, OTHER_CATEGORY,
];

/** The category a group shows under: the one it was registered with, or "Other" for one the tab doesn't order. */
export function categoryOf(group: Pick<TuningEntry, 'category'>): string {
  return CATEGORY_ORDER.includes(group.category) ? group.category : OTHER_CATEGORY;
}

/** The Tune tab's categories, each with the names of the groups in it, in the tab's order: built from what is registered. */
export function tuneCategories(groups: Pick<TuningEntry, 'category' | 'name'>[] = getTuningGroups()): Record<string, string[]> {
  const out: Record<string, string[]> = Object.fromEntries(CATEGORY_ORDER.map((c): [string, string[]] => [c, []]));
  for (const g of groups) if (g.category !== TUNE.vehicle) out[categoryOf(g)].push(g.name);
  return out;
}

/** Orders groups by category, then by name, so the tab reads the same whatever order the game registered them in. */
export function sortTuneGroups<G extends Pick<TuningEntry, 'category' | 'name'>>(groups: G[]): G[] {
  const rank = (g: G): number => CATEGORY_ORDER.indexOf(categoryOf(g));
  return [...groups].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
