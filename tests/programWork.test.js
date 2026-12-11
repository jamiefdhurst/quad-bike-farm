import { describe, expect, it } from 'vitest';
import { STILL_LIMIT, checkProgramWork } from '../tools/programWork.mjs';

// The smoke test's check that a still scene works out no material's program again (#1784).
describe('checkProgramWork', () => {
  it('passes a still scene that worked nothing out', () => {
    expect(checkProgramWork({ frames: 60, counts: [] })).toEqual({ total: 0, perFrame: 0, failures: [] });
  });

  it('lets a material through that was worked out once, as a light coming on would', () => {
    const r = checkProgramWork({ frames: 60, counts: [['MeshStandardMaterial "paint"', 1]] });
    expect(r.failures).toEqual([]);
    expect(r.total).toBe(1);
  });

  it('fails a material worked out on every frame, naming it, the worst first', () => {
    const r = checkProgramWork({
      frames: 60,
      counts: [
        ['MeshLambertMaterial "hedge" into a target', 30],
        ['MeshStandardMaterial "paint"', 60],
      ],
    });
    expect(r.perFrame).toBe(1.5);
    expect(r.failures).toHaveLength(2);
    expect(r.failures[0]).toContain('60 of 60 still frames: MeshStandardMaterial "paint"');
    expect(r.failures[1]).toContain('hedge');
  });

  it('holds to its limit: a material on just over the share fails, on it passes', () => {
    const at = Math.floor(60 * STILL_LIMIT);
    expect(checkProgramWork({ frames: 60, counts: [['m', at]] }).failures).toEqual([]);
    expect(checkProgramWork({ frames: 60, counts: [['m', at + 1]] }).failures).toHaveLength(1);
  });

  it('fails when no frame was drawn, rather than passing on nothing', () => {
    expect(checkProgramWork({ frames: 0, counts: [] }).failures).toEqual(['program work: no frame was drawn while counting']);
  });
});
