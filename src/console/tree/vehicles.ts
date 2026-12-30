// The console tree's branches for every vehicle: its state, its faults and quirks, its own tuning. A file for each area (#1886);
// gameTree.ts puts them together.

import type { QuadUnit } from '../../vehicle/quadUnit.ts';
import { tempGaugeFraction, WARM_AT, HOT_FROM } from '../../vehicle/tempGauge.ts';
import { netCharge } from '../../engine/charging.ts';
import { strengthOf } from '../../vehicle/strength.ts';
import { group, slug, type GroupNode, type Tree } from '../shell.ts';
import { FAULT_KINDS, PLASTIC_PIECES } from '../../vehicle/faults.ts';
import { applicableQuirks, featuresOf, bulbLamps } from '../../vehicle/quirks.ts';
import { WHEEL_NAMES } from '../../vehicle/tyres.ts';
import { setFault, setQuirk, setBlownBulb, setBodge, setOddTyre, oddTyreName, setStarterStuck, engineReadouts, setCrackedPlastic, setTiedPlastic } from '../../debug/vehicleDebug.ts';
import { canStick } from '../../vehicle/stickyStarter.ts';
import { TAP_POSITIONS } from '../../vehicle/fuelSystem.ts';
import { LIGHT_MODES } from '../../vehicle/lightSwitch.ts';
import { STATIONS } from '../../audio/radioStation.ts';
import { SIGNAL_MODES } from '../../vehicle/indicators.ts';
import { DRIVE_MODES } from '../../vehicle/driveMode.ts';
import { RANGES, setRange } from '../../vehicle/manualDrivetrain.ts';
import { screenCover } from '../../effects/screenRain.ts';
import { cabMistCover } from '../../effects/cabMist.ts';
import { angleName, BLADE_ANGLE_OF } from '../../vehicle/snowBlade.ts';
import { chainWheels } from '../../vehicle/snowChains.ts';
import { describeRadioStation } from '../../vehicle/radiosHost.ts';
import { backSummary } from '../../debug/loadDebug.ts';
import { plateOf } from '../../vehicle/ownPlates.ts';
import { num, ro, flag, text, choice } from './values.ts';
import type { RadiosGame } from '../../vehicle/radiosHost.ts';
import type { LoadDebugGame } from '../../debug/loadDebug.ts';
import type { TreeContext } from './context.ts';

/** A vehicle as its branch reads it: the unit, and what the game puts on it from outside the class. */
export type TreeUnit = QuadUnit & {
  engineOut?: unknown;
  engineOrigin?: { label: unknown } | null;
  idleRpm?: number;
  topRpm?: number;
  barnFind?: unknown;
};
type TreeQuad = TreeUnit['quad'];

const BLADE_ANGLE: Record<string, number> = BLADE_ANGLE_OF;

/** A part not every vehicle has, read on one that has it. */
function fitted<T>(part: T | null | undefined, what: string): T {
  if (part === null || part === undefined) throw new TypeError(`it has no ${what}`);
  return part;
}

/** A trailer on a hook, as the vehicle's branch reads it. */
interface Hooked { motion: { hitchAngle: number, jammed?: boolean } }

/** The game as the vehicles' branches read it. */
export interface VehiclesTreeGame extends RadiosGame, LoadDebugGame {
  units: TreeUnit[];
  trailer: LoadDebugGame['trailer'] & { load: { mode: string } | null };
  rackLoads: LoadDebugGame['rackLoads'] & { rackSummary(unit: TreeUnit): unknown };
  trailerOf(quad: Parameters<LoadDebugGame['trailerOf']>[0]): (NonNullable<ReturnType<LoadDebugGame['trailerOf']>> & Hooked) | null;
  debugJackknife(unit: TreeUnit, fold: boolean): unknown;
  winch?: { state: string, unit: unknown, anchor: unknown, target: unknown } | null;
  towing: { debugWinch(unit: TreeUnit): string, debugTowRope(unit: TreeUnit): string };
  towRope: { target: unknown };
  debugEngineOut(unit: TreeUnit, out: boolean): unknown;
  toggleBlade(unit: TreeUnit): unknown;
  bladeOf(unit: TreeUnit): { dull: number };
  podRack: { podOn(id: string): unknown };
}

export function vehiclesBranches({ g, where, tuningTree }: Pick<TreeContext<VehiclesTreeGame>, 'g' | 'where' | 'tuningTree'>): { vehicles: GroupNode } {
  const unitOf = (id: string): TreeUnit => {
    const unit = g.units.find((u) => u.id === id);
    if (!unit) throw new TypeError(`no vehicle "${id}" on this farm`);
    return unit;
  };
  const vehicle = (id: string): GroupNode => {
    const u = (): TreeUnit => unitOf(id);
    const e = (): TreeUnit['engine'] => u().engine;
    const q = (): TreeUnit['quad'] => u().quad;
    // Its parts that not every vehicle has: each is read only on one that has it (the folder offers it only then), as it is now.
    const lights = (): NonNullable<TreeQuad['lights']> => fitted(q().lights, 'a light switch');
    const barLights = (): NonNullable<TreeQuad['barLights']> => fitted(q().barLights, 'lights on its bars');
    const liftSeat = (): NonNullable<TreeQuad['liftSeat']> => fitted(q().liftSeat, 'a seat that comes off');
    const bonnet = (): NonNullable<TreeQuad['bonnet']> => fitted(q().bonnet, 'a bonnet');
    const motWear = (): NonNullable<TreeQuad['motWear']> => fitted(q().motWear, 'an MOT');
    const signals = (): NonNullable<TreeQuad['signals']> => fitted(q().signals, 'indicators');
    const wipers = (): NonNullable<TreeQuad['wipers']> => fitted(q().wipers, 'wipers');
    const radio = (): NonNullable<TreeQuad['radio']> => fitted(q().radio, 'a radio');
    const tipBed = (): NonNullable<TreeQuad['tipBed']> => fitted(q().tipBed, 'a tipping bed');
    const drive = (): NonNullable<TreeQuad['drive']> => fitted(q().drive, 'a 2WD / 4WD switch');
    const sump = (): NonNullable<TreeQuad['sump']> => fitted(q().sump, 'an oil sump');
    return group(() => {
      const spec = u().spec;
      const out: Tree = {
        state: text(() => e().state),
        ...where(id),
        speed: ro(() => q().speed * 2.237, 'mph'),
        rpm: ro(() => e().rpm),
        throttle: ro(() => e().throttle),
        load: ro(() => e().load),
        rolled: ro(() => e().rollSpeed, '', 'how fast the wheels turn it over (bump-start), 0 to 1 of a starter'),
        temperature: num(() => e().temperature, (v) => e().setTemperature(v), 0, 1, '', '0 cold, 1 warm'),
        soak: num(() => e().soak, (v) => (e().soak = v), 0, 1, '', 'the heat held in the metal after work, from its °C: switched off it ticks as it cools from 0.3, and a hot carb starts rich from 0.5 (setting it sets the metal)'),
        gauge: ro(() => tempGaugeFraction(e().gauge), '', `where the temperature needle is: 0 C, ${WARM_AT} warm, ${HOT_FROM} the red, 1 H (the coolant's °C with a radiator, the metal's without)`),
        trailer: text(() => (q().loadedOn ? (fitted(g.trailer.load, 'load').mode === 'aboard' ? (fitted(g.trailer.load, 'load').strapped ? 'strapped on' : 'on, loose') : 'on the ramps') : 'off'), 'on the bale trailer?'),
        rack: text(() => g.rackLoads.rackSummary(u()), 'what is on its rack, and whether it is strapped (the verbs rackcan, racktoolbox, strap and clearrack change it)'),
        back: text(() => backSummary(g, u()), 'what is in the back of a Tor or Crag (the verbs backcan, backtoolbox and clearback change it)'),
        hitchAngle: ro(() => { const t = g.trailerOf(q()); return t ? (t.motion.hitchAngle * 180) / Math.PI : 0; }, 'deg', 'how far the trailer on its hook is off straight behind it, left positive'),
        folded: flag(() => !!g.trailerOf(q())?.motion.jammed, (v) => g.debugJackknife(u(), !!v), 'is the trailer on its hook folded against it? Set true to fold it, false to straighten it'),
        winch: flag(() => { const w = g.winch; return !!w && w.state === 'hooked' && (u() === w.unit ? !!w.anchor : w.target === q()); }, (v) => { const w = g.winch; const on = !!w && w.state === 'hooked' && (u() === w.unit ? !!w.anchor : w.target === q()); if (!!v !== on) g.hud.toast(g.towing.debugWinch(u())); }, 'is the green\'s winch hooked on it? Set true to hook it (on the green itself, the nearest tree), false to take it off'),
        towRope: flag(() => g.towRope.target === q(), (v) => { if (!!v !== (g.towRope.target === q())) g.hud.toast(g.towing.debugTowRope(u())); }, 'is the tow rope hooked on it? Set true to hook it from the nearest utility quad, false to take it off'),
        engineOut: flag(() => !!u().engineOut, (v) => g.debugEngineOut(u(), !!v), 'is the engine out on the floor by the parts rack? Set true to take it out, false to fit the first spare that suits it'),
        engineFrom: text(() => { const from = u().engineOrigin; return from ? `the ${from.label}'s` : 'its own'; }, 'whose engine is in it (swapped at the bench)'),
        battery: num(() => e().battery, (v) => (e().battery = v), 0, 1),
        charging: ro(() => (e().isRunning ? netCharge(e().rpm, e().params.idleRpmWarm, e().params.maxRpm, e().lightLoad, e().params.batteryChargeRate, e().params) * 60 : 0), '/min', 'battery gained a minute at these revs and lamps'),
        fuel: num(() => q().fuel.litres, (v) => (q().fuel.litres = v), 0, q().fuel.params.tankCapacity, 'litres'),
        tap: choice(TAP_POSITIONS, () => q().fuel.tap, (v) => (q().fuel.tap = v), 'the fuel tap'),
        tapUncovered: text(() => (q().fuel.uncovered ? 'yes' : 'no'), 'has the fuel slopped away from the tap (low tank, steep nose-up bank)?'),
        hours: num(() => q().usage.hours, (v) => (q().usage.hours = v), 0, 5000),
        odometer: num(() => q().usage.odoMiles, (v) => (q().usage.odoMiles = v), 0, 100000, 'miles'),
        trip: num(() => q().tripMiles, (v) => (q().tripMiles = v), 0, 1000, 'miles'),
        parkbrake: flag(() => !!q().parkBrake, (v) => (q().parkBrake = v)),
        ignition: flag(() => e().ignitionOn, (v) => e().setIgnition(v)),
        mixture: ro(() => e().mixture),
        roughness: ro(() => e().roughness),
        shake: ro(() => u().vibration.intensity),
        idle: ro(() => u().idleRpm ?? 0, 'rpm', 'dealt at the start'),
        topRpm: ro(() => u().topRpm ?? 0, 'rpm', 'dealt at the start'),
        tune: tuningTree((n) => n.startsWith(`${u().name}/`), `${u().name}/`),
      };
      if (plateOf(u().spec)) out.registration = text(() => plateOf(u().spec) ?? '', 'what its number plates say: its own if you bought or spawned it, dealt right for its age');
      if (q().lights) out.lights = choice(LIGHT_MODES, () => lights().mode, (v) => lights().set(v), 'the UTV light switch');
      if (q().barLights) out.lights = choice(barLights().modes, () => barLights().mode, (v) => barLights().set(v), 'the lights switch on the bars (off, low is dipped, high is main beam; the yellow\'s plain switch has only off and low)');
      if (q().snorkel.canFit) {
        out.snorkel = flag(() => q().snorkel.fitted, (v) => (v ? q().snorkel.fit(1) : q().snorkel.remove()), 'is a snorkel fitted? (the bench job fits one; set true or false here)');
        out.snorkelSeal = num(() => q().snorkel.seal, (v) => (q().snorkel.seal = v), 0, 1, '', '1 is bedded in, lower lets water in when it is deep; "Put it right" sets it to 1');
      }
      if (q().snowBlade?.canFit) {
        out.snowBlade = flag(() => q().snowBlade.fitted, (v) => (v ? q().snowBlade.fit(false) : q().snowBlade.remove()), 'is the snow blade fitted? (the bench job fits one; set true or false here)');
        out.snowBladeDown = flag(() => q().snowBlade.lowered, (v) => (q().snowBlade.lowered = v && q().snowBlade.fitted), 'is the snow blade let down? ([T] from the seat; the winch takes it there)');
        out.snowBladeAngle = choice(Object.keys(BLADE_ANGLE_OF), () => angleName(q().snowBlade.angle), (v) => (q().snowBlade.angle = BLADE_ANGLE[v]), 'which way the angle pin sets it ([E] at the blade on foot)');
        out.snowBladeSloppy = flag(() => q().snowBlade.sloppy, (v) => (q().snowBlade.sloppy = v && q().snowBlade.fitted), 'is its angle pin sloppy, so it rattles? (a botched fitting; "Put it right" tightens it)');
      }
      if (q().liftSeat) out.seatOff = flag(() => liftSeat().off, (v) => liftSeat().set(!!v), 'is its seat off, on the ground beside it? ([E] at the back takes it off or puts it back; `seat off` and `seat on` too)');
      if (q().bonnet) out.bonnet = flag(() => bonnet().open, (v) => bonnet().set(!!v), 'is its bonnet up? ([E] at the front lifts it or drops it; `bonnet open` and `bonnet close` too)');
      if (q().tipBed) out.bedUp = flag(() => tipBed().want, (v) => tipBed().set(!!v), 'is the Yak\'s bed going up or up? Set true and it is all the way up at once ([T] beside it or from the seat works the ram; its engine is under it, #924)');
      if (q().snowChains?.canFit) {
        const chains = () => q().snowChains;
        out.snowChains = flag(() => chains().count === chains().fitted.length, (v) => chains().setAll(!!v), 'are snow chains on all four wheels? (hold [E] at a wheel on foot to fit or take off one; set true or false here for all four)');
        out.snowChainWheels = text(() => chainWheels(chains()), 'which wheels have a snow chain on');
        out.snowChainWear = num(() => Math.max(...chains().wear), (v) => chains().wear.fill(v), 0, 1, '', 'how worn the snow chains are, 0 new to 1 worn through (driven off the snow); sets all four; "Put it right" sets it to 0');
      }
      if (q().motWear) {
        out.bulbs = num(() => motWear().bulbs, (v) => (motWear().bulbs = v), 0, 1, '', 'how worn the bulbs are, 0 new to 1 gone; the MOT fails them from 0.6, the bench renews them, "Put it right" sets it to 0');
        out.wiperRubbers = num(() => motWear().blades, (v) => (motWear().blades = v), 0, 1, '', 'how worn the wiper rubbers are, 0 new to 1 gone; the MOT fails them from 0.6');
        out.hornContacts = num(() => motWear().horn, (v) => (motWear().horn = v), 0, 1, '', 'how worn the horn contacts are, 0 new to 1 gone; the MOT fails them from 0.6');
      }
      if (q().spotlamps.canFit) {
        out.spotlamps = flag(() => q().spotlamps.fitted, (v) => (v ? q().spotlamps.fit(1) : q().spotlamps.remove()), 'are spotlamps fitted? (the bench job fits them; set true or false here)');
        out.spotlampsOn = flag(() => q().spotlamps.on, (v) => (q().spotlamps.on = !!v && q().spotlamps.fitted), 'the spotlamps switch (9 in the game)');
        out.spotlampAim = num(() => q().spotlamps.aim, (v) => (q().spotlamps.aim = v), 0, 1, '', '1 is aimed true, lower points low and off to one side; "Put it right" sets it to 1');
      }
      if (q().radio) {
        out.radio = flag(() => radio().on, (v) => radio().set(v), 'the radio is on (it also needs the key on to make a sound)');
        out.radioStation = choice(STATIONS.map((s) => s.id), () => radio().station, (v) => radio().setStation(v), 'the station it is tuned to: dale (Dale FM, easy listening and pop) or quarry (Quarry Rock)');
        out.radioNow = text(() => describeRadioStation(g, u()), 'what is on the station it is tuned to');
        out.radioVolume = num(() => radio().volume, (v) => radio().setVolume(v), 0, 1);
        out.radioState = text(() => `${radio().describe()}, signal ${radio().signal.toFixed(2)}`, 'what the radio is doing');
      }
      if (u().spec.mower) {
        out.blade = flag(() => q().bladeOn, (v) => q().bladeOn !== !!v && g.toggleBlade(u()), 'the blade lever is forward ([T] in the game; the engine must be running)');
        out.bladeDull = num(() => g.bladeOf(u()).dull, (v) => (g.bladeOf(u()).dull = v), 0, 1, '', 'how blunt the blade is, 0 sharp to 1 blunt (gravel and tarmac blunt it; "Put it right" sharpens it)');
      }
      if (q().signals) out.indicators = choice(SIGNAL_MODES, () => signals().mode, (v) => signals().set(v), 'the indicators and hazards');
      if (q().wipers) {
        out.wipers = choice(wipers().positions(), () => wipers().setting, (v) => wipers().set(v), 'the windscreen wipers\' stalk ([X] from the seat steps it on)');
        out.screenRain = ro(() => { const sr = u().screenRain; return sr ? screenCover(sr.glass) : 0; }, '', 'how much of the windscreen has rain on it, 0 to 1');
        if (q().model.userData.cabin) out.screenMist = ro(() => { const ms = u().cabMist; return ms ? cabMistCover(ms.grid) : 0; }, '', 'how much of the windscreen is misted on the inside, 0 to 1');
      }
      if (q().drive) out.drive = choice(drive().hasLock ? DRIVE_MODES : ['2wd', '4wd'], () => drive().mode, (v) => (drive().mode = q().drivetrain.range === 'low' && v === '2wd' ? '4wd' : v), 'the 2WD / 4WD switch (low range keeps it in 4WD)');
      if (q().drivetrain.hasLow) out.range = choice(RANGES, () => q().drivetrain.range, (v) => setRange(q(), v), q().manual ? `the range lever: low takes every gear to ${fitted(q().gearbox, 'a gearbox').lowRatio} of its speed (Tune, Gearbox, lowRatio)` : `the range lever: low takes it to ${q().params.lowRatio} of its speed (its tuning, lowRatio)`);
      if (!q().engine.params.injected && (!q().fuel.params.noTap || (q().landRover && !q().engine.params.compressionIgnition))) out.choke = num(() => q().choke, (v) => (q().choke = v), 0, 1); // the Tor or Crag has a choke but no tap
      for (const m of engineReadouts(e(), { manual: !!q().manual })) out[m.key] = typeof m.get(e()) === 'number' ? ro(() => Number(m.get(e())), '', m.label) : text(() => String(m.get(e())), m.label);
      if (e().params.manualTiming) out.sparkLever = num(() => e().advance, (v) => (e().advance = v), 0, 1, '', 'the advance-retard lever on the left bar: 0 retarded (easy and safe to kick, no power), 1 advanced (kicks back when kicked, wants the revs up)');
      if (e().params.tickler) out.tickled = num(() => e().tickled, (v) => (e().tickled = v), 0, 3, '', 'fuel the tickler has put in the carb: enriches a cold start, floods the plug past ' + e().params.tickleFloodAbove);
      if (e().params.waterCooled) out.coolant = num(() => e().coolant, (v) => (e().coolant = v), 0, 1);
      if (e().params.waterCooled) out.thermostat = num(() => e().thermostat, (v) => (e().thermostat = v), 0, 1);
      if (q().sump) out.oil = num(() => sump().level, (v) => (sump().level = v), 0, sump().params.maxLevel, '', 'engine oil level (over 1 is overfilled)');

      const faults: Tree = {};
      for (const kind of FAULT_KINDS) faults[kind] = num(() => (q().faults.started[kind] ? q().faults.levels[kind] : 0), (v) => setFault(q().faults, kind, v), 0, 1, '', '0 clears it');
      out.faults = group(() => faults, 'the faults');
      out.valvesTight = flag(() => q().faults.kept.valveTight, (v) => (q().faults.kept.valveTight = v));
      if (q().faults.plasticPieces.length) {
        // A cracked plastic and the cable ties holding the ones bodged at the bench (#144); "Put it right" clears both.
        const pieces = q().faults.plasticPieces.map((i) => PLASTIC_PIECES[i]);
        out.plasticCrack = choice(['none', ...pieces], () => (q().faults.started.plastic ? PLASTIC_PIECES[q().faults.plasticPiece] ?? 'none' : 'none'), (v) => setCrackedPlastic(q().faults, v), 'which plastic is cracked, as a hard knock leaves it (the bench job ties it; none puts it right)');
        out.plasticTied = group(() => Object.fromEntries(pieces.map((p) => [p, flag(() => q().faults.isTied(PLASTIC_PIECES.indexOf(p)), (v) => setTiedPlastic(q().faults, p, v))])), 'the plastics held with cable ties at the bench');
      }
      if (q().faults.hasChain) {
        out.chain = group(() => ({
          oil: num(() => q().faults.kept.chainLube, (v) => (q().faults.kept.chainLube = v), 0, 1, '', '1 fresh, 0 bone dry'),
          off: flag(() => q().faults.chainOff, (v) => (q().faults.kept.chainOff = v)),
        }), 'the drive chain');
      }

      out.brakes = group(() => ({
        wet: num(() => q().brakes.wet, (v) => (q().brakes.wet = v), 0, 1, '', '1 is soaked: they barely bite until they dry'),
        heat: num(() => q().brakes.heat, (v) => (q().brakes.heat = v), 0, 1, '', '1 is cooked: held brake on a hill fades them, a low gear spares them'),
        binding: flag(() => q().brakes.binding, (v) => q().brakes.setBinding(v)),
      }), 'the brakes');
      out.carbIce = group(() => ({
        ice: num(() => q().carbIce.ice, (v) => (q().carbIce.ice = v), 0, 1, '', '1 is iced solid: power gone at steady part throttle until a blip or a stop clears it'),
      }), 'the carb\'s ice');
      if (canStick(e().params)) {
        out.stickyStarter = group(() => ({
          brushes: flag(() => !!q().sticky, (v) => q().giveSticky(v), 'the starter has worn brushes and can stick on a cold start'),
          stuck: flag(() => !!q().sticky?.stuck, (v) => setStarterStuck({ quad: q() }, v), 'it only clicks until it is tapped with the spanner (toolbox, or Jess once she has learnt)'),
        }), 'the starter motor\'s worn brushes');
      }
      if (e().params.compressionIgnition) {
        out.dieselWax = group(() => ({
          wax: num(() => q().fuel.wax, (v) => (q().fuel.wax = v), 0, 1, '', '1 is waxed solid: a diesel loses power, cuts out and will not catch until it warms or is treated'),
          antiGel: num(() => q().fuel.antiGel, (v) => (q().fuel.antiGel = v), 0, 1, '', 'the share of the tank treated with anti-gel'),
        }), 'the diesel\'s wax');
        out.dieselAir = group(() => ({
          airLock: num(() => q().fuel.airLock, (v) => (q().fuel.airLock = v), 0, 1, '', '1 is air in the line after running dry: the engine will not catch until it is bled at the lift pump'),
        }), 'air in the diesel\'s fuel line');
      }
      out.iceCable = group(() => ({
        ice: num(() => q().iceCable.ice, (v) => (q().iceCable.ice = v), 0, 1, '', '1 is frozen solid: it will not open (or, if it freezes open, shut) until it thaws'),
        open: flag(() => q().iceCable.mode === 'open', (v) => (q().iceCable.mode = v ? 'open' : 'shut')),
      }), 'the throttle cable\'s ice');

      out.engineHealth = group(() => ({
        plugFouling: num(() => e().fouling, (v) => (e().fouling = v), 0, 1),
        airFilterClog: num(() => e().clog, (v) => (e().clog = v), 0, 1),
        wear: num(() => e().wear, (v) => (e().wear = v), 0, e().params.wearMax ?? 1),
        pistonLooseness: num(() => e().pistonWear ?? e().wear, (v) => (e().pistonWear = v), 0, e().params.wearMax ?? 1, '', 'how loose the piston is: it rises with the wear but a service does not clear it, only a new piston and rings do; the knock itself is `slap`'),
        scuffing: num(() => e().scuff, (v) => (e().scuff = v), 0, 1, '', '1 seizes it'),
        seized: flag(() => e().seized, (v) => (e().seized = v)),
        hardStart: num(() => q().startTrouble, (v) => (q().startTrouble = Math.round(v)), 0, 6, '', 'goes the last start took; 2 or more makes the girls keep it going'),
        water: num(() => e().water, (v) => (e().water = v), 0, 1),
        fuelWater: num(() => q().fuel.water, (v) => (q().fuel.water = v), 0, 0.3, '', 'fraction of the tank that is water'),
        plugSaver: num(() => q().fuel.additive, (v) => (q().fuel.additive = v), 0, 1, '', 'share of the tank treated with plug-saver; cuts the oily idle fouling'),
        tapBowl: num(() => q().fuel.sediment, (v) => (q().fuel.sediment = v), 0, 1, '', 'how full the sediment bowl on the tap is; full, the water reaches the carb'),
        dieselSoak: num(() => e().dieselSoak, (v) => (e().dieselSoak = v), 0, 1),
        ...(e().params.strokes === 2 ? { silencerBlown: num(() => e().silencerBlown, (v) => (e().silencerBlown = v), 0, 1) } : {}),
      }));

      const quirks: Tree = {};
      for (const kind of applicableQuirks(featuresOf(spec, !!g.podRack.podOn(id)))) quirks[kind] = flag(() => q().quirks.has(kind), (v) => setQuirk(q().quirks, kind, v));
      const bulbs = bulbLamps(spec.dashStyle);
      if (bulbs.length) quirks.blownBulb = choice(['none', ...bulbs], () => q().quirks.blownLamp ?? 'none', (v) => setBlownBulb(q().quirks, v), 'the warning lamp whose bulb has gone: it never lights, at key-on or for its warning');
      if (q().canBodge) {
        quirks.exhaustBodge = flag(() => q().bodges.has('exhaust'), (v) => setBodge(q(), 'exhaust', v), 'a previous owner\'s loud aftermarket exhaust: louder, and a little more drive');
        quirks.lightBar = flag(() => q().bodges.has('lightBar'), (v) => setBodge(q(), 'lightBar', v), 'a light bar on the front rack, wired past the key: it lights only with the key off');
        quirks.lightBarOn = flag(() => q().bodges.barOn, (v) => { if (q().bodges.has('lightBar')) q().bodges.barOn = !!v; }, 'the light bar\'s toggle ([9])');
        quirks.oddTyre = choice(['none', 'rear left', 'rear right'], () => oddTyreName(q()), (v) => setOddTyre(q(), v), 'a smaller tyre on one back corner: it pulls to that side');
      }
      out.quirks = group(() => quirks, 'tick one to give it that quirk');

      const tyres: Tree = {};
      WHEEL_NAMES.forEach((name, i) => {
        tyres[`${slug(name)}Psi`] = num(() => q().tyres.psi[i], (v) => { q().tyres.psi[i] = v; q().physics.applyParams(); }, q().tyres.ventMinOf(i), q().tyres.maxOf(i), 'psi');
      });
      tyres.stock = text(() => q().tyres.stockText(), 'what its tyres should be at: its kind\'s own pressures, front and rear (#2183)');
      tyres.frontTread = num(() => q().tyres.tread.front, (v) => (q().tyres.tread.front = v), 0, 1, '', '0 bald, 1 new');
      tyres.rearTread = num(() => q().tyres.tread.rear, (v) => (q().tyres.tread.rear = v), 0, 1, '', '0 bald, 1 new');
      out.tyres = group(() => tyres);
      out.strength = text(() => strengthOf(u().spec) ?? 'none', 'its hidden strength (hill, mud or tarmac): what the girls work out by riding');
      if (u().bodyAge && !u().barnFind) out.bodyWear = num(() => u().bodyAge.wear, (v) => u().bodyAge.set(v), 0, 1, '', 'how worn its body looks, 0 new to 1 derelict: grows with riding, rain, sun and nights out');
      return out;
    }, `${u().name}`);
  };
  const vehicles = group(() => Object.fromEntries(g.units.map((u) => [u.id, vehicle(u.id)])), 'every vehicle in this game');

  return { vehicles };
}
