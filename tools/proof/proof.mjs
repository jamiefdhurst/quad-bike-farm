// The checks on their own, for a project with no issue tools of its own. README.md says how to set it up.
//
//   node tools/proof/proof.mjs count <issue.md>            what its Every: lines find, by folder
//   node tools/proof/proof.mjs lint <issue.md>             whether what it claims can be counted, and each folder has a line
//   node tools/proof/proof.mjs ticks <issue.md> <list.md>  runs and counts what the list's ticked lines say
//   node tools/proof/proof.mjs close <issue.md>            fails if anything it counts is left
//
// Run from the project's root. The issue's first line may be `Title: ...`. Exits 1 if anything is wrong.

import { readFileSync } from 'node:fs';
import { loadConfig } from './config.mjs';
import { countUses, everyProblems, parseEvery, tell } from './every.mjs';
import { parseList, requirements, section, without } from './markdown.mjs';
import { checkTicks, leftToClose } from './ticks.mjs';

const [command, issueFile, listFile] = process.argv.slice(2);
if (!['count', 'lint', 'ticks', 'close'].includes(command) || !issueFile || (command === 'ticks' && !listFile)) {
  console.error('usage: proof.mjs count|lint|close <issue.md>, or ticks <issue.md> <list.md>');
  process.exit(2);
}
const ctx = { root: process.cwd(), config: loadConfig(process.cwd()) };
const text = readFileSync(issueFile, 'utf8');
const title = /^title:\s*(.*)$/im.exec(text.split('\n')[0])?.[1] ?? '';
const body = title ? text.slice(text.indexOf('\n') + 1) : text;
const DONE_WHEN = /^done when\b/i;

if (command === 'count') {
  for (const r of parseEvery(body)) console.log(r.none || r.bad ? `Every: line ${r.bad ?? 'says none'}` : tell(r, countUses(r, ctx)).join('\n'));
} else {
  let wrong;
  if (command === 'lint') {
    const doneWhen = section(body, DONE_WHEN);
    wrong = everyProblems({ title, body, draft: true, work: requirements(without(body, DONE_WHEN), '', ctx.config),
      doneWhen: doneWhen === null ? [] : requirements(doneWhen, '', ctx.config) }, ctx);
  } else if (command === 'close') {
    wrong = leftToClose(body, ctx);
  } else {
    const { refused, shown, word } = checkTicks(parseList(readFileSync(listFile, 'utf8')), body, ctx);
    wrong = refused.map((r) => `${r.text}\n    ${r.why}`);
    for (const [entry, proof] of shown) for (const p of proof) console.log(`${entry.text}\n    ${p}`);
    for (const e of word.filter((x) => !refused.some((r) => r.text === x.text))) console.log(`${e.text}\n    on the word of whoever ticked it`);
  }
  for (const w of wrong) console.error(`no: ${w}`);
  if (wrong.length) process.exit(1);
  console.log('ok');
}
