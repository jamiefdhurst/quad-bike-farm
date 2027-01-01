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
