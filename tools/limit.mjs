// Runs a command with a hard time limit, so nothing a session starts can hang for hours (Jamie, 22 December 2026, after a measuring script
// and the preview server it waited on hung for eight hours: "Always always always build timeouts into things. You can't hang for 8 hours").
//
//   node tools/limit.mjs <minutes> <command> [args...]
//
// The command runs in a process group of its own, so everything it starts (a server, a browser) goes with it: at the limit the group is sent
// SIGTERM, then SIGKILL 10 s later, and it exits 124 after saying what it stopped. When the command ends by itself anything it left running in
// the group is stopped too, as a server left behind is how the eight hours began. Otherwise it exits with the command's own code. Either way it
// waits until what it stopped has gone (SIGKILL after 5 s, and 2 s more at most), so whatever looks next finds nothing there.
//
// Chrome starts its crash reporter in a group of its own, left with launchd as its parent, so the group's signal never reaches it, and after a
// real run it often outlives Chrome (#2153): 992 had piled up by 23 December 2026. No switch stops Chrome 159 starting it on a Mac, so once the
// command has ended or been stopped, any `chrome_crashpad_handler` it left is stopped too: only one whose parent is launchd, whose folder is the
// command's own and which started after the command did, so Jamie's own Chrome's and another session's are never touched. One stopped under a
// Chrome still running (a second run in the same folder) costs that Chrome only its crash reports: it carries on.

import { execFileSync, spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TIMED_OUT = 124; // what coreutils' `timeout` exits with, so a caller reads it the same way
const GRACE_MS = 10_000;
const CHECK_MS = 5_000;
const GONE_MS = 5_000; // what is left is given this long to stop by itself, then killed
const KILLED_MS = 2_000; // and this long to go once killed
const LOOK_MS = 10;

/** `{ minutes, cmd, args }` from the arguments after the script's own name, or `{ error }` saying what is wrong. */
export function parseLimit(argv) {
  const [first, cmd, ...args] = argv;
  const minutes = Number(first);
  if (!(minutes > 0) || !Number.isFinite(minutes)) return { error: `the limit must be a number of minutes above 0, not ${JSON.stringify(first)}` };
  if (!cmd) return { error: 'no command to run' };
  return { minutes, cmd, args };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A process's start as `ps -o lstart=` gives it ('Wed Dec 23 18:40:02 2026', or day before month), in ms by the local clock; NaN if unreadable. */
export function parseStarted(text) {
  const m = /^\w{3}\s+(?:(\w{3})\s+(\d{1,2})|(\d{1,2})\s+(\w{3}))\s+(\d{1,2}):(\d{2}):(\d{2})\s+(\d{4})$/.exec(String(text).trim());
  if (!m) return Number.NaN;
  const month = MONTHS.indexOf(m[1] ?? m[4]);
  if (month < 0) return Number.NaN;
  return new Date(Number(m[8]), month, Number(m[2] ?? m[3]), Number(m[5]), Number(m[6]), Number(m[7])).getTime();
}

/** What a crash reporter's command matches: Chrome's `chrome_crashpad_handler`, by its path, so a `grep` for it is not one. */
export const REPORTER = /\/chrome_crashpad_handler(\s|$)/;

/**
 * The pids of the crash reporters a run left (#2153), from `{ pid, ppid, started, cwd, command }` for each process: Chrome's
 * `chrome_crashpad_handler`, its parent launchd, its folder the command's own and started no earlier than the second the command started in.
 */
export function strayCrashReporters(processes, { cwd, since }) {
  const from = Math.floor(since / 1000) * 1000; // ps gives a start only to the second
  return processes.filter((p) => p.ppid === 1 && REPORTER.test(p.command) && p.cwd === cwd && p.started >= from).map((p) => p.pid);
}

/** Every crash reporter running whose parent is launchd, with its start and folder, read with ps and lsof; none if either can't be read,
 * or with `strict` a throw if ps can't (tools/strays.mjs, #2161, so a count never reads as none). */
export function crashReporters({ strict = false } = {}) {
  const read = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 10_000, env: { ...process.env, LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const found = read('ps', ['-axo', 'pid=,ppid=,lstart=,command='])
      .split('\n')
      .map((line) => /^\s*(\d+)\s+(\d+)\s+(\w{3}\s+\w+\s+\w+\s+[\d:]+\s+\d{4})\s+(.*)$/.exec(line))
      .filter((m) => m && Number(m[2]) === 1 && REPORTER.test(m[4]))
      .map((m) => ({ pid: Number(m[1]), ppid: 1, started: parseStarted(m[3]), command: m[4], cwd: null }));
    if (!found.length) return [];
    // lsof exits 1 when one has gone since ps read it, with the rest still printed.
    let out = '';
    try {
      out = read('lsof', ['-a', '-d', 'cwd', '-p', found.map((p) => p.pid).join(','), '-Fpn']);
    } catch (error) {
      out = String(error.stdout ?? '');
    }
    let pid = 0;
    for (const line of out.split('\n')) {
      if (line.startsWith('p')) pid = Number(line.slice(1));
      else if (line.startsWith('n')) for (const p of found) if (p.pid === pid) p.cwd = line.slice(1);
    }
    return found;
  } catch (error) {
    if (strict) throw error;
    return [];
  }
}

/** Stops the crash reporters the run left in `cwd` since `since`, says which, and gives their pids. */
function stopStrayCrashReporters(cwd, since) {
  const pids = strayCrashReporters(crashReporters(), { cwd, since });
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // gone already
    }
  }
  if (pids.length) console.error(`limit: stopped ${pids.length} crash reporter${pids.length === 1 ? '' : 's'} the run left (${pids.join(' ')})`);
  return pids;
}

/** Sends a signal to a whole process group, quietly if it has already gone. */
function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // ESRCH: nothing left in the group
  }
}

/** Whether a pid (or, negative, any of a process group) is still there. */
function there(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM'; // there, and not ours
  }
}

/** Waits up to `ms` for every one of `pids` to go (negative for a group), and gives those still there. */
async function gone(pids, ms) {
  const until = Date.now() + ms;
  let left = pids.filter(there);
  while (left.length && Date.now() < until) {
    await new Promise((done) => setTimeout(done, LOOK_MS));
    left = left.filter(there);
  }
  return left;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const parsed = parseLimit(process.argv.slice(2));
  if (parsed.error) {
    console.error(`limit: ${parsed.error}\nusage: node tools/limit.mjs <minutes> <command> [args...]`);
    process.exit(2);
  }
  const { minutes, cmd, args } = parsed;
  const since = Date.now();
  const cwd = realpathSync(process.cwd()); // as lsof gives a folder
  const child = spawn(cmd, args, { stdio: 'inherit', detached: true });
  let timedOut = false;
  // By the wall clock, checked every few seconds, not one long timer: a timer doesn't count the time the Mac is asleep, which is how a script's
  // own 400 s timer never fired in the eight hours (#1918).
  const deadline = Date.now() + minutes * 60_000;
  const timer = setInterval(() => {
    if (timedOut || Date.now() < deadline) return;
    timedOut = true;
    console.error(`\nlimit: stopped after ${minutes} min: ${[cmd, ...args].join(' ')}`);
    signalGroup(child.pid, 'SIGTERM');
    setTimeout(() => signalGroup(child.pid, 'SIGKILL'), GRACE_MS).unref();
  }, Math.min(CHECK_MS, minutes * 60_000));
  // Stopping this stops the command and all it started, as it would have without the group of its own.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => signalGroup(child.pid, signal));
  child.on('error', (error) => {
    clearInterval(timer);
    console.error(`limit: couldn't start ${cmd} (${error.message})`);
    process.exit(127);
  });
  child.on('exit', async (code, signal) => {
    clearInterval(timer);
    signalGroup(child.pid, timedOut ? 'SIGKILL' : 'SIGTERM');
    const stopped = [-child.pid, ...stopStrayCrashReporters(cwd, since)];
    const slow = await gone(stopped, GONE_MS);
    for (const pid of slow) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // gone in the meantime
      }
    }
    if ((await gone(slow, KILLED_MS)).length) console.error('limit: something it stopped has not gone');
    process.exit(timedOut ? TIMED_OUT : (code ?? (signal ? 128 : 1)));
  });
}
