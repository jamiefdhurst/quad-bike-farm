// The play log (#1786): a note for each minute of play, of how the frame ran where you were, kept in the browser, so the rethink
// (docs/decisions/performance.md, "The rethink") is checked against what is felt riding between the perf tool's fifteen spots, version by version.
// Pure: the clock, the place and the storage are passed in. The page's part is playLogWatch.js; `node tools/playLog.mjs <file>` reads a record
// back. Tested in tests/playLog.test.js.
import { LONG_FRAME_MS } from './frameStats.ts';

/** The browser storage key the notes are kept under, one line a note (`noteToLine`: the same text the console copies and the tool reads). */
export const PLAY_LOG_KEY = 'quadBikeFarmPlayLog';
/** Notes kept: about 33 hours of play, the oldest dropped. */
export const PLAY_LOG_KEEP = 2000;
/** Seconds of play a note is over. */
export const MINUTE_S = 60;
/** A frame over this (ms) is a freeze, counted on its own as well as among the long frames. */
export const FREEZE_MS = 100;
/** A gap between frames longer than this (s): the window was hidden or the tab put to sleep, so the minute is left out. */
export const GAP_S = 1;
/** A place name on the map within this many metres is where you are; beyond it, the field you are in. */
export const PLACE_NEAR_M = 60;
/** The causes kept on a note: the commonest alone, to keep 2,000 notes under the scale's 300 KB (three took 470 KB). */
const CAUSES_KEPT = 1;

/** A minute's note: when, the version and how it was served, where and on what, how many frames, the median and 1% (ms), the frames over 33
 * and 100 ms, the commonest cause of a long frame with its count, and which game it was (`seedMark`, core/gameSeeds.ts: none before #1893). */
export interface PlayNote {
  at: string;
  v: string;
  s: string;
  place: string;
  on: string;
  n: number;
  med: number;
  p99: number;
  o33: number;
  o100: number;
  why: Record<string, number>;
  g?: string;
}

/** The farm map's names a place is named from. */
export interface PlaceNames {
  places: { text: string, x: number, z: number }[];
  fieldAt?: (x: number, z: number) => string | null;
}

/** A finished minute's parts, for `makeNote`. */
export interface MinuteParts {
  ms: Float64Array | number[];
  n: number;
  places: Map<string, number>;
  ons: Map<string, number>;
  causes: Map<string, number>;
}

/** Where browser storage is kept: localStorage, or a stand-in with the same three calls. */
export interface NoteStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** A long frame's cause without its own numbers ("drawing (41 ms)" is "drawing"), so the same cause counts together; a guarded feature named
 * by its stage is the feature alone ("world, weather and effects: updateWeather" is "updateWeather"), which says as much in fewer bytes. */
export function causeKind(cause: unknown): string {
  const c = String(cause).replace(/\s*\((?:\d+ ms|\d+ new)\)/g, '').trim();
  const feature = c.match(/^[^:]+: (\w+)$/);
  return feature ? feature[1] : c;
}

/** The farm map's name for where (x, z) is: a place's name within `PLACE_NEAR_M`, else the field's, else the nearest name of any kind. */
export function placeNameAt(x: number, z: number, { places, fieldAt }: PlaceNames): string {
  let best: PlaceNames['places'][number] | null = null;
  let bestD = Infinity;
  for (const p of places) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) [best, bestD] = [p, d];
  }
  if (best && bestD <= PLACE_NEAR_M) return best.text;
  return fieldAt?.(x, z) ?? best?.text ?? 'off the map';
}

/** The value `share` of the way up an ascending list (FrameStats' rule: with fewer than 100 frames the 99th is the worst). */
const rank = (sorted: ArrayLike<number>, n: number, share: number): number => sorted[Math.min(n - 1, Math.floor(n * share))];

/** The name a count map holds most of. */
function commonest(counts: Map<string, number>): string | null {
  let top: [string, number] | null = null;
  for (const [k, v] of counts) if (!top || v > top[1]) top = [k, v];
  return top?.[0] ?? null;
}

/**
 * One minute's frames into a note. `ms` the frames' own time (ascending or not; it is sorted in place), `n` how many of it are this minute's,
 * `places` and `ons` counts of the samples taken in each place and on foot or each vehicle, `causes` the long frames' causes by kind.
 */
export function makeNote({ ms, n, places, ons, causes }: MinuteParts, { at, version, served, game }: { at: string, version: string, served: string, game?: string }): PlayNote {
  const sorted = ms instanceof Float64Array ? ms.subarray(0, n).sort() : ms.slice(0, n).sort((a, b) => a - b);
  let o33 = 0;
  let o100 = 0;
  for (let i = 0; i < n; i++) {
    if (sorted[i] > LONG_FRAME_MS) o33++;
    if (sorted[i] > FREEZE_MS) o100++;
  }
  const why = Object.fromEntries([...causes].sort((a, b) => b[1] - a[1]).slice(0, CAUSES_KEPT));
  return {
    at, v: version, s: served, place: commonest(places) ?? 'unknown', on: commonest(ons) ?? 'unknown',
    n, med: n ? r1(rank(sorted, n, 0.5)) : 0, p99: n ? r1(rank(sorted, n, 0.99)) : 0, o33, o100, why, ...(game ? { g: game } : {}),
  };
}

/** Gathers a minute of play at a time, frame by frame, and hands back its note when it is done. The frame times live in one array, reused. */
export class PlayMinute {
  minute: number;
  ms: Float64Array;
  spare: Float64Array;
  n = 0;
  startAt: number | null = null;
  lastAt: number | null = null;
  places = new Map<string, number>();
  ons = new Map<string, number>();
  causes = new Map<string, number>();

  constructor(minute = MINUTE_S) {
    this.minute = minute;
    this.ms = new Float64Array(8192); // grown if the frame rate is over about 136
    this.spare = new Float64Array(8192); // the last minute's, swapped in turn: a note is made from it at once, before the next frame
    this.reset();
  }

  reset(): void {
    this.n = 0;
    this.startAt = null;
    this.lastAt = null;
    this.places = new Map();
    this.ons = new Map();
    this.causes = new Map();
  }

  /** The minute so far is left out (paused, hidden, a debug screen open): the next frame starts a fresh one. */
  spoil(): void {
    if (this.startAt !== null) this.reset(); // called every frame behind the card or with the panel open, so it makes nothing when there is nothing to drop
  }

  /** Where you are, sampled now and then (the commonest sample is the note's place). */
  where(place: string, on: string): void {
    if (this.startAt === null) return;
    this.places.set(place, (this.places.get(place) ?? 0) + 1);
    this.ons.set(on, (this.ons.get(on) ?? 0) + 1);
  }

  /**
   * A frame drawn at `at` (s) whose own work took `ms`, with its cause if it was long. Returns the finished minute's parts for `makeNote` when
   * this frame starts the next one, else null.
   */
  frame(at: number, ms: number, cause: string | null = null): MinuteParts | null {
    let done: MinuteParts | null = null;
    if (this.lastAt !== null && at - this.lastAt > GAP_S) this.reset();
    if (this.startAt !== null && at - this.startAt >= this.minute) {
      done = { ms: this.ms, n: this.n, places: this.places, ons: this.ons, causes: this.causes };
      [this.ms, this.spare] = [this.spare.length >= this.ms.length ? this.spare : new Float64Array(this.ms.length), this.ms];
      this.reset();
    }
    if (this.startAt === null) this.startAt = at;
    this.lastAt = at;
    if (this.n === this.ms.length) {
      const grown = new Float64Array(this.ms.length * 2);
      grown.set(this.ms);
      this.ms = grown;
    }
    this.ms[this.n++] = ms;
    if (cause) {
      const k = causeKind(cause);
      this.causes.set(k, (this.causes.get(k) ?? 0) + 1);
    }
    return done;
  }
}

/** A note as a line to read: "20:31 Hollow Wood, on foot: 3540 frames, median 8.1 ms, 1% 21.3 ms, 4 over 33 ms, 0 over 100 ms (memory clean-up x3)". */
export function noteLine(n: PlayNote): string {
  const why = Object.entries(n.why ?? {}).map(([k, c]) => `${k} x${c}`).join(', ');
  return `${String(n.at).slice(11, 16)} ${n.place}, ${n.on}: ${n.n} frames, median ${n.med} ms, 1% ${n.p99} ms, ${n.o33} over 33 ms, ${n.o100} over 100 ms${why ? ` (${why})` : ''}${n.g ? ` [${n.g}]` : ''}`;
}

/** A note's fields in the order a kept line holds them: a JSON list a line, not an object, as the names would make 2,000 notes 370 KB, over the
 * scale's 300. The cause is kept as its name and count, the commonest alone. A field added later goes at the end, so older lines still read. */
const LINE_FIELDS: readonly (keyof PlayNote)[] = ['at', 'v', 's', 'place', 'on', 'n', 'med', 'p99', 'o33', 'o100'];

/** A note as the line kept for it: `["2026-12-12T20:31","v2.87.18","build","Barn","on foot",3598,8.4,21.7,6,1,"memory clean-up",3]`. */
export function noteToLine(note: PlayNote): string {
  const [cause] = Object.entries(note.why ?? {});
  const end = note.g ? [...(cause ?? [null, 0]), note.g] : cause ?? []; // the game after the cause, whose two places are kept when there is none
  return JSON.stringify([...LINE_FIELDS.map((k) => note[k]), ...end]);
}

/** A kept line back into a note, or null if it isn't one. */
export function lineToNote(line: string): PlayNote | null {
  let a: unknown;
  try {
    a = JSON.parse(line);
  } catch {
    return null;
  }
  if (!Array.isArray(a) || a.length < LINE_FIELDS.length) return null;
  const fields: unknown[] = a;
  const note: Record<string, unknown> = Object.fromEntries(LINE_FIELDS.map((k, i) => [k, fields[i]]));
  const cause = fields[LINE_FIELDS.length];
  note.why = typeof cause === 'string' ? { [cause]: fields[LINE_FIELDS.length + 1] } : {};
  const game = fields[LINE_FIELDS.length + 2];
  if (typeof game === 'string') note.g = game;
  return isNote(note) ? note : null;
}

/** Text to notes: one kept line a note; anything else on a line (a console's or a chat's words around a paste) is skipped. */
export function parseNotes(text: string | null | undefined): PlayNote[] {
  const notes: PlayNote[] = [];
  for (const line of String(text ?? '').split('\n')) {
    const t = line.trim();
    const n = t.startsWith('[') ? lineToNote(t) : null;
    if (n) notes.push(n);
  }
  return notes;
}

/** The notes kept in the browser: `storage` is localStorage or null; a full or refused store never throws, the note is then only in memory. */
export class PlayRecord {
  storage: NoteStorage | null;
  keep: number;
  later: (fn: () => void) => void;
  notes: PlayNote[];
  lines: string[];

  /** `later(fn)` runs the write to storage when it suits (the page's idle time); by default at once. */
  constructor(storage: NoteStorage | null, keep = PLAY_LOG_KEEP, later = (fn: () => void): void => fn()) {
    this.storage = storage;
    this.keep = keep;
    this.later = later;
    let text = '';
    try {
      text = storage?.getItem(PLAY_LOG_KEY) ?? '';
    } catch {
      // nothing kept to read
    }
    this.notes = parseNotes(text).slice(-keep);
    this.lines = this.notes.map(noteToLine);
  }

  /** Adds a note, drops the oldest past `keep`, and keeps the lot. Returns the note's line. */
  add(note: PlayNote): string {
    const line = noteToLine(note);
    this.notes.push(note);
    this.lines.push(line);
    if (this.notes.length > this.keep) {
      this.notes.splice(0, this.notes.length - this.keep);
      this.lines.splice(0, this.lines.length - this.keep);
    }
    this.later(() => this.save());
    return line;
  }

  save(): void {
    try {
      this.storage?.setItem(PLAY_LOG_KEY, this.text());
    } catch {
      // full or refused: the record carries on in memory
    }
  }

  clear(): void {
    this.notes = [];
    this.lines = [];
    try {
      this.storage?.removeItem(PLAY_LOG_KEY);
    } catch {
      // refused
    }
  }

  /** The whole record as text: what is kept, what the console copies and what `tools/playLog.mjs` reads. */
  text(): string {
    return this.lines.join('\n');
  }

  last(count: number): PlayNote[] {
    return this.notes.slice(-count);
  }
}

// The summary, by place and version ------------------------------------------------------------------------------------------------------

/** Minutes a place needs in each of the two versions before it can be marked worse. */
export const MIN_MINUTES = 3;
/** The smallest rise marked, whatever the noise: 1 ms on the 1%, half a long frame a minute. */
const MIN_RISE = { p99: 1, long: 0.5 };

const versionOf = (n: PlayNote): string => (n.s === 'dev' ? `${n.v} (dev)` : n.v);

/** A mean, its spread and how many it is of. */
interface Stats {
  mean: number;
  variance: number;
  n: number;
}

function stats(values: number[]): Stats {
  const n = values.length;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const variance = n > 1 ? values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
  return { mean, variance, n };
}

/** Whether `b` is above `a` by more than twice the noise in their difference (each mean's standard error) and by at least `least`. */
function risen(a: Stats, b: Stats, least: number): boolean {
  const noise = 2 * Math.sqrt(a.variance / a.n + b.variance / b.n);
  return b.mean - a.mean > Math.max(noise, least);
}

/**
 * Notes into, for each place, each version's minutes, mean 1% and long frames a minute, in the order the versions were first played; a place
 * that got worse between the last two versions by more than the noise is marked, with the commonest cause there in the newer one.
 */
export function summarise(notes: PlayNote[]): PlaySummary {
  const versions: string[] = [];
  const byPlace = new Map<string, Map<string, PlayNote[]>>();
  for (const n of notes) {
    const v = versionOf(n);
    if (!versions.includes(v)) versions.push(v);
    const m = byPlace.get(n.place) ?? new Map<string, PlayNote[]>();
    byPlace.set(n.place, m);
    const list = m.get(v) ?? [];
    m.set(v, list);
    list.push(n);
  }
  const [older, newer] = versions.slice(-2);
  const places = [...byPlace].map(([place, m]) => {
    const rows = versions.flatMap((v) => {
      const list = m.get(v);
      if (!list) return [];
      const p99 = stats(list.map((n) => n.p99));
      const long = stats(list.map((n) => n.o33));
      return [{ version: v, minutes: list.length, p99: r1(p99.mean), longPerMinute: r1(long.mean), freezes: list.reduce((s, n) => s + n.o100, 0), _p99: p99, _long: long }];
    });
    let worse: PlaceSummary['worse'] = null;
    const a = rows.find((r) => r.version === older);
    const b = rows.find((r) => r.version === newer);
    if (older && a && b && a.minutes >= MIN_MINUTES && b.minutes >= MIN_MINUTES) {
      const p = risen(a._p99, b._p99, MIN_RISE.p99);
      const l = risen(a._long, b._long, MIN_RISE.long);
      if (p || l) {
        const causes = new Map<string, number>();
        for (const n of m.get(newer) ?? []) for (const [k, c] of Object.entries(n.why ?? {})) causes.set(k, (causes.get(k) ?? 0) + c);
        worse = { from: older, to: newer, p99: p, long: l, cause: commonest(causes) };
      }
    }
    return { place, rows: rows.map(({ _p99, _long, ...r }) => r), worse };
  });
  places.sort((x, y) => (Number(!!y.worse) - Number(!!x.worse)) || x.place.localeCompare(y.place));
  return { versions, places };
}

/** One version's figures at a place. */
export interface VersionRow {
  version: string;
  minutes: number;
  p99: number;
  longPerMinute: number;
  freezes: number;
}

/** A place's rows, and whether it got worse between the last two versions. */
export interface PlaceSummary {
  place: string;
  rows: VersionRow[];
  worse: { from: string, to: string, p99: boolean, long: boolean, cause: string | null } | null;
}

/** The versions in the order first played, and every place. */
export interface PlaySummary {
  versions: string[];
  places: PlaceSummary[];
}

/** The summary as the tool prints it. */
export function summaryText({ versions, places }: PlaySummary): string {
  if (!places.length) return 'No minutes of play in the record.';
  const out = [`${versions.length} version${versions.length === 1 ? '' : 's'}: ${versions.join(', ')}`, ''];
  for (const p of places) {
    out.push(p.worse ? `${p.place}  WORSE in ${p.worse.to} than ${p.worse.from} (${[p.worse.p99 && 'the slowest 1%', p.worse.long && 'long frames'].filter(Boolean).join(' and ')}), commonest cause: ${p.worse.cause ?? 'none named'}` : p.place);
    for (const r of p.rows) out.push(`  ${r.version.padEnd(22)} ${String(r.minutes).padStart(4)} min   1% ${r.p99.toFixed(1).padStart(5)} ms   ${r.longPerMinute.toFixed(1).padStart(4)} long a minute   ${r.freezes} over 100 ms`);
  }
  return out.join('\n');
}

/** Whether a line read back has a note's fields: a place, and a number for its 1%. */
function isNote(note: Record<string, unknown>): note is Record<string, unknown> & PlayNote {
  return typeof note.place === 'string' && Number.isFinite(note.p99);
}
