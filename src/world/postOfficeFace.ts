// The village's post office signs as shapes (#1544), in their own metres about the middle of each, y up: the panel's outline, a coiled post horn of our own over POST OFFICE, and
// the letters as the lines down the middle of their strokes. No real post office's mark, crown or lettering is copied. postOfficeFace is painted by shopFrontTextures.ts and
// cut out by shopFrontProps.ts. Pure: no Three.js, no DOM.

export type Point = readonly [number, number];

/** Of a capital's height: how thick a letter's stroke is, and the space between two letters. */
export const LETTER = { stroke: 0.2, gap: 0.15 };

/** Points round an ellipse about (cx, cy) from one angle to another, in degrees, anticlockwise if it goes up. */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 14): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

/** The letters the signs need, a capital 1 tall from the line it stands on: how wide each is, and its strokes' middles. */
const LETTERS: Record<string, { w: number, lines: readonly (readonly Point[])[] }> = {
  P: { w: 0.66, lines: [[[0.1, 0], [0.1, 1]], [[0, 0.9], [0.34, 0.9], ...arc(0.34, 0.68, 0.22, 0.22, 90, -90, 10), [0.1, 0.46]]] },
  O: { w: 0.78, lines: [arc(0.39, 0.5, 0.29, 0.4, 0, 368, 26)] },
  S: { w: 0.68, lines: [[...arc(0.34, 0.7, 0.24, 0.2, 22, 270), ...arc(0.34, 0.3, 0.24, 0.2, 90, -158).slice(1)]] },
  T: { w: 0.7, lines: [[[0, 0.9], [0.7, 0.9]], [[0.35, 0], [0.35, 0.9]]] },
  F: { w: 0.58, lines: [[[0.1, 0], [0.1, 1]], [[0, 0.9], [0.58, 0.9]], [[0.1, 0.49], [0.5, 0.49]]] },
  I: { w: 0.2, lines: [[[0.1, 0], [0.1, 1]]] },
  C: { w: 0.68, lines: [arc(0.39, 0.5, 0.29, 0.4, 46, 314, 22)] },
  E: { w: 0.6, lines: [[[0.1, 0], [0.1, 1]], [[0, 0.9], [0.59, 0.9]], [[0.1, 0.5], [0.52, 0.5]], [[0, 0.1], [0.6, 0.1]]] },
};

/** How wide a word is, in capitals' heights. */
export function wordWide(text: string): number {
  return [...text].reduce((w, c) => {
    const letter = LETTERS[c];
    if (!letter) throw new RangeError(`no ${c} is drawn for the post office's signs: add it to LETTERS in postOfficeFace.ts`);
    return w + letter.w + LETTER.gap;
  }, -LETTER.gap);
}

/** A word on a sign: its capitals' height, the middle of it along, and the line it stands on. */
export interface FaceWord { text: string; cap: number; x: number; foot: number }

/** A word's strokes in the sign's metres, each line `cap * LETTER.stroke` thick. */
export function wordLines({ text, cap, x, foot }: FaceWord): Point[][] {
  let from = x - (wordWide(text) * cap) / 2;
  return [...text].flatMap((c) => {
    const { w, lines } = LETTERS[c];
    const at = from;
    from += (w + LETTER.gap) * cap;
    return lines.map((l) => l.map(([px, py]): Point => [at + px * cap, foot + py * cap]));
  });
}

/** A sign of the post office's: its size, how far its top rises in the middle, its corners, its horn's middle and width, and its words. */
export interface OfficeFace { w: number; h: number; rise: number; round: number; line: number; horn: { x: number, y: number, wide: number }; words: readonly FaceWord[] }

/** The panel that hangs over the street, on both its sides, between the 550 by 700 mm and the 900 by 500 mm real ones are made at. */
export const HANGING_FACE: OfficeFace = {
  w: 0.68, h: 0.88, rise: 0.07, round: 0.05, line: 0.035, horn: { x: -0.01, y: 0.182, wide: 0.38 }, words: [{ text: 'POST', cap: 0.166, x: 0, foot: -0.155 }, { text: 'OFFICE', cap: 0.131, x: 0, foot: -0.345 }],
};

/** The panel on the end of the shop's name board, and over the counter inside. */
export const BOARD_FACE: OfficeFace = {
  w: 1.62, h: 0.62, rise: 0, round: 0.03, line: 0.035, horn: { x: -0.46, y: 0, wide: 0.52 }, words: [{ text: 'POST', cap: 0.19, x: 0.25, foot: 0.03 }, { text: 'OFFICE', cap: 0.19, x: 0.25, foot: -0.22 }],
};

/** A panel's edge `inset` m in from where it is cut, anticlockwise from its foot's left. */
export function officeOutline({ w, h, rise, round }: OfficeFace, inset = 0): Point[] {
  const [x, y] = [w / 2 - inset, h / 2 - inset];
  const r = Math.max(0.004, round - inset);
  const shoulder = y - rise;
  const top = rise ? Array.from({ length: 11 }, (_, i): Point => { const t = 1 - i / 5; return [t * (x - r), shoulder + rise * (1 - t * t)]; }) : [];
  return [
    ...arc(-x + r, -y + r, r, r, 180, 270, 4), ...arc(x - r, -y + r, r, r, 270, 360, 4), ...arc(x - r, shoulder - r, r, r, 0, 90, 4), ...top.slice(1, -1), ...arc(-x + r, shoulder - r, r, r, 90, 180, 4),
  ];
}

/** Our post horn, 1 across about its middle: a tube from its mouthpiece at the left once round a coil and out to a bell at the right, its middle line with its half width at each point. */
function hornLine(): Array<{ x: number, y: number, half: number }> {
  const out: Array<{ x: number, y: number, half: number }> = [];
  const coil = { x: -0.04, y: -0.03, r: 0.225 };
  out.push({ x: -0.5, y: 0.2, half: 0.042 }, { x: -0.475, y: 0.2, half: 0.04 }, { x: -0.44, y: 0.199, half: 0.016 });
  for (let i = 0; i <= 5; i++) out.push({ x: -0.4 + (0.36 * i) / 5, y: 0.198 - 0.003 * (i / 5), half: 0.018 + 0.004 * (i / 5) });
  for (let i = 1; i <= 34; i++) { // once round, clockwise from its top, and opening out to pass over where it began
    const t = i / 34;
    const a = Math.PI / 2 - t * 2 * Math.PI;
    const r = coil.r + 0.062 * t * t;
    out.push({ x: coil.x + Math.cos(a) * r, y: coil.y + Math.sin(a) * r, half: 0.022 + 0.014 * t });
  }
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    out.push({ x: coil.x + 0.54 * t, y: coil.y + coil.r + 0.062 + 0.012 * t, half: 0.036 + 0.02 * t + 0.105 * Math.pow(t, 5) });
  }
  return out;
}

/** The horn on a sign as pieces of its tube, in the order they are painted, each a little into the next: `over` is where it passes over itself, and shows an edge. */
export function hornPieces({ horn }: OfficeFace): Array<{ points: Point[], over: boolean }> {
  const line = hornLine();
  const at = (p: { x: number, y: number }): Point => [horn.x + p.x * horn.wide, horn.y + (p.y - 0.03) * horn.wide];
  return line.slice(1).map((q, i) => {
    const p = line[i];
    const long = Math.hypot(q.x - p.x, q.y - p.y);
    const [tx, ty] = [(q.x - p.x) / long, (q.y - p.y) / long];
    const lap = i < line.length - 2 ? 0.006 : 0;
    const e = { x: q.x + tx * lap, y: q.y + ty * lap };
    return { points: [at({ x: p.x - ty * p.half, y: p.y + tx * p.half }), at({ x: e.x - ty * q.half, y: e.y + tx * q.half }), at({ x: e.x + ty * q.half, y: e.y - tx * q.half }), at({ x: p.x + ty * p.half, y: p.y - tx * p.half })], over: i > 34 };
  });
}
