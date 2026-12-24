import { describe, it, expect, afterEach, vi } from 'vitest';
import { Bench } from '../src/workshop/bench.ts';

// The bench marks the vehicle it is open at as worked on by hand (`inHand`), which keeps it out of the still merge while it is open (#1402).

/** A bench open at nothing, with its drawing and its job rows stood in for: only who it is open at is under test. */
function bench() {
  vi.stubGlobal('document', { body: { classList: { remove: () => {} } }, getElementById: () => null });
  const game = { girlBench: { pendingFor: () => null }, player: { moveEnabled: false, lookEnabled: false }, input: null };
  return Object.assign(Object.create(Bench.prototype), {
    game, unit: null, job: null, held: null, row: 0, el: { style: {} },
    render: () => {}, reveal: () => {}, rowsFor: () => [], pick: () => {}, clearPart: () => {},
  });
}
const unit = (id) => ({ id, engine: { isRunning: false, state: 'off' }, quad: { inHand: false } });

afterEach(() => vi.unstubAllGlobals());

describe('the bench marks the vehicle it is open at (#1402)', () => {
  it('marks it when it opens, moves the mark when it is shown another, and clears it when it closes', () => {
    const b = bench();
    const a = unit('a');
    const c = unit('c');
    b.show(a);
    expect(a.quad.inHand).toBe(true);
    b.show(c);
    expect([a.quad.inHand, c.quad.inHand]).toEqual([false, true]);
    b.close();
    expect(c.quad.inHand).toBe(false);
  });

  it('marks one opened from down in the pit, and not one it will not open as it runs', () => {
    const b = bench();
    const a = unit('a');
    b.openFromPit(a);
    expect(a.quad.inHand).toBe(true);
    b.close();
    const running = unit('r');
    running.engine.isRunning = true;
    b.openFromPit(running);
    expect(running.quad.inHand).toBe(false);
  });
});
