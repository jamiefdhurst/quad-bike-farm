import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { junctionBreaks } from '../src/world/aRoadFittings.ts';

// Two faults #1531 found at the street's mouth and left, as they are the A-road's: grass-coloured specks along its edge across both side roads' mouths, from
// its texture's crumbled edge, and its east edge line missing.

describe("the A-road's edges at the junctions (#1532)", () => {
  const net = roadNetwork(LAYOUT);
  const aRoad = net.road('aRoad');
  const lay = () => buildRoadMesh({ scene: new THREE.Scene(), road: { ...aRoad, edgeBreaks: junctionBreaks(net, aRoad) }, points: net.pointsAlong('aRoad', { step: 1 }), heights: { heightAt: () => 0 }, texture: new THREE.Texture() });
  const meshes = lay();

  it('draws the edge line down both sides facing up: the east one faced the ground and was never seen', () => {
    const sides = { east: 0, west: 0 };
    for (const m of meshes.filter((q) => !q.material.map)) {
      const [pos, normal] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('normal')];
      for (let i = 0; i < pos.count; i += 1) {
        expect(normal.getY(i)).toBeGreaterThan(0.9);
        const at = net.placeOn('aRoad', pos.getX(i), pos.getZ(i));
        if (Math.abs(at.d - (aRoad.halfWidth - 0.25)) > 0.1) continue;
        const p = net.pointAt('aRoad', at.s);
        sides[(pos.getX(i) - p.x) * p.tz - (pos.getZ(i) - p.z) * p.tx > 0 ? 'east' : 'west']++;
      }
    }
    expect(sides.east).toBeGreaterThan(1000);
    expect(sides.west).toBeGreaterThan(1000);
  });
});
