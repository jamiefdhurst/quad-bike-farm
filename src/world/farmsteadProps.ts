// What the farmstead's plan puts round its edges (#682): the garden plot's drystone wall, and the post-and-rail fence along Home Ground's side of the yard
// (where the paddock's fences were). Each is merged into a draw call or two per material, with a collider per stretch. The data is `layout.farmstead`
// (layout.js `farmsteadLayout`) and, for the rails, the boundaries and gateways of the fields.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { drystoneWall } from './kits/walls.js';
import { timberTexture } from './kits/timber.js';
import { addPieces } from './kits/gates.js';
import { fencePostPieces, fenceRailGeometry } from './kits/fencing.js';
import type { BuildContext } from './buildContext.ts';

const RAIL = { piece: 3, post: [0.14, 1.3, 0.14], rails: [0.42, 0.78, 1.14] }; // the fencing kit's rail posts and heavy rails

/** Meshes from lists of geometries by material: one merged mesh each. */
export function mergedGroup(byMaterial: Iterable<[THREE.Material, THREE.BufferGeometry[]]>): THREE.Group {
  const g = new THREE.Group();
  for (const [material, geos] of byMaterial) {
    if (!geos.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

/** A box `sx` by `sy` by `sz` standing on its middle point (x, z) with its base at `y0`, turned `yaw` about y, as geometry in the world's frame. */
export function placedBox<G extends THREE.BufferGeometry>(geo: G, x: number, y: number, z: number, yaw: number): G {
  geo.rotateY(yaw);
  geo.translate(x, y, z);
  return geo;
}

/**
 * The garden plot's wall: the walls kit's drystone wall round `layout.farmstead.garden`, with a gap in the yard side for the gate. Returns the group
 * (named for farDetail.ts `SET_PIECE_NAMES`).
 */
export function buildGardenWall({ scene, layout, heights, fixedBox, random }: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fixedBox' | 'random'>): THREE.Group | null {
  const garden = layout.farmstead?.garden;
  if (!garden) return null;
  const sides = [
    { from: [garden.minX, garden.minZ], to: [garden.maxX, garden.minZ] },
    { from: [garden.maxX, garden.minZ], to: [garden.maxX, garden.maxZ] },
    { from: [garden.maxX, garden.maxZ], to: [garden.minX, garden.maxZ], gate: garden.gate },
    { from: [garden.minX, garden.maxZ], to: [garden.minX, garden.minZ] },
  ];
  const group = drystoneWall({ sides, heights, fixedBox, random });
  group.name = 'gardenWall';
  scene.add(group);
  return group;
}

/**
 * The post-and-rail fence along each boundary of kind 'rail' (Home Ground's whole side to the farmstead, plan z 235 to 440), with a gap at each gateway. Posts every 3 m and three rails, in weathered timber; a collider along each piece.
 */
export function buildHomeRails({ scene, layout, heights, fixedBox, random }: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fixedBox' | 'random'>): THREE.Group | null {
  const lines = layout.boundaries.map((b, index) => ({ b, index })).filter(({ b }) => b.kind === 'rail');
  if (!lines.length) return null;
  const timber = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 98, 72]), roughness: 0.95 });
  const post = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [84, 62, 40]), roughness: 0.95 });
  const capMat = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [64, 48, 32]), roughness: 0.95 });
  const posts: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  const mats = { post, cap: capMat };
  const bins = { add: (m: THREE.Material, geo: THREE.BufferGeometry) => (m === post ? posts : caps).push(geo) }; // the kit's pieces into their material's list
  for (const { b, index } of lines) {
    const gaps = layout.gateways.filter((g) => g.boundary === index).map((g) => [g.at - g.half, g.at + g.half]);
    let s0 = 0;
    for (let i = 0; i + 1 < b.points.length; i++) {
      const [x0, z0] = b.points[i];
      const [x1, z1] = b.points[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ux = (x1 - x0) / len;
      const uz = (z1 - z0) / len;
      const yaw = Math.atan2(ux, uz) - Math.PI / 2;
      const n = Math.max(1, Math.round(len / RAIL.piece));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * len;
        const e = ((k + 1) / n) * len;
        const ax = x0 + ux * a;
        const az = z0 + uz * a;
        const ex = x0 + ux * e;
        const ez = z0 + uz * e;
        const sa = s0 + a;
        const se = s0 + e;
        if (gaps.some(([g0, g1]) => se > g0 && sa < g1)) continue;
        const ga = heights.heightAt(ax, az);
        const ge = heights.heightAt(ex, ez);
        const mx = (ax + ex) / 2;
        const mz = (az + ez) / 2;
        const pieceLen = e - a;
        for (const [px, pz, g] of [[ax, az, ga], [ex, ez, ge]]) addPieces(bins, mats, fencePostPieces('rail', { size: RAIL.post, ux, uz }), px, g, pz);
        for (const y of RAIL.rails) {
          const geo = fenceRailGeometry(pieceLen, 'heavy');
          geo.rotateZ(Math.atan2(ge - ga, pieceLen)); // follows the ground along the piece
          rails.push(placedBox(geo, mx, (ga + ge) / 2 + y, mz, yaw));
        }
        fixedBox(mx, (ga + ge) / 2 + 0.6, mz, pieceLen / 2, 0.6, 0.07, yaw);
      }
      s0 += len;
    }
  }
  const group = mergedGroup(new Map<THREE.Material, THREE.BufferGeometry[]>([[post, posts], [timber, rails], [capMat, caps]]));
  group.name = 'homeRails';
  scene.add(group);
  return group;
}
