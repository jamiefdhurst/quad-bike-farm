// Favours. Now and then a girl asks you for something: wash her favourite quad,
// take her over to the straw bales, run her down to the village pub, fetch the jerry can, take her over the cattle grid again, go the bumpy way, or start the tractor so she can sit on
// its mudguard while it idles (the last three are the buzz: the girls like the shake). Doing it pleases her;
// leaving it, the request lapses and she remembers (a grudge that makes her
// short with you and more likely to say no). Nothing shows on screen: you have
// to remember what she said, and she'll remind you if you talk to her. Pure
// logic; the game says what's where, and does the talking and the favour score.
// When she asks is the chooser's (chooser.js): this offers what she could ask for.

export const DEFAULT_REQUEST_PARAMS = {
  firstDelay: 180, // seconds into a game before anyone asks for anything
  cooldown: 240, // seconds after a girl asks (or a favour ends) before she asks again, at the soonest
  weight: 0.8, // how much she cares for asking you a favour (weighed against everything else she could do, chooser.js)
  askRange: 14, // metres she must be from you (you on foot) to ask
  expireAfter: 360, // seconds she waits before the request lapses
  grudgeFor: 600, // seconds she remembers a request you ignored
  doneFavour: 4, // favour score for doing what she asked
  ignoredFavour: -2, // favour score for letting it lapse
  grudgeRefuse: 0.15, // chance she says no to a request about a quad while she holds a grudge
  muddyAbove: 0.3, // her favourite quad must be this muddy (0..1) for her to ask you to wash it
  cleanBelow: 0.1, // and it's washed once it's below this
  balesRange: 7, // metres from the straw bales that counts as having taken her over
  pubRange: 9, // metres from where you pull up in the village pub's car park that counts as having taken her
  canRange: 3, // metres from her the jerry can must be (held or put down) to count as fetched
  stopSpeed: 0.8, // m/s: the quad counts as stopped below this
  joinDelay: 1.5, // seconds after you get on a quad before the girl who asked for the bales sets off to climb on the back
  joinRange: 30, // metres she'll come from to get on the back of the quad you're on
  bumpySlams: 4, // seat slams on the back of a quad you ride, with her on it, that count as having gone the bumpy way
};

export const REQUEST_PARAM_RANGES = {
  firstDelay: [0, 1200, 10],
  cooldown: [0, 1800, 10],
  weight: [0, 3, 0.05],
  askRange: [3, 40, 1],
  expireAfter: [30, 1800, 10],
  grudgeFor: [30, 3600, 10],
  doneFavour: [0, 10, 0.1],
  ignoredFavour: [-10, 0, 0.1],
  grudgeRefuse: [0, 1, 0.05],
  muddyAbove: [0, 1, 0.05],
  cleanBelow: [0, 1, 0.05],
  balesRange: [2, 20, 0.5],
  pubRange: [2, 20, 0.5],
  canRange: [1, 10, 0.5],
  stopSpeed: [0.1, 3, 0.1],
  joinDelay: [0, 10, 0.5],
  joinRange: [5, 80, 1],
  bumpySlams: [1, 20, 1],
};

export const REQUEST_KINDS = ['wash', 'bales', 'can', 'grid', 'bumpy', 'mudguard', 'pub'];

interface Flat { x: number, z: number }

/** A favour she has asked of you, open until it's done or lapses. */
export interface Request { girl: string, kind: string, quad?: string, since: number, bumps?: number }

/** A quad, as the requests read it (see Requests.update). */
export interface RequestQuad extends Flat {
  id: string, muddy: number, speed: number, ridden?: unknown, hasPillion?: unknown, pillion?: string | null, onGrid?: unknown, slams?: number,
}

/** A girl, as the requests read her. */
export interface RequestGirl extends Flat { id: string, free?: unknown, favourite?: string | null }

/** What the game says each step. */
export interface RequestContext {
  you: Flat & { onFoot?: unknown };
  girls: RequestGirl[];
  quads: RequestQuad[];
  grid?: unknown;
  tractor?: { exists?: unknown, running?: unknown, mudguard?: string | null } | null;
  can: Flat & { held?: unknown };
  bales: Flat[];
  pub?: Flat | null;
}

export interface RequestEvent { type: 'ask' | 'done' | 'lapsed', request: Request }

const dist = (a: Flat, b: Flat) => Math.hypot(a.x - b.x, a.z - b.z);

export class Requests {
  declare p: typeof DEFAULT_REQUEST_PARAMS;
  declare random: () => number;
  declare clock: number;
  declare lastAsk: Record<string, number>;
  declare open: Request[];
  declare grudges: Record<string, { kind: string, until: number, told: boolean } | undefined>;
  declare rideTime: number;
  declare rideQuad: string | null;
  declare sentFor?: string | null;

  constructor(params: typeof DEFAULT_REQUEST_PARAMS = { ...DEFAULT_REQUEST_PARAMS }, random: () => number = Math.random) {
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.lastAsk = {}; // girl id -> time
    this.open = []; // { girl, kind, quad?, since }
    this.grudges = {}; // girl id -> { kind, until, told }
    this.rideTime = 0; // how long you've been on the current quad
    this.rideQuad = null;
  }

  /**
   * The girl who asked to go to the bales (or the pub), if she should now come and get on the
   * back of the quad you've just got on: she's still waiting, free, in range, and
   * the quad has a free pillion seat. She waits `joinDelay` after you mount so
   * you've time to see she's coming, and is only sent once per quad.
   * `ctx.ridden`: { id, hasPillion, pillion } for the quad you're on, or null.
   * Returns the girl's id, or null.
   */
  joiner(dt: number, ctx: { ridden: { id: string, hasPillion?: unknown, pillion?: unknown } | null, girls: RequestGirl[], you: Flat }): string | null {
    const q = ctx.ridden;
    if (!q) {
      this.rideQuad = null;
      this.rideTime = 0;
      return null;
    }
    if (this.rideQuad !== q.id) {
      this.rideQuad = q.id;
      this.rideTime = 0;
      this.sentFor = null;
    }
    this.rideTime += dt;
    if (this.rideTime < this.p.joinDelay || this.sentFor === q.id || !q.hasPillion || q.pillion) return null;
    const r = this.open.find((o) => (o.kind === 'bales' || o.kind === 'pub') && ctx.girls.some((g) => g.id === o.girl && g.free && dist(g, ctx.you) <= this.p.joinRange));
    if (!r) return null;
    this.sentFor = q.id;
    return r.girl;
  }

  /** The request she's waiting on, if any. */
  openFor(girl: string): Request | null {
    return this.open.find((r) => r.girl === girl) ?? null;
  }

  /** Whether she's holding a grudge: { kind, told } or null. */
  grudge(girl: string): { kind: string, until: number, told: boolean } | null {
    const g = this.grudges[girl];
    return g && g.until > this.clock ? g : null;
  }

  /** The chance she says no to a request about a quad, on account of a grudge. */
  refuseChance(girl: string): number {
    return this.grudge(girl) ? this.p.grudgeRefuse : 0;
  }

  /**
   * One step. `ctx`:
   *   you: { x, z, onFoot }
   *   girls: [{ id, x, z, free, favourite }]       free: stood about, nothing on; favourite: her favourite quad's id
   *   quads: [{ id, x, z, muddy, speed, ridden, hasPillion, pillion, onGrid, slams }]   pillion: id of the girl on the back (or front rack), if any;
   *       onGrid: it is on the cattle grid; slams: how many times the pillion seat slammed this step
   *   grid: whether there is a cattle grid; tractor: { exists, running, mudguard } (mudguard: id of the girl sat on its wheel arch)
   *   can: { x, z, held }
   *   bales: [{ x, z }]
   *   pub: { x, z } | null     where you pull up at the village pub (null on a farm without a village)
   * Returns events: { type: 'ask' | 'done' | 'lapsed', request }.
   */
  update(dt: number, ctx: RequestContext): RequestEvent[] {
    const events: RequestEvent[] = [];
    this.clock += dt;
    for (const r of [...this.open]) {
      const end = (type: 'done' | 'lapsed') => {
        this.open.splice(this.open.indexOf(r), 1);
        this.lastAsk[r.girl] = this.clock;
        events.push({ type, request: r });
      };
      if (this.fulfilled(r, ctx)) {
        delete this.grudges[r.girl];
        end('done');
      } else if (this.clock - r.since > this.p.expireAfter) {
        this.grudges[r.girl] = { kind: r.kind, until: this.clock + this.p.grudgeFor, told: false };
        end('lapsed');
      }
    }
    return events;
  }

  /**
   * What each girl could ask you for now (the same `ctx` as update): [{ key: 'favour', girl, kind, quad, weight }] for the chooser, one
   * for each thing she could ask. Not before the first delay, with you riding, to a girl who's busy, far from you, has one open or asked
   * lately.
   */
  offers(ctx: RequestContext): { key: 'favour', girl: string, kind: string, quad: string | undefined, weight: number }[] {
    if (this.clock < this.p.firstDelay || !ctx.you.onFoot) return [];
    const out: { key: 'favour', girl: string, kind: string, quad: string | undefined, weight: number }[] = [];
    for (const g of ctx.girls) {
      if (!g.free || this.openFor(g.id) || this.clock - (this.lastAsk[g.id] ?? -Infinity) < this.p.cooldown) continue;
      if (dist(g, ctx.you) > this.p.askRange) continue;
      for (const kind of REQUEST_KINDS) {
        const target = this.target(kind, g, ctx);
        if (target) out.push({ key: 'favour', girl: g.id, kind, quad: target.quad, weight: this.p.weight });
      }
    }
    return out;
  }

  /** She chose to ask: opens the request and returns the event the game acts on, { type: 'ask', request }. */
  take(offer: { girl: string, kind: string, quad?: string }): RequestEvent {
    const request: Request = { girl: offer.girl, kind: offer.kind, quad: offer.quad, since: this.clock };
    this.open.push(request);
    this.lastAsk[offer.girl] = this.clock;
    return { type: 'ask', request };
  }

  /** Opens a request of this kind now, whatever the dice (the debug buttons). Returns the 'ask' event, or null if she has one open already. */
  force(girl: string, kind: string): RequestEvent | null {
    if (this.openFor(girl)) return null;
    const request: Request = { girl, kind, since: this.clock };
    this.open.push(request);
    this.lastAsk[girl] = this.clock;
    return { type: 'ask', request };
  }

  /** Whether she could ask for this now, and what about. */
  target(kind: string, girl: RequestGirl, ctx: RequestContext): { quad?: string } | null {
    const p = this.p;
    if (kind === 'wash') {
      const q = ctx.quads.find((x) => x.id === girl.favourite);
      return q && q.muddy > p.muddyAbove ? { quad: q.id } : null;
    }
    const backFree = ctx.quads.some((q) => q.hasPillion && !q.pillion);
    if (kind === 'bales') return ctx.bales.length && backFree ? {} : null;
    if (kind === 'pub') return ctx.pub && backFree ? {} : null;
    if (kind === 'grid') return ctx.grid && backFree ? {} : null;
    if (kind === 'bumpy') return backFree ? {} : null;
    if (kind === 'mudguard') return ctx.tractor?.exists && !ctx.tractor.running && !ctx.tractor.mudguard ? {} : null;
    // The can: not already by her, and nobody holding it near her.
    return dist(ctx.can, girl) > p.canRange * 2 ? {} : null;
  }

  fulfilled(r: Request, ctx: RequestContext): boolean {
    const p = this.p;
    const girl = ctx.girls.find((g) => g.id === r.girl);
    if (!girl) return false;
    if (r.kind === 'wash') return (ctx.quads.find((q) => q.id === r.quad)?.muddy ?? 1) < p.cleanBelow;
    if (r.kind === 'can') return dist(ctx.can, girl) <= p.canRange && (ctx.can.held ? dist(ctx.you, girl) <= p.canRange : true);
    if (r.kind === 'mudguard') return !!ctx.tractor?.running && ctx.tractor.mudguard === r.girl;
    if (r.kind === 'grid') return ctx.quads.some((x) => x.pillion === r.girl && x.ridden && x.onGrid);
    if (r.kind === 'bumpy') {
      const on = ctx.quads.find((x) => x.pillion === r.girl && x.ridden);
      if (on) r.bumps = (r.bumps ?? 0) + (on.slams ?? 0);
      return (r.bumps ?? 0) >= p.bumpySlams;
    }
    // The pub: on the back of a quad you're on, stopped in its car park.
    if (r.kind === 'pub') {
      const on = ctx.quads.find((x) => x.pillion === r.girl && x.ridden);
      return !!on && !!ctx.pub && Math.abs(on.speed) < p.stopSpeed && dist(ctx.pub, on) <= p.pubRange;
    }
    // Bales: on the back of a quad you're on, stopped near them.
    const q = ctx.quads.find((x) => x.pillion === r.girl && x.ridden);
    return !!q && Math.abs(q.speed) < p.stopSpeed && ctx.bales.some((b) => dist(b, q) <= p.balesRange);
  }
}
