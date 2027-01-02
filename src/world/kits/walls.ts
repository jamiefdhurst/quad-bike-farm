// The farm's walls (#1416): a drystone wall along any line and the concrete blocks a farm building's low walls are laid in, so the next wall is a
// call and no place builds its own copy (the rule of two, .claude/rules/looks.md). Each is what its first place built, unchanged.
//
//   drystoneWall({ sides, heights, fixedBox, random })   rubble stone with a coping, in pieces that follow the ground, through-stones standing out of
//                                                        each face and a gap for a gate (the garden's wall, farmsteadProps.ts); with `look`,
//                                                        `stone`, `cap` and `collider` laid otherwise (the village's farmyard and its boundary, #1906)
//   blockTexture(random, kind)                           440 by 215 mm blocks in stretcher bond, weathered (the Dutch barn, the neighbour's barn, the dairy);
//                                                        `coursed` has whole blocks to a tile, so no course is cut where it repeats (the parlour)
//   blockWallGeometry(len, h, thick)                     a run of block wall, the blocks to scale on every face (the Dutch barn)
//   renderWeatherMaterial()                              grime streaks and green at the foot of a rendered wall, for a plane off it (#1358: the pub's
//                                                        kitchen extension)

import * as THREE from 'three';
import { streamFor } from '../propStreams.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import { stoneTexture } from './stone.ts';
import type { Random } from '../../core/saveData.ts';
import type { FixedBox } from '../buildContext.ts';
import { sampleMesh, sampleRandom, texturePanel, type Kit } from './catalogue.ts';
import { DRYSTONE, piecesAlong, type DrystoneLook, type WallSide } from '../wallLay.ts';

// Where the pieces stand is worked out without Three.js in wallLay.ts (#1227), so the placement list reads the garden's wall from the same numbers.
export { DRYSTONE, type DrystoneLook, type WallSide };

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
  // Each piece where wallLay.ts lays it: a side's pieces in turn, the gate's gap left out.
  for (const { x0, z0, ux, uz, nx, nz, yaw, a, b, mx, mz, length: l, first, last } of piecesAlong(sides, WALL.piece)) {
    const ga = heights.heightAt(x0 + ux * a, z0 + uz * a);
    const gb = heights.heightAt(x0 + ux * b, z0 + uz * b);
    const gm = WALL.footing === 'ends' ? NaN : heights.heightAt(mx, mz);
    const low = WALL.footing === 'ends' ? Math.min(ga, gb) : WALL.footing === 'middle' ? gm : Math.max(gm, ga, gb);
    const high = WALL.footing === 'ends' ? Math.max(ga, gb) : low;
    const bottom = low - WALL.sink;
    const top = high + WALL.height;
    stones.push(placed(worldBox(l + WALL.stoneLonger, top - bottom, T, WALL.tile), mx, (top + bottom) / 2, mz, yaw));
    const before = first ? WALL.copingEnds : 0;
    const after = last ? WALL.copingEnds : 0;
    const on = (after - before) / 2; // along the side
    caps.push(placed(worldBox(l + WALL.copingLonger + before + after, WALL.coping, T + WALL.copingOver, WALL.copingTile), mx + ux * on, top + WALL.coping / 2 - WALL.copingSink, mz + uz * on, yaw));
    // Through-stones standing out of each face, two a piece, at their own heights and set along it, so the wall has a rough surface and not a flat one
    // (`nx`, `nz`: a normal to the side, out of one face and the other).
    for (const face of WALL.throughStones ? [-1, 1] : []) {
      for (let k = 0; k < 2; k++) {
        const along = (random() - 0.5) * (l - 0.5);
        const h = Math.min(ga, gb) + 0.25 + random() * (WALL.height - 0.45);
        stones.push(placed(worldBox(0.34 + random() * 0.2, 0.16 + random() * 0.08, 0.12, 1), mx + ux * along + nx * face * (T / 2 + 0.03), h, mz + uz * along + nz * face * (T / 2 + 0.03), yaw));
      }
    }
    if (collider) collider({ x: mx, z: mz, length: l, ground: low, bottom, top, yaw });
    else if (collider === undefined) fixedBox(mx, (top + bottom) / 2, mz, l / 2, (top - bottom) / 2, T / 2, yaw);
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

/** The block textures (`blockTexture`), and how far up a tile of each goes; every one is 1.8 m across. */
export type BlockKind = 'plain' | 'stained' | 'coursed';
export const BLOCK_KINDS: BlockKind[] = ['plain', 'stained', 'coursed'];

/** Concrete blocks, one tile 1.8 m across and 1.2 m up: 440 by 215 mm blocks, stretcher bond, weathered. `coursed` is the stained blocks four across and
 * six up exactly, one tile 1.8 m by 1.35 m with their joints, so the courses and the bond carry on over its edges (#1482). */
export function blockTexture(random: Random, kind: BlockKind = 'plain'): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx, w, h) => {
    const [bw, bh] = kind === 'coursed' ? [w / 4, h / 6] : [(w * 0.44) / 1.8, (h * 0.215) / 1.2];
    paintBlocks(ctx, w, h, bw, bh, random);
    if (kind !== 'plain') stainBlocks(ctx, w, h, bw, bh, kind === 'stained' ? streamFor('blockStains') : random);
  });
}

/** The plain block wall: blocks of a grey each on a mortar ground, a few dark smudges. Draws from `random` as it always did. */
function paintBlocks(ctx: CanvasRenderingContext2D, w: number, h: number, bw: number, bh: number, random: Random): void {
  {
    ctx.fillStyle = '#8d8b85';
    ctx.fillRect(0, 0, w, h);
    let split = '';
    for (let r = 0; r * bh < h; r++) {
      for (let x = (r % 2) * -bw * 0.5; x < w; x += bw) {
        const s = 130 + random() * 25;
        const face = `rgb(${s},${s - 2},${s - 7})`;
        if (x < 0) split = face;
        ctx.fillStyle = Math.abs(x + bw / 2 - w) < 0.01 ? split : face; // a block cut by the tile's edge has one face, half on each side
        ctx.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(60,55,45,${0.05 + random() * 0.1})`;
      ctx.fillRect(random() * w, random() * h, 4 + random() * 40, 2 + random() * 20);
    }
  }
}

/**
 * The working building's blocks over the plain ones (#1482): the coarse aggregate speckled through each block's face, its tone pulled about in
 * patches, raked mortar joints in shadow with a lit lip under each, chipped arrises, and grime and lime run down across the courses in streaks.
 * From a stream of its own, so the plain blocks' draws are what they were.
 */
function stainBlocks(ctx: CanvasRenderingContext2D, w: number, h: number, bw: number, bh: number, random: Random): void {
  let split = '';
  for (let r = 0; r * bh < h; r++) {
    for (let x = (r % 2) * -bw * 0.5; x < w; x += bw) {
      const y = r * bh;
      const tone = 0.06 + random() * 0.3; // every block a little weathered, some much more
      const film = random() < 0.65 ? `rgba(62,56,44,${tone})` : `rgba(196,192,180,${tone * 0.6})`;
      if (x < 0) split = film;
      ctx.fillStyle = Math.abs(x + bw / 2 - w) < 0.01 ? split : film;
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      for (let i = 0; i < 70; i++) { // the aggregate: dark and pale grits a pixel or two across
        const g = random() < 0.55 ? 70 + random() * 40 : 175 + random() * 40;
        ctx.fillStyle = `rgba(${g},${g - 3},${g - 8},${0.35 + random() * 0.4})`;
        const s = 1 + random() * 1.6;
        ctx.fillRect(x + 2 + random() * (bw - 5), y + 2 + random() * (bh - 5), s, s);
      }
      if (random() < 0.3) { // a chipped arris
        ctx.fillStyle = 'rgba(80,76,68,0.55)';
        ctx.fillRect(x + (random() < 0.5 ? 1.5 : bw - 7), y + (random() < 0.5 ? 1.5 : bh - 4), 3 + random() * 4, 2 + random() * 2);
      }
      ctx.fillStyle = 'rgba(42,38,32,0.75)'; // the joints raked back: in shadow under the block above and beside the last
      ctx.fillRect(x - 1.5, y - 1.5, bw, 3);
      ctx.fillRect(x - 1.5, y, 3, bh);
      ctx.fillStyle = 'rgba(205,200,188,0.45)'; // the mortar's lit lip
      ctx.fillRect(x, y + 1.5, bw - 3, 1);
    }
  }
  for (let i = 0; i < 44; i++) { // grime and lime run down from the joints, across the courses
    const x = random() * w;
    const y = random() * h;
    const len = 20 + random() * 90;
    const lime = random() < 0.3;
    const grad = ctx.createLinearGradient(0, y, 0, y + len);
    grad.addColorStop(0, lime ? 'rgba(226,224,212,0.45)' : 'rgba(46,40,28,0.5)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, 2 + random() * 6, len);
  }
}

/** A run of block wall `len` along x, `h` high and `thick` through, centred on the origin, the blocks of `blockTexture` to scale on every face. */
export function blockWallGeometry(len: number, h: number, thick: number): THREE.BoxGeometry {
  return worldBox(len, h, thick, 1.8, 1.2);
}

let renderWeather: THREE.MeshStandardMaterial | null = null;

/**
 * The weather on a rendered wall (#1358), for a plane laid a few millimetres off the wall's face, its top (v = 1) under the roof's edge and its
 * foot (v = 0) on the plinth, u in tiles of 2 m along it: grime streaked down from under the drip, thickest at the corners' downpipes, and green
 * algae with splashed dirt at the foot. See-through elsewhere. One shared material from its own stream; never change it.
 */
export function renderWeatherMaterial(): THREE.MeshStandardMaterial {
  if (renderWeather) return renderWeather;
  const page = typeof document !== 'undefined';
  const random = streamFor('walls render weather');
  const map = page ? canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const top = ctx.createLinearGradient(0, 0, 0, h * 0.12); // a band of dirt just under the drip
    top.addColorStop(0, 'rgba(70,64,52,0.6)');
    top.addColorStop(1, 'rgba(70,64,52,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, h * 0.12);
    for (let i = 0; i < 46; i++) { // the streaks, each fading as it runs down
      const x = random() * w;
      const len = h * (0.1 + random() * random() * 0.6);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(66,60,48,${0.3 + random() * 0.3})`);
      g.addColorStop(1, 'rgba(66,60,48,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 1 + random() * 4, len);
    }
    const foot = ctx.createLinearGradient(0, h, 0, h * 0.72); // green and splashed dirt at the foot
    foot.addColorStop(0, 'rgba(66,82,44,0.7)');
    foot.addColorStop(0.4, 'rgba(84,96,60,0.35)');
    foot.addColorStop(1, 'rgba(84,96,60,0)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '58,74,38' : '86,72,52'},${0.15 + random() * 0.25})`;
      ctx.fillRect(random() * w, h - random() * random() * h * 0.2, 1 + random() * 2, 1 + random() * 2);
    }
  }) : null;
  if (map) map.wrapT = THREE.ClampToEdgeWrapping;
  renderWeather = new THREE.MeshStandardMaterial({
    color: page ? 0xffffff : 0x6b6450, map, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  renderWeather.name = 'walls render weather';
  return renderWeather;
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
    {
      name: 'blockTexture', about: 'Concrete blocks in stretcher bond, one tile 1.8 m by 1.2 m; `coursed` is the stained ones in whole courses, a tile 1.8 m by 1.35 m',
      takes: 'random, kind', kinds: BLOCK_KINDS,
      sample: (kind = 'plain') => texturePanel(blockTexture(sampleRandom(), BLOCK_KINDS.find((k) => k === kind)), 1.8, kind === 'coursed' ? 1.35 : 1.2),
    },
    {
      name: 'blockWallGeometry', about: 'A run of block wall centred on its origin, the blocks to scale', takes: 'len, h, thick',
      sample: (): THREE.Object3D => {
        const mat = new THREE.MeshStandardMaterial({ map: blockTexture(sampleRandom()), roughness: 0.9 });
        return sampleMesh(blockWallGeometry(3, 1.2, 0.2).translate(0, 0.6, 0), mat);
      },
    },
    {
      name: 'renderWeatherMaterial', about: 'Grime streaked down a rendered wall from under its roof and green at its foot, see-through, for a plane off the wall',
      takes: 'nothing', sample: () => sampleMesh(new THREE.PlaneGeometry(2, 2).translate(0, 1, 0), renderWeatherMaterial()),
    },
  ],
};
