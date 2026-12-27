// The lines a vehicle's panels are cut along, drawn on its skin (carSkin.ts, #2329): points read off a photo from the side, the front, the back or above,
// the seams between them, and the rubbers, glass and shut lines that follow them. The Finch's panels and the Crag's are both cut with these.

import type { Point, Skin } from './carSkin.ts';
import { cutPanel, onSkin, roundLoop, spaced, strip, sweep } from './skinPanels.ts';
import type { Edge, Panel, SweepOptions } from './skinPanels.ts';

type Flat = readonly (readonly [number, number])[];
type Section = readonly (readonly [number, number])[];

export const RUBBER: Section = [[-0.012, -0.011], [-0.009, 0.004], [0.009, 0.004], [0.012, -0.011], [-0.012, -0.011]]; // a window rubber's section: across, out, and shut on the inside
export const DARK: Section = [[-0.0045, -0.005], [0.0045, -0.005], [-0.0045, -0.006]]; // what you see down a shut line, from outside and in: the seal behind it

/** The last point of a line, the line the other way round, and its mirror image down the vehicle's other side. */
export const last = (l: readonly Point[]): Point => l[l.length - 1];
/** The point a share t of the way from a to b. */
export const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const back = (l: readonly Point[]): Point[] => [...l].reverse();
const over = (l: readonly Point[]): Point[] => l.map(([x, y, z]): Point => [-x, y, z]).reverse();

/** The left half's edges and then the same down the right, for a piece that goes right across: the left's runs from the middle to the middle. */
export const both = (left: readonly Edge[]): Edge[] => [...left, ...[...left].reverse().map((e) => ({ line: over(e.line), gap: e.gap }))];
/** The same for a closed line, and for one from the middle out that goes on down the other side. */
export const loopOf = (left: readonly Point[]): Point[] => [...left, ...over(left).slice(1, -1)];
export const whole = (half: readonly Point[]): Point[] => [...half, ...over(half).slice(1)];

/** A flat line's points no more than 3 cm apart, straight or curved through them. */
export function flatLine(pts: Flat, curve = false): [number, number][] {
  return spaced(pts.map(([a, b]) => [a, b, 0]), { curve, middle: true }).map((p): [number, number] => [p[0], p[1]]);
}

/** A flat loop with its corners rounded by `r`. */
export function flatLoop(pts: Flat, r: number, steps = 5): [number, number][] {
  return roundLoop(pts.map(([a, b]) => [a, b, 0]), r, steps).map((p): [number, number] => [p[0], p[1]]);
}

/** Everything drawn on one skin. */
export interface SkinLines {
  /** A line seen square on from the side, the front, the back or above, put on the skin's left half. */
  side(pts: Flat, curve?: boolean): Point[];
  front(pts: Flat, curve?: boolean): Point[];
  rear(pts: Flat, curve?: boolean): Point[];
  above(pts: Flat, curve?: boolean): Point[];
  /** The shortest line on the skin between two points. */
  seam(a: Point, b: Point): Point[];
  /** A line's points no more than 6 cm apart, each on the skin. */
  spacedOn(l: readonly Point[], closed?: boolean): Point[];
  /** Glass in a loop, a little behind the skin, and the rubber round it (`wide` times as wide). */
  pane(loop: readonly Point[], facing: Point, step?: number): Panel;
  rubber(loop: readonly Point[], wide?: number, turn?: number): Panel;
  /** The dark down a shut line, `wide` times as wide and `up` nearer the skin. */
  dark(l: readonly Point[], wide?: number, up?: number, turn?: number): Panel;
  /** An opening's own edge, which shows with the door open: `off` from the line, `deep` in. */
  wall(l: readonly Point[], off: number, deep?: number): Panel;
  moulding(l: readonly Point[], shape: Section, opts?: SweepOptions): Panel;
  /** Black behind a join, `wide` each side of it and set back under the panels' turned-in edges, run on 2 cm past each end so two lap where they meet; its back too where that shows. */
  behind(l: readonly Point[], wide?: number, deep?: number, backToo?: boolean, turn?: number): Panel;
}

export function linesOn(skin: Skin): SkinLines {
  const from = (view: 'side' | 'front' | 'rear' | 'top') => (pts: Flat, curve = false) => onSkin(skin, view, flatLine(pts, curve));
  const on = (a: Point, b: Point): Point => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    return skin.onto([b[0] + ((b[0] - a[0]) / d) * 0.02, b[1] + ((b[1] - a[1]) / d) * 0.02, b[2] + ((b[2] - a[2]) / d) * 0.02]);
  };
  const wider = (shape: Section, wide: number, up = 0) => shape.map(([a, h]): [number, number] => [a * wide, h + up]);
  return {
    side: from('side'),
    front: from('front'),
    rear: from('rear'),
    above: from('top'),
    seam: (a, b) => spaced([a, b]).map((p) => skin.onto(p)),
    spacedOn: (l, closed = false) => spaced(l, { closed }).map((p) => skin.onto(p)),
    pane: (loop, facing, step = 0.11) => cutPanel(skin, [{ line: [...loop, loop[0]] }], { facing, step, depth: -0.006, lip: 0, turn: 0.5 }),
    rubber: (loop, wide = 1, turn = 0.17) => sweep(skin, loop, wider(RUBBER, wide), { closed: true, turn }),
    dark: (l, wide = 1, up = 0, turn = 0.06) => sweep(skin, l, wider(DARK, wide, up), { caps: false, turn }),
    wall: (l, off, deep = 0.055) => sweep(skin, l, [[off, -0.012], [off, -deep], [off, -0.012]], { caps: false }),
    moulding: (l, shape, opts) => sweep(skin, l, shape, opts),
    behind: (l, wide = 0.02, deep = 0.026, backToo = false, turn = 0.17) =>
      sweep(skin, [on(l[1], l[0]), ...l, on(l[l.length - 2], last(l))], [[-wide, -deep], [wide, -deep], ...(backToo ? [[-wide, -deep - 0.001] as const] : [])], { caps: false, turn }),
  };
}

/**
 * A door's thickness, which you see with it open: from its skin's turned-in edge in to the plane `inPlane` (or, on a door that leans, to `inPlane` of each
 * point of its edge) and along it by `inward` to the card. `rim` goes round its edge.
 */
export function doorEdge(rim: readonly Point[], inPlane: number | ((p: Point) => number), inward: (p: Point) => Point): Panel {
  const at = rim.map((p): Point => [typeof inPlane === 'number' ? inPlane : inPlane(p), p[1], p[2]]);
  return strip([rim.map((p): Point => [p[0] - 0.011, p[1], p[2]]), at, at.map(inward)]);
}
