import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { CONVERTED, JS_FILES_AT_MOST, sourceFiles, srcFolder } from '../tools/sourceFiles.mjs';

// The game moves to TypeScript a folder at a time (#1889). A converted folder stays converted, a new source file anywhere is TypeScript, and the
// list of converted folders only grows: a folder all of TypeScript is on it, so it can't be taken off while its files are, and a .js file back in
// one fails, as does the count of .js files in src going up.

/** What is wrong with `files` (repo paths of src's source files) against the list and the ceiling, as lines to read. */
export function folderProblems(files, converted = CONVERTED, ceiling = JS_FILES_AT_MOST) {
  const out = [];
  const js = files.filter((f) => f.endsWith('.js'));
  for (const f of js) {
    if (converted.includes(srcFolder(f))) out.push(`${f} is JavaScript in a converted folder (tools/sourceFiles.mjs CONVERTED): write it in TypeScript`);
  }
  if (js.length > ceiling) out.push(`src has ${js.length} JavaScript files, over ${ceiling}: a new source file is TypeScript (a .ts file)`);
  if (js.length < ceiling) out.push(`src has ${js.length} JavaScript files, fewer than ${ceiling}: lower JS_FILES_AT_MOST in tools/sourceFiles.mjs to ${js.length}`);
  const folders = new Set(files.map(srcFolder).filter(Boolean));
  for (const folder of folders) {
    const all = files.filter((f) => srcFolder(f) === folder);
    if (all.every((f) => f.endsWith('.ts')) && !converted.includes(folder)) out.push(`src/${folder} is all TypeScript: add it to CONVERTED in tools/sourceFiles.mjs`);
  }
  for (const folder of converted) if (!folders.has(folder)) out.push(`CONVERTED names src/${folder}, which has no source files`);
  return out;
}

describe('the folders converted to TypeScript', () => {
  it('fails a .js file in a converted folder, a new .js file anywhere, a folder all TypeScript left off the list, and a count left high', () => {
    const files = ['src/core/a.ts', 'src/core/b.ts', 'src/world/c.js', 'src/world/d.js', 'src/game.js'];
    expect(folderProblems(files, ['core'], 3)).toEqual([]);
    expect(folderProblems([...files, 'src/core/e.js'], ['core'], 4)).toEqual([
      'src/core/e.js is JavaScript in a converted folder (tools/sourceFiles.mjs CONVERTED): write it in TypeScript',
    ]);
    expect(folderProblems([...files, 'src/world/e.js'], ['core'], 3)[0]).toMatch(/4 JavaScript files, over 3: a new source file is TypeScript/);
    expect(folderProblems(files, [], 3)).toEqual(['src/core is all TypeScript: add it to CONVERTED in tools/sourceFiles.mjs']);
    expect(folderProblems(files, ['core'], 5)[0]).toMatch(/lower JS_FILES_AT_MOST in tools\/sourceFiles.mjs to 3/);
    expect(folderProblems(files, ['core', 'gone'], 3)).toEqual(['CONVERTED names src/gone, which has no source files']);
  });

  it('holds src to the list', () => {
    expect(folderProblems(sourceFiles('src'))).toEqual([]);
  });

  it('is checked strictly by the compiler, writing nothing and taking only syntax Node, Vite and Vitest can strip', () => {
    const { config, error } = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
    expect(error).toBeUndefined();
    expect(config.compilerOptions).toMatchObject({
      strict: true, noEmit: true, erasableSyntaxOnly: true, verbatimModuleSyntax: true, allowImportingTsExtensions: true,
    });
    expect(config.include).toEqual(['src/**/*.ts']);
    expect(config.compilerOptions.allowJs).toBeUndefined(); // no JavaScript in src (#1891)
    expect(config.compilerOptions.checkJs).toBeUndefined();
  });

  it('holds every folder of src, with no JavaScript left anywhere in it', () => {
    const files = sourceFiles('src');
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([]);
    expect(JS_FILES_AT_MOST).toBe(0);
    const folders = [...new Set(files.map(srcFolder).filter(Boolean))].sort();
    expect([...CONVERTED].sort()).toEqual(folders);
  });
});
