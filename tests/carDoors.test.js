import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { UtvMount, CLEAR } from '../src/vehicle/utvMount.js';
import { DoorSwing, DOOR_READY, DOOR_WAIT } from '../src/vehicle/doorSwing.js';
import { CAR_STAND } from '../src/vehicle/carModel.js';
import { hayRideStates, hayRideMethods } from '../src/npc/companionHayRide.js';

// The cars' doors and a girl getting in and out (#309): open before she reaches the door, open all the while she steps in or climbs out,
// shut once she is sat or clear of it, at each door. A car's seats as the mount has them (the passenger's, the driver's for a girl sat at
// the wheel of her parked car, and the two back seats, each reached by its own side's door), the mount and the doors run as quad.js runs
// them each frame, and her states' own door check (companionHayRide.js) between walking up and sitting down.

const DT = 1 / 30;
const WALK = 1.3; // m/s, about her brisk walk
const MOVE = 1.2; // seconds a step in or a climb out takes (hay.stepSeconds is about this)
const REAR = { rearLeft: { door: 'left' }, rearRight: { door: 'driver' } };

/** A car with its seat anchors where the cars have them, and its mount and doors. */
function car({ driver = false } = {}) {
  const model = new THREE.Group();
  for (const [name, x, z] of [['seatLeft', 0.37, -0.15], ['riderAnchor', -0.37, -0.15], ['seatRearLeft', 0.4, -0.95], ['seatRearRight', -0.4, -0.95]]) {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(x, 0.5, z);
    model.add(o);
  }
  model.updateMatrixWorld(true);
  const quad = { model, position: model.position, yaw: 0, speed: 0, driver: driver ? {} : null, rider: null, passenger: null, doorSwing: new DoorSwing() };
  const mount = new UtvMount(quad, () => 0, CAR_STAND, REAR, { driver: true });
  const step = () => {
    mount.update(DT);
    quad.doorSwing.update(DT, { speed: 0, aboard: { right: !!quad.driver }, boarding: quad.doorBoarding });
  };
  for (let t = 0; t < 4; t += DT) step(); // settled, any door a driver got in by shut again
  return { quad, mount, step, door: (side) => quad.doorSwing.open[side] };
}

/** A girl as the mount and her states see her: her state, its data, where she is. */
function girl() {
  const fsm = { state: 'idle', data: {}, is: (...s) => s.includes(fsm.state), transition(state, data = {}) { fsm.state = state; fsm.data = data; } };
  return { fsm, root: { position: new THREE.Vector3() } };
}

/** Her stepping in through `slot`'s door from 6 m off, and back out and away, noting the door at each moment that matters. */
function inAndOut(c, slotName) {
  const { mount, step } = c;
  const slot = mount.slots[slotName];
  const side = mount.doorSideOf(slot);
  const g = girl();
  const her = Object.assign(Object.create(hayRideMethods), g, { trailer: mount, traSlot: slot });
  let progress = 0;
  her.stepMove = (dt) => (progress += dt / MOVE) >= 1;
  const stand = mount.standPoint(slot.side, slot).position;
  const away = new THREE.Vector3(stand.x * 2, 0, stand.z).sub(stand).normalize();
  g.root.position.copy(stand).addScaledVector(away, 6);
  slot.girl = her;
  g.fsm.transition('walking', { goal: 'board' });
  const seen = { side, atDoor: null, whileIn: [], seated: null, outAt: null, whileOut: [], stood: [], clear: null, near: [] };
  // Walking up.
  while (g.root.position.distanceTo(stand) > 0.05) {
    const left = stand.clone().sub(g.root.position);
    g.root.position.addScaledVector(left.normalize(), Math.min(WALK * DT, g.root.position.distanceTo(stand)));
    step();
  }
  seen.atDoor = c.door(side);
  // Stepping in: her state's own check holds the move until the door is open.
  g.fsm.transition('boarding', {});
  let started = null;
  for (let t = 0; t < 8 && g.fsm.state === 'boarding'; t += DT) {
    const before = progress;
    hayRideStates.boarding.update.call(her, DT, g.fsm.data);
    if (progress > before) {
      started ??= c.door(side);
      seen.whileIn.push(c.door(side));
    }
    step();
  }
  seen.startedAt = started;
  // Sat.
  for (let t = 0; t < 3; t += DT) step();
  seen.seated = c.door(side);
  // Getting out: she waits for the door, then climbs down through it.
  g.fsm.data.leaving = true;
  let waited = 0;
  while (!her.doorOpenFor(DT, g.fsm.data)) {
    step();
    waited += DT;
  }
  seen.outAt = c.door(side);
  seen.waited = waited;
  g.fsm.data.fromWorld = true;
  for (let t = 0; t < MOVE; t += DT) {
    step();
    seen.whileOut.push(c.door(side));
  }
  // Down and stood where she got out: the move is over and her seat free.
  slot.girl = null;
  g.fsm.transition('idle', {});
  g.root.position.copy(stand);
  for (let t = 0; t < 3; t += DT) {
    step();
    seen.stood.push(c.door(side));
  }
  // Walking off: open until she is clear of its swing, then shut.
  while (g.root.position.distanceTo(stand) < CLEAR + 1) {
    g.root.position.addScaledVector(away, WALK * DT);
    step();
    if (g.root.position.distanceTo(stand) < CLEAR - 0.1) seen.near.push(c.door(side));
  }
  for (let t = 0; t < 2; t += DT) step();
  seen.clear = c.door(side);
  return seen;
}

describe('the cars\' doors for a girl getting in and out (#309)', () => {
  const DOORS = [
    ['the passenger\'s seat', 'left', {}, 'left'],
    ['the driver\'s seat (her own parked car)', 'driver', {}, 'right'],
    ['the back seat behind the passenger', 'rearLeft', {}, 'left'],
    ['the back seat behind the driver, nobody at the wheel', 'rearRight', {}, 'right'],
    ['the back seat behind the driver, somebody at the wheel: in past the passenger\'s seat', 'rearRight', { driver: true }, 'left'],
  ];
  for (const [name, slot, opts, side] of DOORS) {
    it(`${name}: the ${side} door is open before she reaches it, while she goes through it, and shuts once she is sat or clear`, () => {
      const c = car(opts);
      const s = inAndOut(c, slot);
      expect(s.side).toBe(side);
      expect(s.atDoor, 'open as she reaches the door').toBeGreaterThan(DOOR_READY);
      expect(s.startedAt, 'open when she starts to step in').toBeGreaterThanOrEqual(DOOR_READY);
      expect(Math.min(...s.whileIn), 'open all the while she steps in').toBeGreaterThan(DOOR_READY);
      expect(s.seated, 'shut once she is sat').toBeLessThan(0.05);
      expect(s.outAt, 'open before she climbs out').toBeGreaterThanOrEqual(DOOR_READY);
      expect(s.waited, 'she waited for it, but not long').toBeLessThan(DOOR_WAIT);
      expect(Math.min(...s.whileOut), 'open all the while she climbs out').toBeGreaterThan(DOOR_READY);
      expect(Math.min(...s.stood), 'open while she stands where she got out').toBeGreaterThan(DOOR_READY);
      expect(Math.min(...s.near), 'open until she is clear of it').toBeGreaterThan(DOOR_READY);
      expect(s.clear, 'shut once she is clear').toBeLessThan(0.05);
      const other = side === 'left' ? 'right' : 'left';
      expect(c.door(other), 'the other door shut').toBeLessThan(0.05);
    });
  }

  it('she gets out anyway if the door is held shut (the car moving), after waiting no more than DOOR_WAIT', () => {
    const c = car();
    const slot = c.mount.slots.left;
    const her = Object.assign(Object.create(hayRideMethods), girl(), { trailer: c.mount, traSlot: slot });
    const data = { leaving: true };
    let t = 0;
    while (!her.doorOpenFor(DT, data)) t += DT; // nothing opens it: the doors aren't stepped
    expect(t).toBeGreaterThanOrEqual(DOOR_WAIT - DT);
    expect(t).toBeLessThan(DOOR_WAIT + 2 * DT);
  });

  it('a seat with no door, or a mount with no doors at all, never keeps her waiting', () => {
    const c = car();
    c.quad.doorSwing = null;
    expect(c.mount.doorReady(c.mount.slots.left)).toBe(true);
    expect(c.mount.doorSideOf({ name: 'bed' })).toBeNull();
    expect(hayRideMethods.doorOpenFor.call({ trailer: { standPoint() {} }, traSlot: {} }, DT, {})).toBe(true); // a bale trailer
  });
});
