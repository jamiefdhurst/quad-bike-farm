import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { isSource, sourcePath } from '../tools/sourceFiles.mjs';

// tests/noRealMakes.test.js looks for a make as it is written or printed, in its own case or in capitals, which misses one run into an id in
// lower case or camelCase ('landrover', tyreLandrover). This looks in the ids and strings instead, in any case (#1166). It covers the
// workshop and the tyre sizes, whose ids the save keeps; the vehicles' `landRover` flag is left, as #589 decided.
const { makes } = JSON.parse(readFileSync('tools/realMakes.json', 'utf8'));
const MAKES = makes.map((m) => ({ word: m.word, joined: m.word.toLowerCase().replace(/[^a-z0-9]/g, '') }));

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : isSource(p) ? [p] : [];
});

const FILES = [...walk('src/workshop'), sourcePath('src/vehicle/tyres.js')];

/** The code without its comments: a comment may say what a part copies, an id may not. */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/** The words of an id or a string's word, lowercased: tyreLandrover is tyre and landrover, MOORLAND_TYRE is moorland and tyre. */
const words = (token) => token.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g)?.map((w) => w.toLowerCase()) ?? [];

/** The make a token names, if any: any run of its words that spells one, so landRover and landrover are both a hit. */
export function makeIn(token) {
  const w = words(token);
  for (let i = 0; i < w.length; i++) {
    let run = '';
    for (let j = i; j < w.length; j++) {
      run += w[j];
      const hit = MAKES.find((m) => m.joined === run);
      if (hit) return hit.word;
    }
  }
  return null;
}

/** The `file:line token` of every id or string word in the code naming a make. */
export function makeIds(files, read = (f) => readFileSync(f, 'utf8')) {
  const bad = [];
  for (const f of files) {
    code(read(f)).split('\n').forEach((line, i) => {
      for (const token of line.match(/[A-Za-z][A-Za-z0-9_]*/g) ?? []) {
        if (makeIn(token)) bad.push(`${f}:${i + 1} ${token}`);
      }
    });
  }
  return bad;
}

describe('no id in the workshop or the tyre sizes names a make', () => {
  it('finds one run together, in camelCase, in lower case and in capitals, but not in a comment', () => {
    for (const id of ['tyreLandrover', 'landrover', 'startTyreLandRover']) expect(makeIn(id), id).toMatch(/^Land ?rover$/i);
    expect(makeIn(`${makes[0].word.toUpperCase().replace(/ /g, '_')}_TAG`)).toBe(makes[0].word); // a constant in capitals
    expect(makeIn('tyreMoorland')).toBeNull();
    expect(makeIn('fordCrossing')).toBeNull(); // the ford in the stream is a place
    expect(makeIn('absolute')).toBeNull(); // a short make inside a word is not one
    const planted = { 'src/workshop/a.js': `const size = 'landrover';\n// After a landrover\nconst ok = 'moorland';` };
    expect(makeIds(Object.keys(planted), (f) => planted[f])).toEqual(['src/workshop/a.js:1 landrover']);
  });

  it('is not in src/workshop or src/vehicle/tyres.js', () => {
    expect(makeIds(FILES)).toEqual([]);
  });
});
