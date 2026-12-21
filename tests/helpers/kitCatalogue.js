// The kit catalogue (#1895): every kit module's `KIT` list (src/debug/kitList.ts), each piece built from its sample and priced the way
// tools/cost.mjs prices a piece (pieceCost), with the files that use it, as the page docs/kits.md shows. tests/kitCatalogue.test.js holds the page
// to it, and `node tools/kitCatalogue.mjs` writes the page from it. Builders draw on canvases, so the caller stubs `document` first.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pieceCost } from './worldModels.js';
import { sourceFiles } from '../../tools/sourceFiles.mjs';

export const PAGE = 'docs/kits.md';
export const LIST = 'src/debug/kitList.ts';

/** The kit modules by where they are: the files tests/kitCatalogue.test.js expects each to export `KIT` and be on the list. */
export function isKitModule(path) {
  return (/^src\/world\/kits\/[^/]+\.ts$/.test(path) && !path.endsWith('/catalogue.ts'))
    || /^src\/vehicle\/detail\/[^/]+\.ts$/.test(path)
    || /^src\/world\/[a-z]+Kit\.ts$/.test(path)
    || ['src/world/outbuildingProps.ts', 'src/world/villageTextures.ts'].includes(path);
}

/** Which family a kit module is in, for the page's headings, in the order they come. */
export const FAMILIES = [
  ['Kits by thing', (f) => f.startsWith('src/world/kits/')],
  ['Buildings', (f) => ['src/world/villageKit.ts', 'src/world/outbuildingProps.ts', 'src/world/villageTextures.ts'].includes(f)],
  ['Places', (f) => /^src\/world\/[a-z]+Kit\.ts$/.test(f)],
  ['Vehicle detail', (f) => f.startsWith('src/vehicle/detail/')],
];
export const familyOf = (file) => FAMILIES.find(([, is]) => is(file))?.[0] ?? 'Other';

/** How many files in src, beyond the kit's own and the list, name the piece: the places that take it. */
export function usesOf(name, ownFile, root) {
  const word = new RegExp(`\\b${name.replace(/[$]/g, '\\$')}\\b`);
  return sourceFiles('src', root).filter((f) => f !== ownFile && f !== LIST && word.test(readFileSync(join(root, f), 'utf8'))).length;
}

/** Every kit with each piece priced and counted: [{ file, family, kit, pieces: [{ piece, cost, uses }] }]. */
export function catalogue(kits, root) {
  return kits.map(({ file, kit }) => ({
    file,
    family: familyOf(file),
    kit,
    pieces: kit.pieces.map((piece) => ({ piece, cost: pieceCost(piece.sample(piece.kinds?.[0])), uses: usesOf(piece.name, file, root) })),
  }));
}

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const n = (x) => x.toLocaleString('en-GB');

/** The page, as Markdown. */
export function renderPage(rows) {
  const pieces = rows.reduce((s, r) => s + r.pieces.length, 0);
  const out = [
    '# The kits',
    '',
    'What every kit holds: look here before building anything you will see, and take it from its kit (the looks rules, "Reuse the kits").',
    `Written by \`node tools/kitCatalogue.mjs\` from each kit module's \`KIT\` list (\`src/world/kits/catalogue.ts\`, #1895), so don't edit it by hand: \`tests/kitCatalogue.test.js\` fails when it is behind the kits.`,
    '`scene kits` stands every piece in the game in rows by kit, its name beside it.',
    '',
    'Each piece is priced as `node tools/cost.mjs` prices a piece of the world: the draw calls, triangles and materials of one, built as its sample (of its first kind, if it has kinds). **Files** is how many files in `src` other than the kit name it.',
    '',
    `${rows.length} kit modules, ${pieces} pieces.`,
  ];
  for (const [family] of FAMILIES) {
    const these = rows.filter((r) => r.family === family);
    if (!these.length) continue;
    out.push('', `## ${family}`);
    for (const r of these) {
      out.push('', `### ${r.kit.name}`, '', `\`${r.file}\`: ${r.kit.about}.`);
      if (!r.pieces.length) {
        out.push('', `No pieces of its own: ${r.kit.noPieces}.`);
        continue;
      }
      out.push('', '| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |', '| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |');
      for (const { piece: p, cost: c, uses } of r.pieces) {
        out.push(`| \`${p.name}\` | ${cell(p.about)} | ${cell(p.takes)} | ${cell(p.kinds?.join(', ') ?? '')} | ${cell(p.far ?? '')} | ${c.drawCalls} | ${n(c.triangles)} | ${c.materials} | ${uses} |`);
      }
    }
  }
  return `${out.join('\n')}\n`;
}
