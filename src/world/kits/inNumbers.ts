// A kit's piece placed in numbers (#2029): a reed, a stone or a post placed more than a few times goes through `placeInNumbers`, which draws it as
// instances a tile at a time (tiledInstances.ts), so the hundredth costs no draw call, and places the plain far version a piece can carry in the same
// tiles, drawn instead beyond `pieceFullDistance` (the far detail's `pieceSwaps`, found in the scene by `farSwapsIn` once the world is built), so a piece
// can be detailed close up and cost little far off. The kits' own machinery, as catalogue.ts is, not a kit: tests/kitInNumbersDrift.test.js fails a
// kit's piece handed to `tiledInstances` or `instanceModel` by hand. docs/decisions/performance.md, "Kit pieces placed in numbers, and a far version (#2029)".

import * as THREE from 'three';
import { tiledInstances, COVER_TILE, MODEL_TILE } from '../tiledInstances.ts';
import { HedgeSwap } from '../hedgeFar.ts';

/** One mesh of a piece: its geometry in its material. */
export interface PieceMesh { geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[] }
/** A piece as one mesh, or as a model of several (each placed where it sits in the model, as `instanceModel` places a GLTF's). */
export type PieceShape = PieceMesh | THREE.Object3D;

/** How a piece is placed in numbers. */
export interface InNumbersOptions {
  /** A colour for each copy, for a material that takes them. */
  colors?: THREE.Color[] | null;
  /** Metres a side of a tile: 30 for one mesh (`COVER_TILE`, the ground cover's, which the draw distance cuts cleanly), 60 for a model (`MODEL_TILE`). */
  tileSize?: number;
  /** Whether it casts a shadow: one mesh doesn't and a model does, unless this says. */
  castShadow?: boolean;
  receiveShadow?: boolean;
  name?: string;
  /** The plain far version it carries, drawn instead of it beyond `pieceFullDistance` (Graphics). Never with the draw distance, which hides it. */
  far?: PieceShape;
}

/** Each mesh of `shape`, with where it sits in it: none for a piece of one mesh, which is placed as it is. */
function meshesOf(shape: PieceShape): Array<PieceMesh & { at: THREE.Matrix4 | null }> {
  if (!(shape instanceof THREE.Object3D)) return [{ ...shape, at: null }];
  shape.updateMatrixWorld(true);
  const out: Array<PieceMesh & { at: THREE.Matrix4 | null }> = [];
  shape.traverse((o) => {
    if (o instanceof THREE.Mesh) out.push({ geometry: o.geometry, material: o.material, at: o.matrixWorld });
  });
  return out;
}

/**
 * Puts the tiles of every mesh of `shape` at `matrices` into `group`. With `tileAt` each copy is tiled by that point (where its piece stands) rather
 * than where each mesh of it lands, so a piece and its far version are in the same tiles whatever their meshes' offsets.
 */
function addTiles(
  group: THREE.Group, shape: PieceShape, matrices: THREE.Matrix4[],
  { colors, tileSize, castShadow, receiveShadow = true, tileAt }: InNumbersOptions & { tileSize: number, tileAt?: Array<{ x: number, z: number }> },
): void {
  for (const m of meshesOf(shape)) {
    const at = m.at;
    const placed = at ? matrices.map((x) => new THREE.Matrix4().multiplyMatrices(x, at)) : matrices;
    const tiles = tiledInstances(m.geometry, m.material, placed, { colors, tileSize, castShadow: castShadow ?? shape instanceof THREE.Object3D, receiveShadow, tileAt });
    // `add()` with no arguments logs an error, which nothing to place would trigger.
    if (tiles.children.length) group.add(...tiles.children);
  }
}

/**
 * Copies of a kit's piece at `matrices`, drawn as one InstancedMesh a tile for each of its meshes, each with its tile in `userData.tile`. A piece
 * with a `far` version has both tiled by where each copy stands, so they share their tiles, the piece's in the group's first child and the far
 * one's in its second, and the swap between them in `userData.farSwap`, which `farSwapsIn` finds for the far detail. The far one is hidden until
 * the far detail first swaps it, so one it never finds is the piece at every distance, as one placed without a far version is.
 */
export function placeInNumbers(piece: PieceShape, matrices: THREE.Matrix4[], opts: InNumbersOptions = {}): THREE.Group {
  const group = new THREE.Group();
  if (opts.name) group.name = opts.name;
  const tileSize = opts.tileSize ?? (piece instanceof THREE.Object3D ? MODEL_TILE : COVER_TILE);
  if (!opts.far) {
    addTiles(group, piece, matrices, { ...opts, tileSize });
    return group;
  }
  const near = new THREE.Group();
  near.name = `${opts.name ?? 'piece'}Near`;
  const far = new THREE.Group();
  far.name = `${opts.name ?? 'piece'}Far`;
  const tileAt = matrices.map((m) => ({ x: m.elements[12], z: m.elements[14] }));
  addTiles(near, piece, matrices, { ...opts, tileSize, tileAt });
  addTiles(far, opts.far, matrices, { ...opts, tileSize, tileAt, castShadow: opts.castShadow ?? piece instanceof THREE.Object3D });
  for (const tile of far.children) tile.visible = false;
  group.add(near, far);
  group.userData.farSwap = new HedgeSwap(near, far);
  return group;
}

/** The swaps of every piece placed in numbers with a far version under `root`, for `FarDetail.pieceSwaps`: looked for once, when the world is built. */
export function farSwapsIn(root: THREE.Object3D): HedgeSwap[] {
  const out: HedgeSwap[] = [];
  root.traverse((o) => {
    const swap: unknown = o.userData.farSwap;
    if (swap instanceof HedgeSwap) out.push(swap);
  });
  return out;
}
