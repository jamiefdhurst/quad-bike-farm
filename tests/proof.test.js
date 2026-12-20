import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadConfig, readConfig } from '../tools/proof/config.mjs';
import { countUses, everyProblems, names, parseEvery } from '../tools/proof/every.mjs';
import { allowed, checkTicks, leftToClose, words } from '../tools/proof/ticks.mjs';
import { claimParts } from '../tools/issueLint.mjs';

const REPO = join(import.meta.dirname, '..');
const config = loadConfig(REPO);
const USE = 'export const roll = () => Math.random();\n';
// Where #1893's uses were, one file for each folder: the ones it named, then the ones it didn't.
const NAMED = ['src/npc/a.ts', 'src/world/a.ts', 'src/vehicle/a.ts', 'src/items/a.ts', 'src/workshop/a.ts', 'src/farm/a.ts', 'src/effects/a.ts', 'src/audio/a.ts'];
const MISSED = ['src/game.ts', 'src/photos/a.ts', 'src/start/a.ts', 'src/engine/a.ts', 'src/vibration/a.ts'];
const missedFolders = ['src/game.ts', 'src/photos', 'src/start', 'src/engine', 'src/vibration'];

const temps = [];
function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'proof-'));
  temps.push(root);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root });
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'start');
  return root;
}
afterAll(() => temps.forEach((t) => rmSync(t, { recursive: true, force: true })));

const ISSUE = readFileSync(join(REPO, 'tests/fixtures/issue-1893.md'), 'utf8'); // as it was first filed
const TITLE = 'Every random number comes from the game\'s seed, and the seed is shown so the same game can be had again';
const EVERY = 'Every: `Math\\.random` in `src`, except `src/core/random.ts`, because a new seed is made there';

let root;
beforeAll(() => {
  root = project({ ...Object.fromEntries([...NAMED, ...MISSED].map((f) => [f, USE])), 'src/core/random.ts': USE });
});

describe('an issue that claims all of something', () => {
  const lint = (body) => everyProblems(claimParts({ number: 1893, title: TITLE, body }), { root, config });

  it('fails #1893 as it was first written, naming every folder it left out and none it had', () => {
    const found = lint(ISSUE);
    expect(found[0]).toContain('no Every: line');
    expect(found.slice(1).map((f) => / is in (\S+) /.exec(f)[1]).sort()).toEqual([...missedFolders].sort());
  });

  it('still names them with an Every: line, and passes once each has a line of work', () => {
    expect(lint(`${ISSUE}\n${EVERY}`)).toHaveLength(missedFolders.length);
    const lines = missedFolders.map((f) => `- [ ] \`${f}\`, the same way`).join('\n');
    expect(lint(`${EVERY}\n\n${ISSUE.replace('## Done when', `${lines}\n\n## Done when`)}`)).toEqual([]);
  });

  it('takes "none" only with why, and leaves alone an issue that claims nothing', () => {
    expect(lint('Every: none')[0]).toContain('without why');
    expect(lint('Every: none, because a look cannot be counted')).toEqual([]);
    expect(everyProblems({ title: 'Hang the gate at all heights of post', work: [] }, { root, config })).not.toEqual([]);
    expect(everyProblems({ title: 'A gate that does not squeak at all', work: [] }, { root, config })).toEqual([]);
  });

  it('knows the other ways of saying all of it', () => {
    for (const title of ['None of src uses it', 'Nothing is dealt by chance', 'Math.random is gone', 'No uses left']) {
      expect(everyProblems({ title, work: [] }, { root, config }), title).toHaveLength(1);
    }
  });

  it('refuses a pattern that cannot be trusted: one that finds nothing in a draft, matches anything, or looks where there is no file', () => {
    const draft = (line) => everyProblems({ title: 'x', body: line, work: [], draft: true }, { root, config });
    expect(draft('Every: `Math\\.randmo` in `src`')[0]).toContain('finds nothing');
    expect(draft('Every: `x*` in `src`')[0]).toContain('matches anything');
    expect(draft('Every: `Math\\.random` in `src`, except `src/core/random.ts`')[0]).toContain('say why');
    expect(draft('Every: `Math\\.random` in `src`, except `src`, because it is hard')[0]).toContain('everywhere it looks');
    expect(draft('Every: `(` in `src`')[0]).toContain('regular expression');
    expect(draft('Every: `Math\\.random` in `src/nps`')[0]).toContain('src/nps');
  });
});

describe('the count', () => {
  const count = (line, at = root) => countUses(parseEvery(line)[0], { root: at, config });

  it('reads no path or pattern in the reason', () => {
    const [r] = parseEvery('Every: `a` in `src`, except `src/core/random.ts`, because `src/npc` is done in another and `make` is there');
    expect(r).toMatchObject({ pattern: 'a', in: ['src'], except: ['src/core/random.ts'], bad: null });
  });

  it('covers the whole source when the issue looks in one folder, and says what is outside it', () => {
    const c = count('Every: `Math\\.random` in `src/npc`, except `src/core/random.ts`, because it makes the seed');
    expect(c.left).toBe(NAMED.length + MISSED.length);
    expect(c.kept).toBe(1);
    expect(c.outside).not.toContain('src/npc');
    expect(c.outside).toContain('src/game.ts');
  });

  it('counts a file not committed yet, and stops rather than leave out one that is not checked out', () => {
    const at = project({ 'src/a/b.ts': USE });
    writeFileSync(join(at, 'src/new.ts'), USE);
    expect(count('Every: `Math\\.random`', at).left).toBe(2);
    execFileSync('git', ['update-index', '--skip-worktree', 'src/a/b.ts'], { cwd: at });
    rmSync(join(at, 'src/a/b.ts'));
    expect(() => count('Every: `Math\\.random`', at)).toThrow("can't count: 1 files aren't checked out here, src/a/b.ts");
  });

  it('takes a folder as named only by its own name, and .js and .ts as one file', () => {
    expect(names('`src/core`, the same way', 'src/core', config)).toBe(true);
    expect(names('in `src/core/random.ts`', 'src/core', config)).toBe(false);
    expect(names('in `src/corebits`', 'src/core', config)).toBe(false);
    expect(names('in `src/game.js`', 'src/game.ts', config)).toBe(true);
  });
});

describe('a tick', () => {
  const ok = () => ({ ok: true, seconds: 1, why: '' });
  const check = (entries, body = '', run = ok) => checkTicks(entries.map((e) => ({ ticked: true, note: '', ...e })), body, { root, config, run });

  it('is refused when its command really fails', () => {
    const at = project({ 'src/a.ts': '', 'bad.mjs': 'console.log("two errors"); process.exit(1)' });
    const own = readConfig({ commands: [{ starts: 'node bad.mjs' }] });
    const { refused } = checkTicks([{ ticked: true, text: 'x', note: 'run: `node bad.mjs`' }], '', { root: at, config: own });
    expect(refused[0].why).toContain('failed (exit 1): two errors');
  });

  it('is refused while the issue\'s Every: line cannot be counted', () => {
    for (const line of ['Every: `(` in `src`', 'Every: `Math\\.random` in `src`, except `src`, because it is hard']) {
      expect(check([{ text: 'a', note: 'src/a.ts' }], line).refused, line).toHaveLength(1);
      expect(leftToClose(line, { root, config }), line).toHaveLength(1);
    }
  });

  it('is refused when its command fails, and the reason is given', () => {
    const r = check([{ text: 'It works', note: 'run: `npm run lint`' }], '', () => ({ ok: false, seconds: 1, why: 'failed (exit 1): two errors' }));
    expect(r.refused).toEqual([{ text: 'It works', why: '`npm run lint` failed (exit 1): two errors' }]);
  });

  it('is refused on a folder that still has uses, or on the closing count while any are left', () => {
    const r = check([{ text: '`src/npc`, the same way' }, { text: '`grep -rn "Math.random" src` finds it nowhere' }, { text: 'Something else' }], EVERY);
    expect(r.refused.map((x) => x.text)).toEqual(['`src/npc`, the same way', '`grep -rn "Math.random" src` finds it nowhere']);
    expect(r.refused[0].why).toContain('src/npc (1)');
  });

  it('is refused when it says a test shows it and names none', () => {
    expect(check([{ text: 'The gate shuts (test)', note: 'src/gate.ts' }]).refused).toHaveLength(1);
    expect(check([{ text: 'The gate shuts (test)', note: 'run: `npx vitest run tests/gate.test.js`' }]).refused).toEqual([]);
  });

  it('is told apart from one nothing but a word stands behind, and from one another check holds', () => {
    const r = check([{ text: 'a', note: 'src/a.ts' }, { text: 'b', note: 'run: `npm run lint`' }, { text: '`npm test` passes' }]);
    expect(r.word.map((e) => e.text)).toEqual(['a']);
    expect([...r.shown.values()].flat().map((p) => p.split(':')[0])).toEqual(['ran', 'not run here']);
  });

  it('runs one command once, however many lines name it', () => {
    let runs = 0;
    check([{ text: 'a', note: 'run: `npm run lint`' }, { text: 'b', note: 'run: `npm run lint`' }], '', () => { runs++; return ok(); });
    expect(runs).toBe(1);
  });
});

describe('what may be run', () => {
  it('refuses a command the config does not list, a flag it does not, a path outside the project and a shell\'s characters, and runs none of them', () => {
    const bad = ['rm -rf src', 'node -e "1"', 'npx vitest run --config x.js', 'npx vitest run ../other', 'npx vitest run /tmp/x', 'npm run lint; rm x', 'npm run lint && x',
      'npm run lint $(x)', 'npm run lint > x', 'npm run typecheck @args.txt', 'npm run lint src', 'npx vitest run @args.txt', 'npm test --config evil', 'node tools/certify.mjs post'];
    for (const command of bad) {
      expect(allowed(command, config).refused, command).toBeTruthy();
      const { refused } = checkTicks([{ ticked: true, text: 'x', note: `run: \`${command}\`` }], '', { root, config, run: () => { throw new Error(`ran ${command}`); } });
      expect(refused, command).toHaveLength(1);
    }
  });

  it('keeps a quoted name as one word', () => {
    expect(words('npx vitest run tests/a.test.js -t "shuts the gate"')).toEqual(['npx', 'vitest', 'run', 'tests/a.test.js', '-t', 'shuts the gate']);
  });

  it('does not take a command that passed without doing anything', () => {
    const own = readConfig({ commands: [{ starts: 'node quiet.mjs', prints: '[1-9] passed' }] });
    const at = project({ 'src/a.ts': '', 'quiet.mjs': 'console.log("0 passed")' });
    const { refused } = checkTicks([{ ticked: true, text: 'x', note: 'run: `node quiet.mjs`' }], '', { root: at, config: own });
    expect(refused[0].why).toContain('without showing it did anything');
  });

  it('does not take one that says it failed and exits 0, as the console line checker does', () => {
    const { refused } = checkTicks([{ ticked: true, text: 'x', note: 'run: `tools/consolePath.sh nonsense.zz`' }], '', { root: REPO, config });
    expect(refused[0].why).toContain('NO');
  }, 30000);

  it('stops on a setting it has never heard of', () => {
    expect(() => readConfig({ comands: [] })).toThrow('comands');
  });
});

describe('closing', () => {
  it('counts for itself, and fails while any are left', () => {
    expect(leftToClose(EVERY, { root, config })).toHaveLength(NAMED.length + MISSED.length);
    expect(leftToClose(EVERY, { root: project({ 'src/core/random.ts': USE }), config })).toEqual([]);
  });
});

describe('another project', () => {
  it('needs only the folder and its config', () => {
    const at = project({ 'lib/a/one.py': 'print(1)\n', 'lib/b/two.py': 'print(2)\n', 'ok.mjs': 'console.log("fine")',
      'proof.config.json': JSON.stringify({ source: ['lib'], commands: [{ starts: 'node ok.mjs' }] }),
      'issue.txt': 'Title: Every print goes\n\nEvery: `print\\(` in `lib`\n\n## What to do\n\n- [ ] Take them out of `lib/a`\n\n## Done when\n\n- none left\n',
      'list.txt': '- [x] Take them out of `lib/a`\n  → run: `node ok.mjs`\n' });
    cpSync(join(REPO, 'tools/proof'), join(at, 'tools/proof'), { recursive: true });
    const proof = (...args) => spawnSync('node', ['tools/proof/proof.mjs', ...args], { cwd: at, encoding: 'utf8' });
    const lint = proof('lint', 'issue.txt');
    expect(lint.status, lint.stderr).toBe(1);
    expect(lint.stderr).toContain('lib/b');
    expect(lint.stderr).not.toContain('lib/a');
    expect(proof('ticks', 'issue.txt', 'list.txt').stderr).toContain('still in lib/a');
    writeFileSync(join(at, 'lib/a/one.py'), '');
    const ticks = proof('ticks', 'issue.txt', 'list.txt');
    expect(ticks.status, ticks.stderr).toBe(0);
    expect(ticks.stdout).toContain('ran: `node ok.mjs`');
    expect(proof('close', 'issue.txt').status).toBe(1);
    writeFileSync(join(at, 'lib/b/two.py'), '');
    expect(proof('close', 'issue.txt').status).toBe(0);
  });

  it('gets nothing of this game\'s: the folder imports only Node and itself', () => {
    for (const file of readdirSync(join(REPO, 'tools/proof')).filter((f) => f.endsWith('.mjs'))) {
      const text = readFileSync(join(REPO, 'tools/proof', file), 'utf8');
      for (const [, from] of text.matchAll(/from '([^']+)'/g)) expect(from, file).toMatch(/^(node:|\.\/)/);
      expect(text, file).not.toMatch(/\bjamie\b|\bquad\b|\bgirls?\b/i);
    }
  });
});
