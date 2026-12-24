import { describe, expect, it } from 'vitest';
import { DEFAULT_HOLD_METER_PARAMS, FIXING_WORDS, holdMeter, meterWords, screenOpen, turnMeter } from '../src/workshop/holdMeter.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, JOBS } from '../src/workshop/benchJobs.ts';

// The meter by the prompt on a job by hand (#2187), as a reading: pure, so the HUD only draws it.

const P = DEFAULT_HOLD_METER_PARAMS;
const WORD = { short: 'Loose', good: 'Good', over: 'Too tight' };

describe('a hold with a window', () => {
  const need = 0.6;
  const limit = 1.3;
  const end = limit / (1 - P.pastShare);

  it('marks the window from need to limit along the bar, and too far from there to its end', () => {
    const m = holdMeter(0, need, limit);
    expect(m.band[0]).toBeCloseTo(need / end, 9);
    expect(m.band[1]).toBeCloseTo(limit / end, 9);
    expect(m.past).toBe(m.band[1]);
    expect(1 - m.past).toBeCloseTo(P.pastShare, 9);
  });

  it('fills as the hold goes, to where it is', () => {
    expect(holdMeter(0, need, limit).fill).toBe(0);
    expect(holdMeter(need / 4, need, limit).fill).toBeCloseTo(need / 4 / end, 9);
    expect(holdMeter((need + limit) / 2, need, limit).fill).toBeCloseTo((need + limit) / 2 / end, 9);
    expect(holdMeter(end * 2, need, limit).fill).toBe(1);
    expect(holdMeter(-1, need, limit).fill).toBe(0); // a rounded hex starts it short of nothing (handJob.ts use)
  });

  it('says loose short of the window, good in it, too tight past it', () => {
    expect(holdMeter(need / 4, need, limit)).toMatchObject({ zone: 'short', word: 'Loose' });
    expect(holdMeter(need, need, limit)).toMatchObject({ zone: 'good', word: 'Good' });
    expect(holdMeter((need + limit) / 2, need, limit)).toMatchObject({ zone: 'good', word: 'Good' });
    expect(holdMeter(limit, need, limit)).toMatchObject({ zone: 'over', word: 'Too tight' });
    expect(holdMeter(limit, need, limit, FIXING_WORDS).word).toBe(WORD.over);
  });

  it("agrees with the job's own outcome for a hold let go there, on every hold step with a window in every job", () => {
    let checked = 0;
    for (const [kind, def] of Object.entries(JOBS)) {
      def.steps.forEach((step, i) => {
        if (step.kind !== 'hold' || !step.limit) return;
        const n = step.need * DEFAULT_BENCH_PARAMS.holdScale;
        const l = step.limit * DEFAULT_BENCH_PARAMS.holdScale;
        for (const t of [n / 4, n * 0.999, n, (n + l) / 2, l * 0.999, l, l * 1.2]) {
          const job = new BenchJob(kind);
          job.index = i;
          job.startHold();
          job.update(t);
          if (job.holding) job.releaseHold();
          expect(holdMeter(t, n, l).zone, `${kind} ${step.id} let go at ${t}`).toBe(job.outcome(step.id));
          checked++;
        }
      });
    }
    expect(checked).toBeGreaterThan(100);
  });
});

describe('a hold with no window', () => {
  it('fills to its end with no band and no words', () => {
    expect(holdMeter(0.5, 1, 0)).toMatchObject({ kind: 'hold', fill: 0.5, band: null, past: null, zone: null, word: '' });
    expect(holdMeter(3, 1, 0).fill).toBe(1);
  });
});

describe("a step's words", () => {
  it('a fixing done up with a tool: loose and too tight; its own words for too far where it has them; by hand, not yet and too far', () => {
    expect(meterWords({ tool: true })).toEqual(WORD);
    expect(meterWords({ tool: false, over: 'Left in too long: the solvent has eaten the float bowl gasket' })).toEqual({ short: 'Not yet', good: 'Good', over: 'Left in too long' });
    expect(meterWords({ tool: false })).toEqual({ short: 'Not yet', good: 'Good', over: 'Too far' });
  });
});

describe('a turn step', () => {
  const travel = { at: 1200, lo: 1000, hi: 1600, stock: 1100, forcedLo: true, forcedHi: true };

  it('fills to where the setting is along its travel, with its stock mark and its forced ends', () => {
    const m = turnMeter(travel);
    expect(m).toMatchObject({ kind: 'turn', band: null, past: null, zone: null, stops: [true, true], word: '' });
    expect(m.fill).toBeCloseTo(1 / 3, 9);
    expect(m.stock).toBeCloseTo(1 / 6, 9);
  });

  it('says when it is on the mark or at an end, forced or not', () => {
    expect(turnMeter({ ...travel, at: 1100 }).word).toBe('On the mark');
    expect(turnMeter({ ...travel, at: 1600 }).word).toBe('At its stop');
    expect(turnMeter({ ...travel, at: 1000, forcedLo: false }).word).toBe('As far as it goes');
  });

  it('shows nothing for a setting with no travel', () => {
    expect(turnMeter({ ...travel, lo: 1100, hi: 1100 })).toBeNull();
  });
});

describe('a screen open', () => {
  it("by the page's classes: a close-up's -open class, and nothing else", () => {
    expect(screenOpen('manual-open')).toBe(true);
    expect(screenOpen('foo bench-open')).toBe(true);
    expect(screenOpen('')).toBe(false);
    expect(screenOpen('opened hidden')).toBe(false);
  });
});
