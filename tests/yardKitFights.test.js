// #1358's recheck: no two faces fight on the models it brought to detail that are built from boxes and planks and had no coplanar check of their
// own (.claude/rules/looks.md, "Checked by a test"): the cottages' garden shed, the pub extension's dressing, the feed bin, the electric fence,
// the hose's reel and the forged hook. The toolbox, the fuel tank and the brushwood are held by their own tests already.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
});

// Labels, signs and plates sit a millimetre off their faces on purpose, drawn over with a polygon offset: left out, as the helper says.
const decal = (o) => /Plate|Badge|Label|label|plate|sign|Sign|decal/.test(o.name);
const fights = (model, hidden = () => false) => coplanarOverlaps(model, { gap: 0.001, minArea: 2e-5, textured: true, skip: decal })
  .filter((f) => !hidden(f))
  .map((f) => `${f.a} / ${f.b} at ${f.at.map((v) => v.toFixed(3))} ${f.axis}${f.dir} ${f.area.toExponential(1)}`);
const ground = { heightAt: () => 0.3 };
const world = { ...ground, groundHeightAt: ground.heightAt, layout: LAYOUT };
const at = { position: new THREE.Vector3(2, 0, -3), yaw: 0.4 };

/** A village frame at the origin with the village's materials, for building one of its pieces on its own. */
async function villageFrame() {
  const { Frame } = await import('../src/world/villageKit.ts');
  const { makeVillageMaterials } = await import('../src/world/villageMaterials.ts');
  const { mixed } = await import('../src/world/villageBuildings.ts');
  let s = 7;
  const random = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  const M = makeVillageMaterials(random, { doorColours: ['#7a1f2b'], renders: ['#ece5d0'] });
  const group = new THREE.Group();
  const f = new Frame({ group, x: 0, z: 0, yaw: 0, y0: 0, fixedBox: () => {} });
  return { f, M, m: mixed(M, { wall: M.renders['#ece5d0'], roof: M.slate, ridgeCap: M.slate }), group };
}

describe('no two faces fight on #1358\'s models', () => {
  it('the cottages\' garden shed', async () => {
    const { gardenShed } = await import('../src/world/villageBuildings.ts');
    const { f, M, group } = await villageFrame();
    gardenShed(f, M, 0, 0);
    expect(fights(group)).toEqual([]);
  });
  it('the pub\'s kitchen extension, its plinth, gutter, downpipe, window and back door', async () => {
    const { kitchenDressing } = await import('../src/world/villageBuildings.ts');
    const { f, M, m, group } = await villageFrame();
    kitchenDressing(f, m, M, -4);
    // The kit's window is built against the wall's face, its backs facing into the wall at -7 where the wall itself hides them (it isn't built here).
    const againstWall = (fight) => fight.axis === 2 && fight.dir === 1 && Math.abs(fight.at[2] + 7) < 0.002;
    expect(fights(group, againstWall)).toEqual([]);
  });
  it('the feed bin', async () => {
    const { FeedBin } = await import('../src/items/feedBucket.ts');
    expect(fights(new FeedBin({ scene: new THREE.Scene(), world, ...at }).model)).toEqual([]);
  });
  it('the hose\'s reel and its gun', async () => {
    const { Hose } = await import('../src/items/hose.ts');
    const hose = new Hose({ scene: new THREE.Scene(), world, ...at, random: () => 0.5 });
    expect(fights(hose.reel)).toEqual([]);
    expect(fights(hose.nozzle)).toEqual([]);
  });
  it('the forged hook', async () => {
    const { forgedHook } = await import('../src/vehicle/detail/linkChain.ts');
    const paint = new THREE.MeshStandardMaterial();
    expect(fights(forgedHook({ paint, steel: new THREE.MeshStandardMaterial() }))).toEqual([]);
  });
  it('the electric fence', async () => {
    const { buildElectricFence } = await import('../src/world/electricFenceBuild.ts');
    const scene = new THREE.Scene();
    buildElectricFence({ scene, layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)) });
    expect(fights(scene)).toEqual([]);
  });
});
