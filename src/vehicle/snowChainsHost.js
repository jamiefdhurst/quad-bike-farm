import { WHEEL_NAMES, coldFactor } from './snowChains.js';
import { ChainAudio } from '../audio/chainAudio.js';
import { defineFeature } from '../core/feature.ts';
import { snowChainTarget } from './snowChainsModel.js';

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

export class SnowChainsHost {
  /** @param {object} game  units, player, handsFull, world (weather), audioHub, interaction */
  constructor(game) {
    this.game = game;
    this.audio = new ChainAudio(game.audioHub);
    this.clinkIn = 0;
    this.clankIn = 0;
  }

  /** The vehicles that can have chains on this farm (the Tor and the Crag, whichever there are). */
  get units() {
    return this.game.units.filter((u) => u.quad.snowChains?.canFit);
  }

  get weather() {
    return this.game.world?.weather ?? null;
  }

  /** Snow lying or falling: when fitting a chain is worth showing. */
  get snowy() {
    const w = this.weather;
    return !!w && ((w.cover ?? 0) > 0.02 || (w.snow ?? 0) > 0);
  }

  get celsius() {
    return this.weather?.temperature ?? 10;
  }

  /** Whether you can work on wheel `i` of `unit` now: on foot, hands free, the vehicle stopped, and snow about or a chain to take off. */
  canWork(unit, i) {
    const q = unit.quad;
    if (this.game.player.isRiding || this.game.handsFull || q.isTipped) return false;
    if (Math.abs(q.forwardSpeed ?? 0) > STILL) return false;
    return q.snowChains.fitted[i] || this.snowy;
  }

  /** What holding E at wheel `i` says. */
  prompt(unit, i) {
    const c = unit.quad.snowChains;
    const wheel = WHEEL_NAMES[i];
    const done = c.progress[i] > 0 ? ` (${Math.round(c.progress[i] * 100)}%)` : '';
    if (c.fitted[i]) return { action: `Take the snow chain off the ${wheel} wheel${done}`, hold: true, keys: [] };
    const cold = !done && coldFactor(this.celsius, c.p) > 1.2 ? ', slowly with cold hands' : '';
    return { action: `Fit a snow chain to the ${wheel} wheel${done}${cold}`, hold: true, keys: [] };
  }

  /** One frame of holding E at wheel `i`. True while it is under way (the hold's own sound is the clinking). */
  work(unit, i, dt) {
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
      this.clinkIn = CLINK_EVERY * (0.7 + Math.random() * 0.6);
      this.audio.play('clink', at, 0.5);
    }
    return true;
  }

  /** Adds an interactable at each wheel of each vehicle that can have chains. `target(model, i)` is the box to look at. */
  setUp(target) {
    for (const unit of this.units) this.addWheels(unit, target);
  }

  /** The wheels' interactables for one vehicle: at the load for each, and for one the vehicle mover brings in the day (#1347). */
  addWheels(unit, target) {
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
        hold: (dt) => this.work(unit, i, dt),
      });
    }
  }

  /** How many clanks a second the chained wheels of `q` make now, off the snow (0 when none are on, it is slow or it is on snow). */
  clankRate(q) {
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

  update(dt) {
    for (const unit of this.units) {
      const q = unit.quad;
      if (Math.abs(q.forwardSpeed ?? 0) > STILL) q.snowChains.drop();
    }
    // The clank: from the nearest vehicle making one (there are at most two, and seldom both on the road at once).
    let best = null;
    for (const unit of this.units) {
      const rate = this.clankRate(unit.quad);
      if (rate > 0 && (!best || rate > best.rate)) best = { unit, rate };
    }
    if (!best) return;
    this.clankIn -= dt;
    if (this.clankIn > 0) return;
    this.clankIn = (1 / best.rate) * (0.6 + Math.random() * 0.8); // links don't land in step
    const q = best.unit.quad;
    const wheel = Math.floor(Math.random() * 4);
    this.audio.play('clank', wheelAt(q, q.snowChains.fitted[wheel] ? wheel : q.snowChains.fitted.indexOf(true)), Math.min(1, Math.abs(q.forwardSpeed) / 12));
  }
}

/** Where wheel `i` of `q` meets the ground, or the vehicle's middle. */
function wheelAt(q, i) {
  const w = q.physics?.wheelInfo?.[i];
  return w?.point ?? q.position ?? { x: 0, y: 0, z: 0 };
}

// On the feature list (src/features.js, #1885): hold E at a Tor's or Crag's wheel on foot to fit a chain or take one off.
export const snowChainsFeature = defineFeature({
  name: 'updateSnowChains',
  stage: 'farm features: remarks and rides',
  needs: ['audioHub', 'handsFull', 'interaction', 'player', 'units', 'world'],
  field: 'snowChainsHost',
  setup: (game) => {
    const host = new SnowChainsHost(game);
    host.setUp(snowChainTarget);
    return host;
  },
  update: (host, frame) => host.update(frame.dt),
});
