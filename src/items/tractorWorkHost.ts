// The tractor's work: the bale spike that carries the standing silage bales, and the log splitter that takes its place on the lift arms
// (items/baleSpike.ts, items/logSplitter.ts). Setting both up, their prompts and levers, what a split makes and where the logs are stacked.
// game.ts builds this as `this.tractorWork`; what the rest of the code reads (`baleRig`, `spikeParams`, `siloRect`, `splitter`, `splitterParams`,
// `splitterFitted`, `logStack`, `stackView`, `woodPieces`, `heldWood`) stays on the game. With two tractors (#1341) each has its own spike and
// the one rig of bales moves to the one you drive; the one log splitter is fitted to whichever tractor you fit it to (the first, from a save).

import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { towEffect, towLoad, type DEFAULT_TOW_PARAMS } from '../vehicle/towing.ts';
import { TRACTOR_GROUND_OFFSET, SPLITTER, poseLogSplitter } from '../vehicle/tractorModel.ts';
import { DEFAULT_SPLITTER_PARAMS, SPLITTER_PARAM_RANGES, LogSplitter, LogStack, splitterPowered, type SplitEvent, type SplitterParams } from './logSplitter.ts';
import { WoodPiece, StackView, type StackSite } from './woodPieces.ts';
import { WoodOnTrailers, type WoodTrailersGame } from './woodOnTrailers.ts';
import { DEFAULT_SPIKE_PARAMS, SPIKE_PARAM_RANGES, keepOutside, type SpikeParams } from './baleSpike.ts';
import { BaleSpikeRig, type Silage, type SpikePhysics, type SpikeRapier, type SpikeTractor } from './baleSpikeRig.ts';
import { keysOf, type ItemWorld } from './itemShapes.ts';
import { underRoof, type BarnData } from '../world/barn.ts';
import { dutchBarnShape, type OutbuildingsLayout } from '../world/outbuildings.ts';
import { prop } from '../core/saveData.ts';

/** A tractor's Quad, as its work reads it: the engine, brake and gear for the splitter's hydraulics, its tow and its PTO. */
export interface WorkTractor extends SpikeTractor {
  engine: { isRunning: boolean };
  parkBrake: unknown;
  drivetrain: { gear?: number }; // a CVT has none
  forwardSpeed: number;
  tow: object;
  pto: { throttle: number, load: number };
}

/** The game, as the tractor's work reads it. The fields it makes are optional, as they are not there until it has made them. */
export interface TractorWorkGame extends WoodTrailersGame {
  tipTrailer: WoodTrailersGame['tipTrailer'] & { hitched: boolean, puller?: unknown, wood: { clear(): void }, flying: { item: unknown }[] };
  trailer: WoodTrailersGame['trailer'] & { hitched: boolean, tractor: unknown, wood: { clear(): void } };
  bigs: { all(kind: string): { unit: { quad: WorkTractor } }[] };
  player: { seat: string, isRiding: boolean, position: { x: number, z: number }, yaw: number };
  menu: { isOpen: boolean };
  hud: { toast(text: string, seconds?: number): void };
  farmJobs: { saySomethingAboutBale(key: string): void, baleSettled(): void, finishLogs(): void };
  towParams: typeof DEFAULT_TOW_PARAMS;
  physics: SpikePhysics;
  RAPIER: SpikeRapier;
  world: ItemWorld & { props: { silage: Silage[] }, layout: { barn: BarnData, logYard?: { piles: number[][], stack: StackSite } } & Pick<OutbuildingsLayout, 'dutchBarn' | 'restSpots'> };
  farm: { save?: Record<string, unknown> | null, day: number }; // bales and logs, each checked by its restore
  seed: number;
  scene: THREE.Object3D;
  handsFull: boolean;
  splitAudio: {
    ram(dt: number, how: { powered: boolean, dir: number, pressing: boolean, gnarled: boolean }, at: () => { x: number, y: number, z: number }): void;
    crack(at: { x: number, y: number, z: number }, gnarled: boolean): void;
  };
  jobBoard: { has(id: string): boolean, finished: Set<string> };
  spikeParams?: SpikeParams;
  baleRig?: BaleSpikeRig<WorkTractor>;
  siloRect?: unknown;
  splitterParams?: SplitterParams;
  splitter?: LogSplitter;
  logStack?: LogStack | null;
  splitterFitted?: boolean;
  stackView?: StackView;
  woodPieces?: WoodPiece[];
  woodOnTrailers?: WoodOnTrailers;
}

export class TractorWorkHost {
  declare g: TractorWorkGame;
  declare spikeHinted: boolean;
  declare spikeWeighed: boolean;
  declare splitterPush: boolean;
  declare splitterPiece: WoodPiece | null;
  declare splitterHinted: boolean;
  declare logSplitHinted: boolean;
  declare splitterOn: WorkTractor | null;
  declare splitLogs: () => number;

  constructor(game: TractorWorkGame) {
    this.g = game;
    this.splitLogs = stream(game.seed, 'splitLogs'); // where the logs off the splitter land
    this.spikeHinted = false; // the bale spike's hint has been shown
    this.spikeWeighed = false; // the held bale was weighing on the tow last frame
    this.splitterPush = false; // E held at the beam this frame
    this.splitterPiece = null; // the round on the beam
    this.splitterHinted = false;
    this.logSplitHinted = false;
    this.splitterOn = null; // the tractor's Quad the log splitter is fitted to, or null with the spike on them all
  }

  // What the set-ups make, which everything after them reads.
  rig(): BaleSpikeRig<WorkTractor> {
    const r = this.g.baleRig;
    if (!r) throw new TypeError('the bale spike is not set up yet (setUpBaleSpike)');
    return r;
  }

  spikeParams(): SpikeParams {
    const p = this.g.spikeParams;
    if (!p) throw new TypeError('the bale spike is not set up yet (setUpBaleSpike)');
    return p;
  }

  splitter(): LogSplitter {
    const s = this.g.splitter;
    if (!s) throw new TypeError('the log splitter is not set up yet (setUpLogSplitter)');
    return s;
  }

  splitterParams(): SplitterParams {
    const p = this.g.splitterParams;
    if (!p) throw new TypeError('the log splitter is not set up yet (setUpLogSplitter)');
    return p;
  }

  logStack(): LogStack {
    const s = this.g.logStack;
    if (!s) throw new TypeError('the log stack is not set up yet (setUpLogSplitter)');
    return s;
  }

  stackView(): StackView {
    const v = this.g.stackView;
    if (!v) throw new TypeError('the log stack is not set up yet (setUpLogSplitter)');
    return v;
  }

  woodPieces(): WoodPiece[] {
    const w = this.g.woodPieces;
    if (!w) throw new TypeError('the wood is not set up yet (setUpLogSplitter)');
    return w;
  }

  woodOnTrailers(): WoodOnTrailers {
    const w = this.g.woodOnTrailers;
    if (!w) throw new TypeError('the wood is not set up yet (setUpLogSplitter)');
    return w;
  }

  /** The tractor the splitter is on, which its prompts and levers read only while there is one. */
  splitterTractor(): WorkTractor {
    const q = this.splitterQuad();
    if (!q) throw new TypeError('the farm has no tractor for the log splitter');
    return q;
  }

  /** Each tractor's Quad, the farm's own first. */
  tractors(): WorkTractor[] {
    return this.g.bigs.all('tractor').map((b) => b.unit.quad);
  }

  /** The tractor the splitter is on, or the first (where fitting it from the panel or a save puts it). */
  splitterQuad(): WorkTractor | null {
    return this.splitterOn ?? this.tractors()[0] ?? null;
  }

  // The bale spike -----------------------------------------------------------------

  /** The tractor's bale spike (items/baleSpike.ts): the standing silage bales can be lifted and carried; where they were left is kept. */
  setUpBaleSpike(): void {
    const g = this.g;
    const params = { ...DEFAULT_SPIKE_PARAMS };
    g.spikeParams = params;
    const rig = new BaleSpikeRig<WorkTractor>({
      physics: g.physics,
      RAPIER: g.RAPIER,
      silage: g.world.props.silage,
      groundAt: (x, z) => g.world.heightAt(x, z),
      tractor: this.tractors()[0] ?? null, // it moves to whichever tractor you drive (updateBaleSpike)
      params,
    });
    g.baleRig = rig;
    rig.restore(keepOutside(g.farm.save?.bales, (x, z) => underRoof(g.world.layout, x, z))); // not one left where the barn now stands
    g.siloRect = dutchBarnShape(g.world.layout)?.open ?? null;
    registerTuning(TUNE.items, 'Bale spike', params, SPIKE_PARAM_RANGES);
  }

  /**
   * The bale spike on the tractor (items/baleSpike.ts): ] raises the arms and [ lowers them while you drive it (with the engine running);
   * a standing silage bale the point runs into is speared, and one lowered to the ground or on a stack is left when you drive on.
   */
  updateBaleSpike(dt: number, ridden: { quad: object } | null, input: object): void {
    const g = this.g;
    const rig = this.rig();
    const mine = this.tractors().find((t) => t === ridden?.quad) ?? null; // the tractor you ride, if you ride one
    if (mine && g.player.seat === 'rider') rig.useTractor(mine); // not with a bale on another's spike
    const q = rig.tractor;
    if (!q) return;
    for (const t of this.tractors()) if (t !== q) rig.poseOther(t, !this.trailerOn(t) && !(g.splitterFitted && this.splitterQuad() === t)); // hooked on foot
    const driving = ridden?.quad === q && g.player.seat === 'rider' && !g.menu.isOpen;
    const trailerOn = this.trailerOn(q);
    const fitted = g.splitterFitted && this.splitterQuad() === q; // the log splitter takes the spike's place on the lift arms
    const before = rig.lift.lift;
    const events = rig.update(dt, {
      raise: driving && keysOf(input).isDown('BracketRight'),
      lower: driving && keysOf(input).isDown('BracketLeft'),
      powered: q.engine.isRunning,
      shown: !trailerOn && !fitted,
    });
    if (driving && !trailerOn && !fitted && rig.lift.lift !== before && !this.spikeHinted) {
      this.spikeHinted = true;
      g.hud.toast('Bale spike: reverse the point into a standing silage bale, ] up and [ down', 3.5);
    }
    for (const e of events) {
      if (e.type === 'speared') {
        g.hud.toast('Bale on the spike: ] raise it to carry, lower it and drive on to leave it', 3);
        g.farmJobs.saySomethingAboutBale('baleSpiked');
      } else if (e.type === 'left') {
        g.farmJobs.baleSettled();
      }
    }
    const weight = rig.held ? this.spikeParams().towWeight : 0;
    if (weight || this.spikeWeighed) Object.assign(q.tow, towEffect(towLoad(0, weight, g.towParams), true, g.towParams));
    this.spikeWeighed = !!weight;
  }

  // The log splitter ---------------------------------------------------------------

  /**
   * The log splitter that takes the bale spike's place on the tractor (items/logSplitter.ts): rounds lying in piles at the wood's gate, the
   * splitter's beam, the logs it makes and the stack they go in. The stack and whether the splitter is fitted are kept; the rounds are dealt fresh each load.
   */
  setUpLogSplitter(): void {
    const g = this.g;
    g.logStack = null;
    const yard = g.world.layout.logYard;
    if (!yard || !this.tractors().length) return;
    const p = { ...DEFAULT_SPLITTER_PARAMS };
    g.splitterParams = p;
    registerTuning(TUNE.items, 'Log splitter', p, SPLITTER_PARAM_RANGES);
    g.splitter = new LogSplitter(p);
    const stack = new LogStack(p);
    g.logStack = stack;
    stack.restore(g.farm.save?.logs, g.farm.day);
    g.splitterFitted = !!prop(g.farm.save?.logs, 'fitted');
    this.splitterOn = g.splitterFitted ? this.tractors()[0] : null; // the save says only whether, so it goes back on the first
    this.splitterPush = false;
    const random = stream(g.seed, 'tractorWork');
    const world = g.world;
    g.rounds = [];
    yard.piles.forEach(([x, z]) => {
      for (let i = 0; i < p.roundsPerPile; i++) {
        const r = new WoodPiece({ scene: g.scene, world, kind: 'round', gnarled: random() < p.gnarlChance, random, x: x + (i % 3) * 0.38 - 0.38, z: z + Math.floor(i / 3) * 0.38, yaw: random() * 6 });
        r.putDown(r.home, r.home.yaw);
        g.rounds.push(r);
      }
    });
    g.logPieces = Array.from({ length: Math.max(1, g.rounds.length) * 4 }, () => new WoodPiece({ scene: g.scene, world, kind: 'log', random }));
    const pieces = [...g.rounds, ...g.logPieces];
    g.woodPieces = pieces;
    const view = new StackView({ scene: g.scene, heightAt: (x, z) => world.heightAt(x, z), site: yard.stack, capacity: SPLITTER_PARAM_RANGES.capacity[1] });
    g.stackView = view;
    view.set(stack.count);
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    const onFoot = (): boolean => !g.player.isRiding;
    for (const w of pieces) {
      g.interaction.add({
        target: w.proxy,
        isAvailable: () => (w.onGround || w.onTrailer) && !g.handsFull && onFoot(),
        prompt: () => (w.kind === 'round' ? 'Pick up the round' : 'Pick up the log'),
        feedback: 'pickUp',
        interact: () => this.woodOnTrailers().pickUp(w),
      });
    }
    const onTrailers = new WoodOnTrailers(g);
    g.woodOnTrailers = onTrailers;
    onTrailers.setUp(onFoot);
    g.interaction.add({
      target: view.proxy,
      isAvailable: () => g.heldWood?.kind === 'log' && !stack.full,
      prompt: () => `Stack the log (${stack.count + 1} of ${p.capacity})`,
      feedback: 'putDown',
      interact: () => this.stackLog(),
    });
    // On each tractor, the beam: look at it to load, push and (empty) swap back. The mast: look at it to fit the splitter. Both ride on it.
    for (const q of this.tractors()) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.7), hidden);
      beam.position.set(0, 1.1, -2.45);
      q.model.add(beam);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.5), hidden);
      mast.position.set(0, 1.25, -1.85);
      q.model.add(mast);
      poseLogSplitter(q.model, 0, g.splitterFitted && q === this.splitterOn);
      g.interaction.add({
        target: beam,
        priority: 1, // it stands over the mast's box
        isAvailable: () => q === this.splitterOn && this.splitterShown() && onFoot() && (!g.handsFull || g.heldWood?.kind === 'round'),
        prompt: () => this.splitterPrompt(),
        feedback: () => (g.heldWood ? 'putDown' : 'latch'),
        interact: () => this.splitterInteract(),
        hold: () => this.splitterHold(),
        holdSound: 'own', // the ram's own hydraulic sound (audio/splitAudio.ts)
      });
      g.interaction.add({
        target: mast,
        isAvailable: () => !g.splitterFitted && !g.handsFull && onFoot() && !(this.rig().held && this.rig().tractor === q) && !this.trailerOn(q),
        prompt: () => 'Take the bale spike off and fit the log splitter',
        feedback: 'latch',
        interact: () => this.fitSplitter(true, q),
      });
    }
  }

  /** A trailer is on this tractor's drawbar (the bale trailer, or the tipping trailer behind it), which hides what is on its lift arms. */
  trailerOn(q: WorkTractor | null): boolean {
    const g = this.g;
    return (g.trailer.hitched && g.trailer.tractor === q) || (g.tipTrailer.hitched && g.tipTrailer.puller === q);
  }

  /** A trailer is on the drawbar of the tractor the splitter is on. */
  splitterTrailerOn(): boolean {
    return this.trailerOn(this.splitterQuad());
  }

  /** The splitter is on a tractor and in view (a trailer on the drawbar hides it). */
  splitterShown(): boolean {
    const g = this.g;
    return !!this.splitterQuad() && !!g.splitterFitted && !this.splitterTrailerOn();
  }

  /** Whether the tractor with the splitter is running and held, so the hydraulics will work. */
  splitterPowered(): boolean {
    const q = this.splitterTractor();
    return splitterPowered({ running: q.engine.isRunning, parkBrake: q.parkBrake, gear: q.drivetrain.gear, speed: q.forwardSpeed });
  }

  splitterPrompt(): string | { text: string } {
    const g = this.g;
    const sp = this.splitter();
    if (g.heldWood) return sp.canLoad() ? 'Put the round on the splitter' : { text: 'The splitter already has a round on it' };
    if (sp.loaded) return this.splitterPowered() ? 'Hold [E] to push the ram through the round' : { text: 'Start the tractor and put its brake on, then hold [E] to split' };
    return sp.canLoad() ? 'Take the log splitter off and fit the bale spike' : { text: 'Let the ram come back' };
  }

  /** The splitter on the tractor's model, where a round sits on its beam. */
  splitterModel(): THREE.Object3D {
    const m = this.splitterTractor().model.getObjectByName('logSplitter');
    if (!m) throw new TypeError('the tractor has no log splitter on its model');
    return m;
  }

  splitterInteract(): void {
    const g = this.g;
    const sp = this.splitter();
    const held = g.heldWood;
    if (held) {
      if (!sp.canLoad()) return;
      sp.putOn(held.gnarled);
      held.putOnBeam(this.splitterModel());
      this.splitterPiece = held;
      if (!this.splitterHinted) {
        this.splitterHinted = true;
        g.hud.toast(this.splitterPowered() ? 'Hold [E] to push the ram through' : 'Start the tractor and put its brake on, then hold [E] to split', 3.5);
      }
    } else if (!sp.loaded && sp.canLoad()) this.fitSplitter(false);
  }

  /** Holding E at the beam with a round on it: the ram goes out (updateLogSplitter moves it). */
  splitterHold(): boolean {
    const g = this.g;
    if (g.heldWood || !this.splitter().loaded || !this.splitterPowered()) return false;
    this.splitterPush = true;
    return false; // the ram makes its own sound as it moves
  }

  /** Swaps the bale spike for the splitter (or back) on a tractor's lift arms: `q`, or the one it is on, or the first. */
  fitSplitter(on: boolean, q: WorkTractor | null = this.splitterQuad()): void {
    const g = this.g;
    if (!q) return;
    const was = this.splitterOn;
    if (on && was && was !== q) poseLogSplitter(was.model, 0, false); // it comes off the other one
    g.splitterFitted = on;
    this.splitterOn = on ? q : null;
    poseLogSplitter(q.model, this.splitter().ram, on && !this.trailerOn(q));
    g.hud.toast(on ? 'Log splitter fitted in place of the bale spike. Rounds are piled by the wood\'s gate' : 'Bale spike back on', 3);
  }

  /** Every frame: the ram, the engine's governor and load, and what comes of a split. */
  updateLogSplitter(dt: number): void {
    const g = this.g;
    const q = this.splitterTractor();
    const shown = this.splitterShown();
    const powered = shown && this.splitterPowered() && !g.player.isRiding;
    const push = this.splitterPush && powered;
    this.splitterPush = false;
    const sp = this.splitter();
    for (const e of sp.update(dt, { push, powered })) {
      if (e.type === 'split') this.roundSplit(e);
    }
    const working = powered && (push || sp.moving || sp.load > 0);
    q.pto.throttle = working ? this.splitterParams().pumpThrottle : 0;
    q.pto.load = working ? sp.load : 0;
    g.splitAudio.ram(dt, { powered, dir: sp.dir, pressing: sp.pressing, gnarled: !!sp.round?.gnarled }, () => q.localToWorld(0, SPLITTER.roundY + TRACTOR_GROUND_OFFSET, SPLITTER.roundZ));
    poseLogSplitter(q.model, sp.ram, shown);
  }

  /** The round gave way: it is gone from the beam and its logs lie either side of the tractor's back. */
  roundSplit(e: SplitEvent): void {
    const g = this.g;
    const q = this.splitterTractor();
    const round = this.splitterPiece;
    round?.hide();
    this.splitterPiece = null;
    const at = q.localToWorld(0, SPLITTER.roundY + TRACTOR_GROUND_OFFSET, SPLITTER.roundZ);
    g.splitAudio.crack(at, e.gnarled);
    const n = this.splitterParams().logsPerRound;
    for (let i = 0; i < n; i++) {
      const log = g.logPieces.find((l) => l.state === 'hidden');
      if (!log) break;
      const side = i % 2 ? 1 : -1;
      const w = q.localToWorld(side * (0.55 + Math.floor(i / 2) * 0.3), 0, SPLITTER.roundZ + (this.splitLogs() - 0.5) * 0.3);
      log.putDown({ x: w.x, z: w.z }, Math.atan2(w.x - at.x, w.z - at.z) + Math.PI / 2 + (this.splitLogs() - 0.5) * 0.4);
    }
    if (!this.logSplitHinted) {
      this.logSplitHinted = true;
      g.hud.toast('Split. Carry the logs to the stack by the hedge', 3.5);
    }
  }

  stackLog(): void {
    const g = this.g;
    const log = g.heldWood;
    if (!log || log.kind !== 'log') return;
    const stack = this.logStack();
    if (stack.add() < 0) return;
    log.hide();
    this.stackView().set(stack.count);
    g.hud.toast(`${stack.count} of ${this.splitterParams().capacity} on the stack`, 1.6);
    if (g.jobBoard.has('logs') && !g.jobBoard.finished.has('logs') && stack.jobComplete) g.farmJobs.finishLogs();
  }

  putWoodDown(): void {
    const g = this.g;
    const w = g.heldWood;
    if (!w) return;
    const p = g.player.position;
    const yaw = g.player.yaw;
    w.putDown({ x: p.x - Math.sin(yaw) * 0.8, z: p.z - Math.cos(yaw) * 0.8 }, yaw + Math.PI / 2);
  }

  /** Puts a round from the piles on the beam, as carrying one there would (the splitter scene). Returns whether one is on it now. */
  debugLoadRound(): boolean {
    const g = this.g;
    const sp = this.splitter();
    if (sp.loaded) return true;
    const r = sp.canLoad() && g.rounds.find((w) => w.onGround);
    if (!r) return false;
    sp.putOn(r.gnarled);
    r.putOnBeam(this.splitterModel());
    this.splitterPiece = r;
    return true;
  }

  /** Where to stand to work the splitter: `side` metres to the tractor's side of the beam, facing it. { x, z, heading } in degrees. */
  beamSide(side = 1.8): { x: number, z: number, heading: number } {
    const q = this.splitterTractor();
    const beam = q.localToWorld(0, 0, SPLITTER.roundZ);
    const me = q.localToWorld(side, 0, SPLITTER.roundZ);
    const heading = ((Math.atan2(beam.x - me.x, beam.z - me.z) * 180) / Math.PI + 360) % 360;
    return { x: me.x, z: me.z, heading };
  }

  /** Empties the stack and deals the rounds back into their piles (the debug panel). */
  debugResetLogs(): void {
    const g = this.g;
    if (!g.logStack) return;
    this.splitter().reset();
    this.splitterPiece = null;
    g.logStack.count = 0;
    this.stackView().set(0);
    g.tipTrailer.wood.clear();
    const pieces = this.woodPieces();
    g.tipTrailer.flying = g.tipTrailer.flying.filter((f) => !pieces.some((w) => w === f.item)); // none lands again after the reset
    g.trailer.wood.clear();
    for (const w of pieces) w.reset();
  }
}
