// What the Moor's plants look like on a given day of the farm's year (#713). Pure: no Three.js. The colours are linear-ish 0xRRGGBB numbers the view
// multiplies the plants' own light and dark by; `date` is the farm's date (`seasons.ts` `farmDate`), of which only `month` (0..11) and `dom` are read.

/** The farm's date, as much of it as the Moor's colours read. */
export interface MonthDay { month: number; dom: number }

const lerpHex = (a: number, b: number, t: number): number => {
  const ch = (shift: number): number => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** How far through the year (in months, 0 to 12) the date is: June 1st is 5, August 15th about 7.5. */
export const monthPosition = (date: MonthDay): number => date.month + (date.dom - 1) / 30;

/** `stops` as [month, colour] in order; the colour at month `m`, mixed between its neighbours, the year wrapping round. */
function colourAt(stops: number[][], m: number): number {
  const n = stops.length;
  const list = [[stops[n - 1][0] - 12, stops[n - 1][1]], ...stops, [stops[0][0] + 12, stops[0][1]]];
  for (let i = 0; i < list.length - 1; i++) {
    if (m >= list[i][0] && m <= list[i + 1][0]) return lerpHex(list[i][1], list[i + 1][1], (m - list[i][0]) / (list[i + 1][0] - list[i][0] || 1));
  }
  return stops[0][1];
}

// Heather is brown most of the year and purple in August and September.
const HEATHER = [[0, 0x7a6448], [3.5, 0x7d6c48], [6.4, 0x846a50], [7.2, 0xa8689c], [8.7, 0xa2679c], [9.6, 0x86684f]];
// Bracken is bright green in the spring, green through the summer, rust in the autumn and dead brown in winter.
const BRACKEN = [[0, 0x8a6a46], [3.3, 0x96683a], [4.2, 0x8cc058], [5, 0x62933f], [8.6, 0x6a9640], [9.6, 0xc06f35], [10.8, 0x93653a]];
// Coarse moor grass and rushes: green-yellow in the growing season, straw after.
const TUSSOCK = [[0, 0xb8aa78], [3.6, 0xa8a868], [4.5, 0x9cb062], [9, 0x9ca868], [10, 0xb8aa78]];

/**
 * The colours today: `heather`, `bracken` and `tussock` (the plants' colour), and `cotton` (the grass's white heads: 0 to 1 how many show, full through
 * June and gone by August).
 */
export function moorColours(date: MonthDay): { heather: number; bracken: number; tussock: number; cotton: number } {
  const m = monthPosition(date);
  const cotton = m < 4.8 ? 0 : m < 5.1 ? (m - 4.8) / 0.3 : m < 6.6 ? 1 : m < 7.6 ? 1 - (m - 6.6) : 0;
  return { heather: colourAt(HEATHER, m), bracken: colourAt(BRACKEN, m), tussock: colourAt(TUSSOCK, m), cotton: Math.max(0, Math.min(1, cotton)) };
}

// The heather's own colours are in its texture (the plants' atlas, #1430): through the year only a tint over them, duller and browner from the
// autumn to the spring, and a share of its sprays in flower from the middle of July to the end of September.
const HEATHER_TINT = [[0, 0xc2b2a2], [3.5, 0xcabaa8], [5, 0xffffff], [7, 0xf6f2f0], [9.6, 0xe2d2be], [10.8, 0xc6b6a4]];

/** The heather's dress today (#1430): `tint` over its texture, and `bloom`, the share of its sprays in flower (0 to 1). */
export function heatherDress(date: MonthDay): { tint: number; bloom: number } {
  const m = monthPosition(date);
  const bloom = m < 6.5 ? 0 : m < 7.3 ? (m - 6.5) / 0.8 : m < 8.8 ? 1 : m < 9.7 ? 1 - (m - 8.8) / 0.9 : 0;
  return { tint: colourAt(HEATHER_TINT, m), bloom };
}

/**
 * How far the bracken has fallen (#1430): 0 standing from when the new fronds are up in May until the first frosts, 1 the dead fronds lying flat
 * from November through the winter, easing between in October and April.
 */
export function brackenLie(date: MonthDay): number {
  const m = monthPosition(date);
  if (m < 3.8) return 1;
  if (m < 4.6) return 1 - (m - 3.8) / 0.8;
  if (m < 9.3) return 0;
  if (m < 10.6) return (m - 9.3) / 1.3;
  return 1;
}
