// The work light as a feature (#1890, from game.ts): after dark, a girl brings a light to the vehicle being worked on (npc/workLight.ts), and
// what it lights is kept for the vehicles' lights (world/weatherHost.ts). What she is asked and what she does stay on the game, as her
// chooser offers the same job (npc/mindsHost.ts). Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

interface LightUnit { id: string }
interface WorkLightGame {
  companions: object[];
  daylight?: { darkness: number } | null;
  workLight: { update(dt: number, ctx: object): object[], job: { vehicle: string } | null };
  workLightContext(c: object): object;
  handleWorkLight(e: object): void;
  units: LightUnit[];
  /** the vehicle the light is on, read by the vehicles' lights */
  lightingUnit?: LightUnit | null;
}
const NEEDS = ['companions', 'daylight', 'handleWorkLight', 'units', 'workLight', 'workLightContext'];
const isWorkLightGame = (g: object): g is WorkLightGame => NEEDS.every((n) => n in g);

export class WorkLightWatch {
  game: WorkLightGame;

  constructor(game: WorkLightGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    if (!g.companions.length) return; // a game without the girls has nobody to bring a light
    const ctx = { dark: g.daylight?.darkness ?? 0, ...g.workLightContext(g.companions[0]) };
    for (const e of g.workLight.update(dt, ctx)) g.handleWorkLight(e);
    const job = g.workLight.job;
    g.lightingUnit = job ? g.units.find((u) => u.id === job.vehicle) ?? null : null;
  }
}

// On the feature list (src/features.ts): every frame, first of the world's.
export const workLightFeature = defineFeature({
  name: 'updateWorkLight',
  stage: 'world, weather and effects: lights',
  tier: 'tenth',
  why: 'notices',
  needs: NEEDS,
  setup: (game) => {
    if (!isWorkLightGame(game)) throw new Error('updateWorkLight needs the girls, the light and the daylight');
    return new WorkLightWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
