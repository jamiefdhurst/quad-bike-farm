// What the look bench takes as a piece's name (#2155): a name on the shared list (debug/benchPieces.ts, the names tests/helpers/worldModels.js
// gives its models), a kit piece by its name in the catalogue (debug/kitList.ts, `<piece>:<kind>` for one of its kinds), a vehicle's id, or a person (debug/benchFigures.ts).
// bench.ts builds what this finds; tests/lookBench.test.js builds the same names headless.

import * as THREE from 'three';
import { BENCH_PIECES, type BenchKit, type BenchPiece, type BenchPose } from './benchPieces.ts';
import { BENCH_FIGURES } from './benchFigures.ts';
import { KITS, type KitModule } from './kitList.ts';
import { QUAD_SPECS, EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC } from '../vehicle/quadSpecs.ts';
import { buildVehicleBody } from '../vehicle/vehicleBodies.ts';
import { poseCragBackDoor } from '../vehicle/cragModel.ts';
import { poseTorDoors } from '../vehicle/torModel.ts';
import { readyPostVan } from '../visitors/postVan.ts';
import { VISITOR_KINDS } from '../world/traffic.ts';
import { pictureModel, type PictureSpec } from '../vehicle/vehiclePictures.ts';

/** The old bike with its centre stand folded, as it is ridden; it is built parked, the stand down (#2340). */
const STAND_UP: BenchPose = { name: 'standup', pose: (model) => model.userData.stand(0, [0, 0]) };

/** Every vehicle there is, by its spec. */
export const BENCH_VEHICLES: readonly PictureSpec[] = [...QUAD_SPECS, ...EXTRA_SPECS, PLOVER_SPEC, HARTLEY_SPEC, YAK_SPEC, TOR_SPEC, CRAG_SPEC, FINCH_SPEC, GRIFFIN_SPEC, VAUCLAIR_SPEC];

/** The post's Crag as the traffic sends it out (#1554), its back and the driver's door open in one pose, to be shot from where the farm's own is. */
const POST_CRAG: Omit<FoundPiece, 'name'> = {
  from: 'visitor',
  build: () => {
    const { object } = buildVehicleBody('postCrag', VISITOR_KINDS.post.colour, VISITOR_KINDS.post.regs[0]);
    for (const o of object.getObjectsByProperty('name', 'headlightBeam')) o.removeFromParent(); // unlit, but the bench would frame them
    readyPostVan(object);
    for (const o of object.getObjectsByProperty('name', 'postShadow')) o.visible = true; // the bench has no shadow pass of the farm's to show them for
    object.position.y = -new THREE.Box3().setFromObject(object).min.y; // stood on its tyres
    return new THREE.Group().add(object);
  },
  poses: [{ name: 'open', pose: (model) => { poseCragBackDoor(model, 1); poseTorDoors(model, { left: 0, right: 1 }); } }],
};

/** A piece the bench can build: where its name was found, how to build it and how it can be posed. */
export interface FoundPiece { name: string; from: 'list' | 'kit' | 'vehicle' | 'visitor' | 'figure'; build(k: BenchKit): THREE.Object3D; poses: readonly BenchPose[] }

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
  if (spec) return { name, from: 'vehicle', build: () => dialsDrawn(pictureModel(spec).model), poses: spec.classicBike ? [STAND_UP] : [] };
  if (name === 'postCrag') return { name, ...POST_CRAG };
  const figure = BENCH_FIGURES.find((f) => f.name === name);
  if (figure) {
    const build = (k: BenchKit): THREE.Object3D => {
      if (!k.companion) throw new Error(`${name} needs the girls' model`);
      return figure.build(k.companion);
    };
    return { name, from: 'figure', build, poses: figure.poses };
  }
  return null;
}

/** The model with its key on and its engine idling, as far as its dash knows: the dials are drawn by the game as it runs, so a model nobody has driven has an empty ring where its speedo goes (#2333). */
function dialsDrawn(model: THREE.Group): THREE.Group {
  const dash: unknown = model.userData.dash;
  if (typeof dash === 'object' && dash !== null && 'update' in dash && typeof dash.update === 'function') {
    dash.update({ ignition: true, running: true, keyOn: true, neutral: true, rpm: 1400, speedMph: 0, tripMiles: 12.4, odoMiles: 4127.3, hours: 812.6, fuel: 0.6, temp: 0.4, battery: 1 });
  }
  return model;
}

/** Every name the bench takes, in the lookup's order (a kit piece's kinds as `<piece>:<kind>` too): the page lists them for a name it can't find. */
export function benchNames(from: BenchSources = SOURCES): string[] {
  const kitNames = from.kits.flatMap((m) => m.kit.pieces).flatMap((p) => [p.name, ...(p.kinds ?? []).map((k) => `${p.name}:${k}`)]);
  return [...from.pieces.map((p) => p.name), ...kitNames, ...from.vehicles.flatMap((s) => (s.id ? [s.id] : [])), ...BENCH_FIGURES.map((f) => f.name)];
}

/** Poses a built piece by its pose's name; throws, naming the poses it has, for one it hasn't. */
export function posePiece(model: THREE.Object3D, found: FoundPiece, pose: string): void {
  const p = found.poses.find((q) => q.name === pose);
  if (!p) throw new Error(`${found.name} has no pose "${pose}": ${found.poses.length ? `it has ${found.poses.map((q) => q.name).join(', ')}` : 'it has none'}`);
  p.pose(model);
  model.updateMatrixWorld(true);
}
