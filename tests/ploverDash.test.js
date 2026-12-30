import { describe, it, expect, vi } from 'vitest';

// The old bike's own speedo and key (#2340): what its face is painted with for a speed, a mileage and the key, read off a canvas that writes down what it is told.
let told = [];
const ctx = new Proxy({}, {
  get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : (...a) => { told.push([k, ...a]); return new Proxy({}, { get: () => () => {} }); }),
  set: (t, k, v) => { told.push([k, v]); return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });

const { buildDash } = await import('../src/vehicle/dash.ts');
const { ploverNeedleAngle } = await import('../src/vehicle/ploverDash.ts');

/** The face once its needle has settled on `s`: all it was told to paint. */
function painted(dash, s) {
  for (let i = 0; i < 40; i++) dash.update({ ignition: true, keyOn: true, speedMph: 0, odoMiles: 0, ...s });
  dash.update({ ignition: true, keyOn: true, speedMph: 0, ...s, odoMiles: (s.odoMiles ?? 0) + 5000 }); // something else, so the next paints it all
  told = [];
  dash.update({ ignition: true, keyOn: true, speedMph: 0, odoMiles: 0, ...s });
  return JSON.stringify(told);
}

describe('the old bike’s speedo and key', () => {
  it('has its needle at each figure for that speed, going round clockwise and no further than its stop', () => {
    const at = [0, 5, 10, 20, 30, 40, 50, 55].map(ploverNeedleAngle);
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeLessThan(at[i - 1]);
    expect(Math.abs(ploverNeedleAngle(30) - 90)).toBeLessThan(1); // 30 stands at the top, as on the real one
    expect(ploverNeedleAngle(90)).toBe(ploverNeedleAngle(58));
  });

  it('paints a new face for the speed, the miles and the ignition lamp, and the same one for the same readings', () => {
    const dash = buildDash('plover');
    const still = painted(dash, {});
    expect(painted(dash, {})).toBe(still);
    expect(painted(dash, { speedMph: 30 })).not.toBe(still);
    expect(painted(dash, { odoMiles: 1234.5 })).not.toBe(still);
    expect(painted(dash, { ignition: false })).not.toBe(still);
  });

  it('turns its key a quarter turn between off and on', () => {
    const dash = buildDash('plover');
    const key = dash.group.getObjectByName('ignitionKey');
    painted(dash, { keyOn: false });
    const off = key.rotation.z;
    painted(dash, { keyOn: true });
    expect(Math.abs(Math.abs(key.rotation.z - off) - Math.PI / 2)).toBeLessThan(1e-6);
  });
});
