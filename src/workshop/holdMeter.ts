// The meter by the prompt while E is held on a step by hand (#2187): a bar that fills as the hold goes, with the window where letting go is
// good marked on it and the part past it marked as too far; on a turn step, where the setting is along its travel, its stock mark and the
// ends where held on it is forced. Pure: the hand job's host reads it off the job (handJobHost.ts meter) and the HUD draws it (hud/hud.ts).
// Jamie, 24 December 2026, doing up a float bowl's screws: "I don't know how long I'm suppsoed to do it for".

import { holdOutcome } from './benchJobs.ts';
import type { HoldOutcome } from './benchJobs.ts';
import type { TurnTravel } from './jobShapes.ts';

export const DEFAULT_HOLD_METER_PARAMS = {
  width: 200, // px, the bar's length under the prompt's words
  height: 10, // px, the bar's height
  gap: 6, // px between the prompt's words and the bar
  pastShare: 0.22, // of the bar, the part past the window marked as too far
  overShow: 0.8, // s the meter stays up, striped with the too-far words, after a hold runs past its window while E is still down
};
export type HoldMeterParams = typeof DEFAULT_HOLD_METER_PARAMS;

export const HOLD_METER_PARAM_RANGES: Record<keyof HoldMeterParams, [number, number, number]> = {
  width: [120, 360, 10],
  height: [4, 20, 1],
  gap: [0, 24, 1],
  pastShare: [0.1, 0.4, 0.02],
  overShow: [0, 2, 0.1],
};

/** What the words beside the bar say in each part of a hold's bar: short of the window, in it, and past it. */
export interface MeterWords {
  short: string;
  good: string;
  over: string;
}

/** What the HUD draws: every position along the bar 0 to 1. */
export interface HoldMeter {
  kind: 'hold' | 'turn';
  fill: number; // how far along the bar the hold, or the setting, is
  band: [number, number] | null; // where letting go is good (the step's window), or null with no window
  past: number | null; // where too far begins, to the bar's end, or null with no window
  zone: HoldOutcome | null; // which part the fill is in, as the job would take a let-go there; null with no window or on a turn step
  word: string; // the words beside the bar
  stock: number | null; // a turn step's stock mark
  stops: [boolean, boolean]; // a turn step's ends where held on it is forced, low end and high
}

/** A fixing done up with its tool: loose, good, too tight (as the thread strips past the window, handJob.ts over). */
export const FIXING_WORDS: MeterWords = { short: 'Loose', good: 'Good', over: 'Too tight' };

/**
 * The words for a step (handJob.ts HandStep): its own words for too far where it has them (their first part, "Left in too long"), a
 * fixing done up with a tool loose and too tight, and anything else (a pour by hand) not yet and too far, as HandJob.over says it.
 */
export function meterWords({ over, tool }: { over?: string, tool: boolean }): MeterWords {
  if (over) return { short: 'Not yet', good: 'Good', over: over.split(':')[0] };
  return tool ? FIXING_WORDS : { short: 'Not yet', good: 'Good', over: 'Too far' };
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/**
 * A hold `held` seconds in, of a step that wants `need` and is good let go before `limit` (0: no window). The bar runs past the window's
 * end by `pastShare` of itself; with no window it runs to `need`, with no band, and fills to its end.
 */
export function holdMeter(held: number, need: number, limit: number, words: MeterWords = FIXING_WORDS, P: HoldMeterParams = DEFAULT_HOLD_METER_PARAMS): HoldMeter {
  const stops: [boolean, boolean] = [false, false];
  const empty = { stock: null, stops };
  if (!limit) return { kind: 'hold', fill: need > 0 ? clamp01(held / need) : 0, band: null, past: null, zone: null, word: '', ...empty };
  const end = limit / (1 - P.pastShare);
  const zone = holdOutcome(held, need, limit); // the job's own rule for a let-go, so the band can't drift from it
  return { kind: 'hold', fill: clamp01(held / end), band: [need / end, limit / end], past: limit / end, zone, word: words[zone], ...empty };
}

/** A turn step's setting along its travel: the fill to where it is, its stock mark, and its forced ends. Null with no travel to show. */
export function turnMeter(t: TurnTravel): HoldMeter | null {
  const span = t.hi - t.lo;
  if (!(span > 0)) return null;
  const fill = clamp01((t.at - t.lo) / span);
  const end = fill <= 1e-6 ? t.forcedLo : fill >= 1 - 1e-6 ? t.forcedHi : null;
  const word = end === null ? (Math.abs(t.at - t.stock) < span * 1e-3 ? 'On the mark' : '') : end ? 'At its stop' : 'As far as it goes';
  return { kind: 'turn', fill, band: null, past: null, zone: null, word, stock: clamp01((t.stock - t.lo) / span), stops: [t.forcedLo, t.forcedHi] };
}

/** Whether a close-up screen is open over the game, by the page body's classes: each puts `<name>-open` there (bench-open, manual-open ...). */
export function screenOpen(className: string): boolean {
  return /(^|\s)[a-z]+-open(\s|$)/.test(className);
}
