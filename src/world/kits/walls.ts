// The farm's walls (#1416): a drystone wall along any line and the concrete blocks a farm building's low walls are laid in, so the next wall is a
// call and no place builds its own copy (the rule of two, .claude/rules/looks.md). Each is what its first place built, unchanged.
//
//   drystoneWall({ sides, heights, fixedBox, random })   rubble stone with a coping, in pieces that follow the ground, through-stones standing out of
//                                                        each face and a gap for a gate (the garden's wall, farmsteadProps.ts); with `look`,
//                                                        `stone`, `cap` and `collider` laid otherwise (the village's farmyard and its boundary, #1906)
//   blockTexture(random)                                 440 by 215 mm blocks in stretcher bond, weathered (the Dutch barn, the neighbour's barn, the dairy)
//   blockWallGeometry(len, h, thick)                     a run of block wall, the blocks to scale on every face (the Dutch barn)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import { stoneTexture } from './stone.ts';
import type { Random } from '../../core/saveData.ts';
import type { FixedBox } from '../buildContext.ts';
import { sampleMesh, sampleRandom, texturePanel, type Kit } from './catalogue.ts';

/** A side of a drystone wall, from one end to the other, with a gap for a gate at `gate.x` if it has one. */
export interface WallSide { from: readonly number[]; to: readonly number[]; gate?: { x: number; width: number } | null }

/**
 * How a drystone wall is laid, m. Where a piece stands (`footing`): `ends` from the lower of the ground at its two ends to the higher, so it climbs a
 * slope (the garden's); `middle` on the ground at its middle; `highest` on the highest of its middle and its ends.
 */
export interface DrystoneLook {
  height: number; // above the ground
  thickness: number;
  piece: number; // the longest a piece is
  sink: number; // how far it goes into the ground
  tile: number; // the stone's texture, m a tile
  coping: number; // the coping's depth
  copingOver: number; // how much wider the coping is than the wall, its two faces together
  copingLonger: number; // how much longer the coping is than its piece
  copingSink: number; // how far the coping sits down into the wall's top
  copingTile: number; // the coping's texture, m a tile
  footing: 'ends' | 'middle' | 'highest';
  throughStones: boolean; // two stones standing out of each face of a piece
}

/** The garden's drystone wall, the kit's own: what a wall is laid as when a caller gives nothing else. */
export const DRYSTONE: DrystoneLook = {
  height: 1.1, thickness: 0.45, piece: 2.6, sink: 0.45, tile: 2, coping: 0.08, copingOver: 0.12, copingLonger: 0, copingSink: 0.01, copingTile: 1, footing: 'ends', throughStones: true,
};

/** A piece of a drystone wall as it was laid, for a caller's own collider: its middle, its length, the ground it stands on, its bottom and top, and its turn. */
export interface DrystonePiece { x: number; z: number; length: number; ground: number; bottom: number; top: number; yaw: number }

/** A box geometry turned `yaw` about y and moved to (x, y, z). */
const placed = (geo: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number): THREE.BufferGeometry => geo.rotateY(yaw).translate(x, y, z);

/**
 * A drystone wall along each of `sides` ({ from: [x, z], to: [x, z], gate?: { x, width } }), in pieces that follow the ground (`heights.heightAt`) with
 * a coping on the top, a collider a piece (`fixedBox`), and on a side with a `gate` a gap where a piece would clip it. A piece's length runs from its
 * side's `from` to its `to`, so which way a side is given turns its stone's texture. `look` changes how it is laid from the garden's (`DRYSTONE`);
 * `stone` and `cap` are the stone's and the coping's materials, made here (rubble stone and a grey coping) when not given; `collider` makes a
 * piece's collider in place of the kit's (null for none, where the caller makes its own). Merged to a mesh a material. Returns the group, for the caller
 * to name.
 */
export function drystoneWall(
  { sides, heights, fixedBox, random, look = {}, stone: stoneGiven, cap: capGiven, collider }: {
    sides: readonly WallSide[], heights: { heightAt(x: number, z: number): number }, fixedBox: FixedBox, random: Random,
    look?: Partial<DrystoneLook>, stone?: THREE.Material, cap?: THREE.Material, collider?: ((piece: DrystonePiece) => void) | null,
  },
): THREE.Group {
  const WALL: DrystoneLook = { ...DRYSTONE, ...look };
  const stone = stoneGiven ?? new THREE.MeshStandardMaterial({ map: stoneTexture(random, 'rubble', { damp: false }), roughness: 0.95 });
  const cap = capGiven ?? new THREE.MeshStandardMaterial({ color: 0x7d7a70, roughness: 0.9 });
  const stones: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  const T = WALL.thickness;
  for (const side of sides) {
    const [x0 = NaN, z0 = NaN] = side.from;
    const [x1 = NaN, z1 = NaN] = side.to;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2; // a box's length is along its x
    const n = Math.ceil(len / WALL.piece);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * len;
      const b = ((i + 1) / n) * len;
      const mid = (a + b) / 2;
      const ux = (x1 - x0) / len;
      const uz = (z1 - z0) / len;
      const mx = x0 + ux * mid;
      const mz = z0 + uz * mid;
      if (side.gate && Math.abs(mx - side.gate.x) < side.gate.width / 2 + (b - a) / 2) continue; // the gap for the gate (a piece it would clip is left out)
      const ga = heights.heightAt(x0 + ux * a, z0 + uz * a);
      const gb = heights.heightAt(x0 + ux * b, z0 + uz * b);
      const gm = WALL.footing === 'ends' ? NaN : heights.heightAt(mx, mz);
      const low = WALL.footing === 'ends' ? Math.min(ga, gb) : WALL.footing === 'middle' ? gm : Math.max(gm, ga, gb);
      const high = WALL.footing === 'ends' ? Math.max(ga, gb) : low;
      const bottom = low - WALL.sink;
      const top = high + WALL.height;
      const l = b - a + 0.02;
      stones.push(placed(worldBox(l, top - bottom, T, WALL.tile), mx, (top + bottom) / 2, mz, yaw));
      caps.push(placed(worldBox(l + WALL.copingLonger, WALL.coping, T + WALL.copingOver, WALL.copingTile), mx, top + WALL.coping / 2 - WALL.copingSink, mz, yaw));
      // Through-stones standing out of each face, two a piece, at their own heights and set along it, so the wall has a rough surface and not a flat one.
      for (const face of WALL.throughStones ? [-1, 1] : []) {
        for (let k = 0; k < 2; k++) {
          const along = (random() - 0.5) * (l - 0.5);
          const nx = (z1 - z0) / len;
          const nz = -(x1 - x0) / len; // a normal to the side: out of one face and the other
          const h = Math.min(ga, gb) + 0.25 + random() * (WALL.height - 0.45);
          stones.push(placed(worldBox(0.34 + random() * 0.2, 0.16 + random() * 0.08, 0.12, 1), mx + ux * along + nx * face * (T / 2 + 0.03), h, mz + uz * along + nz * face * (T / 2 + 0.03), yaw));
        }
      }
      if (collider) collider({ x: mx, z: mz, length: l, ground: low, bottom, top, yaw });
      else if (collider === undefined) fixedBox(mx, (top + bottom) / 2, mz, l / 2, (top - bottom) / 2, T / 2, yaw);
    }
  }
  const group = new THREE.Group();
  // A coping of the wall's own stone goes in the stone's mesh.
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>([[stone, stones]]);
  byMaterial.set(cap, [...(byMaterial.get(cap) ?? []), ...caps]);
  for (const [material, geos] of byMaterial) {
    if (!geos.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Concrete blocks, one tile 1.8 m across and 1.2 m up: 440 by 215 mm blocks, stretcher bond, weathered. */
export function blockTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8d8b85';
    ctx.fillRect(0, 0, w, h);
    const bw = (w * 0.44) / 1.8;
    const bh = (h * 0.215) / 1.2;
    for (let r = 0; r * bh < h; r++) {
      for (let x = (r % 2) * -bw * 0.5; x < w; x += bw) {
        const s = 130 + random() * 25;
        ctx.fillStyle = `rgb(${s},${s - 2},${s - 7})`;
        ctx.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(60,55,45,${0.05 + random() * 0.1})`;
      ctx.fillRect(random() * w, random() * h, 4 + random() * 40, 2 + random() * 20);
    }
  });
}

/** A run of block wall `len` along x, `h` high and `thick` through, centred on the origin, the blocks of `blockTexture` to scale on every face. */
export function blockWallGeometry(len: number, h: number, thick: number): THREE.BoxGeometry {
  return worldBox(len, h, thick, 1.8, 1.2);
}

/** What the walls kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Walls',
  about: 'Drystone walls that follow the ground, and block walls',
  pieces: [
    {
      name: 'drystoneWall', about: 'A run of drystone wall with its coping and a collider a piece, along the sides given, laid as the garden\'s or by its look',
      takes: '{ sides, heights, fixedBox, random, look?, stone?, cap?, collider? }',
      sample: () => drystoneWall({ sides: [{ from: [0, 0], to: [6, 0] }], heights: { heightAt: () => 0 }, fixedBox: () => undefined, random: sampleRandom() }),
    },
    { name: 'blockTexture', about: 'Concrete blocks in stretcher bond, one tile 1.8 m by 1.2 m', takes: 'random', sample: () => texturePanel(blockTexture(sampleRandom()), 1.8, 1.2) },
    {
      name: 'blockWallGeometry', about: 'A run of block wall centred on its origin, the blocks to scale', takes: 'len, h, thick',
      sample: (): THREE.Object3D => {
        const mat = new THREE.MeshStandardMaterial({ map: blockTexture(sampleRandom()), roughness: 0.9 });
        return sampleMesh(blockWallGeometry(3, 1.2, 0.2).translate(0, 0.6, 0), mat);
      },
    },
  ],
};
