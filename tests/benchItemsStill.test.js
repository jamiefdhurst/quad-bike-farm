import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The axle stands, the jumper rack and the things on the bench keep their names, sizes, places and what they do while their looks change
// (#1411). The numbers are main's before #1411: each model's drawn box (its size and middle, in its own space, held to a few centimetres, as
// new detail moves an edge a little), and exactly the box you look at to use it, where it is put down and the spots the game reads.

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
});

/** The box round everything drawn: hidden proxies and invisible materials left out. */
function drawnBox(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every((m) => m.visible === false)) return;
    box.union(new THREE.Box3().setFromObject(o, true));
  });
  return box;
}
const r3 = (v) => v.toArray().map((x) => Math.round(x * 1000) / 1000);
const shape = (root) => {
  const b = drawnBox(root);
  return { size: r3(b.getSize(new THREE.Vector3())), mid: r3(b.getCenter(new THREE.Vector3())) };
};
const near = (got, want, tol) => got.forEach((v, i) => expect(Math.abs(v - want[i]), `${got} against ${want}`).toBeLessThanOrEqual(tol));
const ground = { heightAt: () => 0.4, groundHeightAt: () => 0.4, layout: LAYOUT };
const at = { position: new THREE.Vector3(2, 0, -3), yaw: 0.4 };
const local = (g) => {
  g.position.set(0, 0, 0);
  g.rotation.set(0, 0, 0);
  return g;
};

// Main's numbers: size and middle of what is drawn, in metres.
const MAIN = {
  axleStand: { size: [0.384, 0.505, 0.376], mid: [0.018, 0.252, 0.023] },
  jumperRack: { size: [1.35, 1.735, 0.701], mid: [0, 0.867, 0] },
  oilBottle: { size: [0.112, 0.269, 0.07], mid: [0, 0.135, 0] },
  jumpLeads: { size: [0.35, 0.035, 0.447], mid: [0, 0.027, -0.051] },
  boosterPack: { size: [0.299, 0.178, 0.136], mid: [-0.018, 0.089, 0.002] },
  charger: { size: [0.813, 0.205, 0.424], mid: [0.103, 0.103, -0.072] },
};

describe('what each keeps (#1411)', () => {
  it('an axle stand: its name and its size, standing on its own origin', async () => {
    const { buildAxleStand } = await import('../src/workshop/jackModel.ts');
    const g = buildAxleStand();
    expect(g.name).toBe('axle-stand');
    const s = shape(g);
    near(s.size, MAIN.axleStand.size, 0.03);
    near(s.mid, MAIN.axleStand.mid, 0.03);
    expect(drawnBox(g).min.y).toBeGreaterThanOrEqual(-0.002); // on the floor, not through it
    expect(drawnBox(g).min.y).toBeLessThan(0.004);
  });

  it('the jumper rack: its name, where it stands, its size, and every jumper and coat hung and hidden as the girls take them', async () => {
    const { JumperRail } = await import('../src/world/jumperRail.ts');
    const { JUMPERS, garmentCloth } = await import('../src/npc/jumpers.ts');
    const { COATS } = await import('../src/npc/coats.ts');
    const scene = new THREE.Scene();
    const rail = new JumperRail(scene, LAYOUT, () => 0.4, JUMPERS, COATS, garmentCloth);
    const r = LAYOUT.jumperRail;
    expect(rail.group.name).toBe('jumperRack');
    expect(rail.group.parent).toBe(scene);
    expect(r3(rail.group.position)).toEqual([r.x, 0.4, r.z].map((x) => Math.round(x * 1000) / 1000));
    expect(rail.group.rotation.y).toBe(r.yaw ?? 0);
    expect(Object.keys(rail.hung)).toEqual(['left', 'right', 'coatLeft', 'coatRight']);
    const s = shape(local(rail.group));
    near(s.size, MAIN.jumperRack.size, 0.15);
    near(s.mid, MAIN.jumperRack.mid, 0.15);
    expect(drawnBox(rail.group).min.y).toBeGreaterThanOrEqual(-0.002);
    rail.show(['right', 'coatLeft']);
    expect(Object.entries(rail.hung).filter(([, m]) => m.visible).map(([id]) => id)).toEqual(['right', 'coatLeft']);
    // Every garment hangs clear of the floor and under the top of the rack.
    for (const m of Object.values(rail.hung)) {
      const b = drawnBox(m);
      expect(b.min.y).toBeGreaterThan(0.2);
      expect(b.max.y).toBeLessThan(r.y + 0.1);
    }
  });

  it('the oil bottle: its name, the box you look at, where it is put down and its size', async () => {
    const { OilBottle } = await import('../src/items/oilBottle.ts');
    const b = new OilBottle({ scene: new THREE.Scene(), world: ground, ...at });
    expect(b.model.name).toBe('oilBottle');
    expect(b.proxy.geometry.parameters).toEqual({ width: 0.3, height: 0.4, depth: 0.3, widthSegments: 1, heightSegments: 1, depthSegments: 1 });
    expect(r3(b.proxy.position)).toEqual([0, 0.15, 0]);
    expect(r3(b.model.position)).toEqual([2, 0.405, -3]);
    expect(b.model.rotation.y).toBe(0.4);
    const s = shape(local(b.model));
    near(s.size, MAIN.oilBottle.size, 0.015);
    near(s.mid, MAIN.oilBottle.mid, 0.015);
  });

  it('the jump leads: their name, the box you look at, where they are put down and their size', async () => {
    const { JumpLeads } = await import('../src/items/jumpLeads.ts');
    const l = new JumpLeads({ scene: new THREE.Scene(), world: ground, ...at });
    expect(l.model.name).toBe('jumpLeads');
    expect(l.proxy.geometry.parameters).toEqual({ width: 0.5, height: 0.2, depth: 0.6, widthSegments: 1, heightSegments: 1, depthSegments: 1 });
    expect(r3(l.proxy.position)).toEqual([0, 0.08, 0]);
    expect(r3(l.model.position)).toEqual([2, 0.405, -3]);
    const s = shape(local(l.model));
    near(s.size, MAIN.jumpLeads.size, 0.04);
    near(s.mid, MAIN.jumpLeads.mid, 0.04);
  });

  it('the jump pack: its name, its size as the charger and the hands read it, the box you look at and its drawn size', async () => {
    const { BoosterPack, PACK_SIZE, buildBoosterModel } = await import('../src/items/boosterPack.ts');
    expect(PACK_SIZE).toEqual({ w: 0.24, d: 0.11, h: 0.17 });
    const p = new BoosterPack({ scene: new THREE.Scene(), world: ground });
    expect(p.model.name).toBe('boosterPack');
    const q = p.proxy.geometry.parameters;
    near([q.width, q.height, q.depth], [0.38, 0.29, 0.23], 1e-9);
    expect(r3(p.proxy.position)).toEqual([0, 0.085, 0]);
    const s = shape(buildBoosterModel());
    near(s.size, MAIN.boosterPack.size, 0.02);
    near(s.mid, MAIN.boosterPack.mid, 0.02);
  });

  it('the charger: its name, where the battery stands on it, its size, and the needle and lamps that show the charge', async () => {
    const { buildChargerModel, CHARGER_SLOT } = await import('../src/workshop/chargerModel.ts');
    expect(CHARGER_SLOT).toEqual({ x: 0.34, z: 0.02 });
    const c = buildChargerModel();
    expect(c.group.name).toBe('batteryCharger');
    const s = shape(c.group);
    near(s.size, MAIN.charger.size, 0.03);
    near(s.mid, MAIN.charger.mid, 0.03);
    // set() moves something: the needle turns between empty and full, and a lamp lights while charging.
    const lit = () => {
      const out = [];
      c.group.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material.emissiveIntensity > 0 && o.material.emissive?.getHex()) out.push(o.material.emissive.getHexString());
      });
      return out.sort();
    };
    const turns = () => {
      const out = [];
      c.group.traverse((o) => out.push(Math.round(o.rotation.z * 1000)));
      return out.join(',');
    };
    c.set({ level: 0 });
    const empty = turns();
    expect(lit()).toEqual([]);
    c.set({ level: 1, charging: true });
    expect(turns()).not.toBe(empty);
    expect(lit()).toEqual(['ff2a1a']);
    c.set({ level: 1, charging: true, full: true });
    expect(lit()).toEqual(['22ff44']);
  });
  it('the bench top: the oil can, the jars and the rag where the barn laid them, the can with its printed label', async () => {
    const { buildBenchTop, benchTopSpots } = await import('../src/workshop/benchTopModel.ts');
    const g = buildBenchTop(2.4);
    expect(g.name).toBe('benchTop');
    expect(g.children.map((c) => c.name)).toEqual(['oilCan', 'screwJars', 'rag']);
    // Main's places (world/barnBuild.ts before #1411): the can 0.35 m in from the bench's left end and 0.1 back, the jars from its middle
    // 0.2 back, the rag 1.1 in from its right end and 0.05 forward, turned 0.4.
    const s = benchTopSpots(2.4);
    for (const [got, want] of [[s.can.x, -0.85], [s.can.z, -0.1], [s.jars.x, 0], [s.jars.z, -0.2], [s.rag.x, 0.1], [s.rag.z, 0.05], [s.rag.ry, 0.4]]) expect(got).toBeCloseTo(want, 6);
    expect(g.getObjectByName('oilCan').position.x).toBeCloseTo(-0.85, 6);
    expect(g.getObjectByName('oilCanLabel')).toBeTruthy();
    // The can as big as main's (0.1 across, 0.14 to its top) with its spout above, and everything standing on the bench top, not in it.
    const can = drawnBox(local(g.getObjectByName('oilCan').clone()));
    expect(can.max.x - can.min.x).toBeGreaterThanOrEqual(0.1);
    expect(can.max.y).toBeGreaterThan(0.14);
    expect(can.max.y).toBeLessThan(0.3);
    expect(drawnBox(g).min.y).toBeGreaterThanOrEqual(-0.002);
    expect(drawnBox(g).min.y).toBeLessThan(0.004);
  });
});
