import { angleName } from './snowBlade.js';

// The snow blade as the game meets it (#141): T from the RB300's seat lets it down or winds it up on the winch, with the winch heard while it
// moves; on foot, E at the blade moves its angle pin; and the prompt from the seat says which way T will take it. It takes the game as
// `game`, so a test can stand in for it (tests/snowBladeHost.test.js). The blade's rules are in snowBlade.js, its look in snowBladeModel.js.

const CREAK_EVERY = 0.55; // seconds between the winch's groans while it is working the blade
const PROMPT_BELOW = 2; // m/s: the seat's prompt only shows at a crawl or stopped, not all the way down the lane

export class SnowBladeHost {
  /** @param {object} game  units, hud, audioHub, handsFull, winchAudio, trailerOf */
  constructor(game) {
    this.game = game;
    this.creakIn = 0;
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

  update(dt, ridden, input) {
    const unit = this.unit;
    if (!unit) return;
    const q = unit.quad;
    const blade = q.snowBlade;
    // With a trailer on the hook T is the trailer's (its tip, its ramps), so the blade stays as it is until it is off.
    if (ridden === unit && blade.fitted && input.wasPressed('KeyT') && !q.isTipped && !this.game.handsFull && !this.game.trailerOf?.(q)) this.toggle(unit);
    if (!blade.update(dt)) return;
    this.creakIn -= dt;
    if (this.creakIn <= 0) {
      this.creakIn = CREAK_EVERY;
      const at = q.position;
      this.game.winchAudio?.creak(blade.lowered ? 0.25 : 0.55, { x: at.x, y: at.y + 0.5, z: at.z }); // winding it up works it harder
    }
  }
}
