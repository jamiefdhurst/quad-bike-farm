import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { PuddleIceView } from '../src/world/puddleIceView.ts';

// The cracks on the puddles' ice are one picture, drawn as the farm loads. Drawn at the first crack it was built in a frame of play, which failed
// the smoke test for whichever branch met it.
const made = [];
beforeAll(() => vi.stubGlobal('document', { createElement: () => (made.push(1), fakeCanvas()) }));
afterAll(() => vi.unstubAllGlobals());

describe('what the ice on a puddle looks like', () => {
  it('has its cracks drawn before play, and draws nothing when a puddle cracks', () => {
    const discs = [0, 1].map(() => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()));
    const ice = { isIce: () => true, damage: [0, 0], params: { crackAt: 0.4 }, thickness: [1, 1] };
    const view = new PuddleIceView(discs, ice, () => 0.5);
    expect(made).toHaveLength(1);
    view.sync();
    expect(discs.map((d) => d.material.map)).toEqual([null, null]);
    ice.damage = [0.5, 0.9];
    view.sync();
    expect(discs[0].material.map).toBeInstanceOf(THREE.CanvasTexture);
    expect(discs[1].material.map).toBe(discs[0].material.map);
    expect(made).toHaveLength(1);
  });
});
