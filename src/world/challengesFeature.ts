// The challenges on the chalkboard, each frame (#1890, from game.ts's updateChallenges): which quads have run today, the cold-start clock, and
// whether your hill climb is staying clean (challenges.js). Starting and judging them stays on the game (startColdStart, judgeLineUp), as the
// board, the panel and the console do that. Tested on a stand-in game in tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface ChallengeUnit { id: string; engine: { isRunning: boolean } }
interface ChallengeGame {
  girlUnits: ChallengeUnit[];
  /** ids of the quads whose engine has run since this day began: the rest are cold */
  ranToday: Set<string>;
  coldRun: { active: boolean, time: number, left: Set<string>, update(dt: number, running: string[]): string | null | undefined };
  hillClimb: { runs: Record<string, { state?: string } | undefined> };
  cleanWatch: { update(o: { running: boolean, tipped: boolean }): void };
  hud: { toast(text: string, seconds?: number): void };
  finishChallenge(kind: string, value: number): object;
}
const isChallengeGame = (g: object): g is ChallengeGame => ['girlUnits', 'ranToday', 'coldRun', 'hillClimb', 'cleanWatch', 'hud', 'finishChallenge'].every((n) => n in g);
interface Ridden { quad: { isTipped?: boolean, engine: { isRunning: boolean } } }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r;

export class ChallengeWatch {
  game: ChallengeGame;

  constructor(game: ChallengeGame) {
    this.game = game;
  }

  update(dt: number, ridden: Ridden | null): void {
    const g = this.game;
    for (const u of g.girlUnits) if (u.engine.isRunning) g.ranToday.add(u.id);
    if (g.coldRun.active) {
      const verdict = g.coldRun.update(dt, g.girlUnits.filter((u) => u.engine.isRunning).map((u) => u.id));
      if (verdict === 'done') g.finishChallenge('coldStart', g.coldRun.time);
      else if (verdict === 'out') g.hud.toast(`Cold start: out of time, ${g.coldRun.left.size} still to start`, 4);
    }
    if (g.hillClimb.runs.you?.state === 'running') {
      const q = ridden?.quad;
      g.cleanWatch.update({ running: !!q?.engine.isRunning, tipped: !!q?.isTipped });
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const challengesFeature = defineFeature({
  name: 'updateChallenges',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'timer',
  needs: ['cleanWatch', 'coldRun', 'finishChallenge', 'girlUnits', 'hillClimb', 'hud', 'ranToday'],
  setup: (game) => {
    if (!isChallengeGame(game)) throw new Error('updateChallenges needs the quads, the cold-start clock and the clean-climb watch');
    return new ChallengeWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
