// Checks that an issue is ready to be started, before /todo reads it and before /idea files it (#774). Sessions stalled or finished short when an
// issue left part of the job to be guessed: a question left in the body, no scale for something that has to hold at a size, nothing to say what
// makes a new place lived in, no price for something that adds to the world or the frame, no word of which kit pieces a new look uses, a claim about all of something with no way to count it, a path that isn't there, a console line that doesn't run, work handed to an issue that doesn't take it, or more
// lines than one session holds well.
//
//   node tools/issueLint.mjs <n>              one open issue
//   node tools/issueLint.mjs --all            every open issue not held back, then a count by problem
//   node tools/issueLint.mjs --file <path>    a draft; Title:, Labels: (comma separated) and Milestone: lines at its top stand for what GitHub would hold
//
// A `❓ question` passes whatever it holds: it is not ready work and `/todo` never starts one, so it is linted once the label comes off (#1848).
// Issues are filed through `tools/fileIssue.mjs`, which runs this first.
//
// One line per problem, saying what to do; exits 1 if there is any.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { requirements } from './issueCheck.mjs';
import { loadConfig } from './proof/config.mjs';
import { everyProblems } from './proof/every.mjs';
import { section, tidy, without } from './proof/markdown.mjs';

/** More lines of work than this and one session doesn't hold them well (#681 has 49). */
export const MAX_WORK = 12;

/** A question is not ready work, so the lint passes it until the label comes off (#1848). */
export const QUESTION = '❓ question';

/** Labels of issues that are kept but not worked, so `--all` leaves them out (the same four `tools/nextTodo.mjs` skips). */
export const HELD_BACK = ['❓ question', '🧪 testing', '💤 later', '🤦‍♂️ wontfix'];

export { section, without };

/** Questions still in the body: they are asked of Jamie before the issue is filed, and answered under "Settled with Jamie". */
export function questionsLeft(body = '') {
  const left = /^\s*(?:#{1,6}\s+)?\**\s*questions? to settle first\b/im.test(body ?? '');
  return left ? ['still has a "Questions to settle first" section: ask Jamie now, then move the answers under "Settled with Jamie" and drop the section'] : [];
}

/** Lines of its own work: what `requirements()` gives, without Done when, the Looks like list and the standard for what you'll see (#774). */
export function ownWork(body = '', title = '') {
  return requirements(without(body, /^(done when|looks like|lived in|the standard for anything you'll see)\b/i), title);
}

export function tooBig(body = '', title = '') {
  const n = ownWork(body, title).length;
  return n > MAX_WORK
    ? [`has ${n} lines of its own work, more than ${MAX_WORK}: split it into issues of at most ${MAX_WORK}, the later ones with "Depends on:" the earlier`]
    : [];
}

// A line shows how it will be known to be done if it names a test, a command or a scene, or says it is looked at or heard.
const SHOWS = /`[^`]+`|\btests?\b|\bscene\b|\bby (eye|ear)\b/i;

export function doneWhen(body = '') {
  const text = section(body, /^done when\b/i);
  if (text === null) return ['has no "Done when" section: add one, a line for each way it will be known to be finished'];
  // A line with lines under it is one thing to show: the lines under it say what it is made of, so only the ones at the left are held to this.
  const top = text.split('\n').filter((l) => /^(?:[-*+]|\d+\.)\s/.test(l));
  const lines = top.length ? requirements(top.join('\n'), '') : requirements(text, '');
  if (!lines.length) return ['"Done when" has no lines: say how it will be known to be finished'];
  return lines.filter((l) => !SHOWS.test(l)).map((l) => `"Done when" line names no test, command, scene or "by eye": ${l}`);
}

/** The size it has to hold at, for work in the world or about speed (a length, a count, a load or frame budget), or "none" and why. */
export function scale(body = '', labels = []) {
  if (!labels.some((l) => ['🌾 world', '🚀 performance'].includes(l))) return [];
  const m = /^[\s>*_-]*scale:\**\s*(.*)$/im.exec(body ?? '');
  const ask = 'add a "Scale:" line: the size it has to hold at on the plan (a length, a count, a load or frame budget), or "none" and why';
  if (!m || !tidy(m[1])) return [`is labelled for the world or performance and has no Scale: line: ${ask}`];
  if (/^none\b/i.test(tidy(m[1])) && tidy(m[1]).split(' ').length < 4) return [`Scale: says "none" without why: ${ask}`];
  return [];
}

/** Issues from this number on are filed with a Lived in list when they place something new; older ones get theirs from the session that builds them. */
export const LIVED_IN_FROM = 1700;

/** How many small things a Lived in list names, at least (`.claude/rules/looks.md`, "Lived in"). */
export const LIVED_IN_MIN = 5;

const heading = (name) => new RegExp(`^\\s*(?:#{1,6}\\s+|\\*\\*)\\s*${name}\\b`, 'im');

/**
 * A world issue that places something new you'll see (a place on the plan and a Looks like list, not a bug) lists the small things that say what
 * happens there and what moves or sounds there: a Lived in section of at least five, or "Lived in: none" and why (#1689). A draft has no number.
 */
export function livedIn(body = '', labels = [], number) {
  if (!labels.includes('🌾 world') || labels.includes('🐛 bug')) return [];
  if (number !== undefined && number < LIVED_IN_FROM) return [];
  const place = /^[\s>*_-]*place:\**\s*(.*)$/im.exec(body ?? '');
  if (!place || /^not placed\b/i.test(tidy(place[1]).replace(/[*_`]/g, '')) || !heading('looks like').test(body ?? '')) return [];
  const ask = `add a "Lived in" section: ${LIVED_IN_MIN} to 10 small things that say what happens there, and what moves or sounds there (\`.claude/rules/looks.md\`, "Lived in")`;
  const none = /^[\s>*_-]*lived in:\**\s*none\b(.*)$/im.exec(body ?? '');
  if (none) return tidy(none[1]).split(' ').filter(Boolean).length < 3 ? [`Lived in: says "none" without why: ${ask}, or say why there is nothing`] : [];
  const text = section(body, /^lived in\b/i);
  if (text === null) return [`places something new in the world and has no Lived in section: ${ask}`];
  const items = text.split('\n').filter((l) => /^\s*(?:[-*+]|\d+\.)\s/.test(l)).length;
  return items < LIVED_IN_MIN ? [`its Lived in list has ${items} things, fewer than ${LIVED_IN_MIN}: ${ask}`] : [];
}

/** Issues after this number are filed with a Cost: line when they add to the world or the frame; older ones get theirs from the session that builds them. */
export const COST_FROM = 1789;

/** What a Cost: line names, each with a number or "none" where it doesn't apply (#1788). */
const COST_PARTS = [
  ['draw calls', /draw ?calls?/i],
  ['triangles', /triangles?|tris\b/i],
  ['materials', /materials?/i],
  ['what runs each frame', /frame/i],
  ['when it is built', /\bbuil[dt]|before play|in pieces/i],
];

/**
 * A feature or an enhancement for the world, the vehicles or the girls says what it will cost before it is built, as a world issue says its
 * scale: "Cost:" then the draw calls, triangles and materials at most, what runs each frame and how often it needs to, and when it is built
 * (before play, or in pieces), or "Cost: none" and why (#1788). A draft has no number, so it is always held to it.
 */
export function cost(body = '', labels = [], number) {
  if (!labels.some((l) => ['✨ feature', '⚡ enhancement'].includes(l))) return [];
  if (!labels.some((l) => ['🌾 world', '🏍️ vehicles', '👭 girls'].includes(l))) return [];
  if (number !== undefined && number < COST_FROM) return [];
  const m = /^[\s>*_-]*cost:\**[ \t]*(.*)$/im.exec(body ?? ''); // the price is on the line itself, never read from the next one
  const ask =
    'add a "Cost:" line: draw calls, triangles and materials at most, what runs each frame and how often, and when it is built (before play, or in pieces), or "none" and why';
  const said = tidy(m?.[1] ?? '');
  if (!m || !said) return [`adds to the world, a vehicle or the girls and has no Cost: line: ${ask}`];
  if (/^none\b/i.test(said)) return said.split(' ').length < 4 ? [`Cost: says "none" without why: ${ask}`] : [];
  const missing = COST_PARTS.filter(([, re]) => !re.test(said)).map(([name]) => name);
  return missing.length ? [`Cost: line doesn't say ${missing.join(', ')} (a number, or "none" where it doesn't apply): ${ask}`] : [];
}

const backticked = (line) => [...line.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);

/** The kit catalogue's page, written from every kit's list by `tools/kitCatalogue.mjs` (#1895). */
export const KITS_PAGE = resolve(import.meta.dirname, '..', 'docs/kits.md');

/** The pieces the catalogue holds, by the names it gives them: the first cell of each row of its tables. */
export function cataloguePieces(text = readFileSync(KITS_PAGE, 'utf8')) {
  return new Set([...text.matchAll(/^\|\s*`([^`\n]+)`\s*\|/gm)].map((m) => m[1]));
}

let catalogue;
/** The catalogue's pieces, read once however many issues are linted. */
const knownPieces = () => (catalogue ??= cataloguePieces());

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/**
 * A world or vehicles issue with a Looks like list says on a Kit: line which of the catalogue's pieces it uses, by their names in `docs/kits.md`,
 * and the piece it adds to which kit, or "Kit: none" and why, so the build looks in the kits before it makes its own (#2030). A name the
 * catalogue doesn't have passes only where its part of the line (up to a ";") says it is added or new and names the kit it goes in.
 */
export function kitLine(body = '', labels = [], pieces = knownPieces()) {
  if (!labels.some((l) => ['🌾 world', '🏍️ vehicles'].includes(l)) || !heading('looks like').test(body ?? '')) return [];
  const ask =
    'add a "Kit:" line: the pieces it uses from the catalogue (`docs/kits.md`) by their names there, and the piece it adds to which kit, or "none" and why';
  const m = /^[\s>*_-]*kit:\**[ \t]*(.*)$/im.exec(body ?? ''); // on the line itself, never read from the next one
  const said = tidy((m?.[1] ?? '').replace(/^[*_\s]+/, ''));
  if (!said) return [`has a Looks like list and no Kit: line: ${ask}`];
  if (/^none\b/i.test(said)) return tidy(said.replace(/^none\b[\s,.:;-]*/i, '')).split(' ').filter(Boolean).length < 3 ? [`Kit: says "none" without why: ${ask}`] : [];
  const problems = [];
  let named = 0;
  for (const clause of said.split(';')) {
    for (const m of clause.matchAll(/`([^`\n]+)`/g)) {
      if (!IDENTIFIER.test(m[1])) continue;
      named++;
      if (pieces.has(m[1])) continue;
      const before = clause.slice(0, m.index);
      const words = clause.replace(/`[^`\n]*`/g, (t) => (/\//.test(t) ? t : ''));
      if (/\b(adds?|new)\b/i.test(before) && /kit/i.test(words)) continue;
      problems.push(`Kit: names \`${m[1]}\`, which isn't in the catalogue (\`docs/kits.md\`): give the piece's name there, or say in its part of the line that it is added and to which kit`);
    }
  }
  if (!named) return [`Kit: names no piece: ${ask}`];
  return problems;
}

const PATH = /^(?:src|tests|tools|docs|\.claude)\/\S*$/;

/** The same file under its other ending: an issue written before a folder became TypeScript still means the file that is there now (#1893). */
const otherEnding = (path) => (/\.js$/.test(path) ? path.replace(/\.js$/, '.ts') : path.replace(/\.ts$/, '.js'));

/** Paths under src/, tests/, tools/, docs/ or .claude/ in backticks that aren't there, unless their line says they are new. `exists` is given the path. */
export function missingPaths(body = '', exists = existsSync) {
  const found = [];
  for (const line of (without(body, /^(what is there now|already done)\b/i) ?? '').split('\n')) {
    if (/\b(new|creates?|created)\b/i.test(line)) continue;
    for (const token of backticked(line)) {
      const first = token.split(/\s+/)[0].replace(/[#:]\S*$/, '').replace(/[.,;)]+$/, '');
      if (PATH.test(first) && !/[<*{…]|\.\.\./.test(first) && !exists(first) && !exists(otherEnding(first))) found.push(first);
    }
  }
  return [...new Set(found)].map((p) => `names ${p}, which isn't there: fix the path, or say on its line that it is new`);
}

/** Backticked lines that might be console lines; `consolePath.sh` says which of them are, and whether they run. */
export function consoleLines(body = '') {
  const lines = [];
  for (const line of without(body, /^(what is there now|already done)\b/i).split('\n')) {
    for (const token of backticked(line)) {
      const t = tidy(token);
      if (t.length > 80 || /[<>{}…]|\.\.\.|^\/|(^|\s)(src|tests|tools|docs|\.claude)\//.test(t)) continue;
      lines.push(t);
    }
  }
  return [...new Set(lines)];
}

/** Console lines that `verdict(line)` gives a reason for (`tools/consolePath.sh` said NO); lines it skips or passes are fine. */
export function consoleProblems(body = '', verdict = () => undefined) {
  return consoleLines(body).flatMap((l) => {
    const why = verdict(l);
    return why === undefined ? [] : [`console line \`${l}\` doesn't run (${why || 'no such path'}): try it with tools/consolePath.sh and fix it`];
  });
}

const HANDS = [
  /#(\d+)\s+(?:adds|will add|does|will do|builds|will build|handles|will handle|covers|turns|provides|fixes|will fix)\b/gi,
  /\b(?:left|leave|leaves|saved|kept|held)\s+for\s+#(\d+)/gi,
  /\bfor\s+#(\d+)\s+to\s+\w+/gi,
];

/** Work handed to another open issue that doesn't name this one. `lookup(n)` gives { body, title } of an open issue, or nothing if it is closed. */
export function handsOff(body = '', self, lookup = () => undefined) {
  if (!self) return [];
  const text = without(body, /^(what is there now|already done|settled with jamie)\b/i).split('\n').filter((l) => !/^\s*(depends on|builds on|was todo)/i.test(l)).join('\n');
  const named = new Set();
  for (const re of HANDS) for (const m of text.matchAll(re)) named.add(Number(m[1]));
  named.delete(self);
  return [...named].sort((a, b) => a - b).flatMap((n) => {
    const other = lookup(n);
    if (!other || new RegExp(`#${self}(?!\\d)`).test(`${other.title ?? ''}\n${other.body ?? ''}`)) return [];
    return [`hands work to #${n}, which doesn't name #${self}: add a line to #${n} that takes it (or do it here)`];
  });
}

/** `--all` holds issues from this number on to an `Every:` line; an older one gets its own when it is next linted to be started (#2011). */
export const EVERY_FROM = 2011;

/** What `tools/proof/` needs of an issue to check what it claims about every or all of something. */
export function claimParts({ number, title = '', body = '' }) {
  const text = section(body, /^done when\b/i);
  return { title, body, work: ownWork(body), doneWhen: text === null ? [] : requirements(text, ''), draft: number === undefined };
}

/** Counts what an issue claims all of, in this checkout. It is `lint`'s default, so a caller that forgets it still gets it. */
function countClaims(parts) {
  const root = resolve(import.meta.dirname, '..');
  return everyProblems(parts, { root, config: loadConfig(root) });
}

/** Every check on one issue ({ number, title, body, labels: [names] }): [{ check, text }]. */
export function lint(issue, { exists = existsSync, verdict = () => undefined, lookup = () => undefined, every = countClaims, pieces = knownPieces() } = {}) {
  const { number, title = '', body = '' } = issue;
  const labels = (issue.labels ?? []).map((l) => l.name ?? l);
  if (labels.includes(QUESTION)) return [];
  const tag = (check, list) => list.map((text) => ({ check, text }));
  return [
    ...tag('questions', questionsLeft(body)),
    ...tag('size', tooBig(body, title)),
    ...tag('done-when', doneWhen(body)),
    ...tag('scale', scale(body, labels)),
    ...tag('lived-in', livedIn(body, labels, number)),
    ...tag('cost', cost(body, labels, number)),
    ...tag('kit', kitLine(body, labels, pieces)),
    ...tag('every', every(claimParts(issue))),
    ...tag('path', missingPaths(body, exists)),
    ...tag('console', consoleProblems(body, verdict)),
    ...tag('hands-off', handsOff(body, number, lookup)),
  ];
}

/** Runs the candidate lines through `tools/consolePath.sh` in one go (it starts the test runner, so once for everything) and gives back a verdict function. */
export function consoleVerdicts(lines, root = resolve(import.meta.dirname, '..')) {
  if (!lines.length) return () => undefined;
  let out;
  try {
    out = execFileSync('sh', ['tools/consolePath.sh', ...lines], { cwd: root, encoding: 'utf8', env: { ...process.env, CONSOLE_KNOWN_ONLY: '1' } });
  } catch (e) {
    out = e.stdout ?? ''; // grep exits 1 when every line was skipped
  }
  const results = out.split('\n').filter((l) => /^NO\s/.test(l)).map((l) => l.replace(/^NO\s+/, ''));
  return (line) => {
    const hit = results.find((r) => r.startsWith(`${line}: `));
    return hit?.slice(line.length + 2).trim();
  };
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** A draft file: `Title:`, `Labels:` and `Milestone:` lines at its top are the issue's title, labels and milestone, the rest its body. */
export function readDraft(text = '') {
  const lines = text.split('\n');
  const issue = { number: undefined, title: '', labels: [], milestone: '', body: '' };
  let i = 0;
  for (; i < lines.length; i++) {
    const m = /^(title|labels|milestone):\s*(.*)$/i.exec(lines[i]);
    if (!m) break;
    const key = m[1].toLowerCase();
    if (key === 'title') issue.title = m[2].trim();
    else if (key === 'milestone') issue.milestone = m[2].trim();
    else issue.labels = m[2].split(',').map((s) => ({ name: s.trim() })).filter((l) => l.name);
  }
  issue.body = lines.slice(i).join('\n').replace(/^\n+/, '');
  return issue;
}

/** Looks an issue up on GitHub once, giving it only while open (for the hands-off check). */
export function ghLookup(run = gh) {
  const cache = new Map();
  return (n) => {
    if (!cache.has(n)) {
      try {
        const o = JSON.parse(run('issue', 'view', String(n), '--json', 'state,title,body'));
        cache.set(n, o.state === 'OPEN' ? o : undefined);
      } catch {
        cache.set(n, undefined);
      }
    }
    return cache.get(n);
  };
}

function main(args) {
  let issues;
  let open;
  const lookupFrom = (map) => (n) => map.get(n);
  if (args[0] === '--all') {
    const all = JSON.parse(gh('issue', 'list', '--state', 'open', '--limit', '1000', '--json', 'number,title,body,labels'));
    open = new Map(all.map((i) => [i.number, i]));
    issues = all.filter((i) => !i.labels.some((l) => HELD_BACK.includes(l.name)));
  } else if (args[0] === '--file' && args[1]) {
    issues = [readDraft(readFileSync(args[1], 'utf8'))];
    open = new Map();
  } else if (/^\d+$/.test(args[0] ?? '')) {
    issues = [{ number: Number(args[0]), ...JSON.parse(gh('issue', 'view', args[0], '--json', 'title,body,labels')) }];
    open = new Map();
  } else {
    console.error('usage: node tools/issueLint.mjs <issue> | --all | --file <path>');
    process.exit(2);
  }
  const lookup = args[0] === '--all' ? lookupFrom(open) : ghLookup();
  const verdict = consoleVerdicts([...new Set(issues.flatMap((i) => consoleLines(i.body)))]);
  const counts = {};
  let bad = 0;
  for (const issue of issues) {
    const held = args[0] !== '--all' || issue.number >= EVERY_FROM;
    const found = lint(issue, { verdict, lookup, every: held ? countClaims : () => [] });
    for (const f of found) {
      counts[f.check] = (counts[f.check] ?? 0) + 1;
      console.log(`${issue.number ? `#${issue.number}` : 'draft'}: ${f.text}`);
    }
    if (found.length) bad++;
  }
  if (args[0] === '--all') {
    console.log(`\n${bad} of ${issues.length} issues have a problem.`);
    for (const [check, n] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`  ${check}: ${n}`);
  } else if (!bad) console.log('ok: ready to start');
  process.exit(bad ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
