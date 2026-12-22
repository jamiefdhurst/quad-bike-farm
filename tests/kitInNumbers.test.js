import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { placeInNumbers, farSwapsIn } from '../src/world/kits/inNumbers.ts';
import { tileInstances } from '../src/world/tiles.ts';
import { COVER_TILE, MODEL_TILE, DrawDistance } from '../src/world/tiledInstances.ts';
import { FarDetail } from '../src/world/farDetail.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { pieceCost } from './helpers/worldModels.js';

// A kit's piece placed in numbers through the kit (#2029, src/world/kits/inNumbers.ts): drawn as instances a tile at a time, and swapped for the plain
// far version it carries beyond `pieceFullDistance`.

const at = (x, z) => new THREE.Matrix4().makeTranslation(x, 0, z);
/** A hundred places in a line 0 to 198 m along x, so they fall in several tiles of either size. */
const hundred = () => Array.from({ length: 100 }, (_, i) => at(i * 2, 3));
/** A post of two meshes, a shaft and a cap on it, as a model. */
function post() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), new THREE.MeshStandardMaterial()));
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), new THREE.MeshStandardMaterial());
  cap.position.y = 0.62;
  g.add(cap);
  return g;
}
const tilesOf = (matrices, size) => tileInstances(matrices.map((m) => ({ x: m.elements[12], z: m.elements[14] })), size).length;

describe('a piece placed in numbers', () => {
  it('draws a hundred of a model of two meshes as one draw call a tile for each mesh, every one of them placed', () => {
    const matrices = hundred();
    const group = placeInNumbers(post(), matrices);
    const tiles = tilesOf(matrices, MODEL_TILE);
    expect(tiles).toBeGreaterThan(1);
    expect(pieceCost(group).drawCalls).toBe(2 * tiles);
    expect(group.children.every((m) => m.isInstancedMesh)).toBe(true);
    expect(group.children.reduce((n, m) => n + m.count, 0)).toBe(2 * 100);
    // The hundredth costs nothing: ninety-nine in the same tiles is the same number of calls.
    expect(pieceCost(placeInNumbers(post(), matrices.slice(0, 99))).drawCalls).toBe(2 * tiles);
  });

  it('draws a piece of one mesh the same way, in the ground cover\'s smaller tiles, with a colour each', () => {
    const matrices = hundred();
    const colors = matrices.map((_, i) => new THREE.Color(i / 100, 0.5, 0.5));
    const group = placeInNumbers({ geometry: new THREE.BoxGeometry(0.2, 0.2, 0.2), material: new THREE.MeshStandardMaterial({ vertexColors: true }) }, matrices, { colors, name: 'stones' });
    expect(group.name).toBe('stones');
    expect(pieceCost(group).drawCalls).toBe(tilesOf(matrices, COVER_TILE));
    expect(group.children.every((m) => m.instanceColor)).toBe(true);
  });

  it('puts each copy where its matrix says, and each mesh of a model where it sits in the model', () => {
    const group = placeInNumbers(post(), [at(5, 7)]);
    const cap = new THREE.Matrix4();
    const [shaft, top] = group.children;
    shaft.getMatrixAt(0, cap);
    expect([cap.elements[12], cap.elements[13], cap.elements[14]]).toEqual([5, 0, 7]);
    top.getMatrixAt(0, cap);
    expect([cap.elements[12], cap.elements[14]]).toEqual([5, 7]);
    expect(cap.elements[13]).toBeCloseTo(0.62, 6);
  });
});

describe('a piece with a far version', () => {
  const near = { geometry: new THREE.IcosahedronGeometry(0.3, 3), material: new THREE.MeshStandardMaterial() };
  const far = { geometry: new THREE.IcosahedronGeometry(0.3, 0), material: new THREE.MeshStandardMaterial() };
  /** Twenty stones in one 30 m tile round (10, 10), with their far version, in a scene the far detail looks after. */
  function stand() {
    const matrices = Array.from({ length: 20 }, (_, i) => at(5 + (i % 5) * 2, 5 + Math.floor(i / 5) * 2));
    const group = placeInNumbers(near, matrices, { far, name: 'testStones' });
    const scene = new THREE.Scene();
    scene.add(group);
    const fd = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS, pieceFullDistance: 60 });
    fd.pieceSwaps = farSwapsIn(scene);
    return { group, fd };
  }
  /** The triangles drawn of each version: the near stone has 320 a copy, the far one 20. */
  const drawn = (group) => pieceCost(group).triangles;

  it('is drawn as the piece near and as its far version far off, in turn, as you come and go', () => {
    const { group, fd } = stand();
    expect(fd.pieceSwaps.length).toBe(1);
    fd.update({ x: 10, z: 10 }, 0, true);
    expect(drawn(group)).toBe(20 * 320);
    fd.update({ x: 400, z: 10 }, 0, true);
    expect(drawn(group)).toBe(20 * 20);
    fd.update({ x: 30, z: 10 }, 0, true);
    expect(drawn(group)).toBe(20 * 320);
  });

  it('is drawn far off in the far batches, a big tile at a time, as the far oaks are', () => {
    const { group, fd } = stand();
    fd.batchFar({ x: 400, z: 10 });
    fd.update({ x: 400, z: 10 }, 0, true);
    expect(drawn(group)).toBe(20 * 20);
    expect(pieceCost(group).drawCalls).toBe(1);
    fd.update({ x: 10, z: 10 }, 0, true);
    expect(drawn(group)).toBe(20 * 320);
  });

  it('is always the piece with the distance at 0', () => {
    const { group, fd } = stand();
    fd.params.pieceFullDistance = 0;
    fd.update({ x: 4000, z: 10 }, 0, true);
    expect(drawn(group)).toBe(20 * 320);
  });

  it('is the piece at every distance until the far detail has found it, never both at once', () => {
    const group = placeInNumbers(near, [at(5, 5), at(7, 7)], { far });
    expect(drawn(group)).toBe(2 * 320);
  });

  it('shares its tiles with the piece by where each copy stands, whatever the offsets of their meshes', () => {
    const model = post();
    model.children[1].position.x = 5; // the cap stands 5 m off the post's origin, so near a tile's edge it lands in the next tile
    const matrices = [at(58, 3), at(118, 3), at(30, 3)];
    const group = placeInNumbers(model, matrices, { far });
    const keys = (g) => new Set(g.children.map((m) => m.userData.tile.key));
    const [nearTiles, farTiles] = group.children;
    expect([...keys(nearTiles)].sort()).toEqual([...keys(farTiles)].sort());
    expect(keys(nearTiles).size).toBe(tilesOf(matrices, MODEL_TILE));
  });

  it('is never handed to the draw distance, which would hide it rather than draw it plainly', () => {
    const { group } = stand();
    expect(() => new DrawDistance({}).add(group, 'roughDistance')).toThrow(TypeError);
  });
});
