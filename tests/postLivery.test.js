import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { REAL_NAMES } from '../src/vehicle/detail/decals.ts';

// The post's made-up logo on Bev's Crag (#1505): on both front doors, facing out, swinging with them, only on the post's Crag, and nobody's real name.

let view;
let livery;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  view = await import('../src/vehicle/vehicleBodies.ts');
  livery = await import('../src/vehicle/postLivery.ts');
});

const logos = (o) => {
  const out = [];
  o.traverse((m) => { if (m.name === 'postLogo') out.push(m); });
  return out;
};

describe('the post\'s logo (#1505)', () => {
  it('is on both front doors of the post\'s Crag, facing out of each side, and on its doors so it swings with them', async () => {
    const { VISITOR_KINDS } = await import('../src/world/traffic.ts');
    expect(VISITOR_KINDS.post.model).toBe('postCrag');
    const { object } = view.buildVehicleBody('postCrag', 0xc8102e, 'G342 TVR');
    object.updateMatrixWorld(true);
    const found = logos(object);
    expect(found.map((m) => m.parent.name).sort()).toEqual(['doorLeft', 'doorRight']);
    for (const m of found) {
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(m.getWorldQuaternion(new THREE.Quaternion()));
      const at = m.getWorldPosition(new THREE.Vector3());
      expect(Math.sign(normal.x)).toBe(Math.sign(at.x)); // facing out of its own side
      expect(Math.abs(normal.x)).toBeGreaterThan(0.99);
      expect(m.material.map, 'its drawn logo').toBeTruthy();
    }
  });

  it('is not on the farm\'s own Crag', () => {
    expect(logos(view.buildVehicleBody('crag', 0x2c4a36).object)).toHaveLength(0);
  });

  it('names a made-up post service, nobody\'s real one', () => {
    const words = JSON.parse(readFileSync(new URL('../tools/realMakes.json', import.meta.url), 'utf8'));
    const text = `${livery.POST_NAME} ${livery.POST_LINE}`.toLowerCase();
    for (const w of [...REAL_NAMES, ...words.words, ...words.makes.map((m) => m.word.toLowerCase()), 'royal mail', 'royal']) expect(text, w).not.toMatch(new RegExp(`\\b${w}\\b`));
  });
});
