// A thunderstorm on the farm (#1890, from game.js; world/thunder.js): lightning lights the sky, thunder follows and the girls hear it. Amy
// won't ride in one (she gets off a quad stood still and says so); Jess would. Nothing is ever hit. Run each frame by the weather's feature
// (npc/weatherFeature.ts) through the game's `updateStorm`, which stand-in games replace. Which girl remarks on the thunder used Math.random
// in game.js; it draws from a stream of the game's seed, as the other parts' did. Tested on a stand-in game in tests/worldLoadParts.test.js.

import * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { hasAll } from '../core/lateGame.ts';
import { Thunderstorm } from '../world/thunder.js';
import type { DEFAULT_THUNDER_PARAMS } from '../world/thunder.js';

const FLASH_WHITE = new THREE.Color(0xdfe8ff); // what lightning washes the sky towards

interface Point {
  x: number;
  y: number;
  z: number;
}
interface StormGirl {
  availability(): { canRemark: boolean };
  voice: { say(key: string, opts: object): unknown };
  inStorm?: boolean;
  stormTold?: boolean;
  refusesStorm(): boolean;
  fsm: { is(state: string): boolean };
  quad?: { speed: number } | null;
  requestStandBeside(quad: object): unknown;
}
interface Sky {
  hemi: { intensity: number };
  sun: { intensity: number };
  scene: { fog: { color: THREE.Color }; background: THREE.Color };
  uniforms: { horizonColor: { value: THREE.Color }; zenithColor: { value: THREE.Color } };
}
interface StormGame {
  seed: number;
  weather: { storm: number };
  thunder: Thunderstorm;
  thunderParams: typeof DEFAULT_THUNDER_PARAMS;
  thunderAudio?: { rumble(loud: number, cracks: boolean, indoor: number): void } | null;
  notice(kind: string, at: Point, opts: object): void;
  camera: { position: Point };
  companions: StormGirl[];
  world: { sky: Sky };
  renderer: { toneMappingExposure: number };
}
const isStormGame = (g: object): g is StormGame =>
  hasAll(g, ['seed', 'weather', 'thunder', 'thunderParams', 'notice', 'camera', 'companions', 'world', 'renderer']);

const streams = new WeakMap<object, () => number>(); // each game's stream for which girl remarks

/** One frame of the storm: `indoor` is how far you are in the barn (0..1), which dims the flash and muffles the thunder. */
export function updateStorm(game: object, dt: number, indoor: number): void {
  if (!isStormGame(game)) throw new Error('the storm needs the weather, the thunder, the camera, the girls, the sky and the renderer');
  let random = streams.get(game);
  if (!random) streams.set(game, (random = createRandom(game.seed ^ 0x5707)));
  const storm = game.weather.storm;
  for (const e of game.thunder.update(dt, storm)) {
    if (e.type !== 'thunder') continue;
    const loud = Thunderstorm.loudness(e.strike.distance, game.thunderParams);
    const cracks = Thunderstorm.cracks(e.strike.distance, game.thunderParams);
    game.thunderAudio?.rumble(loud, cracks, indoor);
    // It comes from the whole sky, so it is placed where you are; how near the strike was is its strength.
    game.notice('thunder', game.camera.position, { key: 'thunder', strength: loud * 1.4 });
    const near = game.companions.filter((c) => c.availability().canRemark);
    near[Math.floor(random() * near.length)]?.voice.say(cracks ? 'thunderClose' : 'thunderFar', { chance: cracks ? 0.8 : 0.3 });
  }
  const f = game.thunder.flash;
  if (f > 0.002) {
    // The whole sky and everything under it lit at once, less in the barn.
    const k = f * (1 - 0.8 * indoor);
    const sky = game.world.sky;
    sky.hemi.intensity += 2.5 * k;
    sky.sun.intensity += 2 * k;
    game.renderer.toneMappingExposure *= 1 + 0.5 * k;
    for (const c of [sky.scene.fog.color, sky.scene.background]) c.lerp(FLASH_WHITE, 0.5 * k);
    for (const u of [sky.uniforms.horizonColor, sky.uniforms.zenithColor]) u.value.lerp(FLASH_WHITE, 0.6 * k);
  }
  for (const c of game.companions) {
    c.inStorm = storm > 0.5;
    // Amy gets off a quad she is sat on, stood still, once; she won't be on one in this.
    if (c.inStorm && c.refusesStorm() && c.fsm.is('seated') && c.quad && c.quad.speed < 1) {
      if (!c.stormTold) {
        c.stormTold = true;
        c.voice.say('stormGetOff', { urgent: true, chance: 1 });
        c.requestStandBeside(c.quad);
      }
    } else if (!c.inStorm) {
      c.stormTold = false;
    }
  }
}
