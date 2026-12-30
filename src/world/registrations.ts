// British registrations (#2301), pure: what year a number plate says a vehicle is, and one dealt to a vehicle of a given age. A mark is three letters and a
// number, with a letter for its year after it from 1963 ("KPB 412V") or before it from August 1983 ("L238 FKR"), or since September 2001 two letters, two
// figures for the half-year and three letters ("DV19 KXW"). The year letters are the registration authority's own, by the August each began in.

import type { Random } from '../core/saveData.ts';

/** The years a model was first registered in, by the August each one's letter began in. */
export interface Years { from: number; to: number }

const SUFFIX: Record<string, number> = {
  A: 1963, B: 1964, C: 1965, D: 1966, E: 1967, F: 1967, G: 1968, H: 1969, J: 1970, K: 1971, L: 1972, M: 1973, N: 1974, P: 1975, R: 1976, S: 1977, T: 1978, V: 1979, W: 1980,
  X: 1981, Y: 1982,
};
const PREFIX: Record<string, number> = {
  A: 1983, B: 1984, C: 1985, D: 1986, E: 1987, F: 1988, G: 1989, H: 1990, J: 1991, K: 1992, L: 1993, M: 1994, N: 1995, P: 1996, R: 1997, S: 1998, T: 1999, V: 1999, W: 2000,
  X: 2000, Y: 2001,
};
const LETTERS = 'BCDFGHJKLMNPRSTVWXY'; // the vowels left out, so three never spell a word, and I, Q and Z, which are kept back
export const THIS_YEAR = 2026; // the farm is now (docs/style.md), so a brand-new one is registered on this year's plates

/** How a registration is written: which kind it is, the year it began in and its two groups. One from before the year letters has no year. */
export interface Registration { kind: 'dateless' | 'suffix' | 'prefix' | 'current'; year: number | null; groups: [string, string] }

/** Reads a registration, or throws for one that was never a British one, so a plate can't be drawn in an age it hasn't got. */
export function readRegistration(reg: string): Registration {
  const [a, b, ...rest] = reg.split(' ');
  const groups: [string, string] = [a, b ?? ''];
  if (!rest.length && /^[A-Z]{3}$/.test(a) && /^\d{1,3}$/.test(groups[1])) return { kind: 'dateless', year: null, groups };
  if (!rest.length && /^[A-Z]{3}$/.test(a) && /^\d{1,3}[A-Z]$/.test(groups[1]) && groups[1].slice(-1) in SUFFIX) return { kind: 'suffix', year: SUFFIX[groups[1].slice(-1)], groups };
  if (!rest.length && /^[A-Z]\d{1,3}$/.test(a) && /^[A-Z]{3}$/.test(groups[1]) && a[0] in PREFIX) return { kind: 'prefix', year: PREFIX[a[0]], groups };
  if (!rest.length && /^[A-Z]{2}\d\d$/.test(a) && /^[A-Z]{3}$/.test(groups[1])) return { kind: 'current', year: 2000 + (Number(a.slice(2)) % 50), groups };
  throw new RangeError(`"${reg}" is not a British registration`);
}

/** Whether `reg` is one a plate can show, for something read from a save. */
export function isRegistration(reg: unknown): boolean {
  if (typeof reg !== 'string') return false;
  try {
    readRegistration(reg);
    return true;
  } catch {
    return false;
  }
}

/** One registration for a vehicle first registered in `years`, that is not in `taken`. */
export function dealRegistration(random: Random, years: Years, taken: Iterable<string>): string {
  const pick = (from: string): string => from[Math.floor(random() * from.length)];
  const used = new Set(taken);
  for (;;) {
    const year = years.from + Math.floor(random() * (years.to - years.from + 1));
    const three = pick(LETTERS) + pick(LETTERS) + pick(LETTERS);
    const number = 21 + Math.floor(random() * 979); // the low ones are sold, not dealt
    const letters = Object.entries(year < 1983 ? SUFFIX : PREFIX).filter(([, y]) => y === year).map(([l]) => l).join('');
    const reg = year < 1963 ? `${three} ${number}`
      : year < 1983 ? `${three} ${number}${pick(letters)}`
        : year < 2002 ? `${pick(letters)}${number} ${three}`
          : `${pick(LETTERS)}${pick(LETTERS)}${String(year % 100).padStart(2, '0')} ${three}`;
    if (!used.has(reg)) return reg;
  }
}
