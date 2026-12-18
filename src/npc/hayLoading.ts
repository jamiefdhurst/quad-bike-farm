// A girl loading the hay: while the bales lie in the field and the trailer is by them, a free girl may pick one up and throw it onto the
// trailer, and then another. Going is an offer (the chooser, chooser.js); only the debug panel's forced one starts here. Pure logic: the game
// says whether there is a bale to carry and where the girls are, and does the walking, carrying and throwing (game.ts handleHayLoad).

export const DEFAULT_HAY_LOADING_PARAMS = {
  range: 90, // metres: she is this close to the bale to think of it
  cooldown: 3, // seconds after she has thrown one before she thinks of the next
  jobTimeout: 45, // seconds she has to get a bale up before the job is forgotten
  weight: 1, // how keen she is (times her own hayLoadWeight)
};

export const HAY_LOADING_PARAM_RANGES = {
  range: [10, 250, 5],
  cooldown: [0, 30, 0.5],
  jobTimeout: [10, 120, 5],
  weight: [0, 3, 0.05],
};

/** A girl as the hay loading reads her (see offers). */
export interface HayGirl { id: string, x: number, z: number, free: boolean, weight: number, gap?: number }

/** What the game tells it: whether there's a bale to carry, where the nearest is, and the girls. */
export interface HayNow { ready: boolean, at?: { x: number, z: number } | null, girls: HayGirl[] }

export class HayLoading {
  declare p: typeof DEFAULT_HAY_LOADING_PARAMS;
  declare clock: number;
  declare jobs: Record<string, { until: number } | undefined>;
  declare rest: Record<string, number | undefined>;

  constructor(params: typeof DEFAULT_HAY_LOADING_PARAMS = { ...DEFAULT_HAY_LOADING_PARAMS }) {
    this.p = params;
    this.clock = 0;
    this.jobs = {}; // girl id -> { until }
    this.rest = {}; // girl id -> clock when she is ready for the next
  }

  update(dt: number): void {
    this.clock += dt;
    for (const [id, job] of Object.entries(this.jobs)) if (job && this.clock > job.until) this.finished(id);
  }

  /** `ctx`: ready (a bale to carry and the trailer by it), at ({ x, z } of the nearest loose bale), girls: [{ id, x, z, free, weight (her hayLoadWeight), gap (her hayCooldown) }]. */
  offers(ctx: HayNow): { key: string, girl: string, weight: number }[] {
    const at = ctx.at;
    if (!ctx.ready || !at) return [];
    return ctx.girls
      .filter((g) => g.free && g.weight > 0 && !this.jobs[g.id] && this.clock >= (this.rest[g.id] ?? 0) && Math.hypot(g.x - at.x, g.z - at.z) <= this.p.range)
      .map((g) => ({ key: 'hayLoad', girl: g.id, weight: g.weight * this.p.weight }));
  }

  /** She chose to (or the panel forced it): books the job. Returns { type: 'go', girl }. */
  take(offer: { girl: string }): { type: string, girl: string } {
    this.jobs[offer.girl] = { until: this.clock + this.p.jobTimeout };
    return { type: 'go', girl: offer.girl };
  }

  /** For the debug panel: the girl goes now if she is free and there is something to carry. */
  force(ctx: HayNow, girlId: string): { type: string, girl: string } | false | null | undefined {
    const g = ctx.girls.find((o) => o.id === girlId && o.free);
    return g && ctx.ready && !this.jobs[girlId] ? this.take({ girl: g.id }) : null;
  }

  /** Whether she is on a job now. */
  busy(girlId: string): boolean {
    return !!this.jobs[girlId];
  }

  /** Her job is over (the bale is up, or she was called away): she rests a moment (`gap`, her own) before the next. */
  finished(girlId: string, gap: number = this.p.cooldown): void {
    delete this.jobs[girlId];
    this.rest[girlId] = this.clock + gap;
  }

  describe(): string {
    const on = Object.keys(this.jobs);
    return on.length ? `${on.join(' and ')} loading bales` : 'no one loading';
  }
}
