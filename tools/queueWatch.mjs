#!/usr/bin/env node
// Watches a `/queue` subagent every minute and ends as soon as it needs looking at, which wakes the queue (.claude/commands/queue.md, "Each round"
// step 5). Jamie, 25 December 2026: "It can't take this long. You need timeouts". It only reads: what it names is the queue's to stop.
//   node tools/queueWatch.mjs <issue> <agent id> [minutes]     run in the background, with the minutes left to the item's next limit (60)
// It ends with one line, the first of these that is true:
//   LANDED       its worktree has gone
//   OLD PROCESS  something it started has run for 20 minutes
//   SILENT       it and its own subagents have written nothing for 10 minutes, and nothing of theirs is running
//   TIME UP      the minutes given are used
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPORTER } from './limit.mjs';

export const ITEM_MIN = 60; // minutes an item has from its launch to its merge
export const QUIET_MIN = 10; // minutes with nothing written and nothing running that is a hang
export const OLD_MIN = 20; // minutes one process may run: a certified run takes about ten

/**
 * What to wake the queue for, or null to look again in a minute. `seen` is whether its worktree has been there, `there` whether it is now, `quiet`
 * the minutes since anything was written, `running` its processes ({ pid, minutes, command }), `waited` and `cap` the minutes watched and allowed.
 */
export function verdict({ seen, there, quiet, running, waited, cap }) {
  if (seen && !there) return 'LANDED: its worktree has gone';
  const old = running.find((p) => p.minutes >= OLD_MIN);
  if (old) return `OLD PROCESS: ${old.pid}, ${old.minutes} min, ${old.command}`;
  if (quiet >= QUIET_MIN && !running.length) return `SILENT: nothing written for ${quiet} min and nothing of its running`;
  if (waited >= cap) return `TIME UP: ${cap} min`;
  return null;
}

/** `ps`'s elapsed time ("05:12", "01:02:03", "2-01:02:03") in whole minutes. */
export function etimeMinutes(etime) {
  const [clock, days = '0'] = etime.trim().split('-').reverse();
  const parts = clock.split(':').map(Number);
  const [h, m] = parts.length === 3 ? parts : [0, parts[0]];
  return Number(days) * 1440 + h * 60 + m;
}

const run = (command, args) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    return e.stdout ?? ''; // lsof exits 1 when a process has ended since `ps` listed it
  }
};

/** Whether a command is one to watch: node's, npm's or Chrome's, but not the crash reporter a Chrome leaves behind, which never ends (#2161). */
export const watched = (command) => /node|npm|Chrome/.test(command) && !REPORTER.test(command);

/** The processes working in a folder. */
function processesIn(folder) {
  const listed = run('ps', ['-axo', 'pid=,etime=,command=']).split('\n').map((l) => l.match(/^\s*(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean)
    .filter(([, , , command]) => watched(command));
  if (!listed.length) return [];
  const cwds = new Map();
  let pid = '';
  for (const line of run('lsof', ['-a', '-d', 'cwd', '-Fpn', '-p', listed.map(([, p]) => p).join(',')]).split('\n')) {
    if (line.startsWith('p')) pid = line.slice(1);
    else if (line.startsWith('n')) cwds.set(pid, line.slice(1));
  }
  return listed.filter(([, p]) => cwds.get(p) === folder || cwds.get(p)?.startsWith(`${folder}/`))
    .map(([, p, etime, command]) => ({ pid: Number(p), minutes: etimeMinutes(etime), command: command.slice(0, 120) }));
}

/** The folder an agent's transcript is in, its own subagents' beside it. */
function transcriptsOf(agent) {
  const projects = join(homedir(), '.claude', 'projects');
  for (const project of readdirSync(projects)) {
    const folder = join(projects, project);
    if (!statSync(folder).isDirectory()) continue;
    for (const session of readdirSync(folder)) {
      if (existsSync(join(folder, session, 'subagents', `agent-${agent}.jsonl`))) return join(folder, session, 'subagents');
    }
  }
  throw new Error(`no transcript for agent ${agent}`);
}

const minutesSince = (ms) => Math.floor((Date.now() - ms) / 60_000);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [issue, agent, cap = ITEM_MIN] = process.argv.slice(2);
  if (!issue || !agent || !(Number(cap) > 0)) {
    console.error('usage: node tools/queueWatch.mjs <issue> <agent id> [minutes]');
    process.exit(2);
  }
  const main = dirname(run('git', ['-C', dirname(fileURLToPath(import.meta.url)), 'rev-parse', '--path-format=absolute', '--git-common-dir']).trim());
  const worktree = join(`${main}-worktrees`, `issue-${issue}`);
  const transcripts = transcriptsOf(agent);
  const started = Date.now();
  let seen = false;
  for (;;) {
    const there = existsSync(worktree);
    seen ||= there;
    const written = Math.max(...readdirSync(transcripts).filter((f) => f.endsWith('.jsonl')).map((f) => statSync(join(transcripts, f)).mtimeMs));
    const why = verdict({ seen, there, quiet: minutesSince(written), running: there ? processesIn(worktree) : [], waited: minutesSince(started), cap: Number(cap) });
    if (why) {
      console.log(`#${issue} ${why}`);
      break;
    }
    await new Promise((done) => { setTimeout(done, 60_000); });
  }
}
