// The toolbox's fuel jobs as jobs by hand (#1613): a diesel bled at its lift pump, the wrong fuel pumped out of the tank and the carb's
// bowl drained, and the water let out of the sediment bowl under the fuel tap. Each is a bench job (benchJobs.js JOBS takes them) with its
// steps done by hand on the vehicle (handJob.js), from the bench menu or the toolbox in the yard. The air filter's is #1462's own job.
// Kept apart from benchJobs.js, which takes the definitions and what each leaves.

import { airText } from '../vehicle/bleeding.ts';
import { hasCarb } from '../vehicle/faults.ts';
import type { FinishedJob, JobDef, JobTarget, Turner } from './jobShapes.ts';

/** The jobs, in the order the bench menu lists them. */
export const FUEL_AIR_KINDS = ['bleed', 'pumpOut', 'water'];

/** A diesel's quad, as its lift pump's lever is worked. */
export interface BleedQuad {
  fuel: { airLock: number };
  bleed(seconds: number): boolean;
}

/** The BenchJob definitions. */
export const FUEL_AIR_JOBS: Record<string, JobDef> = {
  bleed: {
    name: 'Bleed the fuel at the lift pump',
    steps: [
      { id: 'open', text: 'Slacken the bleed screw on the fuel filter', kind: 'hold', need: 0.5, tool: 'spanner' },
      // A stroke of the lever each click, while E is held: let go once the fuel comes through with no bubbles in it.
      { id: 'pump', text: "Work the lift pump's lever until the fuel runs out of the bleed screw with no bubbles: let go when it does", kind: 'turn', each: 0.4 },
      { id: 'close', text: 'Do the bleed screw up: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'spanner' },
    ],
  },
  pumpOut: {
    name: 'Pump out the tank and carb',
    steps: [
      { id: 'cap', text: 'Take the tank cap off', kind: 'press' },
      { id: 'pump', text: 'Draw the wrong fuel out into a can with the hand pump', kind: 'hold', need: 1.5 },
      { id: 'bowl', text: "Undo the bowl's drain screw and let the rest run out", kind: 'hold', need: 0.6, tool: 'screwdriver' },
      { id: 'shut', text: 'Do the drain screw up: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'screwdriver' },
      { id: 'capOn', text: 'Tank cap back on', kind: 'press' },
    ],
  },
  water: {
    name: 'Drain the water at the tap',
    steps: [
      { id: 'tray', text: 'Put a tray under the sediment bowl', kind: 'press' },
      { id: 'open', text: 'Open the drain screw under the bowl: let it run until the fuel comes clean', kind: 'hold', need: 1.2, tool: 'screwdriver' },
      { id: 'shut', text: 'Do the drain screw up: snug, not tight', kind: 'hold', need: 0.4, limit: 1, tool: 'screwdriver' },
    ],
  },
};

/** Whether `kind` is one of these jobs. */
export function isFuelAirKind(kind: string): boolean {
  return FUEL_AIR_KINDS.includes(kind);
}

/**
 * What works the lift pump's lever as the bleed job's `pump` step clicks round (benchJobs.js BenchJob): each click a stroke of `stroke`
 * seconds' worth of the old held lever (bleeding.js), saying 'moved' while there is air to push out, and 'end' once it runs clear or there
 * is nothing in the tank to push (`empty` is told once). `reading` is the line in words for the guide.
 */
export function bleedTurner(quad: BleedQuad, stroke: number, empty: () => void = () => {}): Turner & { reading(): string } {
  let told = false;
  return {
    click: () => {
      if (quad.fuel.airLock <= 0) return 'end';
      if (!quad.bleed(stroke)) {
        if (!told) empty();
        told = true;
        return 'end';
      }
      return 'moved';
    },
    reading: () => `The fuel line: ${airText(quad.fuel.airLock)}`,
  };
}

/** What a finished job left (benchJobs.js finishJob), on `target` ({ engine, fuel }), in words. */
export function finishFuelAirJob(job: FinishedJob, { engine, fuel }: Partial<Pick<JobTarget, 'engine' | 'fuel'>>, P: { bleedStripAir: number }): string {
  const stripped = job.flaws.some((f) => f.how === 'stripped' || f.how === 'over');
  if (job.kind === 'bleed') {
    // Bled from the menu or by a girl, the lever is worked to the end; by hand, it went as far as you worked it (bleedTurner).
    if (!job.turner && fuel && fuel.litres > 0) fuel.airLock = 0;
    if (stripped && fuel) fuel.airLock = Math.max(fuel.airLock, P.bleedStripAir); // a stripped bleed screw lets air back in
    if (stripped) return 'It has drawn some air back in past the bleed screw: it wants bleeding again';
    if (fuel && fuel.litres <= 0) return 'Nothing in the tank to push through: put some red diesel in first';
    return fuel && fuel.airLock > 0 ? `Not all the air is out: ${airText(fuel.airLock)}` : 'Bled: fuel right through to the injectors';
  }
  if (job.kind === 'pumpOut') {
    if (engine) engine.dieselSoak = 0;
    const lost = fuel?.drain ? fuel.drain() : 0;
    const p: { runsOnDiesel?: boolean } = engine?.params ?? {};
    const what = p.runsOnDiesel ? `Tank pumped out and the filter drained: ${lost.toFixed(1)} L gone. It needs red diesel` : hasCarb(p) ? `Tank pumped out and the bowl drained: ${lost.toFixed(1)} L gone` : `Tank pumped out: ${lost.toFixed(1)} L gone`;
    return what; // a stripped drain screw is said by its own words as it goes (handJob.js `strip`)
  }
  if (job.kind === 'water') {
    const lost = fuel?.drainSediment ? fuel.drainSediment() : 0;
    return `Drained at the tap: the water has run out with ${lost.toFixed(1)} L of fuel`;
  }
  return job.def.name;
}
