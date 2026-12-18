// You arriving in your car (#229; #1890, from game.ts): today's arrival dealt and the cars built in the load (`addCars`), and once everything
// is on its wheels, you and the girls sat in them with the engines running (`arriveInCar`). What follows is the arrival's feature
// (arrivalFeature.ts), and the dealing and the morning itself are arrival.ts. Tested on a stand-in game in tests/contestsLoadParts.test.js.

import { registerTuning, TUNE } from '../core/tuning.ts';
import { createRandom } from '../core/random.ts';
import { DEFAULT_ARRIVAL_PARAMS, ARRIVAL_PARAM_RANGES, dealArrival, liftSeats, carsAway, Arrival } from './arrival.ts';
import { girlsLeftOut } from '../npc/leftOut.ts';
import { CHARACTERS } from '../npc/characters.ts';
import { CAR_KINDS } from '../npc/carGo.ts';
import { FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../vehicle/quadSpecs.ts';
import { placesAt, type PlacesLayout } from '../achievements/snapshot.ts';
import type { RideMount, RideSlot } from '../npc/girlState.ts';

interface Spot { x: number; z: number }
type Deal = ReturnType<typeof dealArrival>;

/** A seat in a car, and the seats (vehicle/utvMount.ts). */
type Slot = RideSlot & { name: string };
interface Seats extends RideMount { slots: Record<string, Slot | undefined> }
interface CarUnit { quad: { position: Spot, engine: { runWarm(): void }, belts?: { buckledIn(seat: string): void } | null } }
interface CarEntry { kind?: string; car?: boolean; spec: { owner?: string | null }; unit?: CarUnit | null; mount?: Seats | null; ride?: { ask(id: string): void } | null }

/** What building the cars reads and writes. */
interface CarsGame {
  seed: number;
  world: { layout: { cars: Record<string, Spot> } };
  bigs: { push(entry: object): void };
  arrivalParams?: typeof DEFAULT_ARRIVAL_PARAMS;
  arrivalDeal?: Deal;
  carsAway?: string[];
  addCab(at: Spot, spec: object): CarUnit;
}
const isCarsGame = (g: object): g is CarsGame => ['seed', 'world', 'bigs', 'addCab'].every((n) => n in g);

/**
 * How you arrive this morning (farm/arrival.ts): which girls you gave a lift, dealt from today's stream. A girl who came with you left her car
 * at home. The girls' own cars (vehicle/carModel.ts) are by the Dutch barn unless she came with you: built and ridden like the Tor and the
 * Crag, so they are in `bigs` too (`car` set, no unit while at home), but each is driven only by its owner (spec.owner) and minds if you take
 * it. Your own car (#229) is always here, pulled up on the pad.
 */
export function addCars(game: object): void {
  if (!isCarsGame(game)) throw new Error('the cars need the seed, the layout and the big vehicles');
  const p = { ...DEFAULT_ARRIVAL_PARAMS };
  game.arrivalParams = p;
  registerTuning(TUNE.girlsDo, 'Arriving in your car', p, ARRIVAL_PARAM_RANGES);
  const deal = dealArrival(createRandom(game.seed ^ 0x2291), girlsLeftOut(location.search) ? [] : CHARACTERS.map((ch) => ch.id), p);
  game.arrivalDeal = deal;
  const carSpecs: Record<string, { owner?: string }> = { finch: FINCH_SPEC, griffin: GRIFFIN_SPEC };
  const away: string[] = carsAway(deal, (g: string) => CAR_KINDS.find((k) => carSpecs[k]?.owner === g));
  game.carsAway = away;
  for (const kind of CAR_KINDS) {
    const spec = carSpecs[kind];
    game.bigs.push({ kind, spec, car: true, unit: away.includes(kind) ? null : game.addCab({ ...game.world.layout.cars[kind] }, spec), mount: null, ride: null });
  }
  game.bigs.push({ kind: 'vauclair', spec: VAUCLAIR_SPEC, car: true, unit: game.addCab({ ...game.world.layout.cars.vauclair }, VAUCLAIR_SPEC), mount: null, ride: null });
}

/** A girl, as the morning seats her. */
interface SeatedGirl {
  character: { id: string };
  name: string;
  rig: { settle(): void };
  sitInNow(seats: Seats, slot: Slot): boolean;
}

/** What the morning reads and writes. */
interface ArrivalGame {
  world: { layout: PlacesLayout };
  bigs: { first(kind: string): CarEntry | undefined, cabs(): CarEntry[] };
  companions: SeatedGirl[];
  arrivalDeal: Deal;
  drivingTest: { away: boolean };
  carsHost: { startTestMorning(): void };
  arrival?: Arrival | null;
  startPlaces?: unknown;
  mount(unit: CarUnit): void;
}
const isArrivalGame = (g: object): g is ArrivalGame => ['world', 'bigs', 'companions', 'arrivalDeal', 'drivingTest', 'carsHost', 'mount'].every((n) => n in g);

/**
 * The morning (#229, farm/arrival.ts): you are sat in your car on the pad by the Dutch barn, engine running and warm. A girl you gave a lift is
 * sat in it with you; each of the others is at the wheel of her own car beside it, engine running too. Done once the cars are on their wheels.
 */
export function arriveInCar(game: object): void {
  if (!isArrivalGame(game)) throw new Error('the morning needs the cars, the girls and the day dealt');
  const mine = game.bigs.first('vauclair');
  if (!mine?.unit) return;
  mine.unit.quad.engine.runWarm();
  game.mount(mine.unit);
  game.startPlaces = placesAt(mine.unit.quad.position, game.world.layout); // the end of the road doesn't count until you've left it (achievements/snapshot.ts)
  const seats: Record<string, string | undefined> = liftSeats(game.arrivalDeal.lift);
  game.carsHost.startTestMorning();
  for (const c of game.companions) {
    const id = c.character.id;
    if (game.drivingTest.away && id === 'amy') continue; // she is off to her test, not sat in the car
    const own = game.bigs.cabs().find((l) => l.car && l.spec.owner === id && l.unit);
    const l: CarEntry | undefined = seats[id] ? mine : own;
    const slot = l?.mount?.slots[seats[id] ?? 'driver'];
    if (!l?.mount || !l.unit || !slot || !c.sitInNow(l.mount, slot)) continue;
    // Sat and belted from the start, so the belt is laid over her behind the start card (layBeltsAhead), not in a frame of play (#1818).
    c.rig.settle();
    l.unit.quad.belts?.buckledIn(slot.name);
    l.ride?.ask(id); // she stays sat until the morning lets her out (farm/arrivalFeature.ts)
    if (l !== mine) l.unit.quad.engine.runWarm();
  }
  game.arrival = new Arrival(game.arrivalDeal);
  if (game.drivingTest.away) game.arrival.out.add('amy');
}

/** This morning in a line, for the Girls tab and the console (farm/arrival.ts). */
export function describeArrival(game: { arrival?: Arrival | null, companions: SeatedGirl[] }): string {
  return game.arrival ? game.arrival.describe(Object.fromEntries(game.companions.map((c) => [c.character.id, c.name]))) : 'you did not arrive in your car today';
}
