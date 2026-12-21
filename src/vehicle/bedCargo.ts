// Somewhere to stand what you carry on a vehicle (#1890, from game.ts): the Yak's bed, the Tor's tub and the Crag's load space, each a row of
// spots you look into with a can, the toolbox, the leads or a bottle in your hands (vehicle/cargoHold.ts), and what the save keeps of the
// tub and load space. Tested on a stand-in game in tests/ridingLoadParts.test.js.

import type * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { CargoHold, CARGO_PARAM_RANGES, type Cargo } from './cargoHold.ts';
import { DEF_LOAD_ROOM, DEF_LOAD_YAWS, DEF_LOAD_YAW } from './cragBody.ts';
import { TOR_TUB_ROOM } from './torBody.ts';
import { Tailgate, TAILGATE_PARAM_RANGES } from './tailgate.ts';
import { BED_CARGO_YAWS, BED_CARGO_YAW } from './utvModel.ts';

/** What is kept in a Tor's or Crag's back: the keys on the game. */
export const CAB_LOADS = ['petrolCan', 'premixCan', 'dieselCan', 'toolbox', 'leads', 'oilBottle'] as const;
type CabLoad = typeof CAB_LOADS[number];

/** Something you carry that can stand in a bed. */
export interface Carried extends Cargo { held?: boolean }

/** A bed's row of spots, as these read it (vehicle/cargoHold.ts), with what a tub or load space adds. */
export interface Hold {
  p: object;
  items: Carried[];
  freeSpot(): number | null;
  load(item: Carried, want?: number | null): boolean;
  holds(item: Carried): boolean;
  contents(): { spot: number, item: Carried }[];
  room?: { z0: number };
  backOpen?: () => boolean;
}

interface CargoQuad { model: THREE.Object3D; tailgate?: { open: number, p: object }; luck(name: string): () => number }
/** One of the big vehicles' entries, as the cargo reads and sets it. */
export interface CargoEntry {
  kind: string;
  unit?: { id: string, quad: CargoQuad } | null;
  bed?: { tip: number } | null;
  cargo?: Hold | null;
}

/** What a bed's spots read of the game. */
export interface BedGame {
  scene: THREE.Scene;
  world: { heightAt(x: number, z: number): number };
  player: { isRiding: boolean };
  interaction: { add(thing: object): unknown };
  heldLoad(): Carried | null;
  loadName(item: Carried | null): string;
}

/** What the vehicles' cargo reads of the game, and the things a tub keeps by their keys. */
export type CargoGame = BedGame & { bigs: { first(kind: string): CargoEntry | null | undefined, cabs(): CargoEntry[] } } & {
  [K in CabLoad]: Carried | null | undefined;
};

/** A row of cargo spots (`bedCargo0`...) and a `bedProxy` box on a model to look at: what you hold goes in, unless `blocked` says why not. */
export function addBedCargo(
  game: BedGame, quad: CargoQuad,
  { name, blocked, yawFor, host = null }: { name: string, blocked: () => string | null, yawFor: (item: { model: { name: string } }) => number, host?: THREE.Object3D | null },
): CargoHold {
  const bed = host ?? quad.model.getObjectByName('bed');
  const anchors: THREE.Object3D[] = [];
  for (let i = 0, a = bed?.getObjectByName('bedCargo0'); a; a = bed?.getObjectByName(`bedCargo${++i}`)) anchors.push(a);
  const hold = new CargoHold({ scene: game.scene, ground: (x: number, z: number) => game.world.heightAt(x, z), anchors, yawFor, random: quad.luck('tipOut') });
  game.interaction.add({
    target: bed?.getObjectByName('bedProxy'),
    priority: 1, // looking into the bed with something in your hands wins over the vehicle as a whole (and its tank)
    isAvailable: () => !!game.heldLoad() && !game.player.isRiding,
    prompt: () => {
      const what = game.loadName(game.heldLoad());
      const why = blocked();
      if (why) return { text: `${why}   ·   [G] put the ${what} down` };
      if (hold.freeSpot() === null) return { text: `It is full   ·   [G] put the ${what} down` };
      return `Put the ${what} in the ${name}`;
    },
    feedback: 'putDown',
    interact: () => {
      const item = game.heldLoad();
      if (item && !blocked()) hold.load(item);
    },
  });
  return hold;
}

/** The UTV's bed as somewhere to stand a can, the toolbox, the leads or a bottle (vehicle/cargoHold.ts). They tip out with the bed. */
export function addUtvCargo(game: CargoGame, b: CargoEntry): void {
  if (!b.unit) return;
  const yaws: Record<string, number | undefined> = BED_CARGO_YAWS;
  const yawFor = (item: { model: { name: string } }) => yaws[item.model.name] ?? BED_CARGO_YAW;
  b.cargo = addBedCargo(game, b.unit.quad, { name: "Yak's bed", blocked: () => ((b.bed?.tip ?? 0) > 0.02 ? 'The bed is up' : null), yawFor });
  if (game.bigs.first('utv') === b) registerTuning(TUNE.driving, 'Yak load', b.cargo.p, CARGO_PARAM_RANGES); // the panel tunes the first; a second keeps the defaults
}

/**
 * The Tor's tub and the 200TDi's load space: the same standing and loading as the UTV's bed, a tailgate dropped or a back door swung
 * out (vehicle/tailgate.ts). What stands there slides on the corners and the brakes (updateLooseBed) and goes over the open edge.
 */
export function addCabCargo(game: CargoGame, l: CargoEntry): void {
  if (!l.unit) return;
  const quad = l.unit.quad;
  const crag = l.kind === 'crag';
  const tail = (quad.tailgate ??= new Tailgate());
  const open = () => tail.open >= 0.6;
  const defYaws: Record<string, number | undefined> = DEF_LOAD_YAWS;
  const cargo = addBedCargo(game, quad, {
    name: crag ? "Crag's load space" : "Tor's tub",
    blocked: () => (crag && !open() ? 'The back door is shut   ·   [T] to open it' : null),
    yawFor: crag ? (item) => defYaws[item.model.name] ?? DEF_LOAD_YAW : () => BED_CARGO_YAW,
    host: quad.model,
  });
  l.cargo = cargo;
  cargo.room = crag ? DEF_LOAD_ROOM : TOR_TUB_ROOM;
  cargo.backOpen = open;
  if (game.bigs.first(l.kind) !== l) return; // the panel tunes the first of a kind
  if (crag) {
    registerTuning(TUNE.driving, 'Crag load', cargo.p, CARGO_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Crag back door', tail.p, TAILGATE_PARAM_RANGES);
  } else {
    registerTuning(TUNE.driving, 'Tor load', cargo.p, CARGO_PARAM_RANGES);
    registerTuning(TUNE.driving, 'Tor tailgate', tail.p, TAILGATE_PARAM_RANGES);
  }
}

/** The things loaded into a Tor's or Crag's tub or load space, as `{ spot, item }` with the item's key on the game, for the save. */
export function cabCargoSave(game: CargoGame, unit: unknown): { spot: number, item: CabLoad }[] {
  const l = game.bigs.cabs().find((x) => x.unit === unit && x.cargo);
  if (!l?.cargo) return [];
  const out: { spot: number, item: CabLoad }[] = [];
  for (const c of l.cargo.contents()) {
    const item = CAB_LOADS.find((k) => game[k] === c.item);
    if (item) out.push({ spot: c.spot, item });
  }
  return out;
}

const isCabLoad = (k: unknown): k is CabLoad => CAB_LOADS.some((c) => c === k);

/** A remembered farm has the tub and load space as they were left. */
export function restoreCabCargo(
  game: CargoGame & { farm: { save?: { vehicles?: Record<string, { cargo?: { item: string, spot: number }[] } | undefined> } | null }, rackLoads: { onRack(item: Carried): boolean } },
): void {
  for (const l of game.bigs.cabs()) {
    if (!l.unit || !l.cargo) continue;
    for (const c of game.farm.save?.vehicles?.[l.unit.id]?.cargo ?? []) {
      const item = isCabLoad(c.item) ? game[c.item] : null;
      if (item && !item.held && !game.rackLoads.onRack(item) && !l.cargo.holds(item)) l.cargo.load(item, c.spot);
    }
  }
}
