import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';

import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';

// The village's bridge (#688): the lane over the brook on the new farm, a stone parapet each side of the road with its piers, and an arched headwall at each end of the span.
const two = LAYOUT;
const lane = two.publicLane;

async function build() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildBrookCulvert } = await import('../src/world/brookProps.ts');
  const heights = createTerrainHeight(two, new Track(two.trackPoints));
  const scene = new THREE.Scene();
  const boxes = [];
  buildBrookCulvert({ layout: two, scene, heights, fixedBox: (x, y, z, hx, hy, hz) => boxes.push({ x, y, z, hx, hy, hz }), random: () => 0.5 });
  return { group: scene.getObjectByName('laneBridge'), boxes, heights };
}

describe('the lane\'s bridge over the brook', () => {
  it('is built on the new farm as a group of its own, and today\'s farm keeps its culvert', async () => {
    const { group } = await build();
    expect(group).toBeTruthy();
    expect(group.children.length).toBeGreaterThanOrEqual(3); // merged to a mesh a material
  });

  it('has a stone parapet along each side of the road, solid, with the carriageway between them open', async () => {
    const { boxes } = await build();
    const parapets = boxes.filter((b) => b.hz > 4);
    expect(parapets).toHaveLength(2);
    for (const p of parapets) {
      expect(Math.abs(p.x - lane.x)).toBeGreaterThan(lane.halfWidth + 0.2); // clear of the tarmac
      expect(Math.abs(p.x - lane.x)).toBeLessThan(lane.halfWidth + 1);
    }
    // Nothing solid across the road itself, so you ride over it.
    for (const b of boxes) expect(b.x - b.hx >= lane.x + lane.halfWidth || b.x + b.hx <= lane.x - lane.halfWidth, `box at ${b.x}`).toBe(true);
  });

  it('is one wall a side, headwall, arch and parapet in one: one collider each, from the brook\'s bed to over its coping (#1724)', async () => {
    const { boxes, heights } = await build();
    expect(boxes).toHaveLength(2);
    expect(boxes.map((b) => Math.sign(b.x - lane.x)).sort()).toEqual([-1, 1]);
    const road = heights.heightAt(lane.x, heights.brook.zAt(lane.x));
    for (const b of boxes) {
      expect(b.y - b.hy).toBeLessThan(heights.brook.levelAt(b.x) - 0.3);
      expect(b.y + b.hy).toBeGreaterThan(road + 1);
    }
  });

  it('has nothing painted dark or unlit in place of its arch (#1724)', async () => {
    const { group } = await build();
    group.traverse((o) => {
      if (!o.isMesh) return;
      expect(o.material.type, o.name).not.toBe('MeshBasicMaterial');
      const c = o.geometry.getAttribute('color');
      let most = 0;
      for (let i = 0; i < c.count; i++) most = Math.max(most, c.getX(i), c.getY(i), c.getZ(i));
      expect(most * Math.max(o.material.color.r, o.material.color.g, o.material.color.b), o.name).toBeGreaterThan(0.3);
    });
  });

  it('lets you see through it from bank to bank, and stops a line of sight above and beside the arch (#1724)', async () => {
    const { group, heights } = await build();
    const span = heights.brook.span();
    group.updateMatrixWorld(true);
    group.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; });
    const through = (dz, y) => {
      const from = new THREE.Vector3(span.x - 6, y, span.z + dz - 6 * span.slope);
      const dir = new THREE.Vector3(1, 0, span.slope).normalize();
      return new THREE.Raycaster(from, dir, 0, 12 * Math.hypot(1, span.slope)).intersectObject(group, true).length;
    };
    for (const dz of [-1, -0.5, 0, 0.5, 1]) expect(through(dz, span.spring + 0.15), `across ${dz}`).toBe(0);
    for (const dz of [-0.5, 0, 0.5]) expect(through(dz, span.crown - 0.2), `under the crown, ${dz}`).toBe(0);
    expect(through(0, span.crown + 0.12)).toBeGreaterThan(0);
    expect(through(2, span.spring + 0.3)).toBeGreaterThan(0);
  });

  it('stands its walls on the ground at both ends and off the tarmac, and is light enough for the village\'s budget (#1724)', async () => {
    const { group } = await build();
    let triangles = 0;
    group.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3; });
    expect(triangles).toBeLessThan(20000);
    const p = group.getObjectByName('bridgeStones').geometry.getAttribute('position');
    const road = createTerrainHeight(two, new Track(two.trackPoints)).heightAt;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - lane.x) < lane.halfWidth) expect(p.getY(i), `over the road at ${p.getX(i)}, ${p.getZ(i)}`).toBeLessThan(road(p.getX(i), p.getZ(i)) - 0.1);
  });

  it('has a scene looking into the arch (#1724)', async () => {
    const { SCENES } = await import('../src/debug/scenes.ts');
    expect(SCENES.map((s) => s.id)).toContain('laneBridge');
  });

  it('has no two faces on one plane, which flicker as alpha fighting', async () => {
    const { group } = await build();
    group.position.set(0, 0, 0);
    const fights = coplanarOverlaps(group, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
});
