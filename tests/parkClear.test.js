import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { inBay } from '../src/workshop/benchJobs.ts';
import { SETUPS } from '../src/debug/sceneSetups.ts';
import { runScene } from '../src/debug/scenes.ts';
import { createHost } from '../src/console/gameHost.ts';
import { inABay, parkClear } from '../src/debug/parkClear.ts';
import { installPlacedWatch, placedLines } from '../tools/smokePlaced.mjs';

// A vehicle put in a painted bay with another left there (#2207): `tp ursa to bench` leaves the Ursa a metre from the bay's middle, and the scenes and
// the smoke test put the Farm 300 on it, so the two were thrown apart as the bench read them. On real physics, with real quads on a flat yard.
const BAY = { x: 0, z: -30, yaw: 0.2, halfX: 1.5, halfZ: 1.1 };
const BAY2 = { x: 8, z: -22, yaw: 0, halfX: 3, halfZ: 1.9 };

function farm(at) {
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const floor = physics.createCollider(RAPIER.ColliderDesc.cuboid(80, 0.5, 80).setTranslation(0, -0.5, 0).setFriction(1));
  const restY = 0.42; // near enough to a quad's rest that it settles by a centimetre or two
  const units = Object.entries(at).map(([id, { x, z, yaw = 0, home }]) => {
    const phys = new QuadPhysics(physics, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x, y: restY, z, yaw }, 1, QUAD_LAYOUT);
    phys.applyParams();
    const quad = {
      yaw,
      spawn: { yaw: 0, ...home },
      groundOffset: -restY,
      scale: 1,
      physics: phys,
      driver: null,
      rider: null,
      get position() {
        return phys.body.translation();
      },
      placeAt(px, pz, to) {
        phys.reset(px, phys.body.translation().y, pz, to); // as the real one: the height it is at is kept
        this.yaw = to;
      },
    };
    return { id, model: id, label: id, quad, engine: { isRunning: false } };
  });
  const world = { heightAt: () => 0, floorTopAt: () => 0, inBarn: (x, z) => z < -18, terrain: { collider: floor }, layout: { yard: { x: 0, z: 0, radius: 15 }, bay: BAY, bay2: BAY2 } };
  const g = { physics, RAPIER, units, girlUnits: units.filter((u) => u.id === 'farm300'), world, bench: { open: vi.fn(), hand: {} } };
  const step = (seconds) => {
    for (let k = 0; k < seconds * 60; k++) {
      for (const u of units) {
        u.quad.physics.applyControls({ driveForce: 0, brake: 1, steer: 0, dt: 1 / 60 });
        u.quad.physics.update(1 / 60);
      }
      physics.step();
    }
  };
  step(1 / 60); // so the bodies are where they were made, as the farm's are
  return { g, units: Object.fromEntries(units.map((u) => [u.id, u])), step };
}

const where = (u) => u.quad.physics.body.translation();
const speed = (u) => Math.hypot(...Object.values(u.quad.physics.body.linvel()));
const upright = (u) => {
  const r = u.quad.physics.body.rotation();
  return 1 - 2 * (r.x * r.x + r.z * r.z);
};
const touching = (a, b) => {
  const [p, q] = [a.quad.physics, b.quad.physics];
  return p.collider.shape.intersectsShape(p.collider.translation(), p.collider.rotation(), q.collider.shape, q.collider.translation(), q.collider.rotation());
};
/** Nothing overlapping, everything level and still, and only `inIt` in the small bay. */
function expectApart(units, inIt) {
  const all = Object.values(units);
  for (const a of all) {
    expect(speed(a), `${a.id}'s speed`).toBeLessThan(0.1); // the springs' own tremble, a third of what the smoke test calls still
    expect(upright(a), `${a.id} level`).toBeGreaterThan(0.999);
    for (const b of all) if (a !== b) expect(touching(a, b), `${a.id} on ${b.id}`).toBe(false);
  }
  expect(all.filter((u) => inBay(BAY, where(u).x, where(u).z)).map((u) => u.id)).toEqual([inIt]);
}

beforeAll(() => RAPIER.init());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('parking a vehicle where another stands', () => {
  // Where `tp ursa to bench` leaves it, 1.02 m from the bay's middle and turned.
  const taken = { ursa: { x: 0.95, z: -30.35, yaw: 1.4, home: { x: 6, z: 3 } }, farm300: { x: -9, z: 2, home: { x: -9, z: 2 } } };

  it.each(['benchMenu', 'manualAmy', 'handPlug', 'tuneTyres'])('leaves one vehicle in the bay after scene %s, the other on its own place', (setup) => {
    vi.useFakeTimers(); // the scene opens the bench half a second on, which is not this test's
    const { g, units, step } = farm(taken);
    g.bench.manual = { setGuide: () => {}, debugOpen: () => {} };
    units.farm300.quad.tyres = { psi: [5, 5, 5, 5] };
    SETUPS[setup](g, () => []);
    step(2);
    expectApart(units, 'farm300');
    expect(where(units.ursa).x).toBeCloseTo(6, 1);
    expect(where(units.ursa).z).toBeCloseTo(3, 1);
  });

  it('moves it to the nearest open ground when its own place is taken, clear of everything', () => {
    const { g, units, step } = farm({ ...taken, adder: { x: 6.3, z: 3.2, home: { x: 6.3, z: 3.2 } }, hornet: { x: 0.2, z: -29.5, yaw: 0.1, home: { x: 6, z: 3 } } });
    const moved = parkClear(g, units.farm300, BAY);
    expect(moved.map((u) => u.id).sort()).toEqual(['hornet', 'ursa']);
    step(1 / 60); // the bodies where they were put, before two in one place would have shoved each other clear
    for (const a of g.units) for (const b of g.units) if (a !== b) expect(touching(a, b), `${a.id} on ${b.id}`).toBe(false);
    step(2);
    expectApart(units, 'farm300');
    for (const u of moved) expect(Math.hypot(where(u).x - 6, where(u).z - 3)).toBeLessThan(5);
    expect(where(units.adder).x).toBeCloseTo(6.3, 1);
  });

  it('moves nothing from a bay with nothing in the way, and stands a quad put down from a height at rest', () => {
    const { g, units, step } = farm({ ...taken, ursa: { x: 6, z: 3, home: { x: 6, z: 3 } } });
    units.farm300.quad.physics.reset(-9, 1.5, 2, 0); // sat up on something
    expect(parkClear(g, units.farm300, BAY)).toEqual([]);
    step(0.5);
    expectApart(units, 'farm300');
  });

  it.each(['rider', 'driver', 'passenger', 'girl sat on the back'])('moves nothing when one in the way has a %s, and the scene says so without having failed', (seat) => {
    const { g, units } = farm({ ...taken, hornet: { x: 0.2, z: -29.5, yaw: 0.1, home: { x: 6, z: 3 } } });
    if (seat === 'girl sat on the back') g.companions = [{ quad: units.ursa.quad, fsm: { is: (...s) => s.includes('seated') } }]; // which sets nothing on the quad
    else units.ursa.quad[seat] = {};
    const before = g.units.map(where);
    const out = runScene({ id: 'handPlug', lines: [], setup: 'handPlug' }, { history: [], run: () => [] }, g, { handPlug: SETUPS.handPlug });
    expect(out).toEqual(expect.arrayContaining(['the ursa is where the farm300 goes, with someone on it: get them off first']));
    expect(out.failed).toBeUndefined();
    expect(g.units.map(where)).toEqual(before);
  });

  it('says which is in the way when there is no free ground to move it to', () => {
    const { g, units } = farm(taken);
    units.ursa.quad.spawn = { x: 0, z: -30, yaw: 0 };
    g.world.layout = { ...g.world.layout, yard: { x: 0, z: -30, radius: 3 } }; // all of it in the barn
    expect(() => parkClear(g, units.farm300, BAY)).toThrow('the ursa is where the farm300 goes');
  });

  it('clears the bay for a vehicle the console puts there, as `tp ursa to bench` does, and says so', () => {
    const { g, units, step } = farm({ ursa: { x: 6, z: 3, home: { x: 6, z: 3 } }, farm300: { x: 0, z: -30, yaw: 0.2, home: { x: -9, z: 2 } } });
    const host = createHost({ ...g, companions: [], villageHost: {} });
    expect(host.put('ursa', { x: 0.95, z: -30.35 })).toMatch(/^ursa is at .*; the farm300 moved out of its way$/);
    step(2);
    expectApart(units, 'ursa');
    host.put('farm300', { x: 6, z: 3 }); // anywhere else it goes where you say, and nothing is moved for it
    expect(where(units.farm300).x).toBeCloseTo(6, 1);
    expect(inBay(BAY, where(units.ursa).x, where(units.ursa).z)).toBe(true);
  });

  it('clears the yard\'s one spot too, and stands one that a pile had pressed under the ground back at rest (#1611)', () => {
    const { g, units, step } = farm({ adder: { x: -9, z: 2, home: { x: -9, z: 2 } }, crag: { x: 9, z: 6, home: { x: 9, z: 6 } }, hornet: { x: -9, z: 8, home: { x: -9, z: 8 } } });
    const host = createHost({ ...g, companions: [], villageHost: {} });
    const { yard } = g.world.layout;
    host.put('adder', yard);
    step(1 / 60); // so its own body has left its place
    units.adder.quad.physics.reset(yard.x, -1.5, yard.z, 0); // as the pile left it
    expect(host.put('crag', yard)).toMatch(/; the adder moved out of its way$/);
    expect(host.put('hornet', yard)).toMatch(/; the crag moved out of its way$/);
    step(2);
    for (const a of g.units) {
      expect(where(a).y, a.id).toBeGreaterThan(0.3);
      for (const b of g.units) if (a !== b) expect(touching(a, b), `${a.id} on ${b.id}`).toBe(false);
    }
    expect(where(units.adder).x).toBeCloseTo(-9, 1);
  });

  it('still puts it on the yard\'s spot, and says who is there, when the one in the way has someone on it', () => {
    const { g, units } = farm({ adder: { x: -9, z: 2 }, crag: { x: 9, z: 6 } });
    const host = createHost({ ...g, companions: [], villageHost: {} });
    const { yard } = g.world.layout;
    host.put('adder', yard);
    units.adder.quad.rider = {};
    expect(host.put('crag', yard)).toMatch(/; the adder is where the crag goes, with someone on it/);
    expect(where(units.crag).x).toBeCloseTo(yard.x, 2);
  });

  it('knows both bays, turned as they are', () => {
    const layout = { bay: BAY, bay2: BAY2 };
    expect(inABay(layout, 0.95, -30.35)).toBe(true);
    expect(inABay(layout, 8, -22)).toBe(true);
    expect(inABay(layout, 0, 0)).toBe(false);
  });
});

describe("the smoke test's watch on what is put down", () => {
  it('names both vehicles and the step, failing in a bay and only saying so elsewhere', () => {
    const { g, units } = farm({ ursa: { x: 0.95, z: -30.35, yaw: 1.4 }, farm300: { x: -9, z: 2 }, adder: { x: 5, z: 5 } });
    vi.stubGlobal('window', { game: g, smokeDoing: 'scene girlbench' });
    installPlacedWatch();
    installPlacedWatch(); // a stage later: nothing watched twice
    units.farm300.quad.placeAt(BAY.x, BAY.z, BAY.yaw);
    window.smokeDoing = 'the line tp farm300 to yard';
    units.farm300.quad.placeAt(5, 5.3, 0);
    units.farm300.quad.placeAt(0.95, -31.4, 1.4); // its middle outside the paint, over the one that is in it: a bay's still
    units.farm300.quad.placeAt(-9, 2, 0);
    expect(placedLines(window.smokePlacedIn)).toEqual({
      failed: ['scene girlbench put the farm300 down overlapping the ursa in a painted bay', 'the line tp farm300 to yard put the farm300 down overlapping the ursa in a painted bay'],
      warned: ['the line tp farm300 to yard put the farm300 down overlapping the adder'],
    });
    expect(units.farm300.quad.smokePlaced).toMatchObject({ doing: 'the line tp farm300 to yard', over: [] });
  });
});
