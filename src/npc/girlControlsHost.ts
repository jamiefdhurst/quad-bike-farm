// The wipers, the fuel tap and the hazards on the vehicles the girls drive, in the running game: what is going on round each vehicle goes to
// its `GirlHands` (girlControls.js, pure and tested), and what that says to press and say is done here. game.ts builds this and calls
// update() inside the frame guard.

import { GirlHands, GIRL_CONTROLS_PARAMS, GIRL_CONTROLS_PARAM_RANGES, type TapFuel } from './girlControls.ts';
import { TUNE } from '../core/tuning.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { onTarmac } from './tarmac.ts';
import { stream } from '../core/random.ts';

interface Flat { x: number, z: number }

/** Her drive as this reads it: whether it is a parking one, its phase, and whether it means to stall. */
interface StopDrive { park?: unknown, phase?: string, stalls?: unknown }

/** A vehicle as her hands on its controls read and press them. */
interface HandsQuad {
  position: Flat;
  speed: number;
  wipers?: { setting: string, speeds: string[], set(setting: string): void } | null;
  signals?: { mode: string, set(mode: string): void } | null;
  fuel?: (TapFuel & { tap: string }) | null;
  girlHands?: GirlHands;
  rider?: unknown;
  passenger?: unknown;
  backRider?: unknown;
  engine: { setIgnition(on: boolean): void };
}
interface HandsUnit { id: string, quad: HandsQuad, engine: { isRunning: boolean }, cabMist?: { grid: { cover: number } } | null }
interface HandsGirl {
  quad?: unknown;
  stranded?: { kind: string } | null;
  drive?: StopDrive | null;
  character: { id: string };
  params: { wipersForget?: number, tapTidy?: number };
  fsm: { is(...states: string[]): boolean };
  voice: { say(line: string): unknown };
}

/** The game as the girls' hands on the controls read it. */
interface ControlsGame {
  seed: number;
  riddenUnit: unknown;
  units: HandsUnit[];
  companions: HandsGirl[];
  player: { position: Flat };
  weather: { rain: number };
  workLight: { job?: { vehicle?: string } | null };
  world: { roads?: { road(name: string): unknown, onRoad(name: string, x: number, z: number): boolean } | null, covered?(x: number, z: number): boolean };
}
// Everything it reads is made before the list is set up, but read only in update; a stand-in game may leave some out.
const isControlsGame = (g: object): g is ControlsGame => 'units' in g && 'companions' in g;

/**
 * Whether her drive has stopped on purpose, which isn't being stopped in the road: pulling up or parking, a pause to look at something, and
 * the first start of a drive (cranking a cold one where you left it). A stall and its restart, or waiting in the road, still count.
 */
export function stoppingOnPurpose(drive: StopDrive | null | undefined): boolean {
  if (!drive || drive.park) return true;
  const ph = drive.phase;
  return ph === 'stop' || ph === 'done' || ph === 'pause' || (ph === 'start' && !drive.stalls);
}

export class GirlControlsHost {
  declare g: ControlsGame;
  /** what she forgets to put on or off, from the day's seed */
  random: () => number;

  constructor(game: object) {
    if (!isControlsGame(game)) throw new TypeError('GirlControlsHost needs the vehicles and the girls');
    this.g = game;
    this.random = stream(game.seed, 'girlHands');
  }

  /**
   * Wipers on in rain or mist and off when she parks, Amy's tap off when she parks and to reserve when it runs low, and the hazards when she
   * is stuck or stopped in the road. Only what a girl did is undone, never what you did.
   */
  update(dt: number): void {
    const g = this.g;
    const ridden = g.riddenUnit;
    const road = g.world.roads?.road('farm') ? g.world.roads : null;
    const you = g.player.position;
    for (const u of g.units) {
      const q = u.quad;
      if (!q.wipers && !q.signals && (!q.fuel || q.fuel.params.noTap)) continue;
      const hands = (q.girlHands ??= new GirlHands());
      const on = g.companions.filter((c) => c.quad === q);
      const driver = on.find((c) => c.fsm.is('driving'));
      const stuck = on.find((c) => c.stranded);
      const drive = driver?.drive;
      const covered = !!g.world.covered?.(q.position.x, q.position.z);
      const out = hands.update(dt, {
        ridden: u === ridden,
        driver: driver?.character.id ?? null,
        forgets: driver?.params.wipersForget ?? 0,
        tidy: driver?.params.tapTidy ?? 0,
        rain: covered ? 0 : g.weather.rain,
        misted: u.cabMist?.grid.cover ?? 0,
        wipers: q.wipers ? { setting: q.wipers.setting, speeds: q.wipers.speeds } : null,
        fuel: q.fuel ?? null,
        running: u.engine.isRunning,
        aboard: !!(q.rider || q.passenger || q.backRider) || on.some((c) => c.fsm.is('seated', 'mounting', 'driving')),
        keepTap: g.workLight.job?.vehicle === u.id,
        signals: q.signals?.mode ?? null,
        stranded: stuck?.stranded ? stuck.stranded.kind : null, // she was found by being stranded
        onRoad: !!road && onTarmac(road, q.position.x, q.position.z),
        stopping: stoppingOnPurpose(drive),
        speed: Math.abs(q.speed),
        youDist: Math.hypot(you.x - q.position.x, you.z - q.position.z),
      }, this.random);
      // Each is said only for what the vehicle has, so the checks below never skip one.
      if (out.wipers && q.wipers) q.wipers.set(out.wipers);
      if (out.ignitionOff) q.engine.setIgnition(false);
      if (out.tap && q.fuel) q.fuel.tap = out.tap;
      if (out.signals && q.signals) q.signals.set(out.signals);
      for (const s of out.say) g.companions.find((c) => c.character.id === s.girl)?.voice.say(s.line);
    }
  }
}

// On the feature list (src/features.ts, #1885): run straight after the four-wheel drive's line in Game.frame.
export const girlControlsFeature = defineFeature({
  name: 'updateGirlControls',
  stage: 'farm features: faults',
  tier: 'tenth',
  why: 'notices',
  needs: ['companions', 'player', 'riddenUnit', 'seed', 'units', 'weather', 'workLight', 'world'],
  field: 'girlControls',
  tuning: () => [tuningGroup(TUNE.girlsMoving, 'Girls at the controls', GIRL_CONTROLS_PARAMS, GIRL_CONTROLS_PARAM_RANGES)], // indicators, wet brakes, the lights, the bowl's drain, wipers, fuel tap, hazards
  setup: (game) => new GirlControlsHost(game),
  update: (host, frame) => host.update(frame.dt),
});
