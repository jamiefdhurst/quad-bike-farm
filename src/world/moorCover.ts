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

/**
 * How the ground's shader (terrain.ts) tells the paint of a heather stand from the rest of the Moor's (#2210): red over green and blue over green, as light and not as
 * painted, from none of it to all. Peat passes too, so the banks are left out by where they are.
 */
export const STAND_TOLD = { red: [1.1, 1.45], blue: [0.37, 0.5] } as const;

// A stand of heather from a way off, leaves and tops together: brown most of the year and a dusty purple in August and September.
const HEATHER = [[0, 0x5e4a38], [3.5, 0x5c4c34], [6.4, 0x565032], [7.2, 0x845878], [8.7, 0x805674], [9.6, 0x664c36]];
// Its leaves (#2210): a dull green in summer, a darker, greyer olive through the winter (`heatherMaterial` has some clumps browner and some greyer).
const HEATHER_LEAF = [[0, 0x5a5a46], [3.5, 0x5e5e42], [5, 0x66693e], [8.7, 0x626440], [9.8, 0x615e42]];
// And the tops of its shoots: fresh green in June, in flower in August and September, then the dead flowers, a pale rusty brown that stays on all winter.
const HEATHER_TOPS = [[0, 0x9a7862], [3.5, 0x8e7656], [5, 0x828a50], [6.5, 0x8e8462], [7.2, 0xcb86b4], [8.7, 0xc07eaa], [9.7, 0xa27c68]];
// Bracken is bright green in the spring, green through the summer, rust in the autumn and dead brown in winter.
const BRACKEN = [[0, 0x8a6a46], [3.3, 0x96683a], [4.2, 0x8cc058], [5, 0x62933f], [8.6, 0x6a9640], [9.6, 0xc06f35], [10.8, 0x93653a]];
// Coarse moor grass and rushes: green-yellow in the growing season, straw after.
const TUSSOCK = [[0, 0xb8aa78], [3.6, 0xa8a868], [4.5, 0x9cb062], [9, 0x9ca868], [10, 0xb8aa78]];

/**
 * The colours today: `heather` (a whole stand's, from a way off), `heatherLeaf` and `heatherTops` (its parts'), `bracken` and `tussock` (the plants' colour), and `cotton` (the grass's white heads: 0 to 1 how many show, full through
 * June and gone by August).
 */
export function moorColours(date: MonthDay): { heather: number; heatherLeaf: number; heatherTops: number; bracken: number; tussock: number; cotton: number } {
  const m = monthPosition(date);
  const cotton = m < 4.8 ? 0 : m < 5.1 ? (m - 4.8) / 0.3 : m < 6.6 ? 1 : m < 7.6 ? 1 - (m - 6.6) : 0;
  return { heather: colourAt(HEATHER, m), heatherLeaf: colourAt(HEATHER_LEAF, m), heatherTops: colourAt(HEATHER_TOPS, m), bracken: colourAt(BRACKEN, m), tussock: colourAt(TUSSOCK, m), cotton: Math.max(0, Math.min(1, cotton)) };
}

/** `stops` as [month, share] in order through one year, 0 to 12; straight lines between. */
function shareAt(stops: number[][], m: number): number {
  const next = stops.findIndex(([at]) => at >= m);
  if (next < 1) return stops[next === 0 ? 0 : stops.length - 1][1];
  const [[a, from], [b, to]] = [stops[next - 1], stops[next]];
  return from + ((to - from) * (m - a)) / (b - a || 1);
}
// Bracken through the year (#2210): last year's mat till April, the new fronds up through May to their full height by July, turning from late September and all down by the middle of November.
const BRACKEN_GROWN = [[3.4, 0.35], [4.2, 0.55], [5.2, 0.85], [6, 1]];
const BRACKEN_FALLEN = [[3.4, 1], [4.2, 0], [8.9, 0], [9.5, 0.3], [10.5, 1]];
const BRACKEN_TURNED = [[3.4, 1], [4.2, 0], [8.3, 0], [9.5, 0.6], [10.5, 1]];
/** How the bracken stands on `date`, each 0 to 1: `grown` of its full height, `fallen` how much of it is down in the mat, and `turned` how many fronds have gone over (`BrackenStand` in kits/nature.ts). */
export function brackenStands(date: MonthDay): { grown: number; fallen: number; turned: number } {
  const m = monthPosition(date);
  return { grown: shareAt(BRACKEN_GROWN, m), fallen: shareAt(BRACKEN_FALLEN, m), turned: shareAt(BRACKEN_TURNED, m) };
}
