// Amy and a bodged plastic (#144). A cracked mudguard or front plastics held with cable ties at the bench stays that way for good, and
// Amy disapproves each time she sees it: when she comes near a quad that has one, after being away from it. Pure: the game says where
// the girls and the bodged quads are; this says who speaks up about which.

export const DEFAULT_BODGE_PARAMS = {
  seeRange: 10, // metres: she sees the ties from this close
  awayRange: 25, // metres: she has to have been further than this from it before seeing it again counts
  cooldown: 300, // seconds before she goes on about the same quad again, however often she comes and goes
};

export const BODGE_PARAM_RANGES = {
  seeRange: [2, 30, 1],
  awayRange: [5, 80, 1],
  cooldown: [0, 1800, 30],
};

export class BodgeWatch {
  declare p: typeof DEFAULT_BODGE_PARAMS;
  declare seen: Map<string, boolean>;
  declare quiet: Map<string, number>;

  constructor(params: typeof DEFAULT_BODGE_PARAMS = { ...DEFAULT_BODGE_PARAMS }) {
    this.p = params;
    this.seen = new Map(); // `${girl}|${quad}` → true while she is still near it, so it counts once a visit
    this.quiet = new Map(); // and the seconds until she may go on about it again
  }

  /**
   * `girls` [{ id, x, z, free, keen }] (`free`: she could remark just now; `keen` 0..1 the chance she does), `quads` [{ id, x, z }] the
   * ones with a bodged piece. Returns [{ girl, quad }] for each that she has just come up to and remarks on.
   */
  update(
    dt: number,
    girls: { id: string, x: number, z: number, free: boolean, keen?: number }[],
    quads: { id: string, x: number, z: number }[],
    random: () => number = Math.random,
  ): { girl: string, quad: string }[] {
    for (const [k, t] of this.quiet) this.quiet.set(k, Math.max(0, t - dt));
    const out: { girl: string, quad: string }[] = [];
    for (const g of girls) {
      for (const q of quads) {
        const k = `${g.id}|${q.id}`;
        const d = Math.hypot(g.x - q.x, g.z - q.z);
        if (d > this.p.awayRange) this.seen.delete(k);
        if (d > this.p.seeRange || this.seen.has(k)) continue;
        this.seen.set(k, true); // seen it this visit, whether she says so or not
        if (!g.free || (this.quiet.get(k) ?? 0) > 0 || !(random() < (g.keen ?? 0))) continue;
        this.quiet.set(k, this.p.cooldown);
        out.push({ girl: g.id, quad: q.id });
      }
    }
    return out;
  }
}
