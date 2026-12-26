import { expect } from 'vitest';

// A car, a quad with its trailer and a truck with its driven as rectangles along a line, for the tests that they get through a place (garageCorner.test.js, villageCarPark.test.js).

const D = Math.PI / 180;
/** Their wheelbase, ahead of and behind the back axle, width and lock, and a trailer's pin, drawbar, body ahead of and behind its axle and width (docs/decisions/world.md, #1520). */
export const DRIVEN = {
  car: { wb: 2.5, ahead: 3.4, behind: 0.9, w: 1.85, lock: 35 },
  'the Hartley and the bale trailer': { wb: 1.83, ahead: 2.6, behind: 0.65, w: 1.6, lock: 38, pin: 0.585, draw: 2.6, tAhead: 1.5, tBack: 1.7, tw: 2.3 },
  'the transporter': { wb: 3.22, ahead: 4.2, behind: 1.2, w: 2.0, lock: 35, pin: 1.36, draw: 3.4, tAhead: 1.7, tBack: 2.27, tw: 2.3 },
};
const steps = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + i * by);

export const outline = (x, z, a, ahead, behind, w) => steps(0, 1, 0.1).flatMap((t) => [-1, 1].map((k) => {
  const u = -behind + (ahead + behind) * t;
  return [x + Math.cos(a) * u - Math.sin(a) * k * w / 2, z + Math.sin(a) * u + Math.cos(a) * k * w / 2];
}));

/** Drives `v` from its back axle at [x, z, heading], its front wheels steered along `points`, holding every edge of it clear of what is solid (`hitBy(x, z)` names it, or gives null): how far it got, and where its back axle went. */
export function driveThrough(v, start, points, hitBy) {
  let [x, z, a] = start;
  let t = a;
  let i = 0;
  const track = [[x, z, a]];
  const look = Math.max(2.2, v.wb * 0.95);
  for (let n = 0; n < 1500; n++) {
    const [fx, fz] = [x + Math.cos(a) * v.wb, z + Math.sin(a) * v.wb];
    while (i < points.length - 1 && Math.hypot(points[i][0] - fx, points[i][1] - fz) < look) i++;
    const [wx, wz] = points[i];
    if (i === points.length - 1 && Math.hypot(wx - fx, wz - fz) < 0.6) break;
    const off = Math.atan2(wz - fz, wx - fx) - a;
    const steer = Math.max(-v.lock * D, Math.min(v.lock * D, Math.atan2(Math.sin(off), Math.cos(off))));
    const pin = v.pin ?? 0;
    const was = [x - Math.cos(a) * pin, z - Math.sin(a) * pin];
    x += Math.cos(a) * 0.2;
    z += Math.sin(a) * 0.2;
    a += (Math.tan(steer) / v.wb) * 0.2;
    track.push([x, z, a]);
    const all = outline(x, z, a, v.ahead, v.behind, v.w);
    if (v.draw) {
      const now = [x - Math.cos(a) * pin, z - Math.sin(a) * pin];
      t += (-Math.sin(t) * (now[0] - was[0]) + Math.cos(t) * (now[1] - was[1])) / v.draw;
      all.push(...outline(now[0] - Math.cos(t) * v.draw, now[1] - Math.sin(t) * v.draw, t, v.tAhead, v.tBack, v.tw));
    }
    for (const [px, pz] of all) expect(hitBy(px, pz), `at ${px.toFixed(1)}, ${pz.toFixed(1)}`).toBeNull();
  }
  return { i, track };
}
