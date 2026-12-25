import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { check, wipesScratch } from '../tools/hooks/noScratchWipe.mjs';

const call = (command) => ({ tool_name: 'Bash', tool_input: { command } });

describe('the hook that keeps the shared .scratch folder', () => {
  it('refuses git clean that reaches ignored files, or names .scratch, and rm -r on .scratch itself', () => {
    for (const c of [
      'git -C /Users/jamie/Sites/quad-bike-sim clean -f -X -- .scratch/probe1476.mjs', // the command that wiped it
      'git clean -fdx',
      'git clean -fX',
      'git clean -n -x',
      'cd wt && git clean -f .scratch/foo.md',
      'rm -rf .scratch',
      'rm -r /Users/jamie/Sites/quad-bike-sim/.scratch/',
      'echo ok; rm -rf ../wt/.scratch',
    ]) expect(wipesScratch(c), c).toBe(true);
  });

  it('lets through ordinary deletes and git clean of tracked-tree files', () => {
    for (const c of [
      'rm .scratch/probe1476.mjs',
      'rm -f /Users/jamie/Sites/quad-bike-sim/.scratch/issue-check-1476.md',
      'rm -r .scratch/shots/old-round',
      'git clean -n',
      'git clean -f src/scratchFile.ts',
      'git status -sb',
      'echo "git clean -fX"',
      'grep -n "rm -rf .scratch" notes.md',
    ]) expect(wipesScratch(c), c).toBe(false);
  });

  it('only looks at Bash', () => {
    expect(check({ tool_name: 'Write', tool_input: { content: 'git clean -fX' } })).toEqual({ refuse: false });
  });

  it('is run on every Bash call, and exits 2 with its message to refuse one', () => {
    const settings = JSON.parse(readFileSync(new URL('../.claude/settings.json', import.meta.url), 'utf8'));
    const bash = settings.hooks.PreToolUse.find((h) => h.matcher === 'Bash');
    expect(bash.hooks.some((h) => /tools\/hooks\/noScratchWipe\.mjs/.test(h.command))).toBe(true);
    const script = new URL('../tools/hooks/noScratchWipe.mjs', import.meta.url).pathname;
    const refused = spawnSync('node', [script], { input: JSON.stringify(call('git clean -f -X -- .scratch/x')), encoding: 'utf8' });
    expect(refused.status).toBe(2);
    expect(refused.stderr).toMatch(/\.scratch/);
    expect(spawnSync('node', [script], { input: JSON.stringify(call('rm .scratch/x.md')), encoding: 'utf8' }).status).toBe(0);
  });
});
