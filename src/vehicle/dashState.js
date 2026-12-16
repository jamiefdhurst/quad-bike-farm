// What every dash and pod reads, apart from the plain engine numbers. Pure, so it's tested without Three.js.

import { HOT_FROM, tempGaugeFraction } from './tempGauge.js';

const METRES_PER_MILE = 1609.34;

export const NEUTRAL_BELOW_MPS = 0.3; // stopped, for the N lamp

/** A random starting reading from a spec's [min, max] range (hoursRange, odoRange). */
export function pickReading(range, random) {
  const [lo, hi] = range;
  return lo + (hi - lo) * random();
}

/** Like `pickReading`, but pulled towards where a related reading sits in its own range (`t`, 0 low to 1 high), `weight` of the way. */
export function pickRelatedReading(range, t, random, weight = 0.7) {
  return pickReading(range, () => weight * t + (1 - weight) * random());
}

/** Running hours and odometer, advanced by one frame. Hours count only while the engine runs, in game time (`timeScale` game seconds
 * per real second, the day's clock rate), so an hour on the meter is an hour on the dash clock. The odometer is distance, so it isn't scaled. */
export function advanceUsage(usage, { running, speedMps, dt, timeScale = 1 }) {
  if (running) usage.hours += (dt * timeScale) / 3600;
  usage.odoMiles += (Math.abs(speedMps) * dt) / METRES_PER_MILE;
  return usage;
}

/** On these automatics, neutral is "idling and going nowhere": ignition on, not in reverse, stopped, clutch not biting. */
export function isNeutral({ ignition, reverse, speedMps, rpm, clutchEngageRpm }) {
  return !!ignition && !reverse && Math.abs(speedMps) < NEUTRAL_BELOW_MPS && rpm < clutchEngageRpm;
}

export const DEFAULT_BULB_CHECK_PARAMS = {
  hold: 1, // seconds every lamp stays lit after the key turns on
  step: 0.2, // seconds between one lamp going out and the next
  flashHz: 2, // how often an LCD's lit temperature warning flashes, on and off once each (#254)
};

export const BULB_CHECK_PARAM_RANGES = {
  flashHz: [0.5, 5, 0.25],
  hold: [0, 3, 0.1],
  step: [0, 1, 0.05],
};

/** The lamps each dash style checks at key-on, in the order they go out (left to right, or top to bottom, as drawn), by the names its own
 * update gives them. A style that isn't here has no warning lamps worth checking (a kill switch, a key, a lone ignition lamp). */
export const DASH_LAMPS = {
  farm300: ['r', 'n', 'oil'],
  bruin: ['fuel', 'temp'],
  ursa: ['r', 'n', 'temp', 'fuel'],
  rb300: ['n', 'r'],
  mower: ['charge'],
  tractor: ['hot', 'glow', 'charge', 'oil'],
  utv: ['glow', 'charge', 'oil', 'park', 'hot', 'belt'],
  tor: ['charge', 'oil', 'park', 'choke'],
  crag: ['glow', 'charge', 'oil', 'park', 'belt'],
  finch: ['oil', 'charge', 'park'],
  griffin: ['charge', 'oil', 'engine', 'park', 'belt'],
  vauclair: ['oil', 'glow', 'charge', 'park'],
};

/** The same for the accessory pods (dashPod.js), by kind. */
export const POD_LAMPS = { analogue: ['n', 'r', 'temp', 'fuel', 'oil'], digital: ['fuel', 'oil', 'temp'] } // left to right as drawn;

/** Lamps that are a warning, so a blown one hides something (R and N only say where the lever is). */
export const WARNING_LAMPS = ['temp', 'hot', 'fuel', 'oil', 'charge', 'glow', 'park', 'belt', 'engine', 'choke'];

/**
 * The bulb check. For `sinceKeyOn` seconds after the key turns on (with power), every lamp in `order` is lit for `hold` seconds and then they
 * go out one by one, `step` apart, each showing its real state once its turn has passed. A blown bulb (`blownLamp`) never lights at all.
 * `lit` is each lamp's real state by name; a new object is returned.
 */
export function bulbCheck(lit, order, { ignition, sinceKeyOn = Infinity, blownLamp = null }, P = DEFAULT_BULB_CHECK_PARAMS) {
  const out = { ...lit };
  order.forEach((key, i) => {
    if (ignition && sinceKeyOn < P.hold + i * P.step) out[key] = true;
  });
  if (blownLamp && blownLamp in out) out[blownLamp] = false;
  return out;
}

/** Whether a flashing warning shows now: lit, and in the on half of its flash; held steady through the bulb check of a dash with `count` lamps. */
export function flashLit(lit, { seconds = 0, sinceKeyOn = Infinity }, count, P = DEFAULT_BULB_CHECK_PARAMS) {
  if (!lit) return false;
  if (sinceKeyOn < P.hold + count * P.step) return true;
  return Math.floor(seconds * P.flashHz * 2) % 2 === 0;
}

/** Seconds since the key went on with power, for the bulb check: 0 while it is off, counting up from the moment it goes on. */
export function keyOnClock(since, on, dt) {
  return on ? (since ?? Infinity) + dt : 0; // Infinity stays Infinity: a key that was on before anyone looked does no check
}

/** The warning lamps, through the bulb check for a dash that shows them in `order`. All dark with the ignition off or the battery flat. */
export function lampStates(s, order = []) {
  const on = !!s.ignition;
  const lit = {
    r: on && !!s.reverse,
    n: on && !!s.neutral,
    temp: on && tempGaugeFraction(s.gauge, true) >= HOT_FROM,
    fuel: on && s.fuelLevel <= s.reserveLevel,
    oil: on && !!s.oilLow,
  };
  return bulbCheck(lit, order, s);
}

/** Where each drum of a mechanical counter sits, most significant first, as a digit plus how far it has rolled towards the next
 * (0 up to but not including 10). The tenths drum rolls steadily with the distance; each drum above it only moves while the one below
 * goes from 9 round to 0, as the carry does in a real odometer, so a 1 9 9 9 reading turns over one drum at a time. */
export function drumPositions(value, digits) {
  const t = (Math.max(0, value) * 10) % 10 ** (digits + 1);
  const rolling = [t % 10]; // least significant first
  for (let j = 1; j <= digits; j++) {
    const carry = Math.min(1, Math.max(0, rolling[j - 1] - 9));
    rolling.push((Math.floor(t / 10 ** j) % 10) + carry);
  }
  return rolling.reverse();
}

/** A mechanical or LCD counter's digits: the whole number padded to `digits`, then tenths as a separate digit. `pos` is where each drum
 * sits (see `drumPositions`) and `key` changes whenever a drum has moved visibly, so a face redraws only then. */
export function counterDigits(value, digits) {
  const tenths = Math.floor(Math.max(0, value) * 10);
  const whole = Math.floor(tenths / 10) % 10 ** digits;
  const pos = drumPositions(value, digits);
  return { whole: String(whole).padStart(digits, '0'), tenth: String(tenths % 10), pos, key: pos.map((p) => Math.round(p * 6)).join(',') };
}

export function counterText(value, digits) {
  const { whole, tenth } = counterDigits(value, digits);
  return `${whole.replace(/^0+(?=\d)/, '')}.${tenth}`;
}

export const CLOCK_START_RANGE = [8 * 3600, 10.5 * 3600]; // seconds after midnight

/** The dashboard clock: starts at a random morning time and runs in real time. */
export class DashClock {
  constructor(startSeconds, now = () => Date.now() / 1000) {
    this.start = startSeconds;
    this.now = now;
    this.t0 = now();
  }

  /** Game seconds per real second. 1 until the game ties it to the day's clock rate. */
  rate() {
    return 1;
  }

  seconds() {
    return (this.start + (this.now() - this.t0)) % 86400;
  }

  text() {
    const s = Math.floor(this.seconds());
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    return `${h}:${m}`;
  }
}

/** Which of `count` lines shows now when each gets `period` seconds in turn. */
export function cycleIndex(seconds, count, period = 4) {
  return Math.floor(seconds / period) % count;
}

// One clock for every dash and pod in the game, set at the start from the seed.
let shared = new DashClock(9 * 3600);
export const setDashClock = (clock) => {
  shared = clock;
};
export const dashClock = () => shared;

/** The dashboards' clocks read the game's time of day (world/daylight.js); their flashing and cycling keep to real seconds. */
export function setDashClockToDay(game) {
  const dash = new DashClock(game.daylight.seconds());
  dash.text = () => game.daylight.text();
  dash.rate = () => game.daylight.p.clockRate; // the hour meters count game hours
  setDashClock(dash);
}

/** The gear a digital dash shows: the gear number on a manual quad (R, N, 1..4), otherwise R, N or D for an automatic's drive. */
export function gearShown(s) {
  return s.gear ?? (s.reverse ? 'R' : s.neutral ? 'N' : 'D');
}

/** The letter on a lever-and-forward-gear display (the UTV's): F, N or R. */
export function forwardGearShown(s) {
  return s.reverse ? 'R' : s.neutral ? 'N' : 'F';
}

/**
 * Where a volts gauge's needle stands (0..1 on a scale of 8 to 16 volts) for the battery's charge (0 flat to 1 full) and whether the engine is
 * running: about 11 V standing on a flat battery to 12.8 full, and 13.6 to 14.2 with the alternator charging it.
 */
export function voltsFraction(battery, running) {
  const b = Math.min(1, Math.max(0, battery ?? 0.8));
  const volts = running ? 13.6 + 0.6 * b : 11 + 1.8 * b;
  return (volts - 8) / 8;
}
