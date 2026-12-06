// What a vehicle bought off the cork board is like when it comes, beyond its ad's wear and readings (farm/classifieds.js): a brand-new one
// pristine (#1694, vehicle/pristine.js), a project wrecked, running badly or not at all, and fixable (#1695, #1702, #1705, vehicle/history.js pickProjectHistory). The load runs it on every
// bought unit just before the farm puts back what it remembers, and the vehicle mover's build when it brings one, so a vehicle starts as its ad
// said and then wears, and is mended, as the save keeps it. A project's faults come from a stream of its own on the farm seed, by its unit id.

import { makePristine, isBrandNew } from '../vehicle/pristine.js';
import { pickProjectHistory, DEFAULT_PROJECT_PARAMS } from '../vehicle/history.js';
import { clearFaults } from '../debug/vehicleDebug.js';
import { createRandom } from '../core/random.js';
import { bodyWearOf } from '../vehicle/bodyAge.js';

/** Whether a unit was bought as a project (#1695). */
export const isProject = (unit) => !!unit.spec?.project;

/** A project's own random stream: the farm's seed and its unit id, so it comes the same each load. */
const projectRandom = (farmSeed, id) => createRandom((farmSeed ^ 0x9e0c7 ^ [...String(id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7)) >>> 0);

/** How many of the faults a project came with (`kinds`) are still on it. */
export const faultsLeft = (faults, kinds) => kinds.filter((k) => faults.has(k)).length;

/**
 * Holds a non-runner project's engine from catching (#1705), however it is cranked, while more than `startsWithLeft` of the faults it came with
 * are left. Worked out from its faults, which the save keeps, and its dealt kinds, which come the same each load, so nothing else is saved: the
 * engine's own `startBlocked` (an engine pulled at the bench) still counts, alongside.
 */
function blockUntilMended(engine, faults, kinds, P) {
  let own = !!engine.startBlocked;
  Object.defineProperty(engine, 'startBlocked', {
    configurable: true,
    get: () => own || faultsLeft(faults, kinds) > P.startsWithLeft,
    set: (v) => { own = !!v; },
  });
}

/**
 * Puts a project's wreck on `unit`: its faults, a worn engine and nobody's tinkering. It runs, badly (#1702), unless it was sold as a non-runner (#1705). The kinds it came with stay on
 * the unit (`projectKinds`), so a buyer can tell how far it has been mended; they come the same each load, so nothing new is saved.
 */
export function makeProject(unit, random, P = DEFAULT_PROJECT_PARAMS) {
  const q = unit.quad;
  const can = new Set([...q.faults.kinds].filter((k) => k !== 'plastic' || q.faults.plasticPieces?.length)); // no plastics to crack on a car or tractor
  const h = pickProjectHistory(unit.spec, random, P, can);
  clearFaults(q.faults);
  for (const f of h.faults) q.faults.leave(f.kind, f.level);
  unit.engine.wear = h.wear;
  unit.leftovers = null;
  unit.projectKinds = h.faults.map((f) => f.kind);
  if (unit.spec.projectNonRunner) blockUntilMended(unit.engine, q.faults, unit.projectKinds, P); // sold as a non-runner (#1705)
  return h;
}

/** Gives a bought unit the condition its ad promised, and records it as its history in `game.history`. Nothing for any other unit. */
export function dealBoughtCondition(unit, game) {
  if (isBrandNew(unit)) game.history.quads[unit.id] = makePristine(unit, game.quirkParams);
  else if (isProject(unit)) game.history.quads[unit.id] = makeProject(unit, projectRandom(game.farmSeed, unit.id));
}

/** Whether a project still wants work (#1702): more than `mendedWithLeft` of the faults it came with are on it. False for anything else. */
export function needsWork(unit, P = DEFAULT_PROJECT_PARAMS) {
  return !!unit.projectKinds && faultsLeft(unit.quad.faults, unit.projectKinds) > P.mendedWithLeft;
}

/** Whether a vehicle won't start as it stands (#1695): its battery terminals too corroded to crank, its plug fouled, its engine seized or blocked. */
export function wontStart(unit) {
  const e = unit.engine;
  const f = unit.quad.faults;
  const posts = f?.has?.('terminals') && f.terminalCorrosion >= (e.params?.terminalsClickAt ?? 0.7);
  return !!(posts || e.fouling >= 0.9 || e.seized || e.startBlocked);
}

/** How a vehicle is, for a buyer's offer (classifieds.js sellOffer): its engine and body wear, how many faults, whether it runs and whether it is a project still wanting work. */
export function sellCondition(unit) {
  const faults = Object.values(unit.quad.faults?.started ?? {}).filter(Boolean).length;
  return { wear: unit.engine.wear ?? 0, bodyWear: bodyWearOf(unit), faults, nonRunner: wontStart(unit), needsWork: needsWork(unit) };
}
