import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import * as terrainHeight from '../src/world/terrainHeight.ts';
import { createCattleGrid } from '../src/world/cattleGrid.ts';
import { Track } from '../src/world/track.ts';
import { createRandom } from '../src/core/random.ts';

// The drive's cattle grid sunk into a pit, its bars run kerb to kerb (#1480). The pit is a hole in the drawn ground the size of the grid's deck, with
// walls and a floor of its own; the height the wheels, the girls and everything stood on the ground ask for is not cut, so nothing drops into it.

const two = LAYOUT;
const grid = createCattleGrid(two);
const heights = terrainHeight.createTerrainHeight(two, new Track(two.trackPoints));

/** The grid built as the game builds it, with the colliders it asks for. */
async function build() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildCattleGrid } = await import('../src/world/driveProps.ts');
  const boxes = [];
  const group = buildCattleGrid({ scene: new THREE.Scene(), layout: two, heights, fixedBox: (...a) => boxes.push(a), grid, random: createRandom(3) });
  group.updateMatrixWorld(true);
  return { group, boxes };
}

const boxOf = (o) => new THREE.Box3().setFromObject(o);

describe('the drive\'s cattle grid over its pit (#1480)', () => {
  it('draws no ground inside the grid\'s deck, and nothing more than the deck', () => {
    expect(terrainHeight.groundHoles?.(two)).toEqual([{ minX: grid.minX, minZ: grid.minZ, maxX: grid.maxX, maxZ: grid.maxZ }]);
  });

  it('has the ground under the grid\'s middle at least 0.3 m below the bars', async () => {
    const { group } = await build();
    const bars = group.getObjectByName('gridBars');
    expect(bars, 'the bars').toBeTruthy();
    const barTop = boxOf(bars).max.y;
    // Straight down through the middle, past the bars and the steel they lie on and what the tyres dropped: the first thing met is the pit's floor.
    const skip = new Set(['gridBars', 'gridBearers', 'gridStraw', 'gridMud']);
    const ray = new THREE.Raycaster(new THREE.Vector3(grid.x, barTop + 2, grid.z + 0.3), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(group, true).find((h) => !skip.has(h.object.name));
    expect(hit, 'something under the bars').toBeTruthy();
    expect(barTop - hit.point.y).toBeGreaterThanOrEqual(0.3);
    // And the ground's own surface there is a hole, so it is not drawn over the pit.
    const [hole] = terrainHeight.groundHoles?.(two) ?? [];
    expect(hole && grid.x > hole.minX && grid.x < hole.maxX && grid.z > hole.minZ && grid.z < hole.maxZ).toBe(true);
  });

  it('runs the bars to within 2 cm of each kerb, the kerbs\' inner faces the pit\'s side walls', async () => {
    const { group } = await build();
    const bars = boxOf(group.getObjectByName('gridBars'));
    const kerbs = [];
    group.traverse((o) => { if (o.name === 'gridKerb') kerbs.push(boxOf(o)); });
    expect(kerbs).toHaveLength(2);
    const [north, south] = kerbs.sort((a, b) => a.min.z - b.min.z);
    expect(north.max.z).toBeCloseTo(grid.minZ, 3);
    expect(south.min.z).toBeCloseTo(grid.maxZ, 3);
    expect(bars.min.z - north.max.z).toBeGreaterThanOrEqual(0);
    expect(bars.min.z - north.max.z).toBeLessThanOrEqual(0.02);
    expect(south.min.z - bars.max.z).toBeGreaterThanOrEqual(0);
    expect(south.min.z - bars.max.z).toBeLessThanOrEqual(0.02);
  });

  it('keeps the grid\'s colliders, and the ground\'s height round it and under it, as they were: nothing drops into the pit', async () => {
    const { boxes } = await build();
    expect(boxes.map((b) => b.map((v) => +v.toFixed(4)))).toMatchInlineSnapshot(`
      [
        [
          365,
          -17.136,
          -24.04,
          0.12,
          0.65,
          0.53,
        ],
        [
          365,
          -17.0607,
          -15.83,
          0.12,
          0.65,
          0.66,
        ],
      ]
    `);
    // The height everything stands on, every 10 cm over 40 m round the grid, its deck included, is main's: the pit is cut in the drawn ground alone.
    let h = 2166136261;
    for (let x = grid.x - 20; x <= grid.x + 20; x += 0.1) {
      for (let z = grid.z - 20; z <= grid.z + 20; z += 0.1) h = Math.imul(h ^ Math.round(heights.heightAt(x, z) * 1e4), 16777619) >>> 0;
    }
    expect(h.toString(16)).toMatchInlineSnapshot(`"e83b8b25"`);
  });
});
