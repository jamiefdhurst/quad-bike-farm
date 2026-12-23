import { describe, it, expect } from 'vitest';
import { byFolder, inside, strayPicks, strayReport, TOO_MANY, worktreePaths } from '../tools/strays.mjs';

// Chrome's crash reporters outlive the runs that start them (#2153), and a run not under tools/limit.mjs leaves them to pile up: 992 did by
// 23 December 2026. tools/strays.mjs counts them at every start and stops those whose worktree has gone, never Jamie's own Chrome's (#2161).
describe('the crash reporters left on the Mac (tools/strays.mjs, #2161)', () => {
  const HANDLER = '/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/159.0.8154.113/Helpers/chrome_crashpad_handler --monitor-self-annotation=ptype=crashpad-handler';
  const checkout = '/Users/jamie/Sites/quad-bike-sim';
  const worktreesDir = `${checkout}-worktrees`;
  const live = [checkout, `${worktreesDir}/issue-1397`, `${worktreesDir}/issue-2161`];
  const repo = { checkout, worktreesDir, live };
  const reporter = (pid, cwd, more = {}) => ({ pid, ppid: 1, started: 0, cwd, command: HANDLER, ...more });

  it('stops a reporter from a removed worktree, or from a folder in the checkout no worktree holds', () => {
    expect(strayPicks([reporter(10, `${worktreesDir}/issue-1390`)], repo)).toEqual([10]);
    expect(strayPicks([reporter(11, `${worktreesDir}/issue-1390/tools`)], repo)).toEqual([11]);
    expect(strayPicks([reporter(12, worktreesDir)], repo)).toEqual([12]);
  });

  it('never stops one with no folder, one outside the repo, or one in a live worktree', () => {
    const kept = [
      reporter(20, null), // no folder it could read: may be Jamie's own Chrome's
      reporter(21, ''),
      reporter(22, '/'), // Jamie's own Chrome's
      reporter(23, '/Users/jamie/Sites/another-project'),
      reporter(24, '/Users/jamie/Sites/quad-bike-sim-old'), // beside the checkout, not in it
      reporter(25, checkout), // the main checkout is always a live worktree
      reporter(26, `${worktreesDir}/issue-1397`), // a stopped queue item's worktree is still there
      reporter(27, `${worktreesDir}/issue-2161/node_modules`),
    ];
    expect(strayPicks(kept, repo)).toEqual([]);
  });

  it("leaves anything that isn't a crash reporter with launchd its parent", () => {
    const gone = `${worktreesDir}/issue-1390`;
    const others = [
      reporter(30, gone, { ppid: 4242 }), // still a Chrome's child
      reporter(31, gone, { command: 'node node_modules/.bin/vite --port 5180' }),
      reporter(32, gone, { command: 'grep -c [c]hrome_crashpad_handler' }),
    ];
    expect(strayPicks([...others, reporter(33, gone)], repo)).toEqual([33]);
  });

  it('tells a folder inside another from one that only starts with its name', () => {
    expect(inside(`${checkout}/tools`, checkout)).toBe(true);
    expect(inside(checkout, checkout)).toBe(true);
    expect(inside(worktreesDir, checkout)).toBe(false);
  });

  it('reads the worktrees from git', () => {
    const porcelain = `worktree ${checkout}\nHEAD af67\nbranch refs/heads/main\n\nworktree ${worktreesDir}/issue-1397\nHEAD b6f0\nbranch refs/heads/x\n`;
    expect(worktreePaths(porcelain)).toEqual([checkout, `${worktreesDir}/issue-1397`]);
  });

  it('counts them by folder, the most first, and prints one line', () => {
    const left = [reporter(1, '/'), reporter(2, null), reporter(3, '/'), reporter(4, `${worktreesDir}/issue-1397`)];
    expect(byFolder(left)).toEqual([['/', 2], [`${worktreesDir}/issue-1397`, 1], ['no folder', 1]]);
    expect(strayReport([])).toEqual({ line: 'strays: 0', code: 0 });
    expect(strayReport(left, 3)).toEqual({
      line: `strays: 4 (/: 2, ${worktreesDir}/issue-1397: 1, no folder: 1), after stopping 3 from worktrees that have gone`,
      code: 0,
    });
  });

  it(`warns and exits 1 when more than ${TOO_MANY} are left, naming the folders`, () => {
    const at = (n) => Array.from({ length: n }, (_, i) => reporter(i, i % 2 ? '/' : null));
    expect(strayReport(at(TOO_MANY)).code).toBe(0);
    const many = strayReport(at(TOO_MANY + 1));
    expect(many.code).toBe(1);
    expect(many.warning).toContain(`${TOO_MANY + 1} Chrome crash reporters are left`);
    expect(many.warning).toContain('Their folders: no folder, /');
    expect(strayReport(at(TOO_MANY + 1), 0, false).warning).toContain('none was stopped: run it with --stop');
  });
});
