// Holds a claim about "every" or "all" of something to a count of the whole project, by folder.
//
//   Every: `Math\.random` in `src`, except `src/core/random.ts`, because a new game's seed is made there
//   Every: none, because <why nothing can be counted>
//
// The pattern is a regular expression. The count always covers the whole of the project's source, so a use outside the places the line gives is found
// and said, not missed.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openLines, tidy } from './markdown.mjs';

const list = (out) => out.split('\0').filter(Boolean);
const clean = (path) => path.replace(/^\.\//, '').replace(/\/+$/, '');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function rule(said) {
  if (/^none\b/i.test(said)) return { none: true, bad: said.split(' ').length < 4 ? 'says "none" without why' : null };
  const got = { pattern: [], in: [], except: [] };
  let to = 'pattern';
  for (const m of said.split(/\bbecause\b/i)[0].matchAll(/`([^`]+)`|\b(in|except)\b/gi)) {
    if (m[2]) to = m[2].toLowerCase();
    else got[to].push(m[1]);
  }
  const r = { pattern: got.pattern[0], in: got.in.map(clean), except: got.except.map(clean), bad: null };
  if (got.pattern.length !== 1) return { ...r, bad: 'needs one pattern in backticks, then "in" and "except" with their paths in backticks' };
  if (r.except.length && !/\bbecause \S/i.test(said)) return { ...r, bad: 'leaves something out with "except" and doesn\'t say why, after "because"' };
  try {
    if (new RegExp(r.pattern).test('')) r.bad = `has a pattern that matches anything: ${r.pattern}`;
  } catch (e) {
    r.bad = `has a pattern that isn't a regular expression: ${e.message}`;
  }
  return r;
}

/** The `Every:` lines of an issue: [{ pattern, in, except, bad }] or { none, bad }, `bad` saying what is wrong with it. */
export function parseEvery(body = '') {
  return openLines(body).flatMap((raw) => {
    const m = /^[\s>*_-]*every:[*_]*\s*(.*)$/i.exec(raw);
    return m ? [rule(tidy(m[1]))] : [];
  });
}

/** The rule an issue's own `grep "x" src` line implies, so one with no `Every:` line is still told what it left out. */
export function fromGrep(lines) {
  for (const line of lines) {
    const m = /`grep (?:-\S+ )*(?:"([^"]+)"|'([^']+)'|([^\s`]+)) ([^`]+)`/.exec(line);
    if (!m) continue;
    const only = /\bonly in ((?:`[^`]+`(?:, | and )?)+)/.exec(line.replace(m[0], ''));
    const except = only ? [...only[1].matchAll(/`([^`]+)`/g)].map((x) => clean(x[1])) : [];
    return { pattern: m[1] ?? m[2] ?? m[3], in: m[4].trim().split(/\s+/).map(clean), except, bad: null };
  }
  return null;
}

/**
 * The project's files under these paths, tracked or not. A file git has that isn't on disk, in a checkout of only part of the project, stops the
 * count: leaving it out would give a lower number that looks like a true one.
 */
export function sourceFiles(root, paths) {
  const git = (...args) => list(execFileSync('git', [...args, '--', ...paths], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }));
  const deleted = new Set(git('ls-files', '-z', '--deleted'));
  const files = [...new Set(git('ls-files', '-z', '--cached', '--others', '--exclude-standard'))].filter((f) => !deleted.has(f)).sort();
  const absent = files.filter((f) => !existsSync(join(root, f)));
  if (absent.length) throw new Error(`can't count: ${absent.length} files aren't checked out here, ${absent[0]} among them`);
  return files;
}

export function folderOf(path, depth) {
  const parts = path.split('/');
  return parts.length > depth ? parts.slice(0, depth).join('/') : path;
}

const under = (path, place) => path === place || path.startsWith(`${place}/`);

/** The path under every ending that means the same file. */
export function spellings(path, sameFile) {
  const ending = sameFile.find((e) => path.endsWith(e));
  return ending ? sameFile.map((e) => path.slice(0, -ending.length) + e) : [path];
}

/** What is wrong with a rule, whoever is about to use it: `bad`, or leaving out everywhere it looks, which would count nothing. */
export function ruleProblem(r, config) {
  if (r.bad || r.none) return r.bad ?? null;
  const whole = r.except.find((p) => [...config.source, ...r.in].some((s) => under(s, p)));
  return whole ? `leaves out ${whole}, which is everywhere it looks` : null;
}

/** Counts a rule over the project: { folders: { folder: uses }, left, kept, outside: [folders], nowhere: [paths of the rule with no file] }. */
export function countUses(r, { root, config }) {
  const files = sourceFiles(root, [...new Set([...config.source, ...r.in])]);
  const places = r.in.flatMap((p) => spellings(p, config.sameFile));
  const except = r.except.flatMap((p) => spellings(p, config.sameFile));
  const folders = {};
  const outside = new Set();
  let left = 0;
  let kept = 0;
  for (const file of files) {
    const uses = [...readFileSync(join(root, file), 'utf8').matchAll(new RegExp(r.pattern, 'gm'))].length;
    if (!uses) continue;
    if (except.some((p) => under(file, p))) {
      kept += uses;
      continue;
    }
    const folder = folderOf(file, config.folderDepth);
    folders[folder] = (folders[folder] ?? 0) + uses;
    left += uses;
    if (places.length && !places.some((p) => under(file, p))) outside.add(folder);
  }
  const nowhere = [...r.in, ...r.except].filter((p) => !files.some((f) => spellings(p, config.sameFile).some((s) => under(f, s))));
  return { folders, left, kept, outside: [...outside], nowhere };
}

/** Whether a line names the folder itself. A file inside it doesn't stand for the folder. */
export function names(text, folder, config) {
  return spellings(folder, config.sameFile).some((f) => new RegExp(`(?<![\\w./-])${escape(f)}(?![\\w-]|/\\w|\\.\\w)`).test(text));
}

/** Whether a line gives the pattern itself, as a closing `grep` does. */
export const givesPattern = (text, r) => text.replace(/\\/g, '').includes(r.pattern.replace(/\\/g, ''));

/** A count as lines to read, the most first. */
export function tell(r, count) {
  const rows = Object.entries(count.folders).sort((a, b) => b[1] - a[1]);
  return [`\`${r.pattern}\`: ${count.left} left${count.kept ? `, and ${count.kept} where it may stay` : ''}`,
    ...rows.map(([f, n]) => `  ${f}: ${n}${count.outside.includes(f) ? ' (outside where the issue looks)' : ''}`)];
}

/**
 * What is wrong with an issue that claims all of something, one line each. `work` is its lines of work still to do, `doneWhen` the lines that say how
 * it will be known to be finished, and `draft` one not filed yet, whose pattern has to find something or it is likely mistyped.
 */
export function everyProblems({ title = '', body = '', work = [], doneWhen = [], draft = false }, ctx) {
  const { config } = ctx;
  const ask = 'add "Every: `pattern` in `folder`, except `file`, because ...", or "Every: none" and why nothing can be counted';
  let rules = parseEvery(body);
  const found = [];
  if (!rules.length) {
    const claim = [title, ...doneWhen].find((l) => config.claims.test(l));
    if (!claim) return [];
    found.push(`claims all of something and has no Every: line to count it by ("${claim}"): ${ask}`);
    rules = [fromGrep(doneWhen)].filter(Boolean);
  }
  for (const r of rules) {
    const problem = ruleProblem(r, config);
    if (problem) found.push(`Every: line ${problem}: ${ask}`);
    if (problem || r.none) continue;
    const count = countUses(r, ctx);
    for (const p of count.nowhere) found.push(`Every: line names ${p}, which has no files`);
    if (draft && !count.left && !count.kept) found.push(`Every: pattern \`${r.pattern}\` finds nothing anywhere: check it`);
    for (const [folder, n] of Object.entries(count.folders)) {
      if (!work.some((l) => names(l, folder, config))) {
        found.push(`\`${r.pattern}\` is in ${folder} ${n} time${n === 1 ? '' : 's'} and no line of work names it: add a line for it, or put it after "except" with why, after "because"`);
      }
    }
  }
  return found;
}
