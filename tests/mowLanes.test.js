import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MowGrid, DEFAULT_MOW_PARAMS as P, lawnPlots } from '../src/world/mowing.ts';
import { LaneShades, laneLayout, LANE_WIDTH } from '../src/world/mowLanes.ts';
import { MowView } from '../src/world/mowView.ts';
import { LAYOUT } from '../src/world/layout.ts';

// The lawn's stripes in lanes a deck wide (#1401): a lane takes the shade of the way most of its cut cells were cut, so a wavering pass still
// lays one clean stripe, and passes up and back lay two.

const DAY = 3;
const garden = { id: 'garden', rect: { minX: 0, maxX: 40, minZ: 0, maxZ: 28 } }; // the garden's lawn is 40 by 28 m

/** One pass along the lawn (x) in `lane`, from `from` to `to`, wandering `wander` metres either side of the lane's middle. */
function pass(grid, lane, from, to, wander) {
  const zc = (lane + 0.5) * LANE_WIDTH;
  const dir = Math.sign(to - from);
  for (let x = from; dir > 0 ? x <= to : x >= to; x += 0.1 * dir) {
    const z = zc + wander * Math.sin(x * 0.7);
    const dz = wander * 0.7 * Math.cos(x * 0.7) * dir; // the way it is heading: dz for each metre along
    grid.cut(x, z, Math.atan2(dir, dz), P.deckWidth, DAY);
  }
}

function shadesOf(grid) {
  const l = grid.lawns[0];
  const s = new LaneShades(l, P.cell);
  s.update(l, (i) => grid.stripe(l, i, DAY));
  return s;
}

/** What each stretch of a lane shows, from x0 to x1 metres along: 'pale', 'dark', 'plain' or 'both'. */
function laneRun(s, lane, x0 = 2, x1 = 38) {
  const out = new Set();
  for (let seg = Math.floor(x0 / P.cell); seg <= Math.floor(x1 / P.cell); seg++) {
    const k = lane * s.lanes.segs + seg;
    const pale = s.pale[k] > 0;
    const dark = s.dark[k] > 0;
    out.add(pale && dark ? 'both' : pale ? 'pale' : dark ? 'dark' : 'plain');
  }
  return [...out];
}

describe('the lawn in lanes', () => {
  it('lays the garden lawn in lanes about a deck wide along its length', () => {
    const grid = new MowGrid([garden], { ...P });
    const lanes = laneLayout(grid.lawns[0], P.cell);
    expect(lanes.alongX).toBe(true);
    expect(lanes.count).toBe(Math.round(28 / LANE_WIDTH));
    expect(LANE_WIDTH).toBeGreaterThan(P.deckWidth);
    expect(LANE_WIDTH).toBeLessThan(P.deckWidth * 1.5);
    const real = lawnPlots(LAYOUT)[0].rect;
    expect(real.maxX - real.minX).toBeGreaterThan(real.maxZ - real.minZ); // so the real one runs along x as this one does
  });

  it('gives a lane one shade from a pass that wanders a third of a lane each side', () => {
    for (const lane of [3, 4, 5, 6, 11]) {
      const grid = new MowGrid([garden], { ...P });
      pass(grid, lane, 0.5, 39.5, LANE_WIDTH / 3);
      expect(laneRun(shadesOf(grid), lane), `lane ${lane}`).toEqual(['pale']);
    }
  });

  it('gives two passes up and back two shades, one a lane', () => {
    for (const lane of [3, 4, 5, 10]) {
      const grid = new MowGrid([garden], { ...P });
      pass(grid, lane, 0.5, 39.5, LANE_WIDTH / 3);
      pass(grid, lane + 1, 39.5, 0.5, LANE_WIDTH / 3);
      const s = shadesOf(grid);
      expect(laneRun(s, lane), `lane ${lane}`).toEqual(['pale']);
      expect(laneRun(s, lane + 1), `lane ${lane + 1}`).toEqual(['dark']);
    }
  });

  it('keeps a lane its shade when the next pass wobbles over its edge the other way', () => {
    const grid = new MowGrid([garden], { ...P });
    pass(grid, 4, 0.5, 39.5, 0);
    pass(grid, 5, 39.5, 0.5, LANE_WIDTH / 3); // at its widest it cuts lane 4's edge cell (5.75 m across) coming back
    const l = grid.lawns[0];
    expect(Array.from({ length: l.cols }, (_, c) => l.dir[11 * l.cols + c]).filter((d) => d === 2).length).toBeGreaterThan(5); // it did
    const s = shadesOf(grid);
    expect(laneRun(s, 4)).toEqual(['pale']);
    expect(laneRun(s, 5)).toEqual(['dark']);
  });

  it('stays plain where most of a lane is uncut', () => {
    const grid = new MowGrid([garden], { ...P });
    expect(laneRun(shadesOf(grid), 5)).toEqual(['plain']);
    // A deck's edge along lane 6's first cells (7.2 to 8.4 m across: cells at 7.25, 7.75 and 8.25): only the one at 7.25 is cut.
    for (let x = 0.5; x <= 39.5; x += 0.1) grid.cut(x, 7.25 - 0.4, Math.PI / 2, P.deckWidth, DAY);
    expect(laneRun(shadesOf(grid), 6)).toEqual(['plain']);
  });

  it('leaves the next lane plain where a wandering pass clips its edge, two cells across or three', () => {
    for (const [lane, next] of [[5, 4], [4, 5], [5, 6], [3, 4], [4, 3]]) {
      const grid = new MowGrid([garden], { ...P });
      pass(grid, lane, 0.5, 39.5, LANE_WIDTH / 3);
      expect(laneRun(shadesOf(grid), next), `lane ${next} beside a pass in lane ${lane}`).toEqual(['plain']);
    }
  });

  it('fades a lane as the grass grows back', () => {
    const grid = new MowGrid([garden], { ...P, regrowDays: 5 });
    pass(grid, 5, 0.5, 39.5, 0);
    const l = grid.lawns[0];
    const s = new LaneShades(l, P.cell);
    const k = 5 * s.lanes.segs + 40;
    s.update(l, (i) => grid.stripe(l, i, DAY));
    expect(s.pale[k]).toBeCloseTo(1);
    s.update(l, (i) => grid.stripe(l, i, DAY + 2));
    expect(s.pale[k]).toBeCloseTo(0.6);
    s.update(l, (i) => grid.stripe(l, i, DAY + 5));
    expect(s.pale[k]).toBe(0);
  });

  it('cuts the whole lawn in alternate lanes for the panel (farm.mowed on)', () => {
    const grid = new MowGrid([garden], { ...P });
    grid.cutAll(DAY);
    const s = shadesOf(grid);
    for (let lane = 0; lane < s.lanes.count; lane++) expect(laneRun(s, lane, 0, 39.9), `lane ${lane}`).toEqual([lane % 2 ? 'dark' : 'pale']);
  });
});

describe('the stripes drawn in the ground', () => {
  const patch = () => ({ map: { value: null }, origin: { value: new THREE.Vector2(1e6, 1e6) }, size: { value: new THREE.Vector2(1, 1) } });

  it('adds nothing to the scene: the ground reads one texture over the lawn, made at load', () => {
    const grid = new MowGrid([{ id: 'garden', rect: { minX: 556, maxX: 596, minZ: 254, maxZ: 282 } }], { ...P });
    const u = patch();
    const view = new MowView({ grid, patch: u });
    expect(u.map.value).toBeInstanceOf(THREE.DataTexture);
    const tex = u.map.value;
    view.refresh(DAY);
    expect(u.map.value).toBe(tex);
    // The texture covers the lawn with a border of nothing, so the ground round it reads no stripe.
    expect(u.origin.value.x).toBeLessThan(556);
    expect(u.origin.value.x + u.size.value.x).toBeGreaterThan(596);
    expect(u.origin.value.y).toBeLessThan(254);
    expect(u.origin.value.y + u.size.value.y).toBeGreaterThan(282);
  });

  it('paints a lane cut going up the lawn pale and one coming back dark, and nothing off the lawn', () => {
    const grid = new MowGrid([{ id: 'garden', rect: { minX: 556, maxX: 596, minZ: 254, maxZ: 282 } }], { ...P });
    const u = patch();
    const view = new MowView({ grid, patch: u });
    for (let x = 557; x <= 595; x += 0.1) grid.cut(x, 254 + 5.5 * LANE_WIDTH, Math.PI / 2, P.deckWidth, DAY);
    for (let x = 595; x >= 557; x -= 0.1) grid.cut(x, 254 + 6.5 * LANE_WIDTH, -Math.PI / 2, P.deckWidth, DAY);
    view.refresh(DAY);
    const img = u.map.value.image;
    const at = (x, z) => {
      const ix = Math.floor((x - u.origin.value.x) / u.size.value.x * img.width);
      const iz = Math.floor((z - u.origin.value.y) / u.size.value.y * img.height);
      return [img.data[(iz * img.width + ix) * 4], img.data[(iz * img.width + ix) * 4 + 1]];
    };
    expect(at(576, 254 + 5.5 * LANE_WIDTH)).toEqual([255, 0]);
    expect(at(576, 254 + 6.5 * LANE_WIDTH)).toEqual([0, 255]);
    expect(at(576, 254 + 8.5 * LANE_WIDTH)).toEqual([0, 0]);
    expect(at(555.9, 254 + 5.5 * LANE_WIDTH)).toEqual([0, 0]);
  });
});
