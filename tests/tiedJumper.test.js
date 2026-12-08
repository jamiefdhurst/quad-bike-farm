import { describe, it, expect } from 'vitest';
import { buildTiedJumper } from '../src/npc/tiedJumper.js';

// The jumper tied round her waist (#186): its shape, worked out round her middle.

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const frame = { centre: [0, 0], front: [0, 0, 1], left: [1, 0, 0] };
const build = (skin, own) =>
  buildTiedJumper({ frame, waist: 0.95, surface: () => 0.15, nearest: () => ({ weights: [[0, 1]], skin, own }), tint: [0.4, 0.4, 0.4] });
const finite = (a) => a.positions.flat().every(Number.isFinite) && a.normals.flat().every(Number.isFinite);

describe('the tied jumper', () => {
  it('is a band round her, a knot and cuffs at her front and a body hanging behind, as two meshes', () => {
    const { tied, body } = build(IDENTITY);
    expect(tied.parts.map((p) => p.name)).toEqual(['band', 'knot', 'cuffRight', 'cuffLeft']);
    expect(body.parts.map((p) => p.name)).toEqual(['panel', 'panelInside', 'panelLeftEdge', 'panelRightEdge', 'panelHem']);
    const knot = tied.parts.find((p) => p.name === 'knot');
    const zs = tied.positions.slice(knot.start, knot.start + knot.count).map((p) => p[2]);
    expect(Math.min(...zs)).toBeGreaterThan(0.15); // in front of her
    const ys = body.positions.map((p) => p[1]);
    expect(Math.min(...ys)).toBeLessThan(0.95 - 0.38); // hanging most of its length below her waist
    expect(body.positions.every((p) => p[2] < 0.05)).toBe(true); // behind her
  });

  it('never makes a point that is not a number, even where her skin there has no inverse', () => {
    expect(finite(build(IDENTITY).tied)).toBe(true);
    const flat = new Array(12).fill(0);
    for (const own of [IDENTITY, null]) {
      const { tied, body } = build(flat, own);
      expect(finite(tied) && finite(body)).toBe(true);
    }
  });
});
