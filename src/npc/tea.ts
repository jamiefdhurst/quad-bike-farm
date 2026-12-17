// Tea on the rack. A girl stood about now and then fetches a mug of tea and leaves it on the rear rack of a parked quad.
// Ride off without looking and the mug falls off, and its owner lets you know. Left alone, she comes back for it after a
// minute or two. Pure logic: the game says who and what is where, this says where she could put one down (offers, weighed by her
// needs in chooser.js), and who collects one or loses it.

export const DEFAULT_TEA_PARAMS = {
  startAfter: 90, // seconds into the game before anyone does
  weight: 0.7, // how much she cares for a cup of tea (weighed against everything else she could do, chooser.js)
  cooldown: 120, // seconds after she's had one before she thinks of another
  range: 18, // metres: the quad is this close to her
  leaveMin: 90, // seconds before she comes back for it
  leaveMax: 180,
  fallSpeed: 2.5, // m/s: the quad goes this fast and the mug is off
  placeTimeout: 40, // seconds she has to get there before it's forgotten
  stainFor: 60, // seconds the spilt tea stays on the ground
};

export const TEA_PARAM_RANGES = {
  startAfter: [0, 600, 10],
  weight: [0, 3, 0.05],
  cooldown: [0, 900, 10],
  range: [3, 60, 1],
  leaveMin: [10, 900, 10],
  leaveMax: [10, 1200, 10],
  fallSpeed: [0.5, 10, 0.5],
  placeTimeout: [5, 120, 5],
  stainFor: [5, 600, 5],
};

interface Flat { x: number, z: number }

/** A quad, as the tea reads it (see Tea.update). */
export interface TeaQuad extends Flat { id: string, speed: number, rider?: unknown, driver?: string | null, tipped?: unknown, hasRack?: unknown }

/** A girl, as the tea reads her. */
export interface TeaGirl extends Flat { id: string, free?: unknown }

export interface TeaContext { girls: TeaGirl[], quads: TeaQuad[] }

/** A mug on a rack: whose, on which, when it was poured and when she goes for it. */
interface Mug { girl: string, spec: string, madeAt: number, leaveAt: number }

export type TeaEvent = { type: 'place' | 'collect', girl: string, spec: string }
  | { type: 'fall', girl: string, spec: string, by: string | null, shaken?: boolean };

export class Tea {
  declare p: typeof DEFAULT_TEA_PARAMS;
  declare random: () => number;
  declare clock: number;
  declare forced: boolean;
  declare mugs: Mug[];
  declare pending: Record<string, { kind: 'place' | 'collect', spec: string, until: number } | undefined>;
  declare cooldownUntil: Record<string, number>;

  constructor(params: typeof DEFAULT_TEA_PARAMS = { ...DEFAULT_TEA_PARAMS }, random: () => number = Math.random) {
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.forced = false; // put one down at the first chance (the debug panel)
    this.mugs = []; // { girl, spec, leaveAt, collecting }
    this.pending = {}; // girl id -> { kind: 'place' | 'collect', spec, until }
    this.cooldownUntil = {};
  }

  mugOf(girl: string): Mug | null {
    return this.mugs.find((m) => m.girl === girl) ?? null;
  }

  /** Seconds since the tea on her rack was poured, for how warm it is (steam.js), or null when she has none out. */
  ageOf(girl: string): number | null {
    const m = this.mugOf(girl);
    return m ? this.clock - m.madeAt : null;
  }

  /** She got there and put it down (the quad is still free): the mug is on the rack. */
  placed(girl: string, spec: string): void {
    delete this.pending[girl];
    if (this.mugOf(girl)) return;
    this.mugs.push({ girl, spec, madeAt: this.clock, leaveAt: this.clock + this.p.leaveMin + this.random() * Math.max(0, this.p.leaveMax - this.p.leaveMin) });
  }

  /** She got there and took it back (or it was lost on the way). */
  collected(girl: string): void {
    delete this.pending[girl];
    this.mugs = this.mugs.filter((m) => m.girl !== girl);
    this.cooldownUntil[girl] = this.clock + this.p.cooldown;
  }

  /** The shake walked it off the edge of the rack (vehicle/looseThings.ts): the same as it falling, but nobody drove off with it. */
  shaken(girl: string): TeaEvent | null {
    const m = this.mugOf(girl);
    if (!m) return null;
    this.mugs = this.mugs.filter((x) => x !== m);
    this.cooldownUntil[girl] = this.clock + this.p.cooldown;
    return { type: 'fall', girl, spec: m.spec, by: null, shaken: true };
  }

  /** She couldn't (the quad was taken, say): forget it. */
  cancel(girl: string): void {
    delete this.pending[girl];
  }

  /**
   * One step. `ctx`:
   *   girls: [{ id, free, x, z }]
   *   quads: [{ id, x, z, speed, rider, driver, tipped, hasRack }]    rider: you at the controls; driver: a girl's id
   * Returns events: { type: 'place', girl, spec }, { type: 'collect', girl, spec } (she is to go and do it) and
   *   { type: 'fall', girl, spec, by } (the mug has come off: by is 'you', a girl's id or null).
   */
  update(dt: number, ctx: TeaContext): TeaEvent[] {
    const p = this.p;
    const events: TeaEvent[] = [];
    this.clock += dt;
    for (const [girl, job] of Object.entries(this.pending)) if (job && this.clock > job.until) delete this.pending[girl];
    for (const m of [...this.mugs]) {
      const q = ctx.quads.find((x) => x.id === m.spec);
      if (!q || q.speed > p.fallSpeed || q.tipped) {
        this.mugs = this.mugs.filter((x) => x !== m);
        this.cooldownUntil[m.girl] = this.clock + p.cooldown;
        events.push({ type: 'fall', girl: m.girl, spec: m.spec, by: q?.rider ? 'you' : q?.driver ?? null });
      }
    }
    for (const g of ctx.girls) {
      if (!g.free || this.pending[g.id]) continue;
      const mug = this.mugOf(g.id);
      if (mug) {
        const q = ctx.quads.find((x) => x.id === mug.spec);
        if (this.clock >= mug.leaveAt && q && !q.rider && !q.driver && q.speed < 0.3) {
          this.pending[g.id] = { kind: 'collect', spec: mug.spec, until: this.clock + p.placeTimeout };
          events.push({ type: 'collect', girl: g.id, spec: mug.spec });
        }
        continue;
      }
      // Putting one down is an offer (offers, take); only the debug panel's forced one starts here.
      if (!this.forced) continue;
      const q = this.rackFor(g, ctx);
      if (!q) continue;
      this.forced = false;
      events.push(this.take({ girl: g.id, spec: q.id }));
    }
    return events;
  }

  /** The nearest parked quad with a free rack within her range, or null. */
  rackFor(g: Flat, ctx: Pick<TeaContext, 'quads'>): TeaQuad | null {
    const taken = new Set([...this.mugs.map((m) => m.spec), ...Object.values(this.pending).map((j) => j?.spec)]);
    const options = ctx.quads.filter((q) => q.hasRack && !taken.has(q.id) && !q.rider && !q.driver && q.speed < 0.3 && Math.hypot(q.x - g.x, q.z - g.z) <= this.p.range);
    if (!options.length) return null;
    return options.reduce((a, b) => (Math.hypot(b.x - g.x, b.z - g.z) < Math.hypot(a.x - g.x, a.z - g.z) ? b : a));
  }

  /**
   * Where each free girl could put a mug of tea down now (the same `ctx` as update): [{ key: 'tea', girl, spec, weight }] for the
   * chooser. Not before the start, while she has one out or on her way, or straight after her last.
   */
  offers(ctx: TeaContext): { key: 'tea', girl: string, spec: string, weight: number }[] {
    const p = this.p;
    if (this.clock < p.startAfter) return [];
    const out: { key: 'tea', girl: string, spec: string, weight: number }[] = [];
    for (const g of ctx.girls) {
      if (!g.free || this.pending[g.id] || this.mugOf(g.id) || this.clock < (this.cooldownUntil[g.id] ?? 0)) continue;
      const q = this.rackFor(g, ctx);
      if (q) out.push({ key: 'tea', girl: g.id, spec: q.id, weight: p.weight });
    }
    return out;
  }

  /** She chose to: books the rack and returns the event the game acts on, { type: 'place', girl, spec }. */
  take(offer: { girl: string, spec: string }): { type: 'place', girl: string, spec: string } {
    this.pending[offer.girl] = { kind: 'place', spec: offer.spec, until: this.clock + this.p.placeTimeout };
    return { type: 'place', girl: offer.girl, spec: offer.spec };
  }
}
