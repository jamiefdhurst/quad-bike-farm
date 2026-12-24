import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildTractorModel, poseBaleSpike } from '../src/vehicle/tractorModel.ts';
import { mergeStatic } from '../src/vehicle/quadGeometry.ts';
import { baleSpikeCarriage, spareBaleSpike, spikeMaterials } from '../src/world/kits/baleSpike.ts';
import { buildStackyardKit } from '../src/world/yardKit.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';

// The stackyard's spare bale spike is the tractor's own (#1420): one builder in world/kits/baleSpike.ts draws the spike and its carriage plate for
// the tractor's mast and for the spare on its stand, so the two can't drift apart again.

vi.mock('../src/world/kits/baleSpike.ts', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, baleSpikeCarriage: vi.fn(real.baleSpikeCarriage), spareBaleSpike: vi.fn(real.spareBaleSpike) };
});

/** Every vertex of a group's meshes in the group's own frame, mesh after mesh, three numbers each. */
function vertices(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const out = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    out.push(...g.getAttribute('position').array);
  });
  return out;
}

describe('the spare bale spike in the stackyard', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is built by the one builder the tractor\'s mast uses', () => {
    baleSpikeCarriage.mockClear();
    spareBaleSpike.mockClear();
    buildTractorModel();
    expect(baleSpikeCarriage).toHaveBeenCalledTimes(1);
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    buildStackyardKit({ scene: new THREE.Scene(), layout: LAYOUT, heights, fixedBox: () => undefined, random: streamFor('buildStackyardKit') });
    expect(spareBaleSpike).toHaveBeenCalledTimes(1);
  });

  it('carries a carriage the same as the tractor\'s, vertex for vertex', () => {
    const tractors = buildTractorModel().getObjectByName('spikeCarriage');
    const spare = spareBaleSpike(spikeMaterials(streamFor('spareTest'))).getObjectByName('spikeCarriage').clone();
    mergeStatic(spare); // the tractor's is merged by material, so merge the spare's the same way before comparing
    const a = vertices(tractors);
    const b = vertices(spare);
    expect(b.length).toBe(a.length);
    expect(a.length).toBeGreaterThan(0);
    expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThan(1e-5);
  });

  it('leaves the tractor\'s spike riding on its carriage up and down the mast', () => {
    const model = buildTractorModel();
    const carriage = model.getObjectByName('spikeCarriage');
    poseBaleSpike(model, 0.6);
    model.updateMatrixWorld(true);
    const low = new THREE.Box3().setFromObject(carriage);
    poseBaleSpike(model, 1.5);
    model.updateMatrixWorld(true);
    const high = new THREE.Box3().setFromObject(carriage);
    expect(high.min.y - low.min.y).toBeCloseTo(0.9, 5);
    expect(high.min.z).toBeCloseTo(low.min.z, 6); // the spike still points out of the back, the same length
  });

  it('stands on its own two legs and foot on the ground, the spike level', () => {
    const spare = spareBaleSpike(spikeMaterials(streamFor('spareTest')));
    const box = new THREE.Box3().setFromObject(spare);
    expect(box.min.y).toBeCloseTo(0, 3); // on the ground, not under it or floating
    expect(spare.getObjectByName('spikeStand')).toBeTruthy();
    const spike = new THREE.Box3().setFromObject(spare.getObjectByName('spikeCarriage'));
    expect(spike.min.y).toBeGreaterThan(0.25); // the spike clear of the ground
  });
});
