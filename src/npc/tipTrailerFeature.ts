// The little tipping trailer (#1890, from game.ts): its tub, the muck in it, its weight on whatever pulls it, T to tip it, and the girl who rides
// in it (vehicle/tipTrailer.ts, vehicle/towing.ts, trailerRide.js). Kept as game.tipRide, for the wheel's ask and for whatever takes her out to
// dismiss her. Tested on a stand-in game in tests/bigVehicleFeatures.test.js.

import * as THREE from 'three';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { DEFAULT_TOW_PARAMS, towEffect, tipTrailerKg } from '../vehicle/towing.ts';
import { DEFAULT_WOOD_LOAD_PARAMS } from '../items/woodLoad.ts';
import { TrailerRide, TRAILER_RIDE_PARAM_RANGES } from './trailerRide.ts';
import { girlOf, getOff, isKeys, sayNow, type Keys, type Point, type RideGirl, type Slot } from './rideGame.ts';

interface Puller { tow: { driveFactor: number, brakeFactor: number }; tractor?: unknown; landRover?: unknown }
interface TipTrailer {
  hitched: boolean;
  puller: Puller | null;
  model: { position: Point };
  motion: { speed: number, jolt: number };
  bed: { sliding: boolean, want: number };
  girlCount: number;
  cargo: unknown[];
  wood: { count: number };
  update(dt: number): void;
  toggleTip(to: number): string | null;
  freeSlot(): Slot | null;
}
interface RiddenUnit { quad: { isTipped: boolean, engine: { isRunning: boolean } } }
interface TipGame {
  tipTrailer: TipTrailer;
  companions: RideGirl[];
  player: { isRiding: boolean, position: Point };
  handsFull: boolean;
  hud: { toast(text: string, seconds?: number): void };
  achievements: { note(what: string): void };
  farmJobs: { updateMuck(dt: number): void };
  muck: { load: number, empty: boolean };
  muckParams: { towWeight: number, spreadTipTo: number };
  towParams: typeof DEFAULT_TOW_PARAMS;
  woodLoadParams: typeof DEFAULT_WOOD_LOAD_PARAMS;
  seed: number;
  noteFolded(t: TipTrailer, ridden: object | null): void;
}
// The muck and the farm's jobs are made later in the load than the list is set up, so they aren't asked for here.
const isTipGame = (g: object): g is TipGame => ['tipTrailer', 'companions', 'player', 'handsFull', 'hud', 'achievements', 'towParams', 'woodLoadParams', 'seed', 'noteFolded'].every((n) => n in g);
const isRiddenUnit = (x: object | null): x is RiddenUnit => !!x && 'quad' in x;

export class TipTrailerWatch {
  game: TipGame;
  ride: TrailerRide;
  /** the Quad whose drive and brakes the trailer is taking from */
  puller: Puller | null = null;

  constructor(game: TipGame) {
    this.game = game;
    this.ride = new TrailerRide(undefined, createRandom(game.seed ^ 0x71b7));
  }

  /** You asked her in: she stays until you ask her out. */
  ask(id: string): void {
    this.ride.ask(id);
  }

  /** She's out, or asked out: it doesn't send her back. */
  dismiss(id: string): void {
    this.ride.dismiss(id);
  }

  update(dt: number, ridden: object | null, input: Keys): void {
    const g = this.game;
    const t = g.tipTrailer;
    t.update(dt);
    g.noteFolded(t, ridden);
    g.farmJobs.updateMuck(dt);
    // What it takes from the quad (or tractor) in front of it.
    if (this.puller && this.puller !== t.puller) Object.assign(this.puller.tow, { driveFactor: 1, brakeFactor: 1 });
    this.puller = t.puller;
    if (t.puller) Object.assign(t.puller.tow, towEffect(tipTrailerKg(t, g.muck.load * g.muckParams.towWeight, g.towParams, g.woodLoadParams), !!t.puller.tractor || !!t.puller.landRover, g.towParams));

    const on = isRiddenUnit(ridden) ? ridden : null;
    const pulling: unknown = t.puller;
    const riding = !!on && t.hitched && on.quad === pulling;
    // T tips the tub, from the seat of whatever pulls it or standing by it.
    const near = riding || (!g.player.isRiding && g.player.position.distanceTo(t.model.position) < 3);
    if (near && input.wasPressed('KeyT') && !g.handsFull && !(ridden && !riding) && !(riding && on?.quad.isTipped)) {
      // With muck in the tub T tilts it just enough to spread and holds it there; Shift+T tips it all the way out in one heap.
      const spread = !g.muck.empty && !(input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
      const note = t.toggleTip(spread ? g.muckParams.spreadTipTo : 1);
      if (!note && spread && t.bed.want) g.hud.toast('Tub tilted to spread: drive on slowly. T lowers it, Shift+T tips the lot out', 3);
      if (note) g.achievements.note('tipped');
      if (note) g.hud.toast(note.replace('the bed', 'the tub'), 2);
    }

    const girls = g.companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      aboard: c.onHayRide && c.trailer === t,
      dist: c.root.position.distanceTo(t.model.position),
    }));
    const ctx = { riding, active: riding && !!on?.quad.engine.isRunning, speed: t.motion.speed, jolt: t.motion.jolt, slide: t.bed.sliding, girls };
    for (const ev of this.ride.update(dt, ctx)) {
      const c = girlOf(g.companions, ev.girl);
      if (!c) continue;
      if (ev.type === 'board') {
        const slot = t.freeSlot();
        if (slot && c.boardTrailer(t, slot)) sayNow(c, 'trailerBoard');
      } else if (ev.type === 'tell') sayNow(c, 'trailerTell');
      else if (ev.type === 'bump') sayNow(c, 'trailerBump');
      else if (ev.type === 'shout') sayNow(c, 'trailerShout');
      else if (ev.type === 'slide') {
        if (c.slideOffTrailer(1, new THREE.Vector3(0, 0, -1))) this.ride.clear(ev.girl);
      } else if (ev.type === 'leave') {
        if (ev.bored) this.ride.dismiss(ev.girl);
        getOff(c);
      }
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const tipTrailerFeature = defineFeature({
  name: 'updateTipTrailer',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  needs: ['achievements', 'companions', 'farmJobs', 'handsFull', 'hud', 'muck', 'muckParams', 'noteFolded', 'player', 'seed', 'tipTrailer', 'towParams', 'woodLoadParams'],
  field: 'tipRide',
  setup: (game) => {
    if (!isTipGame(game)) throw new Error('updateTipTrailer needs the tipping trailer, the girls, you and the towing numbers');
    return new TipTrailerWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.driving, 'Trailer riders', host.ride.p, TRAILER_RIDE_PARAM_RANGES)],
  update: (host, frame) => {
    if (isKeys(frame.input)) host.update(frame.dt, frame.ridden, frame.input);
  },
});
