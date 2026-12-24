import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildYardLeaves } from '../src/world/props.ts';
import { DEFAULT_GATE_PARAMS } from '../src/world/gates.ts';
import { gatePosts, YARD_POST } from '../src/world/yardPlaces.ts';
import { TrafficHost } from '../src/visitors/trafficHost.ts';

// The yard's three gates (#1419): working gates hung on the yard's own posts, open with E like the farm's others, tied back open at the start, and
// shut across their gap to a quad and in the hedge or rail they fill.
describe('the yard gates', () => {
  let c;
  let gates;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    c = headlessContext();
    c.gateParams = { ...DEFAULT_GATE_PARAMS };
    c.fixedBox = (x, y, z, hx, hy, hz, yaw) => ({ x, y, z, hx, hy, hz, yaw, on: true, setEnabled(v) { this.on = v; } });
    gates = buildYardLeaves(c) ?? [];
  });

  const layoutGates = () => c.layout.farmstead.yard.gates;
  const leavesOf = (gate) => {
    const group = c.scene.getObjectByName(`gate:${gate.id}`);
    const out = [];
    group?.traverse((o) => { if (o.name === 'gateLeaf') out.push(o); });
    return out;
  };

  it('builds one for each of the yard\'s three ways out, each tied back open', () => {
    expect(layoutGates()).toHaveLength(3);
    expect(gates.map((g) => g.id)).toEqual(['yardHome', 'yardHay', 'yardTop']);
    for (const g of gates) {
      expect(g.isOpen, g.id).toBe(true);
      expect(g.state.amount, g.id).toBe(1);
      expect(g.restsOpen, g.id).toBe(true); // the girls don't go and shut it as one left open
      expect(c.scene.getObjectByName(`gate:${g.id}`)?.getObjectByName('twine')?.visible, g.id).toBe(true);
    }
  });

  it('is never one the girls go and shut as left open, where an ordinary open gate is', () => {
    const open = gates.map((g) => ({ id: g.id, isOpen: true, restsOpen: g.restsOpen, x: g.x, z: g.z }));
    const host = { gates: [...open, { id: 'south', isOpen: true, restsOpen: false, x: 0, z: 0 }], blockers: () => [], mindParams: { shutRadius: 6 }, minder: { byGirl: false } };
    expect(TrafficHost.prototype.leftOpenGates.call(host).map((g) => g.id)).toEqual(['south']);
  });

  it('hangs each leaf from its post\'s face, swung into the yard', () => {
    gates.forEach((gate, i) => {
      const yg = layoutGates()[i];
      const posts = gatePosts([yg]);
      const leaves = leavesOf(gate);
      expect(leaves, gate.id).toHaveLength(2);
      for (const leaf of leaves) {
        leaf.updateWorldMatrix(true, false);
        const h = leaf.getWorldPosition(new THREE.Vector3());
        const face = Math.min(...posts.map((p) => Math.hypot(h.x - p.x, h.z - p.z))) - YARD_POST.w / 2;
        expect(Math.abs(face), `${gate.id}: the hinge from its post's face`).toBeLessThan(0.1);
        const box = new THREE.Box3().setFromObject(leaf);
        const mid = box.getCenter(new THREE.Vector3());
        const into = yg.along === 'z' ? mid.x - yg.x : (mid.z - yg.z) * Math.sign(yg.inward); // the yard side: +x of Home Ground's rail, `inward` of a hedge's
        expect(into, `${gate.id}: swung into the yard`).toBeGreaterThan(0.6); // Home Ground's tied back 135° beside its rail, over the bank (yardPlaces.ts `yardTieBack`)
      }
    });
  });

  it('shut, closes its gap to a quad and in the hedge or rail', () => {
    for (const [i, gate] of gates.entries()) {
      const yg = layoutGates()[i];
      expect(gate.solid?.on, gate.id).toBe(false); // open: a quad goes through
      expect(gate.gap, gate.id).toBeTruthy();
      expect(c.fields.boundaries.some((b) => b.gaps.includes(gate.gap)), `${gate.id}: the fields' own gap`).toBe(true);
      expect(gate.set(false, []).ok).toBe(true);
      gate.update(10);
      expect(gate.solid?.on, gate.id).toBe(true);
      expect(gate.gap?.shut, gate.id).toBe(true);
      expect(Math.hypot(gate.solid.x - yg.x, gate.solid.z - yg.z), `${gate.id}: across the gateway`).toBeLessThan(0.1);
      expect(Math.max(gate.solid.hx, gate.solid.hz), `${gate.id}: post to post`).toBeGreaterThan(2.6 - YARD_POST.w / 2);
      expect(c.scene.getObjectByName(`gate:${gate.id}`)?.getObjectByName('twine')?.visible, `${gate.id}: untied`).toBe(false);
      gate.set(true);
      gate.update(10);
    }
  });

  it('has the E prompt the farm\'s other gates have', () => {
    const entries = [];
    const g = { scene: new THREE.Scene(), world: { groundHeightAt: () => 0 }, player: { isRiding: false }, interaction: { add: (e) => entries.push(e) } };
    TrafficHost.prototype.addGatePrompts.call({ g, gates }, undefined);
    expect(entries).toHaveLength(3);
    for (const [i, e] of entries.entries()) {
      expect(e.prompt()).toBe('Shut the gate'); // a string prompt is an E action (controls.md)
      expect(e.feedback).toBe('latch');
      const yg = layoutGates()[i];
      const size = new THREE.Box3().setFromObject(e.target).getSize(new THREE.Vector3());
      expect(yg.along === 'z' ? size.z : size.x, `${gates[i].id}: the prompt spans the gateway`).toBeGreaterThan(5);
    }
    gates[0].set(false, []);
    gates[0].update(10);
    expect(entries[0].prompt()).toBe('Open the gate');
    gates[0].set(true);
    gates[0].update(10);
  });
});
