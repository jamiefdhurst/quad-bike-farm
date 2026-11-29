import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { EMPTY_BOARD } from '../src/photos/photoBoard.js';

// The empty photo board told you to press 5, but the camera is 7 (found walking #1199). The key it names is the one game.js takes a photo on,
// and the one the controls list gives the camera.
describe('the photo board names the camera\'s key', () => {
  const key = /wasPressed\('Digit(\d)'\)[^\n]*this\.photos\.press\(\)/.exec(readFileSync('src/game.js', 'utf8'))?.[1];

  it('finds the key the game takes a photo on', () => {
    expect(key).toMatch(/^\d$/);
  });

  it('says that key when nothing is pinned, as the controls list does', () => {
    expect(EMPTY_BOARD).toContain(`Press ${key} `);
    expect(readFileSync('src/hud/controls.js', 'utf8')).toContain(`<kbd>${key}</kbd> raise the camera`);
  });
});
