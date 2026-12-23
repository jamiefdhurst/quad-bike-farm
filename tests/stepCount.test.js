import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { STEP_BUDGET, countSteps, findTranscript, formatSteps, kindOf } from '../tools/stepCount.mjs';

// Where an issue's steps went, counted from its transcript (#2162). The fixture is a few hand-written lines in a transcript's shape.
const FIXTURE = new URL('./fixtures/stepCount.jsonl', import.meta.url);
const counted = countSteps(readFileSync(FIXTURE, 'utf8'));

describe('counting a transcript\'s steps', () => {
  it('counts the tool calls by kind, skipping lines that are not JSON', () => {
    expect(counted.steps).toBe(10);
    expect(counted.counts).toEqual({
      reads: 1, edits: 2, 'test runs': 1, shots: 1, git: 1, certify: 1, 'merge waits': 1, 'issue tools': 1, gh: 1,
    });
  });

  it('gives each call the time until the next, by its kind', () => {
    expect(counted.seconds).toEqual({
      reads: 60, edits: 60, 'test runs': 180, shots: 60, git: 60, certify: 600, 'merge waits': 1200, 'issue tools': 0,
    });
    expect(counted.minutes).toBe(37);
  });

  it('leaves a gap of over an hour out of the minutes it ran', () => {
    const at = (timestamp) => JSON.stringify({ type: 'user', timestamp });
    expect(countSteps([at('2026-12-23T10:00:00Z'), at('2026-12-23T10:05:00Z'), at('2026-12-23T13:05:00Z')].join('\n')).minutes).toBe(5);
  });

  it('takes the context at its peak as the input, cached and cache-written tokens together', () => {
    expect(counted.peak).toBe(45005);
  });

  it('prints the counts, the time after each and the peak in three lines', () => {
    const text = formatSteps('agent-x', counted);
    expect(text.split('\n')).toHaveLength(3);
    expect(text).toContain('agent-x: 10 steps over 37 min, context peak 45k');
    expect(text).toContain('by kind: edits 2, ');
    expect(text).toContain('time after each: merge waits 20m, certify 10m, test runs 3m');
    expect(text).not.toContain('over the budget');
  });

  it('says when a transcript is past the step budget', () => {
    expect(formatSteps('x', { ...counted, steps: STEP_BUDGET + 1 })).toContain(`over the budget of ${STEP_BUDGET}`);
  });

  it('sorts commands by what they run, a shot or a certified run before the node or git in them', () => {
    const bash = (command) => kindOf({ name: 'Bash', input: { command } });
    expect(bash('node tools/limit.mjs 15 node tools/shot.mjs --name coop')).toBe('shots');
    expect(bash('git add a && git commit -m x && node tools/certify.mjs')).toBe('certify');
    expect(bash('cd /w && git log --oneline')).toBe('git');
    expect(bash('perl -pi -e s/a/b/ x.md')).toBe('edits');
    expect(bash('echo hi')).toBe('other bash');
    expect(bash('grep -rn vitest .claude')).toBe('reads');
    expect(bash('sed -n 1,40p tools/shot.mjs')).toBe('reads');
    expect(bash('git commit -m "Run vitest once a round"')).toBe('git');
    expect(bash('cat > .scratch/x.md <<EOF')).toBe('edits');
    expect(kindOf({ name: 'Grep', input: {} })).toBe('reads');
    expect(kindOf({ name: 'Agent', input: {} })).toBe('agents');
    expect(kindOf({ name: 'ToolSearch', input: {} })).toBe('other');
  });
});

describe('finding a transcript by its id', () => {
  const root = mkdtempSync(join(tmpdir(), 'stepCount-'));
  mkdirSync(join(root, 'project', 'session-1', 'subagents'), { recursive: true });
  writeFileSync(join(root, 'project', 'session-1', 'subagents', 'agent-abc123.jsonl'), '');
  writeFileSync(join(root, 'project', 'session-1.jsonl'), '');
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('finds a subagent\'s under its session, a session\'s by its own id, and a path as given', () => {
    expect(findTranscript('abc123', root)).toBe(join(root, 'project', 'session-1', 'subagents', 'agent-abc123.jsonl'));
    expect(findTranscript('session-1', root)).toBe(join(root, 'project', 'session-1.jsonl'));
    expect(findTranscript(FIXTURE.pathname, root)).toBe(FIXTURE.pathname);
    expect(findTranscript('nobody', root)).toBeNull();
  });

  it('finds as `newest` the transcript written last whose last call asks for it, not a parent written after it', () => {
    const asker = join(root, 'project', 'session-1', 'subagents', 'agent-abc123.jsonl');
    const call = (command) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } });
    writeFileSync(asker, call('node tools/stepCount.mjs newest') + '\n');
    writeFileSync(join(root, 'project', 'session-1.jsonl'), call('git status') + '\n{"type":"queue-operation"}\n');
    utimesSync(asker, new Date(2026, 0, 1), new Date(2026, 0, 1));
    expect(findTranscript('newest', root)).toBe(asker);
  });
});
