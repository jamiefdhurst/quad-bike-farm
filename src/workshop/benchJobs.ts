// The jobs you do at the barn bench: change a plug, clean a carb, fix a tyre, top up the two-stroke oil.
// Each is a short run of steps, a press (one tap) or a hold (keep it down for a moment). Some holds
// have a window: let go too early and it's loose, hold on too long and it's over-done, and either leaves
// the job botched, so it works but not as well. Pure logic, no Three.js or DOM.

import type { Vector3 } from 'three';
import { canFitBore, fitBore } from '../engine/bigBore.ts';
import { canRebuildTopEnd, readScoring, rebuildTopEnd, type TopEndEngine } from '../engine/topEnd.ts';
import { tyrePart } from '../vehicle/tyres.ts';
import { SHED_JOBS, finishShedJob } from './shedJobs.ts';
import { PLASTIC_WORDS, hasBoot, hasCarb } from '../vehicle/faults.ts';
import { TUNE_JOBS, TUNE_WAYS } from './tuneSteps.ts';
import { FUEL_AIR_JOBS, finishFuelAirJob } from './fuelAirSteps.ts';
import { ENGINE_YARD_JOBS, finishEngineYardJob } from './engineYardSteps.ts';
import { KIT_YARD_JOBS, finishKitYardJob } from './kitYardSteps.ts';
import { needs } from '../core/needs.ts';
import type { FinishedJob, Flaw, FitKit, JobDef, JobEngine, JobEvent, JobFaults, JobMotWear, JobTarget, JobTyres, StepDef, Turner, TyreJob } from './jobShapes.ts';

export const DEFAULT_BENCH_PARAMS = {
  holdScale: 1, // multiplier on how long every hold takes, so the whole bench can be quicker or slower
  bayMargin: 0.35, // a quad counts as in the bay when its middle is this far inside the painted lines
  plugLeftFouling: 0.3, // a plug fitted badly: still fouled, as if it had never been changed
  plugWearRemoved: 0.15, // wear a new plug takes away
  botchedLevel: 0.2, // a carb, mount or tyre botched at the bench: the fault comes back at this level
  oilShort: 0.012, // oil fraction of the tank mix when the pour was too short (about 80:1, runs hot)
  oilGood: 0.02, // and when it was right (50:1)
  plugRichFouling: 0.3, // fouling at which the old plug looks sooty (rich running)
  plugLean: 0.15, // how lean it last ran (mixture below minus this) for the old plug to look white
  plugOilyWear: 0.35, // wear at which a two-stroke's old plug is wet with oil
  plugWornWear: 0.4, // wear at which a four-stroke's old plug has an electrode worn round
  sumpShort: 0.75, // sump level when the pour was too short (a bit under the top mark)
  oilOver: 0.05, // and when it was too much (about 20:1, smokes and fouls)
  coolantShort: 0.7, // coolant level left when the pour was too short
  coolantLeakLeft: 0.4, // share of its leak left after a badly tightened clip
  boreWearRemoved: 0.2, // wear a new piston and rings take away, with the big-bore kit
  boreBotchedFit: 0.55, // share of the kit's power left after a badly fitted one
  swapBotchedRoughness: 0.08, // roughness a badly bolted-in swapped engine adds (and its mounts are left loose, at botchedLevel)
  topEndScuffFrom: 0.05, // scuffing at which a two-stroke has a top end worth pulling down
  topEndDeepScuff: 0.5, // scuffing at which the bore looks deeply scored rather than lightly scuffed
  topEndSeizeWear: 0.15, // wear a seizure leaves, which the new piston and rings mostly take away (the toolbox strip down left 0.3)
  topEndWearRemoved: 0.2, // wear a new piston and rings take away
  topEndBotchedScuff: 0.3, // scuffing left after uneven head nuts or a forced barrel: it nips up again sooner
  crashBotched: 0.3, // a bent rod or rim not put quite true at the bench: it comes back at this level
  chainBotched: 0.35, // slack left in a chain adjusted badly (too loose, or pulled so tight it binds and wears)
  valvesBotchedLevel: 0.5, // how far out a valve clearance set badly is (too wide, or too tight if the screws were over-turned)
  chainOilShort: 0.5, // chain oil left after too little was put on
  packingBotched: 0.3, // silencer blown-out level left after a badly packed one (too loose or stuffed too tight)
  filterLeft: 0.3, // air filter clog left after one that was blown through badly
  spotBotchedAim: 0.35, // aim of a pair of spotlamps fitted badly (1 is true; lower points low and off to one side)
  snorkelBotchedSeal: 0.35, // seal of a snorkel fitted badly (1 is bedded in; lower lets some of the water back in)
  pressureOff: 0.6, // psi under (or over) stock that a tyre fill at the compressor ends up when the hold was let go early or held too long
  bleedStripAir: 0.4, // air let back into a diesel's fuel line by a bleed screw stripped doing it up (#1613): it wants bleeding again
  filterYard: 0.15, // clog left in an air filter knocked out by hand in the yard, with no washer or filter oil (#1613), until the bench washes it
  silencerStrippedBlown: 0.4, // silencer blown-out level left by a bolt stripped putting it back on (#1615): it rattles and blows
  turnForce: 0.8, // seconds a setting can be held on against the end of its travel before it is forced (#1470): a screw strips, a dial snaps
  doneTap: 0.25, // seconds: E let go on a turn step sooner than this, with nothing turned, is a tap saying the setting is done (#2186)
};

/** The bench's tuning. */
export type BenchParams = typeof DEFAULT_BENCH_PARAMS;

/** A painted bay on the barn floor: its middle, half its length and width, and how it is turned. */
export interface Bay {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  yaw?: number;
}

/** The shelf, as a job's step uses a part up off it (spares.ts). */
export interface JobShelf {
  count(id: string): number;
  take(id: string): boolean;
}

/** An engine, as the old plug is read off it. */
export type PlugEngine = Pick<JobEngine, 'wear' | 'oilRich' | 'fouling' | 'rich' | 'mixture'> & { params: { strokes: number } };

export const BENCH_PARAM_RANGES = {
  holdScale: [0.3, 3, 0.1],
  bayMargin: [0, 1, 0.05],
  plugLeftFouling: [0, 1, 0.05],
  plugWearRemoved: [0, 1, 0.05],
  botchedLevel: [0, 1, 0.05],
  oilShort: [0, 0.1, 0.002],
  oilGood: [0, 0.1, 0.002],
  sumpShort: [0.3, 1, 0.01],
  oilOver: [0, 0.2, 0.002],
  packingBotched: [0, 1, 0.05],
  filterLeft: [0, 1, 0.05],
  spotBotchedAim: [0, 1, 0.05],
  snorkelBotchedSeal: [0, 1, 0.05],
  pressureOff: [0, 2, 0.1],
  bleedStripAir: [0, 1, 0.05],
  filterYard: [0, 1, 0.05],
  silencerStrippedBlown: [0, 1, 0.05],
  turnForce: [0.2, 3, 0.1],
  doneTap: [0.05, 1, 0.05],
  chainBotched: [0, 1, 0.05],
  crashBotched: [0, 1, 0.05],
  chainOilShort: [0, 1, 0.05],
  valvesBotchedLevel: [0, 1, 0.05],
  topEndScuffFrom: [0, 0.5, 0.01],
  topEndDeepScuff: [0.1, 1, 0.05],
  topEndSeizeWear: [0, 1, 0.05],
  topEndWearRemoved: [0, 1, 0.05],
  topEndBotchedScuff: [0, 0.54, 0.02],
  boreWearRemoved: [0, 1, 0.05],
  boreBotchedFit: [0, 1, 0.05],
  swapBotchedRoughness: [0, 0.3, 0.01],
  coolantShort: [0.3, 1, 0.05],
  coolantLeakLeft: [0, 1, 0.05],
  plugRichFouling: [0, 1, 0.05],
  plugLean: [0, 0.5, 0.01],
  plugOilyWear: [0, 1, 0.05],
  plugWornWear: [0, 1, 0.05],
};

/** A step's `part` of this means the tyres of the vehicle on the bench (its size and how many: `tyreJobFor`). */
export const TYRES_PART = '@tyres';

// need: seconds to hold. limit: if set, it's a window (let go between need and limit), and
// holding to the limit overdoes it. 'inspect' steps tell you the state of the old part.
export const JOBS: Record<string, JobDef> = {
  ...SHED_JOBS,
  ...TUNE_JOBS, // the toolbox's adjustments, each way a job (#1470)
  ...FUEL_AIR_JOBS, // the toolbox's fuel jobs by hand (#1613): bled at the lift pump, pumped out, the water drained at the tap
  ...ENGINE_YARD_JOBS, // the toolbox's engine jobs by hand (#1614): the service, the mounts, the terminals, the starter, a nipped-up engine
  ...KIT_YARD_JOBS, // the toolbox's kit jobs by hand (#1615): the silencer off and on, a pod fitted or taken off
  plug: {
    name: 'Change the spark plug',
    steps: [
      { id: 'lead', text: 'Pull the plug cap off', kind: 'press' },
      { id: 'out', text: 'Undo the old plug with the spanner', kind: 'hold', need: 0.9, tool: 'plug spanner' },
      { id: 'look', text: 'Look at the old plug', kind: 'press', inspect: true },
      { id: 'fit', text: 'Screw a new plug from the shelf in by hand', kind: 'press', part: 'plug' },
      { id: 'tight', text: 'Nip it up with the spanner: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'plug spanner' },
    ],
  },
  carb: {
    name: 'Clean the carb',
    steps: [
      { id: 'box', text: 'Take the airbox lid off', kind: 'press' },
      { id: 'bowl', text: 'Undo the float bowl', kind: 'hold', need: 1, tool: 'screwdriver' },
      { id: 'jets', text: 'Blow through the jets', kind: 'hold', need: 1.2 },
      { id: 'refit', text: 'Put the bowl back', kind: 'press' },
      { id: 'tight', text: 'Do the bowl screws up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'screwdriver' },
    ],
  },
  mounts: {
    name: 'Renew the engine mounts',
    steps: [
      // By hand (#1465): the mount bolts on the socket set; done up past the click a rubber is crushed and a bolt's thread strips.
      { id: 'brace', text: 'Put the jack under the sump to take the engine weight', kind: 'press' },
      { id: 'bolts', text: 'Undo the mount bolts', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'swap', text: 'Pull out the perished rubbers and drop the new ones in', kind: 'press' },
      { id: 'lower', text: 'Lower the engine back on to them', kind: 'press' },
      { id: 'tight', text: 'Do the bolts up: snug, not tight, or you crush the rubber', kind: 'hold', need: 0.6, limit: 1.3, tool: 'socket set' },
    ],
  },
  tyre: {
    name: 'Fix a tyre',
    steps: [
      { id: 'jack', text: 'Jack the quad up', kind: 'press' },
      { id: 'off', text: 'Undo the nuts and take the wheel off', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'patch', text: 'Lever the tyre off the rim and put a new inner tube from the shelf in', kind: 'press', part: 'tube', tool: 'tyre levers' },
      { id: 'on', text: 'Put the wheel back on', kind: 'press', tool: 'socket set' },
      { id: 'pump', text: 'Pump it up: stop at the right pressure', kind: 'hold', need: 1.1, limit: 2.3 },
    ],
  },
  // The worn axle's tyres, as many as it has from the tyre rack (the part is the vehicle's own size, so the step names a stand-in: see tyreJobFor).
  newTyres: {
    name: 'Fit new tyres',
    steps: [
      { id: 'jack', text: 'Jack up the worn end', kind: 'press' },
      { id: 'off', text: 'Undo the nuts and take the old wheels off', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'tyres', text: 'Lever the old tyres off and new ones from the rack on the rims', kind: 'press', part: TYRES_PART, tool: 'tyre levers' },
      { id: 'on', text: 'Put the wheels back on', kind: 'press', tool: 'socket set' },
      { id: 'pump', text: 'Pump them up: stop at the right pressure', kind: 'hold', need: 1.1, limit: 2.3 },
    ],
  },
  // A tyre plug from the kit in the toolbox, pushed into the hole where the vehicle stands (#1459): started from the toolbox, never the bench menu.
  plugTyre: {
    name: 'Plug a puncture',
    steps: [
      { id: 'find', text: 'Run a hand round the tread to find the hole', kind: 'press' },
      { id: 'ream', text: 'Work the reamer in and out of the hole', kind: 'hold', need: 0.8 },
      { id: 'strip', text: 'Push a tyre plug in on its needle and trim it off', kind: 'press', part: 'strip' },
      { id: 'pump', text: 'Pump it up: stop at the right pressure', kind: 'hold', need: 1.1, limit: 2.3 },
    ],
  },
  oil: {
    name: 'Top up the two-stroke oil',
    steps: [
      { id: 'cap', text: 'Take the tank cap off', kind: 'press' },
      { id: 'pour', text: 'Pour the oil in: stop at the line', kind: 'hold', need: 0.7, limit: 1.5 },
      { id: 'shake', text: 'Rock the quad to mix it', kind: 'press' },
      { id: 'close', text: 'Cap on', kind: 'press' },
    ],
  },
  packing: {
    name: 'Repack the silencer',
    steps: [
      { id: 'off', text: 'Undo the silencer and take it off', tool: 'spanner', kind: 'hold', need: 1 },
      { id: 'old', text: 'Pull out the burnt packing', kind: 'press' },
      { id: 'wrap', text: 'Stuff in new packing: firm, not rammed', kind: 'hold', need: 1, limit: 2 },
      { id: 'refit', text: 'Bolt the silencer back on', kind: 'press', tool: 'spanner' },
    ],
  },
  sump: {
    name: 'Top up the engine oil',
    steps: [
      { id: 'stick', text: 'Pull the dipstick and wipe it', kind: 'press' },
      { id: 'pour', text: 'Pour the oil in: stop at the top mark', kind: 'hold', need: 0.9, limit: 1.7 },
      { id: 'recheck', text: 'Wait a minute, then dip it again', kind: 'press' },
      { id: 'close', text: 'Filler cap on', kind: 'press' },
    ],
  },
  coolant: {
    name: 'Top up the coolant, mend the leak and change the thermostat',
    steps: [
      { id: 'cool', text: 'Let it cool, then undo the radiator cap', kind: 'press' },
      { id: 'clip', text: 'Find the weeping hose joint and nip the clip up: snug, not tight', kind: 'hold', need: 0.7, limit: 1.5, tool: 'screwdriver' },
      { id: 'stat', text: 'Undo the thermostat housing and drop a new thermostat in', kind: 'hold', need: 0.9, tool: 'spanner' }, // #1461: the job's name always promised it
      { id: 'pour', text: 'Pour in coolant: stop at the line', kind: 'hold', need: 0.9, limit: 1.8 },
      { id: 'bleed', text: 'Squeeze the top hose to bleed the air out, then cap on', kind: 'press' },
    ],
  },
  bore: {
    name: 'Fit the big-bore kit',
    steps: [
      // By hand (#1464): the head nuts with the socket set, a little at a time across the corners; forced over the rings, one snaps.
      { id: 'head', text: 'Crack the head nuts a little at a time, across the corners, and lift the head off', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'barrel', text: 'Slide the old barrel and piston off', kind: 'press' },
      { id: 'rings', text: "Put the rings on the kit's piston and oil the bore", kind: 'press' },
      { id: 'fit', text: "Fit the kit's barrel, easing it over the rings: gently", kind: 'hold', need: 1.1, limit: 2.2 },
      { id: 'tight', text: 'Do the head nuts up evenly, across the corners: snug, not tight', kind: 'hold', need: 0.8, limit: 1.6, tool: 'socket set' },
    ],
  },
  spotlamps: {
    name: 'Fit a pair of spotlamps',
    steps: [
      // By hand (#1468): the stalks with the 13 mm spanner, the lamps by hand, the wires on the red terminal with the 10 mm, the aim by hand.
      { id: 'brackets', text: 'Bolt the two stalks to the front, by the headlamps', kind: 'hold', need: 0.9, tool: 'spanner' },
      { id: 'lamps', text: 'Mount a spotlamp on each stalk', kind: 'press' },
      { id: 'wire', text: 'Run the wires back to the battery and do the terminals up: snug, not tight', kind: 'hold', need: 0.7, limit: 1.5, tool: 'spanner' },
      { id: 'aim', text: 'Aim them: level and straight ahead, a long way out', kind: 'hold', need: 0.8, limit: 1.6 },
    ],
  },
  electrics: {
    name: 'Fit new bulbs, blades and horn',
    steps: [
      // By hand (#1468): the lamp rim's screw with the cross-head screwdriver, the bulbs and blades by hand, the horn's contacts with the wire
      // brush and its terminal with the 10 mm spanner.
      { id: 'rims', text: "Undo the headlamp rim's screw and ease the rim off", kind: 'hold', need: 0.5, tool: 'screwdriver' },
      { id: 'bulbs', text: 'Swap the headlamp and tail bulbs for new ones, and put the rim back', kind: 'press' },
      { id: 'blades', text: 'Clip new blades on the wiper arms', kind: 'press' },
      { id: 'clean', text: 'Rub the horn contacts bright with the wire brush', kind: 'hold', need: 0.7 },
      { id: 'horn', text: 'Do the horn terminal up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.4, tool: 'spanner' },
    ],
  },
  snorkel: {
    name: 'Fit a snorkel',
    steps: [
      { id: 'hole', text: 'Cut the hole in the wing and bolt the base on', kind: 'hold', need: 1, tool: 'spanner' },
      { id: 'pipe', text: 'Run the pipe up past the screen and clip it to the frame', kind: 'press' },
      { id: 'seal', text: 'Bed the joints in with sealant and do the clips up: snug, not tight', kind: 'hold', need: 0.8, limit: 1.6, tool: 'screwdriver' },
      { id: 'hose', text: 'Hose the air box on to the pipe and tighten the clamps', kind: 'hold', need: 0.7, limit: 1.5, tool: 'screwdriver' },
    ],
  },
  snowBlade: {
    name: 'Fit the snow blade',
    steps: [
      // By hand (#1469): the mount plate's bolts on the socket set, the frame on its hinge by hand, the angle pin's nut on the 13 mm spanner.
      { id: 'plate', text: 'Bolt the mount plate up between the front wheels: snug, not tight', kind: 'hold', need: 1, limit: 2, tool: 'socket set' },
      { id: 'frame', text: 'Slide the push frame on to the plate and pin its hinge', kind: 'press' },
      { id: 'pin', text: 'Lift the blade on to the frame, drop the angle pin in and do its nut up: snug, not tight', kind: 'hold', need: 0.8, limit: 1.6, tool: 'spanner' },
      { id: 'strap', text: 'Hook the lift strap on to the winch and wind it up off the floor', kind: 'press' },
    ],
  },
  snowBladeOff: {
    name: 'Take the snow blade off',
    steps: [
      { id: 'strap', text: 'Let the blade down and unhook the lift strap from the winch', kind: 'press' },
      { id: 'pin', text: 'Knock the hinge pin out and slide the push frame off', kind: 'hold', need: 1, tool: 'hammer' },
      { id: 'plate', text: 'Unbolt the mount plate and stand it all in the corner', kind: 'hold', need: 0.8, tool: 'socket set' },
    ],
  },
  chain: {
    name: 'Adjust and oil the chain',
    steps: [
      { id: 'guard', text: 'Take the chainguard off', kind: 'press', tool: 'spanner' }, // its bolts (#1466)
      { id: 'look', text: 'Lift the chain off the back sprocket and hold it up: see how far it has stretched', kind: 'press', inspect: true },
      { id: 'axle', text: 'Slacken the rear axle nuts', kind: 'hold', need: 0.9, tool: 'socket set' },
      { id: 'adjust', text: 'Draw the axle back to take the slack out: a finger of play, not bar tight', kind: 'hold', need: 0.7, limit: 1.5, tool: 'spanner' }, // on the adjusters
      { id: 'oil', text: 'Oil the chain as you turn the wheel: a little, not a lot', kind: 'hold', need: 0.8, limit: 1.6 },
      { id: 'tight', text: 'Do the axle nuts up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'socket set' },
      { id: 'on', text: 'Chainguard back on', kind: 'press', tool: 'spanner' },
    ],
  },
  // The two the toolbox could only bodge (#251): its squirt of oil and its spare belt leave a little of the fault until these are done.
  cable: {
    name: 'Free and oil the throttle cable',
    steps: [
      { id: 'bars', text: 'Undo the cable at the throttle lever', kind: 'press', tool: 'pliers' }, // its nipple (#1466)
      { id: 'oil', text: 'Drip oil down the outer until it runs through: enough, not a flood', kind: 'hold', need: 1, limit: 2 },
      { id: 'snap', text: 'Open the throttle and let go: see if it snaps back', kind: 'press', inspect: true },
      { id: 'play', text: 'Set the free play at the lever: a little, not none', kind: 'hold', need: 0.6, limit: 1.3, tool: 'spanner' }, // the adjuster's locknut
    ],
  },
  newBelt: {
    name: 'Change the drive belt',
    steps: [
      { id: 'cover', text: 'Undo the bolts and take the belt cover off', kind: 'hold', need: 0.9, tool: 'socket set' }, // its ring of small bolts (#1466)
      { id: 'look', text: 'Work the old belt off the pulleys and look it over', kind: 'press', inspect: true },
      { id: 'fit', text: 'Fit a new belt from the shelf round the pulleys', kind: 'press', part: 'belt' },
      { id: 'on', text: 'Cover back on and do its bolts up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'socket set' },
    ],
  },
  // The next two are only done as part of a service (workshop/service.ts), so they are not in JOB_KINDS.
  filter: {
    name: 'Clean the air filter',
    steps: [
      { id: 'lid', text: 'Take the airbox lid off', kind: 'press' },
      { id: 'look', text: 'Lift the filter out and hold it up to the light', kind: 'press', inspect: true },
      { id: 'out', text: 'Wash the muck out of it', kind: 'hold', need: 0.9 }, // a foam filter (#1462): washed and oiled, as the manual says; by hand, at the parts washer
      { id: 'blow', text: 'Squeeze it dry and work the filter oil in: a light coat, not dripping', kind: 'hold', need: 1, limit: 2 },
      { id: 'in', text: 'Seat it back in the box', kind: 'press' },
      { id: 'close', text: 'Lid on', kind: 'press' },
    ],
  },
  belt: {
    name: 'Check the drive belt',
    steps: [
      { id: 'cover', text: 'Take the belt cover off', kind: 'press', tool: 'socket set' }, // its ring of small bolts (#1466)
      { id: 'look', text: 'Look along the belt for cracks and glazing', kind: 'press' },
      { id: 'dust', text: 'Brush the dust out of the pulleys', kind: 'hold', need: 0.9 },
      { id: 'tension', text: 'Set the tension: a thumb of give, not tight', kind: 'hold', need: 0.7, limit: 1.5 },
      { id: 'on', text: 'Cover back on', kind: 'press', tool: 'socket set' },
    ],
  },
  valves: {
    name: 'Set the valve clearances',
    steps: [
      { id: 'cover', text: 'Take the rocker cover off', kind: 'press', tool: 'spanner' },
      // Turned over to the top first, both valves shut, so the gap read is the true one (#1464).
      { id: 'top', text: 'Turn it over by the crank nut until the piston is at the top, both valves shut', kind: 'hold', need: 0.8, tool: 'socket set' },
      { id: 'look', text: 'Slide the feeler gauge in under a rocker and feel how it sits', kind: 'press', inspect: true },
      { id: 'nut', text: 'Slacken the locknuts', kind: 'hold', need: 0.8, tool: 'spanner' },
      { id: 'gap', text: 'Turn the adjusters until the gauge just drags: not too wide, not too tight', kind: 'hold', need: 0.8, limit: 1.6, tool: 'screwdriver' },
      { id: 'lock', text: 'Hold the adjusters and do the locknuts up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'spanner' },
      { id: 'on', text: 'Rocker cover back on', kind: 'press', tool: 'spanner' },
    ],
  },
  boot: {
    name: 'Renew the intake boot',
    steps: [
      { id: 'air', text: 'Take the airbox off to get at the rubber boot', kind: 'press' },
      { id: 'look', text: 'Rev it a touch and spray water round the boot: see where it sucks', kind: 'press', inspect: true },
      { id: 'clips', text: 'Slacken the boot clips and pull the old boot off', kind: 'hold', need: 0.8 },
      { id: 'fit', text: 'Slide the new boot on and nip the clips up: snug, not tight', kind: 'hold', need: 0.7, limit: 1.5 },
      { id: 'on', text: 'Airbox back on', kind: 'press' },
    ],
  },
  exhaustJoint: {
    name: 'Seal the exhaust joint',
    steps: [
      // The slip joint where the pipe goes into the silencer, under its clamp (#1463): unclamped, pasted, pushed home and clamped.
      { id: 'cold', text: 'Start it cold and hold a rag over the exhaust joint: feel where it blows', kind: 'press', inspect: true },
      { id: 'clamp', text: 'Slacken the clamp and pull the joint apart', kind: 'hold', need: 0.8, tool: 'spanner' },
      { id: 'paste', text: 'Wire-brush both ends and smear exhaust paste round the pipe', kind: 'press' },
      { id: 'home', text: 'Push the joint home', kind: 'press' },
      { id: 'tight', text: 'Do the clamp up: snug, not tight', kind: 'hold', need: 0.7, limit: 1.5, tool: 'spanner' },
    ],
  },
  clutch: {
    name: 'Fit a new clutch plate',
    steps: [
      { id: 'drain', text: 'Drain the gearbox oil and take the side cover off', kind: 'press', tool: 'spanner' }, // the cover's bolts (#1466)
      { id: 'look', text: 'Pull the pressure plate off and measure the friction plates', kind: 'press', inspect: true },
      { id: 'out', text: 'Undo the springs evenly and lift the worn plates out', kind: 'hold', need: 0.9 },
      { id: 'fit', text: 'Soak the new plates in oil, stack them and tighten the springs evenly: firm, not tight', kind: 'hold', need: 0.8, limit: 1.6 },
      { id: 'on', text: 'Cover back on and the gearbox oil in', kind: 'press', tool: 'spanner' },
    ],
  },
  crash: {
    name: 'Mend the crash damage',
    steps: [
      { id: 'jack', text: 'Jack the front end up', kind: 'press' },
      { id: 'look', text: 'Spin each wheel and sight along the track rods', kind: 'press', inspect: true },
      // By hand (#1469): on the bent wheel, its nuts on the socket set, the track rod trued at the vice behind it.
      { id: 'off', text: 'Undo the nuts and take the bent wheel and rod off', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'true', text: 'Straighten the rod in the vice, or fit a straight rim: firm, not forced', kind: 'hold', need: 1.2, limit: 2.4 },
      { id: 'on', text: 'Put the wheel and rod back on', kind: 'press' },
      { id: 'tight', text: 'Do the nuts up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'socket set' },
    ],
  },
  plasticTie: {
    // There are no new plastics to buy (#144): the crack is held with cable ties, and they stay on.
    name: 'Cable-tie the cracked plastic',
    steps: [
      { id: 'look', text: 'Look the crack over', kind: 'press', inspect: true },
      { id: 'drill', text: 'Drill a hole either side of the crack for each tie: steady, not forced', kind: 'hold', need: 0.8, limit: 1.6 },
      { id: 'ties', text: 'Thread the cable ties through and pull them tight: tight, not snapped', kind: 'hold', need: 0.6, limit: 1.3 },
      { id: 'trim', text: 'Snip the tails off with the pliers', kind: 'press', tool: 'pliers' },
    ],
  },
  topEnd: {
    name: 'Rebuild the top end',
    steps: [
      // By hand (#1464): as the big-bore kit's, with a new piston from the shelf and the old one held up to look at.
      { id: 'head', text: 'Crack the head nuts a little at a time, across the corners, and lift the head off', kind: 'hold', need: 1, tool: 'socket set' },
      { id: 'barrel', text: 'Ease the barrel up off the piston', kind: 'hold', need: 0.8 },
      { id: 'look', text: 'Look at the piston and the bore', kind: 'press', inspect: true },
      { id: 'piston', text: 'Take the new piston and rings off the shelf and fit them', kind: 'press', part: 'piston' },
      { id: 'refit', text: 'Ease the barrel down over the rings: gently', kind: 'hold', need: 1.1, limit: 2.2 },
      { id: 'tight', text: 'Do the head nuts up evenly, across the corners: snug, not tight', kind: 'hold', need: 0.8, limit: 1.6, tool: 'socket set' },
    ],
  },
  // Engine swaps (vehicle/engineSwap.ts), in the bench menu's engine group.
  pull: {
    name: 'Take the engine out',
    steps: [
      { id: 'drain', text: 'Drain the oil and the fuel line, and disconnect the cables', kind: 'press' },
      // By hand (#1465): the exhaust undone at its joint before the mounts, each with its own tool.
      { id: 'exhaust', text: 'Undo the exhaust at its joint', kind: 'hold', need: 0.8, tool: 'spanner' },
      { id: 'bolts', text: 'Undo the engine mounts', kind: 'hold', need: 1.2, tool: 'socket set' },
      { id: 'hoist', text: 'Hook the hoist on and lift it clear: slowly, so it does not swing', kind: 'hold', need: 1, limit: 2.2 },
      { id: 'stand', text: 'Stand it on the floor by the parts rack', kind: 'press' },
    ],
  },
  swap: {
    name: 'Fit the spare engine',
    steps: [
      { id: 'clear', text: 'Clear the bay and wheel the hoist over the frame', kind: 'press' },
      { id: 'lower', text: 'Lower the engine into the frame: slowly, so it does not knock the paint', kind: 'hold', need: 1, limit: 2.2 },
      { id: 'mounts', text: 'Bolt it to the mounts, snug and even', kind: 'hold', need: 1.1, limit: 2.2, tool: 'socket set' },
      { id: 'hook', text: 'Connect the cables, the fuel line and the exhaust: the clamp snug, not tight', kind: 'hold', need: 0.9, limit: 1.8, tool: 'spanner' }, // its clamp can strip by hand (#1465)
      { id: 'fill', text: 'Fill it with oil and check the lot over', kind: 'press' },
    ],
  },
  // The barn find's own jobs (vehicle/barnFind.ts): only the rusty quad has them.
  tarp: {
    name: 'Take the tarp off',
    steps: [
      { id: 'ropes', text: 'Untie the old ropes', kind: 'press' },
      { id: 'drag', text: 'Drag the tarp off, and mind the dust', kind: 'hold', need: 1.2 },
      { id: 'fold', text: 'Fold it up out of the way', kind: 'press' },
    ],
  },
  fuel: {
    name: 'Drain the varnished fuel',
    steps: [
      { id: 'tray', text: 'Put a can under the drain', kind: 'press' },
      { id: 'drain', text: 'Open the drain: let the brown varnish run out', kind: 'hold', need: 1.5, tool: 'screwdriver' },
      { id: 'flush', text: 'Flush it through: not too much', kind: 'hold', need: 0.6, limit: 1.4 },
      { id: 'shut', text: 'Close the drain and refit the pipe', kind: 'press', tool: 'screwdriver' },
    ],
  },
  brake: {
    name: 'Free the seized brake',
    steps: [
      // By hand (#1467): jacked and the wheel off to get at it, and greased once it is free, before the wheel goes back.
      { id: 'jack', text: 'Jack it up', kind: 'press' },
      { id: 'off', text: 'Take the wheel off to get at the brake', kind: 'hold', need: 0.9, tool: 'socket set' },
      { id: 'soak', text: 'Soak the caliper in penetrating oil', kind: 'press' },
      { id: 'wait', text: 'Leave it to soak a minute, then tap it with the hammer', kind: 'press' },
      { id: 'work', text: 'Work the caliper free with the spanner: firm, not forced', kind: 'hold', need: 0.9, limit: 1.8 },
      { id: 'grease', text: 'Grease it where it slides', kind: 'press' },
      { id: 'on', text: 'Put the wheel back on', kind: 'hold', need: 0.9, tool: 'socket set' },
      { id: 'lever', text: 'Squeeze the lever: it moves', kind: 'press' },
    ],
  },
  // The old bike's own (vehicle/barnFind.ts CLASSIC_JOBS).
  points: {
    name: 'Clean and gap the points',
    steps: [
      { id: 'cover', text: 'Undo its screws and take the magneto cover off', kind: 'press', tool: 'screwdriver' },
      { id: 'file', text: 'Rub the pitted contacts clean with a points file', kind: 'hold', need: 1 },
      { id: 'gap', text: 'Set the gap with the feeler gauge: a hair under the thickness of a cigarette card', kind: 'hold', need: 0.7, limit: 1.4 },
      { id: 'refit', text: 'Put the cover back and do its screws up', kind: 'press', tool: 'screwdriver' },
    ],
  },
  kick: {
    name: 'Free the seized kickstart',
    steps: [
      // By hand (#1469): the clutch cover the shaft comes through (the old bike's primary cover) off and back on with the 10 mm spanner, and the shaft greased once free.
      { id: 'cover', text: 'Undo its bolts and take the clutch cover off', kind: 'press', tool: 'spanner' },
      { id: 'oil', text: 'Soak the kickstart shaft in penetrating oil', kind: 'press' },
      { id: 'tap', text: 'Tap the crank with the hammer, then leave it a minute', kind: 'press' },
      { id: 'work', text: 'Work the pedal back and forth: firm, not forced', kind: 'hold', need: 0.9, limit: 1.8 },
      { id: 'grease', text: 'Grease the shaft where it goes through the cover', kind: 'press' },
      { id: 'refit', text: 'Put the cover back and do its bolts up: snug, not tight', kind: 'hold', need: 0.6, limit: 1.3, tool: 'spanner' },
      { id: 'kick', text: 'Give it a slow kick through: it turns', kind: 'press' },
    ],
  },
  // By hand (#1468): the seat off or the bonnet up, the black (negative) terminal off first and on last, so a spanner touching the frame
  // can't short the red, each with the 10 mm spanner, and the hold-down's bolt (a quad's rubber strap comes off with the battery).
  chargeOn: {
    name: 'Take the battery out',
    steps: [
      { id: 'seat', text: 'Lift the seat off', kind: 'press' },
      { id: 'black', text: 'Undo the black terminal first', kind: 'hold', need: 0.5, tool: 'spanner' },
      { id: 'red', text: 'Then undo the red terminal', kind: 'hold', need: 0.5, tool: 'spanner' },
      { id: 'holdDown', text: 'Undo the hold-down over it', kind: 'hold', need: 0.5, tool: 'spanner' },
      { id: 'lift', text: 'Lift the battery out: it is heavy', kind: 'press' },
    ],
  },
  chargeOff: {
    name: 'Fit the battery you are carrying',
    steps: [
      { id: 'open', text: 'Lift the seat off', kind: 'press' },
      { id: 'drop', text: 'Lower the battery into its tray', kind: 'press' },
      { id: 'holdDown', text: 'Do the hold-down up over it: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool: 'spanner' },
      { id: 'red', text: 'Do the red terminal up first: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool: 'spanner' },
      { id: 'black', text: 'Then the black terminal, last: snug, not tight', kind: 'hold', need: 0.5, limit: 1.2, tool: 'spanner' },
      { id: 'seat', text: 'Seat back on', kind: 'press' },
    ],
  },
};

/**
 * Whether job `kind` can be done with the engine running (#2122): the `running` mark on its entry, set only on the idle, the mixture, the
 * throttle stop and the tyres, each way (tuneSteps.ts). The bench's menu, the toolbox's parts and a job by hand's stop rule all read it.
 */
export function withEngineRunning(kind: string): boolean {
  return JOBS[kind]?.running === true;
}

/** What a job without the mark says on a running vehicle, on its part and on its bench row (#2122). */
export function offFirst(label: string): string {
  return `switch the ${label} off first`;
}

// The last row of the list is the charger, and says either 'chargeOn' or 'chargeOff' depending on where this quad's battery is (bench.js kindsFor).
export const ENGINE_JOB_KINDS = ['pull', 'swap']; // listed under the engine with the shed kit's jobs (benchMenu.js); the bench decides when they can be done (they need the shelf)

export const JOB_KINDS = ['plug', 'carb', 'tyre', 'oil', 'sump', 'packing', 'coolant', 'bore', 'mounts', 'topEnd', 'chain', 'valves', 'boot', 'exhaustJoint', 'clutch', 'crash', 'newTyres', 'spotlamps', 'snorkel', 'electrics', 'plasticTie', 'cable', 'newBelt'];

/**
 * The bench job that puts each fault right for good, for every fault the toolbox can only bodge (#251): its rough fix leaves a little
 * behind until the bench, so a fault missing here would stay bodged for ever. `tests/benchFixes.test.js` checks every one is listed and clears it.
 */
export const BENCH_FIX: Record<string, string | undefined> = { puncture: 'tyre', belt: 'newBelt', cable: 'cable', carb: 'carb', mounts: 'mounts', chain: 'chain', valves: 'valves' };

/** What each reading means, the way Amy would say it. Order is the order Jess can be wrong in. */
export const PLUG_KINDS = ['healthy', 'rich', 'lean', 'oily', 'worn'];

const PLUG_LOOKS: Record<string, string> = {
  healthy: 'a pale tan, clean and dry',
  rich: 'black and sooty',
  lean: 'white and blistered',
  oily: 'wet and oily, black on the thread',
  worn: 'tan, but the electrode is worn round',
};

/**
 * Reads the old plug from how the engine has been running. `mixture` is where it last ran (it keeps
 * its last value switched off). An oil-wet plug is a worn or over-oiled two-stroke; black soot is rich;
 * white is lean; a worn four-stroke shows in the electrode. Returns { kind, look }.
 */
export function readPlug(engine: PlugEngine, P: Pick<BenchParams, 'plugOilyWear' | 'plugRichFouling' | 'plugLean' | 'plugWornWear'> = DEFAULT_BENCH_PARAMS): { kind: string, look: string } {
  const twoStroke = engine.params.strokes === 2;
  let kind = 'healthy';
  if (twoStroke && (engine.wear >= P.plugOilyWear || engine.oilRich >= 0.3)) kind = 'oily';
  else if (engine.fouling >= P.plugRichFouling || engine.rich >= 0.2) kind = 'rich';
  else if (engine.mixture <= -P.plugLean) kind = 'lean';
  else if (!twoStroke && engine.wear >= P.plugWornWear) kind = 'worn';
  return { kind, look: PLUG_LOOKS[kind] };
}

/** How slack the chain is, for the toast: you work out what it needs. */
export function chainLook(faults: Pick<JobFaults, 'started' | 'levels' | 'chainDryness'>): string {
  const level = faults.started.chain ? faults.levels.chain : 0;
  const dry = faults.chainDryness > 0.6 ? ' and bone dry' : '';
  if (level < 0.2) return `snug${dry}`;
  if (level < 0.5) return `a bit loose${dry}`;
  if (level < 0.8) return `hanging slack${dry}`;
  return `drooping nearly off the sprocket${dry}`;
}

/** What the old drive belt looks like off the pulleys, for the toast: how glazed and worn it was. */
export function beltLook(faults: Pick<JobFaults, 'started' | 'levels'>): string {
  const l = faults.started.belt ? faults.levels.belt : 0;
  if (l < 0.1) return 'square edges and dull sides: it had plenty of life left';
  if (l < 0.4) return 'the sides are going shiny: it had started to glaze';
  if (l < 0.75) return 'glazed hard and frayed at the edges: it was slipping';
  return 'glazed like glass and cracked across the teeth: it was worn out';
}

/** What the throttle does when you let it go, for the toast: whether the oil got through. */
export function cableLook(job: Pick<FinishedJob, 'outcome'>): string {
  const oil = job.outcome('oil');
  if (oil === 'short') return 'it creeps back: the oil has not got all the way through';
  if (oil === 'over') return 'it snaps back, but oil is running out of the bottom and down the frame';
  return 'it snaps back shut';
}

/** What the clutch plates look like, for the toast. */
export function clutchLook(faults: Pick<JobFaults, 'clutchWear'>): string {
  const l = faults.clutchWear;
  if (l < 0.1) return 'plenty of friction material left: the clutch is sound';
  if (l < 0.4) return 'the plates are glazed and a little thin: it has been slipped a lot';
  if (l < 0.75) return 'burnt and thin, with a blue tinge: it is slipping under power';
  return 'down to the rivets and badly burnt: it will hardly drive at all';
}

/** What the water spray says about the intake boot, for the toast: where it gets sucked in tells you what it needs. */
export function bootLook(faults: Pick<JobFaults, 'airLeak'>): string {
  const l = faults.airLeak;
  if (l < 0.1) return 'no change in the revs wherever you spray: sound';
  if (l < 0.4) return 'a faint hiss, and the revs lift as the water is sucked in at the split: a small crack';
  if (l < 0.75) return 'the revs jump where you spray the boot: it is split along the fold';
  return 'sucked in with a gulp and the engine nearly stalls: the boot is split right open';
}

/** What the rag over the joint says about the exhaust blow, for the toast: where and how hard it puffs tells you the gasket or the nuts. */
export function exhaustJointLook(faults: Pick<JobFaults, 'exhaustBlow'>): string {
  const l = faults.exhaustBlow;
  if (l < 0.1) return 'no puff past the rag: the joint is tight';
  if (l < 0.4) return 'a faint tick and a little soot at the joint: the clamp has worked loose';
  if (l < 0.75) return 'a puff at every beat and black soot round the joint: the paste in it has burnt out';
  return 'blowing hard through a gap in the joint, stained black all round: it has worked half apart';
}

/** What the feeler gauge says about the valve clearance, for the toast: you work out what it needs. */
export function valvesLook(faults: Pick<JobFaults, 'valveTight' | 'valveLoose'>): string {
  if (faults.valveTight > 0.2) return 'a hard squeeze: the clearance is too tight';
  if (faults.valveLoose < 0.2) return 'a snug sliding fit: right';
  if (faults.valveLoose < 0.6) return 'a loose fit: a bit wide';
  return 'rattling about: the clearance is far too wide';
}

const WHEEL_WORDS = ['front left', 'front right', 'rear left', 'rear right'];

/** Which wheel, in words (the first four are the usual layout; anything else is just a number). */
export function wheelWords(faults: Pick<JobFaults, 'wheelSides'>, i: number): string {
  if (!faults.wheelSides) return WHEEL_WORDS[i] ?? `wheel ${i + 1}`;
  const w = faults.wheelSides[i];
  return w ? `${w.front ? 'front' : 'rear'} ${w.side > 0 ? 'left' : 'right'}` : `wheel ${i + 1}`;
}

/** What spinning the wheels and sighting along the rods shows, for the toast: you work out what it needs. */
export function crashLook(faults: Pick<JobFaults, 'started' | 'wheelSides' | 'rodWheel' | 'rimWheel'>): string {
  const bits: string[] = [];
  if (faults.started.rod) bits.push(`the ${wheelWords(faults, faults.rodWheel)} track rod is bent`);
  if (faults.started.rim) bits.push(`the ${wheelWords(faults, faults.rimWheel)} rim runs out of true`);
  return bits.length ? bits.join(', and ') : 'everything runs true';
}

/** What looking a cracked plastic over shows, for the toast. */
export function plasticLook(faults: Pick<JobFaults, 'started' | 'plasticPiece'>): string {
  if (!faults.started.plastic) return 'nothing is cracked';
  return `the ${PLASTIC_WORDS[faults.plasticPiece] ?? 'plastic'} has cracked right across, and there is no new one to be had`;
}

/** What the pulled-down barrel and piston look like, for the toast. */
export function scoringLook(engine: Pick<TopEndEngine, 'seized' | 'scuff'>, P: Pick<BenchParams, 'topEndDeepScuff'> = DEFAULT_BENCH_PARAMS): string {
  return readScoring(engine, P).look;
}

/** What the plug looks like, for the toast: just the colour, you work out what it means. */
export function plugCondition(engine: PlugEngine, P: BenchParams = DEFAULT_BENCH_PARAMS): string {
  return readPlug(engine, P).look;
}

/**
 * One job in progress. `press()` for a press step, `startHold()` and `releaseHold()`
 * (with `update(dt)` while held) for a hold. Each returns the events it caused:
 * { type: 'step', index }, { type: 'flaw', step, how: 'short' | 'over' } and { type: 'done' }.
 */
/** How a hold with a window goes let go `held` seconds in: short of `need` it is short, at `limit` or past it over, between good (#2187: the meter's band is this). */
export type HoldOutcome = 'short' | 'good' | 'over';
export function holdOutcome(held: number, need: number, limit: number): HoldOutcome {
  if (held < need) return 'short';
  return limit && held >= limit ? 'over' : 'good';
}

export class BenchJob implements FinishedJob {
  declare spares: JobShelf | null;
  declare tyres: TyreJob | null;
  declare kind: string;
  declare def: JobDef;
  declare params: BenchParams;
  declare index: number;
  declare holding: boolean;
  declare held: number;
  declare flaws: Flaw[];
  declare done: boolean;
  declare turner: Turner | null;
  declare clicks: number;
  declare against: number;
  /** The other way asked for (Shift held with E, #2186), read as a hold begins. */
  declare reverse: boolean;
  /** The way the hold under way turns a setting, +1 or -1, or 0 with none (#2186). */
  declare turnWay: number;
  /** The hold under way has come to a jet or a spring there is no more of: nothing more turns until it is let go (#2186). */
  declare ended: boolean;
  /** The step under way has turned its setting at least a click: walking away from it then is done with it (#2186). */
  declare turned: boolean;
  /** Letting go ends the turn step, as before #2186: the foot pump or a thumb at a valve outside any job (tyreValves.ts, #2121). */
  declare letGoEnds: boolean;
  declare slowBy: number; // how many times slower than real time the hold's seconds come in (the foot pump's), so a tap is timed in real ones
  /** Done by hand in the yard, so left rough until the bench (set by whoever starts it: workshop.ts, handJobHost.ts). */
  declare rough?: boolean;
  /** One of a full service's jobs (bench.ts). */
  declare service?: boolean;

  constructor(kind: string, params: BenchParams = DEFAULT_BENCH_PARAMS, spares: JobShelf | null = null, tyres: TyreJob | null = null) {
    this.spares = spares; // the shelf: a step with a `part` uses one up (spares.js)
    this.tyres = tyres; // for the new tyres job: { part, count, axle } from tyreJobFor
    this.kind = kind;
    this.def = JOBS[kind];
    this.params = params;
    this.index = 0;
    this.holding = false;
    this.held = 0;
    this.flaws = []; // { step: id, how: 'short' | 'over' }
    this.done = false;
    // A `turn` step (#1470): a setting moved a click at a time while E is held. `turner.click(stepId)` moves it one and says 'moved', or
    // 'stop' at the end of its travel (held on there, it is forced), or 'end' where going on does no harm (a tyre let right down). With
    // no turner (the menu, a girl) one click does it.
    this.turner = null;
    this.clicks = 0;
    this.against = 0;
    this.reverse = false;
    this.turnWay = 0;
    this.ended = false;
    this.turned = false;
    this.letGoEnds = false;
    this.slowBy = 1;
  }

  /** The way a turn step's setting goes on the hold under way, or on the next: the job's own (TUNE_WAYS), turned round by `reverse`. */
  get way(): number {
    if (this.holding && this.turnWay) return this.turnWay;
    return (TUNE_WAYS[this.kind]?.dir ?? 1) * (this.reverse ? -1 : 1);
  }

  /** Whether the step under way is a turn step that waits for you to say it is done (#2186); with no turner (the menu, a girl) it never waits. */
  get waiting(): boolean {
    return !!this.step?.untilDone && !!this.turner && !this.letGoEnds;
  }

  /** The step's words: a turn step's the way it goes now (#2186), or its own. */
  get stepText(): string {
    const s = this.stepNow;
    return (this.way > 0 ? s.up : s.down) ?? s.text;
  }

  get step(): StepDef | null {
    return this.done ? null : this.def.steps[this.index];
  }

  /** The step under way, which a hold or a turn is on: there while one is held. */
  get stepNow(): StepDef {
    return needs(this.step, 'the step under way');
  }

  get needSeconds(): number {
    return this.step?.need ? this.step.need * this.params.holdScale : 0;
  }

  get limitSeconds(): number {
    return this.step?.limit ? this.step.limit * this.params.holdScale : 0;
  }

  /** 0..1 of the way to the end of a hold's window (or of the hold, with no window). */
  get progress(): number {
    if (!this.holding) return 0;
    const end = this.limitSeconds || this.needSeconds;
    return Math.min(1, this.held / end);
  }

  get botched(): boolean {
    return this.flaws.length > 0;
  }

  advance(events: JobEvent[]): void {
    this.holding = false;
    this.held = 0;
    this.turned = false;
    this.index++;
    if (this.index >= this.def.steps.length) {
      this.done = true;
      events.push({ type: 'done' });
    } else events.push({ type: 'step', index: this.index });
  }

  /** A press on the step. `fetched`: its part came off the shelf already, into your hands for a job by hand (#2189), so none is taken here. */
  press(fetched = false): JobEvent[] {
    const events: JobEvent[] = [];
    const tyreStep = this.step?.part === TYRES_PART ? this.tyres : null;
    const part = tyreStep ? tyreStep.part : this.step?.part;
    if (part && this.spares && !fetched) {
      const need = tyreStep ? tyreStep.count : 1;
      if (this.spares.count(part) < need) return [{ type: 'noPart', part }];
      for (let i = 0; i < need; i++) this.spares.take(part);
    }
    if (this.step?.kind === 'press') this.advance(events);
    return events;
  }

  startHold(): JobEvent[] {
    if (this.step?.kind === 'hold' || this.step?.kind === 'turn') {
      this.turnWay = 0;
      const way = this.way;
      this.holding = true;
      this.held = 0;
      this.clicks = 0;
      this.against = 0;
      this.ended = false;
      this.turnWay = way;
    }
    return [];
  }

  /** One frame of a turn step held (#1470): a click each `each` seconds until the setting can go no further. */
  turnOn(dt: number, events: JobEvent[]): JobEvent[] {
    const step = this.stepNow;
    this.held += dt;
    if (this.against > 0) {
      this.against += dt;
      if (this.against < this.params.turnForce * this.params.holdScale) return events;
      this.flaws.push({ step: step.id, how: 'over' });
      events.push({ type: 'flaw', step: step.id, how: 'over' });
      this.advance(events);
      return events;
    }
    const each = (step.each ?? 0.35) * this.params.holdScale * (this.turner?.pace?.(step.id) ?? 1); // a car's tyre's stroke comes quicker (#2183)
    while (this.holding && !this.ended && this.held >= (this.clicks + 1) * each) {
      const r = this.turner ? this.turner.click(step.id, this.turnWay || this.way) : this.clicks < 1 ? 'moved' : 'end';
      if (r === 'moved') {
        this.clicks++;
        this.turned = true;
        events.push({ type: 'click', step: step.id });
      } else if (r === 'stop') {
        this.against = 1e-6; // against the end: held on, it is forced
        events.push({ type: 'against', step: step.id });
      } else if (this.waiting) this.ended = true; // no more in the kit: it waits for the other way, or done (#2186)
      else this.advance(events);
      if (r !== 'moved') break;
    }
    return events;
  }

  update(dt: number): JobEvent[] {
    const events: JobEvent[] = [];
    if (!this.holding) return events;
    const step = this.stepNow;
    if (step.kind === 'turn') return this.turnOn(dt, events);
    this.held += dt;
    if (this.limitSeconds && holdOutcome(this.held, this.needSeconds, this.limitSeconds) === 'over') {
      this.flaws.push({ step: step.id, how: 'over' });
      events.push({ type: 'flaw', step: step.id, how: 'over' });
      this.advance(events);
    } else if (!this.limitSeconds && this.held >= this.needSeconds) this.advance(events);
    return events;
  }

  releaseHold(): JobEvent[] {
    const events: JobEvent[] = [];
    if (!this.holding) return events;
    const step = this.stepNow;
    if (step.kind === 'turn' && this.waiting) {
      // Let go, the setting stays where it is and the job stays on, to be listened to (#2186); a tap that turned nothing says it is done.
      const tap = this.clicks === 0 && this.held * this.slowBy < this.params.doneTap * this.params.holdScale; // in real seconds, on the foot pump too
      this.holding = false;
      this.held = 0;
      this.turnWay = 0;
      if (tap) this.advance(events);
      return events;
    }
    if (step.kind === 'turn') {
      this.advance(events); // let go where it is: a tap leaves it as it was
      return events;
    }
    if (this.limitSeconds) {
      if (holdOutcome(this.held, this.needSeconds, this.limitSeconds) === 'short') {
        this.flaws.push({ step: step.id, how: 'short' });
        events.push({ type: 'flaw', step: step.id, how: 'short' });
      }
      this.advance(events);
    } else {
      // No window: letting go early just means doing it again.
      this.holding = false;
      this.held = 0;
    }
    return events;
  }

  /**
   * "Done" said on a turn step that waits (#2186), as a tap of E does: the step is done where the setting is. `whole` (walked away from the
   * vehicle) ends the whole job as done there, any steps after it left as they are.
   */
  sayDone(whole = false): JobEvent[] {
    const events: JobEvent[] = [];
    if (!this.waiting || this.holding) return events;
    // Only settings are skipped (the other tyres): a step after it that puts something back (the jet's bowl, the clutch's cover, the stop's
    // locknut) is still to do, so walking off there says only this step is done and the job carries on.
    if (whole && this.def.steps.slice(this.index + 1).every((s) => s.kind === 'turn')) this.index = this.def.steps.length - 1;
    this.advance(events);
    return events;
  }

  /** How the last hold with a window went: 'short', 'over' or 'good'. */
  outcome(stepId: string): Flaw['how'] | 'good' {
    return this.flaws.find((f) => f.step === stepId)?.how ?? 'good';
  }
}

/**
 * What a finished job does to the quad. `target` is { engine, faults, fuel }. Returns a line for the toast.
 */
export function finishJob(job: FinishedJob, target: JobTarget, P: BenchParams = DEFAULT_BENCH_PARAMS): string {
  if (job.kind in SHED_JOBS) return finishShedJob(job, target, P);
  // A tuning job (#1470): its setting moved as it went, click by click (workshop.js turnerFor); the turner says where it ended up.
  if (job.kind in TUNE_JOBS) return job.turner?.done?.(job) ?? job.def.name;
  if (job.kind in FUEL_AIR_JOBS) return finishFuelAirJob(job, target, P); // the toolbox's fuel jobs (#1613)
  if (job.kind in ENGINE_YARD_JOBS) return finishEngineYardJob(job, target, P); // the toolbox's engine jobs (#1614)
  if (job.kind in KIT_YARD_JOBS) return finishKitYardJob(job, target, P); // the toolbox's kit jobs (#1615)
  const { engine, faults, fuel } = target;
  const botched = job.botched;
  if (job.kind === 'plug') {
    engine.wear = Math.max(0, engine.wear - P.plugWearRemoved);
    engine.fouling = botched ? P.plugLeftFouling : 0;
    return botched ? 'New plug in, but it is not seated right' : 'New plug in, and it fires first time';
  }
  if (job.kind === 'carb' && job.rough) {
    // Cleaned by hand in the yard (#1460): left rough until the bench, as the toolbox's clean always was.
    faults.fix('carb', { rough: true });
    if (botched) faults.leave('carb', P.botchedLevel);
    return botched ? 'Bowl back on, but it is still not right' : 'Gave the carb a clean where it stands: better, not perfect';
  }
  if (job.kind === 'carb') {
    faults.fix('carb');
    if (botched) faults.leave('carb', P.botchedLevel);
    return botched ? 'Carb back together, but it still is not quite right' : 'Carb is spotless';
  }
  if (job.kind === 'mounts') {
    faults.fix('mounts');
    if (botched) faults.leave('mounts', P.botchedLevel);
    if (job.outcome('tight') === 'stripped') return "New mounts in, but a bolt's thread stripped doing it up: the engine still rocks a bit"; // (#1465)
    return botched ? 'New mounts in, but one is crushed and the engine still rocks a bit' : 'New engine mounts in: it runs smoothly again';
  }
  if (job.kind === 'plugTyre') {
    // The plug kit's fix (#1459): rough, as it is in the field, but milder than a spare tube; its pump brings that tyre up.
    const wheel = faults.tyre;
    faults.fix('puncture', { rough: true, plug: true });
    if (wheel >= 0) target.tyres?.topUp(wheel);
    if (botched) faults.leave('puncture', P.botchedLevel);
    if (botched && wheel >= 0) faults.tyre = wheel; // the same tyre going soft
    return botched ? 'Plugged, but the plug is not seated and it is going soft' : 'Reamed the hole, pushed a tyre plug in and pumped it up: it holds, though the bench would do it better';
  }
  if (job.kind === 'tyre' && job.rough) {
    // A spare tube in the yard (#1459): left rough until the bench, as the toolbox's patch always was.
    const wheel = faults.tyre;
    faults.fix('puncture', { rough: true });
    if (wheel >= 0) target.tyres?.topUp(wheel);
    if (botched) faults.leave('puncture', P.botchedLevel);
    if (botched && wheel >= 0) faults.tyre = wheel;
    return botched ? 'Wheel is back on, but the tyre is not holding' : 'Put a spare inner tube in and pumped it up: it will do for now';
  }
  if (job.kind === 'tyre') {
    faults.fix('puncture');
    target.tyres?.level(target.tyres.tune.stockPsi); // pumped up to the pressure it should be: on the quads' scale, each wheel's own (#2183)
    if (botched) faults.leave('puncture', P.botchedLevel);
    return botched ? 'Wheel is back on, but the tyre is not holding' : 'Tyre patched, pumped and holding';
  }
  if (job.kind === 'newTyres') {
    if (job.tyres) target.tyres?.replace(job.tyres.axle); // the worn end gets new rubber
    target.tyres?.level(target.tyres.tune.stockPsi);
    if (botched) faults.leave('puncture', P.botchedLevel); // not seated on the bead: it goes soft
    return botched ? 'New tyres on, but one is not seated and it is going soft' : 'New tyres fitted, pumped and holding';
  }
  if (job.kind === 'packing') {
    engine.silencerBlown = botched ? P.packingBotched : 0;
    return botched ? 'Silencer packed, though it is not quite right and still a bit loud' : 'Silencer repacked: quiet again';
  }
  if (job.kind === 'coolant') {
    // The clip is the fix: nipped right the leak stops, too loose or too tight and some of it's left.
    const clip = job.outcome('clip') !== 'good';
    const short = job.outcome('pour') === 'short';
    if (clip) engine.coolantLeak *= P.coolantLeakLeft;
    else engine.coolantLeak = 0;
    engine.coolant = short ? P.coolantShort : 1;
    engine.thermostat = 0; // the new thermostat goes in while the system is drained
    engine.coolantPuddle = Math.min(engine.coolantPuddle, 0.3);
    if (clip) return 'Topped up, though the clip is not right and it will weep a bit still';
    return short ? 'Mended, though the coolant is a touch under the line' : 'Hose joint mended and coolant up to the line';
  }
  if (job.kind === 'sump') {
    const short = job.outcome('pour') === 'short';
    if (target.sump && target.sump.level > 1) {
      target.sump.level = 1;
      return 'Drained back to the top mark';
    }
    if (target.sump) target.sump.level = short ? Math.max(target.sump.level, P.sumpShort) : 1;
    return short ? 'Oil topped up, though it is a touch under the top mark' : 'Oil up to the top mark';
  }
  if (job.kind === 'bore') {
    fitBore(engine, botched ? P.boreBotchedFit : 1, P);
    if (job.outcome('fit') === 'over') return 'Kit fitted, but a ring snapped as it was forced in: it will not pull as it should'; // (#1464)
    return botched ? 'Kit fitted, but the head is not torqued evenly: it will not pull as it should' : 'Big-bore kit fitted: it should pull much harder, and run hotter';
  }
  if (job.kind === 'pull') {
    if (!target.pullEngine) throw new TypeError('pullEngine is missing');
    return target.pullEngine();
  }
  if (job.kind === 'swap') {
    // The engine let down or bolted down badly rocks on its mounts; the exhaust's clamp left slack or stripped leaves a blow at the joint (#1465).
    const rocks = job.outcome('lower') !== 'good' || job.outcome('mounts') !== 'good';
    if (!target.fitEngine) throw new TypeError('fitEngine is missing');
    const said = target.fitEngine(rocks ? 0.5 : 1);
    if (job.outcome('hook') === 'good') return said;
    target.faults?.leave('exhaustBlow', P.botchedLevel);
    return `${said}. The exhaust clamp is not right: it blows at the joint`;
  }
  if (job.kind === 'spotlamps') {
    // The aim is the fix to get right; the wiring done badly (terminals loose or crushed) is the same botch.
    const bad = botched || job.outcome('aim') !== 'good' || job.outcome('wire') !== 'good';
    needs(target.spotlamps, 'spotlamps').fit(bad ? P.spotBotchedAim : 1);
    return bad ? 'Spotlamps on, but they are not aimed true: they point low and off to one side. Nine switches them' : 'Spotlamps fitted and aimed down the field. Nine switches them';
  }
  if (job.kind === 'electrics') {
    // Bulbs and blades are swapped whole; only the horn's terminal can be overdone (the horn is then left as worn as it was).
    const motWear = needs(target.motWear, 'motWear');
    if (!botched && job.outcome('horn') === 'good') motWear.renew();
    else {
      const horn = motWear.horn;
      motWear.renew();
      motWear.horn = horn;
    }
    return motWear.horn > 0 ? 'New bulbs and blades, but the horn is still weak: the terminal is not right' : 'New bulbs, new blades and a horn that barks';
  }
  if (job.kind === 'snorkel') {
    // The joints are what leak: sealant or clamps done badly, or a botched job, is the same fault.
    const bad = botched || job.outcome('seal') !== 'good' || job.outcome('hose') !== 'good';
    needs(target.snorkel, 'snorkel').fit(bad ? P.snorkelBotchedSeal : 1);
    return bad ? 'Snorkel fitted, but a joint is not sealed: it will let some water in when it is deep' : 'Snorkel fitted and sealed: the ford is nothing now';
  }
  if (job.kind === 'snowBlade') {
    // The angle pin's nut is the fix: left loose, or done up so tight it cracks the bush, the pin rattles; so does a botched job.
    const sloppy = botched || job.outcome('pin') !== 'good' || job.outcome('plate') !== 'good'; // a stripped plate bolt rattles too (#1469)
    needs(target.snowBlade, 'snowBlade').fit(sloppy);
    return sloppy ? 'Snow blade on, but the angle pin is sloppy: it will rattle about' : 'Snow blade on, and the angle pin is tight';
  }
  if (job.kind === 'snowBladeOff') {
    needs(target.snowBlade, 'snowBlade').remove();
    return 'Snow blade off and stood in the corner';
  }
  if (job.kind === 'topEnd') {
    rebuildTopEnd(engine, botched, P);
    if (job.outcome('refit') === 'over') return 'Back together, but a ring snapped as the barrel was forced on: it will nip up again sooner. Run it in gently'; // (#1464)
    return botched ? 'Back together on a new piston, but the head is uneven: it will nip up again sooner. Run it in gently' : 'New piston and rings in, and it turns freely. Run it in gently for a few minutes';
  }
  if (job.rough && (job.kind === 'chain' || job.kind === 'newBelt' || job.kind === 'cable')) {
    // The drive's jobs by hand in the yard (#1466): left rough until the bench, as the toolbox's bodges always were.
    const fault = job.kind === 'newBelt' ? 'belt' : job.kind;
    faults.fix(fault, { rough: true });
    if (botched) faults.leave(fault, P.botchedLevel);
    if (botched) return job.kind === 'chain' ? 'Chain back on, but the slack is not right' : job.kind === 'cable' ? 'Cable back on, but the throttle is still slow to come back' : 'Spare belt on, but the cover is not bolted down right';
    return job.kind === 'chain' ? 'Adjusted and oiled the chain where it stands: it will do until the bench' : job.kind === 'cable' ? 'Freed and oiled the cable where it stands: better, but not right' : 'Swapped in a spare belt where it stands: it grips a bit better';
  }
  if (job.kind === 'chain') {
    // Adjusting it is the fix; the oil and the nuts only make it last. Done badly (or the nuts left loose) some of the slack comes back.
    const stripped = job.outcome('tight') === 'stripped'; // an axle nut's thread stripped by hand (#1466): the axle creeps and the slack comes back
    const adjust = job.outcome('adjust') !== 'good' || job.outcome('tight') === 'short' || stripped;
    faults.fix('chain');
    if (adjust) faults.leave('chain', P.chainBotched);
    faults.kept.chainLube = job.outcome('oil') === 'good' ? 1 : P.chainOilShort;
    if (stripped) return "Chain adjusted, but an axle nut's thread stripped: the slack is not right and will creep back";
    if (adjust) return 'Chain back on, but the slack is not right and it will stretch again soon';
    return job.outcome('oil') === 'good' ? 'Chain adjusted and oiled: it runs quietly' : 'Chain adjusted, though it is a touch dry';
  }
  if (job.kind === 'clutch') {
    // New plates are the fix; springs done up unevenly or too hard leave it dragging or slipping a little.
    const bad = botched || job.outcome('fit') !== 'good';
    faults.fix('clutch');
    if (bad) faults.leave('clutch', P.botchedLevel);
    return bad ? 'New clutch plate in, but the springs are not even and it still slips a little' : 'New clutch plate in: it bites cleanly and holds under power';
  }
  if (job.kind === 'boot') {
    // A new boot is the fix; clips left slack, or done up too hard on the old rubber, leave a small leak.
    const bad = botched || job.outcome('fit') !== 'good';
    faults.fix('leak');
    if (bad) faults.leave('leak', P.botchedLevel);
    return bad ? 'New boot on, but the clips are not right and there is a faint hiss left' : 'New intake boot on: the idle is steady again and the popping has stopped';
  }
  if (job.kind === 'exhaustJoint') {
    // The joint pasted and the clamp done up snug is the fix (#1463); the clamp left slack, or pulled up so hard it strips, leaves a small blow.
    const bad = botched || job.outcome('tight') !== 'good';
    faults.fix('exhaustBlow');
    if (bad) faults.leave('exhaustBlow', P.botchedLevel);
    return bad ? 'Joint pasted, but the clamp is not right and it still ticks a little when cold' : 'Joint pasted and clamped: it runs quietly from cold';
  }
  if (job.kind === 'valves') {
    // Setting the gap is the fix. Too little turn of the screws leaves it wide, too much leaves it tight; a locknut left slack lets it creep back wide.
    const gap = job.outcome('gap');
    faults.fix('valves');
    if (gap === 'over') {
      faults.leave('valves', P.valvesBotchedLevel);
      faults.kept.valveTight = true;
      return 'Cover back on, but the adjusters are turned too far: the valves are tight and it will start hard when it is hot and lack power';
    }
    if (gap !== 'good' || job.outcome('lock') === 'short' || job.outcome('lock') === 'stripped') { // a stripped locknut lets it creep back (#1464)
      faults.leave('valves', P.valvesBotchedLevel);
      return 'Cover back on, but the clearance is still a bit wide and it will keep ticking';
    }
    return 'Valve clearances set: the tick has gone';
  }
  if (job.kind === 'crash') {
    // Truing the metal is the fix. Too little work leaves it a bit out, too much (forced) leaves it that way too; loose nuts let it creep back.
    const bent = ['rod', 'rim'].filter((k) => faults.has(k));
    const wrong = job.outcome('true') !== 'good' || job.outcome('tight') !== 'good'; // a nut short or stripped (#1469) lets it creep back
    for (const k of bent) faults.fix(k);
    if (wrong) for (const k of bent) faults.leave(k, P.crashBotched);
    if (!bent.length) return 'Nothing was bent, but everything is checked and tight';
    return wrong ? 'Back together, but it is not quite true and still pulls a little' : 'Straight again: it steers true and the wheel runs without a wobble';
  }
  if (job.kind === 'plasticTie') {
    // Always held, as a bodge: drilling too hard runs the crack on, pulling too hard snaps a tie, but the rest hold it all the same.
    const piece = faults.tiePlastic();
    if (piece < 0) return 'Nothing is cracked';
    const where = PLASTIC_WORDS[piece];
    if (job.outcome('drill') === 'over') return `The ${where} is held with cable ties, though the crack ran on a bit under the drill`;
    if (job.outcome('ties') === 'over') return `The ${where} is held with cable ties, though one snapped pulling it tight`;
    if (job.outcome('ties') === 'short') return `The ${where} is held with cable ties, though they could be tighter: it still moves a little`;
    return `The ${where} is held with cable ties. It is not pretty, but it will not come apart`;
  }
  if (job.kind === 'filter') {
    // In the yard (#1613) it is only knocked out by hand, with no washer or filter oil out there: better, not clean, until the bench.
    if (job.rough) {
      if (target.filter) target.filter.clog = Math.min(target.filter.clog, P.filterYard);
      return 'Knocked the worst of the muck out of the air filter: it wants washing and oiling at the bench';
    }
    // Washing it is the fix; oiled too lightly it lets some dust by, too heavily it drips and chokes it (#1462: a foam filter).
    const blow = job.outcome('blow');
    if (target.filter) target.filter.clog = blow === 'good' ? 0 : Math.min(target.filter.clog, P.filterLeft);
    return blow === 'good' ? 'Air filter washed and oiled: you can see the light through it' : blow === 'short' ? 'Air filter washed, though it is dry in places and will let some dust by' : 'Air filter washed, though it is dripping with oil';
  }
  if (job.kind === 'belt') {
    // Setting the tension is the fix; wrong either way leaves a little slip.
    const bad = job.outcome('tension') !== 'good';
    faults.fix('belt');
    if (bad) faults.leave('belt', P.botchedLevel);
    return bad ? 'Belt back on, but the tension is not right and it will slip a little' : 'Belt checked, dusted and set: it grips properly';
  }
  if (job.kind === 'cable') {
    // Oil right through and a little free play is the fix; too little oil still drags, a flood or no play and it hangs a little.
    faults.fix('cable');
    if (botched) faults.leave('cable', P.botchedLevel);
    return botched ? 'Cable back on, but it is not right: the throttle is still slow to come back' : 'Throttle cable freed and oiled: it snaps shut every time';
  }
  if (job.kind === 'newBelt') {
    // The new belt is the fix; cover bolts left loose or pulled up too hard let it rattle and slip a little.
    faults.fix('belt');
    if (botched) faults.leave('belt', P.botchedLevel);
    return botched ? 'New belt on, but the cover is not bolted down right and it slips a little' : 'New drive belt on: it pulls cleanly with no slip';
  }
  if (job.kind === 'tarp') return 'The tarp is off, and the dust is everywhere';
  if (job.kind === 'fuel') {
    engine.fouling = botched ? P.plugLeftFouling : 0;
    // The old fuel is gone, oil and all: it has to be filled again (petrol, or the pre-mix can for a two-stroke).
    if (fuel?.drain) {
      fuel.drain();
      fuel.oil = 0;
    }
    return botched ? 'Drained, though the tank still smells of varnish. It needs fuel' : 'Tank drained and flushed. It needs fuel now';
  }
  if (job.kind === 'points' && botched) engine.fouling = Math.max(engine.fouling, P.plugLeftFouling); // a weak spark: it fouls the plug
  if (job.kind === 'points') return botched ? 'The points are cleaned, but the gap is a bit off. It will start and run a little rough' : 'Points clean and the gap set: a good fat spark';
  if (job.kind === 'kick') return botched ? 'The kickstart turns, though it is stiff' : 'The kickstart swings freely again';
  if (job.kind === 'brake') return botched ? 'The brake is free, but it is a bit stiff' : 'The brake is free and moves properly';
  if (job.kind === 'chargeOn') {
    target.batteryOut?.();
    return 'The battery is out and in your hands. The charger is on the bench; the quad is dead until it is back';
  }
  if (job.kind === 'chargeOff') {
    target.batteryIn?.();
    // A terminal done up too far (#1468): its thread stripped, it never grips the lead tight, as a furred one doesn't.
    const loose = ['red', 'black'].some((s) => job.outcome(s) !== 'good');
    if (loose) target.faults?.leave?.('terminals', P.botchedLevel);
    if (loose) return 'The battery is back in, but a terminal will not grip its lead tight: it is a poor contact';
    return engine.battery >= 0.9 ? 'The battery is back in, fully charged' : 'The battery is back in, though it is not fully charged';
  }
  const how = job.outcome('pour');
  needs(fuel, 'fuel').oil = how === 'short' ? P.oilShort : how === 'over' ? P.oilOver : P.oilGood;
  return how === 'short' ? 'Oil topped up, though it looks a bit light' : how === 'over' ? 'Oil topped up, with a good glug too much' : 'Oil topped up to 50:1';
}

/** Which jobs a quad can have done: the pre-mix oil is for the two-strokes, the sump's for the petrol four-strokes, the chain's for the chain-driven, the belt's for the belt-driven. */
export function jobAvailable(
  kind: string,
  engine: Pick<JobEngine, 'params' | 'batteryOut'> & Parameters<typeof canFitBore>[0] & Parameters<typeof canRebuildTopEnd>[0],
  P: BenchParams = DEFAULT_BENCH_PARAMS,
  chain: boolean | undefined = false,
  valves: boolean | undefined = engine.params.strokes !== 2,
  clutch: boolean | undefined = false,
  spots: FitKit | null | undefined = null,
  snorkel: FitKit | null | undefined = null,
  motWear: JobMotWear | null | undefined = null,
  blade: FitKit | null | undefined = null,
  belt: boolean | undefined = false,
): boolean {
  if (kind === 'newBelt') return !!belt; // only a belt-driven quad has a drive belt to change
  if (kind === 'bleed') return !!engine.params.compressionIgnition; // only a diesel's line fills with air (#1613)
  if (kind === 'water') return !engine.params.runsOnDiesel; // the petrol ones' sediment bowl (the bench checks for a tap and water in it)
  if (kind === 'electrics') return !!motWear;
  if (kind === 'snowBlade') return !!blade?.canFit && !blade.fitted;
  if (kind === 'snowBladeOff') return !!blade?.fitted;
  if (kind === 'snorkel') return !!snorkel?.canFit && !snorkel.fitted;
  if (kind === 'spotlamps') return !!spots?.canFit && !spots.fitted;
  if (kind === 'oil') return engine.params.strokes === 2;
  if (kind === 'packing') return engine.params.strokes === 2;
  if (kind === 'coolant') return !!engine.params.waterCooled;
  if (kind === 'bore') return canFitBore(engine);
  if (kind === 'pull' || kind === 'swap') return true; // (the bench checks the shelf and the quad)
  if (kind === 'topEnd') return canRebuildTopEnd(engine, P);
  if (kind === 'chain') return !!chain;
  if (kind === 'valves') return !!valves; // every four-stroke has them
  if (kind === 'clutch') return !!clutch; // only a manual quad has a clutch plate
  if (kind === 'boot') return hasBoot(engine.params); // a carb or a throttle body has one; a diesel has none (#258)
  if (kind === 'exhaustJoint') return true; // every engine has an exhaust, with a joint in it
  if (kind === 'carb') return hasCarb(engine.params); // a diesel or an injected engine has no carb to strip
  if (kind === 'plug') return !engine.params.compressionIgnition; // a diesel has glow plugs, not a plug to gap and clean
  if (kind === 'chargeOn') return !engine.batteryOut && !engine.params.noStarter; // a cord-only quad has no battery to take out
  if (kind === 'chargeOff') return !!engine.batteryOut;
  if (kind === 'newTyres') return true; // (the bench checks the tyres are worn)
  if (kind === 'tarp' || kind === 'fuel' || kind === 'brake' || kind === 'points' || kind === 'kick' || kind === 'filter' || kind === 'belt') return true; // the bench checks a filter or belt is fitted (service plans)
  if (kind === 'sump') return engine.params.strokes !== 2 && !engine.params.runsOnDiesel;
  return true;
}

/** The part a job uses up, if it uses one (the step that has a `part`). The new tyres job's is the tyre size of `tyres` (a vehicle's size and tyre set). */
export function jobPart(kind: string, size: string | null = null): string | null {
  const part = JOBS[kind]?.steps.find((s) => s.part)?.part ?? null;
  return part === TYRES_PART ? (size ? tyrePart(size) : null) : part;
}

/** What fitting new tyres to a vehicle takes: { part, count, axle }, its worn axle's tyres from the rack. Null if its tyres are not worn enough. */
export function tyreJobFor(tyres: Pick<JobTyres, 'wantsNew' | 'worstAxle' | 'axleWheels'> | null | undefined, size: string | null | undefined): TyreJob | null {
  if (!tyres || !size || !tyres.wantsNew) return null;
  const axle = tyres.worstAxle;
  return { part: tyrePart(size), count: tyres.axleWheels(axle).length, axle };
}

/**
 * What the bench could work on, in the order it offers them: what is parked in the small bay, what is parked in the big one, then the barn finds still
 * standing under their tarps (the one nearest `from` first). A find never keeps a vehicle in a bay from the bench, and the first is what opens.
 * `small` and `big` are the units that could be parked in each bay, `finds` the finds that still have work to do; each has `quad.position`.
 */
export function benchCandidates<U extends { quad: { position: Vector3 } }>({ bay, bay2, margin = 0, small = [], big = [], finds = [], from }: {
  bay?: Bay | null,
  bay2?: Bay | null,
  margin?: number,
  small?: readonly U[],
  big?: readonly U[],
  finds?: readonly U[],
  from: Vector3,
}): U[] {
  const parked = (b: Bay | null | undefined, units: readonly U[]) => (b ? units.find((u) => inBay(b, u.quad.position.x, u.quad.position.z, margin)) : undefined);
  const near = [...finds].sort((a, b) => a.quad.position.distanceTo(from) - b.quad.position.distanceTo(from));
  return [...new Set([parked(bay, small), parked(bay2, big), ...near].filter((u): u is U => Boolean(u)))];
}

/** Is a quad's middle inside the bay painted on the floor? */
export function inBay(bay: Bay, x: number, z: number, margin = 0): boolean {
  const c = Math.cos(bay.yaw ?? 0);
  const s = Math.sin(bay.yaw ?? 0);
  const dx = x - bay.x;
  const dz = z - bay.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= bay.halfX - margin && Math.abs(lz) <= bay.halfZ - margin;
}
