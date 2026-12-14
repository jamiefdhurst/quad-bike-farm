import { describe, it, expect } from 'vitest';
import { REFIT_CHANGES, combineRefits, refitReport } from '../tools/perfRefits.mjs';

// The refit timings of `node tools/perf.mjs --refits` (#872): runs combined by their medians and printed before and after.
describe('refit timings', () => {
  const run = (k) => ({ amy: { still: 17 * k, jumperOn: { callMs: 100 * k, worstMs: 120 * k } } });

  it('keeps the median of each girl and change over the runs', () => {
    const r = combineRefits([run(1), run(3), run(2)]);
    expect(r.amy.still).toBe(34);
    expect(r.amy.jumperOn).toEqual({ callMs: 200, worstMs: 240 });
    expect(r.amy.coatOn).toBeUndefined();
  });

  it('prints each change with its before and after', () => {
    const out = refitReport(run(1), run(10));
    expect(out).toContain('| jumperOn | 1000 → 100 | 1200 → 120 |');
    expect(out).toContain('| held still |  | 170 → 17 |');
    expect(REFIT_CHANGES).toEqual(['jumperOn', 'jumperOff', 'jumperBack', 'coatOn', 'hoodUp', 'buttons']);
    expect(refitReport(undefined)).toBe('');
  });

  it("prints how much more a change's worst frame of drawing took than the middle one, to a tenth (#1832)", () => {
    const drew = (ms) => ({ amy: { still: 17, buttons: { callMs: 0, worstMs: 17, drawExtraMs: ms } } });
    expect(combineRefits([drew(9), drew(1), drew(2)]).amy.buttons.drawExtraMs).toBe(2);
    expect(refitReport(drew(0.84), drew(9.26))).toContain('Drawing in its worst frame over the middle one (ms): amy buttons 9.3 → 0.8');
  });
});
