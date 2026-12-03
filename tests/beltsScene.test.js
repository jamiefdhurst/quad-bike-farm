import { describe, it, expect } from 'vitest';
import { beltsWorn } from '../src/debug/sceneSetups.js';
import { SCENES } from '../src/debug/scenes.js';

// The scene for looking at the girls' worn belts (#305): both girls sat in a car as the morning sits them, staying there.

function standIn({ kinds = ['griffin', 'finch'], busy = [] } = {}) {
  const asked = [];
  const cabs = kinds.map((kind) => ({
    kind,
    unit: { label: kind === 'finch' ? 'Finch' : 'Griffin' },
    mount: { slots: { left: { name: 'left', girl: null }, rearLeft: { name: 'rearLeft', girl: null } } },
    ride: { ask: (id) => asked.push([kind, id]) },
  }));
  const girl = (id) => ({
    character: { id },
    sitInNow(mount, slot) {
      if (busy.includes(id)) return false;
      slot.girl = this;
      this.sat = [mount, slot.name];
      return true;
    },
  });
  return { g: { bigs: { cabs: () => cabs }, companions: [girl('amy'), girl('jess')] }, cabs, asked };
}

describe('the worn belts scene', () => {
  it('sits Amy in the Finch\'s passenger seat and Jess behind her, both staying', () => {
    const { g, cabs, asked } = standIn();
    const lines = beltsWorn(g);
    const finch = cabs.find((c) => c.kind === 'finch');
    expect(g.companions[0].sat).toEqual([finch.mount, 'left']);
    expect(g.companions[1].sat).toEqual([finch.mount, 'rearLeft']);
    expect(asked).toEqual([['finch', 'amy'], ['finch', 'jess']]);
    expect(lines.at(-1)).toMatch(/Finch/);
  });

  it('uses the Griffin when there is no Finch, and says when there is neither or a girl is busy', () => {
    const { g, cabs } = standIn({ kinds: ['griffin'], busy: ['jess'] });
    const lines = beltsWorn(g);
    expect(g.companions[0].sat[0]).toBe(cabs[0].mount);
    expect(lines.some((l) => /Jess isn't free/.test(l))).toBe(true);
    expect(beltsWorn(standIn({ kinds: [] }).g)).toEqual(['this farm has no Finch or Griffin here today']);
  });

  it('is listed, with its setup', () => {
    expect(SCENES.find((s) => s.id === 'beltsWorn')?.setup).toBe('beltsWorn');
  });
});
