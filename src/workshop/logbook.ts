// Amy's logbook: a notebook on the workbench where she writes down what's been found and done to the quads ("Blue, belt slipping.
// Green, plug black."). She writes what she really saw (her walk-round, a plug pulled in front of her, a bench job), so unlike Jess it's true.
// Pure logic, no Three.js or DOM. The notebook itself and the page you read are in notebook.ts.

import { modelOnly } from '../vehicle/names.ts';
import { isFiniteNumber, isObjectLike } from '../core/saveData.ts';

/** What an entry is about: a walk-round finding, a plug's reading, a bench job, an MOT, a deal, or what she knew before the game. */
export interface LogWhat {
  kind: string;
  finding?: string;
  reading?: string;
  job?: string;
  botched?: boolean;
  passed?: boolean;
  fails?: string[];
  deal?: string;
  price?: number;
  fault?: string;
  tinker?: string;
  quirk?: string;
  rider?: string;
}

/** A line on her page: when, which quad (none for the buzz ranking), what she wrote, who did it, and the day. */
export interface LogEntry {
  time: number;
  quad: string | null;
  text: string | null;
  by: string | null;
  day: number;
  what?: LogWhat;
  old?: boolean;
  ranking?: boolean;
}

/** Something she could write down: the quad's short name, what about it, and who did it. */
export interface LogCandidate {
  quad: string;
  what: LogWhat;
  by?: string;
}

export const DEFAULT_LOGBOOK_PARAMS = {
  maxEntries: 40, // the page is full after this many: the oldest entries are dropped
  repeatSeconds: 120, // she won't write the same thing about the same quad again inside this long
  writeRange: 15, // how close (m) you have to be for her to see a bench job or a plug and write it up
  startMin: 2, // the fewest entries already in the book when the game starts (fewer if there is little to write)
  startMax: 5, // the most
  startKnows: 0.85, // chance each thing that is true at the start is something she has already written down
};

/** The logbook's tuning. */
export type LogbookParams = typeof DEFAULT_LOGBOOK_PARAMS;

export const LOGBOOK_PARAM_RANGES = {
  maxEntries: [10, 100, 1],
  repeatSeconds: [0, 600, 10],
  writeRange: [3, 40, 1],
  startMin: [0, 10, 1],
  startMax: [0, 15, 1],
  startKnows: [0, 1, 0.05],
};

/** What she writes for each walk-round finding (the keys of WALK_FINDINGS in walkRound.js). */
const FAULT_TEXT: Record<string, string | undefined> = { puncture: 'slow puncture', belt: 'belt slipping', cable: 'throttle sticking', carb: 'carb dirty' };

/** The fault each walk-round finding is about. */
const FAULT_OF_WALK: Record<string, string | undefined> = { walkPuncture: 'puncture', walkBelt: 'belt', walkCable: 'cable', walkCarb: 'carb' };

const TINKER_TEXT: Record<string, string | undefined> = { limiter: 'throttle stop wound out', mixture: 'mixture left rich' };

const QUIRK_TEXT: Record<string, string | undefined> = {
  fuelHigh: 'fuel gauge reads high',
  fuelSticks: 'fuel gauge sticks',
  tempCold: 'temperature needle stuck on cold',
  chokeCreeps: 'choke creeps back on',
  tapStiff: 'fuel tap stiff',
  seatSplit: 'seat split',
  hornFlaky: 'horn works when it likes',
  brakesPull: 'brakes pull',
  brakeSqueal: 'brakes squeal',
  headlightFlicker: 'headlight flickers',
};

const WALK_TEXT: Record<string, string | undefined> = {
  walkPuncture: 'slow puncture',
  walkSoftTyre: 'tyre soft',
  walkBelt: 'belt slipping',
  walkCable: 'throttle sticking',
  walkCarb: 'carb dirty',
};

/** What she writes for each plug reading (the kinds of readPlug in benchJobs.ts). */
const PLUG_TEXT: Record<string, string | undefined> = {
  healthy: 'plug tan',
  rich: 'plug black',
  lean: 'plug white',
  oily: 'plug oily',
  worn: 'plug tan, electrode worn',
};

/** What she writes when a bench job is finished (the keys of JOBS in benchJobs.ts). */
const JOB_TEXT: Record<string, string | undefined> = {
  plug: 'new plug',
  carb: 'carb cleaned',
  mounts: 'engine mounts renewed',
  tyre: 'tyre mended',
  newTyres: 'new tyres fitted',
  oil: 'two-stroke oil topped up',
  packing: 'silencer repacked',
  coolant: 'coolant topped up',
  bore: 'big-bore kit fitted',
  pull: 'engine lifted out',
  swap: 'different engine fitted',
  spotlamps: 'spotlamps fitted',
  snorkel: 'snorkel fitted',
  snowBlade: 'snow blade fitted',
  snowBladeOff: 'snow blade taken off',
  electrics: 'new bulbs, blades and horn',
  topEnd: 'top end rebuilt, new piston and rings',
  chain: 'chain adjusted and oiled',
  valves: 'valve clearances set',
  boot: 'intake boot renewed',
  exhaustJoint: 'exhaust joint pasted and clamped',
  clutch: 'new clutch fitted',
  crash: 'crash damage put right',
  plasticTie: 'cracked plastic held with cable ties',
  sump: 'engine oil topped up',
  filter: 'air filter cleaned',
  belt: 'belt checked and set',
  newBelt: 'new drive belt fitted',
  cable: 'throttle cable freed and oiled',
  service: 'full service done, ticked off',
  tarp: 'tarp off',
  fuel: 'old fuel drained',
  brake: 'seized brake freed',
  battery: 'battery on the charger',
  chargeOn: 'battery lifted out and put on the charger',
  chargeOff: 'battery charged and put back',
  pressures: 'tyre pressures set at the compressor',
  degum: 'gummed carb stripped and dipped',
  tap: 'fuel tap and filter flushed',
  chainWash: 'chain washed and oiled',
  brakeWash: 'caked brakes washed',
};

/** "Kestrel Farm 300" is just "Farm 300" in a notebook; "Mini moto" and "Tractor" stay as they are. */
export function shortName(name: string): string {
  return modelOnly(name);
}

/** Looks a word up in one of the lists above: none for a missing word, as reading `TEXT[undefined]` gave (no list has that key). */
const look = (list: Record<string, string | undefined>, key: string | undefined): string | undefined => (key === undefined ? undefined : list[key]);

/**
 * The text of an entry: { kind: 'walk', finding } | { kind: 'plug', reading } | { kind: 'job', job, botched } | { kind: 'oil' }
 * | the ones she may have written before the game: { kind: 'fault', fault } | { kind: 'tinker', tinker } | { kind: 'quirk', quirk } | { kind: 'rider', rider }
 */
export function entryText(what: LogWhat): string | null {
  switch (what.kind) {
    case 'walk':
      return look(WALK_TEXT, what.finding) ?? null;
    case 'plug':
      return look(PLUG_TEXT, what.reading) ?? null;
    case 'job': {
      const text = look(JOB_TEXT, what.job);
      return text ? (what.botched ? `${text}, not well` : text) : null;
    }
    case 'oil':
      return 'engine oil topped up';
    case 'mot':
      return what.passed ? 'MOT passed' : `MOT failed: ${(what.fails ?? []).join(', ')}`;
    case 'deal':
      return `${what.deal === 'sold' ? 'sold' : 'bought'} for £${what.price}`;
    case 'fault':
      return look(FAULT_TEXT, what.fault) ?? null;
    case 'tinker':
      return look(TINKER_TEXT, what.tinker) ?? null;
    case 'quirk':
      return look(QUIRK_TEXT, what.quirk) ?? null;
    case 'rider':
      return what.rider === 'jess' ? 'out with Jess' : what.rider === 'amy' ? 'out with Amy' : null;
    default:
      return null;
  }
}

/** An entry kept in the save, as JavaScript checked one: its words and its day. */
const isKeptEntry = (e: unknown): e is LogEntry => isObjectLike(e) && typeof e.text === 'string' && isFiniteNumber(e.day);

export class Logbook {
  declare params: LogbookParams;
  declare entries: LogEntry[];
  declare clock: number;
  declare day: number;

  constructor(params: LogbookParams = DEFAULT_LOGBOOK_PARAMS) {
    this.params = params;
    this.entries = [];
    this.clock = 0; // seconds into the game
    this.day = 1; // the farm's day: each entry carries the day it was written, and earlier days' entries say which
  }

  /** The page as plain data, for the farm's save. */
  toJSON(): LogEntry[] {
    return this.entries.map((e) => ({ ...e, day: e.day ?? this.day }));
  }

  /** Puts earlier days' entries back on the page (see toJSON), oldest first, within the page's length. */
  restore(entries: unknown): void {
    if (!Array.isArray(entries)) return;
    const kept = entries.filter(isKeptEntry).map((e) => ({ ...e, old: true }));
    this.entries = [...kept, ...this.entries].slice(-this.params.maxEntries);
  }

  update(dt: number): void {
    this.clock += dt;
  }

  /**
   * Writes one entry. Returns it, or null if it's unknown or she wrote the same thing about the same quad a moment ago.
   * `by` is who did it, if it wasn't her ("you").
   */
  write({ quad, what, by = null }: { quad: string, what: LogWhat, by?: string | null }): LogEntry | null {
    const text = entryText(what);
    if (!text) return null;
    const recent = this.entries.some((e) => !e.old && e.quad === quad && e.text === text && this.clock - e.time < this.params.repeatSeconds);
    if (recent) return null;
    const entry: LogEntry = { time: this.clock, quad, text, by, day: this.day, what };
    this.entries.push(entry);
    while (this.entries.length > this.params.maxEntries) this.entries.shift();
    return entry;
  }

  /**
   * Whether her page says this quad has this fault now: written down from a walk-round (or before the game) and not since put right by the
   * bench job `fixedBy` (#251: Amy takes the throttle cable job on a quad she has down as sticking).
   */
  hasFault(quad: string, fault: string, fixedBy: string): boolean {
    let has = false;
    for (const e of this.entries) {
      if (e.quad !== quad || !e.what) continue;
      if ((e.what.kind === 'fault' && e.what.fault === fault) || (e.what.kind === 'walk' && look(FAULT_OF_WALK, e.what.finding) === fault)) has = true;
      else if (e.what.kind === 'job' && e.what.job === fixedBy) has = false;
    }
    return has;
  }

  /** Her ranking of the quads by how much they shake the girls: one line, replaced each time she works it out. `names` are the quads' short names, best first. */
  writeRanking(names: readonly string[]): LogEntry | null {
    if (!names.length) return null;
    const text = `Buzz ranking: ${names.join(', ')}`;
    const old = this.entries.findIndex((e) => e.ranking);
    if (old >= 0 && this.entries[old].text === text) return null;
    if (old >= 0) this.entries.splice(old, 1);
    const entry: LogEntry = { time: this.clock, quad: null, text, by: null, ranking: true, day: this.day };
    this.entries.push(entry);
    while (this.entries.length > this.params.maxEntries) this.entries.shift();
    return entry;
  }

  /** Fills the page with what she wrote before the game began (`startingEntries`): all shown as "Yesterday". */
  seed(entries: readonly LogCandidate[]): void {
    for (const e of entries) this.entries.push({ time: -1, quad: e.quad, text: entryText(e.what), by: e.by ?? null, old: true, day: this.day - 1, what: e.what });
  }

  /** The page as lines, newest last: "0:42  Blue, belt slipping." */
  lines(): string[] {
    return this.entries.map((e) => formatEntry(e, this.day));
  }
}

/** When an entry was written: m:ss today, "Yesterday", "Day 3", or "Before" for what she wrote before the farm's first day. */
export function formatWhen(e: Pick<LogEntry, 'time'> & { day?: number }, today: number = e.day ?? 1): string {
  const day = e.day ?? today;
  if (day === today) return formatClock(e.time);
  if (day === today - 1) return 'Yesterday';
  return day < 1 ? 'Before' : `Day ${day}`;
}

export function formatClock(seconds: number): string {
  if (seconds < 0) return 'Yesterday';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatEntry(e: Pick<LogEntry, 'time' | 'quad' | 'text' | 'by'> & { day?: number }, today?: number): string {
  if (!e.quad) return `${formatWhen(e, today)}  ${e.text}.`; // a note about no one quad (the buzz ranking)
  return `${formatWhen(e, today)}  ${e.quad}, ${e.text}${e.by ? ` (${e.by})` : ''}.`;
}

/**
 * What is true of one vehicle at the start of the game that she could have written down before it: the faults it already has, tinkering
 * left in, its quirks, who had it out last. The plug is read at the bench, so it isn't here.
 */
export function startingCandidates({ name, history, quirks = [] }: {
  name: string,
  history?: { faults?: { kind: string }[], tinker?: { limiter?: number, mixture?: number } | null, lastRider?: string | null } | null,
  quirks?: readonly string[],
}): LogCandidate[] {
  const quad = shortName(name);
  const out: LogCandidate[] = [];
  for (const f of history?.faults ?? []) out.push({ quad, what: { kind: 'fault', fault: f.kind } });
  if ((history?.tinker?.limiter ?? 0) > 0) out.push({ quad, what: { kind: 'tinker', tinker: 'limiter' } }); // (none is no tinkering)
  if ((history?.tinker?.mixture ?? 0) > 0) out.push({ quad, what: { kind: 'tinker', tinker: 'mixture' } });
  for (const quirk of quirks) out.push({ quad, what: { kind: 'quirk', quirk } });
  if (history?.lastRider) out.push({ quad, what: { kind: 'rider', rider: history.lastRider } });
  return out;
}

/**
 * Which of those she had already written in the book: each with probability `startKnows` (she misses some, and never writes what isn't
 * true, and at most one note of who had a quad out), then between `startMin` and `startMax` of them, in a shuffled order.
 */
export function startingEntries(candidates: readonly LogCandidate[], random: () => number, P: LogbookParams = DEFAULT_LOGBOOK_PARAMS): LogCandidate[] {
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  let rider = false; // nearly every quad has a last rider, so one such note is plenty or they crowd out the faults
  const known = shuffled.filter((c) => {
    if (random() >= P.startKnows) return false;
    if (c.what.kind !== 'rider') return true;
    return !rider && (rider = true);
  });
  const count = P.startMin + Math.floor(random() * (Math.max(P.startMax, P.startMin) - P.startMin + 1));
  return known.slice(0, count);
}
