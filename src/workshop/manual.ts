// The workshop manual (#221, was TODO 330): the fat paperback lying open on the bench, a chapter for every vehicle and a page for every
// job the bench does on it. Each page has the job's tools, its steps in order (the bench's own, from benchJobs.js, so the two never
// drift), the figures it wants (clearances, torques, pressures, by the kind of vehicle) and a drawing. Each chapter opens on the vehicle's
// specifications (#2123, specSheet.ts), whose tickover and pressure the job pages print too. The book stays open at one page:
// you turn it, or Amy has it open at the job before you ask. With the steps on the card turned off, the manual is the only place they
// are. Pure: no Three.js or DOM.

import { JOBS, JOB_KINDS, ENGINE_JOB_KINDS } from './benchJobs.ts';
import { TUNE_JOB_KINDS, settingJob } from './tuneSteps.ts';
import { FUEL_AIR_KINDS } from './fuelAirSteps.ts';
import { ENGINE_YARD_KINDS } from './engineYardSteps.ts';
import { KIT_YARD_KINDS } from './kitYardSteps.ts';
import { MOUNT_BOLTS } from './handJob.ts';
import { SHED_JOB_KINDS } from './shedJobs.ts';
import { stepTool } from './benchMenu.ts';
import { faultKindsFor, hasBoot, hasCarb } from '../vehicle/faults.ts';
import { hasSump } from '../vehicle/sump.ts';
import { engineFamily } from '../vehicle/engineSwap.ts';
import { PLOVER_ID, RUSTY_ID } from '../vehicle/barnFind.ts';
import { specRows, type SpecRow } from './specSheet.ts';

export const DEFAULT_MANUAL_PARAMS = {
  turnRange: 6, // m from the bench a girl has to be to have the page open for you when a job starts
  olderBefore: 1990, // a vehicle first built before this year has an old copy: oil-stained, a corner torn off
};

/** The manual's tuning. */
export type ManualParams = typeof DEFAULT_MANUAL_PARAMS;

export const MANUAL_PARAM_RANGES: Record<keyof ManualParams, [number, number, number]> = {
  turnRange: [0, 20, 0.5],
  olderBefore: [1940, 2030, 1],
};

/** A vehicle's book: the years its copy covers, its kind, its engine's cc, and whether it takes an MOT. */
export interface VehicleBook {
  years: [number, number];
  kind: string;
  cc: number;
  mot?: boolean;
}

/** A vehicle's spec (vehicle/quadSpecs.ts), as the manual reads it. */
export interface ManualSpec {
  id: string;
  name: string;
  engine?: ManualEngine;
  fuel?: { noTap?: boolean, [key: string]: unknown }; // the rest of the fuel's spec (its tank, its oil) the manual doesn't read
  tractor?: boolean;
  manual?: boolean;
  car?: boolean | string; // a car's spec names its kind of car here; the manual reads only that it is one
  utv?: boolean;
  chainDrive?: boolean;
  noHeadlight?: boolean;
  style?: string;
  idleRange?: readonly number[]; // the warm tickover it is dealt inside, and the rest the specifications page reads (specSheet.ts)
  topRpmRange?: readonly number[];
  vehicle?: object;
}

/** An engine's spec, as the manual reads it. */
export interface ManualEngine {
  strokes?: number;
  runsOnDiesel?: boolean;
  compressionIgnition?: boolean;
  waterCooled?: boolean;
  noStarter?: boolean;
  boreKit?: number;
}

/** A page of the book: a job's title, tools, steps, figures (what and value) and drawing; the specifications page has its rows instead. */
export interface ManualPage {
  kind: string;
  title: string;
  tools: string[];
  steps: string[];
  figures: string[][];
  drawing: string;
  specs?: SpecRow[];
}

/** The specifications page's kind, as the console opens it by name (`manual farm300 specs`). */
export const SPECS_KIND = 'specs';

/** A vehicle's chapter: its heading and its pages. */
export interface ManualChapter {
  id: string;
  name: string;
  years: [number, number];
  older: boolean;
  kind: string;
  pages: ManualPage[];
}

/**
 * Every vehicle's book: the years its copy covers, what kind of machine it is (which sets most of its figures) and its engine size in cc, and `mot` for the Tor and the Crag, which take an MOT and the kit that goes with it. Made-up years for made-up models; no real make is named.
 */
export const VEHICLE_BOOKS: Record<string, VehicleBook | undefined> = {
  farm300: { years: [1988, 2000], kind: 'quad', cc: 282 },
  bruin: { years: [1998, 2001], kind: 'quad', cc: 660 },
  hornet: { years: [1988, 2006], kind: 'quad', cc: 195 },
  rb300: { years: [1988, 2004], kind: 'quad', cc: 290 },
  adder: { years: [1985, 1992], kind: 'quad', cc: 249 },
  asp: { years: [1984, 1987], kind: 'quad', cc: 49 },
  tz65: { years: [2018, 2024], kind: 'bike', cc: 65 },
  t185: { years: [1982, 1983], kind: 'quad', cc: 185 },
  ursa: { years: [1993, 1998], kind: 'quad', cc: 450 },
  shepherd: { years: [1984, 1999], kind: 'bike', cc: 196 },
  clipper: { years: [1985, 1995], kind: 'mower', cc: 400 },
  plover: { years: [1949, 1953], kind: 'bike', cc: 123 },
  hartley: { years: [1957, 1964], kind: 'tractor', cc: 2340 },
  yak: { years: [2005, 2012], kind: 'utv', cc: 953 },
  tor: { years: [1971, 1985], kind: 'car', cc: 2286, mot: true },
  crag: { years: [1990, 1994], kind: 'car', cc: 2495, mot: true },
  finch: { years: [1976, 1983], kind: 'car', cc: 1117 },
  griffin: { years: [1993, 2000], kind: 'car', cc: 1389 },
  vauclair: { years: [1985, 1993], kind: 'car', cc: 1905 },
};

// The barn finds' own jobs: the rusty quad's (its tarp, varnished fuel and seized brake, and the engine that comes out of it) and the old
// bike's, which adds its points and kickstart (vehicle/barnFind.ts). No other vehicle's chapter has them.
const BARN_FIND = ['tarp', 'fuel', 'brake', 'points', 'kick'];
const FIND_PAGES: Record<string, string[] | undefined> = { [RUSTY_ID]: ['tarp', 'fuel', 'brake', 'pull'], [PLOVER_ID]: ['tarp', 'fuel', 'brake', 'points', 'kick'] };

/**
 * What the manual needs to know of a vehicle, from its spec (quadSpecs.js) and its book, with what the bench itself reads to decide which
 * jobs it offers: the fault kinds the vehicle is built with (faults.js faultKindsFor, as quad.js deals them), its carb, boot and sump, its
 * fitments and whether it takes a swapped engine. The rusty quad's spec is its donor's with its own id: `book` is then the donor's.
 */
export function factsOf(spec: ManualSpec, P: ManualParams = DEFAULT_MANUAL_PARAMS, book: VehicleBook | undefined = VEHICLE_BOOKS[spec.id]): ManualFacts {
  if (!book) throw new TypeError(`no book for ${spec.id}`); // reading its years would have thrown
  const e: ManualEngine = spec.engine ?? {};
  // (No `gearbox`: faultKindsFor reads it only as a gearbox or not, and `manual` and `tractor` say the same.)
  const kinds = faultKindsFor({ manual: !!spec.manual, tractor: !!spec.tractor, car: !!spec.car || !!book.mot, /* the Tor and the Crag count as cars here: neither has a modelled clutch */ utv: !!spec.utv, chainDrive: !!spec.chainDrive, engine: e, fuel: spec.fuel ?? {} });
  const body = !spec.tractor && !spec.utv && !spec.car; // what can have a quad's kit bolted on: spotlamps, cable ties (quad.js)
  return {
    id: spec.id,
    name: spec.name,
    years: book.years,
    older: book.years[0] < P.olderBefore,
    kind: book.kind,
    cc: book.cc,
    strokes: e.strokes === 2 ? 2 : 4,
    diesel: !!(e.runsOnDiesel || e.compressionIgnition),
    waterCooled: !!e.waterCooled,
    starter: !e.noStarter,
    has: {
      chain: kinds.has('chain'),
      valves: kinds.has('valves'),
      clutch: kinds.has('clutch'),
      belt: kinds.has('belt'),
      tap: kinds.has('tapClog'),
      fuelTap: !spec.fuel?.noTap, // a tap, and under it the sediment bowl the water is drained from (#1613)
      carb: hasCarb(e),
      boot: hasBoot(e),
      sump: hasSump(e),
      plug: !e.compressionIgnition,
      sumpOil: e.strokes !== 2 && !e.runsOnDiesel,
      bore: !!e.boreKit,
      spotlamps: (body && !spec.noHeadlight && book.kind === 'quad') || !!book.mot, // the quads with lamps, and the Tor and the Crag
      plastics: book.kind === 'quad',
      mot: !!book.mot, // the Tor and the Crag: their MOT wear (electrics) and the snorkel
      snowBlade: spec.style === 'rb300',
      pod: !spec.utv && !spec.car && !book.mot, // a pod mount on its bars, dash or cowl: not the UTV's or a car's (#1615)
      swap: !!engineFamily(spec, e),
    },
    // Its specifications (#2123): the clutch's springs are a manual clutch's or a CVT's pulley's, as its clutch spring pages are.
    sheet: specRows(spec, { springs: kinds.has('clutch') || kinds.has('belt') }),
  };
}

/** What the manual knows of a vehicle (factsOf). */
export interface ManualFacts {
  id: string;
  name: string;
  years: [number, number];
  older: boolean;
  kind: string;
  cc: number;
  strokes: 2 | 4;
  diesel: boolean;
  waterCooled: boolean;
  starter: boolean;
  has: {
    chain: boolean;
    valves: boolean;
    clutch: boolean;
    belt: boolean;
    tap: boolean;
    fuelTap: boolean;
    carb: boolean;
    boot: boolean;
    sump: boolean;
    plug: boolean;
    sumpOil: boolean;
    bore: boolean;
    spotlamps: boolean;
    plastics: boolean;
    mot: boolean;
    snowBlade: boolean;
    pod: boolean;
    swap: boolean;
  };
  sheet: SpecRow[];
}

/** Whether the bench offers job `kind` on a vehicle with these facts (bench.ts canBegin, benchJobs.ts jobAvailable), so its chapter has a page for it. */
export function hasPage(kind: string, f: ManualFacts): boolean {
  const h = f.has;
  if (BARN_FIND.includes(kind) || kind === 'pull') return !!FIND_PAGES[f.id]?.includes(kind);
  switch (kind) {
    case 'oil':
    case 'packing':
    case 'topEnd':
      return f.strokes === 2;
    case 'valves':
      return h.valves;
    case 'sump':
      return h.sumpOil;
    case 'gasket':
      return h.sump;
    case 'plug':
      return h.plug;
    case 'carb':
    case 'degum':
      return h.carb;
    case 'boot':
      return h.boot;
    case 'tap':
      return h.tap;
    case 'coolant':
      return f.waterCooled;
    case 'chain':
    case 'chainWash':
      return h.chain;
    case 'newBelt':
    case 'belt':
      return h.belt;
    case 'clutch':
      return h.clutch;
    case 'bore':
      return h.bore;
    case 'plasticTie':
      return h.plastics;
    case 'spotlamps':
      return h.spotlamps;
    case 'electrics':
    case 'snorkel':
      return h.mot;
    case 'snowBlade':
    case 'snowBladeOff':
      return h.snowBlade;
    case 'swap':
      return h.swap;
    case 'chargeOn':
    case 'chargeOff':
      return f.starter;
    // The toolbox's adjustments (#1470), as the toolbox reads them on the parts.
    case 'leaner':
    case 'richer':
      return h.carb && !f.diesel;
    case 'jetBigger':
    case 'jetSmaller':
      return h.carb && f.strokes === 2;
    case 'stopOut':
    case 'stopIn':
    case 'revsUp':
    case 'revsDown':
      return !f.diesel;
    case 'clutchStiffer':
    case 'clutchSofter':
      return h.clutch;
    case 'pulleyStiffer':
    case 'pulleySofter':
      return h.belt;
    // The toolbox's fuel jobs (#1613): bled on a diesel, the water drained on a petrol one with a tap; every vehicle can be pumped out.
    case 'bleed':
      return f.diesel;
    case 'water':
      return h.fuelTap && !f.diesel;
    // The toolbox's engine jobs (#1614): the terminals with a battery, the tap where the starter can stick, the strip on a two-stroke.
    case 'cleanTerminals':
      return f.starter;
    case 'tapStarter':
      return f.starter && !f.diesel;
    case 'stripDown':
      return f.strokes === 2;
    // The toolbox's kit (#1615): a petrol engine's silencer, and a pod where there is a mount for one.
    case 'silencerOff':
    case 'silencerOn':
      return !f.diesel;
    case 'podAnalogue':
    case 'podDigital':
    case 'podOff':
      return f.has.pod;
    default:
      return true;
  }
}

/** Every job with a page somewhere in the book: the menu's, the shed kit's, the engine swaps, the full service's own two and the barn finds'. */
export const MANUAL_KINDS = [...new Set([...JOB_KINDS, ...TUNE_JOB_KINDS, ...FUEL_AIR_KINDS, ...ENGINE_YARD_KINDS, ...KIT_YARD_KINDS, 'plugTyre', 'filter', 'belt', 'snowBlade', 'snowBladeOff', 'chargeOn', 'chargeOff', ...SHED_JOB_KINDS, ...ENGINE_JOB_KINDS, ...BARN_FIND])];

// The figures ------------------------------------------------------------------------------------------------------------------------

const BY_KIND = <T>(f: ManualFacts, table: Record<string, T | undefined> & { quad: T }): T => table[f.kind] ?? table.quad;
const WHEEL_NUTS = { quad: 45, bike: 85, mower: 40, tractor: 200, utv: 75, car: 110 }; // N m
const SUMP_LITRES = { quad: 2.2, bike: 1.2, mower: 1.6, tractor: 6.5, utv: 4.5, car: 5.5 };
const nm = (n: number) => `${n} N m`;
const mm = (n: number) => `${n} mm`;
const big = (f: ManualFacts) => f.kind === 'car' || f.kind === 'tractor' || f.kind === 'utv';

/** A row of the vehicle's specifications page (#2123), which every chapter has a tickover and a tyres row on. */
function sheetRow(f: ManualFacts, key: string): SpecRow {
  const row = f.sheet.find((r) => r.key === key);
  if (!row) throw new TypeError(`${f.id}'s specifications have no ${key} row`);
  return row;
}
// The job pages' tickover and pressure are the specifications page's own (#2123), so the two never disagree.
const PSI = (f: ManualFacts): string => sheetRow(f, 'tyres').factory;
const TICKOVER = (f: ManualFacts): string => sheetRow(f, 'idle').tolerance;

/** A job's figures on a vehicle: [what, value] pairs. */
type Figures = (f: ManualFacts) => string[][];

/** Per job: the figures it wants on this vehicle, as [what, value] pairs. Every job has at least one; a "snug, not tight" step has its torque. */
export const FIGURES: Record<string, Figures | undefined> = {
  plug: (f) => [['Plug gap', mm(f.strokes === 2 ? 0.6 : f.years[0] < 1960 ? 0.5 : 0.8)], ['Plug torque', nm(big(f) ? 25 : f.cc > 250 ? 18 : 12)], ['New plug', f.strokes === 2 ? 'hot grade for a two-stroke' : 'standard grade']],
  carb: (f) => [['Float height', mm(f.cc > 300 ? 17 : 14)], ['Mixture screw', `${f.cc > 300 ? 2 : 1.5} turns out`], ['Bowl screws', nm(2)]],
  mounts: (f) => [['Mount bolts', nm(BY_KIND(f, { quad: 40, bike: 35, mower: 25, tractor: 80, utv: 55, car: 45 }))], ['Rubbers', 'renew in pairs']],
  tyre: (f) => [['Tyre pressure', PSI(f)], ['Wheel nuts', nm(BY_KIND(f, WHEEL_NUTS))]],
  plugTyre: (f) => [['Tyre pressure', PSI(f)], ['Plug, trimmed to', '5 mm proud']],
  newTyres: (f) => [['Tyre pressure', PSI(f)], ['Wheel nuts', nm(BY_KIND(f, WHEEL_NUTS))], ['Least tread', mm(big(f) ? 1.6 : 3)]],
  oil: () => [['Pre-mix', '50:1, 20 ml to the litre'], ['Tank cap', 'hand tight']],
  packing: (f) => [['Silencer bolts', nm(10)], ['Packing', `${f.cc > 150 ? 120 : 80} g glass wool`]],
  sump: (f) => [['Oil', f.diesel ? '15W-40 diesel' : '10W-40'], ['Capacity', `${BY_KIND(f, SUMP_LITRES)} l with filter`], ['Sump plug', nm(big(f) ? 30 : 20)]],
  coolant: () => [['Mix', 'half antifreeze, half water'], ['Hose clips', nm(3)], ['Thermostat opens', '82 °C']],
  bore: () => [['Head nuts', nm(25)], ['Piston to bore', mm(0.06)], ['Ring gap', mm(0.2)]],
  spotlamps: () => [['Stalk bolts', nm(10)], ['Terminals', nm(4)], ['Aim', '10 cm down at 10 m']],
  electrics: () => [['Headlamp bulb', '45/40 W'], ['Horn terminal', nm(2)]],
  snorkel: () => [['Base bolts', nm(8)], ['Hose clamps', nm(3)], ['Top of pipe', 'roof height']],
  snowBlade: () => [['Mount plate bolts', nm(40)], ['Angle pin nut', nm(25)]],
  snowBladeOff: () => [['Mount plate bolts', nm(40)], ['Stand it', 'blade down, on a board']],
  chain: (f) => [['Chain slack', f.kind === 'bike' ? '20 to 30 mm' : '25 to 35 mm'], ['Axle nuts', nm(f.kind === 'bike' ? 85 : 100)], ['Oil', 'chain oil, a light coat']],
  cable: () => [['Free play at the lever', '3 to 5 mm']],
  newBelt: (f) => [['Belt width, least', mm(f.cc > 500 ? 28.5 : 26.5)], ['Cover bolts', nm(10)]],
  filter: () => [['Foam', 'wash, dry, oil lightly'], ['Lid clips', 'by hand']],
  belt: (f) => [['Belt width, least', mm(f.cc > 500 ? 28.5 : 26.5)], ['Give at the middle', '10 to 15 mm']],
  valves: (f) => [['Inlet, cold', mm(f.diesel ? 0.25 : big(f) ? 0.2 : 0.1)], ['Exhaust, cold', mm(f.diesel ? 0.4 : big(f) ? 0.3 : 0.15)], ['Locknuts', nm(big(f) ? 14 : 9)]],
  boot: () => [['Boot clamps', nm(2)]],
  exhaustJoint: (f) => [['Clamp nut', `13 mm, ${nm(big(f) ? 25 : 12)}`], ['Exhaust paste', 'fresh, every time']], // the slip joint (#1463)
  clutch: (f) => [['Friction plate, least', mm(big(f) ? 6.5 : 2.6)], ['Spring bolts', nm(big(f) ? 25 : 10)], ['Gearbox oil', big(f) ? '80W-90' : '10W-40']],
  crash: (f) => [['Track rod ends', nm(big(f) ? 60 : 35)], ['Toe in', '0 to 10 mm'], ['Wheel nuts', nm(BY_KIND(f, WHEEL_NUTS))]],
  plasticTie: () => [['Drill', mm(5)], ['Ties', '4.8 mm, nylon'], ['Holes from the crack', mm(15)]],
  topEnd: () => [['Head nuts', nm(25)], ['Piston to bore', mm(0.05)], ['Ring gap', '0.2 to 0.4 mm']],
  pull: (f) => [['Weight out', `${big(f) ? 180 : f.cc > 300 ? 55 : 35} kg`], ['Mount bolts', nm(BY_KIND(f, { quad: 40, bike: 35, mower: 25, tractor: 80, utv: 55, car: 45 }))]],
  swap: (f) => [['Mount bolts', nm(BY_KIND(f, { quad: 40, bike: 35, mower: 25, tractor: 80, utv: 55, car: 45 }))], ['Oil after', `${BY_KIND(f, SUMP_LITRES)} l`]],
  tarp: () => [['Let it air', 'a day, doors open']],
  fuel: (f) => [['Drain plug', nm(8)], ['Fresh fuel', f.strokes === 2 ? 'petrol with 50:1 oil' : 'unleaded petrol']],
  brake: () => [['Shoe lining, least', mm(1.5)], ['Brake arm nut', nm(8)]],
  points: () => [['Points gap', mm(0.35)], ['Timing', '1.8 mm before the top']],
  kick: () => [['Kickstart pinch bolt', nm(10)]],
  chargeOn: () => [['Terminals', nm(4)], ['Off first', 'the black (negative)']],
  chargeOff: () => [['Terminals', nm(4)], ['On first', 'the red (positive)']],
  pressures: (f) => [['Tyre pressure', PSI(f)]],
  bead: (f) => [['To seat the bead, most', f.kind === 'quad' ? '12 psi' : '40 psi'], ['Wheel nuts', nm(BY_KIND(f, WHEEL_NUTS))]],
  valveCore: (f) => [['Valve core', '0.3 N m'], ['Tyre pressure', PSI(f)]],
  degum: () => [['Soak', '20 minutes in the washer'], ['Bowl screws', nm(2)]],
  tap: () => [['Filter gauze', 'clean, not torn'], ['Tap nut', nm(6)]],
  chainWash: (f) => [['Chain slack', f.kind === 'bike' ? '20 to 30 mm' : '25 to 35 mm'], ['Oil', 'chain oil, a light coat']],
  brakeWash: () => [['Pad, least', mm(1.5)], ['Caliper bolts', nm(25)]],
  exhaust: () => [['Patch', 'clean to bright metal first'], ['Clamp nut', `13 mm, ${nm(12)}`]],
  gasket: (f) => [['Sump bolts', nm(10)], ['Oil after', `${BY_KIND(f, SUMP_LITRES)} l`]],
  caliper: () => [['Caliper bolts', nm(25)], ['Slider pins', 'clean, a smear of grease']],
  bearing: (f) => [['Hub nut', nm(big(f) ? 250 : 120)], ['Bearing', 'pressed in by its outer race']],
  // The toolbox's adjustments (#1470): what a click is, and the mark to come back to.
  // The idle and the mixture are set by ear with it running (#2122).
  ...Object.fromEntries(['idleUp', 'idleDown'].map((k) => [k, (f: ManualFacts) => [['Engine', 'warm and running'], ['Tickover, warm', TICKOVER(f)], ['A click of the screw', 'about 50 rpm']]])),
  ...Object.fromEntries(['leaner', 'richer'].map((k) => [k, (f: ManualFacts) => [['Engine', 'warm and running'], ['Mixture screw', `${f.cc > 300 ? 2 : 1.5} turns out from seated`], ['A click', 'an eighth of a turn']]])),
  ...Object.fromEntries(['jetBigger', 'jetSmaller'].map((k) => [k, () => [['Main jet', 'right at 12 °C as it comes'], ['Jet', nm(1.5)], ['Bowl screws', nm(2)]]])),
  ...Object.fromEntries(['stopOut', 'stopIn'].map((k) => [k, () => [['Stop screw', 'three turns out is right off'], ['Locknut', nm(5)]]])),
  ...Object.fromEntries(['revsUp', 'revsDown'].map((k) => [k, () => [['A click of the dial', 'about 5% of the revs'], ['Six clicks up', 'more than it was built for']]])),
  ...Object.fromEntries(['clutchStiffer', 'clutchSofter', 'pulleyStiffer', 'pulleySofter'].map((k) => [k, () => [['A spring a step', 'about 150 rpm on the bite'], ['Spring bolts', nm(10)]]])),
  ...Object.fromEntries(['tyresUp', 'tyresDown'].map((k) => [k, (f: ManualFacts) => [['Tyre pressure', PSI(f)]]])),
  stock: (f) => [['Every setting', 'back to its mark'], ['Tyre pressure', PSI(f)]],
  // The toolbox's fuel jobs (#1613).
  bleed: () => [['Bleed screw', `10 mm, ${nm(6)}`], ['Work the lever', 'until no bubbles come']],
  pumpOut: (f) => [['Drain screw', nm(2)], ['Fill after', f.diesel ? 'red diesel' : f.strokes === 2 ? 'petrol with 50:1 oil' : 'unleaded petrol']],
  water: () => [['Drain screw', nm(2)], ['Let it run', 'until the fuel comes clean']],
  // The toolbox's engine jobs (#1614).
  yardService: (f) => (f.diesel ? [['Drain plug', `13 mm, ${nm(25)}`], ['Oil', '15W-40, to the top mark']] : [['Plug gap', '0.6 to 0.7 mm'], ['Plug', nm(12)]]),
  nipMounts: (f) => [['Mount bolts', `${BY_KIND(f, MOUNT_BOLTS)} mm, ${nm(40)}`], ['Packing', 'one flat washer, under the worst']],
  cleanTerminals: () => [['Terminal nuts', `10 mm, ${nm(5)}`], ['Off', 'the black first, on last']],
  tapStarter: () => [['Where', "the starter motor's body, not its end"], ['How hard', 'a tap, not a clout']],
  stripDown: () => [['Head nuts, evenly', `12 mm, ${nm(10)}`], ['Scuffing', 'fine emery, round the piston, never along it']],
  // The toolbox's kit (#1615).
  silencerOff: () => [['Silencer bolts', '10 mm'], ['Without it', 'a lot louder, a bit stronger']],
  silencerOn: () => [['Silencer bolts', `10 mm, ${nm(10)}`]],
  podAnalogue: () => [['Pod clamp', `flat screwdriver, ${nm(2)}`], ['Past snug', 'the plastic cracks']],
  podDigital: () => [['Pod clamp', `flat screwdriver, ${nm(2)}`], ['Past snug', 'the plastic cracks']],
  podOff: () => [['Pod clamp', 'flat screwdriver'], ['Then', 'back in the toolbox']],
};

// The drawings: a line drawing on each page, one of a few by what the job works on (manualDrawing.ts draws them).
export const DRAWINGS = ['plug', 'points', 'carb', 'wheel', 'chain', 'engine', 'filter', 'belt', 'battery', 'lamp', 'body'];
const DRAWING_OF: Record<string, string | undefined> = {
  plug: 'plug', points: 'points', kick: 'engine', carb: 'carb', degum: 'carb', boot: 'carb', tap: 'carb', fuel: 'carb', oil: 'carb', cable: 'carb',
  tyre: 'wheel', plugTyre: 'wheel', newTyres: 'wheel', pressures: 'wheel', bead: 'wheel', valveCore: 'wheel', crash: 'wheel', bearing: 'wheel', brake: 'wheel', brakeWash: 'wheel', caliper: 'wheel',
  chain: 'chain', chainWash: 'chain',
  bore: 'engine', topEnd: 'engine', valves: 'engine', mounts: 'engine', pull: 'engine', swap: 'engine', sump: 'engine', gasket: 'engine', exhaustJoint: 'engine', packing: 'engine', exhaust: 'engine', coolant: 'engine',
  filter: 'filter', snorkel: 'filter',
  newBelt: 'belt', belt: 'belt', clutch: 'belt',
  chargeOn: 'battery', chargeOff: 'battery', electrics: 'lamp', spotlamps: 'lamp',
  plasticTie: 'body', tarp: 'body', snowBlade: 'body', snowBladeOff: 'body',
  idleUp: 'carb', idleDown: 'carb', leaner: 'carb', richer: 'carb', jetBigger: 'carb', jetSmaller: 'carb', stopOut: 'carb', stopIn: 'carb', // #1470
  revsUp: 'engine', revsDown: 'engine', clutchStiffer: 'belt', clutchSofter: 'belt', pulleyStiffer: 'belt', pulleySofter: 'belt',
  tyresUp: 'wheel', tyresDown: 'wheel', stock: 'engine',
  bleed: 'engine', pumpOut: 'carb', water: 'carb', // #1613
  yardService: 'engine', nipMounts: 'engine', cleanTerminals: 'engine', tapStarter: 'engine', stripDown: 'engine', // #1614
  silencerOff: 'engine', silencerOn: 'engine', podAnalogue: 'lamp', podDigital: 'lamp', podOff: 'lamp', // #1615
};

/**
 * A page's tools in its own words where the steps' tool isn't the whole story: a tyre is pumped up on the foot pump from the tool board or,
 * quicker, the compressor, and let down with a thumb (#2121); a puncture's plug ends on the foot pump, which isn't in the box (#1862).
 */
const TOOLS_SAID: Record<string, string[] | undefined> = {
  plugTyre: ['the foot pump, from the tool board: it is not in the toolbox', 'the plug kit, in the toolbox'],
  tyresUp: ['the foot pump, from the tool board', 'or the compressor, about four times quicker'],
  tyresDown: ['your thumb on the valve', 'or the compressor'],
};

/** The tools a job's steps name, in the order it first wants them; your hands when it names none. */
export function toolsOf(kind: string): string[] {
  const said = TOOLS_SAID[kind];
  if (said) return said;
  const tools = [...new Set(JOBS[kind].steps.map(stepTool).filter((t): t is string => Boolean(t)))];
  return tools.length ? tools : ['your hands'];
}

/**
 * The book's chapters for the vehicles in `specs` (every one with a book), and first, when the farm has one, the rusty quad's: its spec is
 * its donor's under its own id, so its chapter is the donor's book under the rusty quad's id, with the barn find's own pages.
 */
export function bookChapters(specs: readonly ManualSpec[], rusty: ManualSpec | null = null, P: ManualParams = DEFAULT_MANUAL_PARAMS): ManualChapter[] {
  const out = specs.filter((s) => VEHICLE_BOOKS[s.id]).map((s) => chapter(factsOf(s, P)));
  const donor = rusty && specs.find((s) => s.engine === rusty.engine && VEHICLE_BOOKS[s.id]);
  if (rusty && donor) out.unshift(chapter(factsOf({ ...rusty, name: `${donor.name}, the barn find` }, P, VEHICLE_BOOKS[donor.id])));
  return out;
}

/** Job `kind`'s page in the chapter for a vehicle with these facts. */
export function manualPage(kind: string, f: ManualFacts): ManualPage {
  const def = JOBS[kind];
  return {
    kind,
    title: def.name,
    tools: toolsOf(kind),
    steps: def.steps.map((s) => s.text),
    figures: needsFigures(kind)(f),
    drawing: DRAWING_OF[kind] ?? 'engine',
  };
}

/** A job's figures, which every job in the book has (a test holds it): a TypeError naming the job if not, as calling none threw. */
function needsFigures(kind: string): Figures {
  const figures = FIGURES[kind];
  if (!figures) throw new TypeError(`no figures for ${kind}`);
  return figures;
}

/**
 * The specifications page (#2123): each setting it has as it left the factory and its tolerance, as [what, factory, tolerance] figures and
 * as the rows themselves. It has no tools or steps: it is what the job pages set things to.
 */
export function specsPage(f: ManualFacts): ManualPage {
  return { kind: SPECS_KIND, title: 'Specifications', tools: [], steps: [], figures: f.sheet.map((r) => [r.what, r.factory, r.tolerance]), drawing: 'engine', specs: f.sheet };
}

/** The line under the specifications page's title, and the column heads of its table. */
export const SPECS_SUB = 'As it left the factory, and how far each may be off';
export const SPECS_HEADS = ['', 'Factory', 'Tolerance'];

/** The notes beside the specifications table: how its settings are read, said only of what the vehicle has. */
export function specsNotes(page: ManualPage): string[] {
  const has = (key: string): boolean => !!page.specs?.some((r) => r.key === key);
  return [
    `Set the tickover${has('mixture') ? ' and the mixture' : ''} warm, with the engine running.`,
    'Read each tyre at its valve with the gauge, front and rear alike.',
    'Inside its tolerance a setting is as the factory left it. The idle screw and the gauge say how far out one is.',
  ];
}

/** A vehicle's chapter: its heading, its specifications page first, then a page for every job the bench does on it, in the manual's order. */
export function chapter(f: ManualFacts): ManualChapter {
  const jobs = MANUAL_KINDS.filter((k) => hasPage(k, f)).map((k) => manualPage(k, f));
  return { id: f.id, name: f.name, years: f.years, older: f.older, kind: f.kind, pages: [specsPage(f), ...jobs] };
}

/** The years a copy covers, as its cover and running head print them. */
export function yearsText(years: readonly number[]): string {
  return `${years[0]} to ${years[1]}`;
}

// The book open on the bench --------------------------------------------------------------------------------------------------------

/**
 * The book, open at one page. Chapters are the vehicles on the farm, in the order given; in each, page -1 is its contents (the jobs, one
 * a row) and 0 on are its jobs. Turning past a chapter's last page goes on to the next chapter's contents.
 */
export class ManualBook {
  declare chapters: ManualChapter[];
  declare at: { chapter: number, page: number };
  declare row: number;

  constructor(chapters: ManualChapter[]) {
    this.chapters = chapters;
    this.at = { chapter: 0, page: -1 };
    this.row = 0; // the contents row W and S have picked
  }

  get chapter(): ManualChapter | null {
    return this.chapters[this.at.chapter] ?? null;
  }

  /** The page it is open at, or null at a contents page. */
  get page(): ManualPage | null {
    return this.chapter?.pages[this.at.page] ?? null;
  }

  /**
   * Turns the page (+1 on, -1 back). From a contents page it goes a whole chapter, to the next vehicle's contents (the book is thick);
   * from a job's page one page, back past the first to its chapter's contents and on past the last to the next chapter's. Stops at the ends.
   */
  turn(step: number): boolean {
    const { chapter, page } = this.at;
    const pages = this.chapter?.pages.length ?? 0;
    let to: { chapter: number, page: number };
    if (page === -1) to = { chapter: chapter + Math.sign(step), page: -1 };
    else if (page + step < 0) to = { chapter, page: -1 };
    else if (page + step >= pages) to = { chapter: chapter + 1, page: -1 };
    else to = { chapter, page: page + step };
    if (to.chapter < 0 || to.chapter >= this.chapters.length) return false;
    this.at = to;
    this.row = 0;
    return true;
  }

  /** On a contents page, W and S move the picked row; E turns to its job. */
  pickRow(step: number): void {
    const n = this.chapter?.pages.length ?? 0;
    if (this.at.page !== -1 || !n) return;
    this.row = (((this.row + step) % n) + n) % n;
  }

  pressRow(): boolean {
    if (this.at.page !== -1 || !this.chapter?.pages.length) return false;
    this.at = { chapter: this.at.chapter, page: this.row };
    return true;
  }

  /** Opens it at job `kind` in vehicle `id`'s chapter. False when the book has no such page. */
  openAt(id: string, kind: string): boolean {
    const ci = this.chapters.findIndex((c) => c.id === id);
    const pi = ci < 0 ? -1 : this.chapters[ci].pages.findIndex((p) => p.kind === settingJob(kind)); // "Wind the idle down" is the idle's page (#2186)
    if (pi < 0) return false;
    this.at = { chapter: ci, page: pi };
    return true;
  }

  isAt(id: string, kind: string): boolean {
    return this.chapter?.id === id && this.page?.kind === settingJob(kind);
  }

  /** The page number printed at its foot: counted through the whole book, two to a spread. */
  get folio(): number {
    let n = 1;
    for (let i = 0; i < this.at.chapter; i++) n += 1 + this.chapters[i].pages.length;
    return n + 1 + this.at.page;
  }
}

/**
 * Who has the page open for you when a job starts: the first girl who reads the manual (her `readsManual`, a chance; Amy's is 1, Jess's
 * 0), is within `turnRange` of the bench and free to look up from what she's doing. Null when nobody does. `girls`: { id, readsManual,
 * distance, canRemark }.
 */
export function whoTurnsTo(
  girls: readonly { id: string, readsManual?: number, distance: number, canRemark: boolean }[],
  random: () => number,
  P: ManualParams = DEFAULT_MANUAL_PARAMS,
): string | null {
  for (const g of girls) {
    const reads = g.readsManual;
    if (reads === undefined || !(reads > 0) || g.distance > P.turnRange || !g.canRemark) continue;
    if (random() < reads) return g.id;
  }
  return null;
}

// The steps on the card -----------------------------------------------------------------------------------------------------------

export const GUIDE_KEY = 'quadfarm.benchGuide';

/** Whether the bench's card shows a job's steps: on unless you turned it off, kept per player in `storage` (localStorage, or null). */
export function readGuide(storage: Pick<Storage, 'getItem'> | null | undefined): boolean {
  try {
    return storage?.getItem(GUIDE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeGuide(storage: Pick<Storage, 'setItem'> | null | undefined, on: boolean): void {
  try {
    storage?.setItem(GUIDE_KEY, on ? 'on' : 'off');
  } catch {
    // no storage (a private window): it holds for this visit only
  }
}
