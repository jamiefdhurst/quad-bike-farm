// Counts the Chrome crash reporters left running on the Mac, and stops those left by worktrees that have gone (#2161).
//
//   node tools/strays.mjs           prints one line: `strays: 0`, or the count and the folders they started in
//   node tools/strays.mjs --stop    stops those whose folder is in the repo's checkout or its worktrees' folder but in no worktree that is still
//                                   there (`git worktree list`), then prints the line for what is left
//
// `tools/limit.mjs` stops the reporters a run under it leaves (#2153), but a run not under it, or one from before, still leaves them, and nothing
// showed it until 992 had piled up, about 2.4 GB, on 23 December 2026. Jamie: "Agree as long as we check there are no crashes periodically too.
// We can't to that number again, that was insane". So every `/todo`, `/tidy`, `/perf` and `/queue` runs this at its start, the queue after
// each subagent, and `tools/certify.mjs` before each run.
//
// One whose worktree has gone can't belong to anything still running there, so it is stopped. One with no folder it could read, or a folder
// outside the repo, may be Jamie's own Chrome's, and one in a worktree still there may be a session's run, so those are never stopped, only
// counted. More than TOO_MANY left is a warning and exit 1, naming the folders, so a session sees it and says so.

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPORTER, crashReporters } from './limit.mjs';

/** More reporters than this left after a stop is a warning, and exit 1. */
export const TOO_MANY = 20;

/** Whether `dir` is `root` or a folder inside it: by whole folder names, so `quad-bike-sim-worktrees` is not inside `quad-bike-sim`. */
export function inside(dir, root) {
  return dir === root || dir.startsWith(`${root}/`);
}

/** The worktrees' paths from `git worktree list --porcelain`. */
export function worktreePaths(porcelain) {
  return String(porcelain)
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length));
}

/**
 * The pids to stop, from `{ pid, ppid, cwd, command }` for each process: a crash reporter whose parent is launchd and whose folder is in the
 * repo's `checkout` or its `worktreesDir` but in none of the `live` worktrees. Never one with no folder, or a folder outside the repo.
 */
export function strayPicks(processes, { checkout, worktreesDir, live }) {
  return processes
    .filter((p) => p.ppid === 1 && REPORTER.test(p.command) && typeof p.cwd === 'string' && p.cwd !== '')
    .filter((p) => (inside(p.cwd, checkout) || inside(p.cwd, worktreesDir)) && !live.some((w) => inside(p.cwd, w)))
    .map((p) => p.pid);
}

/** `[folder, count]` for each folder the reporters started in, the most first; `no folder` for one whose folder couldn't be read. */
export function byFolder(processes) {
  const counts = new Map();
  for (const p of processes) {
    const key = typeof p.cwd === 'string' && p.cwd !== '' ? p.cwd : 'no folder';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * What to print and exit with, from the reporters `left` and how many were `stopped`: one line, `strays: 0` or the count by folder, and a
 * warning with exit 1 when more than TOO_MANY are left.
 */
export function strayReport(left, stopped = 0, stop = true) {
  const folders = byFolder(left);
  const count = left.length ? `${left.length} (${folders.map(([dir, n]) => `${dir}: ${n}`).join(', ')})` : '0';
  const line = `strays: ${count}${stopped ? `, after stopping ${stopped} from worktrees that have gone` : ''}`;
  if (left.length <= TOO_MANY) return { line, code: 0 };
  const warning = `strays: ${left.length} Chrome crash reporters are left, more than ${TOO_MANY}. Say so to Jamie: they hold memory until stopped, `
    + `${stop ? 'and none of these was stopped as each may be Jamie\'s own Chrome\'s or a live worktree\'s' : 'and none was stopped: run it with --stop'}. Their folders: ${folders.map(([dir]) => dir).join(', ')}`;
  return { line, code: 1, warning };
}

/** The real paths of the repo's main checkout, its worktrees' folder and the worktrees there now, read with git from this folder. */
function repoFolders() {
  const git = (args) => execFileSync('git', args, { encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] });
  const real = (path) => {
    try {
      return realpathSync(path);
    } catch {
      return path;
    }
  };
  const checkout = real(dirname(git(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim()));
  // tools/worktree.sh makes each one in `<checkout>-worktrees` beside the checkout.
  return { checkout, worktreesDir: `${checkout}-worktrees`, live: worktreePaths(git(['worktree', 'list', '--porcelain'])).map(real) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const stop = process.argv.includes('--stop');
  let found;
  try {
    found = crashReporters({ strict: true });
  } catch (error) {
    // Never `strays: 0` when the processes couldn't be read: that is the all-clear this is here to be trusted for.
    console.log(`strays: could not be counted (${error.message.split('\n')[0]})`);
    process.exit(1);
  }
  const picks = stop ? strayPicks(found, repoFolders()) : [];
  const stopped = new Set();
  for (const pid of picks) {
    try {
      process.kill(pid, 'SIGTERM');
      stopped.add(pid);
    } catch {
      // gone already
    }
  }
  const { line, code, warning } = strayReport(found.filter((p) => !stopped.has(p.pid)), stopped.size, stop);
  console.log(line);
  if (warning) console.error(warning);
  process.exit(code);
}
