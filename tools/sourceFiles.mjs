// The game's source files, whichever language each is in (#1889). The game is moving to TypeScript a folder at a time, so a test or a tool that
// lists src, reads a source file by name or parses one goes through here, and keeps working as each folder is converted:
//
//   sourceFiles('src')              every .js and .ts file under it (not .d.ts, which holds no code), repo paths, sorted
//   sourcePath('src/world/x.js')    the file as it is now: its .ts if it has been converted, else as named
//   readSource('src/world/x.js')    its text
//   readScript('src/audio/x.ts')    its text as plain JavaScript (the types stripped), to run in a vm: the engine's worklet
//   parseSource(path, text)         an ESTree tree, by espree for JavaScript and typescript-eslint's parser for TypeScript
//
// CONVERTED lists the folders of src that are TypeScript. It only grows: tests/typescriptFolders.test.js fails a .js file in one, and a .js file
// in src past JS_FILES_AT_MOST, so a new source file anywhere is TypeScript.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseJs } from 'espree';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// typescript-eslint loads the whole compiler (half a second), so it is loaded the first time a TypeScript file is parsed, not by every test that lists files.
const require = createRequire(import.meta.url);

/** The folders of src converted to TypeScript, checked strictly by the compiler and the stricter lint rules. Only grows (#1891 adds the rest). */
export const CONVERTED = ['core', 'engine', 'vibration', 'input', 'interaction', 'farm', 'achievements', 'photos', 'player', 'hud', 'start', 'faq', 'console', 'items', 'workshop', 'audio', 'effects', 'vehicle', 'npc', 'world', 'debug'];

/** The JavaScript files left in src. Only shrinks: a new one fails, and one converted fails until this is lowered to the count. */
export const JS_FILES_AT_MOST = 3;

/** Whether a path is a source file: JavaScript or TypeScript, not a declarations file. */
export const isSource = (path) => /\.(js|ts)$/.test(path) && !path.endsWith('.d.ts');

/** Whether a source file is TypeScript. */
export const isTypeScript = (path) => path.endsWith('.ts') && !path.endsWith('.d.ts');

/** The folder of src a repo path is in ('core' for src/core/x.ts), or null for one at the top of src or outside it. */
export function srcFolder(path) {
  const m = /^src\/([^/]+)\//.exec(path);
  return m ? m[1] : null;
}

/** Every source file under `dir` (a repo path such as 'src' or 'src/world'), as sorted repo paths. */
export function sourceFiles(dir = 'src', root = ROOT) {
  const base = join(root, dir);
  if (!existsSync(base)) return [];
  return readdirSync(base, { recursive: true })
    .map((f) => relative(root, join(base, String(f))).split('\\').join('/'))
    .filter(isSource)
    .sort();
}

/** A source file named by its path, as it is now: 'src/world/x.js' gives src/world/x.ts once that folder is converted, and the other way. */
export function sourcePath(path, root = ROOT) {
  if (existsSync(join(root, path))) return path;
  const other = path.endsWith('.js') ? `${path.slice(0, -3)}.ts` : path.endsWith('.ts') ? `${path.slice(0, -3)}.js` : path;
  return existsSync(join(root, other)) ? other : path;
}

/** A source file's text, by the path it was named by (sourcePath). */
export function readSource(path, root = ROOT) {
  return readFileSync(join(root, sourcePath(path, root)), 'utf8');
}

/**
 * A source file's text as plain JavaScript, by the path it was named by (sourcePath): a TypeScript file has its types stripped, as Node strips
 * them (the engine's worklet, run in a vm by its tests and the engine sound tools, #1891); a JavaScript file is as it is.
 */
export function readScript(path, root = ROOT) {
  const text = readSource(path, root);
  return isTypeScript(sourcePath(path, root)) ? stripTypeScriptTypes(text) : text;
}

/** A module's ESTree tree: TypeScript's through typescript-eslint's parser, which gives the same tree with its types added. */
export function parseSource(path, text, { loc = false, range = false } = {}) {
  if (isTypeScript(path)) return require('typescript-eslint').parser.parseForESLint(text, { sourceType: 'module', ecmaVersion: 'latest', loc, range, filePath: path }).ast;
  return parseJs(text, { ecmaVersion: 'latest', sourceType: 'module', loc, range });
}
