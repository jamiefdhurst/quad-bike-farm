import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createQuarry, dealtLayout, quarryPlants } from '../src/world/quarry.ts';
import { overlapDepth, boxCorners, circleCorners } from '../src/world/farmPlacement.ts';
import { pitSiteDeal, pitSiteThings, skippedMakers } from '../src/world/pitPlaces.ts';
import { takeOldPlantDraws } from '../src/world/pitOldDraws.ts';
import { streamFor } from '../src/world/propStreams.ts';

// The Old Pit's drums and tyres are dealt by the pond without knowing of its big boulders, and on some farms one stood in the other (#1593). One that
// does steps off it, and onto nothing else. The pallet with them does as well since #1594.

const layouts = [['the layout', LAYOUT], ...Array.from({ length: 80 }, (_, i) => [`farm ${i + 1}`, dealtLayout(LAYOUT, (i + 1) * 7919)])];
const at = (t) => `${t.name} at ${t.x.toFixed(2)}, ${t.z.toFixed(2)}`;

describe("the pit's drums, tyres and pallet and its boulders (#1593, #1594)", () => {
  const farms = layouts.map(([name, layout]) => {
    const quarry = createQuarry(layout);
    const random = streamFor('buildQuarry');
    takeOldPlantDraws(quarry, random);
    const deal = pitSiteDeal(quarry, (x, z) => quarry.groundAt(x, z, 0, 0), random, skippedMakers(random));
    const corners = (t) => (t.round ? circleCorners(t.x, t.z, t.hx) : boxCorners(t.x, t.z, t.hx, t.hz, t.turn));
    const things = pitSiteThings(deal, null).filter((t) => t.kind !== 'fence').map((t) => ({ ...t, corners: corners(t) }));
    return { name, quarry, things, pile: things.filter((t) => /drum|tyre|pallet/.test(t.name)), big: quarryPlants(quarry).big.map(([x, z, s]) => circleCorners(x, z, s * 0.96)) };
  });

  it('are clear of each other on the layout and eighty farms', () => {
    expect(farms.filter((f) => f.pile.length).length).toBeGreaterThan(60);
    const into = farms.flatMap(({ name, pile, big }) => pile.filter((t) => big.some((b) => overlapDepth(t.corners, b) > 1e-3)).map((t) => `${name}: ${at(t)}`));
    expect(into).toEqual([]);
  });

  it('are on no heap, in no water, out of the climb\'s way and off everything else that is solid', () => {
    for (const { name, quarry, things, pile } of farms) for (const t of pile) {
      expect(quarry.waterAt(t.x, t.z), `${name}: ${at(t)}`).toBe(0);
      expect(quarry.heapRise(t.x, t.z), `${name}: ${at(t)}`).toBeLessThan(0.05);
      expect(quarry.inClimbsWay([{ x: t.x, z: t.z, r: Math.max(t.hx, t.hz) }]), `${name}: ${at(t)}`).toBe(false);
      const on = things.filter((o) => o !== t && o.solid && overlapDepth(t.corners, o.corners) > 0.01).map(at);
      expect(on, `${name}: ${at(t)}`).toEqual([]);
    }
  });
});

describe("the pit's drums, tyres and pallet and its heaps (#1647)", () => {
  // How far the heap falls under each piece, from its middle and round its real edge.
  const REACH = { pallets: 0.75, stacks: 0.33, drums: 0.295, sideDrums: 0.53, tyres: 0.33, rolledDrums: 0.53, rolledTyres: 0.33 };
  const fallUnder = (quarry, { x, z }, r) => {
    const rises = [quarry.heapRise(x, z), ...Array.from({ length: 24 }, (_, i) => quarry.heapRise(x + Math.cos((i / 12) * Math.PI) * r, z + Math.sin((i / 12) * Math.PI) * r))];
    return Math.max(...rises) - Math.min(...rises);
  };
  const dealt = (seed) => {
    const quarry = createQuarry(dealtLayout(LAYOUT, seed));
    const random = streamFor('buildQuarry');
    takeOldPlantDraws(quarry, random);
    const deal = pitSiteDeal(quarry, (x, z) => quarry.groundAt(x, z, 0, 0), random, skippedMakers(random));
    return { quarry, pieces: Object.entries(deal.debris ?? {}).flatMap(([kind, list]) => list.map((s) => ({ ...s, kind }))) };
  };

  it('stand on no heap\'s side on a hundred farms', () => {
    const on = [];
    for (let seed = 1; seed <= 100; seed++) {
      const { quarry, pieces } = dealt(seed);
      for (const s of pieces) if (fallUnder(quarry, s, REACH[s.kind]) > 0.05) on.push(`farm ${seed}: ${s.kind} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    }
    expect(on).toEqual([]);
  });

  it('leave the rest of the pile where it was when one steps off: farm 3\'s five on the heap move, and its others do not', () => {
    // Main's deal of farm 3, in the pile's order, before any stepped off the heap.
    const WAS = [['pallets', 291.2445, -269.7848], ['stacks', 292.0902, -273.4853], ['drums', 295.1268, -268.4726], ['drums', 293.7045, -268.6362], ['drums', 291.0316, -271.4269], ['drums', 288.3725, -271.3693], ['drums', 289.1165, -272.4787], ['sideDrums', 289.8521, -268.4087], ['sideDrums', 292.5203, -269.2532], ['tyres', 292.0638, -272.3604], ['tyres', 293.8839, -271.3428], ['tyres', 294.2833, -272.6654], ['rolledDrums', 285.5804, -274.3900], ['rolledTyres', 285.2017, -271.3547]];
    const { pieces } = dealt(3);
    expect(pieces.map((s) => s.kind)).toEqual(WAS.map(([kind]) => kind));
    const moved = pieces.filter((s, i) => Math.hypot(s.x - WAS[i][1], s.z - WAS[i][2]) > 1e-3).map((s) => s.kind);
    expect(moved).toEqual(['drums', 'drums', 'drums', 'rolledDrums', 'rolledTyres']);
  });
});
