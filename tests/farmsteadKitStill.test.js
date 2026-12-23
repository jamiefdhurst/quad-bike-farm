import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildGardenWall } from '../src/world/farmsteadProps.ts';
import { buildYardGates, buildYardFurniture, buildStackyardKit } from '../src/world/yardKit.ts';
import { buildYardLights } from '../src/world/yardLights.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The farmstead's kit stands where it stood (#1227). Its five builders work their places out in yardPlaces.ts, which the placement list reads, and
// each draws its random numbers in the order it did; these are the numbers main built before that move: every collider, and every mesh's vertices,
// matrix and instances (with the lights and where they aim), built on the farm's ground from each builder's own stream as buildProps runs it. A
// change that moves anything of theirs, or draws one number more or less before something it places, changes a hash here.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const BUILDERS = { buildGardenWall, buildYardGates, buildYardFurniture, buildStackyardKit, buildYardLights };

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const fixed = (list, dp) => Array.from(list, (v) => (Math.abs(v) < 0.5 * 10 ** -dp ? 0 : v).toFixed(dp)).join(',');

/** What one builder stands: its colliders' count and hash, and a hash of everything it drew, in the order it was made. */
function built(name) {
  const scene = new THREE.Scene();
  const boxes = [];
  BUILDERS[name]({ scene, layout: LAYOUT, heights, fixedBox: (...a) => boxes.push(a), random: streamFor(name), drawDistance: null });
  scene.updateMatrixWorld(true);
  const drawn = [];
  scene.traverse((o) => {
    if (o.isMesh) {
      drawn.push(`${o.name}|${fixed(o.matrixWorld.elements, 4)}|${fixed(o.geometry.getAttribute('position').array, 3)}`);
      if (o.isInstancedMesh) drawn.push(`${o.count}|${fixed(o.instanceMatrix.array.slice(0, o.count * 16), 4)}`);
    }
    if (o.isLight) drawn.push(`light|${fixed(o.position.toArray(), 4)}|${o.target ? fixed(o.target.position.toArray(), 4) : ''}`);
  });
  return { colliders: boxes.length, colliderHash: hash(boxes.map((b) => fixed(b, 5)).join(';')), drawnHash: hash(drawn.join(';')) };
}

/** Main's, before #1227. */
const BEFORE = {
  buildGardenWall: { colliders: 95, colliderHash: 'cef54c67', drawnHash: '2859e436' },
  buildYardGates: { colliders: 6, colliderHash: '3895ec50', drawnHash: 'ead8293a' },
  buildYardFurniture: { colliders: 2, colliderHash: 'b161d4af', drawnHash: '6e98eda6' },
  buildStackyardKit: { colliders: 4, colliderHash: '2a55cb11', drawnHash: '4ba71734' },
  buildYardLights: { colliders: 1, colliderHash: '6a85cc0a', drawnHash: '6e2496f7' },
};

describe("the farmstead's kit stands where it stood (#1227)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(BUILDERS))('%s: every collider and everything drawn as main built it', (name) => {
    const now = built(name);
    if (process.env.FARMSTEAD_KIT_HASHES) console.log(`${name}: ${JSON.stringify(now)}`);
    expect(now).toEqual(BEFORE[name]);
  });
});
