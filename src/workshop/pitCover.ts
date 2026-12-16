// The inspection pit's roll-up cover (#329): how much of the opening it covers, wound over or back while you hold E at its drum. Pure.
//
// Each new hold winds it the other way from the last one, and letting go stops it where it is, so it can be left part pulled back. At either end
// a hold can only go the one way. It starts each day wound right over, so nothing parked over the pit is dropped in when the farm loads.

export const DEFAULT_PIT_COVER_PARAMS = {
  windSpeed: 0.45, // m/s the cover winds over or back while E is held
  slatClack: 0.1, // m of cover between the clacks of its slats over the drum
  newHoldAfter: 0.25, // s without a held frame before the next one counts as a new hold, which winds the other way
};

/** The cover's tuning. */
export type PitCoverParams = typeof DEFAULT_PIT_COVER_PARAMS;

export const PIT_COVER_PARAM_RANGES = {
  windSpeed: [0.1, 2, 0.05],
  slatClack: [0.05, 0.3, 0.01],
  newHoldAfter: [0.05, 1, 0.05],
};

/** A frame of the hold: whether it moved, how many slats clacked over the drum, and why it was refused if it was. */
export interface CoverHold { moved: boolean; clacks: number; refused: string | null }

export class PitCover {
  declare length: number;
  declare p: PitCoverParams;
  declare covered: number;
  declare lastWay: number;
  declare way: number;
  declare lastHeldAt: number;
  declare sinceClack: number;

  constructor(length: number, params: PitCoverParams = { ...DEFAULT_PIT_COVER_PARAMS }) {
    this.length = length;
    this.p = params;
    this.covered = length; // metres of the opening under it, from the -x end
    this.lastWay = 1; // +1 over, -1 back: the way the last hold went
    this.way = 0; // the way the hold under way is going, 0 between holds
    this.lastHeldAt = -Infinity; // s, the clock the holds are timed on
    this.sinceClack = 0;
  }

  get shut(): boolean {
    return this.covered >= this.length - 1e-6;
  }

  get open(): boolean {
    return this.covered <= 1e-6;
  }

  /** The way the next hold goes: back from right over, over from right back, otherwise the other way from the last. */
  nextWay(): number {
    if (this.shut) return -1;
    if (this.open) return 1;
    return -this.lastWay;
  }

  /** The way a hold at `now` goes: the one under way if E is still held, otherwise the next one's (for the prompt). */
  wayAt(now: number): number {
    return this.way && now - this.lastHeldAt <= this.p.newHoldAfter ? this.way : this.nextWay();
  }

  /**
   * A frame of E held at `now` (seconds): winds it on the hold's way, a new hold if none was held in the last `newHoldAfter`. `blocked(way)` can
   * refuse a way (someone down in the pit, for over). Returns { moved, clacks, refused }: whether it moved, how many slats went over the drum
   * (a clack each) and the refusal's reason if there is one.
   */
  hold(dt: number, now: number, blocked: (way: number) => string | null = () => null): CoverHold {
    if (now - this.lastHeldAt > this.p.newHoldAfter) this.way = 0;
    this.lastHeldAt = now;
    if (!this.way) {
      this.way = this.nextWay();
      this.lastWay = this.way;
    }
    const refused = blocked(this.way);
    if (refused) return { moved: false, clacks: 0, refused };
    const before = this.covered;
    this.covered = Math.min(this.length, Math.max(0, this.covered + this.way * this.p.windSpeed * dt));
    const moved = Math.abs(this.covered - before);
    this.sinceClack += moved;
    let clacks = 0;
    while (this.sinceClack >= this.p.slatClack) {
      this.sinceClack -= this.p.slatClack;
      clacks++;
    }
    return { moved: moved > 0, clacks, refused: null };
  }

  /** Sets how much it covers straight away (the panel, the console, a scene). */
  set(covered: number): void {
    this.covered = Math.min(this.length, Math.max(0, covered));
    this.way = 0;
  }
}
