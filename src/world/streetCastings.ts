// Nether Thornby's pillar box, lamp posts and street bench as numbers (#1546), in metres about the middle of each one's foot, y up from what it stands on. The pillar box is after the
// Post Office's type B as the Letter Box Study Group measures it (64 in tall, 48 in round) and photographs of one outside a village post office; the lamp's lantern after a small Windsor
// (390 mm across) hung from a bracket; the bench after the park seats sold as heritage ones (1.8 m long, 0.86 m tall). streetCastingsModels.ts draws them and streetCastingsTextures.ts
// paints their one sheet. Pure: no Three.js, no DOM.

import { wordWide, type FaceWord } from './postOfficeFace.ts';

type Point = readonly [number, number];

// The pillar box ----------------------------------------------------------------------------------------------------------------------------------------------------------------

/** m: the pillar box's height, its body's radius, its cap's lip's and its black plinth's, and how high the black goes. */
export const PILLAR = { top: 1.607, body: 0.2, lip: 0.255, plinth: 0.213, black: 0.318 };

/** Its outline from the ground up, [out, up]: the black plinth, the body, the beads under the cap, the cove out to the lip, the band of flutes round it and the shallow dome. */
export const PILLAR_OUTLINE: readonly Point[] = [
  [PILLAR.plinth, -0.15], [PILLAR.plinth, 0.3], [0.207, PILLAR.black], [0.201, 0.327], [PILLAR.body, 0.335], [PILLAR.body, 1.316], [0.211, 1.325], [0.211, 1.338], [0.204, 1.347],
  [0.207, 1.392], [0.223, 1.427], [0.247, 1.441], [PILLAR.lip, 1.449], [PILLAR.lip, 1.497], [0.249, 1.507], [0.2, 1.552], [0.13, 1.586], [0.06, 1.603], [0, PILLAR.top],
];
/** Which of its rows the band of flutes is on, and how many flutes go round it. */
export const FLUTED = { foot: 1.449, head: 1.497, round: 48 };

/** Its door, `half` rad each way from the front, standing out to `out`; and what the front's patch on the sheet covers. */
export const DOOR = { half: 1.15, foot: 0.347, head: 1.302, out: 0.206 };
/** m: how far apart two things on the door are along its curve, for an angle between them. */
export const alongDoor = (angle: number): number => angle * DOOR.out;

/** A panel on the curve: `half` rad each way of the front, from `foot` to `head`, `out` from the middle. */
export interface Curved { half: number; foot: number; head: number; out: number }
/** The slot's surround, from the door out to its face and in down the chute to its dark mouth; the hood over it; and the frame round the collection plate. */
export const SLOT: readonly Curved[] = [
  { half: 0.8, foot: 1.056, head: 1.272, out: 0.2045 }, { half: 0.72, foot: 1.078, head: 1.262, out: 0.229 }, { half: 0.665, foot: 1.098, head: 1.243, out: 0.229 }, { half: 0.6, foot: 1.163, head: 1.226, out: 0.2078 },
];
export const HOOD: readonly Curved[] = [
  { half: 0.75, foot: 1.234, head: 1.268, out: 0.226 }, { half: 0.74, foot: 1.238, head: 1.257, out: 0.243 },
];
export const PLATE: readonly Curved[] = [
  { half: 0.42, foot: 0.806, head: 1.036, out: 0.2045 }, { half: 0.41, foot: 0.809, head: 1.033, out: 0.2145 }, { half: 0.362, foot: 0.823, head: 1.019, out: 0.2145 }, { half: 0.358, foot: 0.824, head: 1.018, out: 0.2095 },
];
/** m: the collection plate itself: how wide it is round its curve, and how tall. */
export const PLATE_FACE = { w: 2 * PLATE[3].half * PLATE[3].out, h: PLATE[3].head - PLATE[3].foot };

/** A line on the collection plate, m from its middle: the middle of the line, its letters' size, and the width it is held to (drawn narrower if it would be wider). */
export interface PlateLine { text: string; y: number; size: number; wide: number; bold: boolean }
/** What the plate says: the last collection on each day, of no real office. */
export const PLATE_LINES: readonly PlateLine[] = [
  { text: 'LAST COLLECTION', y: 0.078, size: 0.0125, wide: 0.122, bold: true },
  { text: 'Monday to Friday', y: 0.05, size: 0.011, wide: 0.11, bold: false },
  { text: '5.15 pm', y: 0.028, size: 0.021, wide: 0.1, bold: true },
  { text: 'Saturday', y: 0.002, size: 0.011, wide: 0.11, bold: false },
  { text: '12 noon', y: -0.02, size: 0.021, wide: 0.1, bold: true },
  { text: 'No collection on Sundays', y: -0.049, size: 0.0085, wide: 0.12, bold: false },
  { text: 'NETHER THORNBY', y: -0.075, size: 0.0105, wide: 0.118, bold: true },
];

/** POST OFFICE cast on the door under the crown, m along its curve and up from the ground. */
export const CAST_WORDS: readonly FaceWord[] = [{ text: 'POST', cap: 0.038, x: 0, foot: 0.543 }, { text: 'OFFICE', cap: 0.038, x: 0, foot: 0.483 }];
/** The room a cast word takes, from its middle: half its width, its foot and its head, its strokes' ends and all. */
export const castRoom = ({ text, cap, x, foot }: FaceWord): { from: number, to: number, foot: number, head: number } =>
  ({ from: x - (wordWide(text) * cap) / 2, to: x + (wordWide(text) * cap) / 2, foot, head: foot + cap });
/** m: the crown on the door over them: its middle and its size over the lamp box's. */
export const CAST_CROWN = { y: 0.7, wide: 0.105 };
/** Where its lock, its pull and its two hinges are: rad round from the front and m up. */
export const LOCK = { angle: 0.86, y: 0.745 };
export const PULL = { angle: 0.86, y: 0.66 };
export const HINGES = { angle: -1.18, y: [0.5, 1.15] };

// The lamp post -----------------------------------------------------------------------------------------------------------------------------------------------------------------

/** How thick a lamp post's shaft is at `y` m up: it tapers from 0.11 m at 0.7 to 0.06 at 4.2. */
export const lampRadius = (y: number): number => 0.11 - (0.05 * (y - 0.7)) / 3.5;

/** m: the post's arm and its lantern's middle out over the road (`reach`), where its ladder bar and number plate are, and its foot (sunk: its height is from the ground, and the pavement it stands on is 16 cm over that). */
export const LAMP = { arm: 3.95, reach: 0.9, ladder: 3.06, plate: 1.72, foot: -0.12, flutes: 8 };

/** The post's outline, [out, up]: its foot, round the fluted pedestal (`PEDESTAL`), the collars over it, the shaft with its two collars and the ball on top. */
export const LAMP_FOOT: readonly Point[] = [[0.2, LAMP.foot], [0.2, 0.225], [0.186, 0.245], [0.155, 0.25]];
export const PEDESTAL = { rows: [[0.158, 0.25], [0.15, 0.28], [0.132, 0.645]] satisfies Point[], deep: 0.018 };
const collar = (y: number, out = 0.017): Point[] => [[lampRadius(y - 0.022), y - 0.022], [lampRadius(y) + out, y], [lampRadius(y + 0.022), y + 0.022]];
export const LAMP_SHAFT: readonly Point[] = [
  [0.128, 0.64], [0.15, 0.658], [lampRadius(0.72), 0.72], ...collar(2.0), ...collar(LAMP.ladder), [lampRadius(4.12), 4.12], [0.088, 4.145], [0.036, 4.185], [0.052, 4.26], [0, 4.32],
];

/** The lantern, m up and half its width there: its glass between the tray and the head, tapering down, and the lamp inside it. */
export const LANTERN = {
  tray: { y: 3.285, half: 0.104 }, foot: { y: 3.315, half: 0.1 }, head: { y: 3.625, half: 0.168 }, rail: { y: 3.655, half: 0.184 },
  lamp: { r: 0.05, foot: 3.36, head: 3.56 }, bar: 0.011,
};
/** The lantern's cap, half its width and how high: its eaves, the roof up to the vent, the vent, the little roof over that and the neck up to the arm. */
export const CAP: readonly Point[] = [[0.184, 3.655], [0.214, 3.652], [0.214, 3.664], [0.076, 3.76], [0.076, 3.797], [0.108, 3.802], [0.02, 3.862], [0.016, 3.94]];
/** How far the glass is from the lantern's middle at `y`. */
export const glassAt = (y: number): number => LANTERN.foot.half + ((LANTERN.head.half - LANTERN.foot.half) * (y - LANTERN.foot.y)) / (LANTERN.head.y - LANTERN.foot.y);

/** A bar's line with a point put in half way along each of its pieces, on the curve through them all (Catmull-Rom), so it bends where it is bent. */
const eased = (line: readonly Point[]): Point[] => line.flatMap((b, i) => {
  if (i === line.length - 1) return [b];
  const [a, c] = [line[Math.max(0, i - 1)], line[i + 1]];
  const d = line[Math.min(line.length - 1, i + 2)];
  const half = (k: 0 | 1): number => (9 * (b[k] + c[k]) - a[k] - d[k]) / 16;
  return [b, [half(0), half(1)] satisfies Point];
});

/** The bracket, [out over the road, up]: the bar the lantern hangs from, turned up at its end; the strut in an S up under it; and the scroll in the corner between them. */
const coil = (cx: number, cy: number, r0: number, r1: number, from: number, turns: number, pieces: number): Point[] => Array.from({ length: pieces + 1 }, (_, i) => {
  const t = i / pieces;
  const a = from + t * turns * Math.PI * 2;
  const r = r0 + (r1 - r0) * t;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
export const BRACKET: ReadonlyArray<{ wide: number, thick: number, line: readonly Point[] }> = [
  { wide: 0.033, thick: 0.03, line: [[0.02, LAMP.arm], [LAMP.reach + 0.05, LAMP.arm]] },
  { wide: 0.026, thick: 0.022, line: coil(LAMP.reach + 0.045, LAMP.arm + 0.052, 0.054, 0.014, -Math.PI / 2, 0.95, 8) }, // its end curled up and over
  { wide: 0.026, thick: 0.024, line: eased([[0.05, 3.4], [0.19, 3.44], [0.33, 3.57], [0.47, 3.8], [0.63, 3.932]]) },
  { wide: 0.018, thick: 0.02, line: coil(0.2, 3.782, 0.158, 0.028, Math.PI / 2, 1.3, 14) },
];

// The street bench --------------------------------------------------------------------------------------------------------------------------------------------------------------

/** m: the bench's length, how far its two cast ends are from its middle, and a slat's thickness. */
export const BENCH = { long: 1.8, ends: 0.79, slat: 0.03 };
/** An end's bars from the side, [towards the front, up]: the back leg up to the backrest's top, the front leg up over the arm to the back, the scroll at the arm's front, the seat's rail and the arch under it. */
// (each bar's sides 4 mm inside the one's it joins, so no two are level)
export const BENCH_END: ReadonlyArray<{ wide: number, thick: number, line: readonly Point[] }> = [
  { wide: 0.05, thick: 0.042, line: [[-0.3, 0.012], [-0.255, 0.11], [-0.215, 0.26], [-0.21, 0.42], [-0.245, 0.62], [-0.292, 0.845]] },
  { wide: 0.042, thick: 0.038, line: [[0.265, 0.012], ...eased([[0.232, 0.11], [0.226, 0.22], [0.248, 0.33], [0.262, 0.43], [0.25, 0.55], [0.205, 0.626], [0.12, 0.652]]), [-0.06, 0.645], [-0.246, 0.632]] },
  { wide: 0.034, thick: 0.024, line: eased([[0.16, 0.645], [0.25, 0.65], [0.293, 0.622], [0.29, 0.583], [0.26, 0.574], [0.248, 0.597]]) },
  { wide: 0.034, thick: 0.034, line: [[-0.21, 0.402], [-0.05, 0.386], [0.1, 0.388], [0.256, 0.408]] },
  { wide: 0.026, thick: 0.026, line: eased([[-0.222, 0.205], [-0.13, 0.31], [0.01, 0.345], [0.14, 0.31], [0.229, 0.2]]) },
];
/** A slat: its middle from the side, how wide it is, and how far it leans back from lying flat, rad. */
export interface Slat { z: number; y: number; wide: number; lean: number }
/** How high the seat rail's top is at `z`. */
const railTop = (z: number): number => {
  const { line, thick } = BENCH_END[3];
  const i = Math.max(1, line.findIndex(([q]) => q >= z));
  const [[z0, y0], [z1, y1]] = [line[i - 1], line[i]];
  return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0) + thick / 2;
};
/** Five along the seat, dished as its rail is, and four up the back, against the front of its two uprights, in pairs under and over the arms, which come back to the uprights between them. */
export const SLATS: readonly Slat[] = [
  ...[-0.146, -0.0625, 0.021, 0.1045, 0.188].map((z): Slat => ({ z, y: railTop(z) + BENCH.slat / 2 - 0.002, wide: 0.076, lean: Math.atan2(railTop(z + 0.02) - railTop(z - 0.02), 0.04) })),
  ...[0.494, 0.57, 0.694, 0.772].map((y): Slat => {
    const [[z0, y0], [z1, y1]] = y < 0.62 ? [BENCH_END[0].line[3], BENCH_END[0].line[4]] : [BENCH_END[0].line[4], BENCH_END[0].line[5]];
    const lean = Math.atan2(z0 - z1, y1 - y0);
    const out = BENCH_END[0].thick / 2 + BENCH.slat / 2 - 0.002;
    return { z: z0 + ((z1 - z0) * (y - y0)) / (y1 - y0) + out * Math.cos(lean), y: y + out * Math.sin(lean), wide: 0.068, lean: lean - Math.PI / 2 };
  }),
];
/** Its four feet, from its middle: along it and towards its front. */
export const BENCH_FEET: readonly Point[] = [-1, 1].flatMap((s) => [-0.3, 0.265].map((z): Point => [s * BENCH.ends, z]));
/** m: the paved pad the bench at the street's far end stands on: how far it goes past the bench's middle each way along, and from the pavement's back edge out to its front (#1546). */
export const BENCH_PAD = { half: 1.45, deep: 1.75 };
