// The girls working a vehicle's controls as you have to: indicators before a turn (an arm out on the lane where there are none), brakes pumped dry after water, a quad put back in 2WD when
// she gets off, the lights off when she parks, Amy opening the sediment bowl's drain, the wipers in rain or mist, the fuel tap off when Amy
// parks and to reserve when it runs low, and the hazards when she is stuck or stopped in the road. Pure logic, no Three.js: herDriving.js
// and game.ts ask, and do the pressing.

import { girlWiperSetting } from '../vehicle/wipers.ts';

export const DEFAULT_GIRL_CONTROLS_PARAMS = {
  signalTurn: 0.6, // radians: a turn at least this sharp coming up and she signals it (about 35 degrees)
  signalWithin: 16, // metres before the turn she puts the indicator on
  signalGive: 9, // seconds after which a stalk that has not cancelled itself (the turn never came) is put off by hand
  armIn: 5, // metres before the turn she takes an arm signal back in, to turn with both hands on the bars
  armRate: 3, // how fast (per second) her arm goes out to signal and back to the bar
  pumpWet: 0.35, // wetness (0..1) of her brakes before she pumps them dry
  pumpSpeed: 2, // m/s: she needs to be rolling for the pads to wipe
  pumpEvery: 0.9, // seconds from one dab of the brake to the next
  pumpHold: 0.35, // share of that she holds each dab
  pumpBrake: 0.4, // how hard she dabs it (0..1)
  remarkWet: 0.5, // wetness at which she says her brakes are wet
  bowlFrom: 0.25, // how full of water (0..1) the sediment bowl has to be before Amy opens the drain
  darkAbove: 0.5, // how dark before she puts the lights on to drive
  mistFrom: 0.35, // how misted (0..1 of the glass) before she puts the wipers on for it, rain or not
  forgetSay: 8, // seconds of rain or mist on a screen she forgot the wipers for before she says it is useless and puts them on
  reserveAt: 0.3, // litres the tap can still reach on ON when she turns it to reserve
  reserveBack: 1, // litres over the reserve in the tank before she puts a tap she turned to reserve back on
  tapWithin: 15, // seconds after she gets off in which Amy switches off and turns the tap off, once nobody is on it (she has walked away after)
  laneStopAfter: 6, // seconds stopped in the road before she puts the hazards on
  stopSpeed: 0.3, // m/s under which she counts as stopped (for the hazards)
  moveSpeed: 1.2, // m/s over which she has moved off again and the hazards go off
  youWithin: 12, // metres: you have arrived, and the hazards go off
};

export const GIRL_CONTROLS_PARAM_RANGES = {
  signalTurn: [0.2, 1.5, 0.05],
  signalWithin: [4, 40, 1],
  signalGive: [3, 30, 1],
  armIn: [0, 15, 0.5],
  armRate: [0.5, 10, 0.5],
  pumpWet: [0.05, 1, 0.05],
  pumpSpeed: [0.5, 8, 0.1],
  pumpEvery: [0.3, 3, 0.05],
  pumpHold: [0.1, 0.8, 0.05],
  pumpBrake: [0.1, 1, 0.05],
  remarkWet: [0.1, 1, 0.05],
  bowlFrom: [0.05, 1, 0.05],
  darkAbove: [0, 1, 0.05],
  mistFrom: [0.05, 1, 0.05],
  forgetSay: [1, 30, 1],
  reserveAt: [0, 2, 0.05],
  reserveBack: [0, 5, 0.1],
  tapWithin: [2, 60, 1],
  laneStopAfter: [1, 30, 1],
  stopSpeed: [0.05, 1, 0.05],
  moveSpeed: [0.3, 4, 0.1],
  youWithin: [3, 40, 1],
};

export const GIRL_CONTROLS_PARAMS = { ...DEFAULT_GIRL_CONTROLS_PARAMS }; // shared by the drivers and game.ts, registered once

/** The girls' controls tuning. */
export type GirlControlsParams = typeof DEFAULT_GIRL_CONTROLS_PARAMS;

interface Flat { x: number, z: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Which way to signal for the corner at `wp`: `from` is where she is, `next` the point after. 'left' (positive heading change, as the bars),
 * 'right', or null if it is not a sharp enough turn or not near enough yet. Headings are as a quad's yaw: atan2(dx, dz).
 */
export function signalFor(from: Flat, wp: Flat, next: Flat | null | undefined, dist: number, P: Pick<GirlControlsParams, 'signalWithin' | 'signalTurn'> = GIRL_CONTROLS_PARAMS): 'left' | 'right' | null {
  if (!next || dist > P.signalWithin) return null;
  const turn = wrap(Math.atan2(next.x - wp.x, next.z - wp.z) - Math.atan2(wp.x - from.x, wp.z - from.z));
  if (Math.abs(turn) < P.signalTurn) return null;
  return turn > 0 ? 'left' : 'right';
}

/**
 * An arm out for a turn off the lane, on a vehicle with no indicators (a quad, #195): the same corner as an indicator would be put on for,
 * by the same habit, but only on the tarmac, where someone may be behind her, and back on the bar `armIn` metres before the turn. `k`
 * eases 0 (hand on the bar) to 1 (arm straight out) for the pose in companionDriving.js; `way` stays set while it eases back in.
 */
export class ArmSignal {
  declare way: string | null;
  declare out: boolean;
  declare corner: unknown;
  declare k: number;
  declare forced: number;
  declare fresh: boolean;

  constructor() {
    this.way = null; // 'left' or 'right': the arm out (or going back in), else null
    this.out = false; // she is signalling now
    this.corner = null; // the waypoint she last decided about (the point itself: a replanned route starts its count at 0 again), so she rolls her habit once a corner
    this.k = 0;
    this.forced = 0; // seconds left of a signal put out from the debug panel, whatever the road
  }

  /**
   * @param c  the turn coming (signalFor), which
   *   waypoint it is at and how far, whether she is on the lane, and her habit (`signalsChance`); null when her driving is not heading
   *   for a waypoint this frame (pulled up, stalled, backing off), and the arm comes back in
   */
  update(dt: number, c: { way: string | null, corner: unknown, dist: number, onLane: boolean, chance: number } | null | undefined, random: () => number = Math.random, P: Pick<GirlControlsParams, 'armIn' | 'armRate'> = GIRL_CONTROLS_PARAMS): this {
    this.fresh = !!c; // the pose runs it on with null when her driving did not this frame
    if (this.forced > 0) {
      this.forced = Math.max(0, this.forced - dt);
      if (this.forced === 0) this.out = false;
    }
    else if (!c) this.out = false;
    else if (this.out && (!c.way || c.corner !== this.corner || c.dist < P.armIn)) this.out = false;
    else if (!this.out && c.way && c.onLane && c.corner !== this.corner && c.dist >= P.armIn) {
      this.corner = c.corner;
      if (random() < c.chance) {
        this.out = true;
        this.way = c.way;
      }
    }
    this.ease(dt, P);
    return this;
  }

  /** Puts her arm out for `seconds`, the debug panel's way of seeing it. */
  force(way: string, seconds = 3): void {
    this.way = way;
    this.out = true;
    this.forced = seconds;
  }

  ease(dt: number, P: Pick<GirlControlsParams, 'armRate'> = GIRL_CONTROLS_PARAMS): void {
    const to = this.out ? 1 : 0;
    const step = P.armRate * dt;
    this.k = to > this.k ? Math.min(1, this.k + step) : Math.max(0, this.k - step);
    if (!this.out && this.k === 0) this.way = null;
  }
}

/** For the Girls tab and the console: whether she has an arm out for a turn, and which. */
export function describeArmSignal(a: { way: string | null, out: boolean, k: number } | null | undefined): string {
  if (!a?.way) return 'hands on the bars';
  const out = a.out ? (a.k >= 0.98 ? 'out' : 'going out') : 'coming back in';
  return `${a.way} arm ${out} (${Math.round(a.k * 100)}%)`;
}

/**
 * The brake she dabs to wipe wet brakes dry (0 when she has no need): `t` is seconds into the drive, `wet` the brakes' wetness, `speed` m/s.
 * The pads wipe the discs only when braking at speed (brakeState.js), so she taps it now and then rather than holding it.
 */
export function pumpBrake(t: number, wet: number, speed: number, P: Pick<GirlControlsParams, 'pumpWet' | 'pumpSpeed' | 'pumpEvery' | 'pumpHold' | 'pumpBrake'> = GIRL_CONTROLS_PARAMS): number {
  if (wet < P.pumpWet || speed < P.pumpSpeed) return 0;
  return (t % P.pumpEvery) / P.pumpEvery < P.pumpHold ? P.pumpBrake : 0;
}

/** Whether to say the brakes are wet: they have crossed `remarkWet` upwards since the last look. Returns the new `said` along with it. */
export function wetRemark(said: boolean, wet: number, P: Pick<GirlControlsParams, 'remarkWet'> = GIRL_CONTROLS_PARAMS): { say: boolean, said: boolean } {
  if (wet < P.remarkWet * 0.5) return { say: false, said: false };
  if (said || wet < P.remarkWet) return { say: false, said };
  return { say: true, said: true };
}

/** Whether Amy opens a quad's sediment bowl drain: it has water in it, and the quad has a tap with a bowl to drain. */
export function bowlNeedsDraining(fuel: { params?: { noTap?: boolean } | null, sediment: number } | null | undefined, P: Pick<GirlControlsParams, 'bowlFrom'> = GIRL_CONTROLS_PARAMS): boolean {
  return !!fuel && !fuel.params?.noTap && fuel.sediment >= P.bowlFrom;
}

/** A vehicle with a light switch she put on at dusk: on when she drives in the dark, off again once she has parked (not for the work light). */
export function lightsWanted(driving: boolean, dark: number, mode: string, keepOn: boolean, P: Pick<GirlControlsParams, 'darkAbove'> = GIRL_CONTROLS_PARAMS): 'low' | 'off' | null {
  if (driving) return dark >= P.darkAbove && mode === 'off' ? 'low' : null;
  return mode !== 'off' && !keepOn ? 'off' : null;
}

/** A fuel system as her hand on its tap reads it (vehicle/fuelSystem.ts). */
export interface TapFuel { params: { noTap?: boolean, reserveLitres: number }, tap: string, litres: number, reachable: number }

/** What is going on round one vehicle, for GirlHands.update. */
export interface HandsNow {
  ridden?: boolean;
  driver: string | null;
  forgets?: number;
  tidy?: number;
  rain: number;
  misted?: number;
  wipers: { setting: string, speeds: string[] } | null;
  fuel: TapFuel | null;
  running?: boolean;
  aboard?: boolean;
  keepTap?: boolean;
  signals: string | null;
  stranded: string | null;
  onRoad?: boolean;
  stopping?: boolean;
  speed: number;
  youDist: number;
}

/** What GirlHands.update says to press and say. */
export interface HandsOut { wipers?: string, tap?: string, signals?: string, ignitionOff?: boolean, say: { girl: string | null, line: string }[] }

/**
 * What the girls have done to one vehicle's wipers, fuel tap and hazards, so that only what a girl did is undone and never what you did
 * (as `q.girlLights` is for the lights). One per vehicle, kept on it; `update` is told what is going on and says what to press and say.
 */
export class GirlHands {
  declare wipers: boolean;
  declare tap: string | null;
  declare tapBack: string;
  declare hazards: boolean;
  declare driver: string | null;
  declare forgot: boolean;
  declare forgotFor: number;
  declare reserveRolled: boolean;
  declare stopped: number;
  declare youCame: boolean;
  declare tidy: number;
  declare tapPending: number;

  constructor() {
    this.wipers = false; // a girl put the wipers on
    this.tap = null; // 'off' or 'reserve': a girl turned the tap to it, to be put back on
    this.tapBack = 'on'; // where a tap a girl turned off goes back to: reserve if it was on reserve, so the next driver isn't left on nothing
    this.hazards = false; // a girl put the hazards on
    this.driver = null; // the girl driving it now, or null
    this.forgot = false; // she forgot the wipers this drive
    this.forgotFor = 0; // seconds of rain or mist since
    this.reserveRolled = false; // whether she has had her chance at the reserve this drive
    this.stopped = 0; // seconds stopped in the road
    this.youCame = false; // you have come to her since the hazards went on (or would have)
    this.tidy = 0; // the driver's chance of minding the tap, kept for when she has parked
    this.tapPending = 0; // seconds left in which she, having parked, may turn the tap off once the engine is off and nobody is on it
  }

  /**
   * @param dt
   * @param s  what is going on:
   *   `driver` the id of the girl driving it, or null; `ridden` you are driving it; `forgets` her chance of forgetting the wipers and `tidy`
   *   her chance of minding the fuel tap; `rain` 0..1 on the glass, `misted` 0..1; `wipers` { setting, speeds } or null; `fuel` the
   *   FuelSystem or null; `running` the engine is on (she switches it off to turn the tap off); `aboard` anyone is on it; `keepTap` leave the tap (the work light's vehicle);
   *   `signals` the indicators' mode or null; `stranded` 'bog' or 'tipped' for a girl stuck with it, else null; `onRoad` it is on a road;
   *   `stopping` her drive is pulling up or parking, which isn't stopping in the road; `speed` m/s; `youDist` metres from you
   * @returns what to press and say
   */
  update(dt: number, s: HandsNow, random: () => number = Math.random, P: GirlControlsParams = GIRL_CONTROLS_PARAMS): HandsOut {
    const out: HandsOut = { say: [] };
    if (s.ridden) {
      // Yours now: whatever she put on stays as you found it, and is no longer hers to put off.
      this.wipers = this.hazards = false;
      this.tap = null;
      this.driver = null;
      this.tapPending = 0;
      return out;
    }
    const was = this.driver;
    if (s.driver !== was) {
      this.driver = s.driver;
      this.forgot = !!s.driver && random() < (s.forgets ?? 0);
      this.forgotFor = 0;
      this.reserveRolled = false;
      this.tapPending = !s.driver && was ? P.tapWithin : 0;
      // Parked: she puts off the wipers she put on, and Amy switches off and turns the tap off (once nobody is on it).
      if (!s.driver && was) {
        if (this.wipers && s.wipers && s.wipers.setting !== 'off') out.wipers = 'off';
        this.wipers = false;
      }
    }
    if (this.driver) this.#driveWipers(dt, s, out, P);
    this.#tap(dt, s, out, random, P);
    this.#hazards(dt, s, out, P);
    return out;
  }

  #driveWipers(dt: number, s: HandsNow, out: HandsOut, P: GirlControlsParams) {
    const w = s.wipers;
    if (!w || !w.speeds.length) return;
    if (w.setting !== 'off' && !this.wipers) return; // yours: she leaves them
    let want = girlWiperSetting(s.rain, w.speeds);
    if (want === 'off' && (s.misted ?? 0) >= P.mistFrom) want = w.speeds[0];
    if (want !== 'off' && w.setting === 'off' && this.forgot) {
      this.forgotFor += dt;
      if (this.forgotFor < P.forgetSay) return;
      this.forgot = false;
      out.say.push({ girl: this.driver, line: 'screenUseless' });
    }
    if (want === w.setting) return;
    out.wipers = want;
    this.wipers = want !== 'off';
  }

  #tap(dt: number, s: HandsNow, out: HandsOut, random: () => number, P: GirlControlsParams) {
    const f = s.fuel;
    if (!f || f.params?.noTap) return;
    if (this.driver) {
      this.tidy = s.tidy ?? 0;
      // Back on: a tap a girl turned off, or to reserve once there is fuel enough over it again.
      if (this.tap === 'off' && f.tap === 'off') out.tap = this.tapBack;
      else if (this.tap === 'reserve' && f.tap === 'reserve' && f.litres > f.params.reserveLitres + P.reserveBack) out.tap = 'on';
      if (out.tap || this.tap !== f.tap) this.tap = out.tap === 'reserve' ? 'reserve' : null; // back on reserve: on again once it is filled
      if (!out.tap && f.tap === 'on' && !this.reserveRolled && f.litres > 0 && f.reachable <= P.reserveAt) {
        this.reserveRolled = true;
        if (random() < (s.tidy ?? 0)) {
          out.tap = this.tap = 'reserve';
          out.say.push({ girl: this.driver, line: 'tapReserve' });
        }
      }
      return;
    }
    if (this.tapPending <= 0) return;
    this.tapPending -= dt;
    if (s.aboard || s.keepTap) return;
    this.tapPending = 0;
    if (f.tap !== 'off' && random() < this.tidy) {
      // She switches off first: left running on a shut tap it would die on what is in the carb, and she leaves it tidy.
      if (s.running) out.ignitionOff = true;
      this.tapBack = f.tap;
      out.tap = 'off';
      this.tap = 'off';
    }
  }

  #hazards(dt: number, s: HandsNow, out: HandsOut, P: GirlControlsParams) {
    if (s.signals == null) return;
    const near = s.youDist <= P.youWithin;
    if (!near) this.youCame = false;
    const lane = !!this.driver && s.onRoad && !s.stopping && s.speed < P.stopSpeed;
    this.stopped = lane ? this.stopped + dt : 0;
    const stuck = !!s.stranded || this.stopped >= P.laneStopAfter;
    if (this.hazards) {
      if (s.signals !== 'hazard') this.hazards = false; // someone put them off
      else if (near || (!s.stranded && s.speed > P.moveSpeed)) {
        out.signals = 'off';
        this.hazards = false;
        if (near) this.youCame = true;
      }
      return;
    }
    if (near) this.youCame = true;
    if (stuck && !this.youCame && s.signals === 'off' && (this.driver || s.stranded)) {
      out.signals = 'hazard';
      this.hazards = true;
      if (!s.stranded) out.say.push({ girl: this.driver, line: 'hazardsOn' });
    }
  }
}
