import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { addDetailLayer } from '../src/world/terrain.ts';
import { DRY_ROUGHNESS, SOAKED_ROUGHNESS, WET_TURF, WET_TURF_GLARE, WET_TURF_ROUGHNESS } from '../src/world/wetGround.ts';

// How much of the sun flat ground throws at your eye, by three.js's own sums (BRDF_GGX): `sun` and `eye` degrees up, the sun ahead of you.
const glare = (roughness, glancing, sun, eye) => {
  const [s, e] = [sun, eye].map(THREE.MathUtils.degToRad);
  const l = new THREE.Vector3(Math.cos(s), Math.sin(s), 0);
  const v = new THREE.Vector3(-Math.cos(e), Math.sin(e), 0);
  const h = l.clone().add(v).normalize();
  const a2 = roughness ** 4;
  const [nl, nv, nh, vh] = [l.y, v.y, h.y, v.dot(h)];
  const fresnel = 0.04 + (glancing - 0.04) * 2 ** ((-5.55473 * vh - 6.98316) * vh);
  const seen = 0.5 / (nl * Math.sqrt(a2 + (1 - a2) * nv * nv) + nv * Math.sqrt(a2 + (1 - a2) * nl * nl));
  return (fresnel * seen * nl * a2) / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2);
};

describe('wet grass and earth in the light', () => {
  it('throws back no more of a low sun ahead of you than dry ground does', () => {
    for (const sun of [4, 8, 12, 15]) {
      for (const eye of [2, 5, 10, 20]) {
        expect(glare(WET_TURF.roughness, WET_TURF.glancing, sun, eye), `sun ${sun}, eye ${eye}`).toBeLessThanOrEqual(glare(DRY_ROUGHNESS, 1, sun, eye) * 1.02);
      }
    }
    expect(glare(SOAKED_ROUGHNESS, 1, 8, 5)).toBeGreaterThan(glare(DRY_ROUGHNESS, 1, 8, 5) * 3); // the shine it had, that turned it white
  });

  it('is still a little glossier than dry ground with the sun high', () => {
    expect(glare(WET_TURF.roughness, WET_TURF.glancing, 60, 60)).toBeGreaterThan(glare(DRY_ROUGHNESS, 1, 60, 60) * 1.2);
  });

  it('is how the ground is drawn: both lines are in its shader, after what they read is worked out', () => {
    const material = new THREE.MeshStandardMaterial();
    const any = new Proxy({}, { get: () => ({}) });
    addDetailLayer(material, new Proxy({}, { get: () => any }), any);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader, null);
    const src = shader.fragmentShader;
    const [rough, glare] = [src.indexOf(WET_TURF_ROUGHNESS), src.indexOf(WET_TURF_GLARE)];
    expect(rough).toBeGreaterThan(-1);
    expect(glare).toBeGreaterThan(rough);
    for (const read of ['float wornBog', 'float roadHere', 'float frostAmt', 'float snowAmt']) {
      expect(src.indexOf(read), read).toBeGreaterThan(-1);
      expect(src.indexOf(read), read).toBeLessThan(rough);
    }
  });

  it('leaves the tarmac and the bogs the shine they have, and the frost and snow', () => {
    expect(WET_TURF_ROUGHNESS).toContain('1.0 - max(wornBog, roadHere)');
    expect(WET_TURF_GLARE).toMatch(/specularF90 \*=.*turfHere \* \(1\.0 - frostAmt\) \* \(1\.0 - snowAmt\)/);
  });
});
