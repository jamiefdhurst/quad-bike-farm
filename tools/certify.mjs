// Certifies a local run of what CI runs, so the Test workflow need not run it all again (#1519). The tests ran in the worktree and then again in
// CI, about 20 billed minutes a run. This runs them the way CI does (CI's smoke test plays the build and holds the coverage floors, which a plain
// `npm run smoke` does not) and records that they passed against the exact files tested: the tree of HEAD, not the commit, so the record still
// stands for the same files under another commit (CI tests the PR merged with main, a commit of its own) and never for different ones.
//
//   node tools/certify.mjs         runs what CI would for this branch's changes, and saves a record if all of it passed
//   node tools/certify.mjs run --solo   the same without asking for the recheck, for an item Jamie said to do without one
//   node tools/certify.mjs post    posts the record for HEAD's tree as commit statuses local/unit and local/smoke on HEAD (push first)
//   node tools/certify.mjs check <pr>   says whether CI may skip Unit and Smoke for the PR, from those statuses (the Changes job runs it, #1523)
//   node tools/certify.mjs table   prints the frame's before-and-after table for HEAD's tree, for the PR's body, when it moved beyond the noise
//   node tools/certify.mjs log     prints the last seven days of runs: how many passed, where the others failed, the wait for a turn, how many
//                                  left the tests that dress a girl out, and a pass's time of each kind
//
// A change that can reach the game also has its frame timed (#1899), last: main's build and the branch's, each with `node tools/perf.mjs --short`
// on this Mac's GPU as the laptop, held to tools/frameCheck.mjs. CI draws in software and can't time a frame, so this is the only place it is held.
//
// The record is kept under the repo's git directory, never in the tree, so making one doesn't change what was tested. This is the only thing that
// posts a `local/` status: one posted by hand certifies nothing.
//
// One run at a time (#1774): a run takes a ticket in a queue beside the records and waits for the runs that joined before it, so several sessions
// certifying at once go one after another rather than sharing the Mac's cores.
//
// The smoke test's two parts run side by side (#2064), as CI's two jobs do: the load part plays the build and the play part the dev server, so
// neither waits for the other, and each one's output is kept and printed whole when it ends. The lint and the type check go first, as they say
// in twenty seconds what the unit tests would otherwise sit in front of for four minutes.
//
// Every run that took a turn adds a line to `certify/log.jsonl` beside the records (#2064): how long it waited, each step's time and how it
// ended, so how often a run fails, and where, can be counted (`log`).
//
// Each step has a time limit (STEP_LIMIT_MIN, through tools/limit.mjs), so a step that hangs stops with all it started and fails the run, and
// the runs queued behind it go on. The wait for a turn has none of its own: the run ahead is held to the same limits.
//
// A run that fails starts again where it stopped (#1987): each step that passed on a clean worktree is kept beside the records, for that tree
// and that HEAD only, and the next run on both skips it. The build is kept only while `dist/` is untouched since it (`distMark`), and is made
// again otherwise before anything that uses it. Nothing kept is ever posted: the record `post` reads is written only when every step has passed.
//
// The unit step leaves out the test files that dress a girl when the change can't reach them (#2065, tools/testReach.mjs): 151 files that were
// three quarters of the unit tests' work in December 2026. The record and the `local/unit` status say how many were left out. CI's own Unit job,
// when a PR isn't certified, and a plain `npm test` still run every file.

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { needsChecks, needsSmoke } from './ciChanges.mjs';
import { BUSY_CPU, confirmed, costAllowance, frameLines, frameVerdict } from './frameCheck.mjs';
import { report } from './perfReport.mjs';
import { behindRefusal, failedFiles, landing, recheckRefusal } from './certifyOrder.mjs';

/** The commit status each part is posted as. */
export const CONTEXTS = { unit: 'local/unit', smoke: 'local/smoke' };
/** GitHub cuts a status's description off at this many characters. */
export const DESCRIPTION_MAX = 140;
/** Minutes any one step, or one timing of the frame, may take (tools/limit.mjs). The longest, the unit tests, took about 10 on a busy Mac in December 2026. */
export const STEP_LIMIT_MIN = 30;
const LIMIT = fileURLToPath(new URL('./limit.mjs', import.meta.url));
const STRAYS = fileURLToPath(new URL('./strays.mjs', import.meta.url));
const TEST_REACH = fileURLToPath(new URL('./testReach.mjs', import.meta.url));
/** Seconds tools/testReach.mjs may take to read the imports: about 4 on a busy Mac in December 2026. */
const REACH_LIMIT_S = 120;
const ORDER = fileURLToPath(new URL('./certifyFirst.mjs', import.meta.url));
/** The steps that run test files, each file in one of them (tools/certifyOrder.mjs). */
export const TEST_STEPS = ['first', 'unit', 'alone'];
const NO_ORDER = { first: [], alone: [] };

/** A command as it runs under the step limit: `node tools/limit.mjs <minutes> <cmd> <args>`, which stops it and all it started at the limit. */
export function limited(cmd, args, minutes = STEP_LIMIT_MIN) {
  return { cmd: process.execPath, args: [LIMIT, String(minutes), cmd, ...args] };
}

/** Which parts CI would run for these changed paths: the same answer as its Changes job, from the same code (tools/ciChanges.mjs). */
export function partsNeeded(paths) {
  return { unit: needsChecks(paths), smoke: needsSmoke(paths) };
}

/** The files `git status --porcelain` lists: anything uncommitted or untracked. A run over those isn't a run of what the commit holds. */
export function dirty(porcelain = '') {
  return porcelain.split('\n').filter((line) => line.trim()).map((line) => line.slice(3));
}

/** What a worktree that isn't clean is told, naming the files. */
export function dirtyRefusal(files) {
  return `certify: the worktree isn't clean, so a run here wouldn't be a run of the commit. Commit or remove:\n${files.map((f) => `  ${f}`).join('\n')}`;
}

// The smoke test's switches for trying something (shorter phases, another set-up, a slowed CPU). CI sets none, so one left set in a session's shell
// would record a run CI never makes: an undefined value here is taken out of the step's environment. SMOKE_GL too, so a certified run on the Mac
// is always the GPU's, the one it was measured as (#2066). SMOKE_SCENES too, which plays a few scenes and nothing else (#2128).
const AS_CI = { SMOKE_SECONDS: undefined, SMOKE_QUERY: undefined, SMOKE_CPU_THROTTLE: undefined, SMOKE_GL: undefined, SMOKE_SCENES: undefined };

/** A step's environment: the shell's, with the step's own values over it and whatever it sets to undefined taken out. */
export function envFor(step, base = {}) {
  const env = { ...base, ...step.env };
  for (const [key, value] of Object.entries(env)) if (value === undefined) delete env[key];
  return env;
}

/** The mark the smoke test's load and play parts share: steps next to each other with one mark run at the same time (`stages`, #2064). */
export const SIDE_BY_SIDE = 'load and play';

/**
 * The commands for the parts, in order: the lint and the type check, which fail in seconds, then the unit tests (CI's Unit job runs all three),
 * then the build, and the smoke test's load part on that build beside its play part on the dev server (which the coverage floors need), as CI's
 * two Smoke jobs run. `unitJson` is where Vitest also writes its results, for the count of tests; `leaveOut` the test files the unit tests
 * leave out (#2065), each given to Vitest as `--exclude`, which adds to the config's. `order` is the test files run in a step before the rest and
 * in one after them, one at a time (tools/certifyOrder.mjs), which the rest then leave out.
 */
export function steps(parts, unitJson = '', leaveOut = [], order = NO_ORDER) {
  const list = [];
  const reporters = unitJson ? ['--reporter=default', '--reporter=json', `--outputFile.json=${unitJson}`] : [];
  const vitest = [...reporters, ...[...leaveOut, ...order.first, ...order.alone].flatMap((file) => ['--exclude', file])];
  const report = vitest.length ? ['--', ...vitest] : [];
  // The lint (#1883) and the type check (#1889) go with the unit tests: CI runs them in the Unit job, so a certified unit part has to have
  // passed them too. First (#2064): a lint failure used to be found after the unit tests' four minutes.
  if (parts.unit) list.push({ part: 'unit', name: 'lint', cmd: 'npm', args: ['run', 'lint'], env: {} });
  if (parts.unit) list.push({ part: 'unit', name: 'typecheck', cmd: 'npm', args: ['run', 'typecheck'], env: {} });
  if (parts.unit && order.first.length) list.push({ part: 'unit', name: 'first', cmd: 'npm', args: ['test', '--', ...reporters, ...order.first], env: {} });
  if (parts.unit) list.push({ part: 'unit', name: 'unit', cmd: 'npm', args: ['test', ...report], env: {} });
  if (parts.unit && order.alone.length) list.push({ part: 'unit', name: 'alone', cmd: 'npm', args: ['test', '--', ...reporters, '--no-file-parallelism', ...order.alone], env: {} });
  if (parts.smoke) {
    list.push(
      { part: 'smoke', name: 'build', cmd: 'npm', args: ['run', 'build'], env: {} },
      // SMOKE_DEV set in the shell would play the dev server and never the build: taken out for this step.
      { part: 'smoke', name: 'load', cmd: 'npm', args: ['run', 'smoke'], env: { ...AS_CI, SMOKE_PART: 'load', SMOKE_DEV: undefined }, beside: SIDE_BY_SIDE },
      { part: 'smoke', name: 'play', cmd: 'npm', args: ['run', 'smoke'], env: { ...AS_CI, SMOKE_PART: 'play', SMOKE_DEV: '1' }, beside: SIDE_BY_SIDE },
      // The frame's time on this Mac's GPU, main's and the branch's (#1899): not a command but `frameStep`, which runs perf.mjs twice or four times.
      { part: 'smoke', name: 'frame', cmd: 'node', args: ['tools/perf.mjs', '--short'], env: {} },
    );
  }
  return list;
}

// Starting again where a run stopped (#1987). A run on a busy Mac is about ten minutes before the smoke test's play part, so a failure there paid
// for the unit tests and the build again on a tree they had already passed.

/** The steps that use what the build made in `dist/`: the load part plays it, and the frame times it. */
export const USES_BUILD = ['load', 'frame'];

/** The steps in the groups they run in: steps next to each other that share a `beside` mark run at the same time, and any other runs alone. */
export function stages(list) {
  const groups = [];
  for (const step of list) {
    const last = groups.at(-1);
    if (step.beside && last?.[0].beside === step.beside) last.push(step);
    else groups.push([step]);
  }
  return groups;
}

/**
 * What a run before kept that this one may skip, by step name: the steps from the first that passed, in order, up to the first that didn't.
 * Of two that run side by side each is kept on its own (#2064), so the one that passed beside one that failed isn't run again; nothing after
 * them is kept unless both were. Nothing for another tree or another HEAD, as a changed file or a new commit starts from the beginning.
 */
export function keptFrom(progress, tree, head, list) {
  if (!progress || progress.tree !== tree || progress.head !== head) return {};
  const kept = {};
  for (const stage of stages(list)) {
    const passed = stage.filter((step) => progress.steps?.[step.name]);
    for (const step of passed) kept[step.name] = progress.steps[step.name];
    if (passed.length < stage.length) break;
  }
  return kept;
}

/**
 * The steps this run runs, in order: those not kept, and, unless `dist/` is still the very build that passed (`distFresh`, from `distMark`),
 * the build again just before the first of them that uses it, as `dist/` is outside git and anything may have built over it since. With
 * nothing kept it is `list` as it is.
 */
export function toRun(list, kept = {}, distFresh = false) {
  const left = list.filter((step) => !kept[step.name]);
  const build = list.find((step) => step.name === 'build');
  if (!build || !kept.build || distFresh) return left;
  const at = left.findIndex((step) => USES_BUILD.includes(step.name));
  return at < 0 ? left : [...left.slice(0, at), build, ...left.slice(at)];
}

/** What a status says of the test files that dress a girl (#2065): how many were left out, when the record says. */
const leftOutSaid = (n) => (typeof n !== 'number' ? '' : n ? `, ${n} test files that dress a girl left out` : ', none left out');

/** A status's description: the tree first, as that is what CI compares, then what ran. */
export function describe(tree, part, result) {
  const what = part === 'unit'
    ? `${result.tests ?? '?'} tests in ${TEST_STEPS.reduce((sum, name) => sum + (result.seconds[name] ?? 0), 0)} s${leftOutSaid(result.leftOut)}`
    : `${Object.entries(result.seconds).map(([name, s]) => `${name} ${s} s`).join(', ')}${result.together ? `, ${SIDE_BY_SIDE} together ${result.together} s` : ''}`;
  return `tree ${tree} ${what}`.slice(0, DESCRIPTION_MAX);
}

/** The statuses to post from a record: only for HEAD's own tree, and only for a part that ran and passed. */
export function toPost(record, tree) {
  if (!record || record.tree !== tree) return [];
  return Object.keys(CONTEXTS)
    .filter((part) => record[part]?.passed === true)
    .map((part) => ({ context: CONTEXTS[part], description: describe(tree, part, record[part]) }));
}

const where = (io) => ({ tree: io.git(['rev-parse', 'HEAD^{tree}']).trim(), head: io.git(['rev-parse', 'HEAD']).trim() });
const untidy = (io) => dirty(io.git(['status', '--porcelain', '--untracked-files=all']));

// One run at a time (#1774). Several sessions certified at once, each with Vitest on every core and two headless Chromes drawing in software: the
// runs took longer, tests that measure real time failed for load alone, and the game Jamie was playing slowed. A run now takes a ticket, a file of
// its own in a queue under the repo's git directory (shared by every worktree), and starts only when no live run holds an earlier one.

/** How often a waiting run looks again, and how long one that has just joined waits before its first look, so two that joined in the same
 * millisecond have both written their tickets before either reads the queue. */
export const TURN = { every: 5000, settle: 200, landing: 15_000 };

/** The tickets among a folder's file names, in the order their runs go: by the number each joined at, then by process for two with the same. A
 * ticket is `<number>-<pid>.json`, so no two runs ever write the same name and removing a dead run's can never take a live one's. */
export function queued(names) {
  return names
    .map((name) => /^(\d+)-(\d+)\.json$/.exec(name))
    .filter(Boolean)
    .map(([name, number, pid]) => ({ name, number: Number(number), pid: Number(pid) }))
    .sort((a, b) => a.number - b.number || a.pid - b.pid);
}

/**
 * Whether the process behind a ticket is still a certified run, from what `ps -p <pid> -o command=` gave (`spawnSync`'s result). Not merely a live
 * process: a number handed to something else since would hold the queue for good, so the command has to be node running this file as a run, not
 * `post` or `check`, an editor with it open or a shell whose text names it. Only a clear answer counts as gone: if `ps` itself could not be run
 * (a fork refused on a loaded Mac, which is when this matters most) the run is taken as still going, and the next look decides.
 */
export function stillARun(ps) {
  if (ps.error || (ps.status !== 0 && ps.status !== 1)) return true;
  if (ps.status === 1) return false; // no such process
  return /(^|\/)node(\s+\S+)*?\s+\S*certify\.mjs(\s+run)?\s*$/.test((ps.stdout ?? '').trim());
}

/**
 * Joins the queue and waits for this run's turn; returns what gives the ticket back. `io.turn` is the queue (`list`, `write`, `read`, `remove`),
 * whether a process is still a run (`alive`), this run's `pid` and `worktree`, and `sleep`; `io.say` prints. A ticket's number is the time it
 * joined, or one past the last in the queue if the clock is behind that, so a run that joins later always goes later. A ticket whose run has
 * gone (killed, or stopped by a session) is removed by whoever looks next, so a dead run never holds the queue.
 */
export function takeTurn(io) {
  const q = io.turn;
  const at = io.now();
  const mine = `${Math.max(at, ...queued(q.list()).map((t) => t.number + 1))}-${q.pid}.json`;
  const join = () => q.write(mine, { pid: q.pid, worktree: q.worktree, at: new Date(at).toISOString() });
  join();
  q.sleep(TURN.settle);
  let said = '';
  for (;;) {
    const all = queued(q.list());
    if (!all.some((t) => t.name === mine)) join(); // taken away by mistake: back in at the same number
    const ahead = [];
    for (const t of all) {
      if (t.name === mine) break;
      if (q.alive(t.pid)) ahead.push(t);
      else q.remove(t.name);
    }
    if (!ahead.length) break;
    const line = `certify: waiting for its turn, ${ahead.length} run${ahead.length > 1 ? 's' : ''} ahead. Running now: ${q.read(ahead[0].name)?.worktree ?? `process ${ahead[0].pid}`}`;
    if (line !== said) io.say(line); // once, and again when it changes: a long wait is not a hang
    said = line;
    q.sleep(TURN.every);
  }
  return () => q.remove(mine);
}

/**
 * The frame's time (#1899): main's build and the branch's each measured once with `perf.mjs --short`, and the branch held to `frameVerdict`. A
 * failure is measured once more and counts only if it fails again; a busy Mac (`othersCpu` over `BUSY_CPU` before, between or after) is held to the busy
 * noise, or only reported if that is too wide to judge. It prints with `io.report`. `io.measureFrame('main' | 'branch')` gives a result or null, `io.othersCpu()` the CPU used
 * outside the run and `io.issueBody()` the branch's issue, for its Cost: line. Returns `{ code, frame, why }`, `frame` for the record.
 */
export function frameStep(io) {
  const allowMs = costAllowance(io.issueBody());
  const once = () => {
    // `ps` gives a decaying average over up to a minute, so it is read before, between and after the two: a run of somebody's tests during one side shows.
    const cpus = [io.othersCpu()];
    const main = io.measureFrame('main');
    cpus.push(io.othersCpu());
    const branch = main && io.measureFrame('branch');
    cpus.push(io.othersCpu());
    const cpu = Math.round(Math.max(...cpus));
    if (!main || !branch) return { error: `perf.mjs --short failed on ${main ? 'the branch' : 'main'}` };
    const busy = cpu > BUSY_CPU;
    return { main, branch, busy, cpu, verdict: frameVerdict({ branch, main, busy, allowMs }) };
  };
  let run = once();
  let first = [];
  if (run.verdict?.failures.length) {
    first = run.verdict.failures;
    io.report(`certify: frame: slower than allowed:\n${frameLines(run).join('\n')}\ncertify: frame: measuring once more before it counts`);
    const again = once();
    run = again.error ? again : { ...again, verdict: confirmed(run.verdict, again.verdict) };
  }
  if (run.error) return { code: 1, why: run.error };
  const { main, branch, busy, cpu, verdict } = run;
  io.report(`certify: frame:\n${frameLines(run).join('\n')}`);
  const frame = {
    main: main.spots,
    branch: branch.spots,
    busy,
    cpu,
    allowMs,
    noise: verdict.noise,
    failures: verdict.failures,
    notes: verdict.notes,
    ...(first.length ? { firstFailures: first } : {}),
    // The table for the PR's body (`certify.mjs table`), as /perf writes it, only when something moved beyond the noise.
    table: verdict.moved ? report(branch, main) : '',
  };
  return { code: verdict.failures.length ? 1 : 0, frame, why: verdict.failures.join('; ') };
}

const changedPaths = (io) => io.git(['diff', '--name-only', 'origin/main...HEAD']).split('\n');
const changedParts = (io) => partsNeeded(changedPaths(io));

/**
 * The test files the unit tests leave out, and what to say of it (#2065): the ones that dress a girl when `io.testReach` (tools/testReach.mjs)
 * says the change reaches none of them, otherwise none. A run on the tree and HEAD a run before kept steps for leaves out what that one did,
 * as origin/main may have moved since and the same files must run the same tests. When the tool fails, none, as it can't say what is reached.
 */
export function leaveOut(io, changed, kept) {
  if (kept && Array.isArray(kept.leftOut)) {
    const n = kept.leftOut.length;
    const said = `certify: leaving out the ${n} test files that dress a girl, as the run before on this tree and commit did: the change reaches none of them`;
    return { files: kept.leftOut, said: n ? said : '' };
  }
  let reach;
  try {
    reach = io.testReach(changed.map((p) => p.trim()).filter(Boolean));
  } catch (error) {
    return { files: [], said: `certify: running every test file, as tools/testReach.mjs failed: ${String(error.message).split('\n')[0]}` };
  }
  const n = reach.dressed.length;
  if (!n) return { files: [], said: '' };
  if (reach.needed) return { files: [], said: `certify: running the ${n} test files that dress a girl, as ${reach.why}` };
  return { files: reach.dressed, said: `certify: leaving out the ${n} test files that dress a girl: ${reach.why} (tools/testReach.mjs)` };
}
const PROSE_ALONE = { ok: true, message: 'certify: this branch changes prose alone, so CI runs neither the unit tests nor the smoke test. Nothing to certify.' };

/**
 * Runs the steps of a stage at the same time (#2064), each under the step limit with its output kept in a file, and prints each one's output
 * whole, in the order they are listed, once it and those before it have ended, so the log reads as it did when they ran one after another.
 * One that fails doesn't stop the others. `list` is `{ name, cmd, args, env }`, `env` the whole environment each runs in; `say` prints.
 * Returns `{ name, code, seconds }` for each, in the same order.
 */
export async function together(list, say = (text) => process.stdout.write(text)) {
  const dir = mkdtempSync(join(tmpdir(), 'certify-together-'));
  const began = Date.now();
  const children = [];
  // Stopping this stops them all: each is tools/limit.mjs, which passes the signal on to everything its command started.
  const stop = (signal) => children.forEach((child) => child.kill(signal));
  const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const handlers = SIGNALS.map((signal) => [signal, () => stop(signal)]);
  for (const [signal, handler] of handlers) process.on(signal, handler);
  try {
    const runs = list.map((step) => {
      const file = join(dir, `${step.name}.log`);
      const fd = openSync(file, 'w');
      const run = limited(step.cmd, step.args);
      const child = spawn(run.cmd, run.args, { stdio: ['ignore', fd, fd], env: step.env });
      children.push(child);
      return new Promise((done) => {
        child.on('error', () => done(127));
        child.on('close', (code) => done(code ?? 1));
      }).then((code) => {
        closeSync(fd);
        return { name: step.name, code, seconds: Math.round((Date.now() - began) / 1000), file };
      });
    });
    const results = [];
    for (const [i, run] of runs.entries()) {
      const { file, ...result } = await run;
      say(`\ncertify: ${result.name} (${list[i].cmd} ${list[i].args.join(' ')}), ${result.seconds} s${result.code ? `, exit ${result.code}` : ''}\n${readFileSync(file, 'utf8')}`);
      results.push(result);
    }
    return results;
  } finally {
    for (const [signal, handler] of handlers) process.off(signal, handler);
    rmSync(dir, { recursive: true, force: true });
  }
}

// A line for every run (#2064). The records keep only the runs that passed, so nobody could say how often a run fails, at which step, or how
// long a session waits for its turn. Every run that took a turn adds one line to `certify/log.jsonl` under the git directory.

/**
 * A run's line for the log: when it joined the queue, where it ran, how long it waited and ran, each step's seconds, the steps kept from the
 * run before, and how it ended: `passed`, `failed` (with the steps that did, and why), `refused` (a worktree that wasn't clean when its turn
 * came) or `nothing to run`.
 */
export function logLine({ joined, started, ended, worktree, result }) {
  const run = result.run ?? {};
  const outcome = run.failed?.length || result.threw ? 'failed' : result.record ? 'passed' : result.ok ? 'nothing to run' : run.tree ? 'failed' : 'refused';
  return {
    at: new Date(joined).toISOString(),
    worktree,
    ...(run.tree ? { tree: run.tree, head: run.head } : {}),
    waited: Math.round((started - joined) / 1000),
    seconds: Math.round((ended - started) / 1000),
    steps: run.steps ?? {},
    kept: run.kept ?? [],
    // How many test files its unit step left out (#2065, #2076): a run that never got as far as deciding has none.
    ...(typeof run.leftOut === 'number' ? { leftOut: run.leftOut } : {}),
    result: outcome,
    ...(run.failed?.length ? { failed: run.failed } : {}),
    // Which test files failed, so what fails most can be counted.
    ...(run.tests?.length ? { tests: run.tests } : {}),
    ...(outcome === 'failed' || outcome === 'refused' ? { why: result.message.split('\n')[0].slice(0, 300) } : {}),
  };
}

/** The middle one of the numbers, the upper of the two middle ones for an even count: near enough for a summary. */
const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

/**
 * The log's last `days` days in a few lines: the runs and how they ended, the failures by step, the wait for a turn, how many left the tests that
 * dress a girl out, and the time of a pass of each kind.
 */
export function logSummary(lines, now, days = 7) {
  const recent = lines.filter((line) => now - Date.parse(line.at) <= days * 86_400_000);
  if (!recent.length) return `certify: no runs in the log for the last ${days} days`;
  const count = (result) => recent.filter((line) => line.result === result).length;
  const failed = {};
  for (const line of recent) for (const step of line.failed ?? []) failed[step] = (failed[step] ?? 0) + 1;
  const failedAt = Object.entries(failed).sort((a, b) => b[1] - a[1]).map(([step, n]) => `${step} ${n}`).join(', ');
  // A pass that ran every step: one that started where a failed run stopped is shorter, and would make a pass look quicker than it is.
  const whole = recent.filter((line) => line.result === 'passed' && !line.kept?.length);
  // The two kinds of pass apart (#2076), as one that leaves the tests that dress a girl out (#2065) is minutes shorter and a median over both says
  // nothing of either. A line from before the log kept it has no `leftOut` and ran them all: nothing could leave them out before #2065 merged.
  const leftOut = (line) => line.leftOut > 0;
  const ran = recent.filter((line) => line.result === 'passed' || line.result === 'failed');
  const pass = (lines) => (lines.length ? `median ${median(lines.map((line) => line.seconds))} s over ${lines.length}` : 'none');
  const waits = recent.map((line) => line.waited);
  const other = recent.length - count('passed') - count('failed');
  return [
    `certify: the last ${days} days: ${recent.length} runs, ${count('passed')} passed, ${count('failed')} failed${other ? `, ${other} refused or with nothing to run` : ''}`,
    `  failed at: ${failedAt || 'nothing'}`,
    `  waited for a turn: median ${median(waits)} s, longest ${Math.max(...waits)} s`,
    `  left the tests that dress a girl out: ${ran.filter(leftOut).length} of ${ran.length} runs`,
    `  a pass that ran every step, with those left out: ${pass(whole.filter(leftOut))}`,
    `  a pass that ran every step, every test file run: ${pass(whole.filter((line) => !leftOut(line)))}`,
  ].join('\n');
}

/** The `log` command: the summary of the lines kept under the git directory. */
export function log(io) {
  return { ok: true, message: logSummary(io.readLog(), io.now()) };
}

/**
 * Runs what CI would and saves a record if all of it passed, once the runs that joined the queue before it have ended. `io` is everything it
 * touches (git, the commands, the clock, the record, the queue), so the tests give it stand-ins. Returns `{ ok, message, record? }`. A worktree
 * that isn't clean, a branch of prose alone, one behind origin/main and one whose recheck isn't done are answered at once, without queueing; a run that took a turn adds its line to the log (#2064).
 */
export function certify(io) {
  const before = untidy(io);
  if (before.length) return { ok: false, message: dirtyRefusal(before) };
  if (!changedParts(io).unit) return PROSE_ALONE;
  const notReady = behindRefusal(io.behind()) || recheckRefusal(io.recheck());
  if (notReady) return { ok: false, message: notReady };
  const joined = io.now();
  const giveBack = takeTurn(io);
  let started = io.now();
  let result = { ok: false, threw: true, message: 'certify: the run threw before it ended' };
  try {
    letItLand(io);
    started = io.now();
    result = runNow(io);
    return { ok: result.ok, message: result.message, ...(result.record ? { record: result.record } : {}) };
  } finally {
    giveBack();
    try {
      io.log(logLine({ joined, started, ended: io.now(), worktree: io.turn.worktree, result }));
    } catch {
      // The log is for counting runs afterwards: a line that can't be written never fails the run it is about.
    }
  }
}

/** Waits, holding its turn, while the branch that passed just before this one merges: until main moves, that branch is in it, or its time is up. */
function letItLand(io) {
  const next = landing(io.readLog(), io.now(), io.turn.worktree);
  if (!next) return;
  let said = false;
  while (io.now() < next.until && !io.behind() && !io.inMain(next.head)) {
    if (!said) io.say(`certify: waiting for ${next.worktree} to merge, as it has just passed: a run begun now would stop for a rebase when it does`);
    said = true;
    io.turn.sleep(TURN.landing);
  }
}

/**
 * The run itself. Everything is read again here, as the wait for a turn can be long: what is tested is what the worktree holds when it starts.
 * Each step that passes is kept (`io.saveProgress`) only once the worktree is seen clean and on the same tree after it, so a rerun skips only
 * what passed on these exact files (#1987); the record `post` reads is written only when every step has passed, this run or the one before.
 * Steps that share a stage run at the same time (`io.together`, #2064): one that fails lets the other end, and each is kept on its own.
 * Returns `{ ok, message, record?, run }`, `run` what it did, for the log.
 */
function runNow(io) {
  const before = untidy(io);
  if (before.length) return { ok: false, message: dirtyRefusal(before) };
  const behind = behindRefusal(io.behind()); // again, as main may have moved in the wait
  if (behind) return { ok: false, message: behind };
  const { tree, head } = where(io);
  const changed = changedPaths(io);
  const parts = partsNeeded(changed);
  if (!parts.unit) return PROSE_ALONE;
  const at = new Date(io.now()).toISOString();
  // Progress kept before #2065 has no `leftOut`, so whether its unit step left anything out isn't known: none of it is used.
  const loaded = io.loadProgress(tree);
  const then = loaded?.tree === tree && loaded?.head === head && Array.isArray(loaded.leftOut) ? loaded : null;
  const left = leaveOut(io, changed, then);
  // Each file is in the step it was in for the run before, or one could be in none. Progress from before the order has none: all in `unit`.
  const order = then ? then.order ?? NO_ORDER : io.order(changed.map((p) => p.trim()).filter(Boolean), left.files);
  const list = steps(parts, io.unitJson, left.files, order);
  const progress = { tree, head, leftOut: left.files, order, steps: keptFrom(then, tree, head, list) };
  // `dist/` is the kept build's only if not one file in it has been made or changed since: a build empties it and writes every file afresh.
  const builtThen = progress.steps.build?.dist;
  const run = toRun(list, progress.steps, Boolean(builtThen) && io.distMark() === builtThen);
  const skipped = list.filter((step) => progress.steps[step.name] && !run.includes(step)).map((step) => step.name);
  if (skipped.length) io.say(`certify: kept from the run before on this tree and commit: ${skipped.join(', ')}`);
  if (left.said && run.some((step) => step.name === 'unit')) io.say(left.said);
  const did = { tree, head, steps: {}, kept: skipped, leftOut: left.files.length };
  for (const [i, stage] of stages(run).entries()) {
    // Another session's merge while this ran: what is left would be run for files CI no longer tests, so it stops at the next step, not at the end.
    const moved = i ? behindRefusal(io.behind()) : '';
    if (moved) return { ok: false, message: `${moved}\nMain moved while this ran, so it stopped before ${stage.map((step) => step.name).join(' and ')}.`, run: did };
    const started = io.now();
    const results = stage.length > 1
      ? io.together(stage)
      : [{ name: stage[0].name, ...(stage[0].name === 'frame' ? frameStep(io) : { code: io.exec(stage[0]) }) }];
    const all = Math.round((io.now() - started) / 1000);
    for (const result of results) did.steps[result.name] = result.seconds ?? all;
    const failed = results.filter((result) => result.code !== 0);
    // A file edited or a commit made while it ran would keep or record something that was never tested as it now stands: nothing after it counts.
    const after = untidy(io);
    const same = !after.length && where(io).tree === tree;
    if (same) {
      for (const result of results.filter((r) => r.code === 0)) {
        const passed = { seconds: result.seconds ?? all };
        if (TEST_STEPS.includes(result.name)) passed.tests = io.unitTests();
        if (result.name === 'build') passed.dist = io.distMark();
        if (result.frame) passed.frame = result.frame;
        if (stage.length > 1) passed.together = all;
        progress.steps[result.name] = passed;
      }
      if (failed.length < results.length) io.saveProgress(progress);
    }
    const names = stage.map((step) => step.name).join(' and ');
    if (failed.length) {
      // The next run, on another commit, starts with the test files that failed this one.
      if (TEST_STEPS.includes(failed[0].name)) {
        did.tests = io.unitFailed();
        io.saveFailed(did.tests);
      }
      const why = failed.length > 1 ? failed.map((f) => `${f.name}: ${f.why || `exit ${f.code}`}`).join('; ') : failed[0].why || `exit ${failed[0].code}`;
      // With a file changed or HEAD moved as well, nothing of this stage was kept, and what was kept before is for a tree this no longer is.
      const again = !same
        ? ' Files changed or HEAD moved while it ran as well, so nothing it ran is kept.'
        : Object.keys(progress.steps).length ? ` What passed is kept: run it again on this commit and it starts at ${failed[0].name}.` : '';
      return { ok: false, message: `certify: ${failed.map((f) => f.name).join(' and ')} failed (${why}), so nothing is recorded for ${tree}.${again}`, run: { ...did, failed: failed.map((f) => f.name) } };
    }
    const kept = Object.keys(progress.steps).length ? ` The steps that passed before ${names} are kept for this commit.` : '';
    if (after.length) return { ok: false, message: `certify: these changed while it ran, so nothing is recorded:\n${after.map((f) => `  ${f}`).join('\n')}${kept}`, run: did };
    if (!same) return { ok: false, message: 'certify: HEAD moved while it ran, so nothing is recorded. Run it again.', run: did };
  }
  // The record, in the steps' own order whichever run each passed in, so a part's times read as they always have.
  const record = { tree, head, at };
  for (const step of list) {
    const passed = progress.steps[step.name];
    record[step.part] ??= { passed: true, seconds: {} };
    record[step.part].seconds[step.name] = passed.seconds;
    if (step.name === 'unit') Object.assign(record.unit, { tests: testsIn(progress.steps), leftOut: progress.leftOut.length });
    if (passed.frame) record.frame = passed.frame;
  }
  // The time the two parts took side by side, when this run ran them so: on a run that started again at one of them there is no such time.
  const beside = list.filter((step) => step.beside).map((step) => progress.steps[step.name].together);
  if (beside.length > 1 && beside.every((seconds) => seconds !== undefined && seconds === beside[0])) record.smoke.together = beside[0];
  io.save(record);
  io.clearProgress(tree);
  io.saveFailed([]);
  const ran = Object.keys(CONTEXTS).filter((part) => record[part]).map((part) => describe(tree, part, record[part]).replace(`tree ${tree} `, `${part}: `));
  const table = record.frame?.table ? '\nThe frame moved beyond the noise: put `node tools/certify.mjs table` in the PR\'s body.' : '';
  return { ok: true, record, run: did, message: `certify: passed and recorded for tree ${tree}\n  ${ran.join('\n  ')}${table}\nPush, then: node tools/certify.mjs post` };
}

/** The tests the three steps passed between them, or undefined when one's count couldn't be read. */
function testsIn(passed) {
  const counts = TEST_STEPS.filter((name) => passed[name]).map((name) => passed[name].tests);
  return counts.every((n) => typeof n === 'number') ? counts.reduce((sum, n) => sum + n, 0) : undefined;
}

/** The frame's table from the record for HEAD's tree, for the PR's body (#1899): '' when nothing moved beyond the noise or nothing was timed. */
export function table(io) {
  const record = io.load(where(io).tree);
  if (!record) return { ok: false, message: 'certify: no record for this tree. Run node tools/certify.mjs first.' };
  const t = record.frame?.table;
  return { ok: true, message: t ? `### The frame as the laptop, main → this branch\n\n${t}` : '' };
}

/** Posts the saved record for HEAD's tree as commit statuses on HEAD. Returns `{ ok, message, posted? }`. */
export function post(io) {
  const files = untidy(io);
  if (files.length) return { ok: false, message: dirtyRefusal(files) };
  const { tree, head } = where(io);
  const statuses = toPost(io.load(tree), tree);
  if (!statuses.length) return { ok: false, message: `certify: no passing record for tree ${tree}. Run node tools/certify.mjs first.` };
  if (!io.onGitHub(head)) return { ok: false, message: `certify: GitHub doesn't have commit ${head} yet. Push first, then post.` };
  for (const status of statuses) io.status(head, status);
  return { ok: true, posted: statuses, message: `certify: posted on ${head}\n${statuses.map((s) => `  ${s.context}: ${s.description}`).join('\n')}` };
}

// Reading the certificate in CI (#1523). The Changes job runs `check` on the merge commit it checked out; a part whose verdict is certified skips
// its job, and the Test gate passes on the verdict instead.

/**
 * Paths that always run in full: the runner's install and the jobs themselves, which a local run can't speak for, and what decides which test
 * files a local run leaves out (#2065). A trailing / is a folder.
 */
export const FULL_RUN = ['.github/', 'package.json', 'package-lock.json', 'mise.toml', 'tools/certify.mjs', 'tools/certifyOrder.mjs', 'tools/testReach.mjs'];
/** How a push to an open PR waits for `post`, which can only run once the push has started the workflow: a look every 5 s for 20 s. */
export const WAIT = { every: 5000, for: 20000 };

/** The changed paths that force a full run. */
export function forcesFull(paths) {
  return paths.map((p) => p.trim()).filter((p) => p && FULL_RUN.some((f) => (f.endsWith('/') ? p.startsWith(f) : p === f)));
}

/** The tree a status's description names (`describe` puts it first), or null. */
export function treeOf(description = '') {
  return /^tree ([0-9a-f]{40})\b/.exec(description ?? '')?.[1] ?? null;
}

/** The newest status for a context: GitHub lists newest first, but sorting by time doesn't lean on that. */
export function newest(statuses, context) {
  return statuses.filter((s) => s.context === context).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? null;
}

/**
 * The verdict for each part: `{ certified, why, status? }`. `files` are the PR's changed paths, `statuses` those on its head commit as the API
 * gives them, `owner` the repo owner's login and `tree` the tree of the merge commit CI checked out.
 */
export function verdict({ files, statuses, owner, tree }) {
  const forced = forcesFull(files);
  const result = {};
  for (const [part, context] of Object.entries(CONTEXTS)) {
    const status = newest(statuses, context);
    const no = (why) => ({ certified: false, why });
    if (forced.length) result[part] = no(`the PR changes ${forced.slice(0, 3).join(', ')}${forced.length > 3 ? ' and more' : ''}, so it runs in full`);
    else if (!status) result[part] = no(`no ${context} status on the head commit`);
    else if (status.state !== 'success') result[part] = no(`the newest ${context} is ${status.state}`);
    else if (status.creator?.login !== owner) result[part] = no(`the newest ${context} was posted by ${status.creator?.login ?? 'nobody'}, not ${owner}`);
    else if (treeOf(status.description) !== tree) result[part] = no(`the newest ${context} is for tree ${treeOf(status.description) ?? 'none'}, not the merge's ${tree} (rebase on main and certify again)`);
    else result[part] = { certified: true, why: `${context} posted by ${owner} at ${status.created_at} for this tree`, status };
  }
  return result;
}

/** A line in the log for each part, saying why. */
export function verdictLines(result) {
  return Object.entries(result).map(([part, v]) => `${part}: ${v.certified ? 'certified' : 'not certified'}: ${v.why}`);
}

/** What the gate prints in the job summary for the parts certified, where their jobs' results would have been. */
export function summary(result) {
  const rows = Object.values(result).filter((v) => v.certified).map(({ status: s }) => `| ${s.context} | ${s.description} | ${s.creator.login} | ${s.created_at} |`);
  if (!rows.length) return '';
  return ['### Certified locally, so not run here', '', '| Status | Description | Posted by | At |', '| --- | --- | --- | --- |', ...rows].join('\n');
}

/** The Changes job's outputs: the two verdicts, and the summary as a many-line value. */
export function outputs(result) {
  const text = summary(result);
  const mark = `CERTIFIED_${Math.random().toString(36).slice(2)}`;
  return [`unit_certified=${result.unit.certified}`, `smoke_certified=${result.smoke.certified}`, `certified_summary<<${mark}`, text, mark].join('\n');
}

/**
 * Reads the statuses and gives the verdict. `io` gives the PR's files, its head commit, the owner, the merge's tree, the event's action, the
 * statuses on a commit, and sleep, so the tests give it stand-ins. Only a push to an open PR (`synchronize`) waits, and only while a part CI needs
 * has no `local/` status at all; a forced full run doesn't look.
 */
export async function check(io) {
  const files = await io.files();
  const [head, owner, tree] = await Promise.all([io.head(), io.owner(), io.tree()]);
  const needed = partsNeeded(files);
  const waiting = io.action === 'synchronize' && !forcesFull(files).length;
  let statuses = await io.statuses(head);
  const missing = () => Object.entries(CONTEXTS).some(([part, context]) => needed[part] && !newest(statuses, context));
  for (let waited = 0; waiting && missing() && waited < WAIT.for; waited += WAIT.every) {
    await io.sleep(WAIT.every);
    statuses = await io.statuses(head);
  }
  return verdict({ files, statuses, owner, tree });
}

/** The real gh and git for `check`, for PR `pr`. */
function realCheckIo(pr) {
  const gh = (args) => {
    const run = spawnSync('gh', ['api', ...args], { encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`certify: gh api ${args[0]} failed: ${run.stderr.trim()}`);
    return run.stdout;
  };
  const json = (args) => JSON.parse(gh(args));
  return {
    action: process.env.PR_ACTION ?? '',
    // A list that fails to load throws, never comes back empty: an empty list forces no full run, so a .github/ change could skip on it.
    files: () => gh(['--paginate', `repos/{owner}/{repo}/pulls/${pr}/files`, '--jq', '.[].filename']).split('\n'),
    head: () => json([`repos/{owner}/{repo}/pulls/${pr}`]).head.sha,
    owner: () => json(['repos/{owner}/{repo}']).owner.login,
    tree: () => execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim(),
    statuses: (sha) => json([`repos/{owner}/{repo}/commits/${sha}/statuses?per_page=100`]),
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  };
}

/** The CPU used by every process outside `pid` and what it started, from `ps -Ao pid=,ppid=,%cpu=` (100 is one core). */
export function othersCpu(ps, pid) {
  const rows = ps.split('\n').map((l) => l.trim().split(/\s+/).map(Number)).filter((r) => r.length === 3 && r.every(Number.isFinite));
  const ours = new Set([pid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [p, parent] of rows) if (!ours.has(p) && ours.has(parent)) ours.add(p), (grew = true);
  }
  return rows.filter(([p]) => !ours.has(p)).reduce((sum, [, , cpu]) => sum + cpu, 0);
}

/**
 * What a build folder holds (#1987): every file's path, size and when it was made or last changed (its ctime, which nothing can set back), as
 * one hash. A build empties `dist/` and writes every file afresh, so any build since, of whatever files, changes it. '' with no folder.
 */
export function distMark(root) {
  if (!existsSync(root)) return '';
  const lines = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()
    .map((file) => {
      const { size, ctimeMs } = statSync(file);
      return `${file} ${size} ${ctimeMs}`;
    });
  return createHash('sha256').update(lines.join('\n')).digest('hex');
}

/** The real git, npm, gh and files. */
function realIo({ solo = false } = {}) {
  const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
  const dir = join(git(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim(), 'certify');
  const unitJson = join(tmpdir(), `certify-unit-${process.pid}.json`);
  const gh = (args) => spawnSync('gh', ['api', ...args], { encoding: 'utf8' });
  const queue = join(dir, 'queue');
  const progressDir = join(dir, 'progress');
  const top = git(['rev-parse', '--show-toplevel']).trim();
  const failedFile = join(dir, 'failed', `${basename(top)}.json`);
  const readJson = (file) => {
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return null; // none, or not whole
    }
  };
  return {
    git,
    unitJson,
    now: () => Date.now(),
    say: (line) => console.log(line),
    report: (lines) => console.log(lines),
    turn: {
      pid: process.pid,
      worktree: git(['rev-parse', '--show-toplevel']).trim(),
      list: () => (existsSync(queue) ? readdirSync(queue) : []),
      write(name, info) {
        mkdirSync(queue, { recursive: true });
        writeFileSync(join(queue, name), `${JSON.stringify(info)}\n`);
      },
      read(name) {
        try {
          return JSON.parse(readFileSync(join(queue, name), 'utf8'));
        } catch {
          return null; // gone, or still being written
        }
      },
      remove: (name) => rmSync(join(queue, name), { force: true }),
      alive: (pid) => stillARun(spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' })),
      // Waits without spinning: the run is synchronous from end to end (its steps are `spawnSync`).
      sleep: (ms) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
    },
    measureFrame(which) {
      const out = join(tmpdir(), `certify-frame-${process.pid}-${which}.json`);
      // Main is the commit the branch is on, not whatever origin/main has moved to since: a throwaway worktree of it, built (perf.mjs --main).
      const where = which === 'main' ? ['--main', '--at', git(['merge-base', 'HEAD', 'origin/main']).trim()] : ['--no-build'];
      console.log(`\ncertify: frame, ${which} (node tools/perf.mjs --short ${where.join(' ')})`);
      const perf = limited('node', ['tools/perf.mjs', '--short', ...where, '--out', out]);
      const ran = spawnSync(perf.cmd, perf.args, { stdio: 'inherit' });
      try {
        return ran.status === 0 ? JSON.parse(readFileSync(out, 'utf8')) : null;
      } catch {
        return null;
      } finally {
        rmSync(out, { force: true });
      }
    },
    othersCpu: () => othersCpu(spawnSync('ps', ['-Ao', 'pid=,ppid=,%cpu='], { encoding: 'utf8' }).stdout ?? '', process.pid),
    // How many commits origin/main has that this branch doesn't, or null when GitHub couldn't be asked: said, and never a reason to refuse.
    behind() {
      const fetched = spawnSync('git', ['fetch', '-q', 'origin', 'main'], { encoding: 'utf8', timeout: 60_000 });
      if (fetched.status === 0) return Number(git(['rev-list', '--count', 'HEAD..origin/main']));
      console.log(`certify: could not fetch origin/main, so whether this branch is behind it is not known: ${(fetched.stderr ?? '').trim().split('\n')[0]}`);
      return null;
    },
    inMain: (head) => spawnSync('git', ['merge-base', '--is-ancestor', head, 'origin/main']).status === 0, // `behind` has just fetched it
    recheck() {
      const n = /^issue-(\d+)/.exec(git(['rev-parse', '--abbrev-ref', 'HEAD']).trim())?.[1];
      if (solo || !n) return { issue: null };
      const got = spawnSync('gh', ['issue', 'view', n, '--json', 'labels,body,comments'], { encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 26 });
      if (got.status !== 0) {
        console.log(`certify: could not read issue #${n}, so whether it was rechecked is not known`);
        return { issue: null };
      }
      const issue = JSON.parse(got.stdout);
      const lines = [...git(['diff', '--shortstat', 'origin/main...HEAD']).matchAll(/(\d+) (?:insertion|deletion)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
      // When it was written, which a rebase keeps, not when it was last committed.
      const since = git(['log', '--reverse', '--format=%aI', 'origin/main..HEAD']).split('\n')[0];
      return { issue: { ...issue, labels: issue.labels.map((label) => label.name) }, lines, since };
    },
    // In a process of its own, as it lists the source with packages CI's Changes job, running `check` from this file, doesn't have.
    order(changed, leftOut) {
      const ran = spawnSync(process.execPath, [ORDER], { input: JSON.stringify({ changed, leftOut, failed: readJson(failedFile) ?? [] }), encoding: 'utf8', timeout: REACH_LIMIT_S * 1000, maxBuffer: 1 << 24 });
      if (ran.status === 0) return JSON.parse(ran.stdout);
      console.log(`certify: running the tests in one step, as tools/certifyFirst.mjs failed: ${(ran.stderr ?? '').trim().split('\n')[0]}`);
      return NO_ORDER;
    },
    unitFailed() {
      const files = failedFiles(readJson(unitJson), top);
      rmSync(unitJson, { force: true });
      return files;
    },
    saveFailed(files) {
      if (!files.length) return rmSync(failedFile, { force: true });
      mkdirSync(join(dir, 'failed'), { recursive: true });
      writeFileSync(failedFile, `${JSON.stringify(files)}\n`);
    },
    issueBody() {
      const n = /^issue-(\d+)/.exec(git(['rev-parse', '--abbrev-ref', 'HEAD']).trim())?.[1];
      const got = n ? spawnSync('gh', ['issue', 'view', n, '--json', 'body', '--jq', '.body'], { encoding: 'utf8' }) : null;
      return got?.status === 0 ? got.stdout : '';
    },
    exec(step) {
      console.log(`\ncertify: ${step.name} (${step.cmd} ${step.args.join(' ')})`);
      const run = limited(step.cmd, step.args);
      return spawnSync(run.cmd, run.args, { stdio: 'inherit', env: envFor(step, process.env) }).status ?? 1;
    },
    // Two steps at once (#2064): this run is synchronous from end to end, so a child of its own (`together`, below) starts both, waits for both
    // and prints each one's output whole; what each came to is read back from a file.
    together(stage) {
      const spec = join(tmpdir(), `certify-together-${process.pid}.json`);
      const out = `${spec}.out`;
      console.log(`\ncertify: ${stage.map((step) => step.name).join(' and ')}, side by side: each one's output follows when it has ended`);
      writeFileSync(spec, JSON.stringify(stage.map((step) => ({ name: step.name, cmd: step.cmd, args: step.args, env: envFor(step, process.env) }))));
      try {
        spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'together', spec, out], { stdio: 'inherit' });
        return JSON.parse(readFileSync(out, 'utf8'));
      } catch {
        return stage.map((step) => ({ name: step.name, code: 1, why: 'the two could not be run side by side' }));
      } finally {
        rmSync(spec, { force: true });
        rmSync(out, { force: true });
      }
    },
    log(line) {
      mkdirSync(dir, { recursive: true });
      appendFileSync(join(dir, 'log.jsonl'), `${JSON.stringify(line)}\n`);
    },
    readLog() {
      try {
        return readFileSync(join(dir, 'log.jsonl'), 'utf8').split('\n').filter(Boolean).flatMap((line) => {
          try {
            return [JSON.parse(line)];
          } catch {
            return []; // a line cut short by a run that was stopped as it wrote
          }
        });
      } catch {
        return [];
      }
    },
    // Which test files dress a girl and whether the change reaches them (#2065), from the tool in a process of its own, as it reads the whole
    // tree with espree, which CI's Changes job, running `check` from this file without installing anything, does not have.
    testReach(changed) {
      const ran = spawnSync(process.execPath, [TEST_REACH, '--json', ...changed], { encoding: 'utf8', timeout: REACH_LIMIT_S * 1000, maxBuffer: 1 << 24 });
      const why = (ran.stderr ?? '').split('\n').find((line) => line.startsWith('testReach'));
      if (ran.status !== 0) throw new Error(why ?? `it ended with ${ran.error?.message ?? `exit ${ran.status}`}`);
      return JSON.parse(ran.stdout);
    },
    unitTests() {
      try {
        return JSON.parse(readFileSync(unitJson, 'utf8')).numPassedTests;
      } catch {
        return undefined;
      } finally {
        rmSync(unitJson, { force: true });
      }
    },
    save(record) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${record.tree}.json`), `${JSON.stringify(record, null, 1)}\n`);
    },
    load(tree) {
      const file = join(dir, `${tree}.json`);
      return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    },
    // The steps a run that failed kept (#1987), in a folder of their own: `load` never reads them, so nothing kept is ever posted.
    saveProgress(kept) {
      mkdirSync(progressDir, { recursive: true });
      // Written whole and then renamed, so a run stopped mid-write leaves the last good progress rather than half a file.
      const part = join(progressDir, `${kept.tree}.${process.pid}.tmp`);
      writeFileSync(part, `${JSON.stringify(kept, null, 1)}\n`);
      renameSync(part, join(progressDir, `${kept.tree}.json`));
    },
    distMark: () => distMark(join(git(['rev-parse', '--show-toplevel']).trim(), 'dist')),
    loadProgress(tree) {
      try {
        return JSON.parse(readFileSync(join(progressDir, `${tree}.json`), 'utf8'));
      } catch {
        return null; // none, or half written by a run that was stopped: start from the beginning
      }
    },
    clearProgress: (tree) => rmSync(join(progressDir, `${tree}.json`), { force: true }),
    onGitHub: (sha) => gh([`repos/{owner}/{repo}/commits/${sha}`, '--silent']).status === 0,
    status(sha, { context, description }) {
      const sent = gh([`repos/{owner}/{repo}/statuses/${sha}`, '-f', 'state=success', '-f', `context=${context}`, '-f', `description=${description}`, '--silent']);
      if (sent.status !== 0) throw new Error(`certify: posting ${context} failed: ${sent.stderr.trim()}`);
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const command = process.argv[2] ?? 'run';
  if (command === 'check') {
    const pr = process.argv[3];
    if (!/^\d+$/.test(pr ?? '')) {
      console.error('usage: node tools/certify.mjs check <pr>');
      process.exit(2);
    }
    // Any failure here is a verdict of not certified, never a job skipped: both run in full.
    let result;
    try {
      result = await check(realCheckIo(pr));
    } catch (error) {
      const no = { certified: false, why: `the check failed (${error.message}), so it runs in full` };
      result = { unit: no, smoke: no };
    }
    console.log(verdictLines(result).join('\n'));
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${outputs(result)}\n`);
    process.exit(0);
  }
  // Not for a session to run: how a run starts two steps at once (`io.together`), given the steps in one file and where to write what each came to.
  if (command === 'together') {
    const [spec, out] = process.argv.slice(3);
    const results = await together(JSON.parse(readFileSync(spec, 'utf8')));
    writeFileSync(out, JSON.stringify(results));
    // Not process.exit: each part's whole log has just been written to stdout, and through a pipe an exit here cuts it off at the pipe's
    // buffer (64 KB on a Mac), which on a failing run is where the failure's own lines are. Left to end by itself, all of it arrives.
    process.exitCode = results.every((result) => result.code === 0) ? 0 : 1;
  } else {
    // The Chrome crash reporters left on the Mac, counted and those of worktrees that have gone stopped, before each run (#2161): only its line,
    // never a reason to fail the run.
    if (command === 'run') {
      const strays = spawnSync(process.execPath, [STRAYS, '--stop'], { encoding: 'utf8', timeout: 30_000 });
      console.log(`${strays.stdout ?? ''}${strays.stderr ?? ''}`.trim() || 'strays: could not be counted');
    }
    const commands = { run: certify, post, table, log };
    if (!commands[command]) {
      console.error('usage: node tools/certify.mjs [run --solo | post | table | log | check <pr>]');
      process.exit(2);
    }
    const result = commands[command](realIo({ solo: process.argv.includes('--solo') }));
    (result.ok ? console.log : console.error)(result.message);
    process.exit(result.ok ? 0 : 1);
  }
}
