import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { DEFAULT_DELIVERY_PARAMS } from '../src/farm/delivery.ts';
import { dealCollection, collectHold, bringPath, alongPath, Loading, WAIT_LINES } from '../src/farm/collection.ts';
import { Market, DEFAULT_MARKET_PARAMS, withoutSold, withBought, unitIdOf } from '../src/farm/classifieds.ts';
import { CollectionHost } from '../src/visitors/collectionHost.ts';
import { holdOn } from '../src/farm/collectionJoin.ts';
import { wheelSpan } from '../src/visitors/deliveryHost.ts';
import { QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { visitPlaces, DEFAULT_TRAFFIC_PARAMS } from '../src/world/traffic.ts';
import { LAYOUT, LORRY_PLAN, fromPlan } from '../src/world/layout.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { createRandom } from '../src/core/random.ts';

const regulars = QUAD_SPECS.map((s) => s.id);
const [cx, cz] = fromPlan(LORRY_PLAN.circle.at);
const circle = { x: cx, z: cz, r: 8 };
const offer = { price: 900, notes: [] };

describe('when the mover collects what you sold (#1348)', () => {
  it('deals a collection later the same day, or none after the mover\'s last hour (it goes in the morning)', () => {
    for (let seed = 1; seed < 30; seed++) {
      const due = dealCollection(createRandom(seed), 10);
      expect(due).toBeGreaterThanOrEqual(10 + DEFAULT_DELIVERY_PARAMS.soonest);
      expect(due).toBeLessThanOrEqual(DEFAULT_DELIVERY_PARAMS.lastHour);
    }
    expect(dealCollection(createRandom(1), 16.9)).toBeNull();
  });

  it('keeps a sale to collect today, refuses to sell it again, and lets it go once collected', () => {
    const m = new Market(DEFAULT_MARKET_PARAMS);
    const ctx = { onFarm: [...regulars], regulars };
    expect(m.sell('bruin', offer, ctx, 3, 14.5)).toEqual({ price: 900, due: 14.5 });
    expect(m.toCollect(3)).toEqual([{ id: 'bruin', day: 3, due: 14.5 }]);
    expect(m.sellWhyNot('bruin', ctx)).toMatch(/Already sold/);
    m.sell(regulars.find((id) => id !== 'bruin'), offer, ctx, 3, null); // after the last hour: the morning
    expect(m.toCollect(3)).toHaveLength(1);
    m.collected('bruin');
    expect(m.toCollect(3)).toEqual([]);
  });

  it('has a sold vehicle gone the next day when the farm is saved before she came for it', () => {
    const m = new Market(DEFAULT_MARKET_PARAMS);
    const ctx = { onFarm: [...regulars, 'hartley', 'bruin-2'], regulars };
    m.bought.push({ specId: 'bruin', unitId: 'bruin-2', colour: 0xaa0000, hours: 1, miles: 1, wear: 0.2, bodyWear: 0.2, price: 1000, boughtDay: 1 });
    m.sell('hartley', offer, ctx, 3, 15); // dealt with the farm
    m.sell('bruin-2', offer, ctx, 3, 16); // bought, and sold again
    const save = JSON.parse(JSON.stringify(m.toJSON())); // saved at, say, 14:00, before either collection
    const next = new Market(DEFAULT_MARKET_PARAMS);
    next.restore(save);
    const fleet = withoutSold([...QUAD_SPECS, { id: 'hartley' }], next.sold);
    expect(fleet.map((s) => s.id)).not.toContain('hartley');
    expect(next.bought.map(unitIdOf)).not.toContain('bruin-2');
    expect(withBought(fleet, next.bought, {}).map((s) => s.unitId ?? s.id)).not.toContain('bruin-2');
    expect(next.collections).toEqual([]); // nothing left to come for: the next load is the next day
  });

  it('waits for you on it first, a girl driving it, one sat on it, and it still rolling', () => {
    expect(collectHold({ youOn: true, girlOn: true })).toBe('you');
    expect(collectHold({ girlDriving: true, girlOn: true })).toBe('driving');
    expect(collectHold({ girlOn: true })).toBe('girl');
    expect(collectHold({ loadedOn: true })).toBe('loaded');
    expect(collectHold({ speed: 2 })).toBe('moving');
    expect(collectHold({})).toBeNull();
  });

  it('holds for one rolling across the ground, never for one only dropping or settling on its springs (#1911)', () => {
    const at = (velocity) => holdOn({ units: [] }, { id: 'hornet', quad: { model: new THREE.Object3D(), velocity } });
    expect(at({ x: 0, y: -0.9, z: 0 })).toBeNull(); // let go off the bed a hand's breadth up, still dropping onto its wheels
    expect(at({ x: 0.1, y: -0.9, z: 0.1 })).toBeNull();
    expect(at({ x: 0.6, y: 0, z: 0.3 })).toBe('moving');
    expect(at(undefined)).toBeNull();
  });

  it('brings it from wherever it was left to the circle\'s edge, then lines it up behind the trailer facing the ramp', () => {
    const behind = { x: cx - 4, z: cz + 8 };
    const path = bringPath({ x: cx - 60, z: cz - 30 }, behind, Math.PI / 2, circle);
    expect(path).toHaveLength(4);
    expect(Math.hypot(path[1].x - cx, path[1].z - cz)).toBeCloseTo(8, 5);
    const end = alongPath(path, 1e6);
    expect(end.done).toBe(true);
    expect(end.x).toBeCloseTo(behind.x, 5);
    expect(end.yaw).toBeCloseTo(Math.PI / 2, 5); // facing east, up the ramp
    expect(bringPath({ x: cx, z: cz }, behind, Math.PI / 2, circle)).toHaveLength(3); // already on the circle
    expect(alongPath(path, 0)).toMatchObject({ x: cx - 60, z: cz - 30, done: false });
  });

  it('measures a regular quad\'s wheels, whose layout leaves the tyre size to the shared one (it came out NaN and she never got there)', () => {
    const span = wheelSpan({ scale: 1, layout: QUAD_LAYOUT });
    expect(span).toEqual({ half: 0.62, mid: 0, radius: 0.3 });
  });

  it('tips the bed, winches it up, levels the bed and straps it, in that order', () => {
    const l = new Loading({ from: -4, to: 0.5, tilt: 0.5 });
    const events = [];
    let maxAngle = 0;
    for (let i = 0; i < 2000 && !l.done; i++) {
      events.push(...l.update(0.05));
      maxAngle = Math.max(maxAngle, l.angle);
      if (l.phase === 'winch') expect(l.angle).toBeCloseTo(0.5, 5); // winched up the tipped bed
    }
    expect(events).toEqual(['winching', 'up', 'level', 'strapped']);
    expect(maxAngle).toBeCloseTo(0.5, 5);
    expect(l.z).toBe(0.5);
    expect(l.angle).toBe(0);
  });
});

describe('the mover collecting in the game (#1348)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  /** A stand-in game with the Bruin sold this morning and parked out in the yard; `state.youOn` sits you on it. */
  function standIn() {
    const market = new Market(DEFAULT_MARKET_PARAMS);
    market.sell('bruin', offer, { onFarm: [...regulars], regulars }, 3, 14);
    const model = new THREE.Group();
    const unit = {
      id: 'bruin',
      model: 'bruin',
      label: 'Bruin',
      spec: { id: 'bruin' },
      quad: { model, scale: 1, groundOffset: -0.45, yaw: 0, velocity: { x: 0, y: 0, z: 0 }, position: new THREE.Vector3(cx - 30, 0, cz - 20), layout: { wheels: [{ name: 'fl', x: 0.45, z: 0.62, radius: 0.29 }, { name: 'fr', x: -0.45, z: 0.62, radius: 0.29 }, { name: 'rl', x: 0.45, z: -0.6, radius: 0.29 }, { name: 'rr', x: -0.45, z: -0.6, radius: 0.29 }] }, pinned: null, physics: { pin: () => {} } },
    };
    const state = { youOn: false, released: [], dropped: [], captions: [] };
    const g = {
      seed: 7,
      scene: new THREE.Scene(),
      world: { groundHeightAt: () => 0 },
      daylight: { hour: 13 },
      farm: { day: 3 },
      market,
      units: [unit],
      player: { position: new THREE.Vector3(cx, 0, cz) },
      hud: { toast: () => {}, caption: (t) => state.captions.push(t) },
    };
    const traffic = { places: visitPlaces(LAYOUT), params: { ...DEFAULT_TRAFFIC_PARAMS } };
    const host = new CollectionHost(g, traffic, {
      params: { ...DEFAULT_DELIVERY_PARAMS },
      hold: () => (state.youOn ? 'you' : null),
      ask: () => {},
      release: (u) => (state.released.push(u), u.collecting = true, {}),
      drop: (u) => state.dropped.push(u),
    });
    return { g, unit, host, state };
  }

  it('waits by the trailer with her line while you sit on it, takes it only once you are off, winches it up and drives away with it', () => {
    const { g, unit, host, state } = standIn();
    g.daylight.hour = 13.9;
    host.update(0.1, { blockers: [] });
    expect(host.visit).toBeNull(); // not before the hour dealt
    g.daylight.hour = 14;
    state.youOn = true;
    host.update(0.1, { blockers: [] });
    expect(host.visit).not.toBeNull();
    let waited = 0;
    for (let i = 0; i < 40000 && host.phase !== 'wait'; i++) host.update(0.05, { blockers: [] });
    expect(host.phase).toBe('wait');
    for (let i = 0; i < 1200; i++, waited += 0.05) host.update(0.05, { blockers: [] }); // a minute sat on it
    expect(host.phase).toBe('wait');
    expect(host.why).toBe('you');
    expect(state.released).toEqual([]);
    expect(unit.quad.pinned).toBeNull(); // still yours to ride
    expect(state.captions.length).toBeGreaterThanOrEqual(3); // every 20 s
    expect(state.captions.every((t) => WAIT_LINES.includes(t))).toBe(true);
    const pump = host.visit.driver;
    expect(pump.mode).toBe('foot'); // stood by the trailer
    state.youOn = false;
    const phases = new Set();
    for (let i = 0; i < 40000 && host.visit; i++) {
      host.update(0.05, { blockers: [] });
      phases.add(host.phase);
      if (host.phase === 'load' && host.unloading.phase === 'winch') expect(host.unloading.angle).toBeGreaterThan(0.3);
    }
    expect(state.released).toEqual([unit]);
    expect([...phases]).toEqual(expect.arrayContaining(['fetch', 'bring', 'load', 'loaded']));
    expect(state.dropped).toEqual([unit]); // gone with her down the drive
    expect(host.visit).toBeNull();
    expect(g.market.collections).toEqual([]);
    expect(state.captions.length).toBeLessThan(5); // she stopped saying it once you were off
  });

  it('comes at once from the panel and the console, one job at a time, and says when nothing is sold', () => {
    const { host } = standIn();
    expect(host.collectNow()).toMatch(/coming up the lane for the Bruin/);
    expect(host.collectNow()).toMatch(/already out/);
    const empty = standIn();
    empty.g.market.collections = [];
    expect(empty.host.collectNow()).toMatch(/nothing sold today/);
    const busy = standIn();
    busy.host.t.mover = { visit: {} }; // out with a delivery
    expect(busy.host.collectNow()).toMatch(/out with a delivery/);
  });
});
