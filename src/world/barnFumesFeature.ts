// Fumes under the barn roof from engines run indoors (#1890, from game.ts; barnFumes.js): free girls inside cough and walk out, and Amy
// switches it off from the doorway. The same blobs as the yard's haze, smaller and higher; its layer, which the weather dims with the daylight,
// is `game.barnFumesHost.layer`. Tested on a stand-in game in tests/weatherFeatures.test.js.

import * as THREE from 'three';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { BarnFumes, FUMES_PARAM_RANGES } from './barnFumes.ts';
import { barnShape, barnFrame, outsideDoor } from './barn.ts';
import { HazeLayer } from '../effects/hazeLayer.ts';
import type { AirGirl, AirUnit, Ground, Scene, SmokeWind } from '../effects/airGame.ts';

interface FumesGirl extends AirGirl {
  recall(point: THREE.Vector3, facing: number): void;
}
interface FumesQuad {
  rider?: unknown;
  driver?: unknown;
  passenger?: unknown;
  engine: { setIgnition(on: boolean): void };
}
interface FumesGame {
  companions: FumesGirl[];
  girlUnits: SmokeWind[];
  units: (AirUnit & { quad: FumesQuad })[];
  weather: { wind: number };
  world: { layout: object, inBarn(x: number, z: number): boolean, heightAt(x: number, z: number): number, groundHeightAt(x: number, z: number): number };
  scene: Scene;
  seed: number;
}
const isFumesGame = (g: object): g is FumesGame => ['companions', 'girlUnits', 'units', 'weather', 'world', 'scene', 'seed'].every((n) => n in g);

export class BarnFumesHost {
  game: FumesGame;
  fumes = new BarnFumes();
  layer: HazeLayer;
  /** one read of the drawn ground for the layer each frame, made once (#1782) */
  ground: Ground;

  constructor(game: FumesGame) {
    this.game = game;
    const bs = barnShape(game.world.layout);
    this.ground = (x, z) => game.world.groundHeightAt(x, z);
    this.layer = new HazeLayer(game.scene, { x: bs.x, z: bs.z }, 2.8, createRandom(game.seed ^ 0x51c3), { size: [3.5, 3], height: [2.6, 2.2], wander: 0.8 });
  }

  update(dt: number): void {
    const { weather: w, companions, units, world } = this.game;
    const engines = units.map((u) => {
      const q = u.quad;
      const e = q.engine;
      const starter = companions.some((c) => c.fsm.is('starting') && c.quad === q);
      return {
        id: u.id, running: e.isRunning, throttle: e.throttle, twoStroke: e.params.strokes === 2, diesel: !!e.params.runsOnDiesel,
        inside: world.inBarn(q.position.x, q.position.z), attended: !!(q.rider || q.driver || q.passenger || starter),
      };
    });
    const amy = companions.find((c) => c.character.id === 'amy');
    const girls = companions.map((c) => ({
      id: c.character.id, free: c.availability().canRemark, inside: world.inBarn(c.root.position.x, c.root.position.z),
    }));
    const events = this.fumes.update(dt, { wind: w.wind, engines, girls, amyFree: !!amy && amy.availability().free });
    const outAt = outsideDoor(world.layout, 1.4);
    const out = new THREE.Vector3(outAt.x, 0, outAt.z);
    const outStep = barnFrame(world.layout).vecToWorld(2, 0); // two metres further out of the door
    for (const e of events) {
      const c = companions.find((o) => o.character.id === ('girl' in e ? e.girl : 'amy'));
      if (e.type === 'cough') {
        // Out of the barn doors and into the yard, coughing; a girl on her way to switch it off stays put.
        if (!(e.girl === 'amy' && this.fumes.going)) c?.recall(new THREE.Vector3(out.x + outStep.x, world.heightAt(out.x + outStep.x, out.z + outStep.z), out.z + outStep.z), outAt.facing);
        c?.voice.say('fumesCough', { urgent: true });
      } else if (e.type === 'amyGoes') {
        c?.recall(new THREE.Vector3(out.x, world.heightAt(out.x, out.z), out.z), outAt.facing + Math.PI);
        c?.voice.say('fumesSwitchOff', { urgent: true });
      } else if (e.type === 'switchOff') {
        units.find((u) => u.id === e.engine)?.quad.engine.setIgnition(false);
      } else if (e.type === 'tell') c?.voice.say('fumesTell', { urgent: true });
    }
    const smoke = this.game.girlUnits[0].smoke.params;
    this.layer.update(dt, this.fumes.level, Math.max(0, smoke.windX) + 0.3, 0, this.ground, 0.3);
  }
}

// On the feature list (src/features.ts): every frame, after the mist.
export const barnFumesFeature = defineFeature({
  name: 'updateBarnFumes',
  stage: 'farm features: air',
  tier: 'every',
  why: 'moves',
  needs: ['companions', 'girlUnits', 'scene', 'seed', 'units', 'weather', 'world'],
  field: 'barnFumesHost',
  tuning: (host: BarnFumesHost) => [tuningGroup(TUNE.world, 'Fumes in the barn', host.fumes.p, FUMES_PARAM_RANGES)],
  setup: (game) => {
    if (!isFumesGame(game)) throw new Error('updateBarnFumes needs the girls, the vehicles, the weather, the world and the scene');
    return new BarnFumesHost(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
