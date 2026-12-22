import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseLimit, TIMED_OUT } from '../tools/limit.mjs';

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

// A shell that leaves a long sleep running in the background, writes its pid down, then does `rest`.
const leaveSleep = (pidFile, rest) => ['sh', '-c', `sleep 60 & echo $! > ${pidFile}; ${rest}`];
const limit = (minutes, command) => spawnSync('node', ['tools/limit.mjs', String(minutes), ...command], { encoding: 'utf8', timeout: 30_000 });

describe('a command run with a time limit (tools/limit.mjs)', () => {
  it('reads the minutes and the command', () => {
    expect(parseLimit(['15', 'node', 'x.mjs', 'amy'])).toEqual({ minutes: 15, cmd: 'node', args: ['x.mjs', 'amy'] });
    expect(parseLimit(['0.5', 'sleep', '1'])).toMatchObject({ minutes: 0.5 });
    for (const bad of [['0', 'sleep'], ['-1', 'sleep'], ['soon', 'sleep'], ['Infinity', 'sleep'], ['15']]) expect(parseLimit(bad).error).toBeTruthy();
  });

  it('stops a command at the limit with everything it started, and says so', () => {
    const pidFile = join(mkdtempSync(join(tmpdir(), 'limit-')), 'pid');
    const started = Date.now();
    const run = limit(0.01, leaveSleep(pidFile, 'sleep 60'));
    expect(run.status).toBe(TIMED_OUT);
    expect(run.stderr).toContain('limit: stopped after 0.01 min');
    expect(Date.now() - started).toBeLessThan(15_000);
    expect(alive(Number(readFileSync(pidFile, 'utf8')))).toBe(false);
  });

  it("passes the command's own code on, and stops what it left running", () => {
    const pidFile = join(mkdtempSync(join(tmpdir(), 'limit-')), 'pid');
    const run = limit(5, leaveSleep(pidFile, 'exit 3'));
    expect(run.status).toBe(3);
    expect(alive(Number(readFileSync(pidFile, 'utf8')))).toBe(false);
  });

  it('refuses a missing or wrong limit without running anything', () => {
    expect(limit('none', ['true']).status).toBe(2);
  });
});
