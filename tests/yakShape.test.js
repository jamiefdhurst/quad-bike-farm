import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { buildAllModels, fakeCanvas } from './helpers/vehicleModels.js';
import { measureModel, REAL_SIZES } from '../src/vehicle/detail/realSizes.ts';

vi.stubGlobal('document', { createElement: () => fakeCanvas() });

// The Yak's shape against the real one's (#2344): points off the photos in the issue, in metres in the model's frame, not taken from its body file. Everything round
// an axle is measured from that axle, as the game's wheels stand 9 cm further apart than the real ones.
let root;
let size;
beforeAll(async () => {
  const [{ model, layout }] = await buildAllModels(['yak']);
  size = measureModel(model, layout);
  root = model.getObjectByName('bodyRoot');
  model.position.set(0, 0, 0);
  root.traverse((o) => { if (/^(roof|windscreen|wiper|bedProxy|doorNet.*|mirror.*|headlight.*|taillight.*)$/.test(o.name)) o.visible = false; });
  model.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; });
});
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
/** Where a ray in the body's frame first meets it, or null. */
function meets(from, way) {
  const at = root.localToWorld(new THREE.Vector3(...from));
  const ray = new THREE.Raycaster(at, new THREE.Vector3(...way).normalize());
  ray.camera = new THREE.PerspectiveCamera(); // (the lamps' glows are sprites, which ask for one)
  const hit = ray.intersectObject(root, true).find((h) => h.object.isMesh && shown(h.object));
  return hit ? root.worldToLocal(hit.point.clone()) : null;
}
const both = (check) => { for (const s of [1, -1]) check(s); };
const near = (got, want, by, what) => expect(got === undefined || got === null ? 99 : Math.abs(got - want), `${what}: ${got?.toFixed?.(3)} for ${want}`).toBeLessThan(by);

describe('the Yak’s shape, against the photos', () => {
  it('has the published height and width, and is only as much longer as the game’s axles and seats make it', () => {
    const mm = (k, by, off = 0) => expect(Math.abs(size[k] * 1000 - REAL_SIZES.yak[k] - off), `${k}: ${size[k]} m`).toBeLessThanOrEqual(by);
    mm('height', 20);
    mm('width', 20);
    mm('wheelbase', 1, 90); // the handling's, 1.96 m
    mm('length', 20, 200); // that, the seats' fixed place with the bed behind them, and our tow ball
  });

  it('has the bonnet’s line, from its back edge over the nose', () => {
    for (const [z, y] of [[0.79, 1.186], [0.903, 1.166], [1.035, 1.137], [1.17, 1.095], [1.295, 1.043]]) both((s) => near(meets([s * 0.02, 1.4, z], [0, -1, 0])?.y, y, 0.02, `bonnet at ${z}`));
  });

  it('has the wings’ tops beside it, falling to the lamps', () => {
    for (const [z, y] of [[0.946, 1.122], [1.053, 1.08], [1.19, 1.04]]) both((s) => near(meets([s * 0.58, 1.3, z], [0, -1, 0])?.y, y, 0.03, `wing at ${z}`));
    both((s) => near(meets([s * 1.2, 1.0, 0.85], [-s, 0, 0])?.x, s * 0.68, 0.02, 'the wing’s side'));
  });

  it('stands its nose where the photos have it, the grille’s surround ahead of the lamps', () => {
    near(meets([0, 0.975, 3], [0, 0, -1])?.z, 1.38, 0.02, 'over the grille');
    near(meets([0.33, 0.9, 3], [0, 0, -1])?.z, 1.385, 0.025, 'beside the grille');
    both((s) => near(meets([s * 0.59, 0.965, 3], [0, 0, -1])?.z, 1.32, 0.03, 'over the lamp'));
  });

  it('runs its bumper across below the grille, notched in the middle and swept back at its ends', () => {
    near(meets([0, 0.66, 3], [0, 0, -1])?.z, 1.502, 0.015, 'the middle');
    both((s) => near(meets([s * 0.3, 0.76, 3], [0, 0, -1])?.z, 1.503, 0.02, 'the raised part'));
    expect(meets([0.1, 0.75, 3], [0, 0, -1])?.z, 'the notch').toBeLessThan(1.46);
    both((s) => near(meets([s * 0.61, 0.73, 3], [0, 0, -1])?.z, 1.38, 0.02, 'its ends'));
    both((s) => near(meets([s * 0.24, 0.45, 3], [0, 0, -1])?.z, 1.395, 0.02, 'its legs'));
  });

  it('has the mudguards’ tops and their lips over the tyres', () => {
    for (const [z, y] of [[1.135, 0.873], [1.029, 0.94], [0.895, 0.96], [0.789, 0.941]]) both((s) => near(meets([s * 0.745, 1.05, z], [0, -1, 0])?.y, y, 0.035, `front at ${z}`));
    for (const [z, y] of [[-0.758, 0.841], [-0.886, 0.866], [-1.241, 0.906], [-1.38, 0.823]]) both((s) => near(meets([s * 0.75, 1.03, z], [0, -1, 0])?.y, y, 0.035, `rear at ${z}`));
    both((s) => near(meets([s * 1.5, 0.87, 0.9], [-s, 0, 0])?.x, s * 0.77, 0.02, 'how wide the front ones are'));
    both((s) => near(meets([s * 1.5, 0.83, -1.05], [-s, 0, 0])?.x, s * 0.78, 0.02, 'and the rear ones'));
  });

  it('has the bed’s sides, rail and tailgate where the real one’s are, for height and width', () => {
    for (const z of [-0.8, -1.2, -1.5]) {
      both((s) => near(meets([s * 0.635, 1.3, z], [0, -1, 0])?.y, 1.068, 0.012, `the rail at ${z}`));
      both((s) => near(meets([s * 1.5, 1.04, z], [-s, 0, 0])?.x, s * 0.645, 0.012, `the side at ${z}`));
    }
    near(meets([0.2, 1.03, -3], [0, 0, 1])?.z, -1.655, 0.03, 'the tailgate');
    expect(meets([0.2, 1.10, -3], [0, 0, 1])?.z ?? 0, 'its top').toBeGreaterThan(-1.6);
    near(meets([0, 1.4, -1.1], [0, -1, 0])?.y, 0.785, 0.02, 'the floor');
  });

  it('runs its sill along under the floor', () => {
    both((s) => near(meets([s * 1.5, 0.39, 0.2], [-s, 0, 0])?.x, s * 0.69, 0.03, 'the sill'));
    near(meets([0.45, 0.7, 0.25], [0, -1, 0])?.y, 0.435, 0.012, 'the floor');
  });

  it('leans its front hoop back from the mudguards and stands the rear one upright', () => {
    for (const [y, z] of [[1.0, 1.037], [1.4, 0.803], [1.7, 0.627]]) both((s) => near(meets([s * 0.68, y, 3], [0, 0, -1])?.z, z + 0.026, 0.03, `the front hoop at ${y}`));
    both((s) => near(meets([s * 2, 1.0, -0.548], [-s, 0, 0])?.x, s * 0.657, 0.015, 'the rear hoop'));
    near(meets([0, 3, 0.505], [0, -1, 0])?.y, 1.92, 0.015, 'its top');
  });
});
