import { describe, it, expect, beforeAll, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork, bayWidening } from '../src/world/roads.ts';
import { LaneDrive, BACK_LANE_TRAFFIC, steerAngle, roadBend } from '../src/world/backLaneTraffic.ts';
import { Drive, LANE_KINDS, A_ROAD_KINDS, VISITOR_KINDS } from '../src/world/traffic.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// A vehicle steers into a passing place on Back Lane and out again (#1743): it used to slide in sideways, its heading the road's and its front wheels straight,
// and carried on sliding while it stood still. On the live layout, for each kind the traffic sends.

const net = roadNetwork(LAYOUT);
const road = net.road('backLane');
const DT = 1 / 60;
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** One vehicle taken into `bay` and out again on its own: every step of it, with what the road's heading is there. `held(car)` gives what is in its way. */
function throughBay(bay, { speed = 7, from = 30, held = () => [] } = {}) {
  const all = [];
  const car = new LaneDrive({ id: 1, road, all, dir: bay.side, speed });
  const other = new LaneDrive({ id: 2, road, all, dir: -bay.side, speed: 0.001 });
  car.s = bay.s - from * bay.side;
  other.s = bay.s + 12 * bay.side; // what it waits for, stood just past the bay
  Object.assign(car, { state: 'pulling', bay, path: bay });
  car.refresh();
  all.push(car, other);
  const steps = [];
  let waited = 0;
  for (let t = 0; t < 90; t += DT) {
    car.update(DT, held(car, t));
    if (car.state === 'waiting' && (waited += DT) > 2) other.arrived = true; // it has gone by
    const p = net.pointAt('backLane', car.s);
    steps.push({ d: (car.s - bay.s) * bay.side, s: car.s, aside: car.aside, speed: car.speed, state: car.state, x: car.x, z: car.z, yaw: car.yaw, bend: car.bend, turned: wrap(car.yaw - Math.atan2(bay.side * p.tx, bay.side * p.tz)) });
    if (steps.at(-1).d > 12) break;
  }
  return steps;
}

describe('a vehicle and a passing place (#1743)', () => {
  let kinds;
  let models;
  let maxSteerOf;
  let wheelbaseOf;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    ({ MODELS: models, maxSteerOf, wheelbaseOf } = await import('../src/vehicle/vehicleBodies.ts'));
    vi.unstubAllGlobals();
    kinds = Object.fromEntries(Object.entries(LANE_KINDS).map(([k, { model }]) => [k, { model, layout: models[model].layout }]));
  });

  it('goes in, waits and comes back out to the road', () => {
    for (const bay of road.bays) {
      const steps = throughBay(bay);
      expect(steps.some((q) => q.state === 'waiting')).toBe(true);
      const stopped = steps.filter((q) => q.state === 'waiting' && q.speed === 0);
      expect(stopped.length).toBeGreaterThan(60);
      expect(stopped[0].aside).toBeCloseTo(BACK_LANE_TRAFFIC.pullIn, 2);
      expect(Math.abs(stopped[0].turned)).toBeLessThan(0.02); // stood along the road, not across the bay
      expect(steps.at(-1).d).toBeGreaterThan(12);
      expect(steps.at(-1).aside).toBe(0);
    }
  });

  it('never moves sideways while it stands still, held up part way in or out as well as in the bay', () => {
    for (const bay of road.bays.slice(0, 4)) {
      for (const stop of [-3, 3]) {
        let until = null;
        const steps = throughBay(bay, {
          held: (car, t) => {
            const d = (car.s - bay.s) * bay.side;
            if (until === null && d > stop - car.speed ** 2 / 10) until = t + 4; // the room it brakes in
            return until !== null && t < until ? [{ x: car.x + Math.sin(car.yaw) * 3, z: car.z + Math.cos(car.yaw) * 3 }] : []; // you, stood in front of it for 4 s
          },
        });
        const still = steps.filter((q, i) => i && q.speed === 0 && steps[i - 1].speed === 0 && Math.abs(q.d - stop) < 1.5);
        expect(still.length, `held at ${stop} m`).toBeGreaterThan(60);
        expect(still[0].aside).toBeGreaterThan(0.1);
        expect(still[0].aside).toBeLessThan(BACK_LANE_TRAFFIC.pullIn - 0.1);
        for (let i = 1; i < steps.length; i++) {
          if (steps[i].speed > 0) continue;
          expect(steps[i].aside).toBe(steps[i - 1].aside);
          expect(steps[i].bend).toBe(steps[i - 1].bend); // and its front wheels stay as they stopped
        }
        expect(steps.at(-1).aside).toBe(0); // and it went on from there
      }
    }
  });

  it('turns towards the bay going in and back to the road coming out, and its heading and place never jump', () => {
    for (const bay of road.bays) {
      const steps = throughBay(bay);
      const most = (from, to, pick) => pick(...steps.filter((q) => q.d > from && q.d < to).map((q) => q.turned));
      expect(most(-5, -1, Math.max)).toBeGreaterThan(0.2); // to its left, the bay's side
      expect(most(-5, -1, Math.min)).toBeGreaterThan(-0.001);
      expect(most(1, 5, Math.min)).toBeLessThan(-0.2);
      expect(most(1, 5, Math.max)).toBeLessThan(0.001);
      for (let i = 1; i < steps.length; i++) {
        const gone = Math.abs(steps[i].s - steps[i - 1].s);
        expect(Math.abs(wrap(steps[i].yaw - steps[i - 1].yaw))).toBeLessThanOrEqual(0.35 * gone + 1e-9);
        expect(Math.hypot(steps[i].x - steps[i - 1].x, steps[i].z - steps[i - 1].z)).toBeLessThanOrEqual(1.25 * gone + 1e-9);
      }
    }
  });

  it('does not jump when it is called in as close to a bay as it can be', () => {
    const bay = road.bays[4];
    for (const speed of [4, 7, 9]) {
      const steps = throughBay(bay, { from: BACK_LANE_TRAFFIC.bayRoom, speed });
      expect(steps[0].aside).toBeLessThan(0.01);
      for (let i = 1; i < steps.length; i++) expect(Math.abs(steps[i].aside - steps[i - 1].aside)).toBeLessThanOrEqual(0.4 * Math.abs(steps[i].s - steps[i - 1].s) + 1e-9);
    }
    expect(BACK_LANE_TRAFFIC.swingIn).toBeLessThanOrEqual(BACK_LANE_TRAFFIC.bayRoom);
  });

  it('keeps every wheel of every kind on the tarmac the whole way in and out', () => {
    for (const bay of road.bays) {
      for (const [kind, { layout }] of Object.entries(kinds)) {
        // A van's tyres are 3 cm over the edge wherever it drives this lane, so that is as far as any goes here.
        const over = Math.max(0, ...layout.wheels.map((w) => road.halfWidth * 0.48 + Math.abs(w.x) + 0.12 - road.halfWidth)) + 0.03;
        for (const q of throughBay(bay)) {
          if (Math.abs(q.d) > 8) continue;
          const [fx, fz] = [Math.sin(q.yaw), Math.cos(q.yaw)];
          for (const w of layout.wheels) {
            const out = w.x + Math.sign(w.x) * 0.12; // its tyre's outer wall
            const on = net.placeOn('backLane', q.x + fz * out + fx * w.z, q.z - fx * out + fz * w.z);
            const side = on.across >= 0 ? 1 : -1;
            expect(on.d - road.halfWidth - bayWidening(road, on.s, side), `the ${kind}'s ${w.name}, ${q.d.toFixed(1)} m past the middle of the bay at ${bay.s} m`).toBeLessThanOrEqual(over);
          }
        }
      }
    }
  });

  it('has its front wheels turned to follow that, within what each model\'s wheels can do', () => {
    for (const bay of road.bays) {
      const steps = throughBay(bay);
      for (const { model } of Object.values(kinds)) {
        const wheelbase = wheelbaseOf(models[model]);
        const most = maxSteerOf(model);
        for (let i = 1; i < steps.length - 1; i++) {
          const gone = (steps[i + 1].s - steps[i - 1].s) * bay.side;
          if (gone < 0.02) continue;
          const turns = wrap(steps[i + 1].yaw - steps[i - 1].yaw) / gone; // how its heading really turns, a metre of road
          const steer = steerAngle(steps[i].bend, wheelbase, Infinity);
          expect(steer, `${model} at ${steps[i].d.toFixed(1)} m`).toBeCloseTo(Math.atan(wheelbase * turns), 1);
          expect(Math.abs(steer)).toBeLessThan(most);
        }
      }
      const at = (d) => steps.find((q) => q.d > d).bend;
      expect(at(-4.6)).toBeGreaterThan(0.08); // left into the bay, right to straighten up, right out of it and left again
      expect(at(-1.7)).toBeLessThan(-0.08);
      expect(at(1.5)).toBeLessThan(-0.08);
      expect(at(4.5)).toBeGreaterThan(0.08);
    }
  });

  it('steers by the road\'s own bends as well, the same way from either end', () => {
    const corner = 1680; // the south-west corner, of 10 m radius
    expect(Math.abs(roadBend(road, corner, 1))).toBeGreaterThan(0.05);
    expect(roadBend(road, corner, -1)).toBeCloseTo(-roadBend(road, corner, 1), 9);
    expect(Math.abs(steerAngle(10, 2.4, 0.5))).toBe(0.5); // no further than its wheels go
    expect(steerAngle(-10, 2.4, 0.5)).toBe(-0.5);
  });

  it('steers what follows waypoints on the lane by how it turns, and leaves the wheels be when it stops', () => {
    const drive = new Drive({ x: 0, z: 0, cruise: 6 });
    drive.go([{ x: 0, z: 10 }, { x: 12, z: 22, stop: true }]);
    let left = 0;
    for (let t = 0; t < 30; t += DT) {
      drive.update(DT);
      left = Math.max(left, drive.bend);
      expect(Math.abs(drive.bend)).toBeLessThanOrEqual(1 / drive.radius);
    }
    expect(left).toBeGreaterThan(0.1);
    expect(drive.speed).toBe(0);
    const stood = drive.bend;
    for (let t = 0; t < 2; t += DT) drive.update(DT);
    expect(drive.bend).toBe(stood);
  });

  it('turns the front wheels of every body the traffic sends out, and their copies\', about their own uprights with the tyre still spinning', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const THREE = await import('three');
    const { TrafficView } = await import('../src/visitors/trafficView.ts');
    const { SliceClone } = await import('../src/world/sliceClone.ts');
    const view = new TrafficView(new THREE.Scene(), () => 0, null);
    for (const model of new Set([LANE_KINDS, A_ROAD_KINDS, VISITOR_KINDS].flatMap((k) => Object.values(k).map((q) => q.model)))) {
      const master = view.make(model, 0x888888, false, 'A1 TST');
      const clone = new SliceClone(master.object);
      clone.finish();
      for (const body of [master, view.copyOf(master, clone)]) {
        const front = body.wheels.filter((w) => w.front);
        const back = body.wheels.filter((w) => !w.front);
        expect(front, model).toHaveLength(2);
        for (const w of body.wheels) expect(w.object.rotation.y, model).toBeCloseTo(0, 9); // none is built turned round, which steering would undo
        view.place(body, { x: 0, z: 0, yaw: 0, speed: 5, bend: 0.1 }, 0, 0.1);
        const angle = steerAngle(0.1, wheelbaseOf(body.spec), maxSteerOf(model));
        for (const w of front) {
          expect(w.object.rotation.y, model).toBeCloseTo(angle, 9);
          expect(w.spin, `${model}: its spin is inside what steers`).toBeTruthy();
          expect(w.spin.rotation.x).toBeGreaterThan(0);
          let inside = false;
          w.object.traverse((o) => { if (o === w.spin && o !== w.object) inside = true; });
          expect(inside, model).toBe(true);
        }
        for (const w of back) expect(w.object.rotation.y).toBeCloseTo(0, 9);
      }
      expect(master.object.parent).toBeTruthy();
    }
    vi.unstubAllGlobals();
  });
});
