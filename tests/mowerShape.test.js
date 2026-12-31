import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { REAL_SIZES } from '../src/vehicle/detail/realSizes.ts';

// The mower's shape against the points measured off photos of real ones (#2342): seven cameras worked out together with the published length as the rule, every point in
// metres off the ground as it stands in play. A ray from outside meets the model within 2 cm of where the photos have it. What the game fixes somewhere else (the
// tower 5 cm further forward for the driver's legs, the mudguards out over its wider wheels) says so beside its number.

const STOOD = 0.055; // how far its springs sit down in play
const NEAR = 0.02;
const FORWARD = 0.05;
const LIFE = 1120 / 1147; // the game's wheelbase to the real one's

let model;
let meshes;
beforeAll(async () => {
  const [{ model: m, layout }] = await buildAllModels(['clipper']);
  model = m;
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius + STOOD, w.z);
  model.updateMatrixWorld(true);
  meshes = [];
  model.traverse((o) => { if (o.isMesh && !/Beam/.test(o.name)) meshes.push(o); });
}, 60000);

/** Where a ray from `from` going `way` first meets the mower, or `on` part of it, heights off the ground. */
const meets = (from, way, on = meshes) => {
  const [hit] = new THREE.Raycaster(new THREE.Vector3(from[0], from[1] + STOOD, from[2]), new THREE.Vector3(...way)).intersectObjects(on, true);
  return hit && [hit.point.x, hit.point.y - STOOD, hit.point.z];
};
const inward = (s, y, z) => meets([s * 1, y, z], [-s, 0, 0])?.[0] * s;
const down = (x, z) => meets([x, 1.5, z], [0, -1, 0])?.[1];
const back = (x, y) => meets([x, y, 1.5], [0, 0, -1])?.[2];
const near = (got, want, what) => {
  expect(got, what).toBeDefined();
  expect(Math.abs(got - want), `${what}: ${got?.toFixed(3)} where the photos have ${want}`).toBeLessThan(NEAR);
};

describe('the mower’s shape, off photos of real ones', () => {
  it('has a flat-sided bonnet of folded steel, wider at the nose, with a pressing down each side', () => {
    for (const s of [1, -1]) {
      near(inward(s, 0.785, 0.700), 0.172, 'the side by the front of the stripe');
      near(inward(s, 0.810, 0.180), 0.143, 'the side by the back of it');
      near(inward(s, 0.600, 0.640), 0.180, 'the pressing');
    }
    near(down(0, 0.740), 0.845, 'the top at the nose');
    near(down(0.05, 0.500), 0.858, 'the top half way');
    expect(inward(1, 0.640, 0.5) - inward(1, 0.720, 0.5)).toBeGreaterThan(0.008); // the pressing stands out
  });

  it('has a black nose that leans in at its top, with a lip over the lamps and a ribbed foot set back', () => {
    near(back(0, 0.790), 0.830, 'its top edge');
    near(back(0, 0.690), 0.855, 'the lip');
    near(back(0, 0.580), 0.862, 'its foot');
    near(back(0, 0.500), 0.795, 'the top of the ribs');
    near(back(0, 0.370), 0.740, 'the bottom of them');
  });

  it('has a tall tower behind the bonnet, its back to you', () => {
    const at = (y) => meets([0.07, y, -0.12], [0, 0, 1])?.[2];
    near(at(0.845), -0.091 + FORWARD, 'the top of its back');
    near(at(0.680), -0.056 + FORWARD, 'the foot of its back');
    near(down(0.06, 0.100), 0.930, 'its top');
    for (const s of [1, -1]) near(inward(s, 0.80, 0.0), 0.144, 'its side');
  });

  it('has folded footboards rising to flat mudguards', () => {
    for (const s of [1, -1]) {
      near(down(s * 0.225, -0.080), 0.342, 'the flat of the board');
      near(down(s * 0.200, 0.232), 0.406, 'its front flap');
      near(down(s * 0.280, -0.500), 0.540, 'the mudguard');
      near(inward(s, 0.341, -0.05), 0.300, 'the outside edge of the board');
      near(inward(s, 0.537, -0.500), 0.462, 'the outside edge of the mudguard'); // 0.353 on the real one: ours covers the handling's wider track and tyres
    }
  });

  it('has its seat where the driver sits', () => {
    near(down(0, -0.330), 0.694, 'the cushion'); // 4 cm lower and 20 cm further forward than the real one, where the game has the driver
    const seat = [model.getObjectByName('seat')];
    let top = -Infinity;
    for (let z = -0.62; z < -0.50; z += 0.004) top = Math.max(top, meets([0, 1.4, z], [0, -1, 0], seat)?.[1] ?? 0);
    near(top, 0.955, 'the top of its back');
  });

  it('has a deck 38 inches across, round in front', () => {
    const deck = [model.getObjectByName('deck')];
    for (const s of [1, -1]) near(meets([s, 0.20, 0.05], [-s, 0, 0], deck)[0] * s, (0.965 / 2) * LIFE, 'its side');
    near(meets([0.1, 0.18, 1], [0, 0, -1], deck)[2], 0.300, 'its front'); // 4 cm further forward than the real one's, clear of our bigger back tyres
    near(meets([0.467, 0, 0.05], [0, 1, 0], deck)[1], 0.135, 'its foot');
    expect(meets([0.36, 0.18, 1], [0, 0, -1], deck)[2]).toBeLessThan(0.24);
  });

  it('has the sweeper’s hoop and the collector’s sides where the photos have them', () => {
    near(inward(1, 0.400, -0.850), 0.360, "the sweeper's side");
    near(inward(1, 0.200, -0.860), 0.360, 'its drum');
    near(inward(1, 0.500, -1.000), 0.3565, 'the plate the hoop is bolted to');
    near(inward(1, 0.500, -1.150), 0.360, "the collector's side");
    near(down(0.150, -0.795), 0.862, 'the hoop over the sweeper');
  });

  it('has its collector as long as the real one, all round its steel sides', () => {
    const x = 0.3585; // in the thickness of a side, 3 mm of steel at 0.36
    for (const s of [1, -1]) {
      for (const [y, z] of [[0.308, -1.661], [0.386, -1.674], [0.453, -1.674], [0.519, -1.659], [0.630, -1.610], [0.729, -1.575]]) near(meets([s * x, y, -3], [0, 0, 1])?.[2], z, `its back at ${y}`);
      for (const [y, z] of [[0.583, -1.105], [0.656, -1.112], [0.736, -1.124]]) near(meets([s * x, y, -0.90], [0, 0, -1])?.[2], z, `its front at ${y}`);
      for (const [z, y] of [[-1.209, 0.851], [-1.322, 0.844], [-1.462, 0.833]]) near(meets([s * x, 1.5, z], [0, -1, 0])?.[1], y, `its top at ${z}`);
      for (const [z, y] of [[-1.200, 0.226], [-1.311, 0.224], [-1.523, 0.225]]) near(meets([s * x, 0.01, z], [0, 1, 0])?.[1], y, `its foot at ${z}`);
    }
    const net = (z) => down(0, z);
    near(net(-1.020), 0.645, 'the net slung down from its top to the sweeper'); // off its edge in the photo
    near(net(-1.350), 0.835, 'the net over its top');
  });

  it('is as long, as high at the wheel and as long between its wheels as the published size and the photos have it', () => {
    const box = new THREE.Box3();
    for (const y of [0.33, 0.35, 0.58, 0.60, 0.62]) box.expandByPoint(new THREE.Vector3(0, y, back(0, y) ?? 0));
    const tail = meets([0, 0.330, -0.765], [0, 0, 1]); // the drawbar's end, between the tractor and the sweeper
    near(box.max.z - tail[2], 1.651 * LIFE, 'nose to drawbar');
    let top = -Infinity;
    const v = new THREE.Vector3();
    model.getObjectByName('steeringWheel').traverse((o) => {
      if (!o.isMesh) return;
      const { position } = o.geometry.attributes;
      for (let i = 0; i < position.count; i++) top = Math.max(top, v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).y - STOOD);
    });
    near(top, 1.083, "the rim's top"); // the published 1,041 mm is 1,016 here: your hands on the wheel are fixed 7 cm over that
    expect(REAL_SIZES.clipper.wheelbase).toBe(1120);
  });
});
