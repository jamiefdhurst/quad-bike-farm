import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork, filletDistance, dashes } from '../src/world/roads.ts';
import { giveWayMarks, buildRoadMesh, joiningGiveWays, edgePatch } from '../src/world/roadMesh.ts';
import { mouthPiece } from '../src/world/tarmacTracks.ts';
import { groundRoadPlan } from '../src/world/groundTexture.ts';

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
    for (const m of marks) expect(m.len).toBeCloseTo(0.2, 5); // 0.2 m deep, as the real ones: 0.3 m read as near-squares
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

  it("patches the lane's edge across the whole mouth, short of the give-way line, in the lane's own carriageway", () => {
    const [j] = joiningGiveWays(net, 'lane');
    const points = net.pointsAlong('lane', { step: 1 });
    expect(j.mouth).toBeTruthy();
    // From one corner's outer end to the other's, along the lane's west edge (the side the drive opens on).
    const [a, b] = edgePatch(lane.halfWidth, j.mouth.side);
    const p = points[j.mouth.from];
    const outX = p.x - p.tz * (j.mouth.side > 0 ? b : a);
    // Its outer edge lies over a corner at both ends, so no square end of it stands out over the verge, and it reaches most of the way along each.
    for (const k of [j.mouth.from, j.mouth.to]) expect(Math.min(...drive.fillets.map((f) => filletDistance(f, outX, points[k].z)))).toBeLessThan(0);
    expect(points[j.mouth.to].z - points[j.mouth.from].z).toBeGreaterThan(2 * drive.halfWidth + 2 * 8);
    expect(outX).toBeLessThan(end.x - lane.halfWidth); // out over the drive's paint
    const rows = giveWayMarks(drive, drive.samples).map((m) => end.x - (drive.length - m.s) + m.len / 2);
    expect(outX).toBeGreaterThan(Math.max(...rows) + 0.1); // and clear of its give-way line
  });

  it("carries the drive's tarmac layer over both corners of its bellmouth, and none of it under the postbox or the bin stand", () => {
    const plan = groundRoadPlan(drive, { tarmacAt: () => 1 });
    const F = LAYOUT.laneFittings;
    const keepOff = [{ ...F.postbox, r: 0.5 }, { ...F.binStand, r: 0.9 }];
    const piece = mouthPiece(drive, plan, keepOff);
    const near = (x, z) => piece.points.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.36);
    // Inside each corner, away from what it keeps off, it carries the whole layer; the strip keeps none of its outer edge there.
    for (const f of drive.fillets) {
      const [x, z] = [f.x + f.ux * 3, f.z + f.vz * 1.5];
      expect(Math.max(...near(x, z).map((p) => p.fade))).toBeCloseTo(1, 5);
      expect(piece.keep(drive.length - 6, drive.halfWidth + 0.9)).toBe(0);
    }
    // Back up the drive, the strip is all its own.
    expect(piece.keep(drive.length - 20, drive.halfWidth + 0.9)).toBe(1);
    for (const k of keepOff) for (const p of piece.points) if (Math.hypot(p.x - k.x, p.z - k.z) <= k.r) expect(p.fade).toBe(0);
    expect(piece.tris.length % 3).toBe(0);
    expect(Math.max(...piece.tris)).toBeLessThan(piece.points.length);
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
