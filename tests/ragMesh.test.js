// The workshop kit's rag (#2238): `part` lays only a piece of the sheet, and `pattern: 'check'` is a shirt's check on a material of its own.
import { describe, it, expect } from 'vitest';
import { ragMesh } from '../src/world/kits/workshop.ts';

const flat = (u, s, out) => out.set(u, 0, s);

describe('the kit\'s rag', () => {
  it('lays only the part of the sheet it is given, with that part of the canvas', () => {
    const seen = [];
    const m = ragMesh((u, s, out) => { seen.push([u, s]); out.set(u, 0, s); }, { across: 4, along: 4, part: [0.5, 1, 0.5, 1] });
    for (const [u, s] of seen) {
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(0.5);
      expect(s).toBeGreaterThanOrEqual(0.5);
      expect(s).toBeLessThanOrEqual(1);
    }
    const uv = m.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0.5);
      expect(uv.getY(i)).toBeLessThanOrEqual(0.5);
    }
  });

  it('lays the whole sheet by default, as it did before it took a part', () => {
    const m = ragMesh(flat, { across: 2, along: 2 });
    const uv = Array.from(m.geometry.attributes.uv.array);
    const pos = Array.from(m.geometry.attributes.position.array);
    expect(uv).toEqual([0, 1, 0.5, 1, 1, 1, 0, 0.5, 0.5, 0.5, 1, 0.5, 0, 0, 0.5, 0, 1, 0]);
    expect(pos.filter((_, i) => i % 3 === 0)).toEqual([-0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0, 0.5]);
    expect(pos.filter((_, i) => i % 3 === 2)).toEqual([0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1]);
  });

  it('cuts a checked rag from a material of its own, shared between checked rags', () => {
    const plain = ragMesh(flat).material;
    const check = ragMesh(flat, { pattern: 'check' }).material;
    expect(check).not.toBe(plain);
    expect(ragMesh(flat, { pattern: 'check', across: 3, along: 3 }).material).toBe(check);
    expect(ragMesh(flat, { across: 3 }).material).toBe(plain);
  });
});
