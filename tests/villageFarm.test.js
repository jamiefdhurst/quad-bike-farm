import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.js';
import { createTerrainHeight } from '../src/world/terrainHeight.js';
import { Track } from '../src/world/track.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The small farm on the lane's approach (#819), as built: what testing #1204 found flickering.
describe('the small farm\'s yard wall', () => {
  let found;
  let yard;
  let ground;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.js');
    const scene = new THREE.Scene();
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
    yard = LAYOUT.village.approach.farm.yard;
    ground = heights.heightAt((yard.minX + yard.maxX) / 2, (yard.minZ + yard.maxZ) / 2);
    found = coplanarOverlaps(scene.children.find((o) => o.name === 'villageApproach'), { textured: true });
  }, 60000);

  it('has no copings in one plane at its corners', () => {
    const corners = [[yard.minX, yard.minZ], [yard.maxX, yard.minZ], [yard.minX, yard.maxZ], [yard.maxX, yard.maxZ]];
    // Above the ground only: the wall's buried feet overlap where nobody sees them.
    const seen = found.filter((f) => f.at[1] > ground && corners.some(([x, z]) => Math.hypot(f.at[0] - x, f.at[2] - z) < 1.5));
    expect(seen).toEqual([]);
  });
});
