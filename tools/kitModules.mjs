// Which files in src are kit modules (#1895): the files tests/kitCatalogue.test.js expects each to export `KIT` and be on src/debug/kitList.ts,
// and the only files besides the palette (itself one, src/world/kits/palette.ts) that may make a material (eslint.config.js, #2028).

import { sourceFiles } from './sourceFiles.mjs';

/** Whether `path` (from the repo's root, as `src/world/kits/stone.ts`) is a kit module. */
export function isKitModule(path) {
  return (/^src\/world\/kits\/[^/]+\.ts$/.test(path) && !path.endsWith('/catalogue.ts') && !path.endsWith('/inNumbers.ts')) // the kits' own machinery, not kits
    || /^src\/vehicle\/detail\/[^/]+\.ts$/.test(path)
    || /^src\/world\/[a-z]+Kit\.ts$/.test(path)
    || ['src/world/outbuildingProps.ts', 'src/world/villageTextures.ts', 'src/audio/soundKit.ts', 'src/effects/puffKit.ts', 'src/vehicle/barPieces.ts'].includes(path);
}

/** Every kit module in src, from the repo's root. */
export const kitModules = (root) => sourceFiles('src', root).filter(isKitModule);
