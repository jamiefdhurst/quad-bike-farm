// What a vehicle bought off the cork board is like when it comes, beyond its ad's wear and readings (farm/classifieds.ts): a brand-new one
// pristine (#1694, vehicle/pristine.ts), a project wrecked, running badly or not at all, and fixable (#1695, #1702, #1705, vehicle/history.ts pickProjectHistory). The load runs it on every
// bought unit just before the farm puts back what it remembers, and the vehicle mover's build when it brings one, so a vehicle starts as its ad
// said and then wears, and is mended, as the save keeps it. A project's faults come from a stream of its own on the farm seed, by its unit id.

import { makePristine, isBrandNew } from '../vehicle/pristine.ts';
import { pickProjectHistory, DEFAULT_PROJECT_PARAMS, type HistorySpec } from '../vehicle/history.ts';
import { clearFaults } from '../debug/vehicleDebug.ts';
import { stream } from '../core/random.ts';
import { bodyWearOf } from '../vehicle/bodyAge.ts';
import type { Condition } from './classifieds.ts';
import type { Random } from '../core/saveData.ts';
import type { QuirkParams } from '../vehicle/quirks.ts';

type ProjectParams = typeof DEFAULT_PROJECT_PARAMS;
/** The faults, as a project reads them (vehicle/faults.ts). */
interface ProjectFaults {
  kinds: Iterable<string>;
  plasticPieces?: unknown[];
  started?: Record<string, unknown>;
  terminalCorrosion?: number;
  has(kind: string): boolean;
  leave(kind: string, level: number): void;
  fix(kind: string): unknown; // every fault cleared first (debug/vehicleDebug.ts clearFaults)
}
interface ProjectEngine {
  startBlocked?: boolean, wear?: number, fouling?: number, seized?: boolean,
  params?: { terminalsClickAt?: number, baseRoughness: number, coldRoughness: number, [k: string]: unknown }, // how rough it runs, which a brand-new one has eased (#2124)
}
/** A bought unit, as its condition is dealt and read. */
export interface BoughtUnit {
  id: string;
  spec: HistorySpec & { project?: unknown, projectNonRunner?: unknown }; // a project's faults are only those its spec has the parts for
  quad: { faults: ProjectFaults };
  engine: ProjectEngine;
  leftovers?: unknown;
  projectKinds?: string[];
}
/** One vehicle's past, as history deals it. */
type History = ReturnType<typeof pickProjectHistory>;

/** Whether a unit was bought as a project (#1695). */
export const isProject = (unit: { spec?: { project?: unknown } }): boolean => !!unit.spec?.project;

/** A project's own random stream: the farm's seed and its unit id, so it comes the same each load. */
const projectRandom = (farmSeed: number, id: unknown): Random =>
  stream(farmSeed, 'project', String(id));

/** How many of the faults a project came with (`kinds`) are still on it. */
export const faultsLeft = (faults: { has(kind: string): boolean }, kinds: string[]): number => kinds.filter((k) => faults.has(k)).length;

/**
 * Holds a non-runner project's engine from catching (#1705), however it is cranked, while more than `startsWithLeft` of the faults it came with
 * are left. Worked out from its faults, which the save keeps, and its dealt kinds, which come the same each load, so nothing else is saved: the
 * engine's own `startBlocked` (an engine pulled at the bench) still counts, alongside.
 */
function blockUntilMended(engine: ProjectEngine, faults: ProjectFaults, kinds: string[], P: ProjectParams): void {
  let own = !!engine.startBlocked;
  Object.defineProperty(engine, 'startBlocked', {
    configurable: true,
    get: () => own || faultsLeft(faults, kinds) > P.startsWithLeft,
    set: (v: unknown) => { own = !!v; },
  });
}

/**
 * Puts a project's wreck on `unit`: its faults, a worn engine and nobody's tinkering. It runs, badly (#1702), unless it was sold as a non-runner (#1705). The kinds it came with stay on
 * the unit (`projectKinds`), so a buyer can tell how far it has been mended; they come the same each load, so nothing new is saved.
 */
export function makeProject(unit: BoughtUnit, random: Random, P: ProjectParams = DEFAULT_PROJECT_PARAMS): History {
  const q = unit.quad;
  const can = new Set([...q.faults.kinds].filter((k) => k !== 'plastic' || q.faults.plasticPieces?.length)); // no plastics to crack on a car or tractor
  const h = pickProjectHistory(unit.spec, random, P, can);
  clearFaults(q.faults);
  for (const f of h.faults) q.faults.leave(f.kind, f.level);
  unit.engine.wear = h.wear;
  unit.leftovers = null;
  const kinds = h.faults.map((f) => f.kind);
  unit.projectKinds = kinds;
  if (unit.spec.projectNonRunner) blockUntilMended(unit.engine, q.faults, kinds, P); // sold as a non-runner (#1705)
  return h;
}

/** Gives a bought unit the condition its ad promised, and records it as its history in `game.history`. Nothing for any other unit. */
export function dealBoughtCondition(
  unit: BoughtUnit, game: { history?: { quads: Record<string, unknown> }, quirkParams?: QuirkParams, farmSeed: number },
): void {
  if (isBrandNew(unit)) historyOf(game)[unit.id] = makePristine(unit, game.quirkParams);
  else if (isProject(unit)) historyOf(game)[unit.id] = makeProject(unit, projectRandom(game.farmSeed, unit.id));
}

/** The game's histories by unit id, which the load has dealt before any bought vehicle's condition: without them it stops, as it always did. */
function historyOf(game: { history?: { quads: Record<string, unknown> } }): Record<string, unknown> {
  if (!game.history) throw new TypeError('No vehicle histories to record a bought one in');
  return game.history.quads;
}

/** Whether a project still wants work (#1702): more than `mendedWithLeft` of the faults it came with are on it. False for anything else. */
export function needsWork(unit: Pick<BoughtUnit, 'projectKinds' | 'quad'>, P: Pick<ProjectParams, 'mendedWithLeft'> = DEFAULT_PROJECT_PARAMS): boolean {
  return !!unit.projectKinds && faultsLeft(unit.quad.faults, unit.projectKinds) > P.mendedWithLeft;
}

/** Whether a vehicle won't start as it stands (#1695): its battery terminals too corroded to crank, its plug fouled, its engine seized or blocked. */
export function wontStart(unit: { engine: ProjectEngine, quad: { faults?: Partial<ProjectFaults> | null } }): boolean {
  const e = unit.engine;
  const f = unit.quad.faults;
  const posts = f?.has?.('terminals') && (f.terminalCorrosion ?? NaN) >= (e.params?.terminalsClickAt ?? 0.7); // NaN: a missing reading compares false, as undefined did
  return !!(posts || (e.fouling ?? NaN) >= 0.9 || e.seized || e.startBlocked);
}

/** How a vehicle is, for a buyer's offer (classifieds.ts sellOffer): its engine and body wear, how many faults, whether it runs and whether it is a project still wanting work. */
export function sellCondition(unit: BoughtUnit): Condition {
  const faults = Object.values(unit.quad.faults?.started ?? {}).filter(Boolean).length;
  return { wear: unit.engine.wear ?? 0, bodyWear: bodyWearOf(unit), faults, nonRunner: wontStart(unit), needsWork: needsWork(unit) };
}
