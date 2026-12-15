import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { SCENES } from '../src/debug/scenes.js';
import { readSource } from '../tools/sourceFiles.mjs';

// The scenes are in src/debug/scenes/, a file for each area, and scenes.js gathers them (#1886).
const before = JSON.parse(readFileSync('tests/fixtures/sceneIdsBeforeSplit.json', 'utf8'));
const files = readdirSync('src/debug/scenes').filter((f) => f.endsWith('.js'));
const gather = readSource('src/debug/scenes.js');

describe('the scenes, a file for each area', () => {
  it('gives every scene an id of its own', () => {
    const ids = SCENES.map((s) => s.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('still has every scene there was when they were split out by area', () => {
    // A scene taken out on purpose comes off tests/fixtures/sceneIdsBeforeSplit.json in the same pull request.
    const ids = new Set(SCENES.map((s) => s.id));
    expect(before.filter((id) => !ids.has(id))).toEqual([]);
  });

  it('gathers every area file, and each scene from one of them', async () => {
    let count = 0;
    for (const f of files) {
      expect(gather.match(new RegExp(`from './scenes/${f}'`, 'g')) ?? [], f).toHaveLength(1);
      for (const list of Object.values(await import(`../src/debug/scenes/${f}`))) for (const s of list) (count++, expect(SCENES).toContain(s));
    }
    expect(count).toBe(SCENES.length);
  });

  it('puts "end", which lets the girls go again, at the bottom', () => {
    expect(SCENES.at(-1).id).toBe('end');
  });
});
