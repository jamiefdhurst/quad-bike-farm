// The rounded corners of a car's skin (carSkin.ts, #2311, #2318): lines round the nose's and the tail's corners and (the Finch's) over the wheel arches, and the rows
// of points a panel needs where it bends, so the light runs down the bend in one clean streak. The Finch's and the Griffin's panels are cut with these.

import type { Point, Skin } from './carSkin.ts';
import { around, onSkin } from './skinPanels.ts';

/** The numbers from a to b, no more than `step` apart. */
export function evenly(a: number, b: number, step: number): number[] {
  const n = Math.ceil(Math.abs(b - a) / step);
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}

/** A round wheel arch: its middle and radius, seen from the side. */
export interface Arch { z: number; y: number; r: number }

/** Over a wheel arch, from the height `y0` behind the wheel to `y1` ahead of it, going forwards. `turn` gives the angle a height is at. */
export function archLine(skin: Skin, a: Arch, y0: number, y1: number, turn: (y: number) => number = (y) => Math.asin((y - a.y) / a.r)): Point[] {
  const [a0, a1] = [Math.PI - turn(y0), turn(y1)];
  return onSkin(skin, 'side', Array.from({ length: 29 }, (_, i): [number, number] => {
    const at = a0 + ((a1 - a0) * i) / 28;
    return [a.z + Math.cos(at) * a.r, a.y + Math.sin(at) * a.r];
  }));
}

export interface SkinCorners {
  /** Round a corner of the car from a to b, both on the skin, turning about the upright at z `zc`. */
  corner(a: Point, b: Point, zc: number, n?: number): Point[];
  /** Rows of points along the top of the side between two z's, six round the bend, and one out on the flat for the light to fade into. */
  topEdge(z0: number, z1: number, step?: number): Point[][];
  /** The same up the nose's corner (`end` 1) or the tail's (-1) between two heights. */
  endEdge(y0: number, y1: number, end: 1 | -1, step?: number): Point[][];
}

export function cornersOn(skin: Skin): SkinCorners {
  // Six points round a bend, each a sixth of the way through its turn. (The first, out on the flat, falls on the crease on a wing or a quarter, which leave it off.)
  const turned = (from: Point, aim: (a: number) => Point): Point[] => {
    const arc = Array.from({ length: 49 }, (_, i) => skin.onto(from, aim(((12 + (66 * i) / 48) * Math.PI) / 180)));
    const ways = arc.map((p) => skin.normal(p));
    const sum = ways.map(() => 0);
    for (let i = 1; i < ways.length; i++) sum[i] = sum[i - 1] + Math.acos(Math.min(1, ways[i][0] * ways[i - 1][0] + ways[i][1] * ways[i - 1][1] + ways[i][2] * ways[i - 1][2]));
    return [arc[0], ...[0.04, 0.2, 0.4, 0.6, 0.8, 0.98].map((t) => arc[sum.findIndex((v) => v >= t * sum[sum.length - 1])])];
  };
  const rowsOf = (stations: Point[][]) => stations[0].map((_, k) => stations.map((s) => s[k]));
  return {
    corner(a, b, zc, n = 12) {
      const turn = (p: Point) => Math.atan2(Math.abs(p[2] - zc), p[0]) / (Math.PI / 2);
      const [t0, t1] = [turn(a), turn(b)];
      const ys = (t: number) => a[1] + (b[1] - a[1]) * t;
      return Array.from({ length: n + 1 }, (_, i) => around(skin, ys(i / n), zc, [t0 + ((t1 - t0) * i) / n])[0]).map((p, i): Point => (i === 0 ? a : i === n ? b : p));
    },
    topEdge: (z0, z1, step = 0.075) => rowsOf(evenly(z0, z1, step).map((z) => {
      const y = skin.top(0.55, z) - 0.12;
      return turned([skin.side(y, z) - 0.12, y, z], (a) => [Math.cos(a), Math.sin(a), 0]);
    })),
    endEdge: (y0, y1, end, step = 0.07) => rowsOf(evenly(y0, y1, step).map((y) => {
      const z = skin.end(0.5, y, end) - end * 0.12;
      return turned([skin.side(y, z) - 0.12, y, z], (a) => [Math.cos(a), 0, end * Math.sin(a)]);
    })),
  };
}
