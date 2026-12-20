// The briefing (#1890, from game.ts): soon after the game loads, Amy reads out the day, a part at a time as the girls are free (briefing.js).
// What they say here they don't say again unprompted. Planning and starting it stay on the game (briefingPlan, startBriefing), as the panel and
// the console start it. Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { BRIEFING_PARAM_RANGES } from './briefing.ts';
import { girlOf, type HabitGirl } from './habitGame.ts';

interface Step { girl: string; key: string; quad?: string; agenda?: boolean }
interface BriefedGirl extends HabitGirl {
  voice: HabitGirl['voice'] & {
    floor: { left: number };
    sayQuad(key: string, quad: string, o?: object): unknown;
    weatherAt?: number;
    weatherSaid?: boolean;
    forecastSaid?: boolean;
  };
  agenda: { mention(): void };
}
interface BriefingGame {
  /** its numbers, `p`, are game.briefingParams */
  briefing: { p: object; steps: Step[] | null; due(dt: number): boolean; next(dt: number, quiet: boolean, can: (id: string) => boolean): Step | null };
  companions: BriefedGirl[];
  /** set once the game is first paused */
  paused?: boolean;
  /** set at the end of the first frame */
  firstFrameDone?: boolean;
  startBriefing(): void;
}
const isBriefingGame = (g: object): g is BriefingGame => ['briefing', 'companions', 'startBriefing'].every((n) => n in g);

export class BriefingWatch {
  game: BriefingGame;

  constructor(game: BriefingGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    const b = g.briefing;
    if (g.paused || (!b.steps && !g.firstFrameDone)) return;
    if (b.due(dt)) g.startBriefing();
    const quiet = g.companions.every((c) => c.voice.floor.left <= 0);
    const step = b.next(dt, quiet, (id) => !!girlOf(g.companions, id)?.availability().canRemark);
    if (!step) return;
    const c = girlOf(g.companions, step.girl);
    if (!c) return;
    if (step.quad) c.voice.sayQuad(step.key, step.quad, { force: true });
    else c.voice.say(step.key, { force: true, chance: 1 });
    if (step.agenda) c.agenda.mention();
    for (const o of g.companions) {
      o.voice.weatherAt ??= 0;
      o.voice.weatherSaid = true; // the briefing covered the weather, the board and the season's remark waits its turn
      o.voice.forecastSaid = true;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const briefingFeature = defineFeature({
  name: 'updateBriefing',
  stage: 'girls: village',
  tier: 'tenth',
  why: 'talk',
  needs: ['briefing', 'companions', 'firstFrameDone', 'paused', 'startBriefing'],
  setup: (game) => {
    if (!isBriefingGame(game)) throw new Error('updateBriefing needs the briefing and the girls');
    return new BriefingWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsAndYou, 'Briefing', host.game.briefing.p, BRIEFING_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
