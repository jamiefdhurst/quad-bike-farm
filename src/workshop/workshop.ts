import type * as THREE from 'three';
import { jetError, leanStarve, jetTrue, jetText, adviceText } from '../engine/jetting.ts';
import type { EngineParams } from '../engine/engineParams.ts';
import type { DEFAULT_VEHICLE_PARAMS } from '../vehicle/vehicleParams.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { FIX_PARTS, PARTS, jetShelfChange, type Spares } from './spares.ts';
import { hasBattery } from '../items/battery.ts';
import type { PowerUnit } from '../items/powerHost.ts';
import { airText } from '../vehicle/bleeding.ts';
import { canStick } from '../vehicle/stickyStarter.ts';
import { seatAccess, bedAccess } from '../vehicle/bonnet.ts';
import { pressureWhyNot, type Shed } from '../farm/shed.ts';
import { TOOL_BY_ID, type ToolKit } from '../items/toolKit.ts';
import { jobSpec, yardFilter, HAND, type HandJobSpec } from './handJob.ts';
import { BenchJob, JOBS, offFirst, withEngineRunning, type BenchParams } from './benchJobs.ts';
import { type FinishedJob, type TurnClick, type TurnTravel, type Turner } from './jobShapes.ts';
import { needs } from '../core/needs.ts';
import { TUNE_WAYS, STOCK_KIND, STOCK_ORDER, OTHER_WAY, type TuneWay } from './tuneSteps.ts';
import { YARD_REPAIR_JOBS } from './engineYardSteps.ts';
import { POD_NAMES, isKitYardKind, kitWhyNot, showSilencer, type PodRackLike } from './kitYardSteps.ts';
import type { YardJob } from './yardJobs.ts';
import { againstBand, pressureSaid, settingOn, tickoverBand } from './specSheet.ts';
import type { HandJobHost, HandUnit } from './handJobHost.ts';
import type { QuadPod } from '../vehicle/quad.ts';
import {
  DEFAULT_TUNE_PARAMS,
  TUNE_PARAM_RANGES,
  tuneTarget,
  captureStock,
  stockSettings,
  nudge,
  limits,
  applyTune,
  type TuneSettings,
  type TuneStock,
} from '../vehicle/tuneUp.ts';

// A vehicle's settings as the toolbox has them, and what it came with as captureStock snapshots it (vehicle/tuneUp.ts).
export type { TuneSettings, TuneStock };

/** A vehicle's stock and settings, as the toolbox keeps them. */
export interface TuneEntry {
  stock: TuneStock;
  settings: TuneSettings;
  tyresByHand?: boolean;
}

export type TuneParams = typeof DEFAULT_TUNE_PARAMS;

/** The tyres, as the toolbox reads and pumps them (vehicle/tyres.ts). */
interface WorkshopTyres {
  psi: number[];
  meanPsi: number;
  meanOffset: number; // over its own stock on average, as a quad's psi (#2183)
  kindPsi: object | null; // its kind's own stock, or null on a quad
  realWheels: { i: number }[];
  P: { maxPsi: number, ventMinPsi: number, pumpStep: number };
  band(i: number): [number, number];
  stroke(i: number): number;
  strokePace(i: number): number;
  maxOf(i: number): number;
  ventMinOf(i: number): number;
  stockOf(i: number): number;
  stockText(): string;
  gauge(tyre: number | undefined, puncture: number): string;
  reading(tyre: number | undefined, puncture: number): number[];
  treadText(): string;
  level(psi: number): void;
  pump(i: number, by: number): void;
}

/** The faults, as the toolbox's quick jobs read and fix them (vehicle/faults.ts). */
interface WorkshopFaults {
  started: Record<string, boolean | undefined>;
  caps: Record<string, number>;
  levels: Record<string, number>;
  fix(kind: string, how: { rough: boolean }): boolean;
  canHave(kind: string): boolean;
}

/** A vehicle, as the toolbox tinkers with it and runs its jobs: a job by hand's, the power's (its battery out and in), and the rest the quick jobs read. */
export type WorkshopUnit = HandUnit & PowerUnit & {
  spec: { roughnessRange?: number[], idleRange?: readonly number[] }; // its idle range is the tickover's tolerance (specSheet.ts, #2123)
  engineOrigin?: { from: unknown } | null; // a swapped engine's own vehicle, whose tickover it keeps (vehicle/engineSwap.ts)
  leftovers?: TuneEntry | null;
  idleRpm?: number; // set by a tune (a unit has one from when it is made)
  smoke: { params: { warmDensity: number } };
  audio: { params: object }; // an engine's sound goes with it to the shelf (vehicle/engineSwap.ts)
  engine: {
    params: EngineParams;
    state: string;
    wear: number;
    silencerBlown: number;
    silencerOff: boolean;
    seized: boolean;
    scuff?: number;
    dayTemp: number;
    bore: number;
    dayDamp: number;
    batteryOut: boolean;
    battery: number;
    dieselSoak: number;
    freeSeized(): boolean;
  };
  quad: {
    params: typeof DEFAULT_VEHICLE_PARAMS;
    tyres: WorkshopTyres;
    faults: WorkshopFaults & { tyre?: number };
    fuel: { params: { noTap?: boolean, burnPerRev: number }, hasWater: boolean, diesel: number, bowlDiesel: number, drainSediment(): number };
    canAirLock?: boolean;
    sump?: { level: number, fill(): void } | null;
    filter?: { isClean: boolean, state: string, clean(): void } | null;
    tipBed?: { tip: number, p: { engineAt: number } } | null;
    physics: { applyParams(): void };
    forwardSpeed: number;
    drainFuel(): number;
  };
};

/** A girl, as the toolbox tells her what it did and she notices a de-restricted quad. */
interface WorkshopGirl {
  isSeated: boolean;
  quad: unknown;
  voice: { onTinker?: (kind: string) => unknown };
}

/** A battery, as the toolbox takes it out or fits it back (items/battery.ts). */
interface WorkshopBattery {
  where: string;
  worldPosition(): THREE.Vector3;
}

/** The game, as the toolbox reads it. */
export interface WorkshopGame {
  hud: { toast(text: string | undefined, seconds?: number): void }; // (a quick job with no words for its kind says none)
  companions: WorkshopGirl[];
  utvTainted(unit: WorkshopUnit): boolean;
  toolbox: { held: boolean };
  tools: { putToolboxDown(): void };
  toolBoard: { standingOpen?: boolean, kit: ToolKit, panelWhyNot(job: string): string | null };
  bench?: { hand: HandJobHost | null, params: BenchParams, say(key: string, kind?: string): void } | null;
  spares: Pick<Spares, 'has' | 'take' | 'give' | 'count'> & Partial<Pick<Spares, 'fit'>>; // `fit`: a part fetched into your hands (#2189)
  podRack?: (PodRackLike & { fit(kind: string, unitId: string): boolean, takeOff(unitId: string): string | null }) | null; // the kind taken off, or null
  pods: Record<string, QuadPod>;
  world: { farDetail?: { wake?(root: THREE.Object3D): void } | null, layout: { shed: { compressor: { x: number, z: number } } } };
  shed: Pick<Shed, 'has' | 'onTheWay'>;
  farm: { day: number };
  shedParams: { hoseReach: number };
  batteries: Map<string, WorkshopBattery>;
  power: {
    heldBattery?: () => { unitId: string } | null;
    batteryOf(unit: WorkshopUnit): { putDown(at: { x: number, z: number }, yaw: number): void };
    batteryIn(unit: WorkshopUnit): void;
  };
  charger: { params: { fitRange: number } };
  player: { position: THREE.Vector3, yaw: number };
  stickyStarter: { tap(unit: WorkshopUnit): boolean };
  riddenUnit: WorkshopUnit | null;
  units?: readonly WorkshopUnit[]; // to find a swapped engine's own vehicle
}

/** A row of the toolbox's settings (#1616), as its part says it. */
interface TuneRow {
  key: string;
  name: string;
  explain: string;
  /** What each way does, short, for the prompt while its job by hand waits on the part (#2211): `explain` stays the wheel's hint. */
  ways: string;
  value(s: TuneSettings, P: TuneParams, unit: WorkshopUnit): string;
  stock(st: TuneSettings, stock: TuneStock, unit?: WorkshopUnit): string;
  effect(s: TuneSettings, P: TuneParams, unit: WorkshopUnit): string;
  /** How it stands against the manual's specifications (specSheet.ts, #2123), for the engine's own model's spec: "in tolerance", or how far out. */
  againstSpec?(s: TuneSettings, spec: { idleRange?: readonly number[] }): string;
}

/** A pod being fitted or taken off the quick way. */
interface PodJob {
  action: string;
  kind: string;
  unit: WorkshopUnit;
  t: number;
}

const FAST_SAY_AFTER = 1.5; // seconds above the old top speed, with her on the back, before she notices

/** The toolbox's bodges that are the bench's job done by hand where the vehicle stands, left rough until the bench (#1466): by the fault. */
const YARD_BY_HAND: Record<string, string | undefined> = { chain: 'chain', belt: 'newBelt', cable: 'cable' };
/** The jobs by hand that are left rough when the toolbox starts them in the yard (#1459, #1460, #1466); the plug kit's is its own. */
const ROUGH_BY_HAND = ['tyre', 'carb', 'chain', 'newBelt', 'cable'];
/** The settings whose ends are only the end of the kit (no more jets or springs), no harm going on; every other screw or dial is forced. */
const SOFT_ENDS = ['jet', 'clutch'];
const REPAIR_DONE: Record<string, string | undefined> = {
  puncture: 'Put a spare inner tube in and pumped it up: it will do for now',
  plug: 'Reamed the hole, pushed a tyre plug in and pumped it up: it holds, though the bench would do it better',
  belt: 'Swapped in a spare belt: it grips a bit better',
  cable: 'Squirted some oil on the cable: it is freer, but not right',
  carb: 'Gave the carb a clean with what is in the toolbox: better, not perfect',
  mounts: 'Nipped up the engine mount bolts and packed a washer under the worst: it shakes less, but the rubber is still perished',
  chain: 'Put the chain back on the sprocket and gave it a squirt of oil: it still wants adjusting at the bench',
  terminals: 'Took the leads off, scrubbed the posts and clamps bright with the wire brush and smeared them with grease: clean',
};
const REPAIR_NOTHING: Record<string, string | undefined> = {
  puncture: 'Pumped the tyres up: they were fine',
  belt: 'Drive belt looks fine',
  cable: 'Throttle cable runs freely',
  carb: 'Carb is clean',
  mounts: 'Engine mounts look sound',
  chain: 'The chain is on the sprocket and not too slack',
  terminals: 'Scrubbed the battery posts with the wire brush: they were clean already',
};
const SILENCER_OFF = 'Took the silencer off: it will be a lot louder, and a bit stronger';
const SILENCER_ON = 'Put the silencer back on';
const POD_JOB_SECONDS = 3; // fitting or taking off an accessory pod

const rpm = (n: number): string => `${Math.round(n).toLocaleString('en-GB')} rpm`;
const pct = (f: number): string => `${f >= 0 ? '+' : '−'}${Math.round(Math.abs(f) * 100)}%`;
const clicks = (n: number, word: string): string => `${n} click${n === 1 ? '' : 's'} ${word}`;

// The settings, as each part says them (#1616, the panel's rows until then): value(settings, P, unit) is what it's set
// to, stock(stockSettings, stock) what it came with, effect(settings, P, unit) a
// short note of what that does.
export const ROWS: TuneRow[] = [
  {
    key: 'idle',
    name: 'Idle screw',
    explain:
      "Wind it in for a faster, steadier tickover that copes better from cold, or back it out for a quieter, lazier one. Too low and it'd stall when you brake hard, so it stops at the safe minimum. Wind it right up and the clutch has to be stiffened to stop it creeping.",
    ways: 'In: a faster, steadier tickover. Out: a quieter, lazier one',
    value: (s) => rpm(s.idle),
    stock: (st) => rpm(st.idle),
    effect: () => 'warm idle',
    againstSpec: (s, spec) => againstBand(s.idle, tickoverBand(spec), 'rpm'),
  },
  {
    key: 'mixture',
    name: 'Carb mixture',
    explain:
      'Leaner gives a touch more go and uses less petrol, but it runs hotter, wants more choke from cold and can stumble and miss. Richer is happier from cold, but smokier and thirstier, and right at the end it slowly fouls its plug.',
    ways: 'In: leaner, more go, but hotter. Out: richer, happier cold, smokier',
    value: (s) => (s.mixture === 0 ? 'Middle' : s.mixture < 0 ? clicks(-s.mixture, 'lean') : clicks(s.mixture, 'rich')),
    stock: () => 'middle',
    effect: (s: TuneSettings, P: TuneParams, unit: WorkshopUnit): string => {
      if (s.mixture === 0) return 'as it came';
      const lean = Math.max(0, -s.mixture);
      const rich = Math.max(0, s.mixture);
      // The pull it gains, less what lean running costs it (see the engine's leanPowerLoss).
      const e = unit.engine.params;
      const floor = unit.quad.params.drivePowerFloor;
      const leanLoss = (1 - floor) * e.leanPowerLoss * P.leanTrim * lean;
      const pull = (1 + P.leanDrive * lean - P.richDrive * rich) * (1 - leanLoss) - 1;
      return `pull ${pct(pull)}, fuel ${pct(P.richFuel * rich - P.leanFuel * lean)}`;
    },
  },
  {
    key: 'jet',
    name: 'Main jet (jet kit)',
    explain:
      "A two-stroke breathes thick cold air and thin hot, muggy air, so it wants a bigger jet on a cold day and a smaller one on a hot or damp day. Jetted right for the day it is the cleanest power it makes. Too small on a cold day and it runs hot, scuffs and seizes, the way straight petrol does. Too big and it is sluggish, smoky and fouls its plug. The jet that came with it is right at 12 °C.",
    ways: 'Bigger: for a cold day. Smaller: for a hot or damp day',
    value: (s) => jetText(s.jet),
    stock: () => 'stock jet',
    effect: (s: TuneSettings, P: TuneParams, unit: WorkshopUnit): string => {
      const e = unit.engine;
      const p = e.params;
      const day = e.dayTemp;
      const err = jetError(s.jet, day, p, e.bore, e.dayDamp);
      const word = leanStarve(err, p) > 0 ? 'too lean, it will run hot and scuff' : jetTrue(err, p) > 0.85 ? 'spot on for the day' : err < 0 ? 'a bit lean' : 'a bit rich';
      return `${adviceText(day, p, e.bore, e.dayDamp)}: ${word}`;
    },
  },
  {
    key: 'limiter',
    name: 'Throttle stop (speed limiter)',
    explain:
      'Farm quads leave the factory with a stop screw so the throttle never opens all the way. Wind it out and it goes faster and revs a bit higher, but it drinks more and everything comes at you quicker over the bumps.',
    ways: 'Out: faster, revs a bit higher, drinks more. In: slower, drinks less',
    value: (s, P) => (s.limiter === 0 ? 'Fitted' : s.limiter >= P.limiterTurns ? 'Taken off' : `Out ${s.limiter} turn${s.limiter === 1 ? '' : 's'}`),
    stock: () => 'fitted',
    effect: (s, P) => (s.limiter === 0 ? 'as it came' : `top speed ${pct(P.limiterSpeed * s.limiter)}, fuel ${pct(P.limiterFuel * s.limiter)}`),
  },
  {
    key: 'revs',
    name: 'Rev limiter',
    explain:
      'The ignition cuts out at a set number of revs. Raise it and the engine revs harder (and louder) flat out, but anything over the revs it was built for wears it out faster. Lower it and it is calmer and kinder to itself. The redline on the dash moves with it. It leaves the top speed alone: that is the throttle stop.',
    ways: 'Up: revs harder and louder, wears faster. Down: calmer, kinder to itself',
    value: (s, P, unit) => rpm(unit.engine.params.maxRpm),
    stock: (st, stock) => rpm(Number(stock.engine.maxRpm)),
    effect: (s, P) => (s.revs === 0 ? 'as it came' : `${pct(s.revs * P.revStep)} revs flat out${s.revs > 0 ? ', wears faster' : ''}`),
  },
  {
    key: 'clutch',
    name: 'Clutch springs',
    explain:
      "Softer springs let the clutch bite sooner, for gentle pull-aways at low revs. Stiffer ones let it rev up before it goes, so it leaps off the line, but the take-up is snatchier. It always bites well above the idle, so it won't creep.",
    ways: 'Stiffer: leaps off the line, snatchier. Softer: bites sooner, gentler',
    value: (s, P, unit) => `Bites at ${rpm(unit.quad.params.clutchEngageRpm)}`,
    stock: (st, stock) => rpm(Number(stock.vehicle.clutchEngageRpm)),
    effect: (s) => (s.clutch === 0 ? 'as it came' : s.clutch < 0 ? clicks(-s.clutch, 'softer') : clicks(s.clutch, 'stiffer')),
  },
  {
    key: 'tyres',
    name: 'Tyre pressures',
    explain:
      'Softer tyres grip better in mud and on slopes but squash and bounce about. Harder ones roll easier and feel sharper on the track, but slide about in the wet.',
    // The gauge reads each wheel. The setting levels all four to one pressure, so the readings change as you adjust.
    ways: 'Harder: rolls easier, slides in the wet. Softer: grips in mud, bouncier',
    value: (s, P, unit) => unit.quad.tyres.gauge(unit.quad.faults.tyre, unit.quad.faults.started.puncture ? unit.quad.faults.levels.puncture : 0),
    stock: (st, stock, unit) => (unit?.quad.tyres.kindPsi ? unit.quad.tyres.stockText() : `all ${st.tyres.toFixed(1)} psi`), // a car's front and rear (#2183)
    effect: (s: TuneSettings, P: TuneParams, unit: WorkshopUnit): string => {
      const grip = -P.psiGrip * unit.quad.tyres.meanOffset;
      return Math.abs(grip) < 0.005 ? 'about as it should be' : `average grip ${pct(grip)}, ${grip > 0 ? 'bouncier' : 'firmer'}`;
    },
  },
];

/**
 * The toolbox: tinkering with a vehicle, switched off for any job but the idle, the mixture, the throttle stop and the tyres, which are set
 * with it running (#2122, `runningWhyNot`). Since #1616 there is no panel: the box goes down open by the vehicle, and each
 * job it has is started on the vehicle's own part (yardPick.js), done by hand where the vehicle has a job by hand for it and the old quick
 * way where it has none. This keeps each vehicle's settings and stock (the adjustments) and runs the jobs. Every change goes straight into
 * that vehicle's params, so you can hear and feel it, and stays.
 */
export class Workshop {
  declare game: WorkshopGame;
  declare params: TuneParams;
  declare quads: Map<WorkshopUnit, TuneEntry>;
  declare unit: WorkshopUnit | null;
  declare fastTime: number;
  declare fastSaid: boolean;
  declare putBy: WorkshopUnit | undefined;
  declare tookTool: boolean | undefined;
  declare podJob: PodJob | null | undefined;

  constructor(game: WorkshopGame) {
    this.game = game;
    this.params = { ...DEFAULT_TUNE_PARAMS };
    this.quads = new Map(); // unit -> { stock, settings }
    this.unit = null; // the vehicle a job from its parts is being started on (yardRun), only while it starts
    this.fastTime = 0;
    this.fastSaid = false;
    registerTuning(TUNE.items, 'Toolbox', this.params, TUNE_PARAM_RANGES);
  }

  /** The vehicle a job is being started on, where the code here takes one as there (a job's run is only ever called by yardRun). */
  get unitNow(): WorkshopUnit {
    return needs(this.unit, 'the vehicle the toolbox is open by');
  }

  /** The prompt when you look at a vehicle with the toolbox in your hands: it goes down open by it, and the jobs are on its parts (#1616). */
  prompt(unit: WorkshopUnit): { text: string } | { action: string, keys: [string, string][] } {
    // Running is no bar (#2122): the jobs with the mark are offered on its parts, the rest say to switch it off first. Running with
    // someone on it, as before: its parts offer nothing with anyone on it (yardPick.ts vehicleByBox).
    if (this.ridden(unit)) return { text: `Switch the ${unit.label} off first   ·   [K] ignition   ·   [G] put the toolbox down` };
    if (unit.quad.speed > 0.5) return { text: `Wait for the ${unit.label} to stop` };
    const petrol = unit.engine.params.runsOnDiesel && this.game.utvTainted(unit) ? ": there's petrol in it" : '';
    return { action: `Open the toolbox by the ${unit.label}${petrol}`, keys: [['G', 'Put it down shut']] };
  }

  /**
   * E on a vehicle with the toolbox in your hands (#1616): it goes down at your feet and opens on its trays, and every job it has is on the
   * vehicle's parts (yardPick.js). There is no panel: the box is picked up again with E, as anywhere.
   */
  putDownBy(unit: WorkshopUnit): void {
    if (this.ridden(unit)) return void this.game.hud.toast('Switch it off first');
    if (unit.quad.speed > 0.5) return;
    this.entryFor(unit);
    this.putBy = unit; // its parts offer the jobs while the box stands open by it (yardPick.js)
    if (this.game.toolbox.held) this.game.tools.putToolboxDown();
    this.game.toolBoard.standingOpen = true;
    for (const c of this.game.companions) c.voice.onTinker?.('open');
  }

  /** Whether `unit` is running with someone on it (a girl at the bars, or on the back): the box isn't put down by it (#2122). */
  ridden(unit: WorkshopUnit): boolean {
    const e = unit.engine;
    return (e.isRunning || e.state === 'cranking') && !!(unit.quad.driver || unit.quad.rider);
  }

  /** This vehicle's stock and settings, snapshotted the first time anything is tuned on it (a job on its part, #1470, #1616). */
  entryFor(unit: WorkshopUnit): TuneEntry {
    let entry = this.quads.get(unit);
    if (!entry) {
      // A quad that came with someone's tinkering left in (history.js) opens as it is, with stock the factory settings.
      entry = unit.leftovers ?? (() => {
        const stock = captureStock(tuneTarget(unit));
        return { stock, settings: stockSettings(stock, this.params) };
      })();
      this.quads.set(unit, entry);
    }
    return entry;
  }

  /**
   * A job has been started from a part (#1616), or was dealt with: the toolbox's work on the vehicle is over. A job by hand leaves the box
   * standing open where it is, for its tools.
   */
  close(): void {
    if (!this.unit) return;
    this.unit = null;
    if (this.tookTool) this.game.toolBoard.standingOpen = true;
  }

  /** This quad's settings so far (stock if you've not touched it). */
  settingsFor(unit: WorkshopUnit): TuneSettings | null {
    return this.quads.get(unit)?.settings ?? null;
  }

  /** Changes one setting by a click; returns whether anything changed. */
  adjust(key: string, direction: number | undefined): boolean {
    // Done by hand on its part where the vehicle has a job for it (#1470): the job starts.
    const byHand = Object.keys(TUNE_WAYS).find((k) => TUNE_WAYS[k]?.key === key && TUNE_WAYS[k]?.dir === direction && this.game.bench?.hand?.tuneSpec(this.unit, k));
    // The tyres with no foot pump to hand start by thumb, the same one job the other way in (#2186): Shift with E says it wants the pump.
    const other = byHand && key === 'tyres' && this.unit && this.tuneWhyNot(this.unit, byHand) ? OTHER_WAY[byHand] : undefined;
    if (other && this.unit && !this.tuneWhyNot(this.unit, other)) return this.startTune(other);
    if (byHand) return this.startTune(byHand);
    if (this.lacks(`row:${key}`)) return false;
    const unit = this.unitNow;
    const noAir = key === 'tyres' ? this.pressureWhyNot(unit) : null;
    if (noAir) {
      this.game.hud.toast(noAir);
      return false;
    }
    const q = needs(this.quads.get(unit), 'its settings');
    const next = nudge(q.settings, key, direction, q.stock, this.params);
    if (Object.keys(next).every((k) => next[k] === q.settings[k])) return false;
    const shelf = key === 'jet' ? jetShelfChange(q.settings.jet, next.jet) : null;
    if (shelf === 'take' && !this.game.spares.has('jet')) {
      this.game.hud.toast('There is no spare main jet on the shelf: order one from the parts rack in the barn');
      return false;
    }
    if (shelf === 'take') this.game.spares.take('jet');
    else if (shelf === 'give') this.game.spares.give('jet');
    const raisedLimiter = key === 'limiter' && next.limiter > q.settings.limiter;
    this.apply(next);
    let kind = raisedLimiter ? 'limiter' : 'adjust';
    if (key === 'jet') {
      const p = unit.engine.params;
      const err = jetError(p.jet, unit.engine.dayTemp, p, unit.engine.bore, unit.engine.dayDamp);
      if (leanStarve(err, p) > 0) kind = 'jetLean';
      else if (jetTrue(err, p) > 0.85) kind = 'jetRight';
    }
    for (const c of this.game.companions) c.voice.onTinker?.(kind);
    return true;
  }

  /** A service: new plug, clean filter, carb tickled over. Clears the wear and leaves it running as sweetly as this quad can. */
  service(): void {
    const unit = this.unit;
    if (unit && this.byHand('yardService')) return; // the plug, the oil and the checks by hand on the vehicle (#1614)
    if (!unit || this.isServiced(unit) || this.lacks('act:service')) return;
    if (!this.game.spares.take('plug')) {
      this.game.hud.toast('A service wants a new spark plug and there is none on the shelf: order one from the parts rack in the barn');
      return;
    }
    unit.engine.wear = 0;
    unit.engine.silencerBlown = 0;
    const best = unit.spec.roughnessRange?.[0];
    if (best !== undefined) unit.engine.params.baseRoughness = Math.min(unit.engine.params.baseRoughness, best);
    // A diesel can't go on the bench, so its service is the oil change too (a quad's oil is topped up at the dipstick or done at the bench).
    if (unit.engine.params.runsOnDiesel) unit.quad.sump?.fill();
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** The job spec for changing this vehicle's plug by hand, or null when it has none (a diesel). */
  plugSpec(unit: WorkshopUnit | null): HandJobSpec | null {
    return jobSpec(unit?.model, 'plug');
  }

  /**
   * The plug changed by hand out here in the yard (#1458): the toolbox stays open at your feet, and the job is done on the
   * vehicle itself with the box's tools, as it is at the bench (handJobHost.js), the old plug going in your pocket. A new plug off the
   * shelf is as good fitted here as at the bench, so it isn't left rough.
   */
  changePlug(): void {
    const unit = this.unit;
    const spec = this.plugSpec(unit);
    const bench = this.game.bench;
    const hand = bench?.hand;
    if (!unit || !spec || !bench || !hand || this.lacks('act:plugChange')) return;
    const need = spec.rounds?.length ?? 1; // a car's four plugs, one for each
    if (this.game.spares.count('plug') < need) {
      this.game.hud.toast(need > 1 ? `It wants ${need} new spark plugs and the shelf hasn't got them: order some from the parts rack in the barn` : 'There is no new spark plug on the shelf: order one from the parts rack in the barn');
      return;
    }
    this.tookTool = true; // the box stays open on the ground for its plug spanner
    this.close();
    hand.start(unit, new BenchJob('plug', bench.params, this.game.spares), spec, { yard: true });
    bench.say('jobStart', 'plug');
  }

  /** Empties the tank and carb, for fuel that's gone wrong (red diesel). The fuel is lost; the engine's soak goes with it. */
  drainFuel(): void {
    const unit = this.unit;
    if (unit && this.byHand('pumpOut')) return; // pumped out by hand at the tank cap, the bowl drained (#1613)
    if (!unit || !this.canDrain(unit) || this.lacks('act:drain')) return;
    const lost = unit.quad.drainFuel();
    if (this.isDiesel) {
      this.game.hud.toast(`Tank drained: ${lost.toFixed(1)} L gone. It needs red diesel`);
    } else this.game.hud.toast(`Tank and carb drained: ${lost.toFixed(1)} L gone`);
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** Opens the drain on the sediment bowl under the fuel tap: the water runs out of the bowl, the tank's bottom and the carb. */
  drainWater(): void {
    const unit = this.unit;
    if (unit && this.byHand('water')) return; // drained by hand at the sediment bowl (#1613)
    if (!unit || !this.canDrainWater(unit)) return;
    const lost = unit.quad.fuel.drainSediment();
    this.game.hud.toast(`Drained at the tap: the water has run out with ${lost.toFixed(1)} L of fuel`);
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  // The fuel and air by hand (#1613) ------------------------------------------------------------------------------------

  /** Why fuel or air job `kind` has nothing to do on `unit`, or null: the buttons' own tests, which the bench's menu keeps to as well. */
  fuelWhyNot(unit: WorkshopUnit, kind: string): string | null {
    const q = unit.quad;
    if (kind === 'bleed') return !q.canAirLock ? 'It has no lift pump to bleed' : q.fuel.airLock <= 0 ? 'There is no air in the line to bleed' : null;
    if (kind === 'pumpOut') return this.canDrain(unit) ? null : 'There is nothing wrong in the tank to pump out';
    if (kind === 'water') return q.fuel.params.noTap || unit.engine.params.runsOnDiesel ? 'It has no sediment bowl' : q.fuel.hasWater ? null : 'There is no water in the sediment bowl';
    if (kind === 'filter') return q.filter?.isClean ? 'The air filter is clean' : (seatAccess(q.liftSeat, 'filter') ?? bedAccess(q.tipBed, 'filter') ?? null);
    return null;
  }

  /**
   * Why engine job `kind` (#1614) can't start on `unit`, or null: a service it doesn't need or a plug the shelf hasn't got, an engine seized
   * solid (the bench's job) or with nothing nipped up. The mounts, the terminals and the starter always go, as the buttons always did, so
   * they don't give a fault away.
   */
  engineWhyNot(unit: WorkshopUnit, kind: string): string | null {
    const e = unit.engine;
    if (kind === 'yardService') {
      if (this.isServiced(unit)) return 'It has had its service: it is running as sweet as it will';
      const need = e.params.runsOnDiesel ? 0 : (this.plugSpec(unit)?.rounds?.length ?? 1);
      if (this.game.spares.count('plug') < need) return need > 1 ? `It wants ${need} new spark plugs and the shelf hasn't got them: order some from the parts rack in the barn` : 'A service wants a new spark plug and there is none on the shelf: order one from the parts rack in the barn';
    }
    if (kind === 'stripDown') {
      if (e.seized) return 'It is seized solid: the barrel has to come off at the bench, and it wants a new piston and rings';
      if ((e.scuff ?? 0) < 0.05) return 'It turns over freely: there is nothing nipped up to strip down';
    }
    return null;
  }

  /**
   * Starts fuel, air or engine job `kind` by hand where the vehicle stands (#1613, #1614), as the plug change does: the
   * box stays open at your feet. The air filter is the bench's job with no parts washer or filter oil, so it is knocked out and left rough
   * until the bench. Its tools have to be in the box. False when the vehicle has no spec for it, so the old quick way does it; true when
   * it is dealt with.
   */
  byHand(kind: string): boolean {
    const unit = this.unit;
    const bench = this.game.bench;
    const hand = bench?.hand;
    if (!unit || !bench || !hand) return false;
    const base = kind === 'filter' ? jobSpec(unit.model, 'filter') : hand.specFor(unit, kind);
    if (!base) return false;
    const spec = kind === 'filter' ? yardFilter(base) : base;
    const kit = isKitYardKind(kind) ? kitWhyNot(kind, unit, this.game.podRack) : null; // the silencer and the pods (#1615)
    const why = this.fuelWhyNot(unit, kind) ?? this.engineWhyNot(unit, kind) ?? kit ?? this.boxWhyNot(spec);
    if (why) {
      this.game.hud.toast(why, 3);
      return true;
    }
    const job = new BenchJob(kind, bench.params, this.game.spares);
    if (kind === 'filter') job.rough = true;
    this.tookTool = true; // the box stays open on the ground for its tools
    this.close();
    hand.start(unit, job, spec, { yard: true });
    bench.say('jobStart', kind);
    return true;
  }

  /** Worth opening the tap's drain: there's water in the sediment bowl, the tank or the carb. The diesels have no tap or bowl. */
  canDrainWater(unit: WorkshopUnit): boolean {
    return !unit.quad.fuel.params.noTap && !unit.engine.params.runsOnDiesel && unit.quad.fuel.hasWater;
  }

  /** Worth draining: there's diesel in a petrol quad's fuel or its engine is soaked with it, or petrol in a diesel's. */
  canDrain(unit: WorkshopUnit): boolean {
    if (unit.engine.params.runsOnDiesel) return this.game.utvTainted(unit); // red diesel is its fuel: it's petrol in the tank that's wrong
    return unit.quad.fuel.diesel > 0.005 || unit.quad.fuel.bowlDiesel > 0.005 || unit.engine.dieselSoak > 0.005;
  }

  /** Strip a nipped-up engine down and free it (top the oil up first, or it goes again). A seized one is a job for the bench (`topEnd`). */
  stripDown(): void {
    const unit = this.unit;
    if (unit && this.byHand('stripDown')) return; // the head and barrel off by hand on a two-stroke (#1614)
    if (!unit || this.lacks('act:strip')) return;
    if (unit.engine.seized) {
      this.game.hud.toast('It is seized solid: the barrel has to come off at the bench, and it wants a new piston and rings');
      return;
    }
    if (!unit.engine.freeSeized()) return;
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /**
   * The quick jobs for faults that develop. Each does its job if there is one, and says so either way, so it doesn't give a fault away.
   * In the yard it's only a rough fix (the fault stays, mildly); the barn bench does it properly.
   */
  repair(kind: string): void {
    const unit = this.unit;
    if (!unit || !this.repairShown(kind)) return;
    if (kind === 'battery' && !this.lacks('act:battery') && this.batteryByHand(unit)) return; // the seat off is its first step (#1468)
    const yardJob = YARD_REPAIR_JOBS[kind];
    if (yardJob && this.byHand(yardJob)) return; // the mounts, the terminals and the starter by hand on their parts (#1614)
    const seat = seatAccess(unit.quad.liftSeat, kind); // the battery and its terminals are under a quad's seat (#922)
    if (seat) return void this.game.hud.toast(seat);
    const f = unit.quad.faults;
    const plug = kind === 'puncture' && f.started.puncture && f.caps.puncture >= 1 && this.game.spares.has('strip'); // a plug wants only the pump
    if (this.lacks(plug ? 'act:plug' : `act:${kind}`)) return;
    if (kind === 'battery') return this.battery(unit);
    if (kind === 'tap') return this.tapStarter(unit);
    if (plug) return void this.patchByHand(unit, 'plugTyre');
    const part = FIX_PARTS[kind];
    if (part && f.started[kind] && f.caps[kind] >= 1 && !this.game.spares.has(part)) {
      // Something to fix and nothing on the shelf to fix it with.
      this.game.hud.toast(`There is no spare ${PARTS[part].one} on the shelf: order one from the parts rack in the barn`);
      return;
    }
    if (kind === 'puncture' && f.started.puncture && this.patchByHand(unit, 'tyre')) return; // a spare tube, put in by hand (#1459)
    if (kind === 'carb' && f.started.carb && this.carbByHand(unit)) return; // the carb cleaned by hand, left rough until the bench (#1460)
    const bodge = YARD_BY_HAND[kind];
    if (bodge && f.started[kind] && this.patchByHand(unit, bodge)) return; // the drive's bodges by hand, left rough (#1466)
    const noAir = kind === 'puncture' && this.pressureWhyNot(unit);
    if (kind === 'puncture' && !noAir) this.levelTyres(unit); // pumping up is pumping up, whether or not there was a puncture
    const done = unit.quad.faults.fix(kind, { rough: true });
    if (done && part) this.game.spares.take(part);
    this.game.hud.toast(done ? (noAir ? `${REPAIR_DONE[kind]}. It needs pumping up, though: the foot pump is on the tool board` : REPAIR_DONE[kind]) : REPAIR_NOTHING[kind]);
    if (done) for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** A rap on the starter motor with the spanner: frees worn brushes if they are stuck, and says so either way (it doesn't give the fault away). */
  tapStarter(unit: WorkshopUnit): void {
    const was = this.game.stickyStarter.tap(unit);
    this.game.hud.toast(was ? 'Gave the starter a tap with the spanner: it turns over now' : 'Tapped the starter with the spanner: nothing was stuck');
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /**
   * A punctured tyre seen to by hand where it stands (#1459), as the plug change is (changePlug): `plugTyre`, a tyre plug from the kit in
   * the toolbox pushed into the hole with no wheel off, which leaves the puncture milder than a spare tube and its pump brings just that
   * tyre up (finishJob); or `tyre`, the wheel off and a spare tube in, left rough until the bench. False when the job can't be done by hand here.
   */
  patchByHand(unit: WorkshopUnit, kind: string): boolean {
    const bench = this.game.bench;
    const hand = bench?.hand;
    const spec = hand?.specFor(unit, kind);
    if (!bench || !hand || !spec) return false;
    const job = new BenchJob(kind, bench.params, this.game.spares);
    if (ROUGH_BY_HAND.includes(kind)) job.rough = true;
    this.tookTool = true; // the box stays open on the ground for its tools
    this.close();
    hand.start(unit, job, spec, { yard: true });
    bench.say('jobStart', kind);
    return true;
  }

  /**
   * The carb cleaned by hand where it stands (#1460): the same steps as at the bench, left rough until the bench, as the toolbox's clean
   * always was. Its float bowl's screws want the cross-head screwdriver, which lives on the tool board: without it in the box, it says so.
   * False when the vehicle has no carb job by hand.
   */
  carbByHand(unit: WorkshopUnit): boolean {
    if (!this.game.bench?.hand?.specFor(unit, 'carb')) return false;
    const kit = this.game.toolBoard?.kit;
    if (kit && !kit.toHand(false).has('crossScrewdriver')) {
      this.game.hud.toast("The float bowl's screws want the cross-head screwdriver: fetch it from the tool board and put it in the box", 3);
      return true;
    }
    return this.patchByHand(unit, 'carb');
  }

  /**
   * The battery out or in by hand where the vehicle stands (#1468), the same steps as the bench's: the seat off or the bonnet up, the
   * terminals and the hold-down with the 10 mm spanner, and out it comes into your hands; or the one you have brought over, lying by it or
   * in your hands, lowered in and done up. False when the vehicle has no job by hand for it, and the old quick job does it.
   */
  batteryByHand(unit: WorkshopUnit): boolean {
    const g = this.game;
    const kind = unit.engine.batteryOut ? 'chargeOff' : 'chargeOn';
    if (!g.bench?.hand?.specFor(unit, kind)) return false;
    if (kind === 'chargeOff') {
      const b = g.batteries.get(unit.id);
      const held = g.power.heldBattery?.()?.unitId === unit.id;
      if (!held && (!b || b.where !== 'loose' || b.worldPosition().distanceTo(unit.quad.position) > g.charger.params.fitRange)) {
        g.hud.toast(b?.where === 'charger' ? 'Its battery is on the charger in the barn' : `Bring the ${unit.label} battery over to fit it`);
        return true;
      }
    }
    return this.patchByHand(unit, kind);
  }

  /**
   * The battery: out, it stands on the ground at your feet (your hands have the toolbox) for you to pick up and carry; with it
   * lying within `fitRange` of the vehicle, the same key fits it back. The bench job does the same with the spanners.
   */
  battery(unit: WorkshopUnit): void {
    const g = this.game;
    const e = unit.engine;
    if (!e.batteryOut) {
      const b = g.power.batteryOf(unit);
      const p = g.player.position;
      const yaw = g.player.yaw;
      b.putDown({ x: p.x - Math.sin(yaw) * 0.7, z: p.z - Math.cos(yaw) * 0.7 }, yaw);
      g.hud.toast(`The ${unit.label} battery is out and standing by your feet: it is dead until it goes back`);
    } else {
      const b = g.batteries.get(unit.id);
      if (!b || b.where !== 'loose' || b.worldPosition().distanceTo(unit.quad.position) > g.charger.params.fitRange) {
        g.hud.toast(b?.where === 'charger' ? 'Its battery is on the charger in the barn' : `Bring the ${unit.label} battery over to fit it`);
        return;
      }
      g.power.batteryIn(unit);
      g.hud.toast(e.battery >= 0.9 ? `The ${unit.label} battery is back in, fully charged` : `The ${unit.label} battery is back in, though it is not fully charged`);
    }
    for (const c of g.companions) c.voice.onTinker?.('service');
  }

  /** Whether a quick job is offered (#1616): only for a part the vehicle has (faultKindsFor: no carb on a diesel or an injected engine, no belt behind a gearbox). */
  repairShown(kind: string): boolean {
    if (kind === 'battery' || kind === 'terminals') return hasBattery(needs(this.unit, 'the vehicle at the toolbox')); // read off `unit`, as a stand-in's is (tests/faultKinds.test.js)
    if (kind === 'tap') return canStick(this.unit?.engine.params ?? {});
    if (kind === 'carb' || kind === 'chain' || kind === 'belt') return !!this.unit?.quad.faults.canHave(kind);
    return true;
  }

  /** Why the pressures can't be changed from the toolbox, or null if they can (farm/shed.ts): they are set at the barn's compressor. */
  pressureWhyNot(unit: WorkshopUnit): string | null {
    const g = this.game;
    return pressureWhyNot(g.shed, g.farm.day, g.world.layout.shed.compressor, unit.quad.position.x, unit.quad.position.z, g.shedParams.hoseReach);
  }

  /** Pumps (or lets down) all four tyres to the pressure the toolbox is set to. */
  levelTyres(unit: WorkshopUnit): void {
    const q = this.quads.get(unit);
    unit.quad.tyres.level(q?.settings.tyres ?? this.params.stockPsi);
    unit.quad.physics.applyParams();
  }

  /** Takes the silencer off, or puts it back. */
  toggleSilencer(): void {
    const unit = this.unit;
    if (unit && this.byHand(unit.engine.silencerOff ? 'silencerOn' : 'silencerOff')) return; // its bolts on the 10 mm spanner, by hand (#1615)
    if (!unit || this.isDiesel || this.lacks('act:silencer')) return;
    unit.engine.silencerOff = !unit.engine.silencerOff;
    showSilencer(unit.quad.model, !unit.engine.silencerOff, this.game.world?.farDetail);
    this.game.hud.toast(unit.engine.silencerOff ? SILENCER_OFF : SILENCER_ON);
    for (const c of this.game.companions) c.voice.onTinker?.(unit.engine.silencerOff ? 'silencerOff' : 'silencerOn');
  }

  /** Starts fitting a pod from the toolbox to this quad, or taking its pod off. Each takes a few seconds. */
  startPod(action: string, kindAsked?: string): void {
    const unit = this.unit;
    const rack = this.game.podRack;
    if (unit && this.byHand(action === 'fit' ? (kindAsked === 'digital' ? 'podDigital' : 'podAnalogue') : 'podOff')) return; // its clamp on the bars, by hand (#1615)
    if (!unit || !rack || this.podJob || !this.canPod || this.lacks('act:pod')) return; // the pods fit the quads and the tractor
    let kind = String(kindAsked);
    if (action === 'fit') {
      const on = rack.podOn(unit.id);
      if (on) return this.game.hud.toast(`There's already a ${POD_NAMES[on]} on it`);
      if (!rack.inToolbox(kind)) return this.game.hud.toast(`The ${POD_NAMES[kind]} is on another quad`);
      if (!unit.quad.model.userData.podMount) return this.game.hud.toast("Nowhere to mount it on this one");
    } else {
      const on = rack.podOn(unit.id);
      if (!on) return this.game.hud.toast('There is no pod on it');
      kind = on;
    }
    this.podJob = { action, kind, unit, t: 0 };
  }

  finishPod(): void {
    const { action, kind, unit } = needs(this.podJob, 'the pod job');
    const rack = needs(this.game.podRack, 'the pod rack');
    this.podJob = null;
    if (action === 'fit' && rack.fit(kind, unit.id)) {
      unit.quad.fitPod(this.game.pods[kind]);
      this.game.hud.toast(`The ${POD_NAMES[kind]} is fitted`);
    } else if (action === 'off' && rack.takeOff(unit.id)) {
      unit.quad.removePod();
      this.game.hud.toast(`The ${POD_NAMES[kind]} is off and back in the toolbox`);
    }
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** The air filter by hand where the vehicle has a job for it (#1613); with none (the rusty quad's), knocked out at once, as the panel's hold did. */
  quickFilter(): void {
    const unit = this.unit;
    if (!unit || this.byHand('filter') || this.lacks('act:filter')) return;
    const filter = unit.quad.filter;
    const why = seatAccess(unit.quad.liftSeat, 'filter') ?? bedAccess(unit.quad.tipBed, 'filter'); // the air box under a quad's seat (#922), the Yak's bed (#924)
    if (why || !filter || filter.isClean) return void this.game.hud.toast(why ?? 'The air filter is clean');
    filter.clean();
    this.game.hud.toast('Air filter cleaned out');
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  /** The lift pump by hand (#1613); a diesel with no job by hand for it is bled right through at once, as holding the panel's button did. */
  quickBleed(): void {
    const unit = this.unit;
    const q = unit?.quad;
    if (!q || this.byHand('bleed') || this.lacks('act:bleed')) return;
    if (!q.canAirLock || q.fuel.airLock <= 0) return void this.game.hud.toast('There is no air in the line to bleed');
    for (let i = 0; i < 600 && q.fuel.airLock > 0; i++) {
      if (!q.bleed(0.1)) return void this.game.hud.toast('Nothing in the tank to push through: put some red diesel in first');
    }
    this.game.hud.toast('Bled: fuel right through to the injectors');
    for (const c of this.game.companions) c.voice.onTinker?.('service');
  }

  // The jobs on the parts (#1616) ---------------------------------------------------------------------------------------

  /** Whether yard job `job` (yardJobs.js) is one this vehicle has, as the panel showed or hid its row or button. */
  yardShown(unit: WorkshopUnit, job: YardJob): boolean {
    const was = this.unit;
    this.unit = unit;
    try {
      const e = unit.engine;
      if (job.row) return settingOn(job.row, e.params); // what the manual's specifications list for it (#2123)
      if (job.run === 'repair') return this.repairShown(String(job.kind));
      if (job.id === 'plugChange') return !!this.plugSpec(unit);
      if (job.id === 'bleed') return !!unit.quad.canAirLock;
      if (job.id === 'water' || job.id === 'silencer') return !this.isDiesel;
      if (job.id === 'strip') return !!(e.seized || (e.scuff ?? NaN) >= 0.05); // only an engine that's scuffed or seized has anything to strip
      if (job.args) return this.canPod;
      if (job.id === 'reset') return this.offStock(unit).length > 0 || !!e.silencerOff; // the panel greyed it out: nothing to put back
      return true;
    } finally {
      this.unit = was;
    }
  }

  /**
   * Starts yard job `job` on `unit` from its part (#1616), as the panel's button or arrow did: by hand on the part where the vehicle has a
   * job for it, the panel's quick way where it has none. A quick turn of a row says where the setting is now, as the row showed it.
   */
  yardRun(unit: WorkshopUnit, job: YardJob): void {
    const off = this.runningWhyNot(unit, job);
    if (off) return void this.game.hud.toast(off);
    if (job.row || job.id === 'reset') this.entryFor(unit); // its settings as found, snapshotted before anything moves
    this.unit = unit;
    this.tookTool = false;
    try {
      if (job.row) {
        const moved = this.adjust(job.row, job.dir);
        if (moved && this.unit) this.game.hud.toast(this.tuneReading(unit, job.row));
      } else if (job.run === 'repair') this.repair(String(job.kind));
      else this.run(String(job.run), job.args ?? []);
    } finally {
      this.unit = null;
    }
  }

  /** Runs the yard job's own method `name` (yardJobs.ts `run`) with its `args`, as the panel's buttons called them. */
  run(name: string, args: string[]): void {
    const RUNS: Record<string, (() => unknown) | undefined> = {
      backToStock: () => this.backToStock(),
      changePlug: () => this.changePlug(),
      drainFuel: () => this.drainFuel(),
      drainWater: () => this.drainWater(),
      quickBleed: () => this.quickBleed(),
      quickFilter: () => this.quickFilter(),
      service: () => this.service(),
      startPod: () => this.startPod(String(args[0]), args[1]),
      stripDown: () => this.stripDown(),
      toggleSilencer: () => this.toggleSilencer(),
    };
    const go = RUNS[name];
    if (!go) throw new TypeError(`this.${name} is not a function`);
    go();
  }

  /**
   * What yard job `job`'s part shows of the vehicle as it is (the panel's row's value and what it does, a tyre's gauge at its valve, the
   * filter's state, the air in the line, how it runs, the pods), or ''. `wheel` is the valve's wheel for the tyres ('fl').
   */
  yardReading(unit: WorkshopUnit, job: YardJob, wheel: string | null = null): string {
    const e = unit.engine;
    const q = unit.quad;
    if (job.row === 'tyres') {
      const t = q.tyres;
      const i = this.wheelIndex(unit, wheel ?? 'fl');
      if (i < 0) return '';
      return `${pressureSaid(this.psiSaid(unit)[i], t.band(i))}; tread ${t.treadText()}`;
    }
    if (job.row) {
      const row = needs(ROWS.find((r) => r.key === job.row), `the ${job.row} row`);
      const { settings, stock } = this.entryFor(unit);
      const st = stockSettings(stock, this.params);
      return `${row.value(settings, this.params, unit)}, stock ${row.stock(st, stock, unit)}: ${row.effect(settings, this.params, unit)}${this.specSaid(row, settings, unit)}`;
    }
    if (job.id === 'service' || job.id === 'plugChange' || job.id === 'strip') {
      if (e.seized) return 'seized solid: it needs its top end rebuilt at the bench';
      const rough = Math.min(1, e.params.baseRoughness + e.wear);
      const word = rough < 0.15 ? 'sweet' : rough < 0.35 ? 'a bit lumpy' : rough < 0.6 ? 'rough' : 'very rough';
      return `running ${word}, roughness ${rough.toFixed(2)}${e.wear >= 0.005 ? ` (${e.wear.toFixed(2)} of it wear, which a service clears)` : ''}`;
    }
    if (job.id === 'filter') return q.filter ? `the filter is ${q.filter.state}` : '';
    if (job.id === 'bleed') return `air in the line: ${airText(q.fuel.airLock)}`;
    if (job.args && this.game.podRack) {
      const rack = this.game.podRack;
      const fitted = rack.podOn(unit.id);
      const loose = ['analogue', 'digital'].filter((k) => rack.inToolbox(k)).map((k) => POD_NAMES[k]);
      return `on it: ${fitted ? `the ${POD_NAMES[fitted]}` : 'no pod'}; in the toolbox: ${loose.length ? loose.join(' and ') : 'nothing'}`;
    }
    return '';
  }

  /** What yard job `job` is called on `unit` as it stands: the silencer off or on, the battery out or in, a diesel's petrol pumped out. */
  yardLabel(unit: WorkshopUnit, job: YardJob): string {
    if (job.id === 'silencer') return unit.engine.silencerOff ? 'Put the silencer back on' : 'Take the silencer off';
    if (job.id === 'battery') return unit.engine.batteryOut ? 'Put the battery back in' : 'Take the battery out';
    if (job.id === 'drain' && unit.engine.params.runsOnDiesel) return 'Pump the petrol out of the tank';
    if (job.id === 'drain' && unit.engine.params.injected) return 'Pump out the tank';
    const byHand = job.row ? job.kinds.find((k) => this.game.bench?.hand?.tuneSpec(unit, k)) : undefined;
    if (byHand) return JOBS[byHand]?.name ?? job.label; // one job for each setting by hand, either way (#2186): "Set the idle"
    return job.label;
  }

  /** What each way of the setting job `kind` turns does, short, for the prompt while it waits (#2211), or null for a job with no row. */
  turnWays(kind: string): string | null {
    const key = TUNE_WAYS[kind]?.key;
    return ROWS.find((r) => r.key === key)?.ways ?? null;
  }

  /** What yard job `job` is for, said on its slice of a part's wheel: the panel's row's trade-off. */
  yardHint(job: YardJob): string {
    return job.row ? (ROWS.find((r) => r.key === job.row)?.explain ?? '') : '';
  }

  isServiced(unit: WorkshopUnit): boolean {
    const best = unit.spec.roughnessRange?.[0] ?? unit.engine.params.baseRoughness;
    if (unit.engine.params.runsOnDiesel && unit.quad.sump && unit.quad.sump.level < 0.995) return false;
    return unit.engine.wear < 0.005 && unit.engine.silencerBlown < 0.005 && unit.engine.params.baseRoughness <= best + 0.001;
  }

  backToStock(): void {
    const unit = this.unitNow;
    const q = this.quads.get(unit);
    const e = unit.engine;
    if ((!this.offStock(unit).length && !e.silencerOff) || this.lacks('act:reset')) return;
    // By hand, a setting at a time on its part (#1470); the silencer goes back on here at once, though it is a job of its own by hand too (#1615).
    const spec = this.game.bench?.hand?.tuneSpec(unit, STOCK_KIND);
    const why = spec && (this.tuneWhyNot(unit, STOCK_KIND) ?? this.boxWhyNot(spec));
    if (why) return this.game.hud.toast(why, 3); // nothing changed, the silencer included, until it can start
    if (spec) {
      if (e.silencerOff) {
        e.silencerOff = false;
        showSilencer(unit.quad.model, true, this.game.world?.farDetail);
        this.game.hud.toast(SILENCER_ON);
      }
      this.startTune(STOCK_KIND);
      return;
    }
    e.silencerOff = false;
    showSilencer(unit.quad.model, true, this.game.world?.farDetail);
    const entry = needs(q, 'its settings');
    if (entry.settings.jet !== 0) this.game.spares.give('jet'); // the stock jet goes back in, the other comes out
    const stock = stockSettings(entry.stock, this.params);
    if (this.pressureWhyNot(unit)) stock.tyres = entry.settings.tyres; // no air to put them back to stock with
    this.apply(stock);
    if (!this.pressureWhyNot(unit)) this.levelTyres(unit);
    for (const c of this.game.companions) c.voice.onTinker?.('stock');
  }

  apply(settings: TuneSettings, unit: WorkshopUnit | null = this.unit): void {
    const on = needs(unit, 'the vehicle to set');
    const q = needs(this.quads.get(on), 'its settings');
    const before = q.settings.tyres;
    q.settings = applyTune(tuneTarget(on), q.stock, settings, this.params);
    if (q.settings.tyres !== before) this.levelTyres(on); // moving the setting pumps all four to it, which levels them out
    on.quad.physics.applyParams();
    on.idleRpm = q.settings.idle;
  }

  // The adjustments by hand (#1470) ----------------------------------------------------------------------------------

  /**
   * Why tuning job `kind` can't be done on `unit` here, or null. The tyres are aired on the compressor's line where it reaches, and
   * otherwise on the foot pump, which has to be to hand (#2121): in the box or your hands, or on its outline at the bench (`atBench`).
   * Letting one down wants only a thumb on the valve.
   */
  tuneWhyNot(unit: WorkshopUnit, kind: string, atBench = false): string | null {
    const off = this.offStock(unit);
    if (kind === STOCK_KIND && !off.length) return 'It is as it came already';
    const air = (TUNE_WAYS[kind]?.key === 'tyres' && kind !== 'tyresDown') || (kind === STOCK_KIND && off.includes('tyres'));
    return air && this.pressureWhyNot(unit) ? this.footPumpWhere(atBench) : null;
  }

  /** Where the foot pump is when it isn't to hand (in the box or your hands, or on the board at the bench), in words; null when it is. */
  footPumpWhere(atBench = false): string | null {
    const kit = this.game.toolBoard?.kit;
    if (!kit || kit.toHand(atBench).has('footPump')) return null;
    const at = kit.place('footPump');
    return at === 'jess' ? 'Jess has the foot pump' : at === 'ground' ? 'The foot pump was left lying somewhere' : 'The foot pump is on the tool board';
  }

  /**
   * Why yard job `job` won't start on `unit` from its part, for the prompt or its slice of the wheel: the foot pump not to hand, for the
   * tyres without the compressor (#2121) or a puncture's plug or tube, which both end on it (#1862), said before E rather than after.
   */
  yardWhyNot(unit: WorkshopUnit, job: YardJob): string | null {
    const off = this.runningWhyNot(unit, job);
    if (off) return off;
    const kind = job.row === 'tyres' ? job.kinds[0] : null;
    // The one tyre job (#2186) starts by thumb, letting air out, when the foot pump isn't to hand: only pumping up wants it.
    const thumb = kind && OTHER_WAY[kind] && !this.tuneWhyNot(unit, String(OTHER_WAY[kind]));
    const why = kind ? (thumb ? null : this.tuneWhyNot(unit, kind)) : job.kind === 'puncture' && unit.quad.faults.started.puncture ? this.footPumpWhere() : null;
    return why && `${why}: fetch it to ${job.label[0].toLowerCase()}${job.label.slice(1)}`;
  }

  /**
   * Why yard job `job` won't start on `unit` while its engine turns (#2122), or null: one whose every job by hand has the mark (the idle,
   * the mixture, the throttle stop and the tyres) goes on with it running; any other wants it switched off first.
   */
  runningWhyNot(unit: WorkshopUnit, job: YardJob): string | null {
    const e = unit.engine;
    if ((!e.isRunning && e.state !== 'cranking') || job.kinds.every((k) => withEngineRunning(k))) return null;
    const why = offFirst(unit.label);
    return `${why[0].toUpperCase()}${why.slice(1)}`;
  }

  /** The settings `unit` has off stock, in the order back to stock puts them back: what its job's steps are. */
  offStock(unit: WorkshopUnit | null): string[] {
    const q = unit ? this.quads.get(unit) : undefined;
    if (!q) return [];
    const stock: TuneSettings = stockSettings(q.stock, this.params);
    // A tyre aired or let down by hand at its valve counts, though the all-four setting hasn't moved.
    return STOCK_ORDER.filter((k) => q.settings[k] !== stock[k] || (k === 'tyres' && q.tyresByHand));
  }

  /**
   * Starts tuning job `kind` by hand on the vehicle, out in the yard (#1470): the box stays open at your feet,
   * as the plug change does. Its tools have to be in the box, the compressor in reach for the tyres. True when it is dealt with.
   */
  startTune(kind: string): boolean {
    const unit = this.unit;
    const bench = this.game.bench;
    const hand = bench?.hand;
    const spec = hand?.tuneSpec(unit, kind);
    if (!unit || !bench || !hand || !spec) return false;
    const why = this.tuneWhyNot(unit, kind) ?? this.boxWhyNot(spec);
    if (why) {
      this.game.hud.toast(why, 3);
      return false; // nothing moved, so the setting's reading isn't toasted over why (#2121)
    }
    this.tookTool = true; // the box stays open on the ground for its tools
    this.close();
    hand.start(unit, new BenchJob(kind, bench.params, this.game.spares), spec, { yard: true });
    bench.say('jobStart', kind);
    return true;
  }

  /** Which tool a job by hand wants that isn't in the box, said; null when the box has them all (out here only the box is to hand). */
  boxWhyNot(spec: HandJobSpec): string | null {
    const kit = this.game.toolBoard?.kit;
    if (!kit) return null;
    const box = kit.toHand(false);
    const want = [...new Set(Object.values(spec.steps).map((a) => a?.with).filter((w): w is string => !!w && w !== HAND))];
    const missing = want.find((id) => !box.has(id));
    return missing ? `It wants the ${TOOL_BY_ID[missing].name}: fetch it from the tool board and put it in the box` : null;
  }

  /**
   * What moves a tuning job's setting on `unit` as its turn step clicks round (#1470, benchJobs.js BenchJob): `click` a click its way,
   * saying 'moved', 'stop' at the end of its travel (held on, it is forced) or 'end' where there is no harm in going on; `reading` the
   * setting as the guide shows it; `done` what the job left, said at the end, with the girls' reaction to it.
   */
  turnerFor(unit: WorkshopUnit, kind: string): Turner & { clicked: boolean } {
    const q = this.entryFor(unit);
    const way = TUNE_WAYS[kind];
    const before = { ...q.settings };
    const turner = {
      clicked: false, // whether anything moved, for the girls' word at the end
      // The way comes from the job (#2186): one job turns its setting either way, Shift held turning it round.
      click: (step: string, dir?: number): TurnClick => {
        const own = needs(way, `the ${kind} job's setting`);
        const r = this.tuneClick(unit, { key: own.key, dir: dir ?? own.dir }, step);
        if (r === 'moved') turner.clicked = true;
        return r;
      },
      reading: (step: string): string => this.tuneReading(unit, way?.key, step),
      travel: (step: string): TurnTravel | null => this.tuneTravel(unit, way?.key, step), // for the meter by the prompt (#2187)
      pace: (step: string): number => (way?.key === 'tyres' && this.wheelIndex(unit, step) >= 0 ? unit.quad.tyres.strokePace(this.wheelIndex(unit, step)) : 1),
      done: (job: FinishedJob | null): string => this.tuneDone(unit, kind, before, job, turner.clicked),
      takes: (): string | null => (way?.key === 'jet' && this.entryFor(unit).settings.jet === 0 ? 'jet' : null), // a jet off stock comes off the shelf (#2189)
    };
    return turner;
  }

  /** The tyre index a tyre job's step (its wheel, 'fl') is on, or -1. */
  wheelIndex(unit: WorkshopUnit, step: string): number {
    return (unit.quad.layout?.wheels ?? []).findIndex((w) => w.name === `wheel_${step}`);
  }

  /** One click of a setting (`way`: its key and direction) on `unit`. */
  tuneClick(unit: WorkshopUnit, way: TuneWay, step: string): TurnClick {
    const q = this.entryFor(unit);
    if (way.key === 'tyres') {
      const t = unit.quad.tyres;
      const i = this.wheelIndex(unit, step);
      if (i < 0) return 'end';
      if (way.dir > 0 && t.psi[i] >= t.maxOf(i) - 1e-6) return 'stop'; // blown up past what it is rated for, held on
      if (way.dir < 0 && t.psi[i] <= t.ventMinOf(i) + 1e-6) return 'end';
      t.pump(i, way.dir * t.stroke(i)); // a stroke is the same share of its own stock on every kind (#2183)
      unit.quad.physics.applyParams();
      q.tyresByHand = true; // back to stock levels them again
      return 'moved';
    }
    const next = nudge(q.settings, way.key, way.dir, q.stock, this.params);
    // A jet or a spring there is no more of in the kit is the end of it, no harm done; a screw or a dial wound on past its end is forced.
    const soft = SOFT_ENDS.includes(way.key);
    if (next[way.key] === q.settings[way.key]) return soft ? 'end' : 'stop';
    const shelf = way.key === 'jet' ? jetShelfChange(q.settings.jet, next.jet) : null;
    const held = shelf === 'take' && !!this.game.spares.fit?.('jet', 1); // the new jet fetched off the shelf into your hands (#2189), off the count already
    if (shelf === 'take' && !held && !this.game.spares.has('jet')) {
      this.game.hud.toast('There is no spare main jet on the shelf: order one from the parts rack in the barn');
      return 'end';
    }
    if (shelf === 'take' && !held) this.game.spares.take('jet');
    else if (shelf === 'give') this.game.spares.give('jet');
    this.apply(next, unit);
    return 'moved';
  }

  /**
   * Where a turn step's setting is along its travel, for the meter by the prompt (#2187): a tyre between let right down and the most it is
   * rated for (forced only blown past that), or a setting between its limits (tuneUp.ts limits), forced at both ends unless it is a jet
   * or a spring, whose ends are only the end of the kit. Null with no setting or no such wheel.
   */
  tuneTravel(unit: WorkshopUnit, key: string | undefined, step: string): TurnTravel | null {
    if (!key) return null;
    if (key === 'tyres') {
      const t = unit.quad.tyres;
      const i = this.wheelIndex(unit, step);
      return i < 0 ? null : { at: t.psi[i], lo: t.ventMinOf(i), hi: t.maxOf(i), stock: t.stockOf(i), forcedLo: false, forcedHi: true };
    }
    const q = this.entryFor(unit);
    const [lo, hi] = limits(key, q.settings, q.stock, this.params);
    const forced = !SOFT_ENDS.includes(key);
    const stock: TuneSettings = stockSettings(q.stock, this.params);
    return { at: q.settings[key], lo, hi, stock: stock[key], forcedLo: forced, forcedHi: forced };
  }

  /** What the guide reads out on a turn step: the setting as it is now, as its part says it (a tyre's own gauge). */
  tuneReading(unit: WorkshopUnit, key: string | undefined, step?: string): string {
    if (key === 'tyres') {
      const i = this.wheelIndex(unit, String(step));
      return i < 0 ? '' : `The gauge: ${pressureSaid(this.psiSaid(unit)[i], unit.quad.tyres.band(i))}`;
    }
    const row = ROWS.find((r) => r.key === key);
    const q = this.entryFor(unit);
    return row ? `${row.name}: ${row.value(q.settings, this.params, unit)}${this.specSaid(row, q.settings, unit)}` : '';
  }

  /**
   * How row `row` stands against the manual's specifications (#2123), after a comma, or '' for a row with none. A swapped engine keeps its
   * own tickover (vehicle/engineSwap.ts), so it is read against its own vehicle's page; one whose vehicle isn't here says nothing.
   */
  specSaid(row: TuneRow, s: TuneSettings, unit: WorkshopUnit): string {
    if (!row.againstSpec) return '';
    const from = unit.engineOrigin?.from;
    const spec = !from || from === unit.id ? unit.spec : this.game.units?.find((u) => u.id === from)?.spec;
    return spec ? `, ${row.againstSpec(s, spec)}` : '';
  }

  /** Each tyre's pressure as its valve and the gauge say it, a punctured one's leak taken off, so the two never disagree
   *  (Jamie, 23 December 2026). What a click moves and the save keeps is still the tyre's own `psi`. */
  psiSaid(unit: WorkshopUnit): number[] {
    const f = unit.quad.faults;
    return unit.quad.tyres.reading(f.tyre, f.started.puncture ? f.levels.puncture : 0);
  }

  /** A tuning job finished: what it left, and the girls' word on it, as the old adjustments had (onTinker). */
  tuneDone(unit: WorkshopUnit, kind: string, before: TuneSettings, job: FinishedJob | null, clicked = true): string {
    const q = this.entryFor(unit);
    if (kind === STOCK_KIND) {
      for (const c of this.game.companions) c.voice.onTinker?.('stock');
      return job?.botched ? 'Back to stock, near enough' : 'Back to stock: it is as it came';
    }
    const { key } = needs(TUNE_WAYS[kind], `the ${kind} job's setting`);
    let say = key === 'limiter' && q.settings.limiter > before.limiter ? 'limiter' : 'adjust';
    if (key === 'jet') {
      const p = unit.engine.params;
      const err = jetError(p.jet, unit.engine.dayTemp, p, unit.engine.bore, unit.engine.dayDamp);
      if (leanStarve(err, p) > 0) say = 'jetLean';
      else if (jetTrue(err, p) > 0.85) say = 'jetRight';
    }
    const moved = key === 'tyres' ? clicked : q.settings[key] !== before[key];
    if (moved) for (const c of this.game.companions) c.voice.onTinker?.(say);
    if (key === 'tyres') return `The tyres: ${unit.quad.tyres.realWheels.map((w) => `${this.psiSaid(unit)[w.i].toFixed(1)}`).join(', ')} psi`;
    const row = needs(ROWS.find((r) => r.key === key), `the ${key} row`);
    return moved ? `${row.name}: ${row.value(q.settings, this.params, unit)}` : `${row.name}: left as it was`;
  }

  /** Back to stock by hand (#1470): setting `key` put back as it came on `unit`, exactly, from the snapshot; the stock jet back on the shelf's terms. */
  resetOne(unit: WorkshopUnit | null, key: string): void {
    const q = unit ? this.quads.get(unit) : undefined;
    if (!unit || !q || !STOCK_ORDER.includes(key) || !this.offStock(unit).includes(key)) return; // never levels tyres that weren't moved
    const stock: TuneSettings = stockSettings(q.stock, this.params);
    if (key === 'jet' && q.settings.jet !== 0) this.game.spares.give('jet'); // the stock jet goes back in, the other comes out
    if (key === 'tyres') {
      this.apply({ ...q.settings, tyres: stock.tyres }, unit);
      this.levelTyres(unit);
      q.tyresByHand = false;
      return;
    }
    this.apply({ ...q.settings, [key]: stock[key] }, unit);
  }

  // The tools in the box (#517) ---------------------------------------------------------------------------------

  /** Says which tool a job wants that isn't in the box, and true, or false when they are all there (#517, items/toolKit.ts PANEL_TOOLS). */
  lacks(job: string): boolean {
    const why = this.game.toolBoard?.panelWhyNot(job);
    if (why) this.game.hud.toast(why, 3);
    return !!why;
  }

  /** Whether this vehicle has a place to mount a pod (the quads and the tractor; not the UTV). */
  get canPod(): boolean {
    return !!this.unit?.quad.model.userData.podMount;
  }

  /** The tractor and UTV: a diesel has no carb mixture, throttle stop or rev limiter to fiddle with, no belt on the tractor, and no silencer to swap (and no pods on the UTV). */
  get isDiesel(): boolean {
    return !!this.unit?.engine.params.runsOnDiesel;
  }

  /**
   * Every frame: finishes a pod fitted the quick way, and lets her
   * notice when a quad you've de-restricted goes faster than it used to.
   */
  update(dt: number): void {
    if (this.podJob && (this.podJob.t += dt) >= POD_JOB_SECONDS) this.finishPod();
    const ridden = this.game.riddenUnit;
    const q = ridden && this.quads.get(ridden);
    const c = q ? this.game.companions.find((h) => h.isSeated && h.quad === ridden.quad) : undefined;
    const quicker = !!c && !!q && !!ridden && q.settings.limiter > 0 && Math.abs(ridden.quad.forwardSpeed) > Number(q.stock.vehicle.maxSpeed) * 0.97;
    this.fastTime = quicker ? this.fastTime + dt : 0;
    if (!quicker) this.fastSaid = false;
    if (this.fastTime > FAST_SAY_AFTER && !this.fastSaid) this.fastSaid = !!needs(c, 'the girl on the back').voice.onTinker?.('fast');
  }

  // DOM ------------------------------------------------------------------

}
