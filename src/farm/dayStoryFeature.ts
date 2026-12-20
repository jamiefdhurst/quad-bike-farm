// What the day's story is told from, as a feature (#1890, from game.ts): each quad seen seizing today goes in the story on the card, once
// (farm/dayStory.ts). The day's events are made after the list is set up, so the game is checked on the first frame. Tested on a stand-in
// game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';
import { shortName } from '../workshop/logbook.ts';

interface StoryUnit {
  name: string;
  engine?: { seized?: boolean } | null;
}
interface DayStoryGame {
  units: StoryUnit[];
  dayEvents: { add(kind: string, data: object): void };
}
const isDayStoryGame = (g: object): g is DayStoryGame => 'units' in g && 'dayEvents' in g;

export class SeizedWatch {
  late: LateGame<DayStoryGame>;
  /** whether the first look has been: it only notes what was already seized when the day loaded (a kept farm's engines are restored by then) */
  primed: boolean;
  /** quads already seen seized, so the story tells each once */
  seen: Set<StoryUnit>;

  constructor(game: object) {
    this.late = new LateGame(game, isDayStoryGame, 'updateDayStory needs the vehicles and the day\'s events');
    this.primed = false;
    this.seen = new Set();
  }
}

const dayStory = (g: DayStoryGame, w: SeizedWatch): void => {
  const primed = w.primed;
  w.primed = true;
  for (const u of g.units) {
    const seized = !!u.engine?.seized;
    if (primed && seized && !w.seen.has(u)) g.dayEvents.add('seized', { quad: shortName(u.name) });
    if (seized) w.seen.add(u);
    else w.seen.delete(u);
  }
};

// On the feature list (src/features.ts): every frame, after the bucket list.
export const dayStoryFeature = defineFeature({
  name: 'updateDayStory',
  stage: 'hud: bucket list',
  tier: 'half',
  why: 'story',
  needs: ['dayEvents', 'units'],
  setup: (game) => new SeizedWatch(game),
  update: (w) => dayStory(w.late.get(), w),
});
