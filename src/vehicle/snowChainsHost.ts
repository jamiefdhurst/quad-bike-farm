import * as THREE from 'three';
import { stream } from '../core/random.ts';
import { WHEEL_NAMES, coldFactor } from './snowChains.ts';
import type { SnowChains } from './snowChains.ts';
import { ChainAudio } from '../audio/chainAudio.ts';
import type { SoundHub } from '../audio/soundHub.ts';
import { defineFeature } from '../core/feature.ts';
import { snowChainTarget } from './snowChainsModel.ts';

// The snow chains as the game meets them (#142): on foot by a Tor's or Crag's wheel, hold E to fit a chain from the bag in the back or take
// one off, while snow is lying or falling (or that wheel has one on), with the links clinking as you work and a click as the tensioner
// closes. Driven with chains on ground the snow doesn't cover, each chained wheel clanks. It takes the game as `game`, so a test can stand
// in for it (tests/snowChainsHost.test.js). The chains' rules are in snowChains.js, their look in snowChainsModel.js.

const REACH = 1.6; // m: only the wheel you are stood at, never one seen through the body from the far side
const STILL = 0.4; // m/s: a wheel is only worked on with the vehicle stopped, and a job under way is lost once it moves faster than this
const CLINK_EVERY = 0.7; // seconds between clinks while you hold E on a wheel
const CLANK_FROM = 1; // m/s: slower than this a chained wheel is quiet on the road
const LINKS_A_TURN = 8; // cross chains round a tyre: each slaps the road once a turn
const MAX_CLANKS = 25; // a second: faster than this is a rattle the panner can't tell apart anyway

/** A point in the world. */
interface Where { x: number; y: number; z: number }

/** A vehicle's body as the chains read it: its chains, speed, wheels and where it is. */
export interface ChainQuad {
  snowChains?: SnowChains | null;
  forwardSpeed?: number;
  isTipped?: boolean;
  model?: unknown;
  position?: Where;
  physics?: { wheelInfo?: ({ contact?: boolean; point?: Where } | undefined)[]; params?: { wheelRadius?: number } } | null;
}

/** A unit with chains it can have. */
export interface ChainUnit { quad: ChainQuad & { snowChains: SnowChains } }

/** What the chains read of the game: the units, you, your hands, the weather, the sound and the interactables. */
export interface ChainsGame {
  seed: number;
  units: { quad: ChainQuad }[];
  player: { isRiding: boolean };
  handsFull: boolean;
  world?: { weather?: { cover?: number; snow?: number; temperature?: number } | null } | null;
  audioHub?: (SoundHub & { useCue?(name: string): void }) | null;
  interaction: { add(thing: object): unknown };
}

const NEEDS = ['units', 'player', 'handsFull', 'interaction', 'seed'];
const isChainsGame = (g: object): g is ChainsGame => NEEDS.every((n) => n in g);
const hasChains = (u: { quad: ChainQuad }): u is ChainUnit => !!u.quad.snowChains?.canFit;

export class SnowChainsHost {
  declare game: ChainsGame;
  declare audio: ChainAudio;
  declare clinkIn: number;
  declare clankIn: number;
  declare clinks: () => number;

  /** `game`: units, player, handsFull, world (weather), audioHub, interaction. */
  constructor(game: ChainsGame) {
    this.game = game;
    this.clinks = stream(game.seed, 'chainClinks'); // when and on which wheel the links clink and clank
    this.audio = new ChainAudio(game.audioHub, stream(game.seed, 'chainSound'));
    this.clinkIn = 0;
    this.clankIn = 0;
  }

  /** The vehicles that can have chains on this farm (the Tor and the Crag, whichever there are). */
  get units(): ChainUnit[] {
    return this.game.units.filter(hasChains);
  }

  get weather(): { cover?: number; snow?: number; temperature?: number } | null {
    return this.game.world?.weather ?? null;
  }

  /** Snow lying or falling: when fitting a chain is worth showing. */
  get snowy(): boolean {
    const w = this.weather;
    return !!w && ((w.cover ?? 0) > 0.02 || (w.snow ?? 0) > 0);
  }

  get celsius(): number {
    return this.weather?.temperature ?? 10;
  }

  /** Whether you can work on wheel `i` of `unit` now: on foot, hands free, the vehicle stopped, and snow about or a chain to take off. */
  canWork(unit: ChainUnit, i: number): boolean {
    const q = unit.quad;
    if (this.game.player.isRiding || this.game.handsFull || q.isTipped) return false;
    if (Math.abs(q.forwardSpeed ?? 0) > STILL) return false;
    return q.snowChains.fitted[i] || this.snowy;
  }

  /** What holding E at wheel `i` says. */
  prompt(unit: ChainUnit, i: number): { action: string; hold: boolean; keys: never[] } {
    const c = unit.quad.snowChains;
    const wheel = WHEEL_NAMES[i];
    const done = c.progress[i] > 0 ? ` (${Math.round(c.progress[i] * 100)}%)` : '';
    if (c.fitted[i]) return { action: `Take the snow chain off the ${wheel} wheel${done}`, hold: true, keys: [] };
    const cold = !done && coldFactor(this.celsius, c.p) > 1.2 ? ', slowly with cold hands' : '';
    return { action: `Fit a snow chain to the ${wheel} wheel${done}${cold}`, hold: true, keys: [] };
  }

  /** One frame of holding E at wheel `i`. True while it is under way (the hold's own sound is the clinking). */
  work(unit: ChainUnit, i: number, dt: number): boolean {
    if (!this.canWork(unit, i)) return false;
    const q = unit.quad;
    const r = q.snowChains.work(i, dt, this.celsius);
    if (!r) return false;
    const at = wheelAt(q, i);
    this.clinkIn -= dt;
    if (r === 'done') {
      this.game.audioHub?.useCue?.('latch'); // the tensioner snapped shut, or opened
      this.audio.play('clink', at, 0.9);
      this.clinkIn = CLINK_EVERY;
    } else if (this.clinkIn <= 0) {
      this.clinkIn = CLINK_EVERY * (0.7 + this.clinks() * 0.6);
      this.audio.play('clink', at, 0.5);
    }
    return true;
  }

  /** Adds an interactable at each wheel of each vehicle that can have chains. `target(model, i)` is the box to look at. */
  setUp(target: (model: unknown, i: number) => unknown): void {
    for (const unit of this.units) this.addWheels(unit, target);
  }

  /** The wheels' interactables for one vehicle: at the load for each, and for one the vehicle mover brings in the day (#1347). */
  addWheels(unit: ChainUnit, target: (model: unknown, i: number) => unknown): void {
    for (let i = 0; i < unit.quad.snowChains.fitted.length; i++) {
      const box = target(unit.quad.model, i);
      if (!box) continue;
      this.game.interaction.add({
        target: box,
        priority: 1, // the wheel wins over the vehicle's own box round the whole of it...
        range: () => REACH, // ...so only close to it, or the far wheel would take E from the near side
        isAvailable: () => this.canWork(unit, i),
        prompt: () => this.prompt(unit, i),
        feedback: 'hold',
        interact: () => {},
        hold: (dt: number) => this.work(unit, i, dt),
        holdSound: 'own', // the chain's clinks and the tensioner's latch
      });
    }
  }

  /** How many clanks a second the chained wheels of `q` make now, off the snow (0 when none are on, it is slow or it is on snow). */
  clankRate(q: ChainQuad): number {
    const c = q.snowChains;
    const speed = Math.abs(q.forwardSpeed ?? 0);
    if (!c?.count || speed < CLANK_FROM) return 0;
    const snow = this.weather?.cover ?? 0;
    let wheels = 0;
    const info = q.physics?.wheelInfo ?? [];
    for (let i = 0; i < c.fitted.length; i++) if (c.offSnow(i, snow) && (info[i]?.contact ?? true)) wheels++;
    const radius = q.physics?.params?.wheelRadius ?? 0.38;
    // One wheel's links heard as clanks; more wheels blur into each other, so they thicken it rather than multiply it.
    return Math.min(MAX_CLANKS, (Math.sqrt(wheels / c.fitted.length) * speed * LINKS_A_TURN) / (2 * Math.PI * radius));
  }

  update(dt: number): void {
    for (const unit of this.units) {
      const q = unit.quad;
      if (Math.abs(q.forwardSpeed ?? 0) > STILL) q.snowChains.drop();
    }
    // The clank: from the nearest vehicle making one (there are at most two, and seldom both on the road at once).
    let best: { unit: ChainUnit; rate: number } | null = null;
    for (const unit of this.units) {
      const rate = this.clankRate(unit.quad);
      if (rate > 0 && (!best || rate > best.rate)) best = { unit, rate };
    }
    if (!best) return;
    this.clankIn -= dt;
    if (this.clankIn > 0) return;
    this.clankIn = (1 / best.rate) * (0.6 + this.clinks() * 0.8); // links don't land in step
    const q = best.unit.quad;
    const wheel = Math.floor(this.clinks() * 4);
    this.audio.play('clank', wheelAt(q, q.snowChains.fitted[wheel] ? wheel : q.snowChains.fitted.indexOf(true)), Math.min(1, Math.abs(q.forwardSpeed ?? NaN) / 12));
  }
}

/** Where wheel `i` of `q` meets the ground, or the vehicle's middle. */
function wheelAt(q: ChainQuad, i: number): Where {
  const w = q.physics?.wheelInfo?.[i];
  return w?.point ?? q.position ?? { x: 0, y: 0, z: 0 };
}

// On the feature list (src/features.ts, #1885): hold E at a Tor's or Crag's wheel on foot to fit a chain or take one off.
export const snowChainsFeature = defineFeature({
  name: 'updateSnowChains',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'sound',
  needs: ['audioHub', 'handsFull', 'interaction', 'player', 'seed', 'units', 'world'],
  field: 'snowChainsHost',
  setup: (game) => {
    if (!isChainsGame(game)) throw new Error('updateSnowChains needs the units, you, your hands and the interactables');
    const host = new SnowChainsHost(game);
    host.setUp((model, i) => {
      // A vehicle's model in play is always three's; the JavaScript threw finding the chains on anything else, as this does, naming it.
      if (!(model instanceof THREE.Object3D)) throw new TypeError('updateSnowChains: a vehicle with no model');
      return snowChainTarget(model, i);
    });
    return host;
  },
  update: (host, frame) => host.update(frame.dt),
});
