import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { layHedge, endGaps, postBoards, postLeaves, bypassPostFace, BOARD_THICK, POST_TOP, LEAVES_THIN } from '../src/world/hedgeLay.ts';
import { gatePostPieces } from '../src/world/kits/gates.ts';
import { leafReach, HEDGE_SOLID_HALF, HEDGE_LEAF_SLACK } from '../src/world/hedgeSolid.ts';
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
const leafW = b.width / 2 - 0.01;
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

  it('closes the slot at its far post with boards from the post\'s face into the hedge, clear of the gateway and the leaf\'s swing', () => {
    const sgn = Math.sign(b.z - LAYOUT.road.z);
    const far = b.z + sgn * (b.width / 2 + 2 * POST_HALF);
    const boards = postBoards({ x: b.x, z: far }, { x: 0, z: sgn });
    expect(boards.length).toBe(7);
    for (const p of boards) {
      const near = sgn * (p.z - far) - p.run / 2;
      expect(near).toBeLessThan(0); // nailed into the post's face, no seam of light
      expect(near).toBeGreaterThan(-2 * POST_HALF + 0.1); // and well short of its gap side, where the leaf hangs and swings
      expect(Math.abs(p.x - b.x) + BOARD_THICK / 2).toBeLessThan(POST_HALF); // inside the post's width, so none stands out into the lane or the field
      expect(sgn * (p.z - far) + p.run / 2).toBeLessThan(1); // into the hedge's end, under its leaves
    }
    const rows = [...boards].sort((p, q) => p.y - q.y);
    rows.slice(1).forEach((p, i) => expect(Math.abs(p.y - p.tall / 2 - (rows[i].y + rows[i].tall / 2))).toBeLessThan(1e-9)); // edge to edge, no gap to see the field through
    const tops = boards.map((p) => p.y + p.tall / 2);
    expect(Math.max(...tops)).toBeGreaterThan(POST_TOP - 0.1); // up to the post's top, where the leaves carried over them close the rest
    expect(Math.max(...tops)).toBeLessThanOrEqual(POST_TOP); // and not over it
    expect(Math.min(...boards.map((p) => p.y - p.tall / 2))).toBeGreaterThan(0); // off the post's ground
    expect(Math.min(...boards.map((p) => p.y - p.tall / 2))).toBeLessThan(0.05); // and down to it, no slot under them
  });

  it('has the post\'s top where the gate\'s post kit puts it, and stands the boards and leaves on the post\'s own ground', () => {
    const top = Math.max(...gatePostPieces('square', { w: 0.3, h: 2.1 }).map((p) => (p.geo.computeBoundingBox(), p.geo.boundingBox.max.y)));
    expect(top).toBeCloseTo(POST_TOP, 6); // buildSteelGate's 2.1 m post stands 0.3 m in the ground, so its top is 1.8 m up, not 2.1
    const slope = (x, z) => 0.1 * z + 0.01 * x; // ground rising along the line, as it does there
    const post = bypassPostFace(LAYOUT.road, slope);
    expect(post.ground).toBe(slope(b.x, b.z)); // the gate's middle, where buildSteelGate stands both posts, not under the boards
    expect(post.face.z).toBeCloseTo(b.z + Math.sign(b.z - LAYOUT.road.z) * (b.width / 2 + 2 * POST_HALF), 9);
  });

  it('carries the hedge\'s leaves over the boards\' outer half to the post\'s top, their reach clear of the gateway and the leaf\'s swing', () => {
    const sgn = Math.sign(b.z - LAYOUT.road.z);
    const far = b.z + sgn * (b.width / 2 + 2 * POST_HALF);
    const v = postLeaves({ x: b.x, z: far }, { x: 0, z: sgn }, blockReach, LAYOUT.hedgeThickness);
    const along = sgn * (v.z - far);
    const lo = Math.min(...hedge.verts.map((p) => p[2]));
    const tips = along + v.deep * lo / hedge.size.z; // the hedge model's nearest leaf along the line
    expect(tips).toBeGreaterThan(-2 * POST_HALF + 0.1); // inside the post at most, well short of its gap side
    expect(tips).toBeLessThan(0); // and into the post's face, so no seam of sky between them
    // Where the leaves read: 5% of the model's points nearer the post than that, the loose tips. A sliver of board shows, no more.
    const zs = hedge.verts.map((p) => (p[2] - lo) / hedge.size.z).sort((p, q) => p - q);
    const reads = tips + v.deep * zs[Math.floor(0.05 * zs.length)];
    expect(reads).toBeGreaterThanOrEqual(0.04);
    expect(reads).toBeLessThanOrEqual(0.1);
    expect(Math.abs(zs[Math.floor(0.05 * zs.length)] - LEAVES_THIN)).toBeLessThan(0.01); // the model the constant was measured on
    for (const p of postBoards({ x: b.x, z: far }, { x: 0, z: sgn })) {
      const [near, end] = [sgn * (p.z - far) - p.run / 2, sgn * (p.z - far) + p.run / 2];
      expect(along - v.deep / 2).toBeLessThan((near + end) / 2); // the block reaches forward over the board's outer half
      expect(end).toBeLessThan(along + v.deep / 2 - 0.2); // and the board's far end sits well inside it
    }
    expect(blockReach * v.width).toBeLessThanOrEqual(HEDGE_SOLID_HALF + HEDGE_LEAF_SLACK); // across the line, no farther than a hedge block's leaves
    expect(Math.abs(v.x - b.x)).toBeLessThan(1e-9); // on the hedge's line
    expect(v.top).toBe(POST_TOP); // up to the post's top
  });
});
