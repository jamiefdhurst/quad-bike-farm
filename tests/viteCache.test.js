import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { resolveConfig } from 'vite';

// Every worktree's node_modules is a link to the main checkout's (tools/worktree.sh), so Vite's default cache, node_modules/.vite, was one for every
// dev server, and each bundled the dependencies again from its own root under a page another was loading: a 504 "Outdated Optimize Dep" and a
// smoke test's play part still "Loading…" at 300 s (#2097). The cache is each checkout's own, and git ignores it.
const root = realpathSync(resolve('.'));

describe('the dev server\'s cache of pre-bundled dependencies', () => {
  it('is in this checkout, not in the node_modules every worktree shares', async () => {
    const config = await resolveConfig({ root, logLevel: 'silent' }, 'serve');
    expect(config.cacheDir).toBe(`${root}${sep}.vite`);
    expect(config.cacheDir.split(sep)).not.toContain('node_modules');
  });

  it('is ignored by git, so nothing it writes is committed or holds up a clean worktree', () => {
    const r = spawnSync('git', ['check-ignore', '--no-index', '.vite/deps/three.js', '.vite/deps/_metadata.json'], { cwd: root, encoding: 'utf8' });
    expect(r.stdout.trim().split('\n')).toEqual(['.vite/deps/three.js', '.vite/deps/_metadata.json']);
  });
});
