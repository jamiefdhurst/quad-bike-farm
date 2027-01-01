import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { riversidePlaces, waterEdge, fenceStretches } from '../src/world/riverPlaces.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { waterSections, waterStrips, drawnGround, drawnEdge, foamStrips, thinned } from '../src/world/riverWater.ts';
import { riffleFoam } from '../src/world/riverPlaces.ts';
import { createRiver } from '../src/world/river.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { footCorners, seatOnSlope } from '../src/world/plantSeat.ts';
import { PLANT_FOOT } from '../src/world/riverProps.ts';
import { PLANT_ROOT } from '../src/world/kits/nature.ts';

// The river's banks shaped from its bends, and the brook's past Brook Meadow (#999): a gravel bar inside each bend, a cut bank outside, rushes and sedge at
// the wet edges, a field that comes back to the land's own lie, drinking places a cow walks down to, and the brook's reeds and stock fence to the lane.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const brook = heights.brook;
const roads = roadNetwork(LAYOUT);
const places = riversidePlaces(LAYOUT, brook, { roads });
const surface = (x) => heights.heightAt(x, brook.zAt(x)) + brook.waterDepthAt(x);
/** Metres the ground stands above the water `u` m out from the line towards `side`. */
const above = (x, side, u) => heights.heightAt(x, brook.zAt(x) + side * u) - surface(x);

describe('the river\'s bends (#999)', () => {
  const bends = brook.bends();

  it('has its bends: six, alternating sides, along the river where it is the river', () => {
    expect(bends.length).toBe(6);
    for (let i = 1; i < bends.length; i++) expect(bends[i].out).toBe(-bends[i - 1].out);
  });

  it('has a gravel bar on the inside of each bend: a shelf out of the water at most 0.3 m above it for 1.5 m and more, painted as gravel', () => {
    for (const b of bends) {
      const inside = -b.out;
      let run = 0;
      let best = 0;
      for (let u = 0; u < brook.halfAt(b.x) + 6; u += 0.1) {
        const h = above(b.x, inside, u);
        if (h >= -0.02 && h <= 0.3 && brook.barAt(b.x, brook.zAt(b.x) + inside * u) > 0.5) best = Math.max(best, (run += 0.1));
        else run = 0;
      }
      expect(best, `bend at x ${b.x.toFixed(0)}`).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('has a bank at least 0.6 m cut on the outside of each bend, steep, for 10 m and more of it (a drinking place may break it)', () => {
    for (const b of bends) {
      let cut = 0;
      for (let x = b.x - 10; x <= b.x + 10; x += 0.5) {
        const edge = waterEdge(brook, x, b.out);
        const top = above(x, b.out, edge + 0.6);
        const steep = above(x, b.out, edge - 0.5) < -0.3; // 0.3 m under the water half a metre in from the edge: the face is a wall, not a slope
        if (top >= 0.6 && steep) cut += 0.5;
      }
      expect(cut, `bend at x ${b.x.toFixed(0)}`).toBeGreaterThanOrEqual(10);
    }
  });

  it('keeps the water\'s edge level and the field beyond it on the land\'s own lie, rolling rather than a plane', () => {
    const lie = [];
    for (let x = -60; x <= 140; x += 2) {
      const zc = brook.zAt(x);
      const far = brook.halfAt(x) + LAYOUT.hill.river.level + 6; // beyond the furthest the levelling reaches and the hummocks
      for (const side of [-1, 1]) {
        const z = zc + side * far;
        if (brook.notchAt(x, z).k > 0) continue;
        expect(Math.abs(heights.heightAt(x, z) - heights.naturalAt(x, z)), `${x}, ${side}`).toBeLessThan(0.05);
      }
      // 7 m back from the water, hummocks taken off, the field is not at the levelled middle's height: it has come back to some of the land's own lie
      // (levelled flat it would be the middle's height all along, give or take nothing).
      for (const side of [-1, 1]) {
        const z = zc + side * (brook.halfAt(x) + 7);
        if (brook.notchAt(x, z).k > 0 || brook.cutAt(x, z) > 0) continue;
        lie.push(heights.heightAt(x, z) - brook.reliefAt(x, z) - heights.naturalAt(x, zc));
      }
    }
    const mean = lie.reduce((a, b) => a + b, 0) / lie.length;
    const spread = Math.sqrt(lie.reduce((a, b) => a + (b - mean) ** 2, 0) / lie.length);
    expect(lie.length).toBeGreaterThan(50);
    expect(spread).toBeGreaterThan(0.1);
    expect(Math.max(...lie.map(Math.abs))).toBeGreaterThan(0.2);
    expect(brook.levelK(0, brook.zAt(0) + brook.halfAt(0) + 0.2)).toBeCloseTo(1, 5);
  });

  it('leaves the drinking places a cow walks down: from the field to the water at no more than 1 in 3', () => {
    for (const d of brook.drinks) {
      const edge = waterEdge(brook, d.x, d.side);
      let last = above(d.x, d.side, edge);
      for (let u = edge + 0.5; u <= edge + 5; u += 0.5) {
        const h = above(d.x, d.side, u);
        expect((h - last) / 0.5, `drink at ${d.x.toFixed(0)}`).toBeLessThan(0.34);
        last = h;
      }
    }
  });

  it('keeps the banks\' hummocks off the roads and tracks: the stone track to the farm bridge and the boundary track over the brook lie as they would without them', () => {
    const banks = LAYOUT.hill.river.banks;
    const flat = createTerrainHeight({ ...LAYOUT, hill: { ...LAYOUT.hill, river: { ...LAYOUT.hill.river, banks: { ...banks, relief: 0 } } } }, new Track(LAYOUT.trackPoints));
    let seen = 0;
    for (let x = brook.minX; x < LAYOUT.publicLane.x; x += 0.5) {
      for (let dz = -16; dz <= 16; dz += 0.5) {
        const z = brook.zAt(x) + dz;
        if ((roads.surfaceAt(x, z)?.t ?? 0) < 0.999 || Math.abs(brook.reliefAt(x, z)) < 0.02) continue;
        seen++;
        expect(Math.abs(heights.heightAt(x, z) - flat.heightAt(x, z)), `${x}, ${z}`).toBeLessThan(0.001);
      }
    }
    expect(seen).toBeGreaterThan(50);
  });
});

describe('the wet edges (#999)', () => {
  it('has rushes on the water\'s edge and sedge just behind, both banks, none on the crossing\'s landings or at the drinking places', () => {
    expect(places.rushes.length).toBeGreaterThan(250);
    expect(places.sedge.length).toBeGreaterThan(150);
    const cross = brook.crossing();
    for (const [list, reach] of [[places.rushes, 0.9], [places.sedge, 2.6]]) {
      for (const p of list) {
        const side = Math.sign(p.z - brook.zAt(p.x));
        const off = Math.abs(p.z - brook.zAt(p.x)) - waterEdge(brook, p.x, side);
        expect(off, `${p.x}, ${p.z}`).toBeGreaterThan(-0.5);
        expect(off, `${p.x}, ${p.z}`).toBeLessThan(reach);
        expect(Math.abs(p.x - cross.x)).toBeGreaterThan(cross.reach + 2);
        expect(brook.drinks.some((d) => d.side === side && Math.abs(d.x - p.x) < 4)).toBe(false);
      }
    }
    for (const side of [-1, 1]) expect(places.rushes.filter((p) => Math.sign(p.z - brook.zAt(p.x)) === side).length).toBeGreaterThan(100);
  });
});

describe('the brook past Brook Meadow (#999)', () => {
  const meadow = LAYOUT.hill.riverside;
  const lane = LAYOUT.publicLane;

  it('has banks: its water in a channel with a steep little bank either side, 0.3 m and more above it', () => {
    for (let x = meadow.maxX + 60; x < lane.x - 10; x += 20) {
      for (const side of [-1, 1]) {
        const edge = waterEdge(brook, x, side);
        expect(above(x, side, edge + 0.7), `${x}, ${side}`).toBeGreaterThan(0.25);
      }
    }
  });

  it('has reeds along it to the lane\'s verge, at its water\'s edge', () => {
    expect(places.brookReeds.length).toBeGreaterThan(50);
    expect(Math.max(...places.brookReeds.map((r) => r.x))).toBeGreaterThan(lane.x - 30);
    for (const r of places.brookReeds) {
      const side = Math.sign(r.z - brook.zAt(r.x));
      expect(Math.abs(Math.abs(r.z - brook.zAt(r.x)) - waterEdge(brook, r.x, side))).toBeLessThan(1);
    }
  });

  it('has a stock fence on its north bank from Brook Meadow\'s river gate to the lane\'s verge, out of the water', () => {
    const { points } = places.fence;
    expect(points[0][0]).toBeLessThan(meadow.maxX + 1);
    expect(points[points.length - 1][0]).toBeGreaterThan(lane.x - lane.halfWidth - 3);
    expect(points[points.length - 1][0]).toBeLessThan(lane.x - lane.halfWidth);
    for (const [[ax, az], [bx, bz]] of fenceStretches(places.fence)) {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        expect(brook.waterAt(x, z), `${x}, ${z}`).toBe(0);
        expect(z).toBeLessThan(brook.zAt(x));
      }
    }
  });

  it('leaves its fence open where the boundary track crosses the brook, and at a gap into the strip of Low Ley south of it', () => {
    const stretches = fenceStretches(places.fence);
    for (const [[ax, az], [bx, bz]] of stretches) {
      for (let t = 0; t <= 1; t += 0.02) expect(roads.surfaceAt(ax + (bx - ax) * t, az + (bz - az) * t)).toBeNull();
    }
    expect(places.fence.gaps.length).toBeGreaterThanOrEqual(3); // the track, the farm's east hedge and the gap
    expect(places.fence.gaps.some(([a, b]) => b - a >= 4.9)).toBe(true);
  });
});

describe('the water as it is drawn (#1678)', () => {
  const runs = waterSections(brook, heights.heightAt);
  const ground = drawnGround(heights.heightAt);

  it('shows all of any water over 0.3 m deep, right across, and never a pool half clear between two shallows', () => {
    const ground = drawnGround(heights.heightAt);
    for (const run of runs) {
      const strips = waterStrips(run);
      run.forEach((c, i) => {
        if (c.x > brook.river.toX || brook.span() && Math.abs(c.x - brook.span().x) < 6) return;
        for (const strip of strips) for (const k of [0.25, 0.5, 0.75]) {
          const s = strip[i];
          const off = -s.hn + (s.hn + s.hs) * k;
          if (c.y - ground(c.x, c.z + off) > 0.3 && c.y - ground(c.x, c.z + off * 0.8) > 0.3) expect(s.an + (s.as - s.an) * k, `x ${c.x}, ${off.toFixed(1)} off`).toBeGreaterThan(0.6);
        }
      });
    }
  });

  it('says where its edge is for the ice along it, and is drawn plainer far off with both its ends kept', () => {
    const edge = drawnEdge(runs);
    const c = runs[0][40];
    expect(edge(c.x, -1)).toBeCloseTo(c.hn, 6);
    expect(edge(c.x, 1)).toBeCloseTo(c.hs, 6);
    expect(edge(brook.maxX + 50, 1)).toBeNull();
    const plain = thinned(runs[0], 6);
    expect([plain[0], plain.at(-1)]).toEqual([runs[0][0], runs[0].at(-1)]);
    expect(plain.length).toBeLessThan(runs[0].length / 8);
  });

  it('breaks the riffles\' white water up, with nothing at its sides or its ends', () => {
    for (const run of riffleFoam(brook, heights.heightAt)) {
      const strips = foamStrips(run);
      for (const c of strips[0]) expect(c.an).toBeLessThan(0.01);
      for (const c of strips.at(-1)) expect(c.as).toBeLessThan(0.01);
      for (const s of strips) expect(Math.max(s[0].an, s.at(-1).an)).toBeLessThan(0.01);
    }
  });

  it('has no step over 0.3 m in either edge between two sections, anywhere along it', () => {
    for (const run of runs) {
      for (let i = 1; i < run.length; i++) {
        const [a, b] = [run[i - 1], run[i]];
        expect(Math.abs(a.z - a.hn - (b.z - b.hn)), `north, x ${b.x}`).toBeLessThanOrEqual(0.3);
        expect(Math.abs(a.z + a.hs - (b.z + b.hs)), `south, x ${b.x}`).toBeLessThanOrEqual(0.3);
      }
    }
  });

  it('runs the length it did, its edge never short of the water\'s, and the foam of the riffles inside it', () => {
    expect(runs[0][0].x).toBe(brook.minX + 3);
    expect(runs.at(-1).at(-1).x).toBeGreaterThan(brook.maxX - 1.5);
    const at = (x) => runs.flat().reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    for (let x = brook.minX + 3; x < 240; x += 1) {
      const s = at(x);
      for (const [side, half] of [[-1, s.hn], [1, s.hs]]) expect(half, `${x}, ${side}`).toBeGreaterThan(waterEdge(brook, s.x, side) - 0.25);
    }
    for (const c of riffleFoam(brook, heights.heightAt).flat()) {
      const s = at(c.x);
      expect(c.hn, `foam at ${c.x}`).toBeLessThan(s.hn + 0.05);
      expect(c.hs, `foam at ${c.x}`).toBeLessThan(s.hs + 0.05);
    }
  });

  it('thins away to nothing over a bar and shows in full in the middle and up against a cut bank', () => {
    for (const b of brook.bends()) {
      const s = runs.flat().reduce((a, c) => (Math.abs(c.x - b.x) < Math.abs(a.x - b.x) ? c : a));
      const [bar, bank] = b.out < 0 ? [s.s, s.n] : [s.n, s.s];
      expect(bar[0], `bar at ${b.x}`).toBeLessThan(0.3);
      expect(bar.at(-1)).toBeGreaterThan(bar[0]);
      expect(bank[1], `bank at ${b.x}`).toBeGreaterThan(0.9);
    }
  });

  it('is laid as strips side by side that meet, two points a section', () => {
    const run = runs[0];
    const strips = waterStrips(run);
    expect(strips).toHaveLength(run[0].offs.length * 2) // (two each side of the middle);
    const [north, south] = [strips.at(-2), strips.at(-1)];
    expect(strips.at(-4)[5].hs).toBeCloseTo(-north[5].hn, 6);
    expect(-strips.at(-3)[5].hn).toBeCloseTo(south[5].hs, 6);
    expect([north[5].hs, south[5].hn]).toEqual([0, 0]);
    expect(Number.isFinite(ground(0.3, 200.7))).toBe(true);
  });
});

describe('the gravel bars (#1678)', () => {
  it('have cobbles, the biggest at the head, and grass only on the part that stands clear of the water', () => {
    expect(places.barStones.length).toBeGreaterThan(80);
    expect(places.barTufts.length).toBeGreaterThan(20);
    for (const p of [...places.barStones, ...places.barTufts]) expect(brook.barAt(p.x, p.z), `${p.x}, ${p.z}`).toBeGreaterThan(0.1);
    for (const p of places.barTufts) expect(heights.heightAt(p.x, p.z), `${p.x}, ${p.z}`).toBeGreaterThan(surface(p.x) + 0.05);
  });
});

describe('the plants stand on the ground (#1680)', () => {
  const ground = drawnGround(heights.heightAt);
  const reeds = [...createRiver(LAYOUT, brook).reeds(streamFor('riverReeds')), ...places.brookReeds].map((p) => ({ s: 1.5, yaw: 0, ...p }));
  const all = [
    ['reeds', reeds, PLANT_FOOT.reeds, PLANT_ROOT.reed], ['rushes', [...places.rushes, ...places.bankRushes], PLANT_FOOT.rushes, PLANT_ROOT.rush], ['sedge', [...places.sedge, ...places.bankSedge], PLANT_FOOT.sedge, PLANT_ROOT.sedge],
    ['tussocks', [...places.tussocks, ...places.barTufts], PLANT_FOOT.tussocks, PLANT_ROOT.tussock], ['thistles', places.thistles, PLANT_FOOT.weeds, 0.02], ['docks', places.docks, PLANT_FOOT.weeds, 0.02],
  ];
  /** How far the plant's foot stands over the drawn ground at each corner of its footprint. */
  const clear = (p, reach) => {
    const m = seatOnSlope(ground, { ...p, reach });
    return footCorners(ground, p.x, p.z, reach * p.s).map((c) => {
      const inverse = new THREE.Matrix4().makeRotationY(-p.yaw); // the model's own corner that stands over this one
      const at = new THREE.Vector3(c.dx / p.s, 0, c.dz / p.s).applyMatrix4(inverse).applyMatrix4(m);
      expect(Math.hypot(at.x - p.x - c.dx, at.z - p.z - c.dz)).toBeLessThan(1e-6);
      return at.y - c.y;
    });
  };
  it.each(all)('has no foot of the %s under the ground at any corner, on any slope, nor one in forty with a corner clear of it by more than its stems go on down', (name, list, reach, root) => {
    expect(list.length).toBeGreaterThan(100);
    let hung = 0;
    for (const p of list) {
      const off = clear(p, reach);
      expect(Math.min(...off), `${p.x}, ${p.z}`).toBeGreaterThan(-1e-6);
      if (Math.max(...off) > root * p.s * 0.8) hung++;
    }
    expect(hung / list.length, name).toBeLessThan(0.025);
  });
  it('was sunk before: set level at the height under its middle, one in ten of the rushes had a corner over 0.2 m down', () => {
    const sunk = places.rushes.filter((p) => Math.max(...footCorners(ground, p.x, p.z, PLANT_FOOT.rushes * p.s).map((c) => c.y)) - heights.heightAt(p.x, p.z) + 0.02 > 0.2);
    expect(sunk.length).toBeGreaterThan(places.rushes.length * 0.1);
  });
  it('keeps its stems upright and where they were: only the height of each changes', () => {
    const p = { x: 3, z: 7, yaw: 1.1, s: 1.2 };
    const m = seatOnSlope((x) => x * 0.8, { ...p, reach: 0.16 });
    const [foot, top] = [new THREE.Vector3(0.1, 0, 0.05).applyMatrix4(m), new THREE.Vector3(0.1, 1, 0.05).applyMatrix4(m)];
    expect([top.x - foot.x, top.y - foot.y, top.z - foot.z].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 1.2, 0]);
    expect(foot.y).toBeCloseTo(foot.x * 0.8, 6);
  });
});
