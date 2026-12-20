// The morning's arrival (#1890, from game.ts's updateArrival): each girl let out of the car she arrived in when her time comes (arrival.ts), and
// her own switched off as she gets out, most days. The arrival itself is dealt and set up on the game (game.arrival, arriveInCar), as the
// Girls tab and the console describe it. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlById, type Bigs, type CarGirl } from '../npc/carGame.ts';

interface ArrivalEvent { girl: string; from: string; leaveRunning?: boolean }
interface ArrivalGame {
  /** this morning's, set once the cars are on their wheels (arriveInCar, after the list is set up), and never when you did not arrive in yours */
  arrival?: { done: boolean, update(dt: number, ctx: { youIn: boolean, seated: Set<string> }): ArrivalEvent[] } | null;
  bigs: Bigs;
  companions: CarGirl[];
  riddenUnit: unknown;
}
const isArrivalGame = (g: object): g is ArrivalGame => ['bigs', 'companions', 'riddenUnit'].every((n) => n in g);

export function updateArrival(game: ArrivalGame, dt: number): void {
  const { arrival: a, bigs, companions } = game;
  if (!a || a.done) return;
  const mine = bigs.first('vauclair');
  const seated = new Set<string>();
  for (const c of companions) {
    const l = bigs.cabs().find((x) => x.mount && c.onHayRide && c.trailer === x.mount);
    const own = l?.spec.owner === c.character.id && c.traSlot?.name === 'driver';
    if (l && c.fsm.is('onTrailer') && !c.fsm.data?.leaving && (l === mine || own)) seated.add(c.character.id);
  }
  for (const e of a.update(dt, { youIn: !!mine && game.riddenUnit === mine.unit, seated })) {
    const c = girlById(companions, e.girl);
    const l = bigs.cabs().find((x) => x.mount && c?.trailer === x.mount);
    if (!c || !l) continue;
    if (e.from === 'own' && !e.leaveRunning) l.unit?.quad.engine.setIgnition(false); // she's parked: she switches off as she gets out, most days
    else c.voice.say('liftThanks', { chance: 0.8 });
    l.ride?.dismiss(e.girl);
    c.leaveTrailer();
  }
}

// On the feature list (src/features.ts): every frame.
export const arrivalFeature = defineFeature({
  name: 'updateArrival',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'event',
  needs: ['arrival', 'bigs', 'companions', 'riddenUnit'],
  setup: (game) => {
    if (!isArrivalGame(game)) throw new Error('updateArrival needs the arrival, the cars and the girls');
    return game;
  },
  update: (game, frame) => updateArrival(game, frame.dt),
});
