import { describe, it, expect, vi } from 'vitest';
import { Workshop } from '../src/workshop/workshop.js';
import { Seat } from '../src/vehicle/bonnet.js';

// The toolbox panel's jobs under a quad's seat (#922): the battery out or in, its terminals and the air filter wait for the seat to come off.

function panel(off) {
  const liftSeat = new Seat();
  liftSeat.set(off);
  const toast = vi.fn();
  const filter = { isClean: false, clean: vi.fn(), p: { cleanSeconds: 1 } };
  const unit = { quad: { liftSeat, filter, faults: { started: {}, caps: {}, fix: vi.fn(() => false), canHave: () => true } }, engine: {} };
  const self = Object.assign(Object.create(Workshop.prototype), {
    unit,
    game: { hud: { toast }, toolBoard: null, spares: { has: () => true }, companions: [] },
    repairShown: () => true,
    render: vi.fn(),
    battery: vi.fn(),
    filterKey: true,
    filterHeld: 0,
  });
  return { self, toast, filter, unit };
}

describe('the toolbox and a quad\'s seat (#922)', () => {
  it('says to take the seat off first for the battery and its terminals, and does nothing', () => {
    const { self, toast, unit } = panel(false);
    self.repair('battery');
    expect(toast).toHaveBeenCalledWith('Take the seat off first');
    expect(self.battery).not.toHaveBeenCalled();
    self.repair('terminals');
    expect(unit.quad.faults.fix).not.toHaveBeenCalled();
  });

  it('does them once the seat is off', () => {
    const { self } = panel(true);
    self.repair('battery');
    expect(self.battery).toHaveBeenCalled();
  });

  it('won\'t clean the air filter with the seat on, and will with it off', () => {
    const on = panel(false);
    on.self.cleanFilter(5);
    expect(on.filter.clean).not.toHaveBeenCalled();
    const off = panel(true);
    off.self.cleanFilter(5);
    expect(off.filter.clean).toHaveBeenCalled();
  });

  it('leaves the jobs that aren\'t under the seat alone', () => {
    const { self, toast, unit } = panel(false);
    self.repair('cable');
    expect(toast).not.toHaveBeenCalledWith('Take the seat off first');
    expect(unit.quad.faults.fix).toHaveBeenCalled();
  });
});
