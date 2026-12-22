// Which test files dress a girl, and whether a change reaches them (#2065). The 151 test files whose imports lead to tests/helpers/girlModels.js
// build a girl and dress her: on 22 December 2026 they were 592 of the 10,478 tests and 2,992 s of the 3,861 s of work in a full run. A certified
// run (tools/certify.mjs) leaves them out when the branch's change can't reach them, so a change to a tool doesn't wait four minutes on her clothes.
//
//   node tools/testReach.mjs                     whether the branch's change (from origin/main) needs them, and why
//   node tools/testReach.mjs <path> ...          the same for these changed paths
//   node tools/testReach.mjs --json <path> ...   as JSON, for certify: { dressed, needed, why, reached }
//
// They are needed when a changed path is one a dressed file's imports lead to (code, a helper, a file it reads by its URL beside the module), is
// under public/models/ or tests/helpers/, or is one of the files that change how every test runs (NEEDS_ALL). The imports are read from the files
// as they are (through tools/sourceFiles.mjs), so a new dressed file is found with nothing to list. An import in a dressed file's graph that can't
// be followed to a file fails the tool, naming it, so a dressed file is never left out because its imports couldn't be read: a test file whose
// imports can't be followed and that reaches the helper no other way isn't dressed, and runs every time anyway.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readScript, sourceFiles, sourcePath } from './sourceFiles.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The helper that builds a girl and dresses her: a test file whose imports lead here is a dressed one. */
export const DRESSING = 'tests/helpers/girlModels.js';
/** Files that change how every test runs: a change to one needs the dressed files whatever it is. */
export const NEEDS_ALL = ['package.json', 'package-lock.json', 'vite.config.js', 'tsconfig.json', 'mise.toml'];
/** Folders a change under needs them: the models they load, and the helpers, which any of them may come to use. */
export const NEEDS_ALL_UNDER = ['public/models/', 'tests/helpers/'];

/** A test file, as Vitest's `include` finds them (vite.config.js). */
const isTestFile = (path) => /^tests\/.+\.test\.js$/.test(path);
/** A file whose imports are read: the rest (a model, JSON, a picture) is a leaf. */
const isModule = (path) => /\.(js|mjs|cjs|ts)$/.test(path) && !path.endsWith('.d.ts');
// Vitest's own ways of loading a module by its path, beside import and import().
const VI_LOADS = ['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'];
// tools/sourceFiles.mjs's reads of a source file by its repo path, followed where they are called, not inside the file itself.
const BY_REPO_PATH = ['readSource', 'readScript'];
const SOURCE_FILES = 'tools/sourceFiles.mjs';

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (typeof node.type === 'string') visit(node);
  for (const key of Object.keys(node)) if (key !== 'parent' && key !== 'loc' && key !== 'range') walk(node[key], visit);
}

const stringOf = (node) => (node?.type === 'Literal' && typeof node.value === 'string' ? node.value
  : node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null);

/**
 * What a module loads, from its text as plain JavaScript: `specs`, each a path as written (`'./x.ts'`, `'three'`), `{ prefix, suffix }` for an
 * import() of a template (`../src/faq/sections/${f}`), `{ url }` for a file read by its URL or `{ repo }` for one read by its repo path
 * (`readSource('src/npc/companion.ts')`), and `unread`, each load whose path can't be read from the text (`import(which)`), as it is written.
 * Imports, re-exports, import(), require(), vi.mock and its kind, `new URL('<path>', import.meta.url)`, by which a worker or a file beside it is
 * read, and tools/sourceFiles.mjs's `readSource` and `readScript`. The text is `readScript`'s, which strips a TypeScript file's types as Vitest
 * does, so an `import type` is gone, as it is when the tests run; stripped and parsed by espree the whole tree takes about 3 s, against 13 s
 * through typescript-eslint's parser.
 */
export function loadsOf(text, { byRepoPath = true } = {}) {
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const specs = [];
  const unread = [];
  const source = (node) => text.slice(node.range[0], node.range[1]);
  walk(ast, (node) => {
    if ((node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && node.source) {
      specs.push(node.source.value);
    } else if (node.type === 'ImportExpression') {
      const plain = stringOf(node.source);
      if (plain !== null) specs.push(plain);
      else if (node.source.type === 'TemplateLiteral') {
        const { quasis } = node.source;
        specs.push({ prefix: quasis[0].value.cooked, suffix: quasis.at(-1).value.cooked, text: `import(${source(node.source)})` });
      } else unread.push(`import(${source(node.source)})`);
    } else if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.object.type === 'Identifier'
      && node.callee.object.name === 'vi' && VI_LOADS.includes(node.callee.property.name) && node.arguments.length) {
      const plain = stringOf(node.arguments[0]);
      if (plain !== null) specs.push(plain);
      else unread.push(`vi.${node.callee.property.name}(${source(node.arguments[0])})`);
    } else if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'require' && node.arguments.length) {
      // A require made with createRequire: none in tests/ in December 2026, but it would load a module as surely as an import.
      const plain = stringOf(node.arguments[0]);
      if (plain !== null) specs.push(plain);
      else unread.push(`require(${source(node.arguments[0])})`);
    } else if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && byRepoPath && BY_REPO_PATH.includes(node.callee.name)
      && node.arguments.length) {
      // A source file read by its text, as a test that checks how the code is written does (tests/coldShiver.test.js reads companion.ts).
      const plain = stringOf(node.arguments[0]);
      if (plain !== null) specs.push({ repo: plain });
      else unread.push(`${node.callee.name}(${source(node.arguments[0])})`);
    } else if (node.type === 'NewExpression' && node.callee.type === 'Identifier' && node.callee.name === 'URL'
      && node.arguments[1]?.type === 'MemberExpression' && node.arguments[1].object.type === 'MetaProperty') {
      const plain = stringOf(node.arguments[0]);
      // A URL by a name worked out as it runs reads a file, as a test that reads source text does: not an import, so it is not followed.
      if (plain !== null && plain.startsWith('.')) specs.push({ url: plain });
    }
  });
  return { specs, unread };
}

const exists = (root, path) => existsSync(join(root, path));
const isDir = (root, path) => exists(root, path) && statSync(join(root, path)).isDirectory();

/**
 * The repo paths one load leads to, from the file it is in: `[]` for a package (`three`, `node:fs`), whose change is the lock file's, or null
 * when it leads nowhere. A folder read by its URL is its path with a trailing /.
 */
export function resolve(root, from, spec) {
  if (typeof spec === 'string') {
    if (!spec.startsWith('.') && !spec.startsWith('/')) return [];
    const bare = spec.replace(/[?#].*$/, '');
    const path = bare.startsWith('/') ? posix.normalize(bare.slice(1)) : posix.normalize(posix.join(posix.dirname(from), bare));
    if (path.startsWith('..')) return null;
    if (exists(root, path) && !isDir(root, path)) return [path];
    const other = sourcePath(path, root); // './x.js' for a file now TypeScript
    return other !== path && exists(root, other) ? [other] : null;
  }
  if (spec.repo !== undefined) {
    const path = sourcePath(posix.normalize(spec.repo), root);
    return exists(root, path) ? [path] : null;
  }
  if (spec.url !== undefined) {
    const path = posix.normalize(posix.join(posix.dirname(from), spec.url));
    // The repo's root, which tools/sourceFiles.mjs reads by its URL to find the files: what it reads is named where it is called.
    if (path === '.' || path.startsWith('..') || !exists(root, path)) return [];
    return [isDir(root, path) ? `${path.replace(/\/$/, '')}/` : path];
  }
  // import() of a template: every file under its fixed folder whose name could be the one it makes.
  const cut = spec.prefix.lastIndexOf('/');
  if (!spec.prefix.startsWith('.') || cut < 0) return null;
  const dir = posix.normalize(posix.join(posix.dirname(from), spec.prefix.slice(0, cut + 1)));
  if (dir.startsWith('..') || !isDir(root, dir)) return null;
  const start = spec.prefix.slice(cut + 1);
  const found = readdirSync(join(root, dir), { recursive: true }).map((f) => String(f).split('\\').join('/'))
    .filter((f) => f.startsWith(start) && f.endsWith(spec.suffix) && !isDir(root, posix.join(dir, f)))
    .map((f) => posix.join(dir, f));
  return found.length ? found.sort() : null;
}

/** A module's own loads as repo paths, `to`, and those it can't follow, `unread`, each as `<file>: <the load as written>`. */
function edgesOf(root, file) {
  if (!isModule(file) || file.endsWith('/')) return { to: [], unread: [] };
  let loads;
  try {
    loads = loadsOf(readScript(file, root), { byRepoPath: file !== SOURCE_FILES });
  } catch (error) {
    return { to: [], unread: [`${file}: could not be parsed (${String(error.message).split('\n')[0]})`] };
  }
  const to = [];
  const unread = loads.unread.map((text) => `${file}: ${text}`);
  for (const spec of loads.specs) {
    const paths = resolve(root, file, spec);
    if (paths) to.push(...paths);
    else unread.push(`${file}: ${typeof spec === 'string' ? `'${spec}' leads to no file` : spec.repo !== undefined ? `'${spec.repo}', read by its path, is no file` : `${spec.text} names no file`}`);
  }
  return { to: [...new Set(to)], unread };
}

/**
 * The dressed test files and what each reaches: `{ dressed, reaches }`, `dressed` the test files whose imports lead to DRESSING, sorted, and
 * `reaches` each one's set of repo paths (itself, every module its imports lead to, the files and folders read by their URL). Throws, naming
 * each, if any load in a dressed file's graph can't be followed.
 */
export function reach(root = ROOT) {
  const edges = new Map();
  const edgesFor = (file) => {
    if (!edges.has(file)) edges.set(file, edgesOf(root, file));
    return edges.get(file);
  };
  const reachOf = (start) => {
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      for (const next of edgesFor(stack.pop()).to) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    return seen;
  };
  const dressed = [];
  const reaches = new Map();
  for (const file of sourceFiles('tests', root).filter(isTestFile)) {
    const seen = reachOf(file);
    if (seen.has(DRESSING)) {
      dressed.push(file);
      reaches.set(file, seen);
    }
  }
  const unread = new Set();
  for (const seen of reaches.values()) for (const file of seen) for (const line of edgesFor(file).unread) unread.add(line);
  if (unread.size) {
    throw new Error(`testReach: ${unread.size === 1 ? 'an import' : `${unread.size} imports`} in the graph of a test file that dresses a girl can't be followed, `
      + `so it can't say what the change reaches:\n${[...unread].sort().map((line) => `  ${line}`).join('\n')}`);
  }
  return { dressed, reaches };
}

const hits = (seen, path) => seen.has(path) || [...seen].some((p) => p.endsWith('/') && path.startsWith(p));

/**
 * Whether the dressed files are needed for these changed paths: `{ needed, why, reached }`, `reached` the dressed files the change reaches
 * (all of them for a path in NEEDS_ALL or under NEEDS_ALL_UNDER). No paths at all (the list failed to load) needs them, to be safe.
 */
export function needed(changed, { dressed, reaches }) {
  const paths = changed.map((p) => p.trim()).filter(Boolean);
  const all = (why) => ({ needed: true, why, reached: dressed });
  if (!paths.length) return all('no changed file was listed');
  const every = paths.find((p) => NEEDS_ALL.includes(p));
  if (every) return all(`${every} changes how every test runs`);
  const under = paths.find((p) => NEEDS_ALL_UNDER.some((dir) => p.startsWith(dir)));
  if (under) return all(`${under} is under ${NEEDS_ALL_UNDER.find((dir) => under.startsWith(dir))}`);
  const reached = dressed.filter((file) => paths.some((p) => hits(reaches.get(file), p)));
  if (!reached.length) return { needed: false, why: 'the change reaches none of them', reached };
  const first = paths.find((p) => reached.some((file) => hits(reaches.get(file), p)));
  return { needed: true, why: `${first} is in their imports`, reached };
}

/** What the tool prints for a change: how many dress a girl, whether the change needs them and why, and the ones it reaches when it does. */
export function verdictText(r, result) {
  const lines = [`testReach: ${r.dressed.length} test files dress a girl (their imports lead to ${DRESSING})`];
  if (!result.needed) return [...lines, `not needed: ${result.why}, so a certified run leaves all ${r.dressed.length} out`].join('\n');
  lines.push(`needed: ${result.why}, so a certified run runs them. The ${result.reached.length} it reaches:`);
  return [...lines, ...result.reached.map((file) => `  ${file}`)].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const json = args[0] === '--json';
  const listed = json ? args.slice(1) : args;
  const changed = listed.length ? listed : execFileSync('git', ['diff', '--name-only', 'origin/main...HEAD'], { encoding: 'utf8' }).split('\n');
  let r;
  try {
    r = reach();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const result = needed(changed, r);
  console.log(json ? JSON.stringify({ dressed: r.dressed, ...result }) : verdictText(r, result));
}
