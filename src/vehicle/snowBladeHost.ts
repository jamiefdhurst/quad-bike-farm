import { angleName, BLADE_REACH, BLADE_WIDTH } from './snowBlade.ts';
import type { SnowBlade } from './snowBlade.ts';
import { pushLoad, packAfter, DEFAULT_SNOW_CLEAR_PARAMS } from '../world/snowClear.ts';
import { defineFeature } from '../core/feature.ts';
import { snowBladeTarget } from './snowBladeModel.ts';
import type { Object3D } from 'three';

// The snow blade as the game meets it (#141): T from the RB300's seat lets it down or winds it up on the winch, with the winch heard while it
// moves; on foot, E at the blade moves its angle pin; and the prompt from the seat says which way T will take it. It takes the game as
// `game`, so a test can stand in for it (tests/snowBladeHost.test.js). The blade's rules are in snowBlade.js, its look in snowBladeModel.ts.
// Let down on a moving RB300 it scrapes the snow off the strip it passes over and piles it beside it (world/snowClear.ts, #1344), which
// loads the engine and packs snow on its face.

const CREAK_EVERY = 0.55; // seconds between the winch's groans while it is working the blade
const PROMPT_BELOW = 2; // m/s: the seat's prompt only shows at a crawl or stopped, not all the way down the lane
const SCRAPE_STEP = 0.25; // metres the blade moves between scrapes of the grid (a byte a cell keeps a smaller step's ridge from adding up)

/** A point on the ground plan. */
interface Spot { x: number; z: number }

/** The RB300's body as the blade reads it. */
export interface BladeQuad {
  snowBlade?: SnowBlade | null;
  forwardSpeed: number;
  isTipped?: boolean;
  yaw?: number;
  model: Object3D;
  position: { x: number; y: number; z: number };
  pto: { load: number };
}

/** A unit with a blade it can have. */
export interface BladeUnit { quad: BladeQuad & { snowBlade: SnowBlade } }

/** What the blade reads of the game: the units, the sound, your hands and the snow. Some are built after it is set up, so may be missing. */
export interface BladeGame {
  units: { quad: BladeQuad }[];
  audioHub: { useCue(name: string): void };
  handsFull: boolean;
  player: { isRiding: boolean };
  interaction: { add(thing: object): unknown };
  trailerOf?: (quad: unknown) => unknown;
  winchAudio?: { creak(strength: number, at: { x: number; y: number; z: number }): void } | null;
  weather?: { cover?: number } | null;
  snowClear?: { clearAlong(a: Spot, b: Spot, o: { width: number; yaw: number; cover: number }): { depth: number } } | null;
  snowClearParams?: typeof DEFAULT_SNOW_CLEAR_PARAMS | null;
}

/** The keys a frame reads. */
interface BladeInput { wasPressed(code: string): boolean }

const NEEDS = ['units', 'audioHub', 'handsFull', 'player', 'interaction'];
const isBladeGame = (g: object): g is BladeGame => NEEDS.every((n) => n in g);
const isBladeInput = (i: object): i is BladeInput => 'wasPressed' in i;
const hasBlade = (u: { quad: BladeQuad }): u is BladeUnit => !!u.quad.snowBlade?.canFit;

export class SnowBladeHost {
  declare game: BladeGame;
  declare creakIn: number;
  declare last: Spot | null;
  declare depth: number;
  declare loading: boolean;

  /** `game`: units, hud, audioHub, handsFull, winchAudio, trailerOf. */
  constructor(game: BladeGame) {
    this.game = game;
    this.creakIn = 0;
    this.last = null; // where the blade's foot was at its last scrape, while it is pushing
    this.depth = 0; // the snow it met there, cover units
    this.loading = false; // it has put a load on the engine, to take off again when it stops
  }

  /** The RB300 with a blade it could have (the one vehicle that can), if this farm has one. */
  get unit(): BladeUnit | null {
    return this.game.units.find(hasBlade) ?? null;
  }

  /** T from the seat: wind it up, or let it down. */
  toggle(unit: BladeUnit): boolean {
    const blade = unit.quad.snowBlade;
    if (!blade.toggleLift()) return false;
    this.game.audioHub.useCue('latch'); // the winch's switch
    this.creakIn = 0;
    return true;
  }

  /** E on foot at the blade: the angle pin pulled and dropped in the next hole (its interactable's feedback is the latch). */
  nextAngle(unit: BladeUnit): number | null {
    return unit.quad.snowBlade.nextAngle();
  }

  /** What E at the blade says. */
  footPrompt(unit: BladeUnit): { action: string; keys: never[] } {
    const blade = unit.quad.snowBlade;
    const next = blade.angle === 0 ? 'left' : blade.angle > 0 ? 'right' : 'straight';
    return { action: next === 'straight' ? 'Set the snow blade straight' : `Angle the snow blade to the ${next}`, keys: [] };
  }

  /** The seat's prompt riding the RB300 with a blade on, or null. */
  seatPrompt(ridden: unknown): { info: string; keys: string[][] } | null {
    const unit = this.unit;
    if (!unit || ridden !== unit || !unit.quad.snowBlade.fitted || Math.abs(unit.quad.forwardSpeed) > PROMPT_BELOW || this.game.trailerOf?.(unit.quad)) return null;
    const blade = unit.quad.snowBlade;
    const angle = angleName(blade.angle);
    return { info: `Snow blade ${blade.lowered ? 'down' : 'up'}${angle === 'straight' ? '' : `, angled ${angle}`}`, keys: [['T', blade.lowered ? 'Wind it up' : 'Let it down']] };
  }

  /** Where the middle of the blade's foot is now, { x, z }: ahead of the quad along the way it faces. */
  bladeFoot(q: BladeQuad): Spot {
    const yaw = q.yaw ?? 0;
    return { x: q.position.x + Math.sin(yaw) * BLADE_REACH, z: q.position.z + Math.cos(yaw) * BLADE_REACH };
  }

  /**
   * The blade let down on a moving RB300, whoever drives it: scrapes the strip it has passed over since the last step, puts the push on the
   * engine (`pto.load`, as a hydraulic fitting's would be) and packs snow on its face, which slides off once it is wound up.
   */
  plough(dt: number, unit: BladeUnit): void {
    const g = this.game;
    const q = unit.quad;
    const blade = q.snowBlade;
    const p = g.snowClearParams ?? DEFAULT_SNOW_CLEAR_PARAMS;
    const cover = g.weather?.cover ?? 0;
    const speed = q.forwardSpeed;
    const snowClear = g.snowClear;
    const pushing = !!snowClear && blade.down && speed >= p.minSpeed && cover > 0.01;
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
      this.depth = snowClear.clearAlong(this.last, at, { width: BLADE_WIDTH, yaw: blade.yaw(), cover }).depth;
      this.last = at;
    }
    q.pto.load = pushLoad(this.depth, speed, p);
    this.loading = true;
    blade.pack = packAfter(blade.pack, dt, { depth: this.depth, pushing: true }, p);
  }

  /** Clears the strip `metres` long behind where the blade is now, as if it had been pushed there (the console's `plough <metres>`). */
  ploughBehind(unit: BladeUnit, metres: number): void {
    const g = this.game;
    const q = unit.quad;
    const cover = g.weather?.cover ?? 0;
    const end = this.bladeFoot(q);
    const yaw = q.yaw ?? 0;
    const start = { x: end.x - Math.sin(yaw) * metres, z: end.z - Math.cos(yaw) * metres };
    const steps = Math.max(1, Math.round(metres / SCRAPE_STEP));
    const snowClear = g.snowClear;
    if (!snowClear) throw new TypeError('there is no snow clearing on this farm to plough'); // (as the JavaScript threw, reaching for it)
    let last = start;
    for (let i = 1; i <= steps; i++) {
      const now = { x: start.x + ((end.x - start.x) * i) / steps, z: start.z + ((end.z - start.z) * i) / steps };
      snowClear.clearAlong(last, now, { width: BLADE_WIDTH, yaw: q.snowBlade.yaw(), cover });
      last = now;
    }
  }

  update(dt: number, ridden: unknown, input: object): void {
    const unit = this.unit;
    if (!unit) return;
    const q = unit.quad;
    const blade = q.snowBlade;
    // With a trailer on the hook T is the trailer's (its tip, its ramps), so the blade stays as it is until it is off.
    if (ridden === unit && blade.fitted && isBladeInput(input) && input.wasPressed('KeyT') && !q.isTipped && !this.game.handsFull && !this.game.trailerOf?.(q)) this.toggle(unit);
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

// On the feature list (src/features.ts, #1885): T from the seat, and E on foot at the blade moves its angle pin.
export const snowBladeFeature = defineFeature({
  name: 'updateSnowBlade',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  needs: ['audioHub', 'handsFull', 'interaction', 'player', 'snowClear', 'snowClearParams', 'trailerOf', 'units', 'weather', 'winchAudio'],
  field: 'snowBladeHost',
  setup: (game) => {
    if (!isBladeGame(game)) throw new Error('updateSnowBlade needs the units, the sound, you, your hands and the interactables');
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
