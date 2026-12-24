// A test that reads the whole of src grows with it, and on a busy Mac one that takes 8 s alone has run past 120 s (#2193). So each is written
// with wholeSourceTest, which adds a test after it that fails once it takes a third of its time limit alone, leaving a busy Mac room before
// the limit. The time is the CPU's, spent by this process on the test: a busy Mac stretches the clock's time many times over and the CPU's
// hardly at all, so the check says the same on a quiet Mac and a busy one.
import { it, expect } from 'vitest';

/** The CPU time, in ms, this process spends running `work`, and what it returned. */
export function cpuTimed(work) {
  const start = process.cpuUsage();
  const result = work();
  const { user, system } = process.cpuUsage(start);
  return { result, ms: (user + system) / 1000 };
}

/** A test that reads the whole of src, given `limitMs`, and a test after it that it took under a third of that. */
export function wholeSourceTest(title, limitMs, body) {
  let spent = null;
  it(title, () => {
    spent = cpuTimed(body).ms;
  }, limitMs);
  it(`takes under a third of its ${limitMs / 1000} s alone, so a busy Mac has room before it times out (#2193)`, () => {
    expect(spent, 'the test above did not finish').not.toBe(null);
    expect(spent, `${Math.round(spent)} ms of CPU`).toBeLessThan(limitMs / 3);
  });
}
