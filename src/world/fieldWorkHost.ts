// The three field jobs and what goes with them, as the running game meets them: spraying the south stubble, harrowing the field inside the
// Home Loop and making hay in the north field (world/spraying.ts, world/harrowing.ts, world/haymaking.ts). Setting each up, the sprayer's
// and harrows' drag and levers, the bales and the girls who carry them, the status lines and the debug panel's and console's buttons.
// game.ts builds this as `this.fieldWork`; the jobs themselves (`spray`, `harrow`, `hay`, `hayLoading`, `grassTracks` and their views) stay
// on the game for the rest of the code to read.

import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { carryWeight } from '../npc/carrying.ts';
import { towEffect, towLoad, type TowParams } from '../vehicle/towing.ts';
import { Spraying, DEFAULT_SPRAY_PARAMS, SPRAY_PARAM_RANGES, SPRAY_PHASE_TEXT } from './spraying.ts';
import { SprayView } from './sprayView.ts';
import { Harrowing, DEFAULT_HARROW_PARAMS, HARROW_PARAM_RANGES, HARROW_PHASE_TEXT, dealMolehills } from './harrowing.ts';
import { HarrowView } from './harrowView.ts';
import { Haymaking, DEFAULT_HAY_PARAMS, HAY_PARAM_RANGES, trailerSlots } from './haymaking.ts';
import { HayView } from './hayView.ts';
import { liveMiddleFirst } from './jobFields.ts';
import { GrassTracks, DEFAULT_TRACKS_PARAMS, TRACKS_PARAM_RANGES } from './grassTracks.ts';
import { HayLoading, HAY_LOADING_PARAM_RANGES } from '../npc/hayLoading.ts';
import type { JobPlace } from './jobFields.ts';
import type { JobDef, JobDefs } from './farmJobs.ts';
import type { Bale, HayParams } from './haymaking.ts';
import type { SprayParams } from './spraying.ts';
import type { HarrowParams } from './harrowing.ts';

/** What pulls an implement: its drive and brakes take the implement's drag. */
interface Puller { tow: { driveFactor: number, brakeFactor: number }, tractor?: unknown, landRover?: unknown, isTipped?: boolean }
/** What you are riding, if anything. */
type Ridden = { quad: Puller } | null | undefined;
/** A towed implement, the sprayer or the harrows (vehicle/fieldTrailers), as the jobs read it. */
interface Implement { model: THREE.Object3D, puller: Puller | null, hitched: boolean, signedSpeed: number, motion: { x: number, z: number, yaw: number } }
interface Sprayer extends Implement { proxy: THREE.Object3D, p: { towWeight: number }, update(dt: number, s: { boom: number, tank: number }): void }
interface Harrows extends Implement { update(dt: number, s: { down: number }): void }
/** The bale trailer. */
interface BaleTrailer { model: THREE.Object3D, body: THREE.Object3D, signedSpeed: number, wood: { count: number } }
/** A tractor, as the hay reads it. */
interface Tractor { engine: { isRunning: boolean }, speed: number, yaw: number, position: THREE.Vector3 }
/** Where a girl puts a bale down, or null where she stands. */
type Spot = { x: number, z: number };
/** A girl, as the field jobs see her. */
interface FieldGirl {
  character: { id: string };
  chance(name: string): () => number;
  root: THREE.Object3D;
  params: { hayLoadWeight?: number, hayCooldown: number, hayMissChance: number };
  voice: { say(key: string, o?: object): unknown };
  availability(): { free: boolean, canRemark?: boolean };
  hold(why: string, what: string): void;
  release(why: string): void;
  sneakTo(spot: Spot, then: () => void, gap: number): boolean;
  startCarry(kind: string, mesh: THREE.Object3D, weight: number, o: { onLowered(pos: Spot | null): void, onRaised(): void }): boolean;
  carryTo(at: Spot, then: () => void): boolean;
  dropCarry(): void;
  endCarry(): void;
}
type HayOptions = ConstructorParameters<typeof HayView>[0];

/** The game, as the field jobs read it. The jobs and views it makes are optional, as they are not there until it has made them. */
export interface FieldWorkGame {
  seed: number;
  world: {
    layout: { sprayField?: JobPlace | null, harrowField?: JobPlace | null, hayMeadow?: ConstructorParameters<typeof Haymaking>[0]['rect'] | null };
    heightAt(x: number, z: number): number;
    grassTracks?: GrassTracks;
    terrain: { hayPatch?: HayOptions['patch'] };
    drawDistance?: HayOptions['drawDistance'];
  };
  farm: { day: number, save?: Record<string, unknown> | null }; // spray, harrow and hay, each checked by its restore
  scene: THREE.Object3D;
  farmSeed: number;

  // The board, its jobs' words and the jobs host, made after this one (farm/jobsHost.ts) and before anything here reads them.
  jobBoard?: { has(id: string): boolean, add(id: string, def: JobDef | undefined): void };
  jobDefs?: JobDefs;
  farmJobs?: { tickOff(id: string, text: string, seconds?: number): boolean };
  interaction: { add(o: object): void };
  trailer: BaleTrailer;
  player: { isRiding: boolean, position: THREE.Vector3 };
  hud: { toast(text: string, seconds?: number): void };
  companions: FieldGirl[];
  towParams: TowParams;
  handsFull: boolean;
  notice(kind: string, at: THREE.Vector3, o: { key: string, strength: number }): void;
  daylight?: { darkness: number } | null;
  bigs: { all(kind: string): { unit: { quad: Tractor } }[], unitOf(kind: string): { quad: Tractor } | null | undefined };
  siloRect?: Parameters<Haymaking['deliver']>[0];
  achievements: { note(id: string): void };
  // Made by game.ts before the jobs, which a stand-in for the jobs' kit (tests/jobsLoadParts.test.js) leaves out: read where each is used.
  farmMap?: { spray?: object | null, sprayWanted?: () => boolean, harrow?: object | null, harrowWanted?: () => boolean }; // set here, drawn by the map
  sprayer?: Sprayer;
  harrows?: Harrows;
  hose?: { held: boolean };
  wind?: { x: number, z: number };
  noteFolded?(t: Implement, ridden: Ridden): void;
  spray?: Spraying;
  sprayView?: SprayView;
  harrow?: Harrowing;
  harrowView?: HarrowView;
  hay?: Haymaking;
  grassTracks?: GrassTracks;
  hayView?: HayView;
  hayLoading?: HayLoading;
}

/** Something a job made, there whenever it is asked for; one that isn't throws, as reading it did. */
function made<T>(x: T | undefined, what: string): T {
  if (x === undefined) throw new TypeError(`the farm has no ${what}`);
  return x;
}

/** What `input` the implements' levers read. */
interface Keys { wasPressed(code: string): boolean }

export class FieldWorkHost {
  declare g: FieldWorkGame;
  declare sprayPuller: Puller | null;
  declare harrowPuller: Puller | null;
  declare sprayParams: SprayParams;
  declare sprayNoticeIn: number;
  declare sprayStarted: boolean;
  declare sprayEmptied: boolean;
  declare harrowParams: HarrowParams;
  declare harrowStarted: boolean;
  declare hayParams: HayParams;
  declare trackParams: typeof DEFAULT_TRACKS_PARAMS;
  declare hayCapacity: number;
  declare haySlots: ReturnType<typeof trailerSlots>;
  declare hayPhase: string;

  /** The game is the jobs' kit's (farm/jobsHost.ts), which sets up each job once the board and the rest are made. */
  constructor(game: FieldWorkGame) {
    this.g = game;
    this.sprayPuller = null; // the Quad whose drive and brakes the sprayer is taking from
    this.harrowPuller = null; // the Quad whose drive and brakes the harrows are taking from
  }

  // Spraying the field --------------------------------------------------------------

  /** The implements, the hose and the folding note, likewise. */
  sprayer(): Sprayer {
    return made(this.g.sprayer, 'sprayer');
  }

  harrows(): Harrows {
    return made(this.g.harrows, 'harrows');
  }

  hose(): { held: boolean } {
    return made(this.g.hose, 'hose');
  }

  /** Notes an implement folded or unfolded for the girls (game.ts `noteFolded`). */
  noteFolded(t: Implement, ridden: Ridden): void {
    if (!this.g.noteFolded) throw new TypeError('the farm has no note of what is folded'); // (calling it threw)
    this.g.noteFolded(t, ridden);
  }

  /** The board on the barn door and its jobs' words, likewise. */
  board(): NonNullable<FieldWorkGame['jobBoard']> {
    return made(this.g.jobBoard, 'job board');
  }

  defs(): JobDefs {
    return made(this.g.jobDefs, 'jobs for the board');
  }

  /** Each job and its view, asked for only once they are made, so one that isn't throws, as reading it did. */
  sprayJob(): Spraying {
    return made(this.g.spray, 'a field to spray');
  }

  sprayLook(): SprayView {
    return made(this.g.sprayView, 'a sprayed field to draw');
  }

  harrowJob(): Harrowing {
    return made(this.g.harrow, 'a field to harrow');
  }

  harrowLook(): HarrowView {
    return made(this.g.harrowView, 'a harrowed field to draw');
  }

  hayJob(): Haymaking {
    return made(this.g.hay, 'a hay meadow');
  }

  hayLook(): HayView {
    return made(this.g.hayView, 'a hay meadow to draw');
  }

  /** The field in the south wheat stubble, the sprayer's rules and how it looks (world/spraying.ts, world/sprayView.ts). */
  setUpSpraying(): void {
    const g = this.g;
    const rect = g.world.layout.sprayField;
    if (!rect) return;
    this.sprayParams = { ...DEFAULT_SPRAY_PARAMS };
    const spray = new Spraying({ rect, params: this.sprayParams });
    g.spray = spray;
    spray.restore(g.farm.save?.spray, g.farm.day);
    g.sprayView = new SprayView({ scene: g.scene, spraying: spray, heightAt: (x: number, z: number) => g.world.heightAt(x, z), random: stream(g.seed, 'sprayDrops') });
    this.sprayNoticeIn = 0; // seconds to the next time the girls notice the mist
    this.sprayStarted = false; // the girls have been told the job has begun
    this.sprayEmptied = false;
    registerTuning(TUNE.items, 'Spraying', this.sprayParams, SPRAY_PARAM_RANGES);
    const map = made(g.farmMap, 'map');
    map.spray = spray; // the map draws your lines
    map.sprayWanted = () => this.board().has('spray') && !spray.done;
    // The hose fills the tank: hold E at the sprayer with the hose in your hand.
    g.interaction.add({
      target: this.sprayer().proxy,
      priority: -1,
      isAvailable: () => this.hose().held && !g.player.isRiding,
      prompt: () => ({ text: spray.tank >= 0.999 ? 'The sprayer is full   ·   [G] put the hose back' : `Hold [E] to fill the sprayer (${Math.round(spray.tank * 100)}%)   ·   [G] put the hose back` }),
      feedback: 'hold',
      interact: () => {},
      hold: (dt: number) => this.fillSprayer(dt),
      holdSound: () => ({ sound: 'pourWater', full: spray.tank }), // the hose into the tank, rising as it fills (#2230), beside the hose's spray
    });
  }

  fillSprayer(dt: number): boolean {
    const g = this.g;
    const sp = this.sprayJob();
    if (!this.hose().held || g.player.position.distanceTo(this.sprayer().model.position) > sp.p.fillReach + 1) return false;
    if (sp.tank >= 0.999) return false;
    if (sp.fill(dt) === 'full') g.hud.toast('The sprayer is full', 2);
    this.sprayEmptied = false;
    return true;
  }

  /** What the status line says to someone pulling the sprayer. */
  sprayStatus(): string {
    const sp = this.sprayJob();
    const level = `${Math.round(sp.tank * 100)}% in the tank`;
    if (!sp.out) return `Sprayer hitched, ${level}\n[T] to fold the boom ${sp.boomWant ? 'in' : 'out'}, [J] to unhitch`;
    return `${SPRAY_PHASE_TEXT[sp.phase]}\nBoom out, ${level}, ${Math.round(sp.progress * 100)}% of the spraying done\n[T] to fold it in`;
  }

  /** One of the girls near the sprayer says something about the spraying (npc/sprayLines.ts). */
  saySomethingAboutSpray(key: string): void {
    const g = this.g;
    const at = this.sprayer().model.position;
    const c = g.companions
      .filter((g) => g.availability().canRemark && g.root.position.distanceTo(at) < 40)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at))[0];
    c?.voice.say(key);
  }

  updateSprayer(dt: number, ridden: Ridden, input: Keys): void {
    const g = this.g;
    const t = this.sprayer();
    const sp = this.sprayJob();
    t.update(dt, { boom: sp.boom, tank: sp.tank });
    this.noteFolded(t, ridden);
    // What it takes from the quad in front of it: a full tank drags.
    if (this.sprayPuller && this.sprayPuller !== t.puller) Object.assign(this.sprayPuller.tow, { driveFactor: 1, brakeFactor: 1 });
    this.sprayPuller = t.puller;
    if (t.puller) Object.assign(t.puller.tow, towEffect(towLoad(0, sp.tank * t.p.towWeight, g.towParams), !!t.puller.tractor || !!t.puller.landRover, g.towParams));
    // T folds the boom out or in, from the seat of whatever pulls it or standing by it.
    const riding = !!ridden && t.hitched && ridden.quad === t.puller;
    const near = riding || (!g.player.isRiding && g.player.position.distanceTo(t.model.position) < 3);
    if (near && input.wasPressed('KeyT') && !g.handsFull && !(ridden && !riding) && !(riding && ridden.quad.isTipped)) {
      g.hud.toast(sp.toggleBoom() ? 'Boom folding out' : 'Boom folding in', 2);
    }
    const events = sp.update(dt, { x: t.motion.x, z: t.motion.z, yaw: t.motion.yaw, speed: Math.abs(t.signedSpeed), hitched: t.hitched, day: g.farm.day });
    for (const e of events) {
      if (e.type === 'sprayed') {
        this.sprayLook().repaint(e.cells);
        if (!this.sprayStarted) {
          this.sprayStarted = true;
          this.saySomethingAboutSpray('sprayStart');
        }
      } else if (e.type === 'empty') {
        g.hud.toast('The tank is empty: fill it from the hose', 4);
        if (!this.sprayEmptied) this.saySomethingAboutSpray('sprayEmpty');
        this.sprayEmptied = true;
      } else if (e.type === 'done') this.sprayDone();
    }
    // The mist drifts: a girl close by turns her face away (a notice, so reactions.js decides).
    this.sprayNoticeIn -= dt;
    if (sp.spraying && this.sprayNoticeIn <= 0) {
      this.sprayNoticeIn = 8;
      g.notice('spray', t.model.position, { key: 'sprayer', strength: 0.6 });
    }
    const view = this.sprayLook();
    view.setLight(1 - (g.daylight?.darkness ?? 0)); // the mist has its own colour, so it dims with the day
    view.update(dt, { model: t.model, on: sp.spraying });
  }

  /** Enough of the field is sprayed: tick the job off the board (if it is on today) and the girls remark. */
  sprayDone(): void {
    const g = this.g;
    if (!made(g.farmJobs, 'jobs to tick off').tickOff('spray', 'Field sprayed. Ticked off the board on the barn door; fold the boom in', 4)) g.hud.toast('Field sprayed', 3);
    this.saySomethingAboutSpray('sprayDone');
  }

  /** The debug panel: set the sprayer to a point in the job. `what`: out, in, empty, fill, half, done, clear. */
  debugSpray(what: string): void {
    const g = this.g;
    const sp = g.spray;
    if (!sp) return;
    if (!this.board().has('spray') && (what === 'done' || what === 'half')) this.board().add('spray', this.defs().spray);
    if (what === 'out') sp.setBoom(true);
    else if (what === 'in') sp.setBoom(false);
    else if (what === 'empty') sp.tank = 0;
    else if (what === 'fill') sp.tank = 1;
    else if (what === 'clear') {
      sp.clear();
      this.sprayStarted = this.sprayEmptied = false;
    } else if (what === 'half') {
      sp.sprayHalf(g.farm.day);
    } else if (what === 'done') {
      sp.sprayAll(g.farm.day);
      this.sprayDone();
    }
    this.sprayLook().refresh();
  }

  // Harrowing the field ---------------------------------------------------------------

  /** The field inside the Home Loop, the chain harrows' rules and how it looks (world/harrowing.ts, world/harrowView.ts). */
  setUpHarrowing(): void {
    const g = this.g;
    const rect = g.world.layout.harrowField;
    if (!rect) return;
    this.harrowParams = { ...DEFAULT_HARROW_PARAMS };
    const harrow = new Harrowing({ rect, params: this.harrowParams });
    g.harrow = harrow;
    harrow.restore(g.farm.save?.harrow, g.farm.day);
    // The molehills are part of the farm's character: dealt from its own seed, so the same farm has the same ones.
    const hills = dealMolehills(rect, this.harrowParams.moleHills, stream(g.farmSeed, 'molehills'));
    g.harrowView = new HarrowView({ scene: g.scene, harrowing: harrow, heightAt: (x: number, z: number) => g.world.heightAt(x, z), molehills: hills });
    this.harrowStarted = false; // the girls have been told the job has begun
    registerTuning(TUNE.items, 'Harrowing', this.harrowParams, HARROW_PARAM_RANGES);
    const map = made(g.farmMap, 'map');
    map.harrow = harrow; // the map draws your lines
    map.harrowWanted = () => this.board().has('harrow') && !harrow.done;
  }

  /** What the status line says to someone pulling the harrows. */
  harrowStatus(): string {
    const h = this.harrowJob();
    if (!h.isDown) return `Harrows hitched, tines ${h.downWant ? 'lowering' : 'up'}\n[T] to lower the tines, [J] to unhitch`;
    return `${HARROW_PHASE_TEXT[h.phase]}\nTines down, ${Math.round(h.progress * 100)}% of the harrowing done\n[T] to lift them`;
  }

  /** One of the girls near the harrows says something about the harrowing (npc/harrowLines.ts). */
  saySomethingAboutHarrowing(key: string): void {
    const g = this.g;
    const at = this.harrows().model.position;
    const c = g.companions
      .filter((g) => g.availability().canRemark && g.root.position.distanceTo(at) < 40)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at))[0];
    c?.voice.say(key);
  }

  updateHarrows(dt: number, ridden: Ridden, input: Keys): void {
    const g = this.g;
    const t = this.harrows();
    const h = this.harrowJob();
    t.update(dt, { down: h.down });
    this.noteFolded(t, ridden);
    // What it takes from the vehicle in front of it: a mat on the ground drags.
    if (this.harrowPuller && this.harrowPuller !== t.puller) Object.assign(this.harrowPuller.tow, { driveFactor: 1, brakeFactor: 1 });
    this.harrowPuller = t.puller;
    if (t.puller) Object.assign(t.puller.tow, towEffect(towLoad(0, h.down * h.p.towWeight, g.towParams), !!t.puller.tractor || !!t.puller.landRover, g.towParams));
    // T lowers the tines or lifts them, from the seat of whatever pulls it or standing by it.
    const riding = !!ridden && t.hitched && ridden.quad === t.puller;
    const near = riding || (!g.player.isRiding && g.player.position.distanceTo(t.model.position) < 3);
    if (near && input.wasPressed('KeyT') && !g.handsFull && !(ridden && !riding) && !(riding && ridden.quad.isTipped)) {
      g.hud.toast(h.toggleTines() ? 'Tines lowering' : 'Tines lifting', 2);
    }
    const events = h.update(dt, { x: t.motion.x, z: t.motion.z, yaw: t.motion.yaw, speed: Math.abs(t.signedSpeed), hitched: t.hitched, day: g.farm.day });
    for (const e of events) {
      if (e.type === 'combed') {
        this.harrowLook().repaint(e.cells);
        if (!this.harrowStarted) {
          this.harrowStarted = true;
          this.saySomethingAboutHarrowing('harrowStart');
        }
      } else if (e.type === 'done') this.harrowDone();
    }
  }

  /** Enough of the field is harrowed: tick the job off the board (if it is on today) and the girls remark. */
  harrowDone(): void {
    const g = this.g;
    if (!made(g.farmJobs, 'jobs to tick off').tickOff('harrow', 'Field harrowed. Ticked off the board on the barn door; lift the tines', 4)) g.hud.toast('Field harrowed', 3);
    this.saySomethingAboutHarrowing('harrowDone');
  }

  /** The debug panel: set the harrows to a point in the job. `what`: down, up, half, done, clear. */
  debugHarrow(what: string): void {
    const g = this.g;
    const h = g.harrow;
    if (!h) return;
    if (!this.board().has('harrow') && (what === 'done' || what === 'half')) this.board().add('harrow', this.defs().harrow);
    if (what === 'down') h.setDown(true);
    else if (what === 'up') h.setDown(false);
    else if (what === 'clear') {
      h.clear();
      this.harrowStarted = false;
    } else if (what === 'half') {
      h.combHalf(g.farm.day);
    } else if (what === 'done') {
      h.combAll(g.farm.day);
      this.harrowDone();
    }
    this.harrowLook().refresh();
  }

  // Making hay -----------------------------------------------------------------------

  /** The hay patch in the north field, its bales and the girls who carry them (world/haymaking.ts, npc/hayLoading.ts). */
  setUpHay(): void {
    const g = this.g;
    const rect = g.world.layout.hayMeadow;
    if (!rect) return;
    this.hayParams = { ...DEFAULT_HAY_PARAMS };
    const hay = new Haymaking({ rect, params: this.hayParams });
    g.hay = hay;
    hay.restore(g.farm.save?.hay, g.farm.day);
    this.trackParams = { ...DEFAULT_TRACKS_PARAMS };
    const tracks = new GrassTracks({ rect, params: this.trackParams });
    g.grassTracks = tracks;
    g.world.grassTracks = tracks;
    const view = new HayView({
      scene: g.scene, hay, heightAt: (x: number, z: number) => g.world.heightAt(x, z), tracks, patch: g.world.terrain.hayPatch, drawDistance: g.world.drawDistance,
      random: stream(g.farmSeed, 'fieldWork'),
    });
    g.hayView = view;
    this.hayCapacity = 16;
    this.haySlots = trailerSlots(this.hayCapacity);
    const loading = new HayLoading();
    g.hayLoading = loading;
    this.hayStack();
    if (this.board().has('hay')) hay.start();
    view.refresh();
    this.hayPhase = hay.phase;
    registerTuning(TUNE.items, 'Haymaking', this.hayParams, HAY_PARAM_RANGES);
    registerTuning(TUNE.world, 'Grass tracks', this.trackParams, TRACKS_PARAM_RANGES);
    registerTuning(TUNE.girlsDo, 'Loading the hay', loading.p, HAY_LOADING_PARAM_RANGES);
    g.interaction.add({
      target: view.loose,
      isAvailable: () => hay.phase === 'load' && !g.handsFull && !g.player.isRiding,
      prompt: () => this.hayBalePrompt(),
      feedback: 'pickUp',
      interact: () => this.heaveBale(),
    });
  }

  /** The bales in the Dutch barn's bay, as many as the farm has stacked there. */
  hayStack(): void {
    const g = this.g;
    const open = g.siloRect;
    if (!open) return;
    this.hayLook().setStack(open, this.hayJob().stacked, g.world.heightAt((open.minX + open.maxX) / 2, (open.minZ + open.maxZ) / 2));
  }

  /** The tractor mowing and baling as it drives over the patch, the stages moving on, and the trailer unloading at the barn. */
  updateHay(dt: number): void {
    const g = this.g;
    const hay = this.hayJob();
    const view = this.hayLook();
    made(g.hayLoading, 'the girls loading hay').update(dt);
    const wind = made(g.wind, 'wind');
    view.update(dt, Math.hypot(wind.x, wind.z));
    // The tractor working the patch: of two, the one going fastest with its engine on (the hay is cut and baled where it drives).
    const working = g.bigs.all('tractor').map((b) => b.unit.quad).filter((t) => t.engine.isRunning).sort((a, b) => Math.abs(b.speed) - Math.abs(a.speed));
    const q = working[0] ?? g.bigs.unitOf('tractor')?.quad;
    const events = q ? hay.update(dt, { x: q.position.x, z: q.position.z, heading: q.yaw, speed: q.speed, working: q.engine.isRunning, day: g.farm.day }) : [];
    for (const e of events) {
      if (e.type === 'cut' || e.type === 'baled') view.repaint(e.cells);
      else if (e.type === 'bale') view.addLoose(e.bale);
    }
    if (hay.phase === 'stack' && g.siloRect) {
      const m = g.trailer.model.position;
      const done = hay.deliver(g.siloRect, { x: m.x, z: m.z, speed: Math.abs(g.trailer.signedSpeed) });
      if (done) {
        view.remove(done.ids);
        this.hayStack();
      }
    }
    if (hay.phase !== this.hayPhase) this.hayStageChanged(hay.phase);
  }

  /** Says the next thing to do when a stage is over, and ticks the job off at the end. */
  hayStageChanged(phase: string): void {
    const g = this.g;
    this.hayPhase = phase;
    if (phase === 'bale') {
      g.hud.toast('The patch is mown. Drive over the cut hay and the baler leaves bales behind you', 4);
      this.saySomethingAboutHay('hayCut');
    } else if (phase === 'load') {
      g.hud.toast('Bales made. Bring the trailer to them: the girls will carry them up, or press [E] to heave one on', 5);
      this.saySomethingAboutHay('hayBaled');
    } else if (phase === 'stack') {
      g.hud.toast('The trailer is loaded. Take it into the Dutch barn and stop', 4);
      this.saySomethingAboutHay('hayLoaded');
    } else if (phase === 'done') {
      g.achievements.note('hayMade');
      made(g.farmJobs, 'jobs to tick off').tickOff('hay', 'Hay stacked. Ticked off the board on the barn door');
      this.saySomethingAboutHay('hayDone');
    }
  }

  /** One of the girls near the trailer says something about the hay (npc/hayLines.ts). */
  saySomethingAboutHay(key: string): void {
    const g = this.g;
    const at = g.trailer.model.position;
    const c = g.companions
      .filter((g) => g.availability().canRemark && g.root.position.distanceTo(at) < 40)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at))[0];
    c?.voice.say(key);
  }

  /** What the girls need to know to go and carry a bale (npc/hayLoading.ts). */
  hayLoadContext(): { ready: boolean, at: Bale | null, girls: { id: string, x: number, z: number, free: boolean, weight: number }[] } {
    const g = this.g;
    const hay = this.hayJob();
    const t = g.trailer;
    const m = t.model.position;
    const near = hay.nearest(m.x, m.z, hay.p.trailerReach);
    return {
      ready: hay.canLoad(this.haySlot() >= 0 ? 1 : 0) && !!near,
      at: near,
      girls: g.companions.map((c) => ({
        id: c.character.id,
        x: c.root.position.x,
        z: c.root.position.z,
        free: c.availability().free,
        weight: c.params.hayLoadWeight ?? 0,
      })),
    };
  }

  /** She takes the bale nearest her, carries it to the trailer's side and throws it up, a miss now and then (Jess's a lot more often than Amy's). */
  handleHayLoad(e: { girl: string } | null | undefined): void {
    const g = this.g;
    if (!e) return;
    const c = g.companions.find((o) => o.character.id === e.girl);
    if (!c) throw new TypeError(`no girl ${e.girl} to carry a bale`); // (reading where she stood threw)
    const hay = this.hayJob();
    const loading = made(g.hayLoading, 'the girls loading hay');
    const done = (): void => {
      c.release('hay');
      loading.finished(e.girl, c.params.hayCooldown);
    };
    const at = c.root.position;
    const bale = hay.nearest(at.x, at.z);
    const slotIndex = this.haySlot();
    if (!bale || slotIndex < 0 || !hay.canLoad(1)) return loading.finished(e.girl, 0);
    hay.claim(bale.id, e.girl, slotIndex);
    c.hold('hay', 'carrying a bale to the trailer');
    const away = () => {
      hay.release(bale.id);
      done();
    };
    const d = Math.hypot(at.x - bale.x, at.z - bale.z) || 1;
    const spot = { x: bale.x + ((at.x - bale.x) / d) * 0.9, z: bale.z + ((at.z - bale.z) / d) * 0.9 };
    const reached = () => {
      const view = this.hayLook();
      const mesh = view.meshOf(bale.id);
      const started = mesh && c.startCarry('squareBale', mesh, carryWeight('squareBale'), {
        onLowered: (pos) => {
          hay.release(bale.id, pos); // she was called away: it is left where she stood
          view.putDown(hay.get(bale.id));
          done();
        },
        onRaised: () => this.hayCarryUp(c, bale, slotIndex, done),
      });
      if (!started) away();
    };
    if (!c.sneakTo(spot, reached, 2)) away();
  }

  /** She has the bale in her hands: to the trailer's side, opposite its slot, and up it goes. */
  hayCarryUp(c: FieldGirl, bale: Bale, slotIndex: number, done: () => void): void {
    const g = this.g;
    const slot = this.slotAt(slotIndex);
    const side = slot.x >= 0 ? 1 : -1;
    const stand = g.trailer.body.localToWorld(new THREE.Vector3(side * 1.85, 0, slot.z));
    const arrive = () => {
      const slotAt = g.trailer.body.localToWorld(new THREE.Vector3(slot.x, slot.y, slot.z));
      if (Math.hypot(c.root.position.x - slotAt.x, c.root.position.z - slotAt.z) > 4) return c.dropCarry(); // the trailer has been driven off
      this.hayThrow(c, bale, slotIndex, done);
    };
    if (!c.carryTo({ x: stand.x, z: stand.z }, arrive)) c.dropCarry();
  }

  /** The bale leaves her hands: up onto the trailer, or short of it. */
  hayThrow(c: FieldGirl, bale: Bale, slotIndex: number, done: () => void): void {
    const g = this.g;
    const hay = this.hayJob();
    const view = this.hayLook();
    const hand = c.root.localToWorld(new THREE.Vector3(-0.5, 1.05, 0.3));
    c.endCarry();
    if (c.chance('hayMiss')() < c.params.hayMissChance) {
      const short = c.root.localToWorld(new THREE.Vector3(0, 0, 0.9));
      hay.release(bale.id, { x: short.x, z: short.z });
      view.putDown(hay.get(bale.id));
      c.voice.say('hayMiss', { urgent: true, force: true });
      return done();
    }
    view.throwOnto(bale, g.trailer.body, this.slotAt(slotIndex), this.hayParams.throwSeconds, hand, () => {
      hay.load(bale.id, slotIndex);
      c.voice.say('hayThrown', { urgent: true, chance: 0.5 });
    });
    done();
  }

  /** The next free bale slot on the bale trailer, or -1 when it is full or has wood on its bed (#342). */
  haySlot(): number {
    return this.g.trailer.wood.count ? -1 : this.hayJob().freeSlot(this.hayCapacity);
  }

  /** A slot on the bale trailer, one `haySlot` or the hay gave: there is one for each place it holds. */
  slotAt(i: number): ReturnType<typeof trailerSlots>[number] {
    const slot = this.haySlots[i];
    if (!slot) throw new TypeError(`the bale trailer has no slot ${i}`); // (reading its place threw)
    return slot;
  }

  hayBalePrompt(): string | { text: string } {
    const g = this.g;
    const m = g.trailer.model.position;
    const p = g.player.position;
    if (Math.hypot(p.x - m.x, p.z - m.z) > this.hayParams.playerReach) return { text: 'Hay bale   ·   bring the trailer closer to heave it on' };
    if (g.trailer.wood.count) return { text: 'There is wood on the trailer' };
    if (this.hayJob().freeSlot(this.hayCapacity) < 0) return { text: 'The trailer is full' };
    return 'Heave the bale onto the trailer';
  }

  /** E at a bale beside the trailer: you throw it up yourself. */
  heaveBale(): void {
    const g = this.g;
    const hay = this.hayJob();
    const p = g.player.position;
    const m = g.trailer.model.position;
    if (Math.hypot(p.x - m.x, p.z - m.z) > this.hayParams.playerReach) return;
    const slotIndex = this.haySlot();
    const bale = hay.nearest(p.x, p.z, 4);
    if (slotIndex < 0 || !bale) return;
    hay.claim(bale.id, 'you', slotIndex);
    const from = new THREE.Vector3(p.x, p.y - 0.4, p.z);
    this.hayLook().throwOnto(bale, g.trailer.body, this.slotAt(slotIndex), this.hayParams.throwSeconds, from, () => hay.load(bale.id, slotIndex));
  }

  /** The debug panel: the cut hay grows back at once (as it does after regrowDays), the stack stays. */
  debugHayRegrow(): void {
    const hay = this.hayJob();
    hay.state.fill(0);
    hay.cutDay = null;
    hay.cut = 0;
    hay.baledCells = 0;
    this.hayLook().refresh();
  }

  /** The debug panel: every line pressed in the long grass lifts at once. */
  debugHayTracksClear(): void {
    const g = this.g;
    g.grassTracks?.clear();
  }

  /** The debug panel: the barn's hay stack is taken away. */
  debugHayEmptyStack(): void {
    this.hayJob().stacked = 0;
    this.hayStack();
  }

  /** The debug panel: jump the job to a stage (cut, bale, load, stack, done) with what it needs in place. */
  debugHayStage(stage: string): void {
    const g = this.g;
    const hay = g.hay;
    if (!hay) return;
    const view = this.hayLook();
    if (!this.board().has('hay')) this.board().add('hay', this.defs().hay);
    if (!hay.active) hay.start();
    const order = ['cut', 'bale', 'load', 'stack', 'done'];
    const at = order.indexOf(stage);
    hay.state.fill(0);
    hay.bales.length = 0;
    view.reset();
    hay.cut = hay.made = hay.loaded = hay.delivered = 0;
    if (at >= 1) {
      hay.cut = hay.p.cutNeeded;
      // The field's own cells, in the middle first: the corners of its bounds are not it.
      for (const i of liveMiddleFirst(hay.live, hay.cols, hay.rows).slice(0, hay.p.cutNeeded)) hay.state[i] = 1;
      view.refresh();
    }
    if (at >= 2) {
      for (const at of hay.baleRow()) view.addLoose(hay.drop(at));
    }
    if (at >= 3) {
      for (const b of hay.bales) {
        hay.load(b.id, hay.freeSlot(this.hayCapacity));
        view.seat(b, g.trailer.body, this.slotAt(b.slot));
      }
    }
    if (at >= 4) {
      const done = hay.deliver({ minX: -1e9, maxX: 1e9, minZ: -1e9, maxZ: 1e9 }, { x: 0, z: 0, speed: 0 });
      if (done) view.remove(done.ids);
      this.hayStack();
    }
    this.hayStageChanged(hay.phase);
  }
}
