import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildMoorProps } from '../src/world/moorProps.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

vi.stubGlobal('document', { createElement: () => fakeCanvas() });

// The Moor's spring lies level on a slope, so its water has to end against something: the ground uphill, and a lip of earth down.
const track = new Track(LAYOUT.trackPoints);
const heights = createTerrainHeight(LAYOUT, track);
const scene = new THREE.Scene();
const RAPIER = { ColliderDesc: { cylinder: () => ({ setTranslation: () => ({}) }), ball: () => ({ setTranslation: () => ({}) }) } };
buildMoorProps({
  scene, layout: LAYOUT, heights, fields: createFields(LAYOUT, track), track, fixedBox: () => {}, random: streamFor('buildMoorProps'), streamFor, later: [], anchors: [], gateParams: {},
  physics: { createCollider: () => {} }, RAPIER, drawDistance: { add: (o) => o },
});
scene.updateMatrixWorld(true);
const [sx, sz] = LAYOUT.moor.spring.at;
let pool = null;
const solid = [];
scene.traverse((o) => {
  if (!o.isMesh || o.isInstancedMesh) return;
  const box = new THREE.Box3().setFromObject(o);
  if (box.distanceToPoint(new THREE.Vector3(sx, heights.heightAt(sx, sz), sz)) > 0.3 || box.max.x - box.min.x > 4) return;
  if (o.geometry.getAttribute('water')) pool = o;
  else solid.push(o);
});
/** The height of what you would see at a place by the spring but for its water: the ground, or the lip or a stone on it. */
const topAt = (x, z) => {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, heights.heightAt(x, z) + 3, z), new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObjects(solid, false)[0];
  return Math.max(heights.heightAt(x, z), hit ? hit.point.y : -Infinity);
};
const at = pool.geometry.getAttribute('position');
const rim = Array.from({ length: at.count - 1 }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i + 1).applyMatrix4(pool.matrixWorld));
const middle = new THREE.Vector3().fromBufferAttribute(at, 0).applyMatrix4(pool.matrixWorld);

describe("the Moor's spring", () => {
  it('has its water end under earth or stone all the way round, never in the air over the slope', () => {
    for (const p of rim) expect(topAt(p.x, p.z), `at ${(p.x - sx).toFixed(2)}, ${(p.z - sz).toFixed(2)}`).toBeGreaterThan(p.y);
  });

  it('has no ground standing up through it', () => {
    for (const p of rim) {
      for (const k of [0.15, 0.3, 0.45, 0.6, 0.75, 0.85]) {
        const q = middle.clone().lerp(p, k);
        expect(topAt(q.x, q.z), `${k} of the way to ${(p.x - sx).toFixed(2)}, ${(p.z - sz).toFixed(2)}`).toBeLessThan(middle.y);
      }
    }
  });
});
