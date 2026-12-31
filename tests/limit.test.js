import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseLimit, parseStarted, strayCrashReporters, TIMED_OUT } from '../tools/limit.mjs';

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

  it('has gone from what it stopped before it comes back, however slow that is to stop', () => {
    // Its output isn't read here: a pipe still held by what is left would do the waiting for it.
    const dir = mkdtempSync(join(tmpdir(), 'limit-'));
    const [pidFile, slow] = [join(dir, 'pid'), join(dir, 'slow.mjs')];
    writeFileSync(slow, `import { writeFileSync } from 'node:fs';
      process.on('SIGTERM', () => setTimeout(() => process.exit(), 400));
      setTimeout(() => {}, 60_000);
      writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));`);
    const command = ['sh', '-c', `node ${slow} & until [ -s ${pidFile} ]; do sleep 0.05; done; exit 3`];
    const run = spawnSync('node', ['tools/limit.mjs', '5', ...command], { stdio: 'ignore', timeout: 30_000 });
    expect(run.status).toBe(3);
    expect(alive(Number(readFileSync(pidFile, 'utf8')))).toBe(false);
  });

  it('refuses a missing or wrong limit without running anything', () => {
    expect(limit('none', ['true']).status).toBe(2);
  });
});

// Chrome starts its crash reporter outside its own process group, and it is left with launchd as its parent, so stopping the command's group
// misses it (#2153). limit.mjs stops those the run left, and only those: never Jamie's own Chrome's, nor another session's run's.
describe('the crash reporters a run leaves behind (tools/limit.mjs, #2153)', () => {
  const HANDLER = '/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/159.0.8154.113/Helpers/chrome_crashpad_handler --monitor-self-annotation=ptype=crashpad-handler';
  const here = '/Users/jamie/Sites/quad-bike-sim-worktrees/issue-2153';
  const since = new Date(2026, 11, 23, 18, 40, 2, 700).getTime(); // when the command started
  const at = (s) => new Date(2026, 11, 23, 18, 40, s).getTime(); // ps gives a start to the second
  const reporter = (pid, more = {}) => ({ pid, ppid: 1, started: at(5), cwd: here, command: HANDLER, ...more });

  it("reads a process's start as ps gives it, in either order of day and month", () => {
    expect(parseStarted('Wed Dec 23 18:40:02 2026')).toBe(at(2));
    expect(parseStarted('Wed 23 Dec 18:40:02 2026')).toBe(at(2));
    expect(parseStarted('Wed Dec  3 08:05:09 2026')).toBe(new Date(2026, 11, 3, 8, 5, 9).getTime());
    expect(parseStarted('soon')).toBeNaN();
  });

  it("stops one the run started in the command's folder, its parent launchd", () => {
    expect(strayCrashReporters([reporter(10)], { cwd: here, since })).toEqual([10]);
  });

  it('counts one started in the same second as the command, as ps gives only seconds', () => {
    expect(strayCrashReporters([reporter(11, { started: at(2) })], { cwd: here, since })).toEqual([11]);
  });

  it('leaves one started before the command, one in another folder or none it could read, and one Chrome still holds', () => {
    const others = [
      reporter(20, { started: at(1) }), // there before the run: another session's in this folder, or one of its own Chrome's
      reporter(21, { cwd: '/' }), // Jamie's own Chrome's
      reporter(22, { cwd: '/Users/jamie/Sites/quad-bike-sim-worktrees/issue-2125' }), // another session's run
      reporter(23, { cwd: `${here}/tools` }), // a folder inside the command's is not the command's
      reporter(24, { cwd: null }), // no folder to read
      reporter(25, { ppid: 4242 }), // still a Chrome's child
      reporter(26, { started: Number.NaN }), // no start to read
    ];
    expect(strayCrashReporters(others, { cwd: here, since })).toEqual([]);
  });

  it('leaves anything that is not a crash reporter, whatever its folder and start', () => {
    const vite = { pid: 30, ppid: 1, started: at(5), cwd: here, command: 'node node_modules/.bin/vite --port 5180' };
    const grep = { pid: 31, ppid: 1, started: at(5), cwd: here, command: "grep -c [c]hrome_crashpad_handler" };
    expect(strayCrashReporters([vite, grep, reporter(32)], { cwd: here, since })).toEqual([32]);
  });

  // On a Mac only: the leak is the Mac Chrome's, and a Linux runner may hand an orphan to a reaper of its own rather than to pid 1.
  it.runIf(process.platform === 'darwin')('stops one the command left running outside its group, with launchd its parent', () => {
    // A stand-in reporter: a script named as Chrome's, started in a group of its own by a node that then exits, as Chrome's is.
    const dir = mkdtempSync(join(tmpdir(), 'limit-'));
    const handler = join(dir, 'chrome_crashpad_handler');
    const pidFile = join(dir, 'pid');
    writeFileSync(handler, 'setTimeout(() => {}, 60_000);\n');
    const start = `const c = require('node:child_process').spawn(process.execPath, [${JSON.stringify(handler)}], { detached: true, stdio: 'ignore' });
      require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); c.unref();`;
    const run = limit(5, ['node', '-e', start]);
    expect(run.status).toBe(0);
    const pid = Number(readFileSync(pidFile, 'utf8'));
    expect(alive(pid)).toBe(false);
    expect(run.stderr).toContain(`limit: stopped 1 crash reporter the run left (${pid})`);
  });
});
