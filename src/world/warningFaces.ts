// The faces of the red-bordered warning triangles (#1651, #1653, #1650), pure: each symbol as filled outlines and each word in the signs' own letters
// (directionFaces.ts). The triangle's size, its border and every symbol's proportions are the Traffic Signs Regulations and General Directions 2016's
// (schedule 2, part 2), as the regulations and the Traffic Signs Manual's chapter 4 picture them, drawn here after them:
//   bendLeft, bendRight       diagram 512, a bend: one thick line with a pointed end, turned the way the road goes
//   doubleLeft, doubleRight   diagram 513, a double bend, or a series of them, the first to the left or the right
//   summit                    diagram 562, other danger, which always has a plate to say what: "Blind summit" here
//   ford                      diagram 554, the word itself
//   cattleGrid                diagram 552, the words themselves (the cow is another sign's, 548, cattle in the road)
//   sheep                     diagram 549, a ewe side on, facing right
// Only 562 has a plate; the regulations allow the others a distance and no more, and none of the farm's has one. Everything is in metres, across from the
// sign's middle and up from the triangle's foot.

import { outline, type Stroke } from './limitDiscs.ts';
import { paintWords, wordsWide, type FaceText } from './directionFaces.ts';
import { NO_FOOTWAY_SIGN, TRIANGLE_HIGH } from './footwaySignFace.ts';

type Point = readonly [number, number];

export type WarningKind = 'bendLeft' | 'bendRight' | 'doubleLeft' | 'doubleRight' | 'summit' | 'ford' | 'cattleGrid' | 'sheep';
export const WARNING_KINDS: readonly WarningKind[] = ['bendLeft', 'bendRight', 'doubleLeft', 'doubleRight', 'summit', 'ford', 'cattleGrid', 'sheep'];

/** The triangle, m: 750 to its sharp corners, which is the regulations' 600 mm high sign once they are rounded, the size for traffic up to 30 mph. */
export const WARNING_TRIANGLE = { side: NO_FOOTWAY_SIGN.side, round: NO_FOOTWAY_SIGN.round, border: NO_FOOTWAY_SIGN.border, high: TRIANGLE_HIGH };
/** The plate under "other danger", m, and the gap between the two. */
export const SUMMIT_PLATE = { wide: 0.7, high: 0.17, edge: 0.012, round: 0.03, gap: NO_FOOTWAY_SIGN.gap, words: 'Blind summit' };

const BLACK = '#111111';
const WHITE = '#fbfbf6';
const RED = '#c4171d';

// Each outline is in millimetres from the triangle's middle and foot.
const BEND_RIGHT: readonly Stroke[] = [
  [-136, 79], [-71, 79], [-71, 204], [-71, 231, -55, 255, -33, 267], [62, 301], [81, 343], [39, 363], [-58, 327], [-104, 306, -136, 259, -136, 204],
];
const DOUBLE_LEFT: readonly Stroke[] = [
  [74, 218], [74, 79], [135, 79], [135, 239], [135, 267, 112, 289, 84, 289], [73, 289, 62, 286, 53, 279], [-35, 200], [-35, 320], [-65, 349], [-95, 320], [-95, 179],
  [-95, 151, -73, 128, -45, 128], [-33, 128, -23, 132, -14, 139],
];
/** The exclamation mark's drop: round at the top, drawn in to a blunt foot. */
const DROP: readonly Stroke[] = [[-9, 186], [-50, 350], [-53, 364], [-60, 401, -35, 429, 0, 429], [35, 429, 60, 401, 53, 364], [50, 350], [9, 186]];
const DOT: readonly Stroke[] = [[-40, 127], [-40, 149, -22, 167, 0, 167], [22, 167, 40, 149, 40, 127], [40, 105, 22, 87, 0, 87], [-22, 87, -40, 105, -40, 127]];
/** The ewe, from the top of her rump along her back, over her poll and ear, down her face, her brisket and her near and far legs, and along under her. */
const EWE: readonly Stroke[] = [
  [-98, 264], [28, 260], [33, 260, 36, 264, 40, 268], [51, 277, 62, 284, 74, 291], [75, 293], [72, 301], [72, 307, 79, 307, 84, 300], [88, 290], [101, 290, 108, 285, 115, 279],
  [132, 259], [138, 252, 140, 246, 141, 240], [140, 236], [134, 234], [127, 230], [122, 231], [105, 236], [99, 237, 96, 234, 95, 229], [95, 213, 92, 196, 87, 184],
  [80, 164, 70, 150, 58, 143], [51, 139, 49, 136, 48, 132], [46, 101], [47, 97, 50, 94, 54, 87], [51, 85, 44, 84, 41, 86], [39, 90], [33, 95], [33, 129], [32, 132, 29, 131, 26, 127],
  [22, 117, 20, 106, 20, 95], [26, 83], [24, 82], [13, 83], [9, 90], [7, 94], [7, 106, 11, 113, 11, 127], [9, 131], [1, 140], [-5, 140, -15, 138, -29, 138], [-49, 138, -68, 141, -84, 145],
  [-95, 147, -101, 140, -102, 128], [-102, 115, -100, 105, -99, 99], [-97, 96], [-90, 86], [-93, 84], [-104, 84], [-106, 91], [-110, 94], [-116, 128], [-118, 130], [-127, 124],
  [-129, 119], [-132, 91], [-125, 82], [-140, 81], [-141, 86], [-143, 90], [-143, 111], [-144, 122, -140, 127, -141, 134], [-147, 140, -150, 149, -150, 158], [-150, 186],
  [-150, 193, -155, 198, -157, 211], [-159, 232, -137, 264, -98, 264],
];

const metres = (strokes: readonly Stroke[], flip = false): Point[] => outline(strokes, 10).map(([x, y]): Point => [((flip ? -1 : 1) * x) / 1000, y / 1000]);
/** `text` with its middle on the sign's, standing `y` m up, its strokes `sw` m thick. */
const middled = (text: string, y: number, sw: number): FaceText => ({ text, x: (-wordsWide(text) / 2) * sw, y, sw, colour: BLACK });

/** What is on a triangle's white ground: its black shapes, or its words. */
export function warningSymbol(kind: WarningKind): { outlines: Point[][], words: FaceText[] } {
  switch (kind) {
    case 'bendRight': return { outlines: [metres(BEND_RIGHT)], words: [] };
    case 'bendLeft': return { outlines: [metres(BEND_RIGHT, true)], words: [] };
    case 'doubleLeft': return { outlines: [metres(DOUBLE_LEFT)], words: [] };
    case 'doubleRight': return { outlines: [metres(DOUBLE_LEFT, true)], words: [] };
    case 'summit': return { outlines: [metres(DROP), metres(DOT)], words: [] };
    case 'sheep': return { outlines: [metres(EWE)], words: [] };
    case 'ford': return { outlines: [], words: [middled('Ford', 0.123, 0.0186)] };
    case 'cattleGrid': return { outlines: [], words: [middled('Cattle', 0.187, 0.0132), middled('grid', 0.087, 0.0132)] };
  }
}

/** The plate a kind of sign has under it, or null. */
export const warningPlate = (kind: WarningKind): typeof SUMMIT_PLATE | null => (kind === 'summit' ? SUMMIT_PLATE : null);

/** The white ground's corners: the foot's two, then the point. */
export function warningGround(): Point[] {
  const { side, border, high } = WARNING_TRIANGLE;
  const half = side / 2 - border * Math.sqrt(3);
  return [[-half, border], [half, border], [0, high - border * 2]];
}

/** How high a sign's whole picture is, m: its triangle's, and its plate's under that. */
export function warningHigh(kind: WarningKind): number {
  const plate = warningPlate(kind);
  return WARNING_TRIANGLE.high + (plate ? plate.high + plate.gap : 0);
}

/** A few years by the road: dust thrown up on the lower part, and faint streaks run down from the top. */
export function aged(ctx: CanvasRenderingContext2D, w: number, top: number, h: number): void {
  const dust = ctx.createLinearGradient(0, top + h * 0.55, 0, top + h);
  dust.addColorStop(0, 'rgba(96,82,58,0)');
  dust.addColorStop(1, 'rgba(96,82,58,0.2)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, top, w, h);
  ctx.fillStyle = 'rgba(70,64,52,0.06)';
  for (const [x, y, long] of [[0.375, 0.27, 0.32], [0.46, 0.13, 0.5], [0.54, 0.22, 0.27], [0.625, 0.4, 0.36], [0.71, 0.54, 0.22]]) ctx.fillRect(x * w, top + y * h, w * 0.008, long * h);
}

/** Paints a sign's face on a canvas `w` by `h` px that is the triangle's own size, corner to corner, with any plate's picture under it. */
export function paintWarningFace(ctx: CanvasRenderingContext2D, w: number, h: number, kind: WarningKind): void {
  const plate = warningPlate(kind);
  const foot = plate ? plate.high + plate.gap : 0; // m up to the triangle's foot
  const m = w / WARNING_TRIANGLE.side; // px a metre
  const px = (x: number): number => w / 2 + x * m;
  const py = (y: number): number => h - ((y + foot) / warningHigh(kind)) * h;
  const fill = (colour: string, points: readonly Point[]): void => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](px(x), py(y)));
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = RED; // it runs out past the board's rounded corners
  ctx.fillRect(0, 0, w, plate ? py(-0.01) : h);
  fill(WHITE, warningGround());
  const { outlines, words } = warningSymbol(kind);
  for (const o of outlines) fill(BLACK, o);
  paintWords(ctx, words, px, py, m);
  aged(ctx, w, 0, py(0));
  if (!plate) return;
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, py(-0.01), w, h);
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  const e = plate.edge;
  ctx.roundRect(px(-plate.wide / 2 + e), py(plate.high - e - foot), (plate.wide - 2 * e) * m, (plate.high - 2 * e) * m, (plate.round - e) * m);
  ctx.fill();
  paintWords(ctx, [middled(plate.words, 0.053 - foot, 0.0125)], px, py, m);
  aged(ctx, w, py(plate.high - foot), h - py(plate.high - foot));
}

/** The chevron board (diagram 515), m: 400 high, the size for traffic up to 50 mph, two of its white chevrons long, a length of the black and white to each. */
export const CHEVRON_BOARD = { high: 0.4, each: 0.594, white: 0.198, count: 2, wide: 2 * 0.594 };

/** The white chevrons on their black board, pointing right, in metres from the board's lower left. */
export function chevronOutlines(): Point[][] {
  const { high, each, white, count, wide } = CHEVRON_BOARD;
  const half = high / 2;
  return Array.from({ length: count }, (_, i): Point[] => {
    const tip = wide - i * each; // each as far back from the last as the board is long to one
    return [[tip, half], [tip - half, high], [tip - half - white, high], [tip - white, half], [tip - half - white, 0], [tip - half, 0]];
  });
}

/** Paints the chevrons, pointing right, on a canvas the board's shape. */
export function paintChevrons(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = WHITE;
  for (const o of chevronOutlines()) {
    ctx.beginPath();
    o.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x / CHEVRON_BOARD.wide) * w, h - (y / CHEVRON_BOARD.high) * h));
    ctx.closePath();
    ctx.fill();
  }
  aged(ctx, w, 0, h);
}

/** SLOW on the road (diagram 1024), m: 2.8 m long, as the regulations have it where the limit is over 40 mph, and as wide as the word is at that length. */
export const SLOW_MARK = { long: 2.8, wide: 2.2 };
/** The word's letters, each in its own box of the word's width and with its foot nearest who reads it: the lines down the middle of its strokes, 0 to 1 each way. */
const SLOW: ReadonlyArray<{ from: number, to: number, lines: Point[][] }> = [
  { from: 0, to: 0.2, lines: [outline([[1, 0.76], [0.97, 0.9, 0.78, 1, 0.5, 1], [0.2, 1, 0, 0.9, 0, 0.75], [0, 0.6, 0.2, 0.55, 0.5, 0.51], [0.82, 0.47, 1, 0.41, 1, 0.25], [1, 0.09, 0.8, 0, 0.5, 0], [0.2, 0, 0.02, 0.1, 0, 0.25]])] },
  { from: 0.285, to: 0.43, lines: [[[0, 1.1], [0, 0], [1.3, 0]]] },
  { from: 0.49, to: 0.69, lines: [outline([[0.5, 0], [0.18, 0, 0, 0.2, 0, 0.5], [0, 0.8, 0.18, 1, 0.5, 1], [0.82, 1, 1, 0.8, 1, 0.5], [1, 0.2, 0.82, 0, 0.5, 0], [0.45, 0]])] },
  { from: 0.745, to: 1, lines: [[[0, 1.1], [0.25, -0.02], [0.5, 1], [0.75, -0.02], [1, 1.1]]] },
];

/**
 * Paints SLOW on a clear canvas, its foot along the canvas's: white road paint, the strokes across the road thicker than those along it as the long letters' are,
 * and worn through where tyres run over it, down the two wheel tracks. `random` deals the wear.
 */
export function paintSlow(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void {
  ctx.clearRect(0, 0, w, h);
  const stroke = 0.05; // of the word's width: a stroke along the road
  const pad = { x: stroke / 2, y: 0.045 };
  ctx.fillStyle = '#d6d5cb';
  const nib = { x: stroke * w, y: 0.09 * h };
  ctx.save();
  // A wide nib drawn along the letters' lines: scaled so a round pen leaves strokes `nib` thick each way.
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.translate(0, h);
  ctx.scale(nib.x, -nib.y);
  ctx.strokeStyle = '#d6d5cb';
  ctx.lineWidth = 1;
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  for (const { from, to, lines } of SLOW) {
    const [x0, x1] = [(from + pad.x) * w, (to - pad.x) * w];
    for (const line of lines) {
      ctx.beginPath();
      line.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x0 + x * (x1 - x0)) / nib.x, ((pad.y + y * (1 - 2 * pad.y)) * h) / nib.y));
      ctx.stroke();
    }
  }
  ctx.restore();
  // The wear: specks of road showing through everywhere, and most of it gone down the wheel tracks (0.7 m out each side of a 2.2 m word).
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i++) {
    const track = random() < 0.62;
    const x = track ? (random() < 0.5 ? 0.18 : 0.82) + (random() + random() - 1) * 0.15 : random();
    const r = 1 + random() * (track ? 3.4 : 2);
    ctx.fillStyle = `rgba(0,0,0,${(0.35 + random() * 0.55).toFixed(2)})`;
    ctx.fillRect(x * w, random() * h, r, r * (1 + random() * 3));
  }
  ctx.globalCompositeOperation = 'source-over';
}
