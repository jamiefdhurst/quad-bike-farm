// The tuning groups the game registers, read from the source: each `registerTuning(` or `tuningGroup(` call with a name in quotes, and the
// category it gives (#1886). A test can't load the game to see the registry, so it reads the calls.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TUNE } from '../../src/core/tuning.js';

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
// Every call, whatever its arguments: the category is read only when it is `TUNE.<name>`, and the name only when it is in quotes.
const CALL = /\b(?:registerTuning|tuningGroup)\(\s*(?:TUNE\.(\w+)\s*,\s*)?(?:'((?:[^'\\]|\\.)*)')?/g;

/** Every call in `files`: `{ file, name, category }`, the name null for one not in quotes, the category null for a call without `TUNE.<name>` first. */
export function tuningCalls(files = walk('src').filter((f) => f.endsWith('.js')), read = (f) => readFileSync(f, 'utf8')) {
  const out = [];
  for (const file of files) {
    const text = read(file);
    for (const m of text.matchAll(CALL)) {
      const line = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index).trim();
      if (/^(\/\/|\*|\/\*)/.test(line) || /\bfunction$/.test(line)) continue; // a comment's example, or the function itself
      out.push({ file, name: m[2]?.replace(/\\'/g, "'") ?? null, category: m[1] ? TUNE[m[1]] ?? `TUNE.${m[1]}` : null });
    }
  }
  return out;
}

/** The category a named group is registered with in the source, or undefined if nothing registers it. */
export function categoryInSource(name) {
  return tuningCalls().find((c) => c.name === name)?.category;
}
