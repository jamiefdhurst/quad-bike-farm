// The village's two bus stops (#1548), as numbers: where the shelter, the flag and the box on the road stand on each side of the street, what the flag and the timetable say, and the box's
// lines and letters as slabs of paint. busStopProps.ts builds them, the street furniture kit has the flag, and the placement list (villagePlaces.ts) has the same places. Pure: no Three.js.
//
// The signs are the Traffic Signs Regulations and General Directions 2016's: the flag is diagram 970 (its working drawing P 970, 60 by 50 stroke widths, here 8 mm each) and the box is
// diagram 1025.1. A real box is 2.7 m wide or more; half of this street is 2.3 m, so the box is 2.1 m across and its letters keep their height and lose width.

import { PAVEMENT_LIFT } from './village.ts';
import { streetTurnAt } from './villageFronts.ts';
import type { VillageShape } from './village.ts';
import type { PaintSlab, XZ } from './roadMouth.ts';

type Street = Pick<VillageShape, 'road' | 'roadHalfWidth' | 'curb' | 'eastward' | 'v'>;
type HeightAt = (x: number, z: number) => number;

/** m: the shelter in its own frame, +z to the road and +x to the front of the bus: its posts' middles `w` by `d`, and its slab from `back` to `front`, whose front is the pavement's back edge. */
export const SHELTER = { w: 3.2, d: 1.3, over: 0.1, post: 0.12, slab: { half: 1.75, back: -0.82, front: 1.06 }, bench: { x: -0.62, z: -0.2 } };
/** m: the box on the road, `long` by `across`: its thick line by the kerb and `off` it, its other lines, the broken one's dashes and gaps, and the gap at each end between the two lengths of its end line. */
export const BUS_BOX = { long: 13, across: 2.1, off: 0.05, kerb: 0.2, line: 0.1, dash: 1, gap: 1, end: { outer: 1, from: 0.3, inner: 0.45 } };
/** m: the letters (Traffic Signs Manual chapter 5, table 11-2: 1.6 m tall, 1 m between the words), and how much of their width they keep. */
export const BUS_WORDS = { high: 1.6, between: 1, narrow: 0.68, gap: 0.05, stem: 0.13, bar: 0.2, widths: { B: 0.588, U: 0.616, S: 0.548, T: 0.436, O: 0.624, P: 0.52 } };
/** m: the flag's post, off the kerb, and behind the front of the box. */
const FLAG_AT = { off: 0.5, back: 1.1 };
const SHELTER_BACK = 3.5; // m the shelter's middle is behind the front of its box
const TAILS_APART = 3.5; // m between the two boxes' tails: buses at both stand tail to tail

/** m: the flag's plate, its foot over the pavement, and the name's panel under it. */
export const FLAG = { w: 0.48, h: 0.4, name: 0.12, foot: 2.36, post: 0.038, high: 3.02, out: 0.05 };
/** What a panel says: each line's middle down from its top and the most of it the line may fill, as parts of its size, and how tall its letters are. */
export interface PanelLine { text: string; y: number; size: number; wide: number }
export const FLAG_LINES: { stop: PanelLine, names: { village: PanelLine, road: PanelLine } } = {
  stop: { text: 'Bus Stop', y: 0.86, size: 0.15, wide: 0.66 },
  names: { village: { text: 'Plough & Harrow', y: 0.52, size: 0.46, wide: 0.86 }, road: { text: 'Thornby Turn', y: 0.52, size: 0.46, wide: 0.8 } },
};

export interface BusStop {
  side: 'south' | 'north';
  /** The shelter's middle, the way the street turns there (its place on the placement list), and the way the shelter looks. */
  x: number; z: number; turn: number; yaw: number;
  flag: XZ & { yaw: number };
  /** Where the box runs from and to along the street, m. */
  box: { from: number, to: number };
  /** A place in the box: `u` m on from its tail the way the bus goes, `w` m out from its kerb side. */
  inBox(u: number, w: number): XZ;
}

/** A point `s` m along the street and `o` m to the right of the way it runs, and the way it heads there. */
function beside(road: Street['road'], s: number, o: number): XZ & { tx: number, tz: number } {
  let i = 0;
  while (i < road.length - 2 && (road[i + 1].s ?? i + 1) < s) i++;
  const [a, b] = [road[i], road[i + 1]];
  const [from, to] = [a.s ?? i, b.s ?? i + 1];
  const f = (s - from) / (to - from);
  const [tx, tz] = [a.tx + (b.tx - a.tx) * f, a.tz + (b.tz - a.tz) * f];
  return { x: a.x + (b.x - a.x) * f - tz * o, z: a.z + (b.z - a.z) * f + tx * o, tx, tz };
}

/** How far along the street and off its middle a place is. */
function alongAt(road: Street['road'], p: XZ): { s: number, o: number } {
  let best = { s: 0, o: Infinity };
  for (let i = 0; i < road.length - 1; i++) {
    const [a, b] = [road[i], road[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const long = dx * dx + dz * dz;
    const f = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / long));
    const [ex, ez] = [p.x - a.x - dx * f, p.z - a.z - dz * f];
    const d = Math.hypot(ex, ez);
    if (d < Math.abs(best.o)) best = { s: (a.s ?? i) + f * ((b.s ?? i + 1) - (a.s ?? i)), o: dx * ez - dz * ex < 0 ? -d : d };
  }
  return best;
}

/**
 * The two stops. The south one's shelter is the plan's own place, for a bus going west, as traffic keeps left; the north one is worked out from it along the street's line, for a bus going east.
 */
export function busStops(S: Street): BusStop[] {
  const { road, roadHalfWidth: half } = S;
  const plan = S.v.busStop;
  const at = alongAt(road, plan);
  const kerb = Math.sign(at.o); // the south's side of the way the street runs
  const stop = (side: BusStop['side'], front: number, own: XZ | null): BusStop => {
    const out = side === 'south' ? kerb : -kerb;
    const way = out > 0 ? -1 : 1; // the way a bus on this side goes along the street, keeping left
    const tail = front - way * BUS_BOX.long;
    const mid = own ?? beside(road, front - way * SHELTER_BACK, out * Math.abs(at.o));
    const turn = streetTurnAt(S, mid.x);
    const post = beside(road, front - way * FLAG_AT.back, out * (half + FLAG_AT.off));
    return {
      side, x: mid.x, z: mid.z, turn, yaw: side === 'south' ? Math.PI + turn : turn,
      flag: { x: post.x, z: post.z, yaw: Math.atan2(-way * post.tx, -way * post.tz) }, // back down the street, at who is coming
      box: { from: Math.min(front, tail), to: Math.max(front, tail) },
      inBox: (u, w) => { const { x, z } = beside(road, tail + way * u, out * (half - BUS_BOX.off - w)); return { x, z }; },
    };
  };
  const goes = kerb > 0 ? -1 : 1;
  const front = at.s + goes * SHELTER_BACK;
  return [stop('south', front, plan), stop('north', front - goes * (2 * BUS_BOX.long + TAILS_APART), null)];
}

/** A place in a shelter's own frame, in the world. */
export function inShelter(p: { x: number, z: number, yaw: number }, x: number, z: number): XZ {
  const [c, s] = [Math.cos(p.yaw), Math.sin(p.yaw)];
  return { x: p.x + x * c + z * s, z: p.z - x * s + z * c };
}

/** Whether (x, z) is under one of the shelters' roofs. Asked of every drop of rain in every frame, so a place well away is answered first. */
export function underShelter(stops: ReadonlyArray<{ x: number, z: number, yaw: number }>, x: number, z: number): boolean {
  const [hx, hz] = [SHELTER.w / 2 + SHELTER.over, SHELTER.d / 2 + SHELTER.over];
  for (const p of stops) {
    const [dx, dz] = [x - p.x, z - p.z];
    if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
    const [c, s] = [Math.cos(p.yaw), Math.sin(p.yaw)];
    if (Math.abs(dx * c - dz * s) <= hx && Math.abs(dx * s + dz * c) <= hz) return true;
  }
  return false;
}

/** How high a shelter's slab is laid: a little under the pavement at its uphill end, so there is a step up on to it where the street falls away and none over a foot high, and clear of the ground. */
export function slabTop(stop: BusStop, heightAt: HeightAt): number {
  const { half, back, front } = SHELTER.slab;
  const h = (x: number, z: number): number => { const p = inShelter(stop, x, z); return heightAt(p.x, p.z); };
  const paving = Math.max(h(-half, front), h(half, front)) + PAVEMENT_LIFT;
  const ground = Math.max(...[-half, 0, half].flatMap((x) => [back, 0, front].map((z) => h(x, z))));
  return Math.max(paving - 0.07, ground + 0.04);
}

/** The shelter's walls as boxes in its own frame: its back and its two ends. */
export function shelterSides(): Array<{ x: number, z: number, hx: number, hz: number }> {
  const { w, d, post } = SHELTER;
  return [{ x: 0, z: -d / 2, hx: w / 2 + post / 2, hz: post / 2 }, ...[-1, 1].map((e) => ({ x: (e * w) / 2, z: 0, hx: post / 2, hz: d / 2 + post / 2 }))];
}

// The box -------------------------------------------------------------------------------------------------------------------------------------------------------------------

type Point = readonly [x: number, y: number];
/** A stroke of a letter: its two edges, point for point, and whether it comes round to where it began. */
export interface Stroke { left: Point[]; right: Point[]; ring?: boolean }

const { high: H, stem: T, bar: B, widths: W } = BUS_WORDS;

/** A stroke with its corners cut: the outer edge's by more than the inner's, and by more up a letter than across it, as letters stretched along a road are. */
function rounded(left: readonly Point[], right: readonly Point[], ring = false): Stroke {
  const cut = (line: readonly Point[], i: number, by: number): Point[] => [line[i - 1], line[i + 1]].map((to): Point => {
    const [dx, dy] = [to[0] - line[i][0], to[1] - line[i][1]];
    return [line[i][0] + Math.sign(dx) * by, line[i][1] + Math.sign(dy) * by * 1.7];
  });
  const out: Stroke = { left: [left[0]], right: [right[0]], ring };
  for (let i = 1; i < left.length - 1; i++) {
    // The inner edge is the one the stroke bends towards.
    const bend = [0, 1].map((k) => Math.sign(left[i + 1][k] - left[i][k]) + Math.sign(left[i - 1][k] - left[i][k]));
    const leftIn = (left[i][0] - right[i][0]) * bend[0] + (left[i][1] - right[i][1]) * bend[1] > 0;
    out.left.push(...cut(left, i, leftIn ? 0.03 : 0.12));
    out.right.push(...cut(right, i, leftIn ? 0.12 : 0.03));
  }
  out.left.push(left[left.length - 1]);
  out.right.push(right[right.length - 1]);
  return out;
}
const slab = (x0: number, y0: number, x1: number, y1: number): Stroke => ({ left: [[x0, y0], [x0, y1]], right: [[x1, y0], [x1, y1]] });
/** A bowl from the stem round to it again, between two heights. */
const bowl = (w: number, y0: number, y1: number): Stroke => rounded([[T, y1 - B], [w - T, y1 - B], [w - T, y0 + B], [T, y0 + B]], [[T, y1], [w, y1], [w, y0], [T, y0]]);

/** The letters' strokes, m, each letter from x 0 and standing on y 0, before they are narrowed. No two strokes lie over each other. */
export const GLYPHS: Record<keyof typeof W, Stroke[]> = {
  B: (() => {
    const [mid, w] = [H / 2 - B / 2, W.B];
    return [slab(0, 0, T, H), bowl(w - 0.03, mid, H), rounded([[w - T, mid], [w - T, B], [T, B]], [[w, mid], [w, 0], [T, 0]])];
  })(),
  U: [rounded([[T, H], [T, B], [W.U - T, B], [W.U - T, H]], [[0, H], [0, 0], [W.U, 0], [W.U, H]])],
  S: (() => {
    const [w, lo, hi] = [W.S, H / 2 - B / 2, H / 2 + B / 2];
    return [rounded([[w, H - B], [T, H - B], [T, hi], [w, hi], [w, 0], [0, 0]], [[w, H], [0, H], [0, lo], [w - T, lo], [w - T, B], [0, B]])];
  })(),
  T: [slab(0, H - B, W.T, H), slab((W.T - T) / 2, 0, (W.T + T) / 2, H - B)],
  O: [rounded([[W.O / 2, H - B], [T, H - B], [T, B], [W.O - T, B], [W.O - T, H - B], [W.O / 2, H - B]], [[W.O / 2, H], [0, H], [0, 0], [W.O, 0], [W.O, H], [W.O / 2, H]], true)],
  P: [slab(0, 0, T, H), bowl(W.P, H * 0.4, H)],
};

/** Where each letter of BUS STOP is in the box, STOP first as you drive over it: its left side and its foot, m. */
export function boxLetters(): Array<{ letter: keyof typeof W, u: number, w: number, wide: number }> {
  const { high, between, narrow, gap } = BUS_WORDS;
  const { long, across, kerb, line } = BUS_BOX;
  const middle = (kerb + across - line) / 2; // between the box's two lines
  const words: Array<Array<keyof typeof W>> = [['S', 'T', 'O', 'P'], ['B', 'U', 'S']];
  return words.flatMap((word, i) => {
    const wide = word.reduce((n, l) => n + W[l] * narrow, 0) + gap * (word.length - 1);
    let w = middle - wide / 2;
    return word.map((letter) => {
      const it = { letter, u: (long - between) / 2 - high + i * (high + between), w, wide: W[letter] * narrow };
      w += it.wide + gap;
      return it;
    });
  });
}

/** The box's lines, m: from `u0` to `u1` along it and `w0` to `w1` out from the kerb. */
export function boxLines(): Array<{ u0: number, u1: number, w0: number, w1: number }> {
  const { long, across, kerb, line, dash, gap, end } = BUS_BOX;
  const out = [{ u0: 0, u1: long, w0: 0, w1: kerb }];
  for (let u = 0; u < long - 1e-6; u += dash + gap) out.push({ u0: u, u1: u + dash, w0: across - line, w1: across });
  for (const u of [0, long - line]) {
    out.push({ u0: u, u1: u + line, w0: across - end.outer, w1: across - line }, { u0: u, u1: u + line, w0: end.from, w1: end.from + end.inner });
  }
  return out;
}

/** Whether the street's own edge line leaves off at its `i`th point: inside a stop's box. */
export function inBusBox(road: Street['road'], i: number | undefined, box: BusStop['box'] | undefined): boolean {
  if (!box || i === undefined) return false;
  const s = road[i].s ?? i;
  return s > box.from && s < box.to;
}

/** Both edges of a stroke, no more than `step` m between points, so it lies on the road as the road lies. */
function fine(left: readonly Point[], right: readonly Point[], step = 0.4): [Point[], Point[]] {
  const out: [Point[], Point[]] = [[left[0]], [right[0]]];
  const mix = (p: Point, q: Point, f: number): Point => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  for (let i = 1; i < left.length; i++) {
    const n = Math.max(1, Math.ceil(Math.max(...[left, right].map((l) => Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]))) / step));
    for (let k = 1; k <= n; k++) for (const [j, l] of [left, right].entries()) out[j].push(mix(l[i - 1], l[i], k / n));
  }
  return out;
}

/** The box and its words as slabs of paint for `raisedPaint` (roadMesh.ts). */
export function busBoxSlabs(stop: BusStop): PaintSlab[] {
  const laid = (left: readonly Point[], right: readonly Point[], ends: boolean): PaintSlab => {
    const [l, r] = fine(left, right);
    return { left: l.map(([w, u]) => stop.inBox(u, w)), right: r.map(([w, u]) => stop.inBox(u, w)), ends };
  };
  return [
    ...boxLines().map(({ u0, u1, w0, w1 }) => laid([[w0, u0], [w0, u1]], [[w1, u0], [w1, u1]], true)),
    ...boxLetters().flatMap(({ letter, u, w }) => GLYPHS[letter].map(({ left, right, ring }) => {
      const put = ([x, y]: Point): Point => [w + x * BUS_WORDS.narrow, u + y];
      return laid(left.map(put), right.map(put), !ring);
    })),
  ];
}
