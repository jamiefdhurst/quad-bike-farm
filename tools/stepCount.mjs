#!/usr/bin/env node
// Counts a Claude Code transcript's tool calls by kind, the time after each kind and the context at its peak, without printing the
// transcript (#2162). Every step reads the whole context again, so this is where an issue's time went.
//   node tools/stepCount.mjs <transcript.jsonl | agent id | session id | newest> ...
// An id is looked for under ~/.claude/projects/: a subagent's as <session>/subagents/agent-<id>.jsonl, a session's as <id>.jsonl.
// `newest` is the asking session's own: the transcript written last whose last call is this command.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The step budget a session stops at to report where its steps went (`.claude/commands/todo.md`, "Fewer steps").
export const STEP_BUDGET = 150;

// A gap longer than this between two calls is somebody away, not the step's time.
const IDLE_MS = 3600e3;

// A Bash command's kind, by how one of its parts starts, the first kind any part has. Order matters: a certified run or a shot
// often follows a `git add` in the same call. Anchored to a part's start, so a grep for "vitest" or a commit message naming it is
// a read or a commit, not a test run.
const BASH_KINDS = [
  ['shots', /^node \S*(shot|bench|-shots)\.mjs|puppeteer/],
  ['certify', /^node tools\/certify\.mjs/],
  ['merge waits', /^(node tools\/waitMerged|gh run watch|gh pr checks)/],
  ['test runs', /^(npx vitest|npm test|npm run (lint|typecheck)|npx (tsc|eslint)|tsc)\b/],
  ['smoke/perf', /^(npm run smoke|node tools\/(smoke|perf|frameBudget|cost)\S*)/],
  ['issue tools', /^(node )?tools\/(issueCheck|issueLint|walkIssue|recheckRate|reviewPack|consolePath|fileIssue|nextTodo|worktree|stepCount)/],
  ['edits', /^(sed -i|perl -\S*i|git apply|cat >|tee )/],
  ['git', /^git /],
  ['gh', /^gh /],
  ['reads', /^(sed -n|grep|rg|cat|head|tail|ls|find|wc|awk|diff)\b/],
];

const TOOL_KINDS = {
  Edit: 'edits', MultiEdit: 'edits', Write: 'edits', NotebookEdit: 'edits',
  Read: 'reads', Grep: 'reads', Glob: 'reads',
  Agent: 'agents', Task: 'agents', SendMessage: 'agents',
};

/** A command's parts, split at `&&`, `;`, `|` and new lines, each without a leading `cd`, time limit or `timeout`. */
function commandParts(command) {
  return command.split(/&&|\|\||[;|\n]/).map((part) => part.trim().replace(/^(node tools\/limit\.mjs \d+|timeout \d+)\s+/, ''));
}

/** The kind of one tool call: a tool's own kind, or a Bash command's by what it runs. */
export function kindOf(tool) {
  if (tool.name !== 'Bash') return TOOL_KINDS[tool.name] ?? 'other';
  const parts = commandParts(String(tool.input?.command ?? ''));
  return BASH_KINDS.find(([, re]) => parts.some((part) => re.test(part)))?.[0] ?? 'other bash';
}

/** Tallies a transcript's text: its calls by kind, the seconds from each call to the next by the first's kind, the minutes it ran (gaps over an hour left out) and the context at its peak. */
export function countSteps(text) {
  const counts = {};
  const seconds = {};
  let active = 0;
  let last = null;
  let peak = 0;
  let prev = null;
  for (const line of text.split('\n')) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const time = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
    if (Number.isFinite(time)) {
      if (last !== null && time - last < IDLE_MS) active += time - last;
      last = time;
    }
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
  return { steps, counts, seconds, minutes: Math.round(active / 60000), peak };
}

/** The short report: one line of totals, one of counts by kind and one of the time after each kind, most first. */
export function formatSteps(name, { steps, counts, seconds, minutes, peak }) {
  const byCount = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  const byTime = Object.entries(seconds).sort((a, b) => b[1] - a[1]).map(([k, s]) => `${k} ${Math.round(s / 60)}m`).join(', ');
  const over = steps > STEP_BUDGET ? `, over the budget of ${STEP_BUDGET}` : '';
  return `${name}: ${steps} steps over ${minutes} min, context peak ${Math.round(peak / 1000)}k${over}\n  by kind: ${byCount || 'none'}\n  time after each: ${byTime || 'none'}`;
}

/** The last tool call in a transcript's text, or null. */
export function lastToolUse(text) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    let entry;
    try { entry = JSON.parse(lines[i]); } catch { continue; }
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue;
    const calls = entry.message.content.filter((block) => block.type === 'tool_use');
    if (calls.length) return calls[calls.length - 1];
  }
  return null;
}

/** Whether a transcript's last call asks for its own count, which marks it as the asker's: a parent and other sessions write too. */
function asksForNewest(file) {
  const call = lastToolUse(readFileSync(file, 'utf8'));
  return call?.name === 'Bash' && /stepCount\.mjs\b.*\bnewest\b/.test(String(call.input?.command ?? ''));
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
 * A transcript's path: a path as given, a subagent's or a session's id under `root` (each project's folder), or `newest`, the
 * asking session's own: of the transcripts written last, the first whose last call is `stepCount.mjs newest`.
 */
export function findTranscript(arg, root = join(homedir(), '.claude', 'projects')) {
  if (arg.endsWith('.jsonl') || existsSync(arg)) return existsSync(arg) ? arg : null;
  const all = transcripts(root);
  if (arg === 'newest') {
    const recent = all.map((file) => ({ file, at: statSync(file).mtimeMs })).sort((a, b) => b.at - a.at).slice(0, 20);
    return recent.find(({ file }) => asksForNewest(file))?.file ?? null;
  }
  return all.find((file) => basename(file) === `agent-${arg}.jsonl`) ?? all.find((file) => basename(file) === `${arg}.jsonl`) ?? null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('usage: node tools/stepCount.mjs <transcript.jsonl | agent id | session id | newest> ...');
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
