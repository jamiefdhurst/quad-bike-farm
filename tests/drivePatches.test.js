import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, DRIVE_PLAN, fromPlan } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { groundRoadPlan } from '../src/world/groundTexture.ts';
import { tarmacMarks, buildTarmacTracks } from '../src/world/tarmacTracks.ts';
import { tarmacTexture, TARMAC_KINDS } from '../src/world/kits/roads.ts';
import { tarmacPixels } from '../src/world/roadMesh.ts';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { createRandom } from '../src/core/random.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';

// The drive's tarmac, sharp from the seat (#1471): its repairs laid by hand, a little off the drive's line, and its potholes and the gateways' washes
// where DRIVE_PLAN puts them, carried onto the layer laid over its paint.

const net = roadNetwork(LAYOUT);
const fields = createFields(LAYOUT);
const drive = net.road('farm');
const plan = groundRoadPlan(drive, fields);
/** Degrees the line from `a` to `b` lies off the drive's line or square across it, whichever is nearer. */
const offAxis = (a, b) => {
  const deg = (Math.abs(Math.atan2(b.z - a.z, b.x - a.x) - Math.atan2(drive.samples[1].z - drive.samples[0].z, drive.samples[1].x - drive.samples[0].x)) * 180) / Math.PI % 90;
  return Math.min(deg, 90 - deg);
};

describe('the drive\'s repairs, laid by hand (#1471)', () => {
  it('gives every patch at least one edge off the drive\'s axis, and one or two of those laid cut right across at an angle', () => {
    expect(plan.patches).toHaveLength(DRIVE_PLAN.patches);
    let angled = 0;
    for (const q of plan.patches) {
      const edges = q.corners.map((p, i) => offAxis(p, q.corners[(i + 1) % 4]));
      expect(Math.max(...edges), `the patch at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`).toBeGreaterThan(2);
      if (Math.min(...edges) > 20 && !q.over) angled++;
    }
    expect(angled).toBeGreaterThanOrEqual(1);
    expect(angled).toBeLessThanOrEqual(2);
  });

  it('rounds its corners, and keeps every patch on the tarmac', () => {
    for (const q of plan.patches) {
      expect(q.outline.length).toBeGreaterThan(q.corners.length * 3);
      for (const p of q.outline) expect(Math.abs(p.z - drive.points[0][1])).toBeLessThan(drive.halfWidth);
    }
  });

  it('seals the seam in the layer laid over the paint of every patch not dealt over another, and lays none over another', () => {
    const seams = tarmacMarks(drive, plan).filter((m) => m.shade[0] < 1 && !m.texture);
    const laid = plan.patches.filter((q) => !q.over);
    expect(seams).toHaveLength(laid.length);
    for (const [i, q] of laid.entries()) expect(seams[i].tris.length, `the seam round the patch at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} is whole`).toBe(q.outline.length * 12);
    expect(laid.length).toBeGreaterThan(plan.patches.length / 2);
    const reach = (q) => Math.max(...q.outline.map((p) => Math.hypot(p.x - q.x, p.z - q.z)));
    for (const [i, q] of laid.entries()) for (const o of laid.slice(0, i)) expect(Math.hypot(o.x - q.x, o.z - q.z)).toBeGreaterThanOrEqual(reach(o) + reach(q));
  });

  it('fills each pothole filled by hand as a lumpy round, not a spiky star, its seam run all the way round', () => {
    const rounds = plan.patches.filter((q) => q.round && !q.over);
    expect(rounds.length).toBeGreaterThan(5);
    const marks = tarmacMarks(drive, plan);
    for (const q of rounds) {
      const r = q.outline.map((p) => Math.hypot(p.x - q.x, p.z - q.z));
      for (const [k, v] of r.entries()) expect(Math.abs(v - r[(k + 1) % r.length]) / v, `the round at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`).toBeLessThan(0.25);
      const seam = marks.find((m) => !m.texture && m.shade[0] < 1 && m.tris[0] === q.outline[0].x && m.tris[1] === q.outline[0].z);
      expect(seam?.tris.length).toBe(q.outline.length * 12);
    }
  });
});

describe('the drive\'s potholes and washes, where DRIVE_PLAN puts them (#1471)', () => {
  it('paints the potholes where the plan has them', () => {
    expect(plan.potholes.map((h) => [h.x, h.z, h.r])).toEqual(DRIVE_PLAN.potholes.map(([x, z, r]) => [...fromPlan([x, z]), r]));
  });

  it('lays the gateways\' straw sharp over the tarmac, round each wash the plan has', () => {
    const straw = tarmacMarks(drive, plan).filter((m) => m.shade[0] > 1);
    // All 40 of each wash's stalks but the few that fall on a laid repair or a pothole, left to what is under them (a mark over a mark).
    expect(straw.length).toBeLessThanOrEqual(DRIVE_PLAN.washes.length * 40);
    expect(straw.length).toBeGreaterThan(DRIVE_PLAN.washes.length * 40 - 12);
    const washes = DRIVE_PLAN.washes.map((w) => fromPlan(w));
    for (const m of straw) expect(washes.some(([x, z]) => Math.abs(m.tris[0] - x) < 3.6 && Math.abs(m.tris[1] - z) < 3.6)).toBe(true);
  });
});

describe('the tarmac laid over the drive and her track (#1471)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is a kind of the roads kit, and the lane\'s is the tarmac it always was', () => {
    expect(TARMAC_KINDS).toEqual(['lane', 'drive', 'pit']);
    const look = { seed: 311, bands: 5 };
    // A canvas that keeps the pixels put on it, as the lane's are put (roadTexture).
    const put = [];
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img) => put.push(img.data) }) }) });
    expect(tarmacTexture(null, 'lane', look).image).toBeTruthy();
    expect(put[0]).toEqual(tarmacPixels({ ...look, size: 128 }));
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    expect(() => tarmacTexture(null, 'drive')).toThrow(/random/);
    expect(tarmacTexture(createRandom(4), 'drive').image.width).toBe(1024);
  });

  it('lays it along the drive and her track, and each of the drive\'s potholes as the paint has it, ungrained', () => {
    const scene = new THREE.Scene();
    const heights = { heightAt: () => 0 };
    const built = buildTarmacTracks({ scene, roads: net, heights, drawDistance: new DrawDistance({}), layout: LAYOUT, fields });
    const strips = [];
    built.group.traverse((o) => { if (o.name === 'tarmacStrip') strips.push(o); });
    const her = net.road('neighbour');
    const covers = (road) => strips.some((m) => { const t = m.userData.tile; return road.samples.some((p) => p.x >= t.minX && p.x <= t.maxX && p.z >= t.minZ && p.z <= t.maxZ); });
    expect(covers(drive)).toBe(true);
    expect(covers(her)).toBe(true);
    const holes = tarmacMarks(drive, plan).filter((m) => m.texture === 0);
    // One that reaches a laid repair is left to the repair's fill: a mark over a mark divides the grain out twice and shows it pale.
    const laid = plan.patches.filter((q) => !q.over).map((q) => ({ ...q, r: Math.max(...q.outline.map((p) => Math.hypot(p.x - q.x, p.z - q.z))) }));
    const onRepair = (h) => laid.some((q) => Math.hypot(h.x - q.x, h.z - q.z) < q.r + h.r + 0.1);
    const free = plan.potholes.filter((h) => !onRepair(h));
    expect(free.length).toBeGreaterThan(0);
    expect(free.length).toBeLessThan(plan.potholes.length);
    expect(holes.map((m) => [m.tris[0], m.tris[1]])).toEqual(DRIVE_PLAN.potholes.map(([x, z]) => fromPlan([x, z])).filter(([x, z]) => free.some((h) => h.x === x && h.z === z)));
    for (const m of holes) expect(m.shade).toEqual([1, 1, 1]);
  });
});

describe('the marks laid in the layer\'s strips (#1471)', () => {
  it('cuts a mark\'s triangle into pieces no wider than 0.3 m, facing up, that cover the same ground', async () => {
    const { cutUp } = await import('../src/world/groundDetail.ts');
    const area = ([ax, az, bx, bz, cx, cz]) => ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2;
    const tri = [0, 0, 0, 2.1, 1.3, 0.4]; // wound face down, as the fill's fan may be given
    const pieces = cutUp(tri);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) {
      expect(area(p)).toBeGreaterThan(0);
      for (let k = 0; k < 6; k += 2) expect(Math.hypot(p[k] - p[(k + 2) % 6], p[k + 1] - p[(k + 3) % 6])).toBeLessThanOrEqual(0.3 + 1e-9);
    }
    expect(pieces.reduce((t, p) => t + area(p), 0)).toBeCloseTo(Math.abs(area(tri)), 9);
  });

  it('fades each point of a mark as the strip under it fades there, across and along, so its correction cancels and no crack shows pale', async () => {
    const { detailStrips } = await import('../src/world/groundDetail.ts');
    const [a, b] = [drive.samples[0], drive.samples[1]];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const [tx, tz] = [(b.x - a.x) / len, (b.z - a.z) / len];
    const at = (s, across) => [a.x + tx * s - tz * across, a.z + tz * s + tx * across];
    // A square 1.2 m across, 1 to 2.2 m in from the drive's end where the strip comes in ragged, and out to its side where it fades in.
    const tris = [...at(1, 1.6), ...at(2.2, 1.6), ...at(2.2, 2.8), ...at(1, 1.6), ...at(2.2, 2.8), ...at(1, 2.8)];
    const shape = { across: 6, along: 4, wheels: 0.8, name: 'test', marks: [{ tris, shade: [0.8, 0.8, 0.8], texture: 0, s: 1.6 }] };
    const [mesh] = detailStrips(drive, { heightAt: () => 0 }, new THREE.MeshBasicMaterial(), [0, 1000], shape);
    const { fade, uv, mark } = mesh.geometry.attributes;
    const rows = [];
    for (let i = 0; i < fade.count; i++) if (mark.getW(i) === 1) (rows[Math.floor(i / 9)] ??= []).push({ f: fade.getX(i), s: uv.getY(i) * 4 });
    let seen = 0;
    for (let i = 0; i < fade.count; i++) {
      if (mark.getW(i) !== -1) continue;
      const [u, s] = [uv.getX(i), uv.getY(i) * 4];
      const r = rows.findIndex((row, k) => k + 1 < rows.length && s >= row[0].s && s <= rows[k + 1][0].s);
      const c = Math.max(0, Math.min(7.999, u * 8));
      const across = (row) => row[Math.floor(c)].f + (row[Math.floor(c) + 1].f - row[Math.floor(c)].f) * (c - Math.floor(c));
      const w = (s - rows[r][0].s) / (rows[r + 1][0].s - rows[r][0].s);
      expect(fade.getX(i), `the mark's point ${u.toFixed(2)} across, ${s.toFixed(2)} m along`).toBeCloseTo(across(rows[r]) + (across(rows[r + 1]) - across(rows[r])) * w, 5);
      seen++;
    }
    expect(seen).toBeGreaterThan(30);
    expect(new Set(Array.from({ length: fade.count }, (_, i) => (mark.getW(i) === -1 ? fade.getX(i).toFixed(3) : '')).filter(Boolean)).size).toBeGreaterThan(3);
  });
});

describe('the Old Pit\'s broken tarmac (#2249)', () => {
  /** A document whose canvases write down every stroke put on them, in `strokes`. */
  const noting = (strokes) => ({
    createElement: () => {
      const ctx = new Proxy({}, { get: (_, k) => (...args) => void strokes.push([k, ...args]), set: (_, k, v) => (strokes.push([k, v]), true) });
      return { width: 0, height: 0, getContext: () => ctx, style: {} };
    },
  });
  /** As the pit drew its own before it was the kit's (quarryTextures.ts on main, 2 January 2027), stroke for stroke. */
  const pitsOwn = (random, ctx, w, h) => {
    ctx.fillStyle = '#3b3b3d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const v = 70 + Math.floor(random() * 90);
      ctx.fillStyle = `rgba(${v},${v},${v - 4},0.55)`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    ctx.strokeStyle = 'rgba(20,20,20,0.6)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(random() * w, random() * h);
      for (let k = 0; k < 4; k++) ctx.lineTo(random() * w, random() * h);
      ctx.stroke();
    }
  };

  it('is the roads kit\'s pit kind, the same strokes from the same draws as the pit\'s own was', () => {
    const [was, is] = [[], []];
    const [a, b] = [createRandom(2249), createRandom(2249)];
    pitsOwn(a, noting(was).createElement().getContext(), 64, 64);
    vi.stubGlobal('document', noting(is));
    const { image } = tarmacTexture(b, 'pit');
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    expect([image.width, image.height]).toEqual([64, 64]);
    expect(is).toEqual(was);
    expect(b()).toBe(a()); // as many drawn, so nothing dealt after it in the pit moves
    expect(() => tarmacTexture(null, 'pit')).toThrow(/random/);
  });

  it('is what the lumps at the pit\'s bellmouth are made of, and the pit has no tarmac of its own', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    expect(Object.keys(await import('../src/world/quarryTextures.ts'))).not.toContain('tarmacTexture');
    const { buildPitEntrance } = await import('../src/world/quarryProps.ts');
    const maps = new Set();
    buildPitEntrance({ ...headlessContext(), scene: new THREE.Scene(), fixedBox: () => {} }).traverse((o) => { if (o.isMesh && o.material.map) maps.add(o.material.map.name); });
    expect([...maps]).toContain('pit tarmac');
  });
});
