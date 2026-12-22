import { describe, expect, it } from 'vitest';
import { NOISE, NOISY_OVER, SHORT_SPOTS, TARGET_MS, confirmed, costAllowance, frameLines, frameVerdict, grewMost } from '../tools/frameCheck.mjs';

/** A `perf.mjs --short` result with these ms a frame at the three spots, and a stage or two at each. */
const measured = (ms, stages = {}) => ({
  spots: Object.fromEntries(SHORT_SPOTS.map((spot, i) => [spot, { ms: ms[i], worstMs: ms[i] * 1.5, stages: stages[spot] ?? [['drawing', ms[i] / 2], ['farm features', 1]] }])),
});

const MAIN = measured([20, 28, 30]);

describe('the frame rule (#1899)', () => {
  it('passes a branch within the noise of main', () => {
    const v = frameVerdict({ branch: measured([20.5, 28.8, 30.9]), main: MAIN });
    expect(v.failures).toEqual([]);
    expect(v.moved).toBe(false);
  });

  it('fails a spot over the laptop\'s target where main is under it, naming the spot and the stage', () => {
    const branch = measured([20, 28, 34], { village: [['drawing', 15], ['farm features', 4]] });
    const v = frameVerdict({ branch, main: MAIN });
    expect(v.failures).toHaveLength(1);
    expect(v.failures[0]).toMatch(/^village: 34\.0 ms a frame as the laptop, over its 33 ms, where main is 30\.0/);
    expect(v.failures[0]).toContain('"farm features" grew most, 3.00 ms');
  });

  it('does not fail a spot over the target where main is over it too, unless it is also slower', () => {
    const main = measured([20, 28, 34]);
    expect(frameVerdict({ branch: measured([20, 28, 34.5]), main }).failures).toEqual([]);
    expect(frameVerdict({ branch: measured([20, 28, 40]), main }).failures[0]).toMatch(/^village: .* 18% slower/);
  });

  it('does not fail or report a spot just over the target where main is just under, by less than the noise (#2063)', () => {
    // #1990's first certified run: the village at 33.1 and 33.7 against main's 32.3 and 32.5, with no game code changed.
    for (const busy of [false, true]) {
      for (const [b, m] of [[33.1, 32.3], [33.7, 32.5]]) {
        const v = frameVerdict({ branch: measured([20, 28, b]), main: measured([20, 28, m]), busy });
        expect(v.failures, `${b} against ${m}, ${busy ? 'busy' : 'quiet'}`).toEqual([]);
        expect(v.notes, `${b} against ${m}, ${busy ? 'busy' : 'quiet'}`).toEqual([]);
      }
    }
  });

  it('still fails a spot over the target by more than the noise where main is under, naming the 33 ms line (#2063)', () => {
    const main = measured([20, 28, 32.3]);
    const v = frameVerdict({ branch: measured([20, 28, 38]), main });
    expect(v.failures).toHaveLength(1);
    expect(v.failures[0]).toMatch(/^village: 38\.0 ms a frame as the laptop, over its 33 ms, where main is 32\.3/);
    // A Cost: line's allowance never lifts the line.
    expect(frameVerdict({ branch: measured([20, 28, 38]), main, allowMs: 6 }).failures[0]).toMatch(/^village: 38\.0 ms .* over its 33 ms/);
  });

  it('fails a branch slower than main by more than the noise at any spot', () => {
    const slow = 20 * (1 + NOISE.idle) + 0.5;
    const v = frameVerdict({ branch: measured([slow, 28, 30], { spawn: [['drawing', 10], ['farm features', 1.6]] }), main: MAIN });
    expect(v.failures).toHaveLength(1);
    expect(v.failures[0]).toMatch(/^spawn: .* against main's 20\.0, \d+% slower, more than the noise/);
    expect(v.failures[0]).toContain('"farm features" grew most');
    expect(v.moved).toBe(true);
  });

  it('lets a Cost: line on the issue allow what it names', () => {
    const body = 'Scale: one field\n\nCost: at most 8 draw calls; the flock runs 1.5 ms a frame as the laptop; built before play.\n';
    expect(costAllowance(body)).toBe(1.5);
    const branch = measured([20 * (1 + NOISE.idle) + 1, 28, 30]);
    expect(frameVerdict({ branch, main: MAIN }).failures).toHaveLength(1);
    expect(frameVerdict({ branch, main: MAIN, allowMs: costAllowance(body) }).failures).toEqual([]);
    // More than it allows still fails, and says what it allowed.
    expect(frameVerdict({ branch: measured([25, 28, 30]), main: MAIN, allowMs: 1.5 }).failures[0]).toContain("Cost: line allows 1.5 ms");
  });

  it('reads no allowance from a Cost: line without one, or from another line', () => {
    expect(costAllowance('Cost: at most 8 draw calls, 3,000 triangles and 4 materials; nothing runs each frame; built before play.')).toBe(0);
    expect(costAllowance('The flock runs 2 ms a frame today.\nCost: none, as it only changes a line she says.')).toBe(0);
    expect(costAllowance('')).toBe(0);
    expect(costAllowance(undefined)).toBe(0);
  });

  it('only reports on a busy machine too noisy to judge', () => {
    expect(NOISE.busy).toBeGreaterThan(NOISY_OVER); // as measured: see docs/decisions/performance.md
    const v = frameVerdict({ branch: measured([30, 28, 34]), main: MAIN, busy: true });
    expect(v.noisy).toBe(true);
    expect(v.failures).toEqual([]);
    expect(v.notes).toHaveLength(2);
    expect(v.notes[0]).toMatch(/not failed: the Mac was busy/);
  });

  it('holds a busy machine to its own noise when that is under 15%', () => {
    const noiseOf = { idle: 0.05, busy: 0.1 };
    expect(frameVerdict({ branch: measured([21.5, 28, 30]), main: MAIN, busy: true, noiseOf }).failures).toEqual([]);
    expect(frameVerdict({ branch: measured([23, 28, 30]), main: MAIN, busy: true, noiseOf }).failures).toHaveLength(1);
  });

  it('fails a spot measured on one side only', () => {
    const branch = { spots: { spawn: MAIN.spots.spawn, yard: MAIN.spots.yard } };
    expect(frameVerdict({ branch, main: MAIN }).failures).toEqual(['village: not measured on the branch']);
  });

  it('counts a failure only when the measurement again fails too', () => {
    const fail = frameVerdict({ branch: measured([30, 28, 30]), main: MAIN });
    const pass = frameVerdict({ branch: MAIN, main: MAIN });
    expect(confirmed(fail, pass)).toBe(pass);
    expect(confirmed(fail, fail)).toBe(fail);
    expect(confirmed(pass, fail)).toBe(pass); // a pass is never measured again
  });

  it('names the stage that grew most, or none when nothing grew', () => {
    expect(grewMost({ stages: [['a', 2], ['b', 5]] }, { stages: [['a', 1], ['b', 3]] })).toBe('"b" grew most, 2.00 ms');
    expect(grewMost({ stages: [['a', 1]] }, { stages: [['a', 2]] })).toBe('');
    expect(grewMost({}, {})).toBe('');
  });

  it('prints each spot and what failed', () => {
    const branch = measured([30, 28, 30]);
    const lines = frameLines({ branch, main: MAIN, busy: false, verdict: frameVerdict({ branch, main: MAIN }) });
    expect(lines[0]).toBe('  spawn: main 20.0 ms, branch 30.0 ms a frame (worst 45.0)');
    expect(lines.at(-1)).toMatch(/^ {2}FAILED spawn:/);
  });

  it('holds the laptop\'s target', () => {
    expect(TARGET_MS).toBe(33);
  });
});
