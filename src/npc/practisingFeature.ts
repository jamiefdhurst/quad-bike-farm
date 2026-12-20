// Practising the clutch (#1890, from game.ts): a girl sat on a parked manual working at the bite point, and what her hands do to it
// (practising.js). Sending her to one stays on the game (sendToPractise, handlePractiseGo), as the girls' chooser and the panel do it too, and so
// do the quads being practised on (game.practiseQuads), which they fill. Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { PRACTISING_PARAM_RANGES } from './practising.ts';
import { girlOf, isRiddenUnit, type HabitGirl, type Point } from './habitGame.ts';

interface PractiseQuad {
  engine: {
    isRunning: boolean;
    temperature: number;
    params: { warmLightThreshold: number };
    stall(why: string): void;
    setIgnition(on: boolean): void;
  };
  helperThrottle: number;
  helperStarter: boolean;
  choke: number;
  practising: boolean;
}
interface PractiseGirl extends HabitGirl {
  fsm: { is(...states: string[]): boolean; transition(state: string): void };
}
interface PractiseEvent { type: string; girl: string; keyOff?: boolean }
interface PractiseGame {
  companions: PractiseGirl[];
  practising: {
    p: { gainScale: number };
    has(id: string): boolean;
    sitting(id: string): boolean;
    controls(id: string): { throttle: number, starter: boolean, choke: number };
    update(dt: number, ctx: object): PractiseEvent[];
  };
  practiseQuads: Map<string, PractiseQuad>;
  skills: { level(id: string, skill: string): number; practice(id: string, skill: string, scale: number): void };
  player: { position: Point };
}
const isPractiseGame = (g: object): g is PractiseGame => ['companions', 'practising', 'practiseQuads', 'skills', 'player'].every((n) => n in g);

const LINES: Record<string, string> = {
  stall: 'practiseStall', bite: 'practiseBite', chokeOff: 'practiseChoke', chokeLate: 'practiseChokeLate', gaveUp: 'practiseGiveUp', slow: 'practiseSlow',
};

export class PractiseWatch {
  game: PractiseGame;

  constructor(game: PractiseGame) {
    this.game = game;
  }

  update(dt: number, ridden: { quad: unknown } | null): void {
    const { companions, practising: w, practiseQuads, skills, player } = this.game;
    const girls = companions.filter((c) => w.has(c.character.id)).map((c) => {
      const id = c.character.id;
      const q = practiseQuads.get(id);
      return {
        id,
        sat: !!q && c.fsm.is('seated') && c.quad === q && c.seatKind === 'pillion',
        running: !!q && q.engine.isRunning,
        cold: !!q && q.engine.temperature < q.engine.params.warmLightThreshold,
        level: { starting: skills.level(id, 'starting'), choke: skills.level(id, 'choke') },
        youDistance: c.root.position.distanceTo(player.position),
        youOn: !!ridden && ridden.quad === q,
      };
    });
    for (const e of w.update(dt, { girls })) {
      const c = girlOf(companions, e.girl);
      const q = practiseQuads.get(e.girl);
      const say = (key: string, chance = 1): unknown => c?.voice.say(key, { force: chance >= 1, urgent: true, chance });
      if (e.type === 'stall') q?.engine.stall('practice');
      else if (e.type === 'bite' || e.type === 'caught') skills.practice(e.girl, 'starting', w.p.gainScale);
      else if (e.type === 'chokeOff') skills.practice(e.girl, 'choke', w.p.gainScale);
      const line = LINES[e.type];
      if (line) say(line, e.type === 'bite' || e.type === 'chokeOff' ? 0.5 : 1);
      if (e.type === 'off') {
        if (e.keyOff) q?.engine.setIgnition(false);
        c?.fsm.transition('dismounting');
      }
      if (e.type === 'off' || e.type === 'lost') {
        if (q) {
          q.helperThrottle = 0;
          q.choke = 0;
          q.helperStarter = false;
          q.practising = false;
        }
        practiseQuads.delete(e.girl);
      }
    }
    // Her hands on it while she is at it.
    for (const [id, q] of practiseQuads) {
      const sitting = w.sitting(id);
      q.practising = sitting; // (the girls don't mind a stall they caused: companionVoice.watchEngines)
      if (!sitting) continue;
      const h = w.controls(id);
      q.helperThrottle = h.throttle;
      q.helperStarter = h.starter;
      q.choke = h.choke;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const practisingFeature = defineFeature({
  name: 'updatePractising',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'sound',
  needs: ['companions', 'player', 'practiseQuads', 'practising', 'skills'],
  setup: (game) => {
    if (!isPractiseGame(game)) throw new Error('updatePractising needs the girls, the practising and their skills');
    return new PractiseWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Practising the clutch', host.game.practising.p, PRACTISING_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, isRiddenUnit(frame.ridden) ? frame.ridden : null),
});
