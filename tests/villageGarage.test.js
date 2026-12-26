import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LAYOUT } from '../src/world/layout.ts';

import { villageShape, motBayRect, forecourtMarkings, villageMudBounds } from '../src/world/village.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { SET_PIECE_NAMES } from '../src/world/farDetail.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { FORECOURT_LIFT } from '../src/world/village.ts';
import { cornerWallThings } from '../src/world/villagePlaces.ts';
import { FORECOURT_SIGN, FORECOURT_WORDS } from '../src/world/roadSigns.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { letterWords } from '../src/world/footwaySignFace.ts';

// What the recheck of #688 found (#1031): the garage's canopy panels, the forecourt's markings, the new farm's mud grid and the bridge's cost.
const two = LAYOUT;
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const box = (m) => ({ minX: m.x - m.w / 2, maxX: m.x + m.w / 2, minZ: m.z - m.d / 2, maxZ: m.z + m.d / 2 });

describe('what is painted on the forecourt', () => {
  for (const [name, layout] of [['today\'s farm', LAYOUT], ['the new farm', two]]) {
    it(`has nothing in the MOT bay and every drain beyond the pumps, away from the garage, on ${name}`, () => {
      const g = villageShape(layout).garage;
      const bay = motBayRect(g);
      const marks = forecourtMarkings(layout.village.garage, layout.village.garage.pumps);
      expect(marks.lines.length).toBeGreaterThan(0);
      for (const m of [...marks.lines, ...marks.drains]) expect(overlap(box(m), bay), `${m.x} ${m.z}`).toBe(false);
      const away = Math.cos(g.yaw) > 0 ? 1 : -1;
      const { spots } = layout.village.garage.pumps;
      expect(marks.drains).toHaveLength(spots.length * 2); // a bay each side of the island at each (#1520)
      marks.drains.forEach((d, i) => expect((d.z - spots[Math.floor(i / 2)].z) * away).toBeGreaterThan(3));
    });
  }
});

describe('the canopy\'s lit panels', () => {
  async function canopy() {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const built = buildVillage({ scene: new THREE.Scene(), layout: LAYOUT, heights, fixedBox: () => {}, random: () => 0.5, laneTexture: () => fakeCanvas() });
    return built.garage.group;
  }

  it('are what you see looking up from under it, not the navy band\'s underside', async () => {
    const root = await canopy();
    root.updateMatrixWorld(true);
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const { spots } = LAYOUT.village.garage.pumps;
    const meshes = [];
    root.traverse((o) => o.isMesh && meshes.push(o));
    const ray = new THREE.Raycaster();
    for (const [x, z] of spots.flatMap((p) => [[p.x + 1.6, p.z], [p.x - 1.6, p.z]])) { // each side of each pump, under one of the long strips (up from a pump itself hits its own head)
      ray.set(new THREE.Vector3(x, heights.heightAt(x, z) + 1.5, z), new THREE.Vector3(0, 1, 0));
      const hit = ray.intersectObjects(meshes, false)[0];
      expect(hit, `beside ${x}, ${z}`).toBeTruthy();
      expect(hit.object.material.emissive.getHex(), `beside ${x}, ${z}`).not.toBe(0); // a lit panel (the fascia and the roof are not)
    }
  });
});

describe('the new farm\'s village costs', () => {
  it('has the bridge named as a set piece, in a mesh a material', async () => {
    expect(SET_PIECE_NAMES).toContain('laneBridge');
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildBrookCulvert } = await import('../src/world/brookProps.ts');
    const scene = new THREE.Scene();
    buildBrookCulvert({ layout: two, scene, heights: createTerrainHeight(two, new Track(two.trackPoints)), fixedBox: () => {}, random: () => 0.5 });
    const meshes = [];
    scene.getObjectByName('laneBridge').traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes.length).toBeLessThanOrEqual(new Set(meshes.map((m) => m.material)).size);
  });
});

describe('the village\'s road mud grids', () => {
  const cells = (b) => Math.ceil((b.maxX - b.minX) / 0.5) * Math.ceil((b.maxZ - b.minZ) / 0.5);

  it('are a few tens of thousands of cells on the new farm, not the whole 325 by 226 m, and cover the street, the car park and the forecourt', () => {
    const bounds = villageMudBounds(two, roadNetwork(two), 0.85);
    expect(bounds).toHaveLength(8); // the street's in six along its bends, the car park and the forecourt (#1537)
    expect(bounds.reduce((n, b) => n + cells(b), 0)).toBeLessThan(40000);
    const S = villageShape(two);
    const covered = (x, z) => bounds.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
    for (const p of S.road.filter((_, i) => i % 5 === 0)) expect(covered(p.x, p.z)).toBe(true);
    for (const p of S.road) for (const o of [-1, 1].map((s) => s * (S.roadHalfWidth + 0.5))) expect(covered(p.x - p.tz * o, p.z + p.tx * o)).toBe(true); // from edge to edge, at the joins too
    expect(covered(S.carPark.minX + 2, S.carPark.minZ + 2)).toBe(true);
    expect(covered(S.forecourt.minX + 2, S.forecourt.minZ + 2)).toBe(true);
  });

});

describe('the forecourt over its ground (#1533)', () => {
  it('has the ground below the slab everywhere on it, out to the walls, under the garage and down both ways, and the slab one flat level between them', async () => {
    const { forecourtSlab } = await import('../src/world/garageCornerProps.ts');
    const S = villageShape(LAYOUT);
    const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
    const fc = S.forecourt;
    const slab = forecourtSlab(S.corner, fc, h, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    slab.updateMatrixWorld(true);
    // The ground as it is drawn: straight between its metres, by whichever way its squares are cut is the higher.
    const drawn = (x, z) => {
      const [i, k] = [Math.floor(x), Math.floor(z)];
      const [u, v] = [x - i, z - k];
      const [a, b, c, d] = [h(i, k), h(i + 1, k), h(i, k + 1), h(i + 1, k + 1)];
      return Math.max(u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v), u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u);
    };
    const ray = new THREE.Raycaster();
    const { wayIn, wayOut } = S.v.garage;
    const level = h(S.v.garage.level.x, S.v.garage.level.z);
    let [flat, all] = [0, 0];
    for (let x = wayIn.minX + 0.2; x < S.corner.eastX - 0.02; x += 0.23) {
      for (let z = fc.minZ + 0.02; z < wayOut.maxZ - 0.3; z += 0.23) {
        ray.set(new THREE.Vector3(x, level + 5, z), new THREE.Vector3(0, -1, 0));
        const [hit] = ray.intersectObject(slab);
        const on = x > fc.minX && x < fc.maxX && z < fc.maxZ;
        const beside = x > S.corner.turnX - 0.05 && z < S.corner.building.minZ + 0.05; // along the garage's side, past the wall that turns in to its corner
        if (on && !beside) expect(hit, `a hole at ${x}, ${z}`).toBeDefined();
        if (!hit) continue;
        all++;
        expect(hit.point.y - drawn(x, z), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBeGreaterThan(0.01);
        if (!on || (x < wayIn.maxX + 0.5 && z > wayIn.kerb.minZ - 0.5 && z < wayIn.kerb.maxZ + 0.5)) continue; // (the ramp's sides run out into it there)
        flat++;
        expect(Math.abs(hit.point.y - level - FORECOURT_LIFT), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBeLessThan(0.02);
      }
    }
    expect(flat).toBeGreaterThan(11000);
    expect(all).toBeGreaterThan(flat + 1000);
  });

  it('meets the footway, the walls and the garage with no strip of grass between, north and south of the way in and along the east', async () => {
    const { forecourtSlab } = await import('../src/world/garageCornerProps.ts');
    const S = villageShape(LAYOUT);
    const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
    const { wayIn } = S.v.garage;
    const slab = forecourtSlab(S.corner, S.forecourt, h, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    slab.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const walls = cornerWallThings(S).map((w) => ({ minX: w.x - w.hx, maxX: w.x + w.hx, minZ: w.z - w.hz, maxZ: w.z + w.hz }));
    const bare = (x, z) => {
      if (walls.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ)) return false;
      ray.set(new THREE.Vector3(x, h(x, z) + 1, z), new THREE.Vector3(0, -1, 0));
      return !ray.intersectObject(slab).length;
    };
    const backX = S.corner.footway[0].at(-1).back[0];
    for (let x = backX + 0.17; x < S.forecourt.minX; x += 0.07) { // (the haunch by the wall's foot is the kerb's, 16 cm)
      for (let z = S.forecourt.minZ; z < S.forecourt.maxZ; z += 0.19) expect(bare(x, z), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(false);
    }
    for (let z = wayIn.kerb.minZ; z < wayIn.kerb.maxZ; z += 0.1) expect(bare(backX + 0.03, z), `by the footway, ${z.toFixed(2)}`).toBe(false);
    for (let x = S.forecourt.maxX + 0.02; x < S.corner.eastX + 0.1; x += 0.07) for (let z = S.garage.outer.maxZ + 0.02; z < S.forecourt.maxZ; z += 0.19) expect(bare(x, z), `east, ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(false);
  });

  it('has no two faces fighting for one plane in its slab, footway, kerbs, walls and signs', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildGarageCorner, forecourtSlab } = await import('../src/world/garageCornerProps.ts');
    const S = villageShape(LAYOUT);
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const plain = new THREE.MeshBasicMaterial();
    const garage = new THREE.Group();
    const M = { paving: plain, kerb: plain.clone(), stone: plain.clone() };
    buildGarageCorner({ S, M, heights, fixedBox: () => {}, random: () => 0.5, rootGroup: (name) => Object.assign(new THREE.Group(), { name }) }, garage, plain.clone());
    garage.add(forecourtSlab(S.corner, S.forecourt, heights.heightAt, plain.clone()));
    let meshes = 0;
    garage.traverse((o) => { meshes += o.isMesh ? 1 : 0; });
    expect(meshes).toBeGreaterThan(15); // the slab, the footway's, ten lengths of wall and two signs
    const fights = coplanarOverlaps(garage, { gap: 0.003, minArea: 5e-3, textured: true })
      .filter((f) => f.at[1] > heights.heightAt(f.at[0], f.at[2]) && (f.axis !== 1 || f.dir > 0)); // (what is in the ground doesn't show)
    expect(fights.map((f) => `${f.axis} ${f.area.toFixed(3)} ${f.at.map((v) => v.toFixed(2))}`).slice(0, 12)).toEqual([]);
  });

  it('counts as concrete, and is stood on at its own height, just where it is drawn', () => {
    const S = villageShape(LAYOUT);
    const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
    const { corner, forecourt: fc } = S;
    const lift = (x, z) => S.drawnLiftAt(x, z, h).on;
    const beside = [corner.turnX + 1.5, corner.building.minZ - 0.35]; // the grass along the garage's north side
    expect([S.tarmacAt(...beside), lift(...beside)]).toEqual([0, 0]);
    for (const p of [[corner.eastX - 0.05, (corner.building.maxZ + fc.maxZ) / 2], [corner.turnX - 0.5, fc.minZ + 0.1], [fc.maxX - 0.1, fc.maxZ - 1]]) {
      expect(S.tarmacAt(...p), `${p}`).toBeCloseTo(1, 6);
      expect(lift(...p), `${p}`).toBeGreaterThanOrEqual(FORECOURT_LIFT);
    }
  });

  it('has Way In and Way Out in letters that fit their plates', () => {
    const { plate, edge, tall, lines } = FORECOURT_SIGN;
    const drawn = Object.values(FORECOURT_WORDS).map((words) => words.flatMap((word, i) => letterWords(word, tall, lines[i])));
    expect(drawn.map((w) => w.map((l) => l.letter).join(''))).toEqual(['WayIn', 'WayOut']);
    for (const [x, y] of drawn.flat().flatMap((l) => l.outlines.flat())) {
      expect(Math.abs(x)).toBeLessThan(plate / 2 - edge - 0.01);
      expect(y > edge + 0.01 && y < plate - edge - 0.01, `${y}`).toBe(true);
    }
  });
});
