import { describe, it, expect } from 'vitest';
import { isSource } from '../tools/sourceFiles.mjs';

// Every sit spot the game makes names the surface she sits on (#611), so tests/sitSpots*.test.js can measure her legs there. Moved out of
// tests/sitSpots.test.js as it is (#2065): it reads every file in src by its text, which no import shows, and a certified run leaves out the
// files that dress a girl when the change reaches none of their imports, so here, dressing no one, it runs every time.

describe('the places she sits', () => {
  // A new place to sit is caught here: a spot made with an id and a seat names the surface she sits on, so the test above can measure it.
  it('names a surface for every spot the game makes with a seat', async () => {
    const fs = await import('node:fs');
    const { execSync } = await import('node:child_process');
    const files = execSync('git ls-files src', { encoding: 'utf8' }).split('\n').filter(isSource);
    const bare = [];
    for (const f of files) {
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/\bid: /.test(line) && /\bkind: '/.test(line) && /\bseat: (?!\{)/.test(line) && !/\bsurface: /.test(line)) bare.push(`${f}:${i + 1}`);
      });
    }
    expect(bare).toEqual([]);
  });
});
