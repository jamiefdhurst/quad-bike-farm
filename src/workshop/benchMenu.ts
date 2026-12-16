// The bench menu's shape (#394): every job sits in one of four groups by the part of the vehicle it is done on, the full service stays at
// the top outside them, and you move through the lot with W and S (running on from one group into the next), jump a group with the
// arrows, or point. Each step can name the tool it needs in a slot, which the hands-on work (#220) and the tool kit (#517) fill later.
// Pure: bench.ts draws it and turns keys and the pointer into these calls.

import { TUNE_KINDS } from './tuneSteps.ts';
import type { JobDef, StepDef } from './jobShapes.ts';

/** A group of the menu: its id, its name and its jobs in order. */
export interface JobGroup {
  id: string;
  name: string;
  kinds: string[];
}

/** A row of the menu: the full service, a job in its group, the other vehicle at the bench, or the switch for the steps on the card. */
export interface MenuRow {
  service?: boolean;
  kind?: string;
  group?: string;
  other?: boolean;
  guide?: boolean;
}

/** The groups in the order they sit on the menu, each with its jobs in the order they are listed. Every job in JOBS is in exactly one. */
export const JOB_GROUPS: JobGroup[] = [
  {
    id: 'engine',
    name: 'Engine',
    kinds: ['kick', 'plug', 'carb', 'degum', 'fuel', 'tap', 'water', 'pumpOut', 'bleed', 'cable', 'boot', 'filter', 'oil', 'sump', 'gasket', 'coolant', 'valves', 'mounts', 'exhaustJoint', 'packing', 'exhaust', 'silencerOff', 'silencerOn', 'clutch', 'belt', 'newBelt', 'topEnd', 'bore', 'pull', 'swap', 'yardService', 'nipMounts', 'stripDown'], // the last three the toolbox's by hand (#1614), never on the bench's own list
  },
  {
    id: 'wheels',
    name: 'Wheels and brakes',
    kinds: ['tyre', 'plugTyre', 'newTyres', 'pressures', 'bead', 'valveCore', 'bearing', 'brake', 'brakeWash', 'caliper', 'chain', 'chainWash'],
  },
  {
    id: 'electrics',
    name: 'Electrics',
    kinds: ['chargeOn', 'chargeOff', 'points', 'electrics', 'spotlamps', 'cleanTerminals', 'tapStarter'],
  },
  {
    id: 'body',
    name: 'Body',
    kinds: ['tarp', 'crash', 'plasticTie', 'snorkel', 'snowBlade', 'snowBladeOff', 'podAnalogue', 'podDigital', 'podOff'], // the pods by hand (#1615)
  },  // The toolbox's adjustments, each way a job by hand (#1470), and back to stock.
  { id: 'tuning', name: 'Tuning', kinds: TUNE_KINDS },
];

const GROUP_OF: Record<string, string | undefined> = Object.fromEntries(JOB_GROUPS.flatMap((g) => g.kinds.map((k) => [k, g.id])));

/** The group a job is listed under, or null for one in none (a test keeps that from happening). */
export function groupOf(kind: string): string | null {
  return GROUP_OF[kind] ?? null;
}

/**
 * The menu's rows, top to bottom: the full service (when the vehicle has one), then each group's jobs out of `kinds` in the group's own
 * order, then the row that works on the other vehicle at the bench (when there is one), then the switch for the steps on the card
 * (`guide`, when the workshop manual is there to read them in instead, #221). A job row carries its group.
 */
export function menuRows({ kinds, service = false, other = false, guide = false }: { kinds: Iterable<string>, service?: boolean, other?: boolean, guide?: boolean }): MenuRow[] {
  const have = new Set(kinds);
  const rows: MenuRow[] = service ? [{ service: true }] : [];
  for (const g of JOB_GROUPS) for (const kind of g.kinds) if (have.has(kind)) rows.push({ kind, group: g.id });
  if (other) rows.push({ other: true });
  if (guide) rows.push({ guide: true });
  return rows;
}

/** The groups that have at least one row, in order: the arrows skip an empty one. */
export function groupsWithRows(rows: readonly MenuRow[]): string[] {
  return JOB_GROUPS.filter((g) => rows.some((r) => r.group === g.id)).map((g) => g.id);
}

/** The first row of a group, or -1 when it has none. */
export function firstRowOf(rows: readonly MenuRow[], group: string): number {
  return rows.findIndex((r) => r.group === group);
}

/** W and S (or up and down): the row `step` on from `row`, wrapping round, so the last job of one group runs on into the next. */
export function stepRow(rows: readonly MenuRow[], row: number, step: number): number {
  if (!rows.length) return 0;
  return (((row + step) % rows.length) + rows.length) % rows.length;
}

/**
 * The left and right arrows: the first row of the group `step` on from `group` (the picked row's, or the one last shown while the full
 * service or the other vehicle is picked), wrapping round and skipping empty groups. Returns { row, group }, unchanged when no group has rows.
 */
export function stepGroup(rows: readonly MenuRow[], row: number, group: string, step: number): { row: number, group: string } {
  const ids = groupsWithRows(rows);
  if (!ids.length) return { row, group };
  const at = ids.indexOf(rows[row]?.group ?? group);
  const next = ids[at < 0 ? (step > 0 ? 0 : ids.length - 1) : (((at + step) % ids.length) + ids.length) % ids.length];
  return { row: firstRowOf(rows, next), group: next };
}

/** Pointing at a group's tab picks its first row; an empty group's tab picks nothing (null). */
export function pointAtGroup(rows: readonly MenuRow[], group: string): { row: number, group: string } | null {
  const row = firstRowOf(rows, group);
  return row < 0 ? null : { row, group };
}

/** The group the menu shows for a picked row: the row's own, or the one already shown for the full service and the other-vehicle rows. */
export function shownGroup(rows: readonly MenuRow[], row: number, group: string): string {
  return rows[row]?.group ?? (groupsWithRows(rows).includes(group) ? group : groupsWithRows(rows)[0] ?? JOB_GROUPS[0].id);
}

// The tool slot ------------------------------------------------------------------------------------------------------------------------

// The tools a step's own words name, longest first so "plug spanner" wins over "spanner". The names are the glossary's.
const TOOL_WORDS: [RegExp, string][] = [
  [/\bplug spanner\b/i, 'plug spanner'],
  [/\bfeeler gauge\b/i, 'feeler gauge'],
  [/\bpoints file\b/i, 'points file'],
  [/\bwire brush\b/i, 'wire brush'],
  [/\b(parts )?(?<!a )washer\b/i, 'parts washer'], // not "a washer" packed under an engine mount (#1614)
  [/\bcompressor\b/i, 'compressor'],
  [/\bspanner\b/i, 'spanner'],
  [/\bhoist\b/i, 'hoist'],
  [/\bjack\b/i, 'jack'],
  [/\bhammer\b/i, 'hammer'],
  [/\bvice\b/i, 'vice'],
  [/\bdrill\b/i, 'drill'],
  [/\bclamp\b/i, 'clamp'],
  [/\b(?<!(lift|hand) )pump\b/i, 'pump'], // the foot pump, not the lift pump's lever or the hand pump a tank is pumped out with (#1613)
  [/\bwith the tool\b/i, 'valve core tool'],
  // What a step does to a fixing, where it names no tool: nuts and bolts want a spanner, screws, hose clips and clamps a screwdriver.
  [/\b(nuts?|locknuts|bolts?|terminals?|springs|mounts)\b/i, 'spanner'],
  [/\b(screws|clips|clamps)\b/i, 'screwdriver'],
];

/** The tool a step needs, for its slot: the one it names outright (`tool`), or the one its words name; null when it names none yet. */
export function stepTool(step: Pick<StepDef, 'tool' | 'text'>): string | null {
  if (step.tool) return step.tool;
  return TOOL_WORDS.find(([re]) => re.test(step.text))?.[1] ?? null;
}

/** Every tool the bench's steps name, sorted: for the glossary's test and the FAQ. */
export function benchTools(jobs: Record<string, Pick<JobDef, 'steps'>>): string[] {
  return [...new Set(Object.values(jobs).flatMap((j) => j.steps.map(stepTool)).filter((t): t is string => Boolean(t)))].sort();
}
