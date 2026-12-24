import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { TOOLS, TOOL_IDS } from '../src/items/toolKit.ts';
import { TOOL_SHAPES } from '../src/items/toolShapes.ts';

// The tool kit's models (#517): the toolbox open and shut, the board over the bench, and each tool, checked for faces that would flicker.

const load = async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const tools = await import('../src/items/toolModels.ts');
  const box = await import('../src/items/toolbox.ts');
  const board = await import('../src/workshop/toolBoardModel.ts');
  return { ...tools, ...box, ...board };
};

const fights = (group) => {
  group.updateMatrixWorld(true);
  return coplanarOverlaps(group, { gap: 0.003, minArea: 2e-6, textured: true }).map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`);
};

const world = { heightAt: () => 0 };

describe('the tool kit models', () => {
  it('builds every tool in the kit, and has a shape for each', async () => {
    const { buildToolModels } = await load();
    const models = buildToolModels();
    expect(Object.keys(models).sort()).toEqual([...TOOL_IDS].sort());
    expect(Object.keys(TOOL_SHAPES).sort()).toEqual([...TOOL_IDS].sort());
    for (const [id, m] of Object.entries(models)) {
      // Each stands up its own +y from its handle's end, about as long as its shape says.
      const b = new THREE.Box3().setFromObject(m);
      expect(b.max.y, id).toBeGreaterThan(TOOL_SHAPES[id].len * 0.8);
      expect(b.max.y, id).toBeLessThan(TOOL_SHAPES[id].len * 1.25);
    }
  });

  it('has no two faces of a tool on one plane', async () => {
    const { buildToolModel } = await load();
    for (const t of TOOLS) expect(fights(buildToolModel(t.id)), t.id).toEqual([]);
  });

  it('has no two faces of the toolbox on one plane, shut or open with its tools in', async () => {
    const { Toolbox, buildToolModels, BOX_SLOTS } = await load();
    const scene = new THREE.Scene();
    const box = new Toolbox({ scene, world, position: new THREE.Vector3(0, 0, 0) });
    box.proxy.removeFromParent();
    expect(fights(box.model)).toEqual([]);
    const models = buildToolModels();
    box.holdTools(models, Object.keys(BOX_SLOTS));
    box.setOpen(true);
    box.update(1);
    expect(box.open).toBe(1);
    expect(fights(box.model)).toEqual([]);
  });

  it('opens the trays up and out clear of the box, level, and lays every tool that lives in the box inside a tray or the well', async () => {
    const { Toolbox, buildToolModels, BOX_SLOTS, trayAt } = await load();
    for (const side of [-1, 1]) {
      const shut = trayAt(side, 0);
      const open = trayAt(side, 1);
      expect(Math.abs(open.z)).toBeGreaterThan(Math.abs(shut.z) + 0.1); // out over the side
      expect(Math.abs(open.z) - 0.052).toBeGreaterThan(0.11); // the tray's inner edge clear of the box's side
    }
    expect(Object.keys(BOX_SLOTS).sort()).toEqual(TOOLS.filter((t) => t.home === 'box').map((t) => t.id).sort());
    const scene = new THREE.Scene();
    const box = new Toolbox({ scene, world, position: new THREE.Vector3(0, 0, 0) });
    box.proxy.removeFromParent();
    const models = buildToolModels();
    box.holdTools(models, Object.keys(BOX_SLOTS));
    box.setOpen(true);
    box.update(1);
    box.model.updateMatrixWorld(true);
    for (const id of Object.keys(BOX_SLOTS)) {
      const tool = new THREE.Box3().setFromObject(models[id]);
      const holder = models[id].parent.parent; // its slot, then the tray's tools or the well
      const into = new THREE.Box3().setFromObject(holder.parent.name === 'toolbox-tray' ? holder.parent : box.model);
      expect(into.containsBox(tool.expandByScalar(-0.002)), id).toBe(true);
      expect(models[id].visible, id).toBe(true);
    }
    // Shut, nothing in it shows (so nothing pokes through the trays).
    box.setOpen(false);
    box.update(1);
    for (const id of Object.keys(BOX_SLOTS)) expect(models[id].visible, id).toBe(false);
  });

  it('has no two faces of the board on one plane, with its tools on it, and hangs each tool against the board on its hook', async () => {
    const { buildToolBoardModel, buildToolModels, BOARD_SLOTS, BOARD } = await load();
    const board = buildToolBoardModel();
    expect(fights(board)).toEqual([]);
    const models = buildToolModels();
    for (const id of Object.keys(BOARD_SLOTS)) board.userData.hang(models[id], id);
    expect(fights(board)).toEqual([]);
    board.updateMatrixWorld(true);
    for (const id of Object.keys(BOARD_SLOTS)) {
      const b = new THREE.Box3().setFromObject(models[id]);
      expect(b.min.z, id).toBeGreaterThan(BOARD.batten + BOARD.depth - 0.001); // in front of the board, not through it
      expect(b.min.z, id).toBeLessThan(BOARD.batten + BOARD.depth + 0.012); // and against it
      expect(b.min.x, id).toBeGreaterThan(BOARD.x - BOARD.width / 2); // inside the board's frame, carried on to the right over the box (#2188)
      expect(b.max.x, id).toBeLessThan(BOARD.x + BOARD.width / 2);
      expect(b.min.y, id).toBeGreaterThan(BOARD.y - BOARD.height / 2);
      expect(b.max.y, id).toBeLessThan(BOARD.y + BOARD.height / 2);
      const hook = new THREE.Box3().setFromObject(board.userData.hooks[id]);
      expect(hook.intersectsBox(b.expandByScalar(0.003)), `${id} rests on its hook`).toBe(true);
    }
  });
});
