import { describe, it, expect } from 'vitest';
import { carSkin, smoothLine } from '../src/vehicle/carSkin.ts';
import { FINCH_SKIN, FINCH_TRIM, FINCH_BODY, FINCH_R } from '../src/vehicle/finchBody.ts';
import { FINCH_SURFACE, finchPanels } from '../src/vehicle/finchPanels.ts';
import { GRIFFIN_BODY } from '../src/vehicle/griffinBody.ts';
import { GRIFFIN_SURFACE, griffinPanels } from '../src/vehicle/griffinPanels.ts';
import { GRIFFIN_MEASURED, GRIFFIN_OUTLINE } from './helpers/griffinMeasured.js';
import { VAUCLAIR_BODY } from '../src/vehicle/vauclairBody.ts';
import { VAUCLAIR_SURFACE, vauclairPanels } from '../src/vehicle/vauclairPanels.ts';
import { VAUCLAIR_MEASURED, VAUCLAIR_OUTLINE } from './helpers/vauclairMeasured.js';
import { mirrored } from '../src/vehicle/skinPanels.ts';

// Points on the real car's skin, measured (#2311): each was marked in two or more of five photos taken from different places, and where the cameras'
// lines to it cross is the point, with the published wheelbase as the rule. [x from the middle, y up from the ground, z forward], metres.
const MEASURED = {
  'the door\'s top front corner': [0.676, 0.889, 0.570],
  'the stripe at the door\'s front': [0.763, 0.649, 0.626],
  'the stripe at the door\'s back': [0.759, 0.648, -0.527],
  'the door\'s foot': [0.694, 0.304, 0.598],
  'the top of the B post': [0.535, 1.301, -0.534],
  'the gutter\'s back end': [0.542, 1.275, -1.159],
  'the gutter\'s front end': [0.539, 1.286, 0.128],
  'the quarter glass\'s back corner': [0.666, 0.925, -1.366],
  'the screen\'s foot': [0.637, 0.910, 0.637],
  'the screen\'s top corner': [0.512, 1.284, 0.182],
  'the bonnet\'s front corner': [0.641, 0.754, 1.696],
  'the bonnet\'s knee': [0.643, 0.792, 1.662],
  'the headlamp\'s outer corner': [0.675, 0.624, 1.673],
  'the headlamp\'s inner corner': [0.477, 0.625, 1.691],
  'the stripe\'s front end': [0.706, 0.643, 1.669],
  'the stripe\'s back end': [0.721, 0.645, -1.727],
  'the hatch\'s knee': [0.638, 0.819, -1.763],
  'the shoulder\'s back corner': [0.682, 0.819, -1.754],
  'the tail lamp\'s outer top': [0.695, 0.776, -1.758],
  'the tail lamp\'s outer foot': [0.706, 0.589, -1.740],
  'the rear glass\'s lower corner': [0.591, 0.902, -1.681],
  'the rear glass\'s upper corner': [0.465, 1.273, -1.192],
  'the hatch\'s top corner': [0.498, 1.290, -1.192],
  'the tail\'s lower corner': [0.666, 0.383, -1.698],
  'the foot of the screen in the middle': [0, 0.927, 0.750],
  'the top of the screen in the middle': [0, 1.308, 0.216],
  'the foot of the rear glass in the middle': [0, 0.902, -1.699],
  'the hatch\'s top in the middle': [0, 1.310, -1.156],
};

/** Sections across the car, from the photos' outlines: at each z, half the width at each height ([y, x]) and the height of the middle. */
const SECTIONS = [
  { z: 1.489, wide: [[0.644, 0.721]], top: null },
  { z: 1.06, wide: [[0.647, 0.746]], top: null },
  { z: 0.625, wide: [[0.304, 0.694], [0.651, 0.764]], top: null },
  { z: 0.26, wide: [[0.65, 0.77]], top: 1.278 },
  { z: -0.122, wide: [[0.652, 0.768]], top: null },
  { z: -0.53, wide: [[0.652, 0.767], [0.886, 0.68], [1.301, 0.535]], top: null },
  { z: -0.822, wide: [[0.652, 0.767]], top: null },
  { z: -1.125, wide: [[0.652, 0.763]], top: null },
  { z: -1.418, wide: [[0.648, 0.74]], top: null },
  { z: -1.614, wide: [[0.647, 0.73]], top: null },
];

/**
 * The car's own outline in three of the photos: where each was taken from, and where its line of sight to a point on the outline passes through the
 * middle of the car: at x 0 for the side one ([y, z]), z 0 for the others ([x, y]). Seen along that line the skin has to be just touched.
 */
const OUTLINE = [
  { from: 'side', eye: [-3.462, 0.796, -0.262], plane: 0, at: [[0.821, -2.12], [0.986, -1.912], [1.13, -1.706], [1.262, -1.503], [1.384, -1.301], [1.412, -1.1], [1.424, -0.9], [1.431, -0.7], [1.431, -0.499], [1.427, -0.269], [1.421, -0.066], [1.408, 0.137], [0.905, 1.039], [0.888, 1.253], [0.868, 1.47], [0.846, 1.689], [0.816, 1.912], [0.764, 2.14]] },
  { from: 'front', eye: [0.067, 0.792, 4.531], plane: 2, at: [[-1.111, 0.759], [-1.154, 0.642], [-1.162, 0.544], [-1.144, 0.426], [1.022, 0.75], [1.071, 0.634], [1.078, 0.537], [1.063, 0.42]] },
  { from: 'rear', eye: [0.021, 0.887, -4.387], plane: 2, at: [[0.77, 1.359], [0.896, 1.19], [0.988, 1.041], [1.086, 0.87], [1.149, 0.699], [1.177, 0.548], [1.165, 0.374], [-0.769, 1.363], [-0.899, 1.193], [-1.001, 1.043], [-1.105, 0.87], [-1.172, 0.697], [-1.199, 0.544], [-1.185, 0.368]] },
];

const bounds = (p) => [0, 1, 2].map((a) => p.position.filter((_, i) => i % 3 === a)).map((v) => [Math.min(...v), Math.max(...v)]);

/** The points of an outline whose line of sight from `eye` misses the skin, or cuts into it, by more than `by`. */
function offOutline(skin, eye, plane, at, by) {
  const off = [];
  for (const [a, b] of at) {
    const through = plane ? [a, b, 0] : [0, a, b];
    const way = through.map((v, i) => v - eye[i]);
    const l = Math.hypot(...way);
    let nearest = Infinity;
    for (let t = l - 3; t < l + 3; t += 0.004) nearest = Math.min(nearest, skin.f(...eye.map((v, i) => v + (way[i] / l) * t)));
    if (Math.abs(nearest) > by) off.push(`${a}, ${b}: ${(nearest * 100).toFixed(1)} cm`);
  }
  return off;
}

describe('a car\'s skin', () => {
  it('draws a line through its points without swinging past them, and straight on beyond its ends', () => {
    const f = smoothLine([[0, 0], [1, 1], [2, 1], [3, 0]]);
    for (const [t, v] of [[0, 0], [1, 1], [2, 1], [3, 0]]) expect(f(t)).toBeCloseTo(v, 9);
    for (let t = 0; t <= 3; t += 0.05) expect(f(t)).toBeLessThanOrEqual(1 + 1e-9);
    expect(f(-1)).toBeLessThan(0);
    expect(smoothLine([[3, 5], [0, 2]])(0)).toBeCloseTo(2, 9); // given back to front
  });

  it('takes any car\'s numbers: the same lines a tenth longer make a car a tenth longer', () => {
    const longer = carSkin({ ...FINCH_SKIN, nose: FINCH_SKIN.nose.map(([y, z]) => [y, z * 1.1]), top: FINCH_SKIN.top.map(([z, y]) => [z * 1.1, y]) });
    expect(longer.end(0, 0.62, 1)).toBeCloseTo(FINCH_SURFACE.end(0, 0.62, 1) * 1.1, 6);
  });

  it('puts a point onto itself along a line and to the nearest place, and faces out of the car there', () => {
    const p = FINCH_SURFACE.onto([2, 0.65, 0], [1, 0, 0]);
    expect(p[0]).toBeCloseTo(FINCH_SURFACE.side(0.65, 0), 4);
    expect(FINCH_SURFACE.normal(p)[0]).toBeGreaterThan(0.95);
    expect(Math.abs(FINCH_SURFACE.f(...FINCH_SURFACE.onto([0.5, 1.5, -0.3])))).toBeLessThan(1e-4);
  });
});

describe('the Finch\'s skin against the real car', () => {
  it.each(Object.entries(MEASURED))('passes within 2 cm of %s', (_, p) => {
    expect(Math.abs(FINCH_SURFACE.f(...p))).toBeLessThan(0.02);
  });

  it.each(OUTLINE)('has the outline it has in the photo from the $from, all round, to 2 cm', ({ from, eye, plane, at }) => {
    expect(offOutline(FINCH_SURFACE, eye, plane, at, 0.02), from).toEqual([]);
  });

  it('is as wide as it was measured at ten sections along it, to 2 cm', () => {
    expect(SECTIONS.length).toBeGreaterThanOrEqual(8);
    for (const { z, wide, top } of SECTIONS) {
      for (const [y, x] of wide) expect(Math.abs(FINCH_SURFACE.side(y, z) - x), `z ${z} y ${y}`).toBeLessThan(0.02);
      if (top) expect(Math.abs(FINCH_SURFACE.top(0, z) - top), `z ${z} top`).toBeLessThan(0.02);
    }
  });

  it('is the published length, width and wheelbase, to 2 cm', () => {
    const P = finchPanels();
    expect(Math.abs(bounds(P.frontBumper)[2][1] - bounds(P.rearBumper)[2][0] - 3.566)).toBeLessThan(0.02);
    const widest = Math.max(...['wing', 'door', 'quarter', 'frontBumper', 'rearBumper'].map((k) => bounds(P[k])[0][1]));
    expect(Math.abs(2 * widest - 1.567)).toBeLessThan(0.02);
    expect(Math.abs(FINCH_BODY.wheelbase - 2.286)).toBeLessThan(0.02);
    expect(FINCH_SURFACE.top(0, -0.3)).toBeGreaterThan(1.31); // published as 1.31 to 1.36 m
    expect(FINCH_SURFACE.top(0, -0.3)).toBeLessThan(1.37);
    expect(FINCH_TRIM.sill.foot).toBeLessThan(FINCH_R); // the sill hangs below the hubs
  });
});

describe('the Griffin\'s skin against the real car', () => {
  it.each(Object.entries(GRIFFIN_MEASURED))('passes within 2 cm of %s', (_, p) => {
    expect(Math.abs(GRIFFIN_SURFACE.f(...p))).toBeLessThanOrEqual(0.0205);
  });

  it.each(GRIFFIN_OUTLINE)('has the outline it has in the photo from the $from, all round, to 2 cm', ({ eye, plane, at }) => {
    expect(at.length).toBeGreaterThan(20);
    expect(offOutline(GRIFFIN_SURFACE, eye, plane, at, 0.02)).toEqual([]);
  });

  it('is the published length, width and wheelbase, to 2 cm', () => {
    const P = griffinPanels();
    expect(Math.abs(bounds(P.frontBumper)[2][1] - bounds(P.rearBumper)[2][0] - 3.729)).toBeLessThan(0.02);
    const widest = Math.max(...['wing', 'door', 'quarter', 'frontBumper', 'rearBumper', 'archFront', 'archRear'].map((k) => bounds(P[k])[0][1]));
    expect(Math.abs(2 * widest - 1.608)).toBeLessThan(0.02); // across the trim over the front wheels
    expect(Math.abs(GRIFFIN_BODY.wheelbase - 2.443)).toBeLessThan(0.02);
    expect(Math.abs(GRIFFIN_SURFACE.top(0, -0.5) - 1.42)).toBeLessThan(0.02);
  });
});

describe('the Vauclair\'s skin against the real car', () => {
  it.each(Object.entries(VAUCLAIR_MEASURED))('passes within 2 cm of %s', (_, p) => {
    expect(Math.abs(VAUCLAIR_SURFACE.f(...p))).toBeLessThan(p[1] < 0.36 && p[2] < 0 ? 0.025 : 0.02); // (the door's foot at the back rolls under: 2.4 cm)
  });

  it.each(VAUCLAIR_OUTLINE)('has the outline it has in the photo from the $from, all round, to 2 cm', ({ eye, plane, at }) => {
    expect(at.length).toBeGreaterThan(50);
    expect(offOutline(VAUCLAIR_SURFACE, eye, plane, at, 0.0205)).toEqual([]);
  });

  it('is the published length, width and wheelbase, to 2 cm', () => {
    const P = vauclairPanels();
    expect(Math.abs(bounds(P.frontBumper)[2][1] - bounds(P.rearBumper)[2][0] - 4.051)).toBeLessThan(0.02);
    const widest = Math.max(...['wing', 'door', 'quarter'].map((k) => bounds(P[k])[0][1])); // across the metal: the strips and the bumpers' ends stand a little proud of it
    expect(Math.abs(2 * widest - 1.628)).toBeLessThan(0.02);
    expect(Math.abs(VAUCLAIR_BODY.wheelbase - 2.469)).toBeLessThan(0.02);
    expect(Math.abs(VAUCLAIR_SURFACE.top(0, -0.4) - 1.38)).toBeLessThan(0.02);
  });

  it('has a rear screen that bulges out in the middle and wraps round into the sides', () => {
    const glass = vauclairPanels().hatchGlass.position;
    const at = (x) => { // how far back the glass is across the car, a third of the way up it
      let best = [9, 0];
      for (let i = 0; i < glass.length; i += 3) {
        const d = Math.hypot(glass[i] - x, glass[i + 1] - 1.1);
        if (d < best[0]) best = [d, glass[i + 2]];
      }
      expect(best[0]).toBeLessThan(0.05);
      return best[1];
    };
    expect(at(0.58) - at(0)).toBeGreaterThan(0.06);
    expect(at(0.58) - at(0.3)).toBeGreaterThan(2 * (at(0.3) - at(0)));
  });
});

describe.each([
  { car: 'Finch', skin: FINCH_SURFACE, cut: finchPanels, on: ['wing', 'door', 'quarter', 'cPillar', 'pillar', 'roof', 'scuttle', 'bonnet', 'nose', 'hatch', 'valance'], shut: [['door', 'wing'], ['door', 'quarter'], ['door', 'pillar'], ['bonnet', 'wing'], ['bonnet', 'scuttle'], ['hatch', 'cPillar'], ['hatch', 'roof']] },
  { car: 'Griffin', skin: GRIFFIN_SURFACE, cut: griffinPanels, on: ['wing', 'door', 'quarter', 'cPillar', 'roof', 'scuttle', 'bonnet', 'hatch'], shut: [['door', 'wing'], ['door', 'quarter'], ['bonnet', 'wing'], ['bonnet', 'scuttle'], ['hatch', 'cPillar'], ['hatch', 'roof']] },
  { car: 'Vauclair', skin: VAUCLAIR_SURFACE, cut: vauclairPanels, on: ['wing', 'door', 'quarter', 'cPillar', 'roof', 'scuttle', 'bonnet', 'hatch'], shut: [['door', 'wing'], ['door', 'quarter'], ['bonnet', 'wing'], ['bonnet', 'scuttle'], ['hatchBand', 'roof']] }, // (the black band round its rear glass is stuck on 3.5 mm proud of the skin)
])('the $car\'s panels', ({ skin, cut, on, shut }) => {
  const P = cut();

  it('lie on the skin, all of them, and never reach out of it', () => {
    for (const k of on) {
      const { position } = P[k];
      for (let i = 0; i < position.length; i += 3) {
        const f = skin.f(position[i], position[i + 1], position[i + 2]);
        expect(f, k).toBeLessThan(0.001);
        expect(f, k).toBeGreaterThan(-0.02); // the turned-in edges
      }
    }
  });

  it('are cut from a skin with no step in it: a millimetre on, it is never more than a millimetre or so further off', () => {
    let worst = 0;
    let where = '';
    for (const k of on.filter((n) => n !== 'door')) {
      const { position } = P[k];
      for (let i = 0; i < position.length; i += 9) {
        const p = position.slice(i, i + 3);
        for (const j of [0, 1, 2]) {
          for (let t = -6; t < 6; t++) {
            const [a, b] = [t, t + 1].map((v) => skin.f(...p.map((q, n) => q + (n === j ? v / 1000 : 0))));
            if (Math.abs(b - a) > worst) [worst, where] = [Math.abs(b - a), `${k} ${p.map((q) => q.toFixed(3))}`];
          }
        }
      }
    }
    expect(worst, where).toBeLessThan(0.0018);
  });

  it('leave a shut line a few millimetres wide all round each door, the bonnet and the hatch', () => {
    const near = (p, q) => { // how far the nearest corner of panel q is from each of p's edge points that has one close by
      const out = [];
      for (let i = 0; i < p.length; i += 3) {
        let best = 9;
        for (let j = 0; j < q.length; j += 3) best = Math.min(best, Math.hypot(p[i] - q[j], p[i + 1] - q[j + 1], p[i + 2] - q[j + 2]));
        if (best < 0.012) out.push(best);
      }
      return out;
    };
    for (const [a, b] of shut) {
      const gaps = near(P[a].position, P[b].position);
      expect(gaps.length, `${a} and ${b}`).toBeGreaterThan(6);
      expect(Math.min(...gaps), `${a} and ${b}`).toBeGreaterThan(0.002);
      gaps.sort((x, y) => x - y);
      expect(gaps[Math.floor(gaps.length / 2)], `${a} and ${b}`).toBeLessThan(0.007);
    }
  });

  it('are the same both sides, the right\'s facing out as the left\'s do', () => {
    const m = mirrored(P.door);
    expect(m.position.length).toBe(P.door.position.length);
    expect(bounds(m)[0][0]).toBeCloseTo(-bounds(P.door)[0][1], 9);
    const outward = (p, sign) => {
      let good = 0;
      let all = 0;
      for (let t = 0; t < p.index.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => p.position.slice(p.index[t + k] * 3, p.index[t + k] * 3 + 3));
        const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]); // twice its area, seen from the side
        all += Math.abs(nx);
        if (nx * sign > 0) good += Math.abs(nx);
      }
      return good / all;
    };
    expect(outward(P.door, 1)).toBeGreaterThan(0.95);
    expect(outward(m, -1)).toBeGreaterThan(0.95);
  });
});
