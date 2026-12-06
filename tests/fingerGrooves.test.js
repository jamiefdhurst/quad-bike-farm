import { describe, it, expect } from 'vitest';
import { cutFingerGrooves, handFrameFrom, grooveAt, FINGER_GROOVES } from '../src/npc/fingerGrooves.js';

// Grooves between her fingers (#198, from #176): three dips along the back and the palm of the mitten's finger block, and nothing
// else moved.

/** A finger block 8 cm wide (x), 2 cm thick (z), 9 cm long (down -y from the knuckles at y 0), skinned to bone 7; and a palm row on bone 3. */
function block() {
  const pos = [];
  const idx = [];
  const wt = [];
  const add = (x, y, z, bone) => {
    pos.push(x, y, z);
    idx.push(bone, 0, 0, 0);
    wt.push(1, 0, 0, 0);
  };
  for (let i = 0; i <= 16; i++) for (const y of [-0.01, -0.04, -0.07]) for (const z of [-0.01, 0.01]) add(-0.04 + i * 0.005, y, z, 7);
  for (let i = 0; i <= 16; i++) add(-0.04 + i * 0.005, 0.03, 0.01, 3);
  return { positions: Float32Array.from(pos), skinIndex: Uint16Array.from(idx), skinWeight: Float32Array.from(wt) };
}

// Her left hand: wrist above, fingers down -y, thumb out to -x, so the palm faces along z.
const frame = handFrameFrom({ wrist: [0, 0.09, 0], knuckle: [0, 0, 0], tip: [0, -0.09, 0], thumb: [-0.03, 0.06, 0] }, 1);

describe('grooves between her fingers', () => {
  it('dips three places across the block, and not its edges', () => {
    expect(grooveAt(0.25)).toBeCloseTo(1);
    expect(grooveAt(0.5)).toBeCloseTo(1);
    expect(grooveAt(0.75)).toBeCloseTo(1);
    expect(grooveAt(0)).toBeLessThan(0.01);
    expect(grooveAt(1)).toBeLessThan(0.01);
    expect(grooveAt(0.375)).toBeLessThan(0.2); // between two grooves the block stands nearly full
  });

  it('cuts into the back and the palm of the finger block only, keeping its outline', () => {
    const b = block();
    const before = b.positions.slice();
    const moved = cutFingerGrooves(b.positions, b.skinIndex, b.skinWeight, [{ bones: new Set([7]), frame }]);
    expect(moved).toBeGreaterThan(10);
    const n = before.length / 3;
    let deepest = 0;
    for (let i = 0; i < n; i++) {
      const dx = b.positions[i * 3] - before[i * 3];
      const dy = b.positions[i * 3 + 1] - before[i * 3 + 1];
      const dz = b.positions[i * 3 + 2] - before[i * 3 + 2];
      // Only through the block, never along or across it, so its width and length stay.
      expect(Math.abs(dx) + Math.abs(dy), `point ${i}`).toBeLessThan(1e-7);
      // In, towards the middle, never out.
      expect(Math.abs(b.positions[i * 3 + 2]), `point ${i}`).toBeLessThanOrEqual(Math.abs(before[i * 3 + 2]) + 1e-7);
      const x = before[i * 3];
      const palm = b.skinIndex[i * 4] === 3;
      if (palm) expect(dz, `point ${i}`).toBe(0); // the palm row stays
      if (Math.abs(Math.abs(x) - 0.04) < 1e-6) expect(Math.abs(dz), `point ${i}`).toBeLessThan(1e-5); // and the block's sides
      if (!palm && [-0.02, 0, 0.02].some((g) => Math.abs(x - g) < 1e-6)) {
        expect(Math.abs(dz), `groove at ${x}`).toBeGreaterThan(0.01 * FINGER_GROOVES.depth * 0.9);
        deepest = Math.max(deepest, Math.abs(dz));
      }
    }
    // Shallow: under half way in from each face, never through.
    expect(deepest).toBeLessThan(0.01 * 0.5);
  });
});
