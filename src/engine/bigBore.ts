// The big-bore kit for the yellow. Pure logic, no Three.js.
//
// A bigger barrel and piston, fitted at the bench (the `bore` job in workshop/benchJobs.ts). It pulls harder,
// makes more heat doing it, wears the engine faster, and wants a richer jet than the weather alone does
// (jetting.js). A kit nipped up badly gives less of the power but all of the wear: `fit` is how well it went.

import { fitNewPiston } from './pistonSlap.ts';
import type { PistonEngine } from './pistonSlap.ts';
import { startRunningIn } from './runningIn.ts';
import type { EngineParams } from './engineParams.ts';

/** An engine as the kit is fitted to it. */
export interface BoreEngine extends PistonEngine {
  params: PistonEngine['params'] & { boreKit: number };
  bore: number;
  boreFit: number;
  wear: number;
  runIn: number;
}

/** Whether this engine has a kit made for it, and none fitted yet. */
export function canFitBore(engine: Pick<BoreEngine, 'params' | 'bore'>): boolean {
  return !!engine.params.boreKit && !engine.bore;
}

/** Fits the kit: `fit` is 1 for a good job, less for a botched one. */
export function fitBore(engine: BoreEngine, fit: number, P: { boreWearRemoved: number }): void {
  engine.bore = 1;
  engine.boreFit = fit;
  engine.wear = Math.max(0, engine.wear - P.boreWearRemoved); // a new piston and rings: the old wear goes with them
  fitNewPiston(engine);
  startRunningIn(engine); // and a new piston wants running in
}

/** The multiplier on power: nothing without the kit, up to `borePower` more with a good fit. */
export function borePowerFactor(bore: number, fit: number, p: Pick<EngineParams, 'borePower'>): number {
  return 1 + p.borePower * bore * fit;
}

/** The multiplier on how fast the engine wears. */
export function boreWearFactor(bore: number, p: Pick<EngineParams, 'boreWear'>): number {
  return 1 + p.boreWear * bore;
}
