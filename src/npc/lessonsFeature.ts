// Driving lessons (#1890, from game.ts's updateLessons): a girl on the back of the manual quad you are driving teaching you, each drill judged on
// what the drivetrain is doing now (lessons.ts). Who can teach you and what each event means stay on the game (lessonGirls, handleLessonEvent),
// as her wheel offers a lesson and the panel starts one. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { Lessons, LESSON_PARAM_RANGES, type DriveSample } from './lessons.ts';

interface ManualQuad {
  manual?: boolean;
  drivetrain: { gear: number, pedal: number, clutch: number };
  throttle: number;
  forwardSpeed: number;
  climb: number;
  engine: { isRunning: boolean, rpm: number, params: { idleRpmWarm: number, maxRpm: number } };
}
interface Ridden { quad: ManualQuad }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r;
interface LessonsGame {
  lessons: Lessons;
  lessonGirls(ridden: object | null): string[];
  handleLessonEvent(e: object): void;
}
const isLessonsGame = (g: object): g is LessonsGame => ['lessons', 'lessonGirls', 'handleLessonEvent'].every((n) => n in g);

/** What the drivetrain of the manual you ride is doing now, for a lesson to judge, or null on anything else. */
export function lessonSample(ridden: object | null): DriveSample | null {
  const q = isRidden(ridden) ? ridden.quad : null;
  if (!q?.manual) return null;
  const d = q.drivetrain;
  const ip = q.engine.params;
  return {
    running: q.engine.isRunning,
    gear: d.gear,
    pedal: d.pedal,
    clutch: d.clutch,
    throttle: q.throttle,
    speed: q.forwardSpeed,
    climb: q.climb,
    revs: Math.max(0, (q.engine.rpm - ip.idleRpmWarm) / (ip.maxRpm - ip.idleRpmWarm)),
  };
}

export function updateLessons(game: LessonsGame, dt: number, ridden: object | null): void {
  for (const e of game.lessons.update(dt, { girls: game.lessonGirls(ridden), sample: lessonSample(ridden) })) game.handleLessonEvent(e);
}

// On the feature list (src/features.ts): every frame.
export const lessonsFeature = defineFeature({
  name: 'updateLessons',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'event',
  needs: ['handleLessonEvent', 'lessonGirls', 'lessons'],
  setup: (game) => {
    if (!isLessonsGame(game)) throw new Error('updateLessons needs the lessons and who can teach you');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsAndYou, 'Driving lessons', game.lessons.p, LESSON_PARAM_RANGES)],
  update: (game, frame) => updateLessons(game, frame.dt, frame.ridden),
});
