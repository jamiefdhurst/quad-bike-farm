import { describe, it, expect, beforeAll } from 'vitest';
import { RB300_FACE, RB300_CAGE, RB300_FRAME_NOSE, RB300_TAIL, FRONT_RACK, REAR_RACK, cagePieces } from '../src/vehicle/rb300Body.ts';
import { FRONT, REAR } from '../src/vehicle/rb300Deck.ts';
import { WHEELS } from '../src/vehicle/quadPhysics.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { BODY_STYLES } from '../src/vehicle/quadModel.ts';
import { rb300NeedleAngle, RB300_DIAL } from '../src/vehicle/dash.ts';
import { buildAllModels } from './helpers/vehicleModels.js';
import { POD } from '../src/vehicle/farm300Controls.ts';

// The green quad as a Ridgeback-style KLF300 Rb300 (TODO 90, #2333): the body's numbers, the guard, the speedo's dial, the bars and the pod.

const dist = (p, a, b) => {
  const ab = a.map((v, i) => b[i] - v);
  const ap = a.map((v, i) => p[i] - v);
  const t = Math.max(0, Math.min(1, ap.reduce((s, v, i) => s + v * ab[i], 0) / ab.reduce((s, v) => s + v * v, 0)));
  return Math.hypot(...a.map((v, i) => p[i] - (v + t * ab[i])));
};

describe('the Rb300 body', () => {
  // Its plastics were measured again from photos of a real one (#2333), so what these ask of the old rolled decks they ask of the nets now;
  // tests/rb300Shape.test.js holds the shape itself, and the racks' feet.
  const zs = (net) => net.flat().map((p) => p[2]);
  const all = (net) => net.flat();

  it('has painted mudguards that stop short of the tyres at the ends', () => {
    const front = WHEELS.find((w) => w.front);
    const rear = WHEELS.find((w) => !w.front);
    expect(Math.max(...zs(FRONT))).toBeLessThan(front.z + 0.3);
    expect(Math.min(...zs(REAR))).toBeGreaterThan(rear.z - 0.3);
  });

  it('has racks at the fixed rack and mug heights, with the mug point on the rear one, over the mudguards', () => {
    expect(FRONT_RACK.rear + FRONT_RACK.r).toBeCloseTo(0.85, 2); // the top of its tubes, for a girl sitting on it at 0.84
    expect(REAR_RACK.deck + 0.0110).toBeCloseTo(0.935, 2); // and of the rear deck's, for the mug at 0.935
    expect(-0.93).toBeGreaterThan(REAR_RACK.deckTo);
    expect(-0.93).toBeLessThan(REAR_RACK.deckFrom);
    for (const [rack, net] of [[FRONT_RACK.y, FRONT], [REAR_RACK.y - 0.014, REAR]]) {
      const under = all(net).filter((p) => p[0] > 0.24 && (net === FRONT ? p[2] > FRONT_RACK.z0 : p[2] < REAR_RACK.z0));
      expect(rack - Math.max(...under.map((p) => p[1]))).toBeGreaterThan(0.005);
    }
  });

  it('has a back that leans, out at the bottom and in at the top, and tail lamps that lie on it', () => {
    const [low, mid, high] = [REAR[0], REAR[1], REAR[2]].map((row) => row[3]);
    expect(low[2]).toBeLessThan(mid[2] - 0.01); // further back lower down
    expect(mid[2]).toBeLessThan(high[2] - 0.01);
    const tilt = Math.atan2(mid[2] - low[2], mid[1] - low[1]);
    expect(tilt).toBeGreaterThan(0.3); // a face tilted by 20 degrees or more from upright
    expect(tilt).toBeLessThan(1.0);
    expect(Math.abs(RB300_TAIL.z - (mid[2] - 0.010))).toBeLessThan(0.012);
  });

  it('leaves the lamps and grille to the guard ahead of the body, below its front edge', () => {
    const edge = FRONT[FRONT.length - 1][0];
    expect(RB300_FACE.z).toBeGreaterThan(edge[2] + 0.08); // the lamps stand at least 8 cm out from the body
    expect(RB300_FACE.lampY + RB300_FACE.lampH / 2).toBeLessThan(edge[1]); // and sit below its lip
  });

  it('is a body style the game builds, and the green names it', () => {
    expect(BODY_STYLES).toContain('rb300');
    const green = QUAD_SPECS.find((s) => s.id === 'rb300');
    expect(green.style).toBe('rb300');
    expect(green.dashStyle).toBe('rb300');
    expect(green.chokeStyle).toBe('slide'); // a slider on the switch pod, as on the real one and the red
    expect(green.barLights).toBe(true); // P works its lights rocker
  });
});

describe('the guard', () => {
  const pieces = cagePieces();
  const bars = pieces.map((p) => p.pts);

  it('ends every bar on another bar, the rack’s front rail or the frame', () => {
    const N = RB300_FRAME_NOSE;
    pieces.forEach((piece, i) => {
      for (const end of piece.pts) {
        const onBar = bars.some((b, j) => j !== i && dist(end, b[0], b[1]) < 0.012);
        const onRack = Math.abs(end[1] - FRONT_RACK.y) < 0.001 && Math.abs(end[2] - FRONT_RACK.z1) < 0.001 && Math.abs(end[0]) < FRONT_RACK.half;
        const onFrame = [-1, 1].some((s) => dist(end, [s * N.x, N.y, N.z], [s * 0.11, 0.62, 0.70]) < 0.016); // its front uprights
        expect(onBar || onRack || onFrame, `${piece.name} ends in the air at ${end}`).toBe(true);
      }
    });
  });

  it('is welded to the frame at its foot', () => {
    const low = pieces.find((p) => p.name === 'lowRail');
    for (const end of low.pts) expect(dist(end, [-RB300_FRAME_NOSE.x, RB300_FRAME_NOSE.y, RB300_FRAME_NOSE.z], [RB300_FRAME_NOSE.x, RB300_FRAME_NOSE.y, RB300_FRAME_NOSE.z])).toBeLessThan(RB300_FRAME_NOSE.r + RB300_CAGE.r);
  });

  it('goes round the lamps: each lamp sits inside its loop, above the sill and below the top rail', () => {
    const lamp = { lo: RB300_FACE.lampX - RB300_FACE.lampW / 2, hi: RB300_FACE.lampX + RB300_FACE.lampW / 2 };
    expect(RB300_CAGE.inner).toBeLessThan(lamp.lo);
    expect(RB300_CAGE.x).toBeGreaterThan(lamp.hi);
    expect(RB300_CAGE.midY).toBeLessThan(RB300_FACE.lampY - RB300_FACE.lampH / 2);
    expect(RB300_CAGE.topY).toBeGreaterThan(RB300_FACE.lampY + RB300_FACE.lampH / 2);
  });

  it('leaves the winch’s rope clear: nothing of the guard is ahead of the drum but the bar under it', () => {
    for (const p of pieces) for (const [, y, z] of p.pts) if (z > 0.95) expect(y).toBeLessThan(0.43); // the drum is at 0.47, 1.07, and its rope runs forward from it
  });
});

describe('the Rb300 speedo', () => {
  it('sweeps 220 degrees, 0 at the lower left, 20 at the top and 40 at the lower right, held at its ends', () => {
    expect(rb300NeedleAngle(0)).toBe(RB300_DIAL.from);
    expect(rb300NeedleAngle(20)).toBeCloseTo(90, 6);
    expect(rb300NeedleAngle(40)).toBeCloseTo(RB300_DIAL.to, 6);
    expect(rb300NeedleAngle(80)).toBeCloseTo(RB300_DIAL.to, 6);
    expect(rb300NeedleAngle(-5)).toBe(RB300_DIAL.from);
  });
});

describe('the green quad’s model', () => {
  let green;
  beforeAll(async () => {
    green = (await buildAllModels()).find((v) => v.id === 'rb300');
  });

  it('has a choke slider on its pod, a V of bars through the grips’ fixed points, and its parts by name', () => {
    const m = green.model;
    for (const n of ['controlPod', 'chokeLever', 'stopRocker', 'startButton', 'thumbThrottle', 'parkBrakeLever', 'winchHook', 'winchFairlead', 'hitchPin', 'drawbarHole', 'lightsRocker', 'headlightLeft', 'headlightRight', 'cageLoop', 'speedoBracket']) {
      expect(m.getObjectByName(n), n).toBeTruthy();
    }
    expect(m.getObjectByName('chokeLever').userData.baseX).toBeTypeOf('number');
    expect(POD.slide).toBeGreaterThan(0);
  });

  it('has bars that rise from a low middle: the clamp sits below the grips’ line', () => {
    const bars = green.model.getObjectByName('handlebars');
    const grip = bars.getObjectByName('gripLeft');
    const clamp = bars.getObjectByName('barClamp');
    expect(clamp.position.y).toBeLessThan(grip.position.y - 0.08); // the middle is 10 cm below the grips
    expect(bars.getObjectByName('speedoBracket')).toBeTruthy();
  });

  it('has two tail lamps, one each side', () => {
    const lamps = [];
    green.model.traverse((o) => o.name === 'tailLamp' && lamps.push(o));
    expect(lamps).toHaveLength(2);
    const xs = lamps.map((o) => green.model.worldToLocal(o.getWorldPosition(new (o.position.constructor)())).x);
    expect(xs[0] * xs[1]).toBeLessThan(0);
    for (const x of xs) expect(Math.abs(x)).toBeCloseTo(0.321, 2); // where the photos have them, not at the back's edges as the old one's were (#2333)
  });

  it('rocks the lights switch left to right', async () => {
    const { poseBarPod } = await import('../src/vehicle/farm300Controls.ts');
    const r = green.model.getObjectByName('lightsRocker');
    poseBarPod(green.model, { lights: 'off' });
    const off = r.rotation.y;
    poseBarPod(green.model, { lights: 'high' });
    expect(r.rotation.y).toBeGreaterThan(off);
    expect(r.rotation.x).toBe(0);
  });

  it('puts the pin through the drawbar’s hole', () => {
    const m = green.model;
    const pin = m.getObjectByName('hitchPin');
    const hole = m.getObjectByName('drawbarHole');
    expect(Math.abs(pin.position.x - hole.position.x)).toBeLessThan(0.002);
    expect(Math.abs(pin.position.z - hole.position.z)).toBeLessThan(0.002);
  });
});
