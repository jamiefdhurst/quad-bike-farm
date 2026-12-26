import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { villageShape } from '../src/world/village.ts';
import { createFields } from '../src/world/fields.ts';
import { createHardLift } from '../src/world/hardLift.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { buildFarmYard, buildBarn, apronTop } from '../src/world/villageFarm.ts';
import { buildHouse } from '../src/world/villageHouses.ts';
import { buildCottage } from '../src/world/villageBuildings.ts';
import { cottagePlans } from '../src/world/lanePlaces.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { smallFarmLaid, smallFarmSlab, smallFarmWeeds } from '../src/world/smallFarmGarden.ts';
import { smallFarmGarden } from '../src/world/villagePlaces.ts';
import { bayRects } from '../src/world/laidYard.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The small farm's yard as built (#1513), on the farm's own ground: measured from its meshes and its colliders, not from the numbers they were laid by.
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const S = villageShape(LAYOUT);
const { farm } = S.v.approach;
const top = apronTop(heights, farm);
const slab = smallFarmSlab(farm);
const garden = smallFarmGarden(farm);
const on = (r, x, z, by = 0) => x > r.minX - by && x < r.maxX + by && z > r.minZ - by && z < r.maxZ + by;
const box = (b) => ({ minX: b.x - b.halfX, maxX: b.x + b.halfX, minZ: b.z - b.halfZ, maxZ: b.z + b.halfZ });
const buildings = [box(farm.house), box(farm.barn)];
/** The ground as it is drawn and stood on: a square a metre, each of two flat triangles, so its height between the points is theirs, not `heightAt`'s. */
function gridHeight(x, z, at = heights.heightAt) {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - ix, z - iz];
  const [a, b, c, d] = [at(ix, iz), at(ix + 1, iz), at(ix, iz + 1), at(ix + 1, iz + 1)];
  return Math.max(u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v), u >= v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u); // whichever way it is cut
}

/** A mesh's boxes, merged into one or not: 36 corners each. */
function splitBoxes(o) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
  const pos = g.getAttribute('position');
  return Array.from({ length: pos.count / 36 }, (_, k) => new THREE.Box3().setFromPoints(Array.from({ length: 36 }, (__, i) => new THREE.Vector3().fromBufferAttribute(pos, k * 36 + i).applyMatrix4(o.matrixWorld))));
}

let root;
let M;
let boxes;
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  root = new THREE.Group();
  boxes = [];
  M = makeVillageMaterials(() => 0.5, { doorColours: [farm.house.door] });
  const ctx = { root, S, groups: [], M, heights, random: () => 0.5, fixedBox: (...a) => void boxes.push(a) };
  buildFarmYard(ctx, farm);
  buildBarn(ctx, S.laneBuildings.find((b) => b.kind === 'barn'), top);
  buildHouse(ctx, S.laneBuildings.find((b) => b.kind === 'farmhouse'), 3, top);
  root.updateMatrixWorld(true);
});
const meshes = (test) => { const out = []; root.traverse((o) => { if (o.isMesh && test(o)) out.push(o); }); return out; };
const down = (x, z, list, from = 0.5) => new THREE.Raycaster(new THREE.Vector3(x, top + from, z), new THREE.Vector3(0, -1, 0), 0, 1.2).intersectObjects(list, false)[0];

describe('the small farm\'s concrete', () => {
  it('is over the ground everywhere in the yard, at the foot of every wall as in the middle', () => {
    const over = [];
    for (let x = slab.minX + 0.05; x < slab.maxX; x += 0.25) {
      for (let z = slab.minZ + 0.05; z < slab.maxZ; z += 0.25) {
        if (buildings.some((r) => on(r, x, z))) continue;
        const ground = gridHeight(x, z);
        if (ground > top - 0.03) over.push(`${x.toFixed(2)}, ${z.toFixed(2)}: ${(ground - top).toFixed(3)}`);
      }
    }
    expect(over).toEqual([]);
  });

  it('is laid right up to the barn\'s and the house\'s walls on every side, with the garden\'s flags across the house\'s front', () => {
    const paved = meshes((o) => o.material.name === 'laid concrete yard' || o.material === M.paving);
    const bare = [];
    for (const r of buildings) {
      for (const out of [0.01, 0.08, 0.3]) {
        for (let t = 0.013; t < 1; t += 0.0171) {
          const [x, z] = [r.minX + (r.maxX - r.minX) * t, r.minZ + (r.maxZ - r.minZ) * t];
          for (const [px, pz] of [[x, r.minZ - out], [x, r.maxZ + out], [r.minX - out, z], [r.maxX + out, z]]) {
            const hit = down(px, pz, paved) ?? down(px + 0.02, pz + 0.013, paved); // (between two flags is a joint, not grass)
            if (!hit || hit.point.y < top - 0.012 || hit.point.y > top + 0.001) bare.push(`${px.toFixed(2)}, ${pz.toFixed(2)}`);
          }
        }
      }
    }
    expect(bare).toEqual([]);
  });

  it('shows its tar down a joint however far off you look across it, and never the field under the slab', () => {
    const [mesh] = meshes((o) => o.material.name === 'laid concrete yard');
    const yard = smallFarmLaid(farm);
    const bay = yard.bays.find((b) => b.x > 1 && b.z > 1);
    const eye = 1.6;
    for (const [jx, jz, dx, dz] of [[slab.minX + bay.x, slab.minZ + bay.z + 2.1, 1, 0], [slab.minX + bay.x + 2.1, slab.minZ + bay.z, 0, 1]]) {
      for (const far of [4, 10, 15, 30]) {
        for (const way of [-1, 1]) {
          for (let k = -0.9; k < 1; k += 0.2) {
            const at = new THREE.Vector3(jx + dx * k * yard.joint / 2, top, jz + dz * k * yard.joint / 2);
            const from = at.clone().add(new THREE.Vector3(-dx * way * far * 0.05, eye * 0.05, -dz * way * far * 0.05)); // the last of the line from the eye
            const hit = new THREE.Raycaster(from, at.clone().sub(from).normalize(), 0, 3).intersectObject(mesh, false)[0];
            expect(hit?.point.distanceTo(at), `${far} m off, ${k}`).toBeLessThan(0.12);
          }
        }
      }
    }
  });

  it('is what you stand on: the physics ground comes up to it, to the centimetre, wherever you can', () => {
    const lift = createHardLift(LAYOUT, heights.heightAt);
    const solid = (x, z) => heights.heightAt(x, z) + lift.liftAt(x, z);
    let worst = 0;
    for (let x = slab.minX + 0.1; x < slab.maxX; x += 0.37) {
      for (let z = slab.minZ + 0.1; z < slab.maxZ; z += 0.37) {
        if (!buildings.some((r) => on(r, x, z))) worst = Math.max(worst, Math.abs(gridHeight(x, z, solid) - top));
      }
    }
    expect(worst).toBeLessThan(0.01);
    expect(lift.boxes().some((b) => on(b, farm.yard.minX + 5, farm.yard.minZ + 5))).toBe(true); // and is asked for there
  });

  it('is ridden on as hard standing, not as the grass it lies on', () => {
    const fields = createFields(LAYOUT);
    for (const [x, z] of [[farm.gateway.x + 4, farm.gateway.z], [slab.maxX - 3, slab.minZ + 3], [farm.barn.x, farm.barn.z - farm.barn.halfZ - 2]]) expect(fields.tarmacAt(x, z)).toBe(1);
    expect(fields.tarmacAt(slab.maxX + 3, slab.minZ + 3)).toBe(0);
    expect(fields.tarmacBoxes().some((b) => on(b, slab.maxX - 3, slab.minZ + 3))).toBe(true);
  });

  it('repeats no mark: its picture lies over the yard once, no two bays are one tone, and no two marks have one shape', () => {
    const yard = smallFarmLaid(farm);
    const [mesh] = meshes((o) => o.material.name === 'laid concrete yard');
    const [pos, uv, nor] = ['position', 'uv', 'normal'].map((k) => mesh.geometry.getAttribute(k));
    let laid = 0;
    for (let i = 0; i < pos.count; i++) {
      if (nor.getY(i) < 0.5 || pos.getY(i) < -0.001) continue; // its top: each point of it takes its own place in the picture
      expect(uv.getX(i)).toBeCloseTo(pos.getX(i) / yard.wide, 5);
      expect(uv.getY(i)).toBeCloseTo(pos.getZ(i) / yard.deep, 5);
      laid++;
    }
    expect(laid).toBeGreaterThan(300);
    const unlike = (list, shape) => { const seen = new Set(list.map(shape)); return [list.length, seen.size]; };
    const r = (v) => v.toFixed(3);
    const turns = ({ points }) => points.slice(1).map((p, i) => r(Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))).join(); // its steps' lengths: the same however it is turned or mirrored
    for (const [name, list, shape] of [
      ['bays', yard.bays, (b) => `${r(b.tone)} ${r(b.warm)}`], ['cracks', yard.cracks, turns], ['scuffs', yard.scuffs, (l) => `${turns(l)} ${r(l.width)} ${r(l.dark)}`],
      ['patches', yard.patches, (p) => turns({ points: p.corners })], ...['weather', 'oil', 'mud', 'damp', 'pits'].map((k) => [k, yard[k], (b) => b.edge.map(r).sort().join()]),
    ]) {
      const [all, own] = unlike(list, shape);
      expect(all, name).toBeGreaterThan(4);
      expect(own, name).toBe(all);
    }
    for (const p of yard.patches) { // each sawn out of one bay, clear of the buildings
      expect(yard.bays.some((b) => p.corners.every(([x, z]) => x > b.x && x < b.x + b.w && z > b.z && z < b.z + b.d))).toBe(true);
      expect(p.corners.some(([x, z]) => buildings.some((r) => on(r, slab.minX + x, slab.minZ + z)))).toBe(false);
    }
    expect(bayRects(yard).length).toBe(yard.bays.length);
    expect(yard.bays.length).toBeGreaterThanOrEqual(54);
  });

  it('has weeds only at the foot of the yard\'s wall, and small ones in the joints', () => {
    const weeds = smallFarmWeeds(farm);
    const yard = smallFarmLaid(farm);
    const foot = (w) => Math.min(w.x - slab.minX, slab.maxX - w.x, w.z - slab.minZ, slab.maxZ - w.z);
    const inJoint = (w) => yard.bays.some((b) => Math.abs(slab.minX + b.x - w.x) < 0.02);
    for (const w of weeds) expect(foot(w) < 0.25 || (inJoint(w) && w.size < 0.35), `${w.kind} at ${w.x}, ${w.z}`).toBe(true);
    expect(weeds.filter((w) => foot(w) < 0.25).length).toBeGreaterThan(50);
    for (const w of weeds) expect([...buildings, garden.outside].some((r) => on(r, w.x, w.z, 0.2))).toBe(false);
  });

  it('meets the track in its gateway, which is tarmac painted into the ground, with the drive\'s laid over it (#1471)', () => {
    const track = roadNetwork(LAYOUT).road('farmTrack');
    expect([track.surface, track.draw]).toEqual(['tarmac', 'ground']);
    const end = track.samples[track.samples.length - 1];
    expect(end.x).toBeGreaterThan(slab.minX + 0.5); // on under the slab's edge
    expect(Math.abs(end.z - farm.gateway.z)).toBeLessThan(0.1);
  });
});

describe('the farmhouse\'s front garden', () => {
  it('has a flagged path from its gate to the door\'s step', () => {
    const flags = meshes((o) => o.material === M.paving);
    const laid = [...flags, ...meshes((o) => o.material.name === 'laid concrete yard')];
    const step = Math.max(...meshes((o) => o.material === M.dressed).map((o) => new THREE.Box3().setFromObject(o)).filter((b) => b.min.x < farm.house.x - 0.3 && b.max.x > farm.house.x + 0.3 && b.max.y < top + 0.5).map((b) => b.max.z));
    expect(step).toBeGreaterThan(garden.front);
    for (const dx of [-0.4, 0.02, 0.4]) {
      const missing = [];
      for (let z = step; z < garden.outside.maxZ - 0.02; z += 0.05) if (![0, 0.02, 0.05].some((d) => down(farm.house.x + dx + d, Math.min(z + d, garden.outside.maxZ - 0.01), laid)?.object.material === M.paving)) missing.push(z); // the flags on top, with no concrete over them
      expect(missing).toEqual([]);
    }
  });

  it('is walled round from one corner of the house to the other, but for its gate', () => {
    const walls = [];
    root.getObjectByName('small farm garden wall').traverse((o) => { if (o.isMesh) walls.push(o); });
    const gaps = [];
    for (let x = garden.outside.minX + 0.05; x < garden.outside.maxX; x += 0.05) if (!down(x, garden.posts[0].z, walls, 1.2)) gaps.push(x);
    expect(Math.min(...gaps)).toBeGreaterThan(garden.posts[0].x - 0.15);
    expect(Math.max(...gaps)).toBeLessThan(garden.posts[1].x + 0.15);
    for (const x of [garden.sides[0].from[0], garden.sides[1].from[0]]) for (let z = garden.outside.minZ + 0.02; z < garden.outside.maxZ; z += 0.05) expect(down(x, z, walls, 1.2), `${x}, ${z}`).toBeTruthy();
    expect(garden.outside.minZ).toBeLessThan(garden.front - 0.5); // its ends turn in to the house's sides
  });

  it('leaves the way to the door clear: nothing solid across the path, and nothing drawn through the wall or the gate', () => {
    const crossing = boxes.filter(([x, , z, hx, , hz]) => x - hx < farm.house.x + 0.42 && x + hx > farm.house.x - 0.42 && z + hz > garden.front + 0.05 && z - hz < garden.outside.maxZ + 1);
    expect(crossing).toEqual([]);
    const own = new Set();
    root.getObjectByName('small farm garden').traverse((o) => own.add(o));
    const line = [garden.outside.minZ, garden.outside.maxZ];
    const through = meshes((o) => !own.has(o) && !['laid concrete yard'].includes(o.material.name)).filter((o) => {
      const b = new THREE.Box3().setFromObject(o);
      return b.max.x - b.min.x < 40 && b.max.y > top + 0.05 && b.min.y < top + garden.height && b.max.x > garden.outside.minX && b.min.x < garden.outside.maxX
        && ((b.min.z < line[1] && b.max.z > line[1] - garden.thick) || (b.max.z > line[0] && b.min.z < garden.front && b.min.x < garden.inside.minX && b.max.x > garden.outside.minX && b.max.x - b.min.x < 10));
    });
    expect(through.map((o) => { const b = new THREE.Box3().setFromObject(o); return [...b.min.toArray(), ...b.max.toArray()].map((v) => v.toFixed(2)).join(' '); })).toEqual([]);
  });

  it('leaves a quad and trailer the way in to the barn', () => {
    const { x, z, halfZ } = farm.barn;
    for (const [px, pz] of [[farm.gateway.x, farm.gateway.z], [x - 12, farm.gateway.z + 0.5], [x - 6, farm.gateway.z + 2], [x, z - halfZ - 2.2]]) {
      expect(boxes.filter(([bx, , bz, hx, , hz]) => Math.abs(bx - px) < hx + 1.5 && Math.abs(bz - pz) < hz + 1.5), `${px}, ${pz}`).toEqual([]);
    }
    expect(z - halfZ - garden.outside.maxZ).toBeGreaterThan(7);
  });

  it('has nothing in one plane', () => {
    const alone = new THREE.Group();
    alone.add(...['small farm garden', 'small farm weeds'].map((n) => root.getObjectByName(n).clone()));
    for (const o of meshes((m) => m.material.name === 'laid concrete yard')) { const c = o.clone(); alone.add(c); }
    alone.updateMatrixWorld(true);
    expect(coplanarOverlaps(alone, { textured: true }).filter((o) => o.at[1] > top - 0.02).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(4)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
});

describe('the lane\'s two cottages', () => {
  it('have garden hedges, and sheds on stone, with their feet in the ground all along, as it falls away behind them', () => {
    for (const b of cottagePlans(LAYOUT.laneFittings.cottages)) {
      const at = new THREE.Group();
      buildCottage({ root: at, S, groups: [], M, heights, random: () => 0.5, fixedBox: () => {} }, b, 0, { hollow: true });
      at.updateMatrixWorld(true);
      const boxes = [];
      let sheds = 0;
      at.traverse((o) => { if (o.isMesh && o.material === M.stone && splitBoxes(o).some((k) => Math.abs(k.max.x - k.min.x - 1.9) < 1e-3 && Math.abs(k.max.z - k.min.z - 2.4) < 1e-3 && boxes.push(k))) sheds++; });
      expect(sheds).toBe(1);
      at.traverse((o) => { if (o.isMesh && o.material === M.hedge) for (const part of splitBoxes(o)) boxes.push(part); });
      expect(boxes.length).toBeGreaterThan(1);
      const hung = boxes.flatMap((k) => [k.min.x, k.max.x].flatMap((x) => [k.min.z, k.max.z].map((z) => k.min.y - heights.heightAt(x, z)))).filter((v) => v > -0.03);
      expect(hung).toEqual([]);
    }
  });

  it('stand on walls that reach the ground at every corner, as it falls 0.87 m under the south one', () => {
    for (const b of cottagePlans(LAYOUT.laneFittings.cottages)) {
      const at = new THREE.Group();
      const f = buildCottage({ root: at, S, groups: [], M, heights, random: () => 0.5, fixedBox: () => {} }, b, 0, { hollow: true });
      at.updateMatrixWorld(true);
      const walls = [];
      at.traverse((o) => { if (o.isMesh) walls.push(o); });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p = f.world(sx * (b.halfX + 0.02), sz * (b.halfZ + 0.02));
          const ground = Math.min(...[-0.5, 0, 0.5].flatMap((dx) => [-0.5, 0, 0.5].map((dz) => heights.heightAt(p.x + dx, p.z + dz))));
          const foot = Math.min(...walls.map((o) => new THREE.Box3().setFromObject(o)).filter((k) => p.x > k.min.x - 1e-6 && p.x < k.max.x + 1e-6 && p.z > k.min.z - 1e-6 && p.z < k.max.z + 1e-6).map((k) => k.min.y));
          expect(foot, `${b.id ?? b.z}, corner ${sx}, ${sz}`).toBeLessThan(ground - 0.05);
        }
      }
    }
  });
});
