// A quad's tyres: each game it turns up with pressures not quite where they should be, mismatched brands front and rear and a
// worn (sometimes bald) rear, so grip and pull differ every game. Pressure is per wheel (the toolbox's gauge reads all four and its
// Tyres setting levels them); brand and tread are per axle. Pure logic, no Three.js; the physics asks it for per-wheel grip.
//
// Wheel order is the physics': 0 front left, 1 front right, 2 rear left, 3 rear right (see tyreSide in faults.js).

export const WHEEL_NAMES = ['FL', 'FR', 'RL', 'RR'];

export const BRANDS = {
  trackmaster: { label: 'Trackmaster', grass: 1, mud: 1 }, // an all-rounder that is better on grass
  mudclaw: { label: 'Mudclaw', grass: 0.93, mud: 1.2 }, // deep lugs: digs in in the wet, a bit skittish on grass
  roadrunner: { label: 'Roadrunner', grass: 1.06, mud: 0.88 }, // grips on the dry, slides about in mud
};
const BRAND_IDS = Object.keys(BRANDS);

/** A brand of tyre: its name and its grip on grass and in mud. */
export interface Brand { label: string; grass: number; mud: number }
const BRAND_BY_ID: Record<string, Brand> = BRANDS;

/** Front or rear: brand and tread are kept per axle. */
export type Axle = 'front' | 'rear';
const AXLES: Axle[] = ['front', 'rear'];

/** A set of tyres as dealt or saved: pressure per wheel, brand and tread per axle. */
export interface TyreSetData { psi: number[]; brand: Record<Axle, string>; tread: Record<Axle, number> }

/** The toolbox's tyre tunables (tuneUp.js): the psi effects live there, so they stay in the Tune tab. Every figure is a quad's, read by
 *  another kind as a share of its own stock (#2183). */
export interface TyreTune { stockPsi: number; psiStep: number; psiGrip: number; psiMudGrip: number; psiRolling: number; psiStiffness: number }

/** A real wheel: its physics index, its gauge name and whether it is at the front. */
export interface TyreWheel { i: number; name: string; front: boolean }

/** What a wheel is worn by over a step (wearWheel). */
export interface TyreWearStep { metres?: number; tarmac?: number; mud?: number; spin?: number; seconds?: number; driven?: boolean }

export type TyreParams = typeof DEFAULT_TYRE_PARAMS;

/**
 * The kinds of tyre the barn stocks, which a vehicle's spec names as its `tyreSize`. The spares shelf has one part for each (`tyre` + the id with
 * a capital: tyreKid, tyreQuad...), counted in single tyres; `one` and `many` are how the shelf and the toasts say them.
 */
export const TYRE_SIZES = {
  kid: { one: 'small quad tyre', many: 'small quad tyres' }, // the kids' quad and the mini moto
  quad: { one: 'quad tyre', many: 'quad tyres' }, // the utility quads
  sport: { one: 'sport quad tyre', many: 'sport quad tyres' }, // the two-stroke sports quads
  trike: { one: 'balloon tyre', many: 'balloon tyres' }, // the old three-wheeler's
  utv: { one: 'utility vehicle tyre', many: 'utility vehicle tyres' },
  moorland: { one: 'Moorland tyre', many: 'Moorland tyres' },
  car: { one: 'car tyre', many: 'car tyres' },
  tractor: { one: 'tractor tyre', many: 'tractor tyres' },
};
export const TYRE_SIZE_IDS = Object.keys(TYRE_SIZES);

/** The spares shelf's part id for a tyre size: 'quad' is 'tyreQuad'. */
export const tyrePart = (size: string): string => `tyre${size[0].toUpperCase()}${size.slice(1)}`;

export const DEFAULT_TYRE_PARAMS = {
  startBias: 0.5, // all four start up to this many psi either side of stock together (a shared low or high)
  startSpread: 0.4, // and each wheel up to this much either side of that
  oddOneChance: 0.25, // chance one wheel is further out
  oddOneLow: 0.8, // how much further out: from this many psi...
  oddOneHigh: 1.6, // ...to this many
  matchedChance: 0.4, // chance the rear is the same brand as the front
  frontTreadLow: 0.6, // front tread, 0 bald to 1 new
  baldChance: 0.25, // chance the rear is bald
  rearTreadLow: 0.55, // otherwise the rear tread runs from this to new...
  baldLow: 0.2, // ...and a bald one from this...
  baldHigh: 0.4, // ...to this
  treadDryLoss: 0.15, // grip lost on grass and the track with no tread at all
  treadMudLoss: 0.4, // and in mud and puddles
  flatDrop: 0.75, // how much of a wheel's pressure a puncture at its worst takes off the gauge
  rimPsi: 2.2, // below this a tyre starts to squash off the rim: the bars pull towards it and it drags
  rimPull: 0.06, // radians of pull at 0 psi on a front wheel (half for a rear)
  rimDrag: 0.25, // share of the drive lost at 0 psi
  pumpStep: 0.5, // psi a click on the pump adds or lets out
  plugPsi: 3, // what a tyre plug's little pump brings the mended tyre up to, anywhere (the compressor takes it to the full setting)
  minPsi: 1.5, // the lowest a tyre is dealt
  ventMinPsi: 0.5, // the lowest you can let one down to at the pump
  maxPsi: 7,
  wearPerMetre: 0.00001, // tread lost per metre rolled on grass or the track: about 100 km makes a new tyre bald (was 14, #1168)
  wearTarmac: 2, // times as fast on tarmac
  wearMud: 0.5, // times as fast in mud and puddles (soft ground is kind to a tyre)
  wearDriven: 1.3, // times as fast on a driven wheel...
  wearFree: 0.7, // ...and on one that only rolls
  wearSpin: 0.004, // tread a second lost by a driven wheel spinning at its worst (a doughnut): a minute of it is a quarter of a tyre
  baldPuncture: 3, // times as likely a puncture is to start with no tread left on the worst axle (1 with new tyres)
  replaceBelow: 0.95, // the bench only offers new tyres once an axle is worn below this
};

export const TYRE_PARAM_RANGES = {
  startBias: [0, 2, 0.1],
  startSpread: [0, 2, 0.1],
  oddOneChance: [0, 1, 0.05],
  oddOneLow: [0, 3, 0.1],
  oddOneHigh: [0, 4, 0.1],
  matchedChance: [0, 1, 0.05],
  frontTreadLow: [0, 1, 0.05],
  baldChance: [0, 1, 0.05],
  rearTreadLow: [0, 1, 0.05],
  baldLow: [0, 1, 0.05],
  baldHigh: [0, 1, 0.05],
  treadDryLoss: [0, 1, 0.01],
  treadMudLoss: [0, 1, 0.01],
  flatDrop: [0, 1, 0.05],
  rimPsi: [0, 4, 0.1],
  rimPull: [0, 0.3, 0.01],
  rimDrag: [0, 1, 0.05],
  pumpStep: [0.1, 2, 0.1],
  plugPsi: [1, 5, 0.1],
  minPsi: [0, 5, 0.1],
  ventMinPsi: [0, 2, 0.1],
  maxPsi: [3, 12, 0.5],
  wearPerMetre: [0, 0.001, 0.00001],
  wearTarmac: [0, 5, 0.1],
  wearMud: [0, 3, 0.1],
  wearDriven: [0, 3, 0.1],
  wearFree: [0, 3, 0.1],
  wearSpin: [0, 0.05, 0.001],
  baldPuncture: [1, 10, 0.5],
  replaceBelow: [0, 1, 0.05],
};

/** A kind's stock pressures in psi, front and rear (quadSpecs.ts TYRE_PSI); a quad has none of its own and runs on the toolbox's `stockPsi`. */
export interface TyrePsi { readonly front: number; readonly rear: number }

/** The scale every kind's pressures are saved on (farm/farmState.ts): 4 is its stock, as a quad's is, so a save means what it always has (#2183). */
export const SAVED_STOCK_PSI = 4;

/** What a kind's gauge reads to and what a click of its setting is: its stock front and rear, and both in psi (tyreFigures). */
export interface TyreFigures { front: number; rear: number; gauge: number; click: number }

const GAUGE_STEPS = [0.1, 0.5, 1];
const CLICK_STEPS = [0.1, 0.2, 0.5, 1, 2, 5];
const niceDown = (v: number, steps: number[]): number => steps.reduce((best, s) => (s <= v + 1e-9 ? s : best), steps[0]);
/** `v` to the nearest `step` of a gauge, with no float left over: a tractor's 14 reads 14, not 14.000000000000002. */
const onGauge = (v: number, step: number): number => (step >= 1 ? Math.round(v / step) * step : Math.round(v / step) / Math.round(1 / step));

/**
 * A kind's figures (#2183): its stock front and rear, what its gauge reads to, and the click of the toolbox's setting, which is its
 * tolerance either way. A quad's are the toolbox's own; another kind's are the quads' scaled to its mean stock and rounded down to a figure
 * a gauge shows, so a car's gauge reads to half a psi and its click is 2 psi, not the 3.5 the quads' half a psi would scale to.
 */
export function tyreFigures(kind: TyrePsi | null | undefined, tune: { stockPsi: number; psiStep: number }): TyreFigures {
  if (!kind) return { front: tune.stockPsi, rear: tune.stockPsi, gauge: 0.1, click: tune.psiStep };
  const scale = (kind.front + kind.rear) / 2 / tune.stockPsi;
  const gauge = niceDown(0.1 * scale, GAUGE_STEPS);
  return { front: kind.front, rear: kind.rear, gauge, click: Math.max(gauge, niceDown(tune.psiStep * scale, CLICK_STEPS)) };
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const round = (v: number, step: number): number => Math.round(v / step) * step;
const isFront = (i: number): boolean => i < 2;

/** A fresh set at the stock pressure, all brand-matched and new: what a quad with no dealt tyres has. */
export function newTyres(stockPsi = 4): TyreSetData {
  return { psi: [stockPsi, stockPsi, stockPsi, stockPsi], brand: { front: 'trackmaster', rear: 'trackmaster' }, tread: { front: 1, rear: 1 } };
}

/** This game's tyres, from a seeded `random`. */
export function dealTyres(random: () => number, stockPsi = 4, P: TyreParams = DEFAULT_TYRE_PARAMS): TyreSetData {
  const bias = (random() * 2 - 1) * P.startBias;
  const psi = [0, 1, 2, 3].map(() => stockPsi + bias + (random() * 2 - 1) * P.startSpread);
  if (random() < P.oddOneChance) {
    const i = Math.floor(random() * 4);
    psi[i] += (random() < 0.5 ? -1 : 1) * lerp(P.oddOneLow, P.oddOneHigh, random());
  }
  const front = BRAND_IDS[Math.floor(random() * BRAND_IDS.length)];
  const others = BRAND_IDS.filter((b) => b !== front);
  const rear = random() < P.matchedChance ? front : others[Math.floor(random() * others.length)];
  const bald = random() < P.baldChance;
  return {
    psi: psi.map((v) => round(clamp(v, P.minPsi, P.maxPsi), 0.1)),
    brand: { front, rear },
    tread: {
      front: round(lerp(P.frontTreadLow, 1, random()), 0.01),
      rear: round(bald ? lerp(P.baldLow, P.baldHigh, random()) : lerp(P.rearTreadLow, 1, random()), 0.01),
    },
  };
}

export class TyreSet {
  declare psi: number[];
  declare brand: Record<Axle, string>;
  declare tread: Record<Axle, number>;
  declare P: TyreParams;
  declare tune: TyreTune;
  declare wheels: TyreWheel[] | null;
  declare kindPsi: TyrePsi | null;

  /** `tune` is the toolbox's tunables (tuneUp.js): the psi effects live there, so they stay in the Tune tab. */
  constructor(
    set: TyreSetData = newTyres(), P: TyreParams = DEFAULT_TYRE_PARAMS,
    tune: TyreTune = { stockPsi: 4, psiStep: 0.5, psiGrip: 0.06, psiMudGrip: 0.1, psiRolling: 0.12, psiStiffness: 0.07 },
  ) {
    this.psi = [...set.psi];
    this.brand = { ...set.brand };
    this.tread = { ...set.tread };
    this.P = P;
    this.tune = tune;
    this.wheels = null; // [{ i, name, front }] when the vehicle isn't a plain four-wheeler (see useLayout)
    this.kindPsi = null; // its kind's own stock front and rear, or null for a quad's, which is the toolbox's stockPsi (useStock, #2183)
  }

  /**
   * Puts the set on its kind's own stock pressures (#2183), after useLayout: the pressures it holds, dealt or new on the quads' scale, go to
   * the same share of each wheel's own stock, on its gauge. A quad has none of its own and is left as it is.
   */
  useStock(kind: TyrePsi | null | undefined): void {
    if (!kind || this.kindPsi) return;
    this.kindPsi = kind;
    this.psi = this.psi.map((v, i) => onGauge(v * this.scale(i), this.gaugeStep));
  }

  /** Its kind's figures: stock front and rear, the gauge's step and the setting's click (tyreFigures). */
  get figures(): TyreFigures {
    return tyreFigures(this.kindPsi, this.tune);
  }

  /** What its gauge reads to: a tenth of a psi on a quad, half a psi on a car. */
  get gaugeStep(): number {
    return this.kindPsi ? this.figures.gauge : 0.1;
  }

  /** A click of the toolbox's setting, its tolerance either way: half a psi on a quad, 2 psi on a car. */
  get click(): number {
    return this.figures.click;
  }

  /** Whether wheel `i` is at the front. */
  isFrontWheel(i: number): boolean {
    return !!(this.wheels ? this.wheels.find((w) => w.i === i)?.front : isFront(i));
  }

  /** The pressure wheel `i` should be at: its kind's own, front or rear, or the quads' stockPsi. */
  stockOf(i: number): number {
    const k = this.kindPsi;
    return k ? (this.isFrontWheel(i) ? k.front : k.rear) : this.tune.stockPsi;
  }

  /** How many of wheel `i`'s psi are one of a quad's: its stock over the quads'. Every figure given in psi of a quad's tyre is times this. */
  scale(i: number): number {
    return this.kindPsi ? this.stockOf(i) / this.tune.stockPsi : 1;
  }

  /** How far wheel `i` is over its own stock (under, negative), as the same share of a quad's: what grip, rolling and bounce go by. */
  offset(i: number): number {
    return this.kindPsi ? (this.psi[i] - this.stockOf(i)) / this.scale(i) : this.psi[i] - this.tune.stockPsi;
  }

  /** Wheel `i`'s pressure on the quads' scale, the same share of their stock as it is of its own: what a girl's squeeze and the MOT judge. */
  onQuadScale(i: number): number {
    return this.kindPsi ? this.psi[i] / this.scale(i) : this.psi[i];
  }

  /** The tolerance for wheel `i`: its own stock a click either way, as its page in the manual gives it (workshop/specSheet.ts). */
  band(i: number): [number, number] {
    const stock = this.stockOf(i);
    return [stock - this.click, stock + this.click];
  }

  /**
   * What a stroke of the pump, a click of the compressor's line or a thumb on the valve moves wheel `i` by: the quads' `pumpStep`, and on
   * another kind its share of the wheel's own stock rounded down to a figure a gauge shows (a car's 2 psi, not the 3.5 the share is).
   */
  stroke(i: number): number {
    return this.kindPsi ? Math.max(this.gaugeStep, niceDown(this.P.pumpStep * this.scale(i), CLICK_STEPS)) : this.P.pumpStep;
  }

  /**
   * How long a stroke on wheel `i` takes, times a quad's: a smaller stroke than the share comes as much quicker, so a car's tyre fills or
   * empties in the time a quad's does for the same share of its stock (#2183). 1 on a quad.
   */
  strokePace(i: number): number {
    return this.kindPsi ? this.stroke(i) / (this.P.pumpStep * this.scale(i)) : 1;
  }

  /** The most wheel `i` can be pumped to. */
  maxOf(i: number): number {
    return this.P.maxPsi * this.scale(i);
  }

  /** The least wheel `i` can be let down to at the valve. */
  ventMinOf(i: number): number {
    return this.P.ventMinPsi * this.scale(i);
  }

  /** The pressures as the save keeps them: on the quads' scale, 4 its stock (farm/farmState.ts, #2183). A quad's are its own. */
  savedPsi(): number[] {
    return this.kindPsi ? this.psi.map((v, i) => (v * SAVED_STOCK_PSI) / this.stockOf(i)) : [...this.psi];
  }

  /** Pressures read from the save, each put at the same share of its own stock as it was saved at of 4. */
  restorePsi(saved: number[]): void {
    this.psi = this.kindPsi ? saved.map((v, i) => (v * this.stockOf(i)) / SAVED_STOCK_PSI) : [...saved];
  }

  /** "all 4.0 psi", or "28 psi front, 30 psi rear": what it should be at. */
  stockText(): string {
    const k = this.kindPsi;
    return k ? `${k.front} psi front, ${k.rear} psi rear` : `all ${this.tune.stockPsi.toFixed(1)} psi`;
  }

  /** `v` as the gauge reads it. */
  private onGauge(v: number): number {
    return this.kindPsi ? onGauge(v, this.gaugeStep) : round(v, 0.1);
  }

  /** A bike or a three-wheeler has fewer tyres than four: the gauge and the front/rear split follow its real wheels (outriggers have none). */
  useLayout(layoutWheels: readonly { front?: boolean; x: number; outrigger?: boolean }[]): void {
    if (layoutWheels.length === 4 && !layoutWheels.some((w) => w.outrigger)) return;
    const list = layoutWheels.map((w, i) => ({ i, w })).filter(({ w }) => !w.outrigger);
    this.wheels = list.map(({ i, w }) => ({ i, front: !!w.front, name: (w.front ? 'F' : 'R') + (Math.abs(w.x) < 0.05 ? '' : w.x > 0 ? 'L' : 'R') }));
  }

  get meanPsi(): number {
    const psi = this.wheels ? this.wheels.map((w) => this.psi[w.i]) : this.psi;
    return psi.reduce((a, b) => a + b, 0) / psi.length;
  }

  /**
   * Pumps (or lets down) every tyre to the same pressure on the quads' scale: the toolbox's setting. A quad's all go to `psi`; another kind's
   * each go to the same share of its own stock, so 4 is every wheel at its own stock (#2183).
   */
  level(psi: number): void {
    const v = clamp(psi, this.P.minPsi, this.P.maxPsi);
    this.psi = this.psi.map((_, i) => (this.kindPsi ? onGauge(v * this.scale(i), this.gaugeStep) : v));
  }

  /** Every tyre at its own stock, front and rear. */
  toStock(): void {
    this.level(this.tune.stockPsi);
  }

  /** Brings one tyre up to at least `psi` on the quads' scale (a plugged tyre's hand pump); never lets any air out. Returns the new pressure. */
  topUp(i: number, psi: number = this.P.plugPsi): number {
    const want = psi * this.scale(i);
    if (this.psi[i] < want) this.psi[i] = this.onGauge(clamp(want, this.ventMinOf(i), this.maxOf(i)));
    return this.psi[i];
  }

  /** The real wheels as { i, name, front, side } (side 1 left, -1 right, 0 centre): what the pump lists. */
  get realWheels(): (TyreWheel & { side: number })[] {
    const list: TyreWheel[] = this.wheels ?? WHEEL_NAMES.map((name, i) => ({ i, name, front: isFront(i) }));
    return list.map((w) => ({ ...w, side: w.name.length > 1 ? (w.name.endsWith('L') ? 1 : -1) : 0 }));
  }

  /** Pumps one tyre up (positive) or lets air out (negative), by `psi`; returns the new pressure. */
  pump(i: number, psi: number): number {
    this.psi[i] = this.onGauge(clamp(this.psi[i] + psi, this.ventMinOf(i), this.maxOf(i)));
    return this.psi[i];
  }

  /** 0..1 how far a tyre is down below the pressure where it starts to roll off the rim. */
  rimLevel(i: number): number {
    return clamp((this.P.rimPsi - this.onQuadScale(i)) / Math.max(0.1, this.P.rimPsi), 0, 1);
  }

  /** Radians the bars are pulled by tyres let right down (positive is left); added to the puncture's pull. */
  get steerPull(): number {
    let pull = 0;
    for (const w of this.realWheels) pull += w.side * (w.front ? 1 : 0.5) * this.P.rimPull * this.rimLevel(w.i);
    return pull;
  }

  /** Multiplier on the drive force: a tyre half off its rim drags. */
  get driveFactor(): number {
    const worst = Math.max(0, ...this.realWheels.map((w) => this.rimLevel(w.i)));
    return 1 - this.P.rimDrag * worst;
  }

  /** What the gauge reads on each wheel: the pressure, less what a puncture has let out (`punctureWheel` -1 for none, level 0..1). */
  reading(punctureWheel = -1, level = 0): number[] {
    return this.psi.map((v, i) => (i === punctureWheel ? v * (1 - this.P.flatDrop * level) : v));
  }

  /**
   * Grip multiplier for a wheel standing on ground with this much mud and puddle (0..1 each): its pressure, its axle's brand and tread.
   * Softer grips better, more so in mud; the brand's own grass and mud grip, and tread matters most where it's wet.
   */
  grip(i: number, mud = 0, puddle = 0): number {
    const t = this.tune;
    const m = clamp(Math.max(mud, puddle), 0, 1);
    const axle = (this.wheels ? this.wheels.find((w) => w.i === i)?.front : isFront(i)) ? 'front' : 'rear';
    const brand = BRAND_BY_ID[this.brand[axle]];
    const tread = this.tread[axle];
    const pressure = 1 - lerp(t.psiGrip, t.psiMudGrip, m) * this.offset(i);
    const treadFactor = lerp(1 - this.P.treadDryLoss * (1 - tread), 1 - this.P.treadMudLoss * (1 - tread), m);
    return Math.max(0.2, pressure) * lerp(brand.grass, brand.mud, m) * treadFactor;
  }

  /** Which wheels (physics indices) are on an axle: a bike has one a side, a quad two, an outrigger none. */
  axleWheels(axle: string): (TyreWheel & { side: number })[] {
    return this.realWheels.filter((w) => w.front === (axle === 'front'));
  }

  /**
   * Wears the tyre on wheel `i` for `metres` rolled and `seconds` of wheelspin, on ground that is `tarmac` and `mud` (0..1 each). The tread is
   * per axle, so each of its tyres wears its share. Returns how much came off the axle.
   */
  wearWheel(i: number, { metres = 0, tarmac = 0, mud = 0, spin = 0, seconds = 0, driven = false }: TyreWearStep): number {
    const P = this.P;
    const w = this.realWheels.find((x) => x.i === i);
    if (!w) return 0;
    const axle = w.front ? 'front' : 'rear';
    const rolled = metres * P.wearPerMetre * lerp(1, P.wearTarmac, clamp(tarmac, 0, 1)) * lerp(1, P.wearMud, clamp(mud, 0, 1)) * (driven ? P.wearDriven : P.wearFree);
    const lost = (rolled + (driven ? spin * seconds * P.wearSpin : 0)) / this.axleWheels(axle).length;
    this.tread[axle] = clamp(this.tread[axle] - lost, 0, 1);
    return lost;
  }

  /** The axle with the least tread ('front' if they are level). */
  get worstAxle(): Axle {
    return this.tread.rear < this.tread.front ? 'rear' : 'front';
  }

  /** Whether the worn axle is worn enough for new tyres to be worth fitting. */
  get wantsNew(): boolean {
    return this.tread[this.worstAxle] < this.P.replaceBelow;
  }

  /** New tyres on an axle. Returns how many were fitted (the shelf's cost). */
  replace(axle: Axle): number {
    this.tread[axle] = 1;
    return this.axleWheels(axle).length;
  }

  /** Multiplier on how often a puncture starts: a bald tyre picks up every thorn. */
  get punctureFactor(): number {
    const worst = Math.min(this.tread.front, this.tread.rear);
    return 1 + (this.P.baldPuncture - 1) * (1 - worst) * (1 - worst);
  }

  /** "Front 82%, rear 30%" for the gauge panel. */
  treadText(): string {
    return AXLES.filter((a) => this.axleWheels(a).length).map((a) => `${a === 'front' ? 'Front' : 'Rear'} ${Math.round(this.tread[a] * 100)}%`).join('   ');
  }

  /** Rolling resistance multiplier from the average pressure: harder tyres roll easier. */
  get rollingFactor(): number {
    return Math.max(0, 1 - this.tune.psiRolling * this.meanOffset);
  }

  /** How far the tyres are over their own stock on average (under, negative), as a quad's psi. */
  get meanOffset(): number {
    if (!this.kindPsi) return this.meanPsi - this.tune.stockPsi;
    const real = this.realWheels;
    const sum = (f: (i: number) => number): number => real.reduce((a, w) => a + f(w.i), 0);
    return (sum((i) => this.psi[i]) - sum((i) => this.stockOf(i))) / sum((i) => this.scale(i));
  }

  /** Suspension stiffness multiplier for a wheel: soft tyres squash and bounce more. */
  stiffness(i: number): number {
    return 1 + this.tune.psiStiffness * this.offset(i);
  }

  /** "FL 3.8  FR 4.3  RL 4.0  RR 4.1 psi" (a bike's reads "F 3.8  R 4.0 psi") */
  gauge(punctureWheel = -1, level = 0): string {
    const r = this.reading(punctureWheel, level);
    const shown: { i: number; name: string }[] = this.wheels ?? r.map((_, i) => ({ i, name: WHEEL_NAMES[i] }));
    return `${shown.map((w) => `${w.name} ${r[w.i].toFixed(1)}`).join('  ')} psi`;
  }

  /** "front Mudclaw, tread 0.82; rear Roadrunner, tread 0.30" */
  describe(): string {
    return AXLES.map((a) => `${a} ${BRAND_BY_ID[this.brand[a]].label}, tread ${this.tread[a].toFixed(2)}`).join('; ');
  }
}
