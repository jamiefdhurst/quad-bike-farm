#!/usr/bin/env node
// Counts a Claude Code transcript's tool calls by kind, the time after each kind and the context at its peak, without printing the
// transcript (#2162). Every step reads the whole context again, so this is where an issue's time went.
//   node tools/stepCount.mjs <transcript.jsonl | agent id | session id> ...
// An id is looked for under ~/.claude/projects/: a subagent's as <session>/subagents/agent-<id>.jsonl, a session's as <id>.jsonl.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The step budget a session stops at to report where its steps went (`.claude/commands/todo.md`, "Fewer steps").
export const STEP_BUDGET = 150;

// A gap longer than this between two calls is somebody away, not the step's time.
const IDLE_MS = 3600e3;

const CD = String.raw`^\s*(cd [^;&|]+&&\s*)?`;
// A Bash command's kind, the first that matches. Order matters: a shot or a certified run often has `node` or `npm` in it too.
const BASH_KINDS = [
  ['shots', /shot\.mjs|bench\.mjs|puppeteer|-shots\.mjs/],
  ['certify', /certify\.mjs/],
  ['merge waits', /waitMerged|gh run watch|gh pr checks/],
  ['test runs', /vitest|npm test|npm run (lint|typecheck)|\btsc\b/],
  ['smoke/perf', /smoke|perf\.mjs|frameBudget|cost\.mjs/],
  ['issue tools', /issueCheck|issueLint|walkIssue|recheckRate|reviewPack|consolePath|fileIssue|nextTodo|worktree\.sh|stepCount/],
  ['edits', /\bsed -i|\bperl -[a-z]*i|\bgit apply\b/],
  ['git', new RegExp(CD + 'git ')],
  ['gh', new RegExp(CD + 'gh ')],
  ['reads', new RegExp(CD + String.raw`(sed -n|grep|rg|cat|head|tail|ls|find|wc|awk|diff)\b`)],
];

const TOOL_KINDS = {
  Edit: 'edits', MultiEdit: 'edits', Write: 'edits', NotebookEdit: 'edits',
  Read: 'reads', Grep: 'reads', Glob: 'reads',
  Agent: 'agents', Task: 'agents', SendMessage: 'agents',
};

/** The kind of one tool call: a tool's own kind, or a Bash command's by what it runs. */
export function kindOf(tool) {
  if (tool.name !== 'Bash') return TOOL_KINDS[tool.name] ?? 'other';
  const command = String(tool.input?.command ?? '');
  return BASH_KINDS.find(([, re]) => re.test(command))?.[0] ?? 'other bash';
}

/** Tallies a transcript's text: its calls by kind, the seconds from each call to the next by the first's kind, minutes from start to end and the context at its peak. */
export function countSteps(text) {
  const counts = {};
  const seconds = {};
  let first = null;
  let last = null;
  let peak = 0;
  let prev = null;
  for (const line of text.split('\n')) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const time = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
    if (Number.isFinite(time)) { first ??= time; last = time; }
    const usage = entry.message?.usage;
    if (usage) peak = Math.max(peak, (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0));
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue;
    for (const block of entry.message.content) {
      if (block.type !== 'tool_use') continue;
      const kind = kindOf(block);
      counts[kind] = (counts[kind] ?? 0) + 1;
      if (prev && Number.isFinite(time) && time - prev.time < IDLE_MS) seconds[prev.kind] = (seconds[prev.kind] ?? 0) + (time - prev.time) / 1000;
      if (Number.isFinite(time)) prev = { kind, time };
    }
  }
  const steps = Object.values(counts).reduce((a, b) => a + b, 0);
  return { steps, counts, seconds, minutes: first === null ? 0 : Math.round((last - first) / 60000), peak };
}

/** The short report: one line of totals, one of counts by kind and one of the time after each kind, most first. */
export function formatSteps(name, { steps, counts, seconds, minutes, peak }) {
  const byCount = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  const byTime = Object.entries(seconds).sort((a, b) => b[1] - a[1]).map(([k, s]) => `${k} ${Math.round(s / 60)}m`).join(', ');
  const over = steps > STEP_BUDGET ? `, over the budget of ${STEP_BUDGET}` : '';
  return `${name}: ${steps} steps over ${minutes} min, context peak ${Math.round(peak / 1000)}k${over}\n  by kind: ${byCount || 'none'}\n  time after each: ${byTime || 'none'}`;
}

/** Every transcript under `root`: each session's, and each of its subagents'. */
function transcripts(root) {
  if (!existsSync(root)) return [];
  const found = [];
  for (const project of readdirSync(root, { withFileTypes: true })) {
    if (!project.isDirectory()) continue;
    const dir = join(root, project.name);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.jsonl')) found.push(join(dir, entry.name));
      const agents = join(dir, entry.name, 'subagents');
      if (entry.isDirectory() && existsSync(agents)) {
        for (const name of readdirSync(agents)) if (name.endsWith('.jsonl')) found.push(join(agents, name));
      }
    }
  }
  return found;
}

/**
 * A transcript's path: a path as given, a subagent's or a session's id under `root` (each project's folder), or `newest`, the one
 * written last, which is the transcript of the session asking, as its own call is the last line written.
 */
export function findTranscript(arg, root = join(homedir(), '.claude', 'projects')) {
  if (arg.endsWith('.jsonl') || existsSync(arg)) return existsSync(arg) ? arg : null;
  const all = transcripts(root);
  if (arg === 'newest') return all.map((file) => ({ file, at: statSync(file).mtimeMs })).sort((a, b) => b.at - a.at)[0]?.file ?? null;
  return all.find((file) => basename(file) === `agent-${arg}.jsonl`) ?? all.find((file) => basename(file) === `${arg}.jsonl`) ?? null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('usage: node tools/stepCount.mjs <transcript.jsonl | agent id | session id> ...');
    process.exit(2);
  }
  let missing = 0;
  for (const arg of args) {
    const file = findTranscript(arg);
    if (!file) { console.error(`stepCount: no transcript for ${arg}`); missing++; continue; }
    console.log(formatSteps(basename(file, '.jsonl'), countSteps(readFileSync(file, 'utf8'))));
  }
  process.exit(missing ? 1 : 0);
}
