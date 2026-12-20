// Which game this is (#1893): the day's seed, the farm's seed and the day number, as a line for the panel, the console and every report of
// something wrong, and as an address that starts the same game again. Pure; tested in tests/gameSeeds.test.js.

/** The game as its seeds are read: none of it is known until the load has dealt them. */
export interface SeededGame {
  seed?: number;
  farmSeed?: number;
  farm?: { day: number } | null;
}

/** "day's seed 123, farm's seed 456, day 3", or '' before the load has dealt them. */
export function seedLine({ seed, farmSeed, farm }: SeededGame): string {
  return seed === undefined || farmSeed === undefined || !farm ? '' : `day's seed ${seed}, farm's seed ${farmSeed}, day ${farm.day}`;
}

/** The same three in as few bytes as they go, for a play log note: "123/456/3", or '' before they are dealt. */
export function seedMark({ seed, farmSeed, farm }: SeededGame): string {
  return seed === undefined || farmSeed === undefined || !farm ? '' : `${seed}/${farmSeed}/${farm.day}`;
}

/** The address that starts this game again: `href` with the seeds and the day in it, and whatever else it asked for (a weather, an hour) kept. */
export function seedLink(href: string, { seed, farmSeed, farm }: SeededGame): string {
  const url = new URL(href);
  url.searchParams.delete('report');
  url.searchParams.set('seed', String(seed));
  url.searchParams.set('farm', String(farmSeed));
  url.searchParams.set('day', String(farm?.day ?? 1));
  return url.href;
}

/** A whole number from `least` up in the address, or null. */
function wholeFrom(text: string | null, least: number): number | null {
  const n = text === null || text.trim() === '' ? NaN : Number(text);
  return Number.isSafeInteger(n) && n >= least ? n : null;
}

/** The farm and the day a link asks for beside its `?seed=`: the day's own seed and a first day when it doesn't say. */
export function linkedFarm(search: string): { farmSeed: number | null, day: number } {
  const q = new URLSearchParams(search);
  return { farmSeed: wholeFrom(q.get('farm'), 0), day: wholeFrom(q.get('day'), 1) ?? 1 };
}
