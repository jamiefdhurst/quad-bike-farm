import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, A_ROAD_PLAN } from '../src/world/layout.ts';
import { roadNetwork, pointAt } from '../src/world/roads.ts';
import { junctionSites, junctionFittings, directionSignsOf, placeFlagFaces } from '../src/world/aRoadFittings.ts';
import { plateOutline, wordsWide } from '../src/world/directionFaces.ts';
import { printSigns, standSign, buildDirectionSign } from '../src/world/directionSigns.ts';
import { A_ROAD_HEDGE_HEIGHT } from '../src/world/aRoadProps.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { sAlong } from '../src/world/laneSigns.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The A-road's direction signs at Nether Thornby's turning (#1532). Jamie: "Can it be a normal road sign on the other side of the road as you'd see in the UK,
// with a sign pointing to Nether Thornby as well?"; "We need to create a number for the A-road for the signs too".

const net = roadNetwork(LAYOUT);
const a = net.road('aRoad');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const sites = junctionSites(net, LAYOUT.junctions);
const village = sites.find((s) => s.id === 'village');
const signs = directionSignsOf(net, LAYOUT);
const [northbound, southbound] = signs.filter((s) => s.kind === 'advance');
const towns = signs.find((s) => s.kind === 'towns');
const flag = junctionFittings(sites).find((f) => f.kind === 'placeFlag');
const looks = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
const readersRight = (yaw) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) }); // where the right of a face is, in the world
const dot = (p, q) => p.x * q.x + p.z * q.z;
const words = (face) => face.texts.map((t) => t.text);

/** The way each place lies from the turning, from the plan: the first junction is up the road, so its town is north; the village is back along the street. */
const LIES = { Kelby: { x: -village.aDir.x, z: -village.aDir.z }, Ashwell: village.aDir, 'Nether Thornby': { x: -village.out.x, z: -village.out.z } };

describe('what the signs say', () => {
  it('each way before the turning: the road\'s number, the next town that way, and the village on the side it lies', () => {
    expect(village.aDir.z).toBeGreaterThan(0.9); // the A-road runs south, so its way is Ashwell's
    for (const [sign, town] of [[southbound, 'Ashwell'], [northbound, 'Kelby']]) {
      const [face] = sign.faces;
      expect(words(face).sort()).toEqual([A_ROAD_PLAN.number, town, 'Nether', 'Thornby'].sort());
      const ahead = { x: -looks(sign.yaw).x, z: -looks(sign.yaw).z };
      expect(dot(ahead, LIES[town])).toBeGreaterThan(0.95); // the town over the arrow is the one they are heading for
      const mid = (t) => t.x + (wordsWide(t.text) / 2) * t.sw;
      const at = Object.fromEntries(face.texts.map((t) => [t.text, mid(t)]));
      const side = Math.sign(dot(readersRight(sign.yaw), LIES['Nether Thornby']));
      expect(Math.sign(at.Thornby - at[town])).toBe(side);
      // The arrow up to the town, and the thinner arm out to the village.
      const [up, arm] = face.arms.map((m) => m.points);
      const tip = up.reduce((p, q) => (q[1] > p[1] ? q : p));
      expect(tip[0]).toBeCloseTo(at[town], 2);
      const out = arm.reduce((p, q) => ((q[0] - p[0]) * side > 0 ? q : p));
      expect((out[0] - tip[0]) * side).toBeGreaterThan(0.5);
      const wide = (pts, k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
      expect(wide(arm, 1)).toBeLessThan(wide(up, 0) * 0.6);
    }
  });

  it('green with a white border, the towns in white, the number in yellow in a box, the village on a white panel', () => {
    for (const { faces: [face] } of [southbound, northbound]) {
      expect([face.ground, face.border]).toEqual(['#0d5138', '#f6f6f1']);
      const colour = Object.fromEntries(face.texts.map((t) => [t.text, t.colour]));
      expect(colour[A_ROAD_PLAN.number]).toBe('#f5c81c');
      expect(colour.Kelby ?? colour.Ashwell).toBe('#f6f6f1');
      const inside = (t) => face.panels.find((p) => t.x > p.x && t.x + wordsWide(t.text) * t.sw < p.x + p.w && t.y > p.y && t.y + 5.6 * t.sw < p.y + p.h);
      expect(inside(face.texts.find((t) => t.text === A_ROAD_PLAN.number))).toMatchObject({ border: '#f6f6f1', fill: '#0d5138' });
      for (const w of ['Nether', 'Thornby']) expect(inside(face.texts.find((t) => t.text === w))).toMatchObject({ fill: '#f6f6f1' });
    }
  });

  it('across from the street: a flag to each town with the number and the miles, each pointing the way it lies', () => {
    expect(towns.faces.map(words)).toEqual([[A_ROAD_PLAN.number, 'Kelby', '4'], [A_ROAD_PLAN.number, 'Ashwell', '3']]);
    towns.faces.forEach((face, i) => {
      const way = LIES[['Kelby', 'Ashwell'][i]];
      expect(dot(readersRight(towns.yaw), way) * (face.end === 'right' ? 1 : -1)).toBeGreaterThan(0.95);
    });
  });

  it('at the turning: Nether Thornby both ways, black on white, its point up the street on both faces', () => {
    const [ahead, behind] = placeFlagFaces('village', flag.place);
    for (const face of [ahead, behind]) {
      expect(words(face)).toEqual(['Nether Thornby']);
      expect([face.ground, face.border, face.texts[0].colour]).toEqual(['#f6f6f1', '#111111', '#111111']);
    }
    expect([ahead.end, behind.end]).toEqual(['right', 'left']);
    expect(dot(readersRight(flag.yaw), LIES['Nether Thornby'])).toBeGreaterThan(0.99);
  });

  it('every letter inside its board and none over another', () => {
    for (const face of [...signs.flatMap((s) => s.faces), ...placeFlagFaces('village', 'Nether Thornby')]) {
      const edge = plateOutline(face, face.line);
      const inside = (x, y) => edge.every(([x0, y0], i) => { const [x1, y1] = edge[(i + 1) % edge.length]; return (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0) > -1e-9; });
      // (a y's tail and a clear stroke's width under it)
      const boxes = face.texts.map((t) => [t.x, t.y - (t.text.includes('y') ? 2.4 : 0) * t.sw, t.x + wordsWide(t.text) * t.sw, t.y + 5.6 * t.sw]);
      for (const [x0, y0, x1, y1] of boxes) for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) expect(inside(x, y), face.id).toBe(true);
      boxes.forEach((p, i) => boxes.slice(i + 1).forEach((q) => expect(p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3], face.id).toBe(false)));
    }
  });
});

/** Whether the line from `p` to `q` touches the convex `corners`. */
function crosses(p, q, corners) {
  let [t0, t1] = [0, 1];
  const area = corners.reduce((sum, [x, z], i) => { const [nx, nz] = corners[(i + 1) % corners.length]; return sum + x * nz - nx * z; }, 0);
  for (let i = 0; i < corners.length; i++) {
    const [x0, z0] = corners[i];
    const [x1, z1] = corners[(i + 1) % corners.length];
    const inside = (o) => ((x1 - x0) * (o.z - z0) - (z1 - z0) * (o.x - x0)) * Math.sign(area);
    const [da, db] = [inside(p), inside(q)];
    if (da < 0 && db < 0) return null;
    if (da < 0) t0 = Math.max(t0, da / (da - db));
    else if (db < 0) t1 = Math.min(t1, da / (da - db));
  }
  return t0 <= t1 ? [t0, t1] : null;
}

describe('where the signs stand', () => {
  const ends = (s) => { const r = readersRight(s.yaw); const w = Math.max(...s.faces.map((f) => f.w)) / 2; return [-w, 0, w].map((o) => ({ x: s.x + r.x * o, z: s.z + r.z * o })); };

  it('off the tarmac, on the verge, the advance signs on their drivers\' left 60 m before the turning and facing them', () => {
    for (const s of signs) for (const p of [...ends(s), ...s.posts]) expect(net.onCarriageway(p.x, p.z), `${s.kind} ${s.faces[0].id}`).toBeNull();
    for (const [s, way] of [[southbound, 1], [northbound, -1]]) {
      const at = sAlong(a, s.x, s.z);
      const p = pointAt(a, at);
      const heading = { x: p.tx * way, z: p.tz * way };
      expect(dot(looks(s.yaw), heading)).toBeLessThan(-0.99);
      expect((village.aS - at) * way).toBeGreaterThan(50);
      const left = { x: heading.z, z: -heading.x };
      const off = ends(s).map((e) => dot({ x: e.x - p.x, z: e.z - p.z }, left) - a.halfWidth);
      expect(Math.min(...off)).toBeGreaterThan(0.45);
      expect(Math.max(...off)).toBeLessThan(3.5);
    }
  });

  it('the towns\' flags straight across the A-road from the street, facing who comes out of it', () => {
    expect(dot(looks(towns.yaw), village.out)).toBeLessThan(-0.99);
    const [dx, dz] = [towns.x - village.mouth.x, towns.z - village.mouth.z];
    expect(dx * village.out.x + dz * village.out.z).toBeGreaterThan(a.halfWidth + 1);
    expect(Math.abs(dx * village.left.x + dz * village.left.z)).toBeLessThan(0.1);
  });

  // The sight lines run in three dimensions, as a hedge hides what is lower than it and the northbound sign stands over one.
  it('hidden by nothing from 40 m back: a hedge, a trunk, the bus bay\'s flag, a post or another sign', () => {
    const own = (t, s) => s.posts.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 0.01);
    const ahead = (way, s, back) => { const p = pointAt(a, sAlong(a, s.x, s.z) - way * back); return { x: p.x + p.tz * way * 1.8, z: p.z - p.tx * way * 1.8 }; };
    const streetward = (back) => ({ x: village.mouth.x - village.out.x * back + village.left.x * 1.1, z: village.mouth.z - village.out.z * back + village.left.z * 1.1 });
    const views = [
      ...[40, 30, 20, 12].map((d) => [southbound, ahead(1, southbound, d)]), ...[40, 30, 20, 12].map((d) => [northbound, ahead(-1, northbound, d)]),
      ...[34, 25, 15, 8].map((d) => [towns, streetward(d)]),
    ];
    const near = farmPlacements(LAYOUT).filter((t) => t.solid !== false && Math.hypot(t.x - village.mouth.x, t.z - village.mouth.z) < 130);
    let hedges = 0;
    for (const [s, eye] of views) {
      const eyeY = heights.heightAt(eye.x, eye.z) + 1.2;
      for (const end of ends(s)) {
        for (const t of near) {
          if (own(t, s)) continue;
          const hit = crosses(eye, end, t.corners);
          if (!hit) continue;
          const top = heights.heightAt(t.x, t.z) + (/hedge$/.test(t.name) ? A_ROAD_HEDGE_HEIGHT + 0.15 : 4);
          const footY = heights.heightAt(s.x, s.z) + s.foot;
          if (/hedge$/.test(t.name)) hedges++;
          for (const k of hit) expect(eyeY + (footY - eyeY) * k, `${s.faces[0].id} from ${Math.hypot(eye.x - s.x, eye.z - s.z).toFixed(0)} m behind ${t.name}`).toBeGreaterThan(top);
        }
      }
    }
    expect(hedges).toBeGreaterThan(0); // the northbound one is seen over its hedge
  });
});

describe('how the signs are built', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('stands each on two posts down into its own ground, held by two channels behind, its back and edge plain steel', () => {
    for (const s of signs) {
      const parts = standSign(s.faces, printSigns(s.faces), s.foot, [{ x: -0.5, ground: -0.3 }, { x: 0.5, ground: 0.2 }]);
      const pos = parts.steel.getAttribute('position');
      const lowest = (x) => { let low = Infinity; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - x) < 0.06) low = Math.min(low, pos.getY(i)); return low; };
      expect(lowest(-0.5)).toBeCloseTo(-0.7, 3);
      expect(lowest(0.5)).toBeCloseTo(-0.2, 3);
      // What is printed looks along +z, in front of all the steel; the boards' backs and edges are the sheet's plain grey.
      const sheet = printSigns(s.faces);
      const [pos2, normal, uv] = ['position', 'normal', 'uv'].map((n) => parts.printed.getAttribute(n));
      const within = (f, i) => uv.getX(i) > f.u - 1e-6 && uv.getX(i) < f.u + f.du + 1e-6 && uv.getY(i) > f.v - 1e-6 && uv.getY(i) < f.v + f.dv + 1e-6;
      parts.steel.computeBoundingBox();
      let front = 0;
      for (let i = 0; i < pos2.count; i++) {
        const printed = [...sheet.faces.values()].some((f) => within(f, i));
        expect(printed || within(sheet.grey, i)).toBe(true);
        // Nothing grey looks the way the face does: a plate's front half a millimetre behind it showed through from 40 m.
        if (!printed) { expect(normal.getZ(i)).toBeLessThan(0.5); continue; }
        front++;
        expect(normal.getZ(i)).toBeCloseTo(1, 5);
        expect(pos2.getZ(i)).toBeGreaterThan(parts.steel.boundingBox.max.z);
      }
      expect(front).toBeGreaterThan(0);
    }
  });

  it('prints every face apart from the others on one sheet', () => {
    const all = [...signs.flatMap((s) => s.faces), ...placeFlagFaces('village', 'Nether Thornby')];
    const { faces, grey } = printSigns(all);
    expect(faces.size).toBe(all.length);
    const at = [...faces.values(), grey];
    for (const f of at) expect(f.u >= 0 && f.v >= 0 && f.u + f.du <= 1 && f.v + f.dv <= 1).toBe(true);
    at.forEach((p, i) => at.slice(i + 1).forEach((q) => expect(p.u < q.u + q.du && q.u < p.u + p.du && p.v < q.v + q.dv && q.v < p.v + p.dv).toBe(false)));
  });

  it('is two meshes a sign, one of boards and one of steel, and few triangles', () => {
    const g = buildDirectionSign(towns.faces);
    const meshes = [];
    g.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes).toHaveLength(2);
    const count = (m) => (m.geometry.index ?? m.geometry.getAttribute('position')).count / 3;
    expect(meshes.reduce((n, m) => n + count(m), 0)).toBeLessThan(800);
    expect(new THREE.Box3().setFromObject(g).min.y).toBeLessThan(-0.2);
  });
});
