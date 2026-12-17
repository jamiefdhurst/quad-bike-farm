import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RainbowView } from '../src/effects/rainbowView.ts';
import { DEFAULT_RAINBOW_PARAMS as R } from '../src/world/mist.ts';

const camera = { position: new THREE.Vector3() };
const sunAt = (deg) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180), z: 0 });

// The bow's mesh is made with the game and only reshaped after, so a rainbow in play builds nothing (#1802).
describe('the rainbow view', () => {
  it('is made hidden with the game', () => {
    const scene = new THREE.Scene();
    const view = new RainbowView(scene);
    expect(scene.children).toContain(view.mesh);
    expect(view.mesh.visible).toBe(false);
  });

  it('reshapes the same geometry as the sun moves, drawing only the rows above the horizon', () => {
    const view = new RainbowView(new THREE.Scene());
    const geometry = view.mesh.geometry;
    const position = geometry.attributes.position;
    view.update(1, sunAt(10), camera, R);
    expect(view.mesh.visible).toBe(true);
    const low = geometry.drawRange.count;
    expect(low).toBeGreaterThan(0);
    const before = position.array.slice();
    view.update(1, sunAt(30), camera, R);
    expect(view.mesh.geometry).toBe(geometry);
    expect(geometry.attributes.position).toBe(position);
    expect(geometry.drawRange.count).toBeLessThan(low); // a higher sun, a shorter bow
    expect(position.array).not.toEqual(before);
    // Every index drawn names a vertex on a row above the horizon.
    for (let i = 0; i < geometry.drawRange.count; i++) expect(position.getY(geometry.index.array[i])).toBeGreaterThan(0);
  });

  it('hides without reshaping when the bow goes', () => {
    const view = new RainbowView(new THREE.Scene());
    view.update(1, sunAt(10), camera, R);
    const key = view.key;
    view.update(0, sunAt(20), camera, R);
    expect(view.mesh.visible).toBe(false);
    expect(view.key).toBe(key);
  });
});
