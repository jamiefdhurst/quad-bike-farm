// How much mud a quad is carrying. Pure logic, no Three.
//
// Every wheel in mud throws it about in proportion to how fast the tyre is
// turning over the ground (speed plus wheelspin). The tyres coat in seconds,
// the bodywork over a few laps, and puddles splash it on quickly. Rolling on
// grass slowly cleans the tyres; the bodywork keeps its mud, drying lighter.

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How much mud a vehicle carries, each 0..1: on the bodywork, on the tyres, how wet it is and how freshly washed. */
export interface MudState { body: number; wheels: number; wet: number; washed?: number }

/** One wheel this step: on the ground, the mud and the puddle under it, and whether the engine drives it. */
export interface MudWheel { contact: boolean; mud: number; puddle: number; driven?: boolean }

/** The rates the mud builds, cleans and dries at (quadMud.ts DEFAULT_MUD_PARAMS). */
export interface MudRates {
  washRate: number;
  wheelBuildRate: number;
  puddleSplashRate: number;
  tyreCleanRate: number;
  bodyBuildRate: number;
  dryTime: number;
  washDryTime: number;
}

export function createMudState(): MudState & { washed: number } {
  return { body: 0, wheels: 0, wet: 0, washed: 0 };
}

/**
 * Hosing it down: mud comes off the wheels quickest and the bodywork steadily,
 * what's left is wet, and the paint is left wet and shiny (`washed`, drying off
 * in updateMudBuildUp). `aim` (0..1) is how squarely you're spraying it.
 */
export function washMud(state: MudState, dt: number, p: Pick<MudRates, 'washRate'>, aim = 1): void {
  state.body = clamp01(state.body - p.washRate * aim * dt);
  state.wheels = clamp01(state.wheels - p.washRate * 1.6 * aim * dt);
  state.wet = 1;
  state.washed = 1;
}

/**
 * `state` { body, wheels, wet }, each 0..1, updated in place; `wheels` per wheel { contact, mud, puddle, driven }; `speed` ground speed, m/s;
 * `spinSlip` the driven tyres' surface speed over the ground, m/s; `p` the mud params.
 */
export function updateMudBuildUp<S extends MudState>(state: S, dt: number, wheels: readonly MudWheel[], speed: number, spinSlip: number, p: MudRates): S {
  let thrown = 0;
  let splash = 0;
  let onGrass = 0;
  const roll = Math.min(speed, 14);
  for (const w of wheels) {
    if (!w.contact) continue;
    const mud = Math.max(w.mud, w.puddle);
    thrown += mud * (roll + (w.driven ? spinSlip : 0));
    splash += w.puddle * roll;
    onGrass += (1 - mud) * roll;
  }
  const n = wheels.length || 1;
  thrown /= n;
  splash /= n;
  onGrass /= n;

  state.wheels += (1 - state.wheels) * Math.min(1, (thrown * p.wheelBuildRate + splash * p.puddleSplashRate) * dt);
  state.wheels -= state.wheels * Math.min(1, onGrass * p.tyreCleanRate * dt);
  state.body += (1 - state.body) * Math.min(1, (thrown * p.bodyBuildRate + splash * p.puddleSplashRate) * dt);
  // Fresh mud is wet; it dries over a few minutes.
  const fresh = thrown + splash * 4;
  state.wet = Math.min(1, Math.max(0, state.wet - dt / p.dryTime) + fresh * 0.25 * dt);
  state.body = clamp01(state.body);
  state.wheels = clamp01(state.wheels);
  state.wet = clamp01(state.wet);
  state.washed = clamp01((state.washed ?? 0) - dt / p.washDryTime);
  return state;
}
