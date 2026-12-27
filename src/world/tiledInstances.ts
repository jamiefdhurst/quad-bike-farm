// Instanced meshes split into tiles of ground (tiles.ts), and the draw distance that hides far tiles of small ground cover. Anything new
// scattered over the farm in numbers goes through `tiledInstances` (or `instanceModel` for a model), never one InstancedMesh for the lot, and a kit's
// piece through `placeInNumbers` (kits/inNumbers.ts, #2029), which draws it with these and can swap it for its far version.

import * as THREE from 'three';
import { tileInstances, inDrawDistance, distanceToTile } from './tiles.ts';

export const COVER_TILE = 30; // metres a side for ground cover: small enough that the draw distance cuts cleanly
export const MODEL_TILE = 60; // for hedges, trees and bushes, which have only frustum culling to gain

const UP = new THREE.Vector3(0, 1, 0);

/** An instance's matrix: at (x, y, z), turned `yaw` about up and scaled. Here, below the props that use it, so none imports another for it (#998). */
export function matrixAt(x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

const at = (m: THREE.Matrix4): { x: number, z: number } => ({ x: m.elements[12], z: m.elements[14] });

/**
 * One InstancedMesh per tile, sharing `geometry` and `material`, in a group. `colors` (optional) are per instance. Each tile mesh has its
 * bounds in `userData.tile` and its own bounding sphere, so the renderer leaves it out when it is out of view (and out of the sun's).
 */
export function tiledInstances(
  geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], matrices: THREE.Matrix4[],
  { colors, tileSize = COVER_TILE, castShadow = false, receiveShadow = true, name, tileAt }: {
    colors?: THREE.Color[] | null, tileSize?: number, castShadow?: boolean, receiveShadow?: boolean, name?: string,
    /** Where each copy is tiled by, if not where its matrix puts it: a model's meshes by the model's origin, so its far version tiles the same (kits/inNumbers.ts). */
    tileAt?: ReadonlyArray<{ x: number, z: number }>,
  } = {},
): THREE.Group {
  const group = new THREE.Group();
  if (name) group.name = name;
  for (const tile of tileInstances(tileAt ?? matrices.map(at), tileSize)) {
    const mesh = new THREE.InstancedMesh(geometry, material, tile.indices.length);
    tile.indices.forEach((i, k) => {
      mesh.setMatrixAt(k, matrices[i]);
      if (colors) mesh.setColorAt(k, colors[i]);
    });
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.userData.tile = tile;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Where a group's tiles were last looked at from, at what draw distance, how many there were, and how far from there you can go before any of them changes. */
interface Looked { x: number, z: number, distance: number | undefined, tiles: number, clear: number }

/** Hides the tiles of each registered group beyond its draw distance (a key into the graphics params) from where you are looking from. */
export class DrawDistance {
  declare params: Readonly<Record<string, unknown>>;
  declare groups: { group: THREE.Object3D, key: string, from?: Looked }[];

  constructor(params: Readonly<Record<string, unknown>>) {
    this.params = params;
    this.groups = [];
  }

  add<G extends THREE.Object3D>(group: G, key: string): G {
    // A piece with a far version is drawn plainly far off rather than hidden, and its tiles are a level down, where this wouldn't find them.
    if (group.userData.farSwap) throw new TypeError(`${group.name || 'A piece'} has a far version, so it is drawn far off, not cut off by the draw distance`);
    this.groups.push({ group, key });
    return group;
  }

  update(position: { x: number, z: number }): void {
    for (const g of this.groups) {
      const d = this.params[g.key];
      const distance = typeof d === 'number' ? d : undefined;
      const { children } = g.group;
      // Going a metre brings no tile more than a metre nearer or further, so until you have gone as far as the one nearest its line none can change (#2289).
      const from = (g.from ??= { x: NaN, z: NaN, distance, tiles: -1, clear: 0 });
      if (from.distance === distance && from.tiles === children.length && Math.hypot(position.x - from.x, position.z - from.z) < from.clear) continue;
      let clear = Infinity;
      for (const mesh of children) {
        mesh.visible = inDrawDistance(mesh.userData.tile, position.x, position.z, distance);
        if (distance) clear = Math.min(clear, Math.abs(distanceToTile(mesh.userData.tile, position.x, position.z) - distance));
      }
      from.x = position.x;
      from.z = position.z;
      from.distance = distance;
      from.tiles = children.length;
      from.clear = clear - 1e-6; // less rounding
    }
  }
}
