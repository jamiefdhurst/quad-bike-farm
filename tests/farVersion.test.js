import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { farTriangles, buildFarVersion, drawFull } from '../src/world/farVersion.ts';
import { farVillage } from '../src/world/villageProps.ts';
import { farNeighbourFarm } from '../src/world/neighbourFarmProps.ts';
import { garageFarShapes } from '../src/world/garageFar.ts';
import { forecourtParts, CANOPY } from '../src/world/villagePlaces.ts';
import { villageShape } from '../src/world/village.ts';
import { neighbourFarmShape } from '../src/world/neighbourFarm.ts';
import { LAYOUT } from '../src/world/layout.ts';

const house = { x: 10, z: 20, y: 2, halfX: 4, halfZ: 3, wallHeight: 4, ridge: 6.5, wall: '#8c877a', roof: '#42474c' };
const bounds = (positions) => {
  const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      b.min[k] = Math.min(b.min[k], positions[i + k]);
      b.max[k] = Math.max(b.max[k], positions[i + k]);
    }
  }
  return b;
};

describe('farTriangles', () => {
  it('draws a building as walls, two gables and two roof slopes, one colour a vertex', () => {
    const { positions, colors } = farTriangles({ buildings: [house] });
    expect(positions.length).toBe(colors.length);
    expect(positions.length / 9).toBe(10 + 2 + 4); // five wall faces, two gables, two slopes of two triangles
  });
  it('runs a turned building\'s ridge along z, its gables at the ends the lane looks along (#1518)', () => {
    const { positions } = farTriangles({ buildings: [{ ...house, halfX: 3, halfZ: 4, turned: true }] });
    const ridge = [];
    for (let i = 0; i < positions.length; i += 3) if (Math.abs(positions[i + 1] - 8.5) < 1e-9) ridge.push([positions[i], positions[i + 2]]);
    expect(new Set(ridge.map(([x]) => x))).toEqual(new Set([10]));
    expect([Math.min(...ridge.map((r) => r[1])), Math.max(...ridge.map((r) => r[1]))]).toEqual([15.7, 24.3]);
    const b = bounds(positions);
    expect([b.min[0], b.max[0]].map((v) => +v.toFixed(3))).toEqual([6.7, 13.3]); // the eaves over the long sides
  });
  it('stands the building on its floor, to the ridge, with the roof overhanging the walls', () => {
    const b = bounds(farTriangles({ buildings: [house] }).positions);
    expect(b.max[1]).toBeCloseTo(2 + 6.5);
    expect(b.min[1]).toBeLessThan(2); // sunk a little into the ground
    expect(b.min[0]).toBeLessThan(10 - 4);
    expect(b.max[2]).toBeGreaterThan(20 + 3);
  });
  it('draws a wall as a box', () => {
    const { positions } = farTriangles({ walls: [{ x: 0, z: 0, hx: 10, hz: 0.25, y: 1, height: 1.3, color: '#888888' }] });
    const b = bounds(positions);
    expect(b.max[1]).toBeCloseTo(2.3);
    expect(b.max[0]).toBeCloseTo(10);
  });
  it('is empty for nothing', () => {
    expect(buildFarVersion('x', {}).children).toHaveLength(0);
  });
});

describe('buildFarVersion', () => {
  it('is one named mesh that casts no shadow', () => {
    const g = buildFarVersion('somethingFar', { buildings: [house] });
    expect(g.name).toBe('somethingFar');
    const meshes = [];
    g.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes).toHaveLength(1);
    expect(meshes[0].castShadow).toBe(false);
    expect(meshes[0].geometry.getAttribute('normal')).toBeTruthy();
  });
});

describe('drawFull', () => {
  it('is full within the distance and far beyond it', () => {
    expect(drawFull(30, 45, false, 10)).toBe(true);
    expect(drawFull(60, 45, false, 10)).toBe(false);
  });
  it('holds the full version a margin further out once drawn, so it does not flicker on the line', () => {
    expect(drawFull(50, 45, true, 10)).toBe(true);
    expect(drawFull(50, 45, false, 10)).toBe(false);
    expect(drawFull(56, 45, true, 10)).toBe(false);
  });
  it('is always full with a distance of 0', () => {
    expect(drawFull(900, 0, false, 10)).toBe(true);
  });
});

describe('the far versions of the farm', () => {
  const heights = { heightAt: () => 3 };
  const count = (g) => {
    let n = 0;
    g.traverse((o) => o.isMesh && n++);
    return n;
  };
  it('has the village as one mesh, a box and roof for every building, and the lane\'s approach as another (#1087)', () => {
    const S = villageShape(LAYOUT);
    for (const [list, name] of [[S.buildings, 'villageFar'], [S.laneBuildings, 'villageApproachFar']]) {
      const g = farVillage(S, heights, list, name);
      expect(g.name).toBe(name);
      expect(count(g)).toBe(1);
      expect(g.children[0].geometry.getAttribute('position').count / 3).toBe(list.length * 16);
    }
    expect(S.laneBuildings.length).toBe(5); // the lane's three houses, the small farm's house and its barn
  });
  it('has the neighbour farm as one mesh: the house, the barn and the yard wall', () => {
    const s = neighbourFarmShape(LAYOUT);
    const g = farNeighbourFarm(s, 3);
    expect(g.name).toBe('neighbourFarmFar');
    expect(count(g)).toBe(1);
    expect(g.children[0].geometry.getAttribute('position').count / 3).toBe((2 + [s.house.wing, s.house.leanTo, s.parlour, s.tankRoom].filter(Boolean).length) * 16 + (s.walls.length + (s.slurry ? 1 : 0)) * 10); // the house's wing and scullery, the dairy's low buildings and slurry drum too
  });
  it('lies over the same ground as the full pieces, within the village and the yard', () => {
    const S = villageShape(LAYOUT);
    const g = farVillage(S, heights, S.buildings, 'villageFar');
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    expect(box.min.x).toBeGreaterThan(S.area.minX - 2);
    expect(box.max.x).toBeLessThan(S.area.maxX + 2);
    // The approach's (#1087) within its houses' gardens and the small farm's yard.
    const a = farVillage(S, heights, S.laneBuildings, 'villageApproachFar');
    a.updateMatrixWorld(true);
    const ab = new THREE.Box3().setFromObject(a);
    const r = S.approachBoxes;
    expect(ab.min.x).toBeGreaterThan(Math.min(...r.map((q) => q.minX)) - 2);
    expect(ab.max.x).toBeLessThan(Math.max(...r.map((q) => q.maxX)) + 2);
    expect(ab.min.z).toBeGreaterThan(Math.min(...r.map((q) => q.minZ)) - 2);
    expect(ab.max.z).toBeLessThan(Math.max(...r.map((q) => q.maxZ)) + 2);
  });
  it('has the garage\'s doors, name, canopy, posts, pumps and price board in its far version, each where the full one has it (#1518)', () => {
    const S = villageShape(LAYOUT);
    const { shapes } = garageFarShapes(S, () => 3);
    const { front, row, posts, pumps, board } = { front: S.garage.x - S.garage.halfZ, ...forecourtParts(S.garage, S) };
    // Two dark door openings with a shutter in each, the staff door and the name, on the front that faces the lane; and the name on the end the lane sees first.
    const onFront = shapes.panels.filter((p) => p.a.x === p.b.x);
    expect(onFront).toHaveLength(6);
    for (const p of onFront) {
      expect(front - p.a.x).toBeGreaterThan(0.1);
      expect(front - p.a.x).toBeLessThan(0.45);
      expect(Math.min(p.a.z, p.b.z)).toBeGreaterThan(S.garage.outer.minZ - 0.1);
      expect(Math.max(p.a.z, p.b.z)).toBeLessThan(S.garage.outer.maxZ + 0.1);
    }
    const [end] = shapes.panels.filter((p) => p.a.z === p.b.z);
    expect(end.a.z).toBeLessThan(S.garage.outer.minZ);
    const at = (p) => shapes.blocks.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) < 1e-6);
    expect(at(row).some((b) => b.hx === row.half + CANOPY.over && b.y0 > 6.8 && b.y1 < 8)).toBe(true);
    for (const p of posts) expect(Math.max(...at(p).map((b) => b.y1))).toBeCloseTo(at(row)[0].y0);
    for (const p of pumps) expect(at(p).length).toBeGreaterThan(0);
    expect(at(board).map((b) => b.y1).sort()).toEqual([5, 7.05]);
    // Drawn with the street's, one mesh still, and a few hundred triangles at the most.
    const g = farVillage(S, { heightAt: () => 3 }, S.buildings, 'villageFar', shapes);
    expect(count(g)).toBe(1);
    expect(g.children[0].geometry.getAttribute('position').count / 3 - S.buildings.length * 16).toBeLessThan(230);
  });
});
