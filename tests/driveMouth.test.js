import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork, filletDistance, dashes } from '../src/world/roads.ts';
import { giveWayMarks, buildRoadMesh, joiningGiveWays } from '../src/world/roadMesh.ts';

// The drive's mouth on the lane (#1475): one tarmac from the drive under the lane's edge, a give-way line across the drive, and the lane's
// dashed centre line running past it.
const net = roadNetwork(LAYOUT);
const drive = net.road('farm');
const lane = net.road('lane');
const end = drive.samples[drive.samples.length - 1];

describe("the drive's mouth on the lane", () => {
  it('has a give-way line at its lane end, a double row of 0.6 m dashes with 0.3 m gaps, set back clear of the lane', () => {
    expect(drive.markings.giveWay).toBe('end');
    expect(drive.markings.triangle).toBe(false); // a private drive's mouth: the line, no triangle
    const marks = giveWayMarks(drive, drive.samples);
    const rows = [...new Set(marks.map((m) => Math.round((drive.length - m.s) * 100) / 100))].sort((a, b) => a - b);
    expect(rows).toHaveLength(2);
    // Each row's near edge is behind the lane's edge (and its soft edge), within a metre and a half of it.
    for (const r of rows) {
      expect(r - 0.15).toBeGreaterThan(lane.halfWidth + 0.15);
      expect(r).toBeLessThan(lane.halfWidth + 1.5);
    }
    const row = marks.filter((m) => Math.abs(drive.length - m.s - rows[0]) < 0.01).sort((a, b) => a.a - b.a);
    expect(row.length).toBeGreaterThanOrEqual(6);
    for (const m of row) expect(m.b - m.a).toBeCloseTo(0.6, 5);
    for (let i = 1; i < row.length; i++) expect(row[i].a - row[i - 1].b).toBeCloseTo(0.3, 5);
    // Across the drive and inside its edges.
    expect(row[0].a).toBeGreaterThanOrEqual(-drive.halfWidth);
    expect(row[row.length - 1].b).toBeLessThanOrEqual(drive.halfWidth);
  });

  it('reads as tarmac, not grass, at every point across the mouth: the drive under the lane, its bellmouth and the lane', () => {
    const grassy = [];
    for (let back = 0; back <= 11; back += 0.05) {
      for (let across = -16; across <= 16; across += 0.05) {
        const x = end.x - back;
        const z = end.z + across;
        const inDrive = Math.abs(across) <= drive.halfWidth;
        const inLane = back <= lane.halfWidth - 0.2;
        const inFillet = drive.fillets.some((f) => filletDistance(f, x, z) < -0.2);
        if (!inDrive && !inLane && !inFillet) continue;
        const s = net.surfaceAt(x, z);
        if (!s || s.surface !== 'tarmac' || s.t < 1) grassy.push(`${back.toFixed(2)} back, ${across.toFixed(2)} across: ${s ? s.t.toFixed(2) : 'none'}`);
      }
    }
    expect(grassy.slice(0, 10), `${grassy.length} points with grass in them`).toEqual([]);
  });

  it("is passed by the lane's dashed centre line for 15 m each way", () => {
    const n = net.nearest(end.x, end.z);
    expect(n.road.id).toBe('lane');
    const s = n.s;
    const [on, off] = lane.dash ?? [3, 6];
    const centre = dashes({ on, off, from: lane.bellmouth ? lane.bellmouth.length : 0, to: lane.length });
    expect(lane.markings.centre).toBe('dashed');
    expect(centre.filter((d) => d.s > s - 15 && d.s < s).length).toBeGreaterThanOrEqual(1);
    expect(centre.filter((d) => d.s > s && d.s < s + 15).length).toBeGreaterThanOrEqual(1);
  });

  it("draws the drive's line in the lane's own give-way mesh, so it costs no draw call", () => {
    const heights = { heightAt: () => 0 };
    const texture = new THREE.Texture();
    const points = net.pointsAlong('lane', { step: 1 });
    const alone = buildRoadMesh({ scene: new THREE.Object3D(), road: lane, points, heights, texture });
    const joining = joiningGiveWays(net, 'lane');
    expect(joining.map((j) => j.road.id)).toEqual(['farm']);
    const joined = buildRoadMesh({ scene: new THREE.Object3D(), road: lane, points, heights, texture, joining });
    expect(joined.length).toBe(alone.length);
    // Some mesh now has vertices across the drive's mouth.
    const near = joined.some((m) => {
      const p = m.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - (end.x - 3)) < 1 && Math.abs(p.getZ(i) - end.z) < drive.halfWidth) return true;
      return false;
    });
    expect(near).toBe(true);
  });
});
