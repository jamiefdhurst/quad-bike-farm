// Which test files a certified run runs first and last (tools/certifyOrder.mjs), from the files as they are: `{ changed, failed, leftOut }` as JSON
// on its input, `{ first, alone }` on its output. A process of its own, for tools/certify.mjs to start, as it lists the source with
// tools/sourceFiles.mjs, whose packages CI's Changes job, which runs `certify.mjs check`, doesn't install.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestFile, order, wholeSource } from './certifyOrder.mjs';
import { sourceFiles } from './sourceFiles.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { changed, failed, leftOut } = JSON.parse(readFileSync(0, 'utf8'));
const tests = sourceFiles('tests', ROOT).filter((path) => isTestFile(path) && existsSync(join(ROOT, path)));
const read = (path) => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), 'utf8') : '');
console.log(JSON.stringify(order({ tests, changed, failed, leftOut, whole: wholeSource(tests, read) })));
