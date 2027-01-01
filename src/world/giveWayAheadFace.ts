// The sign that says a give-way line is ahead (#1756), pure: the Traffic Signs Regulations and General Directions 2016's diagram 501, a red triangle with its point
// down and nothing on its white, which always has a plate saying what is ahead: diagram 503 here, GIVE WAY and how far off in yards (schedule 2, part 2; the
// Traffic Signs Manual's chapter 4 pictures the two). Everything is in metres, across from the sign's middle and up from the plate's foot.

import { aged, WARNING_TRIANGLE } from './warningFaces.ts';
import { NO_FOOTWAY_SIGN, TRIANGLE_FOOT } from './footwaySignFace.ts';
import { paintWords, wordsWide, type FaceText } from './directionFaces.ts';

type Point = readonly [number, number];

/** The triangle is the other warnings', turned over, and the plate the one with two lines on it. */
export const GIVE_WAY_AHEAD = { side: WARNING_TRIANGLE.side, round: WARNING_TRIANGLE.round, plate: NO_FOOTWAY_SIGN.plate, gap: NO_FOOTWAY_SIGN.gap, foot: TRIANGLE_FOOT, high: TRIANGLE_FOOT + WARNING_TRIANGLE.high };
/** Yards to the line, to the nearest ten as the regulations have it. */
export const GIVE_WAY_YARDS = 100;

const line = (text: string, y: number, sw: number): FaceText => ({ text, x: (-wordsWide(text) / 2) * sw, y, sw, colour: '#111111' });
/** The plate's two lines. */
export const giveWayAheadWords = (): FaceText[] => [line('GIVE WAY', 0.163, 0.0135), line(`${GIVE_WAY_YARDS} yds`, 0.054, 0.0135)];

/** The white inside the red border: the two corners along its top, then its point. */
export function giveWayAheadGround(): Point[] {
  const { side, border, high } = WARNING_TRIANGLE;
  const half = side / 2 - border * Math.sqrt(3);
  return [[-half, GIVE_WAY_AHEAD.high - border], [half, GIVE_WAY_AHEAD.high - border], [0, GIVE_WAY_AHEAD.high - high + border * 2]];
}

/** Paints the triangle over its plate on a canvas `w` by `h` px, the triangle's width by the whole sign's height. */
export function paintGiveWayAhead(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const { side, plate, high, foot } = GIVE_WAY_AHEAD;
  const m = w / side; // px a metre
  const px = (x: number): number => w / 2 + x * m;
  const py = (y: number): number => h - (y / high) * h;
  ctx.fillStyle = '#c4171d'; // it runs out past the board's rounded corners
  ctx.fillRect(0, 0, w, py(foot - 0.01));
  ctx.fillStyle = '#fbfbf6';
  ctx.beginPath();
  giveWayAheadGround().forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](px(x), py(y)));
  ctx.closePath();
  ctx.fill();
  aged(ctx, w, 0, py(foot));
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, py(foot - 0.01), w, h);
  ctx.fillStyle = '#fbfbf6';
  ctx.beginPath();
  const e = plate.edge;
  ctx.roundRect(px(-plate.wide / 2 + e), py(plate.high - e), (plate.wide - 2 * e) * m, (plate.high - 2 * e) * m, (plate.round - e) * m);
  ctx.fill();
  paintWords(ctx, giveWayAheadWords(), px, py, m);
  aged(ctx, w, py(plate.high), h - py(plate.high));
}
