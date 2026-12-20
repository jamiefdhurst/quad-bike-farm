// The frame report (#1780): `?report` in the address measures the game at the frame budget's spots on whatever machine opened it, and
// shows the result as text to copy, so a real laptop's numbers can come from anyone who has one. This is the pure part: what it measures
// with, the text, and reading the text back (`node tools/perfReport.mjs <file>`). The page's part is frameReportRun.ts. Tested in
// tests/frameReport.test.js.
import { BUDGET_FARM, MEASURE_ARGS } from '../../tools/frameBudget.mjs';

/** The address's word that asks for it. */
export const REPORT_KEY = 'report';

/** The first line's start, which no other paste begins with: it is how `parseReport` knows one. */
export const REPORT_TITLE = 'Quad bike farm frame report';

/** Seconds each view is held and timed, and the renders each count is made over. */
export const REPORT_DWELL = 2;
export const REPORT_FRAMES = 10;

/** Whether the address asks for a report. */
export function reportAsked(search: string | null | undefined): boolean {
  return new URLSearchParams(search ?? '').has(REPORT_KEY);
}

/** The address a report runs on: the budget's farm (seed, weather, hour) added to it where it doesn't already say, so it never loads or writes
 * a save and measures the farm the budget and tools/perf.mjs do. Returns the new query, '?'-led, or null when nothing needs adding. */
export function reportSearch(search: string): string | null {
  const q = new URLSearchParams(search ?? '');
  if (!q.has(REPORT_KEY)) return null;
  const add = [...new URLSearchParams(BUDGET_FARM)].filter(([k]) => !q.has(k)).map(([k, v]) => `${k}=${v}`);
  return add.length ? `?${search.replace(/^\?/, '')}&${add.join('&')}` : null;
}

/** What the page's `measureInPage` is given: the frame budget's own spots, headings, far views and view distances (so a spot added to the
 * budget is in the report with nothing added), each view held `REPORT_DWELL` seconds with everything moving as in play, and what is too small
 * to see judged by this machine's own window rather than CI's (viewHeight 0). */
/** What a report measures with (`reportArgs`). */
export interface ReportArgs {
  spots: string[];
  headings: number[];
  views: Record<string, { from: string, yaw: number }>;
  viewDistances: number[];
  frames: number;
  dwell: number;
  movers: boolean;
  viewHeight: number;
}

export function reportArgs(): ReportArgs {
  const { spots, headings, views, viewDistances } = MEASURE_ARGS;
  return { spots, headings, views, viewDistances, frames: REPORT_FRAMES, dwell: REPORT_DWELL, movers: false, viewHeight: 0 };
}

/** How many views a report holds: the spawn one way, a far view at each distance, every other spot four ways. For the card's estimate. */
export function viewCount(args: Pick<ReportArgs, 'spots' | 'views' | 'viewDistances' | 'headings'> = reportArgs()): number {
  return args.spots.reduce((n, s) => n + (s === 'spawn' ? 1 : args.views[s] ? args.viewDistances.length : args.headings.length), 0);
}

/** The browser and its version from a user agent string, in a few words ("Chrome 143", "Safari 18.2", "Firefox 133", "Edge 143"). */
export function browserName(ua = ''): string {
  const m = (re: RegExp): string | undefined => ua.match(re)?.[1];
  if (m(/Edg\/(\d+)/)) return `Edge ${m(/Edg\/(\d+)/)}`;
  if (m(/Firefox\/(\d+)/)) return `Firefox ${m(/Firefox\/(\d+)/)}`;
  if (m(/Chrome\/(\d+)/)) return `Chrome ${m(/Chrome\/(\d+)/)}`;
  if (m(/Version\/([\d.]+).*Safari/)) return `Safari ${m(/Version\/([\d.]+).*Safari/)}`;
  return ua.slice(0, 80) || 'unknown';
}

/** What the report says of the machine it ran on. */
export interface ReportMachine {
  graphics?: string;
  cores?: number | string;
  screen?: { width: number, height: number, ratio: number };
  drawn?: { width: number, height: number };
  browser?: string;
  readyS?: number;
}
type MachineKey = keyof ReportMachine;

/** One spot's numbers. */
export interface ReportSpot { ms?: number, worstMs?: number, p99Ms?: number, longFrames?: number, causes?: string[], calls?: number, triangles?: number }
type SpotNumber = Exclude<keyof ReportSpot, 'causes'>;

/** A whole report, as written and as read back. `game` is which game it was measured on (core/gameSeeds.ts, #1893). */
export interface Report { version: string, date: string, game?: string, machine?: ReportMachine, spots: Record<string, ReportSpot>, notes?: string[] }

const MACHINE: [MachineKey, string][] = [
  ['graphics', 'Graphics'],
  ['cores', 'Cores'],
  ['screen', 'Screen'],
  ['drawn', 'Drawn at'],
  ['browser', 'Browser'],
  ['readyS', 'Ready'],
];

/** The table's columns, its header's words for each: the table is read back by its header, so a report from a version with fewer reads too. */
const COLUMNS: [SpotNumber | 'name' | 'causes', string][] = [
  ['name', 'spot'],
  ['ms', 'ms a frame'],
  ['worstMs', 'slowest frame ms'],
  ['p99Ms', '1% low ms'],
  ['longFrames', 'frames over 33 ms'],
  ['calls', 'draw calls'],
  ['triangles', 'triangles'],
  ['causes', 'what made the long frames long'],
];
const HEADER = COLUMNS.map(([, words]) => words).join(' | ');
const one = (v: number | undefined): string => (v !== undefined && Number.isFinite(v) ? v.toFixed(1) : '-');
const whole = (v: number | undefined): string => (v !== undefined && Number.isFinite(v) ? String(Math.round(v)) : '-');
const clean = (s: unknown): string => String(s).replace(/[|\n\r]/g, '/').trim();

/** The report as plain text. */
export function reportText({ version, date, game, machine = {}, spots, notes = [] }: Report): string {
  const m = machine;
  const value: Record<MachineKey, string | number> = {
    graphics: m.graphics || 'not given by the browser',
    cores: m.cores ?? 'not given by the browser',
    screen: m.screen ? `${m.screen.width} by ${m.screen.height} points, ${m.screen.ratio} pixels a point` : '-',
    drawn: m.drawn ? `${m.drawn.width} by ${m.drawn.height} pixels` : '-',
    browser: m.browser || '-',
    readyS: m.readyS !== undefined && Number.isFinite(m.readyS) ? `${m.readyS.toFixed(1)} s from opening the page` : '-',
  };
  const lines = [`${REPORT_TITLE}, ${version}, ${date}`, ...MACHINE.map(([k, label]) => `${label}: ${clean(value[k])}`), ...(game ? [`Game: ${clean(game)}`] : []), `Spots: ${Object.keys(spots).length}`, '', HEADER];
  for (const [name, s] of Object.entries(spots)) {
    lines.push([name, one(s.ms), one(s.worstMs), one(s.p99Ms), whole(s.longFrames), whole(s.calls), whole(s.triangles), (s.causes ?? []).map(clean).join('; ')].join(' | '));
  }
  if (notes.length) lines.push('', `Not measured: ${notes.map(clean).join('; ')}`);
  return lines.join('\n');
}

const num = (s: string | undefined): number | undefined => (s === '-' || s === undefined ? undefined : Number(s));

/** A pasted report back into { version, date, machine, spots }, or null if the text isn't one. Lines around it (a chat's, an email's) are
 * ignored, and so are the spaces and line endings a paste adds. */
export function parseReport(text: unknown): Report | null {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim());
  const start = lines.findIndex((l) => l.startsWith(`${REPORT_TITLE}, `));
  if (start < 0) return null;
  const [, version, date] = lines[start].match(/^.+?, (.+), (\d{4}-\d{2}-\d{2})$/) ?? [];
  if (!version) return null;
  let game: string | undefined;
  const machine: ReportMachine = {};
  const spots: Record<string, ReportSpot> = {};
  let keys: (string | undefined)[] | null = null; // the table's columns, once its header is met
  for (const l of lines.slice(start + 1)) {
    const cells = l.split('|').map((c) => c.trim()); // a row with no long frames ends in a bare bar once the paste's spaces are trimmed
    if (cells[0] === 'spot' && cells.length > 2) {
      keys = cells.map((words) => COLUMNS.find(([, w]) => w === words)?.[0]);
      continue;
    }
    if (keys) {
      if (cells.length < 3) {
        if (l) keys = null;
        continue;
      }
      const row: Record<string, string> = {};
      keys.forEach((k, i) => k && (row[k] = cells[i] ?? ''));
      const spot: ReportSpot = {};
      for (const [k] of COLUMNS.slice(1, -1)) if (k in row && k !== 'name' && k !== 'causes') spot[k] = num(row[k]);
      spot.causes = row.causes ? row.causes.split('; ') : [];
      spots[String(row.name)] = spot;
      continue;
    }
    const [label, ...rest] = l.split(': ');
    if (label === 'Game') game = rest.join(': ');
    const k = MACHINE.find(([, name]) => name === label)?.[0];
    if (!k) continue;
    const v = rest.join(': ');
    if (k === 'cores') machine.cores = Number(v) || v;
    else if (k === 'readyS') machine.readyS = parseFloat(v);
    else if (k === 'screen') {
      const [, w, h, r] = v.match(/^(\d+) by (\d+) points, ([\d.]+)/) ?? [];
      if (w) machine.screen = { width: Number(w), height: Number(h), ratio: Number(r) };
    } else if (k === 'drawn') {
      const [, w, h] = v.match(/^(\d+) by (\d+)/) ?? [];
      if (w) machine.drawn = { width: Number(w), height: Number(h) };
    } else if (k === 'graphics' || k === 'browser') machine[k] = v;
  }
  return { version, date, ...(game ? { game } : {}), machine, spots };
}
