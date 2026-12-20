// How often each feature on the list runs (#1892). A feature says its tier: every frame (it moves something you see or answers a key), about
// ten times a second, or about twice a second. The two slower tiers are spread across frames, each feature starting at its own point in its
// interval, and held to a slice of the frame: a frame runs those that are due, longest-waiting first, until the slice is spent, and the rest
// wait a frame. One more feature then lowers how often the slow ones run, never the frame rate; the every-frame tier is never held back.
// Pure: no Three.js or DOM, tested in tests/featureSchedule.test.js. core/feature.ts's FeatureList asks it which to run.

/** Seconds between a tier's runs: 0 is every frame. */
export const TIERS = { every: 0, tenth: 0.1, half: 0.5 } as const;

export type Tier = keyof typeof TIERS;

export const TIER_NAMES: readonly Tier[] = ['every', 'tenth', 'half'];

/** How a cost a run is smoothed: this much of the old figure is kept each run. */
const COST_SMOOTHING = 0.8;

/** One tier as the "Frame time" folder shows it: how many features, and how often each really ran in the last whole second. */
export interface TierStats {
  tier: Tier;
  count: number;
  /** runs a second, each, over the last whole second (every frame: frames a second) */
  perSecond: number;
  /** runs that were due and waited a frame for the slice, over the last whole second */
  held: number;
}

const TIER_LABELS: Record<Tier, string> = { every: 'Every frame', tenth: 'Ten times a second', half: 'Twice a second' };

/** A tier's line for the "Frame time" folder: "Ten times a second: 71 features, each ran 9.8 times in the last second, 3 waited for the slice". */
export function tierLine(s: TierStats): string {
  const ran = s.tier === 'every' ? `${s.perSecond.toFixed(0)} frames in the last second` : `each ran ${s.perSecond.toFixed(1)} times in the last second`;
  return `${s.count} features, ${ran}${s.held ? `, ${s.held} waited a frame for the slice` : ''}`;
}

/** A tier's name as the folder shows it. */
export const tierLabel = (t: Tier): string => TIER_LABELS[t];

export class FeatureSchedule {
  tiers: readonly Tier[];
  interval: Float64Array;
  /** seconds since each last ran (or was due and its `when` said no) */
  waited: Float64Array;
  /** smoothed milliseconds a run, measured */
  cost: Float64Array;
  /** 1 for those chosen to run this frame */
  chosen: Uint8Array;
  /** the due ones this frame, in the order they are offered the slice (reused each frame) */
  order: number[];
  /** ms of the slice this frame's planning expects to spend */
  planned: number;
  // The last second's runs and holds by tier, and the time they cover.
  runs: number[];
  holds: number[];
  windowS: number;
  stats: TierStats[];

  /** `tiers` the tier of each feature, in list order. */
  constructor(tiers: readonly Tier[]) {
    const n = tiers.length;
    this.tiers = tiers;
    this.interval = new Float64Array(n);
    this.waited = new Float64Array(n);
    this.cost = new Float64Array(n);
    this.chosen = new Uint8Array(n);
    this.order = [];
    this.planned = 0;
    // Spread each slower tier over its interval: its k-th feature of n starts k/n of the way through, so no frame has them all due at once.
    const seen = new Map<Tier, number>();
    const total = (t: Tier): number => tiers.filter((x) => x === t).length;
    const totals = new Map(TIER_NAMES.map((t) => [t, total(t)]));
    for (let i = 0; i < n; i++) {
      const t = tiers[i];
      this.interval[i] = TIERS[t];
      const k = seen.get(t) ?? 0;
      seen.set(t, k + 1);
      this.waited[i] = TIERS[t] * (k / (totals.get(t) ?? 1));
    }
    this.runs = TIER_NAMES.map(() => 0);
    this.holds = TIER_NAMES.map(() => 0);
    this.windowS = 0;
    this.stats = TIER_NAMES.map((tier) => ({ tier, count: totals.get(tier) ?? 0, perSecond: 0, held: 0 }));
  }

  /** Whether feature `i` runs every frame. */
  everyFrame(i: number): boolean {
    return this.interval[i] === 0;
  }

  /**
   * A frame of play begins, `dt` seconds after the last: choose which of the slower features run in it. Those due go longest-waiting first, each
   * by what it has cost a run, until the next would take the frame past `sliceMs`; the first due always runs, so one slow feature on its own
   * still runs.
   */
  plan(dt: number, sliceMs: number): void {
    const order = this.order;
    order.length = 0;
    const n = this.interval.length;
    for (let i = 0; i < n; i++) {
      this.chosen[i] = 0;
      if (this.interval[i] === 0) continue;
      this.waited[i] += dt;
      if (this.waited[i] >= this.interval[i]) order.push(i);
    }
    // Longest past its time first: how long over its interval it has waited.
    order.sort((a, b) => (this.waited[b] - this.interval[b]) - (this.waited[a] - this.interval[a]));
    let spent = 0;
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      if (k > 0 && spent + this.cost[i] > sliceMs) {
        for (let j = k; j < order.length; j++) this.holds[TIER_NAMES.indexOf(this.tiers[order[j]])]++;
        break;
      }
      this.chosen[i] = 1;
      spent += this.cost[i];
    }
    this.planned = spent;
    this.runs[0]++; // the every-frame tier runs once a frame
    this.windowS += dt;
    if (this.windowS >= 1) this.foldWindow();
  }

  /** Feature `i` ran, taking `ms`: its wait starts again, and what it costs a run is brought up to date. */
  ran(i: number, ms: number): void {
    this.waited[i] = 0;
    this.chosen[i] = 0;
    const old = this.cost[i];
    this.cost[i] = old > 0 ? old * COST_SMOOTHING + ms * (1 - COST_SMOOTHING) : ms;
    this.runs[TIER_NAMES.indexOf(this.tiers[i])]++;
  }

  /** Feature `i` was due but its `when` says it has nothing to do: its turn is had. */
  passed(i: number): void {
    this.waited[i] = 0;
    this.chosen[i] = 0;
  }

  /** Feature `i` was chosen but the slice ran out before it (it cost more than measured): it waits a frame, and goes first then. */
  held(i: number): void {
    this.chosen[i] = 0;
    this.holds[TIER_NAMES.indexOf(this.tiers[i])]++;
  }

  /** A second has passed: the stats are this window's, and the next window begins. */
  foldWindow(): void {
    const s = this.windowS;
    for (let t = 0; t < TIER_NAMES.length; t++) {
      const st = this.stats[t];
      // The every-frame tier's runs are counted a frame, not a feature.
      st.perSecond = t === 0 ? this.runs[t] / s : (st.count ? this.runs[t] / st.count / s : 0);
      st.held = this.holds[t];
      this.runs[t] = 0;
      this.holds[t] = 0;
    }
    this.windowS = 0;
  }
}
