// The bucket list as a feature (#1890, from game.js): each frame what you and the vehicles are doing is taken from the game
// (achievements/snapshot.js, which reads the game whole) and the bucket list ticks off what it shows (achievements/achievements.js). Tested on
// a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { achievementSnapshot } from './snapshot.js';

interface AchievementsGame {
  achievements: { update(dt: number, snapshot: object): void };
}
const isAchievementsGame = (g: object): g is AchievementsGame => 'achievements' in g;

const achievements = (g: AchievementsGame, dt: number, ridden: object | null): void => {
  g.achievements.update(dt, achievementSnapshot(g, ridden));
};

// On the feature list (src/features.js): every frame, first of the HUD's.
export const achievementsFeature = defineFeature({
  name: 'updateAchievements',
  stage: 'hud: bucket list',
  needs: ['achievements'],
  setup: (game) => {
    if (!isAchievementsGame(game)) throw new Error('updateAchievements needs the bucket list');
    return game;
  },
  update: (game, frame) => achievements(game, frame.dt, frame.ridden),
});
