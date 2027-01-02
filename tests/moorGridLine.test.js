import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { moorGrids, bridleGateAt } from '../src/world/moorPlaces.ts';
import { sidePoint, hedgeOffset, MOOR_SIDE } from '../src/world/laneHedges.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildBackLaneProps } from '../src/world/backLaneProps.ts';
import { buildMoorProps } from '../src/world/moorProps.ts';
import { buildBackLane } from '../src/world/props.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { glbModel } from './helpers/hedgeModels.js';

// The Moor's two cattle grids keep the sheep in (#1760): the line each closes runs from the hedge on one side of Back Lane to the hedge on the other, with no
// way through it but over the bars, the bridle gate stands in it, shut, and the grid is sunk over a pit in the road.

const lane = roadNetwork(LAYOUT).road('backLane');
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const grids = moorGrids(lane, LAYOUT);
const HALF = lane.halfWidth + 0.25; // m: half the bars' width
const SHEEP = { half: 0.2, low: 0.25, high: 0.7 }; // m: half as wide as a lean ewe or a lamb's whole breadth, and where its body is over the ground
const HOOF = 0.1; // m from a sheep's middle to its feet: within that of the bars it still has a foot between them

/** Every fixed box the lane's and the Moor's builders make, and what they draw. */
function built() {
  const boxes = [];
  const scene = new THREE.Scene();
  const { verts } = glbModel('hedge');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts.flat(), 3));
  const hedge = new THREE.Mesh(geo);
  const stand = () => ({ scene: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), scenes: [], animations: [] });
  const RAPIER = { ColliderDesc: { cylinder: () => ({ setTranslation: () => ({}) }) } };
  for (const [name, build] of [['buildBackLaneProps', buildBackLaneProps], ['buildMoorProps', buildMoorProps]]) {
    build({
      scene, layout: LAYOUT, heights, random: streamFor(name), streamFor, later: [], anchors: [], gateParams: {}, RAPIER, physics: { createCollider: () => {} },
      fixedBox: (x, y, z, hx, hy, hz, turn = 0) => boxes.push({ x, y, z, hx, hy, hz, turn }),
      drawDistance: { add: (o) => o }, scatter: { oaks: () => {}, bushes: () => {} },
      models: new Proxy({}, { get: (_t, k) => (k === 'hedge' ? { scene: hedge, scenes: [], animations: [] } : stand()) }),
    });
  }
  scene.updateMatrixWorld(true);
  return { boxes, scene };
}

/** Whether a sheep stood at (x, z) is stopped by any of `boxes`: a box as high as its body within half its breadth. */
function stopped(boxes, x, z) {
  const ground = heights.heightAt(x, z);
  return boxes.some((b) => {
    if (b.y - b.hy > ground + SHEEP.low || b.y + b.hy < ground + SHEEP.high) return false;
    const [dx, dz] = [x - b.x, z - b.z];
    const [u, v] = [dx * Math.cos(b.turn) - dz * Math.sin(b.turn), dx * Math.sin(b.turn) + dz * Math.cos(b.turn)];
    return Math.hypot(Math.max(0, Math.abs(u) - b.hx), Math.max(0, Math.abs(v) - b.hz)) < SHEEP.half;
  });
}

let made;
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  made = built();
});

describe('the line each of the Moor\'s cattle grids closes (#1760)', () => {
  it.each(grids.map((g) => [g.id, g]))('%s: a sheep walked across the road from hedge to hedge finds no way through but over the bars', (_id, g) => {
    // Across the lane, it may also step aside up to half a metre each way, and is through where nothing stops it at any of them.
    const through = [];
    const far = hedgeOffset(lane, g.s, -MOOR_SIDE);
    for (let off = -far; off <= hedgeOffset(lane, g.s, MOOR_SIDE) - 0.1; off += 0.05) { // (from there the rails turn back along the lane: the next test)
      let open = true;
      for (let along = -0.5; along <= 0.5 && open; along += 0.05) {
        const p = sidePoint(lane, g.s + along, MOOR_SIDE, off);
        open = !stopped(made.boxes, p.x, p.z);
      }
      if (open) through.push(+off.toFixed(2));
    }
    expect(through.length).toBeGreaterThan(0); // the bars
    expect(through.filter((off) => Math.abs(off) > HALF + HOOF)).toEqual([]);
  });

  it.each(grids.map((g) => [g.id, g]))('%s: nor from the gate back along the lane\'s side into the hedge, where its gate used to stand', (_id, g) => {
    const out = g.s < 1200 ? -1 : 1; // away from the common
    for (let d = 0; d <= 12; d += 0.05) {
      const p = sidePoint(lane, g.s + out * d, MOOR_SIDE, hedgeOffset(lane, g.s + out * d, MOOR_SIDE) - Math.max(0, 0.34 - d * 0.1));
      // Out from the lane through the hedge's line, anywhere within a metre of it.
      let open = true;
      for (let across = -1; across <= 1 && open; across += 0.05) open = !stopped(made.boxes, p.x + p.tz * MOOR_SIDE * across, p.z - p.tx * MOOR_SIDE * across);
      expect(open, `${d.toFixed(2)} m along`).toBe(false);
    }
  });

  it.each(grids.map((g) => [g.id, g]))('%s: the bridle gate stands in the line within 0.2 m, beside the grid, shut and facing along it', (_id, g) => {
    const [tx, tz] = [g.tx, g.tz];
    const gates = [];
    made.scene.traverse((o) => { if (o.name === 'bridleGate' && Math.hypot(o.position.x - g.x, o.position.z - g.z) < 15) gates.push(o); });
    expect(gates).toHaveLength(1);
    const [gate] = gates;
    // Both its posts, 0.78 m either way along it, are in the line across the lane through the grid's middle.
    const turn = new THREE.Vector3(0, 0, 1).applyQuaternion(gate.quaternion);
    for (const d of [-0.78, 0.78]) {
      const [x, z] = [gate.position.x + turn.x * d, gate.position.z + turn.z * d];
      expect(Math.abs((x - g.x) * tx + (z - g.z) * tz)).toBeLessThan(0.2);
    }
    // Its near post stands at the kerb, and its leaf runs from post to post: nothing of the gate is swung out of its line.
    const at = bridleGateAt(lane, g);
    expect(Math.hypot(at.x - g.x, at.z - g.z) - 0.86 - (HALF + 0.28)).toBeLessThan(0.05);
    const box = new THREE.Box3();
    gate.traverse((o) => { if (o.isMesh) box.union(new THREE.Box3().setFromBufferAttribute(o.geometry.getAttribute('position')).applyMatrix4(new THREE.Matrix4().copy(gate.matrixWorld).invert().multiply(o.matrixWorld))); });
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(0.15);
    expect(box.max.z - box.min.z).toBeGreaterThan(1.7);
  });

  it('leaves no hole a lamb could use under a rail, in the ditch or on the level', () => {
    const rails = [];
    made.scene.traverse((o) => { if (o.isMesh && o.parent?.name === 'moorGridRails') rails.push(o); });
    expect(rails.length).toBeGreaterThan(0);
    const ray = new THREE.Raycaster();
    for (const g of grids) {
      const far = hedgeOffset(lane, g.s, -MOOR_SIDE);
      for (let off = HALF + 0.45; off < far - 0.3; off += 0.1) {
        const p = sidePoint(lane, g.s, -MOOR_SIDE, off);
        const ground = heights.heightAt(p.x, p.z);
        ray.set(new THREE.Vector3(p.x, ground - 0.5, p.z), new THREE.Vector3(0, 1, 0));
        const under = Math.min(...rails.flatMap((r) => ray.intersectObject(r)).map((h) => h.point.y)) - ground;
        expect(under, `${g.id}, ${off.toFixed(1)} m out`).toBeLessThan(0.26);
      }
    }
  });
});

describe('the Moor\'s grids sunk in the road (#1760)', () => {
  it.each(grids.map((g, i) => [g.id, g, i]))('%s: the pit\'s floor is 0.3 m or more under the bars, which lie level with the tarmac and run kerb to kerb', (_id, g, i) => {
    const decks = [];
    made.scene.traverse((o) => { if (o.name === 'moorGrid') decks.push(o); });
    const deck = decks[i];
    const floor = deck.getObjectByName('gridPitFloor');
    expect(floor, 'the pit\'s floor').toBeTruthy();
    const bars = deck.getObjectByName('gridBars');
    bars.geometry.computeBoundingBox();
    const { min, max } = bars.geometry.boundingBox;
    floor.geometry.computeBoundingBox();
    const m = new THREE.Matrix4();
    bars.getMatrixAt(0, m);
    const barTop = max.y + m.elements[13];
    expect(barTop - floor.geometry.boundingBox.max.y).toBeGreaterThan(0.3);
    expect(Math.abs(deck.position.y + barTop - (heights.heightAt(g.x, g.z) + lane.lift + lane.camber))).toBeLessThan(0.04);
    for (const end of [-min.z, max.z]) expect(HALF - end).toBeLessThanOrEqual(0.02);
  });

  it('has no tarmac over either pit, and tarmac up to each sill', () => {
    const scene = new THREE.Scene();
    buildBackLane({ scene, layout: LAYOUT, heights });
    scene.updateMatrixWorld(true);
    const road = [];
    scene.traverse((o) => { if (o.isMesh) road.push(o); });
    const ray = new THREE.Raycaster();
    const over = (g, along, across) => {
      ray.set(new THREE.Vector3(g.x + g.tx * along - g.tz * across, heights.heightAt(g.x, g.z) + 5, g.z + g.tz * along + g.tx * across), new THREE.Vector3(0, -1, 0));
      return road.some((o) => ray.intersectObject(o).length > 0);
    };
    for (const g of grids) {
      for (const across of [-1.4, 0.02, 1.4]) {
        for (let along = -1.79; along <= 1.8; along += 0.3) expect(over(g, along, across), `${g.id} at ${along.toFixed(2)}, ${across}`).toBe(false);
        for (const along of [-2.25, 2.25]) expect(over(g, along, across), `${g.id} at ${along}, ${across}`).toBe(true);
      }
    }
  });
});
