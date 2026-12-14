import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// Each loose helmet is built once, ahead, and only moved after (#1831): building it the first time she put it down was a frame of play's build.
const built = vi.hoisted(() => ({ n: 0 }));
vi.mock('../src/npc/helmetModel.js', async (orig) => {
  const real = await orig();
  return { ...real, buildHelmet: (...a) => (built.n++, real.buildHelmet(...a)) };
});
const { HelmetView } = await import('../src/npc/helmetView.js');

describe('the loose helmets (#1831)', () => {
  it('are made ahead, hidden in the scene, and putting one down or picking it up builds nothing', () => {
    const scene = new THREE.Scene();
    const view = new HelmetView(scene, () => 0);
    const amy = view.looseFor('amy');
    expect(built.n).toBe(1);
    expect(amy.visible).toBe(false);
    expect(amy.parent).toBe(scene); // in the scene, so its programs are prepared behind the card
    expect(view.looseFor('amy')).toBe(amy);

    const seat = new THREE.Group();
    view.setLoose('amy', { parent: seat, local: new THREE.Vector3(0, 0.1, 0), yaw: 0 });
    view.setLoose('amy', { x: 3, z: 4 });
    view.setLoose('amy', null);
    expect(built.n).toBe(1);
    expect(amy.visible).toBe(false);
  });
});
