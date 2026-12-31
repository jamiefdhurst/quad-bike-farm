import { MowBlade, type MowGrid, type MowParams } from './mowing.ts';

// The ride-on mower at work, as the game meets it (#76): the lever on T, what the blade asks of the engine, the stripes it cuts, the grit it
// throws on hard ground, the seat switch and the job ticked off the board. It takes the game as `game` and what it draws with as `view`, so a
// test can stand in for both (tests/mowHost.test.js). The rules themselves are in mowing.js.

const DECK_AHEAD = 0.1; // metres from the chassis' origin to the middle of the deck

type XZ = { x: number; z: number };
/** The mower's chassis as the blade's work reads and sets it. */
export interface MowQuad {
  blade?: MowBlade | null; // null until the game gives the mower one
  engine: { isRunning: boolean };
  isTipped: boolean;
  yaw: number;
  position: XZ;
  forwardSpeed: number;
  pto: { governed: number };
  bladeDrive: number;
}
/** A unit of the game as the mowing reads it. */
export interface MowUnit { spec: { mower?: boolean }; quad: MowQuad }
/** What the mowing reads of the game. */
export interface MowGame {
  units: MowUnit[];
  jobBoard?: { has(id: string): boolean; complete(id: string): boolean } | null; // made after the host, so read when it is wanted
  farm: { day: number };
  hud: { toast(text: string, seconds?: number): unknown };
  audioHub: { useCue(name: string): unknown };
  handsFull?: unknown;
  farmJobs?: { say(key: string, both: boolean, at?: XZ): unknown } | null;
}

/** What draws the stripes (world/mowView.ts). */
export interface MowDrawing { update(dt: number, day: number): void; refresh(day: number): void }

export class MowHost {
  declare game: MowGame;
  declare grid: MowGrid;
  declare params: MowParams;
  declare surfaceAt: (x: number, z: number) => { grass: number };
  declare view: MowDrawing;
  declare gritCool: number;

  constructor(
    game: MowGame,
    { grid, params, surfaceAt, view }: { grid: MowGrid; params: MowParams; surfaceAt: (x: number, z: number) => { grass: number }; view: MowDrawing },
  ) {
    this.game = game;
    this.grid = grid;
    this.params = params;
    this.surfaceAt = surfaceAt;
    this.view = view;
    this.gritCool = 0; // seconds before a girl remarks on grit again
  }

  /** The ride-on mower (a spec with `mower: true`), if this farm has one. */
  get unit(): MowUnit | null {
    return this.game.units.find((u) => u.spec.mower) ?? null;
  }

  /** The mower's blade, made the first time it is wanted. */
  bladeOf(unit: MowUnit): MowBlade {
    return (unit.quad.blade ??= new MowBlade(this.params));
  }

  /** T on the mower: the blade lever back (on) or forward (off). It will only go on with the engine running. */
  toggleBlade(unit: MowUnit): unknown {
    const blade = this.bladeOf(unit);
    const running = unit.quad.engine.isRunning;
    const was = blade.engaged;
    blade.toggle(running);
    if (!running && !was) return this.game.hud.toast('The blade only turns with the engine running', 2);
    return this.game.audioHub.useCue('latch');
  }

  /** The blade at work: what it asks of the engine, the grass it cuts, the grit it throws, and the job. */
  update(dt: number, ridden: MowUnit | null | undefined, input: { wasPressed(code: string): boolean }): void {
    const game = this.game;
    this.view.update(dt, game.farm.day);
    const unit = this.unit;
    if (!unit) return;
    const q = unit.quad;
    const blade = this.bladeOf(unit);
    const riding = ridden === unit;
    if (riding && input.wasPressed('KeyT') && !q.isTipped && !game.handsFull) this.toggleBlade(unit);
    if (!riding && blade.engaged) blade.engaged = false; // the seat switch: leave the seat and the blade stops
    const day = game.farm.day;
    const fx = Math.sin(q.yaw);
    const fz = Math.cos(q.yaw);
    const cx = q.position.x + fx * DECK_AHEAD;
    const cz = q.position.z + fz * DECK_AHEAD;
    const ground = this.surfaceAt(cx, cz);
    const out = blade.update(dt, { running: q.engine.isRunning, speed: q.forwardSpeed, hard: ground.grass < 0.5, grass: this.grid.longnessUnder(cx, cz, q.yaw, day) });
    q.pto.governed = out.load; // a governed load: the engine holds its revs and works harder (#1400)
    q.bladeDrive = out.drive;
    // The job board and the farm jobs are made after this host, so they are read when wanted: missing, they throw, as reading them did. The checks
    // are written in place, not as a helper, so the smoke's coverage (whole functions, by bytes) doesn't count a function it never calls.
    if (out.cutting && this.grid.cut(cx, cz, q.yaw, out.width, day)) {
      if (!game.jobBoard) throw new TypeError('the mowing needs the job board');
      if (game.jobBoard.has('mow') && this.grid.done(day)) this.finish();
    }
    this.gritCool = Math.max(0, this.gritCool - dt);
    for (const e of out.events) {
      if (e.type !== 'grit') continue;
      game.audioHub.useCue('tap');
      if (this.gritCool <= 0 && riding) {
        if (!game.farmJobs) throw new TypeError('the mowing needs the farm jobs');
        game.farmJobs.say('mowGrit', false, q.position);
        this.gritCool = 40;
      }
    }
  }

  /** The lawns are cut enough: tick the job off, and the girls say so. */
  finish(): void {
    const game = this.game;
    if (!game.jobBoard) throw new TypeError('the mowing needs the job board');
    if (!game.jobBoard.complete('mow')) return;
    game.hud.toast('Lawns mown. Ticked off the board on the barn door', 3);
    if (!game.farmJobs) throw new TypeError('the mowing needs the farm jobs');
    game.farmJobs.say('mowDone', false, this.unit?.quad.position);
  }

  cutAll(): void {
    this.grid.cutAll(this.game.farm.day);
    this.view.refresh(this.game.farm.day);
  }

  growBack(): void {
    this.grid.clear();
    this.view.refresh(this.game.farm.day);
  }

  finishNow(): void {
    this.cutAll();
    this.finish();
  }
}
