import { describe, it, expect, vi } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The workshop manual lying open on the bench (#221): its pages, cover, slips and lifted pages must not fight.
describe('the workshop manual model', () => {
  it('has no two faces on one plane, which flicker as alpha fighting', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildManualModel } = await import('../src/workshop/manualModel.js');
    const group = buildManualModel();
    const fights = coplanarOverlaps(group, { gap: 0.003, minArea: 2e-6, textured: true });
    expect([...new Set(fights.map((f) => `${f.a}/${f.b} axis ${f.axis} dir ${f.dir} same ${f.sameMesh}`))]).toEqual([]);
  });

  it('prints the page it is open at on its spread', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildManualModel } = await import('../src/workshop/manualModel.js');
    const group = buildManualModel();
    expect(() => group.userData.paint(null, null, 1)).not.toThrow();
  });
});
