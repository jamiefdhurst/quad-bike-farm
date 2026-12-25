// The watch the queue keeps on its subagent (tools/queueWatch.mjs): what wakes it, and that a busy one is left alone.
import { describe, it, expect } from 'vitest';
import { verdict, etimeMinutes, ITEM_MIN, QUIET_MIN, OLD_MIN } from '../tools/queueWatch.mjs';

const well = { seen: true, there: true, quiet: 0, running: [], waited: 5, cap: ITEM_MIN };
const certify = { pid: 7, minutes: 9, command: 'node tools/certify.mjs' };

describe('the queue\'s watch', () => {
  it('leaves a subagent that is writing alone, and one that is quiet while something of its runs', () => {
    expect(verdict(well)).toBeNull();
    expect(verdict({ ...well, quiet: QUIET_MIN + 5, running: [certify] })).toBeNull();
    expect(verdict({ ...well, seen: false, there: false })).toBeNull(); // no worktree yet: it is still reading
  });

  it('wakes for one gone quiet with nothing running, a process run on too long, and the time used up', () => {
    expect(verdict({ ...well, quiet: QUIET_MIN })).toMatch(/^SILENT/);
    expect(verdict({ ...well, running: [certify, { ...certify, pid: 8, minutes: OLD_MIN }] })).toMatch(/^OLD PROCESS: 8/);
    expect(verdict({ ...well, waited: ITEM_MIN })).toMatch(/^TIME UP/);
  });

  it('says it has landed once its worktree has gone, whatever else is true', () => {
    expect(verdict({ ...well, there: false, quiet: 30, waited: 90 })).toMatch(/^LANDED/);
  });

  it('reads the times ps gives', () => {
    expect(['00:41', '05:12', '01:02:03', '2-01:02:03'].map(etimeMinutes)).toEqual([0, 5, 62, 2942]);
  });
});
