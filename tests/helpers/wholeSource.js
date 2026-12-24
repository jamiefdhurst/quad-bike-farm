// A whole-source test searches or parses every file in src and takes over about a second alone: undefined names, names asked of the game,
// FarDetail's names, the glossary's variants and the kit catalogue. It grows with src, and on a busy Mac one that takes 8 s alone has run past
// 120 s (#2193). So each is written with wholeSourceTest, which adds a test after it that fails once it takes a third of its time limit alone,
// leaving a busy Mac room before the limit. The time is the CPU's, spent by this process on the test: a busy Mac stretches it much less than
// the clock's, so the check says nearly the same on a quiet Mac and a busy one.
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
  it(`takes under a third of its ${limitMs / 1000} s alone, so a busy Mac has room before it times out (#2193)`, (ctx) => {
    if (spent === null) ctx.skip(); // the test above was filtered out or failed, and says so itself
    expect(spent, `${Math.round(spent)} ms of CPU`).toBeLessThan(limitMs / 3);
  });
}
