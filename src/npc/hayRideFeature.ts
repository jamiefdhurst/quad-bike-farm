// The hay ride (#1890, from game.ts): the bale trailer follows the tractor, a quad is loaded onto it, and the girls climb on, bounce about, lie
// back, fall off and climb down (hayRide.js, companionHayRide.js, vehicle/hayTrailer.ts). It also says the lines the rides left for a moment
// later (game.hayLater), as it always has. Tested on a stand-in game in tests/bigVehicleFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { HayRide, HAYRIDE_PARAM_RANGES } from './hayRide.ts';
import { girlOf, getOff, sayNow, type LaterLine, type Point, type RideGirl, type Slot } from './rideGame.ts';

interface HayGirl extends RideGirl {
  hayFell?: boolean;
  hayLanded?: boolean;
  hayLandedSaid?: boolean;
  hayLie(on: boolean): void;
  hayFlail(): void;
}
interface BaleTrailer {
  hitched: boolean;
  tractor: unknown;
  model: { position: Point };
  motion: { speed: number, omega: number, jolt: number };
  events: object[];
  update(dt: number, loadCtx: object): void;
  freeSlot(at: Point): Slot | null;
}
interface HayGame {
  trailer: BaleTrailer;
  tipTrailer: unknown;
  companions: HayGirl[];
  bigs: { of(x: unknown): { kind: string } | null };
  hayLater: LaterLine[];
  loadCtx: object;
  seed: number;
  updateTrailerLoad(dt: number, ridden: object | null, input: object): void;
  handleLoadEvents(events: object[]): void;
  noteFolded(t: BaleTrailer, ridden: object | null): void;
  weighBaleTrailer(t: BaleTrailer): void;
}
const NEEDS = ['bigs', 'companions', 'handleLoadEvents', 'hayLater', 'loadCtx', 'noteFolded', 'seed', 'tipTrailer', 'trailer', 'updateTrailerLoad', 'weighBaleTrailer'];
const isHayGame = (g: object): g is HayGame => NEEDS.every((n) => n === 'loadCtx' || n in g); // the load's context is made by its first update
const isRidden = (x: object | null): x is { quad: unknown } => !!x && 'quad' in x;

export class HayRideWatch {
  game: HayGame;
  ride: HayRide;

  constructor(game: HayGame) {
    this.game = game;
    this.ride = new HayRide(undefined, createRandom(game.seed ^ 0x4a71));
  }

  update(dt: number, ridden: object | null, input: object): void {
    const g = this.game;
    const t = g.trailer;
    g.updateTrailerLoad(dt, ridden, input);
    t.update(dt, g.loadCtx);
    g.handleLoadEvents(t.events);
    g.noteFolded(t, ridden);
    g.weighBaleTrailer(t);
    const m = t.motion;
    const active = t.hitched && isRidden(ridden) && ridden.quad === t.tractor;
    const free = (c: HayGirl) => c.availability({ mine: 'hayFell' }).free; // a girl who fell off is still free to catch it up

    // Whoever has come off is straight after it, running, and nobody waits for the tractor to stop.
    for (const c of g.companions) {
      if (!c.hayFell || !c.fsm.is('idle')) continue;
      if (!active) c.hayFell = false;
      else if (free(c)) {
        const slot = t.freeSlot(c.root.position);
        if (slot) c.boardTrailer(t, slot, { chase: true });
      }
    }
    const girls = g.companions.map((c) => ({
      id: c.character.id,
      free: free(c) && !c.hayFell,
      aboard: c.onHayRide && c.trailer === t,
      dist: c.root.position.distanceTo(t.model.position),
      seatX: c.traSlot ? c.traSlot.side * 0.5 : 0,
    }));
    for (const ev of this.ride.update(dt, { active, speed: m.speed, omega: m.omega, jolt: m.jolt, girls })) {
      const c = girlOf(g.companions, ev.girl);
      if (!c) continue;
      if (ev.type === 'board') {
        const slot = t.freeSlot(c.root.position);
        if (slot && c.boardTrailer(t, slot)) sayNow(c, 'hayBoard');
      } else if (ev.type === 'leave') getOff(c);
      else if (ev.type === 'lie') {
        c.hayLie(true);
        sayNow(c, 'hayLie');
      } else if (ev.type === 'sit') c.hayLie(false);
      else if (ev.type === 'bump') {
        for (const o of g.companions) o.hayFlail();
        sayNow(c, 'hayBump');
      } else if (ev.type === 'slide') {
        if (c.slideOffTrailer(ev.side)) this.ride.clear(ev.girl);
      }
    }
    // A girl who has just landed says so, and the other one sees it.
    for (const c of g.companions) {
      if (!c.hayLanded || c.hayLandedSaid) c.hayLandedSaid &&= c.hayLanded;
      else {
        c.hayLandedSaid = true;
        const [own, other] = c.trailer && g.bigs.of(c.trailer)?.kind === 'utv' ? ['utvTipOut', 'utvTipLaugh'] : c.trailer === g.tipTrailer ? ['trailerTipOut', 'trailerTipLaugh'] : ['hayFall', 'hayFallOther'];
        sayNow(c, own);
        g.hayLater.push({ left: 1.2, girl: c.others()[0], key: other });
      }
    }
    for (const l of g.hayLater) l.left -= dt;
    for (const l of g.hayLater.filter((x) => x.left <= 0)) sayNow(l.girl, l.key);
    g.hayLater = g.hayLater.filter((x) => x.left > 0);
  }
}

// On the feature list (src/features.ts): every frame.
export const hayRideFeature = defineFeature({
  name: 'updateHayRide',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  needs: NEEDS,
  setup: (game) => {
    if (!isHayGame(game)) throw new Error('updateHayRide needs the bale trailer, the girls and the load on it');
    return new HayRideWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Hay ride', host.ride.p, HAYRIDE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, frame.ridden, frame.input),
});
