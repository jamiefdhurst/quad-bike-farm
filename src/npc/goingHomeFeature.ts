// Going home (#1890, from game.ts's updateGoingHome): each frame of the leaving, each car seen off, Amy tutting at Jess's, what has got away
// hidden, and the card brought up when all have gone (goingHome.js). Sending them (sendGirlsHome, sendHome, driveHome, girlGone) stays on the
// game, as calling it a day, the panel and the console start it. Tested on a stand-in game in tests/carFeatures.test.js and
// tests/goingHomeCars.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { hasGone, GOING_HOME_PARAM_RANGES, type HomeLayout, type HomeParams } from './goingHome.ts';
import { girlById, type Bigs, type CarGirl } from './carGame.ts';

/** The leaving (goingHome.ts GoingHome), as this reads it. */
interface Leaving {
  active: boolean;
  p: HomeParams;
  girls: Record<string, { how: string, state: string }>;
  gone(id: string): void;
  setOff(id: string): void;
  update(dt: number, standing: Record<string, boolean | undefined>): { type: string, girl: string }[];
}
interface GoingHomeGame {
  goingHome: Leaving;
  companions: CarGirl[];
  bigs: Bigs;
  /** girl id -> the car she is driving home in */
  homeKinds: Record<string, string>;
  /** girl id -> which way she drives out */
  homeVia: Record<string, string>;
  world: { layout: HomeLayout };
  /** the lane's traffic: a feature set up after this one (visitors/trafficHost.ts), so it is not asked for at setup */
  trafficHost?: { gate(which: string): { set(shut: boolean, blockers: unknown[]): void } | null | undefined, blockers(): unknown[] };
  driveHome(c: CarGirl | undefined): void;
  girlGone(id: string, o?: { gaveUp?: boolean }): void;
  finishCallingIt(): void;
}
const ASKS = ['goingHome', 'companions', 'bigs', 'homeKinds', 'homeVia', 'world', 'driveHome', 'girlGone', 'finishCallingIt'];
const isGoingHomeGame = (g: object): g is GoingHomeGame => ASKS.every((n) => n in g);

export function updateGoingHome(game: GoingHomeGame, dt: number): void {
  const gh = game.goingHome;
  if (!gh.active) return;
  const { companions, bigs } = game;
  for (const [id, g] of Object.entries(gh.girls)) {
    if (g.state === 'gone') continue;
    const c = girlById(companions, id);
    if (g.how === 'lift') {
      if (c?.onHayRide && c.fsm.is('onTrailer') && c.trailer === bigs.mountOf('vauclair')) gh.gone(id);
      continue;
    }
    const q = bigs.unitOf(game.homeKinds[id])?.quad;
    if (!q) continue;
    if (q.speed > 1.5) gh.setOff(id);
    if (hasGone(game.world.layout, gh.p, q.position, game.homeVia[id])) game.girlGone(id);
  }
  const standing = Object.fromEntries(companions.map((c) => [c.character.id, c.availability({ mine: 'goingHome' }).settled])); // sent again if so
  for (const ev of gh.update(dt, standing)) {
    if (ev.type === 'tut') girlById(companions, ev.girl)?.voice.say('carJessFast', { force: true });
    else if (ev.type === 'again') game.driveHome(girlById(companions, ev.girl));
    else if (ev.type === 'giveUp') game.girlGone(ev.girl, { gaveUp: true });
    else if (ev.type === 'done') {
      for (const c of companions) c.release('goingHome');
      const traffic = game.trafficHost;
      traffic?.gate('road')?.set(false, traffic.blockers());
      game.finishCallingIt();
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const goingHomeFeature = defineFeature({
  name: 'updateGoingHome',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'notices',
  needs: ['bigs', 'companions', 'driveHome', 'finishCallingIt', 'girlGone', 'goingHome', 'homeKinds', 'homeVia', 'trafficHost', 'world'],
  setup: (game) => {
    if (!isGoingHomeGame(game)) throw new Error('updateGoingHome needs the leaving, the cars and the girls');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsDo, 'Going home', game.goingHome.p, GOING_HOME_PARAM_RANGES)],
  update: (game, frame) => updateGoingHome(game, frame.dt),
});
