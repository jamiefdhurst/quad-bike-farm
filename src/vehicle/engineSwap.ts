// Engine swaps. A quad's engine can come out at the bench (the barn find's, once it runs) and go into another quad of the same sort. The engine
// takes its character with it: every engine number (idle, top revs, roughness, power, heat), its sound, and the wear it has. The quad keeps its
// body, drivetrain, tank and dash. The engine it replaces goes back on the spares shelf (workshop/spares.ts), so a swap trades two engines.
// Pure logic, no Three.js. A "unit" here is anything with { spec, label, engine, audio: { params }, quad: { params, faults } }.

import { applyIdle } from './quadVariation.ts';
import { startRunningIn } from '../engine/runningIn.ts';
import { prop } from '../core/saveData.ts';

/** Specs that are not the girls' sort of quad: their engines stay where they are. */
const NOT_QUADS = ['tractor', 'utv', 'landRover', 'car', 'miniMoto', 'classicBike', 'farmBike', 'threeWheeler'];

/** The condition an engine carries with it (the rest of ENGINE_KEPT belongs to the quad's systems: its battery, coolant, silencer). */
export const CONDITION_KEYS = ['wear', 'pistonWear', 'scuff', 'scar', 'runIn', 'bore', 'boreFit', 'seized'];

/** The engine numbers that say which family an engine is. */
export interface FamilyParams {
  strokes?: number;
  pullStart?: unknown;
  waterCooled?: unknown;
  compressionIgnition?: unknown;
  runsOnDiesel?: unknown;
  noStarter?: unknown;
  crankHandle?: unknown;
}

/** The engine numbers a swap reads as well as its family's: its idle and top revs, and the roughness a botched fit adds to. */
export type SwapParams = FamilyParams & { idleRpmWarm: number; stallRpm: number; loadDragRpm: number; maxRpm: number; baseRoughness: number };

/** A unit as a swap reads and sets it: its spec, engine, sound and quad, and the engine it has in now if it isn't its own. */
export interface SwapUnit {
  id: string;
  label: string;
  spec: object;
  engine: { params: SwapParams; fouling: number; runIn: number };
  audio: { params: object };
  quad: { params: Parameters<typeof applyIdle>[1]; faults: { leave(kind: string, level: number): void } };
  engineOut?: boolean;
  engineOrigin?: EngineOrigin | null;
  topRpm?: number;
  idleRpm?: number;
  dealtIdle?: number;
}

/**
 * Where the engine in a unit came from, when it isn't its own: the unit and its name. Read back from the save as it was written, so typed
 * as what a save could hold.
 */
export interface EngineOrigin { from: unknown; label: unknown }

/** An engine out of its vehicle: where it came from, its family, its numbers and sound, and the condition it carries. */
export interface EnginePack { from?: unknown; label?: unknown; family: string | null; params: object; audio?: object; condition?: Record<string, unknown> }

/**
 * Which engines can go in which: engines with the same family are interchangeable. Two-strokes with two-strokes, four-strokes with four-strokes,
 * and a manual's engine only with another manual's, so the cord, the oil system and the clutch all stay right. Null for a vehicle that has no
 * engine to swap.
 */
export function engineFamily(spec: object, params: FamilyParams): string | null {
  if (NOT_QUADS.some((k) => prop(spec, k)) || params.noStarter || params.crankHandle) return null;
  return [
    `${params.strokes}t`,
    params.pullStart && 'cord',
    params.waterCooled && 'wet',
    (params.compressionIgnition || params.runsOnDiesel) && 'diesel',
    prop(spec, 'manual') ? 'manual' : 'cvt',
  ]
    .filter(Boolean)
    .join('-');
}

/** The family of the engine in a unit (an empty body has the family of the engine it lost). */
export function unitFamily(unit: { spec: object; engine: { params: FamilyParams } }): string | null {
  return engineFamily(unit.spec, unit.engine.params);
}

/** Whether a unit can have an engine pulled out: its own is in, and it is a sort of quad that has swappable engines. */
export function canPull(unit: { spec: object; engine: { params: FamilyParams }; engineOut?: boolean }): boolean {
  return !unit.engineOut && !!unitFamily(unit);
}

/**
 * The first engine on the shelf that would fit this unit, or -1. A vehicle's own engine always goes back in, whatever family it was put
 * on the shelf as: the Bruin's, shelved air-cooled before it had a radiator (#861), is now the only one of its kind, and would otherwise fit nothing.
 */
export function fitIndex(engines: readonly { family?: unknown; from?: unknown }[], unit: { id: unknown; spec: object; engine: { params: FamilyParams } }): number {
  const family = unitFamily(unit);
  return family ? engines.findIndex((p) => p.family === family || p.from === unit.id) : -1;
}

/** A plain copy of the unit's engine, as the shelf holds it. */
export function snapshotEngine(unit: SwapUnit): EnginePack {
  const e = unit.engine;
  return {
    from: unit.engineOrigin?.from ?? unit.id, // the unit it came out of, so it goes back in that one (#1340)
    label: unit.engineOrigin?.label ?? unit.label,
    family: unitFamily(unit),
    params: { ...e.params },
    audio: { ...unit.audio.params },
    condition: Object.fromEntries(CONDITION_KEYS.filter((k) => k in e && prop(e, k) !== null).map((k) => [k, prop(e, k)])),
  };
}

/** Takes the engine out of the unit and returns it. The unit can't run until another goes in. */
export function pullEngine(unit: SwapUnit): EnginePack {
  const pack = snapshotEngine(unit);
  unit.engineOut = true;
  return pack;
}

/** Puts another engine's numbers on, but for how it is started: the pedal, or the cord, is the vehicle's own and stays on it (#2367). */
function putParams(own: object, theirs: object): void {
  const kickStart = prop(own, 'kickStart');
  Object.assign(own, theirs, { kickStart });
}

/** Puts a pack's numbers and sound on a unit's engine, in place (the panel and the sound hold on to the same objects). */
function applyPack(unit: SwapUnit, pack: EnginePack): void {
  putParams(unit.engine.params, pack.params);
  Object.assign(unit.audio.params, pack.audio);
  for (const [k, v] of Object.entries(pack.condition ?? {})) if (k in unit.engine) Object.assign(unit.engine, { [k]: v });
  unit.engineOrigin = { from: pack.from, label: pack.label };
  unit.topRpm = unit.engine.params.maxRpm;
  // A different idle needs the clutch to bite above it (a CVT's engages a margin over idle).
  unit.idleRpm = unit.dealtIdle = applyIdle(unit.engine.params, unit.quad.params, unit.engine.params.idleRpmWarm);
}

/**
 * Fits a pack into the unit. `fit` is 1 for a good job and less for a botched one, which leaves the engine rocking on its mounts and a bit rough.
 * Returns the engine that came out (null if the body had none), for the shelf. The new engine wants running in.
 */
export function fitEngine(unit: SwapUnit, pack: EnginePack, fit: number, P: { swapBotchedRoughness: number; botchedLevel: number }): EnginePack | null {
  const old = unit.engineOut ? null : snapshotEngine(unit);
  applyPack(unit, pack);
  unit.engineOut = false;
  const e = unit.engine;
  e.fouling = 0;
  startRunningIn(e);
  if (fit < 1) {
    e.params.baseRoughness += P.swapBotchedRoughness;
    unit.quad.faults.leave('mounts', P.botchedLevel);
  }
  return old;
}

/** What the farm keeps of a swapped engine, or null for a quad still on its own. */
export function captureSwap(
  unit: { engineOrigin?: EngineOrigin | null; engine: { params: object }; audio: { params: object } },
): { from: unknown; label: unknown; params: object; audio: object } | null {
  if (!unit.engineOrigin) return null;
  return { from: unit.engineOrigin.from, label: unit.engineOrigin.label, params: { ...unit.engine.params }, audio: { ...unit.audio.params } };
}

/**
 * Puts a saved swapped engine back on a freshly dealt unit (its condition comes separately, with the rest of the engine's). `s` is from the
 * save, and is put on as the JavaScript put it: whatever its fields are.
 */
export function restoreSwap(
  unit: {
    engine: { params: Parameters<typeof applyIdle>[0] }; audio: { params: object }; quad: { params: Parameters<typeof applyIdle>[1] };
    engineOrigin?: EngineOrigin | null; idleRpm?: number | null; dealtIdle?: number | null;
  },
  s: unknown,
): void {
  const params = prop(s, 'params');
  if (!params) return;
  putParams(unit.engine.params, Object(params));
  const audio = prop(s, 'audio');
  if (audio) Object.assign(unit.audio.params, audio);
  unit.engineOrigin = { from: prop(s, 'from'), label: prop(s, 'label') };
  unit.idleRpm = unit.dealtIdle = applyIdle(unit.engine.params, unit.quad.params, unit.engine.params.idleRpmWarm);
}

/** The words for an engine on the shelf or in a job. */
export function engineName(pack: object): string {
  return `the ${String(prop(pack, 'label'))}'s engine`;
}

const FAMILY_WORDS: Record<string, string> = { '2t': 'two-stroke', '4t': 'four-stroke', cord: 'pull-cord', wet: 'water-cooled', diesel: 'diesel', manual: 'for a manual', cvt: 'for a twist-and-go' };

/** "two-stroke, pull-cord, for a twist-and-go": what sort of engine it is, for the shelf; one off a quad that is kicked over is "kickstart" (#2367). */
export function familyWords(family: string, kick = false): string {
  return family.split('-').map((k) => (kick && k === 'cord' ? 'kickstart' : FAMILY_WORDS[k] ?? k)).join(', ');
}
