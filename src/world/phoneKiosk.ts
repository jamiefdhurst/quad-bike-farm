// Nether Thornby's telephone kiosk as numbers (#1545), in metres about the middle of its foot, y up from the slab it stands on, after the Post Office's own drawings of the 1935 cast
// iron one (its assembly, 60904, its crown, 60908, and its lettered glass, 60909). phoneKioskProps.ts draws it and phoneKioskTextures.ts paints its one sheet. Pure: no Three.js, no DOM.

import { outline, type Stroke } from './limitDiscs.ts';

type Point = readonly [number, number];

/** m: the slab under it, the cast plinth's foot, the posts, the band the glass is in, the face over that and the roof's rim, each half its width; and how high the roof is. */
export const KIOSK = {
  slab: { half: 0.48, proud: 0.05, deep: 0.3 },
  plinth: 0.46, post: 0.4265, band: 0.417, face: 0.414, rim: 0.431,
  top: 2.54, floor: 0.12, inside: 0.392,
};

/** m: how far the roof has fallen at its rim's middle, and again from there to a corner: one shallow dome whose edge is a flat arch on each side. */
const FALL = 0.1;
const BEND = (KIOSK.rim ** 2 + FALL ** 2) / (2 * FALL); // the arch's radius
const fall = (t: number): number => BEND - Math.sqrt(BEND * BEND - t * t);
/** The roof's height over the slab at (x, z). */
export const roofAt = (x: number, z: number): number => KIOSK.top - fall(x) - fall(z);

/** m: a side's opening between its posts, and the glazing in it: its frame's outside, eight rows of a wide pane between two narrow ones, from the foot up. */
export const PANEL = { half: 0.371, foot: 0.136, head: 2.1 };
export const GLAZING = { half: 0.286, foot: 0.356, head: 2.012, wide: 0.183, narrow: [0.205, 0.269], rows: 8, first: 0.373, pitch: 0.2056, pane: 0.185 } as const;

/** A pane: from where to where along a side, and up it. */
export interface Pane { x0: number; x1: number; y0: number; y1: number }
/** A glazed side's panes, three to a row, from the foot up. */
export function panes(): Pane[] {
  const { wide, narrow: [n0, n1], rows, first, pitch, pane } = GLAZING;
  return Array.from({ length: rows }, (_, r) => first + r * pitch).flatMap((y0) => [[-n1, -n0], [-wide, wide], [n0, n1]].map(([x0, x1]) => ({ x0, x1, y0, y1: y0 + pane })));
}

/** m: the slot the lettered glass is held in, and as much of the glass as shows. */
export const SIGN_SLOT = { half: 0.332, foot: 2.17, head: 2.292 };
export const SIGN_GLASS = { half: 0.318, foot: 2.183, head: 2.279 };
/** m: a capital on the glass, two and three quarter inches. */
export const SIGN_CAP = 0.0699;

const E: readonly (readonly Stroke[])[] = [[
  [0, 1], [0.625, 1], [0.675, 0.875], [0.64, 0.92, 0.6, 0.935, 0.54, 0.935], [0.185, 0.935], [0.185, 0.565], [0.38, 0.565], [0.44, 0.565, 0.47, 0.58, 0.495, 0.615], [0.495, 0.455],
  [0.47, 0.49, 0.44, 0.505, 0.38, 0.505], [0.185, 0.505], [0.185, 0.062], [0.54, 0.062], [0.61, 0.062, 0.65, 0.09, 0.69, 0.145], [0.625, 0], [0, 0], [0.045, 0.05], [0.045, 0.95],
]];
/** The seven capitals, 1 tall from the line they stand on: each its outlines (a second one a hole), drawn after the lettered glass's drawing: a heavy upright, thin arms and a small flare at the ends. */
const CAPITALS: Record<string, readonly (readonly Stroke[])[]> = {
  T: [[
    [0.05, 1], [0.8, 1], [0.86, 0.875], [0.82, 0.915, 0.78, 0.935, 0.72, 0.935], [0.5, 0.935], [0.5, 0.09], [0.5, 0.05, 0.515, 0.02, 0.53, 0], [0.29, 0], [0.305, 0.02, 0.32, 0.05, 0.32, 0.09],
    [0.32, 0.935], [0.13, 0.935], [0.07, 0.935, 0.03, 0.915, 0, 0.875],
  ]],
  E,
  L: [[[0, 1], [0.235, 1], [0.205, 0.96, 0.185, 0.94, 0.185, 0.9], [0.185, 0.062], [0.47, 0.062], [0.54, 0.062, 0.59, 0.09, 0.625, 0.145], [0.56, 0], [0, 0], [0.045, 0.05], [0.045, 0.95]]],
  P: [
    [
      [0, 1], [0.05, 1.01, 0.18, 1.01, 0.3, 1.01], [0.54, 1.01, 0.7, 0.91, 0.7, 0.7], [0.7, 0.49, 0.52, 0.37, 0.185, 0.38], [0.185, 0.08], [0.185, 0.05, 0.2, 0.02, 0.215, 0], [0, 0],
      [0.03, 0.03, 0.045, 0.06, 0.045, 0.1], [0.045, 0.95],
    ],
    [[0.185, 0.945], [0.4, 0.96, 0.54, 0.86, 0.54, 0.69], [0.54, 0.52, 0.42, 0.42, 0.185, 0.43]],
  ],
  H: [[
    [0, 1], [0.225, 1], [0.2, 0.97, 0.185, 0.94, 0.185, 0.9], [0.185, 0.565], [0.62, 0.565], [0.62, 0.9], [0.62, 0.94, 0.605, 0.97, 0.58, 1], [0.805, 1], [0.775, 0.97, 0.76, 0.94, 0.76, 0.9],
    [0.76, 0.1], [0.76, 0.06, 0.775, 0.03, 0.805, 0], [0.58, 0], [0.605, 0.03, 0.62, 0.06, 0.62, 0.1], [0.62, 0.5], [0.185, 0.5], [0.185, 0.1], [0.185, 0.06, 0.2, 0.03, 0.225, 0], [0, 0],
    [0.03, 0.03, 0.045, 0.06, 0.045, 0.1], [0.045, 0.9], [0.045, 0.94, 0.03, 0.97, 0, 1],
  ]],
  O: [
    [[0, 0.5], [0, 0.82, 0.19, 1.02, 0.462, 1.02], [0.735, 1.02, 0.925, 0.82, 0.925, 0.5], [0.925, 0.18, 0.735, -0.02, 0.462, -0.02], [0.19, -0.02, 0, 0.18, 0, 0.5]],
    [[0.16, 0.5], [0.16, 0.78, 0.28, 0.955, 0.462, 0.955], [0.645, 0.955, 0.765, 0.78, 0.765, 0.5], [0.765, 0.22, 0.645, 0.045, 0.462, 0.045], [0.28, 0.045, 0.16, 0.22, 0.16, 0.5]],
  ],
  N: [[
    [0, 1], [0.165, 1], [0.675, 0.25], [0.675, 0.9], [0.675, 0.94, 0.66, 0.97, 0.635, 1], [0.8, 1], [0.775, 0.97, 0.765, 0.94, 0.765, 0.9], [0.765, 0], [0.685, 0], [0.125, 0.82], [0.125, 0.1],
    [0.125, 0.06, 0.14, 0.03, 0.165, 0], [0, 0], [0.025, 0.03, 0.035, 0.06, 0.035, 0.1], [0.035, 0.95],
  ]],
};
/** The word, and how far along each of its letters starts, in capitals. */
export const SIGN_WORD = 'TELEPHONE';
const STARTS = [0, 1.024, 1.915, 2.695, 3.613, 4.49, 5.495, 6.55, 7.5];
const LONG = 8.19;

/** TELEPHONE on its glass: each letter's outlines in metres about the glass's middle, a second one in a letter a hole. */
export function telephoneLetters(): Array<{ letter: string, outlines: Point[][] }> {
  return [...SIGN_WORD].map((letter, i) => ({
    letter, outlines: CAPITALS[letter].map((s) => outline(s, 8).map(([x, y]): Point => [(STARTS[i] + x - LONG / 2) * SIGN_CAP, (y - 0.5) * SIGN_CAP])),
  }));
}

/** m: the crown on each face, its middle's foot and its size; and its outlines, 1 wide and 1 tall from its foot: the cap's roll, the circlet, and the cap in its two arches. */
export const CROWN = { foot: 2.306, size: 0.098 };
const mirrored = (right: readonly Point[]): Point[] => [...right, ...[...right].reverse().filter(([x]) => x > 0).map(([x, y]): Point => [-x, y])];
export const CROWN_ROLL = mirrored([[0, 0], [0.18, 0.012], [0.32, 0.04], [0.37, 0.08], [0.35, 0.13], [0, 0.1]]);
export const CROWN_CIRCLET = mirrored([[0, 0.09], [0.34, 0.12], [0.39, 0.25], [0.27, 0.225], [0, 0.215]]);
export const CROWN_CAP = mirrored([[0, 0.2], [0.38, 0.24], [0.45, 0.42], [0.42, 0.55], [0.3, 0.67], [0.14, 0.75], [0, 0.77]]);
export const CROWN_ARCH: readonly Point[] = [[0.4, 0.27], [0.455, 0.42], [0.43, 0.55], [0.31, 0.68], [0.15, 0.765], [0, 0.79]];

/** m: what hangs on the board inside, its middle, sizes and foot over the slab, from the drawing of the kiosk fitted out: the frames, the shelf's two sides with the coin box between, and the telephone. */
export const FITTINGS = {
  board: { half: 0.381, foot: 0.79, head: 2.01, thick: 0.02 },
  frames: [
    { name: 'left', x: -0.24, w: 0.215, foot: 1.457, h: 0.507 }, { name: 'right', x: 0.24, w: 0.215, foot: 1.457, h: 0.507 },
    { name: 'place', x: 0, w: 0.179, foot: 1.773, h: 0.191 }, { name: 'mirror', x: 0, w: 0.179, foot: 1.596, h: 0.148 }, { name: 'help', x: 0, w: 0.179, foot: 1.457, h: 0.11 },
  ],
  shelf: { top: 1.247, h: 0.378, deep: 0.2, sides: [{ x: -0.253, w: 0.236 }, { x: 0.253, w: 0.236 }] },
  coins: { x: 0, w: 0.214, foot: 0.8, h: 0.43, deep: 0.16, buttons: [{ says: 'A', x: 0.29, y: 0.3 }, { says: 'B', x: 0.71, y: 0.44 }] }, // (its buttons across and down its front, of its width and height)
  telephone: { x: -0.25, z: -0.272 },
} as const;
/** The number on its card: made up, from Ofcom's range kept for drama (01632 960xxx), so it rings nobody. */
export const KIOSK_NUMBER = '01632 960 274';
