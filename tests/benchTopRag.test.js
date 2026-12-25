import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { barnLocal, placeInBarn } from '../src/world/barn.ts';
import { buildBenchTop, BENCH_RAG } from '../src/workshop/benchTopModel.ts';
import { buildBoosterModel } from '../src/items/boosterPack.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The jump starter stood on the bench top's rag (#2238, found in #2227's shot in place): each is laid where the game lays it, the bench top as
// the tool board lays it (workshop/toolBoard.ts) and the pack where the power host puts it down (items/powerHost.ts), and neither's drawn points
// may fall within the other's footprint.

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
});

/** Every drawn point of `root`, in the world. */
function points(root) {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
  });
  return out;
}

/** How many of `pts` fall over the footprint `box` (its x and z, in `frame`'s own space). */
function over(pts, frame, box) {
  const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  return pts.filter((v) => {
    const l = v.clone().applyMatrix4(inv);
    return l.x > box.min.x && l.x < box.max.x && l.z > box.min.z && l.z < box.max.z;
  }).length;
}

describe('the jump starter and the bench top\'s rag (#2238)', () => {
  it('lie apart on the bench, neither on the other', () => {
    const bench = barnLocal(LAYOUT).bench;
    const top = buildBenchTop(bench.length);
    placeInBarn(LAYOUT, top, bench.x, bench.height, bench.z);
    const rag = top.getObjectByName('rag');
    const pack = buildBoosterModel();
    pack.position.set(LAYOUT.benchPack.x, bench.height, LAYOUT.benchPack.z);
    pack.rotation.y = LAYOUT.benchPack.yaw;
    pack.updateMatrixWorld(true);
    top.updateMatrixWorld(true);
    // The pack's footprint is its drawn box in its own space; the rag's its cloth as laid, BENCH_RAG.
    const own = new THREE.Matrix4().copy(pack.matrixWorld).invert();
    const box = new THREE.Box3().setFromPoints(points(pack).map((v) => v.applyMatrix4(own)));
    const cloth = { min: { x: -BENCH_RAG.w / 2, z: -BENCH_RAG.d / 2 }, max: { x: BENCH_RAG.w / 2, z: BENCH_RAG.d / 2 } };
    expect(over(points(pack), rag, cloth), 'the pack\'s points over the rag').toBe(0);
    expect(over(points(rag), pack, box), 'the rag\'s points under the pack (12 on main before #2238)').toBe(0);
  });
});
