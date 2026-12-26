import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { padPieces, padHeight, halfWidth, buildFrontSeat, buildRearBench } from '../src/vehicle/detail/carSeats.ts';
import { buildDashMoulding, buildDashBlock, buildDashHood } from '../src/vehicle/detail/moulded.ts';
import { cardGeometry, buildDoorCard } from '../src/vehicle/detail/doorCards.ts';
import { buildSteeringWheel, broadSpoke } from '../src/vehicle/detail/steeringWheel.ts';
import { checkAt } from '../src/vehicle/detail/trim.ts';
import { FINCH_CABIN } from '../src/vehicle/finchBody.ts';

// The shapes a car's inside is made of (#2313): every one takes its numbers, so each is built here from the Finch's and from a second, made-up car's
// (wider, squarer seats, a deeper dash, a shorter door), which the other two cars will be.

beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), style: {} }) }));

const mat = () => new THREE.MeshStandardMaterial();
const seatMats = () => ({ cloth: mat(), plain: mat(), side: mat(), piping: mat(), metal: mat(), black: mat() });
const cardMats = () => ({ card: mat(), black: mat(), bright: mat() });
const box = (o) => new THREE.Box3().setFromObject(o);
const boxOf = (g) => { g.computeBoundingBox(); return g.boundingBox; };

const CUSHION = { w: 0.56, len: 0.5, corner: [0.02, 0.06], roll: 0.025, soft: 0.05, swell: 0.03, bow: 0.02, thick: [0.07, 0.08, 0.09], cloth: [[-0.18, -0.02], [0.02, 0.18]] };
const OTHER = {
  seat: { cushion: CUSHION, back: { ...CUSHION, w: 0.52, len: 0.66, narrow: 0.05 }, hinge: [-0.02, -0.01], lean: 0.32, below: 0.02, foot: -0.22 },
  bench: { cushion: { ...CUSHION, w: 1.2 }, back: { ...CUSHION, w: 1.2, len: 0.5 }, lean: 0.3 },
  door: { x: 0.7, from: -0.4, to: 0.4, foot: 0.3, top: 0.85, corner: 0.03, armrest: { from: -0.1, to: 0.2, y: 0.6, h: 0.05, out: 0.06 } },
};
const CARS = { finch: FINCH_CABIN, 'another car': OTHER };

describe.each(Object.entries(CARS))("the inside of %s, from its numbers", (_, car) => {
  it('makes each cushion and backrest the width and length it is given, soft at every edge', () => {
    for (const pad of [car.seat.cushion, car.seat.back, car.bench.cushion, car.bench.back]) {
      const { cloth, plain, side } = padPieces(pad);
      const all = boxOf(cloth).clone().union(boxOf(plain)).union(boxOf(side));
      expect(all.max.x - all.min.x).toBeGreaterThan(pad.w - 0.03);
      expect(all.max.x - all.min.x).toBeLessThan(pad.w + 0.02);
      expect(all.max.z - all.min.z).toBeCloseTo(pad.len, 1);
      for (const g of [cloth, plain, side]) expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true);
      const mid = (pad.cloth[0][0] + pad.cloth[0][1]) / 2;
      expect(padHeight(pad, mid, pad.len / 2)).toBeGreaterThan(padHeight(pad, halfWidth(pad, pad.len / 2), pad.len / 2) + pad.roll * 0.9);
    }
  });

  it('folds no part of a pad back over itself: the far face looks away from the one you sit on', () => {
    for (const pad of [car.seat.cushion, car.seat.back, car.bench.cushion]) {
      const g = padPieces(pad).side;
      const p = g.attributes.position;
      const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      let up = 0;
      for (let t = 0; t < g.index.count; t += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, g.index.getX(t + k)));
        const n = b.sub(a).cross(c.sub(a));
        if (n.y > n.length() * 0.6) up += n.length() / 2;
      }
      expect(up * 1e4).toBeLessThan(0.5); // cm2: Amy's toes in the back met such a fold under the front cushion
    }
  });

  it('stands the seat on the floor, its back tipping apart from its cushion, with the knob and catch on the door side', () => {
    for (const door of [1, -1]) {
      const { cushion, back } = buildFrontSeat(car.seat, { mats: seatMats(), door });
      expect(box(cushion).min.y).toBeCloseTo(car.seat.foot, 2);
      expect(back.userData.keep).toBe(true);
      const b = box(cushion);
      expect(door > 0 ? b.max.x + b.min.x : -(b.max.x + b.min.x)).toBeGreaterThan(0.01); // the knob sticks out on that side only
    }
    const light = buildFrontSeat(car.seat, { mats: seatMats(), fine: false });
    const triangles = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ?? m.geometry.attributes.position).count / 3; }); return n; };
    expect(triangles(light.cushion) + triangles(light.back)).toBeLessThan(700); // the one in a car going by
    expect(box(buildRearBench(car.bench, { mats: seatMats() })).max.x).toBeGreaterThan(car.bench.cushion.w / 2 - 0.02);
  });

  it('keeps everything that stands off a shut door clear of the ends of the dash', () => {
    const inSection = (section, z, y) => section.reduce((odd, [z1, y1], i) => {
      const [z0, y0] = section[(i + section.length - 1) % section.length];
      return (y1 > y) !== (y0 > y) && z < ((z0 - z1) * (y - y1)) / (y0 - y1) + z1 ? !odd : odd;
    }, false);
    const inside = [];
    for (const side of [1, -1]) {
      const card = buildDoorCard(car.door, { mats: cardMats(), side });
      card.updateMatrixWorld(true);
      card.traverse((o) => {
        const p = o.isMesh && o.geometry.attributes.position;
        for (let i = 0; p && i < p.count; i++) {
          const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
          if (Math.abs(v.x) > car.door.x - 0.012) continue; // the card itself, which the dash's end closes on
          if ((car.blocks ?? []).some((b) => v.x > b.x0 && v.x < b.x1 && inSection(b.section, v.z, v.y))) inside.push(v.toArray().map((n) => n.toFixed(3)).join());
        }
      });
    }
    expect(inside).toEqual([]);
  });

  it('lays a door card flat to its door, its foot rounded, the same both sides', () => {
    const g = boxOf(cardGeometry(car.door));
    expect([g.min.y, g.max.y].map((v) => +v.toFixed(3))).toEqual([car.door.foot, car.door.top]);
    const [left, right] = [1, -1].map((side) => box(buildDoorCard(car.door, { mats: cardMats(), side })));
    expect(left.min.x).toBeCloseTo(-right.max.x, 4);
    expect(car.door.x - left.min.x).toBeGreaterThan(car.door.armrest.out); // the armrest stands in to the car
  });
});

describe('a moulded dash', () => {
  const section = [[0.6, 0.9], [0.4, 0.92], [0.34, 0.86], [0.36, 0.7], [0.5, 0.66]];
  it('runs from end to end at each station it is given, closed at both ends', () => {
    const b = box(buildDashMoulding([{ x: 0.7, section }, { x: -0.7, section }], mat()));
    expect([b.min.x, b.max.x].map((v) => +v.toFixed(3))).toEqual([-0.7, 0.7]);
    expect(b.max.y).toBeCloseTo(0.92, 3);
  });

  it('eases the long edges of a solid block without making it any bigger than it is asked to be', () => {
    const b = box(buildDashBlock({ x0: 0.2, x1: 0.4, section }, mat()));
    expect(b.min.x).toBeCloseTo(0.2, 3);
    expect(b.max.x).toBeCloseTo(0.4, 3);
    expect(b.max.y).toBeLessThanOrEqual(0.9201);
  });

  it('stands a hood out of it as wide as its widest ring', () => {
    const b = box(buildDashHood(FINCH_CABIN.hood, mat()));
    expect(b.max.x - b.min.x).toBeCloseTo(Math.max(...FINCH_CABIN.hood.map((r) => r.w)), 2);
  });
});

describe('the broad-spoked wheel', () => {
  it('is the size it is asked for, its moulding drooping from the middle to the rim', () => {
    const b = box(buildSteeringWheel({ r: 0.18, style: 'broad' }));
    expect(b.max.x - b.min.x).toBeGreaterThan(0.36);
    expect(b.max.x - b.min.x).toBeLessThan(0.4);
    const half = broadSpoke(0.18);
    const out = half.reduce((m, p) => (p[0] > m[0] ? p : m));
    expect(out[1]).toBeLessThan(half[0][1]); // lower at the rim than at the top of the middle
  });
});

describe('houndstooth', () => {
  it('is half dark and half light, and repeats without a seam', () => {
    let dark = 0;
    for (let x = 0; x < 64; x++) {
      for (let y = 0; y < 64; y++) {
        if (checkAt(x + 0.5, y + 0.5, 64) < 0.3) dark++;
        expect(checkAt(x + 2.5, y + 0.5, 64) < 0.3).toBe(checkAt(x + 66.5, y + 0.5, 64) < 0.3);
      }
    }
    expect(dark / 4096).toBeGreaterThan(0.45);
    expect(dark / 4096).toBeLessThan(0.6);
  });
});
