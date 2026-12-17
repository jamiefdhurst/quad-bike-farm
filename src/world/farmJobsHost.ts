// The farm jobs on the barn door's board in the running game: ticking one off (and the toast, the board's redraw and the achievement that go
// with it), the muck job's fork, spread and debug buttons, the log and silage jobs' finishes, the service job and the girls' remarks about a
// job (world/farmJobs.js, workshop/service.ts, npc/farmJobLines.ts). game.js builds this as `this.farmJobs`; the board, the muck and the
// service job themselves stay on the game for the rest of the code to read.

import { createRandom } from '../core/random.ts';
import { jobFieldLabel } from './jobFields.ts';
import { shortName } from '../workshop/logbook.ts';
import { ServiceJob, pickServiceJob, serviceChalk, servicePlan, factsOf, stateOf, type ServiceUnit } from '../workshop/service.ts';
import { SnowJob, snowJobCells, snowJobWanted, type Heap, type JobBoard, type JobBoardParams, type JobDefs, type MuckLoad, type MuckParams } from './farmJobs.ts';

const SNOW_DONE_REACH = 40; // metres from you a girl may be to say her line when the snow job is done
const SNOW_DONE_GAP_MS = 3000; // the second girl's line after the first's

type Pos = { x: number, y: number, z: number };
type Placed = { model: { position: Pos } };

/** A girl as the jobs' remarks read her. */
interface JobGirl {
  availability(): { canRemark: boolean };
  root: { position: { distanceTo(at: Pos): number } };
  voice: { say(key: string, o?: { force: boolean }): void };
}

/** The game, as the jobs read it: everything here is made by the time a job is ticked, forked or set up (farm/jobsHost.ts). */
export interface FarmJobsGame {
  seed: number;
  jobBoard: JobBoard;
  jobBoardView: { refresh(): void };
  jobBoardParams: JobBoardParams;
  jobDefs: JobDefs;
  hud: { toast(text: string, seconds?: number): void };
  achievements: { note(what: string): void };
  companions: JobGirl[];
  player: { isRiding: boolean, position: Pos };
  heldLoad(): unknown;
  tipTrailer: Placed & {
    model: { rotation: { y: number } };
    motion: { x: number, z: number };
    wood: { count: number };
    bed: { tip: number, p: { slideAt: number } };
    signedSpeed: number;
  };
  world: {
    layout: { muckHeap?: Heap | null, jobFields?: { muck?: unknown } | null } & Parameters<typeof jobFieldLabel>[0]
      & { yard: Parameters<typeof snowJobCells>[1], road: Parameters<typeof snowJobCells>[2] };
    fields: { stubbleAt(x: number, z: number): number, areaOf(x: number, z: number): unknown };
  };
  muck: MuckLoad;
  muckParams: MuckParams;
  muckView: { setLoad(load: number): void, lay(x: number, z: number, size?: number): void, clear(): void };
  logStack?: { jobComplete: boolean, full: boolean, count: number, add(): void } | null;
  stackView: { set(count: number): void };
  siloRect?: unknown;
  baleRig: { yard: { countIn(rect: unknown): number }, tractor?: Placed | null };
  spikeParams: { balesNeeded: number };
  bigs: { unitOf(kind: string): { quad: Placed } | null | undefined };
  weather: { cover: number };
  snowClear?: (Parameters<typeof snowJobCells>[0] & SnowJob['grid']) | null;
  snowJob?: SnowJob | null;
  units: Array<ServiceUnit & { id: string, name: string, barnFind?: unknown, engine: unknown, quad: { faults: unknown } }>;
  bench?: { serviceParams?: Parameters<typeof pickServiceJob>[2] } | null;
  serviceJob?: ServiceJob | null;
}

export class FarmJobsHost {
  declare g: FarmJobsGame;
  declare muckWrongCool: number;

  constructor(game: FarmJobsGame) {
    this.g = game;
    this.muckWrongCool = 0; // seconds before the "not here" toast can come again
  }

  /** Ticks a job off the board if it is on today: a toast, the board redrawn and `boardCleared` if that was the last. False if it wasn't on it. */
  tickOff(id: string, message: string, seconds = 3): boolean {
    const g = this.g;
    if (!g.jobBoard.complete(id)) return false;
    g.hud.toast(message, seconds);
    g.jobBoardView.refresh();
    if (g.jobBoard.cleared) g.achievements.note('boardCleared');
    return true;
  }

  /** One girl, the nearest who is free to remark (or the other one), says a line about the job. */
  say(key: string, other = false, at: Pos = this.g.tipTrailer.model.position): void {
    const ranked = this.g.companions
      .filter((c) => c.availability().canRemark && c.root.position.distanceTo(at) < 30)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at));
    ranked[other ? ranked.length - 1 : 0]?.voice.say(key);
  }

  // The muck ----------------------------------------------------------------------

  canForkMuck(): boolean {
    const g = this.g;
    const m = g.tipTrailer.motion;
    return !g.heldLoad() && !g.tipTrailer.wood.count && g.muck.canFork(g.world.layout.muckHeap, m.x, m.z, g.tipTrailer.bed.tip) && !g.player.isRiding;
  }

  /** Holding E at the trailer by the heap: fork muck in, the girls remark as the job starts and as the tub fills. */
  forkMuck(dt: number): boolean {
    if (!this.canForkMuck()) return false;
    for (const e of this.g.muck.fork(dt)) {
      if (e.type === 'start') this.say('muckStart');
      else if (e.type === 'full') this.say('muckFull', true);
    }
    this.g.muckView.setLoad(this.g.muck.load);
    return true;
  }

  /** The muck in the tub and what it leaves: patches behind the tub on the stubble (world/farmJobs.js). */
  updateMuck(dt: number): void {
    const g = this.g;
    const t = g.tipTrailer;
    this.muckWrongCool = Math.max(0, this.muckWrongCool - dt);
    const yaw = t.model.rotation.y;
    // Muck leaves over the tailgate, a little behind the axle.
    const x = t.motion.x - Math.sin(yaw) * 1.2;
    const z = t.motion.z - Math.cos(yaw) * 1.2;
    // On the new farm the muck goes on the field the job names (Long Piece), not on any stubble.
    const muckField = g.world.layout.jobFields?.muck;
    const onStubble = g.world.fields.stubbleAt(x, z) > 0.5 && (!muckField || g.world.fields.areaOf(x, z) === muckField);
    const events = g.muck.update(dt, { x, z, speed: Math.abs(t.signedSpeed), tip: t.bed.tip, slideAt: t.bed.p.slideAt, onStubble });
    for (const e of events) {
      if (e.type === 'patch') g.muckView.lay(e.x, e.z);
      else if (e.type === 'pile') {
        g.muckView.lay(e.x, e.z, 1.3);
        g.hud.toast('The lot slid out in a heap', 2);
      } else if (e.type === 'wrong') {
        g.muckView.lay(e.x, e.z, 0.5);
        if (this.muckWrongCool <= 0) {
          g.hud.toast(muckField ? `Spread it on the stubble in ${jobFieldLabel(g.world.layout, 'muck')}, not here` : 'Spread it on the stubble, not here', 2);
          this.muckWrongCool = 6;
        }
      } else if (e.type === 'done') this.finishMuck();
    }
    if (events.length) g.muckView.setLoad(g.muck.load);
  }

  /** Debug panel and console: set how full the tub is. */
  debugSetMuck(load: number): void {
    const g = this.g;
    g.muck.load = Math.max(0, Math.min(1, load));
    g.muck.started = g.muck.load > 0;
    g.muckView.setLoad(g.muck.load);
  }

  debugFillMuck(): void {
    this.debugSetMuck(1);
    this.g.hud.toast('The tub is full of muck: tip it a little and drive slowly over the stubble', 3);
  }

  debugFinishMuck(): void {
    const m = this.g.muck;
    m.done = true;
    m.laid = Math.max(m.laid, this.g.muckParams.patchesNeeded);
    this.finishMuck();
  }

  debugResetMuck(): void {
    this.g.muck.reset();
    this.g.muckView.setLoad(0);
    this.g.muckView.clear();
  }

  /** The strip is down: tick it off the board. */
  finishMuck(): void {
    this.g.achievements.note('muckSpread');
    this.tickOff('muck', 'Muck spread. Ticked off the board on the barn door');
    this.say('muckDone');
  }

  // The logs and the silage ---------------------------------------------------------

  finishLogs(): void {
    this.tickOff('logs', 'Logs stacked. Ticked off the board on the barn door');
  }

  debugFinishLogs(): void {
    const g = this.g;
    if (!g.logStack) return;
    while (!g.logStack.jobComplete && !g.logStack.full) g.logStack.add();
    g.stackView.set(g.logStack.count);
    if (g.jobBoard.has('logs')) this.finishLogs();
  }

  /** A bale has been left: if that brings the silage job's bales into the Dutch barn, tick it off. */
  baleSettled(): void {
    const g = this.g;
    if (!g.siloRect || !g.jobBoard.has('silage') || g.jobBoard.finished.has('silage')) return;
    if (g.baleRig.yard.countIn(g.siloRect) < g.spikeParams.balesNeeded) return;
    this.finishSilage();
  }

  finishSilage(): void {
    this.g.achievements.note('silageMoved');
    this.tickOff('silage', 'Silage in. Ticked off the board on the barn door');
    this.saySomethingAboutBale('silageDone');
  }

  /** One of the girls near the tractor with the bale spike says something about the bales (npc/farmJobLines.ts). */
  saySomethingAboutBale(key: string): void {
    const g = this.g;
    const tractor = g.baleRig?.tractor ?? g.bigs.unitOf('tractor')?.quad;
    if (!tractor) throw new TypeError('there is no tractor'); // as reading the position of none always did
    const at = tractor.model.position;
    const c = g.companions
      .filter((girl) => girl.availability().canRemark && girl.root.position.distanceTo(at) < 30)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at))[0];
    c?.voice.say(key);
  }

  debugFinishSilage(): void {
    if (this.g.bigs.unitOf('tractor')) this.finishSilage();
  }

  // Clearing the snow (#1346) ----------------------------------------------------------

  /** A day that starts under snow puts clearing the yard and the drive on the board, on top of the other jobs. */
  setUpSnowJob(): void {
    const g = this.g;
    g.snowJob = null;
    if (g.snowClear && snowJobWanted(g.weather.cover, g.jobBoardParams)) this.putUpSnowJob();
  }

  /** The job on the board, and what reads how much of the yard and the drive is cleared. */
  putUpSnowJob(): string | undefined {
    const g = this.g;
    if (!g.snowClear) return 'There is no snow grid on this farm';
    if (!g.snowJob) {
      const { yard, road } = g.world.layout;
      g.snowJob = new SnowJob({ grid: g.snowClear, cells: snowJobCells(g.snowClear, yard, road), params: g.jobBoardParams });
    }
    g.jobBoard.add('clearSnow', g.jobDefs.clearSnow);
    g.jobBoardView?.refresh();
  }

  /** Once a second while the job is on: enough of the yard and the drive cleared ticks it off. */
  updateSnowJob(dt: number): void {
    const g = this.g;
    if (!g.snowJob || g.jobBoard.finished.has('clearSnow')) return;
    if (g.snowJob.update(dt) === 'done') this.finishSnow();
  }

  /** Ticked off and paid, and a line from each girl near you: the nearer first, the other a moment after. */
  finishSnow(): void {
    const g = this.g;
    if (!this.tickOff('clearSnow', 'The yard and the drive are clear. Ticked off the board on the barn door')) return;
    const at = g.player.position;
    const near = g.companions
      .filter((c) => c.availability().canRemark && c.root.position.distanceTo(at) < SNOW_DONE_REACH)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at));
    near[0]?.voice.say('snowJobDone', { force: true });
    if (near[1]) setTimeout(() => near[1].voice.say('snowJobDone', { force: true }), SNOW_DONE_GAP_MS);
  }

  /** The debug panel and console: the share cleared now, read from the grid, and the job as it stands. */
  describeSnowJob(): string {
    const g = this.g;
    const j = g.snowJob;
    const state = g.jobBoard.finished.has('clearSnow') ? 'done' : g.jobBoard.has('clearSnow') ? 'on the board' : 'not today';
    if (!j) return `${state}; snow cover ${g.weather.cover.toFixed(2)}, goes up from ${g.jobBoardParams.snowJobFrom}`;
    return `${Math.round(j.read() * 100)}% of the yard and the drive cleared, ${Math.round(g.jobBoardParams.snowJobShare * 100)}% needed; ${state}`;
  }

  /** The debug panel and console: the job done now, as if the share had passed the line. */
  debugFinishSnow(): string | undefined {
    const g = this.g;
    if (!g.jobBoard.has('clearSnow')) return 'The snow job is not on the board';
    if (g.snowJob) g.snowJob.done = true;
    this.finishSnow();
  }

  // The service ------------------------------------------------------------------

  /** A quad in a bad way: a full or partial service goes on the board for the day, on top of the other jobs (workshop/service.ts). */
  setUpServiceJob(): void {
    const g = this.g;
    g.serviceJob = null;
    const quads = g.units
      .filter((u) => !u.barnFind && u.quad.faults && u.engine)
      .map((u) => ({ id: u.id, name: shortName(u.name), plan: servicePlan(factsOf(u)), state: stateOf(u) }));
    const pick = pickServiceJob(quads, createRandom(g.seed ^ 0x5e71), g.bench?.serviceParams);
    if (!pick) return;
    g.serviceJob = new ServiceJob(pick);
    g.jobBoard.add(`service:${pick.id}`, {
      chalk: serviceChalk(pick),
      hint: pick.full ? 'Do a full service at the bench: press S on the bench menu' : `At the bench: ${pick.kinds.join(', ')}`,
    });
  }

  /** A bench job is finished on a vehicle: it counts towards a service on the board. */
  serviceJobNoted(unit: { id: string }, kind: string, botched: boolean): void {
    const job = this.g.serviceJob;
    if (!job || !job.note(unit.id, kind, botched)) return;
    this.tickOff(`service:${job.id}`, 'Service done: ticked off the board', 4);
  }

  /** The debug panel and console: every step of the service on the board is done, clean, and the board ticks it off. */
  debugFinishService(): string | undefined {
    const job = this.g.serviceJob;
    if (!job) return 'There is no service job on the board';
    for (const kind of [...job.left]) this.serviceJobNoted({ id: job.id }, kind, false);
  }
}
