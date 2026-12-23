import { describe, it, expect, beforeAll, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { layLaneHedge } from '../src/world/hedgeLay.ts';
import { laneHedgeRuns, laneGaps } from '../src/world/laneHedges.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { laneTreeSpots, BACK_LANE_DRAWS_BEFORE_TREES, LANE_TRUNK } from '../src/world/lanePlaces.ts';
import { readSource } from '../tools/sourceFiles.mjs';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { hedgeReach } from './helpers/hedgeModels.js';
import { builtColliders } from './helpers/laneVillageMoor.js';

// The lanes', the village's and the Moor's places (#1228): pure, and the hedgerow trees the list deals are the ones the lanes' builders stand.

const roads = roadNetwork(LAYOUT);
const back = roads.road('backLane');
const reach = hedgeReach();
const things = farmPlacements(LAYOUT, { reach });
const round = (list) => list.map((t) => [t.x, t.z, t.r].map((v) => v.toFixed(4)).join(','));

/** A stream that hands out `values` from `start` on, and counts what it hands out. */
function replay(values, start) {
  let i = start;
  const r = () => values[i++];
  r.used = () => i - start;
  return r;
}

/** How many numbers laying Back Lane's hedges draws from its stream, as the list lays them. */
function hedgeDraws() {
  const s = streamFor('buildBackLaneProps');
  let n = 0;
  const random = () => (n++, s());
  for (const run of laneHedgeRuns(back, laneGaps(back))) layLaneHedge(back, run, { T: LAYOUT.hedgeThickness, H: 2, heightAt: () => 0, random, blockReach: reach.block });
  return n;
}

describe("the lanes', the village's and the Moor's places (#1228)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('are worked out with no Three.js', () => {
    for (const f of ['src/world/lanePlaces.ts', 'src/world/moorPlaces.ts', 'src/world/villagePlaces.ts']) {
      const imports = [...readSource(f).matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
      expect(imports.filter((p) => p === 'three' || p.startsWith('three/')), f).toEqual([]);
    }
  });

  it.each([['buildBackLaneProps', "Back Lane's hedgerow tree"], ['buildARoadProps', "the A-road's hedgerow tree"]])('lists the trees %s stands, each where its trunk is', (name, listed) => {
    const trunks = builtColliders(name).filter((k) => k.shape === 'trunk').map((k) => ({ x: k.x, z: k.z, r: k.r }));
    const trees = things.filter((t) => t.name === listed).map((t) => ({ x: t.x, z: t.z, r: Math.hypot(t.corners[0][0] - t.x, t.corners[0][1] - t.z) * Math.cos(Math.PI / 8) }));
    expect(trunks.length).toBeGreaterThan(20);
    expect(round(trees)).toEqual(round(trunks));
  });

  it('deals Back Lane\'s trees after its hedges and the BACK_LANE_DRAWS_BEFORE_TREES numbers its gates\', signs\' and ford\'s textures take', () => {
    // Every number the builder draws, then the place in them where the trees it stood were dealt from.
    const values = [];
    const s = streamFor('buildBackLaneProps');
    const trunks = builtColliders('buildBackLaneProps', () => (values.push(s()), values[values.length - 1])).filter((k) => k.shape === 'trunk');
    const first = trunks[0];
    const dealtFrom = (i) => {
      const [t] = laneTreeSpots(back, replay(values, i), laneGaps(back));
      return !!t && Math.abs(t.x - first.x) < 1e-9 && Math.abs(t.z - first.z) < 1e-9 && Math.abs(LANE_TRUNK.r * t.scale - first.r) < 1e-9;
    };
    const hedges = hedgeDraws();
    if (!dealtFrom(hedges + BACK_LANE_DRAWS_BEFORE_TREES)) { // only then look for the right count, to say it
      const at = values.findIndex((_, i) => i >= hedges && dealtFrom(i));
      expect(at < 0 ? 'nowhere' : at - hedges, 'the draws between the hedges and the trees').toBe(BACK_LANE_DRAWS_BEFORE_TREES);
    }
  });
});
