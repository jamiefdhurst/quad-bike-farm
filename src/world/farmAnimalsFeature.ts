// The hens and the pig (#1890, from game.ts's updateFarmAnimals; world/farmAnimals.js has their rules): what is running near the hens, where you
// are, and what they did, heard and remarked on. The animals, the feed bin and bucket and feeding them are made in Game.load (items/feedingHost.ts),
// as the job board, the console and the panel reach them. Tested on a stand-in game in tests/animalFeatures.test.js.

import * as THREE from 'three';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { ANIMAL_PARAM_RANGES } from './farmAnimals.ts';
import type { AnimalPlayer, AnimalUnit } from './animalGame.ts';

interface AnimalEvent { type: string; x: number; z: number }
interface AnimalsGame {
  farmAnimals?: {
    pig: { x: number, z: number };
    update(dt: number, ctx: { threats: object[], you: { x: number, z: number }, near: boolean }): AnimalEvent[];
  };
  farmAnimalsView: { update(dt: number): void };
  animalAudio: { cluck(e: AnimalEvent): void, squawk(e: AnimalEvent): void, squeal(e: AnimalEvent): void, grunt(e: AnimalEvent): void, snort(e: AnimalEvent): void, snuffle(e: AnimalEvent): void };
  animalParams: object;
  /** the bucket comes back upright once you stop pouring into the pig's trough (#1399) */
  feedBucket: { settle(dt: number): void };
  units: AnimalUnit[];
  boardUnit: AnimalUnit | null;
  player: AnimalPlayer;
  /** made after the list is set up (world/farmJobsHost.js) */
  farmJobs?: { say(key: string, force: boolean, at: THREE.Vector3): void };
}
const isAnimalsGame = (g: object): g is AnimalsGame =>
  ['farmAnimals', 'farmAnimalsView', 'animalAudio', 'animalParams', 'feedBucket', 'units', 'boardUnit', 'player'].every((n) => n in g);

export class FarmAnimalsWatch {
  game: AnimalsGame;

  constructor(game: AnimalsGame) {
    this.game = game;
  }

  get params(): object {
    return this.game.animalParams;
  }

  update(dt: number): void {
    const g = this.game;
    const a = g.farmAnimals;
    if (!a) return;
    const boarded = g.boardUnit?.quad;
    const p = boarded ? boarded.position : g.player.position;
    const threats = g.units.map((u) => ({ x: u.quad.position.x, z: u.quad.position.z, running: !!u.engine?.isRunning, speed: Math.abs(u.quad.speed ?? 0) }));
    const pig = a.pig;
    const events = a.update(dt, { threats, you: { x: p.x, z: p.z }, near: Math.hypot(p.x - pig.x, p.z - pig.z) < 60 });
    g.farmAnimalsView.update(dt);
    g.feedBucket.settle(dt);
    for (const e of events) {
      if (e.type === 'cluck') g.animalAudio.cluck(e);
      else if (e.type === 'scatter') {
        g.animalAudio.squawk(e);
        g.farmJobs?.say('hensScatter', false, new THREE.Vector3(e.x, 0, e.z));
      } else if (e.type === 'squeal') g.animalAudio.squeal(e);
      else if (e.type === 'grunt') g.animalAudio.grunt(e);
      else if (e.type === 'snort') g.animalAudio.snort(e);
      else if (e.type === 'snuffle') g.animalAudio.snuffle(e);
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const farmAnimalsFeature = defineFeature({
  name: 'updateFarmAnimals',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: ['animalAudio', 'animalParams', 'boardUnit', 'farmAnimals', 'farmAnimalsView', 'farmJobs', 'feedBucket', 'player', 'units'],
  setup: (game) => {
    if (!isAnimalsGame(game)) throw new Error('updateFarmAnimals needs the hens and the pig, the vehicles and you');
    return new FarmAnimalsWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.world, 'Farm animals', host.params, ANIMAL_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
