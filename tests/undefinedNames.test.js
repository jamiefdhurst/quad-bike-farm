import { describe, it, expect } from 'vitest';
import { join, resolve } from 'node:path';
import { undefinedNames } from './helpers/undefinedNames.js';
import { sourceFiles as srcFiles } from '../tools/sourceFiles.mjs';
import { wholeSourceTest } from './helpers/wholeSource.js';

// The few names the game's code gets from outside the page: what an audio worklet is given, and what Vite writes in at build time.
const KNOWN = {
  'audio/engineWorklet.ts': ['sampleRate', 'currentFrame', 'AudioWorkletProcessor', 'registerProcessor'],
  'faq/faq.ts': ['__GIT_LOG__'],
  'start/startScreen.ts': ['__GIT_LOG_HASHES__', '__FAQ_TIPS__'],
  'core/gameVersion.ts': ['__GIT_LOG_HASHES__'],
};

const SRC = `${resolve('src')}/`;
const sourceFiles = () => srcFiles('src').map((f) => join(SRC, f.slice('src/'.length)));

describe('undefined names', () => {
  it('finds a name nothing declares, and leaves out comments and what it is told is known', () => {
    const fixture = resolve('tests/fixtures/undefinedName.js');
    expect(undefinedNames([fixture]).map((n) => n.name).sort()).toEqual(['ALLOWED_NAME', 'GHOST_NAME']);
    expect(undefinedNames([fixture], { known: { [fixture]: ['ALLOWED_NAME'] } }).map((n) => n.name)).toEqual(['GHOST_NAME']);
  });

  // TypeScript checks every file in src here, the slowest test that reads the whole of it: 5.5 to 7.9 s alone, 11 s in the full run at a load
  // near 80, and past 120 s twice in a certified run at a load of 21 to 25 (#2193). A cache of each file's result can't be trusted, as a file
  // with no import or export is a script whose names every other file sees, so it is given 300 s.
  wholeSourceTest('are none in src, so a line left behind by a move fails here and not only when it runs', 300000, () => {
    expect(undefinedNames(sourceFiles(), { known: KNOWN, root: SRC })).toEqual([]);
  });
});
