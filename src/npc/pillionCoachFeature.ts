// A girl coaching the other (#1890, from game.ts's updatePillionCoach): one on the back of a quad the other is driving coaches her, and it
// teaches by the same rules as yours (pillionCoach.js, pillionCoachLines.js). What coaching does stays on the game (applyCoaching), as your
// own coaching from the wheel uses it. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { PillionCoach, PILLION_COACH_PARAM_RANGES } from './pillionCoach.ts';
import type { CarGirl } from './carGame.ts';

interface CoachGirl extends CarGirl {
  seatKind?: string | null;
  drive?: { done?: boolean, phase?: string, coachable(): string[] } | null;
}
interface Share { coach: string; driver: string; moments: string[] }
interface PillionCoachGame {
  companions: CoachGirl[];
  pillionCoach: { p: PillionCoach['p'], update(dt: number, share: Share | null): { key: string }[] };
  applyCoaching(c: CoachGirl, key: string, byYou: boolean): void;
}
const isPillionCoachGame = (g: object): g is PillionCoachGame => ['companions', 'pillionCoach', 'applyCoaching'].every((n) => n in g);

export function updatePillionCoach(game: PillionCoachGame, dt: number): void {
  const { companions } = game;
  let share: (Share & { from: CoachGirl, to: CoachGirl }) | null = null;
  for (const driver of companions) {
    if (!driver.fsm.is('driving') || !driver.drive || driver.drive.done || driver.drive.phase === 'stop') continue;
    const coach = companions.find((o) => o !== driver && o.quad === driver.quad && o.fsm.is('seated') && o.seatKind === 'pillion');
    if (coach) share = { coach: coach.character.id, driver: driver.character.id, moments: driver.drive.coachable(), from: coach, to: driver };
    break; // only the first girl driving is looked at
  }
  for (const e of game.pillionCoach.update(dt, share)) {
    if (!share) break;
    share.from.voice.say(`coachGive_${e.key}`, { force: true });
    game.applyCoaching(share.to, e.key, false);
  }
}

// On the feature list (src/features.ts): every frame.
export const pillionCoachFeature = defineFeature({
  name: 'updatePillionCoach',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'talk',
  needs: ['applyCoaching', 'companions', 'pillionCoach'],
  setup: (game) => {
    if (!isPillionCoachGame(game)) throw new Error('updatePillionCoach needs the girls and their coaching');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsAndYou, 'Girls coaching each other', game.pillionCoach.p, PILLION_COACH_PARAM_RANGES)],
  update: (game, frame) => updatePillionCoach(game, frame.dt),
});
