// The kit catalogue (#1895): every kit module's `KIT` list (src/debug/kitList.ts), each piece built from its sample and priced the way
// tools/cost.mjs prices a piece (pieceCost), with the files that use it, as the page docs/kits.md shows. tests/kitCatalogue.test.js holds the page
// to it, and `node tools/kitCatalogue.mjs` writes the page from it. Builders draw on canvases, so the caller stubs `document` first.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pieceCost } from './worldModels.js';
import { sourceFiles } from '../../tools/sourceFiles.mjs';

// The kit modules by where they are, which the lint also reads (#2028): the files tests/kitCatalogue.test.js expects each to export `KIT`.
export { isKitModule } from '../../tools/kitModules.mjs';

export const PAGE = 'docs/kits.md';
export const LIST = 'src/debug/kitList.ts';

/** Which family a kit module is in, for the page's headings, in the order they come. */
export const FAMILIES = [
  ['Kits by thing', (f) => f.startsWith('src/world/kits/')],
  ['Buildings', (f) => ['src/world/villageKit.ts', 'src/world/outbuildingProps.ts', 'src/world/villageTextures.ts'].includes(f)],
  ['Places', (f) => /^src\/world\/[a-z]+Kit\.ts$/.test(f)],
  ['Vehicle detail', (f) => f.startsWith('src/vehicle/detail/')],
  ['Effects', (f) => f.startsWith('src/effects/')],
  ['Sound', (f) => f.startsWith('src/audio/')],
];
export const familyOf = (file) => FAMILIES.find(([, is]) => is(file))?.[0] ?? 'Other';

/** The files in src that import `kitFile` (resolving each relative import), so a common word in another file isn't counted as a use. */
export function importersOf(kitFile, root) {
  const want = kitFile.replace(/\.ts$/, '');
  return sourceFiles('src', root).filter((f) => f !== kitFile && f !== LIST && [...readFileSync(join(root, f), 'utf8').matchAll(/from\s+'(\.[^']+)'/g)]
    .some((m) => join(dirname(f), m[1]).replace(/\.(ts|js)$/, '') === want));
}

/** How many of the files that import the kit name the piece: the places that take it. */
export function usesOf(name, importers, root) {
  const word = new RegExp(`\\b${name.replace(/[$]/g, '\\$')}\\b`);
  return importers.filter((f) => word.test(readFileSync(join(root, f), 'utf8'))).length;
}

/** Every kit with each piece priced and counted, and each sound counted: [{ file, family, kit, pieces: [{ piece, cost, uses }], heard: [{ name, about, uses }] }]. */
export function catalogue(kits, root) {
  return kits.map(({ file, kit }) => {
    const importers = importersOf(file, root);
    return {
      file, family: familyOf(file), kit,
      pieces: kit.pieces.map((piece) => ({ piece, cost: pieceCost(piece.sample(piece.kinds?.[0])), uses: usesOf(piece.name, importers, root) })),
      heard: Object.entries(kit.heard ?? {}).map(([name, about]) => ({ name, about, uses: usesOf(name, importers, root) })),
    };
  });
}

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const n = (x) => x.toLocaleString('en-GB');

/** The page, as Markdown. */
export function renderPage(rows) {
  const pieces = rows.reduce((s, r) => s + r.pieces.length + r.heard.length, 0);
  const withFar = rows.flatMap((r) => r.pieces.filter(({ piece }) => piece.far).map(({ piece }) => `\`${piece.name}\``));
  const out = [
    '# The kits',
    '',
    'What every kit holds: look here before building anything you will see, and take it from its kit (the looks rules, "Reuse the kits").',
    `Written by \`node tools/kitCatalogue.mjs\` from each kit module's \`KIT\` list (\`src/world/kits/catalogue.ts\`, #1895), so don't edit it by hand: \`tests/kitCatalogue.test.js\` fails when it is behind the kits.`,
    '`scene kits` stands every piece in the game in rows by kit, its name beside it.',
    '',
    'Each piece is priced as `node tools/cost.mjs` prices a piece of the world: the draw calls, triangles and materials of one, built as its sample (of its first kind, if it has kinds). **Files** is how many files in `src` import the kit and name the piece. A texture or a material is priced as it is shown, on a panel or a ball, so its triangles are the display\'s, not its own.',
    '',
    'A piece placed in numbers goes through `placeInNumbers` (`src/world/kits/inNumbers.ts`, #2029), which draws it as one instanced mesh a tile, so the hundredth costs no draw call. **Far version** names the plain one a piece carries, which the far detail draws instead beyond `pieceFullDistance` (Graphics) when it is placed that way, so the piece can be detailed close up and cost little far off.',
    withFar.length ? `${withFar.length} pieces carry a far version: ${withFar.join(', ')}.` : 'No piece carries a far version yet.',
    '',
    `${rows.length} kit modules, ${pieces} pieces.`,
  ];
  for (const [family] of FAMILIES) {
    const these = rows.filter((r) => r.family === family);
    if (!these.length) continue;
    out.push('', `## ${family}`);
    for (const r of these) {
      out.push('', `### ${r.kit.name}`, '', `\`${r.file}\`: ${r.kit.about.replace(/\.$/, '')}.`);
      if (r.heard.length) {
        out.push('', 'Heard, not seen: not stood in the line-up or priced.', '', '| Piece | What it is | Files |', '| --- | --- | ---: |');
        for (const h of r.heard) out.push(`| \`${h.name}\` | ${cell(h.about)} | ${h.uses} |`);
      }
      if (!r.pieces.length) {
        if (!r.heard.length) out.push('', `No pieces of its own: ${r.kit.noPieces.replace(/\.$/, '')}.`);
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
