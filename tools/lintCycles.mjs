// The import cycles in src, found by ESLint's import-x/no-cycle and held to the list in eslint.config.js (KNOWN_CYCLES, #1883). The rule warns in
// each file that has an import on a ring; the rings are the strongly connected parts of the graph of imports between those files. A ring is named by its
// files, sorted, so one that gains or loses a file is a different ring: the new one fails as not on the list and the old one as gone.

import { dirname, join, relative } from 'node:path';

/**
 * The imports among the files on a ring, as `[from, to]` pairs of repo paths. ESLint's results say which files have an import on a ring (the rule
 * warns on at least one in each, though not on every one), and `importsOf(path)` gives the repo paths a file imports, so the rings can be put
 * together from the warned files and every import between them.
 */
export function cycleEdges(results, importsOf, root = process.cwd()) {
  const warned = new Set(results
    .filter((r) => r.messages.some((m) => m.ruleId === 'import-x/no-cycle'))
    .map((r) => relative(root, r.filePath).split('\\').join('/')));
  return [...warned].flatMap((file) => importsOf(file).filter((to) => warned.has(to)).map((to) => [file, to]));
}

/** The repo paths a module's text imports, from its path: static imports, re-exports and `import()` of a plain string, as the rule counts them. */
export function importsIn(file, text, parse) {
  const out = [];
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    const source = node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration' || node.type === 'ExportNamedDeclaration'
      ? node.source?.value
      : node.type === 'ImportExpression' && node.source.type === 'Literal' ? node.source.value : null;
    if (typeof source === 'string' && source.startsWith('.')) out.push(relative('.', join(dirname(file), source)).split('\\').join('/'));
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value.type === 'string') visit(value);
    }
  };
  visit(parse(text));
  return out;
}

/** The rings in a graph of `[from, to]` edges: each strongly connected part of two files or more, its files sorted, the rings sorted. */
export function rings(edges) {
  const next = new Map();
  for (const [a, b] of edges) {
    if (!next.has(a)) next.set(a, []);
    if (!next.has(b)) next.set(b, []);
    next.get(a).push(b);
  }
  // Tarjan's algorithm, with its own stack rather than recursion, so a long chain can't overflow.
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], found = [];
  let counter = 0;
  for (const start of next.keys()) {
    if (index.has(start)) continue;
    const work = [[start, 0]];
    index.set(start, counter); low.set(start, counter++); stack.push(start); onStack.add(start);
    while (work.length) {
      const top = work.at(-1);
      const [v, i] = top;
      const outs = next.get(v);
      if (i < outs.length) {
        top[1]++;
        const w = outs[i];
        if (!index.has(w)) {
          index.set(w, counter); low.set(w, counter++); stack.push(w); onStack.add(w);
          work.push([w, 0]);
        } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
        continue;
      }
      work.pop();
      if (work.length) { const u = work.at(-1)[0]; low.set(u, Math.min(low.get(u), low.get(v))); }
      if (low.get(v) === index.get(v)) {
        const ring = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); ring.push(w); } while (w !== v);
        if (ring.length > 1) found.push(ring.sort());
      }
    }
  }
  return found.sort((a, b) => a.join().localeCompare(b.join()));
}

const key = (ring) => [...ring].sort().join(' ');

/** What differs from the list: `added`, rings found that aren't on it, and `gone`, rings on it that weren't found. Both fail the lint. */
export function compareCycles(found, known) {
  const knownKeys = new Set(known.map(key));
  const foundKeys = new Set(found.map(key));
  return {
    added: found.filter((ring) => !knownKeys.has(key(ring))),
    gone: known.filter((ring) => !foundKeys.has(key(ring))),
  };
}

/** The lint's report on the rings: an empty list when they match KNOWN_CYCLES, else a line for each one added or gone. */
export function cycleProblems({ added, gone }) {
  return [
    ...added.map((ring) => `A new import cycle, not on KNOWN_CYCLES in eslint.config.js, among ${ring.join(', ')}. Break it: move what both sides need into a lower module.`),
    ...gone.map((ring) => `An import cycle on KNOWN_CYCLES in eslint.config.js has gone: ${ring.join(', ')}. Take it off the list.`),
  ];
}
