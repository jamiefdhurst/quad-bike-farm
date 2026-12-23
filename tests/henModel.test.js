import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The hen of the farm animals kit (#1397): her size, that she stands on her feet, that she pecks the ground, that her head is held and jerked
// as she walks and that her legs step in turn. How she looks is shot piece by piece (looks.md); this holds what a shot can't measure.

let kit;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  kit = await import('../src/world/kits/farmAnimals.ts');
});

const box = (o) => {
  o.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(o, true); // from the points, not a turned box round them
};
const named = (hen, name) => {
  const out = [];
  hen.group.traverse((o) => o instanceof THREE.Mesh && o.name === name && out.push(o));
  return out;
};
/** The lowest and the furthest forward her beak reaches, from the head mesh's points in front of her eyes. */
const beakTip = (hen) => {
  hen.group.updateMatrixWorld(true);
  const head = named(hen, 'hen head')[0];
  const pos = head.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  let low = Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getZ(i) < 0.05) continue; // only the beak's end
    v.fromBufferAttribute(pos, i).applyMatrix4(head.matrixWorld);
    low = Math.min(low, v.y);
  }
  return low;
};

describe('the hen (#1397)', () => {
  it('is each breed in one material of its own, seven parts, and a hen\'s size: about 40 cm to the top of her head', () => {
    const materials = new Set();
    for (const breed of kit.HEN_BREED_NAMES) {
      const hen = kit.henModel(breed);
      kit.poseHen(hen, kit.henPose({ mode: 'walk', t: 0, phase: 0, pace: 0 }));
      const meshes = [];
      hen.group.traverse((o) => o instanceof THREE.Mesh && meshes.push(o));
      expect(meshes).toHaveLength(7);
      expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
      materials.add(meshes[0].material);
      hen.group.updateMatrixWorld(true);
      const b = new THREE.Box3();
      for (const m of meshes) b.union(box(m));
      expect(b.max.y).toBeGreaterThan(0.38);
      expect(b.max.y).toBeLessThan(0.45);
      expect(b.max.z - b.min.z).toBeGreaterThan(0.35); // beak to tail
      expect(b.max.z - b.min.z).toBeLessThan(0.5);
      expect(b.max.x - b.min.x).toBeLessThan(0.26);
    }
    expect(materials.size).toBe(3);
  });

  it('stands on her toes: on the ground and not in it, walking or pecking', () => {
    const hen = kit.henModel('hybrid');
    for (const mode of ['walk', 'peck', 'run']) {
      for (let t = 0; t < 2; t += 0.05) {
        kit.poseHen(hen, kit.henPose({ mode, t, phase: 0.3, pace: mode === 'run' ? 3.6 : 0.5 }));
        hen.group.updateMatrixWorld(true);
        const feet = named(hen, 'hen leg').map((m) => box(m).min.y);
        expect(Math.min(...feet)).toBeGreaterThan(-0.006);
        expect(Math.min(...feet)).toBeLessThan(0.06);
      }
    }
    kit.poseHen(hen, kit.henPose({ mode: 'peck', t: 0, phase: 0, pace: 0 }));
    hen.group.updateMatrixWorld(true);
    for (const m of named(hen, 'hen leg')) expect(box(m).min.y).toBeLessThan(0.004); // standing, both feet flat down
  });

  it('dips her beak to the ground to peck, and lifts it to look between bouts', () => {
    const hen = kit.henModel('sussex');
    let lowest = Infinity;
    let highest = -Infinity;
    for (let t = 0; t < 5; t += 0.01) {
      kit.poseHen(hen, kit.henPose({ mode: 'peck', t, phase: 0, pace: 0 }));
      const y = beakTip(hen);
      lowest = Math.min(lowest, y);
      highest = Math.max(highest, y);
    }
    expect(lowest).toBeLessThan(0.025);
    expect(lowest).toBeGreaterThan(-0.01);
    expect(highest).toBeGreaterThan(0.2);
  });

  it('holds her head and jerks it forward once a step as she walks, and steps her legs in turn', () => {
    const at = (t) => kit.henPose({ mode: 'walk', t, phase: 0, pace: 0.5 });
    const step = 0.1 / 0.5; // a step's time at 0.5 m/s
    // Over most of a step the head goes back against her body (held still while she goes on), then forward fast.
    const back = at(0.02).headForward - at(step * 0.7).headForward;
    const forward = at(step * 0.98).headForward - at(step * 0.8).headForward;
    expect(back).toBeGreaterThan(0.025);
    expect(forward).toBeGreaterThan(0.025);
    const hen = kit.henModel('speckled');
    let lifted = 0;
    for (let t = 0; t < 1; t += 0.03) {
      const p = at(t);
      expect(p.legSwing[0]).toBeCloseTo(-p.legSwing[1], 9);
      kit.poseHen(hen, p);
      hen.group.updateMatrixWorld(true);
      const feet = named(hen, 'hen leg').map((m) => box(m).min.y);
      expect(Math.min(...feet)).toBeLessThan(0.008); // a foot on the ground all the time
      if (Math.max(...feet) > 0.01) lifted++;
    }
    expect(lifted).toBeGreaterThan(10); // and the other lifted to step for much of it
    expect(Math.max(...[0, 0.05, 0.1, 0.15].map((t) => Math.abs(at(t).legSwing[0])))).toBeGreaterThan(0.2);
  });

  it('runs leaning forward with her wings out, and folds them otherwise', () => {
    expect(kit.henPose({ mode: 'run', t: 0.3, phase: 0, pace: 3.6 }).wingOpen).toBeGreaterThan(0);
    expect(kit.henPose({ mode: 'walk', t: 0.3, phase: 0, pace: 0.5 }).wingOpen).toBe(0);
    expect(kit.henPose({ mode: 'peck', t: 0.3, phase: 0, pace: 0 }).wingOpen).toBe(0);
  });
});
