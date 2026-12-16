// The radio in the Tor and the Crag and the girls' cars: on or off, how loud, and how well it holds the one station. It needs the key on (a flat
// battery silences it, and so does the starter motor, which takes the supply for as long as it turns). Pure, so it is tested without
// Web Audio; the sound is audio/radioAudio.ts, and what is on air is audio/radioStation.ts.
//
// Each vehicle's set has its own character (RADIO_PROFILES): the Tor's is an old dash radio with a tinny speaker that picks up the
// ignition and drifts off the station; the 200TDi's is a plainer stereo; Amy's Finch has a cassette radio with a little warble; Jess's
// Griffin has a bassy aftermarket head unit that is loud and clean. Each set is tuned to a station (audio/radioStation.ts); a short press of
// the key on a set that is on steps to the next one, and holding it switches it off (RadioKey).

import { DEFAULT_STATION, nextStationId, stationById } from '../audio/radioStation.ts';

export const DEFAULT_RADIO_PARAMS = {
  startVolume: 0.5, // how loud it is the first time it goes on, 0 to 1
  volumeStep: 0.15, // what one press of louder or quieter moves it
  outsideRange: 22, // metres: how far its sound carries from the vehicle when you are out of it
  outsideLevel: 0.35, // and how much of its inside level is left just outside the door
  driftSeconds: 37, // how long its station takes to wander off and back once (the vehicle's drift scales how far)
  cutSeconds: 0.12, // how quickly the supply coming back brings it up again
  holdSeconds: 0.5, // how long the radio key is held to switch the radio off (a shorter press changes station)
  retuneSeconds: 0.5, // how long the static of changing station lasts
};

export const RADIO_PARAM_RANGES = {
  startVolume: [0, 1, 0.05],
  volumeStep: [0.05, 0.4, 0.01],
  outsideRange: [4, 60, 1],
  outsideLevel: [0, 1, 0.01],
  driftSeconds: [8, 120, 1],
  cutSeconds: [0.02, 1, 0.01],
  holdSeconds: [0.2, 1.5, 0.05],
  retuneSeconds: [0, 2, 0.05],
};

export const RADIO_PARAMS = { ...DEFAULT_RADIO_PARAMS }; // shared by every set, registered once

type RadioParams = typeof DEFAULT_RADIO_PARAMS;

/** One set's character (RADIO_PROFILES says what each part is). */
export interface RadioProfile {
  name: string;
  band: number[];
  hiss: number;
  crackle: number;
  whine: number;
  drift: number;
  bass: number;
  warble: number;
  distort: number;
  loud: number;
  station?: string;
}

/**
 * Each set's character, by vehicle id: band (the speaker's low and high roll-off, Hz), hiss (the static floor, 0 to 1), crackle (the
 * pops and spits), whine (how much the engine's ignition gets into it, rising with the revs), drift (how far the station wanders off
 * into static), bass (dB added below 200 Hz), warble (a slow wobble of pitch, from a worn cassette head), distort (a cheap speaker
 * overloading, 0 clean to 1 buzzing), loud (its top level), station (what it is tuned to when first switched on) and name (what the
 * debug panel calls it). The old sets sound terrible; Jess's aftermarket head unit is clean, deep and loud, and on the rock station.
 */
export const RADIO_PROFILES: Record<string, RadioProfile> = {
  tor: { name: 'old dash radio, tinny speaker', band: [380, 3000], hiss: 0.55, crackle: 0.65, whine: 0.75, drift: 0.55, bass: 0, warble: 0.1, distort: 0.6, loud: 0.8, station: 'dale' },
  crag: { name: 'plain stereo, door speakers', band: [200, 4800], hiss: 0.3, crackle: 0.25, whine: 0.25, drift: 0.25, bass: 3, warble: 0, distort: 0.2, loud: 0.9, station: 'dale' },
  finch: { name: 'cassette radio', band: [160, 5200], hiss: 0.25, crackle: 0.12, whine: 0.1, drift: 0.15, bass: 4, warble: 0.4, distort: 0.3, loud: 0.85, station: 'dale' },
  griffin: { name: 'aftermarket head unit, big bass', band: [60, 9500], hiss: 0.1, crackle: 0.05, whine: 0.04, drift: 0.08, bass: 10, warble: 0, distort: 0, loud: 1.15, station: 'quarry' },
  vauclair: { name: 'factory cassette radio', band: [140, 6000], hiss: 0.22, crackle: 0.1, whine: 0.15, drift: 0.15, bass: 3, warble: 0.25, distort: 0.25, loud: 0.9, station: 'dale' }, // your car's: a diesel's glow plugs and alternator whine into it a little
};

/** The profile for a vehicle id (the Tor's if it is one we don't know). */
export function profileFor(id: string): RadioProfile {
  return RADIO_PROFILES[id] ?? RADIO_PROFILES.tor;
}

/** Which vehicles have a radio: the Tor and the Crag and the girls' cars. */
export function hasRadio(spec: { landRover?: unknown; car?: unknown } | null | undefined): boolean {
  return !!(spec && (spec.landRover || spec.car));
}

/**
 * How well the station comes in at `t` seconds, 1 clear to 0 all static. It wanders slowly (two sines that don't line up) by as much as
 * the set's drift, and a set picks up the ignition: the revs (0 to 1) pull it down a little more. Never fully gone: there is always some voice.
 */
export function signalAt(t: number, drift: number, rev = 0, whine = 0, P: Pick<RadioParams, 'driftSeconds'> = RADIO_PARAMS): number {
  const w = (Math.PI * 2) / P.driftSeconds;
  const wander = 0.5 + 0.35 * Math.sin(t * w) + 0.15 * Math.sin(t * w * 2.7 + 1.3); // 0 to 1
  const loss = drift * (1 - wander) * 1.2 + whine * rev * 0.25;
  return Math.max(0.15, Math.min(1, 1 - loss));
}

export class Radio {
  declare id: string;
  declare profile: RadioProfile;
  declare P: RadioParams;
  declare on: boolean;
  declare volume: number;
  declare station: string;
  declare retunedAt: number;
  declare powered: boolean;
  declare level: number;
  declare rev: number;
  declare clock: number;
  declare changedAt: number;

  constructor(id: string, P: RadioParams = RADIO_PARAMS) {
    this.id = id;
    this.profile = profileFor(id);
    this.P = P;
    this.on = false;
    this.volume = P.startVolume;
    this.station = this.profile.station ?? DEFAULT_STATION; // what it is tuned to
    this.retunedAt = -Infinity; // when the station last changed, on the radio's own clock (for the static between)
    this.powered = false; // the supply: key on, battery good, the starter not turning
    this.level = 0; // what you actually hear, 0 to 1 of its top: eases up and down so a cut-out isn't a click
    this.rev = 0; // 0 to 1, the engine's revs, for the ignition whine
    this.clock = 0;
    this.changedAt = -Infinity; // when anyone last touched it, on the radio's own clock (the girls leave it alone for a while after you do)
  }

  /** On the key: it goes on or off. */
  toggle(): boolean {
    this.on = !this.on;
    this.changedAt = this.clock;
    return this.on;
  }

  set(on: unknown): void {
    this.on = !!on;
    this.changedAt = this.clock;
  }

  /** Steps to the next station; returns its name. */
  nextStation(): string {
    this.setStation(nextStationId(this.station));
    return stationById(this.station).name;
  }

  setStation(id: string): void {
    const next = stationById(id).id;
    if (next !== this.station) this.retunedAt = this.clock;
    this.station = next;
    this.changedAt = this.clock;
  }

  /** Seconds since the station last changed. */
  get sinceRetune(): number {
    return this.clock - this.retunedAt;
  }

  louder(): number {
    this.changedAt = this.clock;
    this.volume = Math.min(1, this.volume + this.P.volumeStep);
    return this.volume;
  }

  quieter(): number {
    this.changedAt = this.clock;
    this.volume = Math.max(0, this.volume - this.P.volumeStep);
    return this.volume;
  }

  setVolume(v: number): void {
    this.changedAt = this.clock;
    this.volume = Math.max(0, Math.min(1, v));
  }

  /** Seconds since anyone touched it. */
  get untouchedFor(): number {
    return this.clock - this.changedAt;
  }

  /** Is it making a sound now (on and powered)? */
  get playing(): boolean {
    return this.on && this.powered;
  }

  /** How well the station comes in right now. */
  get signal(): number {
    return signalAt(this.clock, this.profile.drift, this.rev, this.profile.whine, this.P);
  }

  /** Every frame: `power` is the engine's hasPower, `cranking` the starter turning, `rev` the revs from 0 to 1. */
  update(dt: number, { power = false, cranking = false, rev = 0 }: { power?: unknown; cranking?: unknown; rev?: number } = {}): void {
    this.clock += dt;
    this.powered = !!power && !cranking;
    this.rev = Math.max(0, Math.min(1, rev));
    const target = this.playing ? this.volume * this.profile.loud : 0;
    const k = Math.min(1, dt / Math.max(0.001, this.P.cutSeconds));
    this.level += (target - this.level) * k;
    if (Math.abs(target - this.level) < 0.001) this.level = target;
  }

  /** How the debug panel and the console describe it. */
  describe(): string {
    if (!this.on) return 'off';
    if (!this.powered) return 'on, no power';
    return `on, ${stationById(this.station).name}, volume ${Math.round(this.volume * 100)}%`;
  }
}

/**
 * How loud it is where the listener is: `inside` (sat in the vehicle) hears its level straight; outside it falls away over the range
 * and is duller. Returns { gain, dull } with dull 0 clear to 1 muffled.
 */
export function heardAt(
  level: number,
  distance: number,
  inside: unknown,
  P: Pick<RadioParams, 'outsideRange' | 'outsideLevel'> = RADIO_PARAMS,
): { gain: number; dull: number } {
  if (inside) return { gain: level, dull: 0 };
  if (distance >= P.outsideRange) return { gain: 0, dull: 1 };
  const fall = 1 - distance / P.outsideRange;
  return { gain: level * P.outsideLevel * fall * fall, dull: 0.5 + 0.5 * (1 - fall) };
}

/**
 * The radio key (plain `I`, without Shift or Alt) on a set that is on: a short press changes station, and holding it for `holdSeconds`
 * switches the set off. A press on a set that is off switches it on at once (and the rest of that press does nothing, so holding it
 * does not turn it straight off again). Pure: `update` is given the key's state each frame.
 */
export class RadioKey {
  declare down: boolean;
  declare held: number;
  declare spent: boolean;

  constructor() {
    this.down = false;
    this.held = 0;
    this.spent = false; // this press has already done its job
  }

  /** Every frame. `pressed` is the key going down this frame, `isDown` whether it is down, `on` whether the set is on (before this press). */
  update(dt: number, pressed: unknown, isDown: unknown, on: unknown, hold: number): 'on' | 'off' | 'station' | null {
    if (pressed) {
      this.down = true;
      this.held = 0;
      this.spent = !on;
      if (!on) return 'on';
    }
    if (!this.down) return null;
    if (isDown) {
      this.held += dt;
      if (!this.spent && this.held >= hold) {
        this.spent = true;
        return 'off';
      }
      return null;
    }
    this.down = false;
    return this.spent ? null : 'station';
  }

  reset(): void {
    this.down = false;
    this.spent = true;
    this.held = 0;
  }
}
