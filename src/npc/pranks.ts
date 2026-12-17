// Pranks. While you're away from the quads, Jess sneaks over and turns a fuel tap
// off or puts the choke on a warm engine, and Amy hides the jerry can or the
// toolbox. Nothing tells you: you find out when the quad won't run properly or
// the thing isn't where you left it, and the culprit can't keep a straight face.
// A favoured girl never pranks you; a neglected one is keener to. Pure logic;
// the game says what's where, sends the girl, and does the deed. When she does
// one is the chooser's (chooser.js): this offers what she could do.

export const DEFAULT_PRANK_PARAMS = {
  firstDelay: 240, // seconds into a game before the first prank can happen
  cooldown: 600, // seconds between pranks, at the soonest
  weight: 0.6, // how keen she is on a prank, once the cooldown is up and you're away from something (chooser.js weighs it)
  awayDistance: 30, // metres you must be from a quad (or a hidden item's place) for it to be fair game
  hideDistance: 40, // how far from its place a hidden item can go, at the most
  hideRestoreAfter: 600, // seconds before she puts a hidden thing back herself
  foundRange: 6, // metres from where the item should be before you notice it's gone
  foundAfter: 3, // seconds on a pranked quad before the culprit gives herself away
  neglectedBoost: 2, // a neglected girl is this much keener
  sneakGiveUp: 150, // seconds she gets to reach the thing, carry it off and set it down before the prank lapses
  warmAbove: 0.5, // engine temperature (0..1) above which the choke counts as a prank on a warm engine
};

export const PRANK_PARAM_RANGES = {
  firstDelay: [0, 1200, 10],
  cooldown: [0, 1800, 10],
  weight: [0, 3, 0.05],
  awayDistance: [5, 100, 1],
  hideDistance: [10, 100, 1],
  hideRestoreAfter: [30, 1800, 10],
  foundRange: [2, 20, 0.5],
  foundAfter: [0, 15, 0.5],
  neglectedBoost: [1, 5, 0.1],
  sneakGiveUp: [10, 300, 5],
  warmAbove: [0, 1, 0.05],
};

/** Who does what: Jess meddles with the engines, Amy hides things. */
export const PRANKSTERS: Record<string, string[] | undefined> = {
  jess: ['tap', 'choke'],
  amy: ['hideCan', 'hideToolbox'],
};

interface Flat { x: number, z: number }

/** A quad, as the pranks read it (see Pranks.update). */
export interface PrankQuadSeen extends Flat {
  id: string, taken?: unknown, running?: unknown, tap?: string, choke: number, temperature: number, hasTap?: boolean, hasChoke?: boolean,
}

/** The can or the toolbox, as the pranks read it: home is where she'd put it back. */
export interface PrankItemSeen extends Flat { held?: unknown, home: Flat }

/** What the game says each step. */
export interface PrankContext {
  you: Flat & { riding?: string | null };
  girls: { id: string, free?: unknown, mood?: string }[];
  quads: PrankQuadSeen[];
  items: Record<string, PrankItemSeen | null | undefined>;
  spots: Flat[];
}

/** A prank in force, or on her way to it. */
export interface PrankPlayed {
  kind: string, girl: string, quad?: string, item?: string, spot?: Flat, since: number, applied: boolean, found: boolean, confessed: boolean,
  riddenFor: number,
}

/** Where a prank could be played: a quad, or a thing and where to hide it. */
type PrankTarget = { quad: string } | { item: string, spot: Flat };

export type PrankOffer = { key: 'prank', girl: string, kind: string, weight: number } & PrankTarget;

export type PrankEvent = { type: 'start' | 'found' | 'restore' | 'resolved', prank: PrankPlayed };

const dist = (a: Flat, b: Flat) => Math.hypot(a.x - b.x, a.z - b.z);

export class Pranks {
  declare p: typeof DEFAULT_PRANK_PARAMS;
  declare random: () => number;
  declare clock: number;
  declare lastPrank: number;
  declare active: PrankPlayed[];

  constructor(params: typeof DEFAULT_PRANK_PARAMS = { ...DEFAULT_PRANK_PARAMS }, random: () => number = Math.random) {
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.lastPrank = -Infinity;
    this.active = []; // { kind, girl, quad?, item?, spot?, since, found, confessed }
  }

  /** Is this prank still in force (and so not to be repeated)? */
  has(kind: string, target: string): boolean {
    return this.active.some((a) => a.kind === kind && (a.quad ?? a.item) === target);
  }

  /** The one thing this girl has done that you've found out about and she hasn't owned up to. */
  unconfessed(girl: string): PrankPlayed | null {
    return this.active.find((a) => a.girl === girl && a.found && !a.confessed) ?? null;
  }

  /**
   * One step. `ctx`:
   *   you: { x, z, riding }                       riding is the quad id or null
   *   girls: [{ id, free, mood }]                  free: stood about, nothing on
   *   quads: [{ id, x, z, taken, running, tap, choke, temperature }]   taken: someone on it or going to it
   *   items: { can: { x, z, held, home }, toolbox: { ... } }          home: the place she'd put it back
   *   spots: [{ x, z }]                            places to hide things
   * Returns the events: { type: 'start', prank }, { type: 'found', prank }, { type: 'restore', prank }, { type: 'resolved', prank }.
   */
  update(dt: number, ctx: PrankContext): PrankEvent[] {
    const events: PrankEvent[] = [];
    this.clock += dt;
    this.watch(dt, ctx, events);
    return events;
  }

  /**
   * The pranks each free girl could play now (the same `ctx` as update): [{ key: 'prank', girl, kind, quad, item, spot, weight }] for
   * the chooser. Not before the first delay or the cooldown, and never by a girl who favours you; a neglected one is keener.
   */
  offers(ctx: PrankContext): PrankOffer[] {
    if (this.clock < this.p.firstDelay || this.clock - this.lastPrank < this.p.cooldown) return [];
    const out: PrankOffer[] = [];
    for (const g of ctx.girls) {
      if (!g.free || g.mood === 'favoured') continue;
      const weight = this.p.weight * (g.mood === 'neglected' ? this.p.neglectedBoost : 1);
      for (const kind of PRANKSTERS[g.id] ?? []) {
        for (const target of this.targets(kind, ctx)) out.push({ key: 'prank', girl: g.id, kind, weight, ...target });
      }
    }
    return out;
  }

  /** She chose to: starts it and returns the event the game acts on, { type: 'start', prank }. */
  take(o: { kind: string, girl: string, quad?: string, item?: string, spot?: Flat }): { type: 'start', prank: PrankPlayed } {
    const prank: PrankPlayed = { kind: o.kind, girl: o.girl, quad: o.quad, item: o.item, spot: o.spot, since: this.clock, applied: false, found: false, confessed: false, riddenFor: 0 };
    this.lastPrank = this.clock;
    this.active.push(prank);
    return { type: 'start', prank };
  }

  /** Quads or things this kind of prank could be played on right now. */
  targets(kind: string, ctx: PrankContext): PrankTarget[] {
    const far = (o: Flat) => dist(ctx.you, o) > this.p.awayDistance;
    if (kind === 'tap' || kind === 'choke') {
      return ctx.quads
        .filter((q) => !q.taken && !q.running && far(q) && !this.has(kind, q.id))
        .filter((q) => (kind === 'tap' ? q.hasTap !== false && q.tap !== 'off' : q.hasChoke !== false && q.choke < 0.5 && q.temperature > this.p.warmAbove)) // (a vehicle with no tap or choke to play it on is out)
        .map((q) => ({ quad: q.id }));
    }
    const item = kind === 'hideCan' ? 'can' : 'toolbox';
    const it = ctx.items[item];
    if (!it || it.held || this.has(kind, item) || !far(it) || ctx.you.riding) return [];
    // Somewhere near enough to find, and not right where you are.
    const spots = ctx.spots.filter((s) => dist(s, it) > 8 && dist(s, it) <= this.p.hideDistance && dist(s, ctx.you) > 12);
    if (!spots.length) return [];
    return [{ item, spot: spots[Math.floor(this.random() * spots.length)] }];
  }

  /** Finding out, putting right, and things coming back. */
  watch(dt: number, ctx: PrankContext, events: PrankEvent[]): void {
    for (const a of [...this.active]) {
      const done = () => {
        this.active.splice(this.active.indexOf(a), 1);
        events.push({ type: 'resolved', prank: a });
      };
      // She's still sneaking over; if she never gets there (you turned up, she was called off) it lapses.
      if (!a.applied) {
        if (this.clock - a.since > this.p.sneakGiveUp) done();
        continue;
      }
      if (a.quad !== undefined) {
        const q = ctx.quads.find((x) => x.id === a.quad);
        if (!q) { done(); continue; }
        const stillSo = a.kind === 'tap' ? q.tap === 'off' : q.choke >= 0.5;
        if (ctx.you.riding === a.quad) a.riddenFor += dt;
        // You've sat on it a while, or you've put it right: either way you know.
        if (!a.found && (a.riddenFor >= this.p.foundAfter || (!stillSo && ctx.you.riding === a.quad))) {
          a.found = true;
          events.push({ type: 'found', prank: a });
        }
        if (!stillSo) done();
      } else {
        const it = a.item === undefined ? undefined : ctx.items[a.item];
        if (!it) throw new TypeError(`Pranks.watch: no ${a.item} to watch`); // as reading whether it was held would have thrown
        if (it.held) { done(); continue; }
        if (!a.found && dist(ctx.you, it.home) < this.p.foundRange) {
          a.found = true;
          events.push({ type: 'found', prank: a });
        }
        if (this.clock - a.since > this.p.hideRestoreAfter) {
          events.push({ type: 'restore', prank: a });
          done();
        }
      }
    }
  }

  /** She's done it: from now on the prank is in force and you can find out. Restore time counts from here. */
  apply(prank: PrankPlayed): void {
    prank.applied = true;
    prank.since = this.clock;
  }

  /** She was called off before she got there. */
  cancel(prank: PrankPlayed): void {
    const i = this.active.indexOf(prank);
    if (i >= 0) this.active.splice(i, 1);
  }

  /** She's owned up (or been caught out); she doesn't do it twice. */
  confess(prank: PrankPlayed): void {
    prank.confessed = true;
  }
}
