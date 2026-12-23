// ESLint for correctness only (#1883): what a tool can see and a reviewer misses. No formatting rule, and no Prettier, so no existing file is
// restyled. `npm run lint` (tools/lint.mjs) runs this, compares the import cycles with KNOWN_CYCLES and runs the copy-paste check.
//
// Three rules hold what was already there on a list that only shrinks, ESLint's own suppressions file (eslint-suppressions.json): the import
// directions between folders, and chance and time taken from anywhere but the game's seed and clock. A new one fails, and one that has gone fails
// until the file is pruned (`npx eslint --prune-suppressions`). So does the farm's own rule against a material made outside a kit or the palette
// (`farm/material-from-kit`, tools/eslintMaterials.mjs, #2028), with the files that made their own before it on the same list.

import js from '@eslint/js';
import globals from 'globals';
import importX from 'eslint-plugin-import-x';
import promise from 'eslint-plugin-promise';
import tseslint from 'typescript-eslint';
import { CONVERTED } from './tools/sourceFiles.mjs';
import farm from './tools/eslintMaterials.mjs';
import { kitModules } from './tools/kitModules.mjs';

/**
 * The folders of src, lowest first, as settled with Jamie on #1883. A folder imports only from its own layer or one below it; folders in one layer
 * may import each other. src/game.ts and src/main.ts sit above them all.
 */
export const LAYERS = [
  ['core'],
  ['engine', 'vibration', 'input'],
  ['audio', 'effects'],
  ['world'],
  ['vehicle', 'items'],
  ['npc', 'player'],
  ['farm', 'workshop', 'visitors', 'interaction', 'hud', 'photos', 'achievements'],
  ['console', 'debug', 'faq', 'start'],
];

/**
 * The import cycles in src, each the files of one ring, sorted. This list only shrinks: tools/lint.mjs fails a cycle that isn't on it, and one on
 * it that has gone until it is taken off.
 */
export const KNOWN_CYCLES = [
  ['src/vehicle/cabModel.ts', 'src/vehicle/cragModel.ts', 'src/vehicle/torModel.ts'],
  [
    'src/world/entranceKit.ts', 'src/world/hillProps.ts', 'src/world/hutBuild.ts', 'src/world/kits/fencing.ts', 'src/world/kits/gates.ts',
    'src/world/kits/timber.ts', 'src/world/laneVerge.ts', 'src/world/riverProps.ts',
  ],
  ['src/world/farmPlacement.ts', 'src/world/treeSpots.ts'],
  ['src/world/kits/stone.ts', 'src/world/kits/walls.ts', 'src/world/outbuildingProps.ts'],
];

/** The files at src's top, above every layer: the game, its fields, its features and the page's start. */
const TOP = ['./src/game.ts', './src/gameFields.ts', './src/features.ts', './src/main.ts'];

/** no-restricted-paths zones: each layer's folders may not import from any folder of a layer above, nor from the files at src's top. */
export function layerZones(layers = LAYERS) {
  return layers.slice(0, -1).flatMap((layer, i) => {
    const above = [...layers.slice(i + 1).flat().map((f) => `./src/${f}`), ...TOP];
    return layer.map((folder) => ({ target: `./src/${folder}`, from: above, message: `${folder} sits below these in the layers (eslint.config.js LAYERS)` }));
  }).concat(layers.at(-1).map((folder) => ({ target: `./src/${folder}`, from: TOP })));
}

const correctness = {
  // Unused imports, variables and arguments. Arguments before the last used one are kept (a handler's signature), and `_` marks one left on purpose.
  'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
  'no-undef': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-unreachable': 'error',
  'no-self-assign': 'error',
  'no-import-assign': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-async-promise-executor': 'error',
  // A promise chain nobody returns or ends with a catch. The typed rule that also sees a bare async call needs TypeScript over all of src.
  'promise/catch-or-return': ['error', { allowThen: true, allowFinally: true }],
  'import-x/no-self-import': 'error',
};

export default [
  // tests/fixtures holds files made to fail tests/undefinedNames.test.js, and the engine review's prototype is a copy kept as it was.
  { ignores: ['dist/**', 'node_modules/**', '.vite/**', '.scratch/**','public/**', 'source/**', 'coverage/**', 'tests/fixtures/**', 'tools/engine-review/prototype/**'] },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.ts'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    plugins: { 'import-x': importX, promise },
    // import-x follows an import into a .ts file (from either kind of file) only when told it reads them, and with which parser.
    settings: { 'import-x/extensions': ['.js', '.mjs', '.ts'], 'import-x/parsers': { '@typescript-eslint/parser': ['.ts'] } },
    rules: correctness,
  },
  // TypeScript (#1889), read by typescript-eslint's parser.
  {
    files: ['**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
  },
  // In src, the compiler finds an undefined name and checks overloads, and the base rules for those and for unused names misread a type as a
  // value, so typescript-eslint's own rule for unused names stands in for them. The compiler checks src alone (tsconfig.json), so not elsewhere.
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-undef': 'off',
      'no-dupe-class-members': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': correctness['no-unused-vars'],
    },
  },
  // The folders converted to TypeScript (tools/sourceFiles.mjs CONVERTED) are held to more: no `any` written by hand, no type assertion (`x as T`,
  // `<T>x` or `x!`), which tells the compiler to trust what it could not check, and every exported function's parameters and result typed, so a
  // module's edge says what it takes and gives. `as const` is allowed: it only narrows. A type guard (`x is T`) checks what an assertion would trust.
  {
    files: [...CONVERTED.map((folder) => `src/${folder}/**/*.ts`), 'src/*.ts'], // and the files at src's top: the game, its fields, its features and the page's start
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
    },
  },
  { files: ['src/**'], languageOptions: { globals: { ...globals.browser } } },
  // The engine's sound runs in an AudioWorklet, which has globals of its own.
  { files: ['src/audio/engineWorklet.ts'], languageOptions: { globals: { ...globals.audioWorklet } } },
  { files: ['tools/**', 'tests/**', '*.js', '*.mjs'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  // The tools that drive the game in Chrome pass functions to page.evaluate, which run in the page, where these are set.
  { files: ['tools/**'], languageOptions: { globals: { game: 'readonly', smokeWait: 'readonly', smokeGameTime: 'readonly' } } },
  {
    files: ['src/**'],
    rules: {
      // A warning, so ESLint itself passes: tools/lint.mjs reads the cycles from it and holds them to KNOWN_CYCLES.
      'import-x/no-cycle': ['warn', { ignoreExternal: true }],
      'import-x/no-restricted-paths': ['error', { zones: layerZones() }],
      // Chance and time come from the game's seed and clock, so a run can be played again the same.
      'no-restricted-properties': ['error',
        { object: 'Math', property: 'random', message: 'Take chance from the game\'s seed (a seeded stream), not Math.random' },
        { object: 'Date', property: 'now', message: 'Take time from the game\'s clock, not Date.now' },
        { object: 'window', property: 'setTimeout', message: 'Time things on the game\'s clock, not a wall-clock timer' },
        { object: 'window', property: 'setInterval', message: 'Time things on the game\'s clock, not a wall-clock timer' },
      ],
      'no-restricted-globals': ['error',
        { name: 'setTimeout', message: 'Time things on the game\'s clock, not a wall-clock timer' },
        { name: 'setInterval', message: 'Time things on the game\'s clock, not a wall-clock timer' },
      ],
    },
  },
  // A material comes from the palette (src/world/kits/palette.ts) or a kit (#2028): the kit modules (tools/kitModules.mjs, the palette among
  // them) are the only files in src that make one.
  {
    files: ['src/**'],
    ignores: kitModules(),
    plugins: { farm },
    rules: { 'farm/material-from-kit': 'error' },
  },
];
