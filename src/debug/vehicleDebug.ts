// Pure helpers behind the debug panel's Vehicles tab (no DOM, no Three.js), so what the buttons do is tested.
import { tempGaugeFraction, WARM_AT, HOT_FROM } from '../vehicle/tempGauge.ts';
import { FAULT_KINDS, PLASTIC_PIECES, PLASTIC_WORDS } from '../vehicle/faults.ts';
import { idealAdvance } from '../engine/ignitionTiming.ts';
import { condensation } from '../engine/heat.ts';
import { ODD_TYRE_WHEELS } from '../vehicle/bodges.ts';
import { MowBlade } from '../world/mowing.ts';
import type { Faults } from '../vehicle/faults.ts';
import type { QuirkSet } from '../vehicle/quirks.ts';
import type { Quad } from '../vehicle/quad.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import type { EngineModel } from '../engine/engineModel.ts';

/** The game as "Put it right" reads it. */
export interface PutRightGame {
  power: { debugBatteryIn(unit: QuadUnit): unknown };
  debugEngineOut(unit: QuadUnit, out: boolean): unknown;
  trailerOf?(quad: Quad): { motion: { jammed?: boolean } } | null | undefined;
  debugJackknife(unit: QuadUnit, fold: boolean): unknown;
}

/** A vehicle as "Put it right" mends it: its engine and what of its quad it puts right. */
export interface FixUnit {
  engine: EngineModel;
  quad: Pick<Quad, 'faults' | 'fuel' | 'sump' | 'quirks' | 'startTrouble' | 'brakes' | 'spotlamps' | 'snorkel' | 'snowBlade' | 'snowChains' | 'iceCable' | 'carbIce' | 'sticky' | 'motWear' | 'blade' | 'tyres'>;
}

/**
 * Whether `u` is a vehicle "Put it right" can mend: an engine, and a quad with the faults, fuel, brakes and cables it calls on. For a caller
 * that holds a vehicle typed by less than that (vehicle/pristine.ts): one without them threw on mending before, and still does there.
 */
export function isFixUnit<U extends object>(u: U): u is U & FixUnit {
  if (!('engine' in u) || !('quad' in u) || typeof u.engine !== 'object' || u.engine === null || typeof u.quad !== 'object' || u.quad === null) return false;
  const q = u.quad;
  return ['faults', 'fuel', 'brakes', 'iceCable', 'carbIce', 'quirks'].every((k) => k in q);
}

/** A number the Running folder shows for an engine (`engineReadouts`). */
export interface EngineReadout { key: string, label: string, get: (e: EngineModel) => unknown }

/** Quirks that can't be had together, as the game deals them. */
const EXCLUSIVE: Record<string, string> = { fuelHigh: 'fuelSticks', fuelSticks: 'fuelHigh' };

export function quirkLabel(kind: string): string {
  return kind.replace(/([A-Z])/g, ' $1').toLowerCase();
}

/** Gives a quad a quirk or takes it away. */
export function setQuirk(quirks: QuirkSet, kind: string, on: boolean): void {
  const has = quirks.kinds.includes(kind);
  if (on && !has) {
    if (EXCLUSIVE[kind]) quirks.kinds = quirks.kinds.filter((k) => k !== EXCLUSIVE[kind]);
    quirks.kinds.push(kind);
    if (kind === 'tapStiff') quirks.tapStiff = 1;
  } else if (!on && has) {
    quirks.kinds = quirks.kinds.filter((k) => k !== kind);
  }
}

/** Blows the bulb in one of a vehicle's warning lamps ('none' puts a good one back): that lamp never lights, at the bulb check or for its warning. */
export function setBlownBulb(quirks: QuirkSet, lamp: string | null | undefined): void {
  quirks.blownLamp = !lamp || lamp === 'none' ? null : lamp;
}

/** Gives a quad one of a previous owner's bodges (bodges.js) or takes it away; the odd tyre goes on the rear left unless it is on already. */
export function setBodge(quad: Quad, kind: string, on: boolean): ReturnType<Quad['giveBodges']> {
  const b = quad.bodges;
  const kinds = on ? [...new Set([...b.kinds, kind])] : b.kinds.filter((k) => k !== kind);
  return quad.giveBodges(kinds, b.tyre >= 0 ? b.tyre : ODD_TYRE_WHEELS[0].index);
}

/** Which wheel the odd tyre is on, by name ('rear left', 'rear right'), or 'none' to put a matching one back. */
export function setOddTyre(quad: Quad, wheel: string): ReturnType<Quad['giveBodges']> {
  const w = ODD_TYRE_WHEELS.find((x) => x.name === wheel);
  const kinds = quad.bodges.kinds.filter((k) => k !== 'oddTyre');
  return quad.giveBodges(w ? [...kinds, 'oddTyre'] : kinds, w?.index);
}

/** The odd tyre's wheel by name, or 'none'. */
export function oddTyreName(quad: Quad): string {
  return ODD_TYRE_WHEELS.find((x) => x.index === quad.bodges.tyre)?.name ?? 'none';
}

/** Sets a fault's level: 0 or less clears it, otherwise it starts (if it hadn't) and holds that level. Nothing on a vehicle without the part (#258). */
export function setFault(faults: Faults, kind: string, level: number): void {
  if (level <= 0) return void faults.fix(kind);
  if (faults.canHave && !faults.canHave(kind)) return; // a level with the fault not started would still take drive (driveFactor reads levels)
  faults.begin(kind);
  faults.levels[kind] = Math.min(1, level);
  faults.caps[kind] = 1;
}

/** Cracks a plastic on a quad (`piece` a name from PLASTIC_PIECES), as a hard knock would; 'none' puts the crack right. False if it has no such piece. */
export function setCrackedPlastic(faults: Faults, piece: string): boolean {
  if (piece === 'none') return faults.fix('plastic'), true;
  const i = PLASTIC_PIECES.indexOf(piece);
  if (i < 0 || !faults.plasticPieces.includes(i)) return false;
  faults.damage('plastic', 0.5, i);
  return true;
}

/** Holds a piece with cable ties or takes them off (as the bench job and new plastics would). */
export function setTiedPlastic(faults: Faults, piece: string, on: boolean): boolean {
  const i = PLASTIC_PIECES.indexOf(piece);
  if (i < 0) return false;
  if (on) faults.kept.tied |= 1 << i;
  else faults.kept.tied &= ~(1 << i);
  return true;
}

/** The pieces held with cable ties, in words. */
export function tiedWords(faults: Faults): string {
  return PLASTIC_PIECES.flatMap((_, i) => (faults.isTied(i) ? [PLASTIC_WORDS[i]] : [])).join(', ') || 'none';
}

/** Every fault at once. */
export function clearFaults(faults: { fix(kind: string): unknown }): void {
  for (const kind of FAULT_KINDS) faults.fix(kind);
}

/** Puts a quad right: faults, plug, filter, wear, scuffing, seizure, water, water in the fuel, diesel in the engine and the tank, a flat battery, wet or binding brakes, a frozen throttle cable and the stiff tap. Quirks, the engine's age and the fuel in the tank stay. */
export function fixEverything(unit: FixUnit): void {
  const e = unit.engine;
  clearFaults(unit.quad.faults);
  e.fouling = 0;
  e.tickled = 0; // the tickler's flood
  e.clog = 0;
  e.wear = 0;
  e.pistonWear = 0;
  e.scuff = 0;
  e.overheat = 0;
  e.seized = false;
  e.water = 0;
  e.dieselSoak = 0;
  if ('diesel' in e) e.diesel = 0; // what the carb is being fed; the engine works it out again from the bowl
  unit.quad.fuel.clearDiesel(); // or the next second of running soaks it again (#259)
  unit.quad.fuel.clearWater();
  e.battery = 1; // charged (an out battery is the same number, so it is charged where it lies; putRight fits it)
  e.silencerBlown = 0;
  e.boiled = false;
  e.coolant = 1;
  e.coolantLeak = 0;
  e.thermostat = 0;
  e.heatLocked = false;
  if (unit.quad.sump) {
    unit.quad.sump.level = 1;
    unit.quad.sump.airbox = 0;
  }
  unit.quad.quirks.tapStiff = 0;
  unit.quad.startTrouble = 0;
  unit.quad.brakes.fix();
  if (unit.quad.spotlamps) unit.quad.spotlamps.aim = 1; // aimed true again (they stay fitted)
  if (unit.quad.snorkel) unit.quad.snorkel.seal = 1; // sealed again (it stays fitted)
  if (unit.quad.snowBlade) unit.quad.snowBlade.sloppy = false; // the angle pin's nut done up (the blade stays fitted)
  unit.quad.snowChains?.renew(); // new snow chains (the ones on stay on)
  unit.quad.iceCable.fix();
  unit.quad.carbIce.fix();
  unit.quad.fuel.wax = 0;
  unit.quad.fuel.airLock = 0;
  unit.quad.sticky = null; // a new starter motor
  unit.quad.faults.kept.chainLube = 1; // a fresh chain, as the bench leaves it
  unit.quad.faults.kept.chainOff = false;
  unit.quad.faults.kept.tied = 0; // new plastics, without their cable ties (the cracked one is cleared with the faults)
  unit.quad.motWear?.renew(); // new bulbs, blades and horn contacts
  const blade = unit.quad.blade; // the mower's blade (world/mowing.ts), which the game gives the mower
  if (blade instanceof MowBlade) blade.sharpen();
  if (unit.quad.tyres) unit.quad.tyres.tread = { front: 1, rear: 1 }; // new rubber (without taking anything off the rack)
}

/**
 * The panel's and the console's "Put it right": fixEverything, then what needs the game: a battery that is out is fitted back, an engine
 * that is out goes back in, and a jack-knifed trailer is straightened. One place, so the panel and the console can't differ (#259).
 */
export function putRight(unit: QuadUnit, game: PutRightGame): void {
  fixEverything(unit);
  game.power.debugBatteryIn(unit);
  game.debugEngineOut(unit, false);
  if (game.trailerOf?.(unit.quad)?.motion.jammed) game.debugJackknife(unit, false);
}

/** Makes the starter stick (giving it worn brushes if it had none) or frees it. */
export function setStarterStuck(unit: { quad: Pick<Quad, 'sticky' | 'giveSticky'> }, stuck: boolean): void {
  const q = unit.quad;
  if (stuck && !q.sticky) q.giveSticky(true);
  if (q.sticky) {
    q.sticky.stuck = !!stuck;
    q.sticky.armed = !stuck;
  }
}

/** Straight to running and warm with the fuel on, as if started and left a while (no cranking). */
export function startWarm(unit: QuadUnit): void {
  const e = unit.engine;
  const f = unit.quad.fuel;
  f.tap = 'on';
  if (f.litres > 0) f.bowl = f.params.bowlCapacity;
  e.setIgnition(true);
  e.setTemperature(1);
  if (!e.isRunning) {
    e.state = 'running';
    e.rpm = Math.max(e.rpm, e.params.catchRpm);
  }
}

/** Ignition off (and a diesel's stop knob out), fuel tap off. */
export function switchOff(unit: QuadUnit): void {
  unit.engine.setIgnition(false);
  unit.engine.stopKnob(); // a diesel runs on with the key off
  unit.quad.fuel.tap = 'off';
}

/** One line saying what is wrong with a quad, for the summary at the top of the Vehicles tab. */
export function problemSummary(unit: QuadUnit): string {
  const e = unit.engine;
  const bits: string[] = [];
  for (const kind of FAULT_KINDS) if (unit.quad.faults.started[kind]) bits.push(`${kind} ${unit.quad.faults.levels[kind].toFixed(2)}`);
  if (unit.quad.faults.kept.valveTight && unit.quad.faults.started.valves) bits.push('valves too tight');
  if (unit.quad.faults.chainOff) bits.push('chain off the sprocket');
  if (unit.quad.faults.chainDryness > 0.8) bits.push('chain dry');
  if (unit.quad.faults.kept.tied) bits.push(`cable-tied: ${tiedWords(unit.quad.faults)}`);
  if (unit.quad.spotlamps?.fitted && unit.quad.spotlamps.aim < 0.9) bits.push(`spotlamps aimed badly ${unit.quad.spotlamps.aim.toFixed(2)}`);
  if (unit.quad.snorkel?.fitted && unit.quad.snorkel.seal < 0.9) bits.push(`snorkel leaking ${unit.quad.snorkel.seal.toFixed(2)}`);
  if (unit.quad.snowBlade?.fitted && unit.quad.snowBlade.sloppy) bits.push('snow blade pin sloppy');
  if (unit.quad.snowChains?.canFit && Math.max(...unit.quad.snowChains.wear) > 0.5) bits.push(`snow chains worn ${Math.max(...unit.quad.snowChains.wear).toFixed(2)}`);
  if (unit.quad.motWear && Math.max(unit.quad.motWear.bulbs, unit.quad.motWear.blades, unit.quad.motWear.horn) >= 0.6) bits.push('bulbs, wipers or horn worn out');
  if (e.seized) bits.push('seized');
  if (e.scuff > 0.05) bits.push(`scuffed ${e.scuff.toFixed(2)}`);
  if (e.fouling > 0.1) bits.push(`plug fouled ${e.fouling.toFixed(2)}`);
  if (e.clog > 0.2) bits.push(`filter clogged ${e.clog.toFixed(2)}`);
  if (e.wear > 0.1) bits.push(`worn ${e.wear.toFixed(2)}`);
  if (e.water > 0.05) bits.push('water in it');
  if (e.dieselSoak > 0.05) bits.push('diesel-soaked');
  if (unit.quad.fuel.water > 0.005 || unit.quad.fuel.sediment > 0.05) bits.push(`water in the fuel ${unit.quad.fuel.water.toFixed(2)}, tap bowl ${unit.quad.fuel.sediment.toFixed(2)}`);
  if (unit.quad.tyres && Math.min(unit.quad.tyres.tread.front, unit.quad.tyres.tread.rear) < 0.15) bits.push(`bald tyres (${unit.quad.tyres.treadText()})`);
  if (e.battery < 0.25) bits.push('battery flat');
  if (unit.quad.brakes.wet > 0.1) bits.push(`brakes wet ${unit.quad.brakes.wet.toFixed(2)}`);
  if (unit.quad.brakes.heat > 0.1) bits.push(`brakes hot ${unit.quad.brakes.heat.toFixed(2)}`);
  if (unit.quad.brakes.binding) bits.push('brake binding');
  if (unit.quad.carbIce.icing) bits.push(`carb iced ${unit.quad.carbIce.ice.toFixed(2)}`);
  if (unit.quad.fuel.airLock >= 0.02) bits.push(`air in the fuel line ${unit.quad.fuel.airLock.toFixed(2)}`);
  if (unit.quad.sticky?.stuck) bits.push('starter stuck (worn brushes)');
  if (unit.quad.fuel.wax >= 0.1) bits.push(`diesel waxed ${unit.quad.fuel.wax.toFixed(2)}`);
  if (unit.quad.iceCable.frozen) bits.push(`throttle cable frozen ${unit.quad.iceCable.ice.toFixed(2)}`);
  if (e.boiled) bits.push('boiled over');
  if (e.thermostat > 0) bits.push(`thermostat stuck ${e.thermostat.toFixed(2)}`);
  if (e.heatLocked) bits.push('overheated');
  return bits.length ? bits.join(', ') : 'nothing wrong';
}

/**
 * The engine numbers worth watching that are not set from the panel, for whichever engine this is: [{ key, label, get(engine) }], in
 * the order the Running folder shows them. Only what the engine can do is listed (an air-cooled petrol engine pinks; a diesel has glow plugs;
 * a two-stroke has a jet), so a quad never shows a number that is always zero. The Vehicles tab and the console both read this.
 */
export function engineReadouts(engine: EngineModel, { manual = false } = {}): EngineReadout[] {
  const p = engine.params;
  const diesel = !!p.compressionIgnition;
  const list: EngineReadout[] = [
    { key: 'revsAimedAt', label: 'revs it is aiming for (after the load)', get: (e) => Math.round(e.targetRpm) },
    { key: 'revsFree', label: 'revs the throttle alone would give', get: (e) => Math.round(e.freeTargetRpm) },
    { key: 'idleAimedAt', label: 'idle it is aiming for (rpm)', get: (e) => Math.round(e.idleTarget) },
    { key: 'driveLoad', label: 'drive load / of it resisting', get: (e) => `${num(e.driveLoad)} / ${num(e.resistLoad)}` },
    { key: 'governedLoad', label: 'load its governor holds the revs against (a blade)', get: (e) => num(e.governedLoad) },
  ];
  if (manual) list.push({ key: 'gearRevs', label: 'revs the road speed turns it at / clutch lock', get: (e) => `${Math.round(e.gearRpm)} / ${num(e.gearLock)}` });
  if (p.manualTiming) {
    list.push({ key: 'sparkLever', label: 'spark lever now / what the revs want (0 retarded, 1 advanced)', get: (e) => `${num(e.advance)} / ${num(idealAdvance(e.rpm, p.idleRpmWarm, p.maxRpm, p))}` });
    list.push({ key: 'timingError', label: 'spark timing off by (negative late, positive early)', get: (e) => e.timingErr });
    list.push({ key: 'kickedBack', label: 'kicked back (seconds left)', get: (e) => e.kicked });
  }
  list.push({ key: 'surge', label: 'surge at idle (rpm)', get: (e) => Math.round(e.surge) });
  if (!p.injected) list.push({ key: 'floatBowl', label: 'fuel in the float bowl', get: (e) => e.fuel });
  if (!diesel && !p.injected) list.push({ key: 'dieselInCarb', label: 'diesel in the carb', get: (e) => e.diesel });
  list.push({ key: 'waterGulp', label: 'water being swallowed (per second)', get: (e) => e.gulp });
  list.push({ key: 'starter', label: 'starter motor / last caught by', get: (e) => `${e.motorOn ? 'turning' : 'off'} / ${e.caughtBy ?? 'not yet'}` });
  list.push({ key: 'runOn', label: 'running on after switching off (firings left)', get: (e) => (e.keyOff || e.keyPulled ? e.runOnLeft : 0) });
  if (e0(engine).bore) list.push({ key: 'bigBore', label: 'big-bore kit fitted well (1 is right)', get: (e) => e.boreFit });
  if (p.strokes === 2) list.push({ key: 'silencerOff', label: 'silencer off (toolbox job)', get: (e) => (e.silencerOff ? 'yes' : 'no') });
  list.push({ key: 'metalC', label: "the metal's temperature (°C; warm is the engine's warm temperature)", get: (e) => Math.round(e.metalC) });
  if (p.waterCooled) {
    list.push({ key: 'coolantC', label: "the coolant's temperature (°C)", get: (e) => Math.round(e.coolantC) });
    list.push({ key: 'thermostatOpen', label: 'thermostat open (0 shut, 1 wide open)', get: (e) => e.thermostatOpen });
  }
  list.push({ key: 'gauge', label: `temperature needle (0 C, ${WARM_AT} warm, ${HOT_FROM} the red, 1 H): the ${p.waterCooled ? 'coolant' : 'metal'}'s °C`, get: (e) => tempGaugeFraction(e.gauge, true) });
  list.push({ key: 'overheating', label: 'overheating', get: (e) => e.heat });
  if (!p.waterCooled && !diesel) {
    list.push({ key: 'hotWork', label: 'too hot and working (loses power, runs rough)', get: (e) => e.hotWork });
    list.push({ key: 'pinking', label: 'pinking (the rattle: too hot and working, times how prone it is)', get: (e) => e.pink });
  }
  list.push({ key: 'condensing', label: 'vapour and drips from a cold exhaust in cold air', get: (e) => condensation({ running: e.isRunning, temperature: e.temperature, dayTemp: e.dayTemp }, e.params) });
  list.push({ key: 'heatSoak', label: 'heat soak, from the metal\'s °C (ticks as it cools, hot start rich)', get: (e) => e.soak });
  list.push({ key: 'lubeHeat', label: 'extra heat poor lubrication is putting into the metal', get: (e) => e.overheat });
  if (p.waterCooled) list.push({ key: 'heatCreep', label: '°C still in the hot parts, to creep into the metal once switched off', get: (e) => e.creepC });
  if (p.waterCooled) {
    list.push({ key: 'hotLevel', label: 'running too hot (loses power, stalls at the top)', get: (e) => e.hot });
    list.push({ key: 'heatLocked', label: 'overheated and stalled (won\'t catch till cool)', get: (e) => (e.heatLocked ? 'yes' : 'no') });
    list.push({ key: 'steam', label: 'steam off the radiator', get: (e) => e.steam });
    list.push({ key: 'boiled', label: 'boiled over since last topped up', get: (e) => (e.boiled ? 'yes' : 'no') });
    list.push({ key: 'coolantPuddle', label: 'coolant puddle under it', get: (e) => e.coolantPuddle });
  }
  if (diesel) list.push({ key: 'glow', label: 'glow plugs', get: (e) => e.glow });
  list.push({ key: 'nip', label: 'nipping up', get: (e) => e.nip });
  list.push({ key: 'slap', label: 'piston slap now (the knock heard: loose piston and cold, 0 once warm)', get: (e) => e.slap });
  list.push({ key: 'blow', label: 'exhaust blow (leaking joint, cold)', get: (e) => e.blow });
  list.push({ key: 'tick', label: 'tappet tick (low oil)', get: (e) => e.tick });
  list.push({ key: 'oilBurn', label: 'burning oil (or too much of it)', get: (e) => e.oilBurn });
  if (p.strokes === 2) {
    list.push({ key: 'oilRich', label: 'too much oil in the mix', get: (e) => e.oilRich });
    list.push({ key: 'jetting', label: 'jetting spot on (1 is right)', get: (e) => e.jetOn });
    list.push({ key: 'jetError', label: 'jet size less the right one (negative is lean)', get: (e) => e.jetErr });
  } else {
    list.push({ key: 'valves', label: 'valve clearance (loose / too tight)', get: (e) => `${num(e.valveLoose)} / ${num(e.valveTight)}` });
  }
  list.push({ key: 'air', label: "the day's air (dense is positive: pulls harder, runs leaner)", get: (e) => e.air });
  list.push({ key: 'warmDay', label: 'how warm a day (0 to 1)', get: (e) => e.ambient });
  list.push({ key: 'chill', label: 'cold day (more choke, slower warm-up)', get: (e) => e.chill });
  list.push({ key: 'sheltered', label: 'under the barn roof', get: (e) => (e.sheltered ? 'yes' : 'no') });
  return list;
}

const e0 = (e: EngineModel): EngineModel => e;
const num = (v: number | null | undefined): number => Math.round((v ?? 0) * 100) / 100;
