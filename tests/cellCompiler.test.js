// The yard compiled into one cell (#1775): what it draws is the builders' own triangles with their own materials, vertex for vertex, so its look needs no walk.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { COMPILED, LIVE_PARTS, YARD_ROOTS, bucketOf, compileCell, compiledCell, sortCell, takeOut, trianglesOf } from '../src/world/cellCompiler.js';
import { MERGED_LAYER, shadowMergeable } from '../src/world/staticMerge.js';
import { LAYOUT } from '../src/world/layout.js';

let scene;
let roots;

// Some of the yard as the game builds it: the barn, some of its props (racks, boards, the charger, the jumpers and helmets that come and go), the weather vane
// and the generator, each a scene child under the name the far detail and the merge know it by.
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const c = headlessContext();
  scene = c.scene;
  const heightAt = () => 0;
  const put = (o, x, z) => {
    o.position.set(x, 0, z);
    scene.add(o);
  };
  const { buildBarnShed } = await import('../src/world/barnBuild.js');
  buildBarnShed({ ...c, scene });
  put((await import('../src/workshop/tyreRackModel.js')).buildTyreRackModel(), 3, 2);
  put((await import('../src/workshop/sparesModel.js')).buildSparesModel(), 4, 2);
  const board = (await import('../src/workshop/toolBoardModel.js')).buildToolBoardModel();
  board.userData.hang((await import('../src/items/toolModels.js')).buildToolModel('hammer'), 'hammer'); // as the game hangs them
  put(board, 5, 2);
  put((await import('../src/workshop/chargerModel.js')).buildChargerModel().group, 6, 2);
  const { JumperRail } = await import('../src/world/jumperRail.js');
  new JumperRail(scene, LAYOUT, heightAt);
  const { HelmetHooks } = await import('../src/world/helmetHooks.js');
  new HelmetHooks(scene, LAYOUT, heightAt);
  (await import('../src/world/weatherVane.js')).buildWeatherVane({ ...c, scene });
  put((await import('../src/items/generatorModel.js')).buildGeneratorModel().group, 8, 2);
  scene.updateMatrixWorld(true);
  roots = scene.children.filter((o) => YARD_ROOTS.includes(o.name));
});

/** Each still mesh's triangles, as world-space corner positions, grouped by material. */
function trianglesByMaterial(meshes) {
  const by = new Map();
  for (const m of meshes) {
    if (!m.material.visible) continue;
    const pos = m.geometry.attributes.position;
    const v = new THREE.Vector3();
    const out = by.get(m.material) ?? [];
    const corner = (i) => {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      return [v.x, v.y, v.z].map((n) => Math.fround(n)).join(','); // as a position buffer holds it
    };
    const n = m.geometry.index ? m.geometry.index.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const at = (k) => (m.geometry.index ? m.geometry.index.getX(i + k) : i + k);
      out.push(`${corner(at(0))}|${corner(at(1))}|${corner(at(2))}`);
    }
    by.set(m.material, out);
  }
  for (const list of by.values()) list.sort();
  return by;
}

describe('the yard compiled into one cell', () => {
  it('is asked for by the address', () => {
    expect(compiledCell('?compiled=yard')).toBe('yard');
    expect(compiledCell('?seed=3')).toBe(null);
    expect(compiledCell('?compiled=village')).toBe(null);
  });

  it('builds the roots it is meant to compile', () => {
    for (const name of ['barn', 'tyreRack', 'sparesRack', 'toolBoard', 'batteryCharger', 'jumperRack', 'helmetHooks', 'weatherVane', 'generator']) {
      expect(roots.map((r) => r.name), name).toContain(name);
    }
    expect(YARD_ROOTS).not.toContain('quad');
  });

  it('keeps every part the game moves, hides or opens live, and names why', () => {
    const { still, live } = sortCell(roots);
    expect(still.length).toBeGreaterThan(200);
    const stillSet = new Set(still.map((s) => s.mesh));
    for (const rule of LIVE_PARTS) {
      expect(rule.why.length, rule.root).toBeGreaterThan(10);
      const root = roots.find((r) => r.name === rule.root);
      if (!root) continue; // the animals, the bell: not built here
      const parts = rule.part === '*' ? [root] : [];
      const named = (n) => (rule.part.endsWith('*') ? n.startsWith(rule.part.slice(0, -1)) : n === rule.part);
      if (rule.part !== '*') root.traverse((o) => { if (o !== root && named(o.name)) parts.push(o); });
      expect(parts.length, `${rule.root}: ${rule.part}`).toBeGreaterThan(0);
      for (const p of parts) p.traverse((m) => { if (m.isMesh) expect(stillSet.has(m), `${rule.root}/${rule.part}`).toBe(false); });
    }
    expect(live.every((l) => l.why)).toBe(true);
  });

  it('draws the same triangles with the same materials as the meshes it was made from', () => {
    const { still } = sortCell(roots);
    const before = trianglesByMaterial(still.map((s) => s.mesh));
    const made = compileCell(still, { shadows: true });
    const compiled = Object.values(made.groups).flatMap((g) => g.children.filter((m) => m.name === 'compiled'));
    compiled.forEach((m) => m.updateMatrixWorld(true));
    const after = trianglesByMaterial(compiled);
    expect([...after.keys()].sort((a, b) => a.uuid.localeCompare(b.uuid))).toEqual([...before.keys()].sort((a, b) => a.uuid.localeCompare(b.uuid)));
    for (const [mat, list] of before) expect(after.get(mat), mat.name || mat.type).toEqual(list);
    // One mesh a material, but for parts that take shadows, draw in an order or carry attributes of their own.
    expect(compiled.length).toBeLessThan(before.size * 1.5);
    expect(made.triangles).toBe(compiled.reduce((n, m) => n + trianglesOf(m.geometry), 0));
  });

  it('casts the same shadows, from a mesh or two each bucket', () => {
    const { still } = sortCell(roots);
    const made = compileCell(still, { shadows: true });
    const casters = still.filter((s) => s.mesh.material.visible && shadowMergeable(s.mesh));
    const want = casters.reduce((n, s) => n + trianglesOf(s.mesh.geometry), 0);
    expect(made.shadowMeshes.reduce((n, m) => n + trianglesOf(m.geometry), 0)).toBe(want);
    expect(made.shadowMeshes.length).toBeLessThanOrEqual(6);
    for (const m of made.shadowMeshes) expect(Object.keys(m.geometry.attributes)).toEqual(['position']);
  });

  it('puts the barn props and the set pieces where the far detail hides them', () => {
    expect(bucketOf('tyreRack')).toBe('barnProps');
    expect(bucketOf('weatherVane')).toBe('setPieces');
    expect(bucketOf('barn')).toBe('always');
    const made = compileCell(sortCell(roots).still);
    expect(Object.values(made.groups).map((g) => g.name).sort()).toEqual(Object.values(COMPILED).sort());
  });

  it('takes the still parts out of the scene, leaving what finds them by name and where they were', () => {
    const local = new THREE.Scene();
    const shed = scene.children.find((o) => o.name === 'sparesRack').clone();
    local.add(shed);
    local.updateMatrixWorld(true);
    const { still } = sortCell([shed]);
    const where = new Map(still.map((s) => [s.mesh, s.mesh.matrixWorld.clone()]));
    let before = 0;
    local.traverse(() => before++);
    const out = takeOut(still, MERGED_LAYER);
    let after = 0;
    local.traverse(() => after++);
    expect(before - after).toBe(out);
    expect(out).toBeGreaterThan(20);
    expect(local.getObjectByName('sparesRack')).toBe(shed);
    expect(shed.userData.compiledBelow.length).toBe(out);
    for (const m of shed.userData.compiledBelow) {
      const p = m.getWorldPosition(new THREE.Vector3());
      expect(p.distanceTo(new THREE.Vector3().setFromMatrixPosition(where.get(m)))).toBeLessThan(1e-9);
    }
  });
});
