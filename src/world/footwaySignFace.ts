// The face of the sign on each way up to the lane's bridge, where the footway stops (#1520), pure: "Pedestrians in road ahead", a red-bordered triangle with
// the black figures of an adult and a child hand in hand, and under it a white plate in a black edge, "No footway for 15 yds". The proportions are the Traffic
// Signs Regulations' diagram 544.1 as the Highway Code pictures it. The figures are drawn here after it, and the letters after the Transport typeface's medium
// weight, whose files aren't free to use: only the ones the plates need (the garage's Way In and Way Out are lettered with them too, #1533). Everything is in metres across from the sign's middle and up from the plate's foot.

import { outline, type Stroke } from './limitDiscs.ts';

type Point = readonly [number, number];

/** The sign, m: the triangle's side to its sharp corners and how round they are cut, its red border, the plate's width, height, edge and corners, and the gap between the two. */
export const NO_FOOTWAY_SIGN = { side: 0.75, round: 0.045, border: 0.0605, plate: { wide: 0.7, high: 0.29, edge: 0.012, round: 0.03 }, gap: 0.03 };
/** The triangle's height, and the whole sign's from the plate's foot to the triangle's sharp point. */
export const TRIANGLE_HIGH = (NO_FOOTWAY_SIGN.side * Math.sqrt(3)) / 2;
export const TRIANGLE_FOOT = NO_FOOTWAY_SIGN.plate.high + NO_FOOTWAY_SIGN.gap;
export const NO_FOOTWAY_HIGH = TRIANGLE_FOOT + TRIANGLE_HIGH;

/** An oval about (cx, cy), `rx` by `ry`. */
const oval = (cx: number, cy: number, rx: number, ry: number, k = 0.56): Stroke[] => [
  [cx - rx, cy], [cx - rx, cy + ry * k, cx - rx * k, cy + ry, cx, cy + ry], [cx + rx * k, cy + ry, cx + rx, cy + ry * k, cx + rx, cy],
  [cx + rx, cy - ry * k, cx + rx * k, cy - ry, cx, cy - ry], [cx - rx * k, cy - ry, cx - rx, cy - ry * k, cx - rx, cy],
];

/**
 * The adult and the child, in thousandths of the triangle's side from its middle and up from its foot: heads and hands are ovals, each body one outline
 * with its legs, and the two hold hands between them. They overlap where they join, all in the one black.
 */
const FIGURES: readonly (readonly Stroke[])[] = [
  oval(13, 562, 35, 35),
  // The adult: from the neck round by the shoulder, the arm held out to the child, the legs with a gap between them, and up the other side with that arm hanging.
  [
    [-8, 540], [-10, 524, -9, 518, -16, 514], [-34, 508, -50, 502, -58, 494], [-62, 490, -63, 486, -64, 480], [-97, 326], [-73, 316], [-28, 440], [-30, 296], [-17, 126],
    [-18, 121, -21, 118, -24, 114], [-28, 107, -22, 104, -17, 109], [6, 126], [9, 128, 11, 131, 11, 138], [13, 232, 14, 262, 25, 302], [32, 246, 33, 178, 29, 130],
    [49, 109], [54, 104, 61, 110, 57, 116], [54, 120, 52, 122, 52, 127], [66, 236], [72, 316], [60, 440], [82, 412, 89, 372, 84, 322], [108, 324], [115, 368, 108, 420, 96, 480],
    [94, 490, 91, 494, 84, 499], [70, 508, 52, 514, 36, 517], [31, 520, 33, 528, 36, 540],
  ],
  oval(97, 312, 14.5, 15),
  oval(-150, 338, 25, 26),
  // The child: the arm up into the adult's hand on one side, the other hanging, in a short frock.
  [
    [-164, 322], [-164, 314, -162, 312, -168, 309], [-186, 300, -199, 288, -199, 258], [-200, 212], [-182, 210], [-176, 252], [-172, 262], [-168, 248, -169, 226, -174, 192],
    [-168, 186], [-168, 126], [-171, 118, -174, 116, -173, 111], [-171, 107, -167, 109, -164, 111], [-154, 119], [-152, 121, -152, 124, -151, 128], [-141, 172], [-139, 178, -135, 180, -132, 179],
    [-132, 124], [-128, 119], [-112, 108], [-107, 106, -104, 111, -107, 115], [-114, 124], [-106, 173], [-96, 177, -92, 186, -94, 196], [-115, 284], [-96, 290, -84, 295, -70, 306], [-66, 311, -67, 316, -73, 320],
    [-90, 316], [-104, 310, -120, 311, -130, 311], [-138, 312, -137, 316, -136, 322],
  ],
  oval(-188, 210, 12.5, 12),
  oval(-90, 317, 13, 10),
];

const T = 0.19; // a stem, of a capital's height
const X = 0.71; // a small letter's height without its stem, of a capital's
/** The letters, a capital 1 tall from the line they stand on (y up), each its outlines, a second inside the first being a hole. */
const LETTERS: Record<string, readonly (readonly Stroke[])[]> = {
  N: [[[0, 0], [T, 0], [T, 0.66], [0.57, 0], [0.76, 0], [0.76, 1], [0.57, 1], [0.57, 0.34], [T, 1], [0, 1]]],
  W: [[[0, 1], [0.205, 1], [0.33, 0.33], [0.475, 1], [0.665, 1], [0.81, 0.33], [0.935, 1], [1.14, 1], [0.915, 0], [0.71, 0], [0.57, 0.62], [0.43, 0], [0.225, 0]]],
  I: [[[0, 0], [T, 0], [T, 1], [0, 1]]],
  O: [oval(0.46, 0.5, 0.46, 0.515), oval(0.46, 0.5, 0.255, 0.335)],
  o: [oval(0.33, 0.355, 0.33, 0.37), oval(0.33, 0.355, 0.142, 0.2)],
  n: [[
    [0, 0], [T, 0], [T, 0.42], [T, 0.515, 0.235, 0.565, 0.3, 0.565], [0.37, 0.565, 0.4, 0.52, 0.4, 0.43], [0.4, 0], [0.59, 0], [0.59, 0.46], [0.59, 0.635, 0.515, 0.725, 0.375, 0.725],
    [0.29, 0.725, 0.225, 0.69, 0.18, 0.625], [0.18, X], [0, X],
  ]],
  u: [[
    [0.59, X], [0.4, X], [0.4, 0.29], [0.4, 0.195, 0.355, 0.145, 0.29, 0.145], [0.22, 0.145, T, 0.19, T, 0.28], [T, X], [0, X], [0, 0.25], [0, 0.075, 0.075, -0.015, 0.215, -0.015],
    [0.3, -0.015, 0.365, 0.02, 0.41, 0.085], [0.41, 0], [0.59, 0],
  ]],
  f: [[
    [0.1, 0], [0.29, 0], [0.29, 0.54], [0.43, 0.54], [0.43, X], [0.29, X], [0.29, 0.76], [0.29, 0.83, 0.33, 0.86, 0.39, 0.86], [0.42, 0.86, 0.44, 0.856, 0.46, 0.85], [0.48, 1],
    [0.44, 1.015, 0.4, 1.02, 0.35, 1.02], [0.19, 1.02, 0.1, 0.93, 0.1, 0.77], [0.1, X], [0, X], [0, 0.54], [0.1, 0.54],
  ]],
  t: [[
    [0.1, 0.22], [0.1, 0.07, 0.17, -0.015, 0.31, -0.015], [0.36, -0.015, 0.41, -0.005, 0.45, 0.01], [0.42, 0.165], [0.39, 0.155, 0.375, 0.15, 0.35, 0.15],
    [0.305, 0.15, 0.29, 0.175, 0.29, 0.23], [0.29, 0.54], [0.43, 0.54], [0.43, X], [0.29, X], [0.29, 0.9], [0.1, 0.9], [0.1, X], [0, X], [0, 0.54], [0.1, 0.54],
  ]],
  w: [[[0, X], [0.2, X], [0.3, 0.27], [0.41, X], [0.58, X], [0.69, 0.27], [0.79, X], [0.99, X], [0.8, 0], [0.59, 0], [0.495, 0.4], [0.4, 0], [T, 0]]],
  a: [
    [
      [0.07, 0.655], [0.13, 0.695, 0.21, 0.725, 0.32, 0.725], [0.5, 0.725, 0.6, 0.64, 0.6, 0.47], [0.6, 0.2], [0.6, 0.165, 0.615, 0.155, 0.65, 0.15], [0.61, -0.015],
      [0.53, -0.015, 0.47, 0.01, 0.44, 0.06], [0.39, 0.01, 0.32, -0.015, 0.24, -0.015], [0.09, -0.015, 0, 0.07, 0, 0.205], [0, 0.35, 0.11, 0.43, 0.3, 0.43], [0.41, 0.43], [0.41, 0.47],
      [0.41, 0.54, 0.37, 0.575, 0.3, 0.575], [0.24, 0.575, 0.18, 0.555, 0.13, 0.525],
    ],
    [[0.41, 0.3], [0.41, 0.22], [0.39, 0.165, 0.34, 0.135, 0.28, 0.135], [0.22, 0.135, 0.19, 0.165, 0.19, 0.21], [0.19, 0.27, 0.23, 0.3, 0.32, 0.3]],
  ],
  y: [[
    [0, X], [0.205, X], [0.34, 0.27], [0.47, X], [0.675, X], [0.41, -0.08], [0.36, -0.22, 0.28, -0.28, 0.15, -0.28], [0.1, -0.28, 0.06, -0.275, 0.02, -0.265], [0.045, -0.105],
    [0.07, -0.112, 0.1, -0.115, 0.125, -0.115], [0.185, -0.115, 0.22, -0.09, 0.24, -0.02],
  ]],
  r: [[[0, 0], [T, 0], [T, 0.4], [T, 0.5, 0.25, 0.55, 0.36, 0.55], [0.42, 0.55], [0.42, 0.725], [0.3, 0.73, 0.22, 0.69, 0.18, 0.6], [0.18, X], [0, X]]],
  d: [
    [[0.42, 0], [0.61, 0], [0.61, 1], [0.42, 1], [0.42, 0.655], [0.38, 0.705, 0.325, 0.725, 0.26, 0.725], [0.1, 0.725, 0, 0.58, 0, 0.355], [0, 0.13, 0.1, -0.015, 0.26, -0.015], [0.33, -0.015, 0.385, 0.01, 0.42, 0.06]],
    oval(0.305, 0.355, 0.118, 0.2),
  ],
  s: [[
    [0, 0.12], [0.08, 0.03, 0.17, -0.015, 0.29, -0.015], [0.45, -0.015, 0.55, 0.07, 0.55, 0.215], [0.55, 0.34, 0.47, 0.405, 0.33, 0.43], [0.25, 0.445, 0.21, 0.465, 0.21, 0.51],
    [0.21, 0.555, 0.245, 0.58, 0.3, 0.58], [0.35, 0.58, 0.4, 0.56, 0.435, 0.515], [0.55, 0.63], [0.49, 0.695, 0.41, 0.725, 0.3, 0.725], [0.14, 0.725, 0.03, 0.645, 0.03, 0.5],
    [0.03, 0.375, 0.11, 0.31, 0.25, 0.285], [0.325, 0.27, 0.365, 0.25, 0.365, 0.205], [0.365, 0.155, 0.33, 0.13, 0.28, 0.13], [0.215, 0.13, 0.16, 0.16, 0.12, 0.22],
  ]],
  1: [[[0.17, 0], [0.36, 0], [0.36, 1], [0.2, 1], [0, 0.86], [0, 0.65], [0.17, 0.765]]],
  5: [[
    [0, 0.2], [0.07, 0.06, 0.18, -0.015, 0.33, -0.015], [0.54, -0.015, 0.66, 0.11, 0.66, 0.315], [0.66, 0.51, 0.54, 0.63, 0.36, 0.63], [0.31, 0.63, 0.27, 0.62, 0.235, 0.6], [0.25, 0.825], [0.61, 0.825],
    [0.61, 1], [0.085, 1], [0.045, 0.44], [0.2, 0.41], [0.23, 0.45, 0.27, 0.47, 0.325, 0.47], [0.42, 0.47, 0.47, 0.41, 0.47, 0.31], [0.47, 0.205, 0.415, 0.15, 0.325, 0.15], [0.25, 0.15, 0.2, 0.18, 0.165, 0.255],
  ]],
};

/** The two lines of the plate: `at` m up it to the line they stand on, a capital `tall` m, `gap` and `space` between letters and words, of that. */
const LINES = { tall: 0.088, gap: 0.095, space: 0.4, first: 0.167, second: 0.049 };

/** The gap in the footway as the plate gives it: to the nearest 5 yards. */
export const plateYards = (metres: number): number => Math.round(metres / 0.9144 / 5) * 5;

/** A letter on the plate: its outlines. */
export interface PlateLetter { letter: string; line: number; outlines: Point[][] }

/** `words` in the plates' letters, a capital `tall` m, their middle at 0 and standing on a line `foot` m up. */
export function letterWords(words: string, tall: number, foot: number): Array<Omit<PlateLetter, 'line'>> {
  const { gap, space } = LINES;
  let x = 0;
  const placed: Array<{ letter: string, shapes: Point[][], from: number }> = [];
  for (const letter of words) {
    if (letter === ' ') {
      x += space - gap;
      continue;
    }
    const drawn = LETTERS[letter];
    if (!drawn) throw new TypeError(`footwaySignFace: no "${letter}" drawn for the plate`);
    const shapes = drawn.map((s) => outline(s, 8));
    placed.push({ letter, shapes, from: x });
    x += Math.max(...shapes.flat().map((p) => p[0])) + gap;
  }
  const middle = (x - gap) / 2;
  return placed.map(({ letter, shapes, from }) => ({ letter, outlines: shapes.map((s) => s.map(([px, py]): Point => [(from + px - middle) * tall, foot + py * tall])) }));
}

/** The plate's letters, each line's middle on the sign's. */
export const plateLetters = (yards: number): PlateLetter[] =>
  ['No footway', `for ${yards} yds`].flatMap((words, line) => letterWords(words, LINES.tall, line ? LINES.second : LINES.first).map((l) => ({ ...l, line })));

/** The figures' outlines on the sign. */
export const walkerOutlines = (): Point[][] => FIGURES.map((s) => outline(s, 10).map(([x, y]): Point => [(x / 1000) * NO_FOOTWAY_SIGN.side, TRIANGLE_FOOT + (y / 1000) * NO_FOOTWAY_SIGN.side]));

/** The white ground's three corners inside the red border: the foot's two, then the point. */
export function whiteTriangle(): Point[] {
  const { side, border } = NO_FOOTWAY_SIGN;
  const half = side / 2 - border * Math.sqrt(3);
  return [[-half, TRIANGLE_FOOT + border], [half, TRIANGLE_FOOT + border], [0, TRIANGLE_FOOT + TRIANGLE_HIGH - border * 2]];
}
