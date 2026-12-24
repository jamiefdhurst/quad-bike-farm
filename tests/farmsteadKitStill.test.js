import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildGardenWall } from '../src/world/farmsteadProps.ts';
import { buildYardGates, buildYardFurniture, buildStackyardKit } from '../src/world/yardKit.ts';
import { buildYardLights } from '../src/world/yardLights.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The farmstead's kit stands where it stood (#1227). Its five builders work their places out in yardPlaces.ts, which the placement list reads, and
// each draws its random numbers in the order it did; these are the numbers main built before that move: every collider, and every mesh's vertices,
// matrix and instances (with the lights and where they aim), built on the farm's ground from each builder's own stream as buildProps runs it. A
// change that moves anything of theirs, or draws one number more or less before something it places, changes a hash here.

// Built on the ground as it lay before the yard's slab was laid as a shelf (#1404), so it still pins where the kit stands on the land: the shelf
// moves everything on and round the yard up or down with it, which tests/yardSlab.test.js checks.
// → Jamie agreed: "Agree to all" (24 December 2026), to this test being built on the old ground, with new hashes only for the yard's gutter.
const heights = createTerrainHeight({ ...LAYOUT, farmstead: { ...LAYOUT.farmstead, slab: null } }, new Track(LAYOUT.trackPoints));
const BUILDERS = { buildGardenWall, buildYardGates, buildYardFurniture, buildStackyardKit, buildYardLights };

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const fixed = (list, dp) => Array.from(list, (v) => (Math.abs(v) < 0.5 * 10 ** -dp ? 0 : v).toFixed(dp)).join(',');

/** What one builder stands on `layout`: its colliders' count and hash, a hash of everything it drew in the order it was made, and its weeds' spots. */
function built(name, layout = LAYOUT) {
  const scene = new THREE.Scene();
  const boxes = [];
  BUILDERS[name]({ scene, layout, heights, fixedBox: (...a) => boxes.push(a), random: streamFor(name), drawDistance: null });
  scene.updateMatrixWorld(true);
  const drawn = [];
  const weeds = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      drawn.push(`${o.name}|${fixed(o.matrixWorld.elements, 4)}|${fixed(o.geometry.getAttribute('position').array, 3)}`);
      if (o.isInstancedMesh) drawn.push(`${o.count}|${fixed(o.instanceMatrix.array.slice(0, o.count * 16), 4)}`);
      const m = o.isInstancedMesh ? o.instanceMatrix.array : [];
      for (let i = 0; i < (o.isInstancedMesh ? o.count : 0); i++) weeds.push([m[i * 16 + 12], m[i * 16 + 14], Math.hypot(m[i * 16], m[i * 16 + 1], m[i * 16 + 2])]); // x, z, scale
    }
    if (o.isLight) drawn.push(`light|${fixed(o.position.toArray(), 4)}|${o.target ? fixed(o.target.position.toArray(), 4) : ''}`);
  });
  return { colliders: boxes.length, colliderHash: hash(boxes.map((b) => fixed(b, 5)).join(';')), drawnHash: hash(drawn.join(';')), weeds };
}
const pinned = ({ weeds: _, ...rest }) => rest;

/** Main's, before #1227. */
const BEFORE = {
  buildGardenWall: { colliders: 95, colliderHash: 'cef54c67', drawnHash: '2859e436' },
  // Drawn again with the leaves taken off for the working gates (#1419: "Delete the old leaves from `buildYardGates`, keeping the posts, caps and
  // footings"), the posts' colliders still main's. → Jamie agreed: "OK sure" (24 December 2026), to re-recording a drawn hash when the issue rebuilds
  // that builder's pieces, its colliders and colliderHash exactly the same.
  buildYardGates: { colliders: 6, colliderHash: '3895ec50', drawnHash: 'c2a6bc60' },
  // The drawn hash is new for the yard's gutter and the gully's grate set flush over its end (#1404); its colliders are main's.
  // → Jamie agreed: "Agree to all" (24 December 2026), to new hashes only for the gutter.
  // Drawn again for the barn wall's gear rebuilt (#1405), its colliders still main's. → Jamie agreed: "OK sure" (24 December 2026), to re-recording a
  // drawn hash when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same.
  // #1422 grew its weeds from the nature kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned
  // drawn hash may be re-recorded when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same).
  buildYardFurniture: { colliders: 2, colliderHash: 'b161d4af', drawnHash: '6edab0e7' },
  // Drawn again for the spare bale spike on its stand in place of the plate, post and cone (#1420, "In `buildStackyardKit`, stand a spare spike"), and its
  // collider (the fourth) fitted to the spare and set on the ground under it: the other three are main's, box for box. → Jamie agreed: "OK sure" (24
  // December 2026), to re-recording a drawn hash when the issue rebuilds that builder's pieces; the spike's collider changes only as the issue removes it.
  buildStackyardKit: { colliders: 4, colliderHash: 'cbb3fe87', drawnHash: 'a645f8ad' },
  // Drawn again for the pole's floodlight clamped to its top (#1405), its collider main's. → Jamie agreed: "OK sure" (24 December 2026), as above.
  buildYardLights: { colliders: 1, colliderHash: '6a85cc0a', drawnHash: '1bbc8c99' },
};
/**
 * The yard's furniture with the nettles at its gateposts kept out of the farmstead's kept-clear rectangles (#1227): its colliders are main's, and
 * built on a farm with none kept clear it draws all of main's, so the nettles that moved are the only change.
 */
// #1422 grew its weeds from the nature kit: drawn re-recorded, colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned
// drawn hash may be re-recorded when the issue rebuilds that builder's pieces, its colliders and colliderHash exactly the same).
const NETTLES_KEPT_OUT = { colliders: 2, colliderHash: 'b161d4af', drawnHash: 'cf3607f9' }; // drawn: the gutter (#1404) and the barn wall's gear (#1405), as above
const noneKeptClear = { ...LAYOUT, farmstead: { ...LAYOUT.farmstead, keptClear: [] } };

describe("the farmstead's kit stands where it stood (#1227)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(BUILDERS))('%s: every collider and everything drawn as main built it', (name) => {
    const now = pinned(built(name, name === 'buildYardFurniture' ? noneKeptClear : LAYOUT));
    if (process.env.FARMSTEAD_KIT_HASHES) console.log(`${name}: ${JSON.stringify(now)}`);
    expect(now).toEqual(BEFORE[name]);
  });

  it('moves only the nettles at Home Ground\'s gate whose card could reach the scrap corner (two did), out of it, by less than 30 cm', () => {
    const now = built('buildYardFurniture');
    if (process.env.FARMSTEAD_KIT_HASHES) console.log(`buildYardFurniture on the farm: ${JSON.stringify(pinned(now))}`);
    expect(pinned(now)).toEqual(NETTLES_KEPT_OUT);
    const was = built('buildYardFurniture', noneKeptClear).weeds;
    expect(now.weeds).toHaveLength(was.length);
    const moved = now.weeds.map((w, i) => [w, was[i]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]);
    expect(moved).toHaveLength(3); // the third was 3.5 cm short of it at its scale; a spot is moved by the largest a card can be, as its scale is drawn after
    const scrap = LAYOUT.farmstead.keptClear.find((k) => k.name === 'scrap corner');
    const reach = (x, s) => x + 0.225 * s - scrap.minX; // how far a card's half-width at its scale reaches past the corner's west edge
    expect(moved.filter(([, [x0, , s]]) => reach(x0, s) > 0.05), 'the nettles that reached into the scrap corner').toHaveLength(2);
    for (const [[x, z, s], [x0, z0]] of moved) {
      expect(Math.hypot(x - x0, z - z0)).toBeLessThan(0.3);
      expect(z).toBeLessThan(scrap.maxZ); // beside the corner, not past its end
      expect(reach(x, s)).toBeLessThanOrEqual(0);
    }
  });
});
