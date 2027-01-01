import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork, pointAt } from '../src/world/roads.ts';
import { besideKerb } from '../src/world/roadMouth.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { buildBackLane, buildPublicLane } from '../src/world/props.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { ROAD_WEAR, wearOf } from '../src/world/roadWear.ts';
import { roadPixels } from '../src/world/kits/roads.ts';
import { drainHole } from '../src/world/kits/ground.ts';
import { laneDrains } from '../src/world/lanePlaces.ts';
import { laneGates, moorStretch } from '../src/world/laneHedges.ts';
import { laneSlows, fordBed } from '../src/world/laneSigns.ts';
import { GATE_MUD } from '../src/world/laneGateProps.ts';
import { createRandom } from '../src/core/random.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The tarmac of Back Lane, the lane and the A-road as it is drawn on the live layout (#1758): no stretch of it the same as another, and nothing mended under a
// line, a drain or a gateway's mud.

const net = roadNetwork(LAYOUT);
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
/** A page's canvas that takes pixels: enough to lay the roads on. */
const canvas = () => {
  const made = fakeCanvas();
  made.getContext().createImageData = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  return made;
};
const ROADS = ['backLane', 'lane', 'aRoad'];
const SIZE = 64;
const stones = roadPixels(createRandom(5), SIZE);

/** Triangles of a set of meshes, kept by 4 m squares: [x, y, z, u, v, r, g, b] for each corner. */
function surface(meshes) {
  const squares = new Map();
  for (const m of meshes) {
    const [p, uv, c] = ['position', 'uv', 'color'].map((n) => m.geometry.getAttribute(n));
    const idx = m.geometry.index;
    const repeat = m.material.map?.repeat ?? { x: 1, y: 1 };
    for (let t = 0; t < idx.count; t += 3) {
      const tri = [0, 1, 2].map((k) => {
        const i = idx.getX(t + k);
        return [p.getX(i), p.getY(i), p.getZ(i), uv ? uv.getX(i) * repeat.x : 0, uv ? uv.getY(i) * repeat.y : 0, ...(c ? [c.getX(i), c.getY(i), c.getZ(i)] : [1, 1, 1])];
      });
      const [xs, zs] = [tri.map((v) => v[0]), tri.map((v) => v[2])];
      for (let x = Math.floor(Math.min(...xs) / 4); x <= Math.floor(Math.max(...xs) / 4); x++) {
        for (let z = Math.floor(Math.min(...zs) / 4); z <= Math.floor(Math.max(...zs) / 4); z++) {
          const key = `${x},${z}`;
          if (!squares.has(key)) squares.set(key, []);
          squares.get(key).push(tri);
        }
      }
    }
  }
  return (x, z) => {
    let top = null;
    for (const t of squares.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) {
      const [a, b, c] = t;
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
      const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const at = a.map((_, i) => u * a[i] + v * b[i] + (1 - u - v) * c[i]);
      if (!top || at[1] > top[1]) top = at;
    }
    return top;
  };
}

/** What is drawn at a point of the tarmac, as 0 to 255 numbers: the texture's pixel there by the tone and the repair over it. */
const drawn = (at) => {
  const px = (v) => Math.floor((((v % 1) + 1) % 1) * SIZE + 1e-6) % SIZE;
  const i = (px(at[4]) * SIZE + px(at[3])) * 4;
  return [0, 1, 2].map((k) => Math.round(stones[i + k] * at[5 + k]));
};

describe('the tarmac of the roads past the farm (#1758)', () => {
  const built = {};
  let all;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: canvas });
    const scene = new THREE.Scene();
    buildPublicLane({ scene, layout: LAYOUT, heights });
    buildBackLane({ scene, layout: LAYOUT, heights });
    vi.unstubAllGlobals();
    all = scene.children;
    for (const id of ROADS) {
      const points = net.pointsAlong(id, { step: 1 });
      const [first, second] = points;
      const start = (m) => { const p = m.geometry.getAttribute('position'); return Math.hypot((p.getX(0) + p.getX(ROAD_WEAR[id].cols - 1)) / 2 - first.x, (p.getZ(0) + p.getZ(ROAD_WEAR[id].cols - 1)) / 2 - first.z); };
      const coloured = all.filter((m) => m.isMesh && m.material.vertexColors && m.geometry.getAttribute('color') && m.material.map && Math.abs(m.material.map.repeat.x - net.road(id).halfWidth) < 1e-9);
      expect(coloured.length, id).toBeGreaterThan(0);
      // The carriageway is drawn in stretches sharing one set of points (`inStretches`): put together again here, in no stretch twice.
      const at = coloured.sort((a, b) => start(a) - start(b))[0].geometry.getAttribute('position');
      const stretches = coloured.filter((m) => m.geometry.getAttribute('position') === at);
      const whole = new THREE.BufferGeometry().setIndex(stretches.flatMap((m) => [...m.geometry.index.array]));
      for (const [name, a] of Object.entries(stretches[0].geometry.attributes)) whole.setAttribute(name, a);
      const carriageway = { geometry: whole, material: stretches[0].material };
      built[id] = { carriageway, stretches, tarmac: [carriageway, ...coloured.filter((m) => !stretches.includes(m))], second };
    }
  }, 60000);

  const point = (id, s, o) => { const p = pointAt(net.road(id), s); return [p.x - p.tz * o, p.z + p.tx * o]; };

  it('draws each road a stretch at a time, each only where it is in view, with one set of points between them', () => {
    for (const id of ROADS) {
      const { stretches } = built[id];
      expect(stretches.length, id).toBeGreaterThan(1);
      for (const m of stretches) {
        expect(m.frustumCulled).toBe(true);
        const { boundingSphere, index } = m.geometry;
        const at = m.geometry.getAttribute('position');
        expect(boundingSphere.radius, id).toBeLessThan(330);
        const p = new THREE.Vector3();
        let out = 0;
        for (let i = 0; i < index.count; i++) out = Math.max(out, p.fromBufferAttribute(at, index.getX(i)).distanceTo(boundingSphere.center) - boundingSphere.radius);
        expect(out, id).toBeLessThan(1e-3);
      }
    }
  });

  it('draws no two stretches of a road about 50 m apart the same, by its stones, its tone and its repairs together', () => {
    for (const id of ROADS) {
      const { length, halfWidth } = net.road(id);
      const over = surface(built[id].tarmac);
      const bare = surface(built[id].tarmac.map((m) => ({ material: m.material, geometry: new THREE.BufferGeometry().setAttribute('position', m.geometry.getAttribute('position')).setAttribute('uv', m.geometry.getAttribute('uv')).setIndex(m.geometry.index) })));
      const across = (on, s) => Array.from({ length: 13 }, (_, i) => on(...point(id, s, ((i - 6) / 6.4) * halfWidth))).map((at) => (at ? drawn(at).join() : 'none'));
      let compared = 0;
      let sameStones = 0;
      for (let s = 20; s + 72 < length; s += 4) {
        for (const apart of [48, 50, 52]) {
          compared++;
          const [here, there] = [across(over, s), across(over, s + apart)];
          expect(here.filter((v, i) => v === there[i]).length, `${id} at ${s} m and ${s + apart} m`).toBeLessThan(13);
        }
        // Its stones alone do come round again, every whole tile: it is the rest that tells them apart.
        const [a, b] = [across(bare, s), across(bare, s + 48)];
        if (a.filter((v, i) => v === b[i]).length >= 9) sameStones++;
      }
      expect(compared).toBeGreaterThan(600);
      if (id === 'aRoad') expect(sameStones).toBeGreaterThan(20);
    }
  }, 60000);

  it('draws the plain stone with nothing in it to know a tile by: no row, column or quarter of it stands out', () => {
    const size = 256;
    const px = roadPixels(createRandom(9), size);
    const grey = Array.from({ length: size * size }, (_, i) => px[i * 4]);
    const mean = grey.reduce((t, v) => t + v, 0) / grey.length;
    const block = 32; // an eighth of the tile, 25 cm on the road
    for (let by = 0; by < size; by += block) for (let bx = 0; bx < size; bx += block) {
      let sum = 0;
      for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) sum += grey[(by + y) * size + bx + x];
      expect(Math.abs(sum / block ** 2 / mean - 1), `block ${bx},${by}`).toBeLessThan(0.07);
    }
  });

  it('mends each of them in a few places to every 100 m, more about Back Lane\'s passing places and gateways, and the same ones every time', () => {
    for (const id of ROADS) {
      const road = net.road(id);
      const { repairs } = wearOf(net, id, heights.heightAt);
      expect(repairs).toEqual(wearOf(net, id, heights.heightAt).repairs);
      const inIt = repairs.filter((r) => !['edge', 'turf'].includes(r.kind));
      expect(inIt.length / (road.length / 100), id).toBeGreaterThan(1.5);
      expect(inIt.length / (road.length / 100), id).toBeLessThan(9);
      for (const kind of ['trench', 'patch', 'crack']) expect(inIt.some((r) => r.kind === kind), `${id} ${kind}`).toBe(true);
    }
    const lane = net.road('backLane');
    const mended = wearOf(net, 'backLane', heights.heightAt).repairs.filter((r) => !['edge', 'turf'].includes(r.kind)).map((r) => (r.from + r.to) / 2);
    const turns = [...lane.bays, ...laneGates(lane)].map((t) => t.s);
    const near = (s) => turns.some((t) => Math.abs(t - s) < 21);
    let metres = 0;
    for (let s = 0; s < lane.length; s++) metres += near(s) ? 1 : 0;
    const rate = (n, m) => n / m;
    expect(rate(mended.filter(near).length, metres)).toBeGreaterThan(1.2 * rate(mended.filter((s) => !near(s)).length, lane.length - metres));
  });

  it('lays every repair in the road\'s own mesh, a few millimetres over it, facing up', () => {
    for (const id of ROADS) {
      const g = built[id].carriageway.geometry;
      const rows = net.pointsAlong(id, { step: 1 }).length * ROAD_WEAR[id].cols;
      const p = g.getAttribute('position');
      expect(p.count, id).toBeGreaterThan(rows + 500);
      const road = surface([{ material: {}, geometry: new THREE.BufferGeometry().setAttribute('position', p).setIndex(Array.from(g.index.array).filter((_, i, a) => [0, 1, 2].every((k) => a[i - (i % 3) + k] < rows))) }]);
      const index = g.index.array;
      const way = net.pointsAlong(id, { step: 1 });
      const { repairs } = wearOf(net, id, heights.heightAt);
      const metres = new Set(repairs.flatMap((r) => Array.from({ length: Math.ceil(r.to) - Math.floor(r.from) + 1 }, (_, i) => Math.floor(r.from) + i)));
      const near = new Map();
      for (const n of way) for (const dx of [-4, 0, 4]) for (const dz of [-4, 0, 4]) {
        const key = `${Math.floor((n.x + dx) / 4)},${Math.floor((n.z + dz) / 4)}`;
        near.set(key, [...(near.get(key) ?? []), n]);
      }
      const mended = (x, z) => metres.has(Math.round((near.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []).reduce((b, n) => ((n.x - x) ** 2 + (n.z - z) ** 2 < (b.x - x) ** 2 + (b.z - z) ** 2 ? n : b), { x: 1e9, z: 1e9, s: -9 }).s));
      let laid = 0;
      for (let t = 0; t < index.length; t += 3) {
        const v = [index[t], index[t + 1], index[t + 2]];
        if (v.some((i) => i < rows)) continue;
        const [a, b, c] = v.map((i) => [p.getX(i), p.getY(i), p.getZ(i)]);
        expect((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])).toBeGreaterThan(-1e-4); // but for a sliver, turned over by rounding half a kilometre out
        const [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
        if (!mended(x, z)) continue; // the patch along its edge over a side road's mouth, which is in the same mesh
        const under = road(x, z);
        if (!under) continue; // cut out with a drain's hole, or on the line between two
        laid++;
        expect(y - under[1]).toBeGreaterThan(0.0025);
        expect(y - under[1], `${id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.0055);
      }
      expect(laid, id).toBeGreaterThan(500);
    }
  }, 60000);

  it('leaves no piece of a repair out, and lays none twice', () => {
    vi.stubGlobal('document', { createElement: canvas });
    for (const id of ROADS) {
      const wear = wearOf(net, id, heights.heightAt);
      const points = net.pointsAlong(id, { step: 1 });
      const area = (repairs) => {
        const [m] = buildRoadMesh({ scene: new THREE.Scene(), road: { ...net.road(id), strip: null, markings: {} }, points, heights, texture: null, wear: { ...wear, repairs } });
        const p = m.geometry.getAttribute('position');
        const i = m.geometry.index.array;
        let sum = 0;
        for (let t = 0; t < i.length; t += 3) sum += Math.abs((p.getX(i[t + 1]) - p.getX(i[t])) * (p.getZ(i[t + 2]) - p.getZ(i[t])) - (p.getX(i[t + 2]) - p.getX(i[t])) * (p.getZ(i[t + 1]) - p.getZ(i[t]))) / 2;
        return sum;
      };
      const asked = wear.repairs.reduce((sum, r) => sum + r.cells.reduce((t, { at }) => t + Math.abs(at.reduce((k, [s, o], i) => k + s * at[(i + 1) % at.length][1] - at[(i + 1) % at.length][0] * o, 0)) / 2, 0), 0);
      const laid = area(wear.repairs) - area([]);
      expect(laid / asked, id).toBeGreaterThan(0.96);
      expect(laid / asked, id).toBeLessThan(1.04);
    }
    vi.unstubAllGlobals();
  }, 60000);

  it('never mends under or over a line, a drain, SLOW, a grid, the ford, a gateway\'s mud, a passing place or a mouth, or off the tarmac', () => {
    for (const id of ROADS) {
      const road = net.road(id);
      const tarmac = built[id].tarmac;
      // Everything else laid on the road by its builder: its lines, the give-way marks, the grass, the grit, the cat's eyes, and its passing places and mouths.
      const over = surface(all.filter((m) => m.isMesh && m !== built[id].carriageway && m.geometry.index && !m.isInstancedMesh && !(m.material.map && !tarmac.includes(m) && m.material.map.repeat.x > 1)));
      const { repairs } = wearOf(net, id, heights.heightAt);
      const spans = [];
      if (id === 'backLane') {
        for (const d of laneDrains(road)) spans.push({ what: 'a drain', from: d.s - 0.6, to: d.s + 0.6, side: d.side, near: road.halfWidth - 0.7 });
        for (const { s, facing } of laneSlows(road)) spans.push({ what: 'SLOW', from: Math.min(s, s + 2.8 * facing), to: Math.max(s, s + 2.8 * facing) });
        for (const g of laneGates(road)) spans.push({ what: 'the mud out of a gateway', from: g.s - GATE_MUD.long / 2, to: g.s + GATE_MUD.long / 2 });
        spans.push({ what: 'the ford', ...fordBed(road) });
        const moor = moorStretch(road);
        for (const s of [moor.from, moor.to]) spans.push({ what: 'a cattle grid', from: s - 2, to: s + 2 });
      }
      for (const r of repairs) for (const c of r.cells) for (const [s, o] of [...c.at, [c.at.reduce((t, p) => t + p[0], 0) / c.at.length, c.at.reduce((t, p) => t + p[1], 0) / c.at.length]]) {
        const where = `${id}'s ${r.kind} at ${s.toFixed(1)} m, ${o.toFixed(2)} across`;
        expect(Math.abs(o), where).toBeLessThanOrEqual(road.halfWidth + 1e-9);
        expect(over(...point(id, s, o)), where).toBeNull();
        for (const q of spans) if (s > q.from && s < q.to) expect(q.side ? -q.side * o : -Infinity, `${where}: ${q.what}`).toBeLessThan(q.near ?? -Infinity);
      }
    }
  }, 60000);

  it('wears the tracks dark, the crown pale and the edges gritty, more so round a bend, and comes back to plain where roads meet', () => {
    for (const id of ROADS) {
      const road = net.road(id);
      const { tone } = wearOf(net, id, heights.heightAt);
      const { tracks } = ROAD_WEAR[id];
      const mean = (o) => { let t = 0; let n = 0; for (let s = 30; s < road.length - 30; s++, n++) t += tone(s, o)[1]; return t / n; };
      expect(mean(tracks[0]), id).toBeLessThan(mean(0) - 0.1);
      expect(mean(road.halfWidth * 0.999), id).toBeGreaterThan(mean(tracks.at(-1)) + 0.05);
      const edge = (s) => tone(s, road.halfWidth * 0.999);
      expect(edge(200)[0]).toBeGreaterThan(edge(200)[2]); // soil and dead grass, so warm
      for (const s of [0, road.length]) for (const o of [-1, 0, 1]) expect(tone(s, o), `${id} at ${s}`).toEqual([1, 1, 1]);
      let all = 0;
      let n = 0;
      for (let s = 0; s < road.length; s += 3) for (let o = -0.9; o < 1; o += 0.3, n++) all += tone(s, o * road.halfWidth)[1];
      expect(all / n, `${id}'s mean tone`).toBeGreaterThan(0.85);
      expect(all / n, `${id}'s mean tone`).toBeLessThan(1.15);
    }
  });

  it('wears a bend and a climb harder than the straight and level: grittier edges, darker tracks, and more of the edge eaten', () => {
    const road = net.road('backLane');
    const P = net.pointsAlong('backLane', { step: 1 });
    const { tone, repairs } = wearOf(net, 'backLane', heights.heightAt);
    const hard = [];
    const easy = [];
    for (let s = 30; s < P.length - 30; s++) {
      if (road.bays.some((b) => Math.abs(b.s - s) < 25) || laneGates(road).some((g) => Math.abs(g.s - s) < 25)) continue; // wheels turn there too
      const [a, b] = [P[s - 4], P[s + 4]];
      const bend = Math.abs(Math.asin(a.tz * b.tx - a.tx * b.tz)) / 8;
      const climb = Math.abs(heights.heightAt(b.x, b.z) - heights.heightAt(a.x, a.z)) / 8;
      if (bend > 0.03 || climb > 0.08) hard.push(s);
      else if (bend < 0.008 && climb < 0.02) easy.push(s);
    }
    expect(Math.min(hard.length, easy.length)).toBeGreaterThan(60);
    const mean = (list, f) => list.reduce((t, s) => t + f(s), 0) / list.length;
    const warmth = (s) => [-1, 1].reduce((t, k) => { const c = tone(s, k * road.halfWidth * 0.999); return t + c[0] / c[2] / 2; }, 0);
    const track = (s) => [-1, 1].reduce((t, k) => t + tone(s, k * 0.8)[1] / tone(s, 0)[1] / 2, 0); // beside the crown there, so the length's own shade is left out
    expect(mean(hard, warmth)).toBeGreaterThan(mean(easy, warmth) + 0.03);
    expect(mean(hard, track)).toBeLessThan(mean(easy, track) - 0.02);
    const eaten = repairs.filter((r) => r.kind === 'edge');
    const bitten = (s) => eaten.filter((r) => s > r.from && s < r.to).length;
    expect(mean(hard, bitten)).toBeGreaterThan(mean(easy, bitten));
  });

  it('has turf grown in along Back Lane\'s edges and the lane\'s, so neither is a ruled line, and none on the A-road', () => {
    const tongues = (id) => wearOf(net, id, heights.heightAt).repairs.filter((r) => r.kind === 'turf').length / (2 * net.road(id).length);
    expect(tongues('backLane')).toBeGreaterThan(0.35);
    expect(tongues('lane')).toBeGreaterThan(0.25);
    expect(tongues('aRoad')).toBe(0);
  });

  it('cuts every drain\'s hole through Back Lane, its repairs and all', () => {
    const road = net.road('backLane');
    const over = surface([built.backLane.carriageway]);
    const drains = laneDrains(road);
    expect(drains.length).toBeGreaterThan(2);
    for (const d of drains) {
      const h = drainHole(-d.side);
      const at = (lx, lz) => [d.x + lx * Math.cos(d.yaw) + lz * Math.sin(d.yaw), d.z - lx * Math.sin(d.yaw) + lz * Math.cos(d.yaw)];
      expect(over(...at((h.minX + h.maxX) / 2, d.side > 0 ? h.maxZ - 0.1 : h.minZ + 0.1)), `the drain at ${d.s.toFixed(0)} m`).toBeNull();
      expect(over(...at(h.maxX + 0.3, d.side > 0 ? h.maxZ - 0.1 : h.minZ + 0.1)), `beside the drain at ${d.s.toFixed(0)} m`).not.toBeNull();
    }
  });
});

describe('a road with a pavement and a mouth at each end (#1743)', () => {
  it('has no pavement\'s hard standing behind the kerb of either', () => {
    const roads = LAYOUT.roads.map((r) => (r.id === 'backLane' ? { ...r, pavement: 1.5 } : r));
    const paved = roadNetwork({ ...LAYOUT, roads });
    const road = paved.road('backLane');
    expect(road.hard).toBeGreaterThan(road.halfWidth);
    for (const m of [road.mouth, road.farMouth]) {
      let behind = 0;
      for (let u = -14; u <= 14; u += 0.25) for (let v = -14; v <= 14; v += 0.25) {
        const [x, z] = [m.x + u, m.z + v];
        if (!besideKerb(m, x, z)) continue;
        const d = Math.min(...road.samples.map((p) => Math.hypot(p.x - x, p.z - z)));
        if (d < road.halfWidth + 0.6 || d > road.hard - 0.3) continue;
        behind++;
        expect(paved.tarmacAt(x, z), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeCloseTo(net.tarmacAt(x, z), 6); // no more than without one
      }
      expect(behind).toBeGreaterThan(3);
    }
  });
});
