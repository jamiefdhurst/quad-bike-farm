// What is particular to a project, read from `proof.config.json` at its root. README.md lists the settings.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULTS = {
  source: ['src'], // where the project's own code is: every count covers all of it, whatever the issue names
  folderDepth: 2, // `src/npc/a.ts` is counted under `src/npc`; a file higher up stands for itself
  sameFile: [], // endings that mean the same file, e.g. [".js", ".ts"] while a project is being converted
  claims: String.raw`\ball\b(?!(?<=\bat all)(?:[.,;:)]|$))|\b(?:every|each|everywhere|throughout|nowhere|none|nothing|whole)\b|\b(?:is|are) gone\b|\bno \S+ (?:left|remains?)\b|\bonly in\b`,
  needsRun: String.raw`\((?:tests?|commands?)\b`, // a ticked line that says this is proved by a command that ran, not by a note
  notWork: '^$', // headings of an issue's sections that say where or why rather than what to do
  notProse: '^(?:>|<!--|---)',
  commands: [], // what may be run: { starts, alone, flags, args, prints, fails, minutes }
  elsewhere: [], // { starts, by }: proved by another check, so named in the result and never counted as run here
};

/** The settings with the defaults filled in. A setting nobody has heard of is a mistake, not something to pass over. */
export function readConfig(given = {}) {
  const unknown = Object.keys(given).filter((k) => !(k in DEFAULTS) && k !== '//');
  if (unknown.length) throw new Error(`proof.config.json: no such setting as ${unknown.join(', ')}`);
  const c = { ...DEFAULTS, ...given };
  if (!c.source.length) throw new Error('proof.config.json: "source" names no folder, so every count would be nought');
  for (const key of ['claims', 'needsRun', 'notWork', 'notProse']) c[key] = new RegExp(c[key], 'i');
  return c;
}

export const loadConfig = (root) => readConfig(JSON.parse(readFileSync(join(root, 'proof.config.json'), 'utf8')));
