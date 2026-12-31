import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';

// The tractor's shape against the points measured off photos of real ones (#2343): four cameras worked out together with the published 1,830 mm wheelbase as the
// rule, every point in metres off the ground as it stands in play. A ray from outside meets the model within 2 cm of where the photos have it. The game's
// steering wheel is 8 cm further forward against the body than the real one, so the cowl's points are carried forward by what hartleyBody.ts's `aft` says; what else
// the game fixes somewhere else says so beside its number.

const STOOD = 0.0945; // how far its springs sit down in play
const NEAR = 0.02;
/** Where the photos' `z` behind the bonnet's middle is on ours. */
const carried = (z) => z + 0.145 * ((0.8 - z) / 0.99);

let model;
let meshes;
beforeAll(async () => {
  const [{ model: m, layout }] = await buildAllModels(['hartley']);
  model = m;
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius + STOOD, w.z);
  for (const n of ['baleSpike', 'logSplitter']) model.getObjectByName(n).removeFromParent();
  model.updateMatrixWorld(true);
  meshes = [];
  model.traverse((o) => { if (o.isMesh && o.visible && !/Beam/.test(o.name)) meshes.push(o); });
}, 60000);

const named = (...names) => meshes.filter((o) => names.includes(o.name));
/** Where a ray from `from` going `way` first meets the tractor, or `on` part of it, heights off the ground. */
const meets = (from, way, on = meshes) => {
  const [hit] = new THREE.Raycaster(new THREE.Vector3(from[0], from[1] + STOOD, from[2]), new THREE.Vector3(...way)).intersectObjects(on, true);
  return hit && [hit.point.x, hit.point.y - STOOD, hit.point.z];
};
const inward = (s, y, z, on) => { const p = meets([s * 1, y, z], [-s, 0, 0], on); return p && p[0] * s; };
const down = (x, z, on) => meets([x, 2.4, z], [0, -1, 0], on)?.[1];
const up = (x, z, on) => meets([x, 0, z], [0, 1, 0], on)?.[1];
const back = (x, y, on) => meets([x, y, 2], [0, 0, -1], on)?.[2];
const forward = (x, y, on) => meets([x, y, -2], [0, 0, 1], on)?.[2];
/** The height a side stops at, coming up it from below. */
const foot = (s, z, on) => { for (let y = 0.88; y < 1.05; y += 0.001) if (inward(s, y, z, on) !== undefined) return y; return undefined; };
/** How far back a side goes at a height, coming forward to it from over the engine. */
const arch = (s, y, on) => { for (let z = 0.80; z < 1.05; z += 0.001) if (inward(s, y, z, on) !== undefined) return z; return undefined; };
const near = (got, want, what, by = NEAR) => {
  expect(got, what).toBeDefined();
  expect(Math.abs(got - want), `${what}: ${got?.toFixed(3)} where the photos have ${want.toFixed(3)}`).toBeLessThan(by);
};

describe('the tractor’s shape, off photos of real ones', () => {
  it('has a bonnet with a round shoulder, flat sides and a crease along them, ending over the engine', () => {
    const tin = named('bonnet', 'bonnetLid');
    for (const [z, y] of [[0.857, 1.183], [0.649, 1.187], [0.438, 1.189], [0.223, 1.191]]) near(down(0.03, z, tin), y, `the lid at ${z}`);
    for (const s of [1, -1]) {
      near(down(s * 0.156, 0.300, tin), 1.152, 'its shoulder');
      near(inward(s, 1.060, 0.500, tin), 0.232, 'its side');
      near(inward(s, 0.990, 0.500, tin), 0.258, 'the band under the crease');
      for (const [z, y] of [[0.400, 0.981], [0.614, 0.975], [0.752, 0.969], [0.829, 0.946]]) near(foot(s, z, tin), y, `its lower edge at ${z}`);
    }
    expect(inward(1, 0.985, 0.5, tin) - inward(1, 1.030, 0.5, tin)).toBeGreaterThan(0.008); // the crease stands out
  });

  it('has a tall nose, round at the top and narrower lower down, with an open arch behind it', () => {
    const tin = named('bonnet', 'nose', 'grille', 'grilleDark', 'badgeMount');
    for (const [y, z] of [[1.138, 1.120], [1.103, 1.139], [1.064, 1.155], [1.020, 1.157], [0.832, 1.148], [0.700, 1.139], [0.600, 1.129]]) near(back(y > 1.12 ? 0.05 : 0.10, y, tin), z, `its front at ${y}`);
    for (const s of [1, -1]) {
      near(inward(s, 0.996, 1.070, tin), 0.212, 'its corner at the seam');
      near(inward(s, 0.660, 1.050, tin), 0.188, 'and low down');
      for (const [y, z] of [[0.630, 1.016], [0.741, 1.018], [0.820, 0.997], [0.878, 0.944], [0.914, 0.884]]) near(arch(s, y, tin), z, `the arch at ${y}`);
    }
    near(up(0, 1.104, tin), 0.515, 'its foot');
  });

  it('has a pressed grille with slots across it either side of a plain strip, let into the nose', () => {
    const grille = named('grille');
    const box = new THREE.Box3().setFromObject(grille[0]);
    near(box.max.y - STOOD, 1.037, 'its top');
    near(box.min.y - STOOD, 0.625, 'its foot');
    near(box.max.x, 0.167, 'its half width');
    // Down each bank it is plate, slot, plate, slot: count the slots a ray goes through.
    for (const x of [0.08, -0.08]) {
      let slots = 0;
      let solid = true;
      for (let y = 1.03; y > 0.64; y -= 0.001) { const hit = meets([x, y, 2], [0, 0, -1], grille); if (solid && !hit) slots += 1; solid = !!hit; }
      expect(slots).toBe(17);
    }
    expect(back(0.0, 0.85, grille)).toBeDefined(); // the strip has none
  });

  it('has round lamps on stalks out from the nose, and none sunk in it', () => {
    const lamps = named('headlight').map((o) => new THREE.Box3().setFromObject(o));
    expect(lamps.length).toBe(2);
    for (const b of lamps) {
      near(Math.abs((b.min.x + b.max.x) / 2), 0.310, 'its middle, out');
      near((b.min.y + b.max.y) / 2 - STOOD, 0.969, 'its middle, up');
      expect(Math.min(Math.abs(b.min.x), Math.abs(b.max.x))).toBeGreaterThan(0.215); // clear of the nose's side
    }
  });

  it('has a cowl whose top slopes down to you and whose back leans in at its foot', () => {
    const tin = named('cowl');
    for (const [z, y] of [[-0.049, 1.178], [-0.099, 1.153], [-0.134, 1.132], [-0.180, 1.115]]) near(down(0.17, carried(z), tin), y - 0.004, `its top at ${z}`);
    near(forward(0.05, 1.018, tin), carried(-0.181), 'its back');
    near(forward(0.05, 0.972, tin), carried(-0.170), 'the foot of it');
    for (const s of [1, -1]) near(inward(s, 1.000, carried(-0.050), tin), 0.246, 'its side');
  });

  it('has clam-shell mudguards, their inner sides turned down to the axle, over full-sized tyres', () => {
    const tin = named('mudguard');
    for (const s of [1, -1]) {
      near(inward(s, 1.241, -0.915, tin), 0.805, 'its outer edge');
      near(down(s * 0.62, -0.915, tin), 1.2555, 'its crown'); // 7 cm over the tyre in play, as the bounce of its springs needs: the real ones clear it by about 5
      near(-meets([0, 1.000, -0.915], [s, 0, 0], tin)[0] * -s, 0.436, 'its inner side');
      expect(meets([0, 0.930, -0.915], [s, 0, 0], tin)?.[0] * s, 'and it comes well down').toBeCloseTo(0.432, 2);
      const [front, rear] = [back(s * 0.70, 0.66, tin), forward(s * 0.62, 1.05, tin)];
      near(front, -0.915 + 0.765 * Math.cos(Math.asin((0.66 - 0.4905) / 0.765)), 'its front');
      expect(rear).toBeGreaterThan(-1.56);
    }
    // It is curved across as well as round.
    expect(down(0.62, -0.915, tin) - down(0.80, -0.915, tin)).toBeGreaterThan(0.008);
  });

  it('has its castings, flange and footplates where they are', () => {
    near(up(0.08, 0.020), 0.363, 'the clutch housing’s foot');
    near(up(0.08, 0.350), 0.390, 'the sump');
    near(inward(1, 0.500, -0.280, named('gearbox')), 0.172, 'the flange');
    for (const s of [1, -1]) {
      near(down(s * 0.40, -0.320, named('footplate')), 0.508, 'a footplate');
      near(forward(s * 0.40, 0.500, named('footplate')), -0.420, 'its back edge');
    }
  });

  it('is as long, wide and far between its wheels as the real one is published', () => {
    const box = new THREE.Box3();
    for (const o of meshes) box.expandByObject(o);
    near(box.max.z - box.min.z, 2.97, 'its length');
    near(box.max.x - box.min.x, 1.615, 'its width');
    near(model.getObjectByName('wheel_fl').position.z - model.getObjectByName('wheel_rl').position.z, 1.83, 'its wheelbase');
    near(box.max.y - STOOD, 1.92, 'the top of its exhaust');
    // Published as 1.37 m high at the steering wheel: ours is where your hands are (tests/fixedPoints.json), 10 cm lower.
    const wheel = new THREE.Box3().setFromObject(model.getObjectByName('handlebars'));
    near(wheel.max.y - STOOD, 1.27, 'the top of its steering wheel');
  });

  it('has the parts of its engine, its linkage and its axle that the photos show, each standing out where it is', () => {
    // [what, which side (+1 its left), up, along, how far out its face is]
    const shown = [
      ...[0.690, 0.390].map((z) => ['an injector', 1, 0.915, z, 0.154]), ['the exhaust’s manifold over the middle one', 1, 0.915, 0.540, 0.330],
      ['the injection pump', 1, 0.704, 0.660, 0.262], ['a filter', 1, 0.790, 0.226, 0.255], ['the other', 1, 0.790, 0.310, 0.255],
      ['the dynamo', -1, 0.795, 0.700, 0.272], ['the starter', -1, 0.622, 0.300, 0.247], ['the air cleaner', -1, 0.800, 0.105, 0.277],
      ...[1, -1].flatMap((s) => [['a radius rod', s, 0.535, 0.560, 0.323], ['a drag link', s, 0.678, 0.500, 0.296]]), ['the toolbox', 1, 0.560, 0.350, 0.419],
    ];
    for (const [what, s, y, z, x] of shown) near(inward(s, y, z), x, what, 0.012);
  });
});
