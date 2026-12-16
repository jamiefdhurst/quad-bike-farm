import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { buildQuadLook } from '../src/vehicle/quad.ts';

// The frost's grain is on every seat from the build, at no strength, so the first frosty morning gives the seat no new program (#1805).

afterEach(() => vi.unstubAllGlobals());

describe("the seat's frost grain (#1805)", () => {
  it('is on the seat from the build at no strength', () => {
    const ctx = { fillRect: () => {}, set fillStyle(v) {} };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
    const seat = new THREE.MeshStandardMaterial();
    const build = () => {
      const m = new THREE.Group();
      const body = new THREE.Group();
      body.name = 'bodyRoot';
      m.add(body);
      m.userData.seatMaterial = seat;
      return m;
    };
    buildQuadLook({ build, tractor: true }); // a model of its own: no spotlamps, bodges or plastics to fit
    expect(seat.bumpMap).toBeTruthy();
    expect(seat.bumpScale).toBe(0);
  });
});
