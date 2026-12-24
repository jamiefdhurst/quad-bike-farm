// What you and the girls ride on and pull, built as the farm loads (#1890, from game.ts's load): the bale trailer, how the girls get on and off
// things, the tractor's wheel arch, each UTV's bed and seats, the Tor's, Crag's and cars' benches, the tipping trailer, the field sprayer and the
// chain harrows, with their tuning in the order the Tune tab has always listed it. Each girl's ride draws from its own stream of the game's seed,
// so nothing here moves another deal. Tested on a stand-in game in tests/ridingLoadParts.test.js.

import type * as THREE from 'three';
import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { MUD_STATE_RANGES } from '../effects/quadMud.ts';
import { WEAR_LOOK_RANGES } from '../effects/mudCoat.ts';
import { DEFAULT_WOOD_LOAD_PARAMS, WOOD_LOAD_PARAM_RANGES } from '../items/woodLoad.ts';
import { addCabCargo, addUtvCargo, type CargoEntry, type CargoGame, type Carried } from '../vehicle/bedCargo.ts';
import { CAB_STAND, CRAG_REAR_STAND, CRAG_REAR_SEATS } from '../vehicle/cabModel.ts';
import { CARS, CAR_STAND } from '../vehicle/carModel.ts';
import { HarrowTrailer, DEFAULT_HARROW_TRAILER_PARAMS, HARROW_TRAILER_PARAM_RANGES } from '../vehicle/harrowTrailer.ts';
import { HayTrailer } from '../vehicle/hayTrailer.ts';
import { DEFAULT_REAR_ACCESS_PARAMS, REAR_ACCESS_PARAM_RANGES } from '../vehicle/rearAccess.ts';
import { SprayerTrailer, SPRAYER_PARAM_RANGES } from '../vehicle/sprayerTrailer.ts';
import { Tailgate, TAILGATE_PARAM_RANGES } from '../vehicle/tailgate.ts';
import { TipTrailer, TIP_TRAILER_PARAM_RANGES } from '../vehicle/tipTrailer.ts';
import { DEFAULT_TOW_PARAMS, TOW_PARAM_RANGES } from '../vehicle/towing.ts';
import { TractorMount } from '../vehicle/tractorMount.ts';
import { UtvBed, UTV_BED_PARAM_RANGES, DEFAULT_UTV_BED_PARAMS } from '../vehicle/utvBed.ts';
import { UtvMount } from '../vehicle/utvMount.ts';
import { DEFAULT_HAYSEAT_PARAMS } from './companionHayRide.ts';
import { DEFAULT_MOVE_PARAMS } from './companionMoves.ts';
import { DEFAULT_IDLE_POSE_PARAMS } from './poseMoves.ts';
import { UtvRide, UTV_RIDE_PARAM_RANGES, DEFAULT_UTV_RIDE_PARAMS } from './utvRide.ts';
import { DEFAULT_WAITING_PARAMS } from './waiting.ts';
import type { Quad } from '../vehicle/quad.ts';

interface Spot { x: number; z: number; yaw: number }
/** A trailer as it is set out in the yard: its box for the physics, where it stands, its wear and mud, its own numbers. */
interface Trailer { addObstacle(physics: unknown, RAPIER: unknown): void; place(x: number, z: number, yaw: number): void; coat: { coat: { look: object }, state: object }; p: object }
interface KitQuad {
  model: THREE.Object3D;
  // Where its seats are and which way they face, for the girls' mounts (vehicle/tractorMount.ts, vehicle/utvMount.ts).
  yaw: number;
  speed: number;
  position: THREE.Vector3;
  tipBed?: unknown;
  tipHold?: Record<string, number>;
  tailgate?: { open: number, p: object };
  luck(name: string): () => number; // its own streams of the day's chances (Quad): where what tips out of its bed lands
}
/** One of the big vehicles' entries, as the riding kit sets it up. */
interface KitEntry extends CargoEntry {
  car?: boolean;
  unit?: { id: string, quad: KitQuad } | null;
  bed?: { tip: number } | null;
  ride?: { p: typeof DEFAULT_UTV_RIDE_PARAMS } | null;
  mount?: unknown;
  petrolSaid?: boolean;
}

/** What the riding kit reads of the game. */
export interface RidingKitGame extends CargoGame {
  seed: number;
  physics: unknown;
  RAPIER: unknown;
  world: CargoGame['world'] & { groundHeightAt(x: number, z: number): number; layout: { trailer: Spot, tipTrailer: Spot, sprayer: Spot, harrows: Spot } };
  companions: object[];
  bigs: { list: KitEntry[], all(kind: string): KitEntry[], cabs(): KitEntry[], first(kind: string): KitEntry | null | undefined };
}

/** What the riding kit makes, for game.ts to keep: each is a field of the game that the rest of it reads. */
export interface Rides {
  trailer: HayTrailer<Quad>;
  haySeat: typeof DEFAULT_HAYSEAT_PARAMS;
  moveParams: typeof DEFAULT_MOVE_PARAMS;
  idlePoseParams: typeof DEFAULT_IDLE_POSE_PARAMS;
  waitingParams: typeof DEFAULT_WAITING_PARAMS;
  utvBedParams: typeof DEFAULT_UTV_BED_PARAMS;
  utvRideParams: typeof DEFAULT_UTV_RIDE_PARAMS;
  rearAccess: typeof DEFAULT_REAR_ACCESS_PARAMS;
  tipTrailer: TipTrailer<Quad>;
  towParams: typeof DEFAULT_TOW_PARAMS;
  woodLoadParams: typeof DEFAULT_WOOD_LOAD_PARAMS;
}

const set = (t: Trailer, game: RidingKitGame, at: Spot) => {
  t.addObstacle(game.physics, game.RAPIER);
  t.place(at.x, at.z, at.yaw);
};

/** Each Tor's, Crag's and car's seats as somewhere to ride, and the tub, load space or hatch behind them (vehicle/utvMount.ts, npc/utvRide.ts). */
function buildBenches(game: RidingKitGame): void {
  const ground = (x: number, z: number) => game.world.heightAt(x, z);
  const cars: Record<string, { rear: Record<string, { door: string }> }> = CARS;
  for (const l of game.bigs.cabs()) {
    const tor = l.kind === 'tor';
    // The 200TDi has a back bench too (CRAG_REAR_SEATS): the girls take it when the front's full, or now and then by choice. The cars
    // have two seats in front and two behind (CARS), reached past a tipped front seat as the 200TDi's are.
    const rear: Record<string, { door: string }> = l.car ? cars[l.kind].rear : tor ? {} : CRAG_REAR_SEATS;
    const nth = game.bigs.list.filter((b) => b.kind === l.kind).indexOf(l); // a second of a kind has its own stream and shares the first's tunings
    const first = nth > 0 ? game.bigs.first(l.kind)?.ride : null;
    const p = first?.p ?? { ...DEFAULT_UTV_RIDE_PARAMS, jessBedChance: 0, amyBedChance: 0, jessBedLoseChance: 0, amyBedLoseChance: 0 };
    const ride = new UtvRide(p, stream(game.seed, 'riders', l.kind, nth), { rear: Object.keys(rear), front: l.car ? ['left'] : undefined });
    l.ride = ride;
    if (!first) { // the first of a kind is the one the panel tunes; a second shares its numbers
      const names: Record<string, string> = { tor: 'Tor riders', crag: 'Crag riders', finch: 'Finch riders', vauclair: 'Vauclair riders' };
      registerTuning(TUNE.driving, names[l.kind] ?? 'Griffin riders', ride.p, UTV_RIDE_PARAM_RANGES);
    }
    l.mount = l.unit ? new UtvMount(l.unit.quad, ground, l.car ? CAR_STAND : { ...CAB_STAND, ...CRAG_REAR_STAND }, rear, { driver: !!l.car }) : null;
    if (l.unit) l.unit.quad.tipHold = { left: 0, driver: 0 }; // seconds a backrest stays tipped after you climb past it
    if (l.unit && (tor || l.kind === 'crag')) addCabCargo(game, l);
    else if (l.unit) {
      const hatch = (l.unit.quad.tailgate ??= new Tailgate()).p; // T lifts a car's hatch
      if (first) continue; // the panel tunes the first of a kind
      const hatches: Record<string, string> = { griffin: 'Griffin hatch', finch: 'Finch hatch' };
      registerTuning(TUNE.driving, hatches[l.kind] ?? 'Vauclair hatch', hatch, TAILGATE_PARAM_RANGES);
    }
  }
}

/**
 * The bale trailer, how the girls get on and off things, the tractor's arch, each UTV's bed and seats, the cabs' benches and the tipping
 * trailer, with their tuning: built in the load where they always were, before the mirrors. Returned for game.ts to keep.
 */
export function buildRides(game: RidingKitGame): Rides {
  const ground = (x: number, z: number) => game.world.heightAt(x, z);
  // The bale trailer in the yard, and the girls riding on it (vehicle/hayTrailer.ts, npc/hayRide.ts, npc/companionHayRide.ts).
  const trailer = new HayTrailer<Quad>({ scene: game.scene, world: game.world });
  set(trailer, game, game.world.layout.trailer);
  const haySeat = { ...DEFAULT_HAYSEAT_PARAMS };
  for (const c of game.companions) Object.assign(c, { hay: haySeat });
  // How they get on and off things, and stand about (npc/companionMoves.ts, npc/poseMoves.ts): one set for both.
  const moves = { moveParams: { ...DEFAULT_MOVE_PARAMS }, idlePoseParams: { ...DEFAULT_IDLE_POSE_PARAMS }, waitingParams: { ...DEFAULT_WAITING_PARAMS } };
  for (const c of game.companions) Object.assign(c, moves);
  // The tractor's wheel arch a girl sits up on (vehicle/tractorMount.ts); the tractor is built above, and her ride is a feature (npc/mudguardFeature.ts).
  for (const b of game.bigs.all('tractor')) if (b.unit) b.mount = new TractorMount(b.unit.quad, ground);
  // Each UTV's tipping bed, and the girls in its seats and bed (vehicle/utvBed.ts, npc/utvRide.ts, vehicle/utvMount.ts), tuned as one.
  const utvBedParams = { ...DEFAULT_UTV_BED_PARAMS };
  registerTuning(TUNE.driving, 'Yak bed', utvBedParams, UTV_BED_PARAM_RANGES);
  const utvRideParams = { ...DEFAULT_UTV_RIDE_PARAMS };
  registerTuning(TUNE.driving, 'Yak riders', utvRideParams, UTV_RIDE_PARAM_RANGES);
  game.bigs.all('utv').forEach((b, i) => {
    if (!b.unit) return;
    b.bed = b.unit.quad.tipBed = new UtvBed(utvBedParams); // the quad holds it too: its engine is under the bed (bonnet.js bedAccess, #924)
    b.ride = new UtvRide(utvRideParams, stream(game.seed, 'riders', b.kind, i));
    b.mount = new UtvMount(b.unit.quad, ground);
    b.petrolSaid = false; // the girls have remarked on it running badly on petrol
    addUtvCargo(game, b);
  });
  // The Tor's and Crag's benches: the same riding as the UTV's, with no bed to ride in.
  buildBenches(game);
  const rearAccess = { ...DEFAULT_REAR_ACCESS_PARAMS };
  registerTuning(TUNE.driving, 'Crag back seats', rearAccess, REAR_ACCESS_PARAM_RANGES);
  // The little tipping trailer behind any quad with a rack (or the tractor), and the girl who rides in it (vehicle/tipTrailer.ts, npc/trailerRide.ts).
  const tipTrailer = new TipTrailer<Quad>({ scene: game.scene, world: game.world, random: stream(game.seed, 'tipTrailerTipOut') });
  // The trailers' wear and the mud on them, settable like a vehicle's.
  registerTuning(TUNE.driving, 'Bale trailer wear', trailer.coat.coat.look, WEAR_LOOK_RANGES);
  registerTuning(TUNE.driving, 'Bale trailer mud', trailer.coat.state, MUD_STATE_RANGES);
  registerTuning(TUNE.driving, 'Tipping trailer wear', tipTrailer.coat.coat.look, WEAR_LOOK_RANGES);
  registerTuning(TUNE.driving, 'Tipping trailer mud', tipTrailer.coat.state, MUD_STATE_RANGES);
  set(tipTrailer, game, game.world.layout.tipTrailer);
  const towParams = { ...DEFAULT_TOW_PARAMS };
  const woodLoadParams = { ...DEFAULT_WOOD_LOAD_PARAMS }; // rounds and logs on the trailers: how many fit and what they weigh (items/woodLoad.ts)
  registerTuning(TUNE.driving, 'Tipping trailer', tipTrailer.p, TIP_TRAILER_PARAM_RANGES);
  registerTuning(TUNE.driving, 'Trailer tub', tipTrailer.bed.p, UTV_BED_PARAM_RANGES);
  registerTuning(TUNE.items, 'Wood on a trailer', woodLoadParams, WOOD_LOAD_PARAM_RANGES);
  registerTuning(TUNE.driving, 'Towing', towParams, TOW_PARAM_RANGES);
  return { trailer, haySeat, ...moves, utvBedParams, utvRideParams, rearAccess, tipTrailer, towParams, woodLoadParams };
}

/** The tipping trailer as the prompt and E see it. */
interface TipTub { cargo: unknown[]; bed: { tip: number }; freeCargoSpot(): number | null; load(item: Carried): void }
/** What the tipping trailer's prompt reads of the game. */
export interface TipTrailerGame {
  heldLoad(): Carried | null;
  loadName(item: Carried | null): string;
  farmJobs: { canForkMuck(): boolean, forkMuck(dt: number): unknown };
  muck: { full: boolean, empty: boolean };
}

/** What E at the tipping trailer does, and says: fork muck into it, stand what you carry in its tub, or how to tip it. */
export function tipTrailerPrompt(game: TipTrailerGame, t: TipTub): string | { text: string } {
  const item = game.heldLoad();
  if (!item) {
    if (game.farmJobs.canForkMuck()) return { text: game.muck.full ? 'The tub is full of muck   ·   [T] to tip it' : 'Hold [E] to fork muck into the trailer' };
    return { text: t.cargo.length || t.bed.tip > 0.02 || !game.muck.empty ? '[T] to tip the trailer' : 'The little tipping trailer   ·   [T] to tip it' };
  }
  const what = game.loadName(item);
  if (t.bed.tip > 0.02) return { text: `The tub is up   ·   [G] put the ${what} down` };
  if (t.freeCargoSpot() === null) return { text: `The trailer is full   ·   [G] put the ${what} down` };
  return `Put the ${what} in the trailer`;
}

/** What the field trailers and the tipping trailer's E read of the game, and what they put on it. */
export interface FieldTrailersGame extends TipTrailerGame {
  scene: THREE.Object3D;
  physics: unknown;
  RAPIER: unknown;
  world: { groundHeightAt(x: number, z: number): number; layout: { sprayer: Spot, harrows: Spot } };
  interaction: { add(thing: object): unknown };
  player: { isRiding: boolean };
  handsFull: boolean;
  tipTrailer: TipTub & { proxy: unknown };
}

/** The field sprayer and the chain harrows set out in the yard with their tuning, after the mirrors, and E at the tipping trailer. */
export function buildFieldTrailers(game: FieldTrailersGame): { sprayer: SprayerTrailer<Quad>, harrows: HarrowTrailer<Quad> } {
  const place = (t: Trailer, at: Spot) => {
    t.addObstacle(game.physics, game.RAPIER);
    t.place(at.x, at.z, at.yaw);
  };
  // The field sprayer behind a quad with a rack (vehicle/sprayerTrailer.ts; the job is world/spraying.ts).
  const sprayer = new SprayerTrailer<Quad>({ scene: game.scene, world: game.world });
  registerTuning(TUNE.driving, 'Sprayer trailer wear', sprayer.coat.coat.look, WEAR_LOOK_RANGES);
  registerTuning(TUNE.driving, 'Sprayer trailer mud', sprayer.coat.state, MUD_STATE_RANGES);
  place(sprayer, game.world.layout.sprayer);
  registerTuning(TUNE.driving, 'Sprayer trailer', sprayer.p, SPRAYER_PARAM_RANGES);
  // The chain harrows behind a tractor or a quad with a rack (vehicle/harrowTrailer.ts; the job is world/harrowing.js).
  const harrows = new HarrowTrailer<Quad>({ scene: game.scene, world: game.world, params: { ...DEFAULT_HARROW_TRAILER_PARAMS } });
  registerTuning(TUNE.driving, 'Harrows wear', harrows.coat.coat.look, WEAR_LOOK_RANGES);
  registerTuning(TUNE.driving, 'Harrows mud', harrows.coat.state, MUD_STATE_RANGES);
  place(harrows, game.world.layout.harrows);
  registerTuning(TUNE.driving, 'Harrows carrier', harrows.p, HARROW_TRAILER_PARAM_RANGES);
  const tip = game.tipTrailer;
  game.interaction.add({
    target: tip.proxy,
    priority: -1, // a can or the toolbox standing in the tub wins when you look at it
    isAvailable: () => !!game.heldLoad() || (!game.handsFull && !game.player.isRiding),
    prompt: () => tipTrailerPrompt(game, tip),
    feedback: 'putDown',
    interact: () => { // stand what you carry in the tub
      const item = game.heldLoad();
      if (item) tip.load(item);
    },
    hold: (dt: number) => game.farmJobs.forkMuck(dt),
    holdSound: 'muck', // forkfuls thrown into the tub (#2230)
  });
  return { sprayer, harrows };
}
