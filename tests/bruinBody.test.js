import { describe, it, expect } from 'vitest';
import { BUMPER, FRONT_RACK, RACK_PERCH, REAR_RACK } from '../src/vehicle/bruinBody.ts';
import { FRONT, LAMP, REAR, RIM } from '../src/vehicle/bruinDeck.ts';
import { WHEELS } from '../src/vehicle/quadPhysics.ts';

// Its shape against the photos, and its racks' feet on its plastics, are in tests/bruinShape.test.js.

describe('the Bruin body', () => {
  it('has mudguards that stop short of the tyres at the ends, so the front of the front tyre and the back of the rear one show', () => {
    const front = WHEELS.find((w) => w.front);
    const rear = WHEELS.find((w) => !w.front);
    const over = (net) => net.flat().filter(([x]) => x > 0.35).map(([, , z]) => z); // over the tyres
    expect(Math.max(...over(FRONT))).toBeLessThan(front.z + 0.3);
    expect(Math.min(...REAR.flat().map(([, , z]) => z))).toBeGreaterThan(rear.z - 0.35); // the real one's tail is 4 cm past the tyre's quarter
    for (const [net, wheel] of [[FRONT, front], [REAR, rear]]) {
      for (const row of net) expect(Math.hypot(row.at(-1)[1] - 0.3, row.at(-1)[2] - wheel.z), 'the arch round its tyre').toBeGreaterThan(0.3);
    }
  });

  it('has racks whose heights are the fixed rack and mug points, the front one by how far up a girl sits on it', () => {
    expect(FRONT_RACK.y + 0.012 + RACK_PERCH.drop).toBeCloseTo(0.853, 6); // 13 mm over the fixed point (0.84), as it was
    expect(REAR_RACK.y + REAR_RACK.r).toBeCloseTo(0.935, 6); // the mug's own height
  });

  it('hangs the bumper from the rack and ends its bar inside the mudguards', () => {
    expect(BUMPER.top[0]).toBeLessThan(FRONT_RACK.y); // starts in the blocks on the rack's rail
    expect(BUMPER.top[1]).toBeLessThanOrEqual(FRONT_RACK.z1);
    expect(BUMPER.low).toBeLessThan(BUMPER.y);
    const lip = Math.max(...FRONT.at(-1).filter(([x]) => x > BUMPER.endX - 0.03).map(([, , z]) => z));
    expect(BUMPER.z - lip).toBeGreaterThan(0.05); // clear ahead of the paint
    expect(BUMPER.endX + 0.02).toBeLessThan(Math.max(...FRONT.at(-1).map(([x]) => x))); // inside the mudguard's width
  });
});

describe('the Bruin pod’s lights rocker', () => {
  it('goes top in for HI, level for LO and bottom in for OFF when there is no separate HI / LO rocker', async () => {
    const THREE = await import('three');
    const { poseBarPod, POD } = await import('../src/vehicle/farm300Controls.ts');
    const model = new THREE.Group();
    for (const name of ['lightsRocker', 'stopRocker', 'startButton']) {
      const o = new THREE.Object3D();
      o.name = name;
      model.add(o);
    }
    const rocker = model.getObjectByName('lightsRocker');
    poseBarPod(model, { lights: 'high' });
    expect(rocker.rotation.x).toBeCloseTo(-POD.rock, 6);
    poseBarPod(model, { lights: 'low' });
    expect(rocker.rotation.x).toBe(0);
    poseBarPod(model, { lights: 'off' });
    expect(rocker.rotation.x).toBeCloseTo(POD.rock, 6);
  });
});

describe('the Bruin headlight surround', () => {
  it('is an almond: round the lens at the inner end, pointing out and up, and clear of the bumper’s end blocks', () => {
    const us = RIM.map(([x]) => x - LAMP.x);
    const vs = RIM.map(([, y]) => y - LAMP.y);
    expect(Math.min(...us)).toBeLessThan(-LAMP.r); // it holds the 46 mm lens
    expect(Math.min(...us)).toBeGreaterThan(-0.11);
    expect(Math.max(...us)).toBeGreaterThan(0.08); // and reaches well out the other way
    const tip = RIM.reduce((a, p) => (p[0] > a[0] ? p : a));
    expect(tip[1] - LAMP.y).toBeGreaterThan(0.02); // to a point above the lens's middle
    expect(Math.max(...vs)).toBeLessThanOrEqual(0.055); // its top stays under the mudguard's edge
    const outer = RIM.filter(([x]) => x > BUMPER.endX - 0.03).map(([, y]) => y);
    expect(outer.length).toBeGreaterThan(0);
    expect(Math.min(...outer)).toBeGreaterThan(BUMPER.y + 0.025 + 0.005); // above the end blocks' tops
  });
});
