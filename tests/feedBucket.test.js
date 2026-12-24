import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { FeedBucket, FeedBin, DEFAULT_FEED_BUCKET_PARAMS, FEED_BUCKET_PARAM_RANGES, innerRadius } from '../src/items/feedBucket.ts';

const scene = new THREE.Scene();
const world = { heightAt: () => 0.5 };
// The bucket's galvanised texture is drawn on a canvas, made once with the first bucket and shared, so the stub is in place before any is built.
beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
afterAll(() => vi.unstubAllGlobals());

describe('the feed bucket', () => {
  it('every tunable has a range', () => {
    expect(Object.keys(FEED_BUCKET_PARAM_RANGES).sort()).toEqual(Object.keys(DEFAULT_FEED_BUCKET_PARAMS).sort());
  });

  it('starts empty on the ground and fills in fillSeconds', () => {
    const b = new FeedBucket({ scene, world, position: { x: 1, z: 2 }, yaw: 0.3 });
    expect(b.empty).toBe(true);
    expect(b.held).toBe(false);
    expect(b.model.position.y).toBeCloseTo(0.505, 3);
    for (let t = 0; t < DEFAULT_FEED_BUCKET_PARAMS.fillSeconds + 0.2; t += 0.1) b.fill(0.1);
    expect(b.full).toBe(true);
    expect(b.fill(0.1)).toBe(false);
  });

  it('shows the feed rise with the level, and nothing when empty', () => {
    const b = new FeedBucket({ scene, world, position: { x: 0, z: 0 } });
    expect(b.level.visible).toBe(false);
    b.setFeed(0.5);
    const half = b.level.position.y;
    b.setFeed(1);
    expect(b.level.visible).toBe(true);
    expect(b.level.position.y).toBeGreaterThan(half);
    b.use(2);
    expect(b.feed).toBe(0);
  });

  it('is carried by the camera and put down where it is told', () => {
    const b = new FeedBucket({ scene, world, position: { x: 0, z: 0 } });
    const camera = new THREE.PerspectiveCamera();
    b.pickUp(camera);
    expect(b.held).toBe(true);
    expect(b.model.parent).toBe(camera);
    b.putDown({ x: 4, z: 5 }, 1);
    expect(b.held).toBe(false);
    expect(b.model.parent).toBe(scene);
    expect(b.model.position.x).toBe(4);
  });

  it('tips forward in your hands pouring into the pig\'s trough, and comes back upright once you let go (#1399)', () => {
    const b = new FeedBucket({ scene, world, position: { x: 0, z: 0 } });
    const camera = new THREE.PerspectiveCamera();
    b.pickUp(camera);
    const upright = b.model.rotation.x;
    for (let i = 0; i < 5; i++) {
      b.pour(0.1);
      b.settle(0.1);
    }
    expect(b.model.rotation.x).toBeLessThan(upright - 1); // well over, the feed going in
    for (let i = 0; i < 20; i++) b.settle(0.1);
    expect(b.model.rotation.x).toBeCloseTo(upright, 5);
    b.pour(0.1);
    b.putDown({ x: 0, z: 0 }, 0);
    expect(b.model.rotation.x).toBe(0); // on the ground, stood upright
    expect(b.tip).toBe(0);
  });

  it('has a bin with something to look at', () => {
    const bin = new FeedBin({ scene, world, position: { x: 3, z: 3 } });
    expect(bin.proxy.parent).toBe(bin.model);
  });
});

describe('the feed bucket\'s inside (#1396)', () => {
  const meshes = (root) => {
    const out = [];
    root.traverse((o) => o instanceof THREE.Mesh && out.push(o));
    return out;
  };
  const bucket = () => new FeedBucket({ scene, world: { heightAt: () => 0, groundAt: () => 0 }, position: { x: 0, y: 0, z: 0 } });

  it('has an inside: a wall that faces in, textured as the outside is, down to a floor', () => {
    const b = bucket();
    const parts = meshes(b.model).filter((m) => m.material.visible !== false);
    const wall = parts.find((m) => {
      const n = m.geometry.getAttribute('normal');
      const p = m.geometry.getAttribute('position');
      return m.geometry.type === 'CylinderGeometry' && n.getX(0) * p.getX(0) + n.getZ(0) * p.getZ(0) < 0;
    });
    expect(wall).toBeDefined();
    expect(wall.material.map).toBeTruthy();
    // its triangles wound to face in, so they are drawn from inside and culled from out
    const p = wall.geometry.getAttribute('position');
    const i = wall.geometry.getIndex();
    const [a, bb, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i.getX(k)));
    const face = new THREE.Vector3().subVectors(bb, a).cross(new THREE.Vector3().subVectors(c, a));
    expect(face.x * a.x + face.z * a.z).toBeLessThan(0);
    const box = new THREE.Box3().setFromBufferAttribute(p);
    expect(box.min.y).toBeCloseTo(0.01, 6); // down to the floor, which is the bottom's top
    expect(parts.some((m) => m.geometry.type === 'CylinderGeometry' && m.geometry.parameters.openEnded === false && m.position.y + m.geometry.parameters.height / 2 === 0.01)).toBe(true);
  });

  it('shows its feed only with some in it, out to the wall wherever it lies', () => {
    const b = bucket();
    expect(b.level.visible).toBe(false);
    expect(b.level.material.name).toBe('feed');
    for (const f of [0.1, 0.5, 1]) {
      b.setFeed(f);
      expect(b.level.visible).toBe(true);
      expect(b.level.scale.x).toBeCloseTo(innerRadius(b.level.position.y), 6);
    }
  });
});
