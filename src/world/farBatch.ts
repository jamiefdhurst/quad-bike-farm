// The far hedge strips, far oaks and far bushes drawn in big tiles (#1076). Each builder's far strips (hedgeFar.ts) and the scattered far oaks and
// bushes (scatter.ts) are one mesh a 60 m tile, so that `HedgeSwap` can swap a tile for its near version on its own; on the new map that was up to
// 174 calls a view for the strips alone. Here every far 60 m mesh is taken out of the drawing and gathered by its parent, its look (material,
// geometry and shadow settings) and the big tile it is in (300 m for the
// strips, 480 m for the trees, or 240 m near where you start, and 960 m for the kit's pieces): one mesh a big tile draws the 60 m tiles of it that the swaps have made far. The
// swaps still decide each 60 m tile by writing `visible` on its far mesh; `sync` reads those flags and rebuilds only a big tile where one changed.
// The strips' big mesh holds every member's triangles and an index of the far ones; the trees' is an InstancedMesh refilled with the far ones'
// instances. Its bounds are the whole big tile's, so it is culled less finely than the 60 m meshes were: a few more triangles for far fewer calls.
// docs/decisions/performance.md, "The far hedges, oaks and bushes in big tiles (#1076)" and "Far trees in bigger tiles (#1490)".

import * as THREE from 'three';
import { tileKey, distanceToTile } from './tiles.ts';

/** A swap (`HedgeSwap`) as the batches read it: its tiles' far meshes. */
export interface FarSwap { tiles: Map<string, { far: THREE.Object3D[] }> }

/** What a material looks like, as `materialKey` reads it. */
interface MaterialLook {
  type?: string; color?: THREE.Color; roughness?: number; metalness?: number; vertexColors?: boolean; flatShading?: boolean; side?: THREE.Side;
  transparent?: boolean; map?: THREE.Texture | null;
}

/** The strips of one root, look and big tile, before they are built into one mesh. */
interface StripGroup { root: THREE.Object3D; material: THREE.Material | THREE.Material[]; castShadow: boolean; receiveShadow: boolean; members: THREE.Mesh[] }
/** A 60 m strip's triangles in a big tile's mesh, and whether they were drawn at the last sync. */
interface StripRange { mesh: THREE.Mesh; start: number; count: number; shown: boolean | null }
/** A big tile of strips, built: its members' ranges, its mesh and the mesh's index. */
export interface StripBatch extends StripGroup { ranges: StripRange[]; mesh: THREE.Mesh; index: THREE.BufferAttribute }

/** The far trees of one root, look and big tile, before they are built into one instanced mesh. */
interface TreeGroup { root: THREE.Object3D; members: THREE.InstancedMesh[] }
/** A 60 m tile's instances in a big tile's mesh, kept in the root's space, and whether they were drawn at the last sync. */
interface TreeRange { mesh: THREE.InstancedMesh; count: number; matrices: Float32Array; colors: THREE.TypedArray | null; shown: boolean | null }
/** A big tile of far trees, built. */
export interface TreeBatch extends TreeGroup { ranges: TreeRange[]; mesh: THREE.InstancedMesh }

export const BATCH_TILE = 240; // m a side of a big tile of far oaks and bushes: four 60 m tiles (MODEL_TILE) across
export const PIECE_BATCH_TILE = 960; // and of the far versions of pieces placed in numbers (the wood's trees, the hedgerow ashes, gates), few enough triangles to be drawn whole (#1490)
export const STRIP_BATCH_TILE = 300; // and of far strips, five across: at 240 m the moor's far views had 34 big tiles of hedge in view, over the 30 calls #1076 asked for, and strips are few triangles

/** Where you start: the big tiles away from it are twice across. */
type Home = { x: number, z: number } | null;
const WIDE_FROM = 200; // m from `home` to a tile twice across, or it stays as its four quarters: round the yard there are no triangles to spare for whole ones (#1490)

/** The key of the big tile a far mesh is drawn in, `size` a side, or twice that away from `home`. */
const tileOf = (mesh: THREE.Object3D, size: number, home: Home = null): string => {
  const t = mesh.userData.tile;
  const x = (t.minX + t.maxX) / 2;
  const z = (t.minZ + t.maxZ) / 2;
  const wide = size * 2;
  const minX = Math.floor(x / wide) * wide;
  const minZ = Math.floor(z / wide) * wide;
  if (!home || distanceToTile({ minX, maxX: minX + wide, minZ, maxZ: minZ + wide }, home.x, home.z) < WIDE_FROM) return tileKey(x, z, size);
  return `wide ${tileKey(x, z, wide)}`;
};

/** A key for what a material looks like, so the strips of two builders (each makes its own, alike) share a batch. */
function materialKey(material: THREE.Material | THREE.Material[]): string {
  const m: MaterialLook = Array.isArray(material) ? {} : material; // a list of materials has none of these, as reading them off the list gave
  return [m.type, m.color?.getHex(), m.roughness, m.metalness, m.vertexColors, m.flatShading, m.side, m.transparent, m.map?.uuid ?? ''].join('|');
}

/** The far meshes of every swap (`HedgeSwap`), with each one's parent, in the swaps' order. */
function farMembers(swaps: Iterable<FarSwap>): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const swap of swaps) for (const t of swap.tiles.values()) for (const mesh of t.far) if (mesh.parent) out.push(mesh);
  return out;
}

/**
 * Takes the far meshes of `swaps` (`HedgeSwap`s whose far side is plain meshes: the strips) out of their groups and draws them a big tile and a
 * material at a time. The batches go in a group `name` beside the first far group of each parent, so the strips stay where they were in the scene.
 */
export class FarStrips {
  declare batches: StripBatch[];
  declare groups: THREE.Group[];

  constructor(swaps: Iterable<FarSwap>, { tileSize = STRIP_BATCH_TILE, name = 'hedgesFarBatched' }: { tileSize?: number, name?: string } = {}) {
    this.batches = [];
    const byKey = new Map<string, StripGroup>();
    for (const mesh of farMembers(swaps)) {
      if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh || !mesh.geometry.attributes.position) continue;
      const parent = mesh.parent;
      if (!parent) continue; // (farMembers has only those with one)
      const root = parent.parent ?? parent; // the strips' groups sit in the scene: their batches go there too
      const key = [root.uuid, materialKey(mesh.material), mesh.castShadow, mesh.receiveShadow, tileOf(mesh, tileSize)].join('/');
      let b = byKey.get(key);
      if (!b) byKey.set(key, (b = { root, material: mesh.material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, members: [] }));
      b.members.push(mesh);
    }
    const groups = new Map<THREE.Object3D, THREE.Group>();
    for (const group of byKey.values()) {
      const b = this.build(group);
      let g = groups.get(b.root);
      if (!g) {
        groups.set(b.root, (g = new THREE.Group()));
        g.name = name;
        b.root.add(g);
      }
      g.add(b.mesh);
      this.batches.push(b);
    }
    this.groups = [...groups.values()];
    this.sync(true);
  }

  /** One geometry holding every member's triangles (in the root's space), its index left to `sync`. */
  build(b: StripGroup): StripBatch {
    b.root.updateMatrixWorld(true);
    const toRoot = new THREE.Matrix4().copy(b.root.matrixWorld).invert();
    let vertices = 0;
    for (const m of b.members) vertices += m.geometry.attributes.position.count;
    const names = Object.keys(b.members[0].geometry.attributes);
    const arrays = Object.fromEntries(names.map((n) => [n, new Float32Array(vertices * b.members[0].geometry.attributes[n].itemSize)]));
    const ranges: StripRange[] = [];
    let at = 0;
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (const m of b.members) {
      m.updateMatrixWorld(true);
      const into = new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld);
      const still = isIdentity(into);
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(into);
      const count = m.geometry.attributes.position.count;
      for (const name of names) {
        const src = m.geometry.attributes[name];
        const dst = arrays[name];
        const size = src.itemSize;
        if (src.array.length !== count * size) throw new Error(`farBatch: ${name} is not a plain attribute`);
        if (still || (name !== 'position' && name !== 'normal')) dst.set(src.array, at * size);
        else {
          for (let i = 0; i < count; i++) {
            const v = name === 'position' ? p.fromBufferAttribute(src, i).applyMatrix4(into) : n.fromBufferAttribute(src, i).applyMatrix3(normalMatrix).normalize();
            dst.set([v.x, v.y, v.z], (at + i) * 3);
          }
        }
      }
      ranges.push({ mesh: m, start: at, count, shown: null });
      at += count;
      m.removeFromParent(); // drawn by the batch from now on; the swap still writes its `visible`, which says whether its tile is far
    }
    const geometry = new THREE.BufferGeometry();
    for (const name of names) geometry.setAttribute(name, new THREE.BufferAttribute(arrays[name], b.members[0].geometry.attributes[name].itemSize));
    const index = new THREE.BufferAttribute(vertices > 65535 ? new Uint32Array(vertices) : new Uint16Array(vertices), 1);
    index.setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    const mesh = new THREE.Mesh(geometry, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.visible = false;
    return { ...b, ranges, mesh, index };
  }

  /** Rebuilds each big tile one of whose 60 m tiles the swaps changed (all with `all`). Returns how many were rebuilt. */
  sync(all = false): number {
    let rebuilt = 0;
    for (const b of this.batches) {
      if (!all && b.ranges.every((r) => r.shown === r.mesh.visible)) continue;
      const index = b.index; // the mesh's geometry's
      const a = index.array;
      let k = 0;
      for (const r of b.ranges) {
        r.shown = r.mesh.visible;
        if (!r.shown) continue;
        for (let i = 0; i < r.count; i++) a[k++] = r.start + i;
      }
      index.clearUpdateRanges();
      index.addUpdateRange(0, k);
      index.needsUpdate = true;
      b.mesh.geometry.setDrawRange(0, k);
      b.mesh.visible = k > 0;
      rebuilt++;
    }
    return rebuilt;
  }

  /** The 60 m meshes a big tile draws now (for the tests). */
  drawn(b: StripBatch): THREE.Mesh[] {
    return b.ranges.filter((r) => r.shown).map((r) => r.mesh);
  }
}

/**
 * The same for far trees (`HedgeSwap`s whose far side is InstancedMeshes: scatter.ts and the quarry's scrub): one InstancedMesh a parent, big tile,
 * geometry, material and shadow setting, holding the instances of its far 60 m tiles. The batches go in the far group's own parent, so the quarry's
 * stay inside its set piece and are hidden with it.
 */
export class FarInstances {
  declare batches: TreeBatch[];

  constructor(swaps: Iterable<FarSwap>, { tileSize = BATCH_TILE, home = null }: { tileSize?: number, home?: Home } = {}) {
    this.batches = [];
    const byKey = new Map<string, TreeGroup>();
    for (const mesh of farMembers(swaps)) {
      if (!(mesh instanceof THREE.InstancedMesh)) continue;
      const root = mesh.parent;
      if (!root) continue; // (farMembers has only those with one)
      const key = [root.uuid, mesh.geometry.uuid, mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, !!mesh.instanceColor, tileOf(mesh, tileSize, home)].join('/');
      let b = byKey.get(key);
      if (!b) byKey.set(key, (b = { root, members: [] }));
      b.members.push(mesh);
    }
    for (const group of byKey.values()) this.batches.push(this.build(group));
    this.sync(true);
  }

  build(b: TreeGroup): TreeBatch {
    const first = b.members[0];
    let capacity = 0;
    for (const m of b.members) capacity += m.count;
    const mesh = new THREE.InstancedMesh(first.geometry, first.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.name = `${b.root.name || 'trees'}Batched`;
    const ranges: TreeRange[] = [];
    let at = 0;
    const local = new THREE.Matrix4();
    const placed = new THREE.Matrix4();
    for (const m of b.members) {
      m.updateMatrix();
      const still = isIdentity(m.matrix);
      // Every member's instances in the root's space, kept so a rebuild only copies them.
      const matrices = new Float32Array(m.count * 16);
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, local);
        (still ? local : placed.multiplyMatrices(m.matrix, local)).toArray(matrices, i * 16);
        mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), (at + i) * 16);
      }
      const colors = m.instanceColor ? m.instanceColor.array.slice(0, m.count * 3) : null;
      if (colors) mesh.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      ranges.push({ mesh: m, count: m.count, matrices, colors, shown: null });
      at += m.count;
      m.removeFromParent();
    }
    mesh.computeBoundingSphere(); // over every member's instances, so it holds whichever are drawn
    mesh.computeBoundingBox();
    mesh.visible = false;
    b.root.add(mesh);
    return { ...b, ranges, mesh };
  }

  /** Refills each big tile one of whose 60 m tiles the swaps changed (all with `all`). Returns how many were refilled. */
  sync(all = false): number {
    let rebuilt = 0;
    for (const b of this.batches) {
      if (!all && b.ranges.every((r) => r.shown === r.mesh.visible)) continue;
      const { mesh } = b;
      let k = 0;
      for (const r of b.ranges) {
        r.shown = r.mesh.visible;
        if (!r.shown) continue;
        mesh.instanceMatrix.array.set(r.matrices, k * 16);
        if (r.colors && mesh.instanceColor) mesh.instanceColor.array.set(r.colors, k * 3); // (made with the first member that had colours)
        k += r.count;
      }
      mesh.count = k;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, k * 16);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0, k * 3);
        mesh.instanceColor.needsUpdate = true;
      }
      mesh.visible = k > 0;
      rebuilt++;
    }
    return rebuilt;
  }

  drawn(b: TreeBatch): THREE.InstancedMesh[] {
    return b.ranges.filter((r) => r.shown).map((r) => r.mesh);
  }
}

function isIdentity(m: THREE.Matrix4): boolean {
  const e = m.elements;
  for (let i = 0; i < 16; i++) if (Math.abs(e[i] - (i % 5 === 0 ? 1 : 0)) > 1e-9) return false;
  return true;
}
