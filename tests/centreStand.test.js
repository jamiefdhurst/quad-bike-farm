import { describe, it, expect } from 'vitest';
import { CentreStand } from '../src/vehicle/centreStand.ts';

// When a centre stand is down and how it swings (#2340), without a bike.

const PARKED = { ridden: false, pushed: false, carried: false, tipped: false, speed: 0 };
const DT = 1 / 60;
const run = (stand, seconds, state) => { let at; for (let i = 0; i < Math.round(seconds / DT); i++) at = stand.update(DT, { ...PARKED, ...state }); return at; };

describe('a centre stand', () => {
  it('is where it belongs on the first frame, up or down', () => {
    expect(new CentreStand().update(DT, PARKED)).toBe(1);
    expect(new CentreStand().update(DT, { ...PARKED, ridden: true })).toBe(0);
  });

  it.each(['ridden', 'pushed', 'carried', 'tipped'])('goes up when the bike is %s, and down when it is over', (what) => {
    const stand = new CentreStand();
    run(stand, 1, {});
    expect(run(stand, 1, { [what]: true })).toBe(0);
    expect(stand.moving).toBe(false);
    expect(run(stand, 1, {})).toBe(1);
  });

  it('waits until it has stopped rolling, and does not flap at a nudge', () => {
    const stand = new CentreStand();
    run(stand, 1, { ridden: true });
    expect(run(stand, 3, { speed: 2 })).toBe(0);
    for (let k = 0; k < 5; k++) { run(stand, 0.2, {}); expect(run(stand, 0.05, { speed: 0.5 })).toBe(0); }
    expect(run(stand, 1, {})).toBe(1);
  });

  it('turns back from where it is when someone gets on half way', () => {
    const stand = new CentreStand();
    run(stand, 1, { ridden: true });
    const half = run(stand, 0.5, {});
    expect(half).toBeGreaterThan(0.1);
    expect(half).toBeLessThan(0.9);
    expect(stand.update(DT, { ...PARKED, ridden: true })).toBeLessThan(half);
    expect(stand.moving).toBe(true);
  });
});
