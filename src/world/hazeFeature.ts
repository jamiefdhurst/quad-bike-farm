// Smoke hanging over the yard on a still day (#1890, from game.ts): idling builds a haze that still air keeps, and the girls stood in it cough
// and wave it away (haze.js, effects/hazeLayer.ts). Its layer is `game.hazeHost.layer`, which the weather dims with the daylight. Tested on a
// stand-in game in tests/weatherFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { Haze, HAZE_PARAM_RANGES } from './haze.ts';
import { HazeLayer } from '../effects/hazeLayer.ts';
import type { AirUnit, CoughingGirl, Ground, Scene, SmokeWind } from '../effects/airGame.ts';

interface Yard { x: number; z: number; radius: number }
interface HazeGame {
  companions: CoughingGirl[];
  girlUnits: SmokeWind[];
  units: AirUnit[];
  weather: { wind: number, rain: number };
  world: { layout: { yard: Yard }, groundHeightAt(x: number, z: number): number };
  scene: Scene;
  seed: number;
}
const isHazeGame = (g: object): g is HazeGame => ['companions', 'girlUnits', 'units', 'weather', 'world', 'scene', 'seed'].every((n) => n in g);

export class YardHaze {
  game: HazeGame;
  haze: Haze;
  layer: HazeLayer;
  /** one read of the drawn ground for the layer each frame, made once (#1782) */
  ground: Ground;

  constructor(game: HazeGame) {
    this.game = game;
    const { yard } = game.world.layout;
    this.haze = new Haze(yard);
    this.ground = (x, z) => game.world.groundHeightAt(x, z);
    this.layer = new HazeLayer(game.scene, yard, yard.radius, createRandom(game.seed ^ 0x4a2e));
  }

  update(dt: number): void {
    const { weather: w, companions, units } = this.game;
    const smoke = this.game.girlUnits[0].smoke.params;
    const engines = units.map((u) => {
      const e = u.quad.engine;
      return { x: u.quad.position.x, z: u.quad.position.z, running: e.isRunning, throttle: e.throttle, twoStroke: e.params.strokes === 2, diesel: !!e.params.runsOnDiesel };
    });
    const girls = companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().canRemark }));
    for (const e of this.haze.update(dt, { wind: w.wind, rain: w.rain, engines, girls })) {
      const c = companions.find((o) => o.character.id === e.girl);
      if (!c) continue;
      // Turned away from where the wind brings it, if there is a wind to speak of; otherwise she just waves it off.
      const wind = Math.hypot(smoke.windX, smoke.windZ);
      const at = c.root.position;
      const from = wind > 0.3 ? { x: at.x - (smoke.windX / wind) * 5, z: at.z - (smoke.windZ / wind) * 5 } : null;
      if (!from || !c.react('turnAway', { from })) c.waveOff(this.haze.p.waveFor);
      c.voice.say('hazeCough', { urgent: true });
    }
    this.layer.update(dt, this.haze.level, smoke.windX, smoke.windZ, this.ground);
  }
}

// On the feature list (src/features.ts): every frame, after a girl shouts a fault.
export const hazeFeature = defineFeature({
  name: 'updateHaze',
  stage: 'farm features: air',
  tier: 'every',
  why: 'moves',
  needs: ['companions', 'girlUnits', 'scene', 'seed', 'units', 'weather', 'world'],
  field: 'hazeHost',
  tuning: (host: YardHaze) => [tuningGroup(TUNE.world, 'Yard haze', host.haze.p, HAZE_PARAM_RANGES)],
  setup: (game) => {
    if (!isHazeGame(game)) throw new Error('updateHaze needs the girls, the vehicles, the weather, the world and the scene');
    return new YardHaze(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
