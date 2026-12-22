import { describe, it, expect, vi, beforeAll } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import * as THREE from 'three';
import { DEFAULT_DELIVERY_PARAMS, dealDelivery, dueText, towTrailer, bedSurface, tiltToGround, standOn, Unloading, deckPlace } from '../src/farm/delivery.ts';
import { Market, makeAd, withBought, DEFAULT_MARKET_PARAMS } from '../src/farm/classifieds.ts';
import { planDelivery, deliveryStop } from '../src/world/deliveryRoute.ts';
import { DeliveryHost } from '../src/visitors/deliveryHost.ts';
import { joinDelivered } from '../src/farm/deliveryJoin.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';
import { visitPlaces, DEFAULT_TRAFFIC_PARAMS } from '../src/world/traffic.ts';
import { LAYOUT, LORRY_PLAN, fromPlan } from '../src/world/layout.ts';
import { PLANT_TRAILER } from '../src/vehicle/plantTrailerModel.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { createRandom } from '../src/core/random.ts';

const BED = { deckY: PLANT_TRAILER.deckY, rear: PLANT_TRAILER.deckRear, front: PLANT_TRAILER.deckFront, pivot: PLANT_TRAILER.pivot };
const bruin = QUAD_SPECS.find((s) => s.id === 'bruin');
const specs = Object.fromEntries(QUAD_SPECS.map((s) => [s.id, s]));

/** A market with one Bruin bought on `day` at `hour`, its delivery dealt as the game deals it. */
function bought(day = 3, hour = 11, seed = 5) {
  const random = createRandom(seed);
  const market = new Market(DEFAULT_MARKET_PARAMS);
  market.purse = 5000;
  const ad = makeAd(random, 'bruin', bruin, 0);
  market.ads = [ad];
  const record = market.buy(ad, day, [], dealDelivery(random, hour));
  return { market, record };
}

describe('when the vehicle mover comes (#1347)', () => {
  it('deals a delivery later the same day for a vehicle bought in the morning', () => {
    for (let seed = 1; seed < 40; seed++) {
      const due = dealDelivery(createRandom(seed), 10);
      expect(due).toBeGreaterThanOrEqual(10 + DEFAULT_DELIVERY_PARAMS.soonest);
      expect(due).toBeLessThanOrEqual(DEFAULT_DELIVERY_PARAMS.lastHour);
    }
    const { market, record } = bought(3, 11);
    expect(record.due).toBeGreaterThan(11);
    expect(market.onTheWay(3)).toEqual([record]);
    expect(dueText(14.25)).toBe('about 2 this afternoon');
  });

  it('leaves one bought too late in the day for the morning', () => {
    expect(dealDelivery(() => 0, 16.5)).toBeNull();
    const { market, record } = bought(3, 17);
    expect(record.due).toBeUndefined();
    expect(market.onTheWay(3)).toEqual([]);
    expect(dueText(null)).toBe('in the morning');
  });

  it('marks it delivered when it is unloaded: it arrived today, and is not on its way or arriving again tomorrow', () => {
    const { market, record } = bought(3, 11);
    market.delivered(record, 3);
    expect(market.onTheWay(3)).toEqual([]);
    expect(market.arrivals(3)).toEqual([record]);
    expect(market.arrivals(4)).toEqual([]);
  });

  it('keeps a delivery still on its way in the farm save, and brings it the next morning', () => {
    const { market, record } = bought(3, 11);
    const saved = JSON.parse(JSON.stringify(market.toJSON())); // the day ends with the mover still on the lane
    const next = new Market(DEFAULT_MARKET_PARAMS);
    next.restore(saved);
    expect(next.bought).toHaveLength(1);
    expect(next.bought[0].due).toBe(record.due);
    expect(next.onTheWay(4)).toEqual([]); // tomorrow it is no longer on the lane...
    expect(next.arrivals(4).map((b) => b.unitId)).toEqual(['bruin']); // ...it is here in the morning
    const fleet = withBought([], next.bought, specs);
    expect(fleet.map((s) => s.unitId)).toEqual(['bruin']);
    expect(fleet[0].bodyColor).toBe(record.colour);
  });

  it('keeps one delivered in the save as delivered', () => {
    const { market, record } = bought(3, 11);
    market.delivered(record, 3);
    const next = new Market(DEFAULT_MARKET_PARAMS);
    next.restore(JSON.parse(JSON.stringify(market.toJSON())));
    expect(next.bought[0].deliveredDay).toBe(3);
    expect(next.arrivals(4)).toEqual([]); // came yesterday afternoon, so nothing new turned up this morning
  });
});

describe('the trailer and the tilt bed', () => {
  it('trails the pickup at the drawbar\'s length and turns inside its turn', () => {
    let t = { x: 0, z: -6, yaw: 0 };
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * (Math.PI / 2);
      t = towTrailer(t, { x: 8 - 8 * Math.cos(a), z: 8 * Math.sin(a) }, 3.4);
      expect(Math.hypot(8 - 8 * Math.cos(a) - t.x, 8 * Math.sin(a) - t.z)).toBeCloseTo(3.4, 6);
    }
    expect(Math.hypot(t.x - 8, t.z)).toBeLessThan(8); // inside the ball's 8 m circle
  });

  it('tips back until its tail is on the ground, and a vehicle on it stands on the deck', () => {
    const level = bedSurface(BED, 0);
    expect(level.at(0)).toBeCloseTo(BED.deckY, 6);
    const angle = tiltToGround(BED);
    const tipped = bedSurface(BED, angle);
    expect(tipped.tail.y).toBeGreaterThan(0);
    expect(tipped.tail.y).toBeLessThan(0.05);
    expect(tipped.head.y).toBeGreaterThan(BED.deckY);
    const on = standOn(level, -0.25, 0.6);
    expect(on.y).toBeCloseTo(BED.deckY, 6);
    expect(on.pitch).toBe(0);
    const behind = standOn(tipped, tipped.tail.z - 2, 0.6);
    expect(behind.y).toBe(0);
  });

  it('unstraps it, tips, rolls it down onto the yard and lets it go, then brings the bed level', () => {
    const tilt = tiltToGround(BED);
    const from = deckPlace({ rear: BED.rear, front: BED.front, winch: PLANT_TRAILER.winchZ }, 0.6, 0.29);
    const u = new Unloading({ from, to: BED.rear - 2, tilt });
    const events = [];
    for (let i = 0; i < 2000 && !u.done; i++) events.push(...u.update(0.05));
    expect(events).toEqual(['unstrapped', 'down', 'done']);
    expect(u.z).toBe(BED.rear - 2);
    expect(u.angle).toBe(0);
  });
});

describe('the mover\'s way in and out', () => {
  const places = visitPlaces(LAYOUT);
  const [cx, cz] = fromPlan(LORRY_PLAN.circle.at);
  const circle = { x: cx, z: cz, r: 8 };

  it('comes up the lane and the drive, goes round the turning circle and stops on it, and leaves by the end of the lane she came in at', () => {
    for (const from of [1, -1]) {
      const steps = planDelivery({ places, circle, from, farmSpeed: 7 });
      const events = steps.filter((s) => s.type === 'event' || s.type === 'stay').map((s) => s.event);
      expect(events).toEqual(['arrived', 'unload', 'unloaded']);
      const drives = steps.filter((s) => s.type === 'drive');
      const stop = drives[1].path.at(-1);
      expect(stop.stop).toBe(true);
      expect(Math.hypot(stop.x - cx, stop.z - cz)).toBeLessThan(LORRY_PLAN.circle.diameter / 2);
      // Round the circle: points west of its middle and on its far (south) side.
      expect(drives[1].path.some((p) => p.x < cx - 5)).toBe(true);
      expect(drives[1].path.some((p) => p.z > cz + 5)).toBe(true);
      expect(drives.at(-1).path.at(-1)).toEqual(places.route.out(from).at(-1));
    }
  });

  it('stops with the trailer and the vehicle it rolls off inside the circle kept clear', () => {
    const { stop, tail } = deliveryStop(circle);
    const r = LORRY_PLAN.circle.diameter / 2;
    expect(Math.hypot(stop.x + 2.6 - cx, stop.z - cz)).toBeLessThan(r); // the pickup's nose
    expect(Math.hypot(tail.x - 3 - cx, tail.z - cz)).toBeLessThan(r); // a vehicle rolled off 3 m behind the tail
  });
});

describe('the mover in the game (#1347)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() })); // the trailer's textures are drawn on canvases
  /** A stand-in game with one Bruin bought this morning: the host's own route, trailer and unloading run; the vehicle is a stand-in with a quad's layout. */
  function standIn() {
    const { market, record } = bought(3, 11);
    const unit = {
      id: 'bruin',
      quad: { scale: 1, groundOffset: -0.45, layout: { wheels: [{ name: 'fl', x: 0.45, z: 0.62, radius: 0.29 }, { name: 'fr', x: -0.45, z: 0.62, radius: 0.29 }, { name: 'rl', x: 0.45, z: -0.6, radius: 0.29 }, { name: 'rr', x: -0.45, z: -0.6, radius: 0.29 }] }, pinned: null, physics: { pin: () => {} } },
    };
    const g = {
      seed: 7,
      scene: new THREE.Scene(),
      world: { groundHeightAt: () => 0 },
      daylight: { hour: 12 },
      farm: { day: 3 },
      market,
      specsById: specs,
      player: { position: new THREE.Vector3(0, 0, 0) },
      hud: { toast: () => {} },
      built: [],
      joined: [],
    };
    const traffic = { places: visitPlaces(LAYOUT), params: { ...DEFAULT_TRAFFIC_PARAMS } };
    const build = (r) => (g.built.push(r), unit);
    const join = (u, r) => (g.joined.push(u), market.delivered(r, 3));
    return { g, unit, record, host: new DeliveryHost(g, traffic, { build, join }) };
  }

  it('waits for the hour dealt, brings the vehicle held on the trailer, and hands it to the farm only once it is down on the yard', () => {
    const { g, unit, record, host } = standIn();
    g.daylight.hour = record.due - 0.1;
    host.update(0.1, { blockers: [] });
    expect(host.visit).toBeNull();
    g.daylight.hour = record.due;
    host.update(0.1, { blockers: [] });
    expect(g.built).toEqual([record]);
    expect(unit.quad.pinned).not.toBeNull();
    const states = new Set();
    let joinedAt = null;
    for (let i = 0; i < 40000 && host.visit; i++) {
      host.update(0.05, { blockers: [] });
      states.add(host.state);
      if (g.joined.length && joinedAt === null) {
        joinedAt = host.state;
        expect(unit.quad.pinned).toBeNull(); // let go as it joins
        const p = host.model.worldToLocal(new THREE.Vector3(...[host.trailer.x, 0, host.trailer.z]));
        expect(p.length()).toBeLessThan(0.01);
      }
      if (!g.joined.length && host.state !== 'away') expect(unit.quad.pinned).not.toBeNull(); // on the trailer until then
    }
    expect(g.joined).toEqual([unit]);
    expect(joinedAt).toBe('unloading');
    expect([...states]).toEqual(expect.arrayContaining(['coming', 'stopped', 'unloading', 'leaving', 'away']));
    expect(host.visit).toBeNull(); // she has gone
    expect(g.market.onTheWay(3)).toEqual([]);
    expect(g.market.arrivals(3)).toEqual([record]);
  });

  it('brings it at once from the panel and the console, and says when nothing is coming', () => {
    const { g, host } = standIn();
    expect(host.bring()).toMatch(/coming up the lane with the/);
    expect(host.bring()).toMatch(/already out/);
    const empty = standIn();
    empty.g.market.bought = [];
    expect(empty.host.bring()).toMatch(/nothing bought today/);
    expect(g.built).toHaveLength(1);
  });

  it('gives up on one it cannot build, rather than trying again every frame', () => {
    const { g, record } = standIn();
    const host = new DeliveryHost(g, { places: visitPlaces(LAYOUT), params: { ...DEFAULT_TRAFFIC_PARAMS } }, { build: () => null, join: () => {} });
    g.daylight.hour = record.due;
    host.update(0.1, { blockers: [] });
    expect(host.visit).toBeNull();
    expect(g.market.onTheWay(3)).toEqual([]);
  });
});

describe('handing a delivered vehicle to the farm (#1347)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  /** A stand-in game with what joinDelivered and fitOutBig use, and a market with one bought this morning. */
  function farm(specId) {
    const { market, record } = bought(3, 11);
    record.specId = specId;
    record.unitId = specId;
    const calls = { prompt: [], saved: 0, refreshed: 0, pods: [], chains: [] };
    const model = new THREE.Group();
    for (const n of ['mudguardLeft', 'mudguardRight']) model.add(Object.assign(new THREE.Group(), { name: n }));
    const unit = { id: specId, model: specId, delivering: true, spec: { id: specId, tractor: specId === 'hartley' || undefined }, quad: { model, localToWorld: () => new THREE.Vector3() } };
    const g = {
      seed: 7,
      scene: new THREE.Scene(),
      world: { heightAt: () => 0 },
      farm: { day: 3 },
      market,
      bigs: new BigFleet(),
      girlUnits: [],
      stockedIds: ['farm300'],
      achievements: { fleet: ['farm300'] },
      chainParams: {},
      podRack: { allow: (id) => calls.pods.push(id) },
      snowChainsHost: { addWheels: (u) => calls.chains.push(u.id) },
      addUnitPrompt: (u) => calls.prompt.push(u.id),
      saveFarm: () => calls.saved++,
      refreshMarketViews: () => calls.refreshed++,
    };
    return { g, unit, record, calls };
  }

  it('puts a quad in the girls\' list with its prompt, and tells the market and the save it came today', () => {
    const { g, unit, record, calls } = farm('hornet');
    joinDelivered(g, unit, record);
    expect(unit.delivering).toBe(false);
    expect(g.girlUnits).toEqual([unit]);
    expect(g.bigs.list).toEqual([]);
    expect(calls.prompt).toEqual(['hornet']);
    expect(g.stockedIds).toEqual(['farm300', 'hornet']);
    expect(g.achievements.fleet).toEqual(['farm300', 'hornet']);
    expect(record.deliveredDay).toBe(3);
    expect(g.market.arrivals(3)).toEqual([record]);
    expect(calls.saved).toBe(1);
    expect(calls.refreshed).toBe(1);
  });

  it('gives a tractor a bigs entry fitted out as the load fits one: its wheel-arch seat, its chain and its place in the pod rack', () => {
    const { g, unit, record, calls } = farm('hartley');
    joinDelivered(g, unit, record);
    expect(g.girlUnits).toEqual([]);
    const b = g.bigs.of(unit);
    expect(b.kind).toBe('tractor');
    expect(b.mount).toBeTruthy();
    expect(b.mount.slots[1].anchor).toBeTruthy();
    expect(b.chain).toBeTruthy();
    expect(calls.pods).toEqual(['hartley']);
    expect(calls.prompt).toEqual(['hartley']);
    expect(record.deliveredDay).toBe(3);
  });
});
