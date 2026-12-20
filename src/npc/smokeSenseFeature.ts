// Two-stroke smoke on the wind (#1890, from game.ts): Amy coughs at it, turns away and waves it off; Jess loves it (smokeSense.js). Tested on
// a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { SmokeSense, SMOKE_PARAM_RANGES } from './smokeSense.ts';
import type { AirUnit, CoughingGirl, SmokeWind } from '../effects/airGame.ts';

interface SmokeGame {
  companions: CoughingGirl[];
  girlUnits: (AirUnit & SmokeWind & { quad: { throttle: number, helperThrottle?: number } })[];
}
const isSmokeGame = (g: object): g is SmokeGame => 'companions' in g && 'girlUnits' in g;

export class SmokeNoses {
  game: SmokeGame;
  sense = new SmokeSense();

  constructor(game: SmokeGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { companions, girlUnits } = this.game;
    const smoke = girlUnits[0].smoke.params;
    const girls = companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().canRemark }));
    const quads = girlUnits.map((u) => {
      const q = u.quad;
      return { id: u.id, x: q.position.x, z: q.position.z, yaw: q.yaw, twoStroke: q.engine.params.strokes === 2, running: q.engine.isRunning, throttle: q.throttle || q.helperThrottle, temperature: q.engine.temperature };
    });
    for (const e of this.sense.update(dt, { wind: { x: smoke.windX, z: smoke.windZ }, girls, quads })) {
      const c = companions.find((o) => o.character.id === e.girl);
      if (!c) continue;
      if (e.type === 'cough') {
        // She turns away from it and waves it off (npc/reactions.ts); if she can't turn, she just waves.
        const from = girlUnits.find((u) => u.id === e.spec)?.quad.position;
        if (!from || !c.react('turnAway', { from })) c.waveOff(this.sense.p.waveFor);
        c.voice.say('smokeCough', { urgent: true });
      } else c.voice.say('smokeLove', { urgent: true, chance: 0.8 });
    }
  }
}

// On the feature list (src/features.ts): every frame, after the help on the grid.
export const smokeSenseFeature = defineFeature({
  name: 'updateSmokeSense',
  stage: 'farm features: air',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'girlUnits'],
  tuning: (host: SmokeNoses) => [tuningGroup(TUNE.engines, 'Two-stroke smoke', host.sense.p, SMOKE_PARAM_RANGES)],
  setup: (game) => {
    if (!isSmokeGame(game)) throw new Error('updateSmokeSense needs the girls and their quads');
    return new SmokeNoses(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
