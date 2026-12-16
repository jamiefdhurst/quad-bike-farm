// A burnt leg on the exhaust: swinging a leg over a quad's hot silencer. The quads' pipes run down the right (-x), and she
// normally gets off on the left; Jess sometimes swings off the wrong side without looking, and catches her calf if the pipe is
// hot. Amy always gets off the other side. Pure logic: the companion says what the quad is like, this says which side and
// whether it burns. Tunables live in her companion params (companionParams.ts).

import type { CompanionParams } from './companionParams.ts';

/** Which side (+1 left, -1 right) the quad's exhaust is on, or 0 for one she can't catch her leg on (a cab, a tractor, a car). */
/** What a vehicle says about its exhaust: the kinds with none to catch a leg on, and the side it runs down. */
export interface ExhaustQuad {
  tractor?: unknown, landRover?: unknown, utv?: unknown, car?: unknown, driverStand?: unknown, exhaustSide?: number,
}

/** The heat an engine holds, 0..1 each. */
export interface HotEngine { heat?: number, soak?: number }

export function exhaustSideOf(quad: ExhaustQuad | null | undefined): number {
  if (!quad || quad.tractor || quad.landRover || quad.utv || quad.car || quad.driverStand) return 0;
  return quad.exhaustSide ?? -1;
}

/** How hot the pipe is, 0..1: the engine's heat or the heat held in its metal, but only while it is running or has just stopped. */
export function pipeHeat(engine: HotEngine | null | undefined): number {
  if (!engine) return 0;
  return Math.max(0, Math.min(1, Math.max(engine.heat ?? 0, engine.soak ?? 0)));
}

/** The side she gets off: `side` (already chosen) unless she is the sort who swings off the exhaust side. */
export function dismountSideFor(
  { side, exhaustSide, p, random = Math.random }: { side: number, exhaustSide: number, p: Pick<CompanionParams, 'exhaustSideChance'>, random?: () => number },
): number {
  if (!exhaustSide || side === exhaustSide) return side;
  return random() < p.exhaustSideChance ? exhaustSide : side;
}

/** Whether her leg catches the pipe as she gets off on `side`. A forced one always does. */
export function burns({ side, exhaustSide, heat, p, forced = false, random = Math.random }: {
  side: number, exhaustSide: number, heat: number, p: Pick<CompanionParams, 'burnFrom' | 'burnChance'>, forced?: boolean, random?: () => number,
}): boolean {
  if (!exhaustSide || side !== exhaustSide) return false;
  if (forced) return true;
  if (heat < p.burnFrom) return false;
  return random() < p.burnChance * Math.min(1, (heat - p.burnFrom) / Math.max(0.01, 1 - p.burnFrom) + 0.4);
}
