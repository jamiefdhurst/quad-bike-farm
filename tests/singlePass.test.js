import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import '../src/core/singlePass.js';

// Every material drawn in one pass (#1784): three's two passes for a transparent double-sided material marked it as changed twice a frame.
describe('single pass', () => {
  it('holds for a transparent double-sided material, however it is made', () => {
    const m = new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: false });
    expect(m.forceSinglePass).toBe(true);
    expect(m.clone().forceSinglePass).toBe(true);
    expect(new THREE.MeshBasicMaterial().copy(m).forceSinglePass).toBe(true);
    m.forceSinglePass = false;
    expect(m.forceSinglePass).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(m, 'forceSinglePass')).toBe(false);
  });

  it('is imported by game.js before anything else of the game', async () => {
    const { readFileSync } = await import('node:fs');
    const imports = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('import '));
    expect(imports[1]).toContain("'./core/singlePass.js'");
  });
});
