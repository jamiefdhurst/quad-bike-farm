// Runs a command with a hard time limit, so nothing a session starts can hang for hours (Jamie, 22 December 2026, after a measuring script
// and the preview server it waited on hung for eight hours: "Always always always build timeouts into things. You can't hang for 8 hours").
//
//   node tools/limit.mjs <minutes> <command> [args...]
//
// The command runs in a process group of its own, so everything it starts (a server, a browser) goes with it: at the limit the group is sent
// SIGTERM, then SIGKILL 10 s later, and it exits 124 after saying what it stopped. When the command ends by itself anything it left running in
// the group is stopped too, as a server left behind is how the eight hours began. Otherwise it exits with the command's own code.

import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const TIMED_OUT = 124; // what coreutils' `timeout` exits with, so a caller reads it the same way
const GRACE_MS = 10_000;
const CHECK_MS = 5_000;

/** `{ minutes, cmd, args }` from the arguments after the script's own name, or `{ error }` saying what is wrong. */
export function parseLimit(argv) {
  const [first, cmd, ...args] = argv;
  const minutes = Number(first);
  if (!(minutes > 0) || !Number.isFinite(minutes)) return { error: `the limit must be a number of minutes above 0, not ${JSON.stringify(first)}` };
  if (!cmd) return { error: 'no command to run' };
  return { minutes, cmd, args };
}

/** Sends a signal to a whole process group, quietly if it has already gone. */
function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // ESRCH: nothing left in the group
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const parsed = parseLimit(process.argv.slice(2));
  if (parsed.error) {
    console.error(`limit: ${parsed.error}\nusage: node tools/limit.mjs <minutes> <command> [args...]`);
    process.exit(2);
  }
  const { minutes, cmd, args } = parsed;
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
  child.on('exit', (code, signal) => {
    clearInterval(timer);
    signalGroup(child.pid, timedOut ? 'SIGKILL' : 'SIGTERM');
    process.exit(timedOut ? TIMED_OUT : (code ?? (signal ? 128 : 1)));
  });
}
