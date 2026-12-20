// The girls' cars (#1890, from game.ts's updateCars): the go clock, and each owner minding you taking hers (carGo.js Borrowing): when she sees
// you drive off in it, when you bring it back, and, sat in it with you, what she thinks of your driving. A go in her car is offered and started
// on the game (carGoContext, handleCarGoEvent), as the girls' chooser asks it, and game.borrowing is read by the Girls tab. Minding you taking
// her car is a reaction, so it runs with the girls on hold too. Tested on a stand-in game in tests/carFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { CarGo, CAR_GO_PARAM_RANGES, CAR_KINDS } from './carGo.ts';
import { type Bigs, type CarGirl, type CarQuad } from './carGame.ts';

interface BorrowedCar extends CarQuad { faults: { levels: Record<string, number> }; bog: { stuck: boolean } }
interface BorrowEvent { type: 'taken' | 'ridden' | 'back'; favour?: number; damaged?: boolean }
interface CarsGame {
  carGo: CarGo;
  bigs: Bigs<BorrowedCar>;
  companions: CarGirl[];
  riddenUnit: unknown;
  borrowing: Record<string, { update(s: object): BorrowEvent[] }>;
  favour: { add(id: string, amount: number): void };
}
const isCarsGame = (g: object): g is CarsGame => ['carGo', 'bigs', 'companions', 'riddenUnit', 'borrowing', 'favour'].every((n) => n in g);

const KEYS = { taken: 'carTaken', ridden: 'carRidden', back: 'carBack' };

export class Cars {
  game: CarsGame;
  /** car kind -> seconds you have been pottering along in it with Jess beside you */
  slowFor = new Map<string, number>();

  constructor(game: CarsGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { carGo, bigs, companions, borrowing, favour } = this.game;
    carGo.update(dt);
    for (const kind of CAR_KINDS) {
      const l = bigs.first(kind);
      if (!l?.unit) continue;
      const q = l.unit.quad;
      const owner = companions.find((c) => c.character.id === l.spec.owner);
      if (!owner) continue;
      const driving = this.game.riddenUnit === l.unit;
      const herIn = owner.onHayRide && owner.trailer === l.mount;
      const sees = !herIn && owner.root.position.distanceTo(q.position) < carGo.p.seenRange;
      const faults = Object.values(q.faults.levels).filter((v) => v > 0.05).length;
      for (const e of borrowing[kind].update({ driving, herIn, sees, faults, bogged: q.bog.stuck })) {
        if (e.favour) favour.add(owner.character.id, e.favour);
        const key = e.type === 'back' && e.damaged ? 'carBackDamaged' : KEYS[e.type];
        owner.voice.say(key, { urgent: true, force: e.type !== 'ridden' });
      }
      // Sat beside you in her own car: Amy can't bear it fast, Jess can't bear it slow, and neither likes it stalled.
      if (!driving || !herIn) {
        this.slowFor.set(kind, 0);
        continue;
      }
      if (q.engine.events.some((ev) => ev.type === 'stalled')) owner.voice.say('carStalled', { urgent: true });
      const fast = owner.character.id === 'amy' ? 18 : Infinity; // m/s, about 40 mph
      if (Math.abs(q.speed) > fast) owner.voice.say('carTooFast', { urgent: true });
      const slowFor = q.engine.isRunning && Math.abs(q.speed) > 1 && Math.abs(q.speed) < 7 ? (this.slowFor.get(kind) ?? 0) + dt : 0;
      this.slowFor.set(kind, slowFor);
      if (owner.character.id === 'jess' && slowFor > 20) {
        owner.voice.say('carTooSlow', { urgent: true });
        this.slowFor.set(kind, 0);
      }
    }
  }
}

// On the feature list (src/features.ts): every frame, the girls on hold or not.
export const carsFeature = defineFeature({
  name: 'updateCars',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'event',
  needs: ['bigs', 'borrowing', 'carGo', 'companions', 'favour', 'riddenUnit'],
  setup: (game) => {
    if (!isCarsGame(game)) throw new Error('updateCars needs the girls\' cars, their owners and their favour');
    return new Cars(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Their cars', host.game.carGo.p, CAR_GO_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
