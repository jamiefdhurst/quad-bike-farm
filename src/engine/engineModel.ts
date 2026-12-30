// Single-cylinder four-stroke engine model. Pure logic with no rendering or
// audio dependencies, so it can be unit tested and shared by the vibration and
// audio systems, which both consume the firing pulses it emits.
//
// The heart of it is the mixture: choke supplies enrichment, a cold engine
// needs enrichment, and the difference decides whether it catches, how it
// idles, how rough it runs and whether it fouls its plug and dies.

import { DEFAULT_ENGINE_PARAMS } from './engineParams.ts';
import type { EngineParams } from './engineParams.ts';
import { Knack } from './knack.ts';
import { rollTurn, rollCatch } from './bumpStart.ts';
import { oilExcess, stepLube, nipping, sumpLube } from './lubrication.ts';
import { runOnChance, popPropensity } from './runOn.ts';
import { kickBackChance, startFactor, timingError, timingPower, retardHeat, timingRough, retardPop } from './ignitionTiming.ts';
import { followThrottle, isSnap, spitChance } from './spitBack.ts';
import { stepWater, waterCatchFactor } from './water.ts';
import { stepDieselSoak, dieselCatchFactor, contaminant } from './diesel.ts';
import { stepGlow, glowReady, compressionCatchFactor } from './compression.ts';
import { stepThermal, warmth, metalForWarmth, heatLevel, celsiusForHeat, soakLevel, metalForSoak, thermostatOpen, gaugeReading } from './thermal.ts';
import type { GaugeReading } from './thermal.ts';
import { runInWearFactor, startRunningIn, stepRunningIn } from './runningIn.ts';
import { boreWearFactor, borePowerFactor } from './bigBore.ts';
import { netCharge, lowBatteryStallRate } from './charging.ts';
import { jetError, leanStarve, jetTrue, jetMixture } from './jetting.ts';
import { airCharge, airPowerFactor, airMixture } from './airDensity.ts';
import { coolingEffect, radiatorEffect, thermostatSticks, hotLevel, leakRate, stepPuddle, steamLevel, boilsOver } from './coolant.ts';
import { slapLevel, slapCarry, loosen } from './pistonSlap.ts';
import { blowLevel, blowCarry } from './exhaustBlow.ts';
import { pinkLevel, pinkWork, coolTickRate, hotStartRich } from './heat.ts';

export const EngineState = Object.freeze({
  OFF: 'off',
  IGNITION: 'ignition',
  CRANKING: 'cranking',
  RUNNING: 'running',
  STALLED: 'stalled',
});

/** Where the engine is: off, the key on, turning over, running or stalled. */
export type EngineStateName = (typeof EngineState)[keyof typeof EngineState];

/** Something that happened in an update: `t` is seconds into it. A stall has its reason, a spit back or a pop its strength. */
export interface EngineEvent {
  type: string;
  t: number;
  reason?: string;
  strength?: number;
}

/** A firing pulse: `period` is how long until the next is due, for the sound to fit itself to. */
export interface EnginePulse {
  t: number;
  type: 'fire' | 'misfire' | 'sputter' | 'compression';
  strength: number;
  period: number;
}

/** What turned it over when it caught: the starter, a yank on the cord, or the wheels (bump-starting). */
export type CaughtBy = 'starter' | 'pull' | 'roll';

/** What the engine is given each update; any left out take the defaults in `update`. */
export interface EngineControls {
  starter?: boolean;
  throttle?: number;
  choke?: number;
  load?: number;
  fuel?: number;
  driveLoad?: number;
  resistLoad?: number;
  governedLoad?: number;
  overrunRpm?: number;
  gearRpm?: number;
  gearLock?: number;
  oil?: number;
  sump?: number;
  oilBurn?: number;
  slip?: number;
  dirt?: number;
  terminals?: number;
  airLeak?: number;
  exhaustLeak?: number;
  exhaustBlow?: number;
  valveLoose?: number;
  valveTight?: number;
  clog?: number;
  ice?: number;
  gulp?: number;
  diesel?: number;
  fuelWater?: number;
  wax?: number;
  airLock?: number;
  starterStuck?: boolean;
  additive?: number;
  speed?: number;
  ambient?: number;
  sheltered?: boolean;
  chill?: number;
  dayTemp?: number;
  dayDamp?: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** How much of its usual chance of catching a waxed diesel keeps: all of it when clear, none once solid. */
function waxCatchFactor(wax: number, p: Pick<EngineParams, 'waxStartFrom'>): number {
  return clamp(1 - (wax - p.waxStartFrom) / Math.max(0.01, 1 - p.waxStartFrom), 0, 1);
}

export class EngineModel {
  // The fields are declared only (`declare`), so stripping the types leaves the class as it was: each is made where the constructor sets it.
  declare params: EngineParams;
  declare random: () => number;
  declare knack: Knack;
  declare state: EngineStateName;
  declare rpm: number;
  declare dayTemp: number;
  declare metalC: number;
  declare coolantC: number;
  declare creepC: number;
  declare fouling: number;
  declare startBlocked: boolean;
  declare choke: number;
  declare throttle: number;
  declare load: number;
  declare driveLoad: number;
  declare resistLoad: number;
  declare governedLoad: number;
  declare overrunRpm: number;
  declare gearRpm: number;
  declare gearLock: number;
  declare fuel: number;
  declare lightLoad: number;
  declare bodgeLoud: number;
  declare battery: number;
  declare batteryOut: boolean;
  declare advance: number;
  declare kicked: number;
  declare tickled: number;
  declare pullLeft: number;
  declare pullStrength: number;
  declare clickedDead: boolean;
  declare slip: number;
  declare dirt: number;
  declare exhaustLeak: number;
  declare terminals: number;
  declare airLeak: number;
  declare leakPhase: number;
  declare leakNoise: number;
  declare exhaustBlow: number;
  declare blow: number;
  declare valveLoose: number;
  declare valveTight: number;
  declare clog: number;
  declare ice: number;
  declare oil: number;
  declare oilRich: number;
  declare sump: number;
  declare oilBurn: number;
  declare tick: number;
  declare overheat: number;
  declare scuff: number;
  declare nip: number;
  declare silencerBlown: number;
  declare silencerOff: boolean;
  declare runIn: number;
  declare scar: number;
  declare seized: boolean;
  declare fan: boolean;
  declare coolant: number;
  declare coolantLeak: number;
  declare coolantPuddle: number;
  declare thermostat: number;
  declare hot: number;
  declare heatLocked: boolean;
  declare boiled: boolean;
  declare boil: number;
  declare steam: number;
  declare speed: number;
  declare ambient: number;
  declare dayDamp: number;
  declare air: number;
  declare jetErr: number;
  declare jetOn: number;
  declare bore: number;
  declare boreFit: number;
  declare chill: number;
  declare sheltered: boolean;
  declare pink: number;
  declare hotWork: number;
  declare keyOff: boolean;
  declare slowThrottle: number;
  declare spitWait: number;
  declare runOnLeft: number;
  declare water: number;
  declare gulp: number;
  declare diesel: number;
  declare additive: number;
  declare starterStuck: boolean;
  declare airLock: number;
  declare wax: number;
  declare fuelWater: number;
  declare dieselSoak: number;
  declare glow: number;
  declare keyPulled: boolean;
  declare pinkLeft: number;
  declare tickLeft: number;
  declare rollSpeed: number;
  declare caughtBy: CaughtBy | null;
  declare motorOn: boolean;
  declare mixture: number;
  declare lean: number;
  declare rich: number;
  declare roughness: number;
  declare timingErr: number;
  declare power: number;
  declare idleTarget: number;
  declare freeTargetRpm: number;
  declare targetRpm: number;
  declare lug: number;
  declare time: number;
  declare stepT: number;
  declare cycleT: number;
  declare cyclePhase: number;
  declare cycleLength: number;
  declare cycleCount: number | undefined;
  declare huntPhase: number;
  declare huntNoise: number;
  declare roughPhase: number;
  declare roughNoise: number;
  declare wear: number;
  declare pistonWear: number | null;
  declare slap: number;
  declare slapLeft: number;
  declare erratic: number;
  declare stumbleLeft: number;
  declare dying: boolean | undefined;
  declare surge: number;
  declare erraticNoise: number;
  declare lastStallReason: string | undefined;
  declare events: EngineEvent[];
  declare pendingEvents: EngineEvent[];
  declare updating: boolean;
  declare pulses: EnginePulse[];

  /**
   * @param params  Overrides for DEFAULT_ENGINE_PARAMS. The object is
   *                copied, so pass the live object via `this.params` to tune.
   * @param options.random  Source of randomness in [0, 1): the day's, one of the vehicle's own (vehicle/quadUnit.ts), or a test's.
   */
  constructor(params: Partial<EngineParams> = {}, { random }: { random: () => number }) {
    this.params = { ...DEFAULT_ENGINE_PARAMS, ...params };
    this.random = random;
    this.knack = new Knack(this.params);

    this.state = EngineState.OFF;
    this.rpm = 0;
    this.dayTemp = 12; // the day's temperature in degrees C: the air the engine's own temperatures follow, and what a two-stroke's jet is matched against
    this.metalC = this.dayTemp; // the metal's temperature in degrees C (see thermal.js); `temperature` is worked out from it
    this.coolantC = this.dayTemp; // a water-cooled engine's coolant in degrees C (an air-cooled one's follows the metal); `heat` is worked out from it
    this.creepC = 0; // °C still in a water-cooled engine's hot parts, to go into the metal once it's switched off and the coolant stops (thermal.js)
    this.temperature = this.params.initialTemperature;
    this.fouling = 0;
    this.startBlocked = false; // won't catch however it's cranked (the barn find, until its jobs are done)

    // Last inputs, kept for readouts.
    this.choke = 0;
    this.throttle = 0;
    this.load = 0;
    this.driveLoad = 0;
    this.resistLoad = 0;
    this.governedLoad = 0; // a load its governor holds the revs against (the mower's blade), 0..1
    this.overrunRpm = 0;
    this.gearRpm = 0; // the revs the road speed turns it at in the gear it is in (a manual with the clutch up)
    this.gearLock = 0; // 0..1 how far the clutch ties it to that: 0 free, 1 locked
    this.fuel = 1; // float bowl level, 0..1
    this.lightLoad = 0; // 0..1 of the lamps run off the battery, set by the vehicle (charging.js)
    this.bodgeLoud = 0; // 0..1 how loud a bodged quad's aftermarket can is, set by the vehicle (vehicle/bodges.ts)
    this.battery = 1; // charge, 0..1: drained by the ignition and the starter, charged while it runs
    this.batteryOut = false; // lifted out and on the bench charger: no dash, no starter, and it neither drains nor charges (the cord and a magneto still work)
    this.advance = 0.5; // the advance-retard lever, 0 retarded to 1 advanced (ignitionTiming.js; only a manualTiming engine reads it)
    this.kicked = 0; // seconds left of a kick-back: the pedal flung back at the foot
    this.tickled = 0; // how much the tickler has put in the carb's bowl (tickle(), ignitionTiming): enriches it like choke, and floods it past tickleFloodAbove
    this.pullLeft = 0; // seconds left of a yank on the pull-start
    this.pullStrength = 0; // how good that yank was, 0..1
    this.clickedDead = false; // the starter has clicked for this press
    this.slip = 0; // see update()
    this.dirt = 0;
    this.exhaustLeak = 0; // 0..1 how loud a silencer holed through rust is (set from the quad's faults)
    this.terminals = 0; // 0..1 corroded battery posts: the battery holds its charge but the starter gets too little of it (set from the quad's faults)
    this.airLeak = 0; // 0..1 a split or loose intake boot letting unmetered air in (set from the quad's faults)
    this.leakPhase = 0;
    this.leakNoise = 0;
    this.exhaustBlow = 0; // 0..1 a loose or unpasted exhaust joint ticking and chuffing while the metal is cold (set from the quad's faults)
    this.blow = 0; // 0..1 how loud it is just now: the joint's level less what the warming has sealed
    this.valveLoose = 0; // 0..1 valve clearance too wide: a tappet tick (set from the quad's faults)
    this.valveTight = 0; // 0..1 clearance too tight: starts hard when hot and loses power
    this.clog = 0; // 0..1 how clogged the air filter is
    this.ice = 0; // 0..1 how iced up the carb is (vehicle/carbIcing.ts)
    this.oil = this.params.strokes === 2 ? this.params.oilGood : 0; // oil fraction of the fuel it's being fed
    this.oilRich = 0; // 0..1 how much more oil than it can burn clean
    this.sump = 1; // 0..1 how far up its mark the engine oil is (a four-stroke's; see vehicle/sump.ts)
    this.oilBurn = 0; // 0..1 oil going past the rings on the overrun: blue smoke from a quad that burns it
    this.tick = 0; // 0..1 how loud the tappets tick from a low sump
    this.overheat = 0; // 0..1 extra heat poor lubrication is making now, which goes into the metal (lubrication.js)
    this.scuff = 0; // 0..1 damage from running without oil; at 1 it seizes
    this.nip = 0; // 0..1 how far it's nipping up
    this.silencerBlown = 0; // 0..1 how much of a two-stroke's silencer packing has blown out: louder and raspier, until it's repacked at the bench
    this.silencerOff = false; // a toolbox job: louder, a bit stronger, crackles more
    this.runIn = 0; // 0..1 how much running in a rebuilt engine still wants (see runningIn.js); 0 once it's run in
    this.scar = 0; // 0..1 roughness left for good by thrashing it while it was running in: a service doesn't clear it
    this.seized = false; // locked solid: nothing turns it until it's stripped down
    this.fan = false; // the radiator fan's on (water-cooled only)
    this.coolant = 1; // water-cooled only: 1 full, 0 dry (see coolant.js); the game sets it and the leak
    this.coolantLeak = 0; // this game's leak, as a multiple of the usual rate; 0 for none
    this.coolantPuddle = 0; // 0..1 the damp patch under it
    this.thermostat = 0; // water-cooled only: 0 a good thermostat, up to 1 stuck shut (the radiator does less; see coolant.js)
    this.hot = 0; // water-cooled only: 0..1 how far over what it can take (power loss and roughness)
    this.heatLocked = false; // it overheated and stalled: it won't catch until it has cooled
    this.boiled = false; // it has boiled over since it was last topped up
    this.boil = 0; // 0..1 steam left from a boil-over, dying away
    this.steam = 0; // 0..1 how much steam is coming off the radiator
    this.speed = 0; // ground speed in m/s, for the airflow
    this.ambient = 0.5; // 0..1 how warm a day it is
    this.dayDamp = this.params.airRefDamp; // 0..1 how damp the day's air is (thins it)
    this.air = 0; // how much denser than the reference day the air is (airDensity.js)
    this.jetErr = 0; // two-strokes: fitted jet size less the right one for the day, negative lean (see jetting.js)
    this.jetOn = 0; // 0..1 how spot on the jetting is
    this.bore = 0; // 1 once a big-bore kit is fitted at the bench (bigBore.js), else 0
    this.boreFit = 1; // 0..1 how well it was fitted: a botched fit gives less of the power but all of the wear
    this.chill = 0; // 0..1 how cold a day it is: more choke, slower warm-up, faster battery drain (chill* params)
    this.sheltered = false; // parked under the barn roof: it cools slowly and never goes stone cold
    this.pink = 0; // 0..1 how badly it's pinking: the rattles (hotWork times its `pinkProne`)
    this.hotWork = 0; // 0..1 an air-cooled engine too hot and made to work: its power loss and roughness, pinking or not
    this.keyOff = false; // switched off but running on for a few more beats
    this.slowThrottle = 0; // the throttle's recent self, to tell a snapped-open one (spitBack.js)
    this.spitWait = 0; // seconds before it can spit back again
    this.runOnLeft = 0; // firings left of that
    this.water = 0; // 0..1 water swallowed through the intake (see water.js); it drains, and it won't catch while wet
    this.gulp = 0; // water being taken in right now, per second
    this.diesel = 0; // diesel fraction of the fuel in the carb right now
    this.additive = 0; // 0..1 how much of the fuel has plug-saver in it (items/plugAdditive.ts): it cuts the oily idle fouling
    this.starterStuck = false; // worn brushes (vehicle/stickyStarter.ts): the starter clicks and doesn't turn until it is tapped free
    this.airLock = 0; // 0..1 air in a diesel's fuel line after running dry (vehicle/bleeding.ts): it won't catch until bled
    this.wax = 0; // 0..1 how waxed up the diesel is in a hard frost (vehicle/dieselWax.ts)
    this.fuelWater = 0; // 0..1 how much water is reaching the carb in the fuel (fuelWater.js); it clears when clean fuel arrives
    this.dieselSoak = 0; // 0..1 how soaked it is with diesel (see diesel.js); only a drain at the toolbox clears it
    this.glow = 0; // 0..1 how hot the glow plugs are (a diesel; see compression.js)
    this.keyPulled = false; // a diesel's key switched off while it runs on: it keeps going until the stop knob
    this.pinkLeft = 0; // rattles owed to the audio
    this.tickLeft = 0; // cooling ticks owed to the audio
    this.rollSpeed = 0; // how fast the wheels are turning it over, 0..1 of a starter's speed (bump-starting)
    this.caughtBy = null; // what last fired it: 'starter', 'pull' or 'roll' (bump-starting)
    this.motorOn = false; // the starter motor is turning it (not just a yank on the cord)

    // Derived values, refreshed every step.
    this.mixture = 0;
    this.roughness = 0;
    this.timingErr = 0; // how far the advance lever is from what the revs want (ignitionTiming.js)
    this.power = 0;
    this.idleTarget = 0;
    this.freeTargetRpm = 0; // where the throttle alone would take the revs
    this.targetRpm = 0; // after the drive load and overrun
    this.lug = 0; // how hard it's labouring: 0 free, 1 dragged down to idle

    this.time = 0;
    this.cyclePhase = 0;
    this.cycleLength = 1;
    this.huntPhase = 0;
    this.huntNoise = 0;
    this.roughPhase = 0;
    this.roughNoise = 0;
    this.wear = 0; // roughness built up from running; a service (the toolbox) clears it
    this.pistonWear = null; // 0..1 how loose the piston is in the bore (null until first run: it starts at the wear it was dealt); only a new piston clears it
    this.slap = 0; // 0..1 how loudly a worn piston knocks while cold
    this.slapLeft = 0; // clacks owed to the audio
    this.erratic = 0; // 0..1 how erratic it's running for want of a service (see erraticFrom)
    this.stumbleLeft = 0; // cycles left of a run of misfires
    this.surge = 0; // rpm of a flare-up at idle, dying away
    this.erraticNoise = 0;

    /** Events from the last update: { type, t, reason? }. t is seconds into that update. */
    this.events = [];
    this.pendingEvents = []; // raised between updates, e.g. by the ignition switch
    this.updating = false;
    /** Firing pulses from the last update: { t, type: 'fire'|'misfire'|'sputter'|'compression', strength, period }. */
    this.pulses = [];
  }

  /** Crank revolutions per firing: 2 for a four-stroke, 1 for a two-stroke. */
  get revsPerCycle(): number {
    return this.params.strokes === 2 ? 1 : 2;
  }

  /** Crank revolutions between firings: the cycle shared between the cylinders. */
  get revsPerFiring(): number {
    return this.revsPerCycle / this.cylinders;
  }

  get cylinders(): number {
    return Math.max(1, Math.round(this.params.cylinders ?? 1));
  }

  get ignitionOn(): boolean {
    return this.state !== EngineState.OFF && !this.keyOff && !this.keyPulled;
  }

  /** A cold diesel with the key on, not running, and the plugs hot enough to start. */
  get glowHot(): boolean {
    return this.params.compressionIgnition && this.ignitionOn && this.state !== EngineState.RUNNING && glowReady(this.glow, this.temperature, this.params);
  }

  /** The dash's glow lamp, which is lit while the plugs heat and goes out when they're ready (and stays out on a warm engine or a running one). */
  get glowLit(): boolean {
    return this.params.compressionIgnition && this.ignitionOn && this.state !== EngineState.RUNNING && !glowReady(this.glow, this.temperature, this.params);
  }

  /** The pull-out stop knob: shuts a diesel off whatever the key says. Returns false if it wasn't running. */
  stopKnob(): boolean {
    if (!this.params.compressionIgnition || this.state !== EngineState.RUNNING) return false;
    this.keyPulled = false;
    this.keyOff = false;
    this.state = EngineState.OFF;
    this.emit('shutdown');
    return true;
  }

  get isRunning(): boolean {
    return this.state === EngineState.RUNNING;
  }

  get coldLightOn(): boolean {
    return this.ignitionOn && this.temperature < this.params.warmLightThreshold;
  }

  setIgnition(on: boolean): void {
    if (on === this.ignitionOn) return;
    if (this.params.compressionIgnition && !this.params.keyStops) {
      // A diesel's key is only the plugs and the dash: turned off with it running, it carries on.
      if (!on && this.state === EngineState.RUNNING) {
        this.keyPulled = true;
        this.emit('ignitionOff');
        return;
      }
      if (on && this.keyPulled) {
        this.keyPulled = false;
        this.emit('ignitionOn');
        return;
      }
    }
    if (on) {
      if (this.keyOff) {
        // Switched back on while it was still running on: it just carries on.
        this.keyOff = false;
        this.emit('ignitionOn');
        return;
      }
      this.state = EngineState.IGNITION;
      this.emit('ignitionOn');
    } else {
      const chance = this.state === EngineState.RUNNING && !this.params.compressionIgnition ? runOnChance(this, this.params) : 0;
      if (chance > 0 && this.random() < chance) {
        // Hot, worn or lean, it keeps firing for a few beats, rougher and slower, before it dies.
        this.keyOff = true;
        this.runOnLeft = this.cylinders * Math.round(this.params.runOnCyclesMin + chance * this.random() * (this.params.runOnCyclesMax - this.params.runOnCyclesMin));
        this.emit('ignitionOff');
        return;
      }
      if (this.state === EngineState.RUNNING) this.emit('shutdown');
      this.state = EngineState.OFF;
      this.emit('ignitionOff');
    }
  }

  /** Already running, warm, at its idle: a car that has just been driven here (you arriving in yours each morning, farm/arrival.ts). No start, no catch. */
  runWarm(temperature = 0.9): void {
    this.keyOff = false;
    this.keyPulled = false;
    this.state = EngineState.RUNNING;
    this.temperature = temperature;
    this.rpm = this.params.idleRpmWarm;
    this.caughtBy = 'starter';
  }

  toggleIgnition(): void {
    this.setIgnition(!this.ignitionOn);
  }

  /** Warm-up, 0 (the air's temperature) to 1 (warm): the metal's °C worked out against the day's air and the engine's warm temperature. */
  get temperature(): number {
    return warmth(this.metalC, this.dayTemp, this.params);
  }

  /** Sets the metal (and a water-cooled engine's coolant) to the °C that gives this warm-up. */
  set temperature(t: number) {
    const p = this.params;
    this.metalC = metalForWarmth(t, this.dayTemp, p);
    this.creepC = 0; // set by hand: nothing left to creep in
    this.coolantC = p.waterCooled ? this.dayTemp + clamp(t, 0, 1) * (p.coolantWarmC - this.dayTemp) : this.metalC;
  }

  /** 0..1 how far over its warm temperature it runs: the coolant's °C on a water-cooled engine, the metal's on an air-cooled one (see thermal.js). */
  get heat(): number {
    return heatLevel(this.metalC, this.coolantC, this.params);
  }

  /** Sets the °C to match a heat; 0 only cools it down to warm, never warms a cold engine. */
  set heat(v: number) {
    const p = this.params;
    const c = celsiusForHeat(v, p);
    this.creepC = 0;
    if (p.waterCooled) this.coolantC = v > 0 ? c : Math.min(this.coolantC, c);
    else this.metalC = v > 0 ? c : Math.min(this.metalC, c);
    this.coolantC = p.waterCooled ? this.coolantC : this.metalC;
  }

  /** 0..1 the heat held in the metal after work, from its °C (thermal.js `soakLevel`): it ticks as it cools, and a hot carb starts rich. */
  get soak(): number {
    return soakLevel(this.metalC, this.params);
  }

  /** Sets the metal to the °C that gives this soak (an air-cooled engine's coolant follows it). */
  set soak(v: number) {
    this.metalC = metalForSoak(v, this.params);
    this.creepC = 0;
    if (!this.params.waterCooled) this.coolantC = this.metalC;
  }

  setTemperature(t: number): void {
    this.temperature = t;
  }

  /** Whether the thermostat is open (water-cooled): it lets the coolant through to the radiator once the coolant is warm. */
  get thermostatOpen(): number {
    return this.params.waterCooled ? thermostatOpen(this.coolantC, this.params) : 0;
  }

  /**
   * Advance the model.
   * @param {number} dt seconds
   * @param {object} controls
   * @param {boolean} [controls.starter]  Starter button held.
   * @param {number}  [controls.throttle] 0..1
   * @param {number}  [controls.choke]    0..1
   * @param {number}  [controls.load]     0..1 drivetrain drag, e.g. braking with the clutch engaged.
   * @param {number}  [controls.fuel]     0..1 carburettor float bowl level; it starves below fuelStarveLevel.
   * @param {number}  [controls.driveLoad]  0..1 how hard the wheels hold the revs down (pulling away, hills, mud).
   * @param {number}  [controls.resistLoad] 0..1 the part of driveLoad from climbing, mud or being blocked; this is what lugs a weak engine.
   * @param {number}  [controls.governedLoad] 0..1 a load the governor holds the revs against (a mower's blade): it works the engine harder but never lugs it.
   * @param {number}  [controls.slip] 0..1 a slipping drive belt: the revs flare and the load doesn't hold them down.
   * @param {number}  [controls.airLeak] 0..1 a split intake boot: the idle hunts up and down, it runs lean and pops on the overrun.
   * @param {number}  [controls.terminals] 0..1 corroded battery posts: the starter turns slower, then only clicks, with the battery and dash fine.
   * @param {number}  [controls.dirt] 0..1 a dirty carb: lumpy, erratic and short of power.
   * @param {number}  [controls.exhaustBlow] 0..1 a leaking exhaust joint: it ticks and chuffs from cold and seals as the engine heats.
   * @param {number}  [controls.valveLoose] 0..1 valves too loose: the tappets tick.
   * @param {number}  [controls.valveTight] 0..1 valves too tight: a hard hot start and short of power.
   * @param {boolean} [controls.starterStuck] the starter's brushes are stuck: it clicks and nothing turns.
   * @param {number}  [controls.airLock] 0..1 air in a diesel's fuel line (a diesel only): a running one cuts out at half, and none will catch while it is there.
   * @param {number}  [controls.wax] 0..1 diesel waxed in a hard frost (a diesel only): loses power, runs rough, may cut out and won't catch when solid.
   * @param {number}  [controls.ice] 0..1 ice round the carb's throttle plate: loses power and runs unevenly.
   * @param {number}  [controls.clog] 0..1 a clogged air filter: runs rich, smokes darker, loses top-end power.
   * @param {number}  [controls.gulp] water going in at the intake, per second (see waterGulp).
   * @param {number}  [controls.speed] ground speed in m/s: the air that cools it.
   * @param {number}  [controls.ambient] 0..1 how warm the day is (sun on the engine).
   * @param {number}  [controls.overrunRpm] rpm above idle the wheels turn it over at with the throttle shut.
   * @param {number}  [controls.gearRpm] a manual's revs at this road speed in this gear (speed over the gear's top speed, times full-throttle revs).
   * @param {number}  [controls.gearLock] 0..1 how far the clutch ties the engine to those revs: the throttle then only decides the torque.
   */
  update(dt: number, { starter = false, throttle = 0, choke = 0, load = 0, fuel = 1, driveLoad = 0, resistLoad = 0, governedLoad = 0, overrunRpm = 0, gearRpm = 0, gearLock = 0, oil = this.oil, sump = this.sump, oilBurn = 0, slip = 0, dirt = 0, terminals = 0, airLeak = 0, exhaustLeak = 0, exhaustBlow = 0, valveLoose = 0, valveTight = 0, clog = 0, ice = 0, gulp = 0, diesel = 0, fuelWater = 0, wax = 0, airLock = 0, starterStuck = false, additive = 0, speed = 0, ambient = 0.5, sheltered = false, chill = 0, dayTemp = 12, dayDamp = this.params.airRefDamp }: EngineControls = {}): void {
    this.events.length = 0;
    this.pulses.length = 0;
    this.events.push(...this.pendingEvents);
    this.pendingEvents.length = 0;
    if (this.params.noStarter) starter = false;
    this.throttle = clamp(throttle, 0, 1);
    this.updateSpit(dt);
    this.choke = clamp(choke, 0, 1);
    this.load = clamp(load, 0, 1);
    this.fuel = clamp(fuel, 0, 1);
    this.oil = Math.max(0, oil);
    this.sump = clamp(sump, 0, 2); // past 1 is overfilled
    this.oilBurn = clamp(oilBurn, 0, 1);
    this.slip = clamp(slip, 0, 1);
    this.dirt = clamp(dirt, 0, 1);
    this.terminals = clamp(terminals, 0, 1);
    this.airLeak = clamp(airLeak, 0, 1);
    this.exhaustLeak = clamp(exhaustLeak, 0, 1);
    this.exhaustBlow = clamp(exhaustBlow, 0, 1);
    this.valveLoose = clamp(valveLoose, 0, 1);
    this.valveTight = clamp(valveTight, 0, 1);
    this.clog = clamp(clog, 0, 1);
    this.ice = clamp(ice, 0, 1);
    this.gulp = Math.max(0, gulp);
    this.diesel = contaminant(this.params, diesel);
    this.fuelWater = clamp(fuelWater, 0, 1);
    this.wax = this.params.compressionIgnition ? clamp(wax, 0, 1) : 0;
    this.airLock = this.params.compressionIgnition ? clamp(airLock, 0, 1) : 0;
    this.starterStuck = !!starterStuck;
    this.additive = clamp(additive, 0, 1);
    this.speed = Math.abs(speed);
    this.ambient = clamp(ambient, 0, 1);
    this.chill = clamp(chill, 0, 1);
    this.dayTemp = dayTemp;
    this.dayDamp = dayDamp;
    this.sheltered = sheltered;
    this.knack.update(dt, this.throttle, this.state === EngineState.RUNNING);
    this.driveLoad = clamp(driveLoad, 0, 1);
    this.resistLoad = clamp(resistLoad, 0, this.driveLoad);
    this.governedLoad = clamp(governedLoad, 0, 1);
    this.overrunRpm = Math.max(0, overrunRpm);
    this.gearRpm = Math.max(0, gearRpm);
    this.gearLock = clamp(gearLock, 0, 1);
    if (dt <= 0) return;

    const steps = Math.max(1, Math.ceil(dt / this.params.maxStep));
    const h = dt / steps;
    this.updating = true;
    // Heat comes and goes over minutes, so it takes one step a frame rather than one per substep.
    this.stepT = 0;
    this.updateHeat(dt);
    for (let i = 0; i < steps; i++) {
      this.stepT = i * h;
      this.step(h, starter);
    }
    this.updating = false;
  }

  // Internal ------------------------------------------------------------

  step(h: number, starter: boolean): void {
    const p = this.params;
    this.time += h;

    this.updateStarter(starter);
    this.updateBattery(h);
    this.pullLeft = Math.max(0, this.pullLeft - h);
    this.kicked = Math.max(0, this.kicked - h);
    this.stepTickle(h);
    this.updateTemperature(h);
    this.updateLube(h);
    this.water = stepWater(this.water, h, { gulp: this.gulp, running: this.state === EngineState.RUNNING, throttle: this.throttle }, p);
    const glowHeating = p.compressionIgnition && this.ignitionOn && this.state !== EngineState.RUNNING;
    this.glow = stepGlow(this.glow, glowHeating ? h / (1 + p.chillGlow * this.chill) : h, glowHeating, p);
    this.dieselSoak = stepDieselSoak(this.dieselSoak, h, { diesel: this.diesel, active: this.state === EngineState.RUNNING }, p);
    this.updateMixture();

    switch (this.state) {
      case EngineState.CRANKING:
        this.stepCranking(h);
        break;
      case EngineState.RUNNING:
        this.stepRunning(h);
        break;
      default:
        this.stepStopped(h);
    }

    // A diesel has no spark plug to foul: a rich mixture (a choked filter, too much oil) still smokes and costs power, but never floods it.
    this.fouling = p.compressionIgnition ? 0 : clamp(this.fouling, 0, 1);
    this.rpm = clamp(this.rpm, 0, p.maxRpm);
  }

  /** What the tickler put in drains off, or burns away while it runs, and past tickleFloodAbove it wets the plug. */
  stepTickle(h: number): void {
    const p = this.params;
    if (this.tickled <= 0) return;
    const drain = (this.state === EngineState.RUNNING ? p.tickleRunFactor : 1) / Math.max(1, p.tickleSeconds);
    this.tickled = Math.max(0, this.tickled - drain * h);
    if (this.tickled > p.tickleFloodAbove && this.state !== EngineState.RUNNING) this.fouling += ((this.tickled - p.tickleFloodAbove) / p.tickleFloodAbove) * p.tickleFoulRate * h;
  }

  updateStarter(starter: boolean): void {
    const p = this.params;
    const canTurn = this.state === EngineState.IGNITION || this.state === EngineState.STALLED;
    const canCrank = canTurn && !this.seized;
    const motor = starter && !this.batteryOut && !this.starterDead && !this.starterStuck && !this.seized; // (an overheated one still turns over, it just won't catch)
    const pulling = this.pullLeft > 0;
    // A manual rolling with the clutch out: the wheels turn it over (bump-starting). The key has to be on; the battery doesn't matter.
    const roll = (canCrank || this.state === EngineState.CRANKING) && !this.seized && !motor && !pulling && this.ignitionOn ? rollTurn(this.gearRpm, this.gearLock, p) : 0;
    this.rollSpeed = roll;
    // A dead battery: the solenoid clicks and nothing turns.
    if (starter && !motor && !this.batteryOut && canTurn && !this.clickedDead) {
      this.clickedDead = true;
      this.emit('starterClick');
    }
    if (!starter) this.clickedDead = false;
    this.motorOn = motor;
    if ((motor || pulling || roll > 0) && canCrank) {
      this.state = EngineState.CRANKING;
      if (roll > 0) return; // no starter whirr: the wheels are turning it
      // A swing on the starting handle is a clunk over compression, not the starter motor's whirr.
      this.emit(!motor && (p.crankHandle || p.kickStart) ? 'handCrankOn' : 'starterOn');
    } else if (!motor && !pulling && roll === 0 && this.state === EngineState.CRANKING) {
      this.state = EngineState.IGNITION;
      this.emit('starterOff');
    }
  }

  /** The starter can only click: the battery is flat, or its posts are too corroded to pass the current. */
  get starterDead(): boolean {
    return this.battery < this.params.batteryDeadBelow || this.terminals >= this.params.terminalsClickAt;
  }

  /** How fast the starter turns as a fraction of normal: slows as the battery goes, and as its posts corrode. */
  get crankFactor(): number {
    const p = this.params;
    let factor = 1;
    if (this.battery < p.batteryWeakBelow) {
      const t = clamp((this.battery - p.batteryDeadBelow) / Math.max(0.01, p.batteryWeakBelow - p.batteryDeadBelow), 0, 1);
      factor = lerp(p.weakCrankFactor, 1, t);
    }
    const c = clamp((this.terminals - p.terminalsSlowFrom) / Math.max(0.01, p.terminalsClickAt - p.terminalsSlowFrom), 0, 1);
    return factor * lerp(1, p.terminalsCrankFloor, c);
  }

  /** How loud and bright the exhaust is, 0..1: a silencer off is full, a blown one part of it. */
  get exhaustLoud(): number {
    return this.silencerOff ? 1 : Math.max(this.silencerBlown * this.params.silencerBlownLoud, this.exhaustLeak, this.bodgeLoud);
  }

  /** Whether the dash has power to light. */
  get hasPower(): boolean {
    return this.ignitionOn && !this.batteryOut && this.battery > this.params.batteryDashOutBelow;
  }

  /** Strips it down and frees it (the toolbox): the scuffing is cleaned off, and a seizure leaves wear behind. */
  freeSeized(): boolean {
    if (this.scuff < 0.05 && !this.seized) return false;
    if (this.seized) this.wear = Math.min(this.params.wearMax, this.wear + this.params.seizeWear);
    if (this.seized) startRunningIn(this); // rebuilt after a seizure: it wants running in
    this.seized = false;
    this.scuff = 0;
    return true;
  }

  /**
   * A press on the carb's tickler: fuel floods into the bowl, enriching the mixture for a start with no choke. Too many presses flood the engine.
   * Returns whether it did anything (an engine with a tickler, not seized).
   */
  tickle(): boolean {
    const p = this.params;
    if (!p.tickler) return false;
    this.tickled = Math.min(3, this.tickled + p.tickleAmount);
    this.emit('tickle');
    return true;
  }

  /** Put charge in (a jump from another quad), or take it out. */
  charge(amount: number): void {
    this.battery = clamp(this.battery + amount, 0, 1);
  }

  /**
   * A yank on the recoil pull-start, or a kick on a kickstart, after holding it for `held` seconds.
   * Needs a pull-start, the ignition on and the engine not running. A pull of 0.45 to 1 s is a proper one; shorter is weak
   * and longer a botched yank. Returns the strength (0..1), or null if nothing happened.
   */
  pull(held: number): number | null {
    const p = this.params;
    if (!p.pullStart) return null;
    if (this.state !== EngineState.IGNITION && this.state !== EngineState.STALLED) return null;
    if (this.seized) return null;
    // Kicked with the lever advanced, a manual-timing single fires against the piston and the pedal comes back at the foot.
    if (p.manualTiming && p.kickStart && this.random() < kickBackChance(this.advance, p)) {
      this.kicked = 0.6;
      this.pullLeft = 0.12;
      this.pullStrength = 0.3;
      this.emit('kickBack');
      this.emit('backfire', 0); // the bang of it firing against the piston
      return 0;
    }
    let strength;
    if (held < p.pullGoodMin) strength = 0.25 + 0.5 * (held / p.pullGoodMin);
    else if (held <= p.pullGoodMax) strength = 1;
    else strength = lerp(1, 0.4, clamp((held - p.pullGoodMax) / Math.max(0.01, p.pullLateMax - p.pullGoodMax), 0, 1));
    this.pullLeft = p.pullSeconds;
    this.pullStrength = strength;
    return strength;
  }

  updateBattery(h: number): void {
    const p = this.params;
    if (this.batteryOut) return; // it is on the charger: the bench raises its charge
    const cold = 1 + p.chillBattery * this.chill; // a cold battery gives less
    if (this.state === EngineState.RUNNING) {
      this.battery += netCharge(this.rpm, p.idleRpmWarm, p.maxRpm, this.lightLoad, p.batteryChargeRate, p) * h;
      // A weak battery can't keep a spark ignition going at idle: it dies unless the revs are kept up (a diesel and a magneto don't care).
      if (!p.compressionIgnition && !p.noStarter) {
        const dies = lowBatteryStallRate(this.battery, this.rpm, p.idleRpmWarm, p) * h;
        if (dies > 0 && this.random() < dies) this.stall('battery'); // (no draw from the random stream when it is well, so seeded runs don't shift)
      }
    } else if (this.state === EngineState.CRANKING) {
      if (this.motorOn) this.battery -= p.batteryCrankDrain * h * cold;
    } else if (this.state !== EngineState.OFF) this.battery -= p.batteryIgnitionDrain * h * cold;
    this.battery = clamp(this.battery, 0, 1);
  }

  updateTemperature(h: number): void {
    const p = this.params;
    const running = this.state === EngineState.RUNNING;
    const rpmNorm = clamp((this.rpm - p.idleRpmWarm) / (p.maxRpm - p.idleRpmWarm), 0, 1);
    // The metal and the coolant follow how hard it's working (revs, and more again pulling under load), the sun and the wind, in degrees.
    stepThermal(this, h, {
      running, air: this.dayTemp, sheltered: this.sheltered, ambient: this.ambient, rpmNorm, load: this.workLoad, speed: this.speed, bore: this.bore,
      extra: (p.manualTiming ? p.heatPerError * retardHeat(this.timingErr) : 0) + p.lubeHeat * this.overheat, radiator: p.waterCooled ? this.radiator : 1,
      coolant: p.waterCooled ? coolingEffect(this.coolant, p) : 1,
    }, p);
    if (running) {
      // And it wears: plug, filter and carb slowly go off, faster when it's worked hard.
      // Revving it hard before it's warm is the worst of it.
      const coldThrash = clamp(1 - this.temperature / p.wearColdBelow, 0, 1) * rpmNorm;
      // Revved past the top it was built for (the toolbox's rev limiter, or the throttle stop out) it wears much faster.
      const overRev = p.designRpm > 0 ? Math.max(0, this.rpm / p.designRpm - 1) : 0;
      if (p.strokes === 2) this.silencerBlown = Math.min(1, this.silencerBlown + (h / 60) * p.silencerBlowPerMinute * (0.33 + 0.67 * rpmNorm));
      if (this.pistonWear === null) this.pistonWear = this.wear;
      const wasWear = this.wear;
      this.wear = Math.min(
        p.wearMax,
        this.wear + (h / 60) * p.wearPerMinute * (1 + p.wearWorkBoost * rpmNorm + p.wearColdBoost * coldThrash + p.wearOverRevBoost * overRev) * boreWearFactor(this.bore, p) * runInWearFactor(this.runIn, rpmNorm, p),
      );
      this.pistonWear = loosen(this.pistonWear, this.wear - wasWear, p.wearMax);
      stepRunningIn(this, h, rpmNorm, p);
    }
  }

  /** Overrun-pop propensity added by a retarded spark (runOn.js reads it). */
  get timingPop(): number {
    return this.params.manualTiming ? retardPop(this.timingErr, this.params) : 0;
  }

  /** How hard it's working, 0 (idling) to 1 (flat out or pulling hard). */
  get work(): number {
    const p = this.params;
    const rpmNorm = clamp((this.rpm - p.idleRpmWarm) / (p.maxRpm - p.idleRpmWarm), 0, 1);
    return Math.max(rpmNorm, this.workLoad);
  }

  /** Running hot in the sun or in the mud, the radiator fan, the metal's heat, and the pinking and cooling ticks that go with them. */
  updateHeat(h: number): void {
    const p = this.params;
    const running = this.state === EngineState.RUNNING;
    if (p.waterCooled) this.updateCoolant(h, running);
    if (p.waterCooled) this.updateHot(h, running);
    // Too hot and made to work, an air-cooled engine loses power and runs rough; one prone to it pinks as well. Idling, it does neither.
    const rpmNorm = clamp((this.rpm - p.idleRpmWarm) / (p.maxRpm - p.idleRpmWarm), 0, 1);
    const work = pinkWork({ rpmNorm, load: this.workLoad }, p);
    this.hotWork = running && !p.waterCooled && !p.compressionIgnition ? pinkLevel(this.metalC, work, p) : 0;
    this.pink = this.hotWork * clamp(p.pinkProne, 0, 1);
    // The rattles: the audio plays what's owed (ticks a second, so they land at random times).
    if (this.pink > 0) this.pinkLeft += p.pinkRate * this.pink * h;
    while (this.pinkLeft >= 1) {
      this.pinkLeft -= 1;
      this.emit('pink', this.random() * h);
    }
    // Switched off hot, the metal ticks as it contracts, slower and slower.
    const tickRate = !running && this.state !== EngineState.CRANKING ? coolTickRate(this.soak, p) : 0;
    if (tickRate > 0) this.tickLeft += tickRate * (0.4 + 1.2 * this.random()) * h;
    else this.tickLeft = 0;
    while (this.tickLeft >= 1) {
      this.tickLeft -= 1;
      this.emit('coolTick', this.random() * h);
    }
  }

  /** How much of its cooling the radiator does: the coolant level, less a thermostat stuck shut. */
  get radiator(): number {
    return radiatorEffect(this.coolant, this.thermostat, this.params);
  }

  /** A water-cooled engine over what it can take (coolant over `hotFromC`): it loses power, runs rough, and at `hotStallC` stalls and won't catch until it's cooled to `hotRestartC`. */
  updateHot(h: number, running: boolean): void {
    const p = this.params;
    if (running && this.thermostat === 0) this.thermostat = thermostatSticks(this.random, h, p);
    this.hot = running ? hotLevel(this.coolantC, p) : 0;
    if (running && this.coolantC >= p.hotStallC) {
      this.heatLocked = true;
      this.rpm = 0;
      this.stall('overheated');
      this.emit('overheated');
    } else if (this.heatLocked && this.coolantC < p.hotRestartC) this.heatLocked = false;
  }

  /** The leak, the damp patch, the steam and the boil-over (coolant.js). */
  updateCoolant(h: number, running: boolean): void {
    const p = this.params;
    const rate = leakRate({ running, soak: this.soak, leak: this.coolantLeak }, p);
    this.coolant = Math.max(0, this.coolant - rate * h);
    this.coolantPuddle = stepPuddle(this.coolantPuddle, h, { leaking: rate > 0, level: this.coolant }, p);
    this.boil = Math.max(0, this.boil - h / p.coolantBoilSteamSeconds);
    if (this.coolant > p.coolantOkAt) this.boiled = false; // topped up
    if (running && boilsOver(this.coolant, this.coolantC, this.boiled, p)) {
      this.boiled = true;
      this.coolant = Math.min(this.coolant, p.coolantBoilLeft);
      // What it spits out of the overflow lands under it, leak or not, and dries as a leak's patch does.
      this.coolantPuddle = Math.max(this.coolantPuddle, p.coolantBoilPuddle);
      this.boil = 1;
      this.emit('boilOver', 0);
    }
    this.steam = steamLevel(this.coolant, this.coolantC, this.boil, p);
  }

  /** How hard it is working against a load, 0..1: what the wheels hold it back with at this throttle, or what its governor answers (the blade). */
  get workLoad(): number {
    return Math.max(this.driveLoad * this.throttle, this.governedLoad);
  }

  /** What the dash's temperature gauge reads: the coolant's °C or the metal's, with its marks (thermal.js `gaugeReading`). */
  get gauge(): GaugeReading {
    return gaugeReading(this.metalC, this.coolantC, this.dayTemp, this.params);
  }

  /** How hard the engine works its oil, 0..1: idling is a little, flat out with the throttle open is all of it. */
  get lubeWork(): number {
    const p = this.params;
    const rpmNorm = clamp((this.rpm - p.idleRpmWarm) / (p.maxRpm - p.idleRpmWarm), 0, 1);
    return p.lubeIdleWork + (1 - p.lubeIdleWork) * Math.max(rpmNorm, this.workLoad);
  }

  /** Oil in the fuel: heat and scuffing on straight petrol, smoke and a fouling plug on too much. */
  updateLube(h: number): void {
    const p = this.params;
    const running = this.state === EngineState.RUNNING;
    const rpmNorm = clamp((this.rpm - p.idleRpmWarm) / (p.maxRpm - p.idleRpmWarm), 0, 1);
    const work = this.lubeWork;
    // A two-stroke is oiled by its petrol; a four-stroke, petrol or diesel, by its sump.
    const lube = p.strokes === 2 ? undefined : sumpLube(this.sump, p.sumpOkLevel);
    if (stepLube(this, h, { oil: this.oil, lube, running, work }, p)) {
      this.rpm = 0;
      this.stall('seized');
      this.emit('seized');
    }
    // Jetted too lean for the day, a two-stroke runs hot and scuffs the way it does on straight petrol, only slower.
    const jetStarve = p.strokes === 2 ? leanStarve(this.jetErr, p) : 0;
    if (jetStarve > 0 && running && !this.seized) {
      this.overheat = Math.max(this.overheat, jetStarve * work);
      this.scuff = Math.min(1, this.scuff + (h * jetStarve * jetStarve * work) / p.jetSeizeSeconds);
      if (this.scuff >= 1) {
        this.seized = true;
        this.rpm = 0;
        this.stall('seized');
        this.emit('seized');
      }
    }
    this.tick = p.strokes === 2 ? 0 : Math.max(this.valveLoose, clamp((p.sumpTickFrom - this.sump) / Math.max(0.01, p.sumpTickFrom - p.sumpTickFull), 0, 1)); // dry of oil or wide in the valves
    if (running && this.tick > 0 && this.random() < this.tick * p.tickRate * h * (0.5 + 0.5 * rpmNorm)) this.emit('coolTick', this.random() * h);
    // A worn piston knocks in the bore while the metal is cold, at idle and pulling away; it's gone once it's warm.
    this.slap = running && this.pistonWear !== null ? slapLevel(this.pistonWear, this.temperature, p) * slapCarry(rpmNorm, this.workLoad, p) : 0;
    if (this.slap > 0) this.slapLeft += p.slapRate * this.slap * (0.5 + 0.5 * this.random()) * h;
    else this.slapLeft = 0;
    while (this.slapLeft >= 1) {
      this.slapLeft -= 1;
      this.emit('slap', this.random() * h);
    }
    // A leaking exhaust joint ticks and chuffs while the metal is cold; once it has swelled shut it is quiet. Not the holed silencer: that stays loud.
    this.blow = running ? blowLevel(this.exhaustBlow, this.temperature, p) * blowCarry(rpmNorm, p) : 0;
    if (this.blow > 0) for (const pulse of this.pulses) if (pulse.type === 'fire' && this.random() < p.blowPerFiring * this.blow) this.emit('blow', pulse.t);
    this.nip = nipping(this.scuff, p.nipFrom);
    this.oilRich = oilExcess(this.oil, p.strokes, p);
  }

  /**
   * The roughness its firings show: uneven timing, strength and misfires. With roughRevFade, the part that's its build and
   * wear evens out as it revs, as a big single's lumpy tickover does; cold, lean, fouled and the rest still stutter at any revs.
   */
  firingRoughness(): number {
    const p = this.params;
    if (!p.roughRevFade) return this.roughness;
    const condition = Math.min(this.roughness, p.baseRoughness + this.wear + this.scar);
    const r = clamp((this.rpm - p.idleRpmWarm) / Math.max(1, p.roughRevSmoothRpm - p.idleRpmWarm), 0, 1);
    return this.roughness - condition * p.roughRevFade * r * r * (3 - 2 * r);
  }

  /** A lean, cold engine with the throttle snapped open can spit back through the carb (spitBack.js). */
  updateSpit(dt: number): void {
    const p = this.params;
    this.spitWait = Math.max(0, this.spitWait - dt);
    const snapped = isSnap(this.slowThrottle, this.throttle, p);
    this.slowThrottle = followThrottle(this.slowThrottle, this.throttle, dt, p);
    if (!snapped || this.spitWait > 0 || this.state !== EngineState.RUNNING) return;
    if (this.random() < spitChance(this, p)) {
      this.spitWait = p.spitCooldown;
      this.events.push({ type: 'spitBack', t: 0, strength: 0.6 + 0.4 * this.random() });
    }
  }

  updateMixture(): void {
    const p = this.params;
    this.timingErr = p.manualTiming ? timingError(this.advance, this.rpm, p.idleRpmWarm, p.maxRpm, p) : 0; // negative retarded, positive advanced
    const need = p.coldEnrichmentNeed * (1 + p.chillChoke * this.chill) * (1 - this.temperature);
    // Injection gives a cold engine exactly what it needs, whatever the choke (it has none).
    const supplied = p.injected ? need : p.chokeEnrichment * (1 + p.chillChoke * p.chillChokeFlow * this.chill) * this.choke * (1 - p.throttleChokeRelief * this.throttle);
    // A draining float bowl leans the mixture out, whatever the choke is doing.
    const starve = clamp((p.fuelStarveLevel - this.fuel) / p.fuelStarveLevel, 0, 1);
    // A heat-soaked carburettor boils its fuel, so a hot engine that isn't running starts rich; the throttle open clears it.
    const hot = this.state === EngineState.RUNNING || p.injected ? 0 : hotStartRich(this.soak, this.throttle, p) * (1 + p.valveTightHot * this.valveTight); // tight valves swell with the heat and hold it up
    this.jetErr = p.strokes === 2 ? jetError(p.jet, this.dayTemp, p, this.bore, this.dayDamp) : 0;
    this.air = airCharge(this.dayTemp, this.dayDamp, p);
    this.jetOn = p.strokes === 2 ? jetTrue(this.jetErr, p) : 0;
    this.mixture = jetMixture(this.jetErr, p) + supplied - need - p.starveLean * starve - p.leakLean * this.airLeak * (1 - 0.7 * this.throttle) + p.mixtureTrim + p.clogRich * this.clog + p.tickleRich * this.tickled + hot + airMixture(this.air, p);
    this.lean = Math.max(0, -this.mixture);
    this.rich = Math.max(0, this.mixture - p.richTolerance);

    const coldness = 1 - this.temperature;
    // How badly it needs a service: its build roughness plus wear. Past erraticFrom it turns erratic, steeply.
    const condition = clamp(p.baseRoughness + this.wear + this.scar, 0, 1);
    const e = clamp((condition - p.erraticFrom) / Math.max(0.01, 1 - p.erraticFrom), 0, 1);
    this.erratic = e * e * (3 - 2 * e) * e;
    this.roughness = clamp(
      p.baseRoughness +
        this.wear +
        this.scar +
        p.coldRoughness * coldness +
        p.leanRoughness * this.lean +
        p.richRoughness * this.rich +
        p.foulRoughness * this.fouling +
        p.nipRoughness * this.nip +
        p.tickRoughness * this.tick +
        p.slapRoughness * this.slap +
        p.oilRichRoughness * this.oilRich +
        p.dirtRoughness * this.dirt +
        p.pinkRoughness * this.hotWork +
        p.hotRoughness * this.hot +
        p.waterRoughness * this.water +
        p.dieselRoughness * this.dieselSoak +
        p.fuelWaterRoughness * this.fuelWater +
        p.waxRoughness * this.wax -
        p.jetRoughness * this.jetOn,
      0,
      1,
    );
    this.power = clamp(
      1 -
        p.coldPowerLoss * coldness -
        p.leanPowerLoss * this.lean -
        p.richPowerLoss * this.rich -
        p.foulPowerLoss * this.fouling,
      p.minPower,
      1,
    );
    this.power *= 1 - p.nipPowerLoss * this.nip;
    this.power *= 1 + p.jetPower * this.jetOn;
    this.power *= airPowerFactor(this.air, p);
    this.power *= borePowerFactor(this.bore, this.boreFit, p);
    this.erratic = Math.max(this.erratic, this.nip * this.nip, this.dirt ** 1.5);
    this.power *= 1 - p.dirtPowerLoss * this.dirt;
    this.power *= (1 - p.valveTightPowerLoss * this.valveTight) * (1 - p.valveLoosePowerLoss * this.valveLoose);
    // A clogged filter can't feed the revs: it's the top end that goes.
    this.power *= 1 - p.clogPowerLoss * this.clog * clamp((this.rpm - p.idleRpmWarm) / (p.maxRpm - p.idleRpmWarm), 0, 1) ** 2;
    this.power *= 1 - p.carbIcePowerLoss * this.ice; // ice round the throttle plate strangles it
    this.erratic = Math.max(this.erratic, this.ice ** 2);
    if (p.manualTiming && this.state === EngineState.RUNNING) {
      const err = this.timingErr;
      this.power *= timingPower(err, p);
      this.roughness = clamp(this.roughness + p.roughPerError * timingRough(err), 0, 1);
    }
    this.power *= 1 - p.pinkPowerLoss * this.hotWork;
    this.power *= 1 - p.hotPowerLoss * this.hot;
    this.power *= 1 - p.waterPowerLoss * this.water;
    this.power *= 1 - p.dieselPowerLoss * this.dieselSoak;
    this.power *= 1 - p.fuelWaterPowerLoss * this.fuelWater;
    this.power *= 1 - p.waxPowerLoss * this.wax;
    if (this.silencerOff) this.power *= 1 + p.silencerPower;
    // Stumbling, it's got almost nothing.
    if (this.stumbleLeft > 0) this.power *= p.stumblePower;
  }

  stepCranking(h: number): void {
    const p = this.params;
    // The starter labours just before each compression stroke (the cycle wraps
    // at 1), then surges once it's over the top, so cranking is uneven.
    const toCompression = this.cyclePhase - 0.92;
    const dip = p.crankCompressionDip * Math.exp(-((toCompression / p.crankDipWidth) ** 2));
    // The starter turns slower on a weak battery; a yank on the cord goes by how good it was.
    const speed = this.motorOn ? this.crankFactor : this.pullLeft > 0 ? this.pullStrength * p.pullRpmFactor : this.rollSpeed;
    const catchScale = this.motorOn || this.pullLeft > 0 ? 1 : rollCatch(p);
    this.rpm += (p.crankRpm * speed * (1 - dip) - this.rpm) * Math.min(1, p.crankSpinUpRate * h);
    // Cranking rich floods it; cranking with the throttle open blows it clear.
    this.fouling += (this.rich * p.crankFoulRate - this.throttle * p.crankClearRate) * h;

    if (this.advanceCycle(h)) {
      const t = this.cycleT;
      const width = this.mixture < 0 ? p.catchLeanWidth : p.catchRichWidth;
      let chance =
        p.catchChance *
        lerp(p.catchColdFactor, 1, this.temperature) *
        this.knack.catchFactor(this.temperature) *
        waterCatchFactor(this.water, p) *
        dieselCatchFactor(this.dieselSoak, p) *
        clamp(1 - (this.fuelWater - p.fuelWaterStartFrom) / Math.max(0.01, 1 - p.fuelWaterStartFrom), 0.05, 1) *
        Math.exp(-((this.mixture / width) ** 2)) *
        (1 - this.fouling) *
        clamp(speed, 0, 1) * // turned over too slowly, it won't fire
        catchScale *
        (p.manualTiming ? startFactor(this.advance, p) : 1) * // the lever has to be near its starting place

        (this.fuel > 0.02 ? 1 : 0);
      // A diesel doesn't care about the mixture: it wants hot plugs when it's cold, and turning over fast enough.
      if (p.compressionIgnition) {
        chance = p.catchChance * lerp(p.catchColdFactor, 1, this.temperature) * compressionCatchFactor(this.glow, this.temperature, p) * waxCatchFactor(this.wax, p) * (1 - this.fouling) * clamp(speed, 0, 1) * catchScale * (this.fuel > 0.02 && this.airLock < 0.02 ? 1 : 0);
      }

      chance /= this.cylinders; // a chance every firing, so about the same each turn of the engine
      if (this.startBlocked || this.heatLocked) chance = 0;
      if (this.random() < chance) {
        this.state = EngineState.RUNNING;
        this.rpm = Math.max(this.rpm, p.catchRpm);
        this.pushPulse(t, 'fire', 1.2);
        this.caughtBy = this.motorOn ? 'starter' : this.pullLeft > 0 ? 'pull' : 'roll';
        this.emit('caught', t);
      } else if (this.random() < Math.min(1, chance * 2)) {
        // Nearly caught: a weak, uneven fire that doesn't sustain.
        this.pushPulse(t, 'sputter', 0.3 + 0.3 * this.random());
      } else {
        this.pushPulse(t, 'compression', 0.5);
      }
    }
  }

  stepRunning(h: number): void {
    const p = this.params;
    const T = this.temperature;

    // Rich running hunts: the idle wanders with a slow swing plus noise.
    this.huntPhase += 2 * Math.PI * p.huntFrequency * h;
    this.huntNoise += (this.random() * 2 - 1) * 3 * h - this.huntNoise * 1.5 * h;
    const hunt = p.huntRpm * this.rich * (0.7 * Math.sin(this.huntPhase) + this.huntNoise);
    // A rough engine can't hold a steady idle: it hunts up and down, far more so near the top of the range.
    this.roughPhase += 2 * Math.PI * p.roughHuntFrequency * h;
    this.roughNoise += (this.random() * 2 - 1) * 4 * h - this.roughNoise * 1.2 * h;
    const r = this.roughness;
    const roughHunt = p.roughHunt * p.idleRpmWarm * r * r * (0.6 * Math.sin(this.roughPhase) + this.roughNoise) * (1 - 0.7 * this.throttle);
    // Needing a service, the idle won't settle at all: a fast, irregular wander, and flare-ups that die away.
    this.erraticNoise += (this.random() * 2 - 1) * 14 * h - this.erraticNoise * 4 * h;
    this.surge *= Math.exp(-1.4 * h);
    // A split intake boot: the idle rises and falls on its own as the leaked air comes and goes, and it settles once the throttle is open.
    this.leakPhase += 2 * Math.PI * p.leakHuntFrequency * h;
    const gust = this.airLeak > 0 ? this.random() * 2 - 1 : 0; // no dice thrown while the boot is sound
    this.leakNoise += (gust * 2 - this.leakNoise * 1.5) * h;
    const leakHunt = p.leakHunt * p.idleRpmWarm * this.airLeak * (0.8 * Math.sin(this.leakPhase) + this.leakNoise) * (1 - 0.85 * this.throttle);
    const erratic = (p.erraticHunt * p.idleRpmWarm * this.erratic * this.erraticNoise * 3 + this.surge) * (1 - 0.6 * this.throttle);

    this.idleTarget =
      p.idleRpmWarm +
      (p.injected ? 0 : p.chokeIdleRpm * this.choke) * lerp(p.chokeIdleColdFactor, 1, T) +
      p.coldIdleRpm * (1 - this.temperature) ** 3 - // injection lets the fast idle drop away early: it is near its warm idle by half way up the gauge
      p.leanIdleDrop * this.lean +
      hunt +
      roughHunt +
      erratic +
      leakHunt;
    this.freeTargetRpm = Math.min(p.maxRpm, this.idleTarget + this.throttle * (p.maxRpm - this.idleTarget));
    // Under load the revs sag towards idle. A weak engine sags further when it's
    // climbing or ploughing (the slipping clutch spares it when pulling away),
    // much more so as that gets heavy, and can be dragged below idle and stall.
    const R = this.resistLoad;
    this.lug = (1 - this.slip) * p.lugDepth * this.driveLoad + p.lugWeakness * (1 - this.power) * R * R;
    // Past idle it gives up quickly rather than hanging on just above stalling.
    const sag = Math.min(1, this.lug) * (this.freeTargetRpm - this.idleTarget);
    const beyond = Math.max(0, this.lug - 1) * p.lugStallGain * this.idleTarget;
    this.targetRpm = Math.max(0, this.freeTargetRpm - sag - beyond);
    // A slipping belt lets the engine run away from the wheels as soon as there's throttle.
    this.targetRpm = Math.min(p.maxRpm, this.targetRpm + p.beltFlareRpm * this.slip * this.throttle);
    if (this.overrunRpm > 0) this.targetRpm = Math.max(this.targetRpm, this.idleTarget + this.overrunRpm);
    // A manual with the clutch up is tied to the road: its revs are the road speed's in that gear whatever the throttle does (the throttle
    // decides the torque), so they climb and fall with the speed instead of leaping to the throttle's. Below idle's worth of road speed
    // nothing is tied: the clutch is slipping or it is about to stall, as the load already says.
    if (this.gearLock > 0 && this.gearRpm > this.idleTarget) {
      const grab = smoothstep(this.idleTarget, this.idleTarget + 250, this.gearRpm) * this.gearLock;
      this.targetRpm += (Math.min(p.maxRpm, this.gearRpm) - this.targetRpm) * grab;
    }
    // A cold engine labouring runs lumpier.
    this.roughness = clamp(this.roughness + p.lugRoughness * this.lug * (1 - T), 0, 1);

    const rate = this.rpm < this.targetRpm ? p.rpmRiseRate * this.power : p.rpmFallRate;
    this.rpm += ((this.targetRpm - this.rpm) * rate - this.load * p.loadDragRpm) * h;

    // Fouling builds while rich and clears otherwise, faster with throttle.
    if (this.rich > 0) {
      this.fouling += this.rich * p.foulRate * h;
    } else if (p.idleFoulRate > 0 && this.throttle < 0.05) {
      // Oily two-stroke plugs slowly load up at idle until the throttle clears them.
      this.fouling += p.idleFoulRate * (1 - p.additiveFoulCut * this.additive) * h;
    } else {
      this.fouling -= p.foulClearRate * (1 + p.foulClearThrottleBoost * this.throttle) * h;
    }

    this.fouling += this.oilRich * p.oilFoulRate * (1 - p.additiveFoulCut * this.additive) * h;

    if (this.advanceCycle(h)) {
      const t = this.cycleT;
      // Several cylinders: each firing is a share of the cycle, so its chances and its kick to the revs are shared out too.
      const share = 1 / this.cylinders;
      // Too much water in it: it may just give up.
      if (this.water > p.waterStallAt && this.random() < p.waterStallChance * share) {
        this.stall('water');
        return;
      }
      if (this.fuelWater > p.fuelWaterStallAt && this.random() < p.fuelWaterStallChance * share) {
        this.stall('fuelWater');
        return;
      }
      if (this.wax > p.waxStallAt && this.random() < p.waxStallChance * share) {
        this.stall('wax');
        return;
      }
      if (this.dieselSoak > p.dieselStallAt && this.random() < p.dieselStallChance * share) {
        this.stall('diesel');
        return;
      }
      // Popping on the overrun: unburnt fuel going off in the pipe with the throttle shut at speed.
      if (this.throttle < p.popThrottle && this.rpm > p.popFromRpm) {
        const rpmK = clamp((this.rpm - p.popFromRpm) / Math.max(1, p.maxRpm - p.popFromRpm), 0, 1);
        const propensity = popPropensity(this, p);
        if (propensity > 0 && this.random() < p.popBase * share * propensity * (0.3 + rpmK)) {
          this.events.push({ type: 'overrunPop', t, strength: 0.5 + 0.5 * this.random() });
        }
      }
      // Running on with the key off: it labours, misfires and slows until the beats run out.
      if (this.keyOff) {
        this.runOnLeft--;
        this.rpm -= p.misfireRpmDrop * share * 0.6;
        if (this.runOnLeft <= 0) {
          this.stall('runOn');
          return;
        }
      }
      const misfireChance = this.keyOff ? 0.45 : p.misfireBase + p.misfireRoughness * this.firingRoughness() ** 2 + p.waterMisfire * this.water + p.dieselMisfire * this.dieselSoak + p.fuelWaterMisfire * this.fuelWater + p.waxMisfire * this.wax;
      // Two-strokes at light load skip alternate firings: the ring-ding.
      this.cycleCount = (this.cycleCount ?? 0) + 1;
      const skip =
        p.skipChance > 0 &&
        this.cycleCount % 2 === 0 &&
        this.throttle < p.skipThrottle &&
        this.rpm < p.skipRpm &&
        this.random() < p.skipChance;
      const k = this.erratic;
      // Its stumbles and surges come so many times a second, however fast it's firing.
      const perCycle = 1 / Math.max(1, this.rpm / this.revsPerFiring / 60);
      if (this.stumbleLeft > 0) {
        // In the middle of a stumble: another dead cycle.
        this.stumbleLeft--;
        this.rpm -= p.misfireRpmDrop * share * 1.2;
        this.pushPulse(t, 'misfire', 0.1);
        if (this.stumbleLeft === 0 && this.dying) {
          this.dying = false;
          this.stall('rough');
          return;
        }
        if (this.stumbleLeft === 0 && this.random() < p.backfireChance) {
          // It catches again with a bang, the unburnt charge going off.
          this.rpm += p.pulseRpmKick * share * 3;
          this.pushPulse(t, 'fire', 2.6);
          this.emit('backfire', t);
        }
      } else if (k > 0 && this.random() < p.stumbleRate * k * perCycle) {
        this.stumbleLeft = Math.round(p.stumbleRunMin + this.random() * (p.stumbleRunMax - p.stumbleRunMin)) - 1;
        this.dying = this.random() < p.stumbleStallChance * k;
        this.rpm -= p.misfireRpmDrop * share * 1.2;
        this.pushPulse(t, 'misfire', 0.1);
      } else if (skip) {
        this.rpm -= p.misfireRpmDrop * share * 0.25;
        this.pushPulse(t, 'misfire', 0.3);
      } else if (this.random() < misfireChance) {
        this.rpm -= p.misfireRpmDrop * share;
        this.pushPulse(t, 'misfire', 0.15);
      } else {
        const strength = 1 + (this.random() * 2 - 1) * p.pulseStrengthJitter * this.firingRoughness();
        this.rpm += (strength - 1) * p.pulseRpmKick * share;
        this.pushPulse(t, 'fire', strength);
        if (k > 0 && this.random() < p.surgeRate * k * perCycle) this.surge = p.surgeRpm * p.idleRpmWarm * (0.5 + 0.5 * this.random());
      }
    }

    if (this.fuel <= 0.001 || this.airLock >= 0.5) {
      this.stall('noFuel');
    } else if (this.fouling >= 1) {
      this.stall('flooded');
    } else if (this.rpm < p.stallRpm) {
      this.stall('lowRpm');
    }
  }

  stepStopped(h: number): void {
    const p = this.params;
    this.rpm -= (this.rpm * p.spinDownRate + p.spinDownFriction) * h;
    this.rpm = Math.max(0, this.rpm);
    this.fouling -= p.foulClearRateStopped * h;
    this.idleTarget = 0;
    this.freeTargetRpm = 0;
    this.targetRpm = 0;
    this.lug = 0;
    // The last few compression strokes as it coasts to a stop.
    if (this.rpm > 80 && this.advanceCycle(h)) {
      this.pushPulse(this.cycleT, 'compression', Math.min(0.8, this.rpm / 1500));
    }
  }

  /** Advances the cycle to the next firing (one a cycle, or one per cylinder); returns true if one came due this step. */
  advanceCycle(h: number): boolean {
    // One power stroke every revolution on a two-stroke, every two on a four-stroke.
    const cyclesPerSecond = this.rpm / this.revsPerFiring / 60;
    const before = this.cyclePhase;
    this.cyclePhase += (h * cyclesPerSecond) / this.cycleLength;
    if (this.cyclePhase < 1) return false;

    // Time within the current update at which the cycle completed.
    const frac = (1 - before) / (this.cyclePhase - before);
    this.cycleT = this.stepT + frac * h;
    this.cyclePhase -= 1;
    this.cycleLength = 1 + (this.random() * 2 - 1) * this.params.cycleJitter * this.firingRoughness();
    return true;
  }

  /**
   * Records a pulse. `period` is how long until the next one is due at the
   * current rpm, including this cycle's random variation, so sound can be
   * fitted to the cycle it belongs to.
   */
  pushPulse(t: number, type: EnginePulse['type'], strength: number): void {
    this.pulses.push({ t, type, strength, period: (this.cycleLength * 60 * this.revsPerFiring) / Math.max(this.rpm, 60) });
  }

  stall(reason: string): void {
    if (this.keyPulled) {
      // A diesel stalling with its key already off: nothing left to switch, it's simply off.
      this.keyPulled = false;
      this.state = EngineState.OFF;
      this.emit('shutdown', this.stepT);
      return;
    }
    if (this.keyOff) {
      // Running on with the key off, it just dies: that's the shutdown.
      this.keyOff = false;
      this.state = EngineState.OFF;
      this.rpm = Math.min(this.rpm, this.params.stallRpm);
      this.emit('shutdown', this.stepT);
      return;
    }
    this.state = EngineState.STALLED;
    this.lastStallReason = reason;
    this.emit('stalled', this.stepT, reason);
  }

  emit(type: string, t?: number, reason?: string): void {
    const e: EngineEvent = { type, t: this.updating ? (t ?? this.stepT) : 0 };
    if (reason) e.reason = reason;
    (this.updating ? this.events : this.pendingEvents).push(e);
  }
}
