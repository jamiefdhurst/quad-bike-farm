import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildChainDrive, chainGeometry } from '../src/vehicle/detail/chainDrive.ts';
import { CHAIN_LOOK, chainLoop, linkPlaces } from '../src/vehicle/chainShape.ts';

// The quad's chain and the Plover's: near and far sprockets, small and large.
const RUNS = [
  { front: { y: 0, z: 0.06, r: 0.035 }, rear: { y: -0.12, z: -0.55, r: 0.09 } },
  { front: { y: 0.3, z: -0.24, r: 0.036 }, rear: { y: 0.32, z: -0.68, r: 0.075 } },
];
const WEARS = [...Array.from({ length: Math.round(1 / CHAIN_LOOK.slackStep) + 1 }, (_, i) => ({ slack: i * CHAIN_LOOK.slackStep, off: false })), { slack: 0.9, off: true }, { slack: 0, off: false }];

describe('a chain\'s links as it wears in play (#1893)', () => {
  it.each(RUNS)('lie where a chain made for that wear has them, in the one geometry it was built with', ({ front, rear }) => {
    const drive = buildChainDrive(new THREE.Group(), { x: 0.2, front, rear });
    const geo = drive.chain.geometry;
    for (const { slack, off } of WEARS) {
      drive.set({ slack, off, hook: 0, dry: 0 });
      expect(drive.chain.geometry).toBe(geo);
      const want = chainGeometry(linkPlaces(chainLoop(front, rear, { slack: drive.shown.slack, off })).places);
      for (const name of ['position', 'normal']) {
        const got = geo.getAttribute(name).array;
        const to = want.getAttribute(name).array;
        expect(got.length).toBeGreaterThanOrEqual(to.length);
        let worst = 0;
        for (let i = 0; i < to.length; i++) worst = Math.max(worst, Math.abs(got[i] - to[i]));
        expect(worst, `${name} at slack ${slack}${off ? ', off' : ''}`).toBeLessThan(1e-6);
      }
      // Any spare links have no size, so they draw nothing and don't stretch what is culled.
      const at = geo.getAttribute('position');
      const first = want.getAttribute('position').count;
      for (let v = first; v < at.count; v++) for (const k of ['getX', 'getY', 'getZ']) expect(at[k](v)).toBeCloseTo(at[k](first), 9);
      want.computeBoundingSphere();
      expect(geo.boundingSphere.radius).toBeCloseTo(want.boundingSphere.radius, 2);
    }
  });
});
