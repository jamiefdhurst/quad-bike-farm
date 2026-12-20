// A girl up on a tractor's wheel arch (#1890, from game.ts): the one she's up on, else the one you're on, else the first (#1342). She climbs up
// when you stop with it running, or when you ask, and down when you get off (mudguardRide.js, vehicle/tractorMount.ts). Kept as game.mudguard,
// for the wheel's ask and for whatever takes her off it to dismiss her. Tested on a stand-in game in tests/bigVehicleFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { MudguardRide, MUDGUARD_PARAM_RANGES } from './mudguardRide.ts';
import { girlOf, getOff, type Point, type RideGirl, type Slot } from './rideGame.ts';

interface ArchGirl extends RideGirl { drive?: { phase?: string } }
interface TractorMount { model: { position: Point }; update(dt: number): void; freeSlot(at: Point): Slot | null }
interface ArchTractor {
  unit: { quad: { engine: { isRunning: boolean }, rider?: unknown, speed: number } };
  mount: TractorMount;
}
interface MudguardGame {
  bigs: { all(kind: string): ArchTractor[], unitOf(x: string): object | null };
  companions: ArchGirl[];
  requests: { openFor(id: string): { kind: string } | null | undefined };
  trailer: { tractor: unknown };
  seed: number;
}
const ASKS = ['bigs', 'companions', 'requests', 'trailer', 'seed']; // one list, as `when` asks it every frame
const isMudguardGame = (g: object): g is MudguardGame => ASKS.every((n) => n in g);

export class MudguardWatch {
  game: MudguardGame;
  ride: MudguardRide;

  constructor(game: MudguardGame) {
    this.game = game;
    this.ride = new MudguardRide(undefined, createRandom(game.seed ^ 0x3d6a));
  }

  /** You asked her up: she stays until you ask her down. */
  ask(id: string): void {
    this.ride.ask(id);
  }

  /** She's off it, or asked down: it doesn't send her back. */
  dismiss(id: string): void {
    this.ride.dismiss(id);
  }

  update(dt: number, ridden: object | null): void {
    const { bigs, companions, requests, trailer } = this.game;
    const all = bigs.all('tractor');
    for (const b of all) b.mount.update(dt);
    const which = all.find((b) => companions.some((c) => c.onHayRide && c.trailer === b.mount)) ?? all.find((b) => b.unit === ridden) ?? all[0];
    if (!which) return;
    const { mount, unit } = which;
    const riding = ridden === unit;
    const on = (c: ArchGirl) => c.onHayRide && c.trailer === mount;
    const girls = companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      aboard: on(c),
      wants: requests.openFor(c.character.id)?.kind === 'mudguard', // she asked to sit up there while it idles
      dist: c.root.position.distanceTo(mount.model.position),
    }));
    const driver = companions.find((c) => c.quad === unit.quad && c.fsm.is('mounting', 'driving'));
    const settingOff = !!driver && (driver.fsm.is('mounting') || ['start', 'settle'].includes(driver.drive?.phase ?? ''));
    const ctx = {
      active: riding && unit.quad.engine.isRunning,
      riding,
      parked: !riding && !unit.quad.rider && !driver,
      drivenBy: driver?.character.id ?? null,
      settingOff,
      trailer: trailer.tractor === unit.quad,
      speed: unit.quad.speed,
      running: unit.quad.engine.isRunning,
      girls,
    };
    for (const ev of this.ride.update(dt, ctx)) {
      const c = girlOf(companions, ev.girl);
      if (!c) continue;
      if (ev.type === 'board') {
        const slot = mount.freeSlot(c.root.position);
        if (slot && c.boardTrailer(mount, slot)) c.voice.say('mudBoard', { urgent: true });
      } else if (ev.type === 'shout') c.voice.say('mudShout', { urgent: true });
      else if (ev.type === 'leave') {
        if (ev.bored) this.ride.dismiss(ev.girl);
        getOff(c);
      }
    }
  }
}

// On the feature list (src/features.ts): while there is a tractor on the farm.
export const mudguardFeature = defineFeature({
  name: 'updateMudguard',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'poses',
  when: (game) => isMudguardGame(game) && !!game.bigs.unitOf('tractor'),
  needs: ['bigs', 'companions', 'requests', 'seed', 'trailer'],
  field: 'mudguard',
  setup: (game) => {
    if (!isMudguardGame(game)) throw new Error('updateMudguard needs the tractors, the girls, their requests and the trailer');
    return new MudguardWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Mudguard ride', host.ride.p, MUDGUARD_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
