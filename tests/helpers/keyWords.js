// A key named in words in the game's text (#1898): "Hold E", "press Enter", "G put it down", "T to tip it". A message names the key by its
// token ('[E]'), which the HUD turns into the key that does it now (src/input/keyMap.ts keyText). tests/keyWords.test.js holds every string
// in src to it. What it can't see: a key named some other way ("the E key", "(S)"), or a string built up a letter at a time.

import { parseSource, readSource, sourceFiles } from '../../tools/sourceFiles.mjs';

const KEY = String.raw`(?:Enter|Space|Esc|Tab|[A-Z0-9])(?![\w\]'’])`;
// A key starting a part of a message: not A or I, which start sentences ("A number to buy it"), nor the L of "L plates".
const LEAD = String.raw`(?:Enter|Space|Esc|Tab|[B-HJ-Z])(?![\w\]'’])`;

/** The patterns that find a key named in words; each one's first group is the key. */
export const KEY_WORDS = [
  // "Hold E", "press Enter", "tap Y", "holding X"
  new RegExp(String.raw`(?<=\b(?:[Hh]old|[Pp]ress|[Tt]ap|[Hh]olding|[Pp]ressing|[Pp]ressed|[Ww]ith)\s+)(?<!\[)(${KEY})`, 'g'),
  // "then G", at the end of a message too (not I: "then I will")
  new RegExp(String.raw`(?<=\b[Tt]hen\s+)(?<!\[)(${LEAD})`, 'g'),
  // "G put it down", "· E knock on the window", "\nT to tip it", "(E at the back)", ", J to unhitch", "Space and C up"
  // (a string's start only right at it: a template's piece starting " L gone" follows a number, litres)
  new RegExp(String.raw`(?<=^|(?:·|\n|[(,:;.\]>]|\bthen|\band|\bor|\bwith|\bas|\bShift)\s*)(?<!\[)(?!L plate)(${LEAD})(?=\s+(?:\[?[A-Z0-9]\]?\s+)?[a-z])`, 'g'),
  // "hold the brake (S)", "(Space)"
  new RegExp(String.raw`(?<=\()(?<!\[)(${KEY})(?=\))`, 'g'),
  // "(A or D)"
  new RegExp(String.raw`(?<=\()(${KEY})(?= or )|(?<=\(\[?[A-Z0-9]\]? or )(${KEY})(?=\))`, 'g'),
  // "Shift+T"
  new RegExp(String.raw`(?<=Shift\+)(${KEY})`, 'g'),
  // "WASD", the four keys as one word
  /(?<![\w[])(W)(?=ASD\b)|(?<=\bW)(A)(?=SD\b)|(?<=\bWA)(S)(?=D\b)|(?<=\bWAS)(D)\b/g,
  // "· 1 thumb round": a number key in a list of keys
  new RegExp(String.raw`(?<=·\s*)(?<!\[)([0-9])(?=\s+[a-z])`, 'g'),
];

/** Each key named in words in `text`, in order. */
export function keysInWords(text) {
  const plain = text.replace(/<kbd>[^<]*<\/kbd>/g, ''); // the help page's keys, which relabelKbd moves
  return KEY_WORDS.flatMap((re) => [...plain.matchAll(re)].map((m) => ({ key: m.slice(1).find(Boolean), at: m.index })));
}

// The key map and the pad's own text, which name buttons and keys as they are, and the FAQ's page, written in words for a reader.
const LEFT_OUT = [/^src\/input\//, /^src\/faq\//, /^src\/hud\/radialPad\.ts$/];
export const leftOut = (path) => LEFT_OUT.some((re) => re.test(path));

/**
 * Every string in a source file, as { text, line, start, end }: a string literal's or a template's each piece between its `${}`s, with
 * `start` and `end` the range of the text itself in the file (inside the quotes).
 */
export function stringsIn(path, text = readSource(path)) {
  const out = [];
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'Literal' && typeof node.value === 'string') out.push({ text: node.value, line: node.loc.start.line, start: node.range[0] + 1, end: node.range[1] - 1 });
    if (node.type === 'TemplateElement') {
      const raw = text.slice(node.range[0], node.range[1]);
      const head = raw.startsWith('`') || raw.startsWith('}') ? 1 : 0;
      const tail = raw.endsWith('${') ? 2 : raw.endsWith('`') ? 1 : 0;
      out.push({ text: node.value.cooked ?? node.value.raw, line: node.loc.start.line, start: node.range[0] + head, end: node.range[1] - tail });
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'parent' || k === 'loc' || k === 'range') continue;
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v === 'object') visit(v);
    }
  };
  visit(parseSource(path, text, { loc: true, range: true }));
  return out;
}

/** Every string in src outside what is left out, as { path, line, text }. */
export function sourceStrings(files = sourceFiles('src')) {
  return files.filter((p) => !leftOut(p)).flatMap((path) => stringsIn(path).map((s) => ({ path, ...s })));
}
