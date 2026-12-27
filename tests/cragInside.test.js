import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { CRAG_CABIN } from '../src/vehicle/cragBody.ts';

// The Crag's inside (#2330): what you must be able to see from the driver's seat, past a big wheel, and the materials that keep it looking like a cab.

/** Each dial's middle and radius, in the panel's millimetres from the dash's own middle (dash.ts buildCrag). */
const DIALS = { speedometer: [106, 49, 33], fuel: [161.5, 49, 16.5], temperature: [199, 49, 16.5], volts: [236.5, 49, 16.5] };

let model;
beforeAll(async () => {
  model = (await buildAllModels(['crag'])).find((m) => m.id === 'crag').model;
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

describe('the Crag\'s inside (#2330)', () => {
  it('shows you most of every dial past the wheel, from where your eye is', () => {
    const eye = model.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const dash = model.getObjectByName('dash');
    const wheel = model.getObjectByName('handlebars');
    const ray = new THREE.Raycaster();
    for (const [name, [cx, cy, r]] of Object.entries(DIALS)) {
      let seen = 0;
      let of = 0;
      for (let a = 0; a < 24; a++) {
        for (const f of [0.25, 0.55, 0.85]) {
          const [mx, my] = [cx + Math.cos((a * Math.PI) / 12) * r * f, cy + Math.sin((a * Math.PI) / 12) * r * f];
          const at = dash.localToWorld(new THREE.Vector3((mx - 182.5) / 1000, (64 - my) / 1000, 0.006));
          ray.set(eye, at.clone().sub(eye).normalize());
          ray.far = at.distanceTo(eye) - 0.01;
          of++;
          if (!ray.intersectObject(wheel, true).length) seen++;
        }
      }
      expect(seen / of, `${name}: how much of it shows`).toBeGreaterThan(0.5);
    }
  });

  it('draws its dials bigger than life for that, and says by how much in one place', () => {
    expect(model.getObjectByName('dash').getWorldScale(new THREE.Vector3()).x).toBeCloseTo(CRAG_CABIN.dials, 3);
  });

  it('keeps mud off everything inside it, and wears its trim dull rather than chipped', () => {
    const clean = model.userData.cleanMaterials;
    const dull = clean.filter((m) => m.userData.wearsAs === 'rubber');
    expect(dull.length).toBe(6); // the four trims, the small black parts and the headlining
  });
});
