import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildFieldGates } from '../src/world/props.ts';
import { DEFAULT_GATE_PARAMS } from '../src/world/gates.ts';
import { tiedOpenSpots, leafRoutes } from '../src/world/fieldPlan.ts';
import { STOCK_FIELDS } from '../src/world/layout.ts';
import { farmPlacements, placementContext, placementBreaks } from '../src/world/farmPlacement.ts';
import { hedgeReach } from './helpers/hedgeModels.js';
import { placesBranches } from '../src/console/tree/places.ts';

// The field gates tied open in every stock gateway (#1448): left open by the girls' tidy-up, each leaf's closing stile on the ground under it
// however the ground falls, and each leaf, swung open, clear of the footpath and the bridleway.
describe('the field gates tied open', () => {
  let c;
  let gates;
  let spots;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    c = headlessContext();
    c.gateParams = { ...DEFAULT_GATE_PARAMS };
    c.fixedBox = (x, y, z, hx, hy, hz, yaw) => ({ x, y, z, hx, hy, hz, yaw, on: true, setEnabled(v) { this.on = v; } });
    gates = buildFieldGates(c);
    spots = tiedOpenSpots(c.fields.gateways, STOCK_FIELDS, leafRoutes(c.layout.reserved));
  });

  it('hangs nine, open, which the girls leave open', () => {
    expect(gates.length).toBe(9);
    for (const g of gates) {
      expect(g.isOpen, g.id).toBe(true);
      expect(g.restsOpen, g.id).toBe(true); // the girls don't go and shut it as one left open (trafficHost.ts)
    }
  });

  it("stands each leaf's closing stile on the ground under it, swung open or shut", () => {
    const off = [];
    for (const g of gates) {
      const spot = spots.find((s) => s.id === g.id);
      const leaf = g.hang?.parent;
      for (const a of [1, 0]) {
        g.pose(a);
        leaf.updateWorldMatrix(true, false);
        const end = leaf.localToWorld(new THREE.Vector3(spot.width - 0.3, 0, 0));
        const gap = end.y - c.heights.heightAt(end.x, end.z);
        if (Math.abs(gap) > 0.06) off.push(`${g.id} ${a ? 'open' : 'shut'}: ${gap.toFixed(2)} m`);
      }
      g.pose(1);
    }
    expect(off).toEqual([]);
  });

  it('swings every leaf clear of the placement rules, the bridleway in Wet Meadow included', () => {
    const layout = c.layout;
    const ctx = placementContext(layout);
    const leaves = farmPlacements(layout, { reach: hedgeReach() }).filter((t) => t.name === 'a field gate\'s leaf, swung open');
    expect(leaves.length).toBe(9);
    const breaks = leaves.flatMap((t) => placementBreaks(t, layout, ctx).map((b) => `${t.hangsIn}: ${b.why}`));
    expect(breaks).toEqual([]);
    // The one that swung on to the bridleway inside Wet Meadow's hedge is tied back into the far field instead; the rest swing into their stock field.
    const unrouted = tiedOpenSpots(c.fields.gateways, STOCK_FIELDS, []);
    const flipped = spots.filter((s) => unrouted.find((u) => u.id === s.id)?.dir !== s.dir).map((s) => s.id);
    expect(flipped).toEqual(['field-wet-far-40']);
  });

  it("has a console flag that reads and swings them all, and leaves the lane's other gates alone (`lane.fieldGates`)", () => {
    const south = { id: 'south', isOpen: true, set(v) { this.isOpen = v; } };
    const host = { gates: [south, ...gates], gate: (id) => host.gates.find((gt) => gt.id === id) };
    const flag = placesBranches({ g: { trafficHost: host } }).lane.children().fieldGates;
    expect(flag.get()).toBe(true);
    flag.set(false);
    expect(gates.every((gt) => !gt.isOpen)).toBe(true);
    expect(flag.get()).toBe(false);
    expect(south.isOpen).toBe(true);
    flag.set(true);
    expect(gates.every((gt) => gt.isOpen)).toBe(true);
  });
});
