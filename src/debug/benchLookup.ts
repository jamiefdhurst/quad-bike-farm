// What the look bench takes as a piece's name (#2155): a name on the shared list (debug/benchPieces.ts, the names tests/helpers/worldModels.js
// gives its models), a kit piece by its name in the catalogue (debug/kitList.ts, `<piece>:<kind>` for one of its kinds), or a vehicle's id.
// bench.ts builds what this finds; tests/lookBench.test.js builds the same names headless.

import * as THREE from 'three';
import { BENCH_PIECES, type BenchKit, type BenchPiece, type BenchPose } from './benchPieces.ts';
import { KITS, type KitModule } from './kitList.ts';
import { QUAD_SPECS, EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../vehicle/quadSpecs.ts';
import { pictureModel, type PictureSpec } from '../vehicle/vehiclePictures.ts';

/** Every vehicle there is, by its spec. */
export const BENCH_VEHICLES: readonly PictureSpec[] = [...QUAD_SPECS, ...EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC];

/** A piece the bench can build: where its name was found, how to build it and how it can be posed. */
export interface FoundPiece { name: string; from: 'list' | 'kit' | 'vehicle'; build(k: BenchKit): THREE.Object3D; poses: readonly BenchPose[] }

/** Where the lookup looks: the defaults are the game's, a test hands its own. */
export interface BenchSources { pieces: readonly BenchPiece[]; kits: readonly KitModule[]; vehicles: readonly PictureSpec[] }

const SOURCES: BenchSources = { pieces: BENCH_PIECES, kits: KITS, vehicles: BENCH_VEHICLES };

/** The piece called `name`, or null: the shared list first, then the kits, then the vehicles. */
export function findPiece(name: string, from: BenchSources = SOURCES): FoundPiece | null {
  const listed = from.pieces.find((p) => p.name === name);
  if (listed) return { name, from: 'list', build: (k) => listed.build(k), poses: listed.poses ?? [] };
  const [pieceName, kind] = name.split(':');
  const kitPiece = from.kits.flatMap((m) => m.kit.pieces).find((p) => p.name === pieceName);
  if (kitPiece) {
    if (kind !== undefined && !kitPiece.kinds?.includes(kind)) throw new Error(`${pieceName} has no kind "${kind}": it has ${kitPiece.kinds?.join(', ') ?? 'none'}`);
    return { name, from: 'kit', build: () => kitPiece.sample(kind), poses: [] };
  }
  const spec = from.vehicles.find((s) => s.id === name);
  if (spec) return { name, from: 'vehicle', build: () => pictureModel(spec).model, poses: [] };
  return null;
}

/** Every name the bench takes, in the lookup's order (a kit piece's kinds as `<piece>:<kind>` too): the page lists them for a name it can't find. */
export function benchNames(from: BenchSources = SOURCES): string[] {
  const kitNames = from.kits.flatMap((m) => m.kit.pieces).flatMap((p) => [p.name, ...(p.kinds ?? []).map((k) => `${p.name}:${k}`)]);
  return [...from.pieces.map((p) => p.name), ...kitNames, ...from.vehicles.flatMap((s) => (s.id ? [s.id] : []))];
}

/** Poses a built piece by its pose's name; throws, naming the poses it has, for one it hasn't. */
export function posePiece(model: THREE.Object3D, found: FoundPiece, pose: string): void {
  const p = found.poses.find((q) => q.name === pose);
  if (!p) throw new Error(`${found.name} has no pose "${pose}": ${found.poses.length ? `it has ${found.poses.map((q) => q.name).join(', ')}` : 'it has none'}`);
  p.pose(model);
  model.updateMatrixWorld(true);
}
