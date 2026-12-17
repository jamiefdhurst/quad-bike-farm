// The records on the barn's chalkboard: the best lap, drag run, hill climb, pit climb, cone course and longest jump of the game, by whoever set them. Pure, tested.
// Times are kept for every quad as well as overall, so a slow quad is not compared with the quick one. They carry from day to day with the farm (farm/farmState.ts); one set today is marked so.

import { isObjectLike, prop } from '../core/saveData.ts';

export const RECORD_KINDS: Record<string, { label: string; better: string } | undefined> = {
  lap: { label: 'Lap of the track', better: 'lower' },
  drag: { label: 'Drag strip', better: 'lower' },
  climb: { label: 'Hill climb', better: 'lower' },
  pit: { label: 'Pit climb', better: 'lower' },
  cones: { label: 'Cone course', better: 'lower' }, // the time with the penalties added
  jump: { label: 'Longest jump', better: 'higher' },
};

export const WHO_NAMES: Record<string, string | undefined> = { you: 'You', amy: 'Amy', jess: 'Jess' };

export const DEFAULT_RECORD_PARAMS = {
  jumpMinAir: 0.45, // seconds in the air before a landing counts as a jump (a bump or a kerb does not)
  jumpMinDistance: 4, // metres from take-off to landing before it counts
};

export const RECORD_PARAM_RANGES = {
  jumpMinAir: [0.1, 2, 0.05],
  jumpMinDistance: [1, 20, 0.5],
};

/** 83.4 seconds as "1:23.4", and 48.25 as "48.2 s" (under a minute needs no minutes). */
/** An overall best: who set it, the time or distance, on which quad, and the farm's day. */
export interface Best { who: string; value: number; quad?: string | null; day?: number }
/** One line of the board. */
export interface BoardLine { kind: string; label: string; set: boolean; today: boolean; text: string }
/** What `submit` says of a result. */
export interface Submitted { record: boolean; quadBest: boolean; previous: Best | null }

export function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  if (s < 60) return `${s.toFixed(1)} s`;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}

export function formatValue(kind: string, value: number): string {
  const k = RECORD_KINDS[kind];
  if (!k) throw new TypeError(`records: no kind '${kind}'`);
  return k.better === 'higher' ? `${value.toFixed(1)} m` : formatTime(value);
}

export class Records {
  declare day: number;
  declare bests: Record<string, Best | undefined>;
  declare byQuad: Record<string, Record<string, Best | undefined> | undefined>;
  declare extra: BoardLine[];

  constructor(day = 1) {
    this.day = day; // the farm's day: a record carries the day it was set
    this.bests = {}; // kind -> { who, value, quad, day }
    this.byQuad = {}; // kind -> quad id -> { who, value, day }
    this.extra = []; // lines the game adds under the bests on the board (the show's rosettes), each like one of lines()
  }

  /** The records as plain data, for the farm's save. */
  toJSON(): { bests: Records['bests']; byQuad: Records['byQuad'] } {
    return { bests: structuredClone(this.bests), byQuad: structuredClone(this.byQuad) };
  }

  /** Puts saved records back (see toJSON), keeping only kinds and values the board knows. */
  restore(s: unknown): void {
    const ok = (r: unknown): r is Best => isObjectLike(r) && Number(prop(r, 'value')) > 0 && typeof prop(r, 'who') === 'string';
    const bests = prop(s, 'bests');
    const byQuad = prop(s, 'byQuad');
    for (const kind of Object.keys(RECORD_KINDS)) {
      const best = prop(bests, kind);
      if (ok(best)) this.bests[kind] = { ...best };
      const quads = prop(byQuad, kind);
      if (isObjectLike(quads)) {
        for (const [id, r] of Object.entries(quads)) if (ok(r)) (this.byQuad[kind] ??= {})[id] = { ...r };
      }
    }
  }

  beats(kind: string, value: number, old: Best | null | undefined): boolean {
    return !old || (RECORD_KINDS[kind]?.better === 'higher' ? value > old.value : value < old.value);
  }

  /**
   * Offers a result. Returns { record, quadBest, previous }: a new best overall, a new best on that quad, and the old overall best (or null).
   * A result that only matches the old one is not a record.
   */
  submit(kind: string, who: string, value: number, quad: string | null = null): Submitted {
    if (!RECORD_KINDS[kind] || !(value > 0)) return { record: false, quadBest: false, previous: null };
    const previous = this.bests[kind] ?? null;
    const record = this.beats(kind, value, previous);
    if (record) this.bests[kind] = { who, value, quad, day: this.day };
    let quadBest = false;
    if (quad) {
      const q = (this.byQuad[kind] ??= {});
      quadBest = this.beats(kind, value, q[quad]);
      if (quadBest) q[quad] = { who, value, day: this.day };
    }
    return { record, quadBest, previous };
  }

  best(kind: string): Best | null {
    return this.bests[kind] ?? null;
  }

  bestOn(kind: string, quad: string): Best | null {
    return this.byQuad[kind]?.[quad] ?? null;
  }

  /** The bests, then any extra lines (the show), for the board. */
  allLines(): BoardLine[] {
    return [...this.lines(), ...this.extra];
  }

  /** One line per kind for the board: { kind, label, text, set, today }. After the first day, a record set today says so. */
  lines(): BoardLine[] {
    return Object.entries(RECORD_KINDS).map(([kind, k = { label: '', better: '' }]) => {
      const b = this.bests[kind];
      const today = !!b && this.day > 1 && b.day === this.day;
      return { kind, label: k.label, set: !!b, today, text: b ? `${formatValue(kind, b.value)}  ${WHO_NAMES[b.who] ?? b.who}${today ? '  (today)' : ''}` : 'not yet' };
    });
  }
}

/** Measures jumps for one vehicle: take-off to landing along the ground. `update` returns { distance, air } on the step it lands, else null. */
export class JumpMeasure {
  declare p: typeof DEFAULT_RECORD_PARAMS;
  declare air: number;
  declare from: { x: number; z: number } | null;

  constructor(params = DEFAULT_RECORD_PARAMS) {
    this.p = params;
    this.air = 0;
    this.from = null;
  }

  reset(): void {
    this.air = 0;
    this.from = null;
  }

  update(dt: number, { airborne, x, z }: { airborne: boolean; x: number; z: number }): { distance: number; air: number } | null {
    if (airborne) {
      if (!this.from) this.from = { x, z };
      this.air += dt;
      return null;
    }
    const from = this.from;
    const air = this.air;
    this.reset();
    if (!from || air < this.p.jumpMinAir) return null;
    const distance = Math.hypot(x - from.x, z - from.z);
    return distance >= this.p.jumpMinDistance ? { distance, air } : null;
  }
}
