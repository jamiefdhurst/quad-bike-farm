import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { villageShape, streetLimitSigns } from '../src/world/village.ts';
import { streetFurnitureThings, lampSpots, limitSignSpots } from '../src/world/villagePlaces.ts';
import { limitSignTexture, villageSignTexture, VILLAGE_SIGN_DRAWS } from '../src/world/villageTextures.ts';
import { nationalLimitTexture, buildNationalLimitSign } from '../src/world/roadSigns.ts';
import { giveWayLetters, GIVE_WAY_SIGN } from '../src/world/giveWayFace.ts';
import { giveWayTexture } from '../src/world/roadSigns.ts';
import { limitPost, lampPost, villageSignAt } from '../src/world/villageFurniture.ts';
import { paletteMaterial } from '../src/world/kits/palette.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { pixelCanvas } from './helpers/pixelCanvas.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The speed limit discs and the village sign's back as real British signs (#1529). Jamie, on the street: "they shouldn't have anything other than the "30" on
// the white background, no grey top/bottom parts", "the black strike-through should also be thicker and go fully across", the village sign should "just be
// bare on the back", and the repeaters "could be affixed to the sides of lampposts".

const S = villageShape(LAYOUT);
const RED = '#c4171d';
const WHITE = '#f7f7f3';
const BLACK = '#111111';

/** What a face's picture is painted with: `at(x, y)` in the disc's own measure, 1 across with the middle at the origin and y up. */
function drawn(texture) {
  const canvases = [];
  vi.stubGlobal('document', { createElement: () => (canvases.push(pixelCanvas()), canvases.at(-1)) });
  texture();
  const c = canvases[0];
  return { size: c.width, at: (x, y) => c.pixel((x + 0.5) * c.width, (0.5 - y) * c.width) };
}

/** Every painted colour of a face with where it is, asked on a grid of `n` a side. */
function painted({ at }, n = 256) {
  const out = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, y] = [(i + 0.5) / n - 0.5, 0.5 - (j + 0.5) / n];
      out.push({ x, y, r: Math.hypot(x, y), colour: at(x, y) });
    }
  }
  return out;
}

describe('the faces of the speed limit discs', () => {
  const FACES = [['a 20', () => limitSignTexture(20)], ['a 30', () => limitSignTexture(30)], ['the national limit', () => nationalLimitTexture()]];

  it.each(FACES)('paints nothing outside the circle, and all of the inside: %s', (_name, texture) => {
    const face = drawn(texture);
    const pixels = painted(face);
    expect(pixels.filter((p) => p.r > 0.5 + 1 / face.size && p.colour !== null)).toEqual([]);
    expect(pixels.filter((p) => p.r < 0.5 - 1 / face.size && p.colour === null)).toEqual([]);
  });

  it.each([20, 30])('shows only the number in black on white in a red ring a tenth of the disc wide: %i', (mph) => {
    const pixels = painted(drawn(() => limitSignTexture(mph)));
    expect([...new Set(pixels.map((p) => p.colour))].filter(Boolean).sort()).toEqual([BLACK, RED, WHITE].sort());
    for (const p of pixels) {
      if (p.r > 0.405 && p.r < 0.495) expect(p.colour).toBe(RED);
      if (p.r < 0.395) expect(p.colour).not.toBe(RED);
    }
  });

  it.each([20, 30])('centres the number, half as tall as the white it stands on, clear of the ring: %i', (mph) => {
    const black = painted(drawn(() => limitSignTexture(mph))).filter((p) => p.colour === BLACK);
    const [x0, x1, y0, y1] = [Math.min(...black.map((p) => p.x)), Math.max(...black.map((p) => p.x)), Math.min(...black.map((p) => p.y)), Math.max(...black.map((p) => p.y))];
    expect(Math.abs(x0 + x1)).toBeLessThan(0.01);
    expect(Math.abs(y0 + y1)).toBeLessThan(0.01);
    expect((y1 - y0) / 0.8).toBeGreaterThan(0.47);
    expect((y1 - y0) / 0.8).toBeLessThan(0.53);
    expect(Math.max(...black.map((p) => p.r))).toBeLessThan(0.39);
  });

  it('draws the figures as heavy as Transport Heavy: a nought\'s sides a fifth of its height, and its middle open', () => {
    const { at } = drawn(() => limitSignTexture(20));
    const row = Array.from({ length: 1000 }, (_, i) => at(i / 1000 - 0.5 + 0.0005, 0)).slice(500); // across the nought's middle
    const runs = row.join().split(/(?:,?#f7f7f3,?|,?#c4171d,?)+/).filter(Boolean).map((r) => r.split(',').length / 1000 / 0.39);
    expect(runs).toHaveLength(2);
    for (const r of runs) expect(r).toBeCloseTo(0.2, 1);
  });

  it('refuses a figure it has no shape for', () => {
    expect(() => drawn(() => limitSignTexture(45))).toThrow(/no 4 is drawn/);
  });

  it('runs the national limit\'s band to the edge at both ends, top right to bottom left, with no ring', () => {
    const face = drawn(() => nationalLimitTexture());
    const pixels = painted(face);
    expect([...new Set(pixels.map((p) => p.colour))].filter(Boolean).sort()).toEqual([BLACK, WHITE].sort());
    for (const p of pixels.filter((q) => q.r < 0.495)) {
      const across = Math.abs(p.x - p.y) / Math.SQRT2; // from the diagonal's middle line
      if (across < 0.12) expect(p.colour, `${p.x}, ${p.y}`).toBe(BLACK);
      if (across > 0.13) expect(p.colour, `${p.x}, ${p.y}`).toBe(WHITE);
    }
  });
});

const M = new Proxy({}, { get: (t, k) => (t[k] ??= new THREE.MeshStandardMaterial({ name: String(k) })) });
function context() {
  const boxes = [];
  let draws = 0;
  return {
    M, S, heights: { heightAt: () => 0 }, furniture: new THREE.Group(), root: new THREE.Group(), groups: [], night: [], boxes,
    fixedBox: (...b) => void boxes.push(b), random: () => (draws++, 0.5), draws: () => draws,
  };
}
const named = (root, name) => {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverse((o) => o.name === name && out.push(o));
  return out;
};
const boxOf = (o) => new THREE.Box3().setFromObject(o);
const across = (disc) => boxOf(disc).getSize(new THREE.Vector3()).y;

describe('the discs as they stand', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each([
    ['a limit post', () => { const c = context(); limitPost(c, { x: 0, z: 0, yaw: 0, front: 30, back: 'national' }); return c.furniture; }, 2],
    ['a repeater on a lamp post', () => { const c = context(); limitPost(c, { x: 0, z: 0, yaw: 0, front: 20, back: 20, repeater: true, lamp: { x: 0, z: 0 } }); return c.furniture; }, 2],
    ['the national limit on Back Lane and the A-road', buildNationalLimitSign, 1],
  ])('has nothing standing in front of a face: %s', (_name, build, faces) => {
    const root = build();
    const discs = named(root, 'limitDisc');
    expect(discs).toHaveLength(faces);
    for (const disc of discs) {
      const looks = new THREE.Vector3(0, 0, 1).transformDirection(disc.matrixWorld);
      const middle = boxOf(disc).getCenter(new THREE.Vector3());
      const r = across(disc) / 2;
      for (let i = 0; i < 400; i++) {
        const [a, d] = [i * 2.399963, r * 0.98 * Math.sqrt(i / 400)];
        const from = middle.clone().add(new THREE.Vector3(Math.cos(a) * d * looks.z, Math.sin(a) * d, 0)).addScaledVector(looks, 1);
        const hit = new THREE.Raycaster(from, looks.clone().negate()).intersectObject(root, true)[0];
        expect(hit?.object).toBe(disc);
        expect(hit.face.materialIndex).toBe(1); // the printed face
      }
    }
    expect(coplanarOverlaps(root, { gap: 0.003, minArea: 2e-5, textured: true })).toEqual([]);
  });

  it('maps the picture onto the disc whole and the right way up, with a plain back and edge', () => {
    const [disc] = named(buildNationalLimitSign(), 'limitDisc');
    const { position, uv } = disc.geometry.attributes;
    const face = disc.geometry.groups.find((g) => g.materialIndex === 1);
    for (let i = face.start; i < face.start + face.count; i++) {
      const v = disc.geometry.index.getX(i);
      expect(uv.getX(v)).toBeCloseTo(position.getX(v) / 0.6 + 0.5, 6);
      expect(uv.getY(v)).toBeCloseTo(position.getY(v) / 0.6 + 0.5, 6);
    }
    const back = disc.geometry.groups.find((g) => g.materialIndex === 2);
    for (let i = back.start; i < back.start + back.count; i++) {
      const v = disc.geometry.index.getX(i);
      expect(uv.getY(v)).toBeCloseTo(position.getY(v) + 0.5, 6); // up the plate is up its texture, so the stains run down
    }
    expect([disc.material[0], disc.material[2]]).toEqual([paletteMaterial('galvanised'), paletteMaterial('galvanised')]);
  });

  it('shares one material a face between every sign that shows it', () => {
    const c = context();
    for (const x of [0, 5]) limitPost(c, { x, z: 0, yaw: 0, front: 20, back: 'national' });
    expect(new Set(named(c.furniture, 'limitDisc').map((d) => d.material[1])).size).toBe(2);
  });
});

describe('the repeaters', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('are strapped to the nearest lamp post on their own side within 10 m, and the street\'s one has no post left, nor a collider', () => {
    const spots = limitSignSpots(S);
    const lamps = lampSpots(S);
    expect(spots.map(({ lamp: _lamp, ...s }) => s)).toEqual(streetLimitSigns(S)); // nothing else about them moves
    const repeaters = spots.filter((s) => s.repeater);
    expect(repeaters).toHaveLength(1);
    for (const s of repeaters) {
      const side = S.roadAt(s.x, s.z).side;
      expect(side).toBe(-1); // the north, the left as you come in from the lane
      const far = lamps.filter((l) => S.roadAt(l.x, l.z).side === side).map((l) => Math.hypot(l.x - s.x, l.z - s.z));
      expect(Math.min(...far)).toBeLessThan(10);
      expect(Math.hypot(s.lamp.x - s.x, s.lamp.z - s.z)).toBe(Math.min(...far));
    }
    expect(streetFurnitureThings(S).filter((t) => t.name === "the village's 20 sign")).toHaveLength(4); // a pair at each end (#1530)
  });

  it('stand on a post of their own where no lamp post is near', () => {
    const dark = { ...S, road: S.road, builtAt: (x, z, r) => r === 0.3 || S.builtAt(x, z, r) }; // no lamp post is stood
    expect(lampSpots(dark)).toEqual([]);
    const s = limitSignSpots(dark).find((q) => q.repeater);
    expect(s.lamp).toBeUndefined();
    const c = context();
    limitPost(c, s);
    expect(c.boxes).toHaveLength(1);
    expect(boxOf(c.furniture).min.y).toBeLessThan(0);
  });

  it('are a third smaller than the signs where the limit starts, over a head, and touch the lamp post by two straps', () => {
    const c = context();
    limitPost(c, { x: 0, z: 0, yaw: 0, front: 20, back: 'national' });
    const whole = across(named(c.furniture, 'limitDisc')[0]);
    c.furniture.clear();
    c.boxes.length = 0;
    limitPost(c, { x: 3, z: 0, yaw: Math.PI / 2, front: 20, back: 20, repeater: true, lamp: { x: 0, z: 0 } });
    expect(c.boxes).toEqual([]);
    const discs = named(c.furniture, 'limitDisc');
    for (const d of discs) expect(across(d) / whole).toBeCloseTo(2 / 3, 2);
    for (const d of discs) expect(boxOf(d).min.y).toBeGreaterThan(2.1);
    expect(discs.map((d) => Math.round(new THREE.Vector3(0, 0, 1).transformDirection(d.matrixWorld).x)).sort()).toEqual([-1, 1]); // up the street and down it
    const lamp = context();
    lampPost(lamp, 0, 0, { x: 0, z: 4 });
    lamp.furniture.updateMatrixWorld(true);
    const straps = named(c.furniture, 'signStrap');
    expect(straps).toHaveLength(2);
    for (const strap of straps) {
      const at = strap.getWorldPosition(new THREE.Vector3());
      const shaft = new THREE.Raycaster(new THREE.Vector3(1, at.y, 0), new THREE.Vector3(-1, 0, 0)).intersectObject(lamp.furniture, true)[0];
      const outside = new THREE.Raycaster(new THREE.Vector3(1, at.y, 0), new THREE.Vector3(-1, 0, 0)).intersectObject(strap, true)[0];
      expect(shaft.point.x).toBeGreaterThan(0.05);
      expect(outside.point.x - shaft.point.x).toBeGreaterThan(0.002); // round it
      expect(outside.point.x - shaft.point.x).toBeLessThan(0.012); // and tight on it
    }
  });
});

describe('the village sign', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is lettered on the front alone, its back bare plate in the palette\'s grey', () => {
    const c = context();
    villageSignAt(c, 0, 0, 0);
    const lettered = [];
    c.root.updateMatrixWorld(true);
    c.root.traverse((o) => o.isMesh && c.night.some((n) => n.mat === o.material) && lettered.push(o));
    expect(lettered).toHaveLength(1);
    expect(new THREE.Vector3(0, 0, 1).transformDirection(lettered[0].matrixWorld).z).toBeCloseTo(1, 6);
    const [back] = named(c.root, 'villageSignBack');
    const hit = new THREE.Raycaster(new THREE.Vector3(0, 1.65, -3), new THREE.Vector3(0, 0, 1)).intersectObject(c.root, true)[0];
    expect(hit.object).toBe(back);
    expect(back.material.name).toMatch(/^palette paintedTimber/);
  });

  it('takes the draws its two faces took, so all after it stands where it stood', () => {
    let n = 0;
    villageSignTexture(() => (n++, 0.5));
    expect(n).toBe(VILLAGE_SIGN_DRAWS);
    const c = context();
    villageSignAt(c, 0, 0, 0);
    expect(c.draws()).toBe(2 * VILLAGE_SIGN_DRAWS);
  });

  it('keeps every sprig out of its stone: over the rim and down in front, never through a face', () => {
    const root = new THREE.Group();
    const M = new Proxy({}, { get: (t, k) => (t[k] ??= Object.assign(new THREE.MeshStandardMaterial(), { name: String(k) })) });
    villageSignAt({ root, S: { name: 'Nether Thornby' }, M, heights: { heightAt: () => 0 }, fixedBox: () => {}, groups: [], night: [], random: () => 0.5 }, 0, 0, 0);
    root.updateMatrixWorld(true);
    const meshes = [];
    root.traverse((o) => o.isMesh && meshes.push(o));
    const flowers = meshes.find((o) => o.material.name === 'bedding');
    const trough = meshes.map((o) => new THREE.Box3().setFromObject(o)).find((b) => b.max.x - b.min.x > 2.35 && b.max.y < 0.4 && b.min.y < 0.05);
    expect(trough).toBeDefined();
    const inside = trough.clone().expandByScalar(-0.001);
    const pos = flowers.geometry.getAttribute('position');
    const tri = new THREE.Triangle();
    let through = 0;
    let hanging = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(flowers.matrixWorld));
      tri.set(a, b, c);
      if (inside.intersectsTriangle(tri)) through++;
      if (Math.min(a.y, b.y, c.y) < trough.max.y && Math.min(a.z, b.z, c.z) > trough.max.z) hanging++;
    }
    expect(through).toBe(0);
    expect(hanging).toBeGreaterThan(8); // still trailing down the front
  });
});

describe('the give-way sign (#1531)', () => {
  const box = (word) => {
    const points = giveWayLetters().filter((l) => l.word === word).flatMap((l) => l.outlines.flat());
    const [xs, ys] = [0, 1].map((i) => points.map((p) => p[i]));
    return { points, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), foot: Math.max(...ys) };
  };

  it('has GIVE a good deal larger than WAY, one over the other, each on the sign\'s middle', () => {
    const [give, way] = [box('GIVE'), box('WAY')];
    expect((give.foot - give.top) / (way.foot - way.top)).toBeGreaterThan(1.3);
    expect(way.top).toBeGreaterThan(give.foot + 0.015);
    for (const w of [give, way]) expect(w.left + w.right).toBeCloseTo(0, 2);
  });

  it('keeps every letter 2 cm and more inside the white, clear of the red', () => {
    const { top, half, deep } = GIVE_WAY_SIGN.white;
    const lean = Math.hypot(half, deep);
    for (const word of ['GIVE', 'WAY']) {
      for (const [x, y] of box(word).points) {
        expect(y - top).toBeGreaterThan(0.02);
        expect(((half * (1 - (y - top) / deep) - Math.abs(x)) * deep) / lean, `${word} at (${x.toFixed(3)}, ${y.toFixed(3)})`).toBeGreaterThan(0.02);
      }
    }
  });

  it('is painted so: black letters on the white triangle, red round it and nothing outside', () => {
    const { at } = drawn(() => giveWayTexture());
    const sign = (x, y) => at(x / GIVE_WAY_SIGN.wide, 0.5 - y / GIVE_WAY_SIGN.high); // metres across from the middle and down from the top
    const { white } = GIVE_WAY_SIGN;
    expect(sign(0, white.top + 0.012)).toBe('#f6f6f0');
    expect(sign(0, white.top - 0.03)).toBe('#c01818');
    expect(sign(0, white.top + white.deep + 0.03)).toBe('#c01818');
    expect(sign(0.4, 0.6)).toBeNull();
    const i = giveWayLetters().find((l) => l.letter === 'I').outlines[0];
    expect(sign((i[0][0] + i[1][0]) / 2, (i[0][1] + i[2][1]) / 2)).toBe('#111');
  });
});
