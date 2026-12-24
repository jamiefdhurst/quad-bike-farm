import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { bayPlaces, buildBayKit, gullyPlace, KERB, STOP, TRAY } from '../src/world/bayKit.ts';
import { barnShape, barnFrame } from '../src/world/barn.ts';
import { SLAB_TOP } from '../src/world/barnBuild.ts';
import { FarDetail, pixelsPerRadian, SPECK_LAYER } from '../src/world/farDetail.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The barn's working bays are marked with a wheel stop, corner kerbs, an oil stain and a drip tray, not paint (#404, #817).
const L = { ...LAYOUT, ...LAYOUT.barnLocal };
const bays = [L.bay, L.bay2];
const pit = L.shed.pit;
const inRect = (r, x, z, m = 0) => Math.abs(x - r.x) <= r.halfX + m && Math.abs(z - r.z) <= r.halfZ + m;

describe('the kit for each bay', () => {
  it('has a wheel stop across the back and four corner kerbs, all inside the bay', () => {
    for (const bay of bays) {
      const p = bayPlaces(bay);
      expect(p.back.x).toBeLessThan(bay.x - bay.halfX + 0.6); // at the west end, the end a quad nosing in from the door reaches
      expect(p.back.width).toBeLessThan(bay.halfZ * 2); // not wall to wall: a quad can be walked round
      expect(p.corners).toHaveLength(4);
      for (const c of p.corners) {
        expect(inRect(bay, c.x + c.sx * KERB.arm, c.z + c.sz * KERB.arm)).toBe(true);
        expect(KERB.h).toBeLessThan(0.1); // low enough to drive a quad over
      }
      expect(STOP.h).toBeLessThanOrEqual(0.12);
    }
  });
  it('keeps the oil stain and the drip tray clear of the pit in the big bay', () => {
    const p = bayPlaces(L.bay2);
    for (const spot of [p.stain, p.tray]) {
      const inPit = Math.abs(spot.x - pit.x) < pit.halfX + 0.5 && Math.abs(spot.z - pit.z) < pit.halfZ + 0.5;
      expect(inPit, JSON.stringify(spot)).toBe(false);
    }
  });
  it('puts the stain and the tray inside the bay', () => {
    for (const bay of bays) {
      const p = bayPlaces(bay);
      expect(inRect(bay, p.stain.x, p.stain.z)).toBe(true);
      expect(inRect(bay, p.tray.x, p.tray.z)).toBe(true);
    }
  });
});

describe('the built kit', () => {
  let group;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    group = buildBayKit({ bays, floorY: 0, random: () => 0.5 });
  });
  it('is a few merged meshes, none of them a collider, sitting on the floor', () => {
    let meshes = 0;
    group.traverse((o) => { if (o.isMesh) meshes++; });
    expect(meshes).toBeGreaterThan(3);
    expect(meshes).toBeLessThan(16);
    const box = new THREE.Box3().setFromObject(group);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(box.max.y).toBeLessThan(0.14);
  });
  it('has no two faces on one plane', () => {
    const fights = coplanarOverlaps(group, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${'xyz'[f.axis]}${f.dir > 0 ? '+' : '-'} at ${f.at.map((v) => v.toFixed(2))} area ${f.area.toFixed(4)}`)).toEqual([]);
  });
});

// The kerbs, stops, stains and trays went with distance (#1409): the kit was laid on the ground under the slab, 11 mm below its top, and the slab was
// drawn pulled towards the camera, which hid the lowest two points of anything standing on it. These fail on the code before the fix.
describe('the bays on the barn floor (#1409)', () => {
  let barn;
  const shape = barnShape(L);
  const kitMeshes = () => {
    const out = [];
    for (const name of ['bayKit', 'barnGully']) barn.group.getObjectByName(name).traverse((o) => { if (o.isMesh) out.push(o); });
    return out;
  };
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildBarnShed } = await import('../src/world/barnBuild.ts');
    barn = buildBarnShed({ scene: new THREE.Scene(), layout: LAYOUT, heights: { heightAt: () => 0 }, fixedBox: () => ({}), random: () => 0.5 });
    barn.group.updateMatrixWorld(true);
  });
  it('draws the slab where it is, not pulled towards the camera over what stands on it', () => {
    const slabs = [];
    barn.group.traverse((o) => { if (o.name === 'barnSlab') slabs.push(o); });
    expect(slabs.length).toBeGreaterThan(0);
    for (const s of slabs) expect(s.material.polygonOffset && s.material.polygonOffsetFactor < 0).toBe(false);
  });
  it('stands the kit on the slab\'s top, the stains and the tray\'s oil over it', () => {
    const kit = new THREE.Box3().setFromObject(barn.group.getObjectByName('bayKit'));
    expect(kit.min.y).toBeGreaterThanOrEqual(barn.floorY + SLAB_TOP - 0.006); // feet let a few mm into the slab, no more
    const flats = kitMeshes().filter((m) => m.material.transparent);
    expect(flats.length).toBeGreaterThanOrEqual(1);
    for (const m of flats) expect(new THREE.Box3().setFromObject(m).min.y).toBeGreaterThan(barn.floorY + SLAB_TOP + 0.002);
  });
  it('draws the stains after the floor: see-through over an opaque slab, and pulled towards the camera', () => {
    const slab = barn.group.getObjectByName('barnSlab');
    expect(slab.material.transparent).toBe(false);
    const stains = kitMeshes().filter((k) => k.material.map && k.material.transparent);
    expect(stains.length).toBeGreaterThanOrEqual(1);
    for (const m of stains) {
      expect(m.material.transparent && !m.material.depthWrite).toBe(true); // three draws the see-through after everything opaque
      expect(m.material.polygonOffsetFactor).toBeLessThan(0);
    }
  });
  it('never leaves a piece of the bays or the gully out as a speck, from anywhere in the barn, at the panel\'s coarsest setting', () => {
    const scene = new THREE.Scene();
    scene.add(barn.group);
    scene.updateMatrixWorld(true);
    const far = new FarDetail(scene, { ...DEFAULT_GRAPHICS_PARAMS, partPixels: 4 });
    far.pixelsPerRadian = pixelsPerRadian(75, 720);
    const frame = barnFrame(LAYOUT);
    const { inner, door } = shape;
    const spots = [[door.x + 1, (door.minZ + door.maxZ) / 2], [inner.minX + 0.4, inner.minZ + 0.4], [inner.minX + 0.4, inner.maxZ - 0.4], [inner.maxX - 0.4, inner.minZ + 0.4], [inner.maxX - 0.4, inner.maxZ - 0.4]];
    for (const [x, z] of spots) {
      const p = frame.toWorld(x, z);
      far.leaveOutSpecks({ x: p.x, y: barn.floorY + 1.6, z: p.z }, true);
      const out = kitMeshes().filter((m) => m.layers.isEnabled(SPECK_LAYER));
      expect(out.map((m) => `${m.parent?.name} ${m.material.name || m.geometry.type} from ${x},${z}`)).toEqual([]);
    }
  });
  it('puts the gully inside the doors, beside the doorway and clear of the bays and the pit', () => {
    const g = gullyPlace(shape.door);
    expect(g.x).toBeLessThan(shape.inner.maxX - 0.4);
    expect(g.x).toBeGreaterThan(shape.door.x - 2);
    expect(g.z < shape.door.minZ - 0.4 || g.z > shape.door.maxZ + 0.4).toBe(true); // not where a quad drives in
    for (const r of [...bays, pit]) expect(inRect(r, g.x, g.z, 0.5)).toBe(false);
  });
  it('keeps each tray\'s lip clear of the corner kerbs, so the tray never runs under one', () => {
    for (const bay of bays) {
      const p = bayPlaces(bay);
      for (const c of p.corners) {
        const kz = c.z + (c.sz * KERB.w) / 2; // the middle of the kerb's long arm across z
        expect(Math.abs(p.tray.z - kz) - KERB.w / 2 - TRAY.lipZ, JSON.stringify({ bay, c })).toBeGreaterThan(0.05);
      }
    }
  });
  it('keeps each wheel stop clear of the back corner kerbs, so neither runs into the other', () => {
    for (const bay of bays) {
      const p = bayPlaces(bay);
      const stopX = [p.back.x - STOP.w / 2, p.back.x + STOP.w / 2];
      for (const c of p.corners.filter((k) => Math.abs(k.x - (bay.x - bay.halfX)) < 0.01)) {
        const armX = [c.x, c.x + c.sx * KERB.w].sort((a, b) => a - b); // the arm along z, at the bay's end
        expect(stopX[0] - armX[1]).toBeGreaterThan(0.1);
        expect(Math.abs(c.z - p.back.z) - KERB.w - p.back.width / 2).toBeGreaterThan(0.1); // the arm along x, at the bay's side
      }
    }
  });
  it('builds the tray with no two faces on one plane', () => {
    const fights = coplanarOverlaps(barn.group.getObjectByName('bayKit'), { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.length).toBe(0);
  });
});
