import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { Sky } from '../src/world/sky.js';

// The environment map is baked with a real renderer only in the browser; here the cube camera and the filter are stood in for, and
// what matters is that a second bake makes nothing: the same target, written into again (#1802).
describe('the sky environment map', () => {
  afterEach(() => vi.restoreAllMocks());

  it('re-bakes into the same target and scene on a change of weather', () => {
    const update = vi.spyOn(THREE.CubeCamera.prototype, 'update').mockImplementation(() => {});
    const made = [];
    const fromCubemap = vi.spyOn(THREE.PMREMGenerator.prototype, 'fromCubemap').mockImplementation((texture, target) => {
      if (target) return target;
      const t = new THREE.WebGLRenderTarget(4, 4);
      made.push(t);
      return t;
    });
    const scene = new THREE.Scene();
    const sky = new Sky(scene, { domElement: null });
    const first = scene.environment;
    const env = sky.env;
    sky.params.horizonColor = '#334455';
    sky.update(0, new THREE.Vector3(), { position: new THREE.Vector3() });
    sky.buildEnvironment();
    sky.buildEnvironment();
    expect(made).toHaveLength(1);
    expect(scene.environment).toBe(first);
    expect(sky.env).toBe(env);
    expect(update).toHaveBeenCalledTimes(3);
    expect(fromCubemap.mock.calls[1][1]).toBe(env.target);
    expect(fromCubemap.mock.calls[2][0]).toBe(env.cube.texture);
  });
});
