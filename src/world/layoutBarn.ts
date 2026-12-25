// The barn's own things in the barn's own frame (#682). Pure: no Three.js.
//
// The barn can stand turned (`anchors.barn.yaw`), and `resolveLayout` turns everything of it with it. Code that works along the barn's axes (its
// walls, the bench, the bays, what hangs on the back wall) does so in the frame the barn has at yaw 0 about its anchor, and turns the
// results into the world's with `barnFrame` (barn.js). `layout.barnLocal` holds these keys resolved that way, so that code reads them as it always has.

import { prop } from '../core/saveData.ts';
import { resolveLayout, type Anchor, type Resolved } from './layoutAnchors.ts';

/** The keys of the layout written inside `at('barn', ...)`, which `layout.barnLocal` holds in the barn's own frame. */
export const BARN_KEYS: string[] = [
  'barn', 'barnBaleSpots', 'bench', 'benchCharger', 'weatherStation', 'jumperRail', 'helmetHooks', 'moneyTin', 'bay', 'bay2', 'shed',
  'clock', 'desk', 'jack', 'axleStands', 'rusty', 'plover', 'toolbox', 'benchOil', 'benchLeads', 'benchPack', 'keyBoard', 'bottleShelf', 'toolBoard',
  'scrapBin', 'jobsBoard', 'recordsBoard', 'calendar', 'trophyShelf', 'photoBoard', 'classifieds', 'roadSheet', 'snackTin', 'sparesRack',
];

/** The layout resolved from `raw` with these `anchors`, and `barnLocal` beside it: the barn's keys with the barn not turned. */
export function resolveWithBarnLocal<T extends object, A extends Record<string, Anchor | undefined> & { barn: Anchor }>(raw: T, anchors: A): Resolved<T & { anchors: A }> & { barnLocal: Record<string, unknown> } {
  const layout = resolveLayout({ ...raw, anchors });
  const b = anchors.barn;
  const own = resolveLayout({ ...raw, anchors: { ...anchors, barn: { x: b.x, z: b.z, yaw: 0 } } });
  const barnLocal: Record<string, unknown> = Object.fromEntries(BARN_KEYS.map((k) => [k, prop(own, k)]));
  return { ...layout, barnLocal };
}
