// Your asking (#1890, from game.ts): while you have asked the girls for a race, a drag run, the hill climb or the cones, a girl is sent for the
// climb or the cones, and the ask ends when they have set off, or after ASK_PATIENCE seconds with the reason (asking.js). Asking and what would
// stop it stay on the game (askGirls, askNow, game.asking and game.lastAsk), as the wheel, the panel, the console and the contests reach them.
// Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';
import { ASK_PATIENCE, askLine } from './asking.ts';
import type { Hud } from './contestGame.ts';

interface Ask { kind: string; age: number; tried: number }
interface Contest { active: boolean; forced: boolean }
interface Offered extends Contest {
  offers(ctx: object): object[];
  take(offer: object): object;
}
interface AskGame {
  asking: Ask | null;
  lastAsk: string | null;
  race: Contest;
  drag: Contest;
  coneCourse: Offered;
  hillClimb: Offered;
  hud: Hud;
  seed: number;
  climbContext(ridden: object | null, kind: string): object;
  startConeCourse(o: object): void;
  startHillClimb(o: object): void;
  askNow(kind: string, ridden: object | null): string[];
}
const isAskGame = (g: object): g is AskGame =>
  ['asking', 'race', 'drag', 'coneCourse', 'hillClimb', 'hud', 'seed', 'climbContext', 'startConeCourse', 'startHillClimb', 'askNow'].every((n) => n in g);

export class AskWatch {
  game: AskGame;
  /** which offer the climb or the cones takes, from the game's seed (it was Math.random in game.ts) */
  random: () => number;

  constructor(game: AskGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0xa5c4);
  }

  update(dt: number, ridden: object | null): void {
    const g = this.game;
    const a = g.asking;
    if (!a) return;
    a.age += dt;
    const climbing = a.kind === 'climb' || a.kind === 'cones';
    const module = a.kind === 'race' ? g.race : a.kind === 'drag' ? g.drag : a.kind === 'cones' ? g.coneCourse : g.hillClimb;
    if (climbing && module.forced && (a.tried -= dt) <= 0) {
      a.tried = 0.5;
      const sends = a.kind === 'cones' ? g.coneCourse : g.hillClimb;
      const offers = sends.offers(g.climbContext(ridden, a.kind));
      if (offers.length) {
        const o = sends.take(offers[Math.floor(this.random() * offers.length)]);
        if (a.kind === 'cones') g.startConeCourse(o);
        else g.startHillClimb(o);
      }
    }
    if (module.active) {
      g.asking = null; // they are off
      return;
    }
    if (!module.forced) return void (g.asking = null); // the module let it go (you got off, say)
    if (a.age < ASK_PATIENCE) return;
    module.forced = false;
    g.asking = null;
    const problems = g.askNow(a.kind, ridden);
    const why = askLine(a.kind, problems.length ? problems : ['they could not get going']);
    g.lastAsk = why;
    g.hud.toast(why, 5);
  }
}

// On the feature list (src/features.ts): every frame.
export const askFeature = defineFeature({
  name: 'updateAsk',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'timer',
  needs: ['askNow', 'asking', 'climbContext', 'coneCourse', 'drag', 'hillClimb', 'hud', 'race', 'seed', 'startConeCourse', 'startHillClimb'],
  setup: (game) => {
    if (!isAskGame(game)) throw new Error('updateAsk needs your asking and the contests it starts');
    return new AskWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
