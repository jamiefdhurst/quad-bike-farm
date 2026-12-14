import { describe, it, expect } from 'vitest';
import { handOverAction } from '../src/npc/handOver.js';
import { Later } from '../src/core/later.js';

const quad = { id: 'q1' };
const friend = ({ free = true, actions = [] } = {}) => ({
  availability: (o) => ({ free: free && o?.asked === true }),
  getActions: () => actions,
});

describe('the refused-request hand-over (#256)', () => {
  it('finds her matching action when she is free and the quad is not yours', () => {
    const take = { kind: 'drive', quad, run: () => {} };
    expect(handOverAction(friend({ actions: [take] }), { kind: 'drive', quad }, [quad])).toBe(take);
  });

  it('gives null with no matching action, so nothing is run', () => {
    const f = friend({ actions: [{ kind: 'mount', quad, run: () => {} }] });
    expect(handOverAction(f, { kind: 'drive', quad }, [quad])).toBeNull();
  });

  it("gives null when she isn't free any more, or you've got on that quad", () => {
    const take = { kind: 'drive', quad, run: () => {} };
    expect(handOverAction(friend({ free: false, actions: [take] }), { kind: 'drive', quad }, [quad])).toBeNull();
    expect(handOverAction(friend({ actions: [take] }), { kind: 'drive', quad }, [quad], quad)).toBeNull();
    expect(handOverAction(null, { kind: 'drive', quad }, [quad])).toBeNull();
  });

  it('a hand-over whose action has gone by the time it fires does nothing and throws nothing', () => {
    const actions = [{ kind: 'drive', quad, run: () => {} }];
    const f = friend({ actions });
    const later = new Later();
    let ran = 0;
    later.add(2.2, () => handOverAction(f, { kind: 'drive', quad }, [quad])?.run(ran++));
    actions.length = 0; // asked something else in the meantime: her actions have changed
    expect(() => later.update(3)).not.toThrow();
    expect(ran).toBe(0);
  });
});
