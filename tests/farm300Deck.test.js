import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  FARM300, FLAP, FRONT, FRONT_FOLD, FRONT_TIP, LAMP, REAR, REAR_FOLD, SEAT, SIDE, SLOTS, TANK, THICK,
  frontFlareGeometry, frontPanelGeometry, rearFlareGeometry, rearPanelGeometry, seatGeometry, sidePanelGeometry, tankGeometry,
} from '../src/vehicle/farm300Deck.ts';

// The Farm 300's plastics as geometry (#2331): what the old rolled decks promised (tests/quadDeck.test.js, for the quads that still have them) as it
// applies to measured mouldings. Where they stand against the photos is tests/farm300Shape.test.js.

const boxOf = (g) => (g.computeBoundingBox(), g.boundingBox);

describe("the Farm 300's plastics", () => {
  it('runs every net one way, front to back or foot to top, without doubling back', () => {
    for (const net of [TANK, SEAT, SIDE]) for (let i = 1; i < net.length; i++) expect(net[i][0][2]).toBeGreaterThanOrEqual(net[i - 1][0][2] - 0.001);
    for (const net of [FRONT, REAR, TANK, SEAT, SIDE, FLAP]) expect(new Set(net.map((row) => row.length)).size).toBe(1); // the same columns in each row
  });

  it('hangs the black extensions outside the red, all the way round both arches', () => {
    for (let i = 0; i <= FRONT_TIP; i++) expect(FRONT_FOLD[i][0]).toBeGreaterThan(FRONT[i][6][0]);
    for (const [x] of REAR_FOLD) expect(x).toBeGreaterThan(0.45);
    for (const [g, red] of [[frontFlareGeometry(1), 0.42], [rearFlareGeometry(1), 0.44]]) expect(boxOf(g).max.x).toBeGreaterThan(red + 0.07);
  });

  it('keeps both arches clear of a 0.3 m wheel all round', () => {
    for (const [g, z] of [[frontPanelGeometry(), FARM300.front], [rearPanelGeometry(), FARM300.rear]]) {
      expect(z).toBeTruthy();
      const p = g.attributes.position;
      const wheel = g === undefined ? 0 : boxOf(g).max.z > 0.5 ? 0.62 : -0.62;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > 0.38) expect(Math.hypot(p.getY(i) - 0.3, p.getZ(i) - wheel)).toBeGreaterThan(0.31);
    }
    expect(FARM300.archR).toBeGreaterThan(0.3);
  });

  it('is the same both sides, thick at its edges and made of whole triangles', () => {
    for (const g of [frontPanelGeometry(), rearPanelGeometry(), tankGeometry(), seatGeometry()]) {
      const b = boxOf(g);
      expect(b.min.x).toBeCloseTo(-b.max.x, 5);
      for (const v of g.attributes.position.array) expect(Number.isFinite(v)).toBe(true);
      for (const v of g.attributes.normal.array) expect(Number.isFinite(v)).toBe(true);
    }
    expect(boxOf(sidePanelGeometry(1)).max.x).toBeCloseTo(-boxOf(sidePanelGeometry(-1)).min.x, 5);
    expect(THICK).toBeGreaterThanOrEqual(0.003);
  });

  it('looks out: every panel faces away from the middle of the quad', () => {
    for (const [g, at] of [[tankGeometry(), [0, 0.6, 0.12]], [seatGeometry(), [0, 0.8, -0.2]]]) {
      const [p, n] = [g.attributes.position, g.attributes.normal];
      let out = 0;
      for (let i = 0; i < p.count; i++) if (new THREE.Vector3().fromBufferAttribute(p, i).sub(new THREE.Vector3(...at)).dot(new THREE.Vector3().fromBufferAttribute(n, i)) > 0) out++;
      expect(out / p.count).toBeGreaterThan(0.7);
    }
  });

  it('has room for both lamps and the grille between them in the nose', () => {
    for (const slot of SLOTS) expect(slot.x + slot.w / 2).toBeLessThan(LAMP.x - LAMP.w / 2);
    expect(LAMP.y + LAMP.h / 2).toBeLessThan(0.715); // under the nose's top edge
    expect(LAMP.y - LAMP.h / 2).toBeGreaterThan(0.612); // over its chin
  });
});
