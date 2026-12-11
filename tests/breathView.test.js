import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';

let BreathView;
beforeAll(async () => {
  globalThis.window ??= { innerHeight: 700 };
  ({ BreathView } = await import('../src/effects/breathView.js'));
});

/** Your breath's first puff, in the camera's own frame, with the camera pitched `pitch` radians (down is negative). */
function yourPuff(pitch) {
  const camera = new THREE.PerspectiveCamera(75, 1.5, 0.05, 1000);
  camera.position.set(3, 1.7, -2);
  camera.rotation.set(pitch, 0.8, 0, 'YXZ');
  camera.updateMatrixWorld(true);
  const view = new BreathView({ scene: new THREE.Scene(), world: { heightAt: () => -10, groundHeightAt: () => -10 }, renderer: { getPixelRatio: () => 1 }, camera });
  view.step(1 / 60, { girls: [], camera, you: { speed: 0, onFoot: true }, wind: { x: 0, z: 0 }, temperature: -3 });
  const i = (view.smoke.next + 599) % 600;
  expect(view.smoke.life[i]).toBeGreaterThan(0);
  return camera.worldToLocal(new THREE.Vector3(...view.smoke.pos.slice(i * 3, i * 3 + 3)));
}

describe('your breath in the cold (#181)', () => {
  it('starts at the bottom edge of the view whether you look level, down or up', () => {
    for (const pitch of [0, -Math.PI / 4, -1.3, 0.6]) {
      const at = yourPuff(pitch);
      expect(Math.abs(at.y + 0.16)).toBeLessThan(0.03); // (one frame of drift)
      expect(Math.abs(at.z + 0.22)).toBeLessThan(0.03);
      expect(Math.abs(at.x)).toBeLessThan(0.03);
    }
  });
});
