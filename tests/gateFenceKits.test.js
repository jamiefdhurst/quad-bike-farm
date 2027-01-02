import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { Parts } from '../src/world/parts.ts';
import { GATE_POST_KINDS, GATE_LEAF_KINDS, gatePostPieces, gateLeafPieces, addPieces, gatePost, buildBridleGate } from '../src/world/kits/gates.ts';
import { FENCE_POST_KINDS, fencePostPieces, fenceRailGeometry, addPost, WIRE_FENCE } from '../src/world/kits/fencing.ts';

// The gates and fencing kits by thing (#1415): every kind of post, leaf and rail the farm has, from one place.

beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

const bounds = (pieces) => {
  const box = new THREE.Box3();
  for (const p of pieces) {
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox);
  }
  return box;
};

describe('the gates kit', () => {
  it('stands every kind of post on the ground at its origin, a little of it sunk, and builds every kind of leaf from its hinge', () => {
    for (const kind of GATE_POST_KINDS) {
      const b = bounds(gatePostPieces(kind, { side: -1 }));
      expect(b.min.y, kind).toBeLessThan(0.01);
      expect(b.max.y, kind).toBeGreaterThan(1.3);
      expect(Math.abs(b.min.x + b.max.x) / 2, kind).toBeLessThan(0.1); // on its own axis
    }
    expect(bounds(gateLeafPieces('five-bar', 3)).max.z).toBeCloseTo(3, 5);
    expect(bounds(gateLeafPieces('yard', 2.4)).max.x).toBeCloseTo(2.4, 3); // its rails run the whole length
    for (const kind of GATE_LEAF_KINDS) expect(bounds(gateLeafPieces(kind, 2)).max.y, kind).toBeCloseTo(1.2, 0);
  });

  it('braces a five-bar leaf up from the hinge end\'s foot to the latch end\'s top, and runs a steel leaf the way it is told', () => {
    const brace = gateLeafPieces('five-bar', 3)[7].geo; // after the five bars and the two stiles
    const pos = brace.getAttribute('position');
    let low = 0;
    for (let i = 1; i < pos.count; i++) if (pos.getY(i) < pos.getY(low)) low = i;
    expect(pos.getZ(low)).toBeLessThan(0.5); // its foot at the hinge end, z = 0, so it holds the latch end up
    expect(bounds(gateLeafPieces('steel', 2, { dir: -1 })).max.x).toBeLessThan(0.1);
    expect(bounds(gateLeafPieces('steel', 2, { dir: 1 })).min.x).toBeGreaterThan(-0.1);
  });

  it.each([['one that does not latch', {}], ['one that latches', { latch: 1 }]])('runs the grain along a five-bar leaf\'s rails and brace, %s: the texture\'s v goes the length of their broad faces (#2109)', (_, opts) => {
    const lying = gateLeafPieces('five-bar', 3, opts).filter(({ role, geo }) => {
      geo.computeBoundingBox();
      return role === 'wood' && geo.boundingBox.max.z - geo.boundingBox.min.z > 2;
    });
    expect(lying).toHaveLength(6); // five rails and the brace
    for (const [i, { geo }] of lying.entries()) {
      const { position: p, normal: n, uv } = geo.attributes;
      const broad = [...Array(p.count).keys()].filter((k) => Math.abs(n.getX(k)) > 0.99);
      expect(broad).toHaveLength(8);
      for (const k of broad) for (const j of broad) {
        if (n.getX(k) !== n.getX(j)) continue;
        const along = Math.abs(p.getZ(k) - p.getZ(j)) > 1;
        // From one end to the other v goes at least the rail's length; from its foot to its top v stands still and u goes no more than its height.
        if (along) expect(Math.abs(uv.getY(k) - uv.getY(j)), `${i}`).toBeGreaterThan(2.8);
        else expect(Math.abs(uv.getY(k) - uv.getY(j)), `${i}`).toBeCloseTo(0, 6);
        expect(Math.abs(uv.getX(k) - uv.getX(j)), `${i}`).toBeLessThan(0.12);
      }
    }
  });

  it('refuses a kind it has not got, and a piece with no material to take', () => {
    expect(() => gatePostPieces('marble')).toThrow(/marble/);
    expect(() => gateLeafPieces('kissing', 1)).toThrow(/kissing/);
    expect(() => addPieces(new Parts(), { concrete: new THREE.MeshStandardMaterial() }, gatePostPieces('precast'))).toThrow(/earth/);
  });

  it('places and turns the pieces it adds: a precast post set at (5, 2, -3) stands there', () => {
    const parts = new Parts();
    const mats = { concrete: new THREE.MeshStandardMaterial(), earth: new THREE.MeshStandardMaterial() };
    addPieces(parts, mats, gatePostPieces('precast', { h: 1.8, sink: 0.45 }), 5, 2, -3, Math.PI / 4);
    const box = new THREE.Box3().setFromObject(parts.build());
    expect(box.min.y).toBeCloseTo(2 - 0.45, 3);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(5, 3);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(-3, 3);
  });

  it('names a gritstone post\'s parts, with hinges on the hinge post and a catch on the other', () => {
    const mats = { stone: new THREE.MeshStandardMaterial(), iron: new THREE.MeshStandardMaterial(), mortise: new THREE.MeshStandardMaterial() };
    const names = (side) => gatePost('gritstone', mats, { side }).children.map((m) => m.name);
    expect(names(1)).toEqual(['postShaft', 'postCollar', 'postDome', 'hinges', 'hingeStrap']);
    expect(names(-1)).toEqual(['postShaft', 'postCollar', 'postDome', 'catch', 'mortise']);
  });

  it('builds the bridle gate whole: two posts and its leaf between them', () => {
    const g = buildBridleGate(() => 0.5);
    expect(g.name).toBe('bridleGate');
    const box = new THREE.Box3().setFromObject(g);
    expect(box.max.z - box.min.z).toBeCloseTo(1.4 + 0.16 + 0.2, 3); // the gap, each post's offset and its 20 cm iron cap
  });
});

describe('the fencing kit', () => {
  it('stands a line post and a capped post on the ground at their origins, and refuses a kind it has not got', () => {
    for (const kind of FENCE_POST_KINDS) {
      const b = bounds(fencePostPieces(kind));
      expect(b.min.y, kind).toBeLessThan(0);
      expect(b.max.y, kind).toBeGreaterThan(1);
    }
    expect(bounds(fencePostPieces('line')).max.y).toBeCloseTo(WIRE_FENCE.postHeight, 5);
    expect(bounds(fencePostPieces('capped', { height: 1.05 })).max.y).toBeCloseTo(1.05 + 0.085, 5);
    expect(() => fencePostPieces('picket')).toThrow(/picket/);
  });

  it('lays a down post low and at a slant, and a rail or a board its span long', () => {
    const parts = new Parts();
    addPost(parts, { post: new THREE.MeshStandardMaterial() }, 0, 0, 0, { down: true });
    const box = new THREE.Box3().setFromObject(parts.build());
    expect(box.max.y).toBeLessThan(WIRE_FENCE.postHeight);
    fenceRailGeometry(1.6).computeBoundingBox();
    const rail = fenceRailGeometry(1.6, 'board');
    rail.computeBoundingBox();
    expect(rail.boundingBox.max.z - rail.boundingBox.min.z).toBeCloseTo(1.6, 5);
    expect(rail.boundingBox.max.y - rail.boundingBox.min.y).toBeCloseTo(0.2, 5);
  });
});
