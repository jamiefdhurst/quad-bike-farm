import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { headlessContext, solidBoxes } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { buildFieldGates } from '../src/world/props.ts';
import { DEFAULT_GATE_PARAMS } from '../src/world/gates.ts';

// The new farm's water gates (#998), built as the game builds the riverside: textured from the kit and the palette, no two faces fighting and no solid
// block. And the gateway from Hay Meadow, which has one gate, that works, and its way through left clear (#1492).

let c;
let boxes;
let riverside;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildRiverside } = await import('../src/world/riverProps.ts');
  c = headlessContext();
  boxes = [];
  c.fixedBox = (x, y, z, hx, hy, hz, rotY = 0) => {
    boxes.push({ x, y, z, hx, hy, hz, rotY });
  };
  buildRiverside(c);
  riverside = c.scene.children.find((o) => o.name === 'riverside');
});

const named = (name) => {
  const out = [];
  riverside.traverse((o) => {
    if (o.name === name) out.push(o);
  });
  return out;
};
const meshesOf = (o) => {
  const out = [];
  o.traverse((m) => m.isMesh && out.push(m));
  return out;
};
/** Whether (x, y, z) is inside the collider `b`, grown by `pad` metres, turned about y as the game turns it. */
const inside = (b, x, y, z, pad = 0) => {
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * Math.cos(b.rotY) - dz * Math.sin(b.rotY);
  const lz = dx * Math.sin(b.rotY) + dz * Math.cos(b.rotY);
  return Math.abs(lx) <= b.hx + pad && Math.abs(y - b.y) <= b.hy + pad && Math.abs(lz) <= b.hz + pad;
};

describe('the water gates where the river crosses a boundary', () => {
  it('builds all three on the new farm', () => {
    expect(named('riverGate')).toHaveLength(3);
  });

  it('is the farm\'s textured timber and cast iron from the palette, not flat colours', () => {
    for (const gate of named('riverGate')) {
      const stuffs = new Set();
      for (const m of meshesOf(gate)) {
        expect(m.material.vertexColors, m.name).toBeFalsy();
        expect(m.material.userData.palette, 'a material taken from the palette').toBeTruthy();
        stuffs.add(m.material.userData.palette);
      }
      expect([...stuffs].sort()).toEqual(['castIron', 'timber']);
      const wood = meshesOf(gate).find((m) => m.material.userData.palette === 'timber');
      expect(wood.material.map, 'the timber has its texture').toBeTruthy();
    }
  });

  it('has no two faces on one plane fighting, and no solid box of 1.5 m or more', () => {
    for (const gate of named('riverGate')) {
      expect(coplanarOverlaps(gate, { textured: true })).toEqual([]);
      expect(solidBoxes(gate).filter((b) => b.sides.every((s) => s >= 1.5))).toEqual([]);
    }
  });

  it('swings its droppers out downstream, east where the river runs, each foot clear of the bank where it ends up', () => {
    // Each gate's own collider (0.2 by 1.8 by its half) says where its pole is: x along the river, z across it.
    const gates = boxes.filter((b) => b.hx === 0.2 && b.hy === 1.8);
    expect(gates).toHaveLength(3);
    const p = new THREE.Vector3();
    for (const g of gates) {
      const gate = named('riverGate').find((o) => {
        const box = new THREE.Box3().setFromObject(o);
        return Math.abs((box.min.z + box.max.z) / 2 - g.z) < 1;
      });
      const wood = meshesOf(gate).find((m) => m.material.userData.palette === 'timber');
      const pos = wood.geometry.getAttribute('position');
      // The droppers' lower halves: well under the pole (never lower than 1.25 m over the water) and away from the posts.
      const low = [];
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(wood.matrixWorld);
        if (Math.abs(p.z - g.z) < g.hz - 0.3 && p.y < g.y - 0.3 + 0.55) low.push(p.clone());
      }
      expect(low.length, 'some dropper hangs under the pole').toBeGreaterThan(20);
      const mean = low.reduce((s, v) => s + v.x, 0) / low.length;
      expect(mean - g.x, 'the droppers\' feet are east of the pole, downstream').toBeGreaterThan(0.05);
      for (const v of low) expect(v.x, 'no foot swung upstream of the pole').toBeGreaterThan(g.x - 0.01);
      for (const v of low.filter((w) => c.heights.brook.waterAt(w.x, w.z) === 0)) {
        expect(v.y, `a foot over the dry bank at ${v.x.toFixed(2)}, ${v.z.toFixed(2)} clears it`).toBeGreaterThan(c.heights.heightAt(v.x, v.z));
      }
    }
  });
});

// The gateway had a gate of its own, hung open for good (#998), until #1448 hung a working field gate in the same gap: the old one was taken out (#1492).
describe('the gateway from Hay Meadow', () => {
  let gate;
  let hung;
  const solids = [];

  beforeAll(() => {
    hung = new THREE.Scene();
    const fixedBox = (x, y, z, hx, hy, hz, rotY = 0) => {
      const s = { box: { x, y, z, hx, hy, hz, rotY }, on: true, setEnabled(v) { this.on = v; } };
      solids.push(s);
      return s;
    };
    gate = buildFieldGates({ ...c, scene: hung, fixedBox, gateParams: { ...DEFAULT_GATE_PARAMS } }).find((g) => g.id.startsWith('field-hay-brook'));
  });
  const mid = () => {
    const way = c.fields.gateways.find((w) => w.a === 'hay' && w.b === 'brook');
    return { way, x: (way.pa.x + way.pb.x) / 2, z: (way.pa.z + way.pb.z) / 2 };
  };

  it('has one gate, the working field gate: nothing of the riverside\'s stands in it, drawn or solid', () => {
    const { x, z } = mid();
    expect(Math.hypot(gate.x - x, gate.z - z)).toBeLessThan(0.1);
    hung.updateMatrixWorld(true);
    expect(hung.children.filter((o) => o.name.startsWith('gate:') && Math.hypot(o.position.x - x, o.position.z - z) < 4).map((o) => o.name)).toEqual([`gate:${gate.id}`]);
    expect(named('riverGateway')).toEqual([]);
    expect(boxes.filter((b) => Math.hypot(b.x - x, b.z - z) < 4)).toEqual([]);
  });

  it('opens and shuts, solid across the gap shut and with nothing solid in the way open', () => {
    const { way, x, z } = mid();
    const l = Math.hypot(way.pb.x - way.pa.x, way.pb.z - way.pa.z);
    const ax = (way.pb.x - way.pa.x) / l, az = (way.pb.z - way.pa.z) / l; // the way through
    const stops = () => {
      const all = [...boxes, ...solids.filter((s) => s.on).map((s) => s.box)];
      const out = [];
      for (let d = -4; d <= 4; d += 0.1) {
        for (const off of [-1, 0, 1]) {
          const px = x + ax * d - az * off, pz = z + az * d + ax * off, y = c.heights.heightAt(px, pz) + 0.6;
          if (all.some((b) => inside(b, px, y, pz))) out.push(off);
        }
      }
      return new Set(out);
    };
    const settle = () => { for (let i = 0; i < 60; i++) gate.update(0.05); };
    expect(gate.isOpen).toBe(true); // tied open at the start
    expect(stops()).toEqual(new Set());
    gate.set(false);
    settle();
    expect(stops()).toEqual(new Set([-1, 0, 1]));
    gate.set(true);
    settle();
    expect(stops()).toEqual(new Set());
  });

  it('leaves the way through open: nothing solid across the gap\'s middle for 4 m either side of the line', () => {
    const way = c.fields.gateways.find((w) => w.a === 'hay' && w.b === 'brook');
    const mx = (way.pa.x + way.pb.x) / 2;
    const mz = (way.pa.z + way.pb.z) / 2;
    const l = Math.hypot(way.pb.x - way.pa.x, way.pb.z - way.pa.z);
    const ax = (way.pb.x - way.pa.x) / l; // from Hay Meadow's side of the line to Brook Meadow's, the way through
    const az = (way.pb.z - way.pa.z) / l;
    for (let d = -4; d <= 4; d += 0.25) {
      for (const off of [-1, 0, 1]) {
        const px = mx + ax * d - az * off;
        const pz = mz + az * d + ax * off;
        const ground = c.heights.heightAt(px, pz);
        expect(boxes.some((b) => inside(b, px, ground + 0.6, pz)), `${d} m through, ${off} m off the middle`).toBe(false);
      }
    }
  });
});
