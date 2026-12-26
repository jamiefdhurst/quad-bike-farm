import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, GIVE_WAY_CLEAR } from '../src/world/layout.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { mouthKerbs } from '../src/world/roadMouth.ts';
import { junctionBreaks, junctionMouths, A_ROAD_PATCH } from '../src/world/aRoadFittings.ts';

// Two faults #1531 found at the street's mouth and left, as they are the A-road's: grass-coloured specks along its edge across both side roads' mouths, from
// its texture's crumbled edge, and its east edge line missing.

describe("the A-road's edges at the junctions (#1532)", () => {
  const net = roadNetwork(LAYOUT);
  const aRoad = net.road('aRoad');
  const mouths = junctionMouths(net, aRoad).map((m) => ({ ...m, reach: A_ROAD_PATCH }));
  const edgeBreaks = junctionBreaks(net, aRoad).map((b) => ({ ...b, across: mouths.find((m) => m.from < b.s && m.to > b.s)?.side }));
  const lay = (extra) => buildRoadMesh({ scene: new THREE.Scene(), road: { ...aRoad, edgeBreaks }, points: net.pointsAlong('aRoad', { step: 1 }), heights: { heightAt: () => 0 }, texture: new THREE.Texture(), ...extra });
  const meshes = lay({ mouths });

  it('draws the edge line down both sides facing up: the east one faced the ground and was never seen, and only a side road\'s own side breaks', () => {
    const sides = { east: 0, west: 0 };
    const opposite = { east: 0, west: 0 }; // at the two mouths, where only the side they open on stops
    for (const m of meshes.filter((q) => !q.material.map)) {
      const [pos, normal] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('normal')];
      for (let i = 0; i < pos.count; i += 1) {
        expect(normal.getY(i)).toBeGreaterThan(0.9);
        const at = net.placeOn('aRoad', pos.getX(i), pos.getZ(i));
        if (Math.abs(at.d - (aRoad.halfWidth - 0.25)) > 0.1) continue;
        const p = net.pointAt('aRoad', at.s);
        const side = (pos.getX(i) - p.x) * p.tz - (pos.getZ(i) - p.z) * p.tx > 0 ? 'east' : 'west';
        sides[side]++;
        if (edgeBreaks.some((b) => Math.abs(at.s - b.s) < 4)) opposite[side]++;
      }
    }
    expect(sides.east).toBeGreaterThan(1000);
    expect(sides.west).toBeGreaterThan(1000);
    expect(opposite.west).toBe(0);
    expect(opposite.east).toBeGreaterThan(20);
  });

  it('covers its crumbled edge right across both side roads\' mouths with its own plain tarmac, short of their give-way paint, in the carriageway\'s own mesh', () => {
    expect(mouths).toHaveLength(2);
    expect(meshes).toHaveLength(lay({}).length);
    const g = meshes[0].geometry;
    const [pos, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
    for (const id of ['lane', 'streetEnd']) {
      const { mouth } = net.road(id);
      const middle = net.placeOn('aRoad', mouth.x, mouth.z).s;
      const patch = [];
      for (let i = 0; i < pos.count; i++) {
        const at = net.placeOn('aRoad', pos.getX(i), pos.getZ(i));
        const out = at.d - aRoad.halfWidth;
        if (Math.abs(pos.getY(i) - ((aRoad.lift ?? 0.07) + 0.004)) < 0.012 && uv.getX(i) > 0.02 && uv.getX(i) < 0.98 && out > -0.17 && Math.abs(at.s - middle) < 12) patch.push({ s: at.s, out });
      }
      const outer = patch.filter((p) => p.out > 0);
      expect(Math.max(...patch.map((p) => p.out)), id).toBeLessThan(GIVE_WAY_CLEAR);
      // Past where both corners' kerbs end, or a sliver of the crumbled edge shows beside the last stone.
      const kerbs = mouthKerbs(mouth).flatMap((k) => k.stations.flatMap(({ front, back }) => [front, back])).map((q) => net.placeOn('aRoad', q.x, q.z).s);
      expect(Math.max(...outer.map((p) => p.s)), id).toBeGreaterThan(Math.max(...kerbs) + 0.3);
      expect(Math.min(...outer.map((p) => p.s)), id).toBeLessThan(Math.min(...kerbs) - 0.3);
    }
  });
});
