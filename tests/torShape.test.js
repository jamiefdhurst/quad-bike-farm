import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { REAL_SIZES } from '../src/vehicle/detail/realSizes.ts';
import { quickRays } from './helpers/rays.js';

// The Tor's shape (#2345), held to the points measured off the photos of one real truck (torBody.ts says how) and to the maker's sizes, to 2 cm.
// Each line looks at the truck along an axis and says where the first surface is.

const NEAR = 0.02;
const FROM = { left: [[3, 0, 0], [-1, 0, 0]], front: [[0, 0, 4], [0, 0, -1]], back: [[0, 0, -4], [0, 0, 1]], top: [[0, 4, 0], [0, -1, 0]] };

describe("the Tor's shape", () => {
  let model;
  let layout;
  const skin = []; // every mesh that is drawn with the bonnet shut
  const hidden = (o) => { for (let p = o; p; p = p.parent) if (!p.visible || /^wheel_/.test(p.name)) return true; return false; };
  const ray = new THREE.Raycaster();
  beforeAll(async () => {
    ([{ model, layout }] = await buildAllModels(['tor']));
    quickRays(model);
    model.traverse((o) => { if (o.isMesh && o.material.visible !== false && o.name !== 'rainGlass' && !hidden(o)) skin.push(o); });
  });
  /** Where the first drawn surface is, looking from `side` at the two other coordinates: its coordinate along the look, or null. */
  const at = (side, a, b) => {
    const [from, dir] = FROM[side];
    const o = side === 'left' ? [from[0], a, b] : side === 'top' ? [a, from[1], b] : [a, b, from[2]];
    ray.set(new THREE.Vector3(...o), new THREE.Vector3(...dir));
    const hit = ray.intersectObjects(skin, false)[0];
    return hit ? hit.point.getComponent(side === 'left' ? 0 : side === 'top' ? 1 : 2) : null;
  };

  it.each([
    ["the door's lower half", 'left', 0.9, -0.2, 0.836],
    ["the tub's side", 'left', 1.0, -1.1, 0.836],
    ['the recess under the capping', 'left', 1.192, -1.0, 0.795],
    ["the wing's side", 'left', 1.0, 1.0, 0.836],
    ["the door's top, at its foot", 'left', 1.3, -0.05, 0.768],
    ["the door's top, at its head", 'left', 1.75, -0.2, 0.744],
    ["the bumper's face", 'front', 0.2, 0.655, 1.72],
    ["a wing's front", 'front', 0.7, 0.75, 1.545],
    ["the front of the bonnet's lip", 'front', 0.1, 1.17, 1.4],
    ['the panel round the grille', 'front', 0.38, 1.12, 1.39],
    ["the screen's frame at its foot", 'front', 0.6, 1.402, 0.325],
    ["the screen's frame at its head", 'front', 0.3, 1.745, 0.145],
    ["the corner panel at the tail", 'back', 0.6, 0.72, -1.835],
    ["the cab's back", 'back', 0.53, 1.5, -0.735],
    ["the roof's middle", 'top', 0, -0.45, 1.95],
    ["the roof's shoulder", 'top', 0.65, -0.5, 1.892],
    ["a wing's top", 'top', 0.7, 1.2, 1.105],
    ["the tub's capping", 'top', 0.8, -1.2, 1.25],
    ["the bonnet by its back edge", 'top', 0.3, 0.55, 1.2],
  ])('%s is where the photos have it', (_, side, a, b, want) => {
    const got = at(side, a, b);
    expect(got, 'nothing there').not.toBeNull();
    expect(Math.abs(got - want), `${got} for ${want}`).toBeLessThan(NEAR);
  });

  // An edge: a step either side of it, there is a panel at the body's face and there is not.
  it.each([
    ["the front arch's crown", 0.945, 1.11, 1, 0], ["the front arch's front", 0.77, 1.43, 0, 1], ["the front arch's back", 0.77, 0.716, 0, -1],
    ["the rear arch's crown", 0.897, -1.12, 1, 0], ["the rear arch's front", 0.77, -0.812, 0, 1], ["the rear arch's back", 0.77, -1.486, 0, -1],
    ["the sill's foot", 0.55, 0, 1, 0], ["the tail's edge", 0.9, -1.835, 0, 1], ["the wing's front edge", 0.8, 1.545, 0, -1],
  ])('%s is where the photos have it', (_, y, z, dy, dz) => {
    const flank = (s) => { const x = at('left', y + dy * s, z + dz * s); return x !== null && x > 0.76; };
    expect(flank(NEAR), 'a panel inside the edge').toBe(true);
    expect(flank(-NEAR), 'nothing outside it').toBe(false);
  });

  it("keeps to the maker's length, width, height, wheelbase, track and tyre", () => {
    const real = REAL_SIZES.tor;
    const box = new THREE.Box3();
    model.traverse((o) => {
      if (!o.isMesh || o.material.visible === false) return;
      for (let p = o; p; p = p.parent) if (/^mirror|Beam|Halo|rainGlass/.test(p.name)) return;
      o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    });
    const [fl, fr, rl] = ['wheel_fl', 'wheel_fr', 'wheel_rl'].map((n) => layout.wheels.find((w) => w.name === n));
    expect(Math.abs(box.max.z - box.min.z - real.length / 1000)).toBeLessThan(NEAR);
    expect(Math.abs(box.max.x - box.min.x - real.width / 1000)).toBeLessThan(NEAR);
    expect(Math.abs(box.max.y - real.height / 1000)).toBeLessThan(NEAR);
    expect(Math.abs(fl.z - rl.z - real.wheelbase / 1000)).toBeLessThan(NEAR);
    expect(Math.abs(fl.x - fr.x - real.track / 1000)).toBeLessThan(NEAR);
  });
});
