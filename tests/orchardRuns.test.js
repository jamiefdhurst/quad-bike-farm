import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The hens' run, the pig's sty, their ground and the feed bucket as rebuilt by #1396: the run wired in hexagonal netting cut out of its texture (no
// see-through grey), the fences' colliders where they were, the houses where they stood, the ground worn inside, and a bucket you can see into.

const pen = { minX: 486, maxX: 492.5, minZ: 270, maxZ: 277 }; // the layout's (layout.ts, farmAnimals)
const sty = { minX: 500, maxX: 504.5, minZ: 270, maxZ: 275 };
const groundAt = (x, z) => 0.02 * (x - 486) - 0.01 * (z - 270); // a gentle slope, so nothing is right only on the flat

let view;
let colliders;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { FarmAnimalsView } = await import('../src/world/farmAnimalsView.ts');
  colliders = [];
  const desc = (half) => {
    const d = { half, at: null, rot: null };
    d.setTranslation = (x, y, z) => ((d.at = [x, y, z]), d);
    d.setRotation = (q) => ((d.rot = q), d);
    return d;
  };
  const RAPIER = { ColliderDesc: { cuboid: (x, y, z) => desc([x, y, z]) } };
  const physics = { createCollider: (d) => colliders.push(d) };
  const animals = { pen, sty, hens: [], pig: { x: 502, z: 272, heading: 0, mode: 'stand' } };
  view = new FarmAnimalsView({ scene: new THREE.Scene(), animals, groundAt, physics, RAPIER });
});

const meshes = (root) => {
  const out = [];
  root.traverse((o) => o instanceof THREE.Mesh && out.push(o));
  return out;
};

describe('the run and the sty (#1396)', () => {
  it('wires the run in the fencing kit\'s hexagonal netting, alpha-tested, and draws nothing see-through', () => {
    const all = meshes(view.root);
    const netting = all.filter((m) => m.material.name === 'hex netting');
    // one mesh round the run (and none on the sty, which is boarded), and the hen house's vents
    expect(netting.map((m) => m.name || m.parent.name).sort()).toEqual(['henHouse', 'run netting']);
    const m = netting[0].material;
    expect(m.alphaTest).toBeGreaterThan(0);
    expect(m.transparent).toBe(false);
    const decal = (o) => o.material.polygonOffset && !o.material.depthWrite; // the ark's rust streaks, laid on the tin (relicKit.ts)
    expect(all.filter((o) => !decal(o) && (o.material.transparent || o.material.opacity < 1)).map((o) => `${o.name || o.parent.name}: ${o.material.name || o.material.type} ${o.material.opacity}`)).toEqual([]);
  });

  it('hangs the netting from the top rail to 3 cm into the ground, outside the rails all the way round', () => {
    const wire = meshes(view.root).find((m) => m.name === 'run netting');
    const pos = wire.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 2) { // each pair is a foot and a top
      const x = pos.getX(i);
      const z = pos.getZ(i);
      expect(pos.getY(i)).toBeCloseTo(groundAt(x, z) - 0.03, 5);
      expect(pos.getY(i + 1) - groundAt(x, z)).toBeGreaterThan(1.0);
      expect(pos.getY(i + 1) - groundAt(x, z)).toBeLessThan(1.1);
      const outside = Math.max(pen.minX - x, x - pen.maxX, pen.minZ - z, z - pen.maxZ);
      expect(outside).toBeCloseTo(0.093, 3); // 3 mm off the sawn rails' outer face (7 cm out, 4 cm thick)
    }
  });

  it('keeps one collider a side for each fence, where they always were', () => {
    const expected = [pen, sty].flatMap((r) => [
      [r.minX, r.minZ, r.maxX, r.minZ], [r.maxX, r.minZ, r.maxX, r.maxZ], [r.maxX, r.maxZ, r.minX, r.maxZ], [r.minX, r.maxZ, r.minX, r.minZ],
    ]).map(([x1, z1, x2, z2]) => {
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      return { half: [0.07, 0.525, Math.hypot(x2 - x1, z2 - z1) / 2], at: [mx, groundAt(mx, mz) + 0.525, mz] };
    });
    const got = colliders.map((d) => ({ half: d.half, at: d.at }));
    expect(got.length).toBe(8);
    for (const e of expected) {
      expect(got.some((g) => g.half.every((v, i) => Math.abs(v - e.half[i]) < 1e-9) && g.at.every((v, i) => Math.abs(v - e.at[i]) < 1e-9))).toBe(true);
    }
  });

  it('stands the hen house, the ark and the trough where they stood', async () => {
    const { orchardSpots } = await import('../src/world/runGround.ts');
    expect(orchardSpots(pen, sty)).toEqual({
      henHouse: { x: pen.minX + 1.5, z: pen.minZ + 1.5 }, ark: { x: sty.minX + 1.6, z: sty.maxZ - 1.2 }, trough: { x: sty.maxX - 0.9, z: sty.minZ + 0.6 },
    });
    const house = view.root.children.find((o) => o.name === 'henHouse');
    const ark = view.root.children.find((o) => o.name === 'pigArk');
    expect([house.position.x, house.position.z]).toEqual([487.5, 271.5]);
    expect([ark.position.x, ark.position.z]).toEqual([501.6, 273.8]);
    expect(house.rotation.y).toBe(0); // still facing +x
    expect(ark.rotation.y).toBe(0);
  });

  it('leans each house to the slope, so its feet (legs, skids, ramp, feeder) meet the ground under them and none stands off it', () => {
    for (const name of ['henHouse', 'pigArk']) {
      const house = view.root.children.find((o) => o.name === name);
      house.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      let feet = 0;
      house.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) > 0.001) continue; // only what the kit stands on the ground
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const off = v.y - groundAt(v.x, v.z);
          expect(off).toBeLessThan(0.002);
          expect(off).toBeGreaterThan(-0.03);
          feet++;
        }
      });
      expect(feet).toBeGreaterThan(8);
    }
  });
});

describe('the runs\' ground (#1396)', () => {
  it('knows the hen house\'s ramp foot and feeder, and the ark\'s door, as the kit builds them', async () => {
    const { HOUSE, ARK_DOOR } = await import('../src/world/runGround.ts');
    const { HEN_HOUSE, PIG_ARK } = await import('../src/world/orchardKit.ts');
    expect(HOUSE.rampFoot.x).toBe(HEN_HOUSE.rampFoot);
    expect(HOUSE.rampFoot.z).toBeCloseTo((HEN_HOUSE.popHole.z0 + HEN_HOUSE.popHole.z1) / 2, 6);
    expect(HOUSE.feeder).toEqual(HEN_HOUSE.feeder);
    expect(HOUSE.half).toEqual({ x: HEN_HOUSE.depth / 2, z: HEN_HOUSE.width / 2 });
    expect(ARK_DOOR.x).toBeCloseTo(PIG_ARK.board + 0.05, 6);
  });

  it('paints the run and the sty inside their fences, the same each time, and nothing where there are none', async () => {
    const { paintAnimalRuns } = await import('../src/world/runGround.ts');
    const paint = (layout) => {
      const marks = [];
      const ctx = new Proxy({}, {
        get: (t, k) => (k in t ? t[k] : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...a) => {
          if (k === 'fillRect' || k === 'moveTo') marks.push([k, ...a.map((v) => Math.round(v * 100) / 100)]);
        }),
        set: (t, k, v) => ((t[k] = v), true),
      });
      const c = {
        toPx: (x, z) => [(x - 480) * 10, (z - 260) * 10],
        inWin: () => true,
        over: () => true,
        fine: true,
      };
      let n = 0;
      paintAnimalRuns(c, ctx, 10, layout, (salt, i) => () => ((n = (n * 9301 + 49297 + salt + i) % 233280), n / 233280));
      return marks;
    };
    const marks = paint({ farmAnimals: { pen, sty } });
    expect(marks.length).toBeGreaterThan(500);
    const inside = (x, z) => [pen, sty].some((r) => x >= (r.minX - 1.2 - 480) * 10 && x <= (r.maxX + 1.2 - 480) * 10 && z >= (r.minZ - 1.2 - 260) * 10 && z <= (r.maxZ + 1.2 - 260) * 10);
    expect(marks.filter(([, x, z]) => !inside(x, z))).toEqual([]);
    expect(paint({ farmAnimals: { pen, sty } }).length).toBe(marks.length);
    expect(paint({})).toEqual([]);
  });
});

describe('the feed bucket (#1396)', () => {
  const bucket = async () => {
    const { FeedBucket } = await import('../src/items/feedBucket.ts');
    return new FeedBucket({ scene: new THREE.Scene(), world: { heightAt: () => 0, groundAt: () => 0 }, position: { x: 0, y: 0, z: 0 } });
  };

  it('has an inside: a wall that faces in, textured as the outside is, down to a floor', async () => {
    const b = await bucket();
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

  it('shows its feed only with some in it, out to the wall wherever it lies', async () => {
    const { innerRadius } = await import('../src/items/feedBucket.ts');
    const b = await bucket();
    expect(b.level.visible).toBe(false);
    expect(b.level.material.name).toBe('feed');
    for (const f of [0.1, 0.5, 1]) {
      b.setFeed(f);
      expect(b.level.visible).toBe(true);
      expect(b.level.scale.x).toBeCloseTo(innerRadius(b.level.position.y), 6);
    }
  });
});
