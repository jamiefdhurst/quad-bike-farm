// Clearing the snow (#1890, from game.ts's line for farmJobs.updateSnowJob): world/farmJobsHost.js ticks the job off once enough of the yard and
// the drive is clear, while the job is dealt. The host is made after the feature list is set up (with the farm's jobs), so the feature finds
// it on the game each frame. Tested on a stand-in game in tests/animalFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface SnowWork { updateSnowJob(dt: number): void }
const isSnowWork = (x: unknown): x is SnowWork => typeof x === 'object' && x !== null && 'updateSnowJob' in x;

// On the feature list (src/features.ts): while there is a snow job.
export const snowJobFeature = defineFeature({
  name: 'updateSnowJob',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'event',
  when: (g) => 'snowJob' in g && !!g.snowJob,
  needs: ['farmJobs', 'snowJob'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!('farmJobs' in game) || !isSnowWork(game.farmJobs)) throw new Error('updateSnowJob needs the farm jobs');
    game.farmJobs.updateSnowJob(frame.dt);
  },
});
