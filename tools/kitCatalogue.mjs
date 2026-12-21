#!/usr/bin/env node
// Writes docs/kits.md, the catalogue of every kit (#1895): each kit module's `KIT` list of pieces (src/world/kits/catalogue.ts), each piece priced
// as tools/cost.mjs prices one (draw calls, triangles, materials) with how many files use it. Run it after changing a kit and commit the page;
// tests/kitCatalogue.test.js fails when the page is behind the kits.
//
//   node tools/kitCatalogue.mjs
//
// It runs that test with UPDATE_KIT_CATALOGUE=1, as the builders need the test runner's stand-in for a canvas. Exits 1 if the test fails.

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const run = spawnSync('npx', ['vitest', 'run', 'tests/kitCatalogue.test.js'], {
  cwd: resolve(import.meta.dirname, '..'),
  env: { ...process.env, UPDATE_KIT_CATALOGUE: '1' },
  encoding: 'utf8',
});
if (run.status !== 0) {
  console.error(`kitCatalogue: the catalogue's test failed, so the page may not be written\n${run.stdout}\n${run.stderr}`);
  process.exit(1);
}
console.log('wrote docs/kits.md');
