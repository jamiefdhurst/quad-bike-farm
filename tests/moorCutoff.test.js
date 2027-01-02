import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.ts';

import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { laneEdgeAt } from '../src/world/moor.ts';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { distanceToTile } from '../src/world/tiles.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';

// The Moor's heather, bracken, tussocks and rocks are tiled instances drawn out to `roughDistance` only (#821): the biggest open area on the map.
const two = LAYOUT;
const NAMES = ['moor heather', 'moor bracken', 'moor tussocks', 'moor rocks'];
let tiles;
let params;
let draw;
let props;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildMoorProps } = await import('../src/world/moorProps.ts');
  const heights = createTerrainHeight(two, new Track(two.trackPoints));
  params = { ...DEFAULT_GRAPHICS_PARAMS };
  draw = new DrawDistance(params);
  const stubCollider = { createCollider: () => ({}) };
  const c = { ...headlessContext(), layout: two, heights, drawDistance: draw, fixedBox: () => {}, physics: stubCollider, RAPIER: { ColliderDesc: new Proxy({}, { get: () => () => ({ setTranslation: () => ({}), setRotation: () => ({}) }) }) } };
  props = buildMoorProps(c);
  tiles = Object.fromEntries(NAMES.map((n) => [n, draw.groups.find((g) => g.group.name === n)?.group]));
});

describe('the Moor\'s plants and rocks are cut off by distance (#821)', () => {
  it('registers each with the draw distance on `roughDistance`', () => {
    for (const n of NAMES) {
      expect(tiles[n], n).toBeTruthy();
      expect(draw.groups.find((g) => g.group === tiles[n]).key).toBe('roughDistance');
      expect(tiles[n].children.length).toBeGreaterThan(1);
    }
  });

  it('draws only the tiles within the distance of where you stand, and all of them with the distance at 0', () => {
    for (const n of NAMES) {
      const meshes = tiles[n].children;
      const t0 = meshes[Math.floor(meshes.length / 2)].userData.tile; // stand in the middle of one of its tiles
      const at = { x: (t0.minX + t0.maxX) / 2, z: (t0.minZ + t0.maxZ) / 2 };
      draw.update(at);
      const shown = meshes.filter((m) => m.visible).length;
      expect(shown, n).toBeGreaterThan(0);
      expect(shown, n).toBeLessThan(meshes.length);
      for (const m of meshes) {
        const t = m.userData.tile;
        if (distanceToTile(t, at.x, at.z) > params.roughDistance) expect(m.visible).toBe(false);
      }
    }
    params.roughDistance = 0;
    draw.update({ x: 0, z: 0 });
    for (const n of NAMES) expect(tiles[n].children.every((m) => m.visible)).toBe(true);
    params.roughDistance = DEFAULT_GRAPHICS_PARAMS.roughDistance;
  });
});

describe('the ground takes the heather on from where its plants stop (#2210)', () => {
  const patchOf = async () => {
    const { MOOR_EDGES, MOOR_PEAT } = await import('../src/world/terrain.ts');
    const v = (value) => ({ value });
    const patch = { rect: v(new THREE.Vector4()), colour: v(null), leaf: v(null), edge: v(new Float32Array(MOOR_EDGES + 1)), peat: v(Array.from({ length: MOOR_PEAT }, () => new THREE.Vector4())), reach: v(75) };
    props.tintGround(patch);
    return patch;
  };
  it('stops at Back Lane\'s verge all the way down, and has every peat bank to leave out', async () => {
    const { rect, edge, peat } = await patchOf();
    const { bounds, peat: banks } = two.moor;
    const lane = two.roads.find((r) => r.id === 'backLane').points.filter((p) => p[1] <= bounds.maxZ && p[1] >= bounds.minZ - 30);
    for (let z = rect.value.y; z < rect.value.w; z += 3) {
      const row = ((z - rect.value.y) / (rect.value.w - rect.value.y)) * (edge.value.length - 1);
      const [a, b] = [edge.value[Math.floor(row)], edge.value[Math.min(edge.value.length - 1, Math.floor(row) + 1)]]; // as the shader reads it
      expect(a + (b - a) * (row % 1)).toBeLessThan(laneEdgeAt(lane, z) + 3); // past the lane's middle only where a bend falls between two of them, under its tarmac, where it has faded to almost nothing
    }
    expect(peat.value.map((p) => p.toArray())).toEqual(banks.map((p) => [...p.a, ...p.b]));
  });
  it('follows the draw distance as it is set, and the day\'s colours', async () => {
    const patch = await patchOf();
    const was = params.roughDistance;
    params.roughDistance = 150;
    expect(patch.reach.value).toBe(150);
    params.roughDistance = 0;
    expect(patch.reach.value).toBeGreaterThan(1000);
    params.roughDistance = was;
    props.setDate({ month: 7, dom: 20 });
    const august = patch.colour.value.getHex();
    props.setDate({ month: 0, dom: 20 });
    expect(patch.colour.value.getHex()).not.toBe(august);
  });
});
