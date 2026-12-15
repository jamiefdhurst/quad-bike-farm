import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { treePaths } from './helpers/treePaths.js';

// The console's tree is built by a file for each area in src/console/tree/ (#1886). Every path it had when it was split out is still there,
// as the same kind of value; a path taken out on purpose comes off tests/fixtures/consolePathsBeforeSplit.json in the same pull request.
const before = JSON.parse(readFileSync('tests/fixtures/consolePathsBeforeSplit.json', 'utf8'));

describe('the console tree, a file for each area', () => {
  it('opens every folder on a stand-in game', () => {
    expect(treePaths().filter((p) => p.endsWith(' throws'))).toEqual([]);
  });

  it('still has every path it had when it was split out, each the same kind of value', () => {
    const now = new Set(treePaths());
    expect(before.filter((p) => !now.has(p))).toEqual([]);
  });
});
