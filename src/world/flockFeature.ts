// The flocks (#1890, from game.ts's updateFlock): each keeps clear of every vehicle that comes close (faster ones from further off), the girls
// and you, and bleats now and then from where it is (world/flock.js). The flocks themselves are made in Game.load (animalsHost.ts), as the girls'
// view of the Moor and the flock scene read them. Tested on a stand-in game in tests/animalFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { FLOCK_PARAM_RANGES } from './flock.ts';
import { type AnimalGirl, type AnimalPlayer, type AnimalUnit } from './animalGame.ts';

interface Threat { x: number; z: number; speed: number }
interface Bleat { x: number; z: number; pitch?: number; loud?: boolean }
interface FlockAndView {
  flock: { update(dt: number, threats: Threat[]): Bleat[] };
  view: { update(): void };
}
interface FlockGame {
  flocks: FlockAndView[];
  flockParams?: object;
  units: AnimalUnit[];
  player: AnimalPlayer;
  companions: AnimalGirl[];
  sheepAudio?: { bleat(b: Bleat & { y: number }): void };
  world: { groundHeightAt(x: number, z: number): number };
}
// The flocks' numbers and their sound are made only on a farm with a hill.
const isFlockGame = (g: object): g is FlockGame => ['flocks', 'units', 'player', 'companions', 'world'].every((n) => n in g);

export class FlockWatch {
  game: FlockGame;

  constructor(game: FlockGame) {
    this.game = game;
  }

  /** The sheep's numbers, for the Tune tab, or undefined with no hill. */
  get params(): object | undefined {
    return this.game.flockParams;
  }

  update(dt: number): void {
    const { flocks, units, player, companions, sheepAudio, world } = this.game;
    if (!flocks?.length) return;
    const threats: Threat[] = units.map((u) => ({ x: u.quad.position.x, z: u.quad.position.z, speed: u.quad.speed }));
    threats.push({ x: player.position.x, z: player.position.z, speed: 0 });
    for (const c of companions) threats.push({ x: c.root.position.x, z: c.root.position.z, speed: 0 });
    for (const { flock, view } of flocks) {
      for (const b of flock.update(dt, threats)) sheepAudio?.bleat({ ...b, y: world.groundHeightAt(b.x, b.z) + 0.7 }); // its pitch and loudness kept
      view.update();
    }
  }
}

// On the feature list (src/features.ts): every frame. The farm with no hill has no flock and no sheep to tune.
export const flockFeature = defineFeature({
  name: 'updateFlock',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: ['companions', 'flockParams', 'flocks', 'player', 'sheepAudio', 'units', 'world'],
  setup: (game) => {
    if (!isFlockGame(game)) throw new Error('updateFlock needs the flocks, the vehicles, you and the girls');
    return new FlockWatch(game);
  },
  tuning: (host) => (host.params ? [tuningGroup(TUNE.world, 'Sheep', host.params, FLOCK_PARAM_RANGES)] : []),
  update: (host, frame) => host.update(frame.dt),
});
