// Paints the farm's ground on a canvas, a window of it at a time (see "Painting the ground a window at a time" below): grass with blotchy
// variation, the neighbouring farmland beyond the hedges, the stubble fields and the tarmac road, the muddy track with ruts and puddles, and worn
// patches in the yard and gateways.

import { paintYardConcrete, paintYardWear, paintHardcore, type YardGroundLayout } from './yardGround.ts';
import { paintAnimalRuns, type RunLayout } from './runGround.ts';
import { lanePoachSpots, paintPoached, poachSpots, type PoachLayout } from './poachedGround.ts';
import { patchColor, patchBlend } from './patchwork.ts';
import type { NeighbourLand } from './patchwork.ts';
import { inVillage, type VillageShapeLayout } from './village.ts';
import { createOutbuildings, type OutbuildingsLayout } from './outbuildings.ts';
import { roadNetwork, pointAt, filletOutline, filletDistance, type RoadDef, type RoadSample } from './roads.ts';
import { paintMoor } from './moorPaint.ts';
import { overWater, siltAt } from './riverPlaces.ts';
import { pointInPolygon } from './polygons.ts';
import { cropMargins, type CropMargin, type LandmarkPlace } from './fieldLandmarks.ts';
import { heapPatches } from './pitGrowth.ts';
import { pitRide } from './pitScrub.ts';
import { pitWallColour } from './quarryTextures.ts';
import { trackRuts, grassTrackRuts, rutsAt, crossingAt, laneRutSpan, laneRuts as laneRutsOf, LANE_RUT_WIDE, type RutLine } from './trackRuts.ts';

import type { Fields } from './fields.ts';
import type { Hill } from './hill.ts';

type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };
type Random = () => number;
type Rgba = number[];
/** A 2D canvas to paint on: the page's, or a worker's offscreen one. */
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

type XZ = { x: number, z: number };
type Pt = number[];
/** A point along a road (roads.js `pointAt`): where, and the way it runs. */
type RoadPoint = XZ & { tx: number, tz: number };

/** A road of the network (roads.js) as the ground's painting reads it. */
export interface GroundRoad {
  id?: string;
  surface?: string;
  draw?: string;
  length: number;
  halfWidth: number;
  points: Pt[];
  samples: RoadSample[];
  segs: Array<{ a: XZ, tx: number, tz: number, len: number }>;
  pads: Array<XZ & { radius: number }>;
  fillets?: Array<XZ & { r: number, ux: number, uz: number, vx: number, vz: number }> | null;
  worn?: Pt[] | null; // [x, z, r]: ground trodden bare
  patches?: number;
  edge?: string;
  potholes?: Array<XZ & { r: number }> | null;
  washes?: Pt[] | null;
}

/** How the ground lies under a track: its height and how muddy it is, as the game shapes it (terrainHeight.ts). */
export interface GroundLie { heightAt(x: number, z: number): number; mudAt(x: number, z: number): number }

/** What a track of earth or stone has that the tarmac does not: see `planTrack`. */
export interface TrackPlan {
  puddles: Array<XZ & { r: number, tilt: number, rim: number }>;
  grips: Array<RoadPoint & { wobble: number }>;
  stones: number[];
  tufts: Array<XZ & { r: number, dock: boolean }>;
  crown: Array<{ s: number, len: number, w: number }>;
  gates: Array<{ s: number, smears: Array<{ s: number, across: number, rx: number, rz: number, a: number }> }>;
  worn: Pt[];
  ruts: RutLine; // the grass track's wheel lines, dealt from the farm's seed (trackRuts.ts, #833)
  bare: number[]; // 0..1 a metre, how far the grass track is worn down to the earth by wet ground or a slope (#1646); none for a stone one
  quiet: Array<[number, number]>; // stretches [from, to) in metres where it runs down the green lane, whose own ruts are painted there
}

/** What an old drive has that the plain road does not: see `planWear`. */
export interface RoadWear {
  patches?: Array<HandLaid<RoadPoint & { w: number, l: number, tone: number, shade: number }> & { over?: boolean }>;
  gravel?: Float64Array;
  potholes?: Array<XZ & { r: number, tilt: number, rim: number }>;
  washes?: Array<{ smears: Array<XZ & { rx: number, rz: number, a: number }>, straw: Array<XZ & { yaw: number, len: number }> }>;
}

/** The tarmac's speckle and bitten edge, and its wear: see `planRoad`. */
export type RoadPlan = { speckle: Float64Array, bites: Array<XZ & { rx: number, rz: number }> } & RoadWear;

const isRoadPlan = (p: RoadPlan | TrackPlan): p is RoadPlan => 'speckle' in p;

/** Something the JavaScript read without asking whether it was there, so its absence throws as it did. */
function need<T>(v: T | null | undefined, what: string): T {
  if (v === null || v === undefined) throw new TypeError(`no ${what}`);
  return v;
}
function wrongPlan(road: GroundRoad): never {
  throw new TypeError(`the ${road.id ?? 'road'}'s plan is not for its surface`);
}

/** The farm's layout as the ground's painting reads it (the rest goes on to the painters it hands it to). */
export interface GroundLayout extends OutbuildingsLayout, YardGroundLayout, RunLayout {
  roads?: RoadDef[] | null;
  neighbourLand?: (NeighbourLand & PoachLayout['neighbourLand']) | null;
  laneFittings?: PoachLayout['laneFittings'];
  yard: XZ & { radius: number };
  gate: XZ;
  trackHalfWidth: number;
  puddleRadius: number;
  fieldLandmarks?: LandmarkPlace[]; // what stands in a crop has ground round it that is never drilled (`cropMargins`)
  rutSeed?: number | null; // which ruts the farm's tracks have, dealt from its seed (trackRuts.ts `dealRuts`, #833)
}

/** The farm's track loop as the ground's painting reads it (track.ts): its points, the metres round to each and back to the first. */
interface GroundTrack { points: Pt[]; lengths: number[]; totalLength: number; sample(u: number): RoadPoint }

/** A point on a track's middle line and the metres along it, as the ruts are painted along it (`paintRuts`). */
type PathPoint = XZ & { s: number };
/** A track's ruts and the line they follow. */
interface RutRun { path: PathPoint[]; line: RutLine }

/** Everything the painters need that is the same for every window: see `createGroundPlan`. */
export interface GroundPlan {
  track: GroundTrack;
  layout: GroundLayout;
  fields: Fields | null | undefined;
  puddles: XZ[];
  bogs: Array<XZ & { radius: number }>;
  autumn: boolean;
  ob: ReturnType<typeof createOutbuildings>;
  roads: Array<{ road: GroundRoad, plan: RoadPlan | TrackPlan }>;
  loopRuts: RutRun; // the Home Loop's
  laneRuts: RutRun | null; // the green lane's, from its gate to the far side of the ford
}

/** A canvas's 2D context, which a canvas always has (the JavaScript read it without asking). */
function context2d(cv: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = cv.getContext('2d');
  if (!ctx) throw new TypeError('no 2D context');
  return ctx;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function rand(seed: number): Random {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function noiseCanvas(size: number, random: Random, colorFn: (v: number) => Rgba): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = context2d(c);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [r, g, b, a] = colorFn(random());
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Tiling greyscale noise used as a close-up detail layer. */
export function createDetailCanvas(size = 256): HTMLCanvasElement {
  const random = rand(7);
  const coarse = noiseCanvas(32, random, (v) => {
    const g = 110 + v * 120;
    return [g, g, g, 255];
  });
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = context2d(c);
  ctx.imageSmoothingEnabled = true;
  // Draw the coarse layer tiled 3x3 so the smoothing wraps at the edges.
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) ctx.drawImage(coarse, i * size, j * size, size, size);
  }
  const fine = noiseCanvas(size, random, (v) => {
    const g = v * 255;
    return [g, g, g, 90];
  });
  ctx.drawImage(fine, 0, 0);
  return c;
}

// ---- Painting the ground a window at a time -------------------------------------------------------------------------------------------------
//
// The ground is painted as you come near it, a tile at a time (groundPaint.js), and once coarsely over the whole of it for what is far off. Both
// run the same painters over a `window`, a rectangle of the ground in metres, onto a canvas that holds just that. So that one window paints exactly
// what the next does where they meet, no random number is drawn in order: each belongs to what it is for (cell 12, 40 of the pit's floor; stone
// 8,031) and comes from `hash01` or `itemRandom`, the same whichever window is being painted and whatever else is skipped.

const mix = (a: number, b: number): number => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
};

/** A number from 0 to 1 for cell (i, j) of kind `salt`: the same every time. */
export const hash01 = (salt: number, i: number, j = 0): number => mix(mix(salt, i | 0), j | 0) / 4294967296;

/** A stream of numbers from 0 to 1 for item `i` of kind `salt` (a stone, a leaf): the same every time, and nothing to do with the other items'. */
export function itemRandom(salt: number, i: number): Random {
  let a = mix(salt, i | 0);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What each kind of random number is for.
const S = {
  blotch: 1, mid: 2, fine: 3, stubble: 10, hillGrass: 20, tussock: 21, woodEdge: 22, woodCell: 23, laneB: 25, stream: 26, ford: 27, paddock: 28, mud: 29, tuft: 30, pondA: 31,
  woodFloor: 40, leaf: 41, trailSpeck: 42, rootA: 43, mottleWood: 44, pondB: 45, quarryField: 50, grit: 51, gritJ: 52, stone: 53, heap: 54, fleck: 55, pondC: 56, roughField: 57,
  quarryTuft: 70, // and 71, 72
  rootLip: 73,
  barnWear: 60, straw: 61, mottle: 62, bog: 63, slab: 64,
  rutLoop: 80, rutLane: 81, rutTrack: 82, // and on, one for each track
  cropMargin: 85, // and on, one for each
  trackWander: 90, trackGrass: 91, trackEdge: 92, trackMiddle: 93, // the grass track's wear (#1646)
};

const INFINITE = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
const WORK = 2500; // canvas calls (or about that much else) between one pause and the next, a millisecond or so

/** What the painters draw with: see `paintContext`. */
export interface PaintContext {
  ctx: Ctx;
  win: Rect;
  s: number;
  fine: boolean;
  toPx: (x: number, z: number) => [number, number];
  inWin(x: number, z: number, m?: number): boolean;
  over(r: Rect, m?: number): boolean;
  due(n?: number): boolean;
}

/**
 * What the painters draw with: a canvas `ctx` that holds the ground's rectangle `win` ({ minX, maxX, minZ, maxZ }, metres) at `s` pixels a metre.
 * `fine` is whether detail finer than a pixel or two is worth drawing (not on the coarse overview), and `due(n)` says when to pause.
 */
export function paintContext(ctx: Ctx, win: Rect, s: number, { fine = s >= 4, toPx }: { fine?: boolean, toPx?: PaintContext['toPx'] | null } = {}): PaintContext {
  let work = 0;
  return {
    ctx,
    win,
    s,
    fine,
    toPx: toPx ?? ((x, z) => [(x - win.minX) * s, (z - win.minZ) * s]),
    /** Whether (x, z) is within `m` metres of the window. */
    inWin: (x, z, m = 0) => x > win.minX - m && x < win.maxX + m && z > win.minZ - m && z < win.maxZ + m,
    /** Whether the rectangle `r` is within `m` metres of the window. */
    over: (r, m = 0) => r.maxX > win.minX - m && r.minX < win.maxX + m && r.maxZ > win.minZ - m && r.minZ < win.maxZ + m,
    /** Count `n` more calls' worth of work and say whether it is time to pause (the caller yields). */
    due: (n = 1) => ((work += n) >= WORK ? ((work = 0), true) : false),
  };
}

/** The indices `k` of `lo + k * step` (below `hi`) that fall within a window's span `wlo` to `whi` widened by `margin`: [from, to). */
function span(lo: number, hi: number, step: number, wlo: number, whi: number, margin = 0): number[] {
  const k0 = Math.max(0, Math.floor((wlo - margin - lo) / step));
  const k1 = Math.min(Math.ceil((hi - lo) / step), Math.ceil((whi + margin - lo) / step));
  return [k0, Math.max(k0, k1)];
}

/** Whether a run of [x, z] points (or { x, z }) has any piece within `m` metres of the window. */
function pathNear(c: Pick<PaintContext, 'over'>, pts: Array<number[] | { x: number, z: number }>, m: number, closed = false): boolean {
  const get = (p: number[] | { x: number, z: number }): number[] => (Array.isArray(p) ? p : [p.x, p.z]);
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = get(pts[i]);
    const [bx, bz] = get(pts[(i + 1) % pts.length]);
    if (c.over({ minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) }, m)) return true;
  }
  return false;
}

/** Everything the painters need that is the same for every window, made once: the outbuildings, the roads and their speckle. */
export function createGroundPlan({ track, layout, fields, puddles = [], bogs = [], autumn = false, ground = null }: {
  track: GroundTrack, layout: GroundLayout, fields: Fields, puddles?: XZ[], bogs?: Array<XZ & { radius: number }>, autumn?: boolean, ground?: GroundLie | null,
}): GroundPlan {
  const net = roadNetwork(layout);
  const all: GroundRoad[] = net.roads;
  const roads: GroundPlan['roads'] = all.filter((r) => r.draw === 'ground')
    .map((road) => ({ road, plan: road.surface === 'tarmac' ? groundRoadPlan(road, fields) : planTrack(road, fields, rand(5 + all.indexOf(road)), layout.rutSeed, road.id === 'boundaryTrack' ? ground : null) })); // the way to the moor gate is only trodden, and stays faint (#1648)
  // The tarmac goes on last, so a track that crosses it (the boundary track over the drive by the grid, #1200) meets it rather than cutting through it.
  roads.sort((a, b) => Number(a.road.surface === 'tarmac') - Number(b.road.surface === 'tarmac'));
  // The loop's ruts run round it and on into their start; the lane's from its gate through the ford, as its old dabs did.
  const loopPath: PathPoint[] = track.points.map((p, i) => ({ x: p[0], z: p[1], s: track.lengths[i] }));
  loopPath.push({ x: track.points[0][0], z: track.points[0][1], s: track.totalLength });
  const loopRuts = { path: loopPath, line: trackRuts(layout.rutSeed, 'loop', track.totalLength, { closed: true, room: layout.trackHalfWidth }) };
  const hill = fields?.hill;
  let laneRuts: RutRun | null = null;
  if (hill) {
    const [from, to] = laneRutSpan(hill);
    const path: PathPoint[] = [];
    for (let s = 0; s < to - from + 1; s++) path.push({ x: hill.lane.x, z: from + Math.min(s, to - from), s: Math.min(s, to - from) });
    laneRuts = { path, line: laneRutsOf(layout.rutSeed, hill) };
  }
  return { track, layout, fields, puddles, bogs, autumn, ob: createOutbuildings(layout), roads, loopRuts, laneRuts };
}

/** A number under 1,000 of each track's own, from its id, so its ruts' strokes draw random numbers apart from another track's. */
function trackSalt(id: string | undefined): number {
  let h = 0;
  for (const ch of id ?? '') h = (h * 31 + ch.charCodeAt(0)) % 997;
  return h;
}

/** How a track's ruts are painted: each wheel line's colour `s` metres along, its darker bottom, the worn ground between and the crown's grass. */
interface RutLook {
  rut: (s: number, wheel?: number) => string;
  core: string;
  band?: string;
  crown?: string;
  quiet?: Array<[number, number]>;
  wide?: number;
  fadeEnd?: number;
  /** How wheel line `wheel` is worn `s` m along: its width and its depth times these, and never shallower than `least` (#1646). */
  worn?: (s: number, wheel: number) => { wide: number, deep: number, least: number };
}

/** 0..1 how strongly a track's own ruts are painted `s` m along: fading out over 6 m into a stretch where another track's are (`quiet`). */
function besideQuiet(quiet: ReadonlyArray<readonly [number, number]>, s: number): number {
  let f = 1;
  for (const [q0, q1] of quiet) if (s >= q0 && s < q1) f = Math.min(f, Math.max(0, 1 - Math.min(s - q0, q1 - s) / 6));
  return f;
}

/** Each place `step` m apart along `path` that is within `reach` m of the window: `draw(s, x, z, tx, tz, k)`, `k` its count along the track, so every window has the same ones. */
function alongPath(c: PaintContext, path: PathPoint[], step: number, reach: number, draw: (s: number, x: number, z: number, tx: number, tz: number, k: number) => void): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const len = b.s - a.s;
    if (len <= 0 || !c.over({ minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) }, reach + 0.5)) continue;
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    for (let k = Math.ceil(a.s / step); k * step < b.s; k++) {
      const s = k * step;
      const x = a.x + ((b.x - a.x) * (s - a.s)) / len;
      const z = a.z + ((b.z - a.z) * (s - a.s)) / len;
      if (c.inWin(x, z, reach)) draw(s, x, z, (b.x - a.x) / d, (b.z - a.z) / d, k);
    }
  }
}

/**
 * Paints a track's ruts (`line`, trackRuts.ts) along `path` over the window of `c`: each wheel line as a run of short soft-ended strokes a few
 * centimetres apart, so its line, width and depth change along it as the farm dealt them and its edge is never ruled. Each stroke is placed by
 * its count along the track and its own random numbers (`salt`), so every window paints the same ones.
 */
function paintRuts(c: PaintContext, { path, line }: RutRun, look: RutLook, salt: number): void {
  const { ctx, s: px } = c;
  const step = Math.max(0.15, 1.5 / px); // a stroke every 15 cm on a painted tile, fewer and longer on the coarse overview
  ctx.save();
  ctx.lineCap = 'round';
  /** One stroke `len` m long across the way (tx, tz) at `off` m to its left, `width` wide, laid so a run of them every `every` m is `opacity` dark. */
  const stroke = (x: number, z: number, tx: number, tz: number, off: number, width: number, opacity: number, style: string, len: number, every: number): void => {
    if (opacity < 0.01 || width <= 0) return;
    const cx = x - tz * off;
    const cz = z + tx * off;
    const overlap = Math.max(1, (len + 0.785 * width) / every); // how many round-ended strokes cover a point of the line, on average across it
    ctx.globalAlpha = 1 - (1 - Math.min(0.97, opacity)) ** (1 / overlap);
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, width * px);
    const [ax, az] = c.toPx(cx - (tx * len) / 2, cz - (tz * len) / 2);
    const [bx, bz] = c.toPx(cx + (tx * len) / 2, cz + (tz * len) / 2);
    ctx.beginPath();
    ctx.moveTo(ax, az);
    ctx.lineTo(bx, bz);
    ctx.stroke();
  };
  /**
   * 0..1 how strongly the ruts are painted: fading out over 6 m into a stretch where another track's are painted (`quiet`), and over the
   * last `fadeEnd` m, so where one track's ruts give way to another's they cross-fade rather than step.
   */
  const fade = (s: number): number => {
    const f = look.fadeEnd ? Math.min(1, Math.max(0, (line.length - s) / look.fadeEnd)) : 1;
    return Math.min(f, besideQuiet(look.quiet ?? [], s));
  };
  /** Each stroke's place along the path that is near the window: `draw(s, x, z, tx, tz, k)`, `k` its count along the track. */
  const along = (draw: (s: number, x: number, z: number, tx: number, tz: number, k: number) => void): void => alongPath(c, path, step, 3.5, draw); // a rut reaches at most a track's half width and a crossing's wheel from the middle line: 3.5 m covers every track's
  // The worn ground the wheels run over first, every other stroke as it is wide, so the crown and the ruts lie on it.
  if (look.band) {
    const band = look.band;
    along((s, x, z, tx, tz, k) => {
      const f = fade(s);
      if (k % 2 === 0 && f > 0) stroke(x, z, tx, tz, rutsAt(line, s).centre, rutsAt(line, s).gap + 0.1, 0.45 * f, band, step * 1.5, step * 2);
    });
  }
  along((s, x, z, tx, tz, k) => {
    const f = fade(s);
    if (f <= 0) return;
    const random = itemRandom(salt, k);
    const here = rutsAt(line, s);
    // The crown's grass between the wheels, thicker and thinner.
    if (look.crown && k % 2 === 0) stroke(x, z, tx, tz, here.centre + (random() - 0.5) * 0.08, 0.22 + 0.25 * here.crown, f * here.crown * (0.45 + 0.25 * random()), look.crown, step * 1.5, step * 2);
    const wheels = [...here.wheels, ...(crossingAt(line, s) ?? [])];
    wheels.forEach((w, i) => {
      const worn = look.worn?.(s, i);
      const depth = worn ? Math.min(1, Math.max(worn.least, w.depth * worn.deep)) : w.depth;
      const off = w.off + (random() - 0.5) * 0.04;
      const width = w.width * (look.wide ?? 1) * (worn?.wide ?? 1) * (0.88 + 0.24 * random());
      stroke(x, z, tx, tz, off, width, f * Math.min(0.97, 1.15 * depth), look.rut(s, i), step * 0.7, step);
      stroke(x, z, tx, tz, off + (random() - 0.5) * width * 0.2, width * 0.35, f * 0.8 * depth ** 1.5, look.core, step * 0.7, step);
    });
  });
  ctx.restore();
}

/**
 * Paints `plan` (createGroundPlan) over the window of `c` (paintContext), as a generator that pauses now and then: run it with `.next()` for as
 * long as there is time. The grass, the farmland beyond the hedges, the stubble fields, the tarmac, the hill, the wood and the pit, the worn
 * yard and gateways, the muddy track with its ruts, then the bogs and puddles.
 */
export function* paintGround(plan: GroundPlan, c: PaintContext): Generator<undefined, void, unknown> {
  const { ctx, s } = c;
  const { track, layout, fields, puddles, bogs, autumn } = plan;
  yield* paintBase(c);
  yield;
  if (fields) {
    paintPatchwork(c, fields, layout, layout.neighbourLand);
    yield;
    paintStubble(c, fields);
    paintCropMargins(c, cropMargins(layout.fieldLandmarks ?? []));
    yield;
    for (const { road, plan: roadPlan } of plan.roads) {
      // Each road's plan was made by its surface (createGroundPlan), so a tarmac road always has the road's plan.
      if (road.surface === 'tarmac') drawRoad(c, road, isRoadPlan(roadPlan) ? roadPlan : wrongPlan(road));
      else yield* paintTrack(c, road, isRoadPlan(roadPlan) ? wrongPlan(road) : roadPlan);
    }
    yield;
    if (fields.hill) yield* paintHill(c, fields, plan.laneRuts);
    yield* paintMoor(c, layout); // the common beyond Back Lane (#713)
    if (fields.woods) yield* paintWoods(c, fields, autumn);
    if (fields.quarry) yield* paintQuarry(c, fields.quarry);
  }

  // Worn yard and gateway.
  const wear = (x: number, z: number, r: number, color: string): void => {
    if (!c.inWin(x, z, r)) return;
    const [px, pz] = c.toPx(x, z);
    const g = ctx.createRadialGradient(px, pz, 0, px, pz, r * s);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r * s, pz - r * s, r * 2 * s, r * 2 * s);
  };
  const { yard, gate } = layout;
  if (layout.farmstead?.slab) {
    paintYardConcrete(c, ctx, s, layout, hash01); // the new farm's yard is old concrete, not bare earth (#682, #817)
    paintHardcore(c, ctx, s, layout, hash01);
    paintYardWear(c, ctx, s, layout);
  }
  else {
    wear(yard.x, yard.z, yard.radius * 0.8, 'rgba(105,92,66,0.85)');
    wear(yard.x - 4, yard.z + 2, yard.radius * 0.45, 'rgba(92,80,58,0.7)');
  }
  wear(gate.x, gate.z - 3, 7, 'rgba(90,72,48,0.8)');
  paintOutbuildings(c, plan, wear); // its own draws, leaving the rest of the ground as it was
  paintAnimalRuns(c, ctx, s, layout, itemRandom); // the hens' scratched run and the pig's muddy sty (#1396)
  if (fields) yield* paintPoached(c, ctx, s, layout, itemRandom); // her herd's mud in the neighbour's gateways and round her troughs and feeders (#1490)
  if (fields) yield* paintPoached(c, ctx, s, layout, itemRandom, { spots: lanePoachSpots(layout), first: poachSpots(layout).length }); // and Back Lane's gateways (#1747)
  yield;

  // Track.
  const pts = track.points;
  const onTrack = pathNear(c, pts, 6, true);
  const strokeLoop = (offset: number, widthM: number, style: string, alpha = 1, blur = 0): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = style;
    ctx.lineWidth = widthM * s;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (blur) ctx.filter = `blur(${blur}px)`;
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const a = pts[i % pts.length];
      const b = pts[(i + 1) % pts.length];
      const tx = b[0] - a[0];
      const tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1;
      const [px, pz] = c.toPx(a[0] - (tz / tl) * offset, a[1] + (tx / tl) * offset);
      if (i === 0) ctx.moveTo(px, pz);
      else ctx.lineTo(px, pz);
    }
    ctx.stroke();
    ctx.restore();
  };
  const hw = layout.trackHalfWidth;
  if (onTrack) {
    strokeLoop(0, hw * 2 + 2.4, '#6e6440', 0.55, 6);
    strokeLoop(0, hw * 2 + 0.6, '#5b4a31', 0.9, 3);
    strokeLoop(0, hw * 2 - 0.4, '#54422b', 1, 1);
    yield;

    // Mottling on the mud so it isn't a flat colour.
    if (c.fine) {
      for (let i = 0; i < 6000; i++) {
        const random = itemRandom(S.mottle, i);
        const p = track.sample(random());
        const lat = (random() * 2 - 1) * hw;
        const x = p.x - p.tz * lat;
        const z = p.z + p.tx * lat;
        const rr = 0.1 + random() * 0.35;
        const dark = random() < 0.55;
        const sq = 1 + random();
        const turn = random() * Math.PI;
        if (!c.inWin(x, z, rr * 2)) continue;
        const [px, pz] = c.toPx(x, z);
        ctx.fillStyle = dark ? 'rgba(40,30,18,0.35)' : 'rgba(120,100,70,0.25)';
        ctx.beginPath();
        ctx.ellipse(px, pz, rr * s * sq, rr * s, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    yield;
    // The ruts, the darker ground they run over and the grass between them, wandering as the farm dealt them (#833): over the mottling, so they
    // read as two wheel lines and not as more of its blotches.
    paintRuts(c, plan.loopRuts, { rut: () => '#3b2c1c', core: '#2f2316', band: '#4d3c27', crown: '#5d6436' }, S.rutLoop);
  }

  // Bogs: a churned, dark, wet patch with a ragged edge.
  bogs.forEach((b, bi) => {
    if (!c.inWin(b.x, b.z, b.radius * 1.2)) return;
    const [px, pz] = c.toPx(b.x, b.z);
    const r = b.radius * 1.15 * s;
    const g = ctx.createRadialGradient(px, pz, 0, px, pz, r);
    g.addColorStop(0, 'rgba(30,22,13,0.97)');
    g.addColorStop(0.55, 'rgba(38,28,16,0.9)');
    g.addColorStop(0.8, 'rgba(52,40,24,0.55)');
    g.addColorStop(1, 'rgba(52,40,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, pz - r, r * 2, r * 2);
    if (!c.fine) return;
    for (let i = 0; i < 60; i++) {
      const random = itemRandom(S.bog, bi * 100 + i);
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * r * 0.8;
      ctx.fillStyle = random() < 0.5 ? 'rgba(20,14,8,0.5)' : 'rgba(70,55,35,0.35)';
      ctx.beginPath();
      ctx.ellipse(px + Math.cos(a) * d, pz + Math.sin(a) * d, (0.15 + random() * 0.4) * s, (0.08 + random() * 0.2) * s, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Puddle surrounds, darker and wetter.
  for (const p of puddles) {
    if (!c.inWin(p.x, p.z, layout.puddleRadius * 1.3)) continue;
    const [px, pz] = c.toPx(p.x, p.z);
    const r = layout.puddleRadius * 1.3 * s;
    const g = ctx.createRadialGradient(px, pz, 0, px, pz, r);
    g.addColorStop(0, 'rgba(38,28,18,0.95)');
    g.addColorStop(0.7, 'rgba(48,36,22,0.7)');
    g.addColorStop(1, 'rgba(48,36,22,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, pz - r, r * 2, r * 2);
  }
}

/** Grass with blotchy variation: three layers of smoothed noise, 8.75 m, 1.6 m and 0.4 m across (the last only where a pixel is smaller than it). */
function* paintBase(c: PaintContext): Generator<undefined, void, unknown> {
  const { ctx, win, s } = c;
  ctx.fillStyle = '#5f7d3b';
  ctx.fillRect(0, 0, Math.ceil((win.maxX - win.minX) * s), Math.ceil((win.maxZ - win.minZ) * s));
  noiseLayer(c, 8.75, S.blotch, (v) => [70 + v * 50, 100 + v * 45, 40 + v * 20, 120]);
  yield;
  noiseLayer(c, 420 / 256, S.mid, (v) => [60 + v * 60, 90 + v * 60, 35 + v * 25, 70]);
  yield;
  if (c.fine) noiseLayer(c, 420 / 1024, S.fine, (v) => (v > 0.5 ? [140, 160, 80, 40] : [30, 50, 20, 50]));
}

/**
 * Noise in squares `cell` metres across, kept where they are on the ground whatever the window, drawn smoothed over the window (or over the part of it
 * inside `box`). `colorFn(v, x, z)` gives a square's [r, g, b, a] from its number and its corner on the ground, in metres.
 */
function noiseLayer(c: PaintContext, cell: number, salt: number, colorFn: (v: number, x: number, z: number) => Rgba, box: Rect = INFINITE): void {
  const { ctx, win, s } = c;
  const i0 = Math.floor(Math.max(win.minX, box.minX) / cell) - 1;
  const j0 = Math.floor(Math.max(win.minZ, box.minZ) / cell) - 1;
  const nx = Math.ceil(Math.min(win.maxX, box.maxX) / cell) + 1 - i0;
  const nz = Math.ceil(Math.min(win.maxZ, box.maxZ) / cell) + 1 - j0;
  if (nx <= 0 || nz <= 0) return;
  const cv = document.createElement('canvas');
  cv.width = nx;
  cv.height = nz;
  const g = context2d(cv);
  const img = g.createImageData(nx, nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [r, gr, b, a] = colorFn(hash01(salt, i0 + i, j0 + j), (i0 + i) * cell, (j0 + j) * cell);
      const o = (j * nx + i) * 4;
      img.data[o] = r;
      img.data[o + 1] = gr;
      img.data[o + 2] = b;
      img.data[o + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(cv, (i0 * cell - win.minX) * s, (j0 * cell - win.minZ) * s, nx * cell * s, nz * cell * s);
}

/**
 * The hill through the south gate (world/hill.js): the pasture's rough, coarser and yellower than Home Ground's, browner under the
 * bracken; leaf litter in the wood; the lane's two worn wheel tracks with grass up the middle, muddy down to the ford; and the stream's bed,
 * dark silt along it and pale gravel where the ford is.
 */
function* paintHill(c: PaintContext, fields: Pick<Fields, 'hill' | 'brook'>, lanes: RutRun | null): Generator<undefined, void, unknown> {
  const { ctx, s, win } = c;
  const hill = fields.hill;
  if (!hill) throw new TypeError('no hill to paint'); // (painted only where there is one, as the JavaScript read it)
  const p = hill.pasture;
  const fine = c.fine;
  const cell = (x: number, z: number, w: number, h: number, color: string): void => {
    const [px, pz] = c.toPx(x, z);
    ctx.fillStyle = color;
    ctx.fillRect(px, pz, w * s, h * s);
  };
  if (c.over(p, 2)) {
    const [ax0, ax1] = span(p.minX, p.maxX, 1, win.minX, win.maxX, 1);
    const [az0, az1] = span(p.minZ, p.maxZ, 1, win.minZ, win.maxZ, 1);
    for (let kx = ax0; kx < ax1; kx++) {
      for (let kz = az0; kz < az1; kz++) {
        const x = p.minX + kx;
        const z = p.minZ + kz;
        if (p.points && !hill.inPasture(x + 0.5, z + 0.5)) continue; // the new farm's pasture has an irregular edge: its rectangle's corners are other fields
        const v = hash01(S.hillGrass, kx, kz);
        cell(x, z, 1, 1, `rgba(${130 + v * 40},${128 + v * 30},${60 + v * 20},0.22)`);
        const b = hill.brackenAt(x + 0.5, z + 0.5);
        if (b > 0) cell(x, z, 1, 1, `rgba(${88 + v * 30},${80 + v * 20},${42},${0.45 * b})`);
        if (hill.gorseGroundAt(x + 0.5, z + 0.5)) cell(x, z, 1, 1, 'rgba(50,62,30,0.35)');
      }
      if (c.due((az1 - az0) * 3)) yield;
    }
    // Tussocks: little dark and light clumps.
    if (fine) {
      for (let i = 0; i < 9000; i++) {
        const random = itemRandom(S.tussock, i);
        const x = p.minX + random() * (p.maxX - p.minX);
        const z = p.minZ + random() * (p.maxZ - p.minZ);
        const dark = random() < 0.5;
        const rx = (0.2 + random() * 0.3) * s;
        const rz = (0.15 + random() * 0.2) * s;
        const turn = random() * Math.PI;
        if (!c.inWin(x, z, 1) || (p.points && !hill.inPasture(x, z))) continue;
        const [px, pz] = c.toPx(x, z);
        ctx.fillStyle = dark ? 'rgba(45,60,25,0.35)' : 'rgba(170,165,95,0.3)';
        ctx.beginPath();
        ctx.ellipse(px, pz, rx, rz, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    yield;
    // The wood's floor, its edge ragged.
    const wood = hill.inWood;
    const ws = fine ? 0.5 : 2;
    const [bx0, bx1] = span(p.minX, p.maxX, ws, win.minX, win.maxX, 3);
    const [bz0, bz1] = span(p.minZ, p.maxZ, ws, win.minZ, win.maxZ, 3);
    for (let kx = bx0; kx < bx1; kx++) {
      for (let kz = bz0; kz < bz1; kz++) {
        const x = p.minX + kx * ws;
        const z = p.minZ + kz * ws;
        if (!wood(x, z, -2 + hash01(S.woodEdge, kx, kz) * 4)) continue;
        const v = hash01(S.woodCell, kx, kz);
        cell(x, z, ws, ws, `rgba(${70 + v * 30},${52 + v * 20},${30 + v * 12},0.7)`);
      }
      if (c.due((bz1 - bz0) * 2)) yield;
    }
  }

  // The lane: two wheel tracks the length of it, worn bare, with the grass between, wandering as the farm dealt them (#833); mud towards the
  // ford, coming in over 8 m rather than at a line (#675's walk).
  const lane = hill.lane;
  const [laneFrom] = laneRutSpan(hill);
  if (lanes) {
    const mudFrom = hill.streamZ(lane.x) - 12;
    const rut = (along: number): string => {
      const muddy = Math.round(Math.min(1, Math.max(0, (laneFrom + along - mudFrom) / 8)) * 20) / 20;
      const mix = (dry: number, wet: number): number => Math.round(dry + (wet - dry) * muddy);
      return `rgba(${mix(110, 60)},${mix(92, 45)},${mix(62, 28)},${(0.8 + 0.15 * muddy).toFixed(2)})`;
    };
    // A tractor's tyres as well as a quad's: wider than the loop's. They fade out past the ford, where the grass track's take over.
    paintRuts(c, lanes, { rut, core: 'rgba(52,39,26,0.85)', wide: LANE_RUT_WIDE, fadeEnd: 6 }, S.rutLane);
  }

  if (hill.west) yield* paintPaddocks(c, hill);

  // The stream's bed: silt along it, the ford's gravel pale and stony.
  const ss = fine ? 0.5 : 1;
  const [sx0, sx1] = span(p.minX - 3, p.maxX + 3, ss, win.minX, win.maxX, 3);
  for (let kx = sx0; kx < sx1; kx++) {
    const x = p.minX - 3 + kx * ss;
    const sz = hill.streamZ(x);
    const half = hill.halfAt(x);
    const zlo = sz - half - 1;
    const [kz0, kz1] = span(zlo, sz + half + 1, ss, win.minZ, win.maxZ, 1);
    for (let kz = kz0; kz < kz1; kz++) {
      const z = zlo + kz * ss;
      const r = Math.abs(z - sz) / (half + 1);
      const ford = Math.abs(x - lane.x) < lane.halfWidth + 2.5;
      const v = hash01(S.stream, Math.round(x / ss), Math.round(z / ss));
      const color = ford ? `rgba(${120 + v * 40},${110 + v * 35},${90 + v * 30},${0.9 - r * 0.4})` : `rgba(${50 + v * 20},${42 + v * 15},${30 + v * 10},${0.95 - r * 0.5})`;
      cell(x, z, ss, ss, color);
    }
    if (c.due(kz1 - kz0)) yield;
  }
  // On the new farm the river carries the same silt on east from the stream's end, so the bank's dirt doesn't stop square where it starts (#565).
  const brook = fields.brook;
  if (brook?.river?.bends) {
    const bx0 = p.maxX + 3;
    const [bk0, bk1] = span(bx0, brook.maxX, ss, win.minX, win.maxX, 3);
    // With shaped banks (#999) the bars' gravel is painted pale on the inside of each bend, and the crossing's landings and the drinking places dark
    // with poached mud (`mudAt`, which was grip only), in soft daubs so their edges are ragged rather than a row of squares.
    const ext = brook.banks ? brook.banks.landing + 1 : 1;
    // By the lane's bridge the channel is cut full width right up to its walls (#1724), where a culvert's would narrow, so the silt keeps its width there too.
    const cut = brook.bridge ? brook.culvert : null;
    const wide = (x: number): number => {
      if (!cut) return x;
      const d = x + ss / 2 - cut.x;
      const past = cut.half + cut.ease + ss;
      return Math.abs(d) > cut.half - ss && Math.abs(d) < past ? cut.x + Math.sign(d) * past : x;
    };
    for (let kx = bk0; kx < bk1; kx++) {
      const x = bx0 + kx * ss;
      const sz = brook.zAt(x);
      const half = brook.halfAt(wide(x));
      const soft = smoothstep(brook.river.fromX, brook.river.fromX + brook.river.rampIn, x);
      const zlo = sz - half - ext;
      const [kz0, kz1] = span(zlo, sz + half + ext, ss, win.minZ, win.maxZ, 1);
      for (let kz = kz0; kz < kz1; kz++) {
        const z = zlo + kz * ss;
        const r = Math.abs(z - sz) / (half + 1);
        const v = hash01(S.stream, Math.round(x / ss), Math.round(z / ss));
        // It fades out up the bank (#1534, and the river's too since #563): cut off at an edge, that edge lay on the bank's facets and showed as a row of teeth or squares.
        if (r <= 1 + soft * 0.35) cell(x, z, ss, ss, `rgba(${50 + v * 20},${42 + v * 15},${30 + v * 10},${(0.95 - r * 0.5) * (1 - soft * smoothstep(0.55, 1.35, r))})`);
        if (!brook.banks) continue;
        const bar = brook.barAt(x, z);
        const mud = brook.mudAt(x, z);
        if (bar < 0.1 && mud < 0.1) continue;
        const [px, pz] = c.toPx(x + ss * (0.2 + v * 0.6), z + ss * (0.8 - v * 0.6));
        const rad = ss * s * (0.55 + v * 0.4);
        if (bar >= 0.1) {
          // The bar's own tone under its pebbles (riverBars.ts, #1678): dark and damp by the water, paler and drier up it, and sand where silt has settled.
          const dry = smoothstep(-0.02, 0.28, overWater(brook, x, z));
          const silt = siltAt(x, z) * 0.7;
          const tone = [[74, 134, 158], [66, 126, 142], [50, 110, 108]].map(([damp = 0, top = 0, sand = 0]) => (damp + (top - damp) * dry) * (1 - silt) + sand * (0.6 + 0.4 * dry) * silt + v * 14);
          ctx.fillStyle = `rgba(${tone[0]},${tone[1]},${tone[2]},${Math.min(0.92, bar * 0.95)})`;
          ctx.beginPath();
          ctx.ellipse(px, pz, rad, rad * 0.8, v * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        if (mud >= 0.1) {
          ctx.fillStyle = `rgba(${56 + v * 14},${42 + v * 10},${28 + v * 8},${Math.min(0.88, mud * 0.95)})`;
          ctx.beginPath();
          ctx.ellipse(px, pz, rad * 1.1, rad * 0.9, v * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (c.due(kz1 - kz0)) yield;
    }
  }
  // Stones in the ford.
  if (fine) {
    for (let i = 0; i < 500; i++) {
      const random = itemRandom(S.ford, i);
      const x = lane.x + (random() - 0.5) * (lane.halfWidth * 2 + 5);
      const z = hill.streamZ(x) + (random() - 0.5) * hill.halfAt(x) * 2.2;
      const light = random() < 0.5;
      const rx = (0.05 + random() * 0.1) * s;
      const rz = (0.04 + random() * 0.08) * s;
      const turn = random() * Math.PI;
      if (!c.inWin(x, z, 1)) continue;
      const [px, pz] = c.toPx(x, z);
      ctx.fillStyle = light ? 'rgba(165,155,135,0.8)' : 'rgba(85,78,65,0.7)';
      ctx.beginPath();
      ctx.ellipse(px, pz, rx, rz, turn, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * The two fields beside the lane: rough grazing like the pasture's but greener, the wet meadow's sedgy patches and the pond's silt, and the mud
 * of the track in to the water and round the gateways (hill.mudAt).
 */
function* paintPaddocks(c: PaintContext, hill: Hill): Generator<undefined, void, unknown> {
  const { ctx, s, win } = c;
  const fine = c.fine;
  const cell = (x: number, z: number, w: number, h: number, color: string): void => {
    const [px, pz] = c.toPx(x, z);
    ctx.fillStyle = color;
    ctx.fillRect(px, pz, w * s, h * s);
  };
  // (painted where there is a west paddock, which comes with the east one and the pond: the JavaScript read them without asking)
  const both = [need(hill.west, 'west paddock'), need(hill.east, 'east paddock')];
  both.forEach((r, ri) => {
    if (!c.over(r, 2)) return;
    paddockCells(c, hill, r, ri, cell);
  });
  yield;
  for (const [ri, r] of both.entries()) {
    if (!fine || !c.over(r, 2)) continue;
    for (let i = 0; i < 3000; i++) {
      const random = itemRandom(S.tuft + ri * 10, i);
      const x = r.minX + random() * (r.maxX - r.minX);
      const z = r.minZ + random() * (r.maxZ - r.minZ);
      const dark = random() < 0.5;
      const rx = (0.2 + random() * 0.3) * s;
      const rz = (0.15 + random() * 0.2) * s;
      const turn = random() * Math.PI;
      if (!c.inWin(x, z, 1) || (r.points && !(ri === 0 ? hill.inWest(x, z) : hill.inEast(x, z)))) continue;
      const [px, pz] = c.toPx(x, z);
      ctx.fillStyle = dark ? 'rgba(45,62,28,0.32)' : 'rgba(165,160,95,0.28)';
      ctx.beginPath();
      ctx.ellipse(px, pz, rx, rz, turn, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Rushes in dark patches round the pond, the silt of its bed under the water.
  const pond = need(hill.pond, 'paddock pond');
  const ps = fine ? 0.5 : 1;
  const [px0, px1] = span(pond.x - pond.rx * 1.4, pond.x + pond.rx * 1.4, ps, win.minX, win.maxX, 1);
  const [pz0, pz1] = span(pond.z - pond.rz * 1.4, pond.z + pond.rz * 1.4, ps, win.minZ, win.maxZ, 1);
  for (let kx = px0; kx < px1; kx++) {
    for (let kz = pz0; kz < pz1; kz++) {
      const x = pond.x - pond.rx * 1.4 + kx * ps;
      const z = pond.z - pond.rz * 1.4 + kz * ps;
      const r = Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz);
      const v = hash01(S.pondA, Math.round(x / ps), Math.round(z / ps));
      if (r < 0.75) cell(x, z, ps, ps, `rgba(${46 + v * 18},${40 + v * 14},${30 + v * 8},0.95)`);
      else if (r < 1.3 && v < 0.5) cell(x, z, ps, ps, `rgba(${52 + v * 20},${70 + v * 20},${34},${0.5 * (1.3 - r)})`);
    }
  }
}

function paddockCells(c: PaintContext, hill: Hill, r: Rect & { points?: unknown }, ri: number, cell: (x: number, z: number, w: number, h: number, color: string) => void): void {
  const { ctx, s, win } = c;
  const [kx0, kx1] = span(r.minX, r.maxX, 1, win.minX, win.maxX, 2);
  const [kz0, kz1] = span(r.minZ, r.maxZ, 1, win.minZ, win.maxZ, 2);
  for (let kx = kx0; kx < kx1; kx++) {
    for (let kz = kz0; kz < kz1; kz++) {
      const x = r.minX + kx;
      const z = r.minZ + kz;
      if (r.points && !(ri === 0 ? hill.inWest(x + 0.5, z + 0.5) : hill.inEast(x + 0.5, z + 0.5))) continue; // the new farm's fields have outlines: the rectangle's corners are others
      const v = hash01(S.paddock + ri, kx, kz);
      cell(x, z, 1, 1, `rgba(${110 + v * 30},${124 + v * 30},${56 + v * 20},0.2)`);
      // Mud in soft daubs, so the edge of a track or a shore is not a row of squares.
      for (let k = 0; k < 2; k++) {
        const random = itemRandom(S.mud + ri * 10 + k, kx * 4096 + kz);
        const mx = x + random();
        const mz = z + random();
        const m = hill.mudAt(mx, mz);
        if (m < 0.1) continue;
        const [px, pz] = c.toPx(mx, mz);
        ctx.fillStyle = `rgba(${62 + v * 14},${46 + v * 10},${30 + v * 8},${Math.min(0.85, m * 0.9)})`;
        ctx.beginPath();
        ctx.ellipse(px, pz, (0.5 + random() * 0.4) * s, (0.5 + random() * 0.4) * s, random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/**
 * The wood through the north gate (world/woods.ts): a floor of leaf litter, darker and browner than the open grass, patched with moss and
 * bare earth; the Hollow Run and its lead-in worn into a narrow dark track with two ruts and a grass strip between; the pond's silt and rushes.
 */
export function* paintWoods(c: PaintContext, fields: Pick<Fields, 'woods'>, autumn = false): Generator<undefined, void, unknown> {
  const { ctx, s, win } = c;
  const woods = need(fields.woods, 'wood'); // (painted only where there is one)
  const r = woods.rect;
  const half = woods.halfWidth;
  const fine = c.fine;
  const cell = (x: number, z: number, w: number, h: number, color: string): void => {
    const [px, pz] = c.toPx(x, z);
    ctx.fillStyle = color;
    ctx.fillRect(px, pz, w * s, h * s);
  };
  if (!c.over(r, 12) && !(woods.pond && c.inWin(woods.pond.x, woods.pond.z, Math.max(woods.pond.rx, woods.pond.rz) * 1.5))) return;
  if (c.over(r, 2)) {
    const ws = fine ? 0.5 : 2;
    const [kx0, kx1] = span(r.minX, r.maxX, ws, win.minX, win.maxX, 1);
    const [kz0, kz1] = span(r.minZ, r.maxZ, ws, win.minZ, win.maxZ, 1);
    // The new wood is its field's shape, not its bounding box (#985): its floor and drifts are clipped to the outline, so the litter stops at the
    // hedge line. Each tile paints onto a canvas of its own (terrain.ts), so the clip can stay set across the pauses; it comes off after the drifts.
    const outline = woods.outline ?? null;
    const clipped = !!outline;
    if (outline) {
      ctx.save();
      ctx.beginPath();
      outline.forEach(([x, z]: Pt, i: number) => {
        const [px, pz] = c.toPx(x, z);
        if (i === 0) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      });
      ctx.closePath();
      ctx.clip();
    }
    for (let kx = kx0; kx < kx1; kx++) {
      for (let kz = kz0; kz < kz1; kz++) {
        const x = r.minX + kx * ws;
        const z = r.minZ + kz * ws;
        if (clipped && !woods.inWoods(x + ws / 2, z + ws / 2, -ws)) continue; // wholly outside: the clip would take all of it, so don't draw it
        const v = hash01(S.woodFloor, kx, kz);
        const moss = 0.5 + 0.5 * Math.sin(x * 0.19 + z * 0.13) * Math.sin(z * 0.17 - x * 0.11);
        if (moss > 0.62 && v < 0.6) cell(x, z, ws, ws, `rgba(${52 + v * 20},${72 + v * 22},${34 + v * 10},0.6)`);
        else cell(x, z, ws, ws, `rgba(${72 + v * 34},${58 + v * 24},${36 + v * 14},0.6)`);
      }
      if (c.due(kz1 - kz0)) yield;
    }
    // Fallen leaves in drifts, and bare patches where the roots are.
    // In autumn there are three times as many, in oranges, golds and reds (autumn.js).
    const AUTUMN_LEAVES = ['rgba(196,98,26,0.5)', 'rgba(214,140,36,0.5)', 'rgba(150,48,22,0.45)', 'rgba(200,170,60,0.45)'];
    if (fine) {
      const leaves = autumn ? 21000 : 7000;
      for (let i = 0; i < leaves; i++) {
        const random = itemRandom(S.leaf, i);
        const x = r.minX + random() * (r.maxX - r.minX);
        const z = r.minZ + random() * (r.maxZ - r.minZ);
        if (clipped && !woods.inWoods(x, z)) continue; // a drift that starts outside isn't drawn; one on the line is cut by the clip
        const colour = autumn ? (random() < 0.85 ? AUTUMN_LEAVES[Math.floor(random() * AUTUMN_LEAVES.length)] : 'rgba(40,32,20,0.35)') : random() < 0.6 ? 'rgba(150,104,48,0.3)' : 'rgba(40,32,20,0.35)';
        const rx = (0.2 + random() * 0.5) * s;
        const rz = (0.12 + random() * 0.25) * s;
        const turn = random() * Math.PI;
        if (!c.inWin(x, z, 1)) continue;
        const [px, pz] = c.toPx(x, z);
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.ellipse(px, pz, rx, rz, turn, 0, Math.PI * 2);
        ctx.fill();
      }
      yield;
    }
    if (clipped) ctx.restore();
  }

  // The track: the circuit (closed) and the lead-in from the gate (open), each stroked in layers like the main track but narrower and darker.
  const lines = [{ pts: woods.track.points, closed: true }, { pts: woods.leadIn, closed: false }];
  const stroke = (line: { pts: Pt[], closed: boolean }, offset: number, widthM: number, style: string, alpha: number, blur: number): void => {
    const list = line.pts;
    const count = line.closed ? list.length : list.length - 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = style;
    ctx.lineWidth = widthM * s;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (blur) ctx.filter = `blur(${blur}px)`;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const a = list[i % list.length];
      const b = list[(i + 1) % list.length];
      const cc = list[(i - 1 + list.length) % list.length];
      // Offset along the normal of the way on (the previous segment at the very end of an open line).
      const from = i < count || line.closed ? a : cc;
      const to = i < count || line.closed ? b : a;
      const tx = to[0] - from[0];
      const tz = to[1] - from[1];
      const tl = Math.hypot(tx, tz) || 1;
      const [px, pz] = c.toPx(a[0] - (tz / tl) * offset, a[1] + (tx / tl) * offset);
      if (i === 0) ctx.moveTo(px, pz);
      else ctx.lineTo(px, pz);
    }
    ctx.stroke();
    ctx.restore();
  };
  // The Fern Trail (painted first, so the Hollow Run's wider bed lies over it where they cross): a single-track path of packed pale earth worn through the litter, a ribbon of bare ground with a faint dark edge and a
  // dusting of leaves on it, no ruts. Painted roots cross it where the real ones lie.
  const tr = woods.trail;
  const trailTrack = tr ? need(woods.trailTrack, 'trail track') : null; // (a trail always has its track)
  if (tr && trailTrack && pathNear(c, trailTrack.points, 8, true)) {
    const th = woods.trailHalf;
    const line = { pts: trailTrack.points, closed: true };
    stroke(line, 0, th * 2 + 1.3, '#3d3020', 0.4, 5);
    stroke(line, 0, th * 2 + 0.3, '#6b5738', 0.95, 2);
    stroke(line, 0, th * 2 - 0.5, '#7d6844', 0.9, 2);
    stroke(line, 0, 0.5, '#8a7650', 0.55, 1);
    stroke(line, 0, 0.35, '#4c5a2c', 0.18, 1);
    for (const dip of tr.dips) {
      // The dips are darker, damp earth.
      for (let k = -dip.len / 2; k < dip.len / 2; k += 0.25) {
        const p = woods.trailAt(dip.at + k);
        if (!c.inWin(p.x, p.z, th + 1)) continue;
        const [px, pz] = c.toPx(p.x, p.z);
        ctx.fillStyle = 'rgba(44,34,22,0.14)';
        ctx.beginPath();
        ctx.ellipse(px, pz, (th + 0.2) * s, 0.8 * s, Math.atan2(p.tx, -p.tz), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (fine) {
      for (let i = 0; i < 1800; i++) {
        const random = itemRandom(S.trailSpeck, i);
        const p = woods.trailAt(random() * trailTrack.totalLength);
        const lat = (random() * 2 - 1) * th;
        const x = p.x - p.tz * lat;
        const z = p.z + p.tx * lat;
        const rr = (0.05 + random() * 0.16) * s;
        const colour = random() < 0.5 ? 'rgba(60,46,28,0.3)' : autumn ? 'rgba(190,110,30,0.4)' : 'rgba(150,104,48,0.3)';
        const sq = 1 + random();
        const turn = random() * Math.PI;
        if (!c.inWin(x, z, 1)) continue;
        const [px, pz] = c.toPx(x, z);
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.ellipse(px, pz, rr * sq, rr, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Roots: the ones with bodies, and a few more only painted, running off the path into the litter.
    const rootLine = (x: number, z: number, yaw: number, len: number, wide: number): void => {
      if (!c.inWin(x, z, len)) return;
      const [x0, z0] = c.toPx(x - Math.cos(yaw) * len / 2, z + Math.sin(yaw) * len / 2);
      const [x1, z1] = c.toPx(x + Math.cos(yaw) * len / 2, z - Math.sin(yaw) * len / 2);
      for (const [width, style] of [[wide * 1.6, 'rgba(24,16,8,0.45)'], [wide, 'rgba(92,70,46,0.9)'], [wide * 0.35, 'rgba(140,114,82,0.6)']] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, z0);
        ctx.lineTo(x1, z1);
        ctx.stroke();
      }
    };
    for (const root of tr.roots) rootLine(root.x, root.z, root.yaw, root.len, root.r * 2);
    for (let i = 0; i < 70; i++) {
      const random = itemRandom(S.rootA, i);
      const p = woods.trailAt(random() * trailTrack.totalLength);
      const yaw = Math.atan2(-p.tx, -p.tz) + (random() - 0.5) * 1.2;
      const lat = (random() * 2 - 1) * (th + 0.8);
      rootLine(p.x - p.tz * lat, p.z + p.tx * lat, yaw, 0.7 + random() * 1.3, 0.05 + random() * 0.05);
    }
    yield;
  }
  for (const line of lines) {
    if (!pathNear(c, line.pts, half + 4, line.closed)) continue;
    stroke(line, 0, half * 2 + 2, '#4a3d28', 0.5, 6);
    stroke(line, 0, half * 2 + 0.4, '#3f3222', 0.92, 3);
    stroke(line, 0, half * 2 - 0.4, '#392c1c', 1, 1);
    stroke(line, 0, 0.5, '#4c5a2c', 0.4, 1);
    for (const off of [-0.55, 0.55]) {
      stroke(line, off, 0.38, '#251b10', 0.85, 1);
      stroke(line, off, 0.12, '#1c140b', 0.7, 0);
    }
  }
  yield;
  // Mottling on the mud, and roots across the track here and there.
  if (fine && pathNear(c, woods.track.points, half + 4, true)) {
    for (let i = 0; i < 3500; i++) {
      const random = itemRandom(S.mottleWood, i);
      const p = woods.track.sample(random());
      const lat = (random() * 2 - 1) * half;
      const x = p.x - p.tz * lat;
      const z = p.z + p.tx * lat;
      const rr = (0.08 + random() * 0.3) * s;
      const dark = random() < 0.55;
      const sq = 1 + random();
      const turn = random() * Math.PI;
      if (!c.inWin(x, z, 1)) continue;
      const [px, pz] = c.toPx(x, z);
      ctx.fillStyle = dark ? 'rgba(25,18,10,0.35)' : 'rgba(110,86,56,0.25)';
      ctx.beginPath();
      ctx.ellipse(px, pz, rr * sq, rr, turn, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The pond: silt on the bed, rushes round it.
  const pond = woods.pond;
  if (pond) {
    const ps = fine ? 0.5 : 1;
    const [px0, px1] = span(pond.x - pond.rx * 1.4, pond.x + pond.rx * 1.4, ps, win.minX, win.maxX, 1);
    const [pz0, pz1] = span(pond.z - pond.rz * 1.4, pond.z + pond.rz * 1.4, ps, win.minZ, win.maxZ, 1);
    for (let kx = px0; kx < px1; kx++) {
      for (let kz = pz0; kz < pz1; kz++) {
        const x = pond.x - pond.rx * 1.4 + kx * ps;
        const z = pond.z - pond.rz * 1.4 + kz * ps;
        const rr = Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz);
        const v = hash01(S.pondB, Math.round(x / ps), Math.round(z / ps));
        if (rr < 0.75) cell(x, z, ps, ps, `rgba(${40 + v * 16},${36 + v * 12},${28 + v * 8},0.95)`);
        else if (rr < 1.3 && v < 0.5) cell(x, z, ps, ps, `rgba(${50 + v * 20},${68 + v * 20},${34},${0.5 * (1.3 - rr)})`);
      }
    }
  }
}

/** The pit's haul road, from its lane gate to the floor both ways round: bare pale gravel, with two darker ruts and a fringe of dust. */
function paintHaulRoad(c: PaintContext, quarry: NonNullable<Fields['quarry']>): void {
  const roads = [quarry.roadPoints, quarry.rampPoints];
  if (!roads.some((pts) => pathNear(c, pts, 6))) return;
  const { ctx, s } = c;
  const road = roads.flat();
  const stroke = (offset: number, widthM: number, style: string, alpha: number, blur = 0): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = style;
    ctx.lineWidth = widthM * s;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (blur) ctx.filter = `blur(${blur}px)`;
    for (const pts of roads) {
      if (!pathNear(c, pts, 6)) continue;
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const b = pts[Math.min(i + 1, pts.length - 1)];
        const a = pts[Math.max(i - 1, 0)];
        const tl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [px, pz] = c.toPx(pt.x - ((b.z - a.z) / tl) * offset, pt.z + ((b.x - a.x) / tl) * offset);
        if (i) ctx.lineTo(px, pz);
        else ctx.moveTo(px, pz);
      });
      ctx.stroke();
    }
    ctx.restore();
  };
  const w = quarry.roadHalf * 2;
  stroke(0, w + 1.6, '#b9aa86', 0.55, 5);
  stroke(0, w, '#c8bb98', 0.92, 2);
  for (const off of [-0.8, 0.8]) stroke(off, 0.5, '#8d8064', 0.7, 1);
  stroke(0, 0.3, '#a89c7e', 0.5, 1);
  // Gravel and dust flecks along the haul road.
  if (c.fine) {
    for (let i = 0; i < 9000; i++) {
      const random = itemRandom(S.fleck, i);
      const pt = road[Math.floor(random() * road.length)];
      const x = pt.x + (random() - 0.5) * w * 1.1;
      const z = pt.z + (random() - 0.5) * w * 1.1;
      const light = random() < 0.5;
      const rx = (0.04 + random() * 0.09) * s;
      const rz = (0.03 + random() * 0.07) * s;
      const turn = random() * Math.PI;
      if (!c.inWin(x, z, 1)) continue;
      const [px, pz] = c.toPx(x, z);
      ctx.fillStyle = light ? 'rgba(238,232,214,0.6)' : 'rgba(96,86,68,0.5)';
      ctx.beginPath();
      ctx.ellipse(px, pz, rx, rz, turn, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * The gravel pit (world/quarry.ts): a rough, scrubby field round it; the walls in bands of buff, orange, grey and pale sand (a band is a depth,
 * so they run level round the bowl with a wobble, as strata do), loose scree at the toe; a floor of packed grey-brown
 * with the haul road worn bare and pale with two ruts; the heaps, grey gravel or buff sand; the pond's silt and the damp round its shore.
 */
function* paintQuarry(c: PaintContext, quarry: NonNullable<Fields['quarry']>): Generator<undefined, void, unknown> {
  const { ctx, s, win } = c;
  const r = quarry.rect;
  const pit = quarry.pit;
  const fine = c.fine;
  const cell = (x: number, z: number, w: number, h: number, color: string): void => {
    const [px, pz] = c.toPx(x, z);
    ctx.fillStyle = color;
    ctx.fillRect(px, pz, w * s, h * s);
  };
  const reach = quarry.reachMax + 3;
  const pitBox = { minX: pit.x - reach, maxX: pit.x + reach, minZ: pit.z - reach, maxZ: pit.z + reach };
  if (!c.over(r, 2) && !c.over(pitBox, 2)) return;
  // The field: dry rough grass gone to dock and bare patches, browner than the farm's, and the ride mown through it (#1004). The tones are smoothed
  // noise (the 1 m squares they were showed as blocks up close), clipped to the field, with tufts of straw and dark grass speckled over it near to.
  if (c.over(r, 2)) {
    const outline = quarry.outline ?? [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
    ctx.save();
    ctx.beginPath();
    outline.forEach(([x, z]: Pt, i: number) => (i ? ctx.lineTo(...c.toPx(x, z)) : ctx.moveTo(...c.toPx(x, z))));
    ctx.closePath();
    ctx.clip();
    const dryAt = (x: number, z: number): number => 0.5 + 0.5 * Math.sin(x * 0.13 + z * 0.09) * Math.sin(z * 0.11 - x * 0.07 + 1);
    noiseLayer(c, 1, S.quarryField, (v, x, z) => {
      const dry = dryAt(x, z);
      return [118 + v * 40, 110 + v * 34, 64 + v * 20, dry > 0.3 ? (0.28 + 0.42 * dry) * 255 : 40];
    }, r);
    yield;
    noiseLayer(c, 3.3, S.roughField, (v) => (v > 0.55 ? [70, 88, 38, 95] : v < 0.28 ? [138, 120, 76, 90] : [98, 102, 56, 40]), r);
    yield;
    // The ride: shorter, greener grass where it is kept cut, and two faint wheel lines along it.
    const ride = pitRide(quarry);
    const along = (pts: Pt[], closed: boolean, offset: number, widthM: number, style: string, alpha: number, blur: number): void => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = widthM * s;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (blur) ctx.filter = `blur(${blur}px)`;
      ctx.beginPath();
      const n = pts.length;
      for (let i = 0; i <= (closed ? n : n - 1); i++) {
        const p = pts[i % n];
        const b = pts[Math.min(closed ? (i + 1) % n : i + 1, n - 1)];
        const a = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
        const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const [px, pz] = c.toPx(p[0] - ((b[1] - a[1]) / tl) * offset, p[1] + ((b[0] - a[0]) / tl) * offset);
        if (i) ctx.lineTo(px, pz);
        else ctx.moveTo(px, pz);
      }
      ctx.stroke();
      ctx.restore();
    };
    if (pathNear(c, ride.loop, ride.half + 2, true) || pathNear(c, ride.spur, ride.half + 2)) {
      for (const [pts, closed] of [[ride.loop, true], [ride.spur, false]] satisfies Array<[number[][], boolean]>) {
        // The rough's longer, browner edge either side, then the mown strip, then the two wheel lines worn into it.
        for (const off of [-(ride.half + 0.4), ride.half + 0.4]) along(pts, closed, off, 1.1, '#8a7a4c', 0.45, fine ? 4 : 0);
        along(pts, closed, 0, ride.half * 2, '#7a9a44', 0.72, fine ? 4 : 1);
        for (const off of [-0.8, 0.8]) along(pts, closed, off, 0.4, '#7b6c4a', 0.4, fine ? 2 : 0);
      }
    }
    // Tufts near to: a straw-coloured or a dark green speck in some of the half-metre squares, placed by the square so every window agrees.
    if (fine) {
      const [kx0, kx1] = span(r.minX, r.maxX, 0.5, win.minX, win.maxX, 1);
      const [kz0, kz1] = span(r.minZ, r.maxZ, 0.5, win.minZ, win.maxZ, 1);
      for (let kx = kx0; kx < kx1; kx++) {
        for (let kz = kz0; kz < kz1; kz++) {
          const h = hash01(S.quarryTuft, kx, kz);
          if (h > 0.8) continue;
          const x = r.minX + kx * 0.5 + hash01(S.quarryTuft + 1, kx, kz) * 0.5;
          const z = r.minZ + kz * 0.5 + hash01(S.quarryTuft + 2, kx, kz) * 0.5;
          const dry = dryAt(x, z);
          cell(x, z, 0.05 + h * 0.09, 0.04 + h * 0.06, h < 0.3 ? `rgba(52,68,28,0.6)` : dry > 0.45 && h < 0.65 ? `rgba(178,160,106,${0.35 + dry * 0.3})` : `rgba(112,118,64,0.45)`);
        }
        if (c.due((kz1 - kz0) * 0.6)) yield;
      }
    }
    ctx.restore();
  }
  const step = fine ? 0.3 : 1.2;
  // Cells a little bigger than their spacing and knocked off the grid, so the ground reads as grit and not as squares.
  const grit = (x: number, z: number, kx: number, kz: number, color: string): void => cell(x + (hash01(S.gritJ, kx, kz) - 0.5) * step, z + (hash01(S.gritJ + 100, kx, kz) - 0.5) * step, step * 1.6, step * 1.6, color);
  if (c.over(pitBox, 2)) {
    const [gx0, gx1] = span(pitBox.minX, pitBox.maxX, step, win.minX, win.maxX, 2);
    const [gz0, gz1] = span(pitBox.minZ, pitBox.maxZ, step, win.minZ, win.maxZ, 2);
    for (let kx = gx0; kx < gx1; kx++) {
      for (let kz = gz0; kz < gz1; kz++) {
        const x = pitBox.minX + kx * step;
        const z = pitBox.minZ + kz * step;
        const { a, s: dist } = quarry.polar(x, z);
        const rim = quarry.rimAt(a);
        const cut = dist > rim + 6 ? 0 : quarry.bowlCut(x, z); // the climb is cut through the lip a few metres (#1591)
        if (dist > rim + 2.5 && cut < 0.05) continue;
        const v = hash01(S.grit, kx, kz);
        const u = quarry.bankDown(x, z); // the climb's way as bank, where it is laid out over the floor (#1591)
        let col;
        let alpha = 0.98;
        if (u >= 1) {
          // The floor: packed, with stones, and the scree skirt fanning out onto it from the walls' foot (#1004).
          const g = 120 + v * 28;
          col = [g + 12, g + 4, g - 14];
          if (u < 1.12) col = mixColour(col, pitWallColour(x, z, cut, u, a, v), 1 - smoothstep(1, 1.12, u));
        } else if (u <= 0) {
          // The lip: the turf's dark edge, its soil showing through the grass where it has crumbled.
          col = [96 + v * 22, 84 + v * 18, 58 + v * 12];
          alpha = 0.85 * (1 - Math.min(1, -u * (quarry.runAt(a) / 2)));
        } else {
          // The walls (#1004): beds that run level in the world, faint, iron in patches, the topsoil dark at the lip and the scree over the lower bank.
          col = pitWallColour(x, z, cut, u, a, v);
        }
        grit(x, z, kx, kz, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${alpha})`);
      }
      if (c.due((gz1 - gz0) * 4)) yield;
    }
    // Stones speckled over the walls and floor, flints and grey.
    if (fine) {
      for (let i = 0; i < 26000; i++) {
        const random = itemRandom(S.stone, i);
        const a = random() * Math.PI * 2;
        const dist = Math.sqrt(random()) * (quarry.rimAt(a) + 1);
        const p = quarry.frameAt(a, dist);
        if (!c.inWin(p.x, p.z, 1)) continue;
        const [px, pz] = c.toPx(p.x, p.z);
        ctx.fillStyle = random() < 0.4 ? 'rgba(236,230,214,0.5)' : random() < 0.5 ? 'rgba(88,84,78,0.5)' : 'rgba(150,120,80,0.45)';
        ctx.beginPath();
        ctx.ellipse(px, pz, (0.05 + random() * 0.14) * s, (0.04 + random() * 0.1) * s, random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        if (c.due(1)) yield;
      }
      // Roots in the topsoil at the lip (#1004): fine dark threads running down from the turf's edge into the soil, each by its own number.
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 2600; i++) {
        const random = itemRandom(S.rootLip, i);
        const a = random() * Math.PI * 2;
        const rim = quarry.rimAt(a);
        const p0 = quarry.frameAt(a + (random() - 0.5) * 0.01, rim + 0.05);
        const len = 0.25 + random() * 0.7;
        const p1 = quarry.frameAt(a + (random() - 0.5) * 0.02, rim - len);
        if (!c.inWin(p0.x, p0.z, 1.5)) continue;
        ctx.strokeStyle = random() < 0.6 ? 'rgba(46,34,24,0.7)' : 'rgba(92,70,48,0.6)';
        ctx.lineWidth = Math.max(0.6, (0.01 + random() * 0.025) * s);
        ctx.beginPath();
        ctx.moveTo(...c.toPx(p0.x, p0.z));
        ctx.lineTo(...c.toPx(p1.x, p1.z));
        ctx.stroke();
        if (c.due(1)) yield;
      }
      ctx.restore();
    }
    // The heaps, crusted over from years of standing (#1003): the stone gone dull and grey-brown under a skin of moss and silt, grass grown over
    // patches of it (pitGrowth.js `heapPatches`, where its tufts stand), and a darker tide line of washed-down silt round its foot.
    pit.heaps.forEach((h: XZ & { r: number, kind: string }, hi: number) => {
      if (!c.inWin(h.x, h.z, h.r + 2) || quarry.heapBuried(h.x, h.z)) return;
      const sand = h.kind === 'sand';
      const patches = heapPatches(h, hi);
      const [hx0, hx1] = span(h.x - h.r, h.x + h.r, step, win.minX, win.maxX, 2);
      const [hz0, hz1] = span(h.z - h.r, h.z + h.r, step, win.minZ, win.maxZ, 2);
      for (let kx = hx0; kx < hx1; kx++) {
        for (let kz = hz0; kz < hz1; kz++) {
          const x = h.x - h.r + kx * step;
          const z = h.z - h.r + kz * step;
          const d = Math.hypot(x - h.x, z - h.z) / h.r;
          if (d > 1 - 0.2 / h.r || quarry.heapBuried(x, z)) continue; // a dab runs on as far again, past the foot (one under the climb doesn't show through it, #1591)
          const v = hash01(S.heap + hi, kx, kz);
          const m = 0.85 + v * 0.3 + 0.12 * (1 - d);
          let col = sand ? [214 * m, 190 * m, 134 * m] : [138 * m, 135 * m, 130 * m];
          const crust = 0.4 + 0.25 * hash01(S.heap + hi + 40, kx >> 2, kz >> 2); // weathered in blotches a metre or so across
          col = [col[0] * (1 - crust) + 104 * crust, col[1] * (1 - crust) + 100 * crust, col[2] * (1 - crust) + 80 * crust];
          let grass = 0;
          for (const p of patches) grass = Math.max(grass, 1 - smoothstep(0.5, 0.85, Math.hypot(x - p.x, z - p.z) / p.r)); // inside the edge its turf has close to (pitHeaps.ts)
          grass = Math.min(1, grass * (0.75 + 0.5 * v)) * smoothstep(0.1, 0.5, (1 - d) * h.r); // none at the very foot, where a dab runs on past it
          col = [col[0] * (1 - grass) + (78 + v * 30) * grass, col[1] * (1 - grass) + (100 + v * 30) * grass, col[2] * (1 - grass) + (46 + v * 14) * grass];
          const tide = smoothstep(0.78, 0.97, d) * 0.3;
          col = col.map((k, i) => k * (1 - tide) + [70, 72, 56][i] * tide);
          grit(x - step * 0.5, z - step * 0.5, kx + 5000 * (hi + 1), kz, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},0.95)`); // a dab is drawn from its corner and the next ones lie over all but that end of it: what shows of it is where its colour is for, under the heap's own stones (#1595)
        }
      }
    });
    yield;
  }
  paintHaulRoad(c, quarry); // in every window it crosses, not only the bowl's: its lead-in runs out past the bowl to the lane gate (#1566)
  if (c.over(pitBox, 2)) {
    // The pond: silt on the bed, a damp dark fringe on the shore.
    const pond = pit.pond;
    const [qx0, qx1] = span(pond.x - pond.rx * 1.5, pond.x + pond.rx * 1.5, step, win.minX, win.maxX, 2);
    const [qz0, qz1] = span(pond.z - pond.rz * 1.5, pond.z + pond.rz * 1.5, step, win.minZ, win.maxZ, 2);
    for (let kx = qx0; kx < qx1; kx++) {
      for (let kz = qz0; kz < qz1; kz++) {
        const x = pond.x - pond.rx * 1.5 + kx * step;
        const z = pond.z - pond.rz * 1.5 + kz * step;
        const rr = Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz);
        const v = hash01(S.pondC, kx, kz);
        if (rr < 0.8) grit(x, z, kx + 9000, kz, `rgba(${86 + v * 18},${78 + v * 14},${58 + v * 10},0.97)`);
        else if (rr < 1.4) grit(x, z, kx + 9000, kz, `rgba(${70 + v * 20},${64 + v * 14},${44 + v * 10},${(0.7 * (1.4 - rr)) / 0.6})`);
      }
    }
  }
  // The gateway, worn.
  if (c.inWin(quarry.gate.x, r.maxZ - 2, 6)) {
    const [gx, gz] = c.toPx(quarry.gate.x, r.maxZ - 2);
    const gr = ctx.createRadialGradient(gx, gz, 0, gx, gz, 6 * s);
    gr.addColorStop(0, 'rgba(110,92,62,0.85)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(gx - 6 * s, gz - 6 * s, 12 * s, 12 * s);
  }
}

/** `a` mixed `t` of the way to `b`, colours as [r, g, b]. */
const mixColour = (a: number[], b: number[], t: number): number[] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The neighbouring farmland beyond the farm's hedges, at 2 m a pixel (4 on the overview), fading in from the grass a few metres out (as the outer ring does), and none of it in the village, whose own ground is grass (#1528). */
function paintPatchwork(c: PaintContext, fields: Pick<Fields, 'outside'>, layout: VillageShapeLayout, land: NeighbourLand | null = null): void {
  const { ctx, win, s } = c;
  const cell = c.fine ? 2 : 4;
  const i0 = Math.floor(win.minX / cell) - 1;
  const j0 = Math.floor(win.minZ / cell) - 1;
  const nx = Math.ceil(win.maxX / cell) + 1 - i0;
  const nz = Math.ceil(win.maxZ / cell) + 1 - j0;
  const cv = document.createElement('canvas');
  cv.width = nx;
  cv.height = nz;
  const g = context2d(cv);
  const img = g.createImageData(nx, nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = (i0 + i + 0.5) * cell;
      const z = (j0 + j + 0.5) * cell;
      const blend = inVillage(layout, x, z) ? 0 : patchBlend(fields.outside(x, z));
      const o = (j * nx + i) * 4;
      if (blend <= 0) continue;
      const col = patchColor(x, z, 1, land);
      img.data[o] = col[0] * 255;
      img.data[o + 1] = col[1] * 255;
      img.data[o + 2] = col[2] * 255;
      img.data[o + 3] = blend * 215; // the grass's own blotches still show through a little
    }
  }
  g.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(cv, (i0 * cell - win.minX) * s, (j0 * cell - win.minZ) * s, nx * cell * s, nz * cell * s);
}

/**
 * The stubble fields, each as layout.stubbleFields has it: its straw colour with darker drill rows every half metre the way it was drilled,
 * the odd bare or weedy patch, and the tramlines (the sprayer's wheel lines, two dark stripes 1.8 m apart) every British arable field has.
 * A field's hollow (the north field's) is damper: darker, with more green coming through. Each is painted inside its polygon, not its box.
 */
export function paintStubble(c: PaintContext, fields: Pick<Fields, 'stubbleFields' | 'areas' | 'polygons' | 'stubbleField' | 'headlandWidth'>): void {
  const { ctx, s, win } = c;
  for (const [fi, key] of (fields.stubbleFields ?? ['north', 'south']).entries()) {
    const r = fields.areas[key];
    if (!r || !c.over(r, 1)) continue;
    const polygon = fields.polygons[key];
    const f = fields.stubbleField(key) ?? { rows: 'x', tramlines: 24, ground: '#b3a06a' };
    // Only the part of the field in the window.
    const [x0, z0] = c.toPx(Math.max(r.minX, win.minX - 1), Math.max(r.minZ, win.minZ - 1));
    const [x1, z1] = c.toPx(Math.min(r.maxX, win.maxX + 1), Math.min(r.maxZ, win.maxZ + 1));
    // Paint only inside the field's own outline: the box it is cut from is more than the field when it isn't a rectangle (#813).
    ctx.save();
    ctx.beginPath();
    polygon.forEach(([px, pz], i) => {
      const [qx, qz] = c.toPx(px, pz);
      if (i === 0) ctx.moveTo(qx, qz);
      else ctx.lineTo(qx, qz);
    });
    ctx.closePath();
    ctx.clip();
    if (f.ground !== undefined) ctx.fillStyle = f.ground; // (a canvas ignores a style it can't read, as an undefined one was)
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
    // Blotches: a little greener where it's weedy, browner where the combine left it thin.
    for (let i = 0; i < 450; i++) {
      const random = itemRandom(S.stubble + fi, i);
      const x = r.minX + random() * (r.maxX - r.minX);
      const z = r.minZ + random() * (r.maxZ - r.minZ);
      const radM = 1.5 + random() * 5;
      const tint = random() < 0.35 ? '120,130,70' : random() < 0.5 ? '150,125,80' : '205,190,140';
      if (!c.inWin(x, z, radM)) continue;
      const [px, pz] = c.toPx(x, z);
      const rad = radM * s;
      const g = ctx.createRadialGradient(px, pz, 0, px, pz, rad);
      g.addColorStop(0, `rgba(${tint},0.35)`);
      g.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(px - rad, pz - rad, rad * 2, rad * 2);
    }
    // The hollow: damp ground, darker, with weeds coming through.
    if (f.hollow && c.over({ minX: f.hollow.x - f.hollow.rx, maxX: f.hollow.x + f.hollow.rx, minZ: f.hollow.z - f.hollow.rz, maxZ: f.hollow.z + f.hollow.rz })) {
      const [hx, hz] = c.toPx(f.hollow.x, f.hollow.z);
      ctx.save();
      ctx.translate(hx, hz);
      ctx.scale(f.hollow.rx * s, f.hollow.rz * s);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(92,96,58,0.6)');
      g.addColorStop(0.55, 'rgba(110,108,68,0.35)');
      g.addColorStop(1, 'rgba(110,108,68,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    // Drill rows, and tramlines from 12 m in from the field's edge, both running the way it was drilled. Rows are finer than a pixel on the overview.
    const alongX = f.rows !== 'z';
    const line = (at: number): void => {
      ctx.beginPath();
      if (alongX) {
        const [, pz] = c.toPx(0, at);
        ctx.moveTo(x0, pz);
        ctx.lineTo(x1, pz);
      } else {
        const [px] = c.toPx(at, 0);
        ctx.moveTo(px, z0);
        ctx.lineTo(px, z1);
      }
      ctx.stroke();
    };
    const [lo, hi] = alongX ? [r.minZ, r.maxZ] : [r.minX, r.maxX];
    const [wlo, whi] = alongX ? [win.minZ, win.maxZ] : [win.minX, win.maxX];
    if (c.fine) {
      ctx.strokeStyle = 'rgba(110,95,55,0.35)';
      ctx.lineWidth = Math.max(1, 0.12 * s);
      const [k0, k1] = span(lo + 0.25, hi, 0.5, wlo, whi, 1);
      for (let k = k0; k < k1; k++) line(lo + 0.25 + k * 0.5);
      ctx.strokeStyle = 'rgba(105,90,58,0.75)';
      ctx.lineWidth = 0.45 * s;
      const tram = f.tramlines ?? NaN; // (no tramlines drawn without a spacing, as undefined gave)
      const [t0, t1] = span(lo + 12, hi - 6, tram, wlo, whi, 2);
      for (let k = t0; k < t1; k++) for (const off of [-0.9, 0.9]) line(lo + 12 + k * tram + off);
    }
    if (fields.headlandWidth) paintHeadland(c, polygon, fields.headlandWidth, fi);
    ctx.restore();
  }
}

/**
 * The ground at the buildings out east (outbuildings.js): the Dutch barn's floor bare and trodden, littered with straw, worn out onto the
 * hardstanding; the field shed's earth floor and its doorway; a dark stain round the muck heap; and the ground poached round the trough.
 */
function paintOutbuildings(c: PaintContext, plan: Pick<GroundPlan, 'ob' | 'layout'>, wear: (x: number, z: number, r: number, color: string) => void): void {
  const { ctx, s } = c;
  const { ob, layout } = plan;
  const floor = (r: Rect, color: string): void => {
    if (!c.over(r)) return;
    const [x0, z0] = c.toPx(r.minX, r.minZ);
    const [x1, z1] = c.toPx(r.maxX, r.maxZ);
    ctx.fillStyle = color;
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  };
  if (ob.barn) {
    const r = ob.barn.outer;
    floor({ minX: r.minX - 0.3, maxX: r.maxX + 0.3, minZ: r.minZ - 0.3, maxZ: r.maxZ + 0.3 }, 'rgba(112,100,78,0.75)');
    floor(r, 'rgba(98,86,66,0.8)');
    const a = need(ob.apron, 'apron'); // (the Dutch barn always has one)
    floor(a, 'rgba(108,94,70,0.55)');
    for (let i = 0; i < 30; i++) {
      const random = itemRandom(S.barnWear, i);
      wear(a.minX + 1 + random() * (a.maxX - a.minX - 2), a.minZ + random() * (a.maxZ - a.minZ), 1.5 + random() * 2, 'rgba(100,86,62,0.5)');
    }
    if (c.fine) {
      for (let i = 0; i < 450; i++) {
        const random = itemRandom(S.straw, i);
        const x = r.minX + random() * (r.maxX - r.minX);
        const z = r.minZ + random() * (r.maxZ - r.minZ + 1.5);
        const ang = random() * Math.PI;
        const len = (0.1 + random() * 0.25) * s;
        const colour = `rgba(${190 + random() * 30},${160 + random() * 30},${90 + random() * 30},${0.2 + random() * 0.3})`;
        if (!c.inWin(x, z, 1)) continue;
        const [px, pz] = c.toPx(x, z);
        ctx.strokeStyle = colour;
        ctx.lineWidth = Math.max(1, 0.02 * s);
        ctx.beginPath();
        ctx.moveTo(px, pz);
        ctx.lineTo(px + Math.cos(ang) * len, pz + Math.sin(ang) * len);
        ctx.stroke();
      }
    }
  }
  if (ob.shed) {
    floor(ob.shed.inner, 'rgba(78,66,50,0.9)');
    wear((ob.shed.door.minX + ob.shed.door.maxX) / 2, ob.shed.door.z + 1.2, 2.8, 'rgba(88,74,52,0.9)');
  }
  const m = layout.muckHeap;
  if (m && c.inWin(m.x, m.z, Math.max(m.halfX, m.halfZ) + 2)) {
    const [hx, hz] = c.toPx(m.x, m.z);
    ctx.save();
    ctx.translate(hx, hz);
    ctx.scale((m.halfX + 1.6) * s, (m.halfZ + 1.6) * s);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(60,46,30,0.95)');
    g.addColorStop(0.7, 'rgba(70,56,36,0.7)');
    g.addColorStop(1, 'rgba(70,56,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
}

/**
 * The headland (#689): a strip of grass the width of `width` inside the field's own edge, where the crop is never drilled, so the stubble stops short of it.
 * Painted over the field's stubble, inside the clip of its outline: the edge stroked as a wide line, a paler band in its middle and tufts along its
 * inner edge.
 */
function paintHeadland(c: PaintContext, polygon: readonly (readonly number[])[], width: number, fi: number): void {
  const { ctx, s } = c;
  const trace = () => {
    ctx.beginPath();
    polygon.forEach(([px, pz], i) => {
      const [qx, qz] = c.toPx(px, pz);
      if (i === 0) ctx.moveTo(qx, qz);
      else ctx.lineTo(qx, qz);
    });
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  trace();
  ctx.strokeStyle = 'rgba(112,124,70,0.55)'; // where the drill stopped short: grass thinning into the stubble
  ctx.lineWidth = 2 * (width + 0.7) * s;
  ctx.stroke();
  trace();
  ctx.strokeStyle = 'rgba(92,124,58,0.95)'; // the headland itself: a green that is grass, not stubble
  ctx.lineWidth = 2 * width * s;
  ctx.stroke();
  trace();
  ctx.strokeStyle = 'rgba(128,150,84,0.4)'; // the lighter, flattened band the tractor turns on
  ctx.lineWidth = 2 * (width * 0.55) * s;
  ctx.stroke();
  if (!c.fine) return;
  // Tufts of longer grass along the inner edge, every few metres.
  const tuft = (x: number, z: number, r: number, a: number): void => {
    if (!c.inWin(x, z, r)) return;
    const [px, pz] = c.toPx(x, z);
    ctx.fillStyle = `rgba(70,100,44,${a})`;
    ctx.beginPath();
    ctx.ellipse(px, pz, r * s, r * 0.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len;
    const nz = (b[0] - a[0]) / len;
    for (let k = 0; k * 2.5 < len; k++) {
      const random = itemRandom(S.stubble + 40 + fi, i * 4000 + k);
      const along = k * 2.5 + random();
      const out = width - 0.3 + random() * 1.2;
      // The polygon is clockwise, so its inside is on one side of each edge: try both and keep the one that falls in the field.
      for (const side of [-1, 1]) {
        const x = a[0] + ((b[0] - a[0]) / len) * along + nx * side * out;
        const z = a[1] + ((b[1] - a[1]) / len) * along + nz * side * out;
        if (pointInPolygon(polygon, x, z)) tuft(x, z, 0.3 + random() * 0.5, 0.35 + random() * 0.3);
      }
    }
  });
}

/**
 * The rough ground left round what stands in a crop (#1686): Far Field's pond, the lone oak. Grass in the headland's greens over the rows and the wheel lines, which
 * stop at its ragged edge as if the drill and the sprayer had gone round, patchy inside, with darker tufts thickest along that edge.
 */
export function paintCropMargins(c: PaintContext, margins: readonly CropMargin[]): void {
  const { ctx, s } = c;
  margins.forEach(({ outline, middle: [mx, mz] }, n) => {
    const reach = Math.max(...outline.map(([x, z]) => Math.hypot(x - mx, z - mz)));
    if (!c.inWin(mx, mz, reach + 1)) return;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    outline.forEach(([x, z], i) => (i ? ctx.lineTo(...c.toPx(x, z)) : ctx.moveTo(...c.toPx(x, z))));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(122,128,74,0.5)'; // the crop thinning into it
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
    ctx.fillStyle = 'rgba(98,124,60,0.96)';
    ctx.fill();
    const daub = (x: number, z: number, r: number, style: string): void => {
      if (!c.inWin(x, z, r)) return;
      const [px, pz] = c.toPx(x, z);
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.ellipse(px, pz, r * s, r * 0.7 * s, x * 5, 0, Math.PI * 2);
      ctx.fill();
    };
    const area = reach * reach;
    for (let i = 0; i < area * 1.6; i++) {
      const random = itemRandom(S.cropMargin + n, i);
      const [ex = mx, ez = mz] = outline[Math.floor(random() * outline.length)] ?? [];
      const edge = i % 2 === 0; // half along the edge, and over it
      const k = edge ? 0.92 + random() * 0.12 : Math.sqrt(random()) * 0.95;
      const tone = random();
      daub(mx + (ex - mx) * k, mz + (ez - mz) * k, edge ? 0.12 + random() * 0.3 : 0.2 + random() * 0.7,
        tone < 0.45 ? `rgba(70,100,44,${(0.2 + random() * 0.35).toFixed(2)})` : tone < 0.75 ? `rgba(140,150,84,${(0.15 + random() * 0.25).toFixed(2)})` : `rgba(168,152,98,${(0.15 + random() * 0.25).toFixed(2)})`);
    }
  });
}

/** Where a pothole in the hardcore lies, down the wheel line it is worn in: a soft dab every 10 cm, `w` its half-width there in metres (#1447). */
export function potholeDabs(h: XZ & { r: number, tilt: number }): Array<XZ & { w: number }> {
  const hp = (n: number): number => {
    const v = Math.sin((h.x * 12.9898 + h.z * 78.233 + n * 37.719) * 0.731) * 43758.5453;
    return v - Math.floor(v);
  };
  const tx = Math.cos(h.tilt);
  const tz = Math.sin(h.tilt);
  const len = h.r * (2.4 + hp(1) * 1.4);
  const dabs: Array<XZ & { w: number }> = [];
  for (let t = -len / 2; t <= len / 2; t += 0.1) {
    const u = (2 * t) / len;
    const w = h.r * (0.35 + 0.35 * hp(t * 13 + 2)) * Math.sqrt(Math.max(0, 1 - u * u * u * u)) * (0.8 + 0.4 * Math.sin(u * 5 + hp(3) * 6));
    const across = (hp(t * 7 + 4) - 0.5) * h.r * 0.3;
    if (w > 0.03) dabs.push({ x: h.x + tx * t - tz * across, z: h.z + tz * t + tx * across, w });
  }
  return dabs;
}

/** The potholes the ground plan wears into the stone tracks (`planTrack`'s, from the same draws), for their water (hardcoreTrack.ts, #1447). */
export function trackPotholes(all: readonly GroundRoad[], fields: Pick<Fields, 'hedgeDistance' | 'hill'>, rutSeed?: number | null): TrackPlan['puddles'] {
  return all.filter((r) => r.draw === 'ground' && r.surface === 'stone').flatMap((road) => planTrack(road, fields, rand(5 + all.indexOf(road)), rutSeed).puddles);
}

/**
 * How far a grass track is worn to the earth, 0 to 1 for each metre of it (#1646): where the ground is muddy (the brook's ford, the stream's) or steep enough that
 * wheels slip, easing off over the few metres either side, as they are still slipping and still wet.
 */
function bareAlong(road: GroundRoad, ground: GroundLie): number[] {
  const n = Math.ceil(road.length) + 1;
  const at = Array.from({ length: n }, (_, s) => pointAt(road, Math.min(road.length, s)));
  const high = at.map((p) => ground.heightAt(p.x, p.z));
  const bare = at.map((p, s) => {
    const [a, b] = [Math.max(0, s - 1), Math.min(n - 1, s + 1)];
    return Math.max(smoothstep(0.05, 0.6, ground.mudAt(p.x, p.z)), smoothstep(0.1, 0.28, Math.abs(high[b] - high[a]) / Math.max(1, b - a)));
  });
  for (let s = 1; s < n; s++) bare[s] = Math.max(bare[s], bare[s - 1] - 0.16);
  for (let s = n - 2; s >= 0; s--) bare[s] = Math.max(bare[s], bare[s + 1] - 0.16);
  return bare;
}

/** A smooth number 0 to 1 that wanders along a track, a new one every `every` m, its own for each `kind`: worked out from where it is, so every window has the same. */
function wander(salt: number, kind: number, s: number, every: number): number {
  const i = Math.floor(s / every);
  const t = s / every - i;
  const k = t * t * (3 - 2 * t);
  return hash01(salt, i, kind) * (1 - k) + hash01(salt, i + 1, kind) * k;
}

/**
 * What the farm's tracks have that the plain road does not (#689), worked out once like `planRoad`'s: for the stone track, the potholes holding water, the
 * drainage grips cut across it, the loose stones at its edges and the nettles and docks of its verge, and the crown's grass in broken runs; for the grass
 * track, the tyre-puddles and the mud at every gateway it goes through, where the ruts are deepest.
 */
export function planTrack(road: GroundRoad, fields: Pick<Fields, 'hedgeDistance' | 'hill'>, random: Random, rutSeed?: number | null, ground: GroundLie | null = null): TrackPlan {
  const pt = (s: number, across: number): RoadPoint => {
    const p: RoadPoint = pointAt(road, Math.min(road.length, Math.max(0, s)));
    return { x: p.x - p.tz * across, z: p.z + p.tx * across, tx: p.tx, tz: p.tz };
  };
  const stone = road.surface === 'stone';
  // The grass track's ruts come from the farm's seed (#833), not `random`, so the rest of the plan is drawn as it always was.
  // A line crossing over may reach the edge of the worn band `paintGrassTrack` paints, 0.4 m wider each side than the track: within the track
  // alone, 1.5 m, it would barely move across.
  const ruts = grassTrackRuts(road, rutSeed);
  // Where it runs down the green lane, the lane's own ruts are painted there: one pair, not two.
  const quiet: Array<[number, number]> = [];
  const hill = fields.hill;
  if (!stone && hill) {
    const [from, to] = laneRutSpan(hill);
    let start = -1;
    for (const p of road.samples) {
      const inLane = Math.abs(p.x - hill.lane.x) < hill.lane.halfWidth && p.z > from && p.z < to;
      if (inLane && start < 0) start = p.s;
      if (!inLane && start >= 0) {
        quiet.push([start, p.s]);
        start = -1;
      }
    }
    if (start >= 0) quiet.push([start, road.length + 1]);
  }
  const out: TrackPlan = { puddles: [], grips: [], stones: [], tufts: [], crown: [], gates: [], worn: road.worn ?? [], ruts, bare: stone || !ground ? [] : bareAlong(road, ground), quiet };
  for (let s = 20 + random() * 30; s < road.length; s += (stone ? 45 : 35) + random() * (stone ? 70 : 60)) {
    // On the stone, a pothole worn in one of the wheel lines (0.8 m out, as the hardcore's `WHEEL_LINE_OFFSET`), long the way the wheels go (#1447);
    // the draws are the same either way, so the rest of the plan is too.
    const lean = random() * 2 - 1;
    const at = pt(s, stone ? (lean < 0 ? -1 : 1) * 0.8 + lean * 0.1 : lean * road.halfWidth * 0.6);
    const r = (stone ? 0.28 : 0.16) + random() * (stone ? 0.3 : 0.25);
    const spin = random() * Math.PI;
    out.puddles.push({ x: at.x, z: at.z, r, tilt: stone ? Math.atan2(at.tz, at.tx) : spin, rim: random() });
  }
  if (stone) {
    for (let s = 30 + random() * 40; s < road.length - 10; s += 55 + random() * 40) {
      const at = pt(s, 0);
      out.grips.push({ x: at.x, z: at.z, tx: at.tx, tz: at.tz, wobble: random() * 0.3 });
    }
    for (let s = 0; s < road.length; s += 0.35) {
      for (const side of [-1, 1]) {
        if (random() < 0.55) continue;
        const reach = road.halfWidth - 0.35 + random() * (random() < 0.2 ? 1.3 : 0.6);
        const at = pt(s + random() * 0.3, side * reach);
        out.stones.push(at.x, at.z, random() < 0.4 ? 0 : random() < 0.5 ? 1 : 2, 0.025 + random() * 0.05);
      }
    }
    for (let s = 1; s < road.length; s += 2.5 + random() * 5) {
      for (const side of [-1, 1]) {
        if (random() < 0.35) continue;
        const at = pt(s, side * (road.halfWidth + 0.35 + random() * 1.1));
        out.tufts.push({ x: at.x, z: at.z, r: 0.25 + random() * 0.5, dock: random() < 0.35 });
      }
    }
    // The grass crown between the ruts: broken runs, not a line.
    for (let s = 0; s < road.length; s += 4 + random() * 9) out.crown.push({ s, len: 2 + random() * 7, w: 0.3 + random() * 0.45 });
    // Mud carried onto it at its field gateways (#1447), found as the grass track's below (not the yard's, whose earth read as a band across the
    // mouth from the yard), but dealt from a hash of where it is, so no number
    // drawn for the rest of the plan moves.
    const hg = (n: number): number => {
      const v = Math.sin(n * 91.3458 + 47.853) * 43758.5453;
      return v - Math.floor(v);
    };
    let lastGate = -99;
    for (let s = 0; s < road.length; s += 1) {
      const p = pt(s, 0);
      if (s < 12 || s - lastGate < 8 || fields.hedgeDistance(p.x, p.z) > 2.5) continue; // not at the yard's gateway, where it leaves the slab
      lastGate = s;
      const smears: TrackPlan['gates'][number]['smears'] = [];
      for (let i = 0; i < 12; i++) {
        const n = s * 1.37 + i * 7.11;
        smears.push({ s: s + (hg(n) - 0.5) * 7, across: (hg(n + 0.1) * 2 - 1) * 1.2, rx: 0.7 + hg(n + 0.2) * 1.5, rz: 0.4 + hg(n + 0.3) * 0.6, a: 0.2 + hg(n + 0.4) * 0.3 });
      }
      out.gates.push({ s, smears });
    }
  } else {
    // Gateways: where the track meets a hedge line, within 2.5 m of it; one patch of mud for every 8 m of track that is.
    let last = -99;
    for (let s = 0; s < road.length; s += 1) {
      const p = pt(s, 0);
      if (s - last < 8 || fields.hedgeDistance(p.x, p.z) > 2.5) continue;
      last = s;
      const smears: TrackPlan['gates'][number]['smears'] = [];
      for (let i = 0; i < 12; i++) smears.push({ s: s + (random() - 0.5) * 7, across: (random() * 2 - 1) * 1.2, rx: 0.7 + random() * 1.5, rz: 0.4 + random() * 0.6, a: 0.2 + random() * 0.3 });
      out.gates.push({ s, smears });
    }
  }
  return out;
}

/** The earth of the grass track's wheel lines, from dry and dusty to damp and worn deep (#1646): a handful of tones, so a line changes as it goes without a colour for every stroke. */
const TRACK_EARTH = ['rgba(136,112,78,0.8)', 'rgba(126,103,71,0.8)', 'rgba(115,92,63,0.8)', 'rgba(104,82,55,0.8)', 'rgba(92,72,48,0.8)', 'rgba(80,61,40,0.8)', 'rgba(68,51,33,0.8)'];
/** Its grass: laid over and yellowing, worn thin, and the tufts, from long and dark to dry. */
const TRACK_GRASS = { laid: 'rgba(138,142,76,0.5)', trodden: ['rgba(106,126,60,0.8)', 'rgba(122,136,68,0.8)', 'rgba(140,144,80,0.8)', 'rgba(158,152,98,0.8)'], tufts: ['rgba(70,100,42,0.75)', 'rgba(88,120,52,0.75)', 'rgba(108,134,62,0.7)', 'rgba(150,148,88,0.6)'] };

/**
 * The grass track (#1646): two wheel lines worn to the earth (#833's, wandering as the farm dealt them) through grass that is laid over, tufted and trodden thin in patches. All
 * in short strokes placed by their count along the track, each with numbers of its own, so nothing runs on as a stripe and every window paints the same ones. The lines widen,
 * narrow and dry out as they go, each by itself, and are wider, deeper and darker where the track is wet or steep (`plan.bare`); grass bites into their edges and earth spills past them. Pauses between its layers.
 */
function* paintGrassTrack(c: PaintContext, road: GroundRoad, plan: TrackPlan): Generator<undefined, void, unknown> {
  const { ctx, s: px } = c;
  const path = road.samples.map((p) => ({ x: p.x, z: p.z, s: p.s }));
  const own = trackSalt(road.id);
  const salt = S.trackWander * 1000 + own;
  const bare = (s: number): number => plan.bare[Math.round(s)] ?? 0;
  const edge = road.halfWidth + 0.4; // as far out as the track's wear reaches
  /** One dab of the brush `len` m long the way the track goes, turned `turn`, `off` m to its left. */
  const dab = (x: number, z: number, tx: number, tz: number, off: number, len: number, width: number, style: string, alpha: number, turn = 0): void => {
    if (alpha < 0.02) return;
    const [dx, dz] = [tx * Math.cos(turn) - tz * Math.sin(turn), tz * Math.cos(turn) + tx * Math.sin(turn)];
    const [cx, cz] = [x - tz * off, z + tx * off];
    const [ax, az] = c.toPx(cx - (dx * len) / 2, cz - (dz * len) / 2);
    const [bx, bz] = c.toPx(cx + (dx * len) / 2, cz + (dz * len) / 2);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, width * px);
    ctx.beginPath();
    ctx.moveTo(ax, az);
    ctx.lineTo(bx, bz);
    ctx.stroke();
  };
  /** How wide wheel line `wheel` is worn `s` m along, times what the farm dealt it. */
  const wideAt = (s: number, wheel: number): number => 0.62 + 0.72 * wander(salt, 30 + wheel, s, 1.3) + 0.3 * bare(s);
  const wide = 1.2;
  ctx.save();
  ctx.lineCap = 'round';
  // The grass first: laid over between the wheels and worn back beside them, neither one width nor one tone, then the tufts that have come back up through it.
  const step = Math.max(0.4, 4 / px);
  alongPath(c, path, step, edge + 1, (s, x, z, tx, tz, k) => {
    const random = itemRandom(S.trackGrass * 1000 + own, k);
    const here = rutsAt(plan.ruts, s);
    // Six broad dabs from one side to the other, each side's reach coming and going, so no edge of it is ruled, then one over the middle.
    const reach = [0.72 + 0.34 * wander(salt, 1, s, 2.9), 0.72 + 0.34 * wander(salt, 2, s, 3.7)] as const;
    for (let i = 0; i < 6; i++) {
      const at = (i - 2.5) / 2.5 + (random() - 0.5) * 0.3;
      const off = at * edge * reach[at < 0 ? 0 : 1] * 0.85;
      const tone = wander(salt, 5 + i, s, 1.7) * 2.6 + random() * 1.4;
      dab(x, z, tx, tz, here.centre + off, step * (0.5 + random() * 1.1), 0.34 + 0.34 * random(), i % 3 === 2 ? TRACK_GRASS.laid : TRACK_GRASS.trodden[Math.min(3, Math.floor(tone))], Math.abs(at) > 0.8 ? 0.35 + 0.3 * random() : 0.6 + 0.35 * random(), (random() - 0.5) * 0.7);
    }
    // The six lie thinnest over the middle, where a field's tramline showed up through them as a ruled pale line. Its numbers are its own, so the rest are as they were.
    const mid = itemRandom(S.trackMiddle * 1000 + own, k);
    dab(x, z, tx, tz, here.centre + (mid() - 0.5) * 0.36, step * (1.1 + mid() * 0.9), 0.62 + 0.3 * mid(), TRACK_GRASS.trodden[Math.min(3, Math.floor(wander(salt, 4, s, 1.9) * 2.6 + mid() * 1.4))], 0.7 + 0.25 * mid(), (mid() - 0.5) * 0.6);
    if (!c.fine) return;
    for (let i = 0; i < 9; i++) {
      const off = i < 4 ? (random() - 0.5) * here.gap * 0.8 : (random() * 2 - 1) * edge * 0.95; // the thickest of it between the wheels, where nothing treads
      const along = (random() - 0.5) * step;
      const [tone, size, turn, show] = [random(), random(), (random() - 0.5) * 1.6, random()];
      // Longer and darker in patches a couple of metres long, each side and the middle with its own, drier and thinner between them.
      const lush = wander(salt, 10 + Math.round(off * 1.4), s, 2.2);
      if (show > 0.25 + lush * 0.75) continue;
      const style = TRACK_GRASS.tufts[Math.min(3, Math.floor((1 - lush) * 2.4 + tone * 1.9))];
      dab(x + tx * along, z + tz * along, tx, tz, here.centre + off, 0.06 + size * 0.24, 0.05 + size * 0.11, style, 0.35 + 0.6 * lush, turn);
    }
  });
  ctx.restore();
  yield;
  paintRuts(c, { path, line: plan.ruts }, {
    rut: (s, wheel = 0) => TRACK_EARTH[Math.min(6, Math.floor(wander(salt, 20 + wheel, s, 2.6) * 4.6 + bare(s) * 3.4))], core: 'rgba(52,39,26,0.85)', quiet: plan.quiet, wide,
    worn: (s, wheel) => ({
      wide: wideAt(s, wheel), deep: 0.55 + 0.6 * wander(salt, 40 + wheel, s, 3.1), least: wheel < 2 ? 0.85 * bare(s) : 0,
    }),
  }, S.rutTrack * 1000 + own);
  if (!c.fine) return;
  yield;
  // Then the lines' edges: grass biting in from either side, earth trodden out past them, and a weed or two standing in them where they are least used.
  ctx.save();
  ctx.lineCap = 'round';
  const bite = 0.22;
  alongPath(c, path, bite, 3.5, (s, x, z, tx, tz, k) => {
    const f = besideQuiet(plan.quiet, s);
    if (f < 0.5) return;
    const random = itemRandom(S.trackEdge * 1000 + own, k);
    rutsAt(plan.ruts, s).wheels.forEach((w, i) => {
      const half = (w.width * wide * wideAt(s, i)) / 2;
      for (const side of [-1, 1]) {
        const [what, size, tone, turn] = [random(), random(), random(), (random() - 0.5) * 1.2];
        if (what < 0.5 - 0.35 * bare(s)) dab(x, z, tx, tz, w.off + side * half * (0.75 + 0.4 * tone), 0.08 + size * 0.22, 0.05 + size * 0.09, TRACK_GRASS.tufts[Math.floor(tone * 3.99)], 0.9 * f, turn);
        else if (what > 0.72 - 0.2 * bare(s) && w.depth > 0.3) dab(x, z, tx, tz, w.off + side * half * (1 + 0.45 * tone), 0.05 + size * 0.18, 0.05 + size * 0.1, TRACK_EARTH[Math.floor(tone * 3) + 1], 0.6 * f, turn);
      }
      const weed = random();
      if (weed < 0.16 * wander(salt, 50 + i, s, 4.2) * (1 - bare(s))) dab(x, z, tx, tz, w.off + (random() - 0.5) * half, 0.05 + random() * 0.12, 0.05 + random() * 0.06, TRACK_GRASS.tufts[Math.floor(random() * 3)], 0.85 * f, random() * 3);
    });
  });
  ctx.restore();
}

/**
 * A track of the farm's own painted into the ground (`draw: 'ground'` on a `stone` or `grass` road), so the mud, the rain, the frost and the snow lie on it. The stone
 * track is two wheel ruts of compacted chippings with a grass crown between them, potholes holding water, loose stones at the edges, a verge of
 * nettles and docks and a drainage grip across it here and there. The grass track is two bare wheel lines worn into the grass, with flattened grass between,
 * the ruts deepest and muddiest at the gateways, and a few tyre-puddles. `plan` is `planTrack`'s.
 */
export function drawTrack(c: PaintContext, road: GroundRoad, plan: TrackPlan): void {
  const painting = paintTrack(c, road, plan);
  while (!painting.next().done);
}

/** `drawTrack`, pausing between the grass track's layers, as the ground is painted a slice at a time in play. */
function* paintTrack(c: PaintContext, road: GroundRoad, plan: TrackPlan): Generator<undefined, void, unknown> {
  const { ctx, s } = c;
  const stone = road.surface === 'stone';
  const sm = road.samples;
  const near = (i: number): boolean => i >= 0 && i < sm.length && c.inWin(sm[i].x, sm[i].z, road.halfWidth + 3);
  /** The run of the road as one stroked line `off` m to the left of its middle (negative to the right), `width` m wide. */
  const line = (off: number, width: number, style: string): void => {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, width * s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let pen = false;
    sm.forEach((p, i) => {
      if (!near(i) && !near(i - 1) && !near(i + 1)) {
        pen = false;
        return;
      }
      const [px, pz] = c.toPx(p.x + p.tz * off, p.z - p.tx * off);
      if (pen) ctx.lineTo(px, pz);
      else ctx.moveTo(px, pz);
      pen = true;
    });
    ctx.stroke();
  };
  const blot = (x: number, z: number, rx: number, rz: number, style: string, tilt = 0): void => {
    if (!c.inWin(x, z, Math.max(rx, rz) + 1)) return;
    const [px, pz] = c.toPx(x, z);
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.ellipse(px, pz, rx * s, rz * s, tilt, 0, Math.PI * 2);
    ctx.fill();
  };
  /** A round dab of `rgb` fading to nothing at its edge, `a` at its middle, so many of them build a shape with no outline. */
  const soft = (x: number, z: number, r: number, rgb: string, a: number): void => {
    if (a <= 0.01 || !c.inWin(x, z, r + 1)) return;
    const [px, pz] = c.toPx(x, z);
    const g = ctx.createRadialGradient(px, pz, 0, px, pz, r * s);
    g.addColorStop(0, `rgba(${rgb},${a.toFixed(2)})`);
    g.addColorStop(0.5, `rgba(${rgb},${(a * 0.7).toFixed(2)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(px - r * s, pz - r * s, r * 2 * s, r * 2 * s);
  };
  const puddle = (h: TrackPlan['puddles'][number]): void => {
    if (stone) {
      // A pothole in the hardcore (#1447): its water is a mesh of its own over the middle (`potholeWater`, hardcoreTrack.ts), freezing with the
      // farm's other puddles, as paint under the hardcore's detail layer can't show water. The paint is the wet mud round it, soft-edged dabs down
      // the same outline (`potholeDabs`) so it has no edge of its own, darker where the water laps, and a few chips breaking its edge.
      const dabs = potholeDabs(h);
      const hp = (n: number): number => {
        const v = Math.sin((h.x * 12.9898 + h.z * 78.233 + n * 37.719) * 0.731) * 43758.5453;
        return v - Math.floor(v);
      };
      for (const d of dabs) soft(d.x, d.z, d.w * 2 + 0.14, '84,64,42', 0.3); // the wet brown mud and stone round it
      for (const d of dabs) soft(d.x, d.z, d.w * 1.25 + 0.04, '58,46,34', 0.45); // darker and wetter where the water laps
      for (let i = 0; i < 7; i++) {
        const d = dabs[Math.floor(hp(i + 40) * dabs.length)];
        if (!d) continue;
        const a = hp(i + 50) * Math.PI * 2;
        blot(d.x + Math.cos(a) * d.w * 1.3, d.z + Math.sin(a) * d.w * 1.3, 0.03 + hp(i + 60) * 0.05, 0.03 + hp(i + 70) * 0.04, 'rgba(176,168,148,0.8)', a);
      }
      return;
    }
    blot(h.x, h.z, h.r + 0.08, h.r * 0.75 + 0.06, 'rgba(54,42,28,0.7)', h.tilt);
    blot(h.x, h.z, h.r, h.r * 0.75, 'rgba(118,132,142,0.7)', h.tilt);
    blot(h.x - h.r * 0.2, h.z - h.r * 0.22, h.r * 0.55, h.r * 0.22, 'rgba(210,222,230,0.45)', h.tilt);
  };
  if (stone) {
    line(0, road.halfWidth * 2 + 0.6, 'rgba(104,98,76,0.5)'); // the worn margin, merging into the verge
    line(0, road.halfWidth * 2, '#8b867a'); // the chippings: limestone grey
    line(0, road.halfWidth * 2 - 0.5, 'rgba(150,143,126,0.5)'); // paler where they are packed
    for (const off of [-0.8, 0.8]) {
      line(off, 0.62, 'rgba(112,106,92,0.5)'); // the wheel lines: chippings packed smooth and darker (#1447)
      line(off, 0.3, 'rgba(100,95,84,0.3)');
    }
    // The crown: a broken run of grass between the ruts, feathered at its ends and ragged at its sides (#1447): a blob every 0.3 m, its width
    // and its place across wandering by a hash of where it is (no number drawn), thinning out over the run's first and last metre and a half.
    const hash = (n: number): number => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    for (const k of plan.crown) {
      const a = pointAt(road, Math.min(road.length, k.s));
      if (!c.inWin(a.x, a.z, k.len + 2)) continue;
      for (let t = 0; t <= k.len; t += 0.3) {
        const p = pointAt(road, Math.min(road.length, k.s + t));
        const n = k.s * 7.3 + t * 3.1;
        const end = Math.min(1, t / 1.5, (k.len - t) / 1.5);
        const r = (k.w / 2) * (0.45 + 0.7 * hash(n)) * (0.35 + 0.65 * end);
        const across = (hash(n + 0.5) - 0.5) * k.w * 0.5;
        blot(p.x - p.tz * across, p.z + p.tx * across, r, r * (0.6 + 0.6 * hash(n + 0.25)), `rgba(84,110,52,${(0.3 + 0.45 * end).toFixed(2)})`, hash(n + 0.75) * Math.PI);
      }
    }
    // Drainage grips: a trench cut across it at a slant, dark with a pale lip of what was thrown out.
    for (const g of plan.grips) {
      if (!c.inWin(g.x, g.z, road.halfWidth + 2)) continue;
      const across = [-g.tz + g.tx * 0.35, g.tx + g.tz * 0.35];
      const len = Math.hypot(...across);
      const ex = (across[0] / len) * (road.halfWidth + 0.6);
      const ez = (across[1] / len) * (road.halfWidth + 0.6);
      const [x0, z0] = c.toPx(g.x - ex, g.z - ez);
      const [x1, z1] = c.toPx(g.x + ex, g.z + ez);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(190,182,160,0.6)';
      ctx.lineWidth = 0.7 * s;
      ctx.beginPath();
      ctx.moveTo(x0, z0);
      ctx.lineTo(x1, z1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(58,52,42,0.9)';
      ctx.lineWidth = 0.34 * s;
      ctx.beginPath();
      ctx.moveTo(x0, z0);
      ctx.lineTo(x1, z1);
      ctx.stroke();
    }
    // Ground trodden bare where the track meets a bridge or a gateway: earth, darker and damp at its middle.
    for (const [wx, wz, wr] of plan.worn) {
      if (!c.inWin(wx, wz, wr + 1)) continue;
      const [px, pz] = c.toPx(wx, wz);
      const g = ctx.createRadialGradient(px, pz, 0, px, pz, wr * s);
      g.addColorStop(0, 'rgba(96,76,52,0.9)');
      g.addColorStop(0.6, 'rgba(108,88,60,0.7)');
      g.addColorStop(1, 'rgba(108,88,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - wr * s, pz - wr * s, wr * 2 * s, wr * 2 * s);
    }
    for (const h of plan.puddles) puddle(h);
    // The verge: nettles and docks, dark green with the odd paler dock leaf.
    // Each is a scatter of small leaves thinning to its edge: one dark oval with a clean edge lay on the grass like a hole or a shadow with nothing to cast it (#563).
    for (const t of plan.tufts) {
      if (!c.inWin(t.x, t.z, t.r + 0.3)) continue;
      for (let k = 0; k < 26; k++) {
        const [turn, out, tone] = [hash(t.r * 91 + k) * Math.PI * 2, Math.sqrt(hash(t.r * 57 + k * 1.7)), hash(t.r * 33 + k * 2.3)];
        const leaf = Math.max(0.05, t.r * (0.1 + 0.12 * tone));
        const shows = ((t.dock ? 0.8 : 0.7) * (1 - 0.65 * out)).toFixed(2);
        blot(t.x + Math.cos(turn) * out * t.r, t.z + Math.sin(turn) * out * t.r * 0.8, leaf * 1.5, leaf * 0.8, t.dock ? `rgba(${86 + tone * 26 | 0},${112 + tone * 22 | 0},52,${shows})` : `rgba(${58 + tone * 24 | 0},${94 + tone * 24 | 0},42,${shows})`, turn * 2);
      }
    }
    if (c.fine) {
      const tones = ['rgba(150,144,128,0.85)', 'rgba(104,98,86,0.85)', 'rgba(190,182,160,0.8)'];
      const g = plan.stones;
      for (let i = 0; i < g.length; i += 4) {
        if (!c.inWin(g[i], g[i + 1], 0.3)) continue;
        const [px, pz] = c.toPx(g[i], g[i + 1]);
        ctx.fillStyle = tones[g[i + 2]];
        ctx.fillRect(px, pz, Math.max(1, g[i + 3] * s), Math.max(1, g[i + 3] * s * 0.8));
      }
    }
    // The mud at its field gateways (#1447), as on the grass track.
    for (const gate of plan.gates) {
      for (const m of gate.smears) {
        const p = pointAt(road, Math.min(road.length, Math.max(0, m.s)));
        blot(p.x - p.tz * m.across, p.z + p.tx * m.across, m.rx, m.rz, `rgba(66,48,30,${m.a})`);
      }
    }
    return;
  }
  yield* paintGrassTrack(c, road, plan);
  yield;
  for (const gate of plan.gates) {
    for (const m of gate.smears) {
      const p = pointAt(road, Math.min(road.length, Math.max(0, m.s)));
      blot(p.x - p.tz * m.across, p.z + p.tx * m.across, m.rx, m.rz, `rgba(66,48,30,${m.a})`);
    }
  }
  for (const h of plan.puddles) puddle(h);
}

/**
 * What the roads painted into the ground are made of, worked out once: the stone speckled over the tarmac and the bites out of its edge, where
 * each is, so that every window paints the same ones. `random` is drawn in the order the road was always painted in.
 */
export function planRoad(road: GroundRoad, fields: Pick<Fields, 'tarmacAt'>, random: Random): RoadPlan {
  const pads = road.pads;
  const xs = [...road.points.map((p) => p[0]), ...pads.flatMap((q) => [q.x - q.radius, q.x + q.radius])];
  const zs = [...road.points.map((p) => p[1]), ...pads.flatMap((q) => [q.z - q.radius, q.z + q.radius])];
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const reach = Math.max(road.halfWidth, ...pads.map((q) => q.radius), ...(road.fillets ?? []).map((f) => road.halfWidth + f.r));
  const zMid = (road.points[0][1] + road.points[road.points.length - 1][1]) / 2;
  const [z0, z1] = [Math.min(minZ, zMid - reach), Math.max(maxZ, zMid + reach)];
  const area = (maxX - minX) * (z1 - z0);
  // Speckle: the stone in the tarmac, as x, z and 1 for a light fleck, 0 for a dark.
  const speckle = [];
  for (let i = 0; i < area * 6; i++) {
    const x = minX + random() * (maxX - minX);
    const z = z0 + random() * (z1 - z0);
    if (fields.tarmacAt(x, z) < 0.5) continue;
    speckle.push(x, z, random() < 0.5 ? 1 : 0);
  }
  // Bites out of the edge.
  const bites = [];
  for (let at = 0; at < road.length; at += 1.5 + random() * 4) {
    const p = pointAt(road, at);
    for (const side of [-1, 1]) {
      if (random() < 0.5) continue;
      const out = (d: number): [number, number] => [p.x - p.tz * side * d, p.z + p.tx * side * d];
      if (fields.tarmacAt(...out(road.halfWidth + 0.4)) > 0.5) continue; // across the hardstanding, there's no edge
      const [x, z] = out(road.halfWidth + 0.05);
      bites.push({ x, z, rx: 0.2 + random() * 0.5, rz: 0.08 + random() * 0.15 });
    }
  }
  return { speckle: Float64Array.from(speckle), bites, ...planWear(road, random) };
}

/** A tarmac road's plan as the ground paints it, from the stream it always was: for the layer laid over it too (tarmacTracks.ts, #1471). */
export function groundRoadPlan(road: GroundRoad, fields: Pick<Fields, 'tarmacAt'>): RoadPlan {
  return planRoad(road, fields, rand(5));
}

/** A repair with its shape as it was laid: its four `corners` and its `outline` round them, rounded, in metres on the ground; `round` if a pothole filled by hand. */
export type HandLaid<Q> = Q & { corners: XZ[], outline: XZ[], round?: boolean };

/**
 * A square of repair as it was laid by hand (#1471): turned a few degrees off the road's line (the `i`th of every 35 from the 17th cut across it at
 * 26 to 43), each corner pushed a little off square, the corners rounded, and drawn in about its middle if a corner would reach past the tarmac's
 * edge (`across` is how far its middle is from the road's); about one in three is a pothole filled by hand instead, a lumpy round. Its shape comes
 * from where it lies, not the random stream, so everything the stream deals after it is where it was.
 */
export function handLaid<Q extends RoadPoint & { w: number, l: number }>(q: Q, i: number, halfWidth: number, across: number): HandLaid<Q> {
  const hp = (n: number): number => {
    const v = Math.sin((q.x * 12.9898 + q.z * 78.233 + n * 37.719) * 0.731) * 43758.5453;
    return v - Math.floor(v);
  };
  const way = hp(1) < 0.5 ? -1 : 1;
  const turn = way * (i % 35 === 17 ? 0.45 + hp(2) * 0.3 : 0.06 + hp(2) * 0.06);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  // One in five a trench's reinstatement: long down the drive and narrow.
  const [ql, qw] = hp(17) < 0.2 ? [q.l * 1.9, q.w * 0.42] : [q.l, q.w];
  const size = Math.min(qw, ql);
  // The corners in the road's frame, [along, across], turned and pushed off square.
  let local = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v], k): [number, number] => {
    const [a, b] = [u * ql, v * qw];
    return [a * cos - b * sin + (hp(3 + k) - 0.5) * 0.24 * size, a * sin + b * cos + (hp(7 + k) - 0.5) * 0.24 * size];
  });
  const room = halfWidth - 0.12;
  const fit = Math.max(0.3, Math.min(1, ...local.filter(([, b]) => b !== 0).map(([, b]) => (room - Math.sign(b) * across) / Math.abs(b))));
  local = local.map(([a, b]) => [a * fit, b * fit]);
  const outline: Array<[number, number]> = [];
  local.forEach((p, j) => {
    const toward = (o: [number, number]): [number, number] => {
      const len = Math.hypot(o[0] - p[0], o[1] - p[1]);
      const t = Math.min(Math.max(0.05 + hp(40 + j) * 0.25, 0.1 * size), len * 0.3) / len; // each corner rounded as the rake left it, 5 to 30 cm, a big one's more
      return [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t];
    };
    const [a, b] = [toward(local[(j + 3) % 4]), toward(local[(j + 1) % 4])];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      outline.push([(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * p[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * p[1] + t * t * b[1]]);
    }
    // The edge on to the next corner, cut by hand: a low wobble either side of the line.
    const n = local[(j + 1) % 4];
    const [ex, ez] = [n[0] - p[0], n[1] - p[1]];
    const len = Math.hypot(ex, ez);
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      const wob = (hp(13 + j * 4 + k) - 0.5) * 0.16;
      outline.push([p[0] + ex * t - (ez / len) * wob, p[1] + ez * t + (ex / len) * wob]);
    }
  });
  const world = ([a, b]: [number, number]): XZ => ({ x: q.x + q.tx * a - q.tz * b, z: q.z + q.tz * a + q.tx * b });
  if (i % 35 !== 17 && hp(19) < 0.3) {
    // One in three a pothole filled by hand, a shovelful of cold-lay tamped in: a lumpy round 0.4 to 1.2 m across, kept on the tarmac. Its lumps
    // are two or three slow bulges round it, not a radius each point: sixteen dealt on their own made a spiky star whose seam read as a broken ring.
    const rb = 0.2 + hp(20) * 0.4;
    const radii = Array.from({ length: 16 }, (_, k) => {
      const t = (k / 16) * Math.PI * 2;
      return rb * (1 + 0.14 * Math.sin(2 * t + hp(21) * 6.28) + 0.08 * Math.sin(3 * t + hp(22) * 6.28));
    });
    const reach = Math.max(...radii);
    const k0 = Math.min(1, (halfWidth - 0.12 - Math.abs(across)) / reach);
    const blob = radii.map((rad, k): [number, number] => {
      const a = turn + (k / 16) * Math.PI * 2;
      return [Math.cos(a) * rad * k0, Math.sin(a) * rad * k0];
    });
    return { ...q, corners: [2, 6, 10, 14].map((k) => world(blob[k])), outline: blob.map(world), round: true };
  }
  return { ...q, corners: local.map(world), outline: outline.map(world) };
}

/**
 * What an old farm drive has that the plain road does not (#568), worked out once like the speckle: `patches` squares of repair laid in the tarmac, the
 * gravel the edges have broken into, the water-filled `potholes` and the mud and straw the tractors have carried out of the gateways (`washes`). A road
 * that asks for none of them draws nothing here, and takes nothing from the random stream the others are painted by.
 */
function planWear(road: GroundRoad, random: Random): RoadWear {
  const out: RoadWear = {};
  const pt = (s: number, across: number): RoadPoint => {
    const p: RoadPoint = pointAt(road, s);
    return { x: p.x - p.tz * across, z: p.z + p.tx * across, tx: p.tx, tz: p.tz };
  };
  if (road.patches) {
    // Squares of repair, each a tarmac a little darker or lighter than what it mends, laid by hand a little off square (`handLaid`), some of them
    // laid over another.
    out.patches = [];
    for (let i = 0; i < road.patches; i++) {
      const size = 0.9 + random() * 1.9;
      const s = random() * road.length;
      const across = (random() * 2 - 1) * (road.halfWidth - size * 0.5 - 0.1);
      const at = pt(s, across);
      out.patches.push(handLaid({ ...at, w: size * (0.8 + random() * 0.6), l: size, tone: random() < 0.6 ? 0 : 1, shade: 0.5 + random() * 0.5 }, i, road.halfWidth, across));
    }
    // One dealt where an earlier one already lies is `over` it, and neither the paint nor the layer lays it, as the two would darken each other
    // into one black two-toned hatch; it is still dealt, so what the stream deals after it is where it was.
    const reach = (q: HandLaid<RoadPoint>): number => Math.max(...q.outline.map((p) => Math.hypot(p.x - q.x, p.z - q.z)));
    out.patches.forEach((q, i) => {
      if (out.patches?.slice(0, i).some((o) => !o.over && Math.hypot(o.x - q.x, o.z - q.z) < reach(o) + reach(q))) q.over = true;
    });
  }
  if (road.edge === 'gravel') {
    // Where the edge has broken up: grit and stones across the margin, thickest at the tarmac's edge and scattering out over the verge.
    const gravel = [];
    for (let at = 0; at < road.length; at += 0.12) {
      for (const side of [-1, 1]) {
        const reach = 0.1 + random() * (random() < 0.15 ? 1.1 : 0.45);
        const p = pt(at + (random() - 0.5) * 0.3, side * (road.halfWidth - 0.3 + reach));
        gravel.push(p.x, p.z, random() < 0.45 ? 0 : random() < 0.5 ? 1 : 2, 0.02 + random() * 0.05);
      }
    }
    out.gravel = Float64Array.from(gravel);
  }
  if (road.potholes) out.potholes = road.potholes.map((h) => ({ ...h, tilt: random() * Math.PI, rim: random() }));
  if (road.washes) {
    out.washes = road.washes.map((w) => {
      const side = w[1] < road.points[0][1] ? -1 : 1; // the gateway is on the side its z is on
      const smears = [];
      for (let i = 0; i < 16; i++) smears.push({ x: w[0] + (random() - 0.5) * 5, z: w[1] - side * random() * 2.6, rx: 0.5 + random() * 1.3, rz: 0.25 + random() * 0.5, a: 0.12 + random() * 0.22 });
      const straw = [];
      for (let i = 0; i < 40; i++) straw.push({ x: w[0] + (random() - 0.5) * 6, z: w[1] - side * (random() * 3.4 - 0.6), yaw: random() * Math.PI, len: 0.12 + random() * 0.22 });
      return { smears, straw };
    });
  }
  return out;
}

/**
 * The roads painted into the ground (the farm road and its hardstanding): dark grey tarmac, speckled, a little lighter where the wheels run, with
 * crumbling edges. They are drawn from the road network (world/roads.ts) like every road; they are painted rather than laid so the mud, the rain,
 * the frost and the snow that lie on the ground lie on them. One road with `draw: 'ground'`, over the window of `c`; `plan` is planRoad's.
 */
export function drawRoad(c: PaintContext, road: GroundRoad, plan: RoadPlan): void {
  const { ctx, s } = c;
  const pads = road.pads;
  const shape = (grow: number): void => {
    ctx.beginPath();
    // Each straight piece of the road as a band `grow` m wider than it each side, the ends of the whole road `grow` m longer.
    road.segs.forEach((g, i) => {
      const n = { x: -g.tz, z: g.tx };
      const w = road.halfWidth + grow;
      const lo = i === 0 ? -grow : 0;
      const hi = g.len + (i === road.segs.length - 1 ? grow : 0);
      const pt = (t: number, side: number): Pt => [g.a.x + g.tx * t + n.x * w * side, g.a.z + g.tz * t + n.z * w * side];
      const corners = [pt(lo, -1), pt(hi, -1), pt(hi, 1), pt(lo, 1)];
      if (!c.over({ minX: Math.min(...corners.map((q) => q[0])), maxX: Math.max(...corners.map((q) => q[0])), minZ: Math.min(...corners.map((q) => q[1])), maxZ: Math.max(...corners.map((q) => q[1])) }, 1)) return;
      const [p0, p1, p2, p3] = corners.map((q) => c.toPx(q[0], q[1]));
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p3[0], p3[1]);
      ctx.closePath();
    });
    for (const f of road.fillets ?? []) {
      if (!c.inWin(f.x + (f.ux + f.vx) * f.r / 2, f.z + (f.uz + f.vz) * f.r / 2, f.r * 1.5)) continue;
      filletOutline(f).forEach(([x, z], k) => {
        const [px, pz] = c.toPx(x, z);
        if (k === 0) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      });
      ctx.closePath();
      // And on a metre and more under the road it meets, whose edge stands a few centimetres over the ground: the verge's green under it showed
      // through as a line along the lane's edge across the corners (#1475).
      [[-1.2, 0], [0, 0], [0, f.r], [-1.2, f.r]].forEach(([a, b], k) => {
        const [px, pz] = c.toPx(f.x + f.ux * a + f.vx * b, f.z + f.uz * a + f.vz * b);
        if (k === 0) ctx.moveTo(px, pz);
        else ctx.lineTo(px, pz);
      });
      ctx.closePath();
    }
    for (const q of pads) {
      if (!c.inWin(q.x, q.z, q.radius + grow + 1)) continue;
      const [px, pz] = c.toPx(q.x, q.z);
      ctx.moveTo(px + (q.radius + grow) * s, pz);
      ctx.arc(px, pz, (q.radius + grow) * s, 0, Math.PI * 2);
    }
  };
  // A worn, gritty margin where the edge has broken up into the verge.
  ctx.fillStyle = 'rgba(95,88,70,0.6)';
  shape(0.25);
  ctx.fill();
  ctx.fillStyle = '#4b4a47';
  shape(0);
  ctx.fill();
  ctx.save();
  shape(0);
  ctx.clip();
  // Speckle: the stone in the tarmac (finer than a pixel on the overview).
  if (c.fine) {
    const sp = plan.speckle;
    const size = Math.max(1, 0.08 * s);
    for (let i = 0; i < sp.length; i += 3) {
      if (!c.inWin(sp[i], sp[i + 1], 0.5)) continue;
      const [px, pz] = c.toPx(sp[i], sp[i + 1]);
      ctx.fillStyle = sp[i + 2] ? 'rgba(120,118,112,0.5)' : 'rgba(35,35,34,0.5)';
      ctx.fillRect(px, pz, size, size);
    }
  }
  // Repairs laid by hand: a newer tarmac let in, darker than what it mends, some a browner black (`tone`), its edge sealed with a band of tar (sharp
  // from the seat in the layer over it, tarmacTracks.ts). A paler fill under the layer's darker one read as no fill at all, only its seam.
  for (const q of plan.patches ?? []) {
    if (q.over || !c.inWin(q.x, q.z, 2.5)) continue;
    ctx.beginPath();
    q.outline.forEach((p, k) => {
      const [px, pz] = c.toPx(p.x, p.z);
      if (k) ctx.lineTo(px, pz);
      else ctx.moveTo(px, pz);
    });
    ctx.closePath();
    ctx.fillStyle = q.tone ? `rgba(44,42,38,${0.2 + 0.15 * q.shade})` : `rgba(22,22,22,${0.2 + 0.15 * q.shade})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,18,18,0.22)';
    ctx.lineWidth = Math.max(1, 0.06 * s);
    ctx.stroke();
  }
  // Potholes, holding last night's rain: a dark rim of broken edge, the water near black under the bank with a small glint of sky, so it reads the same
  // painted far off as through the layer near to (tarmacTracks.ts); a pale sky over the whole of it read as a lid from the seat (#1471).
  for (const h of plan.potholes ?? []) {
    if (!c.inWin(h.x, h.z, h.r + 1)) continue;
    const [px, pz] = c.toPx(h.x, h.z);
    ctx.fillStyle = 'rgba(14,14,13,0.85)';
    ctx.beginPath();
    ctx.ellipse(px, pz, (h.r + 0.1) * s, (h.r * 0.75 + 0.08) * s, h.tilt, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(34,37,40,0.85)';
    ctx.beginPath();
    ctx.ellipse(px, pz, h.r * s, h.r * 0.75 * s, h.tilt, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,160,170,0.22)';
    ctx.beginPath();
    ctx.ellipse(px - h.r * 0.25 * s, pz - h.r * 0.25 * s, h.r * 0.3 * s, h.r * 0.1 * s, h.tilt, 0, Math.PI * 2);
    ctx.fill();
  }
  // Polished a little lighter where the wheels run, about 1.6 m apart.
  ctx.strokeStyle = 'rgba(120,118,110,0.18)';
  ctx.lineWidth = 0.5 * s;
  const sm = road.samples;
  const near = (i: number): boolean => i >= 0 && i < sm.length && c.inWin(sm[i].x, sm[i].z, 4);
  for (const off of [-0.8, 0.8]) {
    ctx.beginPath();
    let pen = false;
    sm.forEach((p, i) => {
      if (!near(i) && !near(i - 1) && !near(i + 1)) {
        pen = false;
        return;
      }
      const [px, pz] = c.toPx(p.x + p.tz * off, p.z - p.tx * off);
      if (pen) ctx.lineTo(px, pz);
      else ctx.moveTo(px, pz);
      pen = true;
    });
    ctx.stroke();
  }
  ctx.restore();
  // The edge broken into gravel: grit and stones in three tones over the margin and the verge beyond.
  if (plan.gravel && c.fine) {
    const tones = ['rgba(150,144,128,0.85)', 'rgba(104,98,86,0.85)', 'rgba(190,182,160,0.8)'];
    const g = plan.gravel;
    // None in a bellmouth, nor the last half metre of the edge where it opens: there the tarmac runs on unbroken (#1475).
    const mouth = road.fillets ?? [];
    for (let i = 0; i < g.length; i += 4) {
      if (!c.inWin(g[i], g[i + 1], 0.3) || mouth.some((f) => filletDistance(f, g[i], g[i + 1], 0.6) < 0)) continue;
      const [px, pz] = c.toPx(g[i], g[i + 1]);
      ctx.fillStyle = tones[g[i + 2]];
      ctx.fillRect(px, pz, Math.max(1, g[i + 3] * s), Math.max(1, g[i + 3] * s * 0.8));
    }
  }
  // Mud and straw carried out of the gateways, thinning along the road each way.
  for (const w of plan.washes ?? []) {
    for (const m of w.smears) {
      if (!c.inWin(m.x, m.z, m.rx + 1)) continue;
      const [px, pz] = c.toPx(m.x, m.z);
      ctx.fillStyle = `rgba(78,58,36,${m.a})`;
      ctx.beginPath();
      ctx.ellipse(px, pz, m.rx * s, m.rz * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(204,184,118,0.85)';
    ctx.lineWidth = Math.max(1, 0.018 * s);
    for (const t of w.straw) {
      if (!c.inWin(t.x, t.z, 0.5)) continue;
      const [px, pz] = c.toPx(t.x, t.z);
      ctx.beginPath();
      ctx.moveTo(px, pz);
      ctx.lineTo(px + Math.cos(t.yaw) * t.len * s, pz + Math.sin(t.yaw) * t.len * s);
      ctx.stroke();
    }
  }
  // Bites out of the edge.
  for (const b of plan.bites) {
    if (!c.inWin(b.x, b.z, 1)) continue;
    const [px, pz] = c.toPx(b.x, b.z);
    ctx.fillStyle = 'rgba(95,88,70,0.8)';
    ctx.beginPath();
    ctx.ellipse(px, pz, b.rx * s, b.rz * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** One road with `draw: 'ground'`, painted whole through a `toPx` of the caller's own: see drawRoad. Exported for the tests. */
export function paintRoadOnGround(ctx: Ctx, toPx: PaintContext['toPx'], s: number, road: GroundRoad, fields: Pick<Fields, 'tarmacAt'>, random: Random): void {
  drawRoad({ ctx, toPx, s, fine: true, win: INFINITE, inWin: () => true, over: () => true, due: () => false }, road, planRoad(road, fields, random));
}
