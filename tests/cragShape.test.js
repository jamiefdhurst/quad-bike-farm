import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { BONNET_SURFACE, CRAG_SURFACE, cragPanels } from '../src/vehicle/cragPanels.ts';
import { CRAG_LAMPS, DEF_FRONT, DEF_TRACK, DEF_WHEELBASE } from '../src/vehicle/cragBody.ts';
import { buildCragModel } from '../src/vehicle/cragModel.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The Crag's body against the points it was measured from (#2329): marked in the photos, two or more each, and worked out from the cameras that took them.
// docs/decisions/vehicles.md has the photos. Metres, in the body's own frame: x to the left, the ground at 0, ahead +z.

const NEAR = 0.02;
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const corners = (piece, xs = [0, 1, 2]) => { // a piece's box: its lowest and highest on each axis
  const lo = [9, 9, 9];
  const hi = [-9, -9, -9];
  piece.position.forEach((v, i) => { const k = i % 3; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
  return xs.map((k) => [lo[k], hi[k]]);
};

let model;
beforeAll(async () => {
  await buildAllModels([]); // stubs the canvas for the dashes
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), style: {} }) });
  model = buildCragModel({});
  model.updateMatrixWorld(true);
});

describe('the Crag against its photos', () => {
  it('has its body where every point marked on it was', () => {
    const marked = {
      'the gutter, front': [0.712, 1.732, 0.308], 'the gutter, back': [0.736, 1.762, -1.788], 'the door, top back': [0.713, 1.728, -0.377], 'the door, bottom back': [0.811, 0.568, -0.395],
      'the door, bottom front': [0.808, 0.569, 0.495], 'the lower hinge': [0.798, 0.663, 0.483], 'the wing vent': [0.803, 0.946, 0.666], 'the repeater': [0.788, 0.988, 1.379],
      'the screen glass, top': [0.66, 1.767, 0.298], 'the screen glass, bottom': [0.698, 1.396, 0.472],
      'the narrow window': [0.604, 1.503, -1.791], 'the low rear corner': [0.828, 0.605, -1.809], 'the capping, back': [0.779, 1.231, -1.795],
    };
    const far = Object.entries(marked).map(([name, p]) => [name, dist(p, CRAG_SURFACE.onto(p))]).filter(([name, d]) => d > NEAR + (/gutter/.test(name) ? 0.008 : 0)); // (the gutter was marked at its lip, which stands 8 mm out)
    expect(far).toEqual([]);
    expect(dist([0.414, 1.072, 1.697], BONNET_SURFACE.onto([0.414, 1.072, 1.697]))).toBeLessThan(NEAR); // the bonnet's front corner
  });

  it('has the outline of the real one from behind and from the side', () => {
    const behind = [[0.712, 1.771], [0.699, 1.822], [0.673, 1.873], [0.626, 1.913], [0.731, 1.627], [0.772, 1.265], [0.777, 1.232], [0.785, 1.133], [0.82, 1.088], [0.827, 0.966], [0.831, 0.606]];
    for (const [x, y] of behind) { // the nearest the outline comes to each, half way along the back of the body
      const p = CRAG_SURFACE.onto([x, y, -1.4], [x > 0.7 ? 1 : 0.7, x > 0.7 ? 0 : 0.7, 0]);
      expect(Math.hypot(p[0] - x, p[1] - y), `${x} at ${y}`).toBeLessThan(NEAR);
    }
    for (const [y, z] of [[1.948, -1.6], [1.932, -0.55], [1.897, -0.24], [1.867, -0.03], [1.837, 0.19], [1.828, 0.25], [1.772, 0.3]]) expect(Math.abs(CRAG_SURFACE.top(0, z) - y), `the roof at ${z}`).toBeLessThan(NEAR);
  });

  it('has its door, windows and lamps where they are on the real one', () => {
    const P = cragPanels();
    const [y, z] = corners(P.door, [1, 2]);
    expect(Math.abs(y[0] - 0.567)).toBeLessThan(NEAR);
    expect(Math.abs(y[1] - 1.712)).toBeLessThan(NEAR);
    expect(Math.abs(z[0] + 0.386)).toBeLessThan(NEAR);
    expect(Math.abs(z[1] - 0.4975)).toBeLessThan(NEAR);
    const [gx, gy] = corners(P.screenGlass);
    expect(Math.abs(gx[1] - 0.698)).toBeLessThan(NEAR);
    expect(Math.abs(gy[0] - 1.393)).toBeLessThan(NEAR);
    expect(Math.abs(gy[1] - 1.755)).toBeLessThan(NEAR);
    for (const [name, [x, h]] of Object.entries({ head: [0.528, 0.879], indicator: [0.686, 0.962], side: [0.684, 0.815], tail: [0.773, 1.087], rearIndicator: [0.772, 0.761] })) {
      expect(Math.hypot(CRAG_LAMPS[name][0] - x, CRAG_LAMPS[name][1] - h), name).toBeLessThan(NEAR);
    }
  });

  it('has the published size: 3883 mm long with the spare, 1790 wide over its arches, 1963 high, 2360 between the axles and 1486 across the wheels', () => {
    const box = new THREE.Box3();
    const over = new THREE.Box3(); // without the mirrors
    model.traverse((o) => {
      if (!o.isMesh || !o.visible || /^headlight/.test(o.name)) return;
      for (let q = o; q; q = q.parent) if (/^(mirror|towHitch|wheel_)/.test(q.name)) return;
      over.expandByObject(o);
    });
    box.copy(over);
    const spare = new THREE.Box3().setFromObject(model.getObjectByName('backDoor'));
    expect(Math.abs(box.max.z - spare.min.z - 3.883)).toBeLessThan(NEAR); // bumper to spare
    const [x] = corners(cragPanels().flares);
    expect(Math.abs(x[1] * 2 - 1.79)).toBeLessThan(NEAR);
    expect(Math.abs(CRAG_SURFACE.top(0, -1) - 1.963)).toBeLessThan(NEAR);
    expect(DEF_WHEELBASE).toBeCloseTo(2.36, 3);
    expect(DEF_TRACK).toBeCloseTo(1.486, 3);
    expect(DEF_FRONT.bumper).toBeLessThan(box.max.z);
  });

  it('has nothing of its inside poking out through its body', () => {
    const v = new THREE.Vector3();
    const out = new Set();
    const inside = /^(dash|belt|stowed|worn|seat|steering|handlebars|radio|glovebox|pedal|gear|transfer|diffLock|park|rocker|bedProxy)/;
    model.traverse((o) => {
      if (!o.isMesh) return;
      const named = [];
      for (let q = o; q; q = q.parent) named.push(q.name);
      const soft = [model.userData.seatMaterial, ...model.userData.cleanMaterials].includes(o.material);
      if (named.some((n) => /^(door|backDoor|engineBay|bonnet)/.test(n)) || !(soft || named.some((n) => inside.test(n)))) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (v.y > 0.62 && v.z < 1.6 && CRAG_SURFACE.f(Math.abs(v.x), v.y, v.z) > 0.001) out.add(`${named.filter(Boolean)[0]} ${o.material.color.getHexString()} at ${[v.x, v.y, v.z].map((c) => c.toFixed(2))}`);
      }
    });
    expect([...out].slice(0, 12)).toEqual([]);
  });

  it('has no more triangles, going by on the lane, than the model before it had (52,742), and none of what nobody sees: the belts, the levers, the switches and the pedals', () => {
    const drawn = (m) => {
      let n = 0;
      m.traverse((o) => {
        if (!o.isMesh) return;
        for (let p = o; p; p = p.parent) if (!p.visible) return;
        n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      });
      return n;
    };
    const van = buildCragModel({ passing: true });
    expect(drawn(van)).toBeLessThanOrEqual(52742);
    for (const name of ['belt_driver', 'belt_rearLeft', 'gearLever', 'parkBrakeLever', 'radio']) expect(van.getObjectByName(name), name).toBeFalsy();
    const visitor = buildCragModel({ passing: 'visits' }); // the post's and the tuner's, whose drivers get out beside you
    expect(drawn(visitor)).toBeLessThanOrEqual(52742);
    for (const name of ['gearLever', 'parkBrakeLever']) expect(visitor.getObjectByName(name), name).toBeTruthy();
    for (const m of [van, visitor]) for (const name of ['handlebars', 'riderAnchor', 'doorLeft', 'doorRight', 'backDoor', 'towHitch', 'exhaustTip']) expect(m.getObjectByName(name), name).toBeTruthy();
  });

  it('has a roof whose back corners never stand up above it', () => {
    for (const x of [0.5, 0.6, 0.64, 0.67]) {
      const heights = [-1.45, -1.55, -1.65, -1.7, -1.74, -1.77].map((z) => CRAG_SURFACE.onto([x, 2.2, z], [0, -1, 0])[1]);
      for (let i = 1; i < heights.length; i++) expect(heights[i], `x ${x}, ${i}`).toBeLessThanOrEqual(heights[i - 1] + 0.002);
    }
  });
});
