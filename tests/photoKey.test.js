import { describe, it, expect } from 'vitest';
import { EMPTY_BOARD } from '../src/photos/photoBoard.ts';
import { readSource } from '../tools/sourceFiles.mjs';

// The empty photo board told you to press 5, but the camera is 7 (found walking #1199). The key it names is the one game.ts takes a photo on,
// and the one the controls list gives the camera.
describe('the photo board names the camera\'s key', () => {
  const key = /wasPressed\('Digit(\d)'\)[^\n]*this\.photos\.press\(\)/.exec(readSource('src/game.ts'))?.[1];

  it('finds the key the game takes a photo on', () => {
    expect(key).toMatch(/^\d$/);
  });

  it('says that key when nothing is pinned, as the controls list does', () => {
    expect(EMPTY_BOARD).toContain(`Press [${key}] `); // its token, which the board shows as the key that takes a photo now (#1898)
    expect(readSource('src/hud/controls.ts')).toContain(`<kbd>${key}</kbd> raise the camera`);
  });
});
