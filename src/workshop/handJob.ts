// Doing a job by hand (#220). A bench job's steps (benchJobs.js JOBS) are done with a tool, on a part of the vehicle, out of the menu: pull
// the plug cap off by hand, put the plug spanner on the plug and hold E to undo it. Each vehicle that has been converted carries a job spec:
// where each part is on its model, which fixings and sizes it uses, and for each job it has, what each step is done with and on. A job with
// no spec runs in the menu as it always has. Under the hand job is the same BenchJob, so its holds, windows, flaws and finishJob, the girls'
// bench help (#24) and the tests all drive the same steps. Pure logic: the game (handJobHost.ts) says which tool is in your hands and which
// part you are looking at, and this says what happens.

import { BenchJob, JOBS, TYRES_PART } from './benchJobs.ts';
import { ON_SHELF } from './spares.ts';
import { TOOL_BY_ID, TOOL_IDS } from '../items/toolKit.ts';
import { STOCK_KIND, TUNE_KINDS, TUNE_WAYS, VALVE_WHEELS, WHEEL_SAID } from './tuneSteps.ts';
import { type JobEvent, type JobFaults, type JobTyres, type StepDef } from './jobShapes.ts';
import { needs } from '../core/needs.ts';

/** A fixing: its size across the flats in mm (or the kind of screw head it has) and the tool that fits it. */
export interface Fixing {
  size?: number;
  screw?: string;
  tool: string;
}

/**
 * A part a job by hand works on: the named node on the model, its name, where it is in words and the fixing it is, if one. The rest say how
 * the game finds or moves it: `at` on a wheel, `loose` once the wheel is off, a `fixture` in the barn, `near` and `offset` for a marker,
 * `nudge` from its node, `pull` where its cap is stood, `spot` on the body, `inboard` behind the wheel, `crack` at the crack, `onHub` on the
 * wheel's own node, `tune` for an adjustment's, and `whole` for one taken hold of anywhere on it (a tarp, #2120).
 */
export interface HandPart {
  whole?: boolean;
  node: string;
  name: string;
  where?: string | null;
  fixing?: Fixing;
  at?: string;
  loose?: boolean;
  fixture?: boolean;
  offset?: number[];
  near?: string[];
  nudge?: number[];
  pull?: number[];
  spot?: number[];
  inboard?: boolean;
  crack?: boolean;
  onHub?: boolean;
  tune?: boolean;
}

/** Whether part `p`'s target is a spot on or by its node (a valve on its wheel, a marker, a carb screw nudged apart) rather than the node's own middle (proxySpot). */
export function isSpot(p: HandPart): boolean {
  return !p.whole && !!(p.inboard || p.crack || p.near || p.spot || p.at || p.nudge || p.offset);
}

/** A step by hand: what it is done `with` (a tool's id or HAND) and `on` (a part), and how it goes (see ENGINE_SPECS and the jobs below). */
export interface HandStep {
  with: string;
  on: string;
  off?: boolean;
  back?: boolean;
  early?: string;
  auto?: boolean;
  kit?: string;
  over?: string;
  strip?: string;
  text?: string;
  wait?: boolean;
  settle?: string;
  cool?: boolean;
  opens?: boolean;
  fits?: boolean;
  last?: boolean;
  pumped?: boolean; // worked with the foot pump in place of the compressor's line (#2121): slower by `pumpSlow`, a pump's stroke each click
  vented?: boolean; // air let out with a thumb on the valve (#2121): a hiss each click
  down?: HandStep; // the step as it is done turning its setting down, where that wants something else: a thumb on the valve, not the foot pump (#2186)
  up?: HandStep; // and up, on a job started the other way: the foot pump, not a thumb (#2186)
}

/** A job's steps by hand, by the BenchJob step's id: null for one the vehicle hasn't got. */
export type HandSteps = Record<string, HandStep | null>;

/** A part by key. */
export type HandParts = Record<string, HandPart>;

/** A vehicle's job spec: what shows through the bodywork, what lifts off, its parts, a car's rounds and its jobs by hand. */
export interface VehicleJobSpec {
  kind?: string;
  shows: string[];
  hides?: string[];
  parts: HandParts;
  rounds?: HandParts[];
  jobs: Record<string, HandSteps>;
}

/** The spec for one job by hand on one vehicle (jobSpec): its parts, its steps, what shows and lifts off, a car's rounds, the wheel it is on. */
export interface HandJobSpec {
  parts: HandParts;
  steps: HandSteps;
  shows: string[];
  hides: string[];
  rounds: HandParts[] | null;
  wheel?: string;
}

/** A wheel of a vehicle's layout, as wheelWords reads it. */
export interface LayoutWheel {
  name: string;
  x?: number | null;
  front?: boolean;
  outrigger?: boolean;
}

/** What the guide says now (HandJob.guide). */
export interface HandGuide {
  text: string;
  part: string;
  node: string;
  name: string;
  where: string | null | undefined;
  with: string;
  tool: string | null;
  kit: string | null;
}

export const DEFAULT_HAND_JOB_PARAMS = {
  roundAfter: 0.6, // seconds a wrong spanner can be held on a fixing, slipping, before it rounds the hex off
  roundedSlow: 1.8, // how many times as long a rounded plug takes to undo with the right spanner
  jessWrongChance: 0.33, // how often Jess hands you the wrong tool when you ask her for one
  settleSeconds: 4, // seconds the oil is left to settle into the sump before the dipstick reads it true (#1461)
  flashSeconds: 1, // seconds `byhand flash` draws each part's target for before the next (#2117)
  coneDegrees: 6, // degrees off a part's middle a look can be and still take it over the vehicle it is on (#2118)
  glowFrom: 8, // m from the step's part it glows from, so it shows across the bay; what draws through the bodywork waits until you're at it (#2118)
  pumpSlow: 4, // how many times as long a tyre takes to pump up with the foot pump as on the compressor's line, its forcing too (#2121)
  leaveDistance: 5, // m from the vehicle's middle that walking away ends an adjustment waiting on its turn step, as done (#2186)
};

export type HandJobParams = typeof DEFAULT_HAND_JOB_PARAMS;

export const HAND_JOB_PARAM_RANGES = {
  roundAfter: [0.1, 3, 0.05],
  roundedSlow: [1, 4, 0.1],
  jessWrongChance: [0, 1, 0.01],
  settleSeconds: [0, 60, 0.5],
  flashSeconds: [0.2, 5, 0.1],
  coneDegrees: [0, 20, 0.5],
  glowFrom: [2, 20, 0.5],
  pumpSlow: [1, 10, 0.5],
  leaveDistance: [2, 20, 0.5],
};

/** `with` a step can name besides a tool's id: your bare hands (a cap, a new part screwed in by hand, an old part to look at). */
export const HAND = 'hand';

/**
 * The parts a job by hand works on (#222), by key: the named node a vehicle's model carries for it (quadModel.js, underSeat.js) and its
 * name in the glossary. A vehicle's spec takes the ones it has and says where they are on it; while a job is on you can point at any of
 * them, and the prompt names it, but only the parts the job's steps are on do anything.
 */
export const PARTS: HandParts = {
  plugCap: { node: 'plugCap', name: 'plug cap' },
  plug: { node: 'plugSeat', name: 'spark plug' },
  drainPlug: { node: 'drainPlug', name: 'drain plug' },
  tappetCovers: { node: 'tappetCovers', name: 'tappet covers' },
  chainAdjuster: { node: 'chainAdjuster', name: 'chain adjuster' },
  batteryTerminals: { node: 'batteryTerminals', name: 'battery terminals' },
  airBoxClips: { node: 'airBoxClips', name: 'air box clips' },
  pointsCover: { node: 'magnetoCover', name: 'magneto cover' }, // the old bike's (#1458): the round cover over its flywheel magneto
  points: { node: 'points', name: 'points' }, // the contact breaker under it, on the magneto's back plate
  // A wheel's (#1459): every vehicle's wheels are named wheel_fl, wheel_fr, wheel_rl and wheel_rr, so a wheel job's parts are on `WHEEL`,
  // the wheel it is on, and `at` says where on it (handJobHost.js puts each from the wheel's own size).
  wheel: { node: '@wheel', name: 'wheel', at: 'under' }, // jacked up from under it
  wheelNuts: { node: '@wheel', name: 'wheel nuts', at: 'hub' },
  axleNut: { node: '@wheel', name: 'axle nut', at: 'hub' }, // a bike's wheel comes off its spindle
  tyre: { node: '@wheel', name: 'tyre', at: 'tread', loose: true }, // `loose`: worked on the wheel lying on the floor once it is off
  valve: { node: '@wheel', name: 'tyre valve', at: 'rim', loose: true },
  // The carb and the fuel (#1460): the carb and its float bowl, the air box or the cars' air cleaner, the fuel tap, the sediment bowl under
  // it and the old bike's fuel line, named on the models (quadModel.js, vehicle/partMarks.ts); and the parts washer, a `fixture` standing
  // in the barn rather than on the vehicle (handJobHost.js finds it in the scene), pointed at `offset` up from its foot, at its sink.
  carb: { node: 'carb', name: 'carb' },
  floatBowl: { node: 'floatBowl', name: 'float bowl', nudge: [0, -0.035, 0] }, // at the carb's foot, off its middle (#1878: 1.4 cm apart, inside each other)
  airBox: { node: 'airbox', name: 'air box' },
  airCleaner: { node: 'airCleaner', name: 'air cleaner' },
  fuelTap: { node: 'fuelTap', name: 'fuel tap' },
  sedimentBowl: { node: 'sedimentBowl', name: 'sediment bowl' },
  fuelLine: { node: 'fuelHose', name: 'fuel line' },
  washer: { node: 'parts-washer', name: 'parts washer', fixture: true, offset: [0, 0.95, 0] },
  // Topping up (#1461): the fuel tank's cap a two-stroke's oil goes in by, its handlebars to rock it by, the dipstick and the oil filler cap
  // (on a quad, a bike and the mower the dipstick is the filler cap's own), and the cooling's caps, the clip on the top hose and the
  // thermostat's housing. The bays and the quads name them where they are (engineBay.js, quadModel.js, partMarks.js).
  tankCap: { node: 'tankCap', name: 'tank cap' },
  handlebars: { node: 'handlebars', name: 'handlebars' },
  dipstick: { node: 'dipstickLoop', name: 'dipstick' },
  oilFiller: { node: 'oilFiller', name: 'oil filler cap' },
  radiatorCap: { node: 'radiatorCap', name: 'radiator cap' },
  expansionCap: { node: 'expansionCap', name: 'expansion tank cap' }, // a car whose coolant goes in at its expansion tank, not the radiator
  hoseClip: { node: 'hoseClip', name: 'hose clip' },
  thermostat: { node: 'thermostatHousing', name: 'thermostat housing' },
  // Air in (#1462): the foam air filter in its box (or on the carb), the rubber intake boot between the carb or throttle body and the air,
  // and a snorkel's base bolted through the wing, its pipe clipped up the screen's side, the joint at its foot and the clamp at the air
  // cleaner. Markers where the models don't name them already (underSeat.js, engineBay.js, the bikes' and the mower's detail, cabModel.js).
  airFilter: { node: 'airFilter', name: 'air filter' },
  intakeBoot: { node: 'intakeBoot', name: 'intake boot' },
  snorkelBase: { node: 'snorkelBase', name: 'snorkel base' },
  snorkelPipe: { node: 'snorkelPipe', name: 'snorkel pipe' },
  snorkelJoint: { node: 'snorkelJoint', name: 'snorkel joint' },
  snorkelClamp: { node: 'snorkelClamp', name: 'snorkel clamp' },
  // The exhaust (#1463): the silencer, bolted on by its stay, and the exhaust joint, where the pipe slides into it (or the tailpipe into its
  // back) under a clamp. The models name the can, or mark them where there is only a plain pipe (quadModel.js, the bikes', cars' and others').
  silencer: { node: 'silencer', name: 'silencer' },
  exhaustJoint: { node: 'exhaustJoint', name: 'exhaust joint' },
  // Inside the engine (#1464): a two-stroke's head nuts, its barrel (the models' `cylinder`) and the piston in it; a four-stroke's rocker
  // cover (a quad's or a bike's tappet covers), the valve adjusters under it and the crank nut it is turned over by. Markers where the
  // models don't name them (quadModel.js, the bikes' and the mower's detail, engineBay.js, yakBay.js, tractorModel.js).
  headNuts: { node: 'headNuts', name: 'head nuts' },
  barrel: { node: 'cylinder', name: 'barrel' },
  piston: { node: 'piston', name: 'piston' },
  rockerCover: { node: 'rockerCover', name: 'rocker cover' },
  valveAdjusters: { node: 'valveAdjusters', name: 'valve adjusters' },
  crankNut: { node: 'crankNut', name: 'crank nut' },
  // The engine out and in (#1465): the sump the jack goes under (the bottom of the crankcase, on a two-stroke too), the engine mounts and
  // the top of the engine, where the hoist hooks on. Markers on every model (quadModel.js, the bikes', the mower's, engineBay.js, yakBay.js,
  // tractorModel.js); the top of the engine only on the ones whose engine can come out.
  sump: { node: 'sump', name: 'sump' },
  engineMounts: { node: 'engineMounts', name: 'engine mounts' },
  engineTop: { node: 'engineTop', name: 'engine' },
  // The drive (#1466): the chainguard over the chain's top run, the chain, the rear axle's nuts and the chain adjusters at the axle (markers
  // in detail/chainDrive.ts, on every chain-driven model); the CVT's belt cover and the belt under it; the throttle cable where it is undone
  // and set (the right grip, the tractor's hand throttle, a bay's carb or pump); the clutch cover and the plates under it.
  chainGuard: { node: 'chainGuard', name: 'chainguard' },
  chain: { node: 'chain', name: 'chain' },
  rearAxle: { node: 'rearAxle', name: 'rear axle nuts' },
  beltCover: { node: 'beltCover', name: 'belt cover', nudge: [0, 0.02, 0] }, // up its face, clear of a sport quad's engine mounts (#1878)
  belt: { node: 'driveBelt', name: 'drive belt' },
  throttleCable: { node: 'throttleCable', name: 'throttle cable' },
  clutchCover: { node: 'clutchCover', name: 'clutch cover' },
  clutch: { node: 'clutchPlates', name: 'clutch plates' },
  // Brakes and wheels (#1467): on the wheel the job is on, like a wheel's own parts, but behind it (`inboard`): the caliper or the old
  // bike's brake drum, and the wheel bearing in the hub, which stay where they are when the wheel is off (handJobHost.js puts a marker
  // for each on the wheel's mounting, as no model draws them all); and the hub nut the wheel and hub come off by.
  caliper: { node: '@wheel', name: 'caliper', at: 'brake', inboard: true },
  brakeDrum: { node: '@wheel', name: 'brake drum', at: 'brake', inboard: true },
  bearing: { node: '@wheel', name: 'wheel bearing', at: 'axle', inboard: true },
  hubNut: { node: '@wheel', name: 'hub nut', at: 'hub' },
  // The electrics (#1468): the Tor's and the Crag's nearside headlamp rim, its wipers and the horn behind the grille; the seat or the bonnet
  // a battery is under, the battery itself, its hold-down and its two terminals (markers on every model with one: partMarks.js markBattery);
  // and a pair of spotlamps' stalks and lamps (spotlampModel.js, shown as they go on while the job is under way).
  headlamp: { node: 'headlampRim', name: 'headlamp rim' },
  wipers: { node: 'wiper', name: 'wipers' },
  horn: { node: 'horn', name: 'horn' },
  seat: { node: 'seat', name: 'seat' },
  bonnet: { node: 'bonnet', name: 'bonnet' },
  battery: { node: 'battery', name: 'battery' },
  holdDown: { node: 'batteryHoldDown', name: 'hold-down' },
  redTerminal: { node: 'batteryRed', name: 'red terminal' },
  blackTerminal: { node: 'batteryBlack', name: 'black terminal' },
  spotStalks: { node: 'spotStalks', name: 'spotlamp stalks' },
  spotlamps: { node: 'spotLamp', name: 'spotlamps' },
  // The body and kit (#1469): the track rod behind the bent wheel (a marker on its mounting, as the brakes' are); the cracked plastic, at
  // the crack (`crack`: a marker the game puts where the cracked piece is, plasticMarks.js); the barn find's tarp; the snow blade's mount
  // plate, push frame (its hinge), angle pin (through its turntable) and lift strap (snowBladeModel.js); and the old bike's kickstart.
  trackRod: { node: '@wheel', name: 'track rod', at: 'rod', inboard: true },
  plastic: { node: 'plasticCrack', name: 'cracked plastic', crack: true },
  tarp: { node: 'tarp', name: 'tarp', whole: true }, // pointed at anywhere on the cloth, not at its middle inside the heap (#2120)
  bladeMount: { node: 'snowBladeMount', name: 'mount plate' },
  // On its tubes 10 cm on from the hinge (#1878: the middle of what it draws is in the air inside the frame, and the hinge is on the plate's).
  bladeFrame: { node: 'snowBladeFrame', name: 'push frame', offset: [0, -0.005, 0.1] },
  anglePin: { node: 'snowBladeTurntable', name: 'angle pin' },
  liftStrap: { node: 'snowBladeStrap', name: 'lift strap' },
  kickStart: { node: 'kickStart', name: 'kickstart' },
  // The fuel by hand (#1613): a diesel's lift pump, its fuel filter and the bleed screw on the filter's head, markers on the side of the
  // block by the engine mounts (`near`), as no model draws them; the tank cap behind a car's fuel flap; and a tank cap where the model
  // draws none to name, a marker at its `spot` on the body, which each vehicle's spec gives.
  liftPump: { node: 'liftPump', name: 'lift pump', near: ['engineMounts'], offset: [0, 0.08, 0.1] },
  fuelFilter: { node: 'fuelFilter', name: 'fuel filter', near: ['engineMounts'], offset: [0, 0.2, -0.05] },
  bleedScrew: { node: 'bleedScrew', name: 'bleed screw', near: ['engineMounts'], offset: [0, 0.29, -0.05] },
  fuelFlap: { node: 'fuelFlap', name: 'tank cap' },
  tankFiller: { node: 'tankFiller', name: 'tank cap' },
  // The engine in the yard (#1614): the starter motor, a marker low on the engine by its mounts (`near`), as no model draws one.
  starterMotor: { node: 'starterMotor', name: 'starter motor', near: ['engineMounts'], offset: [0, 0.05, 0.1] },
  // The kit in the yard (#1615): the pod's clamp, at the mount every model with one names on its bars, dash or cowl (dash.js, the bikes', the
  // mower's and the tractor's models), where an analogue or digital pod sits.
  podClamp: { node: 'podMount', name: 'pod clamp' },
  // The toolbox's adjustments (#1470): the idle and mixture screws and the main jet on the carb (`nudge`: a little way from its middle, in
  // its frame, so the three are pointed at apart), or the idle screw at the throttle's end where there is no carb (an injection pump, a
  // throttle body); the throttle stop's screw and locknut at the throttle's end on the bars; the rev limiter's plug in the ignition loom by
  // the plug lead (`near`: a marker the game puts by the first of those it finds); the clutch's springs, under the clutch cover or on a
  // CVT's drive pulley under the belt cover; and each wheel's tyre valve in place, for the compressor's line.
  // The two screws at opposite upper corners of the carb, clear of the float bowl under it and of each other by more than the open box's
  // targets are wide (#1878: 6 cm from the bowl's, which they were 4 cm from, and which a look at the bowl took).
  idleScrew: { node: 'carb', name: 'idle screw', nudge: [0.04, 0.025, 0.05], tune: true },
  mixtureScrew: { node: 'carb', name: 'mixture screw', nudge: [-0.04, 0.025, -0.05], tune: true },
  mainJet: { node: 'carb', name: 'main jet', nudge: [0, -0.03, 0], tune: true },
  // At a throttle's end (a car's linkage, the mower's, the tractor's hand throttle), the idle screw is on one side of the cable's end and the
  // stop on the other, each clear of the rest by more than a target is wide (#1878: the three were 2 cm apart, inside each other's balls).
  // The stop's locknut and screw are markers of their own by the throttle's housing, where each vehicle has it (STOP_AT).
  pumpIdle: { node: 'throttleCable', name: 'idle screw', nudge: [-0.06, 0, 0], tune: true },
  stopNut: { node: 'throttleStopNut', name: 'throttle stop locknut', tune: true },
  stopScrew: { node: 'throttleStopScrew', name: 'throttle stop', tune: true },
  // In the loom where the plug lead comes down past the front of the cylinder (#1878: at 9 cm under the cap's origin and 5 cm out it was
  // 7 cm from anything a quad draws, and 5 cm from a car's cap, whose drawn middle is under its origin).
  revLimiter: { node: 'revLimiter', name: "rev limiter's plug", near: ['plugCap', 'plugCap1'], offset: [0, -0.05, 0.11], tune: true },
  clutchSprings: { node: 'clutchPlates', name: 'clutch springs', tune: true },
  pulleySprings: { node: 'driveBelt', name: 'clutch springs', tune: true },
  ...Object.fromEntries(['fl', 'fr', 'rl', 'rr'].map((w) => [`valve_${w}`, { node: `wheel_${w}`, name: 'tyre valve', at: 'rim', onHub: true, tune: true }])),
};

/** A wheel part's `node` until jobSpec says which wheel. */
export const WHEEL = '@wheel';

/** The plug's hex across the flats, in mm, by the kind of plug (#1458): the plug spanner in the box has an end for each. */
export const PLUG_HEXES = [16, 18, 21];

/** The plug job's steps by hand, the same on every vehicle: the cap off by hand, the plug spanner on the plug, the new one in by hand. */
const PLUG_STEPS = {
  lead: { with: HAND, on: 'plugCap', off: true }, // `off`: the part comes off (handJobHost.js moves it aside)
  out: { with: 'plugSpanner', on: 'plug', early: 'The cap is still on it' },
  look: { with: HAND, on: 'plug', auto: true }, // undone, it comes out in your fingers and you look at it
  fit: { with: HAND, on: 'plug', early: "A new plug won't go in with the old one still in" },
  tight: { with: 'plugSpanner', on: 'plug', early: 'There is no new plug in to nip up yet' },
} satisfies HandSteps;

/**
 * The wheel nut's size across the flats in mm by kind of vehicle (#1459), all on the socket set: the 10 and 13 mm spanners are too small
 * for any of them and slip. A bike's wheel comes off its spindle by one axle nut.
 */
export const WHEEL_NUT_SIZES: Record<string, number | undefined> = { quad: 17, mower: 17, utv: 19, car: 19, tractor: 27, bike: 22 };

/** Each wheel job's own words for doing it too hard (#1459): too much air, on every one of them. */
const TOO_HARD: Record<string, string | undefined> = {
  tyre: 'Pumped too hard: the new tube has split at its valve',
  newTyres: 'Pumped too hard: a bead has jumped the rim',
  bead: 'Too much air: the bead has blown past its seat',
  valveCore: 'Too much air from the compressor: the new core weeps',
  plugTyre: 'Pumped too hard: the tyre plug has blown back out of the hole',
};

/**
 * The wheel jobs' steps by hand (#1459), on the wheel the job is on, the same on every vehicle but for its nut (`wheelNuts`, or a bike's
 * `axleNut`). The jack, the plug kit's reamer and tyre plugs, and the compressor's air, bead sealer and valve core tool are fixtures,
 * worked with empty hands and named by `kit`. `off` takes the wheel off (it lies on the floor) and `back` puts it on again.
 */
export function wheelJobs(nut: string): Record<string, HandSteps> {
  const jack = { with: HAND, on: 'wheel', kit: 'jack' };
  const off = { with: 'socketSet', on: nut, off: true, early: 'Jack it up before the wheel comes off' };
  const on = (early: string): HandStep => ({ with: 'socketSet', on: nut, back: true, early });
  const pump = (kind: string, early: string): HandStep => ({ with: 'footPump', on: 'valve', early, over: TOO_HARD[kind] });
  return {
    tyre: { jack, off, patch: { with: 'tyreLevers', on: 'tyre', early: 'Take the wheel off first' }, on: on('Put the new tube in first'), pump: pump('tyre', 'Put the wheel back on first') },
    newTyres: { jack, off, tyres: { with: 'tyreLevers', on: 'tyre', early: 'Take the wheel off first' }, on: on('Fit the new tyre first'), pump: pump('newTyres', 'Put the wheel back on first') },
    bead: {
      jack: { ...off, early: undefined },
      soap: { with: HAND, on: 'tyre', early: 'Take the wheel off first' },
      break: { with: 'tyreLevers', on: 'tyre', early: 'Take the wheel off first' },
      seal: { with: HAND, on: 'tyre', kit: 'bead sealer' },
      seat: { with: HAND, on: 'valve', kit: 'compressor', over: TOO_HARD.bead },
      on: on('Seat the bead first'),
    },
    valveCore: {
      spit: { with: HAND, on: 'valve' },
      down: { with: HAND, on: 'valve' },
      core: { with: HAND, on: 'valve', kit: 'valve core tool' },
      fill: { with: HAND, on: 'valve', kit: 'compressor', over: TOO_HARD.valveCore },
    },
    plugTyre: {
      find: { with: HAND, on: 'tyre' },
      ream: { with: HAND, on: 'tyre', kit: 'reamer' },
      strip: { with: HAND, on: 'tyre', kit: 'plug kit' },
      pump: pump('plugTyre', 'Plug the hole first'),
    },
  };
}

/** The wheel jobs (#1459): worked on one wheel, with no x-ray, nothing lifted off and no rounds. */
export const WHEEL_JOB_KINDS = ['tyre', 'newTyres', 'bead', 'valveCore', 'plugTyre'];

/**
 * The carb and fuel jobs' steps by hand (#1460). `box` is the part the air box lid comes off by (a quad's clips under its seat, the TZ 65's
 * and T185's air box, a car's air cleaner), or null for a carb with its filter on it (the Shepherd, the old bike, the Clipper), which skips
 * the step. The washer's steps are done with empty hands at the parts washer itself, the guide naming it (`kit`). `strip`: what a stripped
 * thread on that step's fixing leaves, said at the end.
 */
export function carbJobs(box: string | null): Record<string, HandSteps> {
  return {
    carb: {
      box: box ? { with: HAND, on: box } : null,
      bowl: { with: 'crossScrewdriver', on: 'floatBowl', early: box ? 'Take the air box lid off first' : undefined },
      jets: { with: HAND, on: 'carb', early: 'The float bowl is still on' },
      refit: { with: HAND, on: 'floatBowl', early: 'Blow the jets through first' },
      tight: { with: 'crossScrewdriver', on: 'floatBowl', early: 'Put the bowl back first', strip: "The bowl's back on, but a screw's thread is stripped: it will weep fuel" },
    },
    degum: {
      off: { with: 'flatScrewdriver', on: 'carb', off: true },
      look: { with: HAND, on: 'carb', auto: true }, // off, you look into it
      dip: { with: HAND, on: 'washer', kit: 'parts washer', early: 'Take the carb off first', over: 'Left in too long: the solvent has eaten the float bowl gasket' },
      blow: { with: HAND, on: 'washer', early: 'Soak it in the washer first' },
      on: { with: 'flatScrewdriver', on: 'carb', back: true, early: 'Blow it through and let it dry first', strip: "The carb's back on, but a clamp's screw has stripped: it won't grip the boot" },
    },
  };
}

/** The fuel tap's nut across the flats, in mm (#1460): the 13 mm spanner, and the 10 mm slips. */
export const TAP_NUT = 13;

/** Flushing the fuel tap and its gauze filter by hand (#1460), on every vehicle with a tap: it comes off and goes back with the 13 mm spanner. */
export const TAP_STEPS = {
  tray: { with: HAND, on: 'fuelTap' },
  out: { with: 'spanner13', on: 'fuelTap', off: true, early: 'Turn it off and put a tray under it first' },
  look: { with: HAND, on: 'fuelTap', auto: true }, // out, you hold the gauze to the light
  wash: { with: HAND, on: 'washer', kit: 'parts washer', early: 'Take the tap off first', over: 'Swilled too hard: the gauze has torn' },
  in: { with: 'spanner13', on: 'fuelTap', back: true, early: 'Wash them in the washer first' },
};

/**
 * Draining the varnished fuel by hand (#1460), a barn find's: a drain can under `drain` (the rusty quad's sediment bowl, its drain screw;
 * the old bike's fuel line, its clip), the flat screwdriver on it, fresh fuel from the jerry can run through at the tap, and the drain shut.
 * The fuel line comes right off (`off`, out of sight until it goes back); the sediment bowl stays where it is with its screw out.
 */
export function fuelJob(drain: string): HandSteps {
  const line = drain === 'fuelLine';
  return {
    tray: { with: HAND, on: drain },
    drain: { with: 'flatScrewdriver', on: drain, off: line || undefined, early: 'Put a can under it first' },
    flush: { with: HAND, on: 'fuelTap', kit: 'jerry can', early: 'Open the drain first', over: 'Too much fresh fuel: it is all over the floor' },
    shut: { with: 'flatScrewdriver', on: drain, back: line || undefined, early: 'Flush it through first' },
  };
}

/**
 * The jobs worked in the open, so nothing draws through the bodywork: the tap and the fuel (#1460), a two-stroke's oil at its tank cap
 * (#1461), the air filter in its box and a snorkel on the wing (#1462), and the exhaust, outside the bodywork or seen from the pit (#1463).
 */
export const OPEN_JOB_KINDS = [
  'tap', 'fuel', 'oil', 'filter', 'snorkel', 'packing', 'exhaust', 'exhaustJoint', 'chain', 'chainWash', 'belt', 'newBelt', 'cable', 'clutch', 'electrics', 'chargeOn', 'chargeOff', 'spotlamps',
  'plasticTie', 'tarp', 'snowBlade', 'snowBladeOff', 'kick', // the body and kit (#1469): all on the outside
  'silencerOff', 'silencerOn', 'podAnalogue', 'podDigital', 'podOff', // the toolbox's kit (#1615): the silencer and the pod's clamp, outside
];

/**
 * Topping up a two-stroke's oil by hand (#1461): the tank cap off by hand, the oil bottle poured in at it to the line, the vehicle rocked by
 * its handlebars to mix it, and the cap back on.
 */
export const OIL_STEPS = {
  cap: { with: HAND, on: 'tankCap', off: true },
  pour: { with: HAND, on: 'tankCap', kit: 'oil bottle', over: 'Too much oil: it will smoke and oil its plug up' },
  shake: { with: HAND, on: 'handlebars', text: 'Rock it by the handlebars to mix it', early: 'Pour the oil in first' }, // `text`: a bike is no quad
  close: { with: HAND, on: 'tankCap', back: true, early: 'Rock it to mix the oil in first' },
};

/**
 * Topping up the engine oil by hand (#1461): the dipstick pulled and wiped, the oil bottle poured in at `filler` to the top mark, left to
 * settle (`wait`, `settleSeconds`) and dipped again, and the filler cap on. On a quad, a bike and the mower the dipstick is on the filler cap itself
 * (`filler` is 'dipstick'); on a car the filler is its own cap on the rocker cover.
 */
export function sumpJob(filler: string): HandSteps {
  const own = filler === 'dipstick';
  return {
    stick: { with: HAND, on: 'dipstick', off: true },
    pour: { with: HAND, on: filler, kit: 'oil bottle', early: own ? undefined : 'Pull the dipstick first', over: 'Past the top mark: it will want some draining back out' },
    recheck: { with: HAND, on: 'dipstick', back: own ? undefined : true, wait: true, early: 'Pour the oil in first', settle: 'Give it a minute to settle before you dip it' },
    close: { with: HAND, on: filler, back: own || undefined, early: 'Dip it again first' },
  };
}

/** The thermostat housing's bolts across the flats, in mm (#1461): the 10 mm spanner, and the 13 mm slips. */
export const THERMOSTAT_BOLTS = 10;

/**
 * Topping up the coolant, mending the weeping hose and changing the thermostat by hand (#1461): `cap` (the radiator's, or the expansion
 * tank's) off by hand, but not while the engine is hot (`cool`), the flat screwdriver on the hose clip, the 10 mm spanner on the thermostat
 * housing, the coolant bottle poured in at the cap to the line, and the top hose squeezed to bleed the air out before the cap goes back.
 */
export function coolantJob(cap: string): HandSteps {
  return {
    cool: { with: HAND, on: cap, off: true, cool: true, ...(cap === 'expansionCap' ? { text: 'Let it cool, then undo the expansion tank cap' } : {}) },
    clip: { with: 'flatScrewdriver', on: 'hoseClip', early: 'Let it cool and take the cap off first', strip: "The hose clip's thread has stripped: the hose will weep still" },
    stat: { with: 'spanner10', on: 'thermostat', early: 'See to the weeping hose clip first' },
    pour: { with: HAND, on: cap, kit: 'coolant bottle', early: 'Put the new thermostat in first', over: 'Too much: coolant is running out of the overflow' },
    bleed: { with: HAND, on: cap, back: true, early: 'Pour the coolant in first' },
  };
}

/** Where each vehicle's topping-up parts are, in words, for `withTopUps` (#1461): a two-stroke's tank cap, a four-stroke's sump, the cooling. */
interface TopUpSpec {
  tankAt?: string | null;
  dipAt?: string | null;
  fillerAt?: string | null;
  coolAt?: string | null;
  expansion?: boolean;
  clipAt?: string;
  statAt?: string;
}
const TWO_STROKE_TOP = { tankAt: 'on top of the tank' };
const QUAD_SUMP = { dipAt: 'on top of the crankcase behind the cylinder, on the left' };
const TOP_UP_SPECS: Record<string, TopUpSpec | undefined> = {
  farm300: QUAD_SUMP,
  ursa: QUAD_SUMP,
  rb300: QUAD_SUMP,
  bruin: { ...QUAD_SUMP, coolAt: 'under the front rack', clipAt: 'on the top hose at the radiator', statAt: 'on the front of the cylinder head' },
  hornet: TWO_STROKE_TOP,
  asp: TWO_STROKE_TOP,
  adder: { tankAt: 'on top of the tank, behind the bars', coolAt: 'behind the blue nose, under the bars', clipAt: 'on the top hose at the radiator', statAt: 'on the front of the cylinder head' },
  tz65: TWO_STROKE_TOP,
  t185: TWO_STROKE_TOP,
  plover: TWO_STROKE_TOP,
  shepherd: { dipAt: 'in the right of the crankcase, behind the top of the clutch cover' },
  clipper: { dipAt: 'on the right of the engine, under the bonnet' },
  hartley: { coolAt: 'on top of the nose', clipAt: 'on the top hose at the radiator, under the bonnet', statAt: 'on the front of the head, under the bonnet' },
  yak: { coolAt: 'on the radiator, under the bonnet', clipAt: 'on the top hose at the radiator, under the bonnet', statAt: 'on the front of the engine, under the bed' },
  tor: { dipAt: 'on the right of the block, under the bonnet', fillerAt: 'on the rocker cover', coolAt: 'on the radiator, under the bonnet', clipAt: 'on the top hose at the radiator', statAt: 'on the front of the head' },
  crag: { coolAt: 'on the radiator, under the bonnet', clipAt: 'on the top hose at the radiator', statAt: 'on the front of the head' },
  finch: { dipAt: 'at the front of the block, under the bonnet', fillerAt: 'on the cam cover', coolAt: 'on the radiator, under the bonnet', clipAt: 'on the top hose at the radiator', statAt: 'on the end of the head' },
  griffin: { dipAt: 'at the front of the block, under the bonnet', fillerAt: 'on the cam cover', expansion: true, coolAt: 'on the expansion tank, under the bonnet', clipAt: 'on the top hose at the radiator', statAt: 'on the end of the head' },
  vauclair: { expansion: true, coolAt: 'on the expansion tank, under the bonnet', clipAt: 'on the top hose at the radiator', statAt: 'on the end of the head' },
};

/** `spec` with the topping-up jobs its vehicle has (#1461), from `TOP_UP_SPECS`. */
function withTopUps(spec: VehicleJobSpec, { tankAt = null, dipAt = null, fillerAt = null, coolAt = null, expansion = false, clipAt = '', statAt = '' }: TopUpSpec = {}): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  if (tankAt) {
    Object.assign(parts, { tankCap: { ...PARTS.tankCap, where: tankAt }, handlebars: { ...PARTS.handlebars, where: 'to rock it by' } });
    jobs.oil = OIL_STEPS;
  }
  if (dipAt) {
    parts.dipstick = { ...PARTS.dipstick, where: fillerAt ? dipAt : `${dipAt}, on the filler cap` };
    if (fillerAt) parts.oilFiller = { ...PARTS.oilFiller, where: fillerAt };
    jobs.sump = sumpJob(fillerAt ? 'oilFiller' : 'dipstick');
  }
  if (coolAt) {
    const cap = expansion ? 'expansionCap' : 'radiatorCap';
    Object.assign(parts, {
      [cap]: { ...PARTS[cap], where: coolAt },
      hoseClip: { ...PARTS.hoseClip, where: clipAt, fixing: { screw: 'slotted', tool: 'flatScrewdriver' } }, // a worm-drive clip: the cross-head cams out of its slot
      thermostat: { ...PARTS.thermostat, where: statAt, fixing: { size: THERMOSTAT_BOLTS, tool: 'spanner10' } },
    });
    jobs.coolant = coolantJob(cap);
  }
  return { ...spec, parts, jobs };
}

/** A lid's own words where the bench's "airbox" isn't it (#1462): a car's, the tractor's and the Yak's air cleaner. */
const BOX_WORDS: Record<string, string | undefined> = { airCleaner: 'air cleaner' };

/** `box`'s own words, if it has any (none for no box). */
const boxWords = (box: string | null): string | undefined => (box ? BOX_WORDS[box] : undefined);

/**
 * Cleaning the foam air filter by hand (#1462): the lid off `box` by hand (null where the filter sits on the carb, the Shepherd's, the old
 * bike's and the mower's), the filter lifted out and held to the light, washed at the parts washer, worked with filter oil there (too much
 * and it drips), back in its box and the lid on. No fixing to it: a tool in your hands is put down first.
 */
export function filterJob(box: string | null): HandSteps {
  const words = boxWords(box);
  return {
    lid: box ? { with: HAND, on: box, ...(words ? { text: `Take the ${words} lid off` } : {}) } : null,
    look: { with: HAND, on: 'airFilter', off: true, early: box ? 'Take the lid off first' : undefined, ...(box ? {} : { text: 'Pull the filter off the carb and hold it up to the light' }) },
    out: { with: HAND, on: 'washer', kit: 'parts washer', early: 'Lift the filter out first' },
    blow: { with: HAND, on: 'washer', kit: 'filter oil', early: 'Wash it out first', over: 'Too much oil: it is dripping, and will choke the engine' },
    in: { with: HAND, on: 'airFilter', back: true, early: 'Oil it first', ...(box ? {} : { text: 'Push the filter back on the carb' }) },
    close: box ? { with: HAND, on: box, early: 'Seat the filter back in first', ...(words ? { text: `${words[0].toUpperCase()}${words.slice(1)} lid on` } : {}) } : null,
  };
}

/**
 * The air filter by hand in the yard (#1613), from the bench's `spec` for it (filterJob): the lid off and the filter out the same, then, with
 * no parts washer or filter oil out there, the muck knocked out of it against the air box (or the carb, where it sits on the carb) and blown
 * through, and back in. finishJob leaves it rough until the bench washes and oils it.
 */
export function yardFilter(spec: HandJobSpec): HandJobSpec {
  const box = spec.steps.lid?.on ?? null;
  const on = box ?? 'carb';
  const words = box === 'airCleaner' ? 'air cleaner' : box ? 'air box' : 'carb';
  const parts = Object.fromEntries(Object.entries(spec.parts).filter(([, p]) => !p.fixture));
  const steps = {
    ...spec.steps,
    out: { with: HAND, on, early: 'Lift the filter out first', text: `Knock the muck out of the filter against the ${words} and blow it through` },
    blow: null,
    in: { ...needs(spec.steps.in, "the filter job's step back in"), early: 'Knock the muck out of it first' },
  };
  return { ...spec, parts, steps };
}

/**
 * Renewing the intake boot by hand (#1462): `box` off by hand (or, with the filter on the carb, the filter pulled off it), water sprayed
 * round the boot to find the split, the flat screwdriver on its worm-drive clips to slacken them and take the old one off and to nip the
 * new one's up (past the click the thread strips), and the box or filter back.
 */
export function bootJob(box: string | null): HandSteps {
  const words = boxWords(box);
  const air = box ? { with: HAND, on: box, ...(words ? { text: `Take the ${words} off to get at the rubber boot` } : {}) } : { with: HAND, on: 'airFilter', off: true, text: 'Pull the air filter off the carb to get at the rubber boot' };
  return {
    air,
    look: { with: HAND, on: 'intakeBoot', early: box ? `Take the ${words ?? 'air box'} off first` : 'Take the air filter off first' },
    clips: { with: 'flatScrewdriver', on: 'intakeBoot', off: true, early: 'Spray round it to find the split first' },
    fit: { with: 'flatScrewdriver', on: 'intakeBoot', back: true, early: 'Take the old boot off first', strip: "A boot clip's thread has stripped: it will suck air past it still" },
    on: box ? { with: HAND, on: box, early: 'Fit the new boot first', ...(words ? { text: `${words[0].toUpperCase()}${words.slice(1)} back on` } : {}) } : { with: HAND, on: 'airFilter', back: true, early: 'Fit the new boot first', text: 'Air filter back on the carb' },
  };
}

/** The snorkel base's bolts across the flats, in mm (#1462): the 13 mm spanner, and the 10 mm slips. */
export const SNORKEL_BOLTS = 13;

/**
 * Fitting a snorkel by hand (#1462), on the Tor and the Crag: the hole cut in the wing and the base bolted through it with the 13 mm
 * spanner, the pipe run up the screen's side and clipped by hand, the joint at its foot bedded in with sealant and its clip done up with
 * the flat screwdriver, and the hose from the air cleaner clamped on with it. Both clips strip past the click.
 */
export const SNORKEL_STEPS = {
  hole: { with: 'spanner13', on: 'snorkelBase' },
  pipe: { with: HAND, on: 'snorkelPipe', early: 'Bolt the base on first' },
  seal: { with: 'flatScrewdriver', on: 'snorkelJoint', kit: 'sealant', early: 'Clip the pipe up first', strip: "The joint's clip has stripped: it will let water in when it is deep" },
  hose: { with: 'flatScrewdriver', on: 'snorkelClamp', early: 'Seal the joint first', strip: "The hose clamp has stripped: it will let water in when it is deep" },
};

/** Where each vehicle's air parts are, in words, for `withAir` (#1462): the filter's box and the filter, the boot, a snorkel's parts. */
interface AirSpec {
  box?: string | null;
  boxAt?: string | null;
  filterAt?: string | null;
  bootAt?: string | null;
  snorkel?: boolean;
}
const QUAD_AIR = { box: 'airBoxClips', filterAt: 'in the air box, under the seat', bootAt: 'from the carb down to the air box, under the seat' };
const ON_CARB = (bootAt: string): AirSpec => ({ box: null, filterAt: 'on the end of the carb', bootAt });
const AIR_SPECS: Record<string, AirSpec | undefined> = {
  farm300: QUAD_AIR,
  bruin: QUAD_AIR,
  rb300: QUAD_AIR,
  adder: QUAD_AIR,
  ursa: { ...QUAD_AIR, bootAt: 'from the throttle body down to the air box, under the seat' },
  hornet: { box: 'airBoxClips', filterAt: 'in the air box, under the seat', bootAt: 'from the carb back to the air box' },
  asp: { box: 'airBoxClips', filterAt: 'in the round air box behind the carb', bootAt: 'from the carb back to the air box' },
  tz65: { box: 'airBox', boxAt: 'behind the engine', filterAt: 'in the air box, behind the engine', bootAt: 'from the carb back to the air box' },
  t185: { box: 'airBox', boxAt: 'behind the engine', filterAt: 'in the air box, behind the engine', bootAt: 'from the carb back to the air box' },
  shepherd: ON_CARB('between the carb and the cylinder'),
  plover: ON_CARB('between the carb and the cylinder'),
  clipper: ON_CARB('between the carb and the cylinder, under the bonnet'),
  hartley: { box: 'airCleaner', boxAt: 'the red stack up through the bonnet', filterAt: 'in the foot of the air cleaner, on the right under the back of the bonnet' },
  yak: { box: 'airCleaner', boxAt: 'across the front of the engine, under the bed', filterAt: 'in the end of the air cleaner, under the bed' },
  tor: { box: 'airCleaner', filterAt: 'in the air cleaner\'s drum, on the right wing', bootAt: 'on the hose from the air cleaner to the carb', snorkel: true },
  crag: { box: 'airCleaner', boxAt: 'at the back of the air cleaner, on the right wing', filterAt: 'in the air cleaner, on the right wing', snorkel: true },
  finch: { box: 'airCleaner', filterAt: 'in the air cleaner\'s drum, over the carb', bootAt: 'on the carb\'s throat, under the air cleaner' },
  griffin: { box: 'airCleaner', boxAt: 'on the air filter box\'s side, over the gearbox', filterAt: 'in the air filter box, over the gearbox', bootAt: 'on the throttle body, at the end of the engine' },
  vauclair: { box: 'airCleaner', boxAt: 'on the front of the air box, over the gearbox', filterAt: 'in the air box, over the gearbox' },
};

/** Where a snorkel's parts are on a Tor or a Crag (#1462). */
const SNORKEL_PARTS: HandParts = {
  snorkelBase: { ...PARTS.snorkelBase, where: 'on the left wing, ahead of the screen', fixing: { size: SNORKEL_BOLTS, tool: 'spanner13' } },
  snorkelPipe: { ...PARTS.snorkelPipe, where: "up the screen's left side" },
  snorkelJoint: { ...PARTS.snorkelJoint, where: "at the pipe's foot, on the wing", fixing: { screw: 'slotted', tool: 'flatScrewdriver' } },
  snorkelClamp: { ...PARTS.snorkelClamp, where: 'where the hose meets the air cleaner, on the right wing', fixing: { screw: 'slotted', tool: 'flatScrewdriver' } },
};

/** `spec` with the air jobs its vehicle has (#1462), from `AIR_SPECS`: the filter on every one, the boot on the petrol ones, a snorkel on two. */
function withAir(spec: VehicleJobSpec, { box = null, boxAt = null, filterAt = null, bootAt = null, snorkel = false }: AirSpec = {}): VehicleJobSpec {
  if (!filterAt) return spec;
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  if (box && !parts[box]) parts[box] = { ...PARTS[box] };
  if (box && (boxAt || !parts[box].where)) parts[box] = { ...parts[box], where: boxAt ?? 'on the air box' };
  parts.airFilter = { ...PARTS.airFilter, where: filterAt };
  if (!parts.washer) parts.washer = { ...PARTS.washer, where: 'in the barn, beside the bench' };
  jobs.filter = filterJob(box);
  if (bootAt) {
    parts.intakeBoot = { ...PARTS.intakeBoot, where: bootAt, fixing: { screw: 'slotted', tool: 'flatScrewdriver' } }; // worm-drive clips: the cross-head cams out
    jobs.boot = bootJob(box);
  }
  if (snorkel) {
    Object.assign(parts, SNORKEL_PARTS);
    jobs.snorkel = SNORKEL_STEPS;
  }
  return { ...spec, parts, jobs };
}

/** The silencer's bolts and the exhaust joint's clamp nut across the flats, in mm (#1463): the 10 mm spanner and the 13 mm, each slipping on the other. */
export const SILENCER_BOLTS = 10;
export const CLAMP_NUT = 13;

/**
 * Repacking a two-stroke's silencer by hand (#1463): its bolts undone with the 10 mm spanner, the burnt packing pulled out and the new
 * stuffed in by hand (rammed too hard it is forced), and the bolts done up again. The can stays where it is while you work on it.
 */
export const PACKING_STEPS = {
  off: { with: 'spanner10', on: 'silencer' },
  old: { with: HAND, on: 'silencer', early: 'Undo the silencer first' },
  wrap: { with: HAND, on: 'silencer', kit: 'silencer packing', early: 'Pull the burnt packing out first', over: 'Rammed in too tight: it will be blowing out again before long' },
  refit: { with: 'spanner10', on: 'silencer', early: 'Pack it first' },
};

/**
 * Patching the holed silencer by hand from the pit (#1463): a look along the exhaust, the joint's clamp slackened with the 13 mm spanner so
 * the silencer eases down, the exhaust bandage wrapped round the hole by hand (too tight and it splits), and the clamp done up again: past
 * the click its thread strips.
 */
export const PATCH_STEPS = {
  under: { with: HAND, on: 'silencer' },
  clamps: { with: 'spanner13', on: 'exhaustJoint', early: 'Look along the exhaust first' },
  patch: { with: HAND, on: 'silencer', kit: 'exhaust bandage', early: 'Slacken the clamp first', over: 'Wrapped too tight: the bandage has split' },
  refit: { with: 'spanner13', on: 'exhaustJoint', early: 'Wrap the hole first', strip: "The clamp's thread has stripped: the silencer will rattle loose" },
};

/**
 * Sealing the exhaust joint by hand (#1463): the rag held over it with the engine cold, the clamp slackened with the 13 mm spanner and the
 * joint pulled apart, the ends wire-brushed and pasted with exhaust paste, the joint pushed home by hand and the clamp done up: snug, as
 * past the click its thread strips.
 */
export const JOINT_STEPS = {
  cold: { with: HAND, on: 'exhaustJoint' },
  clamp: { with: 'spanner13', on: 'exhaustJoint', early: 'Feel where it blows first' },
  paste: { with: HAND, on: 'exhaustJoint', kit: 'exhaust paste', early: 'Slacken the clamp first' },
  home: { with: HAND, on: 'exhaustJoint', early: 'Paste it first' },
  tight: { with: 'spanner13', on: 'exhaustJoint', early: 'Push the joint home first', strip: "The clamp's thread has stripped: the joint will blow again" },
};

/**
 * Where each vehicle's silencer and exhaust joint are, in words, for `withExhaust` (#1463), and whether it is a two-stroke, whose silencer
 * has packing to burn out. Every vehicle with an engine has the joint and the silencer; the barn find is never worked on while it is one.
 */
interface ExhaustSpec {
  silencerAt?: string | null;
  jointAt?: string | null;
  twoStroke?: boolean;
}
const QUAD_EXHAUST = { silencerAt: 'at the back on the right, under the rear rack', jointAt: "at the front of the silencer, on the right" };
const EXHAUST_SPECS: Record<string, ExhaustSpec | undefined> = {
  farm300: QUAD_EXHAUST,
  bruin: QUAD_EXHAUST,
  rb300: QUAD_EXHAUST,
  ursa: QUAD_EXHAUST,
  hornet: { silencerAt: 'under the right back mudguard', jointAt: 'where the chamber goes into the silencer, under the front of the right back mudguard', twoStroke: true },
  adder: { silencerAt: 'under the left back mudguard', jointAt: 'where the chamber goes into the silencer, under the front of the left back mudguard', twoStroke: true },
  asp: { silencerAt: 'under the seat, on the left', jointAt: 'where the pipe goes into the silencer, over the pull start', twoStroke: true },
  tz65: { silencerAt: 'on the right, under the seat', jointAt: 'where the chamber goes into the silencer', twoStroke: true },
  t185: { silencerAt: 'on the right, behind the engine', jointAt: 'where the pipe goes into the silencer', twoStroke: true },
  plover: { silencerAt: 'low down on the right', jointAt: 'where the pipe goes into the silencer', twoStroke: true },
  shepherd: { silencerAt: 'up on the right, under the rack', jointAt: 'where the pipe goes into the silencer' },
  clipper: { silencerAt: 'low at the front on the left', jointAt: 'where the pipe goes into the silencer' },
  hartley: { silencerAt: 'on the upright exhaust, beside the bonnet', jointAt: 'at the foot of the upright exhaust, on the manifold\'s pipe' },
  yak: { silencerAt: 'under the back of the bed, on the right', jointAt: 'at the front of the silencer, under the bed' },
  tor: { silencerAt: 'under the right side', jointAt: 'at the back of the silencer, where the tailpipe goes in' },
  crag: { silencerAt: 'under the right side', jointAt: 'at the back of the silencer, where the tailpipe goes in' },
  finch: { silencerAt: 'under the back, on the right', jointAt: 'under the car, where the pipe comes out from under the floor' },
  vauclair: { silencerAt: 'under the back, on the right', jointAt: 'under the car, where the pipe comes out from under the floor' },
  griffin: { silencerAt: 'under the right of the bumper: the big chrome can', jointAt: 'where the pipe goes into the front of the can' },
};

/** `spec` with the exhaust jobs its vehicle has (#1463), from `EXHAUST_SPECS`: the joint and the patch on every one, the packing on a two-stroke. */
function withExhaust(spec: VehicleJobSpec, { silencerAt = null, jointAt = null, twoStroke = false }: ExhaustSpec = {}): VehicleJobSpec {
  if (!silencerAt) return spec;
  const parts = {
    ...spec.parts,
    silencer: { ...PARTS.silencer, where: silencerAt, fixing: { size: SILENCER_BOLTS, tool: 'spanner10' } },
    exhaustJoint: { ...PARTS.exhaustJoint, where: jointAt, fixing: { size: CLAMP_NUT, tool: 'spanner13' } },
  };
  const jobs = { ...spec.jobs, exhaust: PATCH_STEPS, exhaustJoint: JOINT_STEPS, ...(twoStroke ? { packing: PACKING_STEPS } : {}) };
  return { ...spec, parts, jobs };
}

/** The head nuts across the flats, in mm (#1464): on the socket set, which torques them evenly; the 10 and 13 mm spanners slip on them. */
export const HEAD_NUTS = 12;

/** The crank nut across the flats by kind of vehicle, in mm (#1464): on the socket set, turned to bring the piston up to the top. */
export const CRANK_NUTS: Record<string, number | undefined> = { quad: 17, bike: 17, mower: 17, utv: 22, car: 22, tractor: 27 };

/** The rocker cover's bolts (and the tappet covers' heads), and the valve adjusters' locknuts, across the flats, in mm (#1464): the 10 mm spanner, and the 13 mm slips. */
export const ROCKER_BOLTS = 10;

/** The head nuts off and on again, the same on the top end and the big-bore kit (#1464): past the click a stud's thread strips. */
const HEAD_OFF = { with: 'socketSet', on: 'headNuts' };
const headOn = (early: string): HandStep => ({ with: 'socketSet', on: 'headNuts', early, strip: "A head stud's thread has stripped: the head will never pull down evenly" });
const SNAPPED = 'Forced it down: a ring has snapped in the bore';

/**
 * Rebuilding a two-stroke's top end by hand (#1464): the head nuts cracked with the socket set, the barrel eased off by hand, the old piston
 * held up to look at, the new piston and rings from the shelf fitted, the barrel eased back down over the rings (forced, a ring snaps) and
 * the head nuts done up evenly.
 */
export const TOP_END_STEPS = {
  head: HEAD_OFF,
  barrel: { with: HAND, on: 'barrel', early: 'Take the head off first' },
  look: { with: HAND, on: 'piston', auto: true }, // the barrel off, the old piston is there to look at
  piston: { with: HAND, on: 'piston', early: 'Ease the barrel off first' },
  refit: { with: HAND, on: 'barrel', early: 'Fit the new piston and rings first', over: SNAPPED },
  tight: headOn('Ease the barrel back down first'),
};

/** Fitting the big-bore kit by hand (#1464): the top end's steps, with the kit's own barrel and piston (`kit`) in place of the shelf's piston. */
export const BORE_STEPS = {
  head: HEAD_OFF,
  barrel: { with: HAND, on: 'barrel', early: 'Take the head off first' },
  rings: { with: HAND, on: 'piston', kit: 'big-bore kit', early: 'Slide the old barrel off first' },
  fit: { with: HAND, on: 'barrel', kit: 'big-bore kit', early: "Put the rings on the kit's piston first", over: SNAPPED },
  tight: headOn("Fit the kit's barrel first"),
};

/**
 * Setting the valve clearances by hand (#1464): `cover` off with the 10 mm spanner (a quad's or a bike's tappet covers, a rocker cover's bolts), the crank nut turned with the socket set to bring the piston to the top, the feeler gauge in under a rocker, the
 * locknuts slackened with the 10 mm spanner, the adjusters turned with the flat screwdriver until the gauge drags (too far and they are
 * tight), the locknuts done up (past the click their thread strips) and the cover back on.
 */
export function valvesJob(cover: string): HandSteps {
  const caps = cover === 'tappetCovers'; // a quad's and a bike's: the step's own words for them
  return {
    cover: { with: 'spanner10', on: cover, ...(caps ? { text: 'Take the tappet covers off' } : {}) },
    top: { with: 'socketSet', on: 'crankNut', early: `Take the ${cover === 'tappetCovers' ? 'tappet covers' : 'rocker cover'} off first` },
    look: { with: 'feelerGauge', on: 'valveAdjusters', early: 'Turn it over to the top first' },
    nut: { with: 'spanner10', on: 'valveAdjusters', early: 'Feel the gap with the feeler gauge first' },
    gap: { with: 'flatScrewdriver', on: 'valveAdjusters', early: 'Slacken the locknuts first', over: 'Turned too far: the gauge is pinched tight, and so are the valves' },
    lock: { with: 'spanner10', on: 'valveAdjusters', early: 'Set the gap first', strip: "A locknut's thread has stripped: the clearance will creep back wide" },
    on: { with: 'spanner10', on: cover, early: 'Do the locknuts up first', ...(caps ? { text: 'Tappet covers back on' } : {}) },
  };
}

/**
 * Inside each vehicle's engine (#1464), for `withInside`: a two-stroke's top end (and the big-bore kit where one is made for it, the Hornet's:
 * quadSpecs.js `boreKit`), and a four-stroke's valves, with where its cover, adjusters and crank nut are in words. The barn find is never
 * worked on while it is one.
 */
interface InsideSpec {
  top?: { headAt: string, barrelAt: string, pistonAt: string } | null;
  bore?: boolean;
  valves?: { cover: string, coverAt: string, adjAt: string, crankAt: string } | null;
}
const TWO_STROKE = { top: { headAt: 'on top of the cylinder head', barrelAt: 'under the cylinder head', pistonAt: 'in the barrel, under the head' } };
const QUAD_VALVES = { cover: 'tappetCovers', coverAt: 'on the front of the cylinder head', adjAt: 'under the tappet covers, on the rockers', crankAt: 'on the right of the crankcase, behind the pull starter' };
const BAY_VALVES = { cover: 'rockerCover', coverAt: 'on top of the engine, under the bonnet', adjAt: 'under the rocker cover, on the rockers' };
const INSIDE_SPECS: Record<string, InsideSpec | undefined> = {
  hornet: { ...TWO_STROKE, bore: true },
  adder: TWO_STROKE,
  asp: TWO_STROKE,
  tz65: TWO_STROKE,
  t185: TWO_STROKE,
  plover: TWO_STROKE,
  farm300: { valves: QUAD_VALVES },
  bruin: { valves: QUAD_VALVES },
  rb300: { valves: QUAD_VALVES },
  ursa: { valves: QUAD_VALVES },
  shepherd: { valves: { ...QUAD_VALVES, crankAt: 'behind the round cover on the left of the crankcase' } },
  clipper: { valves: { ...BAY_VALVES, coverAt: 'on the cylinder head, under the bonnet', crankAt: 'on the front of the engine, under the bonnet' } },
  hartley: { valves: { ...BAY_VALVES, crankAt: "on the fan belt pulley, low on the front of the engine" } },
  yak: { valves: { ...BAY_VALVES, coverAt: 'on top of the engine, under the bed', adjAt: 'under the rocker cover, on the rockers', crankAt: 'on the end of the engine, under the bed' } },
  tor: { valves: { ...BAY_VALVES, crankAt: 'on the front of the engine, behind the fan' } },
  crag: { valves: { ...BAY_VALVES, crankAt: 'on the front of the engine, behind the fan' } },
  finch: { valves: { ...BAY_VALVES, crankAt: 'on the end of the engine, by the timing belt' } },
  griffin: { valves: { ...BAY_VALVES, crankAt: 'on the end of the engine, by the timing belt' } },
  vauclair: { valves: { ...BAY_VALVES, crankAt: 'on the end of the engine, by the timing belt' } },
};

/** `spec` with the jobs inside the engine its vehicle has (#1464), from `INSIDE_SPECS`, for a vehicle of `kind`. */
function withInside(spec: VehicleJobSpec, { top = null, bore = false, valves = null }: InsideSpec = {}, kind: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  if (top) {
    Object.assign(parts, {
      headNuts: { ...PARTS.headNuts, where: top.headAt, fixing: { size: HEAD_NUTS, tool: 'socketSet' } },
      barrel: { ...PARTS.barrel, where: top.barrelAt },
      piston: { ...PARTS.piston, where: top.pistonAt },
    });
    jobs.topEnd = TOP_END_STEPS;
    if (bore) jobs.bore = BORE_STEPS;
  }
  if (valves) {
    const { cover, coverAt, adjAt, crankAt } = valves;
    Object.assign(parts, {
      [cover]: { ...PARTS[cover], where: coverAt, fixing: { size: ROCKER_BOLTS, tool: 'spanner10' } }, // the tappet covers' square heads take it too
      valveAdjusters: { ...PARTS.valveAdjusters, where: adjAt, fixing: { size: ROCKER_BOLTS, tool: 'spanner10' } },
      crankNut: { ...PARTS.crankNut, where: crankAt, fixing: { size: CRANK_NUTS[kind], tool: 'socketSet' } },
    });
    jobs.valves = valvesJob(cover);
  }
  return { ...spec, parts, jobs };
}

/** The engine mounts' bolts across the flats by kind of vehicle, in mm (#1465): all on the socket set, so both spanners slip on them. */
export const MOUNT_BOLTS: Record<string, number | undefined> & { quad: number } = { quad: 14, bike: 14, mower: 14, utv: 17, car: 17, tractor: 19 };

/** The sump bolts across the flats, in mm (#1465): the 10 mm spanner, and the 13 mm slips. */
export const SUMP_BOLTS = 10;

/**
 * Renewing the engine mounts by hand (#1465): the jack under the sump to take the engine's weight, the mount bolts undone with the socket
 * set, the perished rubbers pulled out and the new dropped in by hand, the jack let down and the bolts done up: snug, as past the click a
 * rubber is crushed and the bolt's thread strips.
 */
export const MOUNTS_STEPS = {
  brace: { with: HAND, on: 'sump', kit: 'jack' },
  bolts: { with: 'socketSet', on: 'engineMounts', early: 'Put the jack under the sump first' },
  swap: { with: HAND, on: 'engineMounts', early: 'Undo the mount bolts first' },
  lower: { with: HAND, on: 'sump', kit: 'jack', early: 'Drop the new rubbers in first' },
  tight: { with: 'socketSet', on: 'engineMounts', early: 'Let the engine down on to them first', strip: "A mount bolt's thread has stripped: the engine will rock on it again" },
};

/**
 * Renewing the sump gasket by hand from the pit (#1465): a look at the sump for weeping oil, the oil drained into the drain tray, the sump
 * bolts undone with the 10 mm spanner and the pan dropped, the old gasket scraped off with the flat screwdriver, a new one from the rack, the
 * bolts done up across the pan (past the click a thread strips) and the oil from the tray back in.
 */
export const GASKET_STEPS = {
  under: { with: HAND, on: 'sump' },
  drain: { with: HAND, on: 'sump', kit: 'drain tray', early: 'Look at the sump first' },
  bolts: { with: 'spanner10', on: 'sump', early: 'Drain the oil first' },
  scrape: { with: 'flatScrewdriver', on: 'sump', early: 'Undo the sump bolts and drop the pan first' },
  gasket: { with: HAND, on: 'sump', early: 'Scrape the old gasket off first' },
  tight: { with: 'spanner10', on: 'sump', early: 'Lay the new gasket first', strip: "A sump bolt's thread has stripped: the gasket will weep there again" },
  fill: { with: HAND, on: 'sump', kit: 'drain tray', early: 'Do the sump bolts up first' },
};

const SWUNG = 'Too fast: it swung on the hoist and knocked the frame';

/**
 * Taking the engine out by hand (#1465): the oil drained into the drain tray, the exhaust joint's clamp undone with the 13 mm spanner, the
 * engine mounts with the socket set, the hoist hooked on the top of the engine and the engine lifted clear (too fast and it swings), and
 * stood on the floor.
 */
export const PULL_STEPS = {
  drain: { with: HAND, on: 'sump', kit: 'drain tray' },
  exhaust: { with: 'spanner13', on: 'exhaustJoint', early: 'Drain the oil first' },
  bolts: { with: 'socketSet', on: 'engineMounts', early: 'Undo the exhaust first' },
  hoist: { with: HAND, on: 'engineTop', kit: 'hoist', early: 'Undo the engine mounts first', over: SWUNG },
  stand: { with: HAND, on: 'engineTop', kit: 'hoist', early: 'Lift it clear first' },
};

/**
 * Fitting the spare engine by hand (#1465): the hoist wheeled over the frame, the engine let down on to the mounts (too fast and it knocks
 * the paint), the mount bolts done up with the socket set and the exhaust's clamp with the 13 mm spanner (past the click either strips), and
 * the oil in.
 */
export const SWAP_STEPS = {
  clear: { with: HAND, on: 'engineMounts', kit: 'hoist' },
  lower: { with: HAND, on: 'engineTop', kit: 'hoist', early: 'Wheel the hoist over the frame first', over: 'Let down too fast: it has knocked the frame and chipped the paint' },
  mounts: { with: 'socketSet', on: 'engineMounts', early: 'Let the engine down into the frame first', strip: "A mount bolt's thread has stripped: the engine will rock on it" },
  hook: { with: 'spanner13', on: 'exhaustJoint', early: 'Bolt it to the mounts first', strip: "The clamp's thread has stripped: the exhaust will blow at the joint" },
  fill: { with: HAND, on: 'engineTop', kit: 'oil bottle', early: 'Connect the cables, the fuel line and the exhaust first' },
};

/**
 * Where each vehicle's sump and engine mounts are, in words, for `withMounting` (#1465), whether it has a sump gasket (a four-stroke's) and
 * whether its engine can come out (`pull`, the barn find's only, as the bench says) or a spare go in (`swap`, every vehicle with an engine
 * family: vehicle/engineSwap.ts).
 */
interface MountingSpec {
  sumpAt?: string | null;
  mountsAt?: string | null;
  topAt?: string | null;
  gasket?: boolean;
  pull?: boolean;
  swap?: boolean;
}
const QUAD_MOUNTING = { sumpAt: 'under the crankcase', mountsAt: 'low on the side of the crankcase, on the frame', topAt: 'on top of the cylinder head' };
const BIKE_MOUNTING = { sumpAt: 'under the crankcase', mountsAt: 'on the frame, low on the side of the crankcase' };
const BAY_MOUNTING = { sumpAt: 'under the engine, from the pit', mountsAt: 'on the side of the block, low down under the bonnet' };
const MOUNTING_SPECS: Record<string, MountingSpec | undefined> = {
  farm300: { ...QUAD_MOUNTING, gasket: true, swap: true },
  bruin: { ...QUAD_MOUNTING, gasket: true, swap: true },
  rb300: { ...QUAD_MOUNTING, gasket: true, swap: true },
  ursa: { ...QUAD_MOUNTING, gasket: true, swap: true },
  hornet: { ...QUAD_MOUNTING, swap: true },
  adder: { ...QUAD_MOUNTING, swap: true },
  asp: { ...QUAD_MOUNTING, swap: true },
  rusty: { ...QUAD_MOUNTING, gasket: true, pull: true, swap: true }, // whichever quad it was, its engine is where every quad's is (a two-stroke's has no sump gasket job to offer: shedJobWhyNot)
  t185: BIKE_MOUNTING,
  tz65: BIKE_MOUNTING,
  plover: BIKE_MOUNTING,
  shepherd: { ...BIKE_MOUNTING, gasket: true },
  clipper: { sumpAt: 'under the engine, under the bonnet', mountsAt: 'on the side of the engine, under the bonnet', topAt: 'on top of the engine, under the bonnet', gasket: true, swap: true },
  hartley: { sumpAt: 'under the engine, from the pit', mountsAt: 'low on the side of the block, at the front', gasket: true },
  yak: { ...BAY_MOUNTING, mountsAt: 'on the side of the block, under the bed', gasket: true },
  tor: { ...BAY_MOUNTING, gasket: true },
  crag: { ...BAY_MOUNTING, gasket: true },
  finch: { ...BAY_MOUNTING, gasket: true },
  griffin: { ...BAY_MOUNTING, gasket: true },
  vauclair: { ...BAY_MOUNTING, gasket: true },
};

/** `spec` with the engine mounts, the sump gasket and the engine out and in (#1465), from `MOUNTING_SPECS`, for a vehicle of `kind`. */
function withMounting(spec: VehicleJobSpec, { sumpAt = null, mountsAt = null, topAt = null, gasket = false, pull = false, swap = false }: MountingSpec = {}, kind: string): VehicleJobSpec {
  if (!sumpAt) return spec;
  const parts: HandParts = {
    ...spec.parts,
    sump: { ...PARTS.sump, where: sumpAt, ...(gasket ? { fixing: { size: SUMP_BOLTS, tool: 'spanner10' } } : {}) },
    engineMounts: { ...PARTS.engineMounts, where: mountsAt, fixing: { size: MOUNT_BOLTS[kind], tool: 'socketSet' } },
    ...(topAt ? { engineTop: { ...PARTS.engineTop, where: topAt } } : {}),
  };
  const jobs = { ...spec.jobs, mounts: MOUNTS_STEPS, ...(gasket ? { gasket: GASKET_STEPS } : {}), ...(pull ? { pull: PULL_STEPS } : {}), ...(swap ? { swap: SWAP_STEPS } : {}) };
  // The engine out and in undo the exhaust at its joint: the barn find's, whichever quad it was, is where every quad's is.
  if ((pull || swap) && !parts.exhaustJoint) parts.exhaustJoint = { ...PARTS.exhaustJoint, where: "at the front of the silencer, on the right", fixing: { size: CLAMP_NUT, tool: 'spanner13' } };
  return { ...spec, parts, jobs };
}

/** The drive's fixings across the flats, in mm (#1466): each on its own tool, so the others slip on it. */
export const GUARD_BOLTS = 10; // the chainguard's, the 10 mm spanner
export const ADJUSTER_NUTS = 13; // the chain adjusters' locknuts, the 13 mm spanner
export const BELT_COVER_BOLTS = 8; // the belt cover's ring of small bolts, on the socket set
export const CABLE_LOCKNUT = 10; // the throttle cable adjuster's locknut, the 10 mm spanner
export const CLUTCH_BOLTS = 10; // the clutch cover's bolts and the spring bolts, the 10 mm spanner
/** The rear axle's nuts by kind of vehicle, in mm (#1466): a quad's carrier nuts are big, a bike's is its axle nut; on the socket set. */
export const REAR_AXLE_NUTS: Record<string, number | undefined> = { quad: 30, bike: 22 };

/**
 * Adjusting and oiling the chain by hand (#1466): the chainguard off with the 10 mm spanner, the chain lifted off the back sprocket and
 * held up to see its slack, the axle nuts slackened with the socket set, the adjusters drawn back with the 13 mm spanner (bar tight is
 * forced), chain oil worked on as the wheel turns, the axle nuts done up (past the click a thread strips) and the guard back on.
 */
export const CHAIN_STEPS = {
  guard: { with: 'spanner10', on: 'chainGuard', off: true },
  look: { with: HAND, on: 'chain', early: 'Take the chainguard off first' },
  axle: { with: 'socketSet', on: 'rearAxle', early: 'Lift the chain and see how slack it is first' },
  adjust: { with: 'spanner13', on: 'chainAdjuster', early: 'Slacken the axle nuts first', over: 'Drawn up bar tight: it will wear the sprockets and could snap' },
  oil: { with: HAND, on: 'chain', kit: 'chain oil', early: 'Take the slack out first', over: 'Too much oil: it is flung all over the wheel and will pick up grit' },
  tight: { with: 'socketSet', on: 'rearAxle', early: 'Oil the chain first', strip: "An axle nut's thread has stripped: the axle will creep forward and the slack come back" },
  on: { with: 'spanner10', on: 'chainGuard', back: true, early: 'Do the axle nuts up first' },
};

/**
 * Washing and oiling the chain by hand (#1466), the shed kit's: the guard off with the 10 mm spanner and the chain off its sprockets, its
 * links flexed to feel the grit, swilled in the parts washer (left too long, the solvent gets into its seals), dried and oiled there, and
 * refitted with the guard.
 */
export const CHAIN_WASH_STEPS = {
  guard: { with: 'spanner10', on: 'chainGuard', off: true },
  look: { with: HAND, on: 'chain', early: 'Take the chainguard off first' },
  wash: { with: HAND, on: 'washer', kit: 'parts washer', early: 'Take the chain off and feel the links first', over: 'Left in too long: the solvent has got into the seals and washed the grease out' },
  oil: { with: HAND, on: 'washer', kit: 'chain oil', early: 'Swill it in the washer first', over: 'Too much oil: it will fling off and pick up grit' },
  on: { with: 'spanner10', on: 'chainGuard', back: true, early: 'Oil it first' },
};

/**
 * Checking the drive belt by hand (#1466): the belt cover's bolts out with the socket set, the belt looked along, the dust brushed out of
 * the pulleys, the tension set by hand (too tight is forced) and the cover bolted back.
 */
export const BELT_STEPS = {
  cover: { with: 'socketSet', on: 'beltCover', off: true },
  look: { with: HAND, on: 'belt', early: 'Take the belt cover off first' },
  dust: { with: HAND, on: 'belt', early: 'Take the belt cover off first' },
  tension: { with: HAND, on: 'belt', early: 'Brush the dust out first', over: 'Set too tight: it will squeal and glaze' },
  on: { with: 'socketSet', on: 'beltCover', back: true, early: 'Set the tension first' },
};

/**
 * Changing the drive belt by hand (#1466): the cover off with the socket set, the old belt worked off the pulleys by hand and looked over, a
 * new one from the shelf round them, and the cover bolted back: past the click a bolt's thread strips.
 */
export const NEW_BELT_STEPS = {
  cover: { with: 'socketSet', on: 'beltCover', off: true },
  look: { with: HAND, on: 'belt', early: 'Take the belt cover off first' },
  fit: { with: HAND, on: 'belt', early: 'Work the old belt off first' },
  on: { with: 'socketSet', on: 'beltCover', back: true, early: 'Fit the new belt first', strip: "A cover bolt's thread has stripped: it will rattle and let the dust in at the belt" },
};

/**
 * Freeing and oiling the throttle cable by hand (#1466), all on the cable where it is undone and set: `at` names that end where the bench's
 * "lever" isn't it (a bike's twist grip, the tractor's hand throttle, a car's carb or pump). The nipple undone with the pliers, oil dripped
 * down the outer by hand (a flood is forced), the throttle opened and let go to see it snap back, and the free play set on the adjuster with
 * the 10 mm spanner (none left is forced, as it holds the revs up).
 */
export function cableJob(at: string | null = null): HandSteps {
  return {
    bars: { with: 'pliers', on: 'throttleCable', ...(at ? { text: `Undo the cable at the ${at}` } : {}) },
    oil: { with: HAND, on: 'throttleCable', kit: 'cable oil', early: 'Undo the cable first', over: 'Flooded it: oil is running out of the bottom of the outer' },
    snap: { with: HAND, on: 'throttleCable', early: 'Oil it through first' },
    play: { with: 'spanner10', on: 'throttleCable', early: 'See if it snaps back first', over: 'No free play left: it will hold the revs up', ...(at ? { text: `Set the free play at the ${at}: a little, not none` } : {}) },
  };
}

/**
 * Fitting a new clutch plate by hand (#1466): the gearbox drained and the clutch cover's bolts out with the 10 mm spanner, the plates pulled
 * and measured by hand, the springs undone with the 10 mm, the new plates in and the springs done up evenly (past the click a bolt strips),
 * and the cover back on.
 */
export const CLUTCH_STEPS = {
  drain: { with: 'spanner10', on: 'clutchCover', off: true },
  look: { with: HAND, on: 'clutch', early: 'Take the clutch cover off first' },
  out: { with: 'spanner10', on: 'clutch', early: 'Pull the pressure plate off and measure the plates first' },
  fit: { with: 'spanner10', on: 'clutch', early: 'Lift the worn plates out first', strip: "A spring bolt's thread has stripped: the clutch will slip under power" },
  on: { with: 'spanner10', on: 'clutchCover', back: true, early: 'Fit the new plates first' },
};

/**
 * Where each vehicle's drive parts are, in words, for `withDrive` (#1466): the chain on the five chain-driven ones, the belt on the CVT
 * ones (`check`: the belt check too, which a chain-driven one's service never has), the clutch on the manual quads and bikes, and the
 * throttle cable on every one, with `at` where the bench's "lever" isn't the cable's end.
 */
interface DriveSpec {
  cableAt?: string | null;
  at?: string | null;
  chain?: { guardAt: string, axleAt: string, adjAt: string } | null;
  belt?: { coverAt: string, beltAt: string, check?: boolean } | null;
  clutch?: { coverAt: string, platesAt: string } | null;
}
const QUAD_BELT = { coverAt: 'on the left of the engine', beltAt: 'under the belt cover, round the pulleys', check: true };
const QUAD_CLUTCH = { coverAt: 'on the right of the crankcase', platesAt: 'under the clutch cover' };
const QUAD_CABLE = { cableAt: 'at the thumb throttle on the right of the handlebars' };
const GRIP = { cableAt: 'at the twist grip on the right of the handlebars', at: 'twist grip' };
const BIKE_CHAIN = { guardAt: "over the chain's top run, on the left", axleAt: "on the rear wheel's spindle, on the left", adjAt: "behind the rear wheel's spindle, on the left" };
const DRIVE_SPECS: Record<string, DriveSpec | undefined> = {
  farm300: { ...QUAD_CABLE, clutch: QUAD_CLUTCH },
  bruin: { ...QUAD_CABLE, belt: QUAD_BELT },
  hornet: { ...QUAD_CABLE, clutch: QUAD_CLUTCH, chain: { guardAt: "over the chain's top run, on the left", axleAt: "on the axle carrier, on the left", adjAt: "on the axle carrier, behind the axle on the left" } },
  rb300: { ...QUAD_CABLE, clutch: QUAD_CLUTCH },
  adder: { ...QUAD_CABLE, belt: QUAD_BELT },
  asp: { ...QUAD_CABLE, belt: QUAD_BELT },
  ursa: { ...QUAD_CABLE, belt: QUAD_BELT },
  tz65: { ...GRIP, belt: { coverAt: 'on the right of the crankcase', beltAt: 'under the belt cover, round the pulleys' }, chain: BIKE_CHAIN },
  t185: { ...QUAD_CABLE, clutch: { coverAt: 'the big silver cover on the right of the crankcase, with the round black cap on it', platesAt: 'under the clutch cover' }, chain: { guardAt: "over the chain's top run, on the left", axleAt: 'on the rear axle, on the left', adjAt: 'behind the rear axle, on the left' } },
  shepherd: { ...GRIP, clutch: { coverAt: 'the round cover on the right of the crankcase', platesAt: 'under the clutch cover' }, chain: BIKE_CHAIN },
  plover: { ...GRIP, clutch: { coverAt: 'the big primary cover on the right of the crankcase', platesAt: 'under the clutch cover' }, chain: BIKE_CHAIN },
  clipper: { cableAt: 'at the carb, under the bonnet', at: 'carb', belt: { coverAt: 'under the engine, round its pulley', beltAt: 'round the engine pulley, under its guard', check: true } },
  yak: { cableAt: 'at the injection pump, under the bed', at: 'injection pump', belt: { coverAt: 'down the left end of the engine, under the bed', beltAt: 'under the belt cover, round the pulleys', check: true } },
  hartley: { cableAt: 'at the hand throttle, on the right of the cowl', at: 'hand throttle' },
  tor: { cableAt: 'at the carb, under the bonnet', at: 'carb' },
  crag: { cableAt: 'at the injection pump, under the bonnet', at: 'injection pump' },
  finch: { cableAt: 'at the carb, under the bonnet', at: 'carb' },
  griffin: { cableAt: 'at the throttle body, under the bonnet', at: 'throttle body' },
  vauclair: { cableAt: 'at the injection pump, under the bonnet', at: 'injection pump' },
};

/** `spec` with the drive jobs its vehicle has (#1466), from `DRIVE_SPECS`, for a vehicle of `kind`. */
function withDrive(spec: VehicleJobSpec, { cableAt = null, at = null, chain = null, belt = null, clutch = null }: DriveSpec = {}, kind: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  if (cableAt) {
    parts.throttleCable = { ...PARTS.throttleCable, where: cableAt, fixing: { size: CABLE_LOCKNUT, tool: 'spanner10' } };
    jobs.cable = cableJob(at);
  }
  if (chain) {
    Object.assign(parts, {
      chainGuard: { ...PARTS.chainGuard, where: chain.guardAt, fixing: { size: GUARD_BOLTS, tool: 'spanner10' } },
      chain: { ...PARTS.chain, where: 'under the chainguard, on the left' },
      rearAxle: { ...PARTS.rearAxle, where: chain.axleAt, fixing: { size: REAR_AXLE_NUTS[kind], tool: 'socketSet' } },
      chainAdjuster: { ...PARTS.chainAdjuster, where: chain.adjAt, fixing: { size: ADJUSTER_NUTS, tool: 'spanner13' } },
    });
    if (!parts.washer) parts.washer = { ...PARTS.washer, where: 'in the barn, beside the bench' };
    jobs.chain = CHAIN_STEPS;
    jobs.chainWash = CHAIN_WASH_STEPS;
  }
  if (belt) {
    parts.beltCover = { ...PARTS.beltCover, where: belt.coverAt, fixing: { size: BELT_COVER_BOLTS, tool: 'socketSet' } };
    parts.belt = { ...PARTS.belt, where: belt.beltAt };
    jobs.newBelt = NEW_BELT_STEPS;
    if (belt.check) jobs.belt = BELT_STEPS;
  }
  if (clutch) {
    Object.assign(parts, {
      clutchCover: { ...PARTS.clutchCover, where: clutch.coverAt, fixing: { size: CLUTCH_BOLTS, tool: 'spanner10' } },
      clutch: { ...PARTS.clutch, where: clutch.platesAt, fixing: { size: CLUTCH_BOLTS, tool: 'spanner10' } },
    });
    jobs.clutch = CLUTCH_STEPS;
  }
  return { ...spec, parts, jobs };
}

/** The brakes' fixings across the flats, in mm (#1467): the caliper bolts (and the drum's brake cam) on the 13 mm spanner, so the 10 mm slips. */
export const CALIPER_BOLTS = 13;
/** The hub nut by kind of vehicle, in mm (#1467), on the socket set; a bike's wheel and hub come out on its axle nut. */
export const HUB_NUTS: Record<string, number | undefined> = { quad: 24, mower: 19, utv: 30, car: 32, tractor: 36 };

/**
 * Freeing the seized brake by hand (#1467), a barn find's: jacked under the frame and the wheel off with the socket set (`nut`, a bike's
 * axle nut), penetrating oil on the caliper (the old bike's drum, at its brake cam), tapped with the hammer, worked free with the 13 mm
 * spanner (forced, it bends and binds again), greased, the wheel back on and the lever squeezed to see it move.
 */
export function brakeJob(nut: string, drum = false): HandSteps {
  const on = drum ? 'brakeDrum' : 'caliper';
  return {
    jack: { with: HAND, on: 'wheel', kit: 'jack' },
    off: { with: 'socketSet', on: nut, off: true, early: 'Jack it up before the wheel comes off' },
    soak: { with: HAND, on, kit: 'penetrating oil', early: 'Take the wheel off first', ...(drum ? { text: 'Soak the brake cam in penetrating oil' } : {}) },
    wait: { with: 'hammer', on, early: 'Soak it in penetrating oil first' },
    work: { with: 'spanner13', on, early: 'Let it soak and tap it first', over: 'Forced it: it has bent, and will bind again', ...(drum ? { text: 'Work the brake cam free with the spanner: firm, not forced' } : {}) },
    grease: { with: HAND, on, kit: 'grease', early: 'Work it free first' },
    on: { with: 'socketSet', on: nut, back: true, early: 'Grease it first' },
    lever: { with: HAND, on: 'handlebars', early: 'Put the wheel back on first' },
  };
}

/**
 * Washing the caked brakes by hand (#1467), the shed kit's: one wheel, which stands for them all, jacked and off with the socket set, the
 * pads and disc looked at, the pads scrubbed in the parts washer (left too long, the solvent soaks into them), refitted in the caliper, and
 * the wheel back on with its nuts done up: past the click a thread strips.
 */
export function brakeWashJob(nut: string, drum = false): HandSteps {
  const bike = nut === 'axleNut';
  const brake = drum ? 'brakeDrum' : 'caliper'; // the old bike's is a drum, with shoes in it, as its seized brake has (#1467)
  const pads = drum ? 'shoes' : 'pads';
  return {
    jack: { with: HAND, on: 'wheel', kit: 'jack' },
    wheel: { with: 'socketSet', on: nut, off: true, early: 'Jack it up before the wheel comes off', text: `${bike ? 'Take the wheel out' : 'Take the wheel off'} to get at the ${drum ? 'brake drum' : 'caliper'}` },
    look: { with: HAND, on: brake, early: 'Take the wheel off first', ...(drum ? { text: 'Look at the shoes and the drum: how caked are they?' } : {}) },
    pads: { with: HAND, on: 'washer', kit: 'parts washer', early: `Look at the ${pads} first`, over: `Left in too long: the solvent has soaked into the ${pads}, and they will never bite right`, ...(drum ? { text: 'Take the shoes out and scrub them and the drum in the washer' } : {}) },
    refit: { with: HAND, on: brake, early: `Scrub the ${pads} first`, text: drum ? 'Refit the shoes in the drum' : 'Refit the pads in the caliper' },
    bed: {
      with: 'socketSet', on: nut, back: true, early: `Refit the ${pads} first`,
      text: bike ? 'Put the wheel back in and do the axle nut up: snug, not tight' : 'Put the wheel back on and do the nuts up: snug, not tight',
      strip: bike ? "The axle nut's thread has stripped: the wheel will work loose" : "A wheel nut's thread has stripped: the wheel will work loose",
    },
  };
}

/**
 * Freeing the dragging caliper by hand from the pit (#1467), the wheel left on: the hot wheel felt for, the caliper's bolts undone with the
 * 13 mm spanner, its piston worked back with the clamp (forced, its seal tears), and the slide pins greased and the caliper bolted back: past
 * the click a bolt strips.
 */
export const CALIPER_STEPS = {
  under: { with: HAND, on: 'wheel' },
  off: { with: 'spanner13', on: 'caliper', early: 'Feel which wheel is hot first' },
  piston: { with: HAND, on: 'caliper', kit: 'clamp', early: 'Undo the caliper bolts first', over: 'Forced the piston back: its seal has torn, and it will stick again' },
  slide: { with: 'spanner13', on: 'caliper', early: 'Work the piston back first', strip: "A caliper bolt's thread has stripped: it will work loose and drag again" },
};

/**
 * Replacing the worn wheel bearing by hand from the pit (#1467): the grumbling wheel found, the wheel and hub off by the hub nut (a bike's
 * axle nut) with the socket set, a new bearing off the rack and the old one drifted out with the hammer, the new one pressed in at the vice
 * (forced, its race cracks), packed with grease, and the hub nut done up: too tight squeezes the bearing, and it runs hot.
 */
export function bearingJob(nut: string): HandSteps {
  const bike = nut === 'axleNut';
  return {
    under: { with: HAND, on: 'wheel' },
    hub: { with: 'socketSet', on: nut, off: true, early: 'Find the grumbling wheel first', ...(bike ? { text: 'Take the wheel out on its axle' } : {}) },
    new: { with: 'hammer', on: 'bearing', early: 'Take the wheel and the hub off first' },
    press: { with: HAND, on: 'bearing', kit: 'vice', early: 'Drift the old bearing out first', over: "Forced it in crooked: the new bearing's race has cracked" },
    pack: { with: HAND, on: 'bearing', kit: 'grease', early: 'Press the new bearing in first' },
    nut: { with: 'socketSet', on: nut, back: true, early: 'Pack it with grease first', over: 'Done up too tight: the bearing is squeezed, and it will run hot', ...(bike ? { text: 'Do the axle nut up: snug, not tight, or it runs hot' } : {}) },
  };
}

/** The brake and bearing jobs (#1467): on one wheel, like the wheel jobs, with the parts behind it as well. */
export const BRAKE_JOB_KINDS = ['brake', 'brakeWash', 'caliper', 'bearing'];

/** The barn finds with a seized brake to free (#1467, vehicle/barnFind.ts RUSTY_JOBS and CLASSIC_JOBS): the old bike's is a drum. */
const SEIZED_BRAKES: Record<string, { where: string, drum?: boolean } | undefined> = { rusty: { where: 'on the front of the handlebars' }, plover: { where: 'on the right of the handlebars', drum: true } };

/** `spec` with the brake and bearing jobs for a vehicle `id` of `kind` (#1467): the wash, the caliper and the bearing on every one. */
function withBrakes(spec: VehicleJobSpec, id: string, kind: string): VehicleJobSpec {
  const bike = kind === 'bike';
  const nut = bike ? 'axleNut' : 'wheelNuts';
  const hub = bike ? 'axleNut' : 'hubNut';
  const parts: HandParts = {
    ...spec.parts,
    caliper: { ...PARTS.caliper, fixing: { size: CALIPER_BOLTS, tool: 'spanner13' } },
    bearing: { ...PARTS.bearing },
    ...(bike ? {} : { hubNut: { ...PARTS.hubNut, fixing: { size: HUB_NUTS[kind], tool: 'socketSet' } } }),
  };
  if (!parts.washer) parts.washer = { ...PARTS.washer, where: 'in the barn, beside the bench' };
  const seized = SEIZED_BRAKES[id];
  const drum = !!seized?.drum;
  if (drum) parts.brakeDrum = { ...PARTS.brakeDrum, fixing: { size: CALIPER_BOLTS, tool: 'spanner13' } };
  const jobs: Record<string, HandSteps> = { ...spec.jobs, brakeWash: brakeWashJob(nut, drum), caliper: CALIPER_STEPS, bearing: bearingJob(hub) };
  if (seized) {
    parts.handlebars = { ...PARTS.handlebars, where: seized.where };
    jobs.brake = brakeJob(nut, !!seized.drum);
  }
  return { ...spec, parts, jobs };
}

/** The electrics' fixings across the flats, in mm (#1468): the terminals', the hold-down's and the horn's on the 10 mm spanner, the spotlamp stalks' on the 13 mm, each slipping on the other. */
export const TERMINAL_NUTS = 10;
export const HOLD_DOWN_NUT = 10;
export const HORN_NUT = 10;
export const SPOT_STALK_BOLTS = 13;

/**
 * Fitting new bulbs, blades and horn by hand (#1468), the Tor's and the Crag's: the headlamp rim's screw undone with the cross-head
 * screwdriver (the flat one cams out) and the rim eased off, the bulbs swapped and the rim put back by hand, new blades clipped on the wiper
 * arms, the horn's contacts rubbed bright with the wire brush and its terminal done up with the 10 mm spanner: past the click it strips.
 */
export const ELECTRICS_STEPS = {
  rims: { with: 'crossScrewdriver', on: 'headlamp', off: true },
  bulbs: { with: HAND, on: 'headlamp', back: true, early: 'Take the headlamp rim off first' },
  blades: { with: HAND, on: 'wipers', early: 'Put the new bulbs in first' },
  clean: { with: 'wireBrush', on: 'horn', early: 'Clip the new blades on first' },
  horn: { with: 'spanner10', on: 'horn', early: 'Rub the horn contacts bright first', strip: "The horn terminal's thread has stripped: it will be weak still" },
};

/**
 * Taking the battery out and fitting it by hand (#1468). `cover` is what it is under ('seat', 'bonnet', or null for one under a side
 * panel or the bench): its step is done once the vehicle's own seat is off or its bonnet up (`opens`, handJobHost.js), by E on it while the
 * job is on or by its usual E. The black terminal comes off first and goes on last, so a spanner touching the frame can't short the red;
 * each with the 10 mm spanner, done up past the click it strips. `strap`: a quad's battery is held by a rubber strap, unhooked and hooked
 * with the battery itself, so it has no hold-down step; any other has a hold-down bar bolted over it.
 */
export function batteryJobs(cover: string | null, strap = false): Record<string, HandSteps> {
  const bonnet = cover === 'bonnet';
  const open = cover ? { with: HAND, on: cover, opens: true, ...(bonnet ? { text: 'Open the bonnet' } : {}) } : null;
  const openFirst = cover ? (bonnet ? 'Open the bonnet first' : 'Lift the seat off first') : undefined;
  const strip = "The terminal's thread has stripped: it will never grip the lead tight";
  return {
    chargeOn: {
      seat: open,
      black: { with: 'spanner10', on: 'blackTerminal', early: openFirst },
      red: { with: 'spanner10', on: 'redTerminal', early: 'Undo the black terminal first: always the black first' },
      holdDown: strap ? null : { with: 'spanner10', on: 'holdDown', early: 'Undo the terminals first' },
      lift: { with: HAND, on: 'battery', early: strap ? 'Undo the terminals first' : 'Undo the terminals and the hold-down first', ...(strap ? { text: 'Unhook the rubber strap and lift the battery out: it is heavy' } : {}) },
    },
    chargeOff: {
      open,
      drop: { with: HAND, on: 'battery', fits: true, early: openFirst, ...(strap ? { text: 'Lower the battery into its tray and hook the rubber strap over it' } : {}) }, // `fits`: it leaves your hands for its tray
      holdDown: strap ? null : { with: 'spanner10', on: 'holdDown', early: 'Lower the battery in first', strip: "The hold-down's thread has stripped: it holds the battery, but only just" },
      red: { with: 'spanner10', on: 'redTerminal', early: strap ? 'Lower the battery in first' : 'Do the hold-down up first', strip },
      black: { with: 'spanner10', on: 'blackTerminal', early: 'The red terminal goes on first: the black is always last', strip },
      seat: cover ? { with: HAND, on: cover, opens: false, early: 'Do the black terminal up first', ...(bonnet ? { text: 'Close the bonnet' } : {}) } : null,
    },
  };
}

/**
 * Fitting a pair of spotlamps by hand (#1468): the stalks bolted on by the headlamps with the 13 mm spanner, a lamp mounted on each by hand,
 * the wires run back to the battery's red terminal and done up with the 10 mm (past the click it strips), and the pair aimed by hand: turned
 * past true they point at the ground. `feed`: on a vehicle with no battery (the T185, the old bike), the wires go into the headlamp's feed
 * at a connector on the lamps themselves, done up by hand with the 10 mm on its nut: too far and it cracks.
 */
export function spotJob(feed = false): HandSteps {
  return {
    brackets: { with: 'spanner13', on: 'spotStalks' },
    lamps: { with: HAND, on: 'spotlamps', early: 'Bolt the stalks on first' },
    wire: feed
      ? { with: 'spanner10', on: 'spotlamps', early: 'Mount the lamps first', over: 'Done up too tight: the connector has cracked, and they will flicker', text: "Wire them into the headlamp's feed and do the connector up: snug, not tight" }
      : { with: 'spanner10', on: 'redTerminal', early: 'Mount the lamps first', strip: "The terminal's thread has stripped: the spotlamps will flicker" },
    aim: { with: HAND, on: 'spotlamps', early: 'Wire them up first', over: 'Turned past true: they point down at the ground' },
  };
}

/**
 * Where each vehicle's battery is (#1468), for `withElectrics`: what it is under, in words, and whether a rubber strap holds it (a quad's).
 * The T185, the TZ 65 and the old bike have none: they start on the cord (the T185) or the kick.
 */
const QUAD_BATTERY = { cover: 'seat', strap: true, at: 'under the seat' };
const CAR_BATTERY = { cover: 'bonnet', at: 'on the left of the engine bay, under the bonnet' };
const BATTERY_SPECS: Record<string, { cover: string | null, strap?: boolean, at: string, nudge?: number[] } | undefined> = {
  farm300: QUAD_BATTERY, bruin: QUAD_BATTERY, hornet: { ...QUAD_BATTERY, nudge: [0, 0.06, 0] }, rb300: QUAD_BATTERY, adder: QUAD_BATTERY, asp: QUAD_BATTERY, ursa: QUAD_BATTERY,
  rusty: QUAD_BATTERY, // whichever quad it was, its battery is under the seat
  shepherd: { cover: null, at: 'under the right side panel, below the seat' },
  clipper: { cover: null, at: 'behind the engine, under the dash' },
  hartley: { cover: null, at: 'under the back of the bonnet, ahead of the dash' },
  yak: { cover: null, at: 'under the left end of the bench' },
  tor: CAR_BATTERY, crag: CAR_BATTERY, griffin: CAR_BATTERY, vauclair: CAR_BATTERY,
  finch: { ...CAR_BATTERY, at: 'on the right of the engine bay, under the bonnet' },
};

/** The vehicles a pair of spotlamps goes on (#1468): those with headlamps to mount them by (quad.js), and whether to the headlamp's feed. */
const SPOT_SPECS: Record<string, { feed?: boolean } | undefined> = {
  farm300: {}, bruin: {}, hornet: {}, rb300: {}, adder: {}, ursa: {}, shepherd: {}, clipper: {}, tor: {}, crag: {},
  t185: { feed: true }, plover: { feed: true },
};

/** The Tor's and the Crag's MOT wear (#1468): its nearside headlamp, its wipers and its horn behind the grille. */
const MOT_SPECS: Record<string, boolean | undefined> = { tor: true, crag: true };

/** `spec` with the electrics jobs vehicle `id` has (#1468): the battery out and in, a pair of spotlamps, new bulbs, blades and horn. */
function withElectrics(spec: VehicleJobSpec, id: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  const battery = BATTERY_SPECS[id];
  const terminal = { size: TERMINAL_NUTS, tool: 'spanner10' };
  if (battery) {
    const { cover, strap, at, nudge } = battery; // (`nudge`: up to the cushion's top, on a seat that is long and climbs)
    Object.assign(parts, {
      battery: { ...PARTS.battery, where: at },
      redTerminal: { ...PARTS.redTerminal, where: `on the battery, ${at}`, fixing: terminal },
      blackTerminal: { ...PARTS.blackTerminal, where: `on the battery, ${at}`, fixing: terminal },
      ...(strap ? {} : { holdDown: { ...PARTS.holdDown, where: `across the top of the battery, ${at}`, fixing: { size: HOLD_DOWN_NUT, tool: 'spanner10' } } }),
      ...(cover ? { [cover]: { ...PARTS[cover], ...(nudge ? { nudge } : {}), where: cover === 'seat' ? 'on top: it comes off and is laid beside it' : 'at the front' } } : {}),
    });
    Object.assign(jobs, batteryJobs(cover, strap));
  }
  const spots = SPOT_SPECS[id];
  if (spots) {
    Object.assign(parts, {
      spotStalks: { ...PARTS.spotStalks, where: 'on the front, by the headlamps', fixing: { size: SPOT_STALK_BOLTS, tool: 'spanner13' } },
      spotlamps: { ...PARTS.spotlamps, where: 'on the stalks' },
    });
    if (!spots.feed && !parts.redTerminal) throw new Error(`${id}: spotlamps wired to a battery it hasn't got`);
    jobs.spotlamps = spotJob(!!spots.feed);
  }
  if (MOT_SPECS[id]) {
    Object.assign(parts, {
      headlamp: { ...PARTS.headlamp, where: 'round the left headlamp, in the front wing', fixing: { screw: 'cross', tool: 'crossScrewdriver' } },
      wipers: { ...PARTS.wipers, where: 'at the foot of the windscreen' },
      horn: { ...PARTS.horn, where: 'behind the grille, on the left', fixing: { size: HORN_NUT, tool: 'spanner10' } },
    });
    jobs.electrics = ELECTRICS_STEPS;
  }
  return { ...spec, parts, jobs };
}

/** The body and kit's fixings across the flats, in mm (#1469): the blade's mount plate bolts on the socket set, its angle pin's nut on the 13 mm. */
export const BLADE_MOUNT_BOLTS = 13;
export const ANGLE_PIN_NUT = 13;

/**
 * Mending the crash damage by hand (#1469), on the bent wheel (jobWheel): jacked under the frame, the wheels spun and the track rods
 * sighted along, the wheel off with the socket set (`nut`, a bike's axle nut), the track rod trued at the vice (forced, it kinks the other
 * way), the wheel back on and its nuts done up: past the click a thread strips, and it creeps back.
 */
export function crashJob(nut: string): HandSteps {
  const bike = nut === 'axleNut';
  return {
    jack: { with: HAND, on: 'wheel', kit: 'jack' },
    look: { with: HAND, on: 'wheel', early: 'Jack it up first' },
    off: { with: 'socketSet', on: nut, off: true, early: 'Spin the wheels and sight along the rods first', ...(bike ? { text: 'Undo the axle nut and take the bent wheel out' } : {}) },
    true: { with: HAND, on: 'trackRod', kit: 'vice', early: 'Take the wheel off first', over: 'Forced it: the rod has kinked the other way' },
    on: { with: HAND, on: nut, back: true, early: 'Straighten it first', text: bike ? 'Put the wheel back in on its axle' : 'Put the wheel back on its hub' },
    tight: {
      with: 'socketSet', on: nut, early: 'Put the wheel back on first',
      strip: bike ? "The axle nut's thread has stripped: the wheel will work loose and pull" : "A wheel nut's thread has stripped: it will creep back out of true",
      ...(bike ? { text: 'Do the axle nut up: snug, not tight' } : {}),
    },
  };
}

/**
 * Cable-tying the cracked plastic by hand (#1469), a quad's: the crack looked over, a hole drilled either side of it for each tie with the
 * drill at the bench (pushed too hard, the crack runs on), the cable ties threaded through and pulled tight (too hard, one snaps), and the
 * tails snipped off with the pliers.
 */
export const PLASTIC_STEPS = {
  look: { with: HAND, on: 'plastic' },
  drill: { with: HAND, on: 'plastic', kit: 'drill', early: 'Look the crack over first', over: 'Pushed too hard: the crack has run on under the drill' },
  ties: { with: HAND, on: 'plastic', kit: 'cable ties', early: 'Drill the holes first', over: 'Pulled too hard: a cable tie has snapped' },
  trim: { with: 'pliers', on: 'plastic', early: 'Pull the cable ties through first' },
};

/** Taking the tarp off a barn find by hand (#1469): the old ropes undone, the tarp dragged off and folded up, all with empty hands. */
export const TARP_STEPS = {
  ropes: { with: HAND, on: 'tarp' },
  drag: { with: HAND, on: 'tarp', early: 'Untie the ropes first' },
  fold: { with: HAND, on: 'tarp', early: 'Drag it off first' },
};

/**
 * Fitting the snow blade by hand (#1469), the RB300's: the mount plate held up between the front wheels and its bolts done up with the socket
 * set (past the click one strips), the push frame slid on to its hinge by hand, the blade lifted on, the angle pin dropped in and its nut
 * done up with the 13 mm spanner (past the click it strips, and the pin rattles), and the lift strap hooked on the winch.
 */
export const SNOW_BLADE_STEPS = {
  plate: { with: 'socketSet', on: 'bladeMount', strip: "A mount plate bolt's thread has stripped: the blade will rattle about" },
  frame: { with: HAND, on: 'bladeMount', early: 'Bolt the mount plate up first', text: 'Slide the push frame on to the mount plate and pin its hinge' },
  pin: { with: 'spanner13', on: 'anglePin', early: 'Slide the push frame on first', strip: "The angle pin's nut has stripped: the pin will rattle about" },
  strap: { with: HAND, on: 'liftStrap', early: 'Pin the blade on first' },
};

/** Taking the snow blade off by hand (#1469): the strap unhooked, the hinge pin knocked out with the hammer, the mount plate unbolted with the socket set. */
export const SNOW_BLADE_OFF_STEPS = {
  strap: { with: HAND, on: 'liftStrap' },
  pin: { with: 'hammer', on: 'bladeFrame', early: 'Unhook the lift strap first' },
  plate: { with: 'socketSet', on: 'bladeMount', early: 'Knock the hinge pin out first' },
};

/**
 * Freeing the seized kickstart by hand (#1469), the old bike's: the clutch cover its shaft comes through off with the 10 mm spanner, the
 * shaft soaked in penetrating oil and tapped with the hammer, the pedal worked back and forth (forced, it bends), the shaft greased, the
 * cover back on with its bolts done up (past the click one strips) and a slow kick through.
 */
export const KICK_STEPS = {
  cover: { with: 'spanner10', on: 'clutchCover', off: true },
  oil: { with: HAND, on: 'kickStart', kit: 'penetrating oil', early: 'Take the clutch cover off first' },
  tap: { with: 'hammer', on: 'kickStart', early: 'Soak it in penetrating oil first' },
  work: { with: HAND, on: 'kickStart', early: 'Let it soak and tap it first', over: 'Forced it: the pedal has bent on its shaft' },
  grease: { with: HAND, on: 'kickStart', kit: 'grease', early: 'Work it free first' },
  refit: { with: 'spanner10', on: 'clutchCover', back: true, early: 'Grease the shaft first', strip: "A clutch cover bolt's thread has stripped: the kickstart will still be stiff" },
  kick: { with: HAND, on: 'kickStart', early: 'Put the clutch cover back on first' },
};

/** The quads with plastics to crack (#144): every quad built on the quad model, not the T185, which is built from its own (quad.js). */
const PLASTIC_QUADS = ['farm300', 'bruin', 'hornet', 'rb300', 'adder', 'asp', 'ursa', 'rusty'];
/** The barn finds, under their tarps (vehicle/barnFind.ts). */
const TARPED = ['rusty', 'plover'];

/**
 * `spec` with the body and kit jobs vehicle `id` of `kind` has (#1469): the crash damage on every one, the cracked plastic on a quad with
 * plastics, the tarp on a barn find, the snow blade on and off on the RB300 (snowBlade.js canFit) and the old bike's seized kickstart.
 */
function withBody(spec: VehicleJobSpec, id: string, kind: string): VehicleJobSpec {
  const nut = kind === 'bike' ? 'axleNut' : 'wheelNuts';
  const parts: HandParts = { ...spec.parts, trackRod: { ...PARTS.trackRod } };
  const jobs: Record<string, HandSteps> = { ...spec.jobs, crash: crashJob(nut) };
  if (PLASTIC_QUADS.includes(id)) {
    parts.plastic = { ...PARTS.plastic, where: 'where it has cracked, on a mudguard or the front plastics' };
    jobs.plasticTie = PLASTIC_STEPS;
  }
  if (TARPED.includes(id)) {
    parts.tarp = { ...PARTS.tarp, where: 'over it all, tied down with old ropes' };
    jobs.tarp = TARP_STEPS;
  }
  if (id === 'rb300') {
    Object.assign(parts, {
      bladeMount: { ...PARTS.bladeMount, where: 'up under the front, between the front wheels', fixing: { size: BLADE_MOUNT_BOLTS, tool: 'socketSet' } },
      bladeFrame: { ...PARTS.bladeFrame, where: "at its hinge on the mount plate" },
      anglePin: { ...PARTS.anglePin, where: "through the turntable at the push frame's nose", fixing: { size: ANGLE_PIN_NUT, tool: 'spanner13' } },
      liftStrap: { ...PARTS.liftStrap, where: "from the winch's hook down to the push frame" },
    });
    Object.assign(jobs, { snowBlade: SNOW_BLADE_STEPS, snowBladeOff: SNOW_BLADE_OFF_STEPS });
  }
  if (id === 'plover') {
    parts.kickStart = { ...PARTS.kickStart, where: 'on the right, its shaft through the clutch cover' };
    if (!parts.clutchCover) throw new Error('plover: a kickstart behind a clutch cover it has not got');
    jobs.kick = KICK_STEPS;
  }
  return { ...spec, parts, jobs };
}

/** A carb vehicle's carb parts (#1460): the carb with its slotted clamps, the float bowl with its cross-head screws, and `box`. */
function carbParts(box: string | null, where: string): HandParts {
  return {
    carb: { ...PARTS.carb, where, fixing: { screw: 'slotted', tool: 'flatScrewdriver' } },
    floatBowl: { ...PARTS.floatBowl, where: `under the carb`, fixing: { screw: 'cross', tool: 'crossScrewdriver' } },
    ...(box ? { [box]: { ...PARTS[box] } } : {}),
    washer: { ...PARTS.washer, where: 'in the barn, beside the bench' },
  };
}

/** A tap vehicle's tap parts (#1460). */
function tapParts(where: string): HandParts {
  return { fuelTap: { ...PARTS.fuelTap, where, fixing: { size: TAP_NUT, tool: 'spanner13' } }, washer: { ...PARTS.washer, where: 'in the barn, beside the bench' } };
}

/**
 * `spec` with the carb jobs (a carb `box`, or null; `carbAt` where its carb is in words), the tap job (`tapAt`, or none) and a barn find's
 * fuel job (`drain`) added (#1460). The air box clips a quad already names keep their place.
 */
function withFuel(spec: VehicleJobSpec, { carbAt = null, box = null, tapAt = null, drain = null, drainAt = '' }: FuelSpec = {}): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  if (carbAt) {
    const c = carbParts(box, carbAt);
    for (const [k, p] of Object.entries(c)) if (!parts[k]) parts[k] = p;
    if (box === 'airBoxClips' && !parts.airBoxClips.where) parts.airBoxClips.where = 'on the air box lid, under the seat';
    if (box === 'airBox' || box === 'airCleaner') parts[box].where = box === 'airBox' ? 'behind the engine' : 'on the right of the bay, under the bonnet';
    Object.assign(jobs, carbJobs(box));
  }
  if (tapAt) {
    Object.assign(parts, tapParts(tapAt));
    jobs.tap = TAP_STEPS;
  }
  if (drain) {
    parts[drain] = { ...PARTS[drain], where: drainAt, fixing: { screw: 'slotted', tool: 'flatScrewdriver' } };
    jobs.fuel = fuelJob(drain);
  }
  return { ...spec, parts, jobs };
}

/** A vehicle's wheel parts (#1459): the wheel, its nut (sized for its kind) and its tyre and valve. */
function wheelParts(kind: string): HandParts {
  const nut = kind === 'bike' ? 'axleNut' : 'wheelNuts';
  return { wheel: { ...PARTS.wheel }, [nut]: { ...PARTS[nut], fixing: { size: WHEEL_NUT_SIZES[kind], tool: 'socketSet' } }, tyre: { ...PARTS.tyre }, valve: { ...PARTS.valve } };
}

/** `spec` with the wheel jobs added for a vehicle of `kind` (#1459). */
function withWheels(spec: VehicleJobSpec, kind: string): VehicleJobSpec {
  const parts = wheelParts(kind);
  return { ...spec, kind, parts: { ...spec.parts, ...parts }, jobs: { ...spec.jobs, ...wheelJobs(parts.axleNut ? 'axleNut' : 'wheelNuts') } };
}

/** A quad's job spec (#1458): its plug where `where` says, a `size` mm hex, and the parts every quad's model names (quadModel.js, underSeat.js). */
function quadSpec(where: string, size: number, { shows = ['cylinderHead', 'cylinder'], fourStroke = true, battery = true, pull }: { shows?: string[], fourStroke?: boolean, battery?: boolean, pull?: number[] } = {}): VehicleJobSpec {
  return {
    shows, // what the parts sit on, shown through the bodywork with them while you work (handJobHost.js)
    parts: {
      plugCap: { ...PARTS.plugCap, where, ...(pull ? { pull } : {}) }, // `pull`: where it is stood, pulled off, beside the hole (the quads' own when not given)
      plug: { ...PARTS.plug, where: `${where}, under its cap`, fixing: { size, tool: 'plugSpanner' } },
      drainPlug: { ...PARTS.drainPlug, where: 'under the crankcase' },
      ...(fourStroke ? { tappetCovers: { ...PARTS.tappetCovers, where: 'on the front of the cylinder head' } } : {}),
      ...(battery ? { batteryTerminals: { ...PARTS.batteryTerminals, where: 'on the battery, under the seat' } } : {}),
      airBoxClips: { ...PARTS.airBoxClips, where: 'on the air box lid, under the seat' },
    },
    jobs: { plug: PLUG_STEPS },
  };
}

const ORDINAL = ['first', 'second', 'third', 'fourth'];

/**
 * A car's job spec (#1458): four plugs in a row along its head, under the bonnet, done one after another (`rounds`: each round's plug cap
 * and plug, the named nodes engineBay.js gives them). `side` says where they are in words; `hides`, what lifts off while the job is on
 * (the Griffin's engine cover).
 */
function carSpec(side: string, size: number, hides: string[] = []): VehicleJobSpec {
  const round = (i: number): HandParts => {
    const where = `the ${ORDINAL[i]} from the front, ${side}, under the bonnet`;
    return {
      plugCap: { ...PARTS.plugCap, node: `plugCap${i + 1}`, where }, // pulled off, it swings about its lead's joint (engineBay.js plugAndCap)
      plug: { ...PARTS.plug, node: `plugSeat${i + 1}`, where, fixing: { size, tool: 'plugSpanner' } },
    };
  };
  const rounds = [0, 1, 2, 3].map(round);
  return { shows: [], hides, parts: rounds[0], rounds, jobs: { plug: PLUG_STEPS } };
}

/**
 * Each converted vehicle's job spec, by spec id. `parts`: each part a step works on, the named node on the vehicle's model it is at
 * (quadModel.js), where it is in words for the guide, and the fixing it is if it is one (its size across the flats in mm, and the tool that
 * fits it). `shows`: the named nodes the parts sit on, drawn with them while the bodywork hides them. `jobs`: for each job by hand, its steps by the BenchJob step's id: what it is done `with` (a tool id or HAND) and `on` (a part),
 * `early`, what you're told when you try it before its turn, and `auto` for one that follows on from the step before by itself. A step the vehicle hasn't got (no cap on a plug that has none) is `null`,
 * and the job goes straight past it.
 */
const ENGINE_SPECS: Record<string, VehicleJobSpec | undefined> = {
  farm300: {
    shows: ['cylinderHead', 'cylinder'], // what the parts sit on, shown through the bodywork with them while you work (handJobHost.js)
    parts: {
      plugCap: { ...PARTS.plugCap, where: 'on the left of the cylinder head' },
      plug: { ...PARTS.plug, where: 'in the cylinder head, under its cap', fixing: { size: 16, tool: 'plugSpanner' } },
      drainPlug: { ...PARTS.drainPlug, where: 'under the crankcase' },
      tappetCovers: { ...PARTS.tappetCovers, where: 'on the front of the cylinder head' },
      batteryTerminals: { ...PARTS.batteryTerminals, where: 'on the battery, under the seat' },
      airBoxClips: { ...PARTS.airBoxClips, where: 'on the air box lid, under the seat' },
    },
    jobs: { plug: PLUG_STEPS },
  },
  // The other quads (#1458): each one's plug where quadModel.js puts its cap, and the hex of the kind of plug it takes: 18 mm on the bigger
  // four-strokes, 21 mm on the two-strokes' long-reach plugs, 16 mm on the small four-strokes like the Farm 300.
  bruin: quadSpec('on top of the cylinder head, under the tank', 18, { shows: ['cylinder'] }), // water-cooled: a squat head with no name of its own
  ursa: quadSpec('on the left of the cylinder head, under the tank', 16),
  rb300: quadSpec('on the left of the cylinder head, under the tank', 18),
  shepherd: quadSpec('on the right of the cylinder head', 18, { shows: [], pull: [0.03, 0.004, 0] }), // the bikes' and the three-wheeler's engines are in the open
  clipper: quadSpec('on the front of the cylinder head, under the bonnet', 16, { battery: false, fourStroke: false }), // its cap swings off about its lead (mowerEngine.ts); its head is behind the lamps (#2342)
  hornet: quadSpec('on the left of the cylinder head', 21, { fourStroke: false }),
  adder: quadSpec('on top of the cylinder head, under the tank', 21, { shows: ['cylinder'], fourStroke: false }),
  asp: quadSpec('in the front of the engine, in the middle of the cylinder head', 21, { fourStroke: false, battery: false }),
  tz65: quadSpec('on top of the cylinder head', 21, { shows: [], fourStroke: false, pull: [0.026, 0.012, 0] }),
  t185: quadSpec('on the left of the cylinder head', 21, { shows: [], fourStroke: false, pull: [0.02, -0.045, 0.02] }),
  // The old bike: its plug leaning back out of the top of the head, and its points under the round cover on the left of the crankcase.
  plover: {
    shows: [],
    parts: {
      plugCap: { ...PARTS.plugCap, where: 'on top of the cylinder head', pull: [0.032, 0.004, 0] }, // stood on the head beside the hole
      plug: { ...PARTS.plug, where: 'in the top of the cylinder head, under its cap', fixing: { size: 21, tool: 'plugSpanner' } },
      pointsCover: { ...PARTS.pointsCover, where: 'on the left of the crankcase', fixing: { screw: 'slotted', tool: 'flatScrewdriver' } }, // a cross-head cams out of them
      points: { ...PARTS.points, where: 'under the magneto cover, on the left of the crankcase' },
    },
    jobs: {
      plug: PLUG_STEPS,
      points: {
        cover: { with: 'flatScrewdriver', on: 'pointsCover', off: true },
        file: { with: 'pointsFile', on: 'points', early: 'The magneto cover is still on' },
        gap: { with: 'feelerGauge', on: 'points', early: 'Clean the contacts before you set the gap', over: "You forced the gauge and snapped a blade off it: the gap's opened too wide" },
        refit: { with: 'flatScrewdriver', on: 'pointsCover', back: true, early: 'Set the gap before the cover goes back' },
      },
    },
  },
  // The cars: their plugs in a row along the head. The Tor's are in the side of its head under the distributor's leads, the Finch's in the
  // front of its head, the Griffin's in the top of its head under the black engine cover, which lifts off while you change them.
  tor: carSpec('on the left of the head', 21),
  finch: carSpec('in the front of the head', 16),
  griffin: carSpec('in the top of the head', 16, ['engineCover']),
};

/** Every vehicle's kind, for its wheels (#1459): as its workshop manual has it (manual.js VEHICLE_BOOKS), the rusty quad a quad. */
export const VEHICLE_KINDS: Record<string, string> = {
  farm300: 'quad', bruin: 'quad', hornet: 'quad', rb300: 'quad', adder: 'quad', asp: 'quad', t185: 'quad', ursa: 'quad', rusty: 'quad',
  tz65: 'bike', shepherd: 'bike', plover: 'bike', clipper: 'mower', hartley: 'tractor', yak: 'utv',
  tor: 'car', crag: 'car', finch: 'car', griffin: 'car', vauclair: 'car',
};

/**
 * Where each vehicle with a carb, a fuel tap or varnished fuel to drain has them (#1460), for `withFuel`: the injected and the diesel
 * engines have no carb, and only the quads and bikes a fuel tap. A quad's air box lid comes off by its clips under the seat.
 */
interface FuelSpec {
  carbAt?: string | null;
  box?: string | null;
  tapAt?: string | null;
  drain?: string | null;
  drainAt?: string;
}
const QUAD_CARB = { carbAt: 'behind the cylinder, under the tank', box: 'airBoxClips' };
const FUEL_SPECS: Record<string, FuelSpec | undefined> = {
  farm300: { ...QUAD_CARB, tapAt: 'under the tank, on the left' },
  bruin: { ...QUAD_CARB, tapAt: 'under the tank, on the right' },
  hornet: { carbAt: 'behind the cylinder', box: 'airBoxClips', tapAt: 'on a silver plate under the left of the tank' },
  rb300: { ...QUAD_CARB, tapAt: 'under the tank, at the back on the left' },
  adder: { ...QUAD_CARB, tapAt: 'under the tank, on the right' },
  asp: { carbAt: 'on the right, over the cylinder', box: 'airBoxClips', tapAt: 'under the tank, on the left' },
  tz65: { carbAt: 'behind the cylinder', box: 'airBox', tapAt: "on the tank's left edge" },
  t185: { carbAt: 'behind the cylinder', box: 'airBox', tapAt: "on the tank's left edge" },
  shepherd: { carbAt: 'behind the cylinder', tapAt: 'under the tank, on the left' },
  clipper: { carbAt: 'on the left of the engine, under the bonnet', tapAt: 'under the back of the bonnet, on the left' },
  plover: { carbAt: 'behind the cylinder', tapAt: 'under the tank, on the left', drain: 'fuelLine', drainAt: 'from the fuel tap down to the carb' },
  rusty: { ...QUAD_CARB, tapAt: 'under the tank', drain: 'sedimentBowl', drainAt: 'under the fuel tap' }, // whichever quad it was, its carb, tap and bowl are where every quad's are
  tor: { carbAt: 'on the right of the engine, under the bonnet', box: 'airCleaner' },
  finch: { carbAt: 'at the back of the head, under the air cleaner', box: 'airCleaner' },
};

/** The rusty quad (#1460): any of the regular quads under its rust, so its carb shows through its tank by the barrel every quad names. */
const FOUND_SPECS: Record<string, VehicleJobSpec | undefined> = { rusty: { shows: ['cylinder'], parts: {}, jobs: {} } };

/** The tuning jobs' fixings (#1470): the throttle stop's locknut 10 mm, so the 13 mm slips; a CVT's spring bolts on the socket set. */
export const STOP_LOCKNUT = 10;

/**
 * Where the throttle stop is (#1878), by kind of vehicle: a marker each for the locknut and the screw by the throttle's housing (`near`, the
 * first of those the model has), each `nudge` from it in its frame. On a quad's thumb throttle housing (the Bruin's were 15 cm in along its
 * cable, under the bar, 4 cm apart) the locknut is against the housing's back face and the slotted head of the screw 5 cm on; on a bike's
 * twist grip, whose housing is at the grip's inner end, the locknut is against the housing and the screw out along the grip. Each is more
 * than a target's width from the other, so each is pointed at on its own, and no further from what the model draws than a target is wide.
 * Anything else has it at the throttle's end, beside the cable, the screw under the locknut; the mower's on the far side of its cable from
 * the engine, where its shroud is. By the vehicle's id first, then its kind. No model draws the screw.
 */
export const STOP_AT: Record<string, { near: string[], nut: number[], screw: number[] }> = {
  quad: { near: ['thumbHousing', 'throttleCable'], nut: [0, 0.008, -0.03], screw: [0, 0.008, -0.08] },
  ...Object.fromEntries(['farm300', 'bruin', 'rb300', 'rusty', 'ursa'].map((id) => [id, { near: ['thumbHousing', 'throttleCable'], nut: [0, 0.008, -0.03], screw: [0.045, 0.004, 0] }])), // on the cable's end: their housings are short (#2366)
  hornet: { near: ['thumbHousing', 'throttleCable'], nut: [0, 0.008, -0.03], screw: [0.010, 0.060, -0.003] }, // the limiter's own long screw, up out of the top of its housing (#2367)
  bike: { near: ['gripRight', 'throttleCable'], nut: [0.025, 0, -0.03], screw: [-0.025, 0, -0.03] },
  linkage: { near: ['throttleCable'], nut: [0.06, 0.012, -0.03], screw: [0.06, -0.038, -0.03] },
  clipper: { near: ['throttleCable'], nut: [0.01, 0.004, -0.022], screw: [0.01, -0.046, -0.045] },
};
/**
 * Where an idle screw sits on a vehicle whose carb or throttle is drawn smaller or higher than the rest (#1878), from the carb or the
 * cable's middle: the mower's on the engine's side of its little carb, the Ursa's up by its bar, as PARTS has them would be in the air.
 */
const IDLE_AT: Record<string, number[]> = { clipper: [-0.01, 0.025, 0.05], ursa: [-0.06, 0.03, 0] };
/** The Finch's rev limiter's plug, by its first plug lead under the bonnet: where PARTS has it would be 9 cm in the air past its head (#1878). */
const REV_AT: Record<string, number[]> = { finch: [0, -0.09, 0.03] };
/**
 * Where on the throttle's end each vehicle's cable is pointed at, from its marker, clear of the idle screw and the stop beside it by more
 * than the open box's targets are wide, and on what the model draws there (#1878: at the marker a look at it took the idle screw).
 */
const CABLE_AT: Record<string, number[]> = {
  hartley: [0.02, 0, 0], crag: [0.04, -0.02, 0], vauclair: [0.02, 0, 0], tor: [-0.02, -0.06, -0.04], finch: [-0.02, -0.02, -0.02], griffin: [0, 0, 0.04],
  clipper: [-0.02, -0.04, -0.08], tz65: [0.049, 0.051, 0.023],
};
export const PULLEY_BOLTS = 8;

const TWO_STROKES = ['hornet', 'adder', 'asp', 'tz65', 't185', 'plover', 'rusty']; // the rusty quad may be one: the bench asks its engine
const DIESELS = ['hartley', 'yak', 'crag', 'vauclair'];

/** What a setting pushed past the end of its travel does (#1470), for each part's turn step. */
const FORCED: Record<string, string | undefined> = {
  idleScrew: "Forced it past the end: the idle screw's slot has stripped",
  pumpIdle: "Forced it past the end: the idle screw's slot has stripped",
  mixtureScrew: "Screwed it hard in against its seat: far too hard for a needle",
  mainJet: 'There is no jet in the kit past that one',
  stopScrew: "Forced past the end: the stop screw's slot has stripped",
  revLimiter: "Forced the dial against its stop: it snapped back, no harm done this time",
  clutchSprings: 'There are no springs in the set past those',
  pulleySprings: 'There are no springs in the set past those',
  valve: 'Too much air: the tyre was blown up past what it is rated for',
};

/** The bleed screw on a diesel's fuel filter head, across the flats in mm (#1613): the 10 mm spanner, and the 13 mm slips. */
export const BLEED_SCREW = 10;

/**
 * Where each vehicle's tank cap is for pumping the tank out (#1613), where it isn't the `tankCap` its model names: a car's behind its fuel
 * flap, or a marker at `spot` (the model's own frame, x to the left) on the body where the filler is, as the model draws none to name.
 */
const FILLERS: Record<string, { key: string, where?: string, spot?: number[] } | undefined> = {
  hartley: { key: 'tankCap', where: 'on the left of the cowl, ahead of the dash' },
  finch: { key: 'fuelFlap', where: 'on the right side, just behind the door' },
  vauclair: { key: 'fuelFlap', where: 'behind the fuel flap, on the right rear quarter' },
  tor: { key: 'tankFiller', spot: [-0.86, 1.135, -0.69], where: 'high on the right side, behind the door' },
  crag: { key: 'tankFiller', spot: [-0.79, 0.955, -1.62], where: 'on the right side, behind the rear wheel' },
  griffin: { key: 'fuelFlap', where: 'behind the fuel flap, on the right rear quarter' },
  yak: { key: 'tankFiller', spot: [-0.688, 0.522, -0.02], where: 'in the box under the right end of the bench' },
  clipper: { key: 'tankFiller', spot: [-0.098, 0.985, 0.082], where: 'on the right of the dash' },
};

/** Where a diesel's engine is got at, for the lift pump's words (#1613): the tractor's is in the open. */
const DIESEL_ENGINE_AT: Record<string, string | undefined> = { yak: 'under the bed', crag: 'under the bonnet', vauclair: 'under the bonnet' };

/** The tap vehicles whose sediment bowl isn't drawn (#1613): a marker under the fuel tap; the old bike's water runs out at its fuel line. */
const BOWL_UNDER_TAP = ['tz65', 't185', 'shepherd', 'clipper'];

/**
 * `spec` with the toolbox's fuel jobs by hand (#1613), after the carb and the fuel's (#1460), whose carb, tap and drain parts it uses:
 * bleeding at the lift pump on the diesels, pumping the tank out on every vehicle (the carb's float bowl drained with the cross-head
 * screwdriver, a diesel's fuel filter with the flat one, nothing more on an injected engine), and the water let out of the sediment bowl
 * on every petrol vehicle with a fuel tap.
 */
function withFuelAir(spec: VehicleJobSpec, id: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  const diesel = DIESELS.includes(id);
  const at = (key: string, extra: Partial<HandPart>): HandPart => (parts[key] = { ...PARTS[key], ...parts[key], ...extra });
  if (diesel) {
    const under = DIESEL_ENGINE_AT[id] ? `, ${DIESEL_ENGINE_AT[id]}` : ''; // the bonnet up or the bed tipped first
    at('liftPump', { where: `on the side of the block${under}` });
    at('fuelFilter', { where: `on the side of the block, above the lift pump${under}`, fixing: { screw: 'slotted', tool: 'flatScrewdriver' } });
    at('bleedScrew', { where: `on the fuel filter's head${under}`, fixing: { size: BLEED_SCREW, tool: 'spanner10' } });
    jobs.bleed = {
      open: { with: 'spanner10', on: 'bleedScrew' },
      pump: { with: HAND, on: 'liftPump', early: 'Slacken the bleed screw first' },
      close: { with: 'spanner10', on: 'bleedScrew', early: 'Pump the air out first', strip: "The bleed screw's thread has stripped: it will let air back in" },
    };
  }
  const f = FILLERS[id] ?? { key: 'tankCap' };
  at(f.key, { ...(f.where ? { where: f.where } : {}), ...(f.spot ? { spot: f.spot } : {}) });
  if (!parts[f.key].where) parts[f.key] = { ...parts[f.key], where: 'on top of the tank' };
  const cap = f.key === 'tankCap'; // a screw cap that comes off and goes back; behind a flap or at a marker, it stays where it is
  const drain = diesel ? 'fuelFilter' : parts.floatBowl ? 'floatBowl' : null;
  const driver = drain === 'floatBowl' ? 'crossScrewdriver' : 'flatScrewdriver';
  jobs.pumpOut = {
    cap: { with: HAND, on: f.key, off: cap || undefined, ...(f.key === 'fuelFlap' ? { text: 'Open the fuel flap and take the tank cap off' } : {}) },
    pump: { with: HAND, on: f.key, kit: 'hand pump', early: 'Take the tank cap off first' },
    bowl: drain ? { with: driver, on: drain, early: 'Pump the tank out first', ...(diesel ? { text: "Undo the fuel filter's drain screw and let the rest run out" } : {}) } : null,
    shut: drain ? { with: driver, on: drain, early: 'Let it run out first', strip: diesel ? "The fuel filter's drain screw has stripped: it weeps diesel" : "The float bowl's drain screw has stripped: it weeps fuel" } : null,
    capOn: { with: HAND, on: f.key, back: cap || undefined, early: drain ? 'Do the drain screw up first' : 'Pump the tank out first' },
  };
  if (parts.fuelTap && !diesel) {
    const line = id === 'plover';
    const bowl = line ? 'fuelLine' : 'sedimentBowl';
    if (line) at('fuelLine', { where: 'from the fuel tap down to the carb', fixing: { screw: 'slotted', tool: 'flatScrewdriver' } });
    // On its pipe 7 cm under the tap (#1878: at 4 cm the T185's was inside the plug cap's target, by its tap); the TZ 65's under it and back
    // along its hose, as 7 cm straight down is in the air.
    else at('sedimentBowl', { where: 'under the fuel tap', fixing: { screw: 'slotted', tool: 'flatScrewdriver' }, ...(BOWL_UNDER_TAP.includes(id) ? { near: ['fuelTap'], offset: id === 'tz65' ? [0, -0.055, -0.025] : [0, -0.07, 0] } : {}) });
    jobs.water = {
      tray: { with: HAND, on: bowl, ...(line ? { text: 'Put a tray under the fuel line' } : {}) },
      open: { with: 'flatScrewdriver', on: bowl, early: 'Put a tray under it first', ...(line ? { text: 'Slacken the fuel line\'s clip and let it run until the fuel comes clean' } : {}) },
      shut: { with: 'flatScrewdriver', on: bowl, early: 'Let the water run out first', strip: line ? "The fuel line's clip has stripped: it weeps fuel" : "The drain screw's thread has stripped: the bowl weeps fuel", ...(line ? { text: "Do the fuel line's clip up: snug, not tight" } : {}) },
    };
  }
  return { ...spec, parts, jobs };
}

/** A diesel's sump drain plug across the flats, in mm (#1614): the 13 mm spanner, and the 10 mm slips. */
export const DRAIN_PLUG = 13;

/** The vehicles whose starter motor can stick (stickyStarter.js canStick: an electric start on a petrol engine), for the tap (#1614). */
const STICKY_STARTERS = ['farm300', 'bruin', 'hornet', 'rb300', 'adder', 'asp', 'ursa', 'shepherd', 'clipper', 'tor', 'finch', 'griffin'];

/** Where each kind of vehicle's starter motor is, in words (#1614). */
const STARTER_AT: Record<string, string | undefined> = { quad: 'low on the front of the crankcase', bike: 'low on the front of the crankcase', mower: 'on the side of the engine, under the bonnet', car: 'low on the back of the block, by the gearbox' };

/** The diesels' oil filler and dipstick where the model draws none to name (#1614): markers by the engine mounts. */
const DIESEL_OIL_MARKS: Record<string, Partial<HandPart> | undefined> = {
  oilFiller: { near: ['engineMounts'], offset: [0, 0.3, 0.05] },
  dipstick: { near: ['engineMounts'], offset: [0, 0.22, -0.1] },
};

/**
 * `spec` with the toolbox's engine jobs by hand (#1614): the service on every vehicle with a plug job (its steps and a car's rounds, the
 * new plug gapped with the feeler gauge, a four-stroke's dipstick dipped once at the end) and on the diesels (the oil changed at the
 * drain plug, filled at the filler and dipped); the engine mounts nipped up on every vehicle that has them; the battery terminals cleaned
 * on every vehicle with a battery, the seat off or the bonnet up first; the starter tapped where it can stick; and a two-stroke's top end
 * stripped down and freed.
 */
function withEngineYard(spec: VehicleJobSpec, id: string, kind: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  const at = (key: string, extra: Partial<HandPart>): HandPart => (parts[key] = { ...PARTS[key], ...parts[key], ...extra });
  const diesel = DIESELS.includes(id);
  const dip = parts.dipstick ? { with: HAND, on: 'dipstick', last: true, early: spec.rounds ? `Do all ${spec.rounds.length} plugs first` : 'Do the new plug up first' } : null;
  if (spec.jobs.plug) {
    jobs.yardService = {
      ...PLUG_STEPS,
      gap: { with: 'feelerGauge', on: 'plug', early: 'Get the old plug out first', over: 'Closed the gap up too far: the gauge is pinched in it' },
      fit: { ...PLUG_STEPS.fit, early: "Set the new plug's gap first" },
      tight: { ...PLUG_STEPS.tight, early: 'There is no new plug in to nip up yet', strip: "The plug's thread has stripped: it will never seal right" },
      drain: null,
      plugIn: null,
      fill: null,
      dip,
    };
  } else if (diesel && parts.sump) {
    const model = (key: string): Partial<HandPart> | undefined => (['crag', 'vauclair'].includes(id) ? {} : DIESEL_OIL_MARKS[key]); // the Crag's and the Vauclair's bays draw them
    at('drainPlug', { where: 'under the sump', near: ['sump'], offset: [0, -0.04, 0], fixing: { size: DRAIN_PLUG, tool: 'spanner13' } });
    at('oilFiller', { where: id === 'yak' ? 'on top of the engine, under the bed' : id === 'hartley' ? 'on top of the engine, under the bonnet' : 'on the rocker cover, under the bonnet', ...model('oilFiller') });
    at('dipstick', { where: 'on the side of the block', ...model('dipstick') });
    jobs.yardService = {
      lead: null, out: null, look: null, gap: null, fit: null, tight: null,
      drain: { with: 'spanner13', on: 'drainPlug', kit: 'drain tray' },
      plugIn: { with: 'spanner13', on: 'drainPlug', early: 'Let the old oil drain out first', strip: "The drain plug's thread has stripped: it weeps oil" },
      fill: { with: HAND, on: 'oilFiller', kit: 'oil bottle', early: 'Do the drain plug up first', over: 'Past the top mark: it will want some draining back out' },
      dip: { with: HAND, on: 'dipstick', early: 'Pour the new oil in first' },
    };
  }
  if (parts.engineMounts) {
    jobs.nipMounts = {
      slack: { with: 'socketSet', on: 'engineMounts' },
      washer: { with: HAND, on: 'engineMounts', kit: 'washer', early: 'Slacken the mount bolts first' },
      nip: { with: 'socketSet', on: 'engineMounts', early: 'Pack a washer under the worst first', strip: "A mount bolt's thread has stripped: it will not pull up" },
    };
  }
  const battery = BATTERY_SPECS[id];
  if (battery && parts.redTerminal) {
    const cover = battery.cover;
    const bonnet = cover === 'bonnet';
    const strip = "The terminal's thread has stripped: the clamp will not grip the post";
    jobs.cleanTerminals = {
      open: cover ? { with: HAND, on: cover, opens: true, ...(bonnet ? { text: 'Open the bonnet' } : {}) } : null,
      blackOff: { with: 'spanner10', on: 'blackTerminal', early: cover ? (bonnet ? 'Open the bonnet first' : 'Lift the seat off first') : undefined },
      redOff: { with: 'spanner10', on: 'redTerminal', early: 'Undo the black terminal first: always the black first' },
      scrub: { with: 'wireBrush', on: 'battery', early: 'Undo both terminals first' },
      grease: { with: HAND, on: 'battery', kit: 'grease', early: 'Scrub the posts bright first' },
      redOn: { with: 'spanner10', on: 'redTerminal', early: 'Grease the posts first', strip },
      blackOn: { with: 'spanner10', on: 'blackTerminal', early: 'The red goes on before the black: the black is always last', strip },
      close: cover ? { with: HAND, on: cover, opens: false, early: 'Do the black terminal up first', ...(bonnet ? { text: 'Close the bonnet' } : {}) } : null,
    };
  }
  if (STICKY_STARTERS.includes(id)) {
    at('starterMotor', { where: STARTER_AT[kind] ?? STARTER_AT.quad });
    jobs.tapStarter = { tap: { with: 'spanner13', on: 'starterMotor', over: "Hit it too hard: you have dented the starter's case" } };
  }
  if (spec.jobs.topEnd) {
    jobs.stripDown = {
      head: HEAD_OFF,
      barrel: { with: HAND, on: 'barrel', early: 'Take the head off first' },
      clean: { with: HAND, on: 'piston', kit: 'emery cloth', early: 'Ease the barrel up first' },
      refit: { with: HAND, on: 'barrel', early: 'Rub the scuffing off first' },
      tight: headOn('Ease the barrel back down first'),
    };
  }
  return { ...spec, parts, jobs };
}

/** The pod clamp's screw (#1615): slotted, on the flat screwdriver, as the panel's pod job always wanted a screwdriver; the cross-head cams out. */
const POD_CLAMP: Fixing = { screw: 'slotted', tool: 'flatScrewdriver' };

/** Where each vehicle's pod sits (#1615): those whose models have a pod mount (Quad.fitPod), the rusty quad's as any quad's. */
const POD_AT: Record<string, string | undefined> = { quad: 'on the handlebars, above the dash', bruin: 'on top of the dash, ahead of the handlebars', bike: 'on the handlebars, by the clocks', mower: 'on the dash, in front of the wheel', tractor: 'on its post on top of the cowl' };
const POD_VEHICLES = ['farm300', 'bruin', 'hornet', 'rb300', 'adder', 'asp', 'ursa', 'rusty', 't185', 'tz65', 'shepherd', 'plover', 'clipper', 'hartley'];

/**
 * `spec` with the toolbox's kit jobs by hand (#1615): the silencer off and back on with the 10 mm spanner on its bolts, on every petrol
 * vehicle with a silencer (a diesel's stays on, as the panel's did); and an analogue or digital pod fitted to its mount, or taken off, its
 * clamp done up or undone with the flat screwdriver: snug, as past it the clamp cracks.
 */
function withKitYard(spec: VehicleJobSpec, id: string, kind: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  if (parts.silencer && !DIESELS.includes(id)) {
    const strip = "A bolt's thread has stripped: the silencer will rattle and blow";
    jobs.silencerOff = { bolts: { with: 'spanner10', on: 'silencer' }, off: { with: HAND, on: 'silencer', early: "Undo the silencer's bolts first" } };
    // `back`: offered up where it goes, as it is off the model until then (#1878: nothing was there to point at).
    jobs.silencerOn = { on: { with: HAND, on: 'silencer', back: true }, bolts: { with: 'spanner10', on: 'silencer', early: 'Offer the silencer up first', strip } };
  }
  if (POD_VEHICLES.includes(id)) {
    parts.podClamp = { ...PARTS.podClamp, where: POD_AT[id] ?? POD_AT[kind] ?? POD_AT.quad, fixing: POD_CLAMP };
    const fit = {
      on: { with: HAND, on: 'podClamp' },
      clamp: { with: 'flatScrewdriver', on: 'podClamp', early: 'Sit the pod on its mount first', over: 'Done up too tight: the clamp has cracked, and the pod turns on its mount' },
    };
    Object.assign(jobs, { podAnalogue: fit, podDigital: fit, podOff: { clamp: { with: 'flatScrewdriver', on: 'podClamp' }, off: { with: HAND, on: 'podClamp', early: 'Undo its clamp first' } } });
  }
  return { ...spec, parts, jobs };
}

/**
 * `spec` with the toolbox's adjustments as jobs by hand (#1470), as the panel shows them: the idle on every vehicle (on its carb, or at the
 * throttle's end), the mixture on a carb, the main jet on a two-stroke's carb, the throttle stop and the rev limiter on petrol, the clutch
 * springs where a clutch or belt cover comes off, the tyres on every vehicle, and back to stock on every one, with a step for each setting
 * it has. After the drive's (#1466), whose parts it finds its throttle's end and covers among.
 */
function withTuning(spec: VehicleJobSpec, id: string): VehicleJobSpec {
  const parts = { ...spec.parts };
  const jobs = { ...spec.jobs };
  const carb = !!parts.carb;
  const petrol = !DIESELS.includes(id);
  const at = (key: string, where: string | null | undefined, fixing?: Fixing): HandPart => (parts[key] = { ...PARTS[key], where, ...(fixing ? { fixing } : {}) });
  const turnOn = (on: string, w = 'flatScrewdriver'): HandSteps => ({ turn: { with: w, on, over: FORCED[on] ?? FORCED.valve } });
  const stock: Record<string, HandStep | undefined> = {};
  if (CABLE_AT[id] && parts.throttleCable) parts.throttleCable = { ...parts.throttleCable, nudge: CABLE_AT[id] };
  const idle = carb ? 'idleScrew' : parts.throttleCable ? 'pumpIdle' : null;
  if (idle) {
    at(idle, carb ? `on the side of the carb, ${parts.carb.where}` : `by the throttle's end, ${parts.throttleCable.where}`, { screw: 'slotted', tool: 'flatScrewdriver' });
    if (IDLE_AT[id]) parts[idle] = { ...parts[idle], nudge: IDLE_AT[id] };
    jobs.idleUp = turnOn(idle);
    jobs.idleDown = turnOn(idle);
    stock.idle = { with: 'flatScrewdriver', on: idle };
  }
  if (carb && petrol) {
    at('mixtureScrew', `on the side of the carb, ${parts.carb.where}`, { screw: 'slotted', tool: 'flatScrewdriver' });
    jobs.leaner = turnOn('mixtureScrew');
    jobs.richer = turnOn('mixtureScrew');
    stock.mixture = { with: 'flatScrewdriver', on: 'mixtureScrew' };
  }
  if (carb && TWO_STROKES.includes(id) && parts.floatBowl) {
    at('mainJet', 'in the carb, under the float bowl', { screw: 'slotted', tool: 'flatScrewdriver' });
    const steps = {
      bowl: { with: 'crossScrewdriver', on: 'floatBowl', off: true },
      out: { with: 'flatScrewdriver', on: 'mainJet', early: 'The float bowl is still on' },
      turn: { with: HAND, on: 'mainJet', early: 'Take the old jet out first', over: FORCED.mainJet },
      in: { with: 'flatScrewdriver', on: 'mainJet', early: 'Pick the jet you want first', strip: "The jet's in, but its thread has stripped in the carb: it will weep fuel" },
      refit: { with: HAND, on: 'floatBowl', back: true, early: 'Screw the jet in first' },
      tight: { with: 'crossScrewdriver', on: 'floatBowl', early: 'Put the bowl back first', strip: "The bowl's back on, but a screw's thread is stripped: it will weep fuel" },
    };
    jobs.jetBigger = steps;
    jobs.jetSmaller = steps;
    stock.jet = { with: 'flatScrewdriver', on: 'mainJet' };
  }
  // The rusty quad's throttle has its stop like any quad's, at the thumb throttle every quad model names (quadModel.js), though its cable
  // has no job of its own (#1466).
  const cable = parts.throttleCable ?? (id === 'rusty' ? { ...PARTS.throttleCable, where: 'at the thumb throttle on the right of the handlebars', tune: true } : null);
  if (cable && !parts.throttleCable) parts.throttleCable = cable;
  if (petrol && cable) {
    const where = cable.where;
    const stop = STOP_AT[id] ?? STOP_AT[VEHICLE_KINDS[id]] ?? STOP_AT.linkage;
    parts.stopNut = { ...at('stopNut', where, { size: STOP_LOCKNUT, tool: 'spanner10' }), near: stop.near, nudge: stop.nut };
    parts.stopScrew = { ...at('stopScrew', where, { screw: 'slotted', tool: 'flatScrewdriver' }), near: stop.near, nudge: stop.screw };
    const steps = {
      nut: { with: 'spanner10', on: 'stopNut' },
      turn: { with: 'flatScrewdriver', on: 'stopScrew', early: 'Undo the locknut first', over: FORCED.stopScrew },
      lock: { with: 'spanner10', on: 'stopNut', early: 'Set the stop screw first', strip: "The locknut's on, but its thread has stripped: the stop will creep" },
    };
    jobs.stopOut = steps;
    jobs.stopIn = steps;
    stock.limiter = { with: 'flatScrewdriver', on: 'stopScrew' };
  }
  if (petrol) {
    at('revLimiter', 'in the ignition loom, by the plug lead', { screw: 'slotted', tool: 'flatScrewdriver' });
    if (REV_AT[id]) parts.revLimiter = { ...parts.revLimiter, offset: REV_AT[id] };
    const steps = {
      unplug: { with: HAND, on: 'revLimiter' },
      turn: { with: 'flatScrewdriver', on: 'revLimiter', early: 'Pull its plug apart first', over: FORCED.revLimiter },
      plug: { with: HAND, on: 'revLimiter', early: 'Set the dial first' },
    };
    jobs.revsUp = steps;
    jobs.revsDown = steps;
    stock.revs = { with: 'flatScrewdriver', on: 'revLimiter' };
  }
  const cover = parts.clutchCover ? 'clutchCover' : parts.beltCover ? 'beltCover' : null;
  if (cover) {
    const springs = cover === 'clutchCover' ? 'clutchSprings' : 'pulleySprings';
    const bolts = cover === 'clutchCover' ? { size: 10, tool: 'spanner10' } : { size: PULLEY_BOLTS, tool: 'socketSet' };
    at(springs, cover === 'clutchCover' ? parts.clutch?.where ?? 'under the clutch cover' : 'on the drive pulley, under the belt cover', bolts);
    const coverTool = needs(parts[cover].fixing, `the ${cover}'s fixing`).tool;
    const steps = {
      cover: { with: coverTool, on: cover, off: true },
      bolts: { with: bolts.tool, on: springs, early: 'Take the cover off first' },
      turn: { with: HAND, on: springs, early: 'Undo the spring bolts first', over: FORCED[springs] },
      tight: { with: bolts.tool, on: springs, early: 'Swap the springs first', strip: "The springs are in, but a bolt's thread has stripped: one spring is loose" },
      back: { with: coverTool, on: cover, back: true, early: 'Do the spring bolts up first' },
    };
    const [up, down, step] = cover === 'clutchCover' ? ['clutchStiffer', 'clutchSofter', 'clutch'] : ['pulleyStiffer', 'pulleySofter', 'pulley'];
    jobs[up] = steps;
    jobs[down] = steps;
    stock[step] = { with: bolts.tool, on: springs };
  }
  // Where each valve is, for the line under the crosshair (it read "undefined" until the foot pump made it the way to a tyre, #2121).
  for (const w of VALVE_WHEELS) parts[`valve_${w}`] = { ...PARTS[`valve_${w}`], where: `on the ${WHEEL_SAID[w]} wheel's rim` };
  const valves = Object.fromEntries(VALVE_WHEELS.map((w) => [w, { with: HAND, on: `valve_${w}`, kit: 'compressor', over: FORCED.valve, early: 'Do the tyres in turn, front left first' }]));
  jobs.tyresUp = valves;
  jobs.tyresDown = valves;
  stock.tyres = { with: HAND, on: 'valve_fl', kit: 'compressor' };
  jobs.stock = Object.fromEntries(JOBS.stock.steps.map(({ id }) => [id, stock[id] ?? null]));
  return { ...spec, parts, jobs };
}

/**
 * A tyre job's spec with no compressor's line to work it (#2121): pumped up on the foot pump, a valve at a time and slower (`pumped`), the
 * tyre forced as the compressor's air forces it; let down with a thumb on the valve; back to stock's tyres brought back on the foot pump.
 * Any other job's spec is as it was.
 */
export function airByHand(spec: HandJobSpec, kind: string): HandJobSpec {
  const said = (on: string): string => WHEEL_SAID[on.replace(/^valve_/, '')] ?? 'front left';
  const swap = (a: HandStep | null): HandStep | null => {
    if (!a || a.kit !== 'compressor') return a;
    const rest: HandStep = { ...a };
    delete rest.kit;
    if (kind === STOCK_KIND) return { ...rest, with: 'footPump', pumped: true, text: 'Bring every tyre to the pressure it came with, on the foot pump' };
    const down: HandStep = { ...rest, vented: true, text: `Let air out of the ${said(a.on)} tyre with your thumb on the valve: let go at the pressure you want` };
    delete down.over; // let right down is the end of it, no harm done
    const up: HandStep = { ...rest, with: 'footPump', pumped: true, text: `Pump the ${said(a.on)} tyre up with the foot pump: let go at the pressure you want` };
    // One job either way (#2186): up on the foot pump, down with your thumb; the way it was started is the step, the other way its variant.
    return kind === 'tyresDown' ? { ...down, up } : { ...up, down };
  };
  if (TUNE_WAYS[kind]?.key !== 'tyres' && kind !== STOCK_KIND) return spec;
  return { ...spec, steps: Object.fromEntries(Object.entries(spec.steps).map(([id, a]) => [id, kind !== STOCK_KIND || id === 'tyres' ? swap(a) : a])) };
}

/** The tuning jobs that are done in the open, drawing nothing through the bodywork (#1470). */
const OPEN_TUNE_KINDS = ['tyresUp', 'tyresDown', 'stopOut', 'stopIn', 'revsUp', 'revsDown'];

/**
 * Each vehicle's job spec, by spec id: its engine's jobs (above), its carb's and fuel's (#1460), its topping up (#1461), its air's (#1462),
 * its exhaust's (#1463), inside its engine (#1464), the toolbox's fuel jobs (#1613), its mounts, sump gasket and the engine out and in (#1465), its drive's (#1466), its wheels' (#1459), its brakes' and bearings' (#1467), which every vehicle has, its electrics' (#1468), its body and kit's (#1469) and the toolbox's kit (#1615).
 */
export const JOB_SPECS: Record<string, VehicleJobSpec | undefined> = Object.fromEntries(
  Object.entries(VEHICLE_KINDS).map(([id, kind]) => [
    id,
    withKitYard(withEngineYard(withFuelAir(withTuning(withBody(withElectrics(withBrakes(withWheels(withDrive(withMounting(withInside(withExhaust(withAir(withTopUps(withFuel(ENGINE_SPECS[id] ?? FOUND_SPECS[id] ?? { shows: [], parts: {}, jobs: {} }, FUEL_SPECS[id]), TOP_UP_SPECS[id]), AIR_SPECS[id]), EXHAUST_SPECS[id]), INSIDE_SPECS[id], kind), MOUNTING_SPECS[id], kind), DRIVE_SPECS[id], kind), kind), id, kind), id), id, kind), id), id), id, kind), id, kind),
  ]),
);

/**
 * Every step by hand on vehicle `vehicleId` that fits a new part off the spares shelf (#2189), found from its job spec as the game has it:
 * a step with a shelf part (a vehicle's own tyres for the new tyres job, which names them `TYRES_PART`), and the main jet's turn step, which
 * takes one off stock. Not a tyre plug, which is the toolbox's kit's.
 */
export function shelfSteps(vehicleId: string): { kind: string, step: string, part: string }[] {
  const v = JOB_SPECS[vehicleId];
  const out: { kind: string, step: string, part: string }[] = [];
  for (const [kind, steps] of Object.entries(v?.jobs ?? {})) {
    for (const st of JOBS[kind]?.steps ?? []) {
      if (!steps[st.id]) continue;
      const part = st.part === TYRES_PART || (st.part && ON_SHELF.has(st.part)) ? st.part : st.kind === 'turn' && TUNE_WAYS[kind]?.key === 'jet' ? 'jet' : null;
      if (part) out.push({ kind, step: st.id, part });
    }
  }
  return out;
}

/**
 * The spec for doing job `kind` on vehicle `vehicleId` by hand, { parts, steps }, or null when that job runs in the menu as before. A wheel
 * job is on `wheel` (its node's name, wheel_fl when not given), said as `where` ("front left") in the guide (#1459).
 */
export function jobSpec(
  vehicleId: string | null | undefined,
  kind: string,
  { wheel = 'wheel_fl', where = null, only = null }: { wheel?: string, where?: string | null, only?: string[] | null } = {},
): HandJobSpec | null {
  const v = vehicleId == null ? undefined : JOB_SPECS[vehicleId];
  const all = v?.jobs?.[kind];
  if (!v || !all) return null;
  // `only`: the steps to do, the rest gone past (#1470): the tyres' valves on the wheels the vehicle has, back to stock's settings off stock.
  const steps = only ? Object.fromEntries(Object.entries(all).map(([id, a]) => [id, only.includes(id) ? a : null])) : all;
  if (TUNE_KINDS.includes(kind)) {
    // A tuning job has only the parts its steps are on (#1470): the idle screw, the mixture screw and the main jet share the carb.
    const used = new Set(Object.values(all).map((a) => a?.on).filter(Boolean));
    const parts = Object.fromEntries(Object.entries(v.parts).filter(([k]) => used.has(k)));
    return { parts, steps, shows: OPEN_TUNE_KINDS.includes(kind) ? [] : v.shows ?? [], hides: [], rounds: null };
  }
  const brakes = BRAKE_JOB_KINDS.includes(kind) || kind === 'crash'; // the crash damage is on the bent wheel, with the rod behind it (#1469)
  if (!WHEEL_JOB_KINDS.includes(kind) && !brakes) {
    const open = OPEN_JOB_KINDS.includes(kind); // the tap and the fuel are in the open: nothing draws through the bodywork (#1460)
    const plug = kind === 'plug' || (kind === 'yardService' && !!v.jobs.yardService?.out); // only a plug job (and a service's plug, #1614) lifts the Griffin's cover or works a car's plugs in turn
    // The tuning jobs' parts (#1470) are left out of the rest: the idle screw shares the carb's node with the carb itself.
    const parts = Object.fromEntries(Object.entries(v.parts).filter(([, p]) => !p.tune));
    return { parts, steps, shows: open ? [] : v.shows ?? [], hides: plug ? v.hides ?? [] : [], rounds: plug ? v.rounds ?? null : null };
  }
  const words = where ?? wheelWords([{ name: wheel }], 0);
  const WHERE: Record<string, string | undefined> = { hub: `on the ${words} wheel's hub`, under: `the ${words}, from under the frame`, brake: `behind the ${words} wheel`, axle: `in the ${words} wheel's hub`, rod: `behind the ${words} wheel, to the steering` };
  const on = (p: HandPart): HandPart => ({ ...p, node: wheel, where: WHERE[String(p.at)] ?? `on the ${words} wheel` });
  // A brake or bearing job (#1467) has only the parts its steps are on, as the hub nut and the wheel nuts sit together; the parts washer
  // and the handlebars are where they are.
  const used = new Set(Object.values(steps).map((a) => a?.on));
  const tyres = (k: string, p: HandPart): boolean => p.node === WHEEL && !p.inboard && k !== 'hubNut'; // a tyre job's: the wheel, its nuts, its tyre and valve
  const parts = Object.fromEntries(Object.entries(v.parts).filter(([k, p]) => (brakes ? used.has(k) : tyres(k, p))).map(([k, p]) => [k, p.node === WHEEL ? on(p) : p]));
  return { parts, steps, shows: [], hides: [], rounds: null, wheel };
}

/**
 * Which wheel a wheel job is on (#1459), by its index in the vehicle's layout: the punctured one, the leaking bead's or the weeping valve's
 * wheel, the worn end's first, the dragging caliper's or the worn bearing's own (#1467) and a seized brake's the last; otherwise the first
 * that can have a tyre fault (`faults.tyreWheels`).
 */
export function jobWheel(
  kind: string,
  faults: Partial<Pick<JobFaults, 'tyre' | 'tyreWheels' | 'wheelOf' | 'rodWheel' | 'rimWheel' | 'steerWheels'>> = {},
  tyres: Pick<JobTyres, 'axleWheels' | 'worstAxle'> | null = null,
): number {
  const first = faults.tyreWheels?.[0] ?? 0;
  // A wheel that isn't set is -1, as one the fault isn't on.
  const tyre = faults.tyre ?? -1;
  const of = (k: string): number => faults.wheelOf?.[k] ?? -1;
  if ((kind === 'tyre' || kind === 'plugTyre') && tyre >= 0) return tyre;
  if (kind === 'bead' && of('tyreLeak') >= 0) return of('tyreLeak');
  if (kind === 'valveCore' && of('valveCore') >= 0) return of('valveCore');
  if (kind === 'newTyres' && tyres?.axleWheels) return tyres.axleWheels(tyres.worstAxle)[0]?.i ?? first; // the worn axle's first wheel, by its index
  if ((kind === 'caliper' || kind === 'bearing') && of(kind) >= 0) return of(kind); // the hot wheel, the grumbling one (#1467)
  if (kind === 'brake') return faults.tyreWheels?.at(-1) ?? 0; // a barn find's seized brake: the back one
  const rod = faults.rodWheel ?? -1;
  const rim = faults.rimWheel ?? -1;
  if (kind === 'crash') return rod >= 0 ? rod : rim >= 0 ? rim : faults.steerWheels?.[0] ?? first; // the bent one (#1469)
  return first;
}

/**
 * Wheel `i` of `wheels` (a layout's: { name, x, front }) in words: "front left", or just "front" where it is the only wheel at that end
 * (a bike's, or the three-wheeler's front).
 */
export function wheelWords(wheels: readonly LayoutWheel[], i: number): string {
  const w = wheels[i];
  const front = w.front ?? /_f/.test(w.name);
  const end = front ? 'front' : 'rear';
  const alone = wheels.filter((o) => !o.outrigger && (o.front ?? /_f/.test(o.name)) === front).length < 2 && wheels.length > 1;
  if (alone) return end;
  const left = w.x != null ? w.x >= 0 : /_.l$/.test(w.name);
  return `${end} ${left ? 'left' : 'right'}`;
}

/** Whether a screwdriver: one that goes in a screw's head, and so cams out of one it doesn't fit (#1458). */
export function isScrewdriver(id: string): boolean {
  return TOOL_BY_ID[id]?.slots.includes('screwdriver') ?? false;
}

/** Whether a spanner-like tool: one that goes on a fixing and turns it, and so slips on one it doesn't fit. */
export function isSpanner(id: string): boolean {
  return TOOL_BY_ID[id]?.slots.some((s) => s === 'spanner' || s === 'plug spanner' || s === 'socket set') ?? false;
}

/**
 * A job done by hand: the BenchJob's steps, each done by using the right thing on the right part. `use(tool, part)` is E pressed on a part
 * with `tool` in your hands (null for none); `update(dt)` each frame E stays held; `release()` when it is let go. Each returns events: the
 * BenchJob's (step, flaw, done, noPart), and 'slip' (a wrong spanner), 'rounded' (held on slipping), 'stripped' (held past the window),
 * 'early' (a step out of turn, with its `text`), 'wrongTool' and 'needsTool' (with `tool`), 'look' (the look step: the game holds the
 * old part up).
 */
export class HandJob {
  declare job: BenchJob;
  declare spec: HandJobSpec;
  declare p: HandJobParams;
  declare slipping: number;
  declare slipTool: string | null;
  declare rounded: Record<string, boolean | undefined>;
  declare turning: string | null;
  declare round: number;
  declare hot: boolean;
  declare since: number;
  declare open: boolean | null;
  declare laid: string | null;

  constructor(job: BenchJob | string, spec: HandJobSpec, params: HandJobParams = { ...DEFAULT_HAND_JOB_PARAMS }) {
    this.job = job instanceof BenchJob ? job : new BenchJob(job);
    this.spec = spec;
    this.p = params;
    this.slipping = 0; // seconds a wrong spanner has been held on, slipping (0 when it isn't)
    this.slipTool = null;
    this.rounded = {}; // part -> true once its hex has been rounded
    this.turning = null; // the tool turning a fixing while E is held, for the game to put its working end there
    this.round = 0; // which of a car's plugs (spec.rounds) the job is on
    this.hot = false; // the engine too hot to open its cooling (#1461): the game says so each frame
    this.since = 0; // seconds since the last step was done, for a step that waits (the oil settling before you dip again, #1461)
    this.open = null; // whether the seat is off or the bonnet up (#1468): the game says so each frame, through `cover`
    this.laid = null; // the step (its round and index) whose new part has been laid ready by its part, for a step done with a tool (#2189)
    this.skip([]);
  }

  /** How many times the job's steps are gone through: once, or once for each of a car's plugs. */
  get rounds(): number {
    return this.spec.rounds?.length ?? 1;
  }

  /** The parts as they are this round: a car's plug cap and plug are the round's own. */
  get parts(): HandParts {
    return this.spec.rounds ? { ...this.spec.parts, ...this.spec.rounds[this.round] } : this.spec.parts;
  }

  /**
   * Goes past any steps this vehicle hasn't got, and does any that follow on by themselves (the old plug out in your fingers to look at:
   * only the first, on a car). A car's plug done with more to go starts the steps again on the next ('round', in place of 'done').
   */
  skip(events: JobEvent[]): JobEvent[] {
    for (;;) {
      for (let step = this.step; step; step = this.step) {
        const act = this.spec.steps[step.id];
        if (!(act === null || this.notYet(act) || act.auto || this.covered(act))) break;
        if (act === null || this.notYet(act)) this.job.advance(events);
        else if (this.covered(act)) events.push(...this.job.press()); // the seat is off, or back on, however it got there
        else {
          if (step.inspect && this.round === 0) events.push({ type: 'look', part: act.on });
          events.push(...this.job.press());
        }
      }
      const at = events.findIndex((e) => e.type === 'done');
      if (at < 0 || this.round >= this.rounds - 1) return events;
      events.splice(at, 1, { type: 'round', round: this.round + 1 });
      this.round++;
      this.job.done = false;
      this.job.index = 0;
      this.rounded = {};
    }
  }

  get kind(): string {
    return this.job.kind;
  }

  /** Whether step `act` is one done once, at the end of the last round (`last`: a car's dipstick after its four plugs, #1614), and this isn't it. */
  notYet(act: HandStep | null | undefined): boolean {
    return !!act?.last && this.round < this.rounds - 1;
  }

  /** Whether step `act` is one done by the seat or bonnet (#1468), and it is already as the step wants it. */
  covered(act: HandStep | null | undefined): boolean {
    return act?.opens !== undefined && this.open === act.opens;
  }

  /** The game saying whether the seat is off or the bonnet up (#1468): a step waiting on it is done once it is. */
  cover(open: boolean | null | undefined): JobEvent[] {
    this.open = open ?? null; // null while it is on its way
    return this.skip([]);
  }

  /** Time passing while the job is on, E held or not: what a step that `wait`s counts (#1461). */
  tick(dt: number): void {
    this.since += dt;
  }

  get done(): boolean {
    return this.job.done;
  }

  get step(): StepDef | null {
    return this.job.step;
  }

  /** Whether any step of this job is on `part`: one it isn't is somewhere you can point, and nothing you do there does anything. */
  uses(part: string): boolean {
    return Object.values(this.spec.steps).some((a) => a?.on === part);
  }

  /** The current step's spec: { with, on, early }, the way its setting goes now where that is done otherwise (#2186: a tyre let down by thumb). */
  get act(): HandStep | null {
    const a = this.step ? this.spec.steps[this.step.id] : null;
    return a?.down && this.job.way < 0 ? a.down : a?.up && this.job.way > 0 ? a.up : a;
  }

  /** The current step's spec, which the code here takes as there. */
  get actNow(): HandStep {
    return needs(this.act, "the step's spec by hand");
  }

  get holding(): boolean {
    return this.job.holding || this.slipping > 0;
  }

  /** What the guide says now: the step's words, the part it is on (its name, its node on the model and where it is) and what it is done with. */
  guide(): HandGuide | null {
    const step = this.step;
    if (!step) return null;
    const act = this.actNow;
    const part = this.parts[act.on];
    // A hand step's own words where the bench's don't fit the vehicle (the expansion tank cap, a bike's handlebars, #1461).
    return { text: act.text ?? this.job.stepText, part: act.on, node: part.node, name: part.name, where: part.where, with: act.with, tool: act.with === HAND ? null : TOOL_BY_ID[act.with].name, kit: act.kit ?? null };
  }

  /** The step now, as the job's round and index: which step a new part was laid ready for (#2189). */
  get stepKey(): string {
    return `${this.round}:${this.job.index}`;
  }

  /**
   * The new part off the spares shelf that step `step` fits on this vehicle, and how many (#2189): a plug, a tube, a vehicle's own tyres for
   * its axle, a main jet where the next click takes one off stock (the turner says). Null for a step that fits none, or none this vehicle does.
   */
  partOf(step: StepDef): { id: string, n: number } | null {
    if (!this.spec.steps[step.id]) return null;
    if (step.part === TYRES_PART) return this.job.tyres ? { id: this.job.tyres.part, n: this.job.tyres.count } : null;
    if (step.part) return ON_SHELF.has(step.part) ? { id: step.part, n: 1 } : null; // a tyre plug is the toolbox's kit's, not the shelf's
    const id = step.kind === 'turn' ? this.job.turner?.takes?.(step.id) : null;
    return id && ON_SHELF.has(id) ? { id, n: 1 } : null;
  }

  /** The new part the step now wants in your hands before it can be done (#2189), until it is laid ready by its part. Null for none. */
  get fits(): { id: string, n: number } | null {
    const step = this.step;
    return step && this.laid !== this.stepKey ? this.partOf(step) : null;
  }

  /**
   * The next new part this job has to fit, from the step now on, and how many that step fits (#2189): what the shelf hands you, one step's
   * worth at a time, as your hands hold one thing and the spanner after it is the next (a car's next plug is fetched for its own round).
   * Null when it fits no more.
   */
  stillWants(): { id: string, n: number } | null {
    if (this.done) return null;
    const steps = this.job.def.steps;
    for (let i = this.job.index; i < steps.length; i++) {
      if (i === this.job.index && this.laid === this.stepKey) continue;
      const p = this.partOf(steps[i]);
      if (p) return p;
    }
    if (this.round >= this.rounds - 1) return null;
    for (const s of steps) {
      const p = this.partOf(s);
      if (p) return p; // the next round's
    }
    return null;
  }

  /** E pressed on `part` with `tool` in your hands (null when they are empty), and `carrying` the new parts in them off the shelf (#2189). */
  use(tool: string | null, part: string, carrying: { id: string, n: number } | null = null): JobEvent[] {
    const step = this.step;
    if (!step) return [];
    if (!this.uses(part)) return []; // a part this job doesn't touch: a tool on it does nothing
    const act = this.actNow;
    // A step that fits a new part (#2189) wants it fetched off the shelf into your hands first. Done with a tool, E with the part lays it
    // ready by its part, then the tool does the step; done by hand, the press fits it.
    // A tool in your hands on a step done by hand is put down first, and a wrong tool is the wrong tool, as ever: only empty hands or the step's own tool ask for the part.
    const wants = part === act.on && (tool === null || tool === act.with) ? this.fits : null;
    if (wants && (tool !== null || !(carrying?.id === wants.id && carrying.n >= wants.n))) return [{ type: 'fetch', part: wants.id, n: wants.n }];
    if (wants && act.with !== HAND) {
      this.laid = this.stepKey;
      return [{ type: 'laid', part: wants.id, n: wants.n }];
    }
    const using = tool ?? HAND;
    if (part !== act.on || using !== act.with) {
      // A later step this would be: it's out of turn, and just doesn't go.
      const later = this.job.def.steps.slice(this.job.index + 1).find((s) => !this.spec.steps[s.id]?.auto && this.spec.steps[s.id]?.on === part && this.spec.steps[s.id]?.with === using);
      if (later) return [{ type: 'early', step: later.id, text: this.spec.steps[later.id]?.early ?? 'Not yet' }];
      // A spanner on the fixing this step turns, the wrong one: it slips.
      const fixing = this.parts[part]?.fixing;
      // (Not on a step done by hand: with a tool in your hands there, it is put down first.)
      if (part === act.on && act.with !== HAND && fixing && tool && isSpanner(tool) && step.kind !== 'press') {
        this.slipping = 1e-6;
        this.slipTool = tool;
        return [{ type: 'slip', tool, part }];
      }
      // On a fixing undone with one go (the chainguard's bolts, #1466) it slips off, and nothing turns: there is no holding it on to round it.
      if (part === act.on && isSpanner(act.with) && fixing && tool && isSpanner(tool)) return [{ type: 'slip', tool, part }];
      // The wrong screwdriver on a fixing's screws (the cross-head in the old bike's slotted ones): it cams out, and nothing turns.
      if (part === act.on && act.with !== HAND && fixing && tool && isScrewdriver(tool) && isScrewdriver(fixing.tool)) return [{ type: 'slip', tool, part }];
      if (part === act.on && act.with !== HAND && !tool) return [{ type: 'needsTool', tool: act.with }];
      if (part === act.on && act.with !== HAND) return [{ type: 'wrongTool', tool: using, wants: act.with }];
      if (part === act.on) return [{ type: 'handsFull', tool }]; // a hand step with a tool in your hands: put it down first
      return [{ type: 'notHere', part }];
    }
    // The seat or the bonnet (#1468): E on it takes it off or puts it back, as its own E does; the step is done once it has (`cover`).
    if (act.opens !== undefined) return [{ type: 'cover', open: act.opens, part }];
    // The cooling's cap on a hot engine (#1461): it would scald, so it stays on until it has cooled.
    if (act.cool && this.hot) return [{ type: 'early', step: step.id, text: 'It is too hot to open: let it cool first' }];
    if (act.wait && this.since < this.p.settleSeconds) return [{ type: 'early', step: step.id, text: act.settle ?? 'Not yet' }];
    if (step.kind === 'press') {
      const events = this.job.press(!!this.partOf(step)); // its part fetched into your hands, or laid ready by its part: none taken off the shelf now (#2189)
      if (events.some((e) => e.type === 'step' || e.type === 'done')) this.since = 0;
      if (step.inspect && this.round === 0 && events.some((e) => e.type === 'step')) events.unshift({ type: 'look', part });
      return this.skip(events);
    }
    // The right tool on a fixing: it turns while E is held. A rounded hex takes longer to shift.
    this.job.startHold();
    this.turning = tool;
    if (this.rounded[part] && !this.job.limitSeconds) this.job.held = -this.job.needSeconds * (this.p.roundedSlow - 1);
    return [];
  }

  /** One frame of E held. True from `holding` says it is still going. */
  update(dt: number): JobEvent[] {
    if (this.slipping > 0) {
      this.slipping += dt;
      if (this.slipping < this.p.roundAfter) return [];
      const part = this.actNow.on;
      this.slipping = 0;
      this.slipTool = null;
      this.rounded[part] = true;
      // The new plug's hex rounded doing it up is a flaw; the old one's only makes it harder to get out.
      if (this.job.limitSeconds) this.job.flaws.push({ step: this.job.stepNow.id, how: 'rounded' });
      return [{ type: 'rounded', part }];
    }
    // A tyre on the foot pump goes up `pumpSlow` times slower than on the compressor's line, and takes as much longer to force (#2121).
    const slow = this.act?.pumped ? this.p.pumpSlow : 1;
    this.job.slowBy = slow; // so a tap saying a tyre is done is timed in real seconds (#2186)
    const events = this.job.update(dt / slow).map((e) => (e.type === 'flaw' && e.how === 'over' ? this.over(e) : e));
    if (!this.job.holding) this.turning = null;
    if (events.some((e) => e.type === 'step' || e.type === 'done')) this.since = 0;
    return this.skip(events);
  }

  /**
   * Held past the window. On a fixing the thread strips: the flaw the BenchJob kept as 'over' is 'stripped' here. Anywhere else (the feeler
   * gauge in the points) it is forced, with the step's own words for what that did; the flaw stays 'over'.
   */
  over(e: JobEvent): JobEvent {
    const act = this.spec.steps[String(e.step)];
    // Only the tool that turns the fixing strips it: fresh fuel run through a fuel tap too long is forced, not a stripped tap (#1460). A
    // step with words of its own for too far is forced even with that tool: a chain drawn bar tight, a cable with no free play (#1466).
    if (act?.over || this.parts[String(act?.on)]?.fixing?.tool !== act?.with) return { type: 'forced', step: e.step, text: act?.over ?? 'Too far' };
    return this.strip(e);
  }

  /** The thread stripped: the flaw is kept as 'stripped'. */
  strip(e: JobEvent): JobEvent {
    const f = this.job.flaws.find((x) => x.step === e.step && x.how === 'over');
    if (f) f.how = 'stripped';
    return { type: 'stripped', step: e.step };
  }

  /** E let go. */
  release(): JobEvent[] {
    if (this.slipping > 0) {
      this.slipping = 0;
      this.slipTool = null;
      return [];
    }
    this.turning = null;
    const events = this.job.releaseHold();
    if (events.some((e) => e.type === 'step' || e.type === 'done')) this.since = 0;
    return this.skip(events);
  }

  /** How it went: whether the thread was stripped, for the line at the end. */
  get stripped(): boolean {
    return this.job.flaws.some((f) => f.how === 'stripped');
  }

  /** What the stripped thread leaves, for the line at the end: the step's own words (#1460), or the plug's. */
  get strippedText(): string | null {
    const f = this.job.flaws.find((x) => x.how === 'stripped');
    return f ? (this.spec.steps[f.step]?.strip ?? 'New plug in, but the thread in the head is stripped: it will never seal right') : null;
  }
}

/**
 * The tool a girl hands you when you ask her for `wanted` (#220). `toHand` is the ids she could reach (the box, the board). Amy hands you
 * what you asked for; Jess, one time in `jessWrongChance`, another of them (a spanner for a spanner where there is one), for the laugh.
 * Null when what you asked for isn't to hand.
 */
export function handedTool(
  girl: string,
  wanted: string,
  toHand: Iterable<string>,
  rnd: () => number,
  P: Pick<HandJobParams, 'jessWrongChance'> = DEFAULT_HAND_JOB_PARAMS,
): string | null {
  const hand = [...toHand].filter((id) => TOOL_IDS.includes(id));
  if (!hand.includes(wanted)) return null;
  if (girl !== 'jess' || rnd() >= P.jessWrongChance) return wanted;
  const others = hand.filter((id) => id !== wanted);
  if (!others.length) return wanted;
  const alike = others.filter((id) => isSpanner(id) === isSpanner(wanted));
  const from = alike.length ? alike : others;
  return from[Math.floor(rnd() * from.length) % from.length];
}

/** Every step of every spec'd job names a part its vehicle has and a tool that exists: for the tests. */
export function specProblems(): string[] {
  const out: string[] = [];
  for (const [vid, v] of Object.entries(JOB_SPECS)) {
    if (!v) continue; // every vehicle has a spec: the table's entries are only typed as maybe not
    for (const [key, p] of Object.entries(v.parts)) if (!PARTS[key] || (PARTS[key].node !== p.node && !(v.rounds && v.rounds[0][key])) || PARTS[key].name !== p.name) out.push(`${vid}: part ${key} isn't one of PARTS`);
    const rounds = v.rounds ?? [];
    for (const r of rounds) for (const key of Object.keys(rounds[0])) if (!r[key]) out.push(`${vid}: a round has no ${key}`);
    for (const p of [v.parts.plug, ...rounds.map((r) => r.plug)]) if (p && !(p.fixing?.size !== undefined && PLUG_HEXES.includes(p.fixing.size))) out.push(`${vid}: its plug's hex isn't one the plug spanner fits`);
    for (const [key, p] of Object.entries(v.parts)) if (p.fixing && !TOOL_BY_ID[p.fixing.tool]) out.push(`${vid}: ${key}'s fixing wants ${p.fixing.tool}, which isn't a tool`);
    for (const [kind, steps] of Object.entries(v.jobs)) {
      const def = JOBS[kind];
      if (!def) {
        out.push(`${vid}: no job ${kind}`);
        continue;
      }
      for (const s of def.steps) {
        const a = steps[s.id];
        if (a === null) continue; // a step it hasn't got
        if (!a) out.push(`${vid} ${kind}: step ${s.id} has no spec`);
        else if (!v.parts[a.on]) out.push(`${vid} ${kind}: ${s.id} is on ${a.on}, which it hasn't got`);
        else if (a.with !== HAND && !TOOL_BY_ID[a.with]) out.push(`${vid} ${kind}: ${s.id} is done with ${a.with}, which isn't a tool`);
      }
    }
  }
  return out;
}
