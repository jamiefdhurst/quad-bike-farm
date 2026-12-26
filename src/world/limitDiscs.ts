// The faces of the round speed limit signs (#1529), pure: a limit (black figures on white in a red ring) and the national limit (a black band across white),
// as filled outlines on a disc 1 across with its middle at the origin and y up. Nothing is drawn outside the disc, so a sign shows no square round it. The
// proportions are the Traffic Signs Regulations' diagrams 670 and 671, and the figures are drawn here after the Transport typeface's heavy weight (its files
// aren't free to use): only the ones the farm's signs show, so a new limit's figure is added to `FIGURES`.

type Point = readonly [number, number];
/** One colour's shape: its outlines, a second inside the first being a hole. */
export interface DiscLayer { colour: string; outlines: Point[][] }
/** What a disc says: a limit in mph, or the national limit. */
export type LimitFace = number | 'national';

const RED = '#c4171d';
const WHITE = '#f7f7f3';
const BLACK = '#111111';

const RING = 0.1; // the red ring's width, of the disc's diameter
const BAND = 0.25; // the national limit's band
const FIGURE_HEIGHT = 0.39; // half the white inside the ring: any taller and two figures run into the ring
const FIGURE_GAP = 0.18; // between two figures, of their height

/** An outline as it is written down: a start, then straight lines to a point ([x, y]) and curves ([x1, y1, x2, y2, x, y]). */
export type Stroke = readonly [number, number] | readonly [number, number, number, number, number, number];

/** The figures, 1 tall from the line they stand on, each its outlines. */
const FIGURES: Record<string, readonly (readonly Stroke[])[]> = {
  0: [
    [[0, 0.5], [0, 0.84, 0.13, 1.01, 0.405, 1.01], [0.68, 1.01, 0.81, 0.84, 0.81, 0.5], [0.81, 0.16, 0.68, -0.01, 0.405, -0.01], [0.13, -0.01, 0, 0.16, 0, 0.5]],
    [[0.2, 0.5], [0.2, 0.72, 0.265, 0.825, 0.405, 0.825], [0.545, 0.825, 0.61, 0.72, 0.61, 0.5], [0.61, 0.28, 0.545, 0.175, 0.405, 0.175], [0.265, 0.175, 0.2, 0.28, 0.2, 0.5]],
  ],
  2: [
    [[0.01, 0], [0.7, 0], [0.7, 0.195], [0.355, 0.195], [0.4, 0.23, 0.44, 0.255, 0.48, 0.285], [0.665, 0.42, 0.735, 0.53, 0.735, 0.685], [0.735, 0.885, 0.6, 1.01, 0.375, 1.01],
      [0.14, 1.01, 0, 0.875, 0, 0.655], [0, 0.615], [0.205, 0.615], [0.205, 0.75, 0.265, 0.825, 0.37, 0.825], [0.47, 0.825, 0.53, 0.765, 0.53, 0.67],
      [0.53, 0.54, 0.4, 0.44, 0.01, 0.185]],
  ],
  3: [
    [[0, 0.265], [0.035, 0.09, 0.16, -0.01, 0.375, -0.01], [0.61, -0.01, 0.74, 0.1, 0.74, 0.295], [0.74, 0.41, 0.695, 0.485, 0.6, 0.525], [0.675, 0.565, 0.715, 0.635, 0.715, 0.725],
      [0.715, 0.9, 0.58, 1.01, 0.37, 1.01], [0.17, 1.01, 0.04, 0.905, 0.01, 0.725], [0.212, 0.692], [0.228, 0.78, 0.28, 0.825, 0.365, 0.825], [0.455, 0.825, 0.51, 0.785, 0.51, 0.71],
      [0.51, 0.635, 0.44, 0.6, 0.31, 0.6], [0.285, 0.6], [0.285, 0.428], [0.375, 0.428], [0.48, 0.428, 0.535, 0.385, 0.535, 0.302], [0.535, 0.222, 0.475, 0.175, 0.375, 0.175],
      [0.28, 0.175, 0.225, 0.215, 0.205, 0.3]],
  ],
};

/** A written outline as points, its curves in `steps` straight pieces each. */
export function outline(strokes: readonly Stroke[], steps = 14): Point[] {
  const out: Point[] = [];
  let [x, y] = [0, 0];
  for (const s of strokes) {
    if (s.length === 2) {
      [x, y] = s;
      out.push([x, y]);
      continue;
    }
    const [x1, y1, x2, y2, x3, y3] = s;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      out.push([a * x + b * x1 + c * x2 + d * x3, a * y + b * y1 + c * y2 + d * y3]);
    }
    [x, y] = [x3, y3];
  }
  return out;
}

/** An arc of a circle of radius `r` round the middle from angle `a` to `b`, in `n` pieces. */
const arc = (r: number, a: number, b: number, n: number): Point[] =>
  Array.from({ length: n + 1 }, (_, i): Point => [r * Math.cos(a + ((b - a) * i) / n), r * Math.sin(a + ((b - a) * i) / n)]);
const circle = (r: number): Point[] => arc(r, 0, Math.PI * 2, 180);

/** A number's figures side by side, `FIGURE_HEIGHT` tall, the middle of them all on the disc's middle. */
function figures(mph: number): Point[][] {
  const placed: Point[][] = [];
  let x = 0;
  for (const digit of String(mph)) {
    const shapes = FIGURES[digit]?.map((s) => outline(s));
    if (!shapes) throw new RangeError(`no ${digit} is drawn for a ${mph} limit: add it to FIGURES in limitDiscs.ts`);
    const left = Math.min(...shapes.flat().map((p) => p[0]));
    for (const s of shapes) placed.push(s.map(([px, py]): Point => [x + px - left, py]));
    x = Math.max(...placed.flat().map((p) => p[0])) + FIGURE_GAP;
  }
  const middle = (x - FIGURE_GAP) / 2;
  return placed.map((s) => s.map(([px, py]): Point => [(px - middle) * FIGURE_HEIGHT, (py - 0.5) * FIGURE_HEIGHT]));
}

/** The national limit's band: from edge to edge, top right to bottom left, each end the disc's own edge. */
function band(): Point[] {
  const spread = Math.asin(BAND); // half the angle each end takes of the edge: the band's half width over the radius
  return [...arc(0.5, Math.PI / 4 - spread, Math.PI / 4 + spread, 24), ...arc(0.5, (Math.PI * 5) / 4 - spread, (Math.PI * 5) / 4 + spread, 24)];
}

/** What a disc's face is drawn with, the first at the back. */
export function limitDiscLayers(face: LimitFace): DiscLayer[] {
  if (face === 'national') return [{ colour: WHITE, outlines: [circle(0.5)] }, { colour: BLACK, outlines: [band()] }];
  return [{ colour: RED, outlines: [circle(0.5)] }, { colour: WHITE, outlines: [circle(0.5 - RING)] }, { colour: BLACK, outlines: figures(face) }];
}

/** Draws a face on a canvas `size` px square, the disc as wide as the canvas and everything outside it left clear. */
export function paintLimitDisc(ctx: CanvasRenderingContext2D, size: number, face: LimitFace): void {
  ctx.clearRect(0, 0, size, size);
  for (const { colour, outlines } of limitDiscLayers(face)) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (const points of outlines) {
      points.forEach(([x, y], i) => (i ? ctx.lineTo((x + 0.5) * size, (0.5 - y) * size) : ctx.moveTo((x + 0.5) * size, (0.5 - y) * size)));
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
}
