// The recap card shown when you call it a day (endOfDay.ts): Amy's logbook for the day, the bucket list ticked off today and how far you
// rode, over the dark, before the screen fades and the next day loads. Pure (the game passes in what it knows), tested.

import type { FarmParams } from './farmSave.ts';

/** What the card says. */
export interface Recap {
  title: string;
  story: string;
  log: string[];
  logMore: number;
  ticked: string[];
  tickedMore: number;
  total: string;
  facts: string[];
  money: string;
}

/**
 * What the card says. `entries` are the logbook's lines for today, `ticked` the names of the bucket list items done today, `score` the
 * list's { count, totalCount }, `metres` how far you rode, `bogs` how many times a quad stuck.
 */
export function dayRecap(
  { day, entries = [], ticked = [], score = { count: 0, totalCount: 0 }, metres = 0, bogs = 0, money = '', story = [] }: {
    day: number, entries?: string[], ticked?: string[], score?: { count: number, totalCount: number }, metres?: number, bogs?: number, money?: string,
    story?: string[] | null,
  },
  p: Pick<FarmParams, 'recapLogLines' | 'recapTickLines'>,
): Recap {
  const log = entries.slice(-p.recapLogLines);
  const facts: string[] = [];
  if (metres >= 50) facts.push(metres >= 1000 ? `${(metres / 1000).toFixed(1)} km ridden` : `${Math.round(metres / 10) * 10} m ridden`);
  if (bogs > 0) facts.push(bogs === 1 ? 'stuck once' : `stuck ${bogs} times`);
  return {
    title: `Day ${day}`,
    story: (story ?? []).join(' '), // the day's story (dayStory.ts), above the logbook; always written before the card, so never null here
    log,
    logMore: Math.max(0, entries.length - log.length),
    ticked: ticked.slice(0, p.recapTickLines),
    tickedMore: Math.max(0, ticked.length - p.recapTickLines),
    total: score.totalCount ? `${score.count} of ${score.totalCount} on the bucket list` : '',
    facts,
    money, // the tin: what it holds and what moved today (farm/classifieds.ts moneyFacts)
  };
}

/** A line of Amy's logbook, as today's are picked out. */
interface LogEntry { old?: boolean, day?: number, ranking?: unknown }

/** Today's logbook entries (not the ones carried over from earlier days), as lines. */
export function todaysLog<E extends LogEntry>(entries: E[], formatEntry: (e: E, day: number) => string, day: number): string[] {
  return entries.filter((e) => !e.old && (e.day ?? day) === day && !e.ranking).map((e) => formatEntry(e, day));
}

/** The card: open, locked against a stray press for `recapLock` seconds, then ready to be dismissed with E, Enter or a click. */
export class DayRecap {
  declare t: number | null;
  declare gone: boolean;

  constructor() {
    this.t = null;
    this.gone = false; // dismissed: the fade can start
  }

  get active(): boolean {
    return this.t !== null && !this.gone;
  }

  open(): void {
    this.t = 0;
    this.gone = false;
  }

  update(dt: number): void {
    if (this.t !== null) this.t += dt;
  }

  /** Whether a press would be taken yet. */
  ready(p: Pick<FarmParams, 'recapLock'>): boolean {
    return this.active && this.t !== null && this.t >= p.recapLock;
  }

  /** A press: returns true if it dismissed the card (too early or already gone does nothing). */
  dismiss(p: Pick<FarmParams, 'recapLock'>): boolean {
    if (!this.ready(p)) return false;
    this.gone = true;
    return true;
  }
}
