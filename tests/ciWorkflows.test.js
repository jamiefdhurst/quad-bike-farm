import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// GitHub bills every job rounded up to the minute, so a job of a few seconds costs a minute each time it starts. These hold the three savings
// of #1581 in place: read as text, since the repo has no YAML parser and the shapes asked about are simple.
const workflow = (name) => readFileSync(join(__dirname, '..', '.github', 'workflows', name), 'utf8');

/** The lines under a top-level key (`on:`, `jobs:`), comments and blank lines left out. */
function under(text, key) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l === `${key}:`);
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^\S/.test(l) && !l.startsWith('#'));
  return (end < 0 ? rest : rest.slice(0, end)).filter((l) => l.trim() && !l.trim().startsWith('#'));
}

/** The keys one level down from a top-level key: the events under `on:`, the job ids under `jobs:`. */
const keysUnder = (text, key) => under(text, key).map((l) => /^ {2}([\w-]+):/.exec(l)?.[1]).filter(Boolean);

/** One job's lines, from its id to the next job. */
function job(text, id) {
  const lines = under(text, 'jobs');
  const start = lines.findIndex((l) => l.startsWith(`  ${id}:`));
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^ {2}\S/.test(l));
  return end < 0 ? rest : rest.slice(0, end);
}

describe('the Version label check', () => {
  const text = workflow('version-label.yml');
  const types = /^ {4}types: \[(.*)\]$/m.exec(text)?.[1].split(',').map((t) => t.trim());

  it('runs once for a PR opened with its labels: on opened, and never on labeled', () => {
    expect(types).toContain('opened');
    expect(types).not.toContain('labeled');
  });

  it('still runs for a push, a reopening and a label taken off', () => {
    expect(types).toEqual(expect.arrayContaining(['synchronize', 'reopened', 'unlabeled']));
  });

  it('never skips or cancels: a skipped check counts as passed and a cancelled one blocks auto-merge', () => {
    expect(keysUnder(text, 'jobs')).toEqual(['version-label']);
    expect(job(text, 'version-label').some((l) => /^ {4}if:/.test(l))).toBe(false);
    expect(text.split('\n').some((l) => /^concurrency:/.test(l))).toBe(false);
  });

  it('gives the labels a moment to land on opened alone, and reads them live each time', () => {
    const lines = job(text, 'version-label').join('\n');
    expect(lines).toMatch(/ACTION: \$\{\{ github\.event\.action \}\}/);
    expect(lines).toMatch(/tries=1; \[ "\$ACTION" = opened \] && tries=3/);
    expect(lines).toMatch(/sleep 5/);
    const loop = lines.slice(lines.indexOf('for try in'), lines.indexOf('done'));
    expect(loop).toMatch(/gh pr view "\$PR".*--json labels/);
    expect(loop).toMatch(/nextVersion\.mjs --check/);
  });
});

describe('the Test workflow', () => {
  const text = workflow('test.yml');

  it('has no job for the issue check alone', () => {
    expect(keysUnder(text, 'jobs')).toEqual(['Changes', 'Unit', 'Smoke', 'Test']);
    expect(text).not.toMatch(/needs\.Issue/);
  });

  it('runs the issue check in Changes, once, after the PR\'s files are read', () => {
    const changes = job(text, 'Changes').join('\n');
    expect(text.match(/tools\/issueCheck\.mjs pr /g)).toHaveLength(1);
    expect(changes).toMatch(/tools\/issueCheck\.mjs pr \$\{\{ github\.event\.pull_request\.number \}\}/);
    expect(changes.indexOf('tools/ciChanges.mjs')).toBeGreaterThan(-1);
    expect(changes.indexOf('tools/issueCheck.mjs')).toBeGreaterThan(changes.indexOf('tools/ciChanges.mjs'));
  });

  it('never lets a failed issue check through: the step has no continue-on-error, and the gate fails when Changes does', () => {
    expect(job(text, 'Changes').join('\n')).not.toMatch(/continue-on-error/);
    const gate = job(text, 'Test').join('\n');
    expect(gate).toMatch(/needs: \[Changes, Unit, Smoke\]/);
    expect(gate).toMatch(/\[ "\$\{\{ needs\.Changes\.result \}\}" = success \] \|\| \{.*exit 1; \}/);
  });
});

describe('the Deploy workflow', () => {
  const text = workflow('deploy.yml');

  it('runs only by hand', () => {
    expect(keysUnder(text, 'on')).toEqual(['workflow_dispatch']);
    expect(text).not.toMatch(/workflow_run/);
  });

  it('keeps its version input, to put an older release back', () => {
    expect(under(text, 'on').join('\n')).toMatch(/inputs:\n\s+version:/);
  });
});

describe('the Changes job\'s checkout (#2011)', () => {
  it('holds the folders an issue may count, as the check that closes one counts them there', () => {
    const lines = job(workflow('test.yml'), 'Changes').map((l) => l.trim());
    for (const folder of ['tools', 'src', 'tests', 'docs', '.claude']) expect(lines, folder).toContain(folder);
  });
});
