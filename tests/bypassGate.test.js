import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { layHedge, endGaps, postBoards, BOARD_THICK } from '../src/world/hedgeLay.ts';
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

  it('closes the slot at its far post with boards from the post\'s face into the hedge, clear of the gateway and the leaf\'s swing', () => {
    const sgn = Math.sign(b.z - LAYOUT.road.z);
    const far = b.z + sgn * (b.width / 2 + 2 * POST_HALF);
    const boards = postBoards({ x: b.x, z: far }, { x: 0, z: sgn });
    expect(boards.length).toBeGreaterThanOrEqual(2);
    for (const p of boards) {
      const near = sgn * (p.z - far) - p.run / 2;
      expect(near).toBeLessThan(0); // nailed into the post's face, no seam of light
      expect(near).toBeGreaterThan(-2 * POST_HALF + 0.1); // and well short of its gap side, where the leaf hangs and swings
      expect(Math.abs(p.x - b.x) + BOARD_THICK / 2).toBeLessThan(POST_HALF); // inside the post's width, so none stands out into the lane or the field
      expect(sgn * (p.z - far) + p.run / 2).toBeLessThan(1); // into the hedge's end, under its leaves
    }
    const tops = boards.map((p) => p.y + p.tall / 2);
    expect(Math.max(...tops)).toBeLessThan(LAYOUT.hedgeHeight * 0.8); // under the hedge's top, so the leaves close over them
    expect(Math.min(...boards.map((p) => p.y - p.tall / 2))).toBeGreaterThan(0); // off the ground
  });
});
