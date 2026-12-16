import { describe, it, expect, vi } from 'vitest';
import { Game } from '../src/game.js';
import { LAYOUT } from '../src/world/layout.js';
import { createFields } from '../src/world/fields.js';
import { detourBoxes } from '../src/world/barn.js';
import { detourVia, DEFAULT_DETOUR_PARAMS } from '../src/npc/detour.js';
import { CARS, CAR_STAND } from '../src/vehicle/carModel.ts';
import { GoingHome, turnedCar, leaveRoute, goneBeyond, routeAhead } from '../src/npc/goingHome.js';
import { updateGoingHome } from '../src/npc/goingHomeFeature.ts';
import { CarsHost } from '../src/npc/carsHost.ts';

// The girls getting into their cars when you call it a day on the new farm (#1493). The real layout: each girl's car turned out of the row
// by the garden as the game turns it, the place she gets in from clear of the garden wall, the hedges and the other cars, and a walk to it
// from the barn's doors that goes round the buildings and through nothing. Then the game's side: a girl found stood about on her way is
// sent again, a drive that ends short of the lane doesn't count her gone, and the give-up hides what it gives up on.

const fields = createFields(LAYOUT);
const garden = LAYOUT.farmstead.garden;
const OWNERS = { amy: 'finch', jess: 'griffin' };

/** A point in a car's own frame (x to its left, z forward) in the world, as the model's localToWorld puts it. */
const toWorld = (car, x, z) => ({ x: car.x + x * Math.cos(car.yaw) + z * Math.sin(car.yaw), z: car.z - x * Math.sin(car.yaw) + z * Math.cos(car.yaw) });
/** How far (x, z) is outside a car's body: negative inside it. */
function outsideCar(car, kind, p) {
  const dx = p.x - car.x;
  const dz = p.z - car.z;
  const lx = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw);
  const lz = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw);
  const c = CARS[kind];
  const mid = (c.nose + c.tail) / 2;
  const ox = Math.abs(lx) - c.width / 2;
  const oz = Math.abs(lz - mid) - (c.nose - c.tail) / 2;
  return ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz);
}
/** How far (x, z) is outside the garden's wall: negative inside the garden. */
function outsideGarden(p) {
  const ox = Math.max(garden.minX - p.x, p.x - garden.maxX);
  const oz = Math.max(garden.minZ - p.z, p.z - garden.maxZ);
  return ox > 0 || oz > 0 ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) : Math.max(ox, oz);
}
/** Every car by the garden as it stands while the girls go home: theirs turned out of the row, yours left in it. */
const turned = (slot) => { const [x, z, yaw] = turnedCar(slot); return { x, z, yaw }; };
const carsGoingHome = () => Object.entries(LAYOUT.cars).map(([kind, slot]) => ({ kind, ...(Object.values(OWNERS).includes(kind) ? turned(slot) : slot) }));
const door = (kind) => toWorld(turned(LAYOUT.cars[kind]), CAR_STAND.driver.x, CAR_STAND.driver.z);

describe('getting into her car by the garden (#1493)', () => {
  it('has each girl get in from beside her turned car, clear of the garden wall, the hedges and the other cars', () => {
    for (const kind of Object.values(OWNERS)) {
      const at = door(kind);
      expect(outsideGarden(at), kind).toBeGreaterThan(1);
      expect(fields.hedgeDistance(at.x, at.z), kind).toBeGreaterThan(2);
      expect(fields.areaOf(at.x, at.z), kind).toBe('farmstead');
      for (const car of carsGoingHome()) expect(outsideCar(car, car.kind, at), `${kind} by the ${car.kind}`).toBeGreaterThan(car.kind === kind ? 0.2 : 0.5);
    }
  });

  it('can be walked to from the barn doors, round the buildings and through no wall, hedge or car', () => {
    const barn = detourBoxes(LAYOUT)[0];
    const start = { x: barn.door.x + barn.door.out.x * 2, z: barn.door.z + barn.door.out.z * 2 }; // just out of the doors, by the wall calendar's barn
    for (const kind of Object.values(OWNERS)) {
      const to = door(kind);
      const pos = { ...start };
      let corner = null;
      let steps = 0;
      // What her probes feel (companion.js `blocked`): a car's body, the garden wall or a hedge within her reach along a heading.
      const BODY = 0.3;
      const room = (p) => Math.min(outsideGarden(p), fields.hedgeDistance(p.x, p.z), ...carsGoingHome().map((car) => outsideCar(car, car.kind, p)));
      const blocked = (a, reach) => {
        for (let r = 0.25; r <= reach; r += 0.25) if (room({ x: pos.x + Math.sin(a) * r, z: pos.z + Math.cos(a) * r }) < BODY) return true;
        return false;
      };
      for (; steps < 2000 && Math.hypot(to.x - pos.x, to.z - pos.z) > 0.3; steps++) {
        // As walkToward heads: by the gateways if there's a hedge between (fields.js), round a building's corner if one is in the way (detour.js),
        // and to one side when her probes meet something, the angles she tries in turn.
        let via = fields.nextWaypoint(pos, to) ?? to;
        corner = detourVia(pos, via, detourBoxes(LAYOUT), DEFAULT_DETOUR_PARAMS, corner);
        if (corner) via = corner;
        const d = Math.hypot(via.x - pos.x, via.z - pos.z);
        let a = Math.atan2(via.x - pos.x, via.z - pos.z);
        const left = Math.hypot(to.x - pos.x, to.z - pos.z);
        if (blocked(a, Math.min(1.5, left - 0.1))) a = [0.4, 0.8, 1.2, 1.6, 2.0, 2.5].flatMap((o) => [a + o, a - o]).find((t) => !blocked(t, 1.5)) ?? a;
        const step = Math.min(0.25, d);
        pos.x += Math.sin(a) * step;
        pos.z += Math.cos(a) * step;
        expect(room(pos), `${kind} at ${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}`).toBeGreaterThan(0.1);
      }
      expect(Math.hypot(to.x - pos.x, to.z - pos.z), `${kind} got there`).toBeLessThanOrEqual(0.3);
    }
  });
});

describe('sending her again (#1493)', () => {
  /** A stand-in game going home with one girl, Amy, whose car is at `carAt`; `settled`: whether she is stood about. */
  function host({ settled = true, carAt = turned(LAYOUT.cars.finch) } = {}) {
    const quad = { speed: 0, position: { x: carAt.x, z: carAt.z }, engine: { setIgnition: vi.fn() }, model: { visible: true } };
    const amy = { character: { id: 'amy' }, availability: () => ({ settled }), hold: vi.fn(), release: vi.fn(), requestDrive: vi.fn(), root: { visible: true }, voice: { say: vi.fn() } };
    const goingHome = new GoingHome();
    goingHome.begin([{ id: 'amy', how: 'drive' }]);
    const h = {
      goingHome, companions: [amy], homeKinds: { amy: 'finch' }, homeVia: { amy: 'lane' }, world: { layout: LAYOUT },
      bigs: { unitOf: (k) => (k === 'finch' ? { quad } : null) }, trafficHost: { gate: () => null, blockers: () => [] }, finishCallingIt: vi.fn(),
    };
    for (const m of ['driveHome', 'girlGone']) h[m] = Game.prototype[m].bind(h);
    h.carsHost = new CarsHost(h); // where the game's driveHome hands to (npc/carsHost.ts)
    return { h, amy, quad };
  }
  const run = (h, seconds) => { for (let t = 0; t < seconds; t += 0.5) updateGoingHome(h, 0.5); }; // the leaving's feature (npc/goingHomeFeature.ts)

  it('sends a girl stood about on her way back to her car, held, on her way out', () => {
    const { h, amy, quad } = host();
    run(h, h.goingHome.p.againAfter + 0.5);
    expect(amy.requestDrive).toHaveBeenCalledTimes(1);
    const [car, { park }] = amy.requestDrive.mock.calls[0];
    expect(car).toBe(quad);
    expect(park.route).toEqual(leaveRoute(LAYOUT.cars.finch, LAYOUT, h.goingHome.p, 'lane')); // her car is still in the row: all of it
    expect(amy.hold).toHaveBeenCalledWith('goingHome', 'on her way home');
    expect(h.goingHome.describe({ amy: 'Amy' })).toBe('Amy: walking to her car (sent again 1x)');
  });

  it('sends her on from the next point ahead of her car, not back to the row, when her drive stopped part-way', () => {
    for (const via of ['lane', 'backLane', 'aRoad']) {
      const full = leaveRoute(LAYOUT.cars.griffin, LAYOUT, undefined, via);
      expect(leaveRoute(LAYOUT.cars.griffin, LAYOUT, undefined, via, turned(LAYOUT.cars.griffin))).toEqual(full); // still in the row: all of it
      const [a, b] = full;
      const stopped = { x: (a.x + b.x) / 2, z: a.z + 9 }; // off the drive's line half-way along its first leg, as Jess was headless
      expect(leaveRoute(LAYOUT.cars.griffin, LAYOUT, undefined, via, stopped)).toEqual(full.slice(1));
      const late = full.at(-2);
      expect(routeAhead(full, { x: late.x + 0.1, z: late.z + 0.1 }).length).toBeLessThanOrEqual(2);
    }
  });

  it('leaves a girl on her way alone', () => {
    const { h, amy } = host({ settled: false });
    run(h, 30);
    expect(amy.requestDrive).not.toHaveBeenCalled();
  });

  it('does not count her gone when her drive ends short of the lane, and does once she is away down it', () => {
    const { h, amy, quad } = host();
    h.driveHome(amy);
    const { then } = amy.requestDrive.mock.calls[0][1].park; // what her drive does when it ends, however it ends
    then('parked');
    expect(h.goingHome.girls.amy.state).toBe('going');
    expect(quad.model.visible).toBe(true);
    const away = goneBeyond(LAYOUT, h.goingHome.p);
    quad.position = { x: away.x + 1, z: away.z + 1 };
    then('parked');
    expect(h.goingHome.girls.amy.state).toBe('gone');
    expect([quad.model.visible, amy.root.visible]).toEqual([false, false]);
  });

  it('hides her and her car when the give-up counts her gone', () => {
    const { h, amy, quad } = host({ settled: false });
    run(h, h.goingHome.p.giveUpAfter + 1);
    expect([quad.model.visible, amy.root.visible]).toEqual([false, false]);
    expect(quad.engine.setIgnition).toHaveBeenCalledWith(false);
    expect(h.finishCallingIt).toHaveBeenCalledTimes(1);
  });
});
