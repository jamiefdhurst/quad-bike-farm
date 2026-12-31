// The quads on the farm. Each spec overrides the default parameters so the
// bikes feel related but not identical. Spawn points come from LAYOUT.spawn.quads,
// in the same order.
//
// Each quad has its own character, the same every game: its idle, how rough it
// runs and how it shakes (its vibration block). Within that, each game picks a
// little variation evenly within these ranges (from the layout seed, so
// ?seed=N repeats them):
//   idleRange: [min, max] warm idle in rpm, at or above safeIdle.
//   safeIdle: the lowest warm idle that's safe (lower and a warm engine can
//     stall under hard braking). The toolbox's idle screw stops here.
//   roughnessRange: [min, max] how lumpy it runs once warm (baseRoughness, 0 to 1).
//     Cold, rich, lean and fouled running add to this.
//   hoursRange, odoRange: [min, max] engine hours and odometer miles the dash shows at the start.
//   bodyWear: how worn the body looks (0 new, 1 derelict), not the engine: scuffed edges, faded plastic, rust in the folds.
//   wearRange: [min, max] engine wear (0 new, 1 shot) it comes with, higher the more hours it shows (history.js). tinkers: false keeps leftover
//     tinkering off it.
//   noHeadlight: true if the lamp is only for show and never lights (the orange).
//   steadyLights: true if a battery runs its headlight (the loan quad and the tractor); the others' follow the engine's revs (headlight.js).
//   stockBhp: the power a sound, stock one makes on the tuner's rolling road; what a run is judged against.
//   topRpmRange: [min, max] full-throttle rpm (maxRpm; the redline keeps its gap below it). The toolbox's rev limiter moves it from there.
//   fuelRange: [min, max] litres in the tank at the start. Below the reserve
//     (reserveLitres) it'll only run on RESERVE.
//   looseShake: the part of wheelShake that is the model's own looseness (old and worn, not how it is built), which a brand-new one has only
//     a fraction of (vehicle/pristine.ts, #2124). Only on a model that is sold new.

import { sayName, fullName } from './names.ts';
import { HORNET_WHEELS } from './hornetBody.ts';
import { RACER_WHEELS } from './racerBody.ts';

/**
 * Each kind's stock tyre pressures in psi, front and rear (#2183), which a spec that isn't a quad's names as its `tyrePsi`. A quad's is the
 * toolbox's one `stockPsi` (tuneUp.ts), 4 all round, the Tune tab's figure for them. The kind is the workshop manual's (VEHICLE_BOOKS).
 */
export const TYRE_PSI = {
  bike: { front: 22, rear: 26 },
  mower: { front: 10, rear: 14 },
  tractor: { front: 20, rear: 14 }, // a big rear on a small front: the rears carry the weight on a wide, soft carcass
  utv: { front: 15, rear: 18 },
  car: { front: 28, rear: 30 },
} as const;

export const QUAD_SPECS = [
  {
    // Kestrel-style farm quad: soft, steady, low warm idle. The original tuning.
    id: 'farm300',
    stockBhp: 18, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    strength: 'hill', // its hidden strength (strength.js): the girls work it out over games
    tyreSize: 'quad', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.5, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    label: sayName('farm300'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('farm300'),
    bodyColor: 0xa8271f,
    style: 'utility',
    dashStyle: 'farm300',
    driveSwitch: true, // a 2WD / 4WD switch on the bars (driveMode.js)
    reverseStyle: 'bars', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'slide', // where the choke is and what it takes to reach it: a slider at the foot of the left switch pod (farm300Bars.ts)
    barLights: true, // a lights switch and HI / LO on the bars' pod (P cycles off, dipped, main beam; lightSwitch.js), starting dipped
    tapStyle: 'left', // where the fuel tap sits
    hoursRange: [600, 1500], // engine hours showing when the game starts
    odoRange: [1500, 3750], // odometer miles showing when the game starts
    wearRange: [0.1, 0.35], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    // The smooth one: a steady idle and a gentle shake.
    safeIdle: 650,
    idleRange: [1050, 1150],
    roughnessRange: [0.04, 0.12],
    fuelRange: [2.5, 11], // 12 litre tank, 2 litre reserve
    topRpmRange: [5950, 6450], // full-throttle revs this game, about 4% either side of the engine's own
    manual: true, // a clutch (Shift) and a four-speed gearbox in place of the CVT (src/vehicle/manualDrivetrain.ts)
    gearbox: { gears: 4, topSpeed1: 4.5, topSpeed2: 8.5, topSpeed3: 12.5, topSpeed4: 17, topSpeedReverse: 3.5, torque1: 1, torque2: 0.85, torque3: 0.7, torque4: 0.6, torqueReverse: 0.9, launchLoad1: 0.15, launchLoad2: 0.7, launchLoad3: 0.9, launchLoad4: 1, lugSpeed: 0.6 },
    fuel: {},
    engine: {
      loadDragRpm: 9000, // a manual: slowing in a high gear drags it down and stalls it (manualDrivetrain.js)
      // How it heats (#861): a farm four-stroke with big fins: about four minutes
      finRevCooling: 0.5, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 1.05, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.6, // how prone it is to pinking, from its compression
    },
    vehicle: {},
    vibration: {
      pulseGain: 1.15,
      heaveDamping: 0.3, // settles quickly: soft and well damped
      pitchDamping: 0.28,
      barsGain: 0.13,
    },
    audio: {
      recIdleSource: 'quad',
      pulseSteady: 0.2, // a four-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
    },
    smoke: {},
  },
  {
    // Tamura-style: idles a bit higher, revs harder and higher (6,800 against 6,200), needs more choke
    // when cold and runs lumpier until it's warm, warms a little quicker, and
    // pulls slightly harder. Its idle comes from the other recorded machine.
    id: 'bruin',
    radiatorAt: { x: 0, y: 0.6, z: 0.86 }, // where its steam leaves, in the model's own space: the radiator just behind the grille, under the front rack (#916)
    stockBhp: 26, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    strength: 'mud', // its hidden strength (strength.js): the girls work it out over games
    tyreSize: 'quad', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.3, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    label: sayName('bruin'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('bruin'),
    bodyColor: 0x1d4fa3,
    style: 'bruin',
    dashStyle: 'bruin',
    driveSwitch: true,
    diffLock: true, // and a diff lock button
    reverseStyle: 'button', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'thumb', // where the choke is and what it takes to reach it: the lever hanging from the left switch pod (bruinBars.ts)
    barLights: true, // a lights rocker on the bars' pod (P cycles off, dipped, main beam; lightSwitch.js), starting dipped
    tapStyle: 'right', // where the fuel tap sits
    hoursRange: [400, 1100], // engine hours showing when the game starts
    odoRange: [1000, 2750], // odometer miles showing when the game starts
    wearRange: [0.08, 0.3], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    // Fast, keen idle; a medium, quicker buzz.
    safeIdle: 950,
    idleRange: [1400, 1550],
    roughnessRange: [0.2, 0.3],
    fuelRange: [1.2, 8], // 11 litre tank, 1.8 litre reserve: some games it starts on its reserve
    topRpmRange: [6550, 7050], // full-throttle revs this game, about 4% either side of the engine's own
    fuel: { tankCapacity: 11, reserveLitres: 1.8 },
    engine: {
      waterCooled: true, // a radiator behind the front rack, as the real one has (#861): it copes idling and riding along, but revved hard standing still it gets hot
      radiatorFan: 1.71, // held near the top standing still on a mild day it gets hot in about four minutes (bisected: 1.75 never does, 1.65 in under three)
      coolantLeakChance: 0.25, // and a leak in 1 game in 4, as the other radiators
      idleRpmWarm: 1450,
      maxRpm: 6800,
      redlineRpm: 6400,
      rpmRiseRate: 8.5,
      rpmFallRate: 7,
      warmUpSeconds: 120,
      coldEnrichmentNeed: 1.1,
      chokeIdleRpm: 1300,
      chokeEnrichment: 1.5, // full choke is rich once it's warming, so this one wants it off sooner
      catchChance: 0.55,
      coldRoughness: 0.62,
      coldPowerLoss: 0.84,
    },
    vehicle: {
      mass: 290,
      maxDriveForce: 2200,
      maxSpeed: 18.5,
      lowRatio: 0.55, // the shift lever's L: about 23 mph flat out, and pulls and holds back as much harder (G, stopped with the brake held)
      maxSteerDeg: 34,
    },
    vibration: {
      pulseGain: 1.45,
      heaveFreq: 10,
      pitchFreq: 7.5,
      barsFreq: 20,
    },
    audio: {
      pulseSteady: 0.2, // a four-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recIdleSource: 'rev',
      pulseRefRpm: 1450,
      recToneClosed: 7000,
      pipeLength: 1.0,
      mufflerFreqA: 185,
    },
    smoke: {
      coldDensity: 0.7,
    },
  },
  {
    // Two-stroke sport quad, Hornet: light, single seat, fires every
    // revolution, ring-dings at idle, weak low down then comes on hard around
    // 6,000 rpm, revs past 10,000, loads its plug up if left idling, almost no
    // engine braking, and trails blue-white oil smoke. Sounds like a two-stroke
    // dirt bike. Automatic like the others.
    id: 'hornet',
    stockBhp: 24, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    strength: 'tarmac', // its hidden strength (strength.js): the girls work it out over games
    tyreSize: 'sport', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.4, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    chainDrive: true, // a drive chain that stretches, wants oil and can jump the sprocket (faults.js)
    label: sayName('hornet'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('hornet'),
    bodyColor: 0xe9c21b,
    style: 'hornet',
    dashStyle: 'hornet',
    wheels: HORNET_WHEELS, // its real one's narrower track and smaller tyres, not the shared layout (#235)
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    barLights: 'switch', // a plain on / off rocker on the left bar (P: off, dipped; lightSwitch.js), starting on
    chokeStyle: 'plunger', // a knob on the side of the carb, which wants it all but stopped to reach
    tapStyle: 'carbLeft', // where the fuel tap sits: on a plate under the left of the tank, beside the carb
    hoursRange: [150, 600], // engine hours showing when the game starts
    odoRange: [600, 2400], // odometer miles showing when the game starts
    wearRange: [0.1, 0.35], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    // Ring-ding idle; a fine high-frequency buzz through the bars more than the body.
    safeIdle: 900,
    idleRange: [1500, 1800],
    roughnessRange: [0.35, 0.5],
    fuelRange: [1.5, 8], // 9 litre tank, 1.5 litre reserve
    topRpmRange: [10100, 10900], // full-throttle revs this game, about 4% either side of the engine's own
    manual: true, // a clutch (Shift) and a four-speed gearbox in place of the CVT (src/vehicle/manualDrivetrain.ts)
    gearbox: { gears: 4, topSpeed1: 5, topSpeed2: 9.5, topSpeed3: 14.5, topSpeed4: 20, topSpeedReverse: 3.5, torque1: 1, torque2: 0.85, torque3: 0.7, torque4: 0.6, torqueReverse: 0.9, launchLoad1: 0.15, launchLoad2: 0.7, launchLoad3: 0.9, launchLoad4: 1, lugSpeed: 0.6 },
    fuel: { tankCapacity: 9, startOil: 0.02, reserveLitres: 1.5, burnPerRev: 0.000032, idleBurnFraction: 0.45 },
    engine: {
      // How it heats (#861): small fins and a bored-out barrel: hot in about two minutes, and the most prone to pinking of all
      finRevCooling: 0.4, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 1.01, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 1, // how prone it is to pinking, from its compression
      loadDragRpm: 32000, // a manual: slowing in a high gear drags it down and stalls it, high idle and all (manualDrivetrain.js)
      strokes: 2,
      popProne: 0.7, // two-strokes crackle and bang on the overrun
      pullStart: true, // a kick as well as the starter
      kickStart: true, // the pull is the kickstart pedal on the right (#2367)
      idleRpmWarm: 1800,
      maxRpm: 10500,
      redlineRpm: 9500,
      rpmRiseRate: 11,
      rpmFallRate: 9,
      warmUpSeconds: 100,
      coldEnrichmentNeed: 1.05,
      chokeIdleRpm: 1200,
      catchChance: 0.5,
      coldRoughness: 0.6,
      coldPowerLoss: 0.8, // its high idle and quick revving mean it rarely stalls from braking, even cold
      skipChance: 0.35,
      skipThrottle: 0.15,
      skipRpm: 3800,
      idleFoulRate: 0.002,
      misfireRpmDrop: 160,
      boreKit: 1, // Jess's dream: a big-bore kit that fits at the bench (engine/bigBore.js)
    },
    vehicle: {
      mass: 260,
      maxDriveForce: 2500,
      maxSpeed: 20,
      maxSteerDeg: 34,
      clutchEngageRpm: 2500,
      clutchFullRpm: 4200,
      couplingRpm: 3300,
      engineBrakeForce: 60,
      powerbandRpm: 6000,
      torqueBelowBand: 0.45,
      fourWheelDrive: 0, // chain drive to a solid rear axle, so it spins up its back wheels in mud
    },
    vibration: {
      pulseGain: 1.1,
      idleRpm: 2300,
      smoothRpmRange: 2200,
      barsHighRpmFloor: 0.5,
      barsFreq: 26,
      barsGain: 0.26,
      barsRotGain: 1.3,
      heaveGain: 0.13,
      pitchGain: 0.28,
    },
    audio: {
      pulseSteady: 0.4, // a two-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-yellow', // a 125cc trail bike idling, into a 85cc motocross bike flat out as it revs
      pulseRevLo: 3500, // from here it blends into the CR85's own firings
      pulseRevHi: 5000,
      pulseRevGain: 1.4, // revs as loud as its old sound's
      pulseTone: 9000, // the CR85's rasp is in its top end: don't smooth it off as much as the default
      pulseRefRpm: 1800,
      pulseRevLoudness: 1.1, // a two-stroke gets louder faster as it revs
      pulseLoudnessCap: 2,
      recRevGain: 1,
      recIdleSource: 'quad',
      recBlendLo: 2600,
      recBlendHi: 3600,
      recToneClosed: 9000,
      recVolume: 0.55,
      pipeLength: 0.85,
      mufflerFreqA: 230,
      densityRefRpm: 2400,
    },
    smoke: {
      warmDensity: 0.32,
      coldDensity: 0.8,
      warmGray: 0.82,
      coldGray: 0.9,
      tint: '#dde6ff',
    },
  },
  {
    // Ridgeback-style farm workhorse: older, heavier and slower, with a big lazy
    // four-stroke that idles low and lumpy, revs slowly, pulls hard low down,
    // takes an age to warm up and wants plenty of choke. Rougher than the others,
    // and strong engine braking. It idles on a different recorded machine.
    id: 'rb300',
    stockBhp: 21, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    strength: 'mud', // its hidden strength (strength.js): the girls work it out over games
    tyreSize: 'quad', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.6, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    label: sayName('rb300'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('rb300'),
    bodyColor: 0x28501f, // the dark green of the photos, towards olive (#2333)
    style: 'rb300',
    winch: true, // its front winch works (src/items/winch.ts)
    dashStyle: 'rb300',
    reverseStyle: 'knee', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'slide', // a slider on the left switch housing, as on the real one and the red
    barLights: true, // a lights rocker on the housing (P cycles off, dipped, main beam; lightSwitch.js), starting dipped
    tapStyle: 'rearLeft', // where the fuel tap sits
    hoursRange: [1800, 3500], // engine hours showing when the game starts
    odoRange: [4500, 8750], // odometer miles showing when the game starts
    wearRange: [0.08, 0.15], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    // Slow and lumpy; a big slow heave, like a tractor.
    safeIdle: 800,
    idleRange: [800, 900],
    roughnessRange: [0.55, 0.7],
    fuelRange: [3, 13], // 14 litre tank, 2.5 litre reserve
    topRpmRange: [5400, 5800], // full-throttle revs this game, about 4% either side of the engine's own
    manual: true, // a clutch (Shift) and a four-speed gearbox in place of the CVT (src/vehicle/manualDrivetrain.ts)
    gearbox: { gears: 4, topSpeed1: 4, topSpeed2: 7.5, topSpeed3: 11, topSpeed4: 15, topSpeedReverse: 3, torque1: 1, torque2: 0.9, torque3: 0.75, torque4: 0.65, torqueReverse: 1, launchLoad1: 0.1, launchLoad2: 0.6, launchLoad3: 0.85, launchLoad4: 1, lugSpeed: 0.6 },
    fuel: { tankCapacity: 14, reserveLitres: 2.5, burnPerRev: 0.000085 },
    engine: {
      // How it heats (#861): a farm four-stroke with big fins: about four minutes
      finRevCooling: 0.55, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 1.2, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.6, // how prone it is to pinking, from its compression
      idleRpmWarm: 1050,
      chokeEnrichment: 1.25, // full choke must cover its cold need (1.15), or it dies on the choke before it has warmed a little
      maxRpm: 5600,
      redlineRpm: 5200,
      rpmRiseRate: 5.5,
      rpmFallRate: 4.5,
      loadDragRpm: 7500, // a heavy flywheel, but a manual: slowing in a high gear still drags it down and stalls it (manualDrivetrain.js)
      warmUpSeconds: 190,
      coldEnrichmentNeed: 1.15,
      chokeIdleRpm: 1100,
      catchChance: 0.45,
      knackBlips: 0, // it used to only fire cold after the throttle had been blipped twice (set to 2 to bring that back); the girls couldn't start it
      coldRoughness: 0.7,
      coldPowerLoss: 0.85,
      roughRevFade: 0.8, // lumpy at tickover, but its firings even out as it pulls (it stuttered flat out)
      roughRevSmoothRpm: 3200,
    },
    vehicle: {
      mass: 340,
      maxDriveForce: 2350,
      maxSpeed: 15,
      maxSteerDeg: 30,
      engineBrakeForce: 480,
    },
    vibration: {
      pulseGain: 1.25,
      heaveFreq: 5.5,
      pitchFreq: 4.8,
      rollFreq: 5.5,
      heaveGain: 0.2,
      pitchGain: 0.36,
      heaveDamping: 0.2,
      barsFreq: 12,
    },
    audio: {
      pulseSteady: 0.2, // a four-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-green', // a 250cc trail bike idling (and a farm ATV's revs, unused while it builds its revs from idle)
      recIdleSource: 'quad',
      pulseStretch: 0.5, // its idle firings are twice as quick as its tickover: stretch them half way and leave a gap, a big lazy single
      pulseRevLo: 0, // its revs built from its own idle alone, steady (#854), as Jamie chose over blending into the farm ATV's firings
      pulseRevHi: 0,
      pulseRevGain: 1.45, // with a blend set again: revs as loud as its old sound's, which was fitted to real engines
      pulseRevFollow: 0.08, // and reads on through the farm ATV's pull-away, not a firing from anywhere each time
      pulseRefRpm: 1050,
      pulseRevLoudness: 0.05, // its recorded pulses are already punchy when cut short; it hardly needs to get louder
      recVolume: 0.58, // idles as loud as it did on the CRF250
      recToneClosed: 5200,
      pipeLength: 1.3,
    },
    smoke: {
      coldDensity: 0.62,
      warmDensity: 0.2,
    },
  },
  {
    // Viper-style two-stroke race quad: lighter and lower than the
    // yellow, revs higher and comes on harder still, single seat (no room for
    // her), barely any engine braking, and smokes like a chimney. Its idle is a
    // different two-stroke from the yellow's.
    id: 'adder',
    radiatorAt: { x: 0, y: 0.815, z: 0.53 }, // where its steam leaves, in the model's own space: out of the top opening in the nose, over the radiator's cap (#916, adderChassis.ts `ADDER_RADIATOR`)
    stockBhp: 38, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    strength: 'tarmac', // its hidden strength (strength.js): the girls work it out over games
    tyreSize: 'sport', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.35, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    label: sayName('adder'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('adder'),
    bodyColor: 0xe86a12,
    style: 'racer',
    solo: true, // a single race seat: no room for anyone on the back (#2367)
    wheels: RACER_WHEELS, // its real one's track and small 20-inch tyres, not the shared layout (#235)
    dashStyle: 'adder',
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    barLights: 'switch', // a plain on / off rocker on the left pod (P: off, dipped; lightSwitch.js), starting on
    chokeStyle: 'thumb', // a lever on the left pod, in reach on the move
    tapStyle: 'lowRight', // where the fuel tap sits
    hoursRange: [100, 400], // engine hours showing when the game starts
    odoRange: [400, 1600], // odometer miles showing when the game starts
    wearRange: [0.02, 0.04], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    // A nervous, hunting idle; harsh and hard.
    safeIdle: 1600,
    idleRange: [2000, 2300],
    roughnessRange: [0.75, 0.9],
    fuelRange: [1.5, 7.5], // 8 litre tank, 1.2 litre reserve
    topRpmRange: [11050, 11950], // full-throttle revs this game, about 4% either side of the engine's own
    fuel: { tankCapacity: 8, startOil: 0.02, reserveLitres: 1.2, burnPerRev: 0.000036, idleBurnFraction: 0.45 },
    engine: {
      strokes: 2,
      popProne: 0.7, // two-strokes crackle and bang on the overrun
      waterCooled: true, // a radiator with a fan that cuts in: it copes idling and riding along, but revved hard standing still it gets hot
      radiatorFan: 1.6, // the smallest radiator of all: held near the top standing still on a mild day it gets hot in about two minutes
      pullStart: true, // a kick as well as the starter
      kickStart: true, // the pull is the kickstart pedal on the right (#2367)
      idleRpmWarm: 1950,
      maxRpm: 11500,
      redlineRpm: 10800,
      rpmRiseRate: 13,
      rpmFallRate: 10,
      warmUpSeconds: 90,
      coldEnrichmentNeed: 1.05,
      chokeIdleRpm: 1300,
      catchChance: 0.45,
      coldRoughness: 0.6,
      coldPowerLoss: 0.85,
      skipChance: 0.4,
      skipThrottle: 0.15,
      skipRpm: 4200,
      idleFoulRate: 0.0025,
      misfireRpmDrop: 170,
    },
    vehicle: {
      mass: 240,
      maxDriveForce: 2650,
      maxSpeed: 21.5,
      maxSteerDeg: 33,
      clutchEngageRpm: 2900,
      clutchFullRpm: 4800,
      couplingRpm: 3700,
      engineBrakeForce: 45,
      powerbandRpm: 7200,
      torqueBelowBand: 0.38,
      fourWheelDrive: 0,
    },
    vibration: {
      pulseGain: 0.95,
      idleRpm: 2400,
      smoothRpmRange: 2400,
      barsHighRpmFloor: 0.6,
      barsFreq: 24,
      barsGain: 0.24,
      heaveFreq: 11,
      pitchFreq: 9,
      heaveDamping: 0.14,
      directionJitter: 0.9,
    },
    audio: {
      pulseSteady: 0.4, // a two-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-2t',
      recIdleSource: 'rev',
      pulseRefRpm: 1950,
      pulseRevLoudness: 1.1,
      pulseLoudnessCap: 2,
      recRevGain: 1,
      recBlendLo: 2800,
      recBlendHi: 3800,
      recToneClosed: 9500,
      recVolume: 0.55,
      pipeLength: 0.8,
      mufflerFreqA: 240,
      densityRefRpm: 2500,
    },
    smoke: {
      warmDensity: 0.38,
      coldDensity: 0.85,
      warmGray: 0.85,
      coldGray: 0.9,
      tint: '#d8e2ff',
    },
  },
];

// Vehicles that turn up only some games (src/vehicle/fleet.ts picks which). They follow the same rules as the five above.
export const EXTRA_SPECS = [
  {
    // A kids' 50cc two-stroke that Jess insists on riding. Two thirds the size of the others (scale shrinks the model and the
    // physics together), light and slow, one seat, and it revs very high and sounds like an angry wasp. Pull-start as well as the
    // starter; it runs on the same pre-mix as the yellow.
    id: 'asp',
    stockBhp: 4, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    tyreSize: 'kid', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.65, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    label: sayName('asp'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('asp'),
    bodyColor: 0xd596ad, // a faded pink, paler than it was
    style: 'junior', // the Viper Asp 50, measured off photos (juniorBody.ts)
    noHeadlight: true, // no lamps at all
    dashStyle: 'asp', // the key, between the posts of the bars' clamp (juniorKey.ts)
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'plunger', // a knob on the side of the carb (the yellow's), which wants it all but stopped to reach
    tapStyle: 'carbLeft', // where the fuel tap sits: under the tank's left edge, over the barrel
    hoursRange: [30, 200], // engine hours showing when the game starts
    odoRange: [100, 800], // odometer miles showing when the game starts
    wearRange: [0.02, 0.12], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    tinkers: false, // nobody leaves the throttle stop out on a child's quad
    scale: 0.65,
    solo: true, // no room for anyone on the back
    owner: 'jess', // Amy won't ride it, and Jess goes for it first
    // A thin, fast buzz, but a lazier tickover than the yellow's or the orange's.
    safeIdle: 800,
    idleRange: [1100, 1300],
    roughnessRange: [0.3, 0.5],
    fuelRange: [0.4, 2.2], // 2.5 litre tank, 0.4 litre reserve
    topRpmRange: [9400, 10200], // full-throttle revs this game, about 4% either side of the engine's own
    fuel: { tankCapacity: 2.5, startOil: 0.02, reserveLitres: 0.4, burnPerRev: 0.000032, idleBurnFraction: 0.45 },
    engine: {
      // How it heats (#861): a little two-stroke with small fins: hot in about two minutes
      finRevCooling: 0.4, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 0.85, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.8, // how prone it is to pinking, from its compression
      strokes: 2,
      popProne: 0.7, // two-strokes crackle and bang on the overrun
      pullStart: true,
      idleRpmWarm: 1200,
      maxRpm: 9800,
      redlineRpm: 9200,
      rpmRiseRate: 14,
      rpmFallRate: 11,
      warmUpSeconds: 60,
      coldEnrichmentNeed: 1.0,
      chokeIdleRpm: 1300,
      catchChance: 0.5,
      coldRoughness: 0.6,
      coldPowerLoss: 0.85,
      skipChance: 0.35,
      skipThrottle: 0.15,
      skipRpm: 4600,
      idleFoulRate: 0.0025,
      misfireRpmDrop: 150,
    },
    vehicle: {
      mass: 110,
      centreOfMassY: -0.06,
      riderTopple: 40, // a grown-up on a kids' quad is top-heavy, but the full weight would tip it at 17 degrees
      rollInertia: 20,
      pitchInertia: 35,
      yawInertia: 42,
      wheelRadius: 0.195, // 0.3 m scaled by 0.65
      suspensionRestLength: 0.156,
      maxSuspensionTravel: 0.13,
      maxSuspensionForce: 12000,
      maxDriveForce: 700,
      maxSpeed: 9.5,
      maxSteerDeg: 36,
      clutchEngageRpm: 2200,
      clutchFullRpm: 4000,
      couplingRpm: 3000,
      engineBrakeForce: 40,
      powerbandRpm: 6000,
      torqueBelowBand: 0.5,
      fourWheelDrive: 0,
    },
    vibration: {
      pulseGain: 0.8,
      idleRpm: 1300,
      barsFreq: 28,
      barsGain: 0.2,
      heaveFreq: 12,
      pitchFreq: 10,
      heaveDamping: 0.16,
    },
    audio: {
      pulseSteady: 0.4, // a two-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-50', // a Gilera Runner SP50 recorded close to its exhaust
      engineSound: 'pulse', // its revs from the Gilera's own rev recordings: its idle beats (it fires every other turn) are too long to build revs from
      recIdleSource: 'quad',
      pulseRefRpm: 1200,
      recBlendLo: 3200,
      recBlendHi: 4200,
      recToneClosed: 9500,
      recVolume: 0.5,
      pipeLength: 0.55, // a short pipe: thin and high
      mufflerFreqA: 300,
      densityRefRpm: 2600,
    },
    smoke: {
      warmDensity: 0.3,
      coldDensity: 0.75,
      warmGray: 0.85,
      coldGray: 0.9,
      tint: '#dde6ff',
    },
  },
  {
    // A 50cc two-stroke pit bike (the "mini moto", the Tamura TZ 65): two wheels, one seat, a kickstart and no starter motor, and the kids' quad's
    // sound for now. Built by miniMotoModel.js: it rides on the quad physics with two wheels and the lean model (bikeLean.js) holding it up, and
    // leaning into corners. Anyone can ride it (it's nobody's), but there's no room on the back.
    id: 'tz65',
    stockBhp: 6, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    tyreSize: 'kid', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    tyrePsi: TYRE_PSI.bike, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
    bodyWear: 0.35, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    chainDrive: true, // a drive chain that stretches, wants oil and can jump the sprocket (faults.js)
    miniMoto: true,
    label: sayName('tz65'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('tz65'),
    bodyColor: 0x3f6fa8, // a sun-faded blue (the YZ65's own is brighter; this is as it was)
    style: 'sport', // the quad body styles are unused (the model is its own), but the spec must name one that exists
    dashStyle: 'kidsKey',
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'plunger', // on the carb, as the yellow's and the kids' (it has no thumb lever any more)
    tapStyle: 'carbLeft', // by the carb (the model places it itself)
    hoursRange: [20, 150], // engine hours showing when the game starts
    odoRange: [60, 500], // odometer miles showing when the game starts
    wearRange: [0.05, 0.2], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    tinkers: false, // nobody leaves the throttle stop out on a bike this size
    solo: true, // no room for anyone on the back
    safeIdle: 1400, // a pit bike tickovers fast; it's the idle range's floor, so lower both to settle it down
    idleRange: [1800, 2200],
    roughnessRange: [0.3, 0.55],
    fuelRange: [0.4, 1.6], // 1.8 litre tank, 0.3 litre reserve
    topRpmRange: [9400, 10200], // full-throttle revs this game, about 4% either side of the engine's own
    fuel: { tankCapacity: 1.8, startOil: 0.02, reserveLitres: 0.3, burnPerRev: 0.000032, idleBurnFraction: 0.45 },
    engine: {
      // How it heats (#861): a little two-stroke with small fins: hot in about two minutes
      finRevCooling: 0.4, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 0.85, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.85, // how prone it is to pinking, from its compression
      strokes: 2,
      popProne: 0.7, // two-strokes crackle and bang on the overrun
      pullStart: true,
      kickStart: true, // the pull is the kickstart pedal on the right, and all there is: the real one has no starter motor either (#2338)
      noStarter: true,
      idleRpmWarm: 2000,
      maxRpm: 9800,
      redlineRpm: 9200,
      rpmRiseRate: 14,
      rpmFallRate: 11,
      warmUpSeconds: 60,
      coldEnrichmentNeed: 1.0,
      chokeIdleRpm: 2300,
      catchChance: 0.5,
      coldRoughness: 0.6,
      coldPowerLoss: 0.85,
      skipChance: 0.35,
      skipThrottle: 0.15,
      skipRpm: 4600,
      idleFoulRate: 0.0025,
      misfireRpmDrop: 150,
    },
    vehicle: {
      mass: 105, // bike plus rider
      centreOfMassY: -0.22, // low, so the lean balance (bikeLean.js) has little to hold up
      riderTopple: 0, // the rider is in the mass; its tipping is the lean model's (bikeLean.js)
      suspensionStiffness: 60,
      rollInertia: 12,
      pitchInertia: 28,
      yawInertia: 30,
      wheelRadius: 0.22,
      suspensionRestLength: 0.12,
      maxSuspensionTravel: 0.1,
      maxSuspensionForce: 12000,
      maxDriveForce: 650,
      maxSpeed: 12,
      maxSteerDeg: 38,
      steerSpeedReduction: 0.02, // a bike keeps its steering at speed
      spinSideLoss: 0.5, // and the driven rear steps out when you pour the power on mid-corner
      clutchEngageRpm: 3200, // a centrifugal clutch well above the idle
      clutchFullRpm: 5000,
      couplingRpm: 3800,
      engineBrakeForce: 40,
      powerbandRpm: 6000,
      torqueBelowBand: 0.5,
      fourWheelDrive: 0,
    },
    vibration: {
      pulseGain: 0.8,
      idleRpm: 2000,
      barsFreq: 28,
      barsGain: 0.25,
      heaveFreq: 12,
      pitchFreq: 10,
      heaveDamping: 0.16,
    },
    audio: {
      pulseSteady: 0.4, // a two-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-moto', // a Derbi GPR 50 two-stroke, banging every other turn at idle
      engineSound: 'pulse',
      recIdleSource: 'quad',
      pulseRefRpm: 1800,
      pulseRevLoudness: 0.2, // its revs are all bangs (pulseCleanUp), loud already: grow less than the default with revs
      recBlendLo: 3200,
      recBlendHi: 4200,
      recToneClosed: 9500,
      recVolume: 0.3, // the Derbi is a close, loud recording: this idles it as loud as the kids' quad's bank did
      pipeLength: 0.55,
      mufflerFreqA: 300,
      densityRefRpm: 2600,
    },
    smoke: {
      warmDensity: 0.3,
      coldDensity: 0.75,
      warmGray: 0.85,
      coldGray: 0.9,
      tint: '#dde6ff',
    },
  },
  {
    // The neighbour's beaten-up three-wheeler, an old T185: a 200cc two-stroke with one front wheel and two fat tyres at the back, a
    // pull-start only (no starter motor), a clutch (Shift) and a four-speed box, and a tall, narrow stance that tips if you throw it round
    // a corner. Worn out, hard to start and rough. Built by t185Model.ts, with the yellow's sound until it gets its own. Solo.
    id: 't185',
    stockBhp: 17, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    tyreSize: 'trike', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0.8, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    chainDrive: true, // a drive chain that stretches, wants oil and can jump the sprocket (faults.js)
    threeWheeler: true,
    barLights: 'switch', // a plain on / off rocker on the left bar (P: off, dipped; lightSwitch.js), starting on
    label: sayName('t185'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('t185'),
    bodyColor: 0xb4553f, // a chalky, sun-bleached Kestrel red
    style: 'sport', // the quad body styles are unused (the model is its own), but the spec must name one that exists
    dashStyle: 't185',
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'plunger', // on the carb, pulled out sideways (the model places it itself)
    tapStyle: 'carbLeft', // by the carb (the model places it itself)
    hoursRange: [800, 2400], // engine hours showing when the game starts
    odoRange: [3000, 9000], // odometer miles showing when the game starts
    wearRange: [0.12, 0.2], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    tinkers: false, // nobody leaves a throttle stop out on this
    solo: true, // no room for anyone on the back
    wheelShake: 0.9, // old and loose, so its wheels shake a bit more than the quads'
    looseShake: 0.3, // how much of that is looseness over the quads' 0.6, which a brand-new one has only a fraction of (vehicle/pristine.ts, #2124)
    // A lumpy two-stroke idle, between the yellow's and the kids' quad's.
    safeIdle: 900,
    idleRange: [1300, 1800],
    roughnessRange: [0.45, 0.7],
    fuelRange: [1, 5], // 6 litre tank, 1 litre reserve
    topRpmRange: [8900, 9700], // full-throttle revs this game, about 4% either side of the engine's own
    manual: true, // a clutch (Shift) and a four-speed gearbox in place of the CVT (src/vehicle/manualDrivetrain.ts)
    gearbox: { gears: 4, topSpeed1: 4, topSpeed2: 8, topSpeed3: 12, topSpeed4: 16, topSpeedReverse: 3, torque1: 1, torque2: 0.85, torque3: 0.7, torque4: 0.6, torqueReverse: 0.9, launchLoad1: 0.15, launchLoad2: 0.7, launchLoad3: 0.9, launchLoad4: 1, lugSpeed: 0.6 },
    fuel: { tankCapacity: 6, startOil: 0.02, reserveLitres: 1, burnPerRev: 0.000032, idleBurnFraction: 0.45 },
    engine: {
      // How it heats (#861): a two-stroke with small fins: hot in about two minutes
      finRevCooling: 0.45, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 1.13, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.75, // how prone it is to pinking, from its compression
      loadDragRpm: 28000, // a manual: slowing in a high gear drags it down and stalls it (manualDrivetrain.js)
      strokes: 2,
      popProne: 0.7, // two-strokes crackle and bang on the overrun
      pullStart: true,
      noStarter: true, // no key start, only the cord
      idleRpmWarm: 1550,
      maxRpm: 9300,
      redlineRpm: 8600,
      rpmRiseRate: 10,
      rpmFallRate: 8,
      warmUpSeconds: 110,
      coldEnrichmentNeed: 1.1,
      chokeIdleRpm: 1100,
      catchChance: 0.45,
      coldRoughness: 0.65,
      coldPowerLoss: 0.8,
      skipChance: 0.4,
      skipThrottle: 0.15,
      skipRpm: 3800,
      idleFoulRate: 0.0025,
      misfireRpmDrop: 170,
    },
    vehicle: {
      mass: 215, // bike plus rider
      centreOfMassY: -0.06, // well above the quads' -0.08, with the rider up on top: that, and one front wheel, is what tips it unless the rider leans in (riderLean.js)
      riderTopple: 0, // its tipping is tuned with the rider in the centre of mass already
      steerSpeedReduction: 0.12, // less lock at speed, or it trips itself on a single front wheel
      rollInertia: 60, // up from 38 when the track narrowed to the real 0.78 m (the same tipping thresholds, tests/riderLeanSim.test.js)
      pitchInertia: 70,
      yawInertia: 80,
      wheelRadius: 0.3,
      suspensionRestLength: 0.2,
      maxSuspensionTravel: 0.15,
      maxDriveForce: 1800,
      maxSpeed: 16,
      maxSteerDeg: 34,
      clutchEngageRpm: 2500,
      clutchFullRpm: 4200,
      couplingRpm: 3300,
      engineBrakeForce: 60,
      powerbandRpm: 5500,
      torqueBelowBand: 0.5,
      fourWheelDrive: 0, // the two rear wheels on a solid axle
    },
    vibration: {
      pulseGain: 1.1,
      idleRpm: 1550,
      barsFreq: 20,
      barsGain: 0.3,
      heaveGain: 0.16,
      pitchGain: 0.3,
    },
    audio: {
      pulseSteady: 0.4, // a two-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-atc', // a Piaggio Ape's slow lumpy tickover, with old two-stroke revs
      pulseRefRpm: 1500,
      pulseRevLoudness: 1.1, // a two-stroke gets louder faster as it revs
      pulseLoudnessCap: 2,
      recRevGain: 1,
      recIdleSource: 'quad',
      recBlendLo: 2600,
      recBlendHi: 3600,
      recToneClosed: 8000,
      recVolume: 0.42, // idles as loud as it did on the yellow's bank
      pipeLength: 0.95,
      mufflerFreqA: 210,
      densityRefRpm: 2400,
    },
    smoke: {
      warmDensity: 0.45,
      coldDensity: 0.85,
      warmGray: 0.8,
      coldGray: 0.9,
      tint: '#dde6ff',
    },
  },
  {
    // A smart new quad on loan for the day: the blue quad's body in neutral silver, fuel injected so it hardly wants any choke, starts on
    // the button, idles smooth and quiet and has almost no wear. Full tank, and a bit more power than the old farm quads.
    id: 'ursa',
    stockBhp: 29, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    tyreSize: 'quad', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
    bodyWear: 0, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    steadyLights: true, // a battery runs its headlight, so it doesn't follow the revs like the old quads' (headlight.js)
    label: sayName('ursa'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('ursa'),
    bodyColor: 0xaeb4ba, // a neutral silver
    style: 'ursa', // the Ursa 450's body (ursaBody.js): the blue's machinery with its own flares, lamps, bumper, wheels and muffler
    dashStyle: 'ursa',
    reverseStyle: 'button', // where the reverse is and what it takes to use it (controls.js)
    barLights: true, // a lights rocker on the bars' pod (P cycles off, dipped, main beam; lightSwitch.js), starting dipped
    chokeStyle: 'none', // fuel injected: no choke at all (controls.js)
    tapStyle: 'none', // fuel injected: no fuel tap, the fuel always flows
    hoursRange: [2, 25], // engine hours showing when the game starts
    odoRange: [5, 60], // odometer miles showing when the game starts
    wearRange: [0, 0.04], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    // Smooth and refined; a small, quick buzz.
    safeIdle: 700,
    idleRange: [1100, 1200],
    roughnessRange: [0, 0.015],
    fuelRange: [9, 11], // 12 litre tank, brought full
    topRpmRange: [6900, 7100], // full-throttle revs this game, about 4% either side of the engine's own
    fuel: { tankCapacity: 12, reserveLitres: 1.8, noTap: true, startTap: 'on', burnPerRev: 0.000075 },
    engine: {
      // How it heats (#861): a big four-stroke: about four minutes, and its high compression makes it keen to pink
      finRevCooling: 0.5, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 0.95, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.9, // how prone it is to pinking, from its compression
      idleRpmWarm: 1150,
      maxRpm: 7000,
      redlineRpm: 6600,
      rpmRiseRate: 9,
      rpmFallRate: 7.5,
      warmUpSeconds: 70,
      injected: true, // fuel injection meters a cold start itself: no choke, no carb to flood or boil (engineParams.js)
      coldIdleRpm: 350, // and holds a cold engine's idle up, letting it down as it warms
      catchChance: 0.9,
      coldRoughness: 0.2,
      coldPowerLoss: 0.95,
      wearPerMinute: 0.00009, // new: a fifteenth of the usual wear, it takes hours of thrashing to rough it up
    },
    vehicle: {
      mass: 295,
      maxDriveForce: 2500,
      maxSpeed: 19.5,
      lowRatio: 0.55, // the shift lever's L, as the Bruin's: about 24 mph flat out (G, stopped with the brake held)
      maxSteerDeg: 35,
    },
    vibration: {
      pulseGain: 0.8,
      heaveDamping: 0.34,
      pitchDamping: 0.3,
      barsGain: 0.08,
    },
    audio: {
      pulseSteady: 0.2, // a four-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recIdleSource: 'quad',
      recVolume: 0.45,
      pipeLength: 1.4,
      recToneClosed: 4200,
    },
    smoke: {
      warmDensity: 0.1,
      coldDensity: 0.35,
      tint: '#e8eef5',
    },
  },
  {
    // The farm bike (#75): the Ridgeback Shepherd 200, a shepherd's trail bike. A 200 cc air-cooled four-stroke single with a clutch (Shift)
    // and a four-speed box, a button start and a kickstart, and a long dual seat with a rack front and back: the first two-wheeler with room for a girl on
    // the back. Built by shepherdModel.js, on the quad physics with two wheels and the lean model (bikeLean.js) holding it up. Anyone can ride it.
    id: 'shepherd',
    stockBhp: 13, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    tyreSize: 'kid', // which tyres the barn stocks for it (tyres.js TYRE_SIZES): the nearest it has; a 21 inch tyre of its own is a later idea
    tyrePsi: TYRE_PSI.bike, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
    bodyWear: 0.45, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    chainDrive: true, // a drive chain that stretches, wants oil and can jump the sprocket (faults.js)
    farmBike: true,
    label: sayName('shepherd'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('shepherd'),
    bodyColor: 0x1d4fa3, // a faded blue
    style: 'sport', // the quad body styles are unused (the model is its own), but the spec must name one that exists
    dashStyle: 'trail',
    barLights: 'switch', // a plain on / off rocker on the left bar (P: off, on; lightSwitch.js), starting on
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'plunger', // a plunger on the carb, pulled out sideways (the model places it itself)
    tapStyle: 'carbLeft', // the tap is under the tank (the model places it itself)
    hoursRange: [700, 2400], // engine hours showing when the game starts
    odoRange: [4000, 18000], // odometer miles showing when the game starts
    wearRange: [0.15, 0.4], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    tinkers: false, // nobody leaves the throttle stop out on a bike this size
    wheelShake: 0.8,
    // A busy little single's tickover, quicker and thinner than the quads'.
    safeIdle: 1100,
    idleRange: [1450, 1700],
    roughnessRange: [0.12, 0.25],
    fuelRange: [1.2, 8], // 9 litre tank, 1.5 litre reserve
    topRpmRange: [7500, 8100], // full-throttle revs this game, about 4% either side of the engine's own
    manual: true, // a clutch (Shift) and a four-speed box in place of the CVT (src/vehicle/manualDrivetrain.ts)
    gearbox: { gears: 4, topSpeed1: 4, topSpeed2: 8, topSpeed3: 12.5, topSpeed4: 17, topSpeedReverse: 2, torque1: 1, torque2: 0.85, torque3: 0.7, torque4: 0.6, launchLoad1: 0.15, launchLoad2: 0.7, launchLoad3: 0.9, launchLoad4: 1, lugSpeed: 0.6 },
    fuel: { tankCapacity: 9, reserveLitres: 1.5 },
    engine: {
      // How it heats (#861): a farm four-stroke: about four minutes
      finRevCooling: 0.5, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 0.97, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      pinkProne: 0.7, // how prone it is to pinking, from its compression
      loadDragRpm: 12000, // a manual: slowing in a high gear drags it down and stalls it (manualDrivetrain.js)
      pullStart: true,
      kickStart: true, // the pull is a kickstart pedal as well as the button
      idleRpmWarm: 1550,
      maxRpm: 8000,
      redlineRpm: 7400,
      rpmRiseRate: 10,
      rpmFallRate: 8,
      warmUpSeconds: 100,
      coldEnrichmentNeed: 1.0,
      chokeIdleRpm: 1850,
      catchChance: 0.55,
      coldRoughness: 0.5,
      coldPowerLoss: 0.85,
    },
    vehicle: {
      mass: 200, // bike plus rider
      centreOfMassY: -0.12, // low-ish, so the lean balance (bikeLean.js) has little to hold up
      riderTopple: 0, // the rider is in the mass; its tipping is the lean model's (bikeLean.js)
      suspensionStiffness: 62,
      rollInertia: 28,
      pitchInertia: 58,
      yawInertia: 62,
      wheelRadius: 0.335,
      suspensionRestLength: 0.12,
      maxSuspensionTravel: 0.12,
      maxSuspensionForce: 14000,
      maxDriveForce: 900,
      maxSpeed: 17,
      maxSteerDeg: 36,
      steerSpeedReduction: 0.02, // a bike keeps its steering at speed
      spinSideLoss: 0.5, // and the driven rear steps out when you pour the power on mid-corner
      clutchEngageRpm: 2400,
      clutchFullRpm: 3800,
      couplingRpm: 3100,
      engineBrakeForce: 55,
      fourWheelDrive: 0,
    },
    vibration: {
      pulseGain: 1.0,
      idleRpm: 1550,
      barsFreq: 24,
      barsGain: 0.22,
      heaveFreq: 10,
      pitchFreq: 8,
      heaveDamping: 0.2,
    },
    audio: {
      pulseSteady: 0.2, // a four-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recIdleSource: 'rev', // the blue's machine's idle, not the red's: a different single
      pulseRefRpm: 1550,
      recBlendLo: 3000,
      recBlendHi: 4200,
      recToneClosed: 8200, // thinner and brighter than a quad's
      recVolume: 0.45,
      pipeLength: 0.8, // a short upswept can
      mufflerFreqA: 230,
      densityRefRpm: 2000,
    },
    smoke: {
      warmDensity: 0.15,
      coldDensity: 0.55,
      tint: '#e8eef5',
    },
  },
  {
    // The ride-on mower (#76): the Ridgeback Clipper 12, an old British garden tractor with a 12 hp single under the bonnet. Slow and simple: a key
    // start with a pull cord for when the battery is flat, a choke, an automatic drive, and a blade you engage with a lever (T; mowing.js).
    // Built by mowerModel.js on the quad physics with small front wheels and big rear ones. One seat. Anyone can drive it; the girls don't yet.
    id: 'clipper',
    stockBhp: 8, // what a sound stock one makes on the rolling road (farm/rollingRoad.ts), at about three quarters of its full revs
    tyreSize: 'kid', // which tyres the barn stocks for it (tyres.js TYRE_SIZES): the nearest it has
    tyrePsi: TYRE_PSI.mower, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
    bodyWear: 0.55, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
    mower: true,
    barLights: 'switch', // a plain on / off rocker (P: off, on; lightSwitch.js), starting off
    label: sayName('clipper'), // what the girls and the toasts call it (vehicle/names.ts)
    name: fullName('clipper'),
    bodyColor: 0x2f5f35, // a faded British racing green
    style: 'utility', // the quad body styles are unused (the model is its own), but the spec must name one that exists
    dashStyle: 'mower',
    reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
    chokeStyle: 'plunger', // a slide on the back of the dash (the model places it itself)
    tapStyle: 'carbLeft', // the tap is under the back of the bonnet (the model places it itself)
    hoursRange: [60, 900], // engine hours showing when the game starts
    odoRange: [40, 600], // odometer miles showing when the game starts
    wearRange: [0.1, 0.35], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
    tinkers: false, // nobody leaves a throttle stop out on a mower
    solo: true, // one seat
    wheelShake: 0.9,
    // A slow, steady garden-engine tickover, and a top end that never gets far.
    safeIdle: 1000,
    idleRange: [1250, 1450],
    roughnessRange: [0.18, 0.35],
    fuelRange: [1.5, 4.5], // 5 litre tank, 1 litre reserve
    topRpmRange: [3500, 3800], // full-throttle revs this game, about 4% either side of the engine's own
    fuel: { tankCapacity: 5, reserveLitres: 1 },
    engine: {
      // How it heats (#861): a garden engine cooled by its own flywheel fan inside a shroud, so the wind does little: it only gets that hot in full sun, and never pinks
      finRevCooling: 1.2, // its fins and the flywheel's draught at full revs
      fuelRevBoost: 1.7, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
      windCooling: 0.6, // the shroud keeps the wind off the fins
      fuelLoadBoost: 0, // its flywheel fan is sized to cut grass all afternoon at full governed revs, so working against the blade or a slope adds no heat of its own (#1400)
      pinkProne: 0, // how prone it is to pinking, from its compression
      pullStart: true, // a cord, as well as the key
      idleRpmWarm: 1350,
      maxRpm: 3650,
      redlineRpm: 3300,
      rpmRiseRate: 6,
      rpmFallRate: 5,
      warmUpSeconds: 90,
      coldEnrichmentNeed: 1.0,
      chokeIdleRpm: 1700,
      catchChance: 0.6,
      coldRoughness: 0.45,
      coldPowerLoss: 0.85,
    },
    vehicle: {
      mass: 260, // mower plus rider
      centreOfMassY: -0.08,
      riderTopple: 20,
      suspensionStiffness: 40,
      rollInertia: 40,
      pitchInertia: 80,
      yawInertia: 90,
      wheelRadius: 0.24,
      suspensionRestLength: 0.1,
      maxSuspensionTravel: 0.06,
      maxSuspensionForce: 9000,
      maxDriveForce: 650,
      maxSpeed: 3.4, // about 7.5 mph flat out with the blade off
      maxSteerDeg: 42,
      steerSpeedReduction: 0.05,
      clutchEngageRpm: 1500,
      clutchFullRpm: 2300,
      couplingRpm: 1900,
      engineBrakeForce: 70,
      powerbandRpm: 2800,
      torqueBelowBand: 0.7,
      fourWheelDrive: 0, // the rears push
    },
    vibration: {
      pulseGain: 0.9,
      idleRpm: 1350,
      barsFreq: 16,
      barsGain: 0.18,
      heaveFreq: 9,
      pitchFreq: 7,
      heaveDamping: 0.2,
    },
    audio: {
      pulseSteady: 0.2, // a four-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
      recBank: 'engine-bank-clipper', // its own: a short dry putt from a small tin silencer, made from the Farm 300's recording (#2304)
      pulseRefRpm: 1350,
      recBlendLo: 1800,
      recBlendHi: 2900,
      recToneClosed: 6000,
      recVolume: 0.575, // as loud at idle as it was on the farm quads' bank
      pipeLength: 0.6,
      mufflerFreqA: 200,
      densityRefRpm: 1600,
    },
    smoke: {
      warmDensity: 0.12,
      coldDensity: 0.5,
      tint: '#e8eef5',
    },
  },
];

// The tractor: always on the farm (it isn't part of the fleet, src/vehicle/fleet.ts). An old diesel in the yard: heavy, slow and strong,
// with a clutch and a three-speed gearbox, glow plugs for a cold start, a hand throttle and a stop knob. Built as a QuadUnit like the rest, with its own body, wheels and drivetrain
// (QuadUnit reads `hartley`). Runs on red diesel, so it doesn't mind it. Its sound is kyles's old tractor recordings.
export const HARTLEY_SPEC = {
  id: 'hartley',
  tyreSize: 'tractor', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.tractor, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.6, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
  radiatorAt: { x: 0, y: 1.0, z: 1.37 }, // where its steam leaves, in the model's own space: just behind the grille, under the nose's top (#916)
  steadyLights: true, // a battery runs its lights
  barLights: 'switch', // a plain on / off switch low on the panel's right (P: off, on; lightSwitch.js), starting on
  label: sayName('hartley'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('hartley'),
  tractor: true,
  gearbox: { lowRatio: 0.33 }, // a range lever beside the gear lever: low takes each of the three gears to about a third (G, stopped with the clutch down)
  wheelShake: 1.3, // its wheels shake with the body (a multiple of the body's own heave, pitch and roll)
  bodyColor: 0xa82a20, // a faded red bonnet
  dashStyle: 'tractor',
  hoursRange: [3500, 7500], // engine hours showing when the game starts
  odoRange: [5000, 15000], // odometer miles it has done, kept in the background (its dash has no odometer, a pod could show it); follows the hours
  handStartRange: [0.05, 0.45], // where the hand throttle is left when the game starts (the gearbox's handStart is the fallback)
  // A big lazy diesel: low, lumpy tickover and a slow heave.
  safeIdle: 400,
  idleRange: [430, 470], // a big diesel tickovers slowly
  roughnessRange: [0.05, 0.08], // a diesel ticks over steadily
  fuelRange: [12, 34], // 45 litre tank, 4 litre reserve
  topRpmRange: [2150, 2250], // full-throttle revs this game, about 4% either side of the engine's own
  fuel: { tankCapacity: 45, reserveLitres: 4, startDiesel: 1, noTap: true, startTap: 'on', burnPerRev: 0.0003, idleBurnFraction: 0.3, bowlCapacity: 0.05, bowlFillRate: 0.06 },
  engine: {
    waterCooled: true, // a big radiator and fan, built for standing work on the PTO: healthy, it never overheats; a stuck thermostat or a low radiator still does
    thermostatChance: 0.12, // (a fault in 1 of 8 or so, not 1 in 5)
    coolantLeakChance: 0.25, // and a leak in 1 game in 4, not 1 in 2
    compressionIgnition: true, // glow plugs, no choke, the key doesn't stop it, a knob does (src/engine/compression.js)
    runsOnDiesel: true,
    idleRpmWarm: 450,
    maxRpm: 2200,
    redlineRpm: 2100,
    stallRpm: 280,
    crankRpm: 220, // a heavy engine turns over slowly
    catchRpm: 1000,
    rpmRiseRate: 3.4,
    rpmFallRate: 2.8,
    loadDragRpm: 1400, // dumping the clutch in too high a gear drags it down and stalls it (manualDrivetrain.js)
    warmUpSeconds: 260,
    coldEnrichmentNeed: 0, // no mixture to enrich
    chokeIdleRpm: 0,
    catchChance: 0.85,
    catchColdFactor: 0.9,
    coldPowerLoss: 0.4,
    lugDepth: 0.35, // a lot of torque: it hardly sags under load
    popProne: 0,
    // Steady as a clock at idle: no hunting, wandering or stumbling, a barely uneven beat.
    roughHunt: 0,
    erraticHunt: 0,
    huntRpm: 0,
    stumbleRate: 0,
    misfireBase: 0,
    misfireRoughness: 0.02,
    cycleJitter: 0.03,
    pulseStrengthJitter: 0.1,
    coldRoughness: 0.12,
    wearPerMinute: 0.0002, // slow: it's built to be run all day
  },
  vehicle: {
    mass: 2000,
    centreOfMassY: -0.2,
    rollInertia: 650,
    pitchInertia: 1800,
    yawInertia: 1900,
    wheelRadius: 0.585, // the big rear wheels; the front ones' own radius is in TRACTOR_LAYOUT
    suspensionRestLength: 0.12,
    maxSuspensionTravel: 0.14,
    suspensionStiffness: 24,
    suspensionCompression: 3,
    suspensionRelaxation: 2.6,
    maxSuspensionForce: 90000,
    mudFrictionSlip: 0.95, // big lugged tyres
    fourWheelDrive: 0, // rear wheel drive
    maxDriveForce: 5200,
    maxSpeed: 8.5,
    maxReverseSpeed: 2.6,
    maxSteerDeg: 38,
    steerRate: 2.6,
    steerSpeedReduction: 0.08,
    idleTorque: 0.12,
    drivePowerFloor: 0.55,
    engineBrakeForce: 900,
    maxBrake: 70,
    parkingBrake: 40,
    rollingResistance: 2.5,
    cvtShiftSpeed: 1,
    launchLoad: 0.6,
    mudLoad: 0.08,
    revHoldMin: 2, // getting off never leaves it revving: the hand throttle does that
  },
  vibration: {
    mountGain: 0.6, // a big diesel on its mounts: the whole bonnet rocks
    mountFreq: 8.5,
    mountDamping: 0.25,
    firingsPerCycle: 4, // a four-cylinder: a quick, even shudder at the firing rate (15 a second at idle), not one heave a cycle
    idleRpm: 600, // and it smooths out as the revs rise
    smoothRpmRange: 1000,
    pulseGain: 1.7,
    heaveFreq: 6.5,
    pitchFreq: 5.5,
    rollFreq: 6,
    heaveGain: 0.2,
    pitchGain: 0.3,
    heaveDamping: 0.26,
    barsFreq: 14,
    barsGain: 0.12,
  },
  audio: {
    recBank: 'engine-bank-tractor',
    recIdleSource: 'quad',
    pulseRefRpm: 450,
    pulseRevLoudness: 0.15, // it's already loud and lumpy; it doesn't need to get much louder
    recVolume: 0.55,
    recToneClosed: 4200,
    pipeLength: 1.6,
    densityRefRpm: 900,
  },
  smoke: {
    opacity: 2.2,
    maxPerSecond: 110,
    lifeMax: 7,
    warmDensity: 0.5, // even at idle it's a steady dark plume
    coldDensity: 0.9,
    throttleBurst: 4, // a huge dark burst every time you blip it
    throttleDensity: 1.4, // and a thick black column whenever it's working
    throttleBlack: 0.8,
    burstBlack: 0.95,
    catchBlack: 1,
    coldGray: 0.3,
    warmGray: 0.22,
    startSize: 0.16,
    endSize: 3.6,
    exitSpeed: 3.2,
    throttleExitSpeed: 5,
    buoyancy: 0.9,
    tint: '#c9ccd0',
  },
};

// The UTV: always on the farm, parked in the yard (like the tractor it isn't in the fleet and isn't one of the girls' quads). A
// Gator-style side-by-side on red diesel: a three-cylinder with glow plugs and a key that stops it, an automatic (the quads' CVT
// drivetrain, with a forward and reverse lever on the dash), a steering wheel on the right, a bench seat for three and a tipping bed.
// Built as a QuadUnit like the rest (QuadUnit reads `yak`). Unlike the tractor it is fussy about its fuel: petrol in it soaks the
// engine the way diesel soaks the quads' (engine/diesel.js, `petrolFussy`). The girls ride in it (npc/utvRide.ts) but don't drive it yet.
// Its sound borrows the tractor's recordings, played faster.
export const YAK_SPEC = {
  id: 'yak',
  wipers: ['slow'], // the windscreen wipers' speeds after off (wipers.js): one speed, on or off
  tyreSize: 'utv', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.utv, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.3, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
  radiatorAt: { x: 0, y: 0.93, z: 1.33 }, // where its steam leaves, in the model's own space: just behind the mesh grille, under the hood's front edge (#916)
  label: sayName('yak'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('yak'),
  utv: true,
  steadyLights: true, // a battery runs its lamps
  wheelShake: 0.9,
  bodyColor: 0x3b5b3a, // a dark olive farm green, as in the photos
  dashStyle: 'utv',
  reverseStyle: 'dashLever', // the forward and reverse lever on the dash wants it stopped (controls.js)
  driveSwitch: true, // the console's 2WD / 4WD switch (driveMode.js), as on the Tor or Crag
  diffLock: true, // and its diff lock
  hoursRange: [900, 2600], // engine hours showing when the game starts
  odoRange: [4000, 11000], // odometer miles, kept for the dash's hour meter's company (it has no odometer drum)
  safeIdle: 700,
  idleRange: [940, 1000], // about where the Gator in its sound recording ticks over (970), so the recording plays at its own speed
  roughnessRange: [0.06, 0.1], // a small diesel ticks over steadily, with a touch of rattle
  fuelRange: [10, 24], // 30 litre tank, 3 litre reserve
  topRpmRange: [3150, 3250], // full-throttle revs this game, about 2% either side of the engine's own
  fuel: { tankCapacity: 30, reserveLitres: 3, startDiesel: 1, noTap: true, startTap: 'on', burnPerRev: 0.00012, idleBurnFraction: 0.3, bowlCapacity: 0.05, bowlFillRate: 0.06 },
  engine: {
    waterCooled: true, // a radiator and a fan: it copes idling and riding along, but revved hard standing still it gets hot (radiatorFan), and a stuck thermostat or a low radiator makes it worse
    radiatorFan: 1.6, // a small fan: held near the top standing still on a mild day it gets hot in about four minutes
    thermostatChance: 0.12, // (a fault in 1 of 8 or so, not 1 in 5)
    coolantLeakChance: 0.25, // and a leak in 1 game in 4, not 1 in 2
    compressionIgnition: true, // glow plugs, no choke (src/engine/compression.js)
    runsOnDiesel: true,
    keyStops: true, // the key stops it, there is no knob
    petrolFussy: true, // petrol in the tank soaks it the way diesel soaks a petrol quad
    idleRpmWarm: 970,
    maxRpm: 3200,
    redlineRpm: 3100,
    stallRpm: 450,
    loadDragRpm: 1500, // a diesel three with a heavy flywheel: a hard stop doesn't stall it warm (the quads' 4000 did, every time); stone cold it still can
    crankRpm: 260,
    catchRpm: 1300,
    rpmRiseRate: 4.2,
    rpmFallRate: 3.4,
    warmUpSeconds: 200,
    coldEnrichmentNeed: 0, // no mixture to enrich
    chokeIdleRpm: 0,
    catchChance: 0.85,
    catchColdFactor: 0.9,
    coldRoughness: 0.14,
    coldPowerLoss: 0.35,
    lugDepth: 0.3, // a lot of low-down torque: it hardly sags under load
    popProne: 0,
    roughHunt: 0,
    erraticHunt: 0,
    huntRpm: 0,
    stumbleRate: 0,
    misfireBase: 0,
    misfireRoughness: 0.02,
    cycleJitter: 0.03,
    pulseStrengthJitter: 0.1,
    wearPerMinute: 0.00023,
    cylinders: 3, // a three: three firings a cycle, as its idle recording (whole cycles) is cut into (audio.pulseSplit)
  },
  vehicle: {
    mass: 760, // with its driver
    centreOfMassY: -0.1,
    rollInertia: 170,
    pitchInertia: 380,
    yawInertia: 420,
    wheelRadius: 0.34,
    suspensionRestLength: 0.2,
    maxSuspensionTravel: 0.22,
    suspensionStiffness: 26,
    suspensionCompression: 2.8,
    suspensionRelaxation: 2.4,
    maxSuspensionForce: 60000,
    mudFrictionSlip: 0.85, // chunky farm tyres
    fourWheelDrive: 0, // the console's 4WD switch decides
    maxDriveForce: 4300,
    maxSpeed: 11.2, // 25 mph, what they are limited to
    lowRatio: 0.5, // the range lever's L: about 12 mph, for a steep bank or a full bed (G, stopped with the brake held)
    maxReverseSpeed: 3.4,
    maxSteerDeg: 32,
    steerRate: 3,
    steerSpeedReduction: 0.05,
    clutchEngageRpm: 1150, // an idling diesel creeps away on the lever
    clutchFullRpm: 2100,
    couplingRpm: 1700,
    idleTorque: 0.2,
    drivePowerFloor: 0.5,
    engineBrakeForce: 700,
    maxBrake: 32,
    parkingBrake: 14,
    rollingResistance: 0.8,
    cvtShiftSpeed: 2.5,
    launchLoad: 0.6,
    mudLoad: 0.1,
    revHoldMin: 2, // getting off never leaves it revving
  },
  vibration: {
    mountGain: 0.55, // a small diesel on rubber mounts
    mountFreq: 10.5,
    steadiness: 0.6, // a small diesel three: a regular rock, but rougher than the Tor's or Crag's petrol four (0.85)
    firingsPerCycle: 1, // the engine already fires three times a cycle (engine.cylinders): one kick each, a quick, even shudder
    idleRpm: 700,
    smoothRpmRange: 1200,
    pulseGain: 1.4,
    heaveFreq: 7,
    pitchFreq: 6,
    rollFreq: 6.5,
    heaveGain: 0.16,
    pitchGain: 0.22,
    heaveDamping: 0.3,
    barsFreq: 16,
    barsGain: 0.09,
  },
  audio: {
    recBank: 'engine-bank-utv', // a a farm utility vehicle's three-cylinder diesel, recorded on the vehicle
    recIdleSource: 'quad',
    pulseSplit: 3, // its idle grains are whole cycles of the three: each cut into its firings, one per engine firing, so none drop out revving
    pulseRefRpm: 970,
    pulseRevLoudness: 0.25,
    recVolume: 1.12, // the Gator's bank plays quieter than the tractor's did, and the boom cut takes more: this keeps its idle as loud
    recStarterVolume: 1.12, // its starter as loud against its idle as in the recording (the bank's starter gain sets that against an idle of 1)
    pulseBoomCut: 14, // Jamie's pick: the Gator was recorded on the vehicle, with a boom at 80 to 140 Hz from its body
    pulseBoomFreq: 110,
    recToneClosed: 4200,
    pipeLength: 1.2,
    densityRefRpm: 1200,
  },
  smoke: {
    opacity: 1.8,
    maxPerSecond: 90,
    lifeMax: 6,
    warmDensity: 0.25, // a faint grey at idle
    coldDensity: 0.7,
    throttleBurst: 2.5,
    throttleDensity: 1.0, // and black when it's working hard
    throttleBlack: 0.7,
    burstBlack: 0.9,
    catchBlack: 1,
    coldGray: 0.3,
    warmGray: 0.2,
    startSize: 0.12,
    endSize: 2.8,
    exitSpeed: 3,
    throttleExitSpeed: 4.5,
    buoyancy: 0.9,
    tint: '#c9ccd0',
  },
};

// The Tor, the old pick-up in the yard: an 88-inch pick-up with a 2.25 litre petrol four, in Bronze Green with a white cab roof. Built
// like the UTV (a unit you drive, with a bench for three across the front) but treated like a petrol quad: wear, faults, the battery, a
// choke, the toolbox. A four-speed manual with no synchromesh on first and second, a transfer lever for 2WD and 4WD and a diff lock, a
// hand throttle on the dash, a towing hitch, and a starting handle at the front for when the battery won't (vehicle/crankHandle.ts).
export const TOR_SPEC = {
  id: 'tor',
  wipers: ['slow', 'fast'], // the windscreen wipers' speeds after off (wipers.js): a two-speed toggle on the dash
  tyreSize: 'moorland', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.car, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.6, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
  radiatorAt: { x: 0, y: 1.08, z: 1.36 }, // where its steam leaves, in the model's own space: just behind the grille's top, under the bonnet's front edge (#916)
  label: sayName('tor'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('tor'),
  landRover: true,
  steadyLights: true, // a battery runs its lamps
  wheelShake: 0.8,
  bodyColor: 0x3b4a36, // Bronze Green
  dashStyle: 'tor',
  driveSwitch: true, // the yellow-knobbed transfer lever: 2WD (rear only) or 4WD (driveMode.js)
  diffLock: true, // and a diff lock
  chokeStyle: 'knob', // a pull-out knob on the dash
  hoursRange: [0, 0], // no hour meter
  odoRange: [60000, 140000], // miles on the clock
  wearRange: [0.04, 0.12], // old and well used, but four cylinders hide it: a quad's wear would make it lumpy
  safeIdle: 420,
  idleRange: [470, 510], // a 2.25 petrol ticks over slowly; its recording, a Model T, runs at 836 (800 to 878), so each firing is drawn out
  roughnessRange: [0.04, 0.1],
  fuelRange: [12, 40], // 45 litre tank, 5 litre reserve
  topRpmRange: [4100, 4300],
  manual: true, // a clutch (Shift) and a four-speed gearbox (src/vehicle/manualDrivetrain.ts)
  gearbox: {
    gears: 4,
    crashGears: 2, // no synchromesh on first and second: they crunch if you go into them on the move
    crashSpeed: 1,
    lowRatio: 0.49, // low range on the transfer box, about 2.05 to 1 lower than high, as the real one's (G, stopped with the clutch down)
    topSpeed1: 4.5, // about 10 mph: the gears step up evenly, about 1.75 each, like the real box's
    topSpeed2: 8,
    topSpeed3: 14,
    topSpeed4: 24, // flat out it settles just short of this, about 52 mph (the drive fades to nothing at it)
    topSpeedReverse: 2.6,
    torque1: 1,
    torque2: 0.72,
    torque3: 0.5,
    torque4: 0.38,
    torqueReverse: 0.95,
    launchLoad1: 0.15, // a heavy flywheel: it pulls away in first without any throttle
    launchLoad2: 0.45,
    launchLoad3: 0.85,
    launchLoad4: 1.1,
    lugSpeed: 0.15, // braking only drags it down below this share of the gear's top speed, where the revs would be near idle
    handStart: 0, // the hand throttle, pushed in
  },
  fuel: { tankCapacity: 45, reserveLitres: 5, noTap: true, startTap: 'on', burnPerRev: 0.0003, idleBurnFraction: 0.3 },
  engine: {
    waterCooled: true, // a radiator and a fan: it copes idling and riding along, but revved hard standing still it gets hot (radiatorFan), and a stuck thermostat or a low radiator makes it worse
    radiatorFan: 1.5, // held near the top standing still on a mild day it gets hot in about five minutes, the last but the Hartley (its slow warm-up is a lot of water)
    thermostatChance: 0.12, // (a fault in 1 of 8 or so, not 1 in 5)
    coolantLeakChance: 0.25, // and a leak in 1 game in 4, not 1 in 2
    loadDragRpm: 2200, // a manual: slowing in third or fourth with the clutch out stalls it; first and second hold on (a heavy flywheel)
    pullStart: true, // the starting handle (vehicle/crankHandle.ts): a swing is the engine's pull
    crankHandle: true,
    pullSeconds: 0.7, // one swing turns it over about once
    pullRpmFactor: 0.6, // more slowly than the starter
    pullGoodMin: 0.35,
    pullGoodMax: 0.9,
    pullLateMax: 1.5,
    idleRpmWarm: 490,
    maxRpm: 4200,
    redlineRpm: 4000,
    stallRpm: 300,
    crankRpm: 170,
    catchRpm: 700,
    rpmRiseRate: 3.5, // a heavy flywheel: slow to rev up and slow to fall
    rpmFallRate: 2.8,
    warmUpSeconds: 300,
    lugDepth: 0.4, // plenty of low-down pull
    wearPerMinute: 0.0001,
    cylinders: 4, // fires four times a cycle, evenly: a misfire or a weak beat is one of four, and the others carry it
    // Each firing varies a little, but four of them a cycle average out: an old petrol four ticks over steadily, it doesn't lope.
    misfireRoughness: 0.03,
    cycleJitter: 0.04,
    pulseStrengthJitter: 0.1,
    roughHunt: 0.04,
    erraticHunt: 0.03,
    stumbleRate: 0.1,
  },
  vehicle: {
    mass: 1350, // with its driver
    centreOfMassY: -0.05,
    rollInertia: 320,
    pitchInertia: 760,
    yawInertia: 820,
    wheelRadius: 0.38, // 7.50 x 16 tyres, at the model's own size
    suspensionRestLength: 0.2, // so the tyres stand on the ground rather than in it
    maxSuspensionTravel: 0.16, // leaf springs: not much travel
    suspensionStiffness: 32,
    suspensionCompression: 3,
    suspensionRelaxation: 2.6,
    maxSuspensionForce: 90000,
    mudFrictionSlip: 0.8,
    fourWheelDrive: 0, // the transfer lever decides
    maxDriveForce: 7000,
    maxSpeed: 24,
    maxReverseSpeed: 2.6,
    maxSteerDeg: 32,
    steerRate: 2.2, // heavy steering, no power assistance
    steerSpeedReduction: 0.08, // a heavy, tall thing at 50 mph: about 11 degrees of lock
    engineBrakeForce: 1100,
    maxBrake: 48,
    parkingBrake: 22,
    parkedHoldSpeed: 0.4, // a parked one creeping slower than this is held still: heavy, it could slide on at 0.3 m/s on a slope and never be caught at the quads' 0.15
    rollingResistance: 1.0,
    revHoldMin: 2, // getting off never leaves it revving
  },
  vibration: {
    mountGain: 0.7, // a four on soft rubber mounts: it shakes on them at idle and lurches as it stops (engineMounts.js)
    mountFreq: 9.5,
    steadiness: 0.85, // an old four ticks over in a regular rock, unlike the quads' random kicks
    firingsPerCycle: 1, // the engine already fires four times a cycle (engine.cylinders): one kick each
    idleRpm: 490,
    smoothRpmRange: 1500,
    pulseGain: 1.2,
    heaveFreq: 5.5,
    pitchFreq: 5,
    rollFreq: 5.5,
    heaveGain: 0.14,
    pitchGain: 0.2,
    heaveDamping: 0.32,
    barsFreq: 14,
    barsGain: 0.1,
  },
  audio: {
    pulseSteady: 0.3, // the fitted steadiness on its own settings (#854)
    recBank: 'engine-bank-tor', // a Model T Ford's four idling (craigsmith), an old truck's starter and a car started on a handle
    recIdleSource: 'quad',
    pulseSplit: 4, // the bank's grains are whole cycles: each cut into its four firings, one per engine firing
    pulseRefRpm: 490, // its idle, where the rev loudness and EQ start (Jamie, #858: as heard, not its recording's 836, a firing every 36 ms)
    pulseDivide: 1, // every firing played: the Model T at 490 is each firing stretched to 0.59 of its pace, as Jamie picked it (#857)
    pulseRevLoudness: 0.3,
    recVolume: 0.6,
    recStarterVolume: 0.6, // as loud against its idle as the truck's starter was against its own
    recToneClosed: 5000,
    pipeLength: 1.4,
    densityRefRpm: 900,
  },
  smoke: {
    warmDensity: 0.15,
    coldDensity: 0.5,
  },
};

// The Crag, an early-90s 90-inch station wagon: a 2.5 litre turbo diesel, a square back with the spare on its rear door,
// a newer dash (a rev counter, a belt lamp and bong) and centre console, in a faded pastel green. Built on the Tor's model and
// drive: a unit you drive with a clutch and a five-speed (synchro on all of them, unlike the Tor's four), a transfer lever and a diff lock, a
// bench for three. Its engine and sound borrow the UTV's diesel (a different idle and top end, much rattlier). It has glow plugs and the key
// stops it, so no choke, no hand throttle and no starting handle.
export const CRAG_SPEC = {
  id: 'crag',
  wipers: ['int', 'slow', 'fast'], // the windscreen wipers' speeds after off (wipers.js): a stalk: intermittent, slow and fast
  tyreSize: 'moorland', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.car, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.35, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
  radiatorAt: { x: 0, y: 1.04, z: 1.67 }, // where its steam leaves, in the model's own space: just behind the grille's top, under the bonnet's front edge (#916)
  label: sayName('crag'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('crag'),
  landRover: true,
  crag: true,
  steadyLights: true,
  wheelShake: 0.55,
  bodyColor: 0x3f5f7a, // Atlantic Blue, as the photos' (not the faded pastel green it had)
  dashStyle: 'crag',
  driveSwitch: true,
  diffLock: true,
  hoursRange: [0, 0], // no hour meter
  odoRange: [90000, 210000],
  wearRange: [0.05, 0.14],
  safeIdle: 650,
  idleRange: [770, 830], // a 200TDi ticks over at about 800
  roughnessRange: [0.1, 0.16], // a rattly old diesel
  fuelRange: [14, 46], // 54 litre tank, 5 litre reserve
  topRpmRange: [4350, 4450],
  manual: true,
  gearbox: {
    ...TOR_SPEC.gearbox,
    gears: 5, // the LT77: a fifth to cruise in
    crashGears: 0, // synchromesh on all of them
    lowRatio: 0.37, // its transfer box's low range is about 2.7 to 1 lower than high
    topSpeed1: 5.0,
    topSpeed2: 8.6,
    topSpeed3: 13.6,
    topSpeed4: 21,
    topSpeed5: 32, // about 72 mph flat out: the gears step up about 1.55 each, the top one a little longer
    torque1: 1,
    torque2: 0.8,
    torque3: 0.6,
    torque4: 0.46,
    torque5: 0.38,
    launchLoad4: 1.15,
    launchLoad5: 1.3,
  },
  fuel: { tankCapacity: 54, reserveLitres: 5, startDiesel: 1, noTap: true, startTap: 'on', burnPerRev: 0.00022, idleBurnFraction: 0.3, bowlCapacity: 0.05, bowlFillRate: 0.06 },
  engine: {
    ...YAK_SPEC.engine,
    radiatorFan: 1.6, // with its slower warm-up, the Yak's fan gives it about five minutes revved hard standing still
    idleRpmWarm: 800,
    maxRpm: 4400,
    redlineRpm: 4300,
    stallRpm: 350,
    loadDragRpm: 2000, // a manual diesel: slowing in third or fourth with the clutch out stalls it
    crankRpm: 230,
    catchRpm: 1000,
    rpmRiseRate: 3.8,
    rpmFallRate: 3,
    warmUpSeconds: 240,
    misfireRoughness: 0.03,
    cycleJitter: 0.05, // rattly: each firing varies more than the UTV's
    pulseStrengthJitter: 0.16,
    wearPerMinute: 0.00017,
    cylinders: 4, // a four: four firings a cycle, as its idle recording (whole cycles) is cut into (audio.pulseSplit)
  },
  vehicle: {
    ...TOR_SPEC.vehicle,
    mass: 1750,
    maxDriveForce: 8400, // a turbo diesel's torque
    maxSpeed: 32,
    engineBrakeForce: 1300,
    maxBrake: 52,
    parkingBrake: 30, // 1,750 kg to hold on a slope (the Tor's 22 is for 1,350)
    suspensionStiffness: 32, // coil springs, but not bouncy: Jamie found the first go too bouncy
    suspensionCompression: 4.4, // damped harder than the Tor's (3) so it settles after a bump instead of rocking
    suspensionRelaxation: 3.8, // (2.6)
    maxSuspensionTravel: 0.18,
  },
  vibration: {
    ...TOR_SPEC.vibration,
    steadiness: 0.4, // a diesel four rattles and shakes: far less regular than the Tor's petrol four
    idleRpm: 800,
    pulseGain: 0.6, // four kicks a cycle now its engine fires four times (#853): 0.6 keeps the body motion at idle that 1.4 gave at one (the first go had 1.9, 0.2 and 0.26 for these three: too much)
    heaveGain: 0.12,
    pitchGain: 0.16,
    heaveDamping: 0.45,
  },
  // Its own bank (engine-bank-tdi): a Ford Transit 2.5 DI's clattery tickover, blending into a Tor or Crag Safari diesel's revs as
  // it pulls, a Citroen Jumpy van's diesel starter and run-down, and a turbo made in the worklet (turboSample).
  audio: {
    recBank: 'engine-bank-tdi',
    recIdleSource: 'quad',
    pulseSplit: 4, // the Transit's idle grains are whole cycles: each cut into its four firings, so revs come from the idle alone
    pulseRefRpm: 960, // the Transit's tickover, where the rev loudness and EQ start
    pulseRevLo: 0, // no rev recording: built from the idle, every firing holds together to the top (#853)
    pulseRevHi: 0,
    pulseRevFollow: 0.08,
    pulseRevLoudness: 0.25,
    pulseRevGain: 1.25,
    recVolume: 0.72, // idles as loud as it did on the UTV's bank
    recStarterVolume: 0.4, // the crank just under its idle (the van it was recorded on idled quietly, so its own balance came out louder)
    recToneClosed: 4200,
    pipeLength: 1.2,
    densityRefRpm: 1200,
    turboVolume: 0.14, // its whistle about 18 dB under the engine flat out: there on top, not over it
  },
  smoke: { ...YAK_SPEC.smoke },
};

// The girls' own cars, always parked on the pad by the Dutch barn. Built like the Tor and the Crag (a unit with a clutch and gears, two
// seats in front and two in the back reached past a tipped front seat, belts) but small, light road cars: front-wheel drive, soft and
// rolling, on road tyres that slither on wet grass and bog in mud, and low enough to ground on a bump. `owner` is whose it is: she is
// the only girl who drives it, and minds if you take it.
const CAR_VEHICLE = {
  centreOfMassY: -0.12,
  rollInertia: 170, // light and narrow: it leans over in a corner
  pitchInertia: 520,
  yawInertia: 560,
  maxSuspensionTravel: 0.14,
  suspensionStiffness: 24,
  suspensionCompression: 2.4,
  suspensionRelaxation: 2.2,
  maxSuspensionForce: 60000,
  grassFrictionSlip: 1.4, // road tyres: they slither on grass...
  mudFrictionSlip: 0.42, // ...and barely hold in mud
  puddleFrictionSlip: 0.3,
  tyreGrip: 0.6,
  mudGrip: 0.24,
  mudLoad: 0.3, // and they bog down soon in it
  fourWheelDrive: 1, // the front pair drives; the back wheels are left undriven by the layout (carModel.js)
  maxReverseSpeed: 4,
  maxSteerDeg: 34,
  steerRate: 3, // a light rack
  steerSpeedReduction: 0.07,
  maxBrake: 34,
  parkingBrake: 14,
  parkedHoldSpeed: 0.3,
  rollingResistance: 0.6,
  revHoldMin: 2, // getting out never leaves it revving
};
const CAR_VIBRATION = {
  mountGain: 0.45, // a small petrol four on soft mounts: a light shiver at idle, a rock as it stops
  mountFreq: 11,
  steadiness: 0.8,
  firingsPerCycle: 1, // the engine fires four times a cycle (engine.cylinders): one kick each
  smoothRpmRange: 1800,
  pulseGain: 0.8,
  heaveFreq: 6,
  pitchFreq: 5.5,
  rollFreq: 5,
  heaveGain: 0.1,
  pitchGain: 0.14,
  heaveDamping: 0.4,
  barsFreq: 16,
  barsGain: 0.06,
};
const CAR_ENGINE = {
  waterCooled: true, // a radiator and a fan: it copes idling and riding along, but revved hard standing still it gets hot (radiatorFan), and a stuck thermostat or a low radiator makes it worse
  radiatorFan: 1.25, // a car's: held near the top standing still on a mild day it gets hot in about four minutes
  thermostatChance: 0.12, // (a fault in 1 of 8 or so, not 1 in 5)
  coolantLeakChance: 0.25, // and a leak in 1 game in 4, not 1 in 2
  loadDragRpm: 1800, // a manual: lugging it in a high gear with the clutch out stalls it
  stallRpm: 380,
  crankRpm: 200,
  catchRpm: 650,
  rpmRiseRate: 6, // a small four with a light flywheel: quick to rev and quick to drop
  rpmFallRate: 5,
  warmUpSeconds: 360,
  lugDepth: 0.3,
  wearPerMinute: 0.0001,
  cylinders: 4, // four firings a cycle: a misfire is one beat of four
  misfireRoughness: 0.03,
  cycleJitter: 0.04,
  pulseStrengthJitter: 0.1,
  roughHunt: 0.04,
  erraticHunt: 0.03,
  stumbleRate: 0.1,
};

// Amy's Finch: a 1.1 petrol four with a carburettor and a pull-out choke, a four-speed, in faded pale blue with a beige inside, kept
// clean and looked after. L plates on (she is learning; item 167 has her pass in it).
export const FINCH_SPEC = {
  id: 'finch',
  wipers: ['slow', 'fast'], // the windscreen wipers' speeds after off (wipers.js): a stalk with two speeds
  tyreSize: 'car', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.car, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.2, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts): a careful owner's car
  radiatorAt: { x: 0, y: 0.62, z: 1.77 }, // where its steam leaves, in the model's own space: just behind the grille, under the bonnet's front edge (#916)
  label: sayName('finch'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('finch'),
  car: 'finch',
  owner: 'amy',
  steadyLights: true,
  wheelShake: 0.5,
  bodyColor: 0x7a4f30, // a 70s brown, a little faded (it was pale blue)
  dashStyle: 'finch',
  chokeStyle: 'knob', // under the dash
  hoursRange: [0, 0],
  odoRange: [38000, 76000], // a careful owner's miles
  wearRange: [0.03, 0.08], // looked after
  safeIdle: 650,
  idleRange: [830, 870], // Jamie: about 850 warm (its recording idles slower, at 622 to 643: each firing is cut short to fit)
  roughnessRange: [0.03, 0.07],
  fuelRange: [12, 30], // 34 litre tank
  topRpmRange: [5900, 6100],
  manual: true,
  gearbox: {
    gears: 4,
    crashGears: 0, // synchromesh on all four
    crashSpeed: 1,
    topSpeed1: 8.5, // about 19 mph
    topSpeed2: 15, // 34
    topSpeed3: 24, // 54
    topSpeed4: 37, // 83: flat out it settles just under
    topSpeedReverse: 4,
    torque1: 1,
    torque2: 0.62,
    torque3: 0.42,
    torque4: 0.3,
    torqueReverse: 0.95,
    launchLoad1: 0.35, // a light flywheel: it wants a few revs to pull away
    launchLoad2: 0.7,
    launchLoad3: 1.05,
    launchLoad4: 1.3,
    lugSpeed: 0.15,
    handStart: 0,
  },
  fuel: { tankCapacity: 34, reserveLitres: 4, noTap: true, startTap: 'on', burnPerRev: 0.00012, idleBurnFraction: 0.3 },
  engine: {
    ...CAR_ENGINE,
    idleRpmWarm: 850,
    maxRpm: 6000,
    redlineRpm: 5750,
  },
  vehicle: {
    ...CAR_VEHICLE,
    mass: 830, // with its driver
    wheelRadius: 0.27, // 145 x 12 tyres, at the model's own size
    suspensionRestLength: 0.16,
    maxDriveForce: 4000,
    maxSpeed: 38,
    engineBrakeForce: 700,
  },
  vibration: { ...CAR_VIBRATION, idleRpm: 850 },
  audio: {
    pulseSteady: 0.3, // its own engine's revs run evenly: fitted to them (#854)
    recBank: 'engine-bank-finch', // a small car idling (TRP, Blyth), a won't-start car's crank and a 1970s MG switched off
    recIdleSource: 'quad',
    pulseDivide: 1,
    pulseSplit: 4, // the bank's grains are whole cycles: each cut into its four firings, one per engine firing
    pulseRefRpm: 850, // its idle, where the rev loudness and EQ start (Jamie, #858: as heard, not its recording's 652, a cycle every 184 ms)
    pulseRevLo: 0, // no rev recording: built from the idle, every firing holds together to the top (#853)
    pulseRevHi: 0,
    pulseRevFollow: 0.08,
    pulseRevLoudness: 0.3,
    pulseRevGain: 1,
    recVolume: 0.8,
    recStarterVolume: 0.8,
    recToneClosed: 4600,
    pipeLength: 1.6,
    densityRefRpm: 1600,
  },
  smoke: { ...TOR_SPEC.smoke, warmDensity: 0.08, coldDensity: 0.5, throttleDensity: 0.5 },
};

// Jess's 1993 Griffin B: a 1.2 with fuel injection (no choke, no carburettor to go wrong), a five-speed, in red faded pink on the roof
// and bonnet, a grey primer wing, and a big-bore exhaust that makes it sound far quicker than it is.
export const GRIFFIN_SPEC = {
  id: 'griffin',
  wipers: ['int', 'slow', 'fast'], // the windscreen wipers' speeds after off (wipers.js): a stalk: intermittent, slow and fast
  tyreSize: 'car', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.car, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.35, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
  radiatorAt: { x: 0, y: 0.66, z: 1.85 }, // where its steam leaves, in the model's own space: just behind the grille, under the bonnet's front edge (#916)
  label: sayName('griffin'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('griffin'),
  car: 'griffin',
  owner: 'jess',
  steadyLights: true,
  wheelShake: 0.6,
  bodyColor: 0xb8322e, // red, gone pink where the sun gets it
  dashStyle: 'griffin',
  hoursRange: [0, 0],
  odoRange: [88000, 140000],
  wearRange: [0.06, 0.12], // thrashed (but four cylinders hide it: much more and it hunts and shakes about)
  safeIdle: 650,
  idleRange: [860, 900], // its recording ticks over at 878 to 952 (886 on the whole)
  roughnessRange: [0.04, 0.08],
  fuelRange: [3, 18], // 46 litre tank, and never more than a tenner in it
  topRpmRange: [6200, 6400],
  manual: true,
  gearbox: {
    ...FINCH_SPEC.gearbox,
    gears: 5,
    topSpeed1: 8, // 18 mph
    topSpeed2: 14, // 31
    topSpeed3: 21, // 47
    topSpeed4: 29, // 65
    topSpeed5: 40, // 89
    torque1: 1,
    torque2: 0.64,
    torque3: 0.46,
    torque4: 0.36,
    torque5: 0.28,
    launchLoad4: 1.3,
    launchLoad5: 1.5,
  },
  fuel: { tankCapacity: 46, reserveLitres: 5, noTap: true, startTap: 'on', burnPerRev: 0.00012, idleBurnFraction: 0.3 },
  engine: {
    ...CAR_ENGINE,
    injected: true,
    coldIdleRpm: 450, // the injection holds a cold engine at about 1,300 and lets it down quickly as it warms (cubed: Jamie: it idled high when warm)
    stumbleRate: 0.05, // (half the cars' usual: its idle doesn't lurch about at random)
    erraticHunt: 0.02,
    idleRpmWarm: 880,
    maxRpm: 6300,
    redlineRpm: 6000,
    warmUpSeconds: 300,
    radiatorFan: 1.4, // (its quicker warm-up than the Finch's needs a bigger fan for the same four minutes revved hard standing still)
  },
  vehicle: {
    ...CAR_VEHICLE,
    mass: 930,
    wheelRadius: 0.274, // 155/70 x 13 tyres, at the model's real size
    suspensionRestLength: 0.16,
    maxDriveForce: 4100,
    maxSpeed: 40,
    engineBrakeForce: 750,
    parkingBrake: 15,
    suspensionCompression: 3.2, // damped firmer than Amy's: it settles after a bump instead of bouncing on
    suspensionRelaxation: 3,
  },
  // A touch more shake than Amy's (the exhaust rattles against the floor), but Jamie found the first go's random bouncing too much.
  vibration: { ...CAR_VIBRATION, idleRpm: 880, steadiness: 0.82, pulseGain: 0.75, heaveGain: 0.07, pitchGain: 0.1 },
  audio: {
    pulseCylGain: 4, // its cylinders 4 dB apart in strength, fitted to the lumpy revs of the recording it had before (#854)
    pulseCylTime: 0.2, // and up to a fifth of a firing apart in time
    pulseFireJitter: 0.1, // each firing up to a tenth of one late
    pulseStrengthJitter: 0.3, // and up to 30% stronger or weaker
    recBank: 'engine-bank-griffin', // a small saloon idling on a loud sports exhaust (loganzsound), the Finch's crank and run-down
    recIdleSource: 'quad',
    pulseDivide: 1,
    pulseSplit: 4, // the bank's grains are whole cycles: each cut into its four firings, one per engine firing
    pulseRefRpm: 886, // its recorded idle (a firing every 34 ms), where the rev loudness and EQ start
    pulseRevLo: 0, // no rev recording: built from the idle, every firing holds together to the top (#853)
    pulseRevHi: 0,
    pulseRevFollow: 0.08,
    pulseRevLoudness: 0.35,
    pulseRevGain: 1.2,
    recVolume: 0.78, // 3 dB under the 1.1 it had (about the Finch's): louder, its boomiest firings ticked in the output's soft clipper
    recStarterVolume: 0.8,
    recToneClosed: 3800,
    pipeLength: 1.9, // the big-bore pipe: a deeper, louder note
    pulseDrone: 9, // Jamie: boomier at idle, a teenager's big-bore exhaust; 6 and 12 rendered too (.scratch/cars-sound/renders)
    pulseDroneFreq: 75,
    densityRefRpm: 1400,
  },
  smoke: { ...TOR_SPEC.smoke, warmDensity: 0.12, coldDensity: 0.6 },
};

// Your own car (#229, was TODO 338): a 1987 three-door Vauclair 39D, the 1.9 diesel (no turbo), a five-speed, in silver-grey with grey cloth inside, a
// few dents. A car like the girls' (a unit with a clutch and gears, two seats in front and two in the back past a tipped seat, belts), but a diesel:
// glow plugs on the key, the key stops it, it waxes in a hard frost and needs bleeding if run dry. Only you drive it (`owner: 'you'`); the girls sit in
// its other seats, and one will start it for you. You arrive in it each morning (farm/arrival.ts).
export const VAUCLAIR_SPEC = {
  id: 'vauclair',
  wipers: ['int', 'slow', 'fast'], // the windscreen wipers' speeds after off (wipers.js): a stalk: intermittent, slow and fast
  tyreSize: 'car', // which tyres the barn stocks for it (tyres.js TYRE_SIZES)
  tyrePsi: TYRE_PSI.car, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.12, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts): an everyday old car (0.3 and 0.2 read as rusty on silver)
  radiatorAt: { x: 0, y: 0.66, z: 1.92 }, // where its steam leaves, in the model's own space: just behind the grille, under the bonnet's front edge (#916)
  label: sayName('vauclair'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('vauclair'),
  car: 'vauclair',
  owner: 'you',
  steadyLights: true,
  wheelShake: 0.5,
  bodyColor: 0x8f9396, // metallic silver-grey (Jamie: silver or grey)
  dashStyle: 'vauclair',
  hoursRange: [0, 0],
  odoRange: [118000, 164000], // a diesel's miles
  wearRange: [0.05, 0.1],
  safeIdle: 650,
  idleRange: [840, 880], // its recording ticks over at 806 to 893 (858 on the whole), so it plays at its own pace
  roughnessRange: [0.08, 0.13], // a diesel's clatter, but four cylinders on soft mounts
  fuelRange: [15, 40], // 55 litre tank
  topRpmRange: [4950, 5050],
  manual: true,
  gearbox: {
    ...FINCH_SPEC.gearbox,
    gears: 5,
    topSpeed1: 9, // 20 mph
    topSpeed2: 16, // 36
    topSpeed3: 25, // 56
    topSpeed4: 33, // 74
    topSpeed5: 41, // 92: flat out it settles just under
    torque1: 1,
    torque2: 0.62,
    torque3: 0.44,
    torque4: 0.34,
    torque5: 0.28,
    launchLoad1: 0.25, // a diesel's torque low down: it pulls away from tickover
    launchLoad2: 0.55,
    launchLoad4: 1.2,
    launchLoad5: 1.4,
  },
  fuel: { tankCapacity: 55, reserveLitres: 6, startDiesel: 1, noTap: true, startTap: 'on', burnPerRev: 0.00016, idleBurnFraction: 0.3, bowlCapacity: 0.05, bowlFillRate: 0.06 },
  engine: {
    ...CAR_ENGINE,
    compressionIgnition: true, // glow plugs, no choke (src/engine/compression.js)
    runsOnDiesel: true,
    keyStops: true, // a car's key stops it (the stop solenoid)
    petrolFussy: true,
    coldEnrichmentNeed: 0, // no mixture to enrich
    chokeIdleRpm: 0,
    catchChance: 0.85,
    catchColdFactor: 0.9,
    coldRoughness: 0.12,
    coldPowerLoss: 0.3,
    idleRpmWarm: 860,
    maxRpm: 5000,
    redlineRpm: 4800,
    stallRpm: 380,
    loadDragRpm: 1700, // a manual: lugging it in fifth with the clutch out stalls it
    crankRpm: 220,
    catchRpm: 900,
    rpmRiseRate: 4.2, // a heavier flywheel than the petrol cars': slower to rev and to drop
    rpmFallRate: 3.6,
    warmUpSeconds: 300,
    radiatorFan: 1.4, // (as the Griffin: four minutes revved hard standing still)
    lugDepth: 0.22, // pulls from low down
    popProne: 0,
    roughHunt: 0.02,
    erraticHunt: 0.01,
    huntRpm: 0,
    stumbleRate: 0.03,
    misfireBase: 0,
    cycleJitter: 0.04,
    pulseStrengthJitter: 0.12,
    wearPerMinute: 0.00013,
  },
  vehicle: {
    ...CAR_VEHICLE,
    mass: 1000, // with its driver
    wheelRadius: 0.28, // 165/70 R13 tyres, at the model's real size
    suspensionRestLength: 0.16,
    maxDriveForce: 4600, // a diesel's torque
    maxSpeed: 42,
    engineBrakeForce: 900,
    parkingBrake: 16,
    rollInertia: 200, // longer and heavier than the girls': it leans, but not as far
    pitchInertia: 640,
    yawInertia: 700,
    suspensionCompression: 2.8,
    suspensionRelaxation: 2.6,
  },
  vibration: { ...CAR_VIBRATION, idleRpm: 860, steadiness: 0.6, pulseGain: 1.0, heaveGain: 0.1, pitchGain: 0.13 }, // a diesel four shakes more than the petrols
  audio: {
    recBank: 'engine-bank-vauclair', // a diesel car recorded under its bonnet (greatsoundstube), a van's crank and a diesel switched off
    recIdleSource: 'quad',
    pulseDivide: 1,
    pulseSplit: 4, // the bank's grains are whole cycles: each cut into its four firings, one per engine firing
    pulseRefRpm: 858, // its recorded idle (a firing every 35 ms), where the rev loudness and EQ start
    pulseRevLo: 0, // no rev recording: built from the idle, every firing holds together to the top (#853)
    pulseRevHi: 0,
    pulseRevFollow: 0.08,
    pulseRevLoudness: 0.3,
    pulseRevGain: 1.1,
    recVolume: 0.9,
    recStarterVolume: 0.6,
    recToneClosed: 4000,
    pipeLength: 1.8,
    densityRefRpm: 1300,
  },
  smoke: { ...YAK_SPEC.smoke },
};

// The old bike in the barn (#38, TODO 143): the Ashby Plover 125, after a 1949 single with a sprung back axle. A restoration project: it stands under a tarp at
// the back of the barn every game, needs a handful of jobs at the bench (barnFind.js's, plus the old bike's own), and then starts the old way: tickle
// the carb, set the advance-retard lever, kick it over (engine/ignitionTiming.js). A 123 cc two-stroke single, a clutch (Shift) and a three-speed
// foot-change box. Built by ploverModel.js, on the quad physics with two wheels and the lean model holding it up. Solo. Not in the fleet pool.
export const PLOVER_SPEC = {
  id: 'plover',
  tyreSize: 'kid', // which tyres the barn stocks for it (tyres.js TYRE_SIZES): the nearest it has; a 19 inch tyre of its own is a later idea
  tyrePsi: TYRE_PSI.bike, // its own stock pressures, front and rear, as its kind runs them (tyres.ts, #2183)
  bodyWear: 0.8, // how worn the body looks, 0 new to 1 derelict: scuffs, fading, rust and old mud (effects/wearLayer.ts)
  chainDrive: true, // a drive chain that stretches, wants oil and can jump the sprocket (faults.js)
  classicBike: true,
  label: sayName('plover'), // what the girls and the toasts call it (vehicle/names.ts)
  name: fullName('plover'),
  bodyColor: 0x7f9a74, // a faded sage green
  style: 'sport', // the quad body styles are unused (the model is its own), but the spec must name one that exists
  dashStyle: 'plover',
  barLights: 'switch', // a plain on / off rocker on the left bar (P: off, on; lightSwitch.js), starting on: the lamp runs off the magneto, dim at tickover
  reverseStyle: 'none', // where the reverse is and what it takes to use it (controls.js)
  chokeStyle: 'plunger', // a strangler on the carb's air intake, pulled out sideways (the model places it itself)
  tapStyle: 'carbLeft', // the tap is under the tank (the model places it itself)
  hoursRange: [900, 2200], // engine hours showing when the game starts
  odoRange: [9000, 26000], // odometer miles showing when the game starts
  wearRange: [0.3, 0.5], // engine wear it comes with (0 new, 1 shot), pulled up by a high hour meter; see history.js
  tinkers: false, // nobody leaves the throttle stop out on a bike this old
  solo: true, // one saddle, no room for anyone on the back
  wheelShake: 0.9, // old and loose
  // A slow, lumpy single's tickover.
  safeIdle: 1200,
  idleRange: [1400, 1700], // the recording's own tickover, about 23 to 29 firings a second
  roughnessRange: [0.35, 0.55],
  fuelRange: [0.3, 1.2], // 9 litre tank (two gallons), 1 litre reserve
  topRpmRange: [5600, 6100], // full-throttle revs this game, about 4% either side of the engine's own
  manual: true, // a clutch (Shift) and a three-speed box in place of the CVT (src/vehicle/manualDrivetrain.ts)
  gearbox: { gears: 3, topSpeed1: 5, topSpeed2: 10, topSpeed3: 17, topSpeedReverse: 2, torque1: 1, torque2: 0.8, torque3: 0.6, launchLoad1: 0.15, launchLoad2: 0.7, launchLoad3: 0.9, lugSpeed: 0.6 },
  fuel: { tankCapacity: 9, startOil: 0.02, reserveLitres: 1, burnPerRev: 0.000032, idleBurnFraction: 0.45 },
  engine: {
    // How it heats (#861): hot in about two minutes, but a low-compression 1940s two-stroke never pinks: it just loses power
    finRevCooling: 0.5, // its fins and the flywheel's draught at full revs
    fuelRevBoost: 0.9, // the heat it makes revved hard, set so held flat out standing still on a mild 12 °C day it reaches the pinking temperature in its own time
    pinkProne: 0, // how prone it is to pinking, from its compression
    loadDragRpm: 16000, // a manual: slowing in a high gear drags it down and stalls it (manualDrivetrain.js)
    strokes: 2,
    popProne: 0.8, // two-strokes crackle and bang on the overrun, and an old one more
    pullStart: true,
    kickStart: true, // the pull is a kickstart pedal (it can kick back with the lever advanced)
    manualTiming: true, // the advance-retard lever (engine/ignitionTiming.js)
    tickler: true, // a tickler on the carb: a press floods fuel in for a cold start
    noStarter: true, // no key start, only the pedal
    idleRpmWarm: 1550,
    maxRpm: 6200,
    redlineRpm: 5700,
    rpmRiseRate: 8,
    rpmFallRate: 6,
    warmUpSeconds: 130,
    coldEnrichmentNeed: 1.1,
    chokeIdleRpm: 1950,
    catchChance: 0.4,
    coldRoughness: 0.6,
    coldPowerLoss: 0.8,
    skipChance: 0.35,
    skipThrottle: 0.15,
    skipRpm: 2800,
    idleFoulRate: 0.003,
    misfireRpmDrop: 140,
  },
  vehicle: {
    mass: 150, // bike plus rider
    centreOfMassY: -0.12, // low-ish, so the lean balance (bikeLean.js) has little to hold up
    riderTopple: 0, // the rider is in the mass; its tipping is the lean model's (bikeLean.js)
    suspensionStiffness: 70,
    rollInertia: 22,
    pitchInertia: 48,
    yawInertia: 52,
    wheelRadius: 0.31,
    suspensionRestLength: 0.12,
    maxSuspensionTravel: 0.1,
    maxSuspensionForce: 14000,
    maxDriveForce: 700,
    maxSpeed: 17,
    maxSteerDeg: 36,
    steerSpeedReduction: 0.02, // a bike keeps its steering at speed
    spinSideLoss: 0.5, // and the driven rear steps out when you pour the power on mid-corner
    clutchEngageRpm: 2700,
    clutchFullRpm: 3900,
    couplingRpm: 3300,
    engineBrakeForce: 45,
    powerbandRpm: 3800,
    torqueBelowBand: 0.5,
    fourWheelDrive: 0,
  },
  vibration: {
    pulseGain: 1.0,
    idleRpm: 1550,
    barsFreq: 22,
    barsGain: 0.3,
    heaveFreq: 10,
    pitchFreq: 8,
    heaveDamping: 0.16,
  },
  audio: {
    pulseSteady: 0.4, // a two-stroke single's revs repeat firing to firing: the fit to real rev recordings (#854)
    recBank: 'engine-bank-plover', // a 1938 98cc light motorbike's slow lumpy two-stroke single
    pulseRefRpm: 1550,
    pulseRevLoudness: 1.0,
    recIdleSource: 'quad',
    recBlendLo: 2600,
    recBlendHi: 3600,
    recToneClosed: 6500,
    recVolume: 0.4,
    pipeLength: 1.0,
    mufflerFreqA: 190,
    densityRefRpm: 1800,
  },
  smoke: {
    warmDensity: 0.4,
    coldDensity: 0.8,
    warmGray: 0.8,
    coldGray: 0.9,
    tint: '#dde6ff',
  },
};
