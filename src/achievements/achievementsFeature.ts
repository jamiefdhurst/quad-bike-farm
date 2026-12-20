// The bucket list as a feature (#1890, from game.ts): each frame what you and the vehicles are doing is taken from the game
// (achievements/snapshot.ts, which reads the game whole) and the bucket list ticks off what it shows (achievements/achievements.ts). Tested on
// a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { achievementSnapshot, type SnapshotGame } from './snapshot.ts';
import type { Snapshot } from './achievements.ts';

interface AchievementsGame extends SnapshotGame {
  achievements: { update(dt: number, snapshot: Snapshot): void };
}
const isAchievementsGame = (g: object): g is AchievementsGame => 'achievements' in g;

const achievements = (g: AchievementsGame, dt: number, ridden: object | null): void => {
  g.achievements.update(dt, achievementSnapshot(g, ridden));
};

// On the feature list (src/features.ts): every frame, first of the HUD's.
export const achievementsFeature = defineFeature({
  name: 'updateAchievements',
  stage: 'hud: bucket list',
  tier: 'every',
  why: 'event',
  needs: ['achievements'],
  setup: (game) => {
    if (!isAchievementsGame(game)) throw new Error('updateAchievements needs the bucket list');
    return game;
  },
  update: (game, frame) => achievements(game, frame.dt, frame.ridden),
});
