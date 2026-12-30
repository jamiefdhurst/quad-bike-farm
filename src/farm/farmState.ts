// What the farm keeps from one day to the next, taken from the running game and put back into a freshly dealt one. A vehicle
// keeps its condition (hours, wear, faults left unfixed, the fuel and oil, its tyres, its tuning) but not where it was parked;
// overnight its battery runs down a little and its mud dries and drops off. The girls keep half their favour, what you taught
// them and a romance that got as far as the quad; a falling-out that wasn't made up leaves them cool in the morning.
// Pure: works on the game's objects through the fields named here, so a test can use stand-ins. See docs/decisions/world.md, "A farm
// that remembers (TODO 15)".

import { DEFAULT_FARM_PARAMS, type FarmParams } from './farmSave.ts';
import { TAP_POSITIONS } from '../vehicle/fuelSystem.ts';
import { captureSwap, restoreSwap } from '../vehicle/engineSwap.ts';
import { DEFAULT_BODY_AGE_PARAMS, grow } from '../vehicle/bodyAge.ts';
import { captureBonnet, restoreBonnet, captureSeat, restoreSeat } from '../vehicle/bonnet.ts';
import { showSilencer, type SilencerModel } from '../workshop/kitYardSteps.ts';
import { isFiniteNumber, isObjectLike, prop } from '../core/saveData.ts';

// Engine values that are its condition rather than its running state (rpm, heat, choke). Restored only when the save has them.
export const ENGINE_KEPT = ['wear', 'pistonWear', 'fouling', 'scuff', 'seized', 'silencerBlown', 'silencerOff', 'runIn', 'scar', 'coolant', 'coolantLeak', 'thermostat', 'boiled', 'dieselSoak', 'bore', 'boreFit', 'battery', 'batteryOut'];
// The radiator's condition, which a save keeps only for an engine that had a radiator when it was saved.
const COOLANT_KEPT = ['coolant', 'coolantLeak', 'thermostat', 'boiled'];
// Vehicles that had no radiator in a save from before it said how each engine was cooled (#861): the Bruin was air-cooled until then,
// so an old save's full radiator and free thermostat for it are an air-cooled engine's blanks, and its first load keeps what it was dealt.
export const GAINED_A_RADIATOR = ['bruin'];

const FUEL_KEPT = ['oil', 'diesel', 'water', 'sediment', 'additive', 'wax', 'antiGel', 'airLock'];
const FAULT_FIELDS = ['levels', 'started', 'caps', 'kept', 'wheelOf'] as const; // kept: the chain's oil and whether it is off the sprocket, and the plastics held with cable ties; wheelOf: the shed faults' wheels

type Fields = Record<string, unknown>;
/** Something on a vehicle or a girl that keeps its own state: captured into the save and put back from it. */
interface Keeps { capture(): unknown; restore(s: unknown): void }

/** The engine, as the save reads it (engine/engineModel.ts); the kept values in ENGINE_KEPT are read and set by name. */
interface KeptEngine {
  params: { baseRoughness: number, waterCooled?: boolean, strokes?: number, idleRpmWarm: number, stallRpm: number, loadDragRpm: number };
  ignitionOn?: boolean;
  isRunning?: boolean;
  silencerOff?: boolean;
  clog?: number;
  oil?: number;
}
/** The fuel system (vehicle/fuelSystem.ts); FUEL_KEPT is read and set by name. */
interface KeptFuel { litres: number, tap: string, oil?: number, diesel?: number, water?: number, bowlDiesel?: number, bowlWater?: number, setLitres(l: number): void }
/** The faults (vehicle/faults.ts): which wheel or plastic took a knock, and the fields of FAULT_FIELDS. */
export interface KeptFaults {
  tyre?: number | null;
  rodWheel?: number | null;
  rimWheel?: number | null;
  plasticPiece?: number | null;
  levels: Record<string, number>;
  started: Fields;
  caps: Fields;
  kept: Fields;
  wheelOf: Fields;
  dropUnfit?(): void;
}
interface KeptQuad {
  params: { clutchEngageRpm: number, clutchFullRpm: number, couplingRpm: number }; // a swapped engine's idle sets where the clutch bites (vehicle/engineSwap.ts)
  usage: { hours: number, odoMiles: number };
  filter?: { clog: number } | null;
  fuel: KeptFuel;
  faults: KeptFaults;
  tyres?: { psi: number[], brand: object, tread: object, savedPsi?(): number[], restorePsi?(saved: number[]): void } | null; // vehicle/tyres.ts TyreSet
  sump?: { level: number } | null;
  spotlamps?: (Keeps & { fitted?: boolean }) | null;
  snorkel?: (Keeps & { fitted?: boolean }) | null;
  snowBlade?: Keeps | null;
  snowChains?: Keeps | null;
  quirks?: { tapStiff?: number | null } | null;
  motWear?: Keeps | null;
  liftSeat?: { off: boolean, set(off: boolean): void } | null;
  bonnet?: { open: boolean, set(open: boolean): void } | null;
  model?: SilencerModel | null;
}
/** A vehicle, as the save reads and puts back its condition. */
export interface KeptUnit {
  id: string;
  model: string;
  spec?: object | null; // whether it was bought brand new (vehicle/pristine.ts isBrandNew)
  engine: KeptEngine;
  audio: { params: object }; // a swapped engine's sound (vehicle/engineSwap.ts)
  quad: KeptQuad;
  dealtIdle?: number | null;
  engineOut?: boolean;
  mud?: { state?: { body: number, wheels: number } | null } | null;
  bodyAge?: { capture(): SavedBody, restore(s: unknown): void } | null;
}
/** What the game holds of a vehicle outside its unit: its tuning, the barn find's progress, its rack's load and what is in its tub. */
export interface UnitExtra { settings?: unknown, barnFind?: unknown, rack?: unknown, cargo?: unknown }

/** How worn the body is and whether it stood outside (vehicle/bodyAge.ts). */
interface SavedBody { outside?: boolean, wear?: unknown }
/** One vehicle's condition as the save keeps it: what captureVehicle wrote, each part checked again as it is put back. */
export interface SavedVehicle {
  idle?: number | null;
  roughness?: number;
  hours?: number;
  odo?: number;
  engine?: Fields;
  cooled?: string;
  keyOn?: boolean;
  running?: boolean;
  filter?: number;
  fuel?: Fields & { litres?: number, tap?: string };
  faults?: Partial<Record<(typeof FAULT_FIELDS)[number], Fields>> & { tyre?: unknown, rodWheel?: unknown, rimWheel?: unknown, plasticPiece?: unknown, levels?: Record<string, number> };
  tyres?: { psi?: unknown, brand?: object, tread?: object } | null;
  sump?: number | null;
  spotlamps?: unknown;
  snorkel?: unknown;
  snowBlade?: unknown;
  snowChains?: unknown;
  tapStiff?: number | null;
  motWear?: unknown;
  swap?: { params?: { waterCooled?: unknown } } | null;
  engineOut?: boolean;
  mud?: { body: number, wheels: number } | null;
  body?: SavedBody | null;
  seatOff?: unknown;
  bonnet?: unknown;
  settings?: object;
  barnFind?: unknown;
  rack?: unknown;
  cargo?: unknown;
}

const num = isFiniteNumber;
const copyKnown = (to: object, from: unknown, keys: readonly string[]): void => {
  for (const k of keys) {
    const v = prop(from, k);
    if (k in to && (num(v) || typeof v === 'boolean')) Reflect.set(to, k, v);
  }
};

/** One vehicle's condition as plain data. `extra` carries what the game holds outside the unit (its tuning, the barn find's progress). */
export function captureVehicle(unit: KeptUnit, extra: UnitExtra = {}): SavedVehicle {
  const e = unit.engine;
  const q = unit.quad;
  const out: SavedVehicle = {
    idle: unit.dealtIdle ?? null,
    roughness: e.params.baseRoughness,
    hours: q.usage.hours,
    odo: q.usage.odoMiles,
    engine: Object.fromEntries(ENGINE_KEPT.filter((k) => k in e).map((k) => [k, Reflect.get(e, k)])),
    cooled: e.params.waterCooled ? 'water' : 'air', // so a vehicle that gains a radiator keeps the leak and thermostat dealt it, not an air-cooled save's blanks
    keyOn: !!e.ignitionOn,
    running: !!e.isRunning, // a running engine is taken as fine overnight: the key is only "left on" when the engine is not going
    filter: q.filter?.clog ?? 0,
    fuel: { litres: q.fuel.litres, tap: q.fuel.tap, ...Object.fromEntries(FUEL_KEPT.map((k) => [k, Reflect.get(q.fuel, k) ?? 0])) },
    faults: { tyre: q.faults.tyre, rodWheel: q.faults.rodWheel, rimWheel: q.faults.rimWheel, plasticPiece: q.faults.plasticPiece, ...Object.fromEntries(FAULT_FIELDS.map((k) => [k, { ...q.faults[k] }])) },
    tyres: q.tyres ? { psi: q.tyres.savedPsi?.() ?? [...q.tyres.psi], brand: { ...q.tyres.brand }, tread: { ...q.tyres.tread } } : null, // on the quads' scale, 4 its stock (#2183)
    sump: q.sump ? q.sump.level : null,
    spotlamps: q.spotlamps?.fitted ? q.spotlamps.capture() : null,
    snorkel: q.snorkel?.fitted ? q.snorkel.capture() : null,
    snowBlade: q.snowBlade?.capture() ?? null, // fitted at the bench to the RB300: its angle and whether the pin is sloppy
    snowChains: q.snowChains?.capture() ?? null, // the Tor's or Crag's: which wheels have one on, and how worn each is (#142)
    tapStiff: q.quirks?.tapStiff ?? null,
    motWear: q.motWear?.capture() ?? null,
    swap: captureSwap(unit), // a different engine fitted at the bench (vehicle/engineSwap.ts)
    engineOut: !!unit.engineOut,
    mud: unit.mud?.state ? { body: unit.mud.state.body, wheels: unit.mud.state.wheels } : null,
    body: unit.bodyAge?.capture() ?? null, // how worn its body has got with use (vehicle/bodyAge.ts, #123)
    seatOff: captureSeat(q.liftSeat), // a quad's seat left off on the ground beside it (vehicle/bonnet.ts, #922); null on anything without one
    bonnet: captureBonnet(q.bonnet), // the Tor's, Crag's or a car's bonnet left up or shut (vehicle/bonnet.ts, #920, #921); null on anything without one
  };
  if (extra.settings) out.settings = { ...extra.settings };
  if (extra.barnFind) out.barnFind = extra.barnFind;
  if (extra.rack) out.rack = extra.rack; // the strapped load on its rear rack (items/rackHost.ts setUpRackLoads puts it back)
  if (prop(extra.cargo, 'length')) out.cargo = extra.cargo; // what stands in the tub or load space, by spot (game.ts cabCargoSave)
  return out;
}

/**
 * Every vehicle's condition, keyed by unit id (#1340): the first of a model under the model's id, as every save before there could be two,
 * and a second under its own (`bruin-2`). `extraOf(unit)` gives what the game holds outside each one.
 */
export function captureFleet<U extends KeptUnit>(units: U[], extraOf: (unit: U) => UnitExtra = () => ({})): Record<string, SavedVehicle> {
  const out: Record<string, SavedVehicle> = {};
  for (const unit of units) out[unit.id] = captureVehicle(unit, extraOf(unit));
  return out;
}

/**
 * What a save kept of this unit, by its id, or null. One kept as something other than an object stops the load, as it always did (it threw
 * in `overnight`, the next step).
 */
export function savedFor(save: unknown, unit: { id: string }): SavedVehicle | null {
  const s = prop(prop(save, 'vehicles'), unit.id) ?? null;
  if (!s) return null;
  if (!isObjectLike(s)) throw new TypeError(`The save keeps ${unit.id} as ${typeof s}, not as a vehicle`);
  return s;
}

/**
 * The same vehicle the next morning: a little battery gone (all of it if the key was left on with the engine stopped; a running one
 * is taken as fine), the mud half dried off, and a night's damp on the body of one left outside.
 */
export function overnight(
  saved: SavedVehicle, P: Pick<FarmParams, 'flatOvernight' | 'overnightDrain' | 'mudKept'> = DEFAULT_FARM_PARAMS, bodyP: typeof DEFAULT_BODY_AGE_PARAMS = DEFAULT_BODY_AGE_PARAMS,
): SavedVehicle {
  const out = structuredClone(saved);
  // A battery lifted out of the quad keeps its charge (the game finishes a charge on the bench charger overnight, game.ts restoreDay).
  const engine = out.engine;
  if (engine && num(engine.battery) && !engine.batteryOut) {
    engine.battery = out.keyOn && !out.running ? Math.min(engine.battery, P.flatOvernight) : Math.max(0, engine.battery - P.overnightDrain);
  }
  out.keyOn = false;
  out.running = false;
  if (out.mud) {
    out.mud.body *= P.mudKept;
    out.mud.wheels *= P.mudKept;
  }
  const body = out.body;
  if (body?.outside && num(body.wear)) body.wear = grow(body.wear, 0, { nights: 1 }, bodyP);
  return out;
}

/** Whether the engine had a radiator when it was saved: as the save says, or for an older save, as the vehicle (or the engine swapped in) had then. */
function savedWithRadiator(unit: KeptUnit, s: SavedVehicle): boolean {
  if (s.cooled) return s.cooled === 'water';
  if (s.swap?.params) return !!s.swap.params.waterCooled;
  return !!unit.engine.params.waterCooled && !GAINED_A_RADIATOR.includes(unit.model);
}

/** Puts a saved condition back on a freshly dealt vehicle. Anything the save lacks keeps what was dealt. */
export function restoreVehicle(unit: KeptUnit, s: SavedVehicle | null | undefined): void {
  if (!s) return;
  const e = unit.engine;
  const q = unit.quad;
  restoreSwap(unit, s.swap); // first: its numbers are the engine's now, and the rest of what is kept goes on top
  if (s.engineOut) unit.engineOut = true;
  // A brand-new one's own engine keeps the smooth running it was dealt this load (#2124): nothing but a swap ever roughens it, and a save
  // made before it was eased holds its old figure. Any other keeps what the save says. (With a swap, restoreSwap has already put the swapped
  // engine's figure on, the same the save holds, so leaving swaps out only says so.)
  const asNew = !!prop(unit.spec, 'brandNew') && !s.swap?.params;
  if (num(s.roughness)) e.params.baseRoughness = asNew ? Math.min(e.params.baseRoughness, s.roughness) : s.roughness;
  if (num(s.hours)) q.usage.hours = s.hours;
  if (num(s.odo)) q.usage.odoMiles = s.odo;
  restoreBonnet(q.bonnet, s.bonnet); // an older save has none: it stays shut
  restoreSeat(q.liftSeat, s.seatOff); // nor this: the seat stays on
  copyKnown(e, s.engine, savedWithRadiator(unit, s) === !!e.params.waterCooled ? ENGINE_KEPT : ENGINE_KEPT.filter((k) => !COOLANT_KEPT.includes(k)));
  showSilencer(q.model, !e.silencerOff); // one taken off stays off the model (#1615)
  if (num(s.filter) && q.filter) e.clog = q.filter.clog = s.filter;
  if (s.fuel) {
    if (num(s.fuel.litres)) q.fuel.setLitres(s.fuel.litres);
    copyKnown(q.fuel, s.fuel, FUEL_KEPT);
    if ('bowlDiesel' in q.fuel) q.fuel.bowlDiesel = q.fuel.diesel;
    if ('bowlWater' in q.fuel) q.fuel.bowlWater = q.fuel.water;
    const tap = s.fuel.tap;
    if (typeof tap === 'string' && TAP_POSITIONS.includes(tap)) q.fuel.tap = tap;
    if (e.params.strokes === 2) e.oil = q.fuel.oil;
  }
  if (s.faults) {
    for (const k of FAULT_FIELDS) if (s.faults[k]) copyKnown(q.faults[k], s.faults[k], Object.keys(q.faults[k]));
    if (isWhole(s.faults.tyre)) q.faults.tyre = s.faults.tyre;
    if (isWhole(s.faults.rodWheel)) q.faults.rodWheel = s.faults.rodWheel; // which wheel took the knock
    if (isWhole(s.faults.rimWheel)) q.faults.rimWheel = s.faults.rimWheel;
    if (isWhole(s.faults.plasticPiece)) q.faults.plasticPiece = s.faults.plasticPiece; // which plastic cracked (its cable ties are in `kept`; an old save has neither)
    q.faults.dropUnfit?.(); // a save from before #258 can carry a fault in a part it hasn't got (a belt on a geared quad)
  }
  if (s.tyres && q.tyres) {
    if (Array.isArray(s.tyres.psi) && s.tyres.psi.length === q.tyres.psi.length && s.tyres.psi.every(num)) {
      if (q.tyres.restorePsi) q.tyres.restorePsi(s.tyres.psi); // each at the share of its own stock it was saved at (#2183)
      else q.tyres.psi = [...s.tyres.psi];
    }
    if (s.tyres.brand) Object.assign(q.tyres.brand, s.tyres.brand);
    if (s.tyres.tread) Object.assign(q.tyres.tread, s.tyres.tread);
  }
  if (num(s.sump) && q.sump) q.sump.level = s.sump;
  if (s.snorkel && q.snorkel) q.snorkel.restore(s.snorkel); // fitted at the bench, kept (only a Tor or Crag takes one)
  if (s.snowBlade && q.snowBlade) q.snowBlade.restore(s.snowBlade); // fitted at the bench, kept (only the RB300 takes one; an old save has none)
  if (s.snowChains && q.snowChains) q.snowChains.restore(s.snowChains); // fitted at the wheel, kept (a save from before #142 has none on)
  if (s.spotlamps && q.spotlamps) q.spotlamps.restore(s.spotlamps); // fitted at the bench, kept (a vehicle that can't have them ignores it)
  if (s.motWear && q.motWear) q.motWear.restore(s.motWear);
  if (num(s.tapStiff) && q.quirks) q.quirks.tapStiff = s.tapStiff;
  if (s.mud && unit.mud?.state) {
    if (num(s.mud.body)) unit.mud.state.body = s.mud.body;
    if (num(s.mud.wheels)) unit.mud.state.wheels = s.mud.wheels;
  }
  unit.bodyAge?.restore(s.body); // a save from before #123 has none: the body keeps what was dealt
}

/** `Number.isInteger(v)`: a wheel's or a plastic's number as the save kept it. */
const isWhole = (v: unknown): v is number => Number.isInteger(v);

/**
 * The faults a restored vehicle has, as history would list them ({ kind, level }), so the girls know of them as before; with `faults`, only those it can have.
 */
export function savedFaults(s: SavedVehicle | null | undefined, faults: { canHave(kind: string): boolean } | null = null): { kind: string, level: number }[] {
  const started = s?.faults?.started;
  if (!started) return [];
  const levels = s.faults?.levels;
  return Object.keys(started)
    .filter((k) => started[k] && (!faults || faults.canHave(k)))
    .map((kind) => ({ kind, level: levels?.[kind] ?? 0.15 }));
}

/** The girls' kept parts: each captures its own state and puts it back. */
interface GirlKeeps { capture(): unknown; restore(s: unknown): void }
/** A girl, as the save keeps what she remembers and has worked out. */
interface KeptGirl {
  character: { id: string };
  memory: { capture(): unknown; restore(s: unknown, kept: number, params: unknown): void };
  opinion?: GirlKeeps | null;
  params: unknown;
}
/** What the girls' part of the save reads and puts back (the game's own parts, or stand-ins in a test). */
export interface GirlsGame {
  favour: { scores: Record<string, number>, ids: string[], lock(id: string, score: number): void };
  fallingOut: { friction: number, active?: unknown };
  skills: { levels: Record<string, object>, ids: string[] };
  romance: {
    girls: Record<string, { locked?: boolean, betrayed?: boolean, nextInvite?: number }>;
    ids: string[];
    p: { lockScore: number, betrayedCooldown: number };
    clock: number;
  };
  lessons?: GirlKeeps | null;
  quadCare?: GirlKeeps | null;
  trick?: GirlKeeps | null;
  drivingTest?: GirlKeeps | null;
  coats?: { captureLeft(): unknown, restoreLeft(s: unknown): void } | null;
  companions?: KeptGirl[];
  girlsFigure?: string; // read back before they are built (npc/figures.ts figureFromSave), not by restoreGirls
}
/** The girls as the save keeps them (captureGirls). */
export interface SavedGirls {
  figure?: string;
  coatsLeft: unknown;
  drivingTest: unknown;
  trick: unknown;
  care: unknown;
  favour: Record<string, number>;
  friction: number;
  fallenOut: boolean;
  skills: Record<string, object>;
  lessons: unknown;
  memories: Record<string, unknown>;
  opinions: Record<string, unknown>;
  romance: Record<string, { locked: boolean, betrayed: boolean }>;
}

/**
 * The girls as plain data: { favour: { id: score }, friction, fallenOut, skills: { id: { skill: level } }, memories: { id: { kind: weight } }, romance: { id: { locked, betrayed } } }.
 * Pranks, grudges and moods belong to the day and aren't kept.
 */
export function captureGirls({ favour, fallingOut, skills, romance, lessons, quadCare, trick, drivingTest, coats, companions = [], girlsFigure }: GirlsGame): SavedGirls {
  return {
    figure: girlsFigure, // which of the console's figures they have (#2302)
    coatsLeft: coats?.captureLeft(), // a wax jacket left over a quad's rack or a gate is still there in the morning (#186)
    drivingTest: drivingTest?.capture(),
    trick: trick?.capture(),
    care: quadCare?.capture(),
    favour: { ...favour.scores },
    friction: fallingOut.friction,
    fallenOut: !!fallingOut.active,
    skills: structuredClone(skills.levels),
    lessons: lessons?.capture(),
    memories: Object.fromEntries(companions.map((c) => [c.character.id, c.memory.capture()])),
    opinions: Object.fromEntries(companions.map((c) => [c.character.id, c.opinion?.capture()])), // what she has worked out about the quads (quadOpinion.js)
    romance: Object.fromEntries(Object.entries(romance.girls).map(([id, g]) => [id, { locked: !!g.locked, betrayed: !!g.betrayed }])),
  };
}

/** Puts the girls' saved state back the next morning (see captureGirls). `s` is read as it was saved, each part checked as it goes back. */
export function restoreGirls(
  { favour, fallingOut, skills, romance, lessons, quadCare, trick, drivingTest, coats, companions = [] }: GirlsGame, s: unknown,
  P: Pick<FarmParams, 'favourKept' | 'frictionFallenOut' | 'frictionKept' | 'memoryKept'> = DEFAULT_FARM_PARAMS,
): void {
  if (!s) return;
  coats?.restoreLeft(prop(s, 'coatsLeft'));
  drivingTest?.restore(prop(s, 'drivingTest'));
  trick?.restore(prop(s, 'trick'));
  for (const id of favour.ids) {
    const kept = prop(prop(s, 'favour'), id);
    if (num(kept)) favour.scores[id] = kept * P.favourKept;
  }
  const friction = prop(s, 'friction');
  if (prop(s, 'fallenOut')) fallingOut.friction = P.frictionFallenOut;
  else if (num(friction)) fallingOut.friction = friction * P.frictionKept;
  lessons?.restore(prop(s, 'lessons'));
  quadCare?.restore(prop(s, 'care'));
  for (const c of companions) c.memory.restore(prop(prop(s, 'memories'), c.character.id), P.memoryKept, c.params);
  for (const c of companions) c.opinion?.restore(prop(prop(s, 'opinions'), c.character.id));
  for (const id of skills.ids) {
    const kept = prop(prop(s, 'skills'), id);
    if (kept) copyKnown(skills.levels[id], kept, Object.keys(skills.levels[id]));
  }
  for (const id of romance.ids) {
    const r = prop(prop(s, 'romance'), id);
    const g = romance.girls[id];
    if (!r || !g) continue;
    if (prop(r, 'locked')) {
      g.locked = true;
      favour.lock(id, romance.p.lockScore);
    } else if (prop(r, 'betrayed')) {
      g.nextInvite = romance.clock + romance.p.betrayedCooldown; // still off you this morning; tomorrow it's forgotten
    }
  }
}
