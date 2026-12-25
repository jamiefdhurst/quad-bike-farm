import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { Frame } from '../src/world/villageKit.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The village's gutters and downpipes (#1512): they hung inside the fascias and their necks went through the soffits. Measured from every mesh the builders
// put on every building `shellAndRoof` roofs, the street's, the approach's and the lane's two cottages, on the farm's own ground. The village merges a
// building's pieces when it is done, so they are caught as they are added; each keeps the place it had.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let scene;
/** Each building: { id, group, all: its meshes, rain: { trough: [...], stopEnd, bracket, outlet, pipe, clip, gully } }. */
let buildings;
/** Each run of gutter: { b, name, box, z: its middle's, out: which way is out from the wall, of(kind): the pieces of that kind on it }. */
let runs;

const inFrame = (mesh, b) => new THREE.Matrix4().multiplyMatrices(b.group.matrixWorld.clone().invert(), mesh.matrixWorld);
/** A mesh's box in its building's frame. */
const boxOf = (mesh, b) => {
  const m = inFrame(mesh, b);
  const pos = mesh.geometry.attributes.position;
  return new THREE.Box3().setFromPoints(Array.from({ length: pos.count }, (_, i) => V().fromBufferAttribute(pos, i).applyMatrix4(m)));
};
/** A mesh's box in the world, by where it stood (a merged piece has no parent now, so three would work it out afresh). */
const worldBoxOf = (mesh) => mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
/** Points along every edge of a mesh's triangles in the world, 2 cm apart, so a thin board across a long trough is found. */
function edgePoints(mesh) {
  const pos = mesh.geometry.attributes.position;
  const at = Array.from({ length: pos.count }, (_, i) => V().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  const index = mesh.geometry.index?.array ?? at.map((_, i) => i);
  const out = [];
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [at[index[i + k]], at[index[i + ((k + 1) % 3)]]];
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.02));
      for (let j = 0; j < n; j++) out.push(a.clone().lerp(b, j / n));
    }
  }
  return out;
}
/** How deep the deepest of `points` is in `other`, by its own box, so a board laid to the roof's pitch is measured square to itself. */
function depthIn(points, other) {
  const { min, max } = other.geometry.boundingBox;
  const inverse = other.matrixWorld.clone().invert();
  return points.reduce((deepest, p) => {
    const q = p.clone().applyMatrix4(inverse);
    return Math.max(deepest, Math.min(q.x - min.x, max.x - q.x, q.y - min.y, max.y - q.y, q.z - min.z, max.z - q.z));
  }, 0);
}
/** How far from `from` along `way` (a building's frame) the first of `meshes` is. */
function reach(b, meshes, from, way) {
  const ray = new THREE.Raycaster(from.clone().applyMatrix4(b.group.matrixWorld), way.clone().transformDirection(b.group.matrixWorld));
  return ray.intersectObjects(meshes, false)[0]?.distance ?? Infinity;
}
/** A building's long boards of a height and depth: its fascias, or with `pitched` the slopes of its roof. */
const boards = (b, test) => b.all.filter((o) => o.geometry.parameters?.width > 5 && test(o.geometry.parameters, o));
const isFascia = (p) => p.height === 0.16 && p.depth === 0.035;
const isSlope = (p, o) => o.rotation.x !== 0 && p.depth > 2;
/** The middle of a swept pipe's `i`th ring of eight in its building's frame, the last at -1. */
function ring(pipe, b, i) {
  const pos = pipe.geometry.attributes.position;
  const from = i < 0 ? pos.count + i * 8 : i * 8;
  const sum = V();
  for (let k = 0; k < 8; k++) sum.add(V().fromBufferAttribute(pos, from + k));
  return sum.divideScalar(8).applyMatrix4(inFrame(pipe, b));
}

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const added = [];
  const add = Frame.prototype.add;
  vi.spyOn(Frame.prototype, 'add').mockImplementation(function caught(...args) {
    const mesh = add.apply(this, args);
    let group = this.group;
    while (group.parent && !group.name.startsWith('village-')) group = group.parent;
    added.push({ mesh, group });
    return mesh;
  });
  const { buildVillage } = await import('../src/world/villageProps.ts');
  const { buildLaneFittings } = await import('../src/world/laneFittingsProps.ts');
  scene = new THREE.Scene();
  for (const build of [buildVillage, buildLaneFittings]) build({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
  scene.updateMatrixWorld(true);
  const by = new Map();
  for (const { mesh, group } of added) {
    mesh.geometry.computeBoundingBox();
    if (!by.has(group)) by.set(group, { id: group.name, group, all: [], rain: {} });
    const b = by.get(group);
    b.all.push(mesh);
    if (mesh.userData.rain) (b.rain[mesh.userData.rain] ??= []).push(mesh);
  }
  buildings = [...by.values()].filter((b) => boards(b, isSlope).length);
  runs = buildings.flatMap((b) => (b.rain.trough ?? []).map((mesh) => {
    const box = boxOf(mesh, b);
    const z = (box.min.z + box.max.z) / 2;
    const out = Math.sign(z);
    const of = (kind) => (b.rain[kind] ?? []).map((m) => ({ mesh: m, box: boxOf(m, b) }))
      .filter(({ box: o }) => o.min.x > box.min.x - 0.05 && o.max.x < box.max.x + 0.05 && Math.abs((out > 0 ? o.max.z : -o.min.z) - out * z) < 0.1);
    return { b, name: `${b.id} ${out > 0 ? 'front' : 'back'} x ${box.min.x.toFixed(1)} to ${box.max.x.toFixed(1)}`, box, z, out, of };
  }));
}, 60000);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the village\'s gutters and downpipes (#1512)', () => {
  it('hang on every eave but the thatched ones\': 45 runs on 19 of the 22 buildings, the fronts broken by a cross gable or a canopy in two', () => {
    expect(buildings).toHaveLength(22);
    const without = buildings.filter((b) => !b.rain.trough).map((b) => b.id);
    expect(without).toEqual(['village-n2', 'village-s3', 'village-l2']); // thatch throws its rain clear of the wall
    expect(runs).toHaveLength(19 * 2 + 3 + 3 + 1); // the three gabled houses' wings, the three bungalows' canopies, and the pub's kitchen
  });

  it('cost the lane\'s two cottages no draw call a strap: each is a mesh a material, as the village\'s are', () => {
    for (const id of ['village-lane1', 'village-lane2']) {
      const materials = [];
      buildings.find((b) => b.id === id).group.traverse((o) => { if (o.isMesh) materials.push(o.material); });
      expect(new Set(materials).size, id).toBe(materials.length);
    }
  });

  it('cross no soffit, fascia, slab, window, sign or anything else on their building', () => {
    const through = [];
    for (const b of buildings) {
      const others = b.all.filter((o) => !o.userData.rain).map((mesh) => ({ mesh, box: worldBoxOf(mesh) }));
      for (const [kind, meshes] of Object.entries(b.rain)) {
        for (const mesh of meshes) {
          const own = worldBoxOf(mesh);
          const near = others.filter((o) => o.box.intersectsBox(own));
          if (!near.length) continue;
          const points = edgePoints(mesh);
          for (const o of near) {
            const deep = depthIn(points, o.mesh);
            const held = kind === 'clip' ? 0.05 : 0.0065; // a strap's screwed 6 mm into the fascia, a clip's ears into the wall and its plinth
            if (deep > held) through.push(`${b.id}: a ${kind} is ${(deep * 100).toFixed(1)} cm into a ${JSON.stringify(o.mesh.geometry.parameters)} at ${o.mesh.position.toArray().map((v) => v.toFixed(2))}`);
          }
        }
      }
    }
    expect(through).toEqual([]);
  }, 60000);

  it('hang from fascias their soffits run into, and into the barge boards, with no line of daylight between them', () => {
    const open = [];
    for (const b of buildings) {
      const at = (test) => boards(b, test).map((m) => boxOf(m, b));
      const soffits = at((p) => p.height === 0.03 && p.depth < 1);
      expect(soffits, b.id).toHaveLength(2);
      for (const s of soffits) {
        const fascia = at(isFascia).find((o) => Math.sign(o.min.z) === Math.sign(s.min.z + s.max.z));
        const into = s.max.z > 0 ? s.max.z - fascia.min.z : fascia.max.z - s.min.z;
        const barges = b.all.filter((m) => m.geometry.parameters?.width === 0.035 && m.geometry.parameters.height === 0.2).map((m) => boxOf(m, b));
        const ends = Math.min(...[-1, 1].map((e) => Math.max(...barges.filter((o) => Math.sign(o.min.x) === e).map((o) => (e > 0 ? s.max.x - o.min.x : o.max.x - s.min.x)))));
        if (ends < 0.001) open.push(`${b.id}: ${(ends * 1000).toFixed(1)} mm from a barge board`);
        if (into < 0.005) open.push(`${b.id}: ${(into * 1000).toFixed(1)} mm`);
      }
    }
    expect(open).toEqual([]);
  });

  it('lie under the roof\'s edge and out past it, their backs to the fascia, so what runs off falls in', () => {
    const wrong = [];
    for (const { b, name, box, out } of runs) {
      const fascia = boards(b, isFascia).map((m) => boxOf(m, b)).find((o) => Math.sign(o.min.z) === out);
      const kitchen = Math.abs(box.min.z) > Math.abs(fascia.min.z) + 1;
      const slope = boards(b, isSlope).find((m) => Math.sign(m.position.z) === out);
      // The slope's lower edge: its box's two corners furthest from the ridge, top and foot. The kitchen's roof is flat, its lead drip over its own fascia.
      const { height: t, depth: d } = slope.geometry.parameters;
      const edge = kitchen ? { foot: 3.34, out: 3.0 + Math.abs(box.max.z + 3) } : { foot: V(0, -t / 2, (out * d) / 2).applyMatrix4(inFrame(slope, b)).y, out: Math.abs(V(0, t / 2, (out * d) / 2).applyMatrix4(inFrame(slope, b)).z) };
      const [back, front] = out > 0 ? [box.min.z, box.max.z] : [-box.max.z, -box.min.z];
      const under = edge.foot - box.max.y;
      if (under < 0 || under > (kitchen ? 0.2 : 0.02)) wrong.push(`${name}: its rim is ${(under * 100).toFixed(1)} cm under the roof's edge`);
      if (kitchen) continue;
      if (Math.abs(back - Math.max(Math.abs(fascia.min.z), Math.abs(fascia.max.z))) > 0.002) wrong.push(`${name}: its back is off the fascia`);
      if (front < edge.out + 0.1) wrong.push(`${name}: it reaches ${((front - edge.out) * 100).toFixed(1)} cm past the roof`);
    }
    expect(wrong).toEqual([]);
  });

  it('have a stop end closing each end of each run, and straps to the fascia no more than 1.35 m apart', () => {
    const wrong = [];
    for (const { b, name, box, z, of } of runs) {
      const stops = of('stopEnd');
      for (const s of [-1, 1]) {
        const from = V(s > 0 ? box.max.x - 0.2 : box.min.x + 0.2, box.max.y - 0.03, z);
        if (reach(b, stops.map((o) => o.mesh), from, V(s)) > 0.22) wrong.push(`${name}: open at its ${s > 0 ? 'right' : 'left'}`);
      }
      const plates = of('bracket').filter((o) => o.mesh.geometry.parameters.depth).map((o) => (o.box.min.x + o.box.max.x) / 2).sort((p, q) => p - q);
      [box.min.x, ...plates, box.max.x].reduce((p, q) => {
        if (q - p > 1.35) wrong.push(`${name}: no strap from ${p.toFixed(2)} to ${q.toFixed(2)}`);
        return q;
      });
    }
    expect(wrong).toEqual([]);
  });

  it('drain by an outlet in the gutter\'s bottom into each downpipe, one pipe from there to its shoe', () => {
    const wrong = [];
    let pipes = 0;
    for (const { b, name, box, z, of } of runs) {
      const spouts = of('outlet').filter((o) => o.mesh.geometry.parameters.radiusTop !== o.mesh.geometry.parameters.radiusBottom);
      const down = of('pipe');
      pipes += down.length;
      if (!down.length || down.length !== spouts.length) wrong.push(`${name}: ${down.length} downpipes and ${spouts.length} outlets`);
      for (const { mesh } of down) {
        const top = ring(mesh, b, 0);
        const spout = spouts.find((o) => Math.abs((o.box.min.x + o.box.max.x) / 2 - top.x) < 0.001);
        if (!spout) { wrong.push(`${name}: no outlet over the pipe at ${top.x.toFixed(2)}`); continue; }
        // The spout comes through the trough's bottom and the pipe's end is up inside it, both on the trough's middle line.
        if (spout.box.max.y < box.min.y + 0.015 || spout.box.min.y > box.min.y) wrong.push(`${name}: its outlet isn't through its bottom`);
        if (Math.abs(top.z - z) > 0.001 || top.y < spout.box.min.y + 0.01 || top.y > spout.box.max.y) wrong.push(`${name}: the pipe at ${top.x.toFixed(2)} stops short of its outlet`);
      }
    }
    expect(wrong).toEqual([]);
    expect(pipes).toBe(runs.length * 2 - 6 * 2 - 1); // two a run, one each side of a wing or a canopy, one on the kitchen
  });

  it('run down the wall on clips into it, to a shoe over a gully that stands on the ground or the paving there', () => {
    const wrong = [];
    for (const { b, name, out, of } of runs) {
      for (const { mesh } of of('pipe')) {
        const x = ring(mesh, b, 0).x;
        const [wall, mouth] = [ring(mesh, b, 5), ring(mesh, b, -1)]; // where it reaches the wall, under the neck's lower bend, and its shoe's end
        const at = (kind) => b.rain[kind].map((m) => ({ mesh: m, box: boxOf(m, b) })).filter((o) => Math.abs((o.box.min.x + o.box.max.x) / 2 - x) < 0.12 && Math.sign(o.box.min.z) === out && Math.abs((o.box.min.z + o.box.max.z) / 2 - wall.z) < 0.4);
        const ears = at('clip').filter((o) => o.mesh.geometry.parameters.width);
        const ys = ears.map((o) => (o.box.min.y + o.box.max.y) / 2).sort((p, q) => q - p);
        [wall.y, ...ys, mouth.y].reduce((p, q) => {
          if (p - q > 2) wrong.push(`${name}: the pipe at ${x.toFixed(1)} has no clip from ${p.toFixed(1)} to ${q.toFixed(1)}`);
          return q;
        });
        const solid = b.all.filter((o) => !o.userData.rain);
        for (const o of ears) {
          const depth = o.mesh.geometry.parameters.depth;
          const front = V(x + 0.043, (o.box.min.y + o.box.max.y) / 2, out > 0 ? o.box.max.z + 0.01 : o.box.min.z - 0.01);
          if (reach(b, solid, front, V(0, 0, -out)) > depth + 0.01) wrong.push(`${name}: a clip of the pipe at ${x.toFixed(1)} stops short of the wall`);
        }
        const gully = at('gully').reduce((box, o) => box.union(o.box), new THREE.Box3());
        if (mouth.x < gully.min.x || mouth.x > gully.max.x || mouth.z < gully.min.z + 0.05 || mouth.z > gully.max.z - 0.05) wrong.push(`${name}: the shoe at ${x.toFixed(1)} isn't over its gully`);
        if (mouth.y - gully.max.y < 0.01 || mouth.y - gully.max.y > 0.08) wrong.push(`${name}: the shoe at ${x.toFixed(1)} is ${(mouth.y - gully.max.y).toFixed(2)} m over its gully`);
        // The sump lies over the ground inside its kerb, or the paving shows through the bars.
        const sump = b.rain.gully.filter((m) => m.geometry.type === 'PlaneGeometry' && m.geometry.parameters.width > 0.2).map((m) => boxOf(m, b)).find((o) => Math.abs((o.min.x + o.max.x) / 2 - x) < 0.01 && Math.sign(o.min.z) === out && Math.abs(o.min.z - wall.z) < 0.4);
        // What lies beside the gully, a centimetre off each corner of its kerb: the highest thing drawn there, or the bare ground.
        const beside = [[gully.min.x - 0.01, gully.min.z], [gully.min.x - 0.01, gully.max.z], [gully.max.x + 0.01, gully.min.z], [gully.max.x + 0.01, gully.max.z]].map(([px, pz]) => {
          const p = V(px, gully.max.y + 0.3, pz).applyMatrix4(b.group.matrixWorld);
          const ray = new THREE.Raycaster(p, V(0, -1), 0, 2);
          ray.camera = new THREE.PerspectiveCamera();
          return ray.intersectObject(scene, true)[0]?.point.y ?? heights.heightAt(p.x, p.z);
        });
        const [low, high] = [Math.min(...beside) - b.group.position.y, Math.max(...beside) - b.group.position.y];
        const over = gully.max.y - high;
        if (sump.max.y - high < 0.0005) wrong.push(`${name}: what is beside the gully at ${x.toFixed(1)} is over its sump`);
        if (over < 0.01 || over > 0.08) wrong.push(`${name}: the gully at ${x.toFixed(1)} stands ${(over * 100).toFixed(1)} cm over what is beside it`);
        if (gully.min.y > low) wrong.push(`${name}: the gully at ${x.toFixed(1)} hangs ${((gully.min.y - low) * 100).toFixed(1)} cm clear of the ground on its low side`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('share no plane with each other or with what they hang on', () => {
    const fights = [];
    for (const b of buildings.filter((o) => o.rain.trough)) {
      const g = new THREE.Group();
      const all = b.all.map((m) => { const c = new THREE.Mesh(m.geometry, m.material); c.applyMatrix4(inFrame(m, b)); c.userData.rain = m.userData.rain; return c; });
      const wet = new THREE.Box3();
      for (const c of all) if (c.userData.rain) wet.expandByObject(c);
      g.add(...all);
      const near = b.all.filter((m) => m.userData.rain).map((m) => boxOf(m, b).expandByScalar(0.002));
      const found = coplanarOverlaps(g, { textured: true, skip: (o) => !o.userData.rain && !near.some((n) => n.intersectsBox(new THREE.Box3().setFromObject(o))) });
      for (const f of found) if (near.some((n) => n.containsPoint(V(...f.at)))) fights.push(`${b.id} ${JSON.stringify(f)}`.slice(0, 260));
    }
    expect(fights).toEqual([]);
  }, 60000);
});
