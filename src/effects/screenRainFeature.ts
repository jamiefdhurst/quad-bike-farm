// Rain on the windscreens of the vehicles near you (#1890, from game.ts; screenRain.ts, drawn by screenRainView.ts): beading and running and
// blown up the glass, and the wipers clearing it where they sweep. A girl driving sets the wipers herself (npc/girlControlsHost.ts). Each
// screen's drops, its tuning and its stream stay on the game, as the start makes the screens ahead and the console and the panel soak and dry
// them. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { updateScreenRain, wipeSector } from './screenRain.ts';
import type { ScreenRain, ScreenRainParams, Wiper } from './screenRain.ts';
import type { AirUnit, Point } from './airGame.ts';

interface Screen {
  glass: ScreenRain;
  wipers: Wiper[];
  blade: number;
  view: { update(glass: ScreenRain): void };
}
interface WipedUnit extends AirUnit {
  quad: AirUnit['quad'] & { wipers?: { blade: number } };
  screenRain?: Screen | null;
}
interface ScreenRainGame {
  units: WipedUnit[];
  camera: { position: Point };
  weather: { rain: number };
  world: { covered(x: number, z: number): unknown };
  screenRainParams: ScreenRainParams;
  screenRainRandom: () => number;
  makeScreenRain(q: object): Screen | null;
}
// The tuning and the stream are made later in the load than the list is set up (they are read only in update), so they aren't asked for.
const isScreenRainGame = (g: object): g is ScreenRainGame => ['units', 'camera', 'weather', 'world', 'makeScreenRain'].every((n) => n in g);

/** One frame of the rain on the screens near you: `ridden` the unit you are on, or null. */
export function rainOnScreens(game: ScreenRainGame, dt: number, ridden: object | null): void {
  const p = game.screenRainParams;
  const cam = game.camera.position;
  for (const u of game.units) {
    const q = u.quad;
    if (!q.wipers) continue;
    if (q.position.distanceTo(cam) > 40 && u !== ridden) continue; // too far to see the glass
    const sr = (u.screenRain ??= game.makeScreenRain(q));
    if (!sr) continue;
    const rain = game.world.covered(q.position.x, q.position.z) ? 0 : game.weather.rain;
    let changed = updateScreenRain(sr.glass, dt, { rain, speed: q.forwardSpeed }, game.screenRainRandom, p);
    const blade = q.wipers.blade;
    if (blade !== sr.blade) {
      for (const w of sr.wipers) wipeSector(sr.glass, w, sr.blade, blade);
      sr.blade = blade;
      changed = true;
    }
    if (changed) sr.view.update(sr.glass);
  }
}

// On the feature list (src/features.ts): every frame, after the mud on your view.
export const screenRainFeature = defineFeature({
  name: 'updateScreenRain',
  stage: 'girls: village',
  tier: 'every',
  why: 'moves',
  needs: ['camera', 'makeScreenRain', 'screenRainParams', 'screenRainRandom', 'units', 'weather', 'world'],
  setup: (game) => {
    if (!isScreenRainGame(game)) throw new Error('updateScreenRain needs the vehicles, the camera, the weather and the world');
    return game;
  },
  update: (game, frame) => rainOnScreens(game, frame.dt, frame.ridden),
});
