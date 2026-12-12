import { describe, it, expect } from 'vitest';
import { SwapQueue, DEFAULT_SWAP_PARAMS, SWAP_PARAM_RANGES } from '../src/npc/swapQueue.js';

// A clock that moves only when a turn says it took time.
function clocked(budgetMs = 4) {
  let t = 0;
  const q = new SwapQueue({ params: { budgetMs }, now: () => t });
  const turn = (ms, log, label) => () => {
    t += ms;
    log.push(label);
    return label;
  };
  return { q, turn };
}

describe('the girls\' changes of clothes put on a few pieces a frame (#1642)', () => {
  it('runs as many turns a frame as fit the budget, and always at least one', () => {
    const { q, turn } = clocked(4);
    const log = [];
    for (let i = 0; i < 5; i++) q.add(turn(1.5, log, i));
    expect(q.run()).toBe(3); // 1.5, 3, then 4.5 is over: the next waits
    expect(q.run()).toBe(2);
    expect(log).toEqual([0, 1, 2, 3, 4]);
    q.add(turn(30, log, 'long'));
    q.add(turn(1, log, 'after'));
    expect(q.run()).toBe(1); // a turn longer than the budget runs alone
    expect(q.run()).toBe(1);
  });

  it('shares one budget between both girls, so two changes in the same second take turns rather than adding up', async () => {
    const { q, turn } = clocked(4);
    const frames = [];
    const frame = [];
    // Amy's jumper and Jess's asked for together: three meshes each, then each girl's swap.
    const amy = [1, 2, 3].map((i) => q.add(turn(1.5, frame, `amy mesh ${i}`)));
    const jess = [1, 2, 3].map((i) => q.add(turn(1.5, frame, `jess mesh ${i}`)));
    const swaps = [q.add(turn(3, frame, 'amy swap'), { first: true }), q.add(turn(3, frame, 'jess swap'), { first: true })];
    while (q.length) {
      const from = frame.length;
      q.run();
      frames.push(frame.slice(from));
    }
    await Promise.all([...amy, ...jess, ...swaps]);
    expect(frame).toEqual(['amy mesh 1', 'amy mesh 2', 'amy mesh 3', 'jess mesh 1', 'jess mesh 2', 'jess mesh 3', 'amy swap', 'jess swap']);
    // No frame does more than the budget and one turn, and the two swaps are never in the same frame.
    expect(frames.every((f) => f.length <= 3)).toBe(true);
    expect(frames.some((f) => f.includes('amy swap') && f.includes('jess swap'))).toBe(false);
    expect(frames.find((f) => f.includes('amy swap'))[0]).toBe('amy swap');
    expect(frames.length).toBeGreaterThan(3);
  });

  it('answers each turn with what it returned, or its error, and carries on with the rest', async () => {
    const { q } = clocked(4);
    const ok = q.add(() => 7);
    const bad = q.add(() => {
      throw new Error('spoilt');
    });
    const after = q.add(() => 'after');
    q.run();
    await expect(ok).resolves.toBe(7);
    await expect(bad).rejects.toThrow('spoilt');
    await expect(after).resolves.toBe('after');
  });

  it('has its budget as a tunable inside its range', () => {
    const [min, max] = SWAP_PARAM_RANGES.budgetMs;
    expect(DEFAULT_SWAP_PARAMS.budgetMs).toBeGreaterThanOrEqual(min);
    expect(DEFAULT_SWAP_PARAMS.budgetMs).toBeLessThanOrEqual(max);
  });
});
