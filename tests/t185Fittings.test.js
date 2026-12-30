import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';

// What the recheck of the old three-wheeler found buried or poking out (#2341): every one of these is seen from close to, and nothing else would catch it.

describe('the old three-wheeler’s small fittings', () => {
  let model;
  let meshes;
  beforeAll(async () => {
    [{ model }] = await buildAllModels(['t185']);
    model.updateMatrixWorld(true);
    meshes = [];
    model.traverse((o) => { if (o.isMesh) meshes.push(o); }); // (a sprite wants a camera)
  }, 60000);

  /** The first thing met from `from` going `along`. */
  const meets = (from, along) => new THREE.Raycaster(from, along).intersectObjects(meshes, false)[0];

  it('has its covers’ bolts standing proud of the casting they hold', () => {
    // Off the crankcase's own frame, [z, y], on the clutch's cover.
    const cover = model.getObjectByName('clutchCover');
    const at = (x, y, z) => cover.localToWorld(new THREE.Vector3(x, y, z));
    for (const [z, y] of [[0.000, 0.437], [-0.094, 0.437], [-0.141, 0.352], [-0.030, 0.273], [0.088, 0.302]]) {
      const bolt = meets(at(-0.2, y, z), new THREE.Vector3(1, 0, 0));
      const casting = new THREE.Raycaster(at(-0.2, y, z), new THREE.Vector3(1, 0, 0)).intersectObject(cover, false)[0];
      expect(bolt.object, `a bolt at ${z}, ${y}`).not.toBe(cover);
      expect(bolt.distance, `a bolt at ${z}, ${y}`).toBeLessThan(casting.distance - 0.003);
    }
  });

  it('closes the rubber of each grip over the end of the bar', () => {
    for (const [name, s] of [['gripLeft', 1], ['gripRight', -1]]) {
      const grip = model.getObjectByName(name);
      const at = grip.getWorldPosition(new THREE.Vector3());
      const along = new THREE.Vector3(0, 1, 0).transformDirection(grip.matrixWorld);
      if (Math.sign(along.x) !== s) along.negate();
      const across = new THREE.Vector3(0, 0, 1).cross(along).normalize();
      for (const off of [-0.008, -0.004, 0.001, 0.004, 0.008]) {
        const from = at.clone().addScaledVector(along, 0.3).addScaledVector(across, off);
        const hit = meets(from, along.clone().negate());
        expect(hit.object.material.metalness, `${name} ${off}`).toBeLessThan(0.3);
      }
    }
  });
});
