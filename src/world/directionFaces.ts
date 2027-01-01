// What a direction sign says and how its face is laid out (#1532), pure: the advance sign before a turning, the flags across from it and the flag at the
// turning itself, in the sign's own metres with y up from the board's foot. The colours and the layout are the Traffic Signs Manual's, chapter 7: a primary
// route's sign is dark green with a white border, white place names and its number in yellow; a turning off it that isn't a primary route is a thinner arm
// with its place on a white panel in black (3.2.3); a flag takes the colour of the road it points along (3.2.7), so the village's is white with a black border.
//
// Sizes hang on `sw`, the letters' stroke width, as the manual's do: small letters are 4 of them tall, capitals 5.6, a primary route's arm is 6 wide and an
// unnumbered road's 2.5. The letters are drawn here after the Transport typeface, whose files aren't free to use, in its medium weight for
// light letters on green and its heavy one for black on white, as the real signs have them: only the ones the farm's
// signs need, each as the line down the middle of its stroke, so a new name's letter is added to `LETTERS`.

type Point = readonly [number, number];
/** A letter: how wide it is, its strokes' middles from the line it stands on, and how far down and up it goes, all in stroke widths. */
interface Letter { wide: number; low: number; high: number; strokes: Point[][] }

/** Part of an ellipse round (cx, cy) from angle `a` to `b` in degrees, anticlockwise from +x if `b` is the greater. */
const arc = (cx: number, cy: number, rx: number, ry: number, a: number, b: number, n = 18): Point[] =>
  Array.from({ length: n + 1 }, (_, i): Point => {
    const t = ((a + ((b - a) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });
/** A curve from `p` to `s`, drawn towards `q` and `r`. */
const curve = (p: Point, q: Point, r: Point, s: Point, n = 14): Point[] =>
  Array.from({ length: n + 1 }, (_, i): Point => {
    const t = i / n;
    const u = 1 - t;
    const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [a * p[0] + b * q[0] + c * r[0] + d * s[0], a * p[1] + b * q[1] + c * r[1] + d * s[1]];
  });

export const CAPITAL = 5.6; // a capital's height, and a figure's, in stroke widths
export const SMALL = 4; // a small letter's
const PAST = 0.8; // a slanted or straight stroke runs this far past the letter's foot and head, where it is cut off square

const stem = (x: number, high: number): Point[] => [[x, -PAST], [x, high + PAST]];
const capital = (wide: number, ...strokes: Point[][]): Letter => ({ wide, low: 0, high: CAPITAL, strokes });
const small = (wide: number, high: number, ...strokes: Point[][]): Letter => ({ wide, low: 0, high, strokes });

const LETTERS: Record<string, Letter> = {
  A: capital(4.9, [[0.27, -PAST], [2.42, 6.4]], [[4.63, -PAST], [2.48, 6.4]], [[1.2, 1.75], [3.7, 1.75]]),
  B: capital(4.2, stem(0.5, CAPITAL), [[0, 5.1], [2.2, 5.1], ...arc(2.2, 4.05, 1.1, 1.05, 90, -90), [0.5, 3]], [[0.5, 3], [2.3, 3], ...arc(2.3, 1.75, 1.4, 1.25, 90, -90), [0, 0.5]]),
  C: capital(4.4, arc(2.6, 2.8, 2.1, 2.3, 44, 316, 30)),
  E: capital(4, stem(0.5, CAPITAL), [[0, 5.1], [4, 5.1]], [[0.5, 2.9], [3.6, 2.9]], [[0, 0.5], [4, 0.5]]),
  F: capital(3.8, stem(0.5, CAPITAL), [[0, 5.1], [3.8, 5.1]], [[0.5, 2.8], [3.4, 2.8]]),
  G: capital(4.8, [...arc(2.6, 2.8, 2.1, 2.3, 44, 320, 30), [4.3, 1.3], [4.3, 2.6], [2.7, 2.6]]),
  I: capital(1, stem(0.5, CAPITAL)),
  K: capital(4.7, stem(0.5, CAPITAL), [[4.6, 6.4], [0.9, 2.2]], [[1.95, 3.3], [4.75, -PAST]]),
  L: capital(3.7, stem(0.5, CAPITAL), [[0, 0.5], [3.7, 0.5]]),
  M: capital(5.6, stem(0.5, CAPITAL), stem(5.1, CAPITAL), [[0.3, 6.3], [2.8, 1.6], [5.3, 6.3]]),
  N: capital(4.7, stem(0.5, CAPITAL), stem(4.2, CAPITAL), [[0.2, 6.2], [4.5, -0.6]]),
  P: capital(4, stem(0.5, CAPITAL), [[0, 5.1], [2.15, 5.1], ...arc(2.15, 3.75, 1.35, 1.35, 90, -90), [0.5, 2.4]]),
  S: capital(4, [...arc(2, 4.05, 1.4, 1.05, 25, 270), ...arc(2, 1.75, 1.5, 1.25, 90, -155)]),
  T: capital(4.2, [[0, 5.1], [4.2, 5.1]], [[2.1, -PAST], [2.1, 5.1]]),
  D: capital(4.6, stem(0.5, CAPITAL), [[0, 5.1], [1.9, 5.1], ...arc(1.9, 2.8, 2.2, 2.3, 90, -90), [0, 0.5]]),
  H: capital(4.7, stem(0.5, CAPITAL), stem(4.2, CAPITAL), [[0.5, 2.9], [4.2, 2.9]]),
  O: capital(5.4, arc(2.7, 2.8, 2.2, 2.3, 0, 372, 33)),
  R: capital(4.3, stem(0.5, CAPITAL), [[0, 5.1], [2.15, 5.1], ...arc(2.15, 3.75, 1.35, 1.35, 90, -90), [0.5, 2.4]], [[2.1, 2.4], [4, -PAST]]),
  U: capital(4.6, [[0.5, 6.4], ...arc(2.3, 2.2, 1.8, 1.7, 180, 360), [4.1, 6.4]]),
  V: capital(4.8, [[0.27, 6.4], [2.4, -0.3], [4.53, 6.4]]),
  W: capital(6.8, [[0.25, 6.4], [1.85, -0.3], [3.4, 6], [4.95, -0.3], [6.55, 6.4]]),
  Y: capital(4.6, [[0.25, 6.4], [2.3, 2.5], [4.35, 6.4]], [[2.3, 2.9], [2.3, -PAST]]),
  a: small(3.8, SMALL, [...arc(1.9, 2.4, 1.4, 1.1, 145, 0), [3.3, -PAST]], arc(1.9, 1.35, 1.4, 0.85, 0, 372, 33)),
  b: small(4.1, CAPITAL, stem(0.5, CAPITAL), arc(2.05, 2, 1.55, 1.5, 0, 372, 33)),
  c: small(3.5, SMALL, arc(2, 2, 1.5, 1.5, 48, 312, 26)),
  d: small(4.1, CAPITAL, stem(3.6, CAPITAL), arc(2.05, 2, 1.55, 1.5, 180, 552, 33)),
  e: small(4, SMALL, [[0.6, 2], [3.5, 2], ...arc(2, 2, 1.5, 1.5, 0, 318, 30)]),
  g: { wide: 4.1, low: -1.7, high: SMALL, strokes: [arc(2.05, 2, 1.55, 1.5, 180, 552, 33), [[3.6, 4.8], [3.6, -0.1], ...arc(2.1, -0.1, 1.5, 1.1, 0, -150)]] },
  h: small(3.8, CAPITAL, stem(0.5, CAPITAL), [...arc(1.9, 2.3, 1.4, 1.2, 180, 0), [3.3, -PAST]]),
  i: small(1, 5.7, [[0.5, -PAST], [0.5, SMALL]], [[0.5, 4.75], [0.5, 5.75]]),
  k: small(3.8, CAPITAL, stem(0.5, CAPITAL), [[3.7, 4.7], [0.8, 1.5]], [[1.7, 2.4], [3.9, -PAST]]),
  l: small(1.8, CAPITAL, [[0.5, 6.4], ...curve([0.5, 1.6], [0.5, 0.8], [0.8, 0.5], [1.8, 0.5])]),
  m: small(6.2, SMALL, stem(0.5, SMALL), [...arc(1.8, 2.3, 1.3, 1.2, 180, 0), [3.1, -PAST]], [...arc(4.4, 2.3, 1.3, 1.2, 180, 0), [5.7, -PAST]]),
  n: small(3.8, SMALL, stem(0.5, SMALL), [...arc(1.9, 2.3, 1.4, 1.2, 180, 0), [3.3, -PAST]]),
  o: small(4, SMALL, arc(2, 2, 1.5, 1.5, 0, 372, 33)),
  p: { wide: 4.1, low: -1.7, high: SMALL, strokes: [[[0.5, -2.5], [0.5, 4.8]], arc(2.05, 2, 1.55, 1.5, 0, 372, 33)] },
  r: small(2.5, SMALL, stem(0.5, SMALL), curve([0.5, 2], [0.6, 3], [1.3, 3.5], [2.5, 3.45])),
  s: small(3.3, SMALL, [...arc(1.65, 2.75, 1.1, 0.75, 25, 270), ...arc(1.65, 1.25, 1.15, 0.75, 90, -155)]),
  t: small(2.5, 5.2, [[1, 6], ...curve([1, 1.6], [1, 0.8], [1.3, 0.5], [2.5, 0.5])], [[0, 3.5], [2.4, 3.5]]),
  u: small(3.8, SMALL, [[0.5, 4.8], ...arc(1.9, 1.7, 1.4, 1.2, 180, 360)], stem(3.3, SMALL)),
  w: small(5.7, SMALL, [[0.25, 4.8], [1.65, -0.4], [2.85, 4.4], [4.05, -0.4], [5.45, 4.8]]),
  y: { wide: 4, low: -1.7, high: SMALL, strokes: [[[0.25, 4.8], [2.1, 0.1]], [[3.8, 4.8], ...curve([1.85, -0.45], [1.6, -1.05], [1.2, -1.2], [0.4, -1.2])]] },
  0: capital(4, arc(2, 2.8, 1.5, 2.3, 0, 372, 33)),
  1: capital(2.1, [[1.6, -PAST], [1.6, 6.4]], [[0, 4.1], [1.6, 5.3]]),
  2: capital(3.9, [...arc(1.85, 3.95, 1.35, 1.15, 165, -35), [0.6, 0.5]], [[0, 0.5], [3.9, 0.5]]),
  3: capital(3.9, [...arc(1.85, 4.05, 1.3, 1.05, 155, -90), ...arc(1.85, 1.75, 1.5, 1.25, 90, -150)]),
  4: capital(4.2, [[2.95, -PAST], [2.95, 5.1], [0.7, 1.7], [4.2, 1.7]]),
  5: capital(3.9, [[3.5, 5.1], [0.85, 5.1], [0.6, 2.8], ...arc(1.85, 1.95, 1.5, 1.45, 125, -150)]),
  6: capital(4, [...curve([3.3, 5.05], [1.6, 5.25], [0.5, 3.9], [0.5, 1.9]), ...arc(2, 1.9, 1.5, 1.4, 180, 552, 33)]),
  7: capital(3.9, [[0, 5.1], [3.45, 5.1], [1.1, -PAST]]),
  8: capital(4, arc(2, 4.1, 1.25, 1, 0, 372, 33), arc(2, 1.75, 1.5, 1.25, 0, 372, 33)),
  9: capital(4, arc(2, 3.7, 1.5, 1.4, 0, 372, 33), curve([3.5, 3.7], [3.5, 1.7], [2.4, 0.35], [0.7, 0.55])),
};
/** A point, as in 0.5. */
LETTERS['.'] = { wide: 1, low: 0, high: 1, strokes: [[[0, 0.5], [1, 0.5]]] };
const HEAVY = 1.28; // the stroke of black letters on white, to light ones on green
const NOSE = 0.42; // how far a flag's point stands out, of its height
const GAP = 0.85; // between two letters
const SPACE = 2.2; // between two words

function letterOf(c: string): Letter {
  const letter = LETTERS[c];
  if (!letter) throw new RangeError(`no ${c} is drawn for a direction sign: add it to LETTERS in directionFaces.ts`);
  return letter;
}

/** How wide `text` is, in stroke widths. */
export const wordsWide = (text: string): number =>
  text.split(' ').map((w) => [...w].reduce((sum, c) => sum + letterOf(c).wide + GAP, -GAP)).reduce((a, b) => a + b + SPACE);

/** Where a point is on a sign, in metres: x from its left as it is read, y up from its foot. */
export interface FaceText { text: string; x: number; y: number; sw: number; colour: string }
export interface FacePanel { x: number; y: number; w: number; h: number; fill: string; border: string; line: number; round: number }
export interface FaceArm { points: Point[]; colour: string }

/** A sign's board and what is on it. `end` is the side a flag's point is on, as it is read. */
export interface SignFace {
  id: string;
  w: number;
  h: number;
  end: 'left' | 'right' | null;
  ground: string;
  border: string;
  line: number; // the border's width
  round: number; // its corners'
  texts: FaceText[];
  panels: FacePanel[];
  arms: FaceArm[];
}

const GREEN = '#0d5138';
const WHITE = '#f6f6f1';
const YELLOW = '#f5c81c';
const BLACK = '#111111';

/** The side something lies on, to who is reading. */
export type Side = 'left' | 'right';

/** A primary route's advance sign before a turning: the road's number and the next town over the arrow ahead, and a thinner arm to `place` on its `side`. */
export function advanceFace(id: string, { number, town, place, side, sw = 0.03 }: { number: string, town: string, place: string, side: Side, sw?: number }): SignFace {
  const words = place.split(' ');
  const pad = 2.5;
  const panelW = Math.max(...words.map(wordsWide)) + 2 * pad;
  const panelH = words.length * 7.6 + 2 * pad;
  const aheadW = Math.max(wordsWide(town), wordsWide(number) + 5);
  const margin = 4.5;
  const w = margin + aheadW / 2 + 3 + 3 + panelW + margin;
  const ahead = margin + aheadW / 2; // the arrow ahead's middle, from the side away from the turning
  const branch = 15; // the turning's arm, its middle up from the foot
  const point = branch + 1.25 + 2 + panelH + 2.5; // the arrow's tip
  const h = point + 2.5 + 8.6 + 2.6 + CAPITAL + margin;
  const X = (u: number): number => (side === 'right' ? u : w - u) * sw; // `u` stroke widths in from the side away from the turning
  const face: SignFace = { id, w: w * sw, h: h * sw, end: null, ground: GREEN, border: WHITE, line: 1.5 * sw, round: 3.5 * sw, texts: [], panels: [], arms: [] };
  const poly = (points: Point[]): void => void face.arms.push({ colour: WHITE, points: points.map(([u, v]): Point => [X(u), v * sw]) });
  poly([[ahead - 3, margin], [ahead - 3, point - 4], [ahead, point], [ahead + 3, point - 4], [ahead + 3, margin]]);
  const tip = ahead + 6 + panelW * 0.67; // two thirds of the way along the name (5.3.4)
  poly([[ahead + 2, branch - 1.25], [tip - 1.7, branch - 1.25], [tip, branch], [tip - 1.7, branch + 1.25], [ahead + 2, branch + 1.25]]);
  // The village on its white panel, over its arm.
  const [px0, px1] = [X(ahead + 6), X(ahead + 6 + panelW)];
  const panelFoot = branch + 1.25 + 2;
  face.panels.push({ x: Math.min(px0, px1), y: panelFoot * sw, w: panelW * sw, h: panelH * sw, fill: WHITE, border: WHITE, line: 0, round: 1.5 * sw });
  words.forEach((text, i) => face.texts.push({ text, x: Math.min(px0, px1) + pad * sw, y: (panelFoot + pad + 1 + (words.length - 1 - i) * 7.6) * sw, sw, colour: BLACK }));
  // The number in its box and the town over it, both in the middle over the arrow.
  const boxW = wordsWide(number) + 5;
  const boxFoot = point + 2.5;
  face.panels.push({ x: X(ahead) - (boxW / 2) * sw, y: boxFoot * sw, w: boxW * sw, h: 8.6 * sw, fill: GREEN, border: WHITE, line: 0.6 * sw, round: 1.5 * sw });
  face.texts.push({ text: number, x: X(ahead) - (wordsWide(number) / 2) * sw, y: (boxFoot + 1.5) * sw, sw, colour: YELLOW });
  face.texts.push({ text: town, x: X(ahead) - (wordsWide(town) / 2) * sw, y: (boxFoot + 8.6 + 2.6) * sw, sw, colour: WHITE });
  return face;
}

/** A flag, pointed at its `end`: a primary route's green one with its number, the place and the miles to it, or a white one with the place alone. */
export function flagFace(id: string, { end, place, number = null, sw }: { end: Side, place: string, number?: string | null, sw: number }): SignFace {
  const [name, miles] = number ? [place.replace(/ \d+$/, ''), /\d+$/.exec(place)?.[0] ?? null] : [place, null];
  const parts: Array<{ text: string, colour: string }> = [{ text: name, colour: number ? WHITE : BLACK }];
  if (miles) parts.push({ text: miles, colour: WHITE });
  if (number) parts.unshift({ text: number, colour: YELLOW });
  const between = 4;
  const h = 12.6;
  const nose = h * NOSE;
  const margin = 4;
  const long = parts.reduce((sum, p) => sum + wordsWide(p.text) + between, -between);
  const w = margin + long + 2 + nose;
  const face: SignFace = {
    id, w: w * sw, h: h * sw, end, ground: number ? GREEN : WHITE, border: number ? WHITE : BLACK, line: (number ? 1.1 : 0.9) * sw, round: 1.6 * sw, texts: [], panels: [], arms: [],
  };
  let x = end === 'right' ? margin : nose + 2;
  for (const p of parts) {
    face.texts.push({ text: p.text, x: x * sw, y: ((h - CAPITAL) / 2 + 0.45) * sw, sw, colour: p.colour });
    x += wordsWide(p.text) + between;
  }
  return face;
}

/** A board's outline `inset` m in from its edge, anticlockwise from its foot, its corners rounded: where a sign is cut, and where its border runs. */
export function plateOutline({ w, h, end, round }: Pick<SignFace, 'w' | 'h' | 'end' | 'round'>, inset = 0): Point[] {
  const nose = h * NOSE;
  const edge: Point[] = end === 'right' ? [[0, 0], [w - nose, 0], [w, h / 2], [w - nose, h], [0, h]] : end === 'left' ? [[nose, 0], [w, 0], [w, h], [nose, h], [0, h / 2]] : [[0, 0], [w, 0], [w, h], [0, h]];
  // Each side moved in by `inset`, and its corners where it meets the next.
  const sides = edge.map((p, i) => {
    const q = edge[(i + 1) % edge.length];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [ux, uy] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    return { x: p[0] - uy * inset, y: p[1] + ux * inset, ux, uy };
  });
  const corners = sides.map((m, i): Point => {
    const k = sides[(i + sides.length - 1) % sides.length];
    const t = ((m.x - k.x) * m.uy - (m.y - k.y) * m.ux) / (k.ux * m.uy - k.uy * m.ux);
    return [k.x + k.ux * t, k.y + k.uy * t];
  });
  const radius = Math.max(0.001, round - inset);
  return corners.flatMap((p, i) => {
    const [before, after] = [corners[(i + corners.length - 1) % corners.length], corners[(i + 1) % corners.length]];
    const unit = (q: Point): Point => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
    const [u, v] = [unit(before), unit(after)];
    const half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2;
    const back = radius / Math.tan(half);
    const [a, c]: [Point, Point] = [[p[0] + u[0] * back, p[1] + u[1] * back], [p[0] + v[0] * back, p[1] + v[1] * back]];
    return Array.from({ length: 5 }, (_, k): Point => {
      const s = k / 4;
      const [m, n, o] = [(1 - s) ** 2, 2 * s * (1 - s), s * s];
      return [m * a[0] + n * p[0] + o * c[0], m * a[1] + n * p[1] + o * c[1]];
    });
  });
}

/** Paints a face on a canvas with its top left corner at (`left`, `top`), `scale` px to a metre. Past its edge its own border's colour runs on `bleed` px, so no other face shows at its edge from afar. */
export function paintFace(ctx: CanvasRenderingContext2D, face: SignFace, left: number, top: number, scale: number, bleed: number): void {
  const px = (x: number): number => left + x * scale;
  const py = (y: number): number => top + (face.h - y) * scale;
  const fill = (points: readonly Point[], colour: string): void => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = face.border;
  ctx.fillRect(left - bleed, top - bleed, face.w * scale + 2 * bleed, face.h * scale + 2 * bleed);
  fill(plateOutline(face, face.line), face.ground);
  for (const a of face.arms) fill(a.points, a.colour);
  for (const p of face.panels) {
    const move = ([x, y]: Point): Point => [x + p.x, y + p.y];
    const board = { w: p.w, h: p.h, end: null, round: p.round };
    fill(plateOutline(board).map(move), p.border);
    if (p.line) fill(plateOutline(board, p.line).map(move), p.fill);
  }
  paintWords(ctx, face.texts, px, py, scale);
}

/** Paints words on a canvas, `px` and `py` giving where a point of the sign is on it and `scale` px to a metre: black ones heavy, the rest medium. */
export function paintWords(ctx: CanvasRenderingContext2D, texts: readonly FaceText[], px: (x: number) => number, py: (y: number) => number, scale: number): void {
  for (const t of texts) {
    let x = t.x;
    ctx.strokeStyle = t.colour;
    const thick = t.colour === BLACK ? HEAVY : 1;
    const over = ((thick - 1) / 2) * t.sw * scale; // what a heavier stroke adds outside the letter
    ctx.lineWidth = thick * t.sw * scale;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';
    for (const c of t.text) {
      if (c === ' ') {
        x += (SPACE - GAP) * t.sw;
        continue;
      }
      const letter = letterOf(c);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px(x) - 1 - over, py(t.y + letter.high * t.sw) - over, letter.wide * t.sw * scale + 2 * (1 + over), (letter.high - letter.low) * t.sw * scale + 2 * over);
      ctx.clip();
      ctx.beginPath();
      for (const s of letter.strokes) s.forEach(([u, v], i) => (i ? ctx.lineTo(px(x + u * t.sw), py(t.y + v * t.sw)) : ctx.moveTo(px(x + u * t.sw), py(t.y + v * t.sw))));
      ctx.stroke();
      ctx.restore();
      x += (letter.wide + GAP) * t.sw;
    }
  }
}
