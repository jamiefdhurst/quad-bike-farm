import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createArgs, fileIssue } from '../tools/fileIssue.mjs';
import { check, MESSAGE, runsIssueCreate } from '../tools/hooks/noBareIssueCreate.mjs';

const READY = 'Title: Amy forgets her line\nLabels: 🐛 bug, 👭 girls\nMilestone: 1 · The moved places\n\nShe stops mid-line.\n\n## Done when\n\n- `npm test` passes\n';
const NO_DONE_WHEN = 'Title: Amy forgets her line\nLabels: 🐛 bug, 🌾 world\n\nShe stops mid-line.\n';

/** A stand-in for gh that records each call and answers as `gh issue create` does. */
function stubGh() {
  const calls = [];
  const run = (args, input) => {
    calls.push({ args, input });
    return 'Creating issue in jamiefdhurst/quad-bike-sim\n\nhttps://github.com/jamiefdhurst/quad-bike-sim/issues/4242\n';
  };
  return { calls, run };
}

describe('filing an issue through the lint', () => {
  it('refuses a draft that fails the lint and creates nothing', () => {
    const gh = stubGh();
    const result = fileIssue(NO_DONE_WHEN, { run: gh.run });
    expect(result.ok).toBe(false);
    expect(result.problems.join('\n')).toMatch(/Done when/);
    expect(gh.calls).toEqual([]);
  });

  it('refuses a draft with no title or no labels', () => {
    const gh = stubGh();
    expect(fileIssue(READY.replace(/^Title:.*\n/, ''), { run: gh.run }).problems).toContain('no Title: line at the top of the draft');
    expect(fileIssue(READY.replace(/^Labels:.*\n/m, ''), { run: gh.run }).problems.join()).toMatch(/no Labels:/);
    expect(gh.calls).toEqual([]);
  });

  it('creates a passing draft once, with its title, labels, milestone and body', () => {
    const gh = stubGh();
    const result = fileIssue(READY, { run: gh.run });
    expect(result).toEqual({ ok: true, number: 4242, url: 'https://github.com/jamiefdhurst/quad-bike-sim/issues/4242' });
    expect(gh.calls).toHaveLength(1);
    expect(gh.calls[0].args).toEqual([
      'issue', 'create', '--title', 'Amy forgets her line', '--body-file', '-',
      '--label', '🐛 bug', '--label', '👭 girls', '--milestone', '1 · The moved places',
    ]);
    expect(gh.calls[0].input).toMatch(/^She stops mid-line\.[\s\S]*## Done when/);
  });

  it('files a question as it is, since the lint passes one until the label comes off', () => {
    const gh = stubGh();
    expect(fileIssue(NO_DONE_WHEN.replace('🐛 bug', '❓ question'), { run: gh.run }).ok).toBe(true);
    expect(gh.calls).toHaveLength(1);
  });

  it('leaves the milestone out when the draft has none', () => {
    expect(createArgs({ title: 't', labels: [{ name: '🔨 task' }], milestone: '' })).not.toContain('--milestone');
  });

  it('counts what a draft claims all of, with nothing passed to ask for it (#2011)', () => {
    const gh = stubGh();
    const result = fileIssue(READY.replace(/^Title:.*$/m, 'Title: Every random number comes from the seed'), { run: gh.run });
    expect(result.ok).toBe(false);
    expect(result.problems.join()).toContain('no Every: line');
    expect(gh.calls).toEqual([]);
  });
});

describe('the hook refusing a bare gh issue create', () => {
  const call = (command) => ({ tool_name: 'Bash', tool_input: { command } });

  it('refuses gh issue create, however it is run', () => {
    for (const c of [
      'gh issue create --title x',
      'cd /tmp && gh issue create --title x --body y',
      'echo hi; gh issue create',
      'GH_REPO=a/b gh issue create --title x',
      '/opt/homebrew/bin/gh issue create',
      'url=$(gh issue create --title x --body-file b.md)',
      'gh issue new --title x',
      "cat <<EOF | gh issue create --title x --body-file -\nbody\nEOF",
      `git commit -m "Don't" && gh issue create --title 'x'`,
      '{ gh issue create; }',
      'if true; then gh issue create; fi',
      'env GH_REPO=a/b gh issue create',
      'xargs gh issue create',
    ]) {
      expect(check(call(c)), c).toEqual({ refuse: true, message: MESSAGE });
    }
    expect(MESSAGE).toMatch(/tools\/fileIssue\.mjs/);
  });

  it('lets other gh commands, the tool itself and mere mentions through', () => {
    for (const c of [
      'gh issue list',
      'gh issue view 12 --comments',
      'node tools/fileIssue.mjs .scratch/x.md',
      'grep -rn "gh issue create" .claude',
      "git commit -m 'Refuse a bare gh issue create'",
      "cat > .scratch/x.md <<'EOF'\nfiled before with gh issue create\nEOF",
    ]) {
      expect(check(call(c)), c).toEqual({ refuse: false });
    }
  });

  it('only looks at Bash', () => {
    expect(check({ tool_name: 'Write', tool_input: { content: 'gh issue create' } })).toEqual({ refuse: false });
    expect(runsIssueCreate('')).toBe(false);
  });

  it('is run on every Bash call, and exits 2 with its message to refuse one', () => {
    const settings = JSON.parse(readFileSync(new URL('../.claude/settings.json', import.meta.url), 'utf8'));
    const bash = settings.hooks.PreToolUse.find((h) => h.matcher === 'Bash');
    expect(bash.hooks[0].command).toMatch(/tools\/hooks\/noBareIssueCreate\.mjs/);
    const script = new URL('../tools/hooks/noBareIssueCreate.mjs', import.meta.url).pathname;
    const refused = spawnSync('node', [script], { input: JSON.stringify(call('gh issue create --title x')), encoding: 'utf8' });
    expect(refused.status).toBe(2);
    expect(refused.stderr).toMatch(/tools\/fileIssue\.mjs/);
    const passed = spawnSync('node', [script], { input: JSON.stringify(call('gh issue list')), encoding: 'utf8' });
    expect(passed.status).toBe(0);
  });
});
