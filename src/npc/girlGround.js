// What a girl on foot reads of the ground and the air (companionGait.js, #190), built over the live game: the surfaces under her (the
// footsteps' sampler), the slope along her heading, how wet and frosty it is and whether she's under a roof; the track's puddles and the
// yard's standing water once it's wet; the wind; and the tuning both girls share. Everything is read when asked, as the weather and
// the wind are made after it.
import { createSurfaceSampler } from '../audio/rideEvents.js';
import { puddleSpots } from '../world/yardGround.js';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { DEFAULT_GAIT_PARAMS, GAIT_PARAM_RANGES } from './groundGait.js';
import { makeClimbParams } from './companionClimbing.js';
import { DEFAULT_CONTROL_HANDS_PARAMS, CONTROL_HANDS_PARAM_RANGES } from './controlHands.js';

const AHEAD = 0.5; // metres ahead she reads the slope over

export function makeGirlGround(game) {
  const params = { ...DEFAULT_GAIT_PARAMS };
  registerTuning(TUNE.girlsMoving, 'Her walk on the ground', params, GAIT_PARAM_RANGES);
  let surfaceAt = null;
  let yardPuddles = null;
  let wetList = null; // the track's and the yard's together, made once
  const height = (x, z) => game.world.heightAt(x, z);
  const climb = makeClimbParams(); // going over a shut gate on foot, shared the same way (companionClimbing.js, #191)
  const controls = { ...DEFAULT_CONTROL_HANDS_PARAMS }; // her hands and feet on a quad's controls, kept here so game.js needn't grow (#193)
  registerTuning(TUNE.girlsMoving, 'Hands on the controls', controls, CONTROL_HANDS_PARAM_RANGES);
  return {
    params,
    climb,
    controls,
    at(x, z, heading) {
      surfaceAt ??= createSurfaceSampler(game.world);
      const grade = (height(x + Math.sin(heading) * AHEAD, z + Math.cos(heading) * AHEAD) - height(x, z)) / AHEAD;
      return { shares: surfaceAt(x, z), grade, wet: game.weather?.wet ?? 0, frost: game.weather?.frost ?? 0, covered: !!game.world.covered?.(x, z) };
    },
    // The track's puddles, always there, and the yard's standing water once the ground is wet enough for it to show (world/yardKit.js).
    puddles() {
      const track = game.world.heights?.puddles ?? [];
      if ((game.weather?.wet ?? 0) < 0.35) return track;
      yardPuddles ??= puddleSpots(game.world.layout).map((q) => ({ x: q.x, z: q.z, r: Math.max(q.rx, q.rz) }));
      return (wetList ??= [...track, ...yardPuddles]);
    },
    get water() {
      return 0.8 * (game.world.layout?.puddleRadius ?? 1.7); // the water's edge in the hollow (audio/rideEvents.js)
    },
    wind: () => game.wind,
  };
}
