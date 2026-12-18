// What the farm keeps between loads, and when (#1890, from game.ts): the save written as you play and when you leave, a save from the console put
// in for the next load, the farm forgotten, and the rest of the day put back once everything is built (the vehicles are put back as they are
// dealt, farm/vehicleDeal.ts). farm/farmSave.ts reads and writes the browser's storage, and farm/farmState.ts each vehicle and the girls.
// The game makes one (`game.farmKeeper`); what it sets on the game (when the farm started, was saved or was wiped) the panel and console read.
// Tested on a stand-in game in tests/dealLoadParts.test.js, and its keys against the old saves in tests/saveCompat.test.js.

import { Vector3 } from 'three';
import { LAYOUT_RESET_TOAST, writeSave, wipeSave, validSave, type DEFAULT_FARM_PARAMS, type SaveStorage } from './farmSave.ts';
import { captureFleet, captureGirls, restoreGirls, type GirlsGame, type KeptUnit } from './farmState.ts';
import { keepAway } from './arrival.ts';
import { BOOSTER_ID } from '../items/boosterPack.ts';
import { needs } from '../core/needs.ts';

/** Something the farm keeps: it writes itself out as plain data. */
interface Keeps { toJSON(): unknown }
/** Something the farm puts back from what it kept. */
interface Restores { restore(data: unknown): void }
type KeptThing = Keeps & Restores;

/** A vehicle, as the save reads it (farm/farmState.ts captureFleet). */
interface SavedUnit { barnFind?: Keeps | null }

/** A thing that can be left lying in a field (items/lostThings.ts), as the save puts it back. */
interface LyingThing { putDown(at: Vector3, yaw: number): void }

/** A battery, as the save keeps it: one that is out of its vehicle, and where it is. */
interface Battery { out?: boolean, where?: string }

/** The save as the rest of the day is put back from it (farm/farmSave.ts). */
interface Saved {
  [part: string]: unknown; // the rest of the save, read and checked where it is put back
  vehicles?: unknown;
  girls?: unknown;
  bucket?: unknown;
  learnt?: unknown;
  records?: unknown;
  challenges?: unknown;
  photos?: unknown;
  shows?: unknown;
  road?: unknown;
  mot?: unknown;
  headgear?: unknown;
  spares?: unknown;
  batteries?: unknown;
  boosterPack?: unknown;
  generator?: unknown;
  lostThings?: unknown;
  keys?: unknown;
  tools?: unknown;
}

/** What the keeper reads and sets on the game. */
export interface KeeperGame extends GirlsGame { // the girls' part of the save reads and puts back what GirlsGame names (farm/farmState.ts)
  farm: { day: number, seeded?: boolean, save?: Saved | null, layoutReset?: boolean };
  farmSeed: number;
  farmStorage: SaveStorage | null;
  farmParams: typeof DEFAULT_FARM_PARAMS;
  farmStarted?: boolean;
  farmClock?: number;
  farmSavedAt?: number;
  farmWiped?: boolean;
  paused: boolean;
  hud: { toast(text: string, seconds: number): void };
  fleetIds: string[];
  units: (SavedUnit & KeptUnit)[];
  history: { settingsFor(unit: SavedUnit): unknown };
  rackLoads: { rackSave(unit: SavedUnit): unknown };
  cabCargoSave(unit: SavedUnit): unknown;
  world: { layout: { dealtFieldNames?: unknown }, wear: { toJSON(o: { lane: boolean }): unknown } };
  market: Keeps;
  shed: Keeps;
  carsAway: string[];
  bigs: { first(kind: string): { spec: { id: string } } | null }; // a car away today is always on the list (farm/arrival.ts)
  podRack: { at: Record<string, string> };
  achievements: KeptThing;
  discoveries: KeptThing;
  records: KeptThing & { extra: unknown[] };
  challenges: KeptThing;
  photos: { wall: KeptThing, view: { refresh(): void } };
  showKeeper: KeptThing & { recordLine(): unknown, shelf(): unknown };
  trafficHost: { road: KeptThing, postSave(): unknown };
  villageHost: { mot?: KeptThing | null };
  notebook: { book: Keeps };
  stories: unknown;
  spares: KeptThing;
  generator: KeptThing;
  lost: KeptThing & { lying: Record<string, { x: number, z: number, yaw: number }> };
  lostItems(): Record<string, { item: LyingThing } | undefined>;
  keyBoard: KeptThing;
  toolBoard: KeptThing;
  headgear: Restores & { capture(): unknown, onHooks(): unknown };
  helmetHooks: { show(on: unknown): void };
  baleRig: { yard: Keeps };
  logStack?: { toJSON(day: number): object } | null;
  splitterFitted?: boolean;
  hay?: Keeps | null;
  mowGrid?: Keeps | null;
  spray?: Keeps | null;
  harrow?: Keeps | null;
  boosterPack: { engine: { battery: number }, where?: string };
  batteries: Map<string, Battery>;
  jobBoardView: { refresh(): void };
  trophyShelf?: { show(shelf: unknown): void } | null;
  power: { restoreBatteries(data: unknown): void, restoreBoosterPack(data: unknown): void };
  sparesShelf: { showParcel(): void };
  showRack(): void;
}

/** The farm's save: when it is written, what goes in it, and the rest of the day put back from it. */

/** The model id of a car away today, which is always on the list (farm/arrival.ts): the JavaScript threw on one that wasn't. */
function carAway(g: KeeperGame, kind: string): string {
  const big = g.bigs.first(kind);
  if (!big) throw new TypeError(`no ${kind} on the list to be away`);
  return big.spec.id;
}

export class FarmKeeper {
  game: KeeperGame;
  clock: () => number;

  /** `clock` is the wall clock's time in ms, kept in the save as when it was written. */
  constructor(game: KeeperGame, clock: () => number) {
    this.game = game;
    this.clock = clock;
  }

  /** The first moment of play makes this day count (and hides Continue and New farm); after that it saves every so often. */
  update(dt: number): void {
    const g = this.game;
    if (g.paused) return;
    if (!g.farmStarted) {
      g.farmStarted = true;
      document.getElementById('overlay')?.classList.add('started');
      if (this.save() && g.farm.layoutReset) g.hud.toast(LAYOUT_RESET_TOAST, 6); // the save now carries the new layout, so it is said once
    }
    g.farmClock = (g.farmClock ?? 0) + dt;
    if (g.farmClock < g.farmParams.saveEvery) return;
    g.farmClock = 0;
    this.save();
  }

  /** Saves the farm, once you've started playing and unless it's a seeded game. Returns whether it saved. */
  save(): boolean {
    const g = this.game;
    if (g.farm.seeded || !g.farmStarted || g.farmWiped) return false;
    const ok = writeSave(g.farmStorage, this.captureFarm());
    if (ok) g.farmSavedAt = performance.now();
    return ok;
  }

  /**
   * Puts a save (as JSON, from `save copy`) in the browser for the next load, for a bug that only shows on a remembered farm. This game
   * stops saving, so it doesn't write over it. Throws if it isn't a save.
   */
  loadJson(json: string): string {
    const g = this.game;
    let save;
    try {
      save = JSON.parse(json);
    } catch (e) {
      throw new Error(`that isn't JSON (${e instanceof Error ? e.message : e})`);
    }
    if (!validSave(save)) throw new Error('that JSON is not a farm save (it needs version, day and farmSeed)');
    if (!writeSave(g.farmStorage, save)) throw new Error("the browser wouldn't store it");
    g.farmWiped = true;
    return `stored day ${save.day}: reload the page (without ?seed=) to play day ${save.day + 1}`;
  }

  /** Forgets the farm: the next load deals a new one. Nothing is saved from this game after it. */
  wipe(): void {
    const g = this.game;
    wipeSave(g.farmStorage);
    g.farmWiped = true;
  }

  /** Everything the farm keeps, as plain data (farm/farmSave.ts writes it). */
  captureFarm(): Record<string, unknown> & { day: number, farmSeed: number } {
    const g = this.game;
    const vehicles = captureFleet(g.units, (unit: SavedUnit) => ({ settings: g.history.settingsFor(unit), barnFind: unit.barnFind?.toJSON(), rack: g.rackLoads.rackSave(unit), cargo: g.cabCargoSave(unit) }));
    return {
      day: g.farm.day,
      farmSeed: g.farmSeed,
      savedAt: this.clock(),
      fleet: g.fleetIds,
      fieldNames: g.world.layout.dealtFieldNames, // what the farm's fields are called, kept so a change to the list never renames them (world/fieldNames.js)
      market: g.market.toJSON(),
      shed: g.shed.toJSON(),
      vehicles: keepAway(vehicles, g.farm.save?.vehicles, g.carsAway.map((k) => carAway(g, k))), // its unit isn't built, and a car is the first of its model, so its id is the model's (#1340). A girl's car that stayed at home today keeps what it had (farm/arrival.ts)
      pods: { ...g.podRack.at },
      girls: captureGirls(g),
      bucket: g.achievements.toJSON(),
      learnt: g.discoveries.toJSON(),
      records: g.records.toJSON(),
      challenges: g.challenges.toJSON(),
      photos: g.photos.wall.toJSON(),
      shows: g.showKeeper.toJSON(),
      road: g.trafficHost.road.toJSON(),
      post: g.trafficHost.postSave(), // the running joke between Bev, the post's driver, and Jess (#122); read back by the traffic host
      mot: g.villageHost.mot?.toJSON(),
      logbook: g.notebook.book.toJSON(),
      stories: g.stories,
      spares: g.spares.toJSON(),
      generator: g.generator.toJSON(),
      lostThings: g.lost.toJSON(),
      keys: g.keyBoard.toJSON(),
      tools: g.toolBoard.toJSON(),
      headgear: g.headgear.capture(),
      bales: g.baleRig.yard.toJSON(),
      logs: g.logStack ? { ...g.logStack.toJSON(g.farm.day), fitted: g.splitterFitted } : undefined,
      hay: g.hay?.toJSON(),
      mowing: g.mowGrid?.toJSON(),
      spray: g.spray?.toJSON(),
      harrow: g.harrow?.toJSON(),
      lane: g.world.wear.toJSON({ lane: true }),
      boosterPack: { charge: g.boosterPack.engine.battery, where: g.boosterPack.where === 'charger' ? 'charger' : 'loose' },
      batteries: Object.fromEntries([...g.batteries].filter(([id, b]) => id !== BOOSTER_ID && b.out).map(([id, b]) => [id, { where: b.where === 'charger' ? 'charger' : 'loose' }])),
    };
  }

  /** The rest of what the farm remembers, once everything is built: the girls, the bucket list and the records (the logbook does its own). */
  restoreDay(): void {
    const g = this.game;
    const save = g.farm.save;
    if (!save) return;
    restoreGirls(g, save.girls, g.farmParams);
    g.showRack(); // a coat left over a quad's rack or a gate yesterday is still there, and not on the barn's rack (#186)
    g.achievements.restore(save.bucket);
    g.discoveries.restore(save.learnt);
    g.records.restore(save.records);
    g.challenges.restore(save.challenges);
    g.photos.wall.restore(save.photos);
    g.photos.view.refresh();
    g.showKeeper.restore(save.shows);
    g.trafficHost.road.restore(save.road);
    g.villageHost.mot?.restore(save.mot);
    g.records.extra = [g.showKeeper.recordLine()];
    g.jobBoardView.refresh();
    g.trophyShelf?.show(g.showKeeper.shelf());
    g.headgear.restore(save.headgear);
    g.helmetHooks.show(g.headgear.onHooks());
    g.spares.restore(save.spares);
    g.power.restoreBatteries(save.batteries);
    g.power.restoreBoosterPack(save.boosterPack);
    g.generator.restore(save.generator);
    this.restoreLostThings(save.lostThings);
    g.keyBoard.restore(save.keys);
    g.toolBoard.restore(save.tools);
    g.sparesShelf.showParcel();
  }

  /** Back from the save: each thing that was lying out is where it was left. */
  restoreLostThings(data: unknown): void {
    const g = this.game;
    g.lost.restore(data);
    const items = g.lostItems();
    for (const [kind, at] of Object.entries(g.lost.lying)) needs(items[kind], `the lost ${kind}`).item.putDown(new Vector3(at.x, 0, at.z), at.yaw);
  }
}
