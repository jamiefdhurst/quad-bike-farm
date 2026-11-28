import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { LAYOUT } from '../src/world/layout.js';

// The whole layout as it stood before #1318 to #1320 took the old farm out of it, so the work of making it one file moves nothing. A move that is
// meant writes the fixture again: `LAYOUT_FIXTURE=write npx vitest run tests/layoutSame.test.js`, and the PR says what moved and why.
const FIXTURE = new URL('./fixtures/layout.json', import.meta.url);
const ROUND = 1e6; // numbers to a micrometre, so a sum done in another order is not a move

const rounded = (layout) => JSON.parse(JSON.stringify(layout, (k, v) => (typeof v === 'number' ? Math.round(v * ROUND) / ROUND + 0 : v)));

/** Every difference between two layouts, by path: a number or a value changed, a key added or gone, a list's length changed. */
export function differences(a, b, path = 'layout', out = []) {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) out.push(`${path}: ${JSON.stringify(a)?.slice(0, 80)} became ${JSON.stringify(b)?.slice(0, 80)}`);
    else if (a.length !== b.length) out.push(`${path}: ${a.length} items became ${b.length}`);
    else a.forEach((v, i) => differences(v, b[i], `${path}[${i}]`, out));
  } else if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b)) out.push(`${path}.${k}: gone`);
      else if (!(k in a)) out.push(`${path}.${k}: added`);
      else differences(a[k], b[k], `${path}.${k}`, out);
    }
  } else if (a !== b) out.push(`${path}: ${JSON.stringify(a)} became ${JSON.stringify(b)}`);
  return out;
}

describe('the layout stays where it is', () => {
  if (process.env.LAYOUT_FIXTURE === 'write') writeFileSync(FIXTURE, `${JSON.stringify(rounded(LAYOUT), null, 1)}\n`);
  const before = JSON.parse(readFileSync(FIXTURE, 'utf8'));

  it('matches the fixture in every number, key and list', () => {
    const diff = differences(before, rounded(LAYOUT));
    expect(diff.slice(0, 20), `${diff.length} differences`).toEqual([]);
  });

  it('finds a move', () => {
    const moved = rounded(LAYOUT);
    moved.anchors.barn.x += 0.01;
    delete moved.muckHeap;
    expect(differences(before, moved)).toEqual(expect.arrayContaining([expect.stringMatching(/^layout\.anchors\.barn\.x: /), 'layout.muckHeap: gone']));
  });
});
