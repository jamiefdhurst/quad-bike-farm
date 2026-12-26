import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { villageShape } from '../src/world/village.ts';
import { buildFarmYard, buildBarn, apronTop, laneEndFarmName } from '../src/world/villageFarm.ts';
import { buildHouse } from '../src/world/villageHouses.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildVillage, mergeInto } from '../src/world/villageProps.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { smallFarmGarden, smallFarmThings, smallFarmYardSpots } from '../src/world/villagePlaces.ts';
import { usedPallet } from '../src/world/kits/timber.ts';
import { stream } from '../src/core/random.ts';
import { FOR_SALE, NOT_FOR_SALE } from '../src/farm/classifieds.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// What the small farm's yard is worked with (#1514), as built on the farm's own ground: every piece measured from its meshes, not from the numbers it was placed by.
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const S = villageShape(LAYOUT);
const { farm } = S.v.approach;
const top = apronTop(heights, farm);
const { yard } = farm;
const garden = smallFarmGarden(farm);
const barn = { minX: farm.barn.x - farm.barn.halfX, maxX: farm.barn.x + farm.barn.halfX, front: farm.barn.z - farm.barn.halfZ };

let root;
let boxes;
let drawn; // each canvas' lettering
beforeAll(() => {
  drawn = [];
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = fakeCanvas();
      const ctx = canvas.getContext('2d');
      const own = { scale: 1, font: '', translate() {}, save() {}, restore() { own.squeeze = 1; }, squeeze: 1 };
      const get = (t, k) => {
        if (k === 'fillText') return (text) => void drawn.push({ text: String(text), width: String(text).length * 10 * own.squeeze, canvas: canvas.width });
        if (k === 'scale') return (x) => { own.squeeze = x; };
        if (k === 'restore') return own.restore;
        return ctx[k];
      };
      canvas.getContext = () => new Proxy({}, { get, set: (_t, k, v) => ((ctx[k] = v), true) });
      return canvas;
    },
  });
  root = new THREE.Group();
  boxes = [];
  const ctx = { root, S, groups: [], M: makeVillageMaterials(() => 0.5, { doorColours: [farm.house.door] }), heights, random: () => 0.5, fixedBox: (...a) => void boxes.push(a) };
  buildFarmYard(ctx, farm);
  buildBarn(ctx, S.laneBuildings.find((b) => b.kind === 'barn'), top);
  buildHouse(ctx, S.laneBuildings.find((b) => b.kind === 'farmhouse'), 3, top);
  root.updateMatrixWorld(true);
});
const named = (name) => root.getObjectsByProperty('name', name);
/** A thing's box as you see it, what is hidden or a shadow left out. */
function sizeOf(o) {
  const box = new THREE.Box3();
  o.updateWorldMatrix(true, true);
  o.traverse((m) => {
    if (!m.isMesh) return;
    for (let p = m; p; p = p.parent) if (!p.visible) return;
    box.expandByObject(m, true);
  });
  return box;
}
const pickUp = () => named('quad')[0];
/** Every piece that stands in the yard, by name. */
const pieces = () => ({
  trough: sizeOf(named('waterTrough')[0]), ...Object.fromEntries(named('used pallets').map((o, i) => [`pallets ${i}`, sizeOf(o)])),
  ...Object.fromEntries(named('milk churn').map((o, i) => [`churn ${i}`, sizeOf(o)])), 'pick-up': sizeOf(pickUp()),
});

describe('the small farm\'s yard things', () => {
  it('are a trough, three lots of pallets, two churns, a pick-up and a name board', () => {
    expect(named('waterTrough')).toHaveLength(1);
    expect(named('used pallets')).toHaveLength(3);
    expect(named('milk churn')).toHaveLength(2);
    expect(named('quad')).toHaveLength(1);
    expect(named('nameBoard')).toHaveLength(1);
  });

  it('stand on the concrete: nothing floats and nothing sinks (but the trough\'s pipe, which comes up out of the ground)', () => {
    for (const [name, box] of Object.entries(pieces())) {
      if (name === 'trough') continue;
      expect(box.min.y - top, name).toBeGreaterThan(-0.012);
      expect(box.min.y - top, name).toBeLessThan(0.012);
    }
    const trough = named('waterTrough')[0];
    const feet = trough.children.map((o) => new THREE.Box3().setFromObject(o, true).min.y - top);
    expect(Math.min(...feet)).toBeLessThan(-0.03); // the pipe
    expect(feet.filter((y) => y >= -0.001 && y < 0.005).length).toBeGreaterThan(0); // the trough itself, flat on it
    const mud = sizeOf(named('trough mud')[0]);
    expect(mud.min.y - top).toBeGreaterThan(0.003);
    expect(mud.max.y - top).toBeLessThan(0.01);
  });

  it('overlap no wall, no building, no garden and no other piece', () => {
    const wall = farm.wall / 2;
    const all = Object.entries(pieces());
    const things = smallFarmThings(S);
    for (const [name, b] of all) {
      expect(b.min.x, name).toBeGreaterThan(yard.minX + wall);
      expect(b.max.x, name).toBeLessThan(yard.maxX - wall + 0.005);
      expect(b.min.z, name).toBeGreaterThan(yard.minZ + wall);
      expect(b.max.z, name).toBeLessThan(yard.maxZ - wall + 0.005);
      for (const r of [farm.house, farm.barn]) expect(b.max.x < r.x - r.halfX || b.min.x > r.x + r.halfX || b.max.z < r.z - r.halfZ || b.min.z > r.z + r.halfZ, name).toBe(true);
      // The garden's walls, posts and gate, the barrels, the gatepiers and the lean-to's posts; the churns stand inside the garden.
      const own = /trough|pallets|churn|pick-up|yard wall/;
      for (const t of things.filter((q) => !own.test(q.name))) {
        expect(b.max.x < t.x - t.hx || b.min.x > t.x + t.hx || b.max.z < t.z - t.hz || b.min.z > t.z + t.hz, `${name} and ${t.name}`).toBe(true);
      }
      for (const [other, c] of all) if (other !== name) expect(b.intersectsBox(c), `${name} and ${other}`).toBe(false);
    }
  });

  it('are as solid as they look: a box round each that reaches it on every side, within a hand', () => {
    for (const [name, b] of Object.entries(pieces())) {
      const mid = b.getCenter(new THREE.Vector3());
      const [box] = boxes.filter(([x, y, z]) => Math.hypot(x - mid.x, z - mid.z) < 0.5 && y < top + 1.2).sort((p, q) => Math.hypot(p[0] - mid.x, p[2] - mid.z) - Math.hypot(q[0] - mid.x, q[2] - mid.z));
      expect(box, name).toBeDefined();
      const [x, y, z, hx, hy, hz, turn = 0] = box;
      const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
      const [wx, wz] = [hx * cos + hz * sin, hx * sin + hz * cos];
      const by = [b.min.x - (x - wx), x + wx - b.max.x, b.max.y - (y + hy), y - hy - top];
      if (name !== 'pallets 2') by.push(b.min.z - (z - wz), z + wz - b.max.z); // (its snapped board lies out in front of it, to be stepped over)
      for (const gap of by) expect(Math.abs(gap), `${name}: ${by.map((v) => v.toFixed(2))}`).toBeLessThan(0.17);
    }
  });

  it('have nothing in one plane', () => {
    const alone = new THREE.Group();
    const [tall, ...pallets] = named('used pallets');
    for (const o of [...named('waterTrough'), ...pallets, ...named('milk churn'), ...named('nameBoard')]) {
      const c = o.clone();
      o.getWorldPosition(c.position);
      alone.add(c);
    }
    const seen = (o, keep = () => true) => coplanarOverlaps(o, { textured: true }).filter((q) => !(q.axis === 1 && q.dir < 0) && keep(q))
      .map((q) => `${q.axis}${q.dir} ${q.area.toFixed(4)} ${q.at.map((v) => v.toFixed(2))}`);
    expect(seen(alone)).toEqual([]);
    for (let k = 0; k < 8; k++) expect(seen(new THREE.Mesh(usedPallet(stream(k, 'pallets'), { sprung: k % 2 > 0 }), tall.material)), `pallet ${k}`).toEqual([]);
    // The tall stack's are each turned a little and lean from the third up, and only square faces can be compared: its decks, the foot as it stands, then the rest laid level.
    const level = (turn) => { const g = new THREE.Group(); const c = new THREE.Mesh(tall.geometry, tall.material); c.rotation.z = turn; g.add(c); return g; };
    expect(seen(level(0), (q) => q.axis === 1 && q.at[1] < 0.25)).toEqual([]);
    expect(seen(level(0.036), (q) => q.axis === 1 && q.at[1] > 0.3)).toEqual([]);
  });

  it('are used: the tall stack leans, no two of its pallets lie square, and one stands on its side against the wall', () => {
    const [tall, short, leaning] = named('used pallets').map((o) => sizeOf(o));
    expect(tall.max.y - top).toBeGreaterThan(0.55);
    expect(short.max.y - top).toBeLessThan(0.35);
    expect(leaning.max.y - top).toBeGreaterThan(0.9); // on its long edge, a metre wide
    const face = yard.maxZ - farm.wall / 2;
    expect(face - leaning.max.z).toBeGreaterThan(-0.005); // its top edge on the wall
    expect(face - leaning.max.z).toBeLessThan(0.02);
    const pos = named('used pallets')[0].geometry.getAttribute('position');
    const middle = (lo, hi) => { let [a, b] = [Infinity, -Infinity]; for (let i = 0; i < pos.count; i++) if (pos.getY(i) > lo && pos.getY(i) < hi) { a = Math.min(a, pos.getX(i)); b = Math.max(b, pos.getX(i)); } return (a + b) / 2; };
    expect(middle(0.5, 0.7) - middle(-0.01, 0.1)).toBeGreaterThan(0.05);
  });
});

describe('the way in past them', () => {
  /** How far (x, z) is from a collider, 0 inside it. */
  const off = (x, z, [bx, , bz, hx, , hz, turn = 0]) => {
    const [dx, dz] = [x - bx, z - bz];
    const [u, v] = [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)];
    return Math.hypot(Math.max(0, Math.abs(u) - hx), Math.max(0, Math.abs(v) - hz));
  };
  const clear = (x, z) => Math.min(...boxes.map((b) => off(x, z, b)));
  it('is as wide as a quad and trailer need, from the gateway to the barn\'s doors and round the pick-up to the far end of the yard', () => {
    const gate = farm.gateway;
    const ways = [
      [[gate.x, gate.z], [gate.x + 6, gate.z + 1], [farm.barn.x - 6, gate.z + 2], [farm.barn.x, barn.front - 1.6]],
      [[gate.x + 6, gate.z + 1], [farm.barn.x, 95.6], [441.4, 95.6], [444.3, 94.2], [447, 91], [456, 94], [456, 107]],
    ];
    const narrow = [];
    for (const way of ways) {
      way.slice(1).forEach(([x1, z1], i) => {
        const [x0, z0] = way[i];
        const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2);
        for (let k = 0; k <= n; k++) {
          const [x, z] = [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n];
          if (clear(x, z) < 1.4) narrow.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${clear(x, z).toFixed(2)}`);
        }
      });
    }
    expect(narrow).toEqual([]);
  });

  it('has room to turn round inside the gateway, and nothing within 3 m of the barn\'s doors or the garden\'s gate', () => {
    expect(clear(416.3, 101.5)).toBeGreaterThan(3.4);
    const p = sizeOf(pickUp());
    expect(p.min.x - farm.barn.x).toBeGreaterThan(1.9 + 3); // half the doors' width and 3 m
    expect(p.min.x - garden.posts[1].x).toBeGreaterThan(3);
  });
});

describe('the pick-up left by the barn', () => {
  it('is backed up to the barn\'s front, clear of the wall, its tyres on the concrete', () => {
    const p = sizeOf(pickUp());
    expect(barn.front - p.max.z).toBeGreaterThan(0.3);
    expect(barn.front - p.max.z).toBeLessThan(1.2);
    expect(p.max.x).toBeLessThan(barn.maxX);
    for (const w of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) expect(sizeOf(pickUp().getObjectByName(w)).min.y - top, w).toBeCloseTo(0, 1);
    const nose = new THREE.Vector3(0, 0, 1).transformDirection(pickUp().matrixWorld);
    expect(nose.z).toBeLessThan(-0.98); // towards the yard
  });

  it('is scenery: not one of the village\'s cars, not a unit, and nothing the farm sells, lends or keeps', () => {
    const scene = new THREE.Scene();
    const built = buildVillage({ ...headlessContext(), random: streamFor('buildVillage'), scene, layout: LAYOUT, heights, fixedBox: () => {} });
    // The pub's three, as they were dealt and stood before there was one here.
    expect(built.cars.map((c) => `${c.kind} ${c.colour} ${c.x.toFixed(1)} ${c.z.toFixed(1)} ${c.object.rotation.y.toFixed(2)}`)).toEqual([
      'tor 9059118 434.6 327.6 3.14', 'utv 10124078 417.8 327.6 3.14', 'utv 9059118 435.1 344.4 0.00',
    ]);
    const parked = built.approach.group.getObjectByName('village-parked');
    expect(parked.children).toHaveLength(1);
    for (const car of built.cars) expect(car.object.parent).not.toBe(parked);
    expect(parked.userData.still).toBe(true);
    expect(JSON.stringify(Object.keys(built))).not.toMatch(/parked|unit/);
    // The farm's own Tor is a spec of its own; nothing lists this one.
    for (const list of [FOR_SALE, NOT_FOR_SALE]) expect(JSON.stringify(list)).not.toMatch(/small ?farm/i);
    expect(LAYOUT.village.approach.farm.parked).toBeUndefined(); // no place in the layout for a vehicle to be dealt or kept
  }, 60000);

  it('wears its mud as one body: no part of it muddied in a frame of its own, which the village\'s merge would lose', () => {
    let own = 0;
    pickUp().traverse((o) => { if (o.userData.mudRest || o.userData.wiperSweep !== undefined) own++; });
    expect(own).toBe(0);
  });

  it('has nothing in it drawn that nobody can see: no engine under its bonnet, no belts, no knobs, no lamp\'s halo', () => {
    const hidden = [];
    pickUp().traverse((o) => { if (/^(engineBay|belt_)/.test(o.name)) hidden.push(o.name); });
    expect(hidden).toEqual([]);
  });
});

describe('the farm\'s name at the gate', () => {
  it('is on the wall\'s lane face just north of the gateway, facing the lane, below the coping and above the grass', () => {
    const board = named('nameBoard')[0];
    const b = sizeOf(board);
    const outer = yard.minX - farm.wall / 2;
    expect(b.max.x - outer).toBeGreaterThan(-0.001); // its back in the stone
    expect(b.max.x - outer).toBeLessThan(0.02);
    expect(outer - b.min.x).toBeGreaterThan(0.02); // its face out of it
    const face = new THREE.Vector3(0, 0, 1).transformDirection(board.matrixWorld);
    expect(face.x).toBeCloseTo(-1, 5);
    const pier = smallFarmYardSpots(farm).piers[0];
    expect(pier.z - 0.3 - b.max.z).toBeGreaterThan(0.1);
    expect(pier.z - 0.3 - b.max.z).toBeLessThan(0.6);
    const ground = heights.heightAt(outer - 0.1, board.position.z);
    expect(b.min.y - ground).toBeGreaterThan(0.6);
    expect(b.max.y).toBeLessThan(heights.heightAt(yard.minX, board.position.z) + farm.wallHeight - 0.04);
  });

  it('has churns dented where you see it, by a centimetre and a half or more', () => {
    for (const churn of named('milk churn')) {
      const pos = churn.children[0].geometry.getAttribute('position');
      let least = 1;
      for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > 0.05 && pos.getY(i) > 0.06 && pos.getY(i) < 0.42) least = Math.min(least, Math.hypot(pos.getX(i), pos.getZ(i)));
      expect(least).toBeLessThan(0.176 - 0.015);
      expect(Math.abs(churn.rotation.y)).toBeLessThan(0.8); // its front, and the join at its back to the wall
    }
  });

  it('is still all there once the village is merged: its back, its painted face and its edges, a mesh each', () => {
    const triangles = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ?? m.geometry.getAttribute('position')).count / 3; }); return n; };
    const M = makeVillageMaterials(() => 0.5);
    const board = laneEndFarmName(M);
    const before = triangles(board);
    const face = board.getObjectByName('nameBoardFace').material[1];
    mergeInto(board);
    expect(board.children.every((m) => !Array.isArray(m.material))).toBe(true);
    expect(board.children.map((m) => m.material)).toEqual(expect.arrayContaining([M.weathered, M.paintDark, face]));
    expect(triangles(board)).toBe(before);
  });

  it('says Lane End Farm, inside the board', () => {
    const [name] = drawn.filter((d) => /lane end/i.test(d.text));
    expect(name.text).toBe('Lane End Farm');
    expect(name.width).toBeLessThan(name.canvas - 40);
  });

  it('can be read from the saddle all the way up the track from 16 m out: nothing solid, and no brow of the ground, between a rider and it', () => {
    const board = named('nameBoard')[0].getWorldPosition(new THREE.Vector3());
    const eyes = [[yard.minX - 5, farm.gateway.z], [yard.minX - 9, farm.gateway.z], [yard.minX - 16, farm.gateway.z], [yard.minX - 14, farm.gateway.z + 3]];
    for (const [x, z] of eyes) {
      const eye = new THREE.Vector3(x, heights.heightAt(x, z) + 1.5, z);
      const to = board.clone().setX(board.x - 0.06).sub(eye);
      const hits = new THREE.Raycaster(eye, to.clone().normalize(), 0, to.length()).intersectObject(root, true);
      expect(hits, `${x}, ${z}`).toEqual([]);
      for (let t = 0.05; t < 0.95; t += 0.05) expect(eye.y + to.y * t, `the ground from ${x}, ${z}`).toBeGreaterThan(heights.heightAt(eye.x + to.x * t, eye.z + to.z * t));
    }
  });
});
