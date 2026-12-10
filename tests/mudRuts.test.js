import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MudRuts } from '../src/effects/mudRuts.js';
import { DEFAULT_MUD_PARAMS } from '../src/effects/quadMud.js';

// A vehicle's ruts are drawn only while one it laid is still showing, and only as far as it has written (#1765): every vehicle has a ruts mesh, never
// culled, and a parked one that had laid nothing was still a draw call and 10,000 triangles at every spot on the farm.
describe('the mud ruts', () => {
  const make = (params = {}) => {
    const scene = new THREE.Scene();
    const ruts = new MudRuts(scene, () => 0, { ...DEFAULT_MUD_PARAMS, ...params });
    return { scene, ruts, mesh: scene.getObjectByName('mudRuts') };
  };
  const wheel = (x) => ({ x, z: 0, contact: true, mud: 1, chain: 0, width: 0.25 });
  // Drives one wheel `metres` along x in steps of the rut step, a step a frame.
  const drive = (ruts, from, metres, dt = 0.05) => {
    const step = ruts.params.rutStep;
    let last = from;
    for (let x = from; x <= from + metres; x += step) ruts.update(dt, [wheel((last = x))]);
    return last; // where it stopped
  };

  it('draws nothing for a vehicle that has laid no rut', () => {
    const { ruts, mesh } = make();
    expect(mesh.visible).toBe(false);
    for (let i = 0; i < 100; i++) ruts.update(0.1, [{ ...wheel(0), contact: false }]);
    expect(mesh.visible).toBe(false);
    expect(ruts.geometry.drawRange.count).toBe(0);
  });

  it('draws the segments it has laid, and only those', () => {
    const { ruts, mesh } = make();
    drive(ruts, 0, 4);
    expect(mesh.visible).toBe(true);
    expect(ruts.used).toBeGreaterThan(0);
    expect(ruts.geometry.drawRange.count).toBe(ruts.used * 6);
  });

  it('stops drawing once the newest rut has faded, and draws again when it lays another', () => {
    const { ruts, mesh } = make({ rutMudLife: 10, rutGrassLife: 5 });
    const x = drive(ruts, 0, 4);
    ruts.update(9, [wheel(x)]); // standing still: 9 s on, within the mud's 10
    expect(mesh.visible).toBe(true);
    ruts.update(2, [wheel(x)]);
    expect(mesh.visible).toBe(false);
    expect(ruts.visibleCount).toBe(0);
    drive(ruts, x + ruts.params.rutStep, 2);
    expect(mesh.visible).toBe(true);
  });

  it('draws the whole ring once it has gone round', () => {
    const { ruts } = make({ rutSegments: 8 });
    drive(ruts, 0, 20);
    expect(ruts.used).toBe(8);
    expect(ruts.geometry.drawRange.count).toBe(48);
  });
});
