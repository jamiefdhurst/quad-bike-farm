// What a girl on foot reads of the ground and the air (companionGait.js, #190), built over the live game: the surfaces under her (the
// footsteps' sampler), the slope along her heading, how wet and frosty it is and whether she's under a roof; the track's puddles and the
// yard's standing water once it's wet; the wind; and the tuning both girls share. Everything is read when asked, as the weather and
// the wind are made after it.
import { createSurfaceSampler, type SurfaceWorld, type SurfaceShares } from '../audio/rideEvents.ts';
import { puddleSpots } from '../world/yardGround.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { DEFAULT_GAIT_PARAMS, GAIT_PARAM_RANGES } from './groundGait.ts';
import { makeClimbParams } from './companionClimbing.ts';
import { DEFAULT_CONTROL_HANDS_PARAMS, CONTROL_HANDS_PARAM_RANGES } from './controlHands.ts';

const AHEAD = 0.5; // metres ahead she reads the slope over

/** A puddle on the ground: where, and how far its water reaches. */
interface Puddle { x: number, z: number, r?: number }

/** The game as the ground under her is read: the world's heights, surfaces, roofs and puddles, the weather and the wind. */
export interface GroundGame {
  world: SurfaceWorld & {
    heightAt(x: number, z: number): number;
    covered?(x: number, z: number): boolean;
    heights?: { puddles?: Puddle[] } | null;
    layout: SurfaceWorld['layout'] & { puddleRadius?: number };
  };
  weather?: { wet?: number, frost?: number } | null;
  wind?: unknown;
}

/** What she reads of the ground at a point. */
export interface GroundHere { shares: SurfaceShares, grade: number, wet: number, frost: number, covered: boolean }

/** The ground in her walk, built once for both girls: its tuning, and what she reads of the ground, the puddles and the wind. */
export interface GirlGround {
  params: typeof DEFAULT_GAIT_PARAMS;
  climb: ReturnType<typeof makeClimbParams>;
  controls: typeof DEFAULT_CONTROL_HANDS_PARAMS;
  at(x: number, z: number, heading: number): GroundHere;
  puddles(): Puddle[];
  readonly water: number;
  wind: () => unknown;
}

export function makeGirlGround(game: GroundGame): GirlGround {
  const params = { ...DEFAULT_GAIT_PARAMS };
  registerTuning(TUNE.girlsMoving, 'Her walk on the ground', params, GAIT_PARAM_RANGES);
  let surfaceAt: ((x: number, z: number) => SurfaceShares) | null = null;
  let yardPuddles: Puddle[] | null = null;
  let wetList: Puddle[] | null = null; // the track's and the yard's together, made once
  const height = (x: number, z: number) => game.world.heightAt(x, z);
  const climb = makeClimbParams(); // going over a shut gate on foot, shared the same way (companionClimbing.js, #191)
  const controls = { ...DEFAULT_CONTROL_HANDS_PARAMS }; // her hands and feet on a quad's controls, kept here so game.js needn't grow (#193)
  registerTuning(TUNE.girlsMoving, 'Hands on the controls', controls, CONTROL_HANDS_PARAM_RANGES);
  return {
    params,
    climb,
    controls,
    at(x: number, z: number, heading: number) {
      surfaceAt ??= createSurfaceSampler(game.world);
      const grade = (height(x + Math.sin(heading) * AHEAD, z + Math.cos(heading) * AHEAD) - height(x, z)) / AHEAD;
      return { shares: surfaceAt(x, z), grade, wet: game.weather?.wet ?? 0, frost: game.weather?.frost ?? 0, covered: !!game.world.covered?.(x, z) };
    },
    // The track's puddles, always there, and the yard's standing water once the ground is wet enough for it to show (world/yardKit.ts).
    puddles() {
      const track = game.world.heights?.puddles ?? [];
      if ((game.weather?.wet ?? 0) < 0.35) return track;
      const yard = (yardPuddles ??= puddleSpots(game.world.layout).map((q: { x: number, z: number, rx: number, rz: number }) => ({ x: q.x, z: q.z, r: Math.max(q.rx, q.rz) })));
      return (wetList ??= [...track, ...yard]);
    },
    get water() {
      return 0.8 * (game.world.layout?.puddleRadius ?? 1.7); // the water's edge in the hollow (audio/rideEvents.ts)
    },
    wind: () => game.wind,
  };
}
