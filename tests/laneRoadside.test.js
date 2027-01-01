import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { buildRoadMesh, cutHoles } from '../src/world/roadMesh.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { laneDrains, laneFingerpost } from '../src/world/lanePlaces.ts';
import { fordBed } from '../src/world/laneSigns.ts';
import { drainHole } from '../src/world/kits/ground.ts';
import { buildBackLaneProps } from '../src/world/backLaneProps.ts';
import { buildLaneFittings } from '../src/world/laneFittingsProps.ts';
import { buildARoadProps } from '../src/world/aRoadProps.ts';
import { buildGritBin, GRIT_BIN } from '../src/world/gritBin.ts';
import { buildFingerpost, FOOTPATH_POST, FOOTPATH_WORDS, armWords } from '../src/world/footpathPost.ts';
import { GIVE_WAY_AHEAD, GIVE_WAY_YARDS, giveWayAheadGround, giveWayAheadWords } from '../src/world/giveWayAheadFace.ts';
import { wordsWide } from '../src/world/directionFaces.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { topsOf, worldPoints } from './helpers/roadTops.js';

// What stands by Back Lane, on the live farm: its drains let into its tarmac (#1759), the council's grit bins (#1757) and the footpath's fingerpost (#1753).

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const named = (root, name) => {
  root.updateMatrixWorld(true);
  return root.getObjectsByProperty('name', name);
};
const drawn = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n++; }); return n; };
let lane;
const scenes = [];

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const c = headlessContext();
  lane = new THREE.Group();
  for (const g of buildBackLaneProps({ ...c, scene: new THREE.Scene() }).groups) lane.add(g);
  for (const build of [buildLaneFittings, buildARoadProps]) {
    const scene = new THREE.Scene();
    build({ ...headlessContext(), scene });
    scenes.push(scene);
  }
}, 60000);

describe("Back Lane's drains (#1759)", () => {
  const drains = laneDrains(road);
  let carriageway;
  beforeAll(() => {
    [carriageway] = buildRoadMesh({ scene: new THREE.Scene(), road: { ...road, strip: null, gap: fordBed(road) }, points: net.pointsAlong('backLane', { step: 1 }), heights, texture: new THREE.Texture() });
  });

  it('lie with every corner of their iron within a centimetre of the road as it is drawn there, and none of it over the road', () => {
    const stood = named(lane, 'roadDrain');
    expect(stood.length).toBe(drains.length);
    for (const d of drains) {
      const g = stood.find((o) => Math.hypot(o.position.x - d.x, o.position.z - d.z) < 0.01);
      const top = topsOf(carriageway.geometry, d, 6);
      const pts = worldPoints(named(g, 'drainIron')[0], THREE);
      for (const [x, z] of [[-0.35, -0.25], [-0.35, 0.25], [0.35, -0.25], [0.35, 0.25]]) {
        const at = new THREE.Vector3(x, 0, z).applyMatrix4(g.matrixWorld);
        const corner = pts.filter((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.01);
        expect(corner.length).toBeGreaterThan(0);
        const off = Math.max(...corner.map((p) => p.y)) - top(at.x, at.z);
        expect(Math.abs(off), `the drain ${Math.round(d.s)} m along, corner ${x}, ${z}`).toBeLessThan(0.01);
      }
      for (const p of pts) expect(p.y - top(p.x, p.z)).toBeLessThan(0.001);
    }
  });

  it('stand over their own hole in the road, with the rest of the road lying as it did', () => {
    const g = carriageway.geometry.clone();
    cutHoles(g, drains.map((d) => ({ x: d.x, z: d.z, yaw: d.yaw, ...drainHole(-d.side) })));
    for (const d of drains) {
      const [was, is] = [topsOf(carriageway.geometry, d, 6), topsOf(g, d, 6)];
      const hole = drainHole(-d.side);
      const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
      for (let x = -1; x <= 1; x += 0.11) {
        for (let z = -0.9; z <= 0.9; z += 0.07) {
          const at = [d.x + x * cos + z * sin, d.z - x * sin + z * cos];
          const inside = x > hole.minX && x < hole.maxX && z > hole.minZ && z < hole.maxZ;
          const edge = Math.min(Math.abs(x - hole.minX), Math.abs(x - hole.maxX), Math.abs(z - hole.minZ), Math.abs(z - hole.maxZ));
          if (edge < 0.01) continue;
          const [a, b] = [was(...at), is(...at) ?? is(at[0] + 0.0005, at[1] + 0.0003)]; // (the second look for a point on the very line two triangles share)
          if (a === null) continue; // off the road's edge
          if (inside) expect(b, `${x}, ${z}`).toBeNull();
          else expect(b, `${x}, ${z} by the drain at ${d.s}, ${JSON.stringify(hole)}`).toBeCloseTo(a, 4);
        }
      }
    }
  });
});

describe('a council grit bin (#1757)', () => {
  it('is three draw calls at most', () => expect(drawn(buildGritBin())).toBeLessThanOrEqual(3));

  it('stands with its foot under the ground at each corner, everywhere one stands', () => {
    const bins = scenes.flatMap((s) => named(s, 'gritBin'));
    expect(bins.length).toBe(LAYOUT.laneFittings.gritBins.length + 1); // the lane's, and the A-road's first junction's
    for (const b of bins) {
      const body = worldPoints(named(b, 'gritBinBody')[0], THREE);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const at = new THREE.Vector3(sx * GRIT_BIN.hx * 0.9, 0, sz * GRIT_BIN.hz * 0.85).applyMatrix4(b.matrixWorld);
          const foot = Math.min(...body.filter((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.14).map((p) => p.y));
          expect(foot - heights.heightAt(at.x, at.z), `the bin at ${b.position.x.toFixed(0)}, ${b.position.z.toFixed(0)}`).toBeLessThan(-0.05);
        }
      }
    }
  });

  it('has nothing in it lying in the same plane as something else, past a single chipping\'s underside', () => {
    expect(coplanarOverlaps(buildGritBin(), { gap: 0.0015, minArea: 1.5e-4, textured: true })).toEqual([]);
  });
});

describe("the footpath's fingerpost (#1753)", () => {
  it('stands with its foot under the ground at every corner', () => {
    const at = laneFingerpost(road);
    const [post] = named(lane, 'fingerpost');
    expect(Math.hypot(post.position.x - at.x, post.position.z - at.z)).toBeLessThan(0.01);
    const pts = worldPoints(named(post, 'fingerpostTimber')[0], THREE);
    const half = FOOTPATH_POST.wide / 2;
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const c = new THREE.Vector3(sx * half, 0, sz * half).applyMatrix4(post.matrixWorld);
      const foot = Math.min(...pts.filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < 0.06).map((p) => p.y));
      expect(foot - heights.heightAt(c.x, c.z)).toBeLessThan(-0.3);
    }
  });

  it('points the way the path goes, its words and its point on the board', () => {
    const [post] = named(lane, 'fingerpost');
    const way = new THREE.Vector3(1, 0, 0).transformDirection(post.matrixWorld);
    const { at, to } = road.footpath;
    expect(way.x * (to[0] - at[0]) + way.z * (to[1] - at[1])).toBeGreaterThan(0.99 * Math.hypot(to[0] - at[0], to[1] - at[1]));
    const { arm } = FOOTPATH_POST;
    const lines = armWords(0.085);
    expect(lines.map((l) => l.text)).toEqual([...FOOTPATH_WORDS]);
    for (const l of lines) {
      expect(l.x).toBeGreaterThan(FOOTPATH_POST.wide / 2); // clear of the post it is bolted to
      expect(l.x + wordsWide(l.text) * l.sw).toBeLessThan(arm.shoulder);
    }
  });

  it('has nothing in it lying in the same plane as something else', () => {
    expect(coplanarOverlaps(buildFingerpost(), { gap: 0.0002, minArea: 1e-4, textured: true })).toEqual([]);
  });
});

describe('the warning of a give-way line ahead (#1756)', () => {
  it('is a triangle point down with nothing on it, over a plate its words fit', () => {
    const [left, right, point] = giveWayAheadGround();
    expect(left[1]).toBe(right[1]);
    expect(point[1]).toBeLessThan(left[1]);
    expect(point[1]).toBeGreaterThan(GIVE_WAY_AHEAD.plate.high + GIVE_WAY_AHEAD.gap);
    expect(giveWayAheadWords().map((l) => l.text)).toEqual(['GIVE WAY', `${GIVE_WAY_YARDS} yds`]);
    for (const l of giveWayAheadWords()) {
      expect(wordsWide(l.text) * l.sw).toBeLessThan(GIVE_WAY_AHEAD.plate.wide - 2 * GIVE_WAY_AHEAD.plate.edge);
      expect(l.y).toBeGreaterThan(GIVE_WAY_AHEAD.plate.edge);
      expect(l.y).toBeLessThan(GIVE_WAY_AHEAD.plate.high - GIVE_WAY_AHEAD.plate.edge);
    }
  });
});
