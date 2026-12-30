// The face of a British number plate (#2301), pure: its size, its colours by age and its characters as filled outlines, in millimetres from its middle with y up.
// The characters are drawn here after Charles Wright's, whose fonts aren't free to use, from the sheet in the Road Vehicles (Display of Registration Marks)
// Regulations 2001 and photos of real plates (V493 OER, X151 FKK and WGP 676 on Wikimedia Commons). A car's are 79 mm tall in a 14 mm stroke, 11 mm apart
// and 33 between the two groups: 57 wide until September 2001 and 50 since, when B and D were given their little serifs. A bike's are 64 by 44 in 10.

import { outline, type Stroke } from './limitDiscs.ts';
import { readRegistration } from './registrations.ts';

type Point = readonly [number, number];
/** A corner of a character, rounded off from `r` mm along each side of it if it has one. */
type Corner = readonly [x: number, y: number, r?: number];

/** A size of lettering, in mm: how tall and wide a character is, its stroke, and the gaps between characters, between groups and between two lines. */
export interface Lettering { tall: number; wide: number; stroke: number; gap: number; group: number; line: number; serifs: boolean }
export const LETTERING = {
  old: { tall: 79, wide: 57, stroke: 14, gap: 11, group: 33, line: 19, serifs: false },
  current: { tall: 79, wide: 50, stroke: 14, gap: 11, group: 33, line: 19, serifs: true },
  bike: { tall: 64, wide: 44, stroke: 10, gap: 10, group: 30, line: 13, serifs: false },
} as const satisfies Record<string, Lettering>;

/** A plate's shapes, in mm: a car's long one and its square one in two lines, and a bike's. `round` is its corners'. */
export const PLATE_SIZES = {
  long: { wide: 520, high: 111, round: 8, lines: 1 },
  square: { wide: 285, high: 203, round: 8, lines: 2 },
  bike: { wide: 210, high: 163, round: 6, lines: 2 },
} as const;
export type PlateShape = keyof typeof PLATE_SIZES;
export type PlateEnd = 'front' | 'rear';

/** A plate's colours and what is round its edge: `at` mm in from it, `wide` mm across. */
export interface PlateStyle { ground: string; ink: string; edge: { colour: string; at: number; wide: number } | null }

const INK = '#141414';
/**
 * How a plate of that age looks: silver on black with its pressed rim before 1973, then white at the front and yellow at the back. The acrylic ones on
 * the prefix registrations have the thin black line round them; the pressed ones before and the printed ones since don't.
 */
export function plateStyle(reg: string, end: PlateEnd): PlateStyle {
  const { kind, year } = readRegistration(reg);
  if (year === null || year < 1973) return { ground: '#121314', ink: '#c3c5c4', edge: { colour: '#b4b7b7', at: 0, wide: 3 } };
  return { ground: end === 'front' ? '#eceae0' : '#e9bf1b', ink: INK, edge: kind === 'prefix' ? { colour: INK, at: 3, wide: 1.6 } : null };
}

/** The outline round `corners`, each rounded one cut from its own distance along both sides and curved between. */
function rounded(corners: readonly Corner[]): Point[] {
  const n = corners.length;
  const length = (i: number): number => Math.hypot(corners[(i + 1) % n][0] - corners[i][0], corners[(i + 1) % n][1] - corners[i][1]);
  // A side shared by two rounded corners is shared out between them, so a narrow character's curves never cross.
  const reach = (i: number, side: number, r: number): number => {
    const other = corners[side === i ? (i + 1) % n : side][2] ?? 0;
    return Math.min(r, (length(side) * r) / (r + other));
  };
  const strokes = corners.flatMap(([x, y, r = 0], i): Stroke[] => {
    if (!r) return [[x, y]];
    const before = (i + n - 1) % n;
    const cut = Math.min(reach(i, before, r), reach(i, i, r));
    const towards = (j: number, side: number, t: number): Point => [x + ((corners[j][0] - x) * t) / length(side), y + ((corners[j][1] - y) * t) / length(side)];
    const [a, b] = [towards(before, before, cut), towards((i + 1) % n, i, cut)];
    const [c, d] = [towards(before, before, cut * 0.45), towards((i + 1) % n, i, cut * 0.45)]; // a quarter circle, on a square corner
    return [a, [c[0], c[1], d[0], d[1], b[0], b[1]]];
  });
  return outline(strokes, 7);
}

/** The characters as corners, from the lettering's width `w`, height `h` and stroke `s`; `k` is how big it is against a car's. A second outline is a hole. */
const CHARACTERS: Record<string, (w: number, h: number, s: number, k: number, serifs: boolean) => Corner[][]> = {
  0: (w, h, s, k) => [box(0, 0, w, h, 17 * k), box(s, s, w - s, h - s, 6 * k)],
  1: (_w, h, s) => [box(0, 0, s, h)],
  2: (w, h, s, k) => [[
    [0, 0], [w, 0], [w, s], [0.29 * w, s, 3 * k], [w, 41 * k, 9 * k], [w, h, 17 * k], [0, h, 17 * k], [0, h - 17 * k], [s, h - 21 * k], [s, h - s, 6 * k], [w - s, h - s, 6 * k],
    [w - s, 47 * k, 5 * k], [0, 19.6 * k, 13 * k],
  ]],
  3: (w, h, s, k) => {
    const half: Corner[] = [
      [0, 17 * k], [s, 21 * k], [s, s, 6 * k], [w - s, s, 6 * k], [w - s, h / 2 - s / 2, 6 * k], [0.45 * w, h / 2 - s / 2],
    ];
    const outside: Corner[] = [[0, h, 17 * k], [w, h, 17 * k], [w, h / 2 + 5 * k, 6 * k], [w - 5 * k, h / 2], [w, h / 2 - 5 * k, 6 * k], [w, 0, 17 * k], [0, 0, 17 * k]];
    return [[...outside, ...half, ...half.map(([x, y, r]): Corner => [x, h - y, r]).reverse()]];
  },
  4: (w, h, s, k) => {
    const [right, bar] = [w - 8 * k, 14.7 * k];
    return [
      [[0, bar], [0, bar + s], [0.47 * w, h], [right, h], [right, bar + s], [w, bar + s], [w, bar], [right, bar], [right, 0], [right - s, 0], [right - s, bar]],
      [[0.31 * w, bar + s], [right - s, bar + s], [right - s, bar + s + (right - s - 0.31 * w) * 1.62]],
    ];
  },
  5: (w, h, s, k) => [[
    [0.165 * w, h], [w, h], [w, h - s], [0.4 * w, h - s], [0.345 * w, 49 * k], [w, 49 * k, 17 * k], [w, 0, 17 * k], [0, 0, 17 * k], [0, 16 * k], [s, 20 * k], [s, s, 6 * k],
    [w - s, s, 6 * k], [w - s, 49 * k - s, 6 * k], [0.29 * w, 49 * k - s, 4 * k], [0.26 * w, 30 * k], [0, 34 * k],
  ]],
  6: (w, h, s, k) => [
    [[0, 0, 17 * k], [0, h, 17 * k], [w, h, 17 * k], [w, h - 17 * k], [w - s, h - 21 * k], [w - s, h - s, 6 * k], [s, h - s, 6 * k], [s, 47 * k], [w, 47 * k, 17 * k], [w, 0, 17 * k]],
    box(s, s, w - s, 47 * k - s, 6 * k),
  ],
  7: (w, h, s) => [[[0, h], [w, h], [w, h - s], [0.5 * w, 0], [0.21 * w, 0], [0.69 * w, h - s], [0, h - s]]],
  8: (w, h, s, k) => [
    [
      [0, h, 17 * k], [w, h, 17 * k], [w, h / 2 + 5 * k, 6 * k], [w - 5 * k, h / 2], [w, h / 2 - 5 * k, 6 * k], [w, 0, 17 * k], [0, 0, 17 * k], [0, h / 2 - 5 * k, 6 * k], [5 * k, h / 2],
      [0, h / 2 + 5 * k, 6 * k],
    ],
    box(s, s, w - s, (h - s) / 2, 6 * k), box(s, (h + s) / 2, w - s, h - s, 6 * k),
  ],
  9: (w, h, s, k, serifs) => CHARACTERS[6](w, h, s, k, serifs).map((o) => o.map(([x, y, r]): Corner => [w - x, h - y, r])),
  A: (w, h, s, k) => [
    [[0, 0], [0.36 * w, h], [0.64 * w, h], [w, 0], [0.72 * w, 0], [0.665 * w, 12.8 * k], [0.335 * w, 12.8 * k], [0.28 * w, 0]],
    [[0.39 * w, 12.8 * k + s], [0.5 * w, 54 * k], [0.61 * w, 12.8 * k + s]],
  ],
  B: (w, h, s, k, serifs) => [
    [
      ...stem(h, s, serifs), [w, h, 17 * k], [w, h / 2 + 5 * k, 6 * k], [w - 5 * k, h / 2], [w, h / 2 - 5 * k, 6 * k], [w, 0, 17 * k],
    ],
    [[bowl(s, serifs), s], [bowl(s, serifs), (h - s) / 2], [w - s, (h - s) / 2, 6 * k], [w - s, s, 6 * k]],
    [[bowl(s, serifs), (h + s) / 2], [bowl(s, serifs), h - s], [w - s, h - s, 6 * k], [w - s, (h + s) / 2, 6 * k]],
  ],
  C: (w, h, s, k) => [[
    [w, h - 17 * k], [w, h, 17 * k], [0, h, 17 * k], [0, 0, 17 * k], [w, 0, 17 * k], [w, 17 * k], [w - s, 21 * k], [w - s, s, 6 * k], [s, s, 6 * k], [s, h - s, 6 * k],
    [w - s, h - s, 6 * k], [w - s, h - 21 * k],
  ]],
  D: (w, h, s, k, serifs) => [
    [...stem(h, s, serifs), [w, h, 17 * k], [w, 0, 17 * k]],
    [[bowl(s, serifs), s], [bowl(s, serifs), h - s], [w - s, h - s, 6 * k], [w - s, s, 6 * k]],
  ],
  E: (w, h, s) => [[
    [0, 0], [0, h], [w, h], [w, h - s], [s, h - s], [s, (h + s) / 2], [0.8 * w, (h + s) / 2], [0.8 * w, (h - s) / 2], [s, (h - s) / 2], [s, s], [w, s], [w, 0],
  ]],
  F: (w, h, s) => [[[0, 0], [0, h], [w, h], [w, h - s], [s, h - s], [s, (h + s) / 2], [0.8 * w, (h + s) / 2], [0.8 * w, (h - s) / 2], [s, (h - s) / 2], [s, 0]]],
  G: (w, h, s, k) => [[
    [w, h - 17 * k], [w, h, 17 * k], [0, h, 17 * k], [0, 0, 17 * k], [w, 0, 17 * k], [w, 37.5 * k], [0.55 * w, 37.5 * k], [0.55 * w, 37.5 * k - s], [w - s, 37.5 * k - s], [w - s, s, 6 * k],
    [s, s, 6 * k], [s, h - s, 6 * k], [w - s, h - s, 6 * k], [w - s, h - 21 * k],
  ]],
  H: (w, h, s) => [[[0, 0], [0, h], [s, h], [s, (h + s) / 2], [w - s, (h + s) / 2], [w - s, h], [w, h], [w, 0], [w - s, 0], [w - s, (h - s) / 2], [s, (h - s) / 2], [s, 0]]],
  J: (w, h, s, k) => [[[w, h], [w, 0, 17 * k], [0, 0, 17 * k], [0, 17 * k], [s, 21 * k], [s, s, 6 * k], [w - s, s, 6 * k], [w - s, h]]],
  K: (w, h, s, k) => [[
    [0, 0], [0, h], [s, h], [s, 46 * k], [w - s - k, 71 * k, 5 * k], [w - s - k, h], [w, h], [w, 68 * k, 7 * k], [0.6 * w, 44 * k], [w, 10 * k, 7 * k], [w, 0], [w - s - k, 0],
    [w - s - k, 7 * k, 5 * k], [0.425 * w, 32 * k], [s, 23 * k], [s, 0],
  ]],
  L: (w, h, s) => [[[0, 0], [0, h], [s, h], [s, s], [w, s], [w, 0]]],
  M: (w, h, s, k) => [[
    [0, 0], [0, h], [0.27 * w, h], [0.5 * w, 45 * k], [0.73 * w, h], [w, h], [w, 0], [w - s, 0], [w - s, 38 * k], [0.61 * w, 18 * k], [0.39 * w, 18 * k], [s, 38 * k], [s, 0],
  ]],
  N: (w, h, s, k) => [[[0, 0], [0, h], [0.28 * w, h], [w - s, 33 * k], [w - s, h], [w, h], [w, 0], [0.72 * w, 0], [s, 46 * k], [s, 0]]],
  O: (w, h, s, k, serifs) => CHARACTERS[0](w, h, s, k, serifs),
  P: (w, h, s, k) => [
    [[0, 0], [0, h], [w, h, 17 * k], [w, 33 * k, 17 * k], [s, 33 * k], [s, 0]],
    [[s, 33 * k + s], [s, h - s], [w - s, h - s, 6 * k], [w - s, 33 * k + s, 6 * k]],
  ],
  R: (w, h, s, k) => [
    [[0, 0], [0, h], [w, h, 17 * k], [w, 33 * k, 17 * k], [0.69 * w, 33 * k], [w, 0], [0.71 * w, 0], [0.4 * w, 33 * k], [s, 33 * k], [s, 0]],
    [[s, 33 * k + s], [s, h - s], [w - s, h - s, 6 * k], [w - s, 33 * k + s, 6 * k]],
  ],
  S: (w, h, s, k) => [[
    [w, h - 17 * k], [w, h, 17 * k], [0, h, 17 * k], [0, 45 * k, 12 * k], [w - s, 27 * k, 5 * k], [w - s, s, 6 * k], [s, s, 6 * k], [s, 21 * k], [0, 17 * k], [0, 0, 17 * k], [w, 0, 17 * k],
    [w, 37 * k, 12 * k], [s, 54 * k, 5 * k], [s, h - s, 6 * k], [w - s, h - s, 6 * k], [w - s, h - 21 * k],
  ]],
  T: (w, h, s) => [[[0, h], [w, h], [w, h - s], [(w + s) / 2, h - s], [(w + s) / 2, 0], [(w - s) / 2, 0], [(w - s) / 2, h - s], [0, h - s]]],
  U: (w, h, s, k) => [[[0, h], [s, h], [s, s, 6 * k], [w - s, s, 6 * k], [w - s, h], [w, h], [w, 0, 17 * k], [0, 0, 17 * k]]],
  V: (w, h, _s, k) => [[[0, h], [0.27 * w, h], [0.5 * w, 30 * k], [0.73 * w, h], [w, h], [0.64 * w, 0], [0.36 * w, 0]]],
  W: (w, h, _s, k, serifs) => {
    const peak: Corner[] = serifs ? [[0.39 * w, 66 * k], [0.61 * w, 66 * k]] : [[0.5 * w, 68 * k]]; // flat since 2001, a point before
    return [[
      [0, h], [0.26 * w, h], [0.33 * w, 36 * k], ...peak, [0.67 * w, 36 * k], [0.74 * w, h], [w, h], [0.913 * w, 0], [0.6 * w, 0], [0.5 * w, 27.5 * k], [0.4 * w, 0], [0.087 * w, 0],
    ]];
  },
  X: (w, h, s, k) => {
    const side = s + 1.5 * k;
    return [[
      [0, h], [side, h], [side, 73 * k, 5 * k], [0.5 * w, 53 * k], [w - side, 73 * k, 5 * k], [w - side, h], [w, h], [w, 69 * k, 7 * k], [0.67 * w, h / 2], [w, 10 * k, 7 * k], [w, 0],
      [w - side, 0], [w - side, 6 * k, 5 * k], [0.5 * w, 26 * k], [side, 6 * k, 5 * k], [side, 0], [0, 0], [0, 10 * k, 7 * k], [0.33 * w, h / 2], [0, 69 * k, 7 * k],
    ]];
  },
  Y: (w, h, s, k) => {
    const side = s + 1.5 * k;
    return [[
      [0, h], [side, h], [side, 72 * k, 5 * k], [0.5 * w, 47 * k], [w - side, 72 * k, 5 * k], [w - side, h], [w, h], [w, 68 * k, 7 * k], [(w + s) / 2, 30 * k], [(w + s) / 2, 0],
      [(w - s) / 2, 0], [(w - s) / 2, 30 * k], [0, 68 * k, 7 * k],
    ]];
  },
};

function box(x0: number, y0: number, x1: number, y1: number, r = 0): Corner[] {
  return [[x0, y0, r], [x0, y1, r], [x1, y1, r], [x1, y0, r]];
}
/** The left side of a B or a D: straight, or since 2001 set in between two little serifs, which moves its bowls in as far. */
function stem(h: number, s: number, serifs: boolean): Corner[] {
  return serifs ? [[0, 0], [0, s], [4.5, s], [4.5, h - s], [0, h - s], [0, h]] : [[0, 0], [0, h]];
}
const bowl = (s: number, serifs: boolean): number => (serifs ? s + 4.5 : s);

/** One character of a size, its left edge at 0 and its foot at 0: its outlines and its width. One not drawn here (I, Q and Z are never issued) throws. */
export function plateCharacter(character: string, size: Lettering): { wide: number; outlines: Point[][] } {
  if (!Object.hasOwn(CHARACTERS, character)) throw new RangeError(`no ${character} is drawn for a number plate: add it to CHARACTERS in numberPlateFace.ts`);
  const corners = CHARACTERS[character](size.wide, size.tall, size.stroke, size.tall / 79, size.serifs);
  return { wide: character === '1' ? size.stroke : size.wide, outlines: corners.map(rounded) };
}

/** A character on a plate: its outlines and where it begins and ends across it, in mm from the plate's middle. */
export interface PlacedCharacter { character: string; from: number; to: number; outlines: Point[][] }

/** A registration's characters on a plate of a shape, its groups on one line or one over the other, all of it on the plate's middle. */
export function plateLetters(reg: string, shape: PlateShape): PlacedCharacter[] {
  const { kind, groups } = readRegistration(reg);
  const size: Lettering = shape === 'bike' ? LETTERING.bike : kind === 'current' ? LETTERING.current : LETTERING.old;
  const twoLines = PLATE_SIZES[shape].lines === 2;
  const lines = twoLines ? groups : [groups.join(' ')];
  return lines.flatMap((line, i) => {
    let x = 0;
    const placed: PlacedCharacter[] = [];
    for (const character of line) {
      if (character === ' ') {
        x += size.group - size.gap; // the gap after the last one is already in
        continue;
      }
      const { wide, outlines } = plateCharacter(character, size);
      placed.push({ character, from: x, to: x + wide, outlines });
      x += wide + size.gap;
    }
    const middle = (x - size.gap) / 2;
    const foot = twoLines ? (i ? -size.line / 2 - size.tall : size.line / 2) : -size.tall / 2;
    return placed.map(({ character, from, to, outlines }) => ({
      character, from: from - middle, to: to - middle, outlines: outlines.map((o) => o.map(([px, py]): Point => [px + from - middle, py + foot])),
    }));
  });
}

/**
 * Where a plate's two screws are and how wide their heads, in mm from its middle: in the margin over the characters, each over the gap nearest its
 * quarter of the plate, as they are drilled clear of the characters.
 */
export function plateScrews(reg: string, shape: PlateShape): { x: number; y: number; wide: number }[] {
  const { wide, high, lines } = PLATE_SIZES[shape];
  const letters = plateLetters(reg, shape);
  const top = letters.slice(0, lines === 2 ? readRegistration(reg).groups[0].length : letters.length);
  const gaps = top.slice(1).map((c, i) => (top[i].to + c.from) / 2);
  const nearest = (x: number): number => gaps.reduce((best, g) => (Math.abs(g - x) < Math.abs(best - x) ? g : best));
  return [-0.29, 0.29].map((at) => ({ x: nearest(at * wide), y: high / 2 - (lines === 1 ? 9.7 : 8.4), wide: lines === 1 ? 8.4 : 6.6 }));
}

/** The small print along the foot of a plate made up at a garage: who made it, and the standard's mark. Pressed ones, up to 1983, have none. */
const MAKER = 'HOLLIS MOTORS';

/** Draws a plate's face over a canvas `w` px wide: the ground, what is round its edge, the characters, years of dirt, and its screws if it has no real ones. */
export function paintPlate(ctx: CanvasRenderingContext2D, w: number, reg: string, end: PlateEnd, shape: PlateShape, screws = false): void {
  const { wide, high, round } = PLATE_SIZES[shape];
  const { ground, ink, edge } = plateStyle(reg, end);
  const { kind, year } = readRegistration(reg);
  const pressed = year === null || year < 1973;
  const scale = w / wide;
  const fill = (outlines: readonly (readonly Point[])[], colour: string, down = 0): void => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (const points of outlines) {
      points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x + wide / 2) * scale, (high / 2 - y + down) * scale));
      ctx.closePath();
    }
    ctx.fill('evenodd');
  };
  const rim = (at: number): Point[] => rounded(box(at - wide / 2, at - high / 2, wide / 2 - at, high / 2 - at, Math.max(1, round - at)));
  const letters = plateLetters(reg, shape);
  const holes = plateScrews(reg, shape);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, high * scale);
  if (edge) fill([edge.at ? rim(edge.at) : box(-wide / 2, -high / 2, wide / 2, high / 2).map(([x, y]): Point => [x, y]), rim(edge.at + edge.wide)], edge.colour);
  for (const { outlines } of letters) {
    if (pressed) { // its characters stand up off it: lit along the top, in shade along the foot
      fill(outlines, '#4d5050', 1.5);
      fill(outlines, '#f0f1ef', -0.8);
    }
    fill(outlines, ink);
  }
  if (kind === 'prefix' || kind === 'current') {
    ctx.fillStyle = ink;
    ctx.font = `600 ${3.6 * scale}px sans-serif`;
    ctx.textBaseline = 'middle';
    const line = (high - 7.6) * scale;
    ctx.textAlign = 'center';
    ctx.fillText(MAKER, w / 2, line);
    ctx.textAlign = 'right';
    ctx.fillText(kind === 'current' ? 'BS AU 145d' : 'BS AU 145a', (wide - 14) * scale, line);
  }
  // The dirt that never washes off: along the foot, where the spray dries, and run down from each screw. An old plate has more of it.
  const old = kind === 'current' ? 0.4 : kind === 'prefix' ? 0.7 : 1;
  const stain = ctx.createLinearGradient(0, high * scale, 0, high * 0.6 * scale);
  stain.addColorStop(0, `rgba(84, 66, 40, ${0.34 * old})`);
  stain.addColorStop(1, 'rgba(84, 66, 40, 0)');
  ctx.fillStyle = stain;
  ctx.fillRect(0, high * 0.6 * scale, w, high * 0.4 * scale);
  for (const { x, y, wide: d } of holes) {
    const run = ctx.createLinearGradient(0, (high / 2 - y) * scale, 0, (high / 2 - y + 24) * scale);
    run.addColorStop(0, `rgba(96, 58, 28, ${0.5 * old})`);
    run.addColorStop(1, 'rgba(96, 58, 28, 0)');
    ctx.fillStyle = run;
    ctx.fillRect((x + wide / 2 - d * 0.3) * scale, (high / 2 - y) * scale, d * 0.6 * scale, 24 * scale);
    if (!screws) continue;
    const disc = (r: number, up: number): Point[] => Array.from({ length: 16 }, (_, i): Point => [x + r * Math.cos((i * Math.PI) / 8), y + up + r * Math.sin((i * Math.PI) / 8)]);
    fill([disc(d / 2, 0)], '#6f716f'); // its edge in shade, its head lit from above
    fill([disc(d * 0.38, d * 0.06)], '#a9aba9');
  }
}
