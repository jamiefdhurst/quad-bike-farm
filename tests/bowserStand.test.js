import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { FuelTank, bowserStand, STAND, signLayouts } from '../src/items/fuelTank.ts';
import { decalText } from '../src/vehicle/detail/decals.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';

import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The fuel tank and the diesel bowser stand on a slab that follows the ground, and the nozzle hangs in its holster on the pump's post (#614, #817).
beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
const chain = () => new Proxy(function () {}, { get: () => chain(), apply: () => chain() });
const stub = { createCollider: () => ({}), ColliderDesc: chain() };
const make = (heightAt, position, scale = 1, yaw = 0) => {
  const scene = new THREE.Scene();
  const tank = new FuelTank({ scene, physics: stub, RAPIER: stub, world: { heightAt }, position, yaw, scale });
  tank.model.updateMatrixWorld(true);
  return tank;
};

describe('the slab a bowser stands on', () => {
  const slope = (x) => 0.12 * x; // a steep bank, 12 cm in a metre
  it('is buried below the lowest ground under it and tops the highest, so a slope leaves no gap under the tank', () => {
    const s = bowserStand((x, z) => slope(x), 10, 4, 0);
    expect(s.hi).toBeCloseTo(slope(10 + STAND.x / 2), 6);
    expect(s.lo).toBeCloseTo(slope(10 - STAND.x / 2), 6);
    expect(s.bottom).toBeLessThan(s.lo);
    expect(s.top).toBeGreaterThan(s.hi);
    expect(s.top - s.hi).toBeCloseTo(STAND.rise, 6);
  });
  it('is measured under the slab turned with the tank, not under an unturned one', () => {
    const turned = bowserStand((x) => slope(x), 0, 0, Math.PI / 2); // the slab's long side now runs along z, so it spans only 1.7 m of x
    expect(turned.hi - turned.lo).toBeCloseTo(0.12 * STAND.z, 6);
  });
  it('puts the model on that top and a collider on it, at the new farm\'s two tanks on its real ground', () => {
    const two = LAYOUT;
    const heights = createTerrainHeight(two, new Track(two.trackPoints));
    for (const [place, scale] of [[two.fuelTank, 1], [two.dieselBowser, 0.8]]) {
      const tank = make((x, z) => heights.heightAt(x, z), place, scale, place.yaw);
      const s = tank.stand;
      expect(tank.model.position.y).toBeCloseTo(s.top, 9);
      const lowest = s.bottom;
      const slab = tank.model.children[0];
      slab.geometry.computeBoundingBox();
      const bottom = tank.model.position.y + slab.position.y * scale + slab.geometry.boundingBox.min.y * scale;
      expect(bottom).toBeCloseTo(lowest, 6);
      expect(s.top - s.hi).toBeCloseTo(STAND.rise * scale, 6);
    }
  });
});

// Every vertex of the tank's meshes in the tank's own frame (its slab's top at y 0, unscaled), with the mesh it came from.
const localPoints = (tank, skip) => {
  const out = [];
  const toLocal = tank.model.matrixWorld.clone().invert();
  tank.model.traverse((o) => {
    if (!o.isMesh || !o.geometry || o === tank.proxy || skip(o)) return;
    const m = toLocal.clone().multiply(o.matrixWorld);
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) out.push({ mesh: o, p: new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m) });
  });
  return out;
};

describe('each bowser at its place on the farm\'s ground (#614)', () => {
  const two = LAYOUT;
  const heights = createTerrainHeight(two, new Track(two.trackPoints));
  const places = [['the petrol tank', two.fuelTank, 1], ['the diesel bowser', two.dieselBowser, 0.8]];
  for (const [what, place, scale] of places) {
    describe(what, () => {
      let tank;
      let concrete; // the slab and its lip
      beforeAll(() => {
        tank = make((x, z) => heights.heightAt(x, z), place, scale, place.yaw);
        concrete = tank.model.children[0].material;
      });
      const inner = { x: STAND.x / 2 - STAND.lip, z: STAND.z / 2 - STAND.lip };
      it('has its base on the ground: the slab under the lowest ground beneath it and topping the highest', () => {
        const slab = tank.model.children[0];
        slab.geometry.computeBoundingBox();
        expect(tank.model.position.y + (slab.position.y + slab.geometry.boundingBox.min.y) * scale).toBeLessThanOrEqual(tank.stand.lo);
        expect(tank.model.position.y).toBeGreaterThan(tank.stand.hi);
      });
      it('stands everything on the slab\'s top inside its lip, none of it sunk into the concrete', () => {
        const pts = localPoints(tank, (o) => o.material === concrete || o.name === 'spillKit' || o.parent?.name === 'spillKit' || o.name === 'drip');
        const sunk = pts.filter(({ p }) => p.y < -0.003);
        expect(sunk.map(({ mesh, p }) => `${mesh.name || mesh.geometry.type} at ${p.toArray().map((v) => v.toFixed(2))}`).slice(0, 3)).toEqual([]);
        const onLip = pts.filter(({ p }) => p.y < 0.09 && (Math.abs(p.x) > inner.x || Math.abs(p.z) > inner.z)); // the lip stands 8 cm
        expect(onLip.map(({ mesh, p }) => `${mesh.name || mesh.geometry.type} at ${p.toArray().map((v) => v.toFixed(2))}`).slice(0, 3)).toEqual([]);
      });
      it('hangs its nozzle in the holster at hand height over the slab', () => {
        const nozzle = tank.model.getObjectByName('nozzle');
        const holster = tank.model.getObjectByName('holster');
        const at = (o) => tank.model.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
        expect(at(nozzle).distanceTo(at(holster))).toBeLessThan(0.1);
        expect(at(holster).y).toBeGreaterThan(0.7); // at hand height above the slab, in the tank's frame
        expect(at(holster).y).toBeLessThan(1.3);
      });
      it('stands the spill kit\'s bin on the ground beside the slab, neither floating nor sunk', () => {
        const bin = tank.model.getObjectByName('spillKit');
        expect(bin).toBeTruthy();
        const box = new THREE.Box3().setFromObject(bin);
        const corners = [[box.min.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.min.z], [box.max.x, box.max.z]];
        for (const [x, z] of corners) expect(box.min.y).toBeLessThanOrEqual(heights.heightAt(x, z) + 0.005); // no corner floats
        const mid = heights.heightAt((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2);
        expect(mid - box.min.y).toBeLessThan(0.08); // and it is not buried
      });
    });
  }
});

describe('the tank\'s faces (#614)', () => {
  it('has no two faces fighting on one plane', () => {
    const tank = make(() => 0, { x: 0, z: 0 });
    tank.proxy.visible = false;
    const fights = coplanarOverlaps(tank.model, { gap: 0.003, minArea: 2e-5, textured: true, skip: (o) => o === tank.proxy });
    expect(fights.slice(0, 5)).toEqual([]);
  });
});

describe('the boards on the tanks (#614)', () => {
  const words = (o) => {
    const { grade, noSmoking } = signLayouts(o);
    return [decalText(grade).join(' '), decalText(noSmoking).join(' ')];
  };
  it('says petrol is highly flammable, red diesel is red diesel, and on both no smoking and switch off the engine', () => {
    const [petrol, petrolNo] = words({ text: 'PETROL', sub: 'HIGHLY FLAMMABLE', paper: '#f2c200', ink: '#151515', flammable: true });
    const [diesel, dieselNo] = words({ text: 'RED DIESEL', sub: 'FARM USE ONLY', paper: '#b3261e', ink: '#f4efe0', flammable: false });
    expect(petrol).toBe('PETROL HIGHLY FLAMMABLE');
    expect(diesel).toMatch(/^RED DIESEL/);
    for (const no of [petrolNo, dieselNo]) expect(no).toBe('NO SMOKING SWITCH OFF ENGINE');
  });
});

describe('the bunded tank\'s nozzle and colliders (#614)', () => {
  // Each collider the tank makes, as the box it covers on flat ground at the origin, turned 0.
  const colliders = () => {
    const made = [];
    const RAPIER = { ColliderDesc: { cuboid: (hx, hy, hz) => {
      const d = { h: [hx, hy, hz], t: [0, 0, 0], setTranslation: (x, y, z) => { d.t = [x, y, z]; return d; }, setRotation: () => d };
      return d;
    } } };
    const tank = new FuelTank({ scene: new THREE.Scene(), physics: { createCollider: (d) => made.push(d) }, RAPIER, world: { heightAt: () => 0 }, position: { x: 0, z: 0 }, yaw: 0, scale: 1 });
    tank.model.updateMatrixWorld(true);
    const boxes = made.map(({ h, t }) => new THREE.Box3(new THREE.Vector3(t[0] - h[0], t[1] - h[1], t[2] - h[2]), new THREE.Vector3(t[0] + h[0], t[1] + h[1], t[2] + h[2])));
    return { tank, boxes };
  };
  it('keeps the nozzle and the hose out of the bund and the cabinet, hanging outside the cabinet\'s end', () => {
    const tank = make(() => 0, { x: 0, z: 0 });
    const bund = new THREE.Box3(new THREE.Vector3(-1.15, 0, -0.5), new THREE.Vector3(0.6, 1.36, 0.5));
    const cabinet = new THREE.Box3(new THREE.Vector3(0.6, 0, -0.45), new THREE.Vector3(1.1, 1.41, 0.45));
    const nozzle = tank.model.getObjectByName('nozzle');
    for (const p of [nozzle.position, nozzle.position.clone().setY(nozzle.position.y + 0.235)]) {
      expect(bund.containsPoint(p)).toBe(false);
      expect(cabinet.containsPoint(p)).toBe(false);
    }
    const hose = tank.model.getObjectByName('hose').geometry.getAttribute('position');
    for (let i = 0; i < hose.count; i += 4) {
      const p = new THREE.Vector3(hose.getX(i), hose.getY(i), hose.getZ(i));
      expect(bund.containsPoint(p)).toBe(false);
      expect(p.x).toBeGreaterThan(1.1); // all of it outside the cabinet's end, from the outlet to the swivel
    }
  });
  it('makes the hose, the nozzle and the spill kit\'s bin solid, inside the slab\'s footprint but for the bin', () => {
    const { tank, boxes } = colliders();
    expect(boxes.length).toBe(2);
    const [body, bin] = boxes;
    const hose = new THREE.Box3().setFromObject(tank.model.getObjectByName('hose'));
    const nozzle = new THREE.Box3().setFromObject(tank.model.getObjectByName('nozzle'));
    expect(body.max.x).toBeGreaterThanOrEqual(Math.max(hose.max.x, nozzle.max.x) - 0.01); // nothing of it hangs past the collider's end
    expect(body.max.x).toBeLessThanOrEqual(STAND.x / 2); // and the collider stays on the slab
    expect(body.min.x).toBeGreaterThanOrEqual(-STAND.x / 2);
    const kit = new THREE.Box3().setFromObject(tank.model.getObjectByName('spillKit'));
    expect(bin.min.distanceTo(kit.min)).toBeLessThan(0.05); // the bin's collider is the bin
    expect(bin.max.distanceTo(kit.max)).toBeLessThan(0.05);
  });
});

describe('the nozzle on the bowser', () => {
  it('hangs in its holster on the post, and the hose runs to it from the valve', () => {
    const tank = make(() => 0, { x: 0, z: 0 });
    const nozzle = tank.model.getObjectByName('nozzle');
    const holster = tank.model.getObjectByName('holster');
    const hose = tank.model.getObjectByName('hose');
    expect(nozzle.position.distanceTo(holster.position)).toBeLessThan(0.1); // the spout is down in the cup
    expect(nozzle.position.y).toBeGreaterThan(STAND.rise); // above the slab
    hose.geometry.computeBoundingBox();
    const box = hose.geometry.boundingBox;
    const swivel = nozzle.position.clone().setY(nozzle.position.y + 0.235);
    expect(box.expandByScalar(0.03).containsPoint(swivel)).toBe(true); // its far end reaches the swivel rather than ending in the air
  });
  it('keeps the nozzle, holster and hose out of the tank\'s body, and the collider long enough for its ends', () => {
    const tank = make(() => 0, { x: 0, z: 0 });
    const holster = tank.model.getObjectByName('holster');
    const nozzle = tank.model.getObjectByName('nozzle');
    const inBody = (p) => { // the tank: a cylinder of r 0.55 along x from -1 to 1 at y 1.45, with a dished end 0.12 deep each side
      const r = Math.hypot(p.y - 1.45, p.z);
      const ex = Math.abs(p.x) - 1;
      return Math.abs(p.x) <= 1 ? r < 0.55 : ex < 0.12 && r < 0.55 * Math.sqrt(Math.max(0, 1 - (ex / 0.12) ** 2));
    };
    for (const p of [holster.position, nozzle.position, nozzle.position.clone().setY(nozzle.position.y + 0.235)]) expect(inBody(p)).toBe(false);
    const hose = tank.model.getObjectByName('hose').geometry.getAttribute('position');
    for (let i = 0; i < hose.count; i += 4) expect(inBody(new THREE.Vector3(hose.getX(i), hose.getY(i), hose.getZ(i)))).toBe(false);
  });
});
