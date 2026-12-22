// Certifies a local run of what CI runs, so the Test workflow need not run it all again (#1519). The tests ran in the worktree and then again in
// CI, about 20 billed minutes a run. This runs them the way CI does (CI's smoke test plays the build and holds the coverage floors, which a plain
// `npm run smoke` does not) and records that they passed against the exact files tested: the tree of HEAD, not the commit, so the record still
// stands for the same files under another commit (CI tests the PR merged with main, a commit of its own) and never for different ones.
//
//   node tools/certify.mjs         runs what CI would for this branch's changes, and saves a record if all of it passed
//   node tools/certify.mjs post    posts the record for HEAD's tree as commit statuses local/unit and local/smoke on HEAD (push first)
//   node tools/certify.mjs check <pr>   says whether CI may skip Unit and Smoke for the PR, from those statuses (the Changes job runs it, #1523)
//   node tools/certify.mjs table   prints the frame's before-and-after table for HEAD's tree, for the PR's body, when it moved beyond the noise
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
// Each step has a time limit (STEP_LIMIT_MIN, through tools/limit.mjs), so a step that hangs stops with all it started and fails the run, and
// the runs queued behind it go on. The wait for a turn has none of its own: the run ahead is held to the same limits.
//
// A run that fails starts again where it stopped (#1987): each step that passed on a clean worktree is kept beside the records, for that tree
// and that HEAD only, and the next run on both skips it. The build is kept only while `dist/` is untouched since it (`distMark`), and is made
// again otherwise before anything that uses it. Nothing kept is ever posted: the record `post` reads is written only when every step has passed.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { needsChecks, needsSmoke } from './ciChanges.mjs';
import { BUSY_CPU, confirmed, costAllowance, frameLines, frameVerdict } from './frameCheck.mjs';
import { report } from './perfReport.mjs';

/** The commit status each part is posted as. */
export const CONTEXTS = { unit: 'local/unit', smoke: 'local/smoke' };
/** GitHub cuts a status's description off at this many characters. */
export const DESCRIPTION_MAX = 140;
/** Minutes any one step, or one timing of the frame, may take (tools/limit.mjs). The longest, the unit tests, took about 10 on a busy Mac in December 2026. */
export const STEP_LIMIT_MIN = 30;
const LIMIT = fileURLToPath(new URL('./limit.mjs', import.meta.url));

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
// would record a run CI never makes: an undefined value here is taken out of the step's environment.
const AS_CI = { SMOKE_SECONDS: undefined, SMOKE_QUERY: undefined, SMOKE_CPU_THROTTLE: undefined };

/** A step's environment: the shell's, with the step's own values over it and whatever it sets to undefined taken out. */
export function envFor(step, base = {}) {
  const env = { ...base, ...step.env };
  for (const [key, value] of Object.entries(env)) if (value === undefined) delete env[key];
  return env;
}

/**
 * The commands for the parts, in order, as CI's jobs run them: the unit tests, the lint and the type check, then the build, the smoke test's load part on that build and its
 * play part on the dev server (which the coverage floors need). `unitJson` is where Vitest also writes its results, for the count of tests.
 */
export function steps(parts, unitJson = '') {
  const list = [];
  const report = unitJson ? ['--', '--reporter=default', '--reporter=json', `--outputFile.json=${unitJson}`] : [];
  if (parts.unit) list.push({ part: 'unit', name: 'unit', cmd: 'npm', args: ['test', ...report], env: {} });
  // The lint (#1883) goes with the unit tests: CI runs it in the Unit job, so a certified unit part has to have passed it too.
  if (parts.unit) list.push({ part: 'unit', name: 'lint', cmd: 'npm', args: ['run', 'lint'], env: {} });
  // The type check (#1889) goes with them too, as the Unit job's first shard runs it.
  if (parts.unit) list.push({ part: 'unit', name: 'typecheck', cmd: 'npm', args: ['run', 'typecheck'], env: {} });
  if (parts.smoke) {
    list.push(
      { part: 'smoke', name: 'build', cmd: 'npm', args: ['run', 'build'], env: {} },
      // SMOKE_DEV set in the shell would play the dev server and never the build: taken out for this step.
      { part: 'smoke', name: 'load', cmd: 'npm', args: ['run', 'smoke'], env: { ...AS_CI, SMOKE_PART: 'load', SMOKE_DEV: undefined } },
      { part: 'smoke', name: 'play', cmd: 'npm', args: ['run', 'smoke'], env: { ...AS_CI, SMOKE_PART: 'play', SMOKE_DEV: '1' } },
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

/**
 * What a run before kept that this one may skip, by step name: the steps from the first that passed, in order, up to the first that didn't.
 * Nothing for another tree or another HEAD, as a changed file or a new commit starts from the beginning.
 */
export function keptFrom(progress, tree, head, list) {
  if (!progress || progress.tree !== tree || progress.head !== head) return {};
  const kept = {};
  for (const step of list) {
    if (!progress.steps?.[step.name]) break;
    kept[step.name] = progress.steps[step.name];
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

/** A status's description: the tree first, as that is what CI compares, then what ran. */
export function describe(tree, part, result) {
  const what = part === 'unit'
    ? `${result.tests ?? '?'} tests in ${result.seconds.unit} s`
    : Object.entries(result.seconds).map(([name, s]) => `${name} ${s} s`).join(', ');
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
export const TURN = { every: 5000, settle: 200 };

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

const changedParts = (io) => partsNeeded(io.git(['diff', '--name-only', 'origin/main...HEAD']).split('\n'));
const PROSE_ALONE = { ok: true, message: 'certify: this branch changes prose alone, so CI runs neither the unit tests nor the smoke test. Nothing to certify.' };

/**
 * Runs what CI would and saves a record if all of it passed, once the runs that joined the queue before it have ended. `io` is everything it
 * touches (git, the commands, the clock, the record, the queue), so the tests give it stand-ins. Returns `{ ok, message, record? }`. A worktree
 * that isn't clean and a branch of prose alone are answered at once, without queueing.
 */
export function certify(io) {
  const before = untidy(io);
  if (before.length) return { ok: false, message: dirtyRefusal(before) };
  if (!changedParts(io).unit) return PROSE_ALONE;
  const giveBack = takeTurn(io);
  try {
    return runNow(io);
  } finally {
    giveBack();
  }
}

/**
 * The run itself. Everything is read again here, as the wait for a turn can be long: what is tested is what the worktree holds when it starts.
 * Each step that passes is kept (`io.saveProgress`) only once the worktree is seen clean and on the same tree after it, so a rerun skips only
 * what passed on these exact files (#1987); the record `post` reads is written only when every step has passed, this run or the one before.
 */
function runNow(io) {
  const before = untidy(io);
  if (before.length) return { ok: false, message: dirtyRefusal(before) };
  const { tree, head } = where(io);
  const parts = changedParts(io);
  if (!parts.unit) return PROSE_ALONE;
  const at = new Date(io.now()).toISOString();
  const list = steps(parts, io.unitJson);
  const progress = { tree, head, steps: keptFrom(io.loadProgress(tree), tree, head, list) };
  // `dist/` is the kept build's only if not one file in it has been made or changed since: a build empties it and writes every file afresh.
  const builtThen = progress.steps.build?.dist;
  const run = toRun(list, progress.steps, Boolean(builtThen) && io.distMark() === builtThen);
  const skipped = list.filter((step) => progress.steps[step.name] && !run.includes(step)).map((step) => step.name);
  if (skipped.length) io.say(`certify: kept from the run before on this tree and commit: ${skipped.join(', ')}`);
  for (const step of run) {
    const started = io.now();
    const { code, frame, why } = step.name === 'frame' ? frameStep(io) : { code: io.exec(step) };
    if (code !== 0) {
      const again = Object.keys(progress.steps).length ? ` What passed is kept: run it again on this commit and it starts at ${step.name}.` : '';
      return { ok: false, message: `certify: ${step.name} failed (${why || `exit ${code}`}), so nothing is recorded for ${tree}.${again}` };
    }
    const passed = { seconds: Math.round((io.now() - started) / 1000) };
    if (step.name === 'unit') passed.tests = io.unitTests();
    if (step.name === 'build') passed.dist = io.distMark();
    if (frame) passed.frame = frame;
    // A file edited or a commit made while it ran would keep or record something that was never tested as it now stands: nothing after it counts.
    const after = untidy(io);
    const kept = Object.keys(progress.steps).length ? ` The steps that passed before ${step.name} are kept for this commit.` : '';
    if (after.length) return { ok: false, message: `certify: these changed while it ran, so nothing is recorded:\n${after.map((f) => `  ${f}`).join('\n')}${kept}` };
    if (where(io).tree !== tree) return { ok: false, message: 'certify: HEAD moved while it ran, so nothing is recorded. Run it again.' };
    progress.steps[step.name] = passed;
    io.saveProgress(progress);
  }
  // The record, in the steps' own order whichever run each passed in, so a part's times read as they always have.
  const record = { tree, head, at };
  for (const step of list) {
    const passed = progress.steps[step.name];
    record[step.part] ??= { passed: true, seconds: {} };
    record[step.part].seconds[step.name] = passed.seconds;
    if (step.name === 'unit') record.unit.tests = passed.tests;
    if (passed.frame) record.frame = passed.frame;
  }
  io.save(record);
  io.clearProgress(tree);
  const ran = Object.keys(CONTEXTS).filter((part) => record[part]).map((part) => describe(tree, part, record[part]).replace(`tree ${tree} `, `${part}: `));
  const table = record.frame?.table ? '\nThe frame moved beyond the noise: put `node tools/certify.mjs table` in the PR\'s body.' : '';
  return { ok: true, record, message: `certify: passed and recorded for tree ${tree}\n  ${ran.join('\n  ')}${table}\nPush, then: node tools/certify.mjs post` };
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

/** Paths that always run in full: the runner's install and the jobs themselves, which a local run can't speak for. A trailing / is a folder. */
export const FULL_RUN = ['.github/', 'package.json', 'package-lock.json', 'mise.toml', 'tools/certify.mjs'];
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
function realIo() {
  const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
  const dir = join(git(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim(), 'certify');
  const unitJson = join(tmpdir(), `certify-unit-${process.pid}.json`);
  const gh = (args) => spawnSync('gh', ['api', ...args], { encoding: 'utf8' });
  const queue = join(dir, 'queue');
  const progressDir = join(dir, 'progress');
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
  const commands = { run: certify, post, table };
  if (!commands[command]) {
    console.error('usage: node tools/certify.mjs [post | table | check <pr>]');
    process.exit(2);
  }
  const result = commands[command](realIo());
  (result.ok ? console.log : console.error)(result.message);
  process.exit(result.ok ? 0 : 1);
}
