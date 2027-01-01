import { describe, it, expect, vi, beforeAll } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { dealtLayout } from '../src/world/quarry.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { pitRelicThings } from '../src/world/pitPlaces.ts';

// The placement list has the pit's relics where the builder stands them on a dealt farm too (#1593). What the old plants' draws take before the site is
// dealt depends on the pit, and the list skipped the plain layout's count of them on every farm.

const round = (list) => list.map(({ x, z }) => `${x.toFixed(3)},${z.toFixed(3)}`).sort();

describe("the pit's placement list on dealt farms (#1593)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each([0, 1, 2, 3, 9, 12])('farm %i: the drums, the fence and the dead trees are listed where they are built', async (n) => {
    const { buildQuarry } = await import('../src/world/quarryProps.ts');
    const layout = n ? dealtLayout(LAYOUT, n * 7919) : LAYOUT;
    const heights = createTerrainHeight(layout, new Track(layout.trackPoints));
    const boxes = [];
    const c = {
      ...headlessContext(), layout, heights, fields: createFields(layout), random: streamFor('buildQuarry'), drawDistance: { add: (o) => o },
      fixedBox: (x, y, z, hx, hy, hz) => void boxes.push({ x, z, hx, hy, hz }),
    };
    const { relics } = buildQuarry(c).userData;
    const listed = pitRelicThings(c.fields.quarry, heights, null);
    const named = (re) => round(listed.filter((t) => re.test(t.name)));
    expect(relics.drums.length).toBeGreaterThan(3);
    expect(named(/^a drum( on its side)? by the Old Pit's pond$/)).toEqual(round(boxes.filter((b) => Math.abs(b.hy - 0.44) < 1e-9 || (Math.abs(b.hx - 0.44) < 1e-9 && Math.abs(b.hy - 0.295) < 1e-9))));
    expect(named(/^a dead tree at the pit's rim$/)).toEqual(round(relics.deadTrees));
    const spans = named(/^the fence round the pit's lip$/);
    expect(spans.length).toBeGreaterThan(10);
    const stood = new Set(round(boxes));
    expect(spans.filter((s) => !stood.has(s))).toEqual([]);
  }, 60000);
});
