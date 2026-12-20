// Decides whether a ticked line stands: its commands are run, and what it says is all gone is counted. What was ticked on somebody's word alone is
// said to be, so the reader knows which lines to look at.
//
// A line's commands are those in backticks in the line itself that the project's config knows, and any after `run:` in its note:
//   → run: `npx vitest run tests/proof.test.js`

import { execFileSync, spawnSync } from 'node:child_process';
import { countUses, givesPattern, names, parseEvery, ruleProblem } from './every.mjs';

/** A command as words, or null if it has a character that means something to a shell. Nothing here goes through one. */
export function words(command) {
  if (/[;|&<>$`\\\n]/.test(command)) return null;
  const out = [];
  let rest = command.trim();
  while (rest) {
    const m = /^(?:"([^"]*)"|'([^']*)'|([^\s"']+))(?:\s+|$)/.exec(rest);
    if (!m) return null;
    out.push(m[1] ?? m[2] ?? m[3]);
    rest = rest.slice(m[0].length);
  }
  return out.length ? out : null;
}

const starts = (all, known) => {
  const first = known.split(' ');
  return first.every((w, i) => all[i] === w) ? all.slice(first.length) : null;
};

// No flag unless the config lists it, and nothing outside the project.
const PLAIN = /^(?!-|\/|~|@)(?!.*\.\.)[^\0]+$/;

/** What the config makes of a command: { run, words }, { elsewhere } or { refused }. */
export function allowed(command, config) {
  const all = words(command);
  if (!all) return { refused: 'it has a shell\'s characters in it' };
  for (const e of config.elsewhere) if (starts(all, e.starts)?.length === 0) return { elsewhere: e.by };
  for (const known of config.commands) {
    const args = starts(all, known.starts);
    if (!args) continue;
    if (known.alone && args.length) return { refused: `${known.starts} is run with nothing after it` };
    const bad = args.find((a) => !(known.flags ?? []).includes(a) && !(known.args ? new RegExp(known.args) : PLAIN).test(a));
    return bad === undefined ? { run: known, words: all } : { refused: `the config doesn't allow "${bad}" with ${known.starts}` };
  }
  return { refused: 'it isn\'t in the config\'s commands' };
}

/** The commands a line is held to. One in the line's own text that the config has never heard of is only a name in backticks. */
export function commandsOf(entry, config) {
  const own = [...entry.text.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => !allowed(c, config).refused);
  const noted = [...(entry.proof ?? entry.note ?? '').matchAll(/\brun:\s*`([^`]+)`/gi)].map((m) => m[1]);
  return [...new Set([...own, ...noted])];
}

/** Runs one allowed command: { ok, seconds, why }. One that passes without doing anything (`prints` not seen) has not passed. */
export function runCommand(all, known, root) {
  const from = performance.now();
  const r = spawnSync(all[0], all.slice(1), {
    cwd: root, encoding: 'utf8', shell: false, timeout: (known.minutes ?? 5) * 60000, maxBuffer: 1 << 28, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  });
  const seconds = Math.round((performance.now() - from) / 100) / 10;
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  let why = '';
  if (r.error) why = r.error.code === 'ETIMEDOUT' ? `was still going after ${known.minutes ?? 5} minutes` : r.error.message;
  else if (r.status !== 0) why = `failed (exit ${r.status ?? r.signal}): ${out.trim().split('\n').slice(-12).join('\n')}`;
  else if (known.fails && new RegExp(known.fails, 'm').test(out)) why = `failed: ${new RegExp(`.*(?:${known.fails}).*`, 'm').exec(out)[0]}`;
  else if (known.prints && !new RegExp(known.prints, 'm').test(out)) why = `passed without showing it did anything (nothing in what it printed matches ${known.prints})`;
  return { ok: !why, seconds, why };
}

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

/** The files being checked: the tree of HEAD, which a rebase that changes nothing keeps, and any tracked file changed since. */
export function stateOf(root) {
  return { tree: git(root, 'rev-parse', 'HEAD^{tree}'), changed: git(root, 'diff', '--name-only', 'HEAD').split('\n').filter(Boolean) };
}

/** The commit being checked, and whether anything on top of it isn't committed. */
const commitOf = (root) => `${git(root, 'rev-parse', '--short', 'HEAD')}${stateOf(root).changed.length ? ' with changes not committed' : ''}`;

/**
 * Checks every ticked line of a list against an issue's body: { refused: [{ text, why }], shown: Map(entry → [what proves it]), word: [entries ticked
 * on somebody's word] }. `run` is given so a test can stand in for it.
 */
export function checkTicks(entries, body, { root, config, run = runCommand }) {
  const rules = parseEvery(body);
  const counts = rules.filter((r) => !r.none && !ruleProblem(r, config)).map((r) => ({ r, count: countUses(r, { root, config }) }));
  const done = new Map();
  const at = commitOf(root);
  const refused = rules.map((r) => ruleProblem(r, config)).filter(Boolean).map((why) => ({ text: 'The issue\'s Every: line', why: `it ${why}, so nothing it claims can be counted` }));
  const shown = new Map();
  for (const entry of entries.filter((e) => e.ticked)) {
    const proof = [];
    const refuse = (why) => refused.push({ text: entry.text, why });
    for (const { r, count } of counts) {
      const whole = givesPattern(entry.text, r);
      const here = Object.entries(count.folders).filter(([f]) => whole || names(entry.text, f, config));
      if (here.length) refuse(`\`${r.pattern}\` is still in ${here.map(([f, n]) => `${f} (${n})`).join(', ')}`);
      else if (whole) proof.push(`counted: \`${r.pattern}\`, none left at ${at}`);
    }
    for (const command of commandsOf(entry, config)) {
      const verdict = allowed(command, config);
      if (verdict.refused) {
        refuse(`\`${command}\` was not run: ${verdict.refused}`);
      } else if (verdict.elsewhere) {
        proof.push(`not run here: \`${command}\` is held by ${verdict.elsewhere}`);
      } else {
        if (!done.has(command)) done.set(command, run(verdict.words, verdict.run, root));
        const result = done.get(command);
        if (result.ok) proof.push(`ran: \`${command}\`, passed in ${result.seconds} s at ${at}`);
        else refuse(`\`${command}\` ${result.why}`);
      }
    }
    if (!proof.length && config.needsRun.test(entry.text) && !refused.some((x) => x.text === entry.text)) {
      refuse('it says a test or a command shows it, and none is named: add "run: `<command>`" under it');
    }
    shown.set(entry, proof);
  }
  const word = [...shown].filter(([, proof]) => !proof.length).map(([e]) => e);
  return { refused, shown, word, counts };
}

/** What a pull request that would close the issue still leaves, counted in the files here rather than read from anybody's list. */
export function leftToClose(body, ctx) {
  return parseEvery(body).flatMap((r) => {
    const problem = ruleProblem(r, ctx.config);
    if (problem || r.none) return problem ? [`Every: line ${problem}`] : [];
    const count = countUses(r, ctx);
    return Object.entries(count.folders).map(([f, n]) => `\`${r.pattern}\` is still in ${f} (${n})`);
  });
}
