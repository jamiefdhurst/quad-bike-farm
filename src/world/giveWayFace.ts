// The words on the give-way sign (#1531), pure: GIVE over WAY as filled outlines in the sign's own metres, `x` across from its middle and `y` down from its top
// edge. As on the real sign (the Traffic Signs Regulations' diagram 602) GIVE is the larger, as it stands where the triangle is wide. The letters are drawn here
// after the Transport typeface's heavy weight, as the limit discs' figures are (limitDiscs.ts), whose files aren't free to use: only the ones the sign needs.

import { outline, type Stroke } from './limitDiscs.ts';

type Point = readonly [number, number];

/** The sign, 0.9 m a side, and the white triangle inside its red border: `top` m down from the sign's top edge, `half` m to each side there, `deep` m to its point. */
export const GIVE_WAY_SIGN = { wide: 0.9, high: 0.78, white: { top: 0.128, half: 0.309, deep: 0.475 } };

/** The letters, 1 tall from the line they stand on (y up), each its outlines, a second inside the first being a hole. */
const LETTERS: Record<string, readonly (readonly Stroke[])[]> = {
  G: [[
    [0.79, 0.55], [0.43, 0.55], [0.43, 0.375], [0.585, 0.375], [0.585, 0.235], [0.545, 0.195, 0.495, 0.175, 0.435, 0.175], [0.285, 0.175, 0.21, 0.29, 0.21, 0.5],
    [0.21, 0.71, 0.285, 0.825, 0.435, 0.825], [0.52, 0.825, 0.57, 0.785, 0.59, 0.705], [0.785, 0.755], [0.745, 0.92, 0.62, 1.01, 0.435, 1.01], [0.16, 1.01, 0, 0.82, 0, 0.5],
    [0, 0.18, 0.16, -0.01, 0.435, -0.01], [0.585, -0.01, 0.705, 0.045, 0.79, 0.145],
  ]],
  I: [[[0, 0], [0.205, 0], [0.205, 1], [0, 1]]],
  V: [[[0, 1], [0.215, 1], [0.39, 0.27], [0.565, 1], [0.78, 1], [0.5, 0], [0.28, 0]]],
  E: [[[0, 0], [0.59, 0], [0.59, 0.18], [0.205, 0.18], [0.205, 0.415], [0.53, 0.415], [0.53, 0.59], [0.205, 0.59], [0.205, 0.82], [0.58, 0.82], [0.58, 1], [0, 1]]],
  W: [[[0, 1], [0.205, 1], [0.31, 0.33], [0.435, 1], [0.625, 1], [0.75, 0.33], [0.855, 1], [1.06, 1], [0.865, 0], [0.655, 0], [0.53, 0.64], [0.405, 0], [0.195, 0]]],
  A: [
    [[0, 0], [0.285, 1], [0.505, 1], [0.79, 0], [0.575, 0], [0.525, 0.19], [0.265, 0.19], [0.215, 0]],
    [[0.312, 0.365], [0.478, 0.365], [0.395, 0.7]],
  ],
  Y: [[[0, 1], [0.23, 1], [0.39, 0.61], [0.55, 1], [0.78, 1], [0.492, 0.4], [0.492, 0], [0.288, 0], [0.288, 0.4]]],
};

/** The two words: how tall each is, how far down the sign it begins (m) and the space between its letters, of their height. A and Y open away from their neighbours, so they stand closer. */
export const GIVE_WAY_WORDS = [
  { word: 'GIVE', tall: 0.12, top: 0.166, gap: 0.12 },
  { word: 'WAY', tall: 0.08, top: 0.312, gap: 0.02 },
];

/** A letter on the sign: its outlines, in metres across from the middle and down from the top edge. */
export interface SignLetter { word: string; letter: string; outlines: Point[][] }

/** Both words' letters, each word's middle on the sign's. */
export function giveWayLetters(): SignLetter[] {
  return GIVE_WAY_WORDS.flatMap(({ word, tall, top, gap }) => {
    let x = 0;
    const placed = [...word].map((letter) => {
      const shapes = LETTERS[letter].map((s) => outline(s));
      const from = x;
      x += Math.max(...shapes.flat().map((p) => p[0])) + gap;
      return { letter, shapes, from };
    });
    const middle = (x - gap) / 2;
    return placed.map(({ letter, shapes, from }) => ({ word, letter, outlines: shapes.map((s) => s.map(([px, py]): Point => [(from + px - middle) * tall, top + (1 - py) * tall])) }));
  });
}
