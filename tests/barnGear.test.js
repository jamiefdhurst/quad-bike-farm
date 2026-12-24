import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { barnGearPieces, lampPoleParts, lampMaterials, poleMaterials, POLE } from '../src/world/yardKit.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// Nothing of the barn wall's gear or the floodlight's pole stands clear of the ground, the wall or the part it hangs on (#1405): each piece is
// built as the yard builds it, on ground that falls both ways as a yard does, and every gap is measured between the pieces' own surfaces, in mm.

/** The ground the gear stands on, in its frame: falling 1 in 80 along the wall and 1 in 100 out from it. */
const floor = (x, z) => 0.0125 * x - 0.01 * z;

/** Every triangle of `geos`, as three's Triangle. */
function triangles(geos) {
  const out = [];
  for (const g of geos) {
    const p = g.getAttribute('position');
    const n = g.index ? g.index.count : p.count;
    const v = (i) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i);
    for (let i = 0; i + 2 < n; i += 3) out.push(new THREE.Triangle(v(i), v(i + 1), v(i + 2)));
  }
  return out;
}

const boxOf = (tris, margin = 0) => {
  const box = new THREE.Box3();
  for (const t of tris) box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
  return box.expandByScalar(margin);
};

/** Whether an edge of a triangle of `a` passes through a triangle of `b`. */
function crosses(a, b) {
  const near = boxOf(b, 0.001);
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const seg = new THREE.Box3();
  for (const t of a) {
    for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
      const len = p.distanceTo(q);
      if (!len || !seg.setFromPoints([p, q]).intersectsBox(near)) continue;
      ray.set(p, q.clone().sub(p).divideScalar(len));
      for (const u of b) if (ray.intersectTriangle(u.a, u.b, u.c, false, hit) && hit.distanceTo(p) <= len) return true;
    }
  }
  return false;
}

/** The gap between two pieces' surfaces in mm: 0 where they meet or one runs into the other, else the nearest a corner of one comes to the other. */
function gapMm(a, b) {
  const [ta, tb] = [triangles(a), triangles(b)];
  if (crosses(ta, tb) || crosses(tb, ta)) return 0;
  let d = Infinity;
  const c = new THREE.Vector3();
  for (const [from, to] of [[ta, tb], [tb, ta]]) {
    const near = boxOf(to, 0.1);
    for (const t of from) for (const v of [t.a, t.b, t.c]) if (near.containsPoint(v)) for (const u of to) d = Math.min(d, u.closestPointToPoint(v, c).distanceTo(v));
  }
  return Math.round(d * 10000) / 10;
}

/** The lowest any corner of `geos` comes to `ground` under it, in mm (negative when sunk into it). */
function aboveMm(geos, ground) {
  let low = Infinity;
  for (const g of geos) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) low = Math.min(low, p.getY(i) - ground(p.getX(i), p.getZ(i)));
  }
  return Math.round(low * 10000) / 10;
}

const minZ = (geos) => Math.min(...geos.map((g) => (g.computeBoundingBox(), g.boundingBox.min.z)));

describe("the barn wall's gear meets what it stands on and hangs from (#1405)", () => {
  let gear;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const mat = () => new THREE.MeshStandardMaterial();
    const pieces = barnGearPieces({ timber: mat(), worn: mat(), steel: mat() }, floor);
    gear = (name) => {
      const parts = pieces.get(name);
      if (!parts) throw new Error(`no piece ${name}`);
      return parts.map(([, geo]) => geo);
    };
  });

  it.each([
    ['bracket', 'backplate'], ['axle', 'bracket'], ['drum', 'axle'], ['woundHose', 'drum'], ['crank', 'axle'], ['hoseTail', 'woundHose'],
    ['nozzle', 'hoseTail'], ['water', 'bucket'], ['broomHead', 'broomHandle'], ['shovelBlade', 'shovelShaft'], ['twine', 'nail'],
  ])('the %s meets the %s', (a, b) => {
    expect(gapMm(gear(a), gear(b)), `${a} to ${b}, mm`).toBe(0);
  });

  it.each(['bucket', 'hoseTail', 'nozzle', 'broomHead', 'shovelBlade'])('the %s stands on the ground, not clear of it and no more than 8 mm into it', (name) => {
    const mm = aboveMm(gear(name), floor);
    expect(mm, `${name}'s lowest point above the ground, mm`).toBeLessThanOrEqual(1);
    expect(mm).toBeGreaterThanOrEqual(-8);
  });

  it('fixes the reel\'s backplate and the nail into the wall, and leans the broom\'s and the shovel\'s handles on it', () => {
    expect(minZ(gear('backplate'))).toBeLessThanOrEqual(0);
    expect(minZ(gear('nail'))).toBeLessThan(0);
    for (const name of ['broomHandle', 'shovelShaft']) {
      expect(minZ(gear(name)) * 1000, `${name}'s nearest to the wall, mm`).toBeGreaterThanOrEqual(0);
      expect(minZ(gear(name)) * 1000).toBeLessThanOrEqual(2);
    }
  });
});

describe("the yard's floodlight is joined onto the top of its pole (#1405)", () => {
  let pole;
  let parts;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const random = streamFor('barnGearTest');
    parts = lampPoleParts(lampMaterials(random), ...Object.values(poleMaterials(random))).parts;
    pole = (name) => parts.filter((p) => p.name === name).map((p) => p.geo);
  });

  it.each([
    ['band', 'pole'], ['bracket', 'band'], ['lamp', 'bracket'], ['pir', 'lamp'], ['junction', 'pole'], ['conduit', 'pole'], ['conduit', 'junction'],
    ['cable', 'conduit'], ['cable', 'lamp'], ['collar', 'pole'],
  ])('the %s meets the %s', (a, b) => {
    expect(gapMm(pole(a), pole(b)), `${a} to ${b}, mm`).toBe(0);
  });

  it('stands the collar in the ground, and nothing stands out past the lamp: the pole\'s top no more than 15 cm over it, nothing 60 cm out', () => {
    expect(aboveMm(pole('collar'), () => 0)).toBeLessThan(0);
    const lamp = new THREE.Box3();
    for (const g of pole('lamp')) lamp.union((g.computeBoundingBox(), g.boundingBox));
    const top = POLE.h - POLE.sunk + 0.05;
    expect(top - lamp.max.y).toBeLessThanOrEqual(0.15);
    for (const { geo } of parts) {
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) expect(Math.hypot(p.getX(i), p.getZ(i))).toBeLessThan(0.6);
    }
  });
});
