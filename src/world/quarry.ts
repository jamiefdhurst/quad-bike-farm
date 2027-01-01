// The gravel pit (layout.quarry), in the hedged field north of the barley field: the lie of the ground (a bowl cut into a levelled patch, a haul road
// that winds down its wall, a pond in the low corner, heaps of graded stone on the floor), the loose surface, the climb that goes up its longest
// wall, and where scrub and boulders may stand. Pure: used by the terrain, the fields, the props, the map and the girls. Nothing here is drawn;
// the meshes are in quarryProps.ts.
//
// The pit's shape is dealt from the farm's seed (`dealPit`), so every farm has its own pit and keeps it: how big, how it is turned, how ragged
// its rim is, which wall is the climb wall (the long, gentle one you can ride straight up) and where the buttresses (the spurs you can't) are,
// which way the haul road winds, where the pond and the heaps are.

import { createRandom, stream } from '../core/random.ts';
import { dealPlant, inPlantsWay, movePlant, plantFootprints, plantPadWeight, type Pit } from './plantSite.ts';
import { polygonEdges, pointInPolygon, outsidePolygon, polygonBounds, outsideBounds } from './polygons.ts';
import { laneGateOf, spoilBankOf, bankRise, type PitGate } from './pitEntrance.ts';
import { streamFor } from './propStreams.ts';
import { byArea, fieldArea, bowlArea, scrubOk } from './pitScrub.ts';
import { KEPT, WAY, climbStrip, climbWay, endShortOfWay, inStrip, stepClear, type Footprint } from './pitWay.ts';

type XZ = { x: number; z: number };
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The pit's field as the layout has it (`layout.quarry`): its bounds, its gates (or the old farm's one `gate`), and its pit once dealt. */
export type QuarryData = Rect & {
  name: string;
  centre?: XZ | null;
  outline?: number[][] | null;
  pit?: Pit;
} & ({ gates: PitGate[]; gate?: undefined } | { gates?: null; gate: { x: number; width: number; open?: boolean; haul?: boolean } });
/** What the quarry reads of the layout. */
export interface QuarryLayout {
  quarry?: QuarryData | null;
  reserved: { powerLine?: { poles: number[][] } | null; troughs?: Array<{ at: number[] }> | null; crossings?: Array<{ at: number[] }> | null };
}
/** A point along a haul road: where, how far down (0..1), the metres along it, the angle round the pit and how far from its middle. */
export interface RoadPoint extends XZ { t: number; at: number; a: number; s: number }
/** The nearest part of the haul roads (`roadNear`). */
export interface RoadNear { d: number; t: number; at: number }

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;
/** The shortest signed way round from angle b to angle a (-PI..PI). */
const angleDiff = (a: number, b: number): number => {
  const d = (a - b) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};
/** 0..1 across a ramp, half straight and half smoothstep, so its steepest part is a quarter again its average, not half as much again. */
const softRamp = (t: number): number => {
  const k = clamp(t, 0, 1);
  return 0.5 * k + 0.5 * k * k * (3 - 2 * k);
};
const inRect = (r: Rect, x: number, z: number, margin = 0): boolean => x >= r.minX + margin && x <= r.maxX - margin && z >= r.minZ + margin && z <= r.maxZ - margin;
const outside = (r: Rect, x: number, z: number): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

const ROAD_STEP = 2.5; // metres between the haul road's sample points
const ROAD_SHOULDER = 4; // metres the road's ledge takes to ease into the wall either side of its surface
const ZONE_FADE = 14; // metres beyond the rim that the ground is eased from the pit's level back into the field's
const RIM_MARGIN = 7; // the closest a rim may come to the field's hedges (today's small field only: a field with an `outline` has room for the pit as dealt)
const WAIT_IN = 3.5; // metres inside the way-in gate, and along from it, where a girl following you waits
const PAST_GATE = 8; // metres in from the way-in gate that counts as having gone in

/**
 * The pit's gates, whatever shape the field is (#685). Today's field has one, in its south side, which the haul road and the girls both use; the
 * new farm's has two: the lane gate (shut, the haul road ends in it) and the farm gate from the stone track (open, the way in). Each is
 * `{ id, x, z, width, open, inward }`, `inward` the unit vector from it into the field. `haul` is the one the road starts at, `way` the one you come in by.
 */
export function gatesOf(q: QuarryData): { gates: PitGate[]; haul: PitGate; way: PitGate } {
  const gates = q.gates ? q.gates : [{ id: 'quarry', ...q.gate, z: q.maxZ, inward: [0, -1] }];
  return { gates, haul: gates.find((g) => g.haul) ?? gates[0], way: gates.find((g) => g.open) ?? gates[0] };
}

/** The ellipse's radius at angle `a` (in the pit's own frame) before the rim's ragged bumps. */
const ellipseRadius = (pit: Pick<Pit, 'rx' | 'rz'>, a: number): number => (pit.rx * pit.rz) / Math.hypot(pit.rz * Math.cos(a), pit.rx * Math.sin(a));

/** The angle the pit climb goes up: the middle of the climb wall. */
const climbAngle = (pit: Pick<Pit, 'climbAt'>): number => pit.climbAt;

/** The rim's ragged factor at angle `a`: 1 plus the bumps. */
function rimFactor(pit: Pick<Pit, 'bumps'>, a: number): number {
  let f = 1;
  for (const [k, amp, ph] of pit.bumps) f += amp * Math.cos(k * a + ph);
  return f;
}

/** Metres from lip to floor along angle `a` before the buttresses are cut into the wall: the haul roads follow this, so they keep a smooth line across them. */
function baseRun(pit: Pit, a: number): number {
  const wall = Math.exp(-((angleDiff(a, pit.climbAt) / pit.climbWidth) ** 2));
  return (pit.climbRun + (pit.gentleRun - pit.climbRun) * (1 - wall)) * (1 + 0.1 * Math.sin(3 * a + 1.1) + 0.05 * Math.sin(7 * a));
}

/** Metres from lip to floor along angle `a`: the other walls' run, the climb wall's (a Gaussian round `climbAt`, the gentlest and longest) and the buttresses' (short spurs of hard rock). */
function runFor(pit: Pit, a: number): number {
  let run = baseRun(pit, a);
  const rim = ellipseRadius(pit, a) * rimFactor(pit, a);
  for (const b of pit.buttresses) run = Math.min(run, run + (b.run - run) * Math.exp(-((angleDiff(a, b.at) / (b.w / rim)) ** 2)));
  return Math.min(run, rim * 0.78); // the floor never closes up at the middle
}

/**
 * How deep, as a share of the pit's depth, the ground is `u` of the way from the lip (0) to the floor (1): a rounded lip, the steepest going in
 * the middle of the bank (about 1.2 times its average) and a scree toe easing out onto the floor.
 */
const bankShape = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : 0.55 * u + 0.45 * smoothstep(0, 1, u));
/** The `u` at which the bank is `t` of the way down (the inverse of `bankShape`, by halving). */
const bankDepth = (t: number): number => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bankShape(mid) < t) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};

/**
 * A pit's shape for one farm, from `random` (0..1): its size, turn and ragged rim, the way the haul road winds, the climb wall opposite it with
 * its buttresses, the pond by the climb wall's foot and the heaps on the floor. `q` is `layout.quarry` (the field and its gate).
 */
export function dealPit(q: QuarryData, random: () => number): Pit {
  const r = (lo: number, hi: number): number => lo + random() * (hi - lo);
  const { haul } = gatesOf(q);
  const x = (q.centre ? q.centre.x : (q.minX + q.maxX) / 2) + r(-4, 4);
  const z = (q.centre ? q.centre.z : q.maxZ - 66) + r(-3, 3);
  const depth = r(13, 16);
  const pit: Pit = {
    x, z,
    rx: r(45, 48), // the long way, turned to run from the gate to the climb wall by `yaw`
    rz: r(36, 39),
    yaw: Math.PI / 2 + r(-0.15, 0.15),
    depth,
    bumps: [[2, r(0.03, 0.05), r(0, TAU)], [3, r(0.02, 0.04), r(0, TAU)], [5, r(0.01, 0.025), r(0, TAU)]], // [harmonic, share of the radius, phase]
    gentleRun: depth * r(1.15, 1.25), // metres from lip to floor on the other walls (about 40 degrees, a little more at its steepest)
    climbRun: depth * r(2.2, 2.3), // and on the climb wall, the longest and gentlest (about 25 degrees on average, 30 at its steepest)
    climbWidth: r(0.4, 0.55), // radians the climb wall takes before it eases
    buttresses: [],
    // Two roads leave the lip point facing the gate, one `dir` round and one the other, each `sweep` radians down the wall (a grade of 12 to 19% as dealt, and up to 25% on
    // the lower half, as `endShortOfWay` finishes it before the climb: #1591).
    road: { dir: random() < 0.5 ? -1 : 1, from: 0, sweep: r(2.7, 2.8), halfWidth: 2.7, bend: r(-7, 7) },
    pond: { x: 0, z: 0, rx: 0, rz: 0, depth: 0, water: 0 }, // laid in the low corner below, once the floor's edge is known
    heaps: [],
    plant: null, // where the screening plant stands, if the floor had room (plantSite.js); its heap is the first of `heaps`
    climbAt: 0, // opposite the gate, below
  };
  // The haul roads leave the rim on the side facing the gate and go down either side; the climb wall is where they don't reach, opposite.
  const toGate = Math.atan2(haul.z - z, haul.x - x) - pit.yaw;
  pit.road.from = toGate;
  pit.climbAt = toGate + Math.PI + r(-0.12, 0.12);

  // A few spurs of hard rock on the climb wall's flanks, to the sides of the line up so none stands in it.
  for (let tries = 0; pit.buttresses.length < 3 && tries < 60; tries++) {
    const at = pit.climbAt + (random() < 0.5 ? -1 : 1) * r(0.3, 0.5);
    if (pit.buttresses.some((o) => Math.abs(angleDiff(at, o.at)) < 0.2)) continue;
    pit.buttresses.push({ at, w: r(3.5, 5), run: depth * r(0.78, 0.86) });
  }

  // Fit the rim inside the hedges with a margin: if the pit as dealt would come closer, make it smaller.
  const short = (p: Pit): number => {
    let out = 0;
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * TAU;
      const rim = ellipseRadius(p, a) * rimFactor(p, a);
      const wx = p.x + Math.cos(a + p.yaw) * rim;
      const wz = p.z + Math.sin(a + p.yaw) * rim;
      out = Math.max(out, RIM_MARGIN - Math.min(wx - q.minX, q.maxX - wx, wz - q.minZ));
    }
    return out;
  };
  for (let k = 0; k < 14 && !q.outline && short(pit) > 0; k++) {
    pit.rx *= 0.97;
    pit.rz *= 0.97;
  }

  const at = (a: number, s: number): XZ => ({ x: pit.x + Math.cos(a + pit.yaw) * s, z: pit.z + Math.sin(a + pit.yaw) * s });
  const rimOf = (a: number): number => ellipseRadius(pit, a) * rimFactor(pit, a);
  const floorEdge = (a: number): number => rimOf(a) - runFor(pit, a);

  // The pond in a low corner on the gate's side, away from where the roads come down and the climb wall's foot.
  const pa = pit.road.from + (random() < 0.5 ? -1 : 1) * r(0.55, 1);
  const prx = r(6.5, 9);
  const prz = r(4.8, 6.5);
  const pc = at(pa, floorEdge(pa) - Math.min(prx, prz) * 0.5);
  pit.pond = { x: pc.x, z: pc.z, rx: prx, rz: prz, depth: 0.75, water: 0.35 };

  // Heaps of graded stone on the floor, none on the pond, the foot of the climb wall (the start of the climb) or where the road comes down.
  const roadPaths = [1, -1].map((dir) => descentPath(pit, dir));
  const roadEnds = roadPaths.map((pts) => pts[pts.length - 1]); // where each road really finishes, not where the sweep says it should
  const cAngle = climbAngle(pit);
  const climbFoot = at(cAngle, floorEdge(cAngle) - START_BACK);
  const count = 3 + Math.floor(random() * 3);
  // The screening plant first, and the heap its conveyor ends over: the floor is too crowded to find it room after the other heaps.
  const ctx = { at, floorEdge, roadEnds, climbFoot, roadPaths: roadPaths.map((pts) => pts.filter((pt) => pt.t > 0.5)) };
  const dealt = dealPlant(pit, ctx, random);
  if (dealt) {
    pit.heaps.push(dealt.heap);
    pit.plant = dealt.plant;
  }
  for (let tries = 0; pit.heaps.length < count && tries < 700; tries++) {
    const rad = r(3.8, 6.2) * (1 - Math.min(0.4, tries / 700)); // smaller as the floor fills
    const a = r(0, TAU);
    const s = random() * floorEdge(a);
    const p = at(a, s);
    if (s > floorEdge(a) - rad * 0.9) continue;
    if (Math.hypot(p.x - pit.pond.x, p.z - pit.pond.z) < rad + Math.max(prx, prz) + 2) continue;
    if (roadEnds.some((e) => Math.hypot(p.x - e.x, p.z - e.z) < rad + 7)) continue;
    if (Math.hypot(p.x - climbFoot.x, p.z - climbFoot.z) < rad + 8) continue;
    if (pit.heaps.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < h.r + rad + 3)) continue;
    if (inPlantsWay(pit, p.x, p.z, rad)) continue;
    pit.heaps.push({ x: p.x, z: p.z, r: rad, h: r(1.8, 3.6), kind: random() < 0.5 ? 'gravel' : 'sand' });
  }

  // Then whatever of them came out in the climb's way is moved out of it, by as little as will do and with no more numbers drawn, so a pit with nothing
  // in the way is dealt as it always was and the rest of another's stays where it stood.
  const strip = stripOf(pit);
  const was = { plant: pit.plant, heaps: [...pit.heaps] };
  const [first] = pit.heaps;
  const plant = pit.plant;
  if (plant && first && inStrip(strip, [first, ...plantFootprints(plant, first)])) {
    const moved = movePlant(pit, ctx, strip, { heap: first, plant }, pit.heaps.slice(1).filter((h) => !inStrip(strip, [h])));
    if (moved) {
      pit.plant = moved.plant;
      pit.heaps[0] = moved.heap;
    }
    pit.was = was;
  }
  const heapClear = (i: number, p: XZ, rad: number, gap = 0): boolean => !inStrip(strip, [{ ...p, r: rad }]) && !(pit.was && inPlantsWay(pit, p.x, p.z, rad))
    && !pit.heaps.some((h, k) => k !== i && Math.hypot(h.x - p.x, h.z - p.z) < h.r + rad + gap);
  for (let i = pit.plant ? 1 : 0; i < pit.heaps.length; i++) {
    const h = pit.heaps[i];
    if (heapClear(i, h, h.r)) continue;
    pit.was = was;
    for (const [size, gap] of [[1, 3], [0.85, 3], [0.7, 3], [0.6, 3], [0.6, 1], [0.5, 0.5]]) { // smaller, then closer to the next, as the floor fills
      const rad = h.r * size;
      const to = stepClear(h, (p) => {
        const { a, s } = inFrame(pit, p.x, p.z);
        return s <= floorEdge(a) - rad * 0.9 && Math.hypot(p.x - pit.pond.x, p.z - pit.pond.z) >= rad + Math.max(prx, prz) + 2
          && roadEnds.every((e) => Math.hypot(p.x - e.x, p.z - e.z) >= rad + 7) && Math.hypot(p.x - climbFoot.x, p.z - climbFoot.z) >= rad + 8 && heapClear(i, p, rad, gap);
      }, 45);
      if (!to) continue;
      pit.heaps[i] = { ...h, ...to, r: rad };
      break;
    }
  }
  return pit;
}

/** (x, z) in a pit's own frame: the angle round it and the distance from its middle. */
function inFrame(pit: Pick<Pit, 'x' | 'z' | 'yaw'>, x: number, z: number): { a: number; s: number } {
  const dx = x - pit.x;
  const dz = z - pit.z;
  const cos = Math.cos(pit.yaw);
  const sin = Math.sin(pit.yaw);
  return { a: Math.atan2(-dx * sin + dz * cos, dx * cos + dz * sin), s: Math.hypot(dx, dz) };
}

const GATE_HALF = 9; // m from the climb's line to its flags
const START_BACK = 9; // m the START flags stand out on the floor from the wall's foot
const FINISH_ON = 5; // m past the lip the FINISH flags stand

/** The ground a pit's climb is kept clear on (pitWay.ts `climbStrip`): what every deal asks. */
function stripOf(pit: Pit): Footprint[] {
  const rim = ellipseRadius(pit, pit.climbAt) * rimFactor(pit, pit.climbAt);
  const s = rim - runFor(pit, pit.climbAt) - START_BACK;
  const up = { x: Math.cos(pit.climbAt + pit.yaw), z: Math.sin(pit.climbAt + pit.yaw) };
  return climbStrip({ x: pit.x + up.x * s, z: pit.z + up.z * s }, up, rim + FINISH_ON - s, GATE_HALF);
}

/** Whether the field has had its pit dealt. */
const hasPit = (q: QuarryData): q is QuarryData & { pit: Pit } => !!q.pit;

/** The quarry's own settings with a pit dealt from a fixed seed, for a layout that has not been dealt one (the tests, a seeded game). */
export function quarryOf(layout: { quarry?: QuarryData | null }): (QuarryData & { pit: Pit }) | null {
  const q = layout.quarry;
  if (!q) return null;
  return hasPit(q) ? q : { ...q, pit: dealPit(q, createRandom(51)) };
}

/** The layout with this farm's own pit dealt into it (the farm's seed keeps the pit the same day after day). */
export function dealtLayout<L extends { quarry?: QuarryData | null }>(layout: L, farmSeed: number): L {
  if (!layout.quarry) return layout;
  return { ...layout, quarry: { ...layout.quarry, pit: dealPit(layout.quarry, stream(farmSeed, 'pit')) } };
}

/**
 * The haul road down the wall from the lip point, `dir` round (1 or -1), from the lip to the floor: `[{ x, z, t, a, s }]`, even in grade (`t` is how
 * far down, 0 to 1, `a` and `s` where it is round the pit and out from its middle). Here and not in createQuarry so the plant can be dealt clear of it.
 */
export function descentPath(pit: Pit, dir: number): RoadPoint[] {
  const road = pit.road;
  const rimAt = (a: number): number => ellipseRadius(pit, a) * rimFactor(pit, a);
  const frameAt = (a: number, s: number): XZ => ({ x: pit.x + Math.cos(a + pit.yaw) * s, z: pit.z + Math.sin(a + pit.yaw) * s });
  const n = Math.max(24, Math.round((road.sweep * rimAt(road.from)) / ROAD_STEP));
  const angle = (i: number): number => road.from + (dir * road.sweep * i) / n;
  const w = (a: number): number => rimAt(a) - baseRun(pit, a) * 0.5; // the radius of the middle of the bank: the length of wall passed per radian
  const share = [0];
  for (let i = 1; i <= n; i++) share.push(share[i - 1] + (w(angle(i - 1)) + w(angle(i))) / 2);
  let ts = share.map((v) => v / share[n]);
  const at = (i: number): RoadPoint => {
    const a = angle(i);
    return { ...frameAt(a, rimAt(a) - bankDepth(ts[i]) * baseRun(pit, a)), t: ts[i], at: 0, a, s: rimAt(a) - bankDepth(ts[i]) * baseRun(pit, a) };
  };
  // The road is lower where it is nearer the middle, and passes less wall per radian there: space the depth by the length actually driven.
  for (let pass = 0; pass < 6; pass++) {
    const here = ts.map((_, i) => at(i));
    const len = [0];
    for (let i = 1; i <= n; i++) len.push(len[i - 1] + Math.hypot(here[i].x - here[i - 1].x, here[i].z - here[i - 1].z));
    ts = len.map((v) => v / len[n]);
  }
  const pts: RoadPoint[] = [];
  for (let i = 0; i <= n; i++) pts.push(at(i));
  return pts;
}

/** The gravel pit (`createQuarry`). */
export type Quarry = ReturnType<typeof buildQuarry>;

/** Null when the layout has no gravel pit. */
export function createQuarry(layout: QuarryLayout): Quarry | null {
  const q = quarryOf(layout);
  return q ? buildQuarry(layout, q) : null;
}

function buildQuarry(layout: QuarryLayout, q: QuarryData & { pit: Pit }) {
  const rect = { minX: q.minX, maxX: q.maxX, minZ: q.minZ, maxZ: q.maxZ };
  const pit = q.pit;
  const outline = q.outline ?? null; // the new farm's field is its own shape, not a rectangle (`rect` is its bounds)
  const outlineEdges = outline ? polygonEdges(outline) : null;
  const outlineBox = outline ? polygonBounds(outline) : null; // 40 m past it the pit's weight is nothing, without walking the outline (#1107)
  const { gates, haul: gate, way } = gatesOf(q);
  const cosY = Math.cos(pit.yaw);
  const sinY = Math.sin(pit.yaw);

  /** (x, z) in the pit's own frame: the angle round it and the distance from its middle. */
  const polar = (x: number, z: number): { a: number; s: number } => {
    const dx = x - pit.x;
    const dz = z - pit.z;
    const qx = dx * cosY + dz * sinY;
    const qz = -dx * sinY + dz * cosY;
    return { a: Math.atan2(qz, qx), s: Math.hypot(qx, qz) };
  };
  const rimAt = (a: number): number => ellipseRadius(pit, a) * rimFactor(pit, a);
  const runAt = (a: number): number => runFor(pit, a);
  /** The point at angle `a` (the pit's frame) and `s` metres from its middle, in the world. */
  const frameAt = (a: number, s: number): XZ => ({ x: pit.x + Math.cos(a + pit.yaw) * s, z: pit.z + Math.sin(a + pit.yaw) * s });
  const floorEdge = (a: number): number => rimAt(a) - runAt(a);
  let reachMax = 0;
  for (let i = 0; i < 90; i++) reachMax = Math.max(reachMax, rimAt((i / 90) * TAU));

  // The haul roads: from the gate straight (with a bend) to the lip on the side facing it, where they fork and go down the wall either way round, each
  // a ledge at the depth the bank has at that distance (so it is cut into the slope, not a ramp through it), its depth growing with the distance along
  // it so the grade is even, until the lower half, a little steeper to be on the floor short of the climb (#1591). Between their feet is the climb wall. Each point: where, how far down (0 on the lead-in, 1 at the floor), the angle round
  // the pit and how far from its middle. Down one and up the other is a loop.
  const road = pit.road;
  const roadHalf = road.halfWidth;
  const startRim = frameAt(road.from, rimAt(road.from));
  const leadLen = Math.hypot(startRim.x - gate.x, startRim.z - gate.z);
  const leadN = Math.max(2, Math.round(leadLen / ROAD_STEP));
  const side = [-gate.inward[1], gate.inward[0]]; // across the lead-in, which is the way the bend goes
  const lead: RoadPoint[] = [];
  for (let i = 0; i <= leadN; i++) {
    const f = i / leadN;
    const bend = Math.sin(f * Math.PI) * road.bend;
    lead.push({ x: gate.x + (startRim.x - gate.x) * f + bend * side[0], z: gate.z + (startRim.z - gate.z) * f + bend * side[1], t: 0, at: 0, a: road.from, s: rimAt(road.from) });
  }
  for (let i = 1; i < lead.length; i++) lead[i].at = lead[i - 1].at + Math.hypot(lead[i].x - lead[i - 1].x, lead[i].z - lead[i - 1].z);
  const leadAt = lead[lead.length - 1].at;
  /** One road down the wall from the lip point, `dir` round (1 or -1): points from the lip to the floor, even in grade. */
  const descend = (dir: number): RoadPoint[] => {
    const pts = descentPath(pit, dir);
    pts[0] = { x: startRim.x, z: startRim.z, t: 0, at: leadAt, a: road.from, s: rimAt(road.from) };
    for (let i = 1; i < pts.length; i++) pts[i].at = pts[i - 1].at + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    return pts;
  };
  // The climb's line up the wall: metres up it from the START flags, and across it.
  const gateHalf = GATE_HALF;
  const cAngle = climbAngle(pit);
  const startS = floorEdge(cAngle) - START_BACK;
  const upX = Math.cos(cAngle + pit.yaw);
  const upZ = Math.sin(cAngle + pit.yaw);
  const alongClimb = (x: number, z: number): number => (x - pit.x) * upX + (z - pit.z) * upZ - startS;
  const acrossClimb = (x: number, z: number): number => (z - pit.z) * upX - (x - pit.x) * upZ;
  const climbUp = climbWay({ depth: pit.depth, lip: rimAt(cAngle) - startS, gateHalf });
  const dealtRoads = [descend(road.dir), descend(-road.dir)];
  const [roadA = [], roadB = []] = dealtRoads.map((pts) => endShortOfWay(pts, (p) => climbUp.outside(alongClimb(p.x, p.z), acrossClimb(p.x, p.z)), pit.heaps));
  const roadPts = [...lead, ...roadA.slice(1)]; // the main road: the lead-in and the way down the first side
  const rampPts = roadB; // and the way down the other, from the lip
  const roadLength = roadPts[roadPts.length - 1].at;
  const boxed = (pts: RoadPoint[]): { pts: RoadPoint[]; box: Rect } => ({
    pts,
    box: {
      minX: Math.min(...pts.map((p) => p.x)) - roadHalf - 8,
      maxX: Math.max(...pts.map((p) => p.x)) + roadHalf + 8,
      minZ: Math.min(...pts.map((p) => p.z)) - roadHalf - 8,
      maxZ: Math.max(...pts.map((p) => p.z)) + roadHalf + 8,
    },
  });
  const roads = [roadPts, rampPts].map(boxed);
  // Where each comes off the wall: the ground from 6 to 11 m on in towards the pit's middle, kept down to the floor, as a bump of the wall's foot can
  // stand across its end.
  const mouths = [roadPts, rampPts].flatMap((pts) => pts.slice(-1)).map((p) => boxed([{ ...p, ...frameAt(p.a, p.s - 6) }, { ...p, ...frameAt(p.a, p.s - 11) }]));
  const asDealt = [[...lead, ...(dealtRoads[0] ?? []).slice(1)], dealtRoads[1] ?? []].map(boxed);

  /** The nearest part of one road (`{ pts, box }`) to (x, z): its distance, how far down it is there (0..1) and the metres along it. Infinity far off. */
  const nearOne = (rd: { pts: RoadPoint[]; box: Rect }, x: number, z: number): RoadNear => {
    if (!inRect(rd.box, x, z)) return { d: Infinity, t: 0, at: 0 };
    const pts = rd.pts;
    let best = Infinity;
    let t = 0;
    let at = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const len2 = abx * abx + abz * abz || 1;
      const k = clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
      const d2 = (x - (a.x + abx * k)) ** 2 + (z - (a.z + abz * k)) ** 2;
      if (d2 < best) {
        best = d2;
        t = a.t + (b.t - a.t) * k;
        at = a.at + (b.at - a.at) * k;
      }
    }
    return { d: Math.sqrt(best), t, at };
  };
  const nearest = (list: typeof roads, x: number, z: number): RoadNear => {
    let best = { d: Infinity, t: 0, at: 0 };
    for (const rd of list) {
      const n = nearOne(rd, x, z);
      if (n.d < best.d) best = n;
    }
    return best;
  };
  /**
   * The nearest part of any haul road as it was dealt to (x, z), its last metres under the climb's way and all: what keeps the plants, the stones and
   * the rest clear of the roads, so nothing dealt moved when the roads were finished short of the climb (#1591).
   */
  const roadNear = (x: number, z: number): RoadNear => nearest(asDealt, x, z);
  /** The nearest part of any haul road as it is laid: what the ground and its surface are made from. */
  const laidNear = (x: number, z: number): RoadNear => nearest(roads, x, z);

  // The pond, as the wood's: an ellipse cut deeper than the water stands.
  const pond = pit.pond;
  const pondR = (x: number, z: number): number => Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz);
  const pondCut = (x: number, z: number): number => {
    const r = pondR(x, z);
    return r >= 1 ? 0 : pond.depth * (1 - smoothstep(0.3, 1, r));
  };

  // The spoil bank along the lane side of the new farm's field, with the haul road's gap through it (pitEntrance.js, #1002): the pit's landmark from the lane.
  const laneGate = outline ? laneGateOf(gates) : null;
  const bank = laneGate ? spoilBankOf(laneGate) : null;
  const bankAt = (x: number, z: number, rd: RoadNear): number => (bank ? bankRise(bank, x, z, () => rd.d, roadHalf) : 0);

  const riseOf = (heaps: Pit['heaps'], x: number, z: number): number => {
    let h = 0;
    for (const m of heaps) {
      const k = 1 - Math.hypot(x - m.x, z - m.z) / m.r;
      if (k > 0) h += m.h * k ** 1.25 * smoothstep(0, 0.12, k);
    }
    return h;
  };
  const heapRise = (x: number, z: number): number => riseOf(pit.heaps, x, z);
  // The pit as it was dealt before anything was moved off the climb: what the later deals draw their numbers against, so moving one thing leaves the rest.
  const was = pit.was ? { pit: { ...pit, ...pit.was }, heapRise: (x: number, z: number): number => riseOf(pit.was?.heaps ?? [], x, z) } : { pit, heapRise };

  /** How deep a wall is at (x, z) below the pit's level, given `cut`, the bowl's: the climb's way laid over it (pitWay.ts). */
  const wayCut = (x: number, z: number, cut: number): number => {
    const d = alongClimb(x, z);
    return -climbUp.join(-cut, -climbUp.cutAt(d), d, acrossClimb(x, z));
  };

  /** How deep the bowl cuts at (x, z) below the pit's level: 0 outside the lip, the pit's depth on the floor. */
  const bowlCut = (x: number, z: number): number => {
    const dx = x - pit.x;
    const dz = z - pit.z;
    if (dx * dx + dz * dz > (reachMax + WAY.over) ** 2) return 0;
    const { a, s } = polar(x, z);
    const rim = rimAt(a);
    return Math.max(0, wayCut(x, z, s >= rim ? 0 : pit.depth * bankShape((rim - s) / runAt(a))));
  };

  /** Metres from (x, z) to the strip the climb's way keeps level, from the START flags up: 0 or less in it. */
  const clearOfWay = (x: number, z: number): number => Math.max(Math.abs(acrossClimb(x, z)) - gateHalf - WAY.verge, -alongClimb(x, z));
  /**
   * How much of a heap stands over the ground at (x, z) where the climb's way has raised it by `raised`. A heap stands on the floor, so a side of the
   * way that reaches one goes up round it rather than lifting it, and one dealt in the way itself is under the ramp, none of it left between the flags.
   */
  const heapOver = (x: number, z: number, raised: number): number => {
    const over = Math.max(0, heapRise(x, z) - raised);
    return over > 0 ? Math.min(over, Math.max(0, clearOfWay(x, z))) : 0;
  };
  /** Whether a heap is under the climb's way at (x, z), where it was dealt in the bay beside a buttress, and so isn't there to see. */
  const heapBuried = (x: number, z: number): boolean => {
    const { a, s } = polar(x, z);
    const cut = pit.depth * bankShape((rimAt(a) - s) / runAt(a));
    const raised = cut - wayCut(x, z, cut);
    return (raised > 0.05 || clearOfWay(x, z) <= 0) && heapOver(x, z, Math.max(0, raised)) < 0.02;
  };

  /**
   * How far down the wall (x, z) is, 0 at the lip to 1 at the foot and more out on the floor, for what the ground is made of there: by the bowl's run,
   * or by its depth where the climb's way has raised or cut it, so the ramp is bank and not floor, and nor is it turf where it is cut through the lip.
   */
  const bankDown = (x: number, z: number): number => {
    const { a, s } = polar(x, z);
    const u = (rimAt(a) - s) / runAt(a);
    const cut = pit.depth * bankShape(u);
    const now = wayCut(x, z, cut);
    return Math.abs(now - cut) < 0.05 ? u : bankDepth(clamp(now / pit.depth, 0, 1));
  };

  /** 0..1 how much of the ground at (x, z) is the pit's own rather than the farmland round it: 1 in the field, fading out 40 m beyond its hedges. */
  function weight(x: number, z: number): number {
    if (outline && outlineBox && outlineEdges) return outsideBounds(outlineBox, x, z) >= 40 ? 0 : 1 - smoothstep(0, 40, outsidePolygon(outline, x, z, outlineEdges));
    return 1 - smoothstep(0, 40, outside(rect, x, z));
  }

  /**
   * The ground at (x, z) given `h`, the ground as the land lies there, and `level`, the lie at the pit's middle. The patch round the pit is eased
   * to `level` (over `ZONE_FADE` m beyond the lip), the bowl is cut into it, the haul road is laid as a ledge down the wall, and the pond, the heaps and
   * a little roughness on the floor go on top.
   */
  function groundAt(x: number, z: number, h: number, level: number): number {
    const dx = x - pit.x;
    const dz = z - pit.z;
    const near = dx * dx + dz * dz <= (reachMax + ZONE_FADE) ** 2;
    const rd = laidNear(x, z);
    const rise = bankAt(x, z, rd);
    if (!near && rd.d > roadHalf + ROAD_SHOULDER) return h + rise;
    let base = h;
    let cut = 0;
    if (near) {
      const { a, s } = polar(x, z);
      const rim = rimAt(a);
      base = h + (level - h) * (1 - smoothstep(0, ZONE_FADE, Math.max(0, s - rim)));
      if (s < rim) cut = pit.depth * bankShape((rim - s) / runAt(a));
    }
    let out = base - cut;
    // Each road lays its ledge in turn, so where two come close the ground goes from one to the other without a step.
    for (const r of roads) {
      const n = nearOne(r, x, z);
      if (n.t > 0 && n.d < roadHalf + ROAD_SHOULDER) out += (base - pit.depth * n.t - out) * (1 - softRamp((n.d - roadHalf) / ROAD_SHOULDER));
    }
    for (const m of near ? mouths : []) {
      const n = nearOne(m, x, z);
      if (n.d < roadHalf + ROAD_SHOULDER) out += Math.min(0, base - pit.depth - out) * (1 - softRamp((n.d - roadHalf) / ROAD_SHOULDER));
    }
    // The floor is rutted and rough, and so is the floor of the climb's way, less and less up its foot.
    const rough = 0.1 * Math.sin(x * 0.7 + z * 0.37) * Math.sin(z * 0.53 - x * 0.21 + 1);
    if (cut >= pit.depth - 0.001) out += rough;
    // The climb's way up the wall goes over the bowl and the roads alike: a ramp as wide as its flags, its sides falling to the ground either side.
    let filled = 0;
    if (near) {
      const d = alongClimb(x, z);
      const before = out;
      out = climbUp.join(out, base - climbUp.cutAt(d) + rough * (1 - smoothstep(6, 12, d)), d, acrossClimb(x, z));
      filled = Math.max(0, out - before);
    }
    // The screening plant's pad is level: the floor's roughness and the foot of a wall are levelled out under it, and eased back in beyond its edge.
    const flat = plantPadWeight(pit.plant, x, z);
    if (flat > 0) out += (level - pit.depth - out) * flat;
    return out - pondCut(x, z) + heapOver(x, z, filled) + rise;
  }

  /** 0..1 how much standing water there is at (x, z): the pond, where it is cut deeper than the water stands. */
  function waterAt(x: number, z: number): number {
    if (pondR(x, z) >= 1) return 0;
    return clamp((pondCut(x, z) - (pond.depth - pond.water)) / (pond.water * 0.5), 0, 1);
  }

  /** 0..1 how muddy: round the pond's shore, and a little along the floor where the road comes down. */
  function mudAt(x: number, z: number): number {
    if (!inRect(rect, x, z, -3)) return 0;
    let m = 0.8 * (1 - smoothstep(1, 1.35, pondR(x, z)));
    const rd = laidNear(x, z);
    if (rd.t > 0.9) m = Math.max(m, 0.18 * (1 - smoothstep(roadHalf, roadHalf + 2, rd.d)));
    return m;
  }

  /** 0..1 how loose the ground is underfoot: the banks and their scree most, the floor and the haul road a little less, none outside. */
  function gravelAt(x: number, z: number): number {
    if (!inRect(rect, x, z, -1)) return 0;
    const dx = x - pit.x;
    const dz = z - pit.z;
    let g = 0;
    if (dx * dx + dz * dz <= (reachMax + 2 + WAY.over) ** 2) {
      const { a, s } = polar(x, z);
      const rim = rimAt(a);
      if (s < rim + 2 + WAY.over) {
        const u = bankDown(x, z); // over 0 past the lip only where the climb is cut through it
        g = (u >= 1 ? 0.7 : 0.7 + 0.3 * smoothstep(0.05, 0.45, u)) * (1 - smoothstep(0, 2, u > 0 ? 0 : s - rim));
      }
    }
    const rd = laidNear(x, z);
    if (rd.d < roadHalf + 1) g = Math.max(g, 0.75 * (1 - smoothstep(roadHalf - 0.4, roadHalf + 1, rd.d)));
    return g;
  }

  /** 0..1 the haul road's surface (worn bare gravel) at (x, z), with a soft edge. */
  const roadAt = (x: number, z: number): number => {
    const rd = laidNear(x, z);
    return rd.d === Infinity ? 0 : 1 - smoothstep(roadHalf - 0.6, roadHalf + 0.4, rd.d);
  };

  /**
   * Whether the ground at (x, z) was shaped again for the climb (#1591): on its way or the sides of it, along the lower half of a haul road, or where a
   * heap or the plant's pad was moved from or to.
   */
  const relaid = (x: number, z: number): boolean => {
    if (pit.was && (Math.abs(heapRise(x, z) - was.heapRise(x, z)) > 0.05 || plantPadWeight(pit.plant, x, z) !== plantPadWeight(pit.was.plant, x, z))) return true;
    const d = alongClimb(x, z);
    if (!inPit(x, z) && (d < WAY.flat || d > climbUp.end)) return false; // the climb is cut on through the lip
    const rd = roadNear(x, z);
    return (d > WAY.flat && climbUp.outside(d, acrossClimb(x, z)) < 0) || (rd.t > WAY.steepenFrom && rd.d < roadHalf + ROAD_SHOULDER);
  };

  // The pit climb: start gate on the floor at the climb wall's foot, one on the bank and the finish just past the lip, all facing up the wall,
  // `gateHalf` wide: the line up the wall is yours (npc/hillClimb.ts's gates).
  const gateAt = (s: number): number[] => {
    const p = frameAt(cAngle, s);
    return [p.x, p.z];
  };
  const finishS = rimAt(cAngle) + FINISH_ON;
  const climb = {
    points: [gateAt(startS), gateAt(rimAt(cAngle) - runAt(cAngle) * 0.5), gateAt(finishS)],
    gateHalf,
  };
  const strip = stripOf(pit);
  /** Whether any of `things` stands in the climb's way, or within `room` of it. */
  const inClimbsWay = (things: readonly Footprint[], room = 0): boolean => inStrip(strip, things, room);
  /** Whether the lip's fence must be open at angle `a` (the post at (x, z)): where the haul road comes in, and over the lip where the climb finishes. */
  const fenceOpen = (a: number, x: number, z: number): boolean => roadNear(x, z).d < roadHalf + 6 || Math.abs(angleDiff(a, cAngle)) * (rimAt(cAngle) + 2.4) < climb.gateHalf + 1.5;

  const inQuarry = (x: number, z: number, margin = 0): boolean => (outline && outlineEdges ? pointInPolygon(outline, x, z, margin, outlineEdges) : inRect(rect, x, z, margin));
  /** Whether (x, z) is some way in from the way-in gate: where a girl following you stops short and waits (`waitSpot`) rather than driving in. */
  const [wx, wz] = way.inward;
  const pastGate = (x: number, z: number): boolean => inQuarry(x, z) && (x - way.x) * wx + (z - way.z) * wz > PAST_GATE;
  const waitSpot = { x: way.x + wx * WAIT_IN - wz * WAIT_IN, z: way.z + wz * WAIT_IN + wx * WAIT_IN };
  /** Whether (x, z) is inside the pit: below the lip. */
  const inPit = (x: number, z: number): boolean => {
    const { a, s } = polar(x, z);
    return s < rimAt(a);
  };

  /** Whether a bush or boulder may stand at (x, z): inside the hedges, clear of the pit, the road and the gate. `clear` is the room to leave off the lip. */
  function plantOk(x: number, z: number, clear = 1.5): boolean {
    if (!inQuarry(x, z, 3)) return false;
    const { a, s } = polar(x, z);
    if (s < rimAt(a) + clear) return false;
    if (roadNear(x, z).d < roadHalf + 2.5) return false;
    return gates.every((g) => Math.hypot(x - g.x, z - g.z) >= 9);
  }

  // The places held in the field for later items (layout.js `RESERVED_PLAN`: the 11 kV line's poles, a trough), which the scrub keeps off (#1004).
  const R = layout.reserved;
  const held = [...(R.powerLine?.poles ?? []), ...(R.troughs ?? []).map((t) => t.at), ...(R.crossings ?? []).map((c) => c.at)]
    .filter(([x, z]) => x > rect.minX - 5 && x < rect.maxX + 5 && z > rect.minZ - 5 && z < rect.maxZ + 5);

  return {
    rect, outline, name: q.name, pit, was, inClimbsWay, gate, gates, way, pond, waitSpot, climb, held,
    weight, groundAt, waterAt, mudAt, gravelAt, roadAt, pondCut, bowlCut, bankDown, heapBuried, relaid, heapRise, inQuarry, inPit, pastGate, plantOk, laneGate, bank,
    bankAt: (x: number, z: number): number => bankAt(x, z, roadNear(x, z)),
    polar, frameAt, rimAt, runAt, floorEdge, roadNear, fenceOpen, roadPoints: roadPts, rampPoints: rampPts, roadHalf, roadLength, reachMax,
    outside: (x: number, z: number): number => (outline && outlineEdges ? outsidePolygon(outline, x, z, outlineEdges) : outside(rect, x, z)),
  };
}

/**
 * How much the pit's field grows, by area and to a cap (#1004): each is `[how many a hectare, the most]`. The bushes and the field's stones and trees go
 * by the field's area (the new farm's is 1.9 times the old one's, so its scrub would have doubled with nothing to stop it), the wall's stones and the
 * big boulders by the bowl's at the lip. `lip` is the share of the bushes dealt along the lip (2 to 11 m out), the rest over the field, and the kinds
 * are dealt by those shares: birch thickest at the lip, bramble and hawthorn more over the rough.
 */
export const PIT_PLANTS: {
  bushes: number[]; trees: number[]; stones: number[]; boulders: number[]; big: number[]; lip: number; lipKinds: Record<string, number>; fieldKinds: Record<string, number>;
} = {
  bushes: [58, 190],
  trees: [2, 4],
  stones: [12, 40],
  boulders: [120, 80],
  big: [16, 10],
  lip: 0.62,
  lipKinds: { birch: 0.34, gorse: 0.28, hawthorn: 0.18, bramble: 0.2 },
  fieldKinds: { birch: 0.12, gorse: 0.3, hawthorn: 0.28, bramble: 0.3 },
};

const HECTARE = 10000;
const pickKind = (shares: Record<string, number>, v: number): string | undefined => {
  let t = 0;
  for (const [k, w] of Object.entries(shares)) if (v < (t += w)) return k;
  return Object.keys(shares).at(-1);
};

/**
 * Where the scrub and the boulders go round the pit: hawthorn, gorse, bramble and birch thick along the lip and over the field (thinned into patches by
 * a slow pattern, kept off the ride: pitScrub.js), a few oaks standing in the rough, flints over it, and boulders and stones strewn at the foot of the
 * banks, each as many as the field's or the bowl's area gives, to its cap (`PIT_PLANTS`). From the pit's plants' own stream unless `random` is given
 * (0..1). Returns { bushes: [[x, z, scale, kind]], trees: [[x, z, scale]], stones: [[x, z, size]], boulders: [[x, z, size]], big: [[x, z, size]],
 * stepped: the big ones that were in the way and are not where they were dealt }.
 */
export function quarryPlants(quarry: Quarry, random: () => number = streamFor('pitPlants')): {
  bushes: Array<[number, number, number, string | undefined]>; trees: number[][]; stones: number[][]; boulders: number[][]; big: number[][]; stepped: number[][];
} {
  const { rect } = quarry;
  const pit = quarry.was.pit;
  const field = fieldArea(quarry) / HECTARE;
  const bowl = bowlArea(quarry) / HECTARE;
  const P = PIT_PLANTS;
  const patch = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.07 + z * 0.05 + 0.7) + 0.25 * Math.sin(z * 0.1 - x * 0.045 + 2.1);
  const bushes: Array<[number, number, number, string | undefined]> = [];
  const bushCount = byArea(P.bushes, field);
  for (let tries = 0; bushes.length < bushCount && tries < bushCount * 220; tries++) {
    const a = random() * TAU;
    let x;
    let z;
    const lip = random() < P.lip;
    if (lip) {
      const p = quarry.frameAt(a, quarry.rimAt(a) + 2 + random() * 9);
      x = p.x;
      z = p.z;
    } else {
      x = rect.minX + 3 + random() * (rect.maxX - rect.minX - 6);
      z = rect.minZ + 3 + random() * (rect.maxZ - rect.minZ - 6);
    }
    const keep = random();
    const s = 0.8 + random() * 1.1;
    const kind = pickKind(lip ? P.lipKinds : P.fieldKinds, random());
    if (keep > 0.25 + 0.75 * patch(x, z)) continue;
    if (!scrubOk(quarry, x, z)) continue;
    bushes.push([x, z, s, kind]);
  }
  const trees: number[][] = [];
  const treeCount = byArea(P.trees, field);
  for (let tries = 0; trees.length < treeCount && tries < 4000; tries++) {
    const x = rect.minX + 6 + random() * (rect.maxX - rect.minX - 12);
    const z = rect.minZ + 6 + random() * (rect.maxZ - rect.minZ - 12);
    const s = 0.9 + random() * 0.7;
    if (!scrubOk(quarry, x, z, 7, 2) || !quarry.inQuarry(x, z, 9)) continue;
    if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => quarry.bankAt(x + dx, z + dz) > 0.01)) continue; // nor up on the spoil bank (#1002)
    if (trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 12)) continue;
    trees.push([x, z, s]);
  }
  // Flints and stones turned up in the rough, here and there.
  const stones: number[][] = [];
  const stoneCount = byArea(P.stones, field);
  for (let tries = 0; stones.length < stoneCount && tries < stoneCount * 40; tries++) {
    const x = rect.minX + 3 + random() * (rect.maxX - rect.minX - 6);
    const z = rect.minZ + 3 + random() * (rect.maxZ - rect.minZ - 6);
    const size = 0.12 + random() * random() * 0.35;
    if (!scrubOk(quarry, x, z, 0.5)) continue;
    stones.push([x, z, size]);
  }
  const start = quarry.climb.points[0];
  const boulders: number[][] = [];
  const boulderCount = byArea(P.boulders, bowl);
  for (let tries = 0; boulders.length < boulderCount && tries < 5000; tries++) {
    const a = random() * TAU;
    const run = quarry.runAt(a);
    const p = quarry.frameAt(a, quarry.floorEdge(a) + (random() - 0.35) * run * 0.7); // the foot and lower bank, where it has rolled down
    if (quarry.waterAt(p.x, p.z) > 0 || pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r)) continue;
    if (quarry.roadNear(p.x, p.z).d < quarry.roadHalf + 1.2) continue;
    if (inPlantsWay(pit, p.x, p.z, 0.6)) continue; // nor on the plant's pad
    if (Math.hypot(p.x - start[0], p.z - start[1]) < 4) continue; // not on the start line
    boulders.push([p.x, p.z, 0.2 + random() * random() * 0.7]);
  }
  const big: number[][] = [];
  const bigCount = byArea(P.big, bowl);
  for (let tries = 0; big.length < bigCount && tries < 3000; tries++) {
    const a = random() * TAU;
    const p = quarry.frameAt(a, quarry.floorEdge(a) - 2 - random() * 12);
    if (quarry.waterAt(p.x, p.z) > 0 || quarry.roadNear(p.x, p.z).d < 8) continue;
    if (pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r + 1.5) || inPlantsWay(pit, p.x, p.z, 1.5)) continue;
    if (Math.hypot(p.x - start[0], p.z - start[1]) < 9) continue;
    if (big.some(([bx, bz]) => Math.hypot(bx - p.x, bz - p.z) < 6)) continue;
    big.push([p.x, p.z, 0.8 + random() * 0.6]);
  }
  return { bushes, trees, stones, ...clearStones(quarry, boulders, big) };
}

/**
 * The boulders with each that is in the way stepped clear, the rest where they were dealt: the big ones out of the climb's way, and both off the plant and
 * the heaps where those were moved. A big one keeps off the pond's edge too, where the drums are dumped.
 */
function clearStones(quarry: Quarry, boulders: number[][], big: number[][]): { boulders: number[][]; big: number[][]; stepped: number[][] } {
  const { pit, pond } = quarry;
  const moved = quarry.was.pit !== pit;
  const inWorkings = (x: number, z: number, heap: number, plant: number): boolean => moved && (pit.heaps.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + heap) || inPlantsWay(pit, x, z, plant));
  const floor = (x: number, z: number, road: number): boolean => quarry.inPit(x, z) && quarry.waterAt(x, z) === 0 && quarry.roadNear(x, z).d >= road;
  const out = big.map((b) => [...b]);
  const stepped: number[][] = [];
  for (const b of out) {
    const r = b[2] * 1.05; // its collider's corners, however it is turned, and a little
    const clear = (x: number, z: number, room = 0): boolean => !quarry.inClimbsWay([{ x, z, r }], room) && !inWorkings(x, z, 1.5, 1.5);
    if (clear(b[0], b[1])) continue;
    const to = stepClear({ x: b[0], z: b[1] }, ({ x, z }) => clear(x, z, KEPT.room) && floor(x, z, 8) && Math.hypot(x - pond.x, z - pond.z) > Math.max(pond.rx, pond.rz) + 8
      && out.every((o) => o === b || Math.hypot(o[0] - x, o[1] - z) >= 6));
    if (!to) continue;
    [b[0], b[1]] = [to.x, to.z];
    stepped.push(b);
  }
  return {
    boulders: boulders.map((b) => {
      const ok = (x: number, z: number): boolean => !inWorkings(x, z, 0, 0.6);
      const to = ok(b[0], b[1]) ? null : stepClear({ x: b[0], z: b[1] }, ({ x, z }) => ok(x, z) && floor(x, z, quarry.roadHalf + 1.2));
      return to ? [to.x, to.z, b[2]] : b;
    }),
    big: out,
    stepped,
  };
}
