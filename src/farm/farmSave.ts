// The farm that remembers: one save in the browser, read when the page loads and written while you play. Each load is the next
// day. `?seed=N` ignores the save and never writes it, so a seeded game repeats exactly. Pure (the storage is passed in), tested.

import { linkedFarm } from '../core/gameSeeds.ts';
import { LAYOUT_VERSION } from '../world/layout.ts';
import { TOOL_BY_ID } from '../items/toolKit.ts';
import { isFiniteNumber, isInteger, isRecord, prop } from '../core/saveData.ts';

/**
 * A farm save as JSON.parse gave it, once `validSave` has passed it: a version, a day and a farm seed, and the rest of what it keeps unchecked
 * here, as each part's own restore checks it.
 */
export type Save = Record<string, unknown> & { version: number, day: number, farmSeed: number };
/** Where the save is kept: the browser's localStorage, or a stand-in. */
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
/** What this load is (openFarm). */
export interface FarmOpen {
  seeded: boolean;
  continuing: boolean;
  save: Save | null;
  day: number;
  farmSeed: number | null;
  layoutReset?: boolean;
}

export const SAVE_KEY = 'quadBikeFarm';
export const SAVE_VERSION = 2; // 2: vehicles are keyed by their model names (#589); a version 1 save is converted as it is read (migrateSave)
export const LAYOUT_RESET_TOAST = 'The farm has been laid out again. Your vehicles, money and the girls are as you left them.';

export const DEFAULT_FARM_PARAMS = {
  saveEvery: 30, // seconds of play between saves (it also saves when the tab is hidden or closed)
  overnightDrain: 0.05, // battery lost overnight with the key off
  flatOvernight: 0.02, // what's left of a battery when the key was left on overnight
  mudKept: 0.5, // fraction of a quad's mud still on it in the morning (the rest dries and drops off)
  laneKept: 0.5, // fraction of the green lane's ruts still there in the morning (the rest dries out)
  favourKept: 0.5, // fraction of each girl's favour that carries to the next day
  memoryKept: 0.5, // and of how far each feeling for what went well or badly sits from none (npc/memory.ts)
  frictionKept: 0.5, // fraction of the girls' friction that carries when they hadn't fallen out
  frictionFallenOut: 6, // their friction in the morning after a falling-out that wasn't made up (8 falls out again)
  endDayHour: 17, // hours after midnight: from then the barn's wall calendar lets you call it a day (sunset is 17:15)
  endDayHomeRadius: 20, // metres from the barn's middle each girl has to be within to call it a day
  endDayFade: 2.2, // seconds the screen takes to go black when you call it a day
  endDayHold: 1.4, // seconds it stays black, saying the day is done, before the next day loads
  recapLogLines: 5, // logbook lines on the end-of-day card (the latest)
  recapTickLines: 6, // bucket list items ticked today that the card names (the rest are counted)
  storySentences: 4, // sentences in the day's story on the card (the most notable things that happened, then the day's totals)
  storiesKept: 10, // days' stories kept in the save, to read on the wall calendar
  recapLock: 1, // seconds before a press dismisses the card, so the press that opened it does not
  recapJessDelay: 3, // seconds after Amy's sign-off that Jess has hers
};

export type FarmParams = typeof DEFAULT_FARM_PARAMS;

export const FARM_PARAM_RANGES = {
  saveEvery: [5, 300, 5],
  overnightDrain: [0, 0.5, 0.01],
  flatOvernight: [0, 0.3, 0.01],
  mudKept: [0, 1, 0.05],
  laneKept: [0, 1, 0.05],
  favourKept: [0, 1, 0.05],
  memoryKept: [0, 1, 0.05],
  frictionKept: [0, 1, 0.05],
  frictionFallenOut: [0, 10, 0.5],
  endDayHour: [12, 23, 0.25],
  endDayHomeRadius: [8, 60, 1],
  endDayFade: [0.5, 6, 0.1],
  endDayHold: [0.5, 5, 0.1],
  recapLogLines: [1, 12, 1],
  recapTickLines: [1, 12, 1],
  storySentences: [1, 8, 1],
  storiesKept: [1, 40, 1],
  recapLock: [0, 3, 0.1],
  recapJessDelay: [0, 8, 0.5],
};

/** The browser's localStorage, or null where it can't be had (a private window, blocked site data, tests). */
export function browserStorage(): SaveStorage | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    s.getItem(SAVE_KEY);
    return s;
  } catch {
    return null;
  }
}

/** Whether a parsed save is one this game can use: the right shape, whatever build wrote it (missing parts are dealt). */
export function validSave(save: unknown): save is Save {
  return (
    !!save &&
    typeof save === 'object' &&
    'version' in save &&
    isInteger(save.version) &&
    save.version >= 1 &&
    save.version <= SAVE_VERSION &&
    'day' in save &&
    isInteger(save.day) &&
    save.day >= 1 &&
    'farmSeed' in save &&
    isFiniteNumber(save.farmSeed)
  );
}

/** What each vehicle's id was before it became its in-game model name (#589), for saves written then. `plover` and `rusty` kept theirs. */
export const OLD_VEHICLE_IDS: Record<string, string | undefined> = {
  red: 'farm300', blue: 'bruin', yellow: 'hornet', green: 'rb300', orange: 'adder', kids: 'asp', moto: 'tz65', ag200: 'shepherd', mower: 'clipper',
  atc: 't185', loan: 'ursa', tractor: 'hartley', utv: 'yak', landrover: 'tor', landrover200: 'crag', fiesta: 'finch', corsa: 'griffin', p309: 'vauclair',
};

const newId = (id: string): string => OLD_VEHICLE_IDS[id] ?? id;
const isObject = isRecord;
const rekey = (o: unknown): unknown => (isObject(o) ? Object.fromEntries(Object.entries(o).map(([id, v]) => [newId(id), v])) : o);
const renameAll = (list: unknown): unknown => (Array.isArray(list) ? list.map((id) => (typeof id === 'string' ? newId(id) : id)) : list);
const renameSpec = (list: unknown): unknown => (Array.isArray(list) ? list.map((e) => (isObject(e) && typeof e.specId === 'string' ? { ...e, specId: newId(e.specId) } : e)) : list);

/**
 * A version 1 save as version 2: every place the save names a vehicle by id uses its model name now (#589): the fleet, the cork board's
 * bought, sold and ledger, each vehicle's condition, the pods, what each girl has worked out about each quad, the ticked "Ride the ..."
 * achievements, each record's quad, the rolling road's runs, the MOT's sheets and certificates, and the batteries. Nothing is dropped, so it
 * is never `breaking`. A save already at version 2 is returned as it is, apart from a spares part under an old id (renameParts, #1166).
 */
export function migrateSave<S extends Save | null | undefined>(save: S): S | Save {
  if (!save) return save;
  return renameParts(save.version >= 2 ? save : toVersion2(save));
}

/** What a spares part was called before its id lost a real make (#1166), for a save of any version written then. */
export const OLD_PART_IDS: Record<string, string> = { tyreLandrover: 'tyreMoorland' };

/**
 * The spares shelf's counts, orders and parcel under today's part ids. Kept at version 2, as the rename needs no version of its own: an old
 * id is only ever found in a save written before it. A save with none is returned as it is.
 */
function renameParts(save: Save): Save {
  const sp = save.spares;
  if (!isObject(sp) || !['counts', 'ordered', 'waiting'].some((k) => { const o = sp[k]; return isObject(o) && Object.keys(o).some((id) => id in OLD_PART_IDS); })) return save;
  const rename = (o: unknown): unknown => {
    if (!isObject(o)) return o;
    const out: Record<string, unknown> = {};
    for (const [id, n] of Object.entries(o)) if (!(id in OLD_PART_IDS)) out[id] = n;
    for (const [old, now] of Object.entries(OLD_PART_IDS)) if (old in o && !(now in o)) out[now] = o[old]; // today's id wins if both are there
    return out;
  };
  return { ...save, spares: { ...sp, counts: rename(sp.counts), ordered: rename(sp.ordered), waiting: rename(sp.waiting) } };
}

function toVersion2(save: Save): Save {
  const out: Save = { ...save, version: 2 };
  out.fleet = renameAll(save.fleet);
  const { market, girls, records, mot } = save;
  if (isObject(market)) out.market = { ...market, bought: renameSpec(market.bought), sold: renameAll(market.sold), ledger: renameSpec(market.ledger) };
  out.vehicles = rekey(save.vehicles);
  out.pods = rekey(save.pods);
  out.batteries = rekey(save.batteries);
  out.road = rekey(save.road);
  if (isObject(girls)) out.girls = { ...girls, opinions: isObject(girls.opinions) ? Object.fromEntries(Object.entries(girls.opinions).map(([girl, seen]) => [girl, rekey(seen)])) : girls.opinions };
  if (Array.isArray(save.bucket)) out.bucket = save.bucket.map((id) => (typeof id === 'string' && id.startsWith('ride-') ? `ride-${newId(id.slice(5))}` : id));
  if (isObject(records)) out.records = { ...records, byQuad: isObject(records.byQuad) ? Object.fromEntries(Object.entries(records.byQuad).map(([kind, quads]) => [kind, rekey(quads)])) : records.byQuad };
  if (isObject(mot)) {
    out.mot = {
      ...mot,
      last: rekey(mot.last),
      certificate: rekey(mot.certificate),
      history: Array.isArray(mot.history) ? mot.history.map((h) => (isObject(h) && typeof h.specId === 'string' ? { ...h, specId: newId(h.specId) } : h)) : mot.history,
    };
  }
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key]; // a part the old save never had stays missing
  return out;
}

/** The save in `storage`, or null if there isn't a usable one. */
export function readSave(storage: Pick<SaveStorage, 'getItem'> | null | undefined): Save | null {
  if (!storage) return null;
  try {
    const save: unknown = JSON.parse(storage.getItem(SAVE_KEY) ?? 'null');
    return validSave(save) ? migrateSave(save) : null;
  } catch {
    return null;
  }
}

/** Writes the save. False if the browser wouldn't take it (full, blocked). */
export function writeSave(storage: Pick<SaveStorage, 'setItem'> | null | undefined, save: object): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ ...save, version: SAVE_VERSION, layoutVersion: LAYOUT_VERSION }));
    return true;
  } catch {
    return false;
  }
}

export function wipeSave(storage: Pick<SaveStorage, 'removeItem'> | null | undefined): void {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch {
    // nothing to do: it stays, and New farm tries again next time
  }
}

/**
 * The save as the map the game has now can use it. A save from another layout version (one with none is version 1) loses every kept
 * position, so those are dealt afresh as on a new farm: the bales, the lane's ruts, the mown, cut, sprayed and combed ground, the loose
 * batteries and what was left lying about (a key left in the grass is hung back on its hook, a tool goes back where it lives). Everything else carries over (condition, money, favour, records, the calendar, the stocks).
 * Returns { save, reset }; the same save and false when the versions match.
 */
export function forLayout(save: Save, layoutVersion?: number): { save: Save, reset: boolean };
export function forLayout(save: Save | null | undefined, layoutVersion?: number): { save: Save | null | undefined, reset: boolean };
export function forLayout(save: Save | null | undefined, layoutVersion: number = LAYOUT_VERSION): { save: Save | null | undefined, reset: boolean } {
  if (!save || (save.layoutVersion ?? 1) === layoutVersion) return { save, reset: false };
  const kept: Save = { ...save, layoutVersion };
  for (const key of ['bales', 'lane', 'mowing', 'harrow', 'batteries', 'lostThings']) delete kept[key];
  if (kept.hay) kept.hay = { stacked: prop(kept.hay, 'stacked') }; // the stack in the shed is a count; the cut grass was in a place
  if (kept.spray) kept.spray = { tank: prop(kept.spray, 'tank') }; // what is left in the sprayer, not where it went
  if (kept.boosterPack) kept.boosterPack = { ...kept.boosterPack, where: 'loose' };
  const keyBoard = kept.keys;
  const keys = prop(keyBoard, 'keys');
  if (keys && keyBoard) kept.keys = { ...keyBoard, keys: Object.fromEntries(Object.entries(keys).map(([id, k]) => [id, prop(k, 'at') === 'grass' ? { at: 'board', last: prop(k, 'last') } : k])) }; // a key in the grass was in a place: it is found and hung back
  const tools = prop(kept.tools, 'tools');
  if (tools) kept.tools = { tools: Object.fromEntries(Object.entries(tools).map(([id, t]) => [id, prop(t, 'place') === 'ground' ? { place: TOOL_BY_ID[id]?.home ?? 'box' } : t])) }; // and a tool left lying goes back where it lives (#517)
  return { save: kept, reset: true };
}

/**
 * What this load is, from the URL and the save:
 * - seeded: `?seed=` is in the URL; the save is left alone and never written, and it is a first day on a farm of that seed,
 *   or the farm and day that a link to a game names (`&farm=` and `&day=`, core/gameSeeds.ts).
 * - continuing: there is a save; this is the day after it, on the same farm (its farmSeed deals the farm's character).
 * - otherwise a new farm, Day 1, whose farm seed is the game's own seed.
 * Returns { seeded, continuing, save, day, farmSeed, layoutReset } (farmSeed null for a new farm: the game uses its seed; layoutReset when
 * the save was from another layout version and its positions were dropped).
 */
export function openFarm(
  { search = '', storage = null, layoutVersion = LAYOUT_VERSION }: { search?: string, storage?: Pick<SaveStorage, 'getItem'> | null, layoutVersion?: number } = {},
): FarmOpen {
  if (new URLSearchParams(search).has('seed')) return { seeded: true, continuing: false, save: null, ...linkedFarm(search) };
  const read = readSave(storage);
  if (!read) return { seeded: false, continuing: false, save: null, day: 1, farmSeed: null };
  const { save, reset } = forLayout(read, layoutVersion);
  return { seeded: false, continuing: true, save, day: save.day + 1, farmSeed: save.farmSeed, layoutReset: reset };
}

/** The start screen's view of the save: { day } for the day "Continue" plays, or null with no save (or a seeded game). */
export function continueInfo({ search = '', storage = null }: { search?: string, storage?: Pick<SaveStorage, 'getItem'> | null } = {}): { day: number } | null {
  const f = openFarm({ search, storage });
  return f.continuing ? { day: f.day } : null;
}

/**
 * What the save kept as the names of the farm's fields (#814), for `fields` (each `{ name }`, its key in the layout): the name of each one the save
 * has a good name for (a string that isn't blank or over 40 characters, and not one an earlier field already has). The fields it has none for are
 * left out, and the game deals just those from the farm's seed, so a farm saved before the fields had names, or one that gains a field later, keeps
 * every name it has. A key for a field the layout doesn't have is dropped.
 */
export function keptFieldNames(saved: unknown, fields: { name: string }[]): Record<string, string> {
  const kept: Record<string, string> = {};
  if (!isRecord(saved)) return kept;
  const used = new Set<string>();
  for (const f of fields) {
    const name = saved[f.name];
    if (typeof name !== 'string' || !name.trim() || name.length > 40 || used.has(name)) continue;
    kept[f.name] = name;
    used.add(name);
  }
  return kept;
}

/** Specs for a saved fleet, in its order, or null if any of them is no longer in the game (the fleet is dealt again). */
export function fleetFromSave<S extends { id: string }>(ids: unknown, specs: S[]): S[] | null {
  if (!Array.isArray(ids) || !ids.length) return null;
  const out = ids.map((id) => specs.find((s) => s.id === id));
  return out.every((s): s is S => Boolean(s)) ? out : null;
}

/** One line about the farm for the debug panel and the console. `savedAgo` is seconds since it last saved, or null. */
export function describeFarm(
  { day, seeded, wiped, started, savedAgo }: { day: number, seeded?: boolean, wiped?: boolean, started?: boolean, savedAgo: number | null },
): string {
  if (seeded) return 'a seeded game: not saved';
  if (wiped) return `day ${day}, wiped: a new farm next time it loads`;
  if (!started) return `day ${day}, saves once you start playing`;
  return `day ${day}, ${savedAgo === null ? 'not saved yet' : `saved ${Math.round(savedAgo)} s ago`}`;
}
