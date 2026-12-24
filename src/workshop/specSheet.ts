// The specifications page (#2123): a vehicle's factory settings and how far each may be off them, first in its chapter of the workshop
// manual. Every figure is read from what the game runs on (the spec's own ranges, the engine's and the vehicle's params with the spec's
// own, the toolbox's stock settings and the fuel it comes with), and the same bands judge a reading in the yard (the idle screw's, a tyre
// valve's), so the page, the job pages and the vehicle never disagree. Pure: no Three.js or DOM.

import { DEFAULT_ENGINE_PARAMS } from '../engine/engineParams.ts';
import { ratioText } from '../engine/lubrication.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS, DIESEL_CLEAN } from '../vehicle/fuelSystem.ts';
import { DEFAULT_TUNE_PARAMS } from '../vehicle/tuneUp.ts';
import { CLUTCH_MARGIN_RPM } from '../vehicle/quadVariation.ts';
import { tyreFigures, type TyrePsi } from '../vehicle/tyres.ts';

/** A vehicle's spec (vehicle/quadSpecs.ts), as the page reads it: its dealt ranges and its own params over the defaults. */
export interface SheetSpec {
  idleRange?: readonly number[];
  topRpmRange?: readonly number[];
  manual?: boolean;
  tractor?: boolean;
  engine?: object;
  vehicle?: object;
  fuel?: object;
  tyrePsi?: TyrePsi; // its kind's own stock pressures, front and rear; none on a quad (#2183)
}

/** The toolbox's tunables the page reads (vehicle/tuneUp.ts): the tyres' stock pressure and the setting's click. */
export interface SheetTune {
  stockPsi: number;
  psiStep: number;
}

/** What a row is measured in: a reading in rpm or psi, clicks of a screw or dial, sizes of jet, turns of the stop, or the fuel's share. */
export type SheetUnit = 'rpm' | 'psi' | 'click' | 'size' | 'turn' | 'oil' | 'diesel';

/** A row of the page: what it is, as it left the factory, its tolerance in words, and the band a reading has to be inside to be in it. */
export interface SpecRow {
  key: string;
  what: string;
  factory: string;
  tolerance: string;
  band: [number, number];
  rear?: [number, number]; // the tyres row's rear band, where its kind's rears run another pressure (#2183); `band` is then the front's
  unit: SheetUnit;
}

/** The engine, as the page decides which settings it has (the toolbox's rule, workshop.ts yardShown). */
interface SheetEngine {
  runsOnDiesel?: boolean;
  injected?: boolean;
  strokes?: number;
}

/**
 * Whether a vehicle with engine `e` has setting `key` to adjust: the mixture screw only on a petrol carb, the main jet only on a two-stroke,
 * the throttle stop and the rev limiter only on petrol; the tickover, the clutch's bite and the tyres on everything. The toolbox's parts
 * offer what this says (workshop.ts yardShown), so the page and the toolbox have the same settings.
 */
export function settingOn(key: string, e: SheetEngine): boolean {
  if (key === 'mixture') return !e.runsOnDiesel && !e.injected;
  if (key === 'jet') return e.strokes === 2;
  if (key === 'limiter' || key === 'revs') return !e.runsOnDiesel;
  return true;
}

const BAR_PER_PSI = 0.0689476;

/** A whole number of rpm, as the dash and the toolbox say it. */
export const rpmText = (n: number): string => `${Math.round(n).toLocaleString('en-GB')} rpm`;
const psiText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const bandText = ([lo, hi]: readonly number[], unit: string): string => (lo === hi ? `${lo.toLocaleString('en-GB')} ${unit}` : `${lo.toLocaleString('en-GB')} to ${hi.toLocaleString('en-GB')} ${unit}`);
const middle = (band: readonly number[], to: number): number => Math.round((band[0] + band[1]) / 2 / to) * to;

/** The engine's and the vehicle's params as a vehicle of this spec is built with them (vehicle/quadUnit.ts), before its dealt idle and revs. */
function paramsOf(spec: SheetSpec): { e: typeof DEFAULT_ENGINE_PARAMS, v: typeof DEFAULT_VEHICLE_PARAMS, fuel: typeof DEFAULT_FUEL_PARAMS } {
  return { e: { ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, v: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, fuel: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel } };
}

/** The warm tickover a vehicle of this spec is dealt inside (farm/vehicleDeal.ts, its spec's idleRange): the tickover's tolerance. */
export function tickoverBand(spec: SheetSpec): [number, number] {
  const r = spec.idleRange;
  if (r && r.length >= 2) return [r[0], r[1]];
  const idle = paramsOf(spec).e.idleRpmWarm;
  return [idle, idle];
}

/** The tyres' tolerance: the stock pressure a click of the toolbox's setting either way (`psiStep`, as the foot pump's stroke is). */
export function pressureBand(P: SheetTune): [number, number] {
  return [P.stockPsi - P.psiStep, P.stockPsi + P.psiStep];
}

const AMOUNT: Record<SheetUnit, (n: number) => string> = {
  rpm: rpmText,
  psi: (n) => `${n.toFixed(1)} psi`,
  click: (n) => `${n} click${n === 1 ? '' : 's'}`,
  size: (n) => `${n} size${n === 1 ? '' : 's'}`,
  turn: (n) => `${n} turn${n === 1 ? '' : 's'}`,
  oil: (n) => `${(n * 100).toFixed(1)}% oil`,
  diesel: (n) => `${(n * 100).toFixed(1)}% diesel`,
};

/** A reading against a band: "in tolerance", or how far past the nearer end it is ("50 rpm high", "1.0 psi low"). */
export function againstBand(value: number, band: readonly number[], unit: SheetUnit): string {
  const v = unit === 'psi' ? Math.round(value * 10) / 10 : unit === 'rpm' ? Math.round(value) : value; // as it is read off
  const [lo, hi] = band;
  const tiny = 1e-6;
  if (v >= lo - tiny && v <= hi + tiny) return 'in tolerance';
  const off = v > hi ? v - hi : lo - v;
  return `${AMOUNT[unit](unit === 'psi' ? Math.round(off * 10) / 10 : off)} ${v > hi ? 'high' : 'low'}`;
}

/** A tyre's gauge: its pressure and how it stands against its wheel's band on the page (TyreSet.band), or a quad's from the tunables. */
export function pressureSaid(psi: number, band: SheetTune | readonly [number, number]): string {
  return `${psi.toFixed(1)} psi, ${againstBand(psi, 'stockPsi' in band ? pressureBand(band) : band, 'psi')}`;
}

/** Whether a vehicle of this spec has springs to swap for its clutch (the manual's facts: a manual clutch, or a CVT's drive pulley). */
export interface SheetOptions {
  springs: boolean;
}

/**
 * The page's rows for a vehicle of this spec, in the order the issue lists them, only those it has. `tune` is the toolbox's tunables (the
 * book is made at load with their defaults). The plug gap and the valve clearances are not here: the game has no figure for either, only
 * a step done right or not and a fault's level, and a figure the game doesn't run on has no place on this page.
 */
export function specRows(spec: SheetSpec, { springs }: SheetOptions, tune: SheetTune = DEFAULT_TUNE_PARAMS): SpecRow[] {
  const { e, v, fuel } = paramsOf(spec);
  const rows: SpecRow[] = [];
  const idle = tickoverBand(spec);
  rows.push({ key: 'idle', what: 'Tickover, warm', factory: rpmText(middle(idle, 10)), tolerance: bandText(idle, 'rpm'), band: idle, unit: 'rpm' });
  if (settingOn('mixture', e)) rows.push({ key: 'mixture', what: 'Mixture screw', factory: 'middle mark', tolerance: 'on the mark', band: [0, 0], unit: 'click' });
  if (settingOn('jet', e)) {
    // The stock jet suits the day while the day wants less than half a size either way (engine/jetting.ts adviceText).
    const span = 0.5 / e.jetPerDegree;
    const day = `${Math.ceil(e.jetRefCelsius - span)} to ${Math.floor(e.jetRefCelsius + span)} °C`;
    rows.push({ key: 'jet', what: 'Main jet', factory: `stock, right at ${e.jetRefCelsius} °C`, tolerance: `stock suits ${day}`, band: [0, 0], unit: 'size' });
  }
  if (settingOn('limiter', e)) rows.push({ key: 'limiter', what: 'Throttle stop', factory: 'fitted, screwed in', tolerance: 'no turns out', band: [0, 0], unit: 'turn' });
  if (settingOn('revs', e)) {
    // Its full revs are dealt inside topRpmRange where the spec has one (vehicle/quadVariation.ts applyTopRpm), else they are the engine's own.
    const r = spec.topRpmRange;
    const revs: [number, number] = r && r.length >= 2 ? [r[0], r[1]] : [e.maxRpm, e.maxRpm];
    rows.push({ key: 'revs', what: 'Rev limiter', factory: rpmText(middle(revs, 50)), tolerance: revs[0] === revs[1] ? 'the dial on its mark' : bandText(revs, 'rpm'), band: revs, unit: 'rpm' });
  }
  if (!spec.manual && !spec.tractor) {
    // A clutch that bites by itself (the automatics' drivetrain.ts) bites at its own rpm, raised clear of the tickover the vehicle is
    // dealt (quadVariation.ts applyIdle). A gearbox's clutch is a pedal (manualDrivetrain.ts), with no rpm it bites at.
    const bite = (at: number): number => Math.max(v.clutchEngageRpm, Math.round(at + CLUTCH_MARGIN_RPM));
    const clutch: [number, number] = [bite(idle[0]), bite(idle[1])];
    const own = springs ? 'the springs it came with' : 'as it came';
    rows.push({ key: 'clutch', what: 'Clutch bites at', factory: rpmText(middle(clutch, 10)), tolerance: clutch[0] === clutch[1] ? own : bandText(clutch, 'rpm'), band: clutch, unit: 'rpm' });
  }
  rows.push(tyresRow(spec, tune));
  rows.push(fuelRow(e, fuel));
  return rows;
}

/**
 * The tyres' row (#2183): a quad's one pressure all round, or its kind's front and rear, each with its bar and a click either way. The
 * band is the front's and `rear` the rear's; the yard reads each wheel against its own (TyreSet.band).
 */
function tyresRow(spec: SheetSpec, tune: SheetTune): SpecRow {
  const f = tyreFigures(spec.tyrePsi, tune);
  const said = (psi: number): string => `${psiText(psi)} psi (${(psi * BAR_PER_PSI).toFixed(2)} bar)`;
  const band = (psi: number): [number, number] => [psi - f.click, psi + f.click];
  if (!spec.tyrePsi) return { key: 'tyres', what: 'Tyres, front and rear', factory: said(f.front), tolerance: bandText(pressureBand(tune), 'psi'), band: pressureBand(tune), unit: 'psi' };
  return {
    key: 'tyres', what: 'Tyres', factory: `${said(f.front)} front, ${said(f.rear)} rear`,
    tolerance: `${bandText(band(f.front), 'psi')} front, ${bandText(band(f.rear), 'psi')} rear`, band: band(f.front), rear: band(f.rear), unit: 'psi',
  };
}

/** The fuel it runs on, and what the game holds right in its tank: a two-stroke's oil, none in a four-stroke's, no petrol in a diesel's. */
function fuelRow(e: typeof DEFAULT_ENGINE_PARAMS, fuel: typeof DEFAULT_FUEL_PARAMS): SpecRow {
  if (e.runsOnDiesel) return { key: 'fuel', what: 'Fuel', factory: 'red diesel', tolerance: 'no petrol in it', band: [DIESEL_CLEAN, 1], unit: 'diesel' };
  if (e.strokes === 2) {
    // Fully oiled from oilGood, smoking and fouling past oilRichFrom (engine/lubrication.ts).
    const ratio = (oil: number): string => `${Math.round(1 / oil)}:1`;
    return { key: 'fuel', what: 'Fuel', factory: `petrol, ${ratioText(fuel.startOil)}`, tolerance: `${ratio(e.oilGood)} to ${ratio(e.oilRichFrom)}`, band: [e.oilGood, e.oilRichFrom], unit: 'oil' };
  }
  return { key: 'fuel', what: 'Fuel', factory: 'unleaded petrol', tolerance: 'no two-stroke oil', band: [0, e.oilFourStrokeFrom], unit: 'oil' };
}
