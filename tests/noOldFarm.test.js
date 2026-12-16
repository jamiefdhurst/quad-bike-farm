import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { isSource } from '../tools/sourceFiles.mjs';

// The first farm is gone (#692), so nothing in the code or the guides should still describe it as if it were there: five issues each took
// some of it out with a grep of their own, and each left some behind (#1321). The words are in tools/oldFarmWords.json, with the lines that
// name an old place on purpose (`allowed`) and what is still to go (`toGo`, which #1322 empties).
const LIST = JSON.parse(readFileSync('tools/oldFarmWords.json', 'utf8'));
const ARCHITECTURE = readdirSync('docs/architecture').filter((f) => f.endsWith('.md')).map((f) => `docs/architecture/${f}`);
const GUIDES = ['docs/game.md', 'docs/console-and-panel.md', ...ARCHITECTURE];

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = path.join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : isSource(p) ? [p] : [];
});

/** Every line naming an old-farm word, as { file, line, word }, less the lines `allowed` names on purpose. */
export function oldFarmLines(files, list = LIST, read = (f) => readFileSync(f, 'utf8')) {
  const found = [];
  for (const file of files) {
    read(file).split('\n').forEach((text, i) => {
      const lower = text.toLowerCase();
      for (const { word } of list.words) {
        if (!lower.includes(word.toLowerCase())) continue;
        if (list.allowed.some((a) => a.file === file && a.word === word && lower.includes(a.text.toLowerCase()))) continue;
        found.push({ file, line: i + 1, word });
      }
    });
  }
  return found;
}

/** What `found` has that `toGo` doesn't account for, by file and word, and what `toGo` still lists that is no longer there. */
export function againstToGo(found, toGo) {
  const counts = new Map();
  for (const f of found) counts.set(`${f.file}|${f.word}`, (counts.get(`${f.file}|${f.word}`) ?? 0) + 1);
  const listed = new Map(toGo.map((t) => [`${t.file}|${t.word}`, t.count]));
  const extra = found.filter((f) => (counts.get(`${f.file}|${f.word}`) ?? 0) > (listed.get(`${f.file}|${f.word}`) ?? 0)).map((f) => `${f.file}:${f.line} "${f.word}"`);
  const stale = toGo.filter((t) => (counts.get(`${t.file}|${t.word}`) ?? 0) < t.count).map((t) => `${t.file} "${t.word}": listed ${t.count}, found ${counts.get(`${t.file}|${t.word}`) ?? 0}`);
  return { extra, stale };
}

describe('nothing describes the first farm as if it were there', () => {
  it('says what place each word stood for, and why each allowed line names one', () => {
    for (const w of LIST.words) expect(w.place, w.word).toMatch(/\S/);
    for (const a of LIST.allowed) expect(a.why, `${a.file} ${a.word}`).toMatch(/\S/);
  });

  it('finds a planted word with its file and line, and leaves an allowed line alone', () => {
    const planted = {
      'src/world/terrain.js': "const a = 1;\n// Today's farm has no Moor.",
      'src/faq/sections/farm.ts': 'Home Ground, the old grass field, is west of the yard.',
    };
    expect(oldFarmLines(Object.keys(planted), LIST, (f) => planted[f])).toEqual([{ file: 'src/world/terrain.js', line: 2, word: "today's farm" }]);
    expect(againstToGo([{ file: 'src/world/terrain.js', line: 2, word: "today's farm" }], []).extra).toEqual(['src/world/terrain.js:2 "today\'s farm"']);
    expect(againstToGo([], [{ file: 'src/x.js', word: 'grass field', count: 1 }]).stale).toEqual(['src/x.js "grass field": listed 1, found 0']);
  });

  it('has no old-farm word in src or the guides beyond what is listed to go', () => {
    const { extra, stale } = againstToGo(oldFarmLines([...walk('src'), ...GUIDES]), LIST.toGo);
    expect(extra, 'an old-farm word: say what is there now, or add the line to `allowed` with why').toEqual([]);
    expect(stale, 'gone already: lower its count in `toGo`').toEqual([]);
  });
});
