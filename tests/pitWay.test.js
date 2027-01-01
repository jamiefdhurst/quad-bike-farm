import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createQuarry, dealtLayout } from '../src/world/quarry.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';
import { villageShape } from '../src/world/village.ts';

// The pit's climb can be climbed (#1591): Jamie couldn't get up it, "the bit at the bottom is too narrow and too steep". The ground is walked up the
// line from the START flags to the FINISH, on the real layout and on the farms quarry.test.js deals, then on forty more by the pit's own ground.

const deg = (rise, run) => (Math.atan2(rise, run) * 180) / Math.PI;

/** The climb's frame: `at(d, o)` the point `d` metres up the line from START and `o` across it, and `of(p)` the other way round. */
function line(quarry) {
  const [s, , f] = quarry.climb.points;
  const len = Math.hypot(f[0] - s[0], f[1] - s[1]);
  const [tx, tz] = [(f[0] - s[0]) / len, (f[1] - s[1]) / len];
  return {
    len,
    at: (d, o) => [s[0] + tx * d - tz * o, s[1] + tz * d + tx * o],
    of: (p) => ({ d: (p.x - s[0]) * tx + (p.z - s[1]) * tz, o: (p.z - s[1]) * tx - (p.x - s[0]) * tz }),
  };
}

const real = [['the layout', LAYOUT], ...[51, 123, 4242].map((seed) => [`seed ${seed}`, dealtLayout(LAYOUT, seed)])].map(([name, layout]) => {
  const heights = createTerrainHeight(layout, new Track(layout.trackPoints));
  return { name, quarry: heights.quarry, heightAt: heights.heightAt };
});
const forty = Array.from({ length: 40 }, (_, i) => {
  const quarry = createQuarry(dealtLayout(LAYOUT, (i + 1) * 7919));
  return { name: `seed ${(i + 1) * 7919}`, quarry, heightAt: (x, z) => quarry.groundAt(x, z, 0, 0) };
});
const farms = [...real, ...forty];
/** The same farms with each pit's plant and heaps where they were first dealt, before any is moved out of the climb's way (pitClimbClear.test.js): a heap may still be dealt there. */
const firstDealt = farms.map(({ name, quarry }) => {
  const pit = { ...quarry.was.pit, was: undefined };
  const q = createQuarry({ ...LAYOUT, quarry: { ...LAYOUT.quarry, pit } });
  return { name, quarry: q, heightAt: (x, z) => q.groundAt(x, z, 0, 0) };
});

describe("the pit climb's way up the wall (#1591)", () => {
  it('is no steeper than 38 degrees over any 2 m, and never rises more than 10 degrees from one 2 m to the next', () => {
    for (const { name, quarry, heightAt } of farms) {
      const { len, at } = line(quarry);
      for (const from of [0, 0.5, 1, 1.5]) {
        let last = null;
        for (let d = from; d + 2 <= len; d += 2) {
          const slope = deg(heightAt(...at(d + 2, 0)) - heightAt(...at(d, 0)), 2);
          expect(slope, `${name}, ${d} m up`).toBeLessThan(38);
          if (last !== null) expect(slope - last, `${name}, the rise at ${d} m`).toBeLessThan(10);
          last = slope;
        }
      }
    }
  });

  it('is level across: 9 m either side of the line is within 1.5 m of it, all the way from START to FINISH', () => {
    for (const { name, quarry, heightAt } of farms) {
      const { len, at } = line(quarry);
      for (let d = 0; d <= len; d += 1) {
        for (const o of [-9, -6, -3, 3, 6, 9]) expect(Math.abs(heightAt(...at(d, o)) - heightAt(...at(d, 0))), `${name}, ${d} m up, ${o} m across`).toBeLessThan(1.5);
      }
    }
  });

  it('has 10 m of flat floor before its foot for the run-up, and a foot at least 8 m long before the steady face', () => {
    for (const { name, quarry, heightAt } of farms) {
      const { at } = line(quarry);
      const floor = heightAt(...at(0, 0));
      for (let d = 0; d <= 10; d += 1) expect(Math.abs(heightAt(...at(d, 0)) - floor), `${name}, ${d} m`).toBeLessThan(0.3);
      const face = deg(heightAt(...at(26, 0)) - heightAt(...at(22, 0)), 4);
      // Still easing a metre short of 8 m from the foot, so the ramp from the floor to the face is longer than that.
      expect(deg(heightAt(...at(18, 0)) - heightAt(...at(17, 0)), 1), `${name}, 7 to 8 m up the foot`).toBeLessThan(face - 2);
      expect(face, name).toBeGreaterThan(25);
    }
  });

  it('has both haul roads finish on the floor outside it, no steeper than 25%, down the line they were dealt', () => {
    for (const { name, quarry, heightAt } of farms) {
      const { of } = line(quarry);
      for (const pts of [quarry.roadPoints.filter((p) => p.t > 0), quarry.rampPoints.slice(1)]) {
        const end = pts[pts.length - 1];
        expect(end.t, name).toBeCloseTo(1);
        expect(Math.abs(of(end).o), name).toBeGreaterThan(quarry.climb.gateHalf + quarry.roadHalf);
        const floor = heightAt(...line(quarry).at(0, 0));
        expect(Math.abs(heightAt(end.x, end.z) - floor), `${name}: its end on the floor`).toBeLessThan(0.5);
        // From the end a metre at a time towards the pit's middle: off the road and onto the floor with no bank to drop down.
        const { a, s } = quarry.polar(end.x, end.z);
        for (let m = 1; m <= 8; m++) {
          const p = quarry.frameAt(a, s - m);
          if (quarry.heapRise(p.x, p.z) > 0) break;
          expect(Math.abs(heightAt(p.x, p.z) - floor), `${name}: ${m} m in from its end`).toBeLessThan(0.6);
        }
        for (let i = 4; i < pts.length; i += 1) {
          const [p, r] = [pts[i - 4], pts[i]];
          if (r.at - p.at < 3) continue;
          expect((heightAt(p.x, p.z) - heightAt(r.x, r.z)) / (r.at - p.at), `${name}: its grade at ${r.t.toFixed(2)} down`).toBeLessThan(0.27);
          // Level across its width, so nothing was left standing in it.
          const k = Math.hypot(r.x - p.x, r.z - p.z);
          for (const side of [-2, 2]) {
            const [x, z] = [r.x - ((r.z - p.z) / k) * side, r.z + ((r.x - p.x) / k) * side];
            if (quarry.heapRise(x, z) === 0) expect(Math.abs(heightAt(x, z) - heightAt(r.x, r.z)), `${name}: across it at ${r.t.toFixed(2)} down`).toBeLessThan(0.6);
          }
        }
      }
    }
  });

  it('is bank where it stands over the floor, for its paint and its grip, and the floor before it still floor', () => {
    for (const { name, quarry } of farms) {
      const { at } = line(quarry);
      for (const o of [-9, 0, 9]) {
        for (const d of [20, 24, 28]) {
          expect(quarry.bankDown(...at(d, o)), `${name}, ${d} m up, ${o} across`).toBeLessThan(0.95);
          expect(quarry.gravelAt(...at(d, o))).toBeGreaterThan(0.9);
        }
        expect(quarry.bankDown(...at(4, o)), name).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('buries a heap that was dealt in the way, and paints none of it on the ramp, and leaves the rest showing', () => {
    let under = 0;
    for (const { name, quarry, heightAt } of firstDealt) {
      const { at, of } = line(quarry);
      for (const h of quarry.pit.heaps) {
        const { d, o } = of(h);
        if (d > 14 && Math.abs(o) < 9) {
          under++;
          expect(quarry.heapBuried(h.x, h.z), name).toBe(true);
          for (let a = 0; a < 24; a++) {
            const p = { x: h.x + Math.cos(a) * h.r * 0.9, z: h.z + Math.sin(a) * h.r * 0.9 };
            if (Math.abs(of(p).o) < 9.9) expect(quarry.heapBuried(p.x, p.z), `${name}, its edge`).toBe(true);
          }
          expect(Math.abs(heightAt(h.x, h.z) - heightAt(...at(d, 0))), name).toBeLessThan(0.3);
        } else if (d < 8) {
          expect(quarry.heapBuried(h.x, h.z), name).toBe(false);
          expect(quarry.heapRise(h.x, h.z), name).toBeGreaterThan(1.5);
        }
      }
    }
    expect(under).toBeGreaterThan(0); // there is such a farm among these
  });

  it('puts a tool left on the wall there back on the ground, and leaves one on the floor as it lay', () => {
    const { quarry, heightAt } = real[0];
    const { at } = line(quarry);
    const [x, z] = at(20, 9);
    const [fx, fz] = at(3, 0);
    const [lx, lz] = at(line(quarry).len - 4, 2); // just past the lip, where the climb is cut through it
    expect(quarry.inPit(lx, lz)).toBe(false);
    const save = { tools: { tools: { hanging: { x: lx, z: lz, y: heightAt(lx, lz) + 0.7 }, buried: { x, z, y: heightAt(x, z) - 3 }, floor: { x: fx, z: fz, y: heightAt(fx, fz) + 0.4 } } } };
    clearMoved(save, villageShape(LAYOUT), heightAt, [], null, quarry.relaid);
    expect(save.tools.tools.buried).toEqual({ x, z, y: null });
    expect(save.tools.tools.hanging.y).toBeNull();
    expect(save.tools.tools.floor.y).toBeCloseTo(heightAt(fx, fz) + 0.4);
  });
});
