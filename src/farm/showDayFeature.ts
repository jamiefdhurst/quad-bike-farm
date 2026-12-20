// The show (#1890, from game.ts): which quad you rode last, which the show judges (game.lastRiddenUnit), and a girl saying the show is today or
// tomorrow, once (showDay.ts). Judging it and the rosettes stay on the game, as calling it a day, the panel and the console reach them. Tested on
// a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { isShowEve, type FarmDate } from './showDay.ts';
import type { HabitGirl } from '../npc/habitGame.ts';

interface ShowGame {
  riddenUnit?: object | null;
  /** written here, read by the show's judging */
  lastRiddenUnit?: object | null;
  /** set once the game is first paused */
  paused?: boolean;
  farm: { seeded: boolean };
  /** set only by the panel and the console */
  showForced?: boolean;
  date: FarmDate;
  showParams: { showEveAfter: number };
  companions: HabitGirl[];
  hud: { toast(text: string, seconds?: number): void };
  isShowToday(): boolean;
}
const isShowGame = (g: object): g is ShowGame => ['farm', 'date', 'showParams', 'companions', 'hud', 'isShowToday'].every((n) => n in g);

export class ShowTalk {
  game: ShowGame;
  /** whether it has been said today */
  said = false;
  /** seconds of the day so far on show day or its eve */
  clock = 0;

  constructor(game: ShowGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    if (g.riddenUnit) g.lastRiddenUnit = g.riddenUnit;
    if (this.said || g.paused || (g.farm.seeded && !g.showForced)) return;
    const today = g.isShowToday();
    if (!today && !isShowEve(g.date)) return;
    this.clock += dt;
    if (this.clock < g.showParams.showEveAfter) return;
    const girl = g.companions.find((c) => c.availability().canRemark);
    if (!girl) return;
    this.said = true;
    girl.voice.say(today ? 'showToday' : 'showEve', { force: true });
    g.hud.toast(today ? 'It is the show today: the quad you last ride will be judged this evening' : 'The show is tomorrow: wash a quad, tidy it up and get it running sweet', 4);
  }
}

// On the feature list (src/features.ts): every frame.
export const showDayFeature = defineFeature({
  name: 'updateShowDay',
  stage: 'girls: village',
  tier: 'half',
  why: 'talk',
  needs: ['companions', 'date', 'farm', 'hud', 'isShowToday', 'paused', 'riddenUnit', 'showForced', 'showParams'],
  setup: (game) => {
    if (!isShowGame(game)) throw new Error('updateShowDay needs the girls, the date and the show\'s numbers');
    return new ShowTalk(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
