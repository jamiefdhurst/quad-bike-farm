// The code's shape, measured the same way each time (#1884): how big each folder is, the import graph's cycles and loose ends, the biggest
// classes and how much of each could move out, the folders' imports of each other against the layers the lint holds, and what git says
// changes most. `/tidy check` runs it and keeps its JSON in docs/code-health.json, so the next check sees what moved.
//
//   node tools/codeHealth.mjs                    the table
//   node tools/codeHealth.mjs --json             the same as data
//   node tools/codeHealth.mjs --compare <file>   what moved since an earlier run's JSON
//
// The working parts are pure functions over file text, tested in tests/codeHealth.test.js; only the bottom of the file reads the disk and git.
// CEILINGS are numbers that only fall, held by that test.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';
import { LAYERS } from '../eslint.config.js';
import { isSource, parseSource } from './sourceFiles.mjs';
import { rings } from './lintCycles.mjs';

/**
 * Numbers that only fall. A pull request that lowers one lowers it here to match; one that would raise it belongs in a module of its own
 * instead. tests/codeHealth.test.js holds each, beside tests/gameSize.test.js's ceiling on game.ts's lines.
 */
export const CEILINGS = {
  loadLines: 254, // the lines of Game.load()
  frameGuardRuns: 0, // the lines in Game.frame() that call guard.run
  gameFields: 288, // the fields on Game: each `this.x` it names that isn't one of its methods
  importCycles: 4, // rings of imports in src (KNOWN_CYCLES in eslint.config.js names them)
  againstLayers: 139, // imports between folders of src that go up the layers (LAYERS in eslint.config.js)
};

/** A class is "big" past this many lines, and gets a row of its own. */
export const BIG_CLASS_LINES = 1000;

/** Methods whose reads don't count when asking how many methods read a field: the ones that touch everything on a class. */
export const WIRING_METHODS = ['constructor', 'load', 'frame'];

export const parseModule = (text) => parse(text, { ecmaVersion: 'latest', sourceType: 'module', loc: true, range: true });

// As wc -l counts them: the newlines, so a file ending in one isn't counted a line longer.
const lineCount = (text) => text.split('\n').length - 1;
const toRepo = (path) => path.split('\\').join('/');

function walk(node, visit, parent = null) {
  if (!node || typeof node.type !== 'string') return;
  if (visit(node, parent) === false) return;
  for (const [k, value] of Object.entries(node)) {
    if (k === 'parent') continue;
    if (Array.isArray(value)) for (const v of value) walk(v, visit, node);
    else if (value && typeof value.type === 'string') walk(value, visit, node);
  }
}

/** The names a declaration's pattern binds (`a`, `{ a, b: [c] }`), leaving out a TypeScript annotation's names (`a: Record<...>`), which bind nothing. */
function boundNames(pattern, visit) {
  walk(pattern, (n) => {
    if (n.type === 'TSTypeAnnotation') return false;
    if (n.type === 'Identifier') visit(n);
  });
}

const nameOf = (node) => (node?.type === 'Identifier' ? node.name : node?.type === 'Literal' ? String(node.value) : null);

/**
 * What a module imports and exports, from its path and text: `imports`, each `{ to, names }` with `to` a repo path and `names` the names taken
 * (`'*'` for a namespace import, `export *` or `import()`, which may use any), and `exports`, the names it exports. Relative paths only; a
 * package is not part of the graph.
 */
export function moduleInfo(file, text, ast = parseModule(text)) {
  const imports = [];
  const exports = [];
  // A Vite suffix (`./engineWorklet.js?url`) still names the module.
  const target = (source) => toRepo(relative('.', join(dirname(file), source.replace(/\?.*$/, ''))));
  // `?url` and new URL(...) only load the module (into a worker or worklet, a copy of its own), so they mark it used but make no ring.
  const loadsOnly = (source) => /\?(url|worker)/.test(source);
  // `import type` (or every name marked `type`) is erased when TypeScript is stripped, so it marks the names used but makes no ring, as the lint's
  // import-x reads it.
  const typeOnly = (node) => node.importKind === 'type' || node.exportKind === 'type'
    || (node.specifiers?.length > 0 && node.specifiers.every((s) => s.importKind === 'type' || s.exportKind === 'type'));
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration' && node.source.value.startsWith('.')) {
      const names = node.specifiers.some((s) => s.type === 'ImportNamespaceSpecifier') ? '*'
        : node.specifiers.map((s) => (s.type === 'ImportDefaultSpecifier' ? 'default' : nameOf(s.imported)));
      imports.push({ to: target(node.source.value), names, ...(loadsOnly(node.source.value) || typeOnly(node) ? { loads: true } : {}) });
    } else if (node.type === 'ExportAllDeclaration') {
      if (node.source.value.startsWith('.')) imports.push({ to: target(node.source.value), names: '*' });
      if (node.exported) exports.push(nameOf(node.exported));
    } else if (node.type === 'ExportNamedDeclaration') {
      if (node.source?.value?.startsWith('.')) {
        imports.push({ to: target(node.source.value), names: node.specifiers.map((s) => nameOf(s.local)), ...(typeOnly(node) ? { loads: true } : {}) });
      }
      if (node.declaration?.type === 'VariableDeclaration') {
        for (const d of node.declaration.declarations) boundNames(d.id, (n) => exports.push(n.name));
      } else if (node.declaration) exports.push(node.declaration.id.name);
      for (const s of node.specifiers) exports.push(nameOf(s.exported));
    } else if (node.type === 'ExportDefaultDeclaration') exports.push('default');
  }
  // import('./x.js') anywhere in the file, with a plain string, and new URL('./x.js', import.meta.url), which loads a worker: either may use any
  // of the module's names.
  const plain = (a) => a?.type === 'Literal' && typeof a.value === 'string' && a.value.startsWith('.') && /\.(m?js|ts)(\?|$)/.test(a.value);
  walk(ast, (n) => {
    if (n.type === 'ImportExpression' && plain(n.source)) imports.push({ to: target(n.source.value), names: '*' });
    if (n.type === 'NewExpression' && n.callee.name === 'URL' && plain(n.arguments[0]) && n.arguments[1]?.type === 'MemberExpression'
      && n.arguments[1].object.type === 'MetaProperty') imports.push({ to: target(n.arguments[0].value), names: '*', loads: true });
  });
  return { imports, exports };
}

/** The names a module's own code uses, beyond where they are declared and exported: so an export its own file uses isn't dead. */
export function namesUsedInside(ast) {
  const used = new Map();
  const skip = new Set();
  for (const node of ast.body) {
    if (node.type === 'ExportNamedDeclaration') {
      for (const s of node.specifiers) { skip.add(s.local); skip.add(s.exported); }
      const d = node.declaration;
      if (d?.id) skip.add(d.id);
      if (d?.type === 'VariableDeclaration') for (const v of d.declarations) boundNames(v.id, (n) => skip.add(n));
    }
    if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') skip.add(node.id);
    if (node.type === 'VariableDeclaration') for (const v of node.declarations) boundNames(v.id, (n) => skip.add(n));
  }
  walk(ast, (n, parent) => {
    if (n.type !== 'Identifier' || skip.has(n)) return;
    // obj.name and { name: v } are a property's name, not a use of the variable.
    if (parent?.type === 'MemberExpression' && parent.property === n && !parent.computed) return;
    if (parent?.type === 'Property' && parent.key === n && !parent.computed && !parent.shorthand) return;
    if ((parent?.type === 'MethodDefinition' || parent?.type === 'PropertyDefinition') && parent.key === n && !parent.computed) return;
    used.set(n.name, (used.get(n.name) ?? 0) + 1);
  });
  return used;
}

/**
 * The import graph's loose ends. `modules` maps a repo path to `{ imports, exports, used }` (`used` the names its own code uses); `inGraph`
 * says which paths count as the game's code (src). Returns `cycles` (the rings among those files), `orphans` (files of the graph nothing in
 * the graph imports, but the `entries`) and `unusedExports` (`file#name` exported from the graph, imported by no module at all, tests and
 * tools included, and not used in its own file).
 */
export function importGraph(modules, { inGraph = (p) => p.startsWith('src/'), entries = [] } = {}) {
  const edges = [];
  const importedBy = new Map();
  const taken = new Map();
  for (const [from, info] of Object.entries(modules)) {
    for (const { to, names, loads } of info.imports) {
      if (!taken.has(to)) taken.set(to, new Set());
      if (names === '*') taken.get(to).add('*');
      else for (const n of names) taken.get(to).add(n);
      if (!inGraph(from) || !inGraph(to) || from === to) continue;
      if (!loads) edges.push([from, to]);
      if (!importedBy.has(to)) importedBy.set(to, new Set());
      importedBy.get(to).add(from);
    }
  }
  const files = Object.keys(modules).filter(inGraph).sort();
  const orphans = files.filter((f) => !importedBy.has(f) && !entries.includes(f));
  const unusedExports = files.flatMap((f) => {
    const t = taken.get(f) ?? new Set();
    if (t.has('*')) return [];
    return [...new Set(modules[f].exports)].filter((n) => !t.has(n) && !(modules[f].used?.get(n) > 0)).map((n) => `${f}#${n}`);
  });
  return { cycles: rings(edges), orphans, unusedExports, edges };
}

/** Files and lines for each folder of src (a file at the top of src is under '.'), biggest first. */
export function sizeByFolder(files) {
  const out = new Map();
  for (const [path, lines] of Object.entries(files)) {
    const parts = path.split('/');
    const folder = parts.length > 2 ? parts[1] : '.';
    const row = out.get(folder) ?? { folder, files: 0, lines: 0 };
    row.files++; row.lines += lines;
    out.set(folder, row);
  }
  return [...out.values()].sort((a, b) => b.lines - a.lines || a.folder.localeCompare(b.folder));
}

/** The folder of src a path is in, or '(top)' for src/game.ts and src/main.ts. */
export const folderOf = (path) => (path.split('/').length > 2 ? path.split('/')[1] : '(top)');

/**
 * The folders' imports of each other: `table` maps 'from>to' to the count of file imports from one folder to another, and `against` lists
 * the ones that go up the layers (a folder importing a higher layer's, or game.ts and main.ts, which sit above them all), as the lint's
 * import-x/no-restricted-paths zones hold them. A folder on no layer is not judged.
 */
export function folderImports(edges, layers = LAYERS) {
  const level = new Map(layers.flatMap((layer, i) => layer.map((f) => [f, i])));
  level.set('(top)', layers.length);
  const table = {};
  const against = [];
  let between = 0;
  for (const [from, to] of edges) {
    const a = folderOf(from), b = folderOf(to);
    if (a === b) continue;
    between++;
    table[`${a}>${b}`] = (table[`${a}>${b}`] ?? 0) + 1;
    if (level.has(a) && level.has(b) && level.get(b) > level.get(a)) against.push([from, to]);
  }
  return { table, between, against };
}

/**
 * Each class of at least `minLines` in a module: its lines, methods (getters, setters and static ones too), fields, its longest method,
 * and `fewReaders`, how many fields are named (read or set) by at most two methods besides the `wiring` ones: a field only one or two methods
 * touch could go out with them.
 */
export function classStats(ast, { minLines = BIG_CLASS_LINES, wiring = WIRING_METHODS } = {}) {
  const out = [];
  walk(ast, (node) => {
    if (node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') return;
    const lines = node.loc.end.line - node.loc.start.line + 1;
    if (lines < minLines) return;
    const fields = new Set();
    const methods = [];
    for (const m of node.body.body) {
      if (m.type === 'PropertyDefinition' && !m.static && nameOf(m.key)) fields.add(nameOf(m.key));
      if (m.type === 'MethodDefinition') {
        methods.push({ name: nameOf(m.key) ?? '[computed]', lines: m.loc.end.line - m.loc.start.line + 1, node: m, static: m.static });
      }
    }
    // A field is any `this.x` the class names that isn't one of its own methods, getters or setters: set here, or set by a base class or
    // from outside and read here.
    const own = new Set(methods.map((m) => m.name));
    const thisMember = (n) => n?.type === 'MemberExpression' && n.object.type === 'ThisExpression' && !n.computed ? n.property.name : null;
    walk(node.body, (n) => { const f = thisMember(n); if (f && !own.has(f)) fields.add(f); });
    const readers = new Map([...fields].map((f) => [f, new Set()]));
    for (const m of methods) {
      if (m.static || wiring.includes(m.name)) continue;
      walk(m.node, (n) => { const f = thisMember(n); if (f && readers.has(f)) readers.get(f).add(m.name); });
    }
    const longest = methods.reduce((a, m) => (m.lines > (a?.lines ?? 0) ? m : a), null);
    out.push({
      name: node.id?.name ?? '(anonymous)',
      line: node.loc.start.line,
      lines,
      methods: methods.length,
      fields: fields.size,
      longest: longest ? { name: longest.name, lines: longest.lines } : null,
      fewReaders: [...readers.values()].filter((s) => s.size <= 2).length,
    });
  });
  return out.sort((a, b) => b.lines - a.lines);
}

/** Game's wiring: the lines of load(), its registerTuning calls, the lines in frame() that call guard.run, and the files game.ts imports. */
export function gameWiring(text, ast = parseModule(text)) {
  const lines = text.split('\n');
  const game = ast.body.map((n) => n.declaration ?? n).find((n) => n.type === 'ClassDeclaration' && n.id?.name === 'Game');
  const method = (name) => game?.body.body.find((m) => m.type === 'MethodDefinition' && nameOf(m.key) === name);
  const body = (m) => (m ? lines.slice(m.loc.start.line - 1, m.loc.end.line) : []);
  const load = method('load'), frame = method('frame');
  const { imports } = moduleInfo('src/game.ts', text, ast);
  return {
    loadLines: load ? load.loc.end.line - load.loc.start.line + 1 : 0,
    loadTunings: body(load).filter((l) => /\bregisterTuning\(/.test(l)).length,
    frameGuardRuns: body(frame).filter((l) => /\bguard\.run\(/.test(l)).length,
    imports: new Set(imports.map((i) => i.to)).size,
  };
}

/** Where the code is, for what changes most: the docs change in nearly every pull request by design, so they would crowd it out. */
export const CODE_FOLDERS = ['src/', 'tests/', 'tools/'];

/** The code files changed in most commits, from `git log --name-only --format=` output (a path a line, blank lines between commits). */
export function churn(logText, top = 20, folders = CODE_FOLDERS) {
  const counts = new Map();
  for (const line of logText.split('\n')) {
    const path = line.trim();
    if (path && folders.some((f) => path.startsWith(f))) counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return [...counts].map(([file, commits]) => ({ file, commits })).sort((a, b) => b.commits - a.commits || a.file.localeCompare(b.file))
    .slice(0, top);
}

export function median(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Each merged pull request's changed files, as lists: the median count, and the share that changed any of `watch` (the game's file under
 * both its names, as merges before #1891 changed `src/game.js`). */
export function mergeStats(fileLists, watch = ['src/game.ts', 'src/game.js']) {
  return {
    merges: fileLists.length,
    medianFiles: median(fileLists.map((l) => l.length)),
    changedGame: fileLists.filter((l) => watch.some((w) => l.includes(w))).length,
  };
}

/** The headline numbers, flat, each with which way is worse: what the table leads with and what --compare and docs/tidy.md report. */
export function headline(report) {
  const g = report.game ?? {};
  const cls = (name) => report.classes.find((c) => c.name === name);
  return {
    srcFiles: { value: report.src.files, worse: 'up' },
    srcLines: { value: report.src.lines, worse: 'up' },
    gameLines: { value: g.lines, worse: 'up' },
    loadLines: { value: g.loadLines, worse: 'up' },
    loadTunings: { value: g.loadTunings, worse: 'up' },
    frameGuardRuns: { value: g.frameGuardRuns, worse: 'up' },
    gameFields: { value: cls('Game')?.fields, worse: 'up' },
    gameFewReaders: { value: cls('Game')?.fewReaders, worse: 'up' },
    gameImports: { value: g.imports, worse: 'up' },
    bigClasses: { value: report.classes.length, worse: 'up' },
    importCycles: { value: report.graph.cycles.length, worse: 'up' },
    orphans: { value: report.graph.orphans.length, worse: 'up' },
    unusedExports: { value: report.graph.unusedExports.length, worse: 'up' },
    importsBetweenFolders: { value: report.folders.between, worse: 'up' },
    againstLayers: { value: report.folders.against, worse: 'up' },
    ...(report.git ? {
      prMedianFiles: { value: report.git.medianFiles, worse: 'up' },
      prsChangingGame: { value: report.git.changedGame, worse: 'up' },
    } : {}),
  };
}

/** What moved between two runs' JSON: each headline number that changed, with how much and whether that is the worse way. */
export function compare(before, after) {
  const a = headline(before), b = headline(after);
  return Object.keys(b).flatMap((key) => {
    const was = a[key]?.value, now = b[key].value;
    if (typeof was !== 'number' || typeof now !== 'number' || was === now) return [];
    const by = now - was;
    return [{ key, was, now, by, worse: (by > 0) === (b[key].worse === 'up') }];
  }).sort((x, y) => Number(y.worse) - Number(x.worse) || Math.abs(y.by / (y.was || 1)) - Math.abs(x.by / (x.was || 1)));
}

const n = (v) => (typeof v === 'number' ? v.toLocaleString('en-GB') : String(v ?? '-'));
const pad = (rows) => {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return rows.map((r) => r.map((c, i) => (i ? String(c).padStart(widths[i]) : String(c).padEnd(widths[i]))).join('  ')).join('\n');
};

/** The short table. */
export function formatReport(report) {
  const h = headline(report);
  const out = [`Code health at ${report.commit} (${report.date})`, ''];
  out.push(pad([['headline', 'now', 'ceiling'], ...Object.entries(h).map(([k, v]) => [k, n(v.value), CEILINGS[k] === undefined ? '' : n(CEILINGS[k])])]));
  out.push('', pad([['folder', 'files', 'lines'], ...report.folderSizes.slice(0, 12).map((r) => [`src/${r.folder}`, n(r.files), n(r.lines)])]));
  out.push('', pad([['class over 1,000 lines', 'lines', 'methods', 'fields', 'named by <=2', 'longest method'],
    ...report.classes.map((c) => [`${c.file} ${c.name}`, n(c.lines), n(c.methods), n(c.fields), n(c.fewReaders),
      c.longest ? `${c.longest.name} ${n(c.longest.lines)}` : '-'])]));
  out.push('', `Import cycles: ${report.graph.cycles.length}`, ...report.graph.cycles.map((r) => `  ${r.join(', ')}`));
  out.push(`Files in src nothing in src imports: ${report.graph.orphans.length}`, ...report.graph.orphans.map((f) => `  ${f}`));
  out.push(`Exports nothing imports or uses: ${report.graph.unusedExports.length}`, ...report.graph.unusedExports.map((f) => `  ${f}`));
  const folders = [...new Set(Object.keys(report.folders.table).flatMap((k) => k.split('>')))].sort();
  const short = (f) => f.slice(0, 5);
  out.push('', `Imports between folders: ${n(report.folders.between)}, ${n(report.folders.against)} up the layers (eslint.config.js LAYERS). From (row) to (column):`);
  out.push(pad([['', ...folders.map(short)], ...folders.map((a) => [a, ...folders.map((b) => report.folders.table[`${a}>${b}`] ?? (a === b ? '.' : ''))])]));
  if (report.git) {
    out.push('', `Changed most since ${report.git.since}:`, pad(report.git.churn.map((c) => [`  ${c.file}`, n(c.commits)])));
    out.push(`The last ${report.git.merges} merges: median ${n(report.git.medianFiles)} files, ${report.git.changedGame} changed src/game.ts`);
  }
  return out.join('\n');
}

/** --compare's text. */
export function formatCompare(moved, beforeCommit) {
  if (!moved.length) return `Nothing moved since ${beforeCommit}.`;
  return [`Moved since ${beforeCommit}:`, ...moved.map((m) => `  ${m.key}: ${n(m.was)} -> ${n(m.now)} (${m.by > 0 ? '+' : ''}${n(m.by)}${m.worse ? ', worse' : ''})`)]
    .join('\n');
}

// ---- Reading the checkout ----

const SKIP = new Set(['node_modules', 'fixtures', 'engine-review']);

function jsFiles(root, dir) {
  const out = [];
  const go = (d) => {
    for (const name of readdirSync(join(root, d))) {
      if (SKIP.has(name) || name.startsWith('.')) continue;
      const p = join(d, name);
      if (statSync(join(root, p)).isDirectory()) go(p);
      else if (/\.mjs$/.test(name) || isSource(name)) out.push(toRepo(p)); // TypeScript too, as src is converted (#1889)
    }
  };
  go(dir);
  return out.sort();
}

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

/** The git part: the window is the 30 days up to HEAD's own commit, so a run on the same commit gives the same numbers on any day. */
export function readGit(root, { days = 30, merges = 60 } = {}) {
  const head = Number(git(root, ['log', '-1', '--format=%ct']).trim());
  const since = new Date((head - days * 86400) * 1000).toISOString().slice(0, 10);
  const log = git(root, ['log', '--no-merges', `--since=${head - days * 86400}`, '--name-only', '--format=', 'HEAD']);
  const ids = git(root, ['log', '--first-parent', '--merges', '-n', String(merges), '--format=%H', 'HEAD']).split('\n').filter(Boolean);
  const lists = ids.map((id) => git(root, ['diff', '--name-only', `${id}^1`, id]).split('\n').filter(Boolean));
  return { since, churn: churn(log), ...mergeStats(lists) };
}

/** The modules the html pages load themselves, which nothing imports: `<script type="module" src="/src/...">`. */
export function htmlEntries(html) {
  return [...html.matchAll(/<script[^>]*type="module"[^>]*src="\/?(src\/[^"]+)"/g)].map((m) => m[1]);
}

/** The whole report for a checkout. Without `others` the tests and tools aren't read, so unused exports count only src's own imports. */
export function measure(root, { withGit = true, others: withOthers = true } = {}) {
  const src = jsFiles(root, 'src');
  const others = withOthers ? [...jsFiles(root, 'tests'), ...jsFiles(root, 'tools')] : [];
  const modules = {};
  const lines = {};
  const classes = [];
  let game = null;
  for (const file of [...src, ...others]) {
    const text = readFileSync(join(root, file), 'utf8');
    let ast;
    try {
      ast = file.endsWith('.ts') ? parseSource(file, text, { loc: true, range: true }) : parseModule(text);
    } catch {
      continue; // a tool or test that isn't a module (none in src): it imports nothing the graph needs
    }
    modules[file] = { ...moduleInfo(file, text, ast), used: namesUsedInside(ast) };
    if (!file.startsWith('src/')) continue;
    lines[file] = lineCount(text);
    for (const c of classStats(ast)) classes.push({ file, ...c });
    if (file === 'src/game.ts') game = { lines: lineCount(text), ...gameWiring(text, ast) };
  }
  const pages = readdirSync(root).filter((f) => f.endsWith('.html'));
  const entries = pages.flatMap((f) => htmlEntries(readFileSync(join(root, f), 'utf8')));
  const graph = importGraph(modules, { entries });
  const folders = folderImports(graph.edges);
  const commit = git(root, ['rev-parse', '--short=8', 'HEAD']).trim();
  const date = git(root, ['log', '-1', '--format=%cs']).trim();
  return {
    commit,
    date,
    src: { files: src.length, lines: Object.values(lines).reduce((a, b) => a + b, 0) },
    folderSizes: sizeByFolder(lines),
    game,
    classes: classes.sort((a, b) => b.lines - a.lines),
    graph: { cycles: graph.cycles, orphans: graph.orphans, unusedExports: graph.unusedExports },
    folders: { table: folders.table, between: folders.between, against: folders.against.length },
    git: withGit ? readGit(root) : null,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const report = measure(root);
  const at = args.indexOf('--compare');
  if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else if (at >= 0) {
    const before = JSON.parse(readFileSync(args[at + 1], 'utf8'));
    console.log(formatCompare(compare(before, report), before.commit));
  } else console.log(formatReport(report));
}
