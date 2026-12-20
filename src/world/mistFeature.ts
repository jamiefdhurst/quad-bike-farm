// Mist lying in the north field's barley hollow on a damp cool morning, and a rainbow after a shower with the sun out (#1890, from game.ts;
// mist.js, effects/hazeLayer.ts, effects/rainbowView.ts). `game.mistHost` is what the console holds them at; its layer, which the weather dims
// with the daylight, is `game.mistHost.layer`. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { Mist, Rainbow, MIST_PARAM_RANGES, RAINBOW_PARAM_RANGES } from './mist.ts';
import { HazeLayer } from '../effects/hazeLayer.ts';
import { RainbowView } from '../effects/rainbowView.ts';
import type { Ground, Scene, SmokeWind } from '../effects/airGame.ts';

interface Hollow { x: number; z: number; rx: number; rz: number }
interface MistGame {
  weather: { temperature: number, wet: number, wind: number, rain: number, snow: number, baseSky: { sunIntensity: number } };
  daylight: { hour: number, p: { sunrise: number }, sun: { light: number, elevation: number, dir: { x: number, y: number, z: number } } };
  girlUnits: SmokeWind[];
  camera: Scene; // (an object in the scene: the bow follows it)
  world: { layout: { stubbleFields: { north: { hollow: Hollow } } }, groundHeightAt(x: number, z: number): number };
  scene: Scene;
  seed: number;
}
const isMistGame = (g: object): g is MistGame => ['weather', 'daylight', 'girlUnits', 'camera', 'world', 'scene', 'seed'].every((n) => n in g);

export class HollowMist {
  game: MistGame;
  mist: Mist;
  layer: HazeLayer;
  rainbow = new Rainbow();
  rainbowView: RainbowView;
  /** one read of the drawn ground for the layer each frame, made once (#1782) */
  ground: Ground;

  constructor(game: MistGame) {
    this.game = game;
    const hollow = game.world.layout.stubbleFields.north.hollow;
    this.mist = new Mist(Mist.drawDew(createRandom(game.seed ^ 0x3d1e7)));
    this.ground = (x, z) => game.world.groundHeightAt(x, z);
    this.layer = new HazeLayer(game.scene, hollow, Math.min(hollow.rx, hollow.rz) * 1.1, createRandom(game.seed ^ 0x6b2c), {
      size: [10, 9], height: [0.2, 1.3], wander: 3, count: 26, spread: [hollow.rx / (hollow.rz * 1.1), 1],
    });
    this.rainbowView = new RainbowView(game.scene);
  }

  /** Holds the mist in the barley hollow at a level now (the console), or null to let the morning decide. */
  setMist(level: number | null): void {
    this.mist.forced = level === null ? null : Math.max(0, Math.min(1, level));
    if (this.mist.forced !== null) this.mist.level = this.mist.forced;
  }

  /** Holds a rainbow at a strength now (the console), or null to let the weather decide. */
  setRainbow(strength: number | null): void {
    this.rainbow.forced = strength === null ? null : Math.max(0, Math.min(1, strength));
    if (this.rainbow.forced !== null) this.rainbow.strength = this.rainbow.forced;
  }

  update(dt: number): void {
    const { weather: w, daylight, camera } = this.game;
    const sun = daylight.sun;
    const smoke = this.game.girlUnits[0].smoke.params;
    this.mist.update(dt, { hour: daylight.hour, sunrise: daylight.p.sunrise, temperature: w.temperature, wet: w.wet, wind: w.wind, rain: w.rain, snow: w.snow });
    this.layer.update(dt, this.mist.level, smoke.windX, smoke.windZ, this.ground, this.mist.p.maxOpacity);
    const sunshine = sun.light * Math.min(1, w.baseSky.sunIntensity / 1.25);
    this.rainbow.update(dt, { rain: w.rain, sunElevation: sun.elevation, sunshine });
    this.rainbowView.update(this.rainbow.strength, sun.dir, camera, this.rainbow.p, sun.light);
  }
}

// On the feature list (src/features.ts): every frame, after the yard's haze.
export const mistFeature = defineFeature({
  name: 'updateMist',
  stage: 'farm features: air',
  tier: 'every',
  why: 'moves',
  needs: ['camera', 'daylight', 'girlUnits', 'scene', 'seed', 'weather', 'world'],
  field: 'mistHost',
  tuning: (host: HollowMist) => [tuningGroup(TUNE.world, 'Mist', host.mist.p, MIST_PARAM_RANGES), tuningGroup(TUNE.world, 'Rainbows', host.rainbow.p, RAINBOW_PARAM_RANGES)],
  setup: (game) => {
    if (!isMistGame(game)) throw new Error('updateMist needs the weather, the daylight, the world and the scene');
    return new HollowMist(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
