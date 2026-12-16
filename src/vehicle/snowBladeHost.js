import { angleName, BLADE_REACH, BLADE_WIDTH } from './snowBlade.js';
import { pushLoad, packAfter, DEFAULT_SNOW_CLEAR_PARAMS } from '../world/snowClear.js';
import { defineFeature } from '../core/feature.ts';
import { snowBladeTarget } from './snowBladeModel.js';

// The snow blade as the game meets it (#141): T from the RB300's seat lets it down or winds it up on the winch, with the winch heard while it
// moves; on foot, E at the blade moves its angle pin; and the prompt from the seat says which way T will take it. It takes the game as
// `game`, so a test can stand in for it (tests/snowBladeHost.test.js). The blade's rules are in snowBlade.js, its look in snowBladeModel.js.
// Let down on a moving RB300 it scrapes the snow off the strip it passes over and piles it beside it (world/snowClear.js, #1344), which
// loads the engine and packs snow on its face.

const CREAK_EVERY = 0.55; // seconds between the winch's groans while it is working the blade
const PROMPT_BELOW = 2; // m/s: the seat's prompt only shows at a crawl or stopped, not all the way down the lane
const SCRAPE_STEP = 0.25; // metres the blade moves between scrapes of the grid (a byte a cell keeps a smaller step's ridge from adding up)

export class SnowBladeHost {
  /** @param {object} game  units, hud, audioHub, handsFull, winchAudio, trailerOf */
  constructor(game) {
    this.game = game;
    this.creakIn = 0;
    this.last = null; // where the blade's foot was at its last scrape, while it is pushing
    this.depth = 0; // the snow it met there, cover units
    this.loading = false; // it has put a load on the engine, to take off again when it stops
  }

  /** The RB300 with a blade it could have (the one vehicle that can), if this farm has one. */
  get unit() {
    return this.game.units.find((u) => u.quad.snowBlade?.canFit) ?? null;
  }

  /** T from the seat: wind it up, or let it down. */
  toggle(unit) {
    const blade = unit.quad.snowBlade;
    if (!blade.toggleLift()) return false;
    this.game.audioHub.useCue('latch'); // the winch's switch
    this.creakIn = 0;
    return true;
  }

  /** E on foot at the blade: the angle pin pulled and dropped in the next hole (its interactable's feedback is the latch). */
  nextAngle(unit) {
    return unit.quad.snowBlade.nextAngle();
  }

  /** What E at the blade says. */
  footPrompt(unit) {
    const blade = unit.quad.snowBlade;
    const next = blade.angle === 0 ? 'left' : blade.angle > 0 ? 'right' : 'straight';
    return { action: next === 'straight' ? 'Set the snow blade straight' : `Angle the snow blade to the ${next}`, keys: [] };
  }

  /** The seat's prompt riding the RB300 with a blade on, or null. */
  seatPrompt(ridden) {
    const unit = this.unit;
    if (!unit || ridden !== unit || !unit.quad.snowBlade.fitted || Math.abs(unit.quad.forwardSpeed) > PROMPT_BELOW || this.game.trailerOf?.(unit.quad)) return null;
    const blade = unit.quad.snowBlade;
    const angle = angleName(blade.angle);
    return { info: `Snow blade ${blade.lowered ? 'down' : 'up'}${angle === 'straight' ? '' : `, angled ${angle}`}`, keys: [['T', blade.lowered ? 'Wind it up' : 'Let it down']] };
  }

  /** Where the middle of the blade's foot is now, { x, z }: ahead of the quad along the way it faces. */
  bladeFoot(q) {
    const yaw = q.yaw ?? 0;
    return { x: q.position.x + Math.sin(yaw) * BLADE_REACH, z: q.position.z + Math.cos(yaw) * BLADE_REACH };
  }

  /**
   * The blade let down on a moving RB300, whoever drives it: scrapes the strip it has passed over since the last step, puts the push on the
   * engine (`pto.load`, as a hydraulic fitting's would be) and packs snow on its face, which slides off once it is wound up.
   */
  plough(dt, unit) {
    const g = this.game;
    const q = unit.quad;
    const blade = q.snowBlade;
    const p = g.snowClearParams ?? DEFAULT_SNOW_CLEAR_PARAMS;
    const cover = g.weather?.cover ?? 0;
    const speed = q.forwardSpeed;
    const pushing = !!g.snowClear && blade.down && speed >= p.minSpeed && cover > 0.01;
    if (!pushing) {
      this.last = null;
      this.depth = 0;
      if (this.loading) q.pto.load = 0;
      this.loading = false;
      blade.pack = packAfter(blade.pack, dt, { raised: blade.fitted && blade.lift > 0.5 }, p);
      return;
    }
    const at = this.bladeFoot(q);
    if (!this.last) this.last = at;
    else if (Math.hypot(at.x - this.last.x, at.z - this.last.z) >= SCRAPE_STEP) {
      this.depth = g.snowClear.clearAlong(this.last, at, { width: BLADE_WIDTH, yaw: blade.yaw(), cover }).depth;
      this.last = at;
    }
    q.pto.load = pushLoad(this.depth, speed, p);
    this.loading = true;
    blade.pack = packAfter(blade.pack, dt, { depth: this.depth, pushing: true }, p);
  }

  /** Clears the strip `metres` long behind where the blade is now, as if it had been pushed there (the console's `plough <metres>`). */
  ploughBehind(unit, metres) {
    const g = this.game;
    const q = unit.quad;
    const cover = g.weather?.cover ?? 0;
    const end = this.bladeFoot(q);
    const yaw = q.yaw ?? 0;
    const start = { x: end.x - Math.sin(yaw) * metres, z: end.z - Math.cos(yaw) * metres };
    const steps = Math.max(1, Math.round(metres / SCRAPE_STEP));
    let last = start;
    for (let i = 1; i <= steps; i++) {
      const now = { x: start.x + ((end.x - start.x) * i) / steps, z: start.z + ((end.z - start.z) * i) / steps };
      g.snowClear.clearAlong(last, now, { width: BLADE_WIDTH, yaw: q.snowBlade.yaw(), cover });
      last = now;
    }
  }

  update(dt, ridden, input) {
    const unit = this.unit;
    if (!unit) return;
    const q = unit.quad;
    const blade = q.snowBlade;
    // With a trailer on the hook T is the trailer's (its tip, its ramps), so the blade stays as it is until it is off.
    if (ridden === unit && blade.fitted && input.wasPressed('KeyT') && !q.isTipped && !this.game.handsFull && !this.game.trailerOf?.(q)) this.toggle(unit);
    this.plough(dt, unit);
    if (!blade.update(dt)) return;
    this.creakIn -= dt;
    if (this.creakIn <= 0) {
      this.creakIn = CREAK_EVERY;
      const at = q.position;
      this.game.winchAudio?.creak(blade.lowered ? 0.25 : 0.55, { x: at.x, y: at.y + 0.5, z: at.z }); // winding it up works it harder
    }
  }
}

// On the feature list (src/features.js, #1885): T from the seat, and E on foot at the blade moves its angle pin.
export const snowBladeFeature = defineFeature({
  name: 'updateSnowBlade',
  stage: 'farm features: remarks and rides',
  needs: ['audioHub', 'handsFull', 'interaction', 'player', 'snowClear', 'snowClearParams', 'trailerOf', 'units', 'weather', 'winchAudio'],
  field: 'snowBladeHost',
  setup: (game) => {
    const host = new SnowBladeHost(game);
    const bladeUnit = host.unit;
    if (bladeUnit) {
      game.interaction.add({
        target: snowBladeTarget(bladeUnit.quad.model),
        isAvailable: () => bladeUnit.quad.snowBlade.fitted && !game.player.isRiding && !game.handsFull,
        prompt: () => host.footPrompt(bladeUnit),
        feedback: 'latch',
        interact: () => host.nextAngle(bladeUnit),
      });
    }
    return host;
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden, frame.input),
});
