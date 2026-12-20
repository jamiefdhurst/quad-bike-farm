// The race round the track (#1890, from game.ts's updateRace): a racer who stops doing anything about it is out, and the race's own events are
// acted on (race.js). Its offers and events stay on the game (raceContext, handleRaceEvent), as the girls' chooser starts one too. Tested on a
// stand-in game in tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { aboutIt, byIdOf, type ContestGirl } from './contestGame.ts';

interface RaceGame {
  companions: ContestGirl[];
  race: {
    active: boolean;
    forced: boolean;
    phase: string;
    picks?: Record<string, string> | null;
    abort(id: string): void;
    update(dt: number, ctx: object): object[];
  };
  drag: { active: boolean };
  /** game.recalling is set only once the bell has been rung, so it is not asked for */
  recalling?: unknown;
  raceContext(ridden: object | null): object;
  handleRaceEvent(e: object): void;
}
const isRaceGame = (g: object): g is RaceGame => ['companions', 'race', 'drag', 'raceContext', 'handleRaceEvent'].every((n) => n in g);

export class RaceWatch {
  game: RaceGame;
  /** seconds each racer has been doing nothing about it */
  idle: Record<string, number> = {};

  constructor(game: RaceGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null): void {
    const { race, drag } = this.game;
    if (drag.active && !race.active) return; // one race at a time
    const byId = byIdOf(this.game.companions);
    // A racer who has stopped doing anything about it (told to do something else, say) is out, rather than holding it up.
    if (race.active && race.phase !== 'over') {
      for (const id of Object.keys(race.picks ?? {})) {
        const c = byId[id];
        if (!c) continue; // you
        this.idle[id] = aboutIt(c) ? 0 : (this.idle[id] ?? 0) + dt;
        if (this.idle[id] > 4) race.abort(id);
      }
    } else this.idle = {};
    for (const e of race.update(dt, this.game.raceContext(ridden))) this.game.handleRaceEvent(e);
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or a race is on or asked for, and the bell has not been rung.
export const raceFeature = defineFeature({
  name: 'updateRace',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'timer',
  when: (game, frame) => isRaceGame(game) && !game.recalling && (frame.auto || game.race.active || game.race.forced),
  needs: ['companions', 'drag', 'handleRaceEvent', 'race', 'raceContext', 'recalling'],
  setup: (game) => {
    if (!isRaceGame(game)) throw new Error('updateRace needs the girls and the race');
    return new RaceWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
