import './bench.css';
import * as THREE from 'three';
import { PARTS, isSpareEngine, type SpareEngine, type Spares } from './spares.ts';
import { canPull, engineName, fitEngine, fitIndex, pullEngine, unitFamily } from '../vehicle/engineSwap.ts';
import { SHED_JOBS, SHED_JOB_KINDS, shedJobWhyNot, shedLook } from './shedJobs.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { hasCarb } from '../vehicle/faults.ts';
import { CARRY_ON, CHAIN_HANG, HeldPart, PART_NAMES, PART_OF_JOB, PART_READINGS, PLUG_GAP, PUT_CHOICES, partReading, putText, type PartReading } from './heldPart.ts';
import { PartShelf, turnPart } from './partModels.ts';
import { DEFAULT_OLD_PART_PARAMS, OLD_PART_PARAM_RANGES, OldParts } from './oldParts.ts';
import type { ScrapBin } from './scrapBin.ts';
import { holdInView } from '../items/heldView.ts';
import { DEFAULT_SERVICE_PARAMS, SERVICE_PARAM_RANGES, ServiceRun, servicePlan, factsOf, stateOf, dueBook, applyServiceReward } from './service.ts';
import { JOB_GROUPS, menuRows, pointAtGroup, shownGroup, stepGroup, stepRow, stepTool, type MenuRow } from './benchMenu.ts';
import { HandJobHost, type HandJobGame } from './handJobHost.ts';
import { TUNE_JOB_KINDS, TUNE_WAYS, isTuneKind } from './tuneSteps.ts';
import { FUEL_AIR_KINDS, isFuelAirKind } from './fuelAirSteps.ts';
import { isKitYardKind, kitWhyNot, silencerOffWhy } from './kitYardSteps.ts';
import { jobSpec, type HandJobSpec } from './handJob.ts';
import { WorkshopManual, type ManualGame } from './manualHost.ts';
import { DEFAULT_BENCH_PARAMS, BENCH_PARAM_RANGES, JOBS, JOB_KINDS, ENGINE_JOB_KINDS, BenchJob, finishJob, offFirst, withEngineRunning, jobAvailable, jobPart, tyreJobFor, inBay, benchCandidates, bootLook, exhaustJointLook, clutchLook, valvesLook, crashLook, plasticLook, beltLook, cableLook } from './benchJobs.ts';
import type { Bay, BenchParams } from './benchJobs.ts';
import { type JobEngine, type JobEvent, type JobFaults, type JobFuel, type JobMotWear, type JobTyres, type FitKit, type PodHands, type TyreJob } from './jobShapes.ts';
import { needs } from '../core/needs.ts';
import type { Workshop, WorkshopUnit } from './workshop.ts';
import type { Input } from '../core/input.ts';
import { elementIn } from '../core/pageElement.ts';
import type { ItemPrompt } from '../items/itemShapes.ts';
import type { QuadPod } from '../vehicle/quad.ts';
import { keysIn } from '../input/keysNow.ts';

/** A barn find, as the bench works through its own jobs (vehicle/barnFind.ts). */
interface BarnFind {
  ready: boolean;
  tarpOff: boolean;
  kinds: string[];
  available(kind: string): boolean;
  isDone(kind: string): boolean;
  finish(kind: string): void;
}

/** A vehicle, as the bench lists, works on and finishes its jobs: the toolbox's unit, and what the bench's own jobs read and put right. */
export type BenchUnit = WorkshopUnit & {
  name: string;
  engineOut?: boolean;
  barnFind?: BarnFind | null;
  spec: { tyreSize?: string | null };
  engine: JobEngine & { startBlocked?: boolean, fouling: number };
  quad: {
    driver?: unknown;
    rider?: unknown;
    inHand?: boolean;
    faults: JobFaults & { hasChain?: boolean, hasValves?: boolean, hasClutch?: boolean, plasticPieces: unknown[], has(kind: string): boolean };
    tyres: JobTyres;
    fuel: JobFuel;
    sump?: { level: number, fill(): void } | null;
    filter?: { clog: number, isClean: boolean, state: string, clean(): void } | null;
    spotlamps?: FitKit & { fit(aim: number): void };
    snorkel?: FitKit & { fit(seal: number): void, seal: number };
    snowBlade?: FitKit & { fit(sloppy: boolean): void, remove(): void, sloppy: boolean };
    motWear?: JobMotWear | null;
  };
};

/** A girl, as the bench tells her what is happening at it. */
interface BenchGirl {
  voice: {
    onBench?: (kind: string, job?: string) => void;
    onPart?: (part: string, kind: string) => void;
    onTinker?: (kind: string) => unknown;
  };
}

/** The bench's own reads of the game (it hands the game on to the job by hand and the manual, which read their own). */
interface BenchOwnGame {
  world: {
    layout: { bench: { x: number, z: number, length: number, depth: number, height: number, yaw?: number }, bay: Bay, bay2: Bay, barn?: unknown };
    heightAt(x: number, z: number): number;
  };
  rustyUnit?: BenchUnit | null;
  ploverUnit?: BenchUnit | null;
  girlUnits: BenchUnit[];
  units: BenchUnit[];
  player: { position: THREE.Vector3, moveEnabled: boolean, lookEnabled: boolean, isRiding: boolean };
  spares: Spares;
  handsFull: boolean;
  power: { heldBattery(): { unitId: string } | null, batteryOut(unit: BenchUnit): void, batteryIn(unit: BenchUnit): void };
  farm: { day: number };
  shed: { has(piece: string, day: number): boolean, onTheWay(piece: string, day: number): boolean };
  workshop?: Pick<Workshop, 'quads' | 'tuneWhyNot' | 'fuelWhyNot'> | null;
  podRack?: { podOn(unitId: string): string | null | undefined, inToolbox(kind: string): boolean, fit(kind: string, unitId: string): boolean, takeOff(unitId: string): string | null } | null;
  pods: Record<string, QuadPod>;
  companions: BenchGirl[];
  toolBoard?: { benchWhyNot(tools: string[]): string | null, toHand(tool: string): boolean } | null;
  girlBench: { pendingFor(unitId: string): { job: BenchJob } | null | undefined };
  notebook: { note(unit: BenchUnit, entry: object, by: { by: string }): void };
  notice(kind: string, at: THREE.Vector3, how: { key: string }): void;
  input?: { exitPointerLock?: () => void, requestPointerLock?: () => Promise<boolean> | void } | null;
  toolbox: { held: boolean, model: THREE.Object3D };
  stickyStarter: { tap(unit: BenchUnit): boolean };
  girlBenchFinished(job: BenchJob): void;
  farmJobs: { serviceJobNoted(unit: BenchUnit, kind: string, botched: boolean): void };
  guard?: { run(name: string, fn: () => void): void } | null;
}

/** The game, as the bench reads it and hands it on to the job by hand and the workshop manual. */
export type BenchGame = BenchOwnGame & HandJobGame & ManualGame;

/** What is under the pointer, as the menu reads it: an element (or a test's stand-in) that finds the row or tab it is in. */
interface MenuTarget {
  closest(selector: string): { dataset: { row?: string, group?: string } } | null;
}
const isMenuTarget = (t: unknown): t is MenuTarget => typeof t === 'object' && t !== null && 'closest' in t && typeof t.closest === 'function';

/** An engine out of a vehicle (vehicle/engineSwap.ts), as the parts rack keeps it: only one with a family comes out, as only one that has one swaps. */
function spareEngine(pack: unknown): SpareEngine {
  if (!isSpareEngine(pack)) throw new TypeError('An engine out of a vehicle has no family');
  return pack;
}

/** The barn finds there are that are not yet running (a barn find's unit always has its barnFind: reading it off one without would throw). */
function unreadyFinds(units: (BenchUnit | null | undefined)[]): BenchUnit[] {
  return units.filter((u): u is BenchUnit => !!u && !needs(u.barnFind, "the find's barn find").ready);
}

/**
 * The barn bench: park a vehicle in a painted bay (the small one for the quads, the big one in the middle of the barn for everything else), switch it off and work on it here. Each job is a few
 * steps with E (tap or hold). Unlike the toolbox's quick fixes in the yard, a job done right puts the thing
 * properly right. The girls watch from wherever they are: Amy helps, Jess heckles.
 */
export class Bench {
  declare game: BenchGame;
  declare params: BenchParams;
  declare unit: BenchUnit | null;
  declare job: BenchJob | null;
  declare fromPit: boolean;
  declare row: number;
  declare group: string;
  declare dt: number;
  declare held: HeldPart | null;
  declare partModel: THREE.Object3D | null;
  declare parts: PartShelf | undefined;
  declare laid: string | null;
  declare hidden: THREE.Object3D[];
  declare oldParts: OldParts | undefined;
  declare scrap: ScrapBin | null | undefined;
  declare serviceParams: typeof DEFAULT_SERVICE_PARAMS;
  declare services: Map<string, ServiceRun>;
  declare proxy: THREE.Mesh;
  declare hand: HandJobHost;
  declare manual: WorkshopManual | null;
  declare el: HTMLDivElement;
  declare titleEl: HTMLElement;
  declare bodyEl: HTMLElement;
  declare holdEl: HTMLElement;
  declare fillEl: HTMLElement;
  declare windowEl: HTMLElement;
  declare keysEl: HTMLElement;
  declare manualEl: HTMLElement;

  constructor(game: BenchGame) {
    this.game = game;
    this.params = { ...DEFAULT_BENCH_PARAMS };
    this.unit = null;
    this.job = null;
    this.fromPit = false; // opened from down in the inspection pit (openFromPit), where the pit's jobs are done
    this.row = 0; // the row W and S (or the pointer) have picked, for E to press
    this.group = JOB_GROUPS[0].id; // the group the menu shows (benchMenu.js): the picked job's, or the last one shown
    this.dt = 1 / 60;
    this.held = null; // the old part in your hands after a look step (heldPart.js), until you put it down on the bench or back in
    this.partModel = null; // its model: in front of the camera while held, then on the bench top until you step away or it goes back in
    this.parts = new PartShelf(); // every part's model at every reading, made at load (#1806)
    this.laid = null; // the part lying on the bench (heldPart.js CARRY_ON), so it can go when the job puts it back
    this.hidden = []; // what else the camera carried, hidden while you hold the part up
    this.oldParts = new OldParts({ ...DEFAULT_OLD_PART_PARAMS }); // the old parts laid on the bench, pocketed in the yard or thrown in the scrap bin (#2190)
    registerTuning(TUNE.items, 'Old parts', this.old.params, OLD_PART_PARAM_RANGES);
    this.scrap = null; // the scrap bin, stood by the bench where the game has a barn (benchHost.ts)
    this.serviceParams = { ...DEFAULT_SERVICE_PARAMS };
    this.services = new Map(); // unit id -> the full service under way on it (it carries on if you step away and come back)
    registerTuning(TUNE.items, 'Workshop bench', this.params, BENCH_PARAM_RANGES);
    registerTuning(TUNE.items, 'Service', this.serviceParams, SERVICE_PARAM_RANGES);
    // Something to look at to start work: a box over the bench top.
    const b = game.world.layout.bench;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(b.length, 0.5, b.depth + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.set(b.x + 0.1 * Math.sin(b.yaw ?? 0), game.world.heightAt(b.x, b.z) + b.height + 0.2, b.z + 0.1 * Math.cos(b.yaw ?? 0));
    this.proxy.rotation.y = b.yaw ?? 0; // its length runs along the bench, which turns with the barn
    game.scene.add(this.proxy);
    this.hand = new HandJobHost(game, this); // a job done by hand on the vehicle, for one that has a job spec (#220)
    this.manual = game.world.layout.barn ? new WorkshopManual(game) : null; // the workshop manual open on the bench (#221); a stand-in barn in a test has none
    this.build();
  }

  get isOpen(): boolean {
    return !!this.unit;
  }

  /** The quad parked in the bay, if there's one. Failing that, the barn find: it can't be driven, so it's worked on where it stands. */
  unitInBay(): BenchUnit | null {
    const bay = this.game.world.layout.bay;
    const rustyUnit = this.game.rustyUnit;
    const rusty = rustyUnit && needs(rustyUnit.barnFind, "the rusty quad's barn find").ready ? [rustyUnit] : []; // once it runs, the barn find's quad is parked in the bay like any other
    const parked = [...this.game.girlUnits, ...rusty].find((u) => !u.quad.driver && inBay(bay, u.quad.position.x, u.quad.position.z, this.params.bayMargin));
    // The barn finds (the rusty quad, the old bike) are worked on where they stand: whichever is not yet running and is nearest you.
    const me = this.game.player.position;
    const finds = unreadyFinds([this.game.rustyUnit, this.game.ploverUnit]).sort((a, b) => a.quad.position.distanceTo(me) - b.quad.position.distanceTo(me));
    return parked ?? finds[0] ?? null;
  }

  /** Everything the bench could work on now, the first being what it opens on: the quad in the small bay, then whatever is in the big bay in the barn's second
   *  span (any vehicle, since it is the one bay the tractor, UTV, the Tor and the Crag and cars fit), then the barn finds, which stand where they are and so
   *  never keep a vehicle in a bay from the bench. The girls only ever work on the small bay (unitInBay). */
  candidates(): BenchUnit[] {
    const g = this.game;
    const L = g.world.layout;
    const rustyUnit = g.rustyUnit;
    const rusty = rustyUnit && needs(rustyUnit.barnFind, "the rusty quad's barn find").ready ? [rustyUnit] : [];
    return benchCandidates({
      bay: L.bay,
      bay2: L.bay2,
      margin: this.params.bayMargin,
      small: [...g.girlUnits, ...rusty].filter((u) => !u.quad.driver),
      big: g.units.filter((u) => !u.barnFind && !u.quad.driver && !u.quad.rider),
      finds: unreadyFinds([g.rustyUnit, g.ploverUnit]),
      from: g.player.position,
    });
  }

  /**
   * What the bench opens on: the first candidate that isn't being cranked, so one being started in a bay never keeps you from a find standing
   * there. One left running is opened on, as its four adjustments can be made so (#2122), and the last row reaches the next.
   */
  unitAtBench(): BenchUnit | null {
    const all = this.candidates();
    return all.find((u) => u.engine.state !== 'cranking') ?? all[0] ?? null;
  }

  /** The one the "work on the other" row switches to: the next of the candidates after this one that isn't being cranked, or null when there is no other. */
  otherUnit(unit: BenchUnit | null = this.unit): BenchUnit | null {
    const all = this.candidates().filter((u) => u === unit || u.engine.state !== 'cranking');
    return all.some((u) => u !== unit) ? all[((unit ? all.indexOf(unit) : -1) + 1) % all.length] : null;
  }

  /** Whether this is a barn find that still has its jobs to do (one that runs is worked on like any other quad). */
  stillFound(unit: BenchUnit): boolean {
    return !!unit.barnFind && !unit.barnFind.ready;
  }

  /** The barn find's own record, on one that is still found. */
  findOf(unit: BenchUnit): BarnFind {
    return needs(unit.barnFind, 'the barn find');
  }

  /** The jobs listed for a quad: the barn find's own (the tarp, then what it needs) or the usual ones, then the shed kit's and the engine swaps. */
  kindsFor(unit: BenchUnit): string[] {
    const charger = unit.engine.batteryOut ? 'chargeOff' : 'chargeOn';
    // The snow blade's row is fitting it, or taking it off once it is on (the RB300's only).
    const blade = unit.quad.snowBlade?.fitted ? 'snowBladeOff' : 'snowBlade';
    // The air filter and the belt check are rows of their own as well as steps of the service (#1462, #1466), so they can be done by hand:
    // canBegin keeps each to the service plan.
    const own = this.stillFound(unit) ? [...this.findOf(unit).kinds, ...(unit.engine.params.noStarter ? [] : [charger])] : [...JOB_KINDS, 'filter', 'belt', ...FUEL_AIR_KINDS, charger, blade, ...this.tuneKindsFor(unit), ...this.kitKindsFor(unit)];
    return [...own, ...SHED_JOB_KINDS, ...ENGINE_JOB_KINDS];
  }

  /**
   * The toolbox's kit jobs this vehicle has by hand (#1615), one row for each way it can go: the silencer off, or back on once it is off;
   * a pod fitted, either kind, or taken off once one is on.
   */
  kitKindsFor(unit: BenchUnit): string[] {
    const silencer = unit.engine.silencerOff ? 'silencerOn' : 'silencerOff';
    const pods = this.game.podRack?.podOn(unit.id) ? ['podOff'] : ['podAnalogue', 'podDigital'];
    return [silencer, ...pods].filter((k) => jobSpec(unit.model, k));
  }

  /** What a pod job by hand does when it is done (#1615): the pod from the toolbox onto `unit`'s mount, or the one on it back in the toolbox. */
  podHands(unit: BenchUnit): PodHands {
    const rack = this.game.podRack;
    return {
      fit: (kind: string) => rack?.fit(kind, unit.id) && unit.quad.fitPod(this.game.pods[kind]),
      off: () => {
        const kind = rack?.podOn(unit.id);
        if (!rack || !kind || !rack.takeOff(unit.id)) return null;
        unit.quad.removePod();
        return kind;
      },
    };
  }

  /** The toolbox's adjustments this vehicle has jobs by hand for (#1470): its spec's, the main jet only on a two-stroke, one job a setting (#2186). */
  tuneKindsFor(unit: BenchUnit): string[] {
    return TUNE_JOB_KINDS.filter((k) => jobSpec(unit.model, k) && (TUNE_WAYS[k]?.key !== 'jet' || unit.engine.params.strokes === 2));
  }

  /** What fitting new tyres to this vehicle takes: { part, count, axle }, or null while its tyres are not worn enough. */
  tyreJob(unit: BenchUnit): TyreJob | null {
    return tyreJobFor(unit.quad.tyres, unit.spec.tyreSize);
  }

  /** The part a job uses on this vehicle, and how many: new tyres are the vehicle's own size and an axle's worth. */
  partFor(kind: string, unit: BenchUnit | null = this.unit): { part: string, count: number } | null {
    if (kind === 'newTyres') {
      const t = unit && this.tyreJob(unit);
      return t ? { part: t.part, count: t.count } : null;
    }
    const part = jobPart(kind);
    return part ? { part, count: jobSpec(unit?.model, kind)?.rounds?.length ?? 1 } : null; // a car's plugs: one for each (#1458)
  }

  /** The shelf has the part the job fits (a job with no part always has it). */
  partOk(kind: string, unit: BenchUnit | null = this.unit): boolean {
    const need = this.partFor(kind, unit);
    return !need || this.game.spares.count(need.part) >= need.count;
  }

  /** A battery job needs your hands: out wants them empty, back in wants this quad's battery in them. */
  batteryHandsOk(kind: string, unit: BenchUnit): boolean {
    if (kind === 'chargeOn') return !this.game.handsFull;
    if (kind === 'chargeOff') return this.game.power.heldBattery()?.unitId === unit.id;
    return true;
  }

  /** Why a shed-kit job can't be done on this vehicle now, or null if it can. */
  shedWhyNot(kind: string, unit: BenchUnit): string | null {
    const g = this.game;
    const day = g.farm.day;
    const piece = SHED_JOBS[kind]?.piece;
    if (piece && g.shed.onTheWay(piece, day)) return 'turns up tomorrow morning';
    const e = unit.engine;
    return shedJobWhyNot(kind, {
      have: (p: string) => g.shed.has(p, day),
      atPit: inBay(g.world.layout.bay2, unit.quad.position.x, unit.quad.position.z, this.params.bayMargin),
      inPit: this.fromPit,
      hasCarb: hasCarb(e.params),
      hasTap: unit.quad.faults.canHave('tapClog'),
      hasChain: !!unit.quad.faults.hasChain,
      hasSump: !!unit.quad.sump,
      hasPart: () => this.partOk(kind, unit),
    });
  }

  /** Why an engine job can't be done on this vehicle now, or null if it can. */
  engineWhyNot(kind: string, unit: BenchUnit): string | null {
    if (this.stillFound(unit)) return 'get it running first';
    const g = this.game;
    if (kind === 'pull') {
      if (unit !== g.rustyUnit) return 'only the barn find\'s engine comes out';
      return canPull(unit) ? null : 'the engine is out already';
    }
    if (!unitFamily(unit)) return 'no spare engine fits it';
    if (fitIndex(g.spares.engines, unit) < 0) return g.spares.engines.length ? 'none of the spare engines fits it' : 'no spare engine on the floor';
    return null;
  }

  /** The engine job is done: the engine is out on the floor by the parts rack. */
  pullEngine(unit: BenchUnit): string {
    const pack = pullEngine(unit);
    this.game.spares.engines.push(spareEngine(pack));
    unit.engine.startBlocked = true;
    this.forgetTuning(unit);
    return `${engineName(pack)} is out and standing by the parts rack. The ${unit.label} will not start without one`;
  }

  /** The engine job is done: the first spare that fits goes in, and the one that came out goes on the floor. */
  fitEngine(unit: BenchUnit, fit: number): string {
    const spares = this.game.spares;
    const i = fitIndex(spares.engines, unit);
    if (i < 0) return 'There is no engine to fit';
    const [pack] = spares.engines.splice(i, 1);
    const old: unknown = fitEngine(unit, pack, fit, this.params);
    if (old) spares.engines.push(spareEngine(old));
    unit.engine.startBlocked = false;
    this.forgetTuning(unit);
    const where = old ? ` ${engineName(old)} is on the floor now` : '';
    return fit < 1 ? `${engineName(pack)} is in, but it is not bolted down evenly: it rocks and runs rough.${where}` : `${engineName(pack)} is in. It wants running in.${where}`;
  }

  /** The toolbox remembers an engine's stock numbers and your settings; a different engine has its own. */
  forgetTuning(unit: BenchUnit): void {
    this.game.workshop?.quads.delete(unit);
    unit.leftovers = null;
  }

  canBegin(kind: string | undefined, unit: BenchUnit | null): boolean {
    const k = String(kind); // (a row with no job is looked up as the JS did, by its string)
    if (unit) return this.canBeginOn(k, unit);
    // With no vehicle a tuning job has no spec, so it can't; anything else read the vehicle's engine, and threw.
    if (isTuneKind(k) && TUNE_WAYS[k]?.key !== 'jet') return false;
    throw new TypeError('No vehicle at the bench to begin a job on');
  }

  /** Whether `unit`'s engine is turning over or running, when only a job with the mark can be done on it (#2122, withEngineRunning). */
  turning(unit: BenchUnit): boolean {
    return unit.engine.isRunning || unit.engine.state === 'cranking';
  }

  /** Whether job `kind` can start on `unit` now (canBegin, once it has both). */
  canBeginOn(kind: string, unit: BenchUnit): boolean {
    if (this.turning(unit) && !withEngineRunning(kind)) return false;
    if (isTuneKind(kind)) {
      // The toolbox's adjustments by hand (#1470): where the vehicle has the part, the jet only on a two-stroke, the tyres on the compressor's
      // line or, without one, the foot pump (#2121).
      if (TUNE_WAYS[kind]?.key === 'jet' && unit.engine.params.strokes !== 2) return false;
      if (this.fromPit && !this.toolboxHere()) return false;
      return !!this.hand?.tuneSpec(unit, kind) && !this.game.workshop?.tuneWhyNot(unit, kind, true); // at the bench the board's foot pump is to hand
    }
    if (silencerOffWhy(kind, unit.engine)) return false; // nothing to repack, patch or seal while the silencer is off the vehicle (#1615)
    if (this.fromPit && SHED_JOBS[kind]?.piece !== 'pit' && !this.toolboxHere()) return false; // from down in the pit only its own jobs go without the toolbox (#329)
    if (ENGINE_JOB_KINDS.includes(kind)) return !this.engineWhyNot(kind, unit) && !unit.engine.isRunning;
    if (kind in SHED_JOBS) return !this.shedWhyNot(kind, unit);
    if ((kind === 'filter' || kind === 'belt') && !servicePlan(factsOf(unit)).includes(kind)) return false;
    // The toolbox's fuel jobs (#1613): only while there is something to do, as its buttons were (air in a diesel's line, the wrong fuel, water at the tap).
    if (isFuelAirKind(kind) && this.game.workshop?.fuelWhyNot(unit, kind)) return false;
    if (isKitYardKind(kind)) return !kitWhyNot(kind, unit, this.game.podRack); // the silencer and the pods (#1615): the pod in the toolbox
    if (kind === 'newTyres' && !this.tyreJob(unit)) return false;
    if (kind === 'plasticTie' && !(unit.quad.faults.plasticPieces.length && unit.quad.faults.has('plastic'))) return false; // only while something is cracked
    return this.partOk(kind, unit) && this.batteryHandsOk(kind, unit) && (this.stillFound(unit) && kind !== 'chargeOn' && kind !== 'chargeOff' ? this.findOf(unit).available(kind) : this.stillFound(unit) && !this.findOf(unit).tarpOff ? false : jobAvailable(kind, unit.engine, this.params, unit.quad.faults.hasChain, unit.quad.faults.hasValves, unit.quad.faults.hasClutch, unit.quad.spotlamps, unit.quad.snorkel, unit.quad.motWear, unit.quad.snowBlade, unit.quad.faults.canHave('belt')));
  }

  toolboxHere(): boolean {
    const t = this.game.toolbox;
    const b = this.game.world.layout.bench;
    return !t.held && Math.hypot(t.model.position.x - b.x, t.model.position.z - b.z) < 2.5;
  }

  prompt(): ItemPrompt {
    if (this.held) return { text: 'Lay the old part down first' }; // held up from a job by hand (handJobHost.js)
    if (this.hand?.active) return { text: `Finish the ${this.hand.handNow.job.def.name.toLowerCase().replace(/^change the /, '')} by hand first` };
    if (!this.toolboxHere()) return { text: "The toolbox isn't on the bench" };
    const unit = this.unitAtBench();
    if (!unit) return { text: 'Park a vehicle in a painted bay to work on it here' }; // running or not (#2122)
    if (unit.engine.state === 'cranking') return { text: `Switch the ${unit.label} off first` };
    return `Work on the ${unit.label} at the bench`; // running too (#2122): its rows without the mark are greyed (turning)
  }

  open(): void {
    if (this.held || this.hand?.active) return; // the menu waits while a job by hand is on (handJobHost.js)
    const unit = this.unitAtBench();
    if (!unit || !this.toolboxHere() || unit.engine.state === 'cranking') return;
    const left = this.show(unit);
    this.reveal();
    if (!left) this.say(unit.engine.params.boreKit && !unit.engine.bore ? 'catalogue' : !this.stillFound(unit) && dueBook(stateOf(unit), this.serviceParams) ? 'serviceDue' : 'start');
  }

  /**
   * Opens the menu from down in the inspection pit, under the vehicle over it (workshop/pitHost.ts, #329): picked on the first of the pit's
   * jobs, and without the toolbox having to be on the bench, as you have what you need down there.
   */
  openFromPit(unit: BenchUnit | null | undefined): void {
    if (!unit || unit.engine.isRunning || unit.engine.state === 'cranking') return;
    this.show(unit);
    this.fromPit = true;
    const rows = this.rowsFor(unit);
    const pit = rows.findIndex((r) => SHED_JOBS[String(r.kind)]?.piece === 'pit');
    if (pit >= 0) this.pick(pit, rows);
    this.render();
    this.reveal();
  }

  /** Puts the menu on screen and lets the pointer go, so a row can be pointed at (as the girls' wheel does). */
  reveal(): void {
    this.el.style.display = 'block';
    document.body.classList.add('bench-open');
    document.getElementById('overlay')?.classList.add('bench'); // the "click to play" card stays away while the pointer is free (core/pause.ts)
    this.game.player.moveEnabled = false;
    this.game.player.lookEnabled = false;
    this.game.input?.exitPointerLock?.();
  }

  /** Lays the menu out for this vehicle: the job a girl left half done for you to finish (it carries on from the step she got to) or the list. Returns that job's record. */
  show(unit: BenchUnit): { job: BenchJob } | null | undefined {
    if (this.unit && this.unit !== unit) this.unit.quad.inHand = false;
    this.unit = unit;
    unit.quad.inHand = true; // worked on by hand while the bench is open at it: none of it is drawn merged meanwhile (world/staticMerge.ts, #1402)
    this.fromPit = false;
    const left = this.game.girlBench.pendingFor(unit.id);
    this.job = left?.job ?? null;
    if (this.job) {
      this.job.holding = false;
      this.job.held = 0;
    }
    this.group = JOB_GROUPS[0].id;
    // It opens on the full service, or failing that the first job that can be done now (the tarp, on a barn find).
    const rows = this.rowsFor(unit);
    const ready = rows[0]?.service ? 0 : rows.findIndex((r) => r.kind && this.canBegin(r.kind, unit));
    this.pick(Math.max(0, ready), rows);
    this.render();
    return left;
  }

  close(): void {
    if (!this.unit) return;
    if (this.held) this.putPart('back');
    this.clearPart();
    this.unit.quad.inHand = false;
    this.unit = null;
    this.job = null;
    this.fromPit = false;
    this.el.style.display = 'none';
    document.body.classList.remove('bench-open');
    this.game.player.moveEnabled = true;
    this.game.player.lookEnabled = true;
    // The card stays away until the pointer is back. The browser takes a frame or two to give it, and with the card up for them the game
    // paused and the sound was stopped and started again as a job began or the menu shut (#2185). Refused, the card comes up to click, as ever.
    const overlay = document.getElementById('overlay');
    const asked = this.game.input?.requestPointerLock?.();
    if (asked) void asked.then(() => this.unit || overlay?.classList.remove('bench')); // not if the menu has opened again meanwhile
    else overlay?.classList.remove('bench');
  }

  /** A girl nearby says something about it: `job` picks a job's own line where it has one (benchLines.js JOB_BENCH_LINES). */
  say(kind: string, job: string | undefined = this.job?.kind): void {
    for (const c of this.game.companions) c.voice.onBench?.(kind, job);
  }

  /** Why a job can't start for want of a tool: one its steps name that isn't in the toolbox, on the board or in your hands (#517). */
  toolsWhyNot(kind: string): string | null {
    const steps = (JOBS[kind] ?? SHED_JOBS[kind])?.steps ?? [];
    return this.game.toolBoard?.benchWhyNot(steps.map(stepTool).filter((t): t is string => !!t)) ?? null;
  }

  begin(kind: string, service = false): void {
    if (!this.canBegin(kind, this.unit)) return;
    const why = this.toolsWhyNot(kind);
    if (why) return this.game.hud.toast(why, 3);
    const unit = needs(this.unit, 'the vehicle at the bench'); // (canBegin can't pass without one)
    // A job this vehicle has a spec for is done by hand on the vehicle itself, out of the menu (#220); a full service's steps stay here.
    const spec = this.hand?.specFor(unit, kind, service);
    this.manual?.jobStarted(unit, kind); // Amy, by the bench, has the manual open at it before you ask (#221)
    if (spec) return this.startByHand(unit, kind, spec);
    this.job = new BenchJob(kind, this.params, this.game.spares, kind === 'newTyres' ? this.tyreJob(unit) : null);
    this.say('jobStart', kind); // only a job with its own start line says anything here: the bench's own start line came when it opened
    this.render();
  }

  /** Shuts the menu and starts job `kind` on `unit` by hand, the guide naming each step and picking out its part (handJobHost.js). */
  startByHand(unit: BenchUnit, kind: string, spec: HandJobSpec): void {
    const job = new BenchJob(kind, this.params, this.game.spares, kind === 'newTyres' ? this.tyreJob(unit) : null);
    this.close();
    this.hand.start(unit, job, spec);
    this.say('jobStart', kind);
  }

  /**
   * Runs `fn` as if the menu were open on `unit` with `job`, for a job done by hand, so its steps are said, finished and noted as one in
   * the menu is (handle, putPart). Returns the job as `fn` left it: null once it has finished or stopped.
   */
  asIfOpen(unit: BenchUnit | null, job: BenchJob | null, fn: () => unknown): BenchJob | null {
    const wasUnit = this.unit;
    const wasJob = this.job;
    this.unit = unit;
    this.job = job;
    try {
      fn();
      return this.job;
    } finally {
      this.unit = wasUnit;
      this.job = wasJob;
    }
  }

  // A full service ----------------------------------------------------------

  /** The service Amy would do on this quad: its plan, or null where the bench can't (the barn find has to be got running first). */
  servicePlanFor(unit: BenchUnit): string[] {
    return this.stillFound(unit) || unit.engineOut ? [] : servicePlan(factsOf(unit));
  }

  /** The full service row: starts a full service, or carries on with the one already under way. */
  startService(): void {
    const unit = this.unit;
    const plan = this.servicePlanFor(needs(unit, 'the vehicle at the bench'));
    if (!unit || !plan.length) return;
    if (this.fromPit && !this.toolboxHere()) return; // a service wants the toolbox, even from down in the pit (#329)
    if (this.turning(unit)) {
      const why = offFirst(unit.label); // no job of a service has the mark (#2122)
      return this.game.hud.toast(`${why[0].toUpperCase()}${why.slice(1)}`);
    }
    if (!this.services.has(unit.id)) this.services.set(unit.id, new ServiceRun(unit.id, plan));
    this.beginNextService();
  }

  /** Starts the next job of the full service, or says what is stopping it. */
  beginNextService(): void {
    const run = this.services.get(needs(this.unit, 'the vehicle at the bench').id);
    const kind = run?.next;
    if (!kind) return;
    if (!this.canBegin(kind, this.unit)) {
      this.game.hud.toast(!this.partOk(kind) ? `The service wants ${PARTS[needs(this.partFor(kind), 'the part it wants').part].one} and there is none on the shelf: order one from the parts rack` : `The ${JOBS[kind].name.toLowerCase()} can't be done on this one`);
      this.render();
      return;
    }
    const why = this.toolsWhyNot(kind);
    if (why) {
      this.game.hud.toast(why, 3);
      this.render();
      return;
    }
    this.begin(kind, true);
    if (this.job) {
      this.job.service = true;
      this.render();
    }
  }

  /** A job from a full service is finished: tick it off, and either start the next or finish the service. */
  serviceStepDone(unit: BenchUnit, kind: string, botched: boolean): void {
    const run = this.services.get(unit.id);
    if (!run) return;
    run.record(kind, botched);
    if (!run.finished) {
      this.beginNextService();
      return;
    }
    this.services.delete(unit.id);
    const took = applyServiceReward(unit.engine, unit.spec.roughnessRange?.[0], run, this.serviceParams);
    this.game.hud.toast(run.clean ? (took > 0 ? 'Full service done: it runs noticeably smoother' : 'Full service done: it was already running as sweetly as it can') : 'Full service done, though not everything was done well', 4);
    this.game.notebook.note(unit, { kind: 'job', job: 'service', botched: !run.clean }, { by: 'you' });
    this.say(run.clean ? 'serviceDone' : 'botched');
  }

  /** Reacts to what a tap, hold or release did. */
  handle(events: JobEvent[], inspected?: boolean): void {
    const kind = this.job?.kind;
    const faults = (): BenchUnit['quad']['faults'] => needs(this.unit, 'the vehicle at the bench').quad.faults;
    if (inspected && PART_OF_JOB[String(kind)]) {
      this.takePart(needs(this.unit, 'the vehicle at the bench'));
    } else if (inspected && kind !== undefined && kind in SHED_JOBS) {
      this.game.hud.toast(`${kind === 'pressures' ? '' : 'Looking it over: '}${shedLook(kind, faults(), needs(this.unit, 'the vehicle at the bench').quad.tyres)}`);
    } else if (inspected && kind === 'plasticTie') {
      this.game.hud.toast(`Looking it over: ${plasticLook(faults())}`);
    } else if (inspected && kind === 'crash') {
      this.game.hud.toast(`Looking it over: ${crashLook(faults())}`);
    } else if (inspected && kind === 'clutch') {
      this.game.hud.toast(`The plates: ${clutchLook(faults())}`);
    } else if (inspected && kind === 'boot') {
      this.game.hud.toast(`The spray: ${bootLook(faults())}`);
    } else if (inspected && kind === 'exhaustJoint') {
      this.game.hud.toast(`The rag: ${exhaustJointLook(faults())}`);
    } else if (inspected && kind === 'newBelt') {
      this.game.hud.toast(`The old belt: ${beltLook(faults())}`);
    } else if (inspected && kind === 'cable') {
      this.game.hud.toast(`The throttle: ${cableLook(needs(this.job, 'the job'))}`);
    } else if (inspected && kind === 'valves') {
      this.game.hud.toast(`The feeler gauge goes in ${valvesLook(faults())}`);
    }
    for (const e of events) {
      if (e.type === 'noPart') this.game.hud.toast(`No ${PARTS[String(e.part)].one} left on the shelf: order one from the parts rack`);
      else if (e.type === 'flaw') this.say('flaw');
      else if (e.type === 'step') this.say('step');
      else if (e.type === 'done') {
        const job = needs(this.job, 'the job done');
        const unit = needs(this.unit, 'the vehicle at the bench');
        const said = finishJob(job, { engine: unit.engine, faults: unit.quad.faults, fuel: unit.quad.fuel, tyres: unit.quad.tyres, sump: unit.quad.sump, filter: unit.quad.filter, spotlamps: unit.quad.spotlamps, snorkel: unit.quad.snorkel, snowBlade: unit.quad.snowBlade, motWear: unit.quad.motWear, pullEngine: () => this.pullEngine(unit), fitEngine: (fit) => this.fitEngine(unit, fit), batteryOut: () => this.game.power.batteryOut(unit), batteryIn: () => this.game.power.batteryIn(unit), best: unit.spec?.roughnessRange?.[0], tapStarter: () => this.game.stickyStarter.tap(unit), pod: this.podHands(unit) }, this.params);
        const strips = job.kind === 'plugTyre' ? this.game.spares?.count?.('strip') : null; // how many the kit has left (#1459)
        this.game.hud.toast(strips == null ? said : `${said} (${strips} ${strips === 1 ? PARTS.strip.one : PARTS.strip.many} left in the kit)`);
        if (job.kind === 'plugTyre' || job.kind === 'tyre') unit.quad.physics?.applyParams?.(); // the tyre pumped up rides as it should (#1459)
        if (!job.service) this.say(job.kind === 'bore' ? (job.botched ? 'boreBotched' : 'boreDone') : job.kind === 'snorkel' ? (needs(unit.quad.snorkel, 'the snorkel').seal < 1 ? 'snorkelBotched' : 'snorkelDone') : job.kind === 'snowBlade' ? (needs(unit.quad.snowBlade, 'the snow blade').sloppy ? 'snowBladeBotched' : 'snowBladeDone') : job.botched ? 'botched' : 'done');
        if (job.kind === 'silencerOff' || job.kind === 'silencerOn') for (const c of this.game.companions ?? []) c.voice.onTinker?.(job.kind); // their lines about it (#1615)
        if (this.stillFound(unit)) this.foundJobDone(unit, job.kind);
        this.game.notebook.note(unit, { kind: 'job', job: job.kind, botched: job.botched }, { by: 'you' });
        this.job = null;
        this.game.girlBenchFinished(job);
        this.game.farmJobs.serviceJobNoted(unit, job.kind, job.botched);
        if (job.service) this.serviceStepDone(unit, job.kind, job.botched);
      }
    }
    if (this.laid) this.pickUpLaid();
    if (events.length) this.render();
  }

  // The part you take off ---------------------------------------------------

  /** The old parts laid on the bench, in your pocket and in the scrap bin (#2190); made on first asking for a bench a test stands in. */
  get old(): OldParts {
    return (this.oldParts ??= new OldParts({ ...DEFAULT_OLD_PART_PARAMS }));
  }

  /**
   * The look step of a job that hands you its old part (heldPart.js PART_OF_JOB): it is held up in front of you as its reading says, in
   * place of a toast, and a girl near you leans in to see it and says what she makes of it. The plug's reading goes in the notebook.
   */
  takePart(unit: BenchUnit): void {
    const reading = needs(partReading(needs(this.job, 'the job').kind, { engine: unit.engine, faults: unit.quad.faults, filter: unit.quad.filter }, this.params), 'the old part');
    this.holdUp(reading, unit.id);
    if (reading.part === 'plug') this.game.notebook.note(unit, { kind: 'plug', reading: reading.kind }, { by: 'you' });
  }

  /** Holds `reading`'s part up in front of you, and the girls near you are told. */
  holdUp(reading: PartReading, key = ''): void {
    this.held = new HeldPart(reading);
    this.row = 0;
    this.clearPart();
    const camera = this.game.camera;
    this.hidden = camera.children.filter((o) => o.visible);
    for (const o of this.hidden) o.visible = false; // whatever else you carry is out of the way while you look at it
    const model = (this.parts ??= new PartShelf()).take(reading); // (a stand-in bench in a test has none made)
    this.partModel = model;
    camera.add(model);
    holdInView(model, `${reading.part}Part`); // what you'd hold it by just out of shot (heldView.ts)
    camera.updateMatrixWorld(true);
    this.game.notice('part', model.getWorldPosition(new THREE.Vector3()), { key });
    for (const c of this.game.companions) c.voice.onPart?.(reading.part, reading.kind);
  }

  /**
   * The console's and the panel's `part` (to look at one by eye): holds up `part` with reading `kind` (its worst when not given) as the
   * bench's look step does, with no job behind it; `part` 'down' puts it away. Returns what it did.
   */
  debugHoldPart(part: string, kind?: string): string {
    if (this.job && !this.held) throw new Error('step away from the bench first: a job is under way');
    if (part === 'down') {
      if (!this.held) return 'You are not holding a part up';
      this.putPart('back');
      return 'Put away';
    }
    const kinds = PART_READINGS[part];
    if (!kinds) throw new Error(`no part "${part}": there are ${Object.keys(PART_READINGS).join(', ')}`);
    const k = kind ?? kinds[kinds.length - 1];
    if (!kinds.includes(k)) throw new Error(`the ${PART_NAMES[part]} reads ${kinds.join(', ')}`);
    if (this.held) this.putPart('back');
    const CLOG: Record<string, number | undefined> = { clean: 0, dusty: 0.3, caked: 0.85 };
    this.holdUp({ part, kind: k, gap: PLUG_GAP[k], clog: CLOG[k], hang: CHAIN_HANG[k], dry: false });
    if (this.unit) this.render();
    return `Holding up the ${PART_NAMES[part]}, ${k}${this.unit ? '' : ' (part down to put it away)'}`;
  }

  /**
   * Puts the part in your hands down: 'bench' lays it on the bench top and the job carries on with the new part; 'back' puts it back in
   * as it was and the job stops there, with nothing used from the shelf and nothing put right.
   */
  putPart(choice: string, pocket = false): void {
    const held = this.held;
    const done = held?.put(choice);
    if (!held || !done) return;
    this.held = null;
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    this.game.audioHub?.useCue?.('putDown');
    const carry = needs(CARRY_ON[held.part], `how the ${held.part} carries on`);
    if (done.carryOn && carry.bench) {
      this.layOnBench(held.part); // where the job lays it (the filter until it goes back in); in the yard the hand job host clears it
      // An old part the job replaces (#2190) is kept after: on the bench, drawn by the scrap bin once the job is past it, until it is picked
      // up or thrown in the bin; in the yard, in your pocket.
      if (!carry.refit && pocket) this.old.pocketIt(held.reading);
      else if (!carry.refit) this.old.lay(held.reading);
    } else if (done.carryOn) this.clearPart(); // the chain goes straight back on the sprocket
    else {
      this.clearPart();
      if (this.job) this.game.hud.toast(`The ${PART_NAMES[held.part]} went back in as it was`);
      this.job = null;
    }
    if (this.unit) this.render();
  }

  /** The part's model, lying on the bench top beside the toolbox until you step away. */
  layOnBench(part: string): void {
    const m = this.partModel;
    if (!m) return;
    const b = this.game.world.layout.bench;
    const yaw = b.yaw ?? 0;
    const along = b.length * 0.3;
    m.removeFromParent();
    turnPart(m, 0);
    m.position.set(b.x + Math.cos(yaw) * along, this.game.world.heightAt(b.x, b.z) + b.height + 0.01, b.z - Math.sin(yaw) * along);
    if (part === 'plug' || part === 'piston') m.rotation.set(0, yaw, Math.PI / 2); // on its side
    else m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ'); // flat
    const LIFT: Record<string, number | undefined> = { plug: 0.009, piston: 0.033, filter: 0.02, chain: 0.004 };
    m.position.y += LIFT[part] ?? NaN; // (every part that is laid down has its own)
    this.game.scene.add(m);
    this.laid = part;
  }

  /** A part lying on the bench that the job puts back (the filter at its refit step) goes from the bench once that step is done. */
  pickUpLaid(): void {
    const refit = CARRY_ON[String(this.laid)]?.refit;
    if (!refit || this.held) return;
    const at = this.job?.def.steps.findIndex((s) => s.id === refit) ?? -1;
    if (!this.job || at < 0 || this.job.done || this.job.index > at) this.clearPart();
  }

  clearPart(): void {
    this.partModel?.removeFromParent();
    this.partModel = null;
    this.laid = null;
  }

  /** A job on the barn find is finished: the girls say something about the tarp coming off. */
  foundJobDone(unit: BenchUnit, kind: string): void {
    this.findOf(unit).finish(kind);
    if (kind === 'tarp') for (const c of this.game.companions) c.voice.onBench?.('tarp');
  }

  /** The menu's rows in order (benchMenu.js): the full service at the top, each group's jobs, then the other vehicle at the bench. */
  rowsFor(unit: BenchUnit): MenuRow[] {
    return menuRows({ kinds: this.kindsFor(unit), service: this.servicePlanFor(unit).length > 0, other: !!this.otherUnit(unit), guide: !!this.manual });
  }

  /** Picks row `i`, and shows its group (the full service and the other-vehicle rows keep the group already shown). */
  pick(i: number, rows: MenuRow[] = this.rowsFor(needs(this.unit, 'the vehicle at the bench'))): void {
    this.row = Math.max(0, Math.min(i, rows.length - 1));
    this.group = shownGroup(rows, this.row, this.group);
  }

  /** E on the picked row. */
  pressRow(row: MenuRow | undefined): void {
    if (!row) return;
    if (row.kind) this.begin(row.kind);
    else if (row.service) this.startService();
    else if (row.other) this.show(needs(this.otherUnit(), 'the other vehicle'));
    else if (row.guide) {
      const manual = needs(this.manual, 'the workshop manual');
      manual.setGuide(!manual.guide);
      this.game.audioHub?.useCue?.('latch');
      this.render();
    }
  }

  /** The pointer over a row (`data-row`) picks it and a click acts as E does. A group's tab (`data-group`) changes the group on a click only, so
   *  moving the mouse down across the tabs from the full service to a job never swaps the list out from under it. */
  point(target: EventTarget | MenuTarget | null, click = false): void {
    if (!this.unit) return;
    // (the menu's own elements: anything else under the pointer, text included, is no row)
    const rowEl = isMenuTarget(target) ? target.closest('[data-row]') : null;
    const tabEl = isMenuTarget(target) ? target.closest('[data-group]') : null;
    if (this.held && rowEl) {
      const i = Number(rowEl.dataset.row);
      if (i !== this.row) {
        this.row = i;
        this.render();
      }
      if (click) this.putPart(PUT_CHOICES[i]);
      return;
    }
    if (this.job) return;
    const rows = this.rowsFor(this.unit);
    if (tabEl) {
      if (!click) return;
      const to = pointAtGroup(rows, String(tabEl.dataset.group));
      if (to && (to.row !== this.row || to.group !== this.group)) {
        this.row = to.row;
        this.group = to.group;
        this.render();
      }
      return;
    }
    if (!rowEl) return;
    const i = Number(rowEl.dataset.row);
    if (i !== this.row) {
      this.pick(i, rows);
      this.render();
    }
    if (click) this.pressRow(rows[i]);
  }

  /** Keys while it's open: W and S (or up and down) pick a row, left and right jump a group, E starts it and does the steps, B steps away. */
  handleInput(input: Pick<Input, 'takeWheelSteps' | 'wasPressed' | 'isDown'>): void {
    if (!this.unit) return;
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) {
      this.close();
      return;
    }
    if (this.held) {
      const step = (input.wasPressed('KeyS') || input.wasPressed('ArrowDown') ? 1 : 0) - (input.wasPressed('KeyW') || input.wasPressed('ArrowUp') ? 1 : 0);
      if (step) {
        this.row = (this.row + step + PUT_CHOICES.length) % PUT_CHOICES.length;
        this.render();
      }
      if (input.wasPressed('KeyE')) this.putPart(PUT_CHOICES[this.row]);
      return;
    }
    const job = this.job;
    if (!job) {
      const rows = this.rowsFor(this.unit);
      const across = (input.wasPressed('ArrowRight') ? 1 : 0) - (input.wasPressed('ArrowLeft') ? 1 : 0);
      if (across) {
        const to = stepGroup(rows, this.row, this.group, across);
        this.row = to.row;
        this.group = to.group;
        this.render();
      }
      const step = (input.wasPressed('KeyS') || input.wasPressed('ArrowDown') ? 1 : 0) - (input.wasPressed('KeyW') || input.wasPressed('ArrowUp') ? 1 : 0);
      if (step) {
        this.pick(stepRow(rows, this.row, step), rows);
        this.render();
      }
      if (input.wasPressed('KeyE')) this.pressRow(rows[Math.min(this.row, rows.length - 1)]);
      return;
    }
    const turn = (input.wasPressed('ArrowRight') ? 1 : 0) - (input.wasPressed('ArrowLeft') ? 1 : 0);
    if (turn && this.manual?.turn(turn)) this.render(); // the manual open beside the card: the arrows turn its page (#221)
    const step = job.stepNow;
    if (step.kind === 'press' && input.wasPressed('KeyE')) this.handle(job.press(), step.inspect);
    else if (step.kind === 'hold') {
      if (input.wasPressed('KeyE')) job.startHold();
      if (job.holding && input.isDown('KeyE')) this.handle(job.update(this.dt));
      else if (job.holding) this.handle(job.releaseHold());
      this.paintHold();
    }
  }

  update(dt: number): void {
    this.dt = dt;
    const hand = this.hand;
    if (hand) {
      // a job by hand (a stand-in bench in a test has none)
      if (this.game.guard) this.game.guard.run('updateHandJob', () => hand.update(dt));
      else hand.update(dt);
    }
    this.manual?.update(); // its page at the side of the screen on a job by hand, when the book is open at it
    this.scrap?.update(); // G with an old part in your hands, and the old parts drawn where they are (#2190)
    if (this.held) {
      this.held.update(dt);
      if (this.partModel) turnPart(this.partModel, this.held.turn);
    }
    const unit = this.unit;
    if (!unit) return;
    // The menu stays open on a running engine, its rows without the mark greyed; a job on the card without it stops, as before (#2122).
    const runningStops = unit.engine.isRunning && !!this.job && !withEngineRunning(this.job.kind);
    if (runningStops || unit.quad.speed > 1 || this.game.player.isRiding) {
      this.close();
      this.game.hud.toast('Bench work stopped');
    }
  }

  // DOM ------------------------------------------------------------------

  build(): void {
    const el = document.createElement('div');
    el.className = 'bench';
    el.style.display = 'none';
    el.innerHTML = '<div class="bn-manual"></div><div class="bn-card"><div class="bn-title"></div><div class="bn-body"></div><div class="bn-hold"><div class="bn-window"></div><div class="bn-fill"></div></div><div class="bn-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.titleEl = elementIn(el, '.bn-title');
    this.bodyEl = elementIn(el, '.bn-body');
    this.holdEl = elementIn(el, '.bn-hold');
    this.fillEl = elementIn(el, '.bn-fill');
    this.windowEl = elementIn(el, '.bn-window');
    this.keysEl = elementIn(el, '.bn-keys');
    this.manualEl = elementIn(el, '.bn-manual'); // the manual's open page, beside the card while a job is under way (#221)
    this.bodyEl.addEventListener('mouseover', (e) => this.point(e.target));
    this.bodyEl.addEventListener('click', (e) => this.point(e.target, true));
  }

  /** The top row of the menu, outside the groups: the full service, with how far it has got. */
  serviceRow(unit: BenchUnit, i: number): string {
    const plan = this.servicePlanFor(unit);
    const run = this.services.get(unit.id);
    const list = plan.map((k, n) => (run && n < run.results.length ? `✓ ${JOBS[k].name}` : JOBS[k].name)).join(', ');
    const off = this.turning(unit) ? ` (${offFirst(unit.label)})` : ''; // greyed with the engine running, as its jobs are (#2122)
    return `<div class="bn-row bn-service${off ? ' off' : ''}${this.row === i ? ' picked' : ''}" data-row="${i}">${run ? 'Carry on with the full service' : 'Full service'}${off}<div class="bn-sub">${list}</div></div>`;
  }

  /** What a job's row says after its name: why it can't be done now, what it is short of, or that it is done. */
  noteFor(k: string, unit: BenchUnit, ok: boolean): string {
    if (this.turning(unit) && !withEngineRunning(k)) return ` (${offFirst(unit.label)})`; // running, only the jobs with the mark (#2122)
    const off = silencerOffWhy(k, unit.engine);
    if (off) return ` (${off[0].toLowerCase()}${off.slice(1)})`;
    if (isKitYardKind(k)) {
      const why = kitWhyNot(k, unit, this.game.podRack); // the pod on another vehicle (#1615)
      return why ? ` (${why[0].toLowerCase()}${why.slice(1)})` : '';
    }
    if (ENGINE_JOB_KINDS.includes(k)) {
      const why = this.engineWhyNot(k, unit); // (running, it said so above)
      return why ? ` (${why})` : '';
    }
    if (k in SHED_JOBS) {
      const why = this.shedWhyNot(k, unit);
      return why ? ` (${why})` : '';
    }
    const find = this.stillFound(unit) ? unit.barnFind : null;
    if (find) return find.isDone(k) ? ' ✓' : ok ? '' : k === 'chargeOn' ? (find.tarpOff ? ' (empty your hands first)' : ' (take the tarp off first)') : k === 'chargeOff' ? ' (carry its battery here first)' : ' (take the tarp off first)';
    if (!this.partOk(k, unit)) {
      const need = needs(this.partFor(k, unit), 'the part it is short of'); // (a job with no part is never short)
      return k === 'newTyres' ? ` (needs ${need.count} ${need.count === 1 ? PARTS[need.part].one : PARTS[need.part].many} from the tyre rack)` : ` (no ${PARTS[need.part].one} on the shelf)`;
    }
    if (ok) return '';
    return k === 'chargeOn' ? (unit.engine.params.noStarter ? ' (no battery to take out)' : ' (empty your hands first)') : k === 'chargeOff' ? ' (carry its battery here first)' : k === 'newTyres' ? ' (the tread is fine)' : k === 'plasticTie' ? (unit.quad.faults.plasticPieces.length ? ' (nothing is cracked)' : ' (quads only)') : k === 'sump' ? ' (petrol four-strokes only)' : k === 'coolant' ? ' (water-cooled only)' : k === 'electrics' ? ' (the Tor and the Crag only)' : k === 'snorkel' ? (needs(unit.quad.snorkel, 'the snorkel').fitted ? ' ✓ fitted' : ' (Moorlands only)') : k === 'snowBlade' ? ' (the RB300 only)' : k === 'spotlamps' ? (needs(unit.quad.spotlamps, 'the spotlamps').fitted ? ' ✓ fitted' : ' (quads and the Tor and the Crag only)') : k === 'bore' ? (unit.engine.bore ? ' ✓ fitted' : ' (yellow only)') : k === 'newBelt' ? ' (belt-driven only)' : k === 'chain' ? ' (chain-driven quads only)' : k === 'valves' ? ' (two-strokes have none)' : k === 'topEnd' ? (unit.engine.params.strokes === 2 ? ' (nothing wrong with it)' : ' (two-strokes only)') : ' (two-strokes only)';
  }

  /** The menu: the full service on top, the four groups as tabs with the shown group's jobs under them, then the other vehicle at the bench. */
  renderMenu(unit: BenchUnit): void {
    const rows = this.rowsFor(unit);
    this.row = Math.max(0, Math.min(this.row, rows.length - 1));
    this.group = shownGroup(rows, this.row, this.group);
    const count = (id: string): number => rows.filter((r) => r.group === id).length;
    const tabs = JOB_GROUPS.map((g) => `<div class="bn-tab${g.id === this.group ? ' now' : ''}${count(g.id) ? '' : ' off'}" data-group="${g.id}">${g.name}</div>`).join('');
    const other = rows.some((r) => r.other) ? this.otherUnit(unit) : null;
    let html = rows[0]?.service ? this.serviceRow(unit, 0) : '';
    html += `<div class="bn-tabs">${tabs}</div><div class="bn-jobs">`;
    rows.forEach((r, i) => {
      if (r.group !== this.group) return;
      const kind = String(r.kind); // (a row in a group is a job's)
      const ok = this.canBegin(kind, unit);
      html += `<div class="bn-row${ok ? '' : ' off'}${this.row === i ? ' picked' : ''}" data-row="${i}">${JOBS[kind].name}${this.noteFor(kind, unit, ok)}</div>`;
    });
    html += '</div>';
    const o = rows.findIndex((r) => r.other);
    if (other) html += `<div class="bn-row${this.row === o ? ' picked' : ''}" data-row="${o}">Work on the ${other.label} instead<div class="bn-sub">It is also at the bench</div></div>`;
    const gi = rows.findIndex((r) => r.guide);
    const guide = gi >= 0 && needs(this.manual, 'the workshop manual').guide; // (the row is only there with the manual)
    if (gi >= 0) html += `<div class="bn-row bn-guide${this.row === gi ? ' picked' : ''}" data-row="${gi}">Steps on the card: ${guide ? 'on' : 'off'}<div class="bn-sub">${guide ? 'Off, the workshop manual is the only place they are' : 'Read them in the workshop manual open beside the card'}</div></div>`;
    this.bodyEl.innerHTML = html;
    this.keysEl.textContent = keysIn('[W] [S] pick a job   ·   ← → another group   ·   [E] start it   ·   [B] step away', 'menu');
    this.bodyEl.querySelector('.picked')?.scrollIntoView?.({ block: 'nearest' }); // the list scrolls on a short screen, so W and S reach every row
  }

  /** The hold meter: the fill climbs, and where a window is, the green band is where to let go. */
  paintHold(): void {
    const job = this.job;
    if (!job) return;
    this.fillEl.style.width = `${Math.round(job.progress * 100)}%`;
  }

  render(): void {
    const unit = this.unit;
    if (!unit) return;
    this.titleEl.textContent = `Workbench   ·   ${unit.name}`;
    this.el.classList.toggle('holding', !!this.held); // the card moves aside so the part you hold up is in view
    const job = this.job;
    if (this.manualEl) this.manualEl.style.display = job && this.manual && !this.held ? 'block' : 'none';
    if (!job) {
      this.holdEl.style.display = 'none';
      this.renderMenu(unit);
      return;
    }
    const held = this.held;
    if (held) {
      this.holdEl.style.display = 'none';
      this.bodyEl.innerHTML = PUT_CHOICES.map((c, i) => `<div class="bn-row${this.row === i ? ' picked' : ''}" data-row="${i}">${putText(c, held.part)}</div>`).join('');
      this.keysEl.textContent = keysIn('[W] [S] pick   ·   [E] do it   ·   [B] step away', 'menu');
      return;
    }
    const run = job.service ? this.services.get(unit.id) : null;
    if (run) this.titleEl.textContent = `Workbench   ·   ${unit.name}   ·   Service ${run.results.length + 1} of ${run.kinds.length}`;
    if (this.manual) {
      this.manual.benchPage(this.manualEl);
      this.manualEl.classList.toggle('older', !!this.manual.chapter.older);
    }
    // With the steps on the card turned off (#221), the card says only how far through it is: the steps are in the manual beside it.
    if (this.manual && !this.manual.guide) this.bodyEl.innerHTML = `<div class="bn-step now"><span class="bn-text">${job.def.name}: step ${job.index + 1} of ${job.def.steps.length}</span></div><div class="bn-sub">${this.manual.openAtJob(unit, job.kind) ? 'The workshop manual is open at it' : 'Turn the workshop manual to it with ← →'}</div>`;
    else this.bodyEl.innerHTML = job.def.steps
      .map((s, i) => {
        const tool = stepTool(s); // the tool slot: which tool the step needs, crossed through when none is to hand (#517)
        const away = tool && this.game.toolBoard && !this.game.toolBoard.toHand(tool);
        return `<div class="bn-step ${i < job.index ? 'done' : i === job.index ? 'now' : ''}"><span class="bn-text">${i < job.index ? '✓' : i + 1}  ${s.text}</span>${tool ? `<span class="bn-tool${away ? ' away' : ''}">${tool}</span>` : ''}</div>`;
      })
      .join('');
    const s = job.stepNow;
    this.holdEl.style.display = s.kind === 'hold' ? 'block' : 'none';
    if (s.kind === 'hold') {
      const end = job.limitSeconds || job.needSeconds;
      this.windowEl.style.display = s.limit ? 'block' : 'none';
      this.windowEl.style.left = `${Math.round((job.needSeconds / end) * 100)}%`;
      this.windowEl.style.width = `${100 - Math.round((job.needSeconds / end) * 100)}%`;
      this.fillEl.style.width = '0%';
    }
    const turn = this.manual ? '   ·   ← → turn the manual' : '';
    this.keysEl.textContent = keysIn((s.kind === 'press' ? '[E] do it' : s.limit ? 'Hold [E], and let go in the green' : 'Hold [E] until it is done') + turn + '   ·   [B] step away', 'menu');
  }
}
