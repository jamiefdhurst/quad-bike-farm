import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CEILINGS } from '../tools/codeHealth.mjs';

// game.js only gets smaller (#126): a part of the game goes out to a host of its own, and this number is lowered to match. Raising it
// means a new feature belongs in a module instead.
const MAX_LINES = 12358;
// The frame's own lines and the load's only fall too (#1885): a per-frame feature is a module on the list in src/features.js, which Game.load
// sets up and Game.frame runs, never a `guard.run` line in frame() or lines in load(). 167 and 1,417 at 5c2d02c7, before the first twelve moved.
// The numbers are the code health check's (tools/codeHealth.mjs CEILINGS), so each is lowered in one place.
const MAX_FRAME_GUARD_RUNS = CEILINGS.frameGuardRuns;
const MAX_LOAD_LINES = CEILINGS.loadLines;

const lines = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8').split('\n');
/** A method's lines, from its first to its closing brace at the class's indent. */
const method = (head) => {
  const start = lines.findIndex((l) => l.startsWith(head));
  const end = lines.findIndex((l, i) => i > start && l === '  }');
  expect(start, head).toBeGreaterThan(-1);
  return lines.slice(start, end + 1);
};

describe('game.js', () => {
  it('has not grown past its ceiling', () => {
    expect(lines.length).toBeLessThanOrEqual(MAX_LINES);
  });

  it('runs no more features by a line of their own in frame() than its ceiling', () => {
    expect(method('  frame() {').filter((l) => l.includes('guard.run(')).length).toBeLessThanOrEqual(MAX_FRAME_GUARD_RUNS);
  });

  it('has a load() no longer than its ceiling', () => {
    expect(method('  async load(').length).toBeLessThanOrEqual(MAX_LOAD_LINES);
  });
});
