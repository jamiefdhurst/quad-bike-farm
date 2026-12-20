// Doughnuts (#1890, from game.ts): a girl watching the other spin one says so, and now and then has a go herself (doughnuts.js); and ground a
// quad has torn up stays marked for a good while. Tested on a stand-in game in tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { byIdOf, type ContestGirl, type Later } from './contestGame.ts';

interface DoughnutQuad { churn: number }
interface DoughnutUnit {
  quad: DoughnutQuad;
  torn?: boolean;
  mud: { ruts: { uniforms: { uGrassLife: { value: number }, uGrassAlpha: { value: number } } } };
}
interface DoughnutGirl extends ContestGirl {
  ownsQuad(q: unknown): boolean;
  doughnutPlan(keen: number): object | null | false;
  requestDrive(q: unknown, o: object): unknown;
}
interface DoughnutGame {
  companions: DoughnutGirl[];
  doughnutWatch: { update(dt: number, ctx: object): { type: string, girl: string }[] };
  girlUnits: DoughnutUnit[];
  later: Later;
  freeToTake(c: DoughnutGirl, u: DoughnutUnit): boolean;
}
const isDoughnutGame = (g: object): g is DoughnutGame => ['companions', 'doughnutWatch', 'girlUnits', 'later', 'freeToTake'].every((n) => n in g);

export class DoughnutJoin {
  game: DoughnutGame;

  constructor(game: DoughnutGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { companions, doughnutWatch, girlUnits, later } = this.game;
    const spinner = companions.find((c) => c.fsm.is('driving') && c.drive?.doughnut?.spinning);
    const girls = companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      distance: spinner ? c.root.position.distanceTo(spinner.root.position) : Infinity,
    }));
    const byId = byIdOf(companions);
    for (const e of doughnutWatch.update(dt, { spinner: spinner?.character.id ?? null, girls })) {
      const c = byId[e.girl];
      if (!c) continue;
      if (e.type === 'watch') c.voice.say('doughnutWatch', { urgent: true });
      else if (e.type === 'join') {
        c.voice.say('doughnutJoin', { force: true });
        later.add(2.5, () => {
          const quads = girlUnits.filter((u) => this.game.freeToTake(c, u)).map((u) => u.quad);
          const quad = quads.find((q) => c.ownsQuad(q)) ?? quads[0];
          const plan = c.availability().free && c.doughnutPlan(1.3); // still free when she goes
          if (quad && plan) c.requestDrive(quad, { doughnut: plan });
        });
      }
    }
    // The ground a quad has been torn up with stays marked for a good while, not the usual forty seconds.
    for (const u of girlUnits) {
      if (u.quad.churn > 0 && !u.torn) {
        u.torn = true;
        u.mud.ruts.uniforms.uGrassLife.value = 240;
        u.mud.ruts.uniforms.uGrassAlpha.value = 0.5;
      }
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const doughnutsFeature = defineFeature({
  name: 'updateDoughnuts',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'doughnutWatch', 'freeToTake', 'girlUnits', 'later'],
  setup: (game) => {
    if (!isDoughnutGame(game)) throw new Error('updateDoughnuts needs the girls, their quads and the doughnut watch');
    return new DoughnutJoin(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
