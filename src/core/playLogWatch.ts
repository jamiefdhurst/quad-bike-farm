// The play log in the page (#1786): told about every played frame, it gathers a minute at a time (playLog.js), names where you were by the
// farm map's names, and keeps each minute's note in the browser; on the dev server it also posts it to vite.config.js's plugin, which adds it
// to .scratch/play-log.jsonl for a session to read. A tool driving the page (navigator.webdriver: the smoke test, the perf tool) or a frame
// report keeps nothing, so the record is only real play.
import { PlayMinute, PlayRecord, makeNote, placeNameAt } from './playLog.ts';
import type { PlaceNames, PlayNote } from './playLog.ts';
import { gameVersion } from './gameVersion.ts';
import { seedMark, type SeededGame } from './gameSeeds.ts';
import { browserStorage } from '../farm/farmSave.ts';
import { reportAsked } from '../debug/frameReport.ts';

/** Where the dev server's plugin takes a note (vite.config.js). */
export const PLAY_LOG_POST = '/__play-log';
/** Seconds between samples of where you are. */
const WHERE_EVERY_S = 1;

/** A name on the farm map (hud/farmMap.ts). */
interface MapLabel {
  kind: string;
  text: string;
  x: number;
  z: number;
}

/** The game as the play log reads it. */
export interface PlayLogGame extends SeededGame {
  camera: { position: { x: number, z: number } };
  player: { isRiding: boolean, vehicle?: { unit?: { id?: string } } | null };
  world: { layout?: { fields?: { name: string, label?: string }[] }, fields?: { areaOf?: (x: number, z: number) => string | null } };
  farmMap?: { features?: { labels?: MapLabel[] } } | null;
  debugGui?: { visible: boolean } | null;
  console?: { visible: boolean } | null;
}

/** The local date and minute, as "2026-12-12T20:31". */
export function localMinute(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export class PlayLogWatch {
  g: PlayLogGame;
  keeping: boolean;
  record: PlayRecord;
  minute: PlayMinute;
  served: 'dev' | 'build';
  version: string;
  whereAt: number;
  names: PlaceNames | null;

  /** `g` the game: its camera, player, world, farm map, debug panel and console are read. */
  constructor(g: PlayLogGame) {
    this.g = g;
    this.keeping = !(typeof navigator !== 'undefined' && navigator.webdriver) && !reportAsked(globalThis.location?.search);
    // Kept when the browser is idle: the whole record (up to 300 KB) is written once a minute, never in the middle of a frame.
    this.record = new PlayRecord(this.keeping ? browserStorage() : null, undefined, (fn) => (globalThis.requestIdleCallback ?? setTimeout)(fn));
    this.minute = new PlayMinute();
    this.served = import.meta.env?.DEV ? 'dev' : 'build';
    this.version = 'unknown';
    gameVersion().then((v) => (this.version = v), () => {});
    this.checkVersion();
    this.whereAt = -Infinity;
    this.names = null;
  }

  /** The map's place names and the field labels, worked out once. */
  namesNow(): PlaceNames {
    if (this.names) return this.names;
    const g = this.g;
    const labels = g.farmMap?.features?.labels ?? [];
    const fieldLabel = Object.fromEntries((g.world.layout?.fields ?? []).map((f) => [f.name, f.label ?? f.name]));
    const areaOf = g.world.fields?.areaOf;
    this.names = { places: labels.filter((l) => l.kind === 'place' && l.text), fieldAt: (x, z) => (areaOf ? fieldLabel[String(areaOf(x, z))] ?? null : null) };
    return this.names;
  }

  /** A played frame at `at` (s) that took `ms`, with its cause if it was long. Frames behind the card or in photo mode never come here, so the
   * gap they leave (`GAP_S`) leaves their minute out. */
  frame(at: number, ms: number, cause: string | null): void {
    const g = this.g;
    if ((typeof document !== 'undefined' && document.hidden) || g.debugGui?.visible || g.console?.visible) {
      this.minute.spoil();
      return;
    }
    const done = this.minute.frame(at, ms, cause);
    if (at - this.whereAt >= WHERE_EVERY_S) {
      this.whereAt = at;
      const p = g.camera.position;
      const on = g.player.isRiding ? g.player.vehicle?.unit?.id ?? 'a vehicle' : 'on foot';
      this.minute.where(placeNameAt(p.x, p.z, this.namesNow()), on);
    }
    if (done) this.keep(makeNote(done, { at: localMinute(new Date()), version: this.version, served: this.served, game: seedMark(g) }));
  }

  keep(note: PlayNote): void {
    const line = this.record.add(note);
    if (this.keeping && this.served === 'dev') fetch(PLAY_LOG_POST, { method: 'POST', body: line, keepalive: true }).catch(() => {});
    this.checkVersion();
  }

  /** On the dev server, the commit the checkout is on now, asked again each minute (vite.config.js): a pull while it runs is the next note's version. */
  checkVersion(): void {
    if (this.served !== 'dev' || typeof fetch !== 'function' || !globalThis.location) return;
    fetch(`${PLAY_LOG_POST}/version`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((t) => { if (/^build \w+$/.test(t)) this.version = t; }, () => {});
  }
}
