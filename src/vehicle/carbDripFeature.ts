// A parked quad with a sticky float and the tap on drips petrol (carbDrip.js; moved from game.ts in #1890), leaving a dark patch where it started
// and a flooded carb. Which quads have the float is dealt by the load from the farm's seed (game.carbDrip). Tested on a stand-in game in
// tests/faultFeatures.test.js.

import * as THREE from 'three';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DRIP_PARAM_RANGES, CarbDrip } from './carbDrip.ts';

interface Point { x: number; z: number; distanceTo(p: Point): number }
interface DripUnit {
  id: string;
  engine: { isRunning: boolean, fouling: number };
  quad: { position: Point, rider?: unknown, driver?: unknown, passenger?: unknown, fuel: { tap: string, litres: number } };
}
interface DripGame {
  units: DripUnit[];
  companions: { fsm: { is(...states: string[]): boolean }, quad: unknown }[];
  carbDrip: CarbDrip;
  player: { position: Point };
  discoveries: { learn(what: string): void };
  scene: { add(o: object): void };
  world: { heightAt(x: number, z: number): number };
}
const isDripGame = (g: object): g is DripGame => ['units', 'companions', 'carbDrip', 'player', 'discoveries', 'scene', 'world'].every((n) => n in g);

export class CarbDripPatches {
  game: DripGame;
  /** quad id -> the dark patch on the ground where it dripped */
  patches = new Map<string, THREE.Mesh>();

  constructor(game: DripGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { units, companions, carbDrip, player, discoveries, scene, world } = this.game;
    for (const unit of units) {
      if (!carbDrip.state.has(unit.id)) continue;
      const q = unit.quad;
      const starter = companions.some((c) => c.fsm.is('starting') && c.quad === q);
      const parked = !unit.engine.isRunning && !(q.rider || q.driver || q.passenger || starter);
      const res = carbDrip.update(unit.id, dt, { parked, tapOpen: q.fuel.tap !== 'off', litres: q.fuel.litres });
      q.fuel.litres -= res.lost;
      if (parked) unit.engine.fouling = Math.max(unit.engine.fouling, carbDrip.floodFouling(unit.id));
      let patch = this.patches.get(unit.id);
      if (res.stuck && q.position.distanceTo(player.position) < 12) discoveries.learn('carbDrip');
      if (!patch && (res.stuck || carbDrip.puddle(unit.id) > 0)) {
        patch = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.15, transparent: true, opacity: 0.65, depthWrite: false }));
        patch.renderOrder = 1;
        scene.add(patch);
        this.patches.set(unit.id, patch);
      }
      if (!patch) continue;
      if (res.stuck) patch.position.set(q.position.x, world.heightAt(q.position.x, q.position.z) + 0.03, q.position.z); // where it started to drip
      const size = carbDrip.puddle(unit.id);
      patch.visible = size > 0.01;
      patch.scale.setScalar(0.15 + 0.85 * size);
    }
  }
}

// On the feature list (src/features.ts): the dripping carbs and their patches.
export const carbDripFeature = defineFeature({
  name: 'updateCarbDrip',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'wear',
  needs: ['carbDrip', 'companions', 'discoveries', 'player', 'scene', 'units', 'world'],
  setup: (game) => {
    if (!isDripGame(game)) throw new Error('updateCarbDrip needs the units, the carb drip\'s deal, the scene and the world');
    return new CarbDripPatches(game);
  },
  tuning: (host) => [tuningGroup(TUNE.engines, 'Dripping carb', host.game.carbDrip.p, DRIP_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
