import fs from 'node:fs';

// A Vitest reporter: each test file's whole time in a run, its import, its hooks and its tests, from Vitest's own diagnostic for the file
// (#2008). The JSON reporter's start and end times begin at a file's first test, so a file whose work is in `beforeAll` shows as nearly
// nothing there (tests/underPoloOpening.test.js took 134 s and showed under one). Run beside the usual reporter:
//
//   npx vitest run --reporter=default --reporter=./tools/testFileTimes.mjs
//
// It prints every file over OVER seconds, slowest first, and with FILE_TIMES=<path> writes every file's times there as JSON.

const OVER = 15; // seconds: the most a file should take in a full run (.claude/rules/checking.md, "The unit tests' time")

export default class TestFileTimes {
  rows = [];

  onTestModuleEnd(module) {
    const d = module.diagnostic();
    const seconds = (d.prepareDuration + d.collectDuration + d.setupDuration + d.duration) / 1000;
    this.rows.push({ file: module.moduleId.replace(/^.*?\/tests\//, 'tests/'), seconds: Math.round(seconds * 10) / 10, ok: module.ok() });
  }

  onTestRunEnd() {
    this.rows.sort((a, b) => b.seconds - a.seconds);
    const slow = this.rows.filter((r) => r.seconds > OVER);
    console.log(`\n${slow.length} of ${this.rows.length} test files took over ${OVER} s, each timed whole:`);
    for (const r of slow) console.log(`${String(r.seconds).padStart(7)} s  ${r.file}`);
    if (process.env.FILE_TIMES) fs.writeFileSync(process.env.FILE_TIMES, JSON.stringify(this.rows, null, 1));
  }
}
