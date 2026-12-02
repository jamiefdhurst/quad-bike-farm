import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.js';
import { createTerrainHeight } from '../src/world/terrainHeight.js';
import { Track } from '../src/world/track.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { Frame, dormer, porch, bayWindow, crossGable } from '../src/world/villageKit.js';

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

// The lane's houses, found testing #1204: the thatched house's dormer face flush with its cheeks, the gabled house's porch slopes ending in one plane,
// and its bay window's panes sunk into the stone base. Each built on its own, so nothing else's faces get in the way.
describe('the village kit\'s dormer, porch and bay window', () => {
  const mat = (color) => new THREE.MeshStandardMaterial({ color });
  const m = { wall: mat(0x998877), roof: mat(0x554433), glass: mat(0x223344), glow: mat(0x223344), paint: mat(0xeeeeee), fascia: mat(0x333333), stone: mat(0xaaaaaa),
    lead: mat(0x555566), timber: mat(0x664422) };
  const up = (o) => !(o.axis === 1 && o.dir < 0); // an underside is in the roof or the ground on a house, where nobody sees it
  const frame = () => { const group = new THREE.Group(); return { group, f: new Frame({ group, x: 0, z: 0, yaw: 0, y0: 0, fixedBox: () => {} }) }; };
  it('builds a dormer with nothing in one plane', () => {
    const { group, f } = frame();
    const b = { halfX: 4.4, halfZ: 3.6, wallHeight: 4, ridge: 7.2 };
    const over = b.halfZ + 0.6;
    const drop = (b.ridge - b.wallHeight) * (over / b.halfZ);
    dormer(f, m, { x: 0, b, roofInfo: { over, drop, pitch: Math.atan2(drop, over), thick: 0.3 }, roofMat: m.roof });
    expect(coplanarOverlaps(group).filter(up).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
  // Each roof's ridge goes into the main roof's slope at its back end: they stood proud of it, or ended in the air (found testing #1204).
  const mainTop = (b, info, zz) => b.ridge + info.thick / Math.cos(info.pitch) - (info.drop / info.over) * zz;
  const roofOf = (b, thick, eave) => {
    const over = b.halfZ + eave;
    const drop = (b.ridge - b.wallHeight) * (over / b.halfZ);
    return { over, drop, pitch: Math.atan2(drop, over), thick };
  };
  const ridgeBuried = (group, b, info, test) => {
    const ridge = group.children.filter(test).at(-1);
    const box = new THREE.Box3().setFromObject(ridge);
    return box.max.y < mainTop(b, info, box.min.z);
  };
  for (const [name, b, thick, eave] of [['thatched cottage', { halfX: 4.4, halfZ: 3.6, wallHeight: 4, ridge: 7.2 }, 0.3, 0.6],
    ['farmhouse', { halfX: 6.5, halfZ: 4.2, wallHeight: 5, ridge: 7.6 }, 0.1, 0.4]]) {
    it(`sinks a dormer's roof into the ${name}'s slope`, () => {
      const { group, f } = frame();
      const info = roofOf(b, thick, eave);
      dormer(f, m, { x: 0, b, roofInfo: info, roofMat: m.roof });
      expect(ridgeBuried(group, b, info, (o) => o.material === m.fascia)).toBe(true);
    });
  }
  it('sinks a cross-gable\'s roof into the main slope', () => {
    const { group, f } = frame();
    const b = { halfX: 5.5, halfZ: 4.2, wallHeight: 5, ridge: 7.8 };
    const info = roofOf(b, 0.1, 0.4);
    crossGable(f, m, { x: 0, w: 3.8, projection: 1.1, wallZ: b.halfZ, wallHeight: b.wallHeight, ridge: b.wallHeight + 1.7, roofMat: m.roof, mainRidge: b.ridge, roofInfo: info });
    expect(ridgeBuried(group, b, info, (o) => o.material === m.roof && Math.abs(o.rotation.z - Math.PI / 4) < 1e-6)).toBe(true);
  });
  it('builds a porch with nothing in one plane', () => {
    const { group, f } = frame();
    porch(f, m, { x: 0, wallZ: 0, face: 1, roofMat: m.roof });
    // Behind z 0 is inside the house's wall.
    expect(coplanarOverlaps(group).filter(up).filter((o) => o.at[2] > 0).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
  it('builds a bay window whose panes sit on its base, not in it', () => {
    const { group, f } = frame();
    bayWindow(f, m, { x: 0, w: 2.6, depth: 0.55, h: 1.5, base: 0.7, wallZ: 0 });
    // On the stone base's top, where the panes' bottom rails sat.
    expect(coplanarOverlaps(group).filter(up).filter((o) => o.axis === 1 && Math.abs(o.at[1] - 0.7) < 0.01).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
});
