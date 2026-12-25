import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import * as THREE from 'three';
import { layHedge, endGaps, hedgeEndPieces, endPiecePlace, hedgeEndSlice, sliceTriangles } from '../src/world/hedgeLay.ts';
import { leafReach } from '../src/world/hedgeSolid.ts';
import { gridWings, WING_POST_HALF } from '../src/world/driveProps.ts';
import { glbModel } from './helpers/hedgeModels.js';

// The field gate beside the drive's cattle grid (#1476): the hedge keeps out of its gap and its leaves' swing, and the grid's south wing runs on to
// its hinge post. Laid as props.ts lays the hedges, with the gaps of the line that runs on from each end (`endGaps`).

const hedge = glbModel('hedge');
const blockReach = leafReach(hedge.root, hedge.size);
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const fields = createFields(LAYOUT);
const b = LAYOUT.road.bypass;
const POST_HALF = 0.15; // the gate's square posts are 0.3 m (props.ts `buildSteelGate`)
const leafW = b.width / 2 - 0.05;
// The gate's gap, posts and all, and the quarter it swings through into the drive (its swing is -1, west), with a hand's room round it.
const box = { minX: b.x - leafW - 0.1, maxX: b.x + POST_HALF, minZ: b.z - b.width / 2 - 2 * POST_HALF, maxZ: b.z + b.width / 2 + 2 * POST_HALF };
const near = (h) => [0, h.length].some((s) => Math.hypot(h.x1 + h.dx * s - b.x, h.z1 + h.dz * s - b.z) < 30);
const lines = fields.hedges.filter(near);
const laid = lines.map((h) => layHedge(h, { T: LAYOUT.hedgeThickness, H: LAYOUT.hedgeHeight, heightAt: () => 0, random: seeded(1476), blockReach, ends: endGaps(h, fields.hedges) }));

describe('the field gate by the cattle grid', () => {
  it('has no hedge block reaching into its gap or its swing', () => {
    let blocks = 0;
    for (const lay of laid) {
      for (const k of lay.blocks) {
        const r = blockReach * k.width;
        const dx = Math.max(box.minX - k.x, 0, k.x - box.maxX);
        const dz = Math.max(box.minZ - k.z, 0, k.z - box.maxZ);
        if (Math.hypot(dx, dz) < 8) blocks++;
        expect(Math.hypot(dx, dz), `a block at (${k.x.toFixed(2)}, ${k.z.toFixed(2)}) reaching ${r.toFixed(2)} m`).toBeGreaterThanOrEqual(r);
      }
    }
    expect(blocks).toBeGreaterThan(2); // the hedge does come up to it
  });

  it('has no hedge box in its gap or its swing, and none thicker than a post between the gate and the grid', () => {
    for (const lay of laid) {
      for (const c of lay.colliders) {
        const clear = c.hx <= 0.15 || c.x + c.hx <= box.minX || c.x - c.hx >= box.maxX || c.z + c.hz <= box.minZ - 0.3 || c.z - c.hz >= box.maxZ;
        expect(clear, `a box from z ${(c.z - c.hz).toFixed(2)} to ${(c.z + c.hz).toFixed(2)}`).toBe(true);
      }
    }
  });

  it('has the south wing\'s end post within 0.2 m of its hinge post, and the hedge meeting its far post', () => {
    const wings = gridWings({ z: LAYOUT.road.z, width: 2 * LAYOUT.road.halfWidth, mouth: LAYOUT.road.grid.mouth, bypass: b });
    const south = wings.find((w) => w.side === Math.sign(b.z - LAYOUT.road.z));
    const hinge = b.z - Math.sign(b.z - LAYOUT.road.z) * (b.width / 2 + POST_HALF);
    expect(Math.abs(south.z1 - hinge)).toBeLessThanOrEqual(0.2);
    expect(Math.abs(south.z1 - hinge)).toBeGreaterThanOrEqual(POST_HALF + WING_POST_HALF - 0.05); // set into it a hand at most, not through it
    // The far post: the nearest leaves and box beyond it start within a hand of its face.
    const far = b.z + Math.sign(b.z - LAYOUT.road.z) * (b.width / 2 + 2 * POST_HALF);
    const boxes = laid.flatMap((l) => l.colliders).filter((c) => Math.abs(c.x - b.x) < 1 && c.z > b.z);
    const nearest = Math.min(...boxes.map((c) => c.z - c.hz));
    expect(nearest - far).toBeGreaterThanOrEqual(0);
    expect(nearest - far).toBeLessThan(0.1);
  });

  it('has the hedge\'s leaves up to its far post\'s face, so no slot shows the field between them from the lane', () => {
    const far = b.z + Math.sign(b.z - LAYOUT.road.z) * (b.width / 2 + 2 * POST_HALF);
    const leaves = laid.flatMap((l) => l.blocks).filter((k) => Math.abs(k.x - b.x) < 1 && k.z > b.z).map((k) => k.z - blockReach * k.width);
    const nearest = Math.min(...leaves);
    expect(nearest - far).toBeGreaterThanOrEqual(0); // not into the post or the swing
    expect(nearest - far).toBeLessThan(0.02); // within a hair, where #1123's set-back left 0.12 m
  });

  it('has an end piece of the hedge\'s own model at its far post, standing into the post so its leaves meet the post\'s face and fill the slot', () => {
    const far = b.z + Math.sign(b.z - LAYOUT.road.z) * (b.width / 2 + 2 * POST_HALF);
    const pieces = lines.flatMap((h, i) => hedgeEndPieces(h, laid[i], { heightAt: () => 0, blockReach, ends: endGaps(h, fields.hedges) })).filter((p) => Math.hypot(p.x - b.x, p.z - b.z) < 8);
    expect(pieces).toHaveLength(1);
    const xs = hedge.verts.map((v) => v[0]);
    const { lo } = hedgeEndSlice((Math.min(...xs) + Math.max(...xs)) / 2, hedge.size.x);
    const m = endPiecePlace(pieces[0], LAYOUT.hedgeHeight, hedge.size, lo);
    const at = new THREE.Matrix4().compose(new THREE.Vector3(m.x, m.y, m.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.yaw), new THREE.Vector3(m.sx, m.sy, m.sz));
    const kept = hedge.verts.filter((v) => v[0] >= lo).map((v) => new THREE.Vector3(...v).applyMatrix4(at)); // every corner a slice keeps
    const nearest = Math.min(...kept.map((v) => v.z));
    // Into the post by about the 0.1 to 0.2 m its cards' leaves stop inside their corners, so the leaves (not the corners) meet its face: with the corners
    // on the face, the piece drew in the game but its leaves stood no nearer the post than the edge block's, leaving the slot (the probe, #1476 round H).
    expect(far - nearest).toBeGreaterThanOrEqual(0.15);
    // No corner past its gap side, where the leaf hangs: a probe drawing the piece bright (#1476) showed its leaves still thinning 0.1 m short of
    // the face with the corners 0.2 m in, so they stand all but the post's depth in, and the leaves themselves stop 0.1 m or more inside that.
    expect(far - nearest).toBeLessThanOrEqual(2 * POST_HALF);
    for (const v of kept) {
      const dx = Math.max(box.minX - v.x, 0, v.x - box.maxX);
      const dz = Math.max(box.minZ - v.z, 0, v.z - box.maxZ);
      expect(Math.hypot(dx, dz), `a leaf at (${v.x.toFixed(2)}, ${v.z.toFixed(2)})`).toBeGreaterThanOrEqual(0);
      expect(Math.abs(v.x - b.x)).toBeLessThan(1.4); // inside the hedge's solid part either side of its line
    }
    // Scaled as the edge block beside it is, so its cards are the hedge's own shape, not stretched along the line.
    const k = laid.flatMap((l) => l.blocks).find((q) => q.width === pieces[0].width && q.tall === pieces[0].tall);
    expect([m.sx, m.sy, m.sz]).toEqual([k.width / hedge.size.x, (LAYOUT.hedgeHeight / hedge.size.y) * k.tall, k.width / hedge.size.z]);
  });

  it('cuts the end piece to whole triangles, none with a corner past the post\'s side of its slice', () => {
    const x = [-1, -0.2, 0.1, 0.3, 0.2, 0.4, 0.5, 0.9, 1.2];
    expect(sliceTriangles((i) => x[i], [0, 1, 2, 3, 4, 5, 6, 7, 8], -0.3, 0.9)).toEqual([3, 4, 5, 6, 7, 8]);
  });
});
