// Lays the bucket list out in a notebook: pages of at most `rows` lines (a group's heading takes one), groups run on to the next page
// with "(cont.)" on the heading, and the pages come two to a spread. Pure.

import type { Entry } from './achievements.ts';

export const NOTEBOOK_ROWS = 9;

/** A line of a page: a group's heading or one of its entries. */
export type Line = { heading: string } | { entry: Entry };
export interface Page { lines: Line[] }

/** Entries (as Achievements.entries gives them, unavailable ones left out) into pages: [{ lines: [{ heading } | { entry }] }]. */
export function paginate(entries: Entry[], rows: number = NOTEBOOK_ROWS): Page[] {
  const pages: Page[] = [];
  let page: Page | null = null;
  let group: string | null = null;
  const fresh = (): Page => {
    const made: Page = { lines: [] };
    pages.push(made);
    return made;
  };
  const size: Record<string, number> = {};
  for (const e of entries) if (e.available) size[e.group] = (size[e.group] ?? 0) + 1;
  for (const e of entries) {
    if (!e.available) continue;
    // A group that would fit on a page whole starts a new one rather than splitting; a longer one needs room for its heading and an item.
    const starts = e.group !== group;
    const needs = starts && size[e.group] + 1 <= rows ? size[e.group] + 1 : 2;
    if (!page || (starts && page.lines.length + needs > rows) || page.lines.length >= rows) page = fresh();
    if (e.group !== group || page.lines.length === 0) {
      const continued = e.group === group;
      group = e.group;
      page.lines.push({ heading: continued ? `${group} (cont.)` : group });
    }
    page.lines.push({ entry: e });
  }
  return pages;
}

/** Pages into spreads of two: [[left, right], ...]. */
export function spreads<P extends Page>(pages: P[]): [P, P | null][] {
  const out: [P, P | null][] = [];
  for (let i = 0; i < pages.length; i += 2) out.push([pages[i], pages[i + 1] ?? null]);
  return out;
}
