#!/usr/bin/env node
// What a named piece of the world costs to draw, built in node the way the game builds it (#1788): its draw calls, triangles and materials, to
// tick an issue's Cost: line against.
//
//   node tools/cost.mjs barn               one piece
//   node tools/cost.mjs barn tyreRack      several at once (the builders run once for all of them)
//
// The names are the ones tests/helpers/worldModels.js gives the set pieces, barn props, world builders and items it builds, and the ids of
// the vehicles tests/helpers/vehicleModels.js builds (case does not matter); a name it doesn't know prints the ones that contain it. It runs tests/cost.test.js, as the builders need the test runner's stand-ins
// for a canvas and the physics. Exits 1 if any name wasn't found.

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const names = process.argv.slice(2);
if (!names.length) {
  console.error('usage: node tools/cost.mjs <name> [<name> ...], a piece from tests/helpers/worldModels.js (barn, tyreRack) or a vehicle id from tests/helpers/vehicleModels.js');
  process.exit(1);
}
const run = spawnSync('npx', ['vitest', 'run', 'tests/cost.test.js'], {
  cwd: resolve(import.meta.dirname, '..'),
  env: { ...process.env, COST_NAMES: names.join('\n') },
  encoding: 'utf8',
});
const lines = `${run.stdout}\n${run.stderr}`.split('\n').filter((l) => /^(ok|NO) /.test(l));
if (!lines.length) {
  console.error(`cost: the builders didn't run\n${run.stdout}\n${run.stderr}`);
  process.exit(1);
}
console.log(lines.join('\n'));
process.exit(lines.some((l) => l.startsWith('NO ')) ? 1 : 0);
