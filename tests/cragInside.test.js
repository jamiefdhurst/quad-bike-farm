import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { CRAG_CABIN } from '../src/vehicle/cragBody.ts';

// The Crag's inside (#2330): what you must be able to see from the driver's seat, past a big wheel, and the materials that keep it looking like a cab.

/** Each dial's middle, its needle's length and the angles it points at from one end to the other, in the panel's millimetres (dash.ts buildCrag). */
const DIALS = {
  speedometer: { x: 106, y: 49, needle: 31, at: Array.from({ length: 12 }, (_, i) => 220 - (260 * i) / 11) }, // every 10 mph
  fuel: { x: 161.5, y: 49, needle: 13.5, at: [150, 120, 90, 60, 30] }, temperature: { x: 199, y: 49, needle: 13.5, at: [150, 120, 90, 60, 30] },
  volts: { x: 236.5, y: 49, needle: 13.5, at: [150, 120, 90, 60, 30] },
};
/** The middles of the lamps in the strip under them. */
const LAMPS = [[139, 92], [159, 92], [182, 92], [150, 110], [174, 110], [211, 92], [232, 92], [253, 92], [211, 110], [232, 110]];

let model;
beforeAll(async () => {
  model = (await buildAllModels(['crag'])).find((m) => m.id === 'crag').model;
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

describe('the Crag\'s inside (#2330)', () => {
  it('shows you every needle from hub to tip past the wheel, whatever it reads, and every lamp, from where your eye is', () => {
    const eye = model.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const dash = model.getObjectByName('dash');
    const wheel = model.getObjectByName('handlebars');
    const ray = new THREE.Raycaster();
    const hidden = (mx, my) => { // the panel faces you, so its x runs against the dash's own
      const at = dash.localToWorld(new THREE.Vector3((182.5 - mx) / 1000, (64 - my) / 1000, -0.036));
      ray.set(eye, at.clone().sub(eye).normalize());
      ray.far = at.distanceTo(eye) + 0.02;
      expect(ray.intersectObject(dash, true).length, `${mx}, ${my} is on the dash`).toBeGreaterThan(0);
      ray.far = at.distanceTo(eye) - 0.004;
      return ray.intersectObject(wheel, true).length > 0;
    };
    const lost = [];
    for (const [name, d] of Object.entries(DIALS)) for (const deg of d.at) for (let i = 0; i <= 10; i++) {
      const [a, r] = [(deg * Math.PI) / 180, (d.needle * i) / 10];
      if (hidden(d.x + Math.cos(a) * r, d.y - Math.sin(a) * r)) lost.push(`${name} at ${deg.toFixed(0)} degrees, ${i * 10}% along`);
    }
    for (const [x, y] of LAMPS) if (hidden(x, y)) lost.push(`the lamp at ${x}, ${y}`);
    expect(lost).toEqual([]);
  });

  it('draws its dials bigger than life for that, and says by how much in one place', () => {
    expect(model.getObjectByName('dash').getWorldScale(new THREE.Vector3()).x).toBeCloseTo(CRAG_CABIN.dials, 3);
  });

  it('keeps mud off everything inside it, and wears its trim dull rather than chipped', () => {
    const clean = model.userData.cleanMaterials;
    const dull = clean.filter((m) => m.userData.wearsAs === 'rubber');
    expect(dull.length).toBe(6); // the four trims, the small black parts and the headlining
  });

  it('keeps the glovebox lid inside the face of the shelf', () => {
    const lid = new THREE.Box3().setFromObject(model.getObjectByName('gloveboxLid'));
    const shelf = new THREE.Box3().setFromObject(model.getObjectByName('dashFace'));
    expect(lid.min.y).toBeGreaterThan(shelf.min.y);
    expect(lid.max.y).toBeLessThan(shelf.max.y);
  });

  it('has a whole floor: from no seat do you see the chassis or the ground through it, up to the back bench', () => {
    const root = model.getObjectByName('riderAnchor').parent;
    const meshes = [];
    model.traverse((o) => o.isMesh && o.visible && meshes.push(o));
    for (const o of meshes) for (const m of [o.material].flat()) m.side = THREE.DoubleSide;
    const ray = new THREE.Raycaster();
    const through = [];
    for (const eye of [[0.3, 1.62, -0.3], [-0.3, 1.62, -0.3], [0.5, 1.1, -0.62], [-0.5, 1.1, -0.62], [0, 1.6, -1.0]]) {
      const from = root.localToWorld(new THREE.Vector3(...eye));
      for (let x = -0.72; x <= 0.72; x += 0.019) {
        for (let z = -1.05; z <= 0.5; z += 0.019) {
          ray.set(from, root.localToWorld(new THREE.Vector3(x, 0.55, z)).sub(from).normalize());
          const hit = ray.intersectObjects(meshes, false)[0];
          if (!hit || root.worldToLocal(hit.point.clone()).y < 0.595) through.push(`from ${eye} at x ${x.toFixed(2)}, z ${z.toFixed(2)}`);
        }
      }
    }
    expect(through.slice(0, 6)).toEqual([]);
  }, 60000);
});
