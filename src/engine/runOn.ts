// Overrun pops and run-on. Pure logic, no Three.js.
//
// Both come from an engine that's lean, worn or hot: unburnt fuel goes off in the pipe when the throttle's
// shut at speed (a pop, or a crackle on a two-stroke), and switched off it keeps firing on the heat in the
// chamber for a few beats.

import type { EngineParams } from './engineParams.ts';

/** What of the engine the pops and the run-on read. */
export interface RunOnState {
  lean: number;
  wear: number;
  heat: number;
  soak: number;
  airLeak?: number;
  silencerOff?: boolean;
  timingPop?: number;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How readily it pops on the overrun, 0 up: its own nature (popProne), leanness, wear and heat. */
export function popPropensity(e: Omit<RunOnState, 'soak'>,
  p: Pick<EngineParams, 'popProne' | 'popLean' | 'popWear' | 'popHeat' | 'popLeak' | 'silencerPop'>): number {
  return Math.max(0, p.popProne + p.popLean * e.lean + p.popWear * e.wear + p.popHeat * clamp01(e.heat) + p.popLeak * (e.airLeak ?? 0) + (e.silencerOff ? p.silencerPop : 0) + (e.timingPop ?? 0));
}

/** The chance it runs on when switched off while running: hot metal, wear and a lean mixture. 0..0.9. */
export function runOnChance(e: Pick<RunOnState, 'soak' | 'heat' | 'wear' | 'lean'>,
  p: Pick<EngineParams, 'runOnBase' | 'runOnHot' | 'runOnWear' | 'runOnLean'>): number {
  const hot = clamp01((Math.max(e.soak, e.heat) - 0.5) / 0.5);
  return Math.min(0.9, p.runOnBase + p.runOnHot * hot + p.runOnWear * clamp01(e.wear) + p.runOnLean * clamp01(e.lean));
}
