import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The pig of the farm animals kit (#1398): her size, her parts and draw calls, that she stands on her feet, roots with her snout to the
// ground, lifts her head and turns it to look at you, has her ears over her eyes, walks in short diagonal steps and swishes her tail. How
// she looks is shot piece by piece on the bench (looks.md); this holds what a shot can't measure.

let kit;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  kit = await import('../src/world/kits/pig.ts');
});

const state = (s) => ({ mode: 'walk', t: 0, phase: 0, pace: 0, look: 0, looking: false, ...s });
const posed = (s) => {
  const pig = kit.pigModel();
  kit.posePig(pig, kit.pigPose(state(s)));
  pig.group.updateMatrixWorld(true);
  return pig;
};
const meshes = (pig, name) => {
  const out = [];
  pig.group.traverse((o) => o instanceof THREE.Mesh && (!name || o.name === name) && out.push(o));
  return out;
};
const box = (objects) => {
  const b = new THREE.Box3();
  for (const o of objects) b.expandByObject(o, true);
  return b;
};

describe('the pig (#1398)', () => {
  it('is nine meshes in one material, under 10,000 triangles', () => {
    const pig = posed({});
    const all = meshes(pig);
    expect(all).toHaveLength(9);
    expect(new Set(all.map((m) => m.material)).size).toBe(1);
    const triangles = all.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(triangles).toBeLessThan(10000);
  });

  it('is a sow\'s size: about 1.5 m from snout to rump, 0.8 m to the top of her back, her belly about 0.3 m off the ground', () => {
    const pig = posed({});
    const all = box(meshes(pig).filter((m) => m.name !== 'pig tail'));
    expect(all.max.z - all.min.z).toBeGreaterThan(1.4);
    expect(all.max.z - all.min.z).toBeLessThan(1.6);
    const body = box(meshes(pig, 'pig body'));
    expect(body.max.y).toBeGreaterThan(0.76);
    expect(body.max.y).toBeLessThan(0.86);
    expect(body.min.y).toBeGreaterThan(0.24);
    expect(body.min.y).toBeLessThan(0.34);
    expect(body.max.x - body.min.x).toBeGreaterThan(0.45);
    expect(body.max.x - body.min.x).toBeLessThan(0.6);
  });

  it('stands with every trotter on the ground', () => {
    for (const leg of meshes(posed({}), 'pig leg')) {
      const low = box([leg]).min.y;
      expect(low).toBeGreaterThan(-0.005);
      expect(low).toBeLessThan(0.01);
    }
  });

  it('roots with her snout down at the ground, in front of her, and lifts her head to look at you, turned your way', () => {
    const root = box(meshes(posed({ mode: 'root' }), 'pig head'));
    expect(root.min.y).toBeGreaterThan(-0.01);
    expect(root.min.y).toBeLessThan(0.05);
    expect(root.max.z).toBeGreaterThan(0.62); // in front of her body's front
    const stand = posed({});
    const look = posed({ look: 0.5, looking: true });
    const nose = new THREE.Vector3(0, 0, 0.38).applyMatrix4(look.head.matrixWorld); // the middle of her snout's disc
    expect(nose.y).toBeGreaterThan(new THREE.Vector3(0, 0, 0.38).applyMatrix4(stand.head.matrixWorld).y + 0.05);
    expect(nose.x).toBeGreaterThan(0.1); // toward +x, where a look of +0.5 turns her
  });

  it('never puts her head or her body through the ground, whatever she is doing', () => {
    for (const s of [{}, { mode: 'root' }, { mode: 'rest' }, { mode: 'rest', looking: true, look: 0.6 }, { pace: 0.7, t: 0.3 }]) {
      for (let t = 0; t < 2; t += 0.25) {
        const pig = posed({ ...s, t: (s.t ?? 0) + t });
        expect(box(meshes(pig, 'pig head')).min.y, JSON.stringify(s)).toBeGreaterThan(-0.01);
        expect(box(meshes(pig, 'pig body')).min.y, JSON.stringify(s)).toBeGreaterThan(-0.01);
        for (const leg of meshes(pig, 'pig leg')) expect(box([leg]).min.y, JSON.stringify(s)).toBeGreaterThan(-0.01);
      }
    }
  });

  it('lies down flat on her side, as a sow sleeps, her legs out', () => {
    const lying = posed({ mode: 'rest' });
    const body = box(meshes(lying, 'pig body'));
    expect(body.min.y).toBeLessThan(0.05);
    for (const leg of meshes(lying, 'pig leg')) expect(box([leg]).max.y).toBeLessThan(body.max.y);
  });

  it('has her ears outside her head with only their roots in it, standing, rooting and looking at you', () => {
    // Round 10 made her head fuller and its top grew over the ears' roots: buried, they still lay across the ray the test above casts, but
    // only their tips showed. A point is inside her head if a ray straight up from it crosses her head's skin an odd number of times.
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    for (const s of [{}, { mode: 'root' }, { looking: true, look: 0.4 }]) {
      const pig = posed(s);
      const skin = meshes(pig, 'pig head')[0];
      const solid = new THREE.Mesh(skin.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      solid.matrixWorld.copy(skin.matrixWorld);
      solid.matrixAutoUpdate = false;
      const ray = new THREE.Raycaster();
      const inside = (at) => {
        ray.set(at, up);
        return ray.intersectObject(solid, false).length % 2 === 1;
      };
      for (const ear of meshes(pig, 'pig ear')) {
        const pos = ear.geometry.getAttribute('position');
        let buried = 0;
        for (let i = 0; i < pos.count; i++) if (inside(p.fromBufferAttribute(pos, i).applyMatrix4(ear.matrixWorld))) buried++;
        expect(buried / pos.count, `ear buried in ${JSON.stringify(s)}`).toBeLessThan(0.2);
        expect(buried, `ear's root in her head in ${JSON.stringify(s)}`).toBeGreaterThan(0); // no sky under its root
      }
    }
  });

  it('has her ears hanging forward over her eyes: from in front, an ear is in the way of each eye', () => {
    const pig = posed({});
    const ears = meshes(pig, 'pig ear');
    const head = pig.head;
    for (const side of [-1, 1]) {
      const eye = new THREE.Vector3(side * kit.PIG.eye[0], kit.PIG.eye[1], kit.PIG.eye[2]).applyMatrix4(head.matrixWorld);
      for (const from of [new THREE.Vector3(side * 0.3, eye.y + 0.3, 1.6), new THREE.Vector3(0, eye.y + 0.1, 1.8)]) {
        const ray = new THREE.Raycaster(from, eye.clone().sub(from).normalize(), 0, from.distanceTo(eye));
        expect(ray.intersectObjects(ears, false).length, `eye ${side} from ${from.toArray()}`).toBeGreaterThan(0);
      }
    }
  });

  it('flops her ears further forward as she roots than when she looks up at you', () => {
    const root = kit.pigPose(state({ mode: 'root' }));
    const look = kit.pigPose(state({ looking: true, look: 0.3 }));
    expect(root.earFlop[0]).toBeGreaterThan(look.earFlop[0] + 0.2);
    const walk = [0, 0.1, 0.2].map((t) => kit.pigPose(state({ pace: 0.7, t })).earFlop[0]);
    expect(new Set(walk).size).toBe(3); // bouncing as she walks
  });

  it('walks in short steps, a fore leg with the hind leg on the other side', () => {
    let most = 0;
    for (let t = 0; t < 1; t += 0.02) {
      const p = kit.pigPose(state({ pace: 0.7, t }));
      const [fl, fr, hl, hr] = p.legSwing;
      expect(fl).toBeCloseTo(hr, 9);
      expect(fr).toBeCloseTo(hl, 9);
      expect(fl).toBeCloseTo(-fr, 9);
      most = Math.max(most, Math.abs(fl));
    }
    expect(most).toBeGreaterThan(0.15);
    expect(most).toBeLessThan(0.35);
  });

  it('swishes her tail', () => {
    const wags = Array.from({ length: 40 }, (_, i) => kit.pigPose(state({ t: i * 0.1 })).tailWag);
    expect(Math.max(...wags)).toBeGreaterThan(0.2);
    expect(Math.min(...wags)).toBeLessThan(-0.2);
  });
});

describe('the pig\'s skin faces out (#1398)', () => {
  // Her body, head and legs are turned (lathe, limb) rather than made by three.js: wound the wrong way, each part's near side was culled and
  // the inside of its far side drawn, so her legs' tops showed through her flank for five rounds on the bench.
  const outward = (mesh, middle) => {
    const pos = mesh.geometry.getAttribute('position');
    const normal = mesh.geometry.getAttribute('normal');
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    let out = 0;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      n.fromBufferAttribute(normal, i);
      if (n.dot(p.sub(middle(p.clone()))) > 0) out++;
    }
    return out / pos.count;
  };
  it('faces every turned part outward', () => {
    const pig = posed({});
    expect(outward(meshes(pig, 'pig body')[0], (p) => new THREE.Vector3(0, 0.55, p.z))).toBeGreaterThan(0.95);
    expect(outward(meshes(pig, 'pig head')[0], (p) => new THREE.Vector3(0, 0, p.z))).toBeGreaterThan(0.9);
    expect(outward(meshes(pig, 'pig leg')[0], (p) => new THREE.Vector3(0, p.y, 0.01))).toBeGreaterThan(0.75); // its toes, ahead of the leg, count against it
  });
});
