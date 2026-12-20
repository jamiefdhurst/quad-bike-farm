// The bell's recall (#1890, from game.ts): once you have rung it, the girls are kept at it until each is stood by the barn doors (a girl mid-
// change gets another nudge), or two minutes have gone. Ringing it and where they stand stay on the game (ringBell, recallGirls, recallArrived),
// as the bell, the panel and the console do it, and so does the recall itself (game.recalling), which the contests and the chooser read. Tested
// on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import type { HabitGirl, Point } from './habitGame.ts';

interface Spot { point: Point; facing: number }
export interface Recall { left: number; spots: Spot[]; said: boolean; nudge?: number }
interface RecallGirl extends HabitGirl {
  recall(point: Point, facing: number): void;
}
interface RecallGame {
  companions: RecallGirl[];
  /** set only once the bell has been rung */
  recalling?: Recall | null;
  recallArrived(c: RecallGirl, spot: Spot): boolean;
  leaveRides(c: RecallGirl): void;
}
const isRecallGame = (g: object): g is RecallGame => ['companions', 'recallArrived', 'leaveRides'].every((n) => n in g);

export class RecallWatch {
  game: RecallGame;

  constructor(game: RecallGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    const r = g.recalling;
    if (!r) return;
    r.left -= dt;
    r.nudge = (r.nudge ?? 0) - dt;
    const nudge = r.nudge;
    let waiting = false;
    g.companions.forEach((c, i) => {
      if (g.recallArrived(c, r.spots[i])) return;
      waiting = true;
      if (nudge <= 0) {
        g.leaveRides(c);
        c.recall(r.spots[i].point, r.spots[i].facing);
      }
    });
    if (r.nudge <= 0) {
      r.nudge = 0.7;
      if (!r.said) {
        r.said = true;
        for (const c of g.companions) c.voice.say('recalled', { force: true });
      }
    }
    if (!waiting || r.left <= 0) g.recalling = null;
  }
}

// On the feature list (src/features.ts): every frame.
export const recallFeature = defineFeature({
  name: 'updateRecall',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'timer',
  needs: ['companions', 'leaveRides', 'recallArrived', 'recalling'],
  setup: (game) => {
    if (!isRecallGame(game)) throw new Error('updateRecall needs the girls and the bell\'s recall');
    return new RecallWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
