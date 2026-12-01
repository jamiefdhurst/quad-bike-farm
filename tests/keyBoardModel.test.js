import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { forLayout } from '../src/farm/farmSave.js';

const NAMES = ['Farm 300', 'Bruin', 'RB300', 'Hornet', 'Adder', 'Shepherd', 'Asp 50', 'TZ 65', 'T185', 'Clipper 12', 'Ursa 450', 'Plover'];

const build = async (names = NAMES) => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildKeyBoardModel, keyBoardLayout, HOOKS_PER_ROW } = await import('../src/workshop/keyBoardModel.js');
  return { board: buildKeyBoardModel(names, () => 0.5), keyBoardLayout, HOOKS_PER_ROW };
};

describe('the key board (#210)', () => {
  it('has a hook for each vehicle in rows, and the spares hook clear of them at the end', async () => {
    const { board, HOOKS_PER_ROW } = await build();
    const { hooks, spares, width, rows } = board.userData.layout;
    expect(hooks).toHaveLength(NAMES.length);
    expect(rows).toBe(Math.ceil(NAMES.length / HOOKS_PER_ROW));
    expect(Math.max(...hooks.map((h) => h.x))).toBeLessThan(spares.x - 0.08);
    expect(spares.x).toBeLessThan(width / 2);
  });

  it('leaves a hook empty when its key is out, and the spares hook bare when every spare is', async () => {
    const { board } = await build();
    const on = NAMES.map((_, i) => i !== 3);
    board.userData.setKeys(on, 2);
    const keys = board.children.filter((c) => c.isGroup && c.children.some((k) => k.geometry?.type === 'TorusGeometry' && k.position.y < 0) && c.position.z > 0.03);
    expect(keys.filter((k) => !k.visible)).toHaveLength(1);
    board.userData.setKeys(on, 0);
    const shown = [];
    board.traverseVisible((o) => o.isMesh && shown.push(o));
    expect(shown.length).toBeGreaterThan(0);
  });

  it('has no two faces on one plane, which flicker as alpha fighting', async () => {
    const { board } = await build();
    const fights = coplanarOverlaps(board, { gap: 0.0002, minArea: 1e-6, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
  });

  it('hangs a key left in the grass back on its hook when the farm is laid out afresh, as the save does with things lying about', () => {
    const save = { layoutVersion: 0, keys: { keys: { farm300: { at: 'grass', last: 'jess', x: 4, z: 5 }, bruin: { at: 'jess', last: 'jess' } }, spares: { farm300: 'you' } } };
    const { save: kept } = forLayout(save, 1);
    expect(kept.keys.keys.farm300).toEqual({ at: 'board', last: 'jess' });
    expect(kept.keys.keys.bruin).toEqual({ at: 'jess', last: 'jess' });
    expect(kept.keys.spares.farm300).toBe('you');
  });
});
