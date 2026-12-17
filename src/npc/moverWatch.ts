// A girl coming over to watch the vehicle mover (#1349). While the mover is unloading something you bought (world/deliveryHost.ts) or loading
// something you sold (world/collectionHost.ts), a girl who is free and in the yard may walk over and stand clear of the trailer, on the side
// away from the mover's pump, to watch it come down or go up. She doesn't help. Once she's there she says one line: about a new one,
// pleased with it or doubtful of it, or about an old one going, fond of it or glad to see the back of it. Pure: the game says where
// everything is and does the walking, the holding and the talking this asks for (npc/moverWatchHost.ts).

export const DEFAULT_MOVER_WATCH_PARAMS = {
  range: 45, // m from the turning circle's middle a girl counts as in the yard
  aside: 4, // m out from the trailer's middle line she stands, clear of the ramp and the mover's way round it
  along: -1.2, // m along the trailer from its axles (toward the pickup positive) she stands: level with the bed's back half
  apart: 1.4, // m between the two of them when both come, the second nearer the pickup
  lookBehind: 4, // m behind the trailer's axles she looks: the tail and the yard it comes down onto or goes up from
  weight: 2, // how keen she is to come (times her own moverWatchWeight)
  fondAfter: 60, // s she has ridden a vehicle going away to be fond of it (or it was hers)
  thereWithin: 1.2, // m from her spot that counts as there, for her line
  clearOfPath: 2.5, // m she keeps from the way a sold vehicle is brought round to the tail
};

export const MOVER_WATCH_PARAM_RANGES = {
  range: [5, 120, 1],
  aside: [2.5, 10, 0.1],
  along: [-4, 3, 0.1],
  apart: [0.6, 4, 0.1],
  lookBehind: [0, 10, 0.5],
  weight: [0, 5, 0.05],
  fondAfter: [0, 1200, 10],
  thereWithin: [0.3, 4, 0.1],
  clearOfPath: [0.5, 6, 0.1],
};

/**
 * Which line she says (moverWatchLines.js): a vehicle `arriving` and she's `doubtful` of it (moverDoubt) or pleased (moverNew); one going
 * and she's `fond` of it (moverFond) or glad (moverGlad).
 */
export function lineFor({ arriving, doubtful = false, fond = false }: { arriving: boolean, doubtful?: boolean, fond?: boolean }): string {
  if (arriving) return doubtful ? 'moverDoubt' : 'moverNew';
  return fond ? 'moverFond' : 'moverGlad';
}

interface Flat { x: number, z: number }

/** The mover's work as the girls see it: which job, and whether something is arriving or going. */
export interface MoverWork { job: unknown, arriving?: boolean }

/** How near `pt` comes to the line through `path`'s points ({ x, z }), in metres: Infinity with no path. */
export function distanceToPath(pt: Flat, path: Flat[] | null | undefined): number {
  let best = Infinity;
  for (let i = 1; path && i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.z - a.z) * dz) / len2)) : 0;
    best = Math.min(best, Math.hypot(pt.x - a.x - dx * t, pt.z - a.z - dz * t));
  }
  return best;
}

/**
 * Where she stands: `trailer` is { x, z, yaw } of its axles' middle and the way it points (toward the pickup), `away` a point on the side she
 * keeps off (the mover's pump), `index` 0 for the first to come and 1 for the second, and `path` the way a sold vehicle is being brought round to
 * the tail (collectionHost's), if any. She takes the side away from the pump at `aside`, or further out, or the other side, whichever first keeps
 * `clearOfPath` from it (or, if none does, the one furthest from it). Returns { x, z, facing }, facing the tail.
 */
export function watchSpot(
  trailer: Flat & { yaw: number },
  away: Flat | null | undefined,
  index = 0,
  p: typeof DEFAULT_MOVER_WATCH_PARAMS = DEFAULT_MOVER_WATCH_PARAMS,
  path: Flat[] | null = null,
): { x: number, z: number, facing: number } {
  const fx = Math.sin(trailer.yaw);
  const fz = Math.cos(trailer.yaw);
  const lx = Math.cos(trailer.yaw); // its left
  const lz = -Math.sin(trailer.yaw);
  const side = away && (away.x - trailer.x) * lx + (away.z - trailer.z) * lz > 0 ? -1 : 1;
  const along = p.along + index * p.apart;
  const tx = trailer.x - fx * p.lookBehind;
  const tz = trailer.z - fz * p.lookBehind;
  const at = (s: number, out: number) => {
    const x = trailer.x + fx * along + lx * s * out;
    const z = trailer.z + fz * along + lz * s * out;
    return { x, z, facing: Math.atan2(tx - x, tz - z) };
  };
  const tries = [at(side, p.aside), at(side, p.aside + 2), at(side, p.aside + 4), at(-side, p.aside), at(-side, p.aside + 2)];
  if (!path) return tries[0];
  const clear = tries.find((s) => distanceToPath(s, path) >= p.clearOfPath);
  return clear ?? tries.reduce((a, b) => (distanceToPath(b, path) > distanceToPath(a, path) ? b : a));
}

export class MoverWatch {
  declare p: typeof DEFAULT_MOVER_WATCH_PARAMS;
  declare random: () => number;
  declare job: unknown;
  declare arriving: boolean;
  declare came: Set<string>;
  declare watching: Map<string, { key: string, said: boolean, index: number }>;

  constructor(p: typeof DEFAULT_MOVER_WATCH_PARAMS = { ...DEFAULT_MOVER_WATCH_PARAMS }, random: () => number = Math.random) {
    this.p = p;
    this.random = random;
    this.job = null; // the mover's job being watched (its record), so a girl comes once to each
    this.arriving = false;
    this.came = new Set(); // girls who have come to this job, still there or gone
    this.watching = new Map(); // girl -> { key (her line), said, index }
  }

  get active(): boolean {
    return this.watching.size > 0;
  }

  /**
   * Her offer. `ctx`: { work: null or { job (anything naming the mover's job), arriving }, girls: [{ id, free, near (m from the turning
   * circle), weight (her moverWatchWeight) }] }. [{ key: 'moverWatch', girl, weight }] for each girl free and in the yard who hasn't come to it.
   */
  offers(ctx: { work?: MoverWork | null, girls: { id: string, free: boolean, near?: number, weight?: number }[] }): { key: string, girl: string, weight: number }[] {
    const p = this.p;
    const w = ctx.work;
    if (!w) return [];
    const fresh = w.job !== this.job;
    const out: { key: string, girl: string, weight: number }[] = [];
    for (const g of ctx.girls) {
      const weight = g.weight ?? NaN; // a missing one fails `> 0`, as before
      if (!g.free || !(weight > 0) || !((g.near ?? NaN) <= p.range) || (!fresh && this.came.has(g.id))) continue;
      out.push({ key: 'moverWatch', girl: g.id, weight: p.weight * weight });
    }
    return out;
  }

  /**
   * She's coming (her own offer, or forced from the debug panel). `o`: { girl, doubt (her moverDoubt: the chance she's doubtful of a new one),
   * fond (she has ridden the one going a fair while, or it was hers) }, `work` as offers'. Returns { type: 'go', girl, index, arriving, key }.
   */
  take(o: { girl: string, doubt?: number, fond?: boolean }, work: MoverWork | null | undefined): { type: string, girl: string, index: number, arriving: boolean, key: string } {
    if (work && work.job !== this.job) {
      this.job = work.job;
      this.arriving = !!work.arriving;
      this.came.clear();
    }
    const index = this.watching.size;
    const key = lineFor({ arriving: this.arriving, doubtful: this.arriving && this.random() < (o.doubt ?? 0), fond: !!o.fond });
    this.came.add(o.girl);
    this.watching.set(o.girl, { key, said: false, index });
    return { type: 'go', girl: o.girl, index, arriving: this.arriving, key };
  }

  /**
   * One step. `ctx`: { work as offers', girls: [{ id, there (stood at her spot), staying (still walking there or stood: not taken off by
   * something else) }] }. Returns events: { type: 'say', girl, key } once she's there, and { type: 'done', girl } when the vehicle is down or up
   * and strapped (the work is over or another job), or she was taken off it.
   */
  update(dt: number, ctx: { work?: MoverWork | null, girls: { id: string, there?: boolean, staying?: boolean }[] }): { type: string, girl: string, key?: string }[] {
    const out: { type: string, girl: string, key?: string }[] = [];
    if (!this.watching.size) return out;
    const over = !ctx.work || ctx.work.job !== this.job;
    for (const [id, w] of this.watching) {
      const g = ctx.girls.find((o) => o.id === id);
      if (over || !g?.staying) {
        this.watching.delete(id);
        out.push({ type: 'done', girl: id });
        continue;
      }
      if (!w.said && g.there) {
        w.said = true;
        out.push({ type: 'say', girl: id, key: w.key });
      }
    }
    return out;
  }

  /** For the debug panel and the console. */
  describe(): string {
    if (!this.watching.size) return 'no';
    return [...this.watching].map(([id, w]) => `${id} watching it ${this.arriving ? 'come off' : 'go on'}${w.said ? '' : ', on her way'}`).join('; ');
  }
}
