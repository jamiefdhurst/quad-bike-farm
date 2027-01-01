// The electric fence across the hill pasture (layout.hill.fence): a line of poles with two strands of tape and a gap you can ride through,
// an energiser on the hedge at its end that ticks. Touch a strand with a quad's nose or tail, or on foot, and it gives a jolt, with a cooldown so
// one brush is one zap. Pure logic, no Three.js: where the wire is, who is touching it, and the tick; the posts and tape are built in
// world/electricFenceBuild.ts, the jolt and the yelps are in world/fenceFeature.ts, the sound in audio/fenceAudio.ts.

export const DEFAULT_FENCE_PARAMS = {
  live: 1, // 1 the fence is switched on, 0 off (the wire is just a wire)
  tickEvery: 1.4, // seconds between the energiser's ticks
  zapCooldown: 2.5, // seconds before the same thing can be zapped again
  vehicleReach: 0.7, // m either side of the wire a quad's nose or tail can be and touch it
  footReach: 0.35, // m either side of the wire you can be on foot and touch it
  zapKick: 5, // how hard the jolt shakes a quad and the camera, in pulse kicks (vibration)
  zapSlow: 0.6, // 0..1 how much of its speed a quad keeps after the jolt (the rider flinches off the throttle)
  hearWithin: 30, // m the tick can be heard from
};

export const FENCE_PARAM_RANGES = {
  live: [0, 1, 1],
  tickEvery: [0.4, 4, 0.1],
  zapCooldown: [0.5, 8, 0.1],
  vehicleReach: [0.2, 1.5, 0.05],
  footReach: [0.1, 1, 0.05],
  zapKick: [0, 12, 0.5],
  zapSlow: [0.2, 1, 0.05],
  hearWithin: [5, 80, 1],
};

/**
 * The fence as a line across the pasture, or null if the layout has none. Written as a line from `from` to `to` ([x, z] each) with the gap `gap.at` m along it
 * from `from` (the pasture's runs north to south), or along x at `z` from `fromX` to `toX` with its gap at x `gap.at`. Either way the energiser is at the end, on the hedge, the gap is `half` m either side of its middle where the wire is down, and
 * `heights` are the strands' heights. Everything below is in metres along the line from its first end.
 */
/** The fence as the layout plans it (`layout.hill.fence`): from one end to the other, or along x at `z`, with its gap. */
export interface FencePlan {
  from?: number[] | null;
  to?: number[] | null;
  fromX?: number;
  toX?: number;
  z?: number;
  gap: { at: number, half: number };
  heights?: number[] | null;
}

type XZ = { x: number, z: number };

/** The fence as a line across the pasture: see `createElectricFence`. */
export interface FenceLine {
  from: number[];
  to: number[];
  length: number;
  dir: XZ;
  gap: { at: number, half: number };
  heights: number[];
  signs(off: number): Array<XZ & { s: number, yaw: number }>;
  pointAt(s: number): XZ;
  along(x: number, z: number): { s: number, off: number };
  near(x: number, z: number, reach: number): boolean;
  onHalf(x: number, z: number, half: number, margin?: number): boolean;
  spans(): number[][];
  wayThrough(route: readonly XZ[], clear?: number): XZ[];
}

/** m: what a route keeps between its line and the gap's posts: half a quad's width (0.6), the reach of the jolt (0.7) and a little for her steering. */
const SIDE_ROOM = 1.5;

export function createElectricFence<P extends FencePlan>(layout: { hill?: { fence?: P | null } | null }): (Omit<P, keyof FenceLine> & FenceLine) | null {
  const f = layout.hill?.fence;
  if (!f) return null;
  // A fence along x has its `fromX`, `toX` and `z`; a plan without them gives a line whose length and points are NaN, as it always did.
  const from = f.from ?? [f.fromX ?? NaN, f.z ?? NaN];
  const to = f.to ?? [f.toX ?? NaN, f.z ?? NaN];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const dir = { x: (to[0] - from[0]) / length, z: (to[1] - from[1]) / length };
  const gap = { at: f.from ? f.gap.at : f.gap.at - (f.fromX ?? NaN), half: f.gap.half };
  const pointAt = (s: number): XZ => ({ x: from[0] + dir.x * s, z: from[1] + dir.z * s });
  const along = (x: number, z: number): { s: number, off: number } => ({ s: (x - from[0]) * dir.x + (z - from[1]) * dir.z, off: (z - from[1]) * dir.x - (x - from[0]) * dir.z });
  return {
    ...f,
    from,
    to,
    length,
    dir,
    gap,
    heights: f.heights ?? [0.55, 0.95],
    /**
     * The warning signs: one on each face of both stout posts at the gap, where people cross (#1207), each `off` m out from the post's middle so
     * it sits on the post's face and faces away from the wire. `{ s, x, z, yaw }`, the yaw turning a plane that faces +z to face out.
     */
    signs: (off: number): Array<XZ & { s: number, yaw: number }> => {
      const n = { x: -dir.z, z: dir.x }; // across the wire
      return [gap.at - gap.half, gap.at + gap.half].flatMap((s) =>
        [1, -1].map((side) => {
          const p = { x: from[0] + dir.x * s, z: from[1] + dir.z * s };
          return { s, x: p.x + n.x * off * side, z: p.z + n.z * off * side, yaw: Math.atan2(n.x * side, n.z * side) };
        }));
    },
    /** The point `s` m along the line. */
    pointAt,
    /** Where (x, z) is against the line: `s` m along it and `off` m to one side. */
    along,
    /** Whether (x, z) is within `reach` m of a strand that is up (not in the gap, and between the ends). */
    near: (x: number, z: number, reach: number): boolean => {
      const { s, off } = along(x, z);
      return Math.abs(off) <= reach && s >= 0 && s <= length && Math.abs(s - gap.at) > gap.half;
    },
    /**
     * Whether (x, z) is on half `half` of the pasture (0 or 1) and `margin` m clear of the wire: the flock keeps to the half it is given, and never
     * crosses the line, the gap included. Half 0 is the left of the line looking from its first end (the west half of a fence that runs north to south
     * from its north end, the south side of one that runs east), half 1 the right.
     */
    onHalf: (x: number, z: number, half: number, margin = 1.5): boolean => {
      const { off } = along(x, z);
      return Math.abs(off) > margin && (off >= 0 ? 0 : 1) === half;
    },
    /** The runs of wire either side of the gap, as [from, to] pairs in metres along the line. */
    spans: (): number[][] => [[0, gap.at - gap.half], [gap.at + gap.half, length]],
    /**
     * `route` with every leg that would cross the wire sent by the gap instead: a point `clear` m out from the gap's middle on each side, so a quad is
     * square to it and between the posts as it goes through. Legs that stay on one side, or go through the gap or past an end `SIDE_ROOM` m clear of the wire, are as given.
     */
    wayThrough: (route: readonly XZ[], clear = 4): XZ[] => route.flatMap((p, i) => {
      const before = route[i - 1];
      if (!before) return [p];
      const a = along(before.x, before.z);
      const b = along(p.x, p.z);
      if (a.off * b.off >= 0) return [p];
      const s = a.s + ((b.s - a.s) * a.off) / (a.off - b.off); // where the leg crosses the fence's line
      const up = [[0, gap.at - gap.half], [gap.at + gap.half, length]];
      // Off the wire where it crosses, the nearest the two come is at an end of one of them.
      if (up.every(([from, to]) => (s < from || s > to) && Math.min(...[from, to].map((e) => toSegment(e, 0, a, b)), ...[a, b].map((q) => Math.hypot(q.s - Math.min(to, Math.max(from, q.s)), q.off))) >= SIDE_ROOM)) return [p];
      const mid = pointAt(gap.at);
      const out = (side: number): XZ => ({ x: mid.x - dir.z * clear * side, z: mid.z + dir.x * clear * side });
      return [out(Math.sign(a.off)), out(Math.sign(b.off)), p];
    }),
  };
}

/** How far (s, off) is from the leg between `a` and `b`, m. */
function toSegment(s: number, off: number, a: { s: number, off: number }, b: { s: number, off: number }): number {
  const [ds, dOff] = [b.s - a.s, b.off - a.off];
  const t = Math.min(1, Math.max(0, ((s - a.s) * ds + (off - a.off) * dOff) / (ds * ds + dOff * dOff || 1)));
  return Math.hypot(s - a.s - ds * t, off - a.off - dOff * t);
}

/**
 * The way a girl drives from one place to another: by the gateways (fields.ts `route`), and round by the electric fence's gap wherever that would cross its
 * wire (#1647): the points after `from`, `to` the last of them. Her outings, her parking and her runs ask here; following somebody asks `driveNext`, and the
 * legs of a loop of her own `crossesWire`.
 */
export function driveRoute(world: { fields: { route(from: XZ, to: XZ): XZ[] }, layout?: FencedLayout }, from: XZ, to: XZ): XZ[] {
  return roundByGap(world.layout, [from, ...world.fields.route(from, to).map((p) => ({ x: p.x, z: p.z }))]).slice(1);
}

/** The farm's layout, as far as its fence goes. */
export type FencedLayout = { hill?: { fence?: FencePlan | null } | null } | null | undefined;

/** `route` with every leg that meets the wire sent round by the gap, or as it is on a farm with no fence. */
export function roundByGap(layout: FencedLayout, route: readonly XZ[]): XZ[] {
  const fence = layout ? createElectricFence(layout) : null;
  return fence ? fence.wayThrough(route) : [...route];
}

/** Whether driving straight from `a` to `b` would meet the wire. */
export const crossesWire = (layout: FencedLayout, a: XZ, b: XZ): boolean => roundByGap(layout, [a, b]).length > 2;

/**
 * Where she heads for next on her way from `pos` to `to`: straight there, or with the wire in between the near side of its gap, then the far side once that is a
 * clear run. In the gap itself she keeps on out of it before turning, as turning at the line would take her along the wire.
 */
export function driveNext(layout: FencedLayout, pos: XZ, to: XZ): XZ {
  const fence = layout ? createElectricFence(layout) : null;
  if (!fence) return to;
  const [, near, far] = fence.wayThrough([pos, to]);
  if (far) return crossesWire(layout, pos, far) ? near : far;
  const at = fence.along(pos.x, pos.z);
  if (Math.abs(at.off) >= SIDE_ROOM || Math.abs(at.s - fence.gap.at) > fence.gap.half) return to;
  const middle = fence.pointAt(fence.gap.at);
  const out = 4 * (fence.along(to.x, to.z).off < 0 ? -1 : 1);
  return { x: middle.x - fence.dir.z * out, z: middle.z + fence.dir.x * out };
}

/** The energiser's tick. */
export interface FenceTick { type: 'tick' }
/** Something caught the wire: `id`, a vehicle or on foot, at (x, z). */
export interface FenceZap { type: 'zap'; id: string; kind: string; x: number; z: number }
/** Something on or near the wire this step: a quad's nose, middle and tail, or your feet. */
export interface FenceToucher { id: string; kind: string; points: XZ[] }

/**
 * The state of the fence: its tick and who has been zapped lately. Each step, say who is on or near it: `touchers` is a list of
 * { id, kind: 'vehicle' | 'foot', points: [{ x, z }] } (a quad's nose, middle and tail; your feet). Returns the events that happened:
 * { type: 'tick' } and { type: 'zap', id, kind, x, z }.
 */
export class ElectricFence<F extends Pick<FenceLine, 'near'> = FenceLine> {
  declare fence: F | null;
  declare p: typeof DEFAULT_FENCE_PARAMS;
  declare clock: number;
  declare tickIn: number;
  declare cooling: Map<string, number>;
  declare lastZap: { id: string, kind: string, x: number, z: number, at: number } | null;

  constructor(fence: F | null, params: typeof DEFAULT_FENCE_PARAMS = { ...DEFAULT_FENCE_PARAMS }) {
    this.fence = fence;
    this.p = params;
    this.clock = 0;
    this.tickIn = 0.6;
    this.cooling = new Map(); // id -> seconds until it can be zapped again
    this.lastZap = null;
  }

  get live(): boolean {
    return !!this.fence && this.p.live >= 0.5;
  }

  /** The first of `points` that is touching the wire, for a toucher of this kind, or null. */
  touching<P extends XZ>(kind: string, points: P[]): P | null {
    const fence = this.fence;
    if (!this.live || !fence) return null;
    const reach = kind === 'foot' ? this.p.footReach : this.p.vehicleReach;
    return points.find((pt) => fence.near(pt.x, pt.z, reach)) ?? null;
  }

  update(dt: number, touchers: FenceToucher[] = []): Array<FenceTick | FenceZap> {
    const events: Array<FenceTick | FenceZap> = [];
    if (!this.fence) return events;
    this.clock += dt;
    for (const [id, left] of this.cooling) {
      if (left - dt <= 0) this.cooling.delete(id);
      else this.cooling.set(id, left - dt);
    }
    if (this.live) {
      this.tickIn -= dt;
      if (this.tickIn <= 0) {
        this.tickIn += this.p.tickEvery;
        events.push({ type: 'tick' });
      }
    }
    for (const t of touchers) {
      const hit = this.touching(t.kind, t.points);
      if (!hit || this.cooling.has(t.id)) continue;
      this.cooling.set(t.id, this.p.zapCooldown);
      this.lastZap = { id: t.id, kind: t.kind, x: hit.x, z: hit.z, at: this.clock };
      events.push({ type: 'zap', id: t.id, kind: t.kind, x: hit.x, z: hit.z });
    }
    return events;
  }

  /** A zap now, as if `id` had touched the wire at (x, z) (the debug panel's button): ignores the cooldown. */
  zapNow(id: string, kind: string, x: number, z: number): FenceZap {
    this.cooling.set(id, this.p.zapCooldown);
    this.lastZap = { id, kind, x, z, at: this.clock };
    return { type: 'zap', id, kind, x, z };
  }
}
