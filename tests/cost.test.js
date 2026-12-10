import { writeSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildWorldModels, pieceCost } from './helpers/worldModels.js';
import { buildAllModels } from './helpers/vehicleModels.js';

// What a piece or a vehicle costs to draw (#1788). `node tools/cost.mjs <name>` runs this file with the names in COST_NAMES and it prints a line for each;
// without them only the counting itself is tested, as building every model is bareBlocks.test.js's job.

const box = (mat) => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);

describe('pieceCost', () => {
  it('counts a draw call for each visible mesh, its triangles and each material once', () => {
    const wood = new THREE.MeshStandardMaterial();
    const g = new THREE.Group();
    g.add(box(wood), box(wood), box(new THREE.MeshStandardMaterial()));
    expect(pieceCost(g)).toEqual({ drawCalls: 3, triangles: 36, materials: 2 });
  });
  it('leaves out what is hidden and the invisible boxes you look at', () => {
    const g = new THREE.Group();
    const hidden = box(new THREE.MeshStandardMaterial());
    hidden.visible = false;
    g.add(box(new THREE.MeshBasicMaterial({ visible: false })), hidden, box(new THREE.MeshStandardMaterial()));
    expect(pieceCost(g)).toEqual({ drawCalls: 1, triangles: 12, materials: 1 });
  });
  it('counts an instanced mesh as one draw call with every copy its triangles, and a mesh of several materials as one call each', () => {
    const g = new THREE.Group();
    const many = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), 10);
    const sides = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), Array.from({ length: 6 }, () => new THREE.MeshStandardMaterial()));
    g.add(many, sides);
    expect(pieceCost(g)).toEqual({ drawCalls: 7, triangles: 132, materials: 7 });
  });
});

const names = (process.env.COST_NAMES ?? '').split('\n').map((s) => s.trim()).filter(Boolean);

describe.runIf(names.length)('the cost of named pieces', () => {
  it('prints each', async () => {
    const { models: world } = await buildWorldModels();
    const vehicles = (await buildAllModels()).map(({ id, model }) => ({ name: id, kind: 'vehicle', group: model })); // every spec in ALL_SPECS, by its id
    const models = [...world, ...vehicles];
    const out = [];
    for (const name of names) {
      const hits = models.filter((m) => m.name.toLowerCase() === name.toLowerCase());
      if (!hits.length) {
        const near = models.map((m) => m.name).filter((n) => n.toLowerCase().includes(name.toLowerCase()));
        out.push(`NO ${name}: no piece by that name${near.length ? `; did you mean ${near.join(', ')}` : ', see the names in tests/helpers/worldModels.js and the ids in tests/helpers/vehicleModels.js'}`);
        continue;
      }
      for (const { name: n, kind, group } of hits) {
        const c = pieceCost(group);
        out.push(`ok ${n} (${kind}): ${c.drawCalls} draw calls, ${c.triangles.toLocaleString('en-GB')} triangles, ${c.materials} materials`);
      }
    }
    writeSync(2, `\n${out.join('\n')}\n`); // past the runner, which holds back what a test logs
  }, 120_000);
});
