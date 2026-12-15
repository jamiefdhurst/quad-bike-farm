// What a feature's files read from the game (#1885): its own file, and every host it makes with the game (`new X(game)`, `new X(g, ...)`),
// followed on. tests/featureList.test.js holds each listed feature's `needs` to this, so what a feature depends on is written down and kept true.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { readGameNames } from './gameNames.js';

/** The files reached from `file`: it, and each class it imports from a file of the game's own and makes with the game. */
export function featureFiles(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const text = readFileSync(file, 'utf8');
  const imports = new Map();
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) {
    for (const n of m[1].split(',')) imports.set(n.trim().split(/\s+as\s+/).pop(), resolve(dirname(file), m[2]));
  }
  for (const m of text.matchAll(/new (\w+)\((?:game|g|this\.g|this\.game)[,)]/g)) {
    const f = imports.get(m[1]);
    if (f) featureFiles(f, seen);
  }
  return seen;
}

/** The names read off the game in `file` and the hosts it makes, sorted. */
export function namesFeatureReads(file) {
  const names = new Set();
  for (const f of featureFiles(resolve(file))) for (const a of readGameNames(readFileSync(f, 'utf8'), { unaryReads: true, typescript: f.endsWith('.ts') }).asks) names.add(a.name);
  return [...names].sort();
}
