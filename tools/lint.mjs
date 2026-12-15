// `npm run lint` (#1883): ESLint for correctness (eslint.config.js, with the lists that only shrink in eslint-suppressions.json), the import cycles
// held to KNOWN_CYCLES, and the copy-paste check held to its ceiling (.jscpd.json). Fails if any of the three does; each says what to do.
//
//   node tools/lint.mjs

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KNOWN_CYCLES } from '../eslint.config.js';
import { compareCycles, cycleEdges, cycleProblems, importsIn, rings } from './lintCycles.mjs';
import { parseSource } from './sourceFiles.mjs';

const bin = (name) => join('node_modules', '.bin', name);
let failed = false;

// ESLint over the repo, as JSON so the cycle warnings can be read. Exit 1 is errors; 2 is a crash or a suppression left that no longer occurs.
const eslint = spawnSync(bin('eslint'), ['--format', 'json', '.'], { encoding: 'utf8', maxBuffer: 1 << 28 });
let results = [];
try {
  results = JSON.parse(eslint.stdout || '[]');
} catch {
  process.stdout.write(eslint.stdout);
}
if (eslint.stderr) process.stderr.write(eslint.stderr);
const errors = results.flatMap((r) => r.messages.filter((m) => m.severity === 2).map((m) => ({ ...m, file: r.filePath.replace(`${process.cwd()}/`, '') })));
for (const m of errors) console.log(`${m.file}:${m.line}:${m.column}  ${m.message}  (${m.ruleId})`);
if (eslint.status !== 0) {
  failed = true;
  console.log(errors.length ? `eslint: ${errors.length} error${errors.length > 1 ? 's' : ''}` : `eslint: exit ${eslint.status}`);
} else console.log(`eslint: ok, ${results.length} files`);

// With no results (ESLint stopped before linting) every listed cycle would read as gone, so they are not compared at all.
if (!results.length) console.log('cycles: not checked, as ESLint gave no results');
else {
  // The parsers ESLint uses, so the imports are read as ESLint reads them: espree, and typescript-eslint's for TypeScript.
  const cycles = rings(cycleEdges(results, (file) => importsIn(file, readFileSync(file, 'utf8'), (text) => parseSource(file, text))));
  const problems = cycleProblems(compareCycles(cycles, KNOWN_CYCLES));
  for (const line of problems) console.log(line);
  if (problems.length) failed = true;
  else console.log(`cycles: ok, ${cycles.length} known`);
}

// ESLint checks the suppressions only of files it linted, so one for a file deleted or renamed would sit on the list for good, and cover the first
// hits of a new file of that name. Each entry's file has to exist.
const gone = Object.keys(JSON.parse(readFileSync('eslint-suppressions.json', 'utf8'))).filter((path) => !existsSync(path));
for (const path of gone) console.log(`eslint-suppressions.json lists ${path}, which is gone: run npx eslint --prune-suppressions . and commit the file.`);
if (gone.length) failed = true;

// The copy-paste check: .jscpd.json's threshold is the ceiling, and jscpd exits non-zero over it.
const jscpd = spawnSync(bin('jscpd'), ['--config', '.jscpd.json'], { encoding: 'utf8' });
const summary = /Found .*$/m.exec((jscpd.stdout ?? '').replace(/\x1b\[\d+m/g, ''))?.[0] ?? '';
if (jscpd.status !== 0) {
  failed = true;
  process.stdout.write(jscpd.stdout ?? '');
  process.stderr.write(jscpd.stderr ?? '');
  console.log('jscpd: over the ceiling in .jscpd.json. Take the repeated block into a module both use; never raise the ceiling.');
} else console.log(`jscpd: ok. ${summary}`);

process.exit(failed ? 1 : 0);
