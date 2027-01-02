import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { Traffic, DEFAULT_TRAFFIC_PARAMS, visitPlaces } from '../src/world/traffic.ts';
import { stream } from '../src/core/random.ts';
import { TrafficHost, tarmacLift } from '../src/visitors/trafficHost.ts';
import { TrafficView } from '../src/visitors/trafficView.ts';

// Back Lane's traffic as the host tells of it and sets it down, and what its timers hold to (#1019).

const net = roadNetwork(LAYOUT);
const places = visitPlaces(LAYOUT);
const quiet = { ...DEFAULT_TRAFFIC_PARAMS, passEvery: 0, visitEvery: 0, backEvery: 0, aRoadEvery: 0 };
const describeOf = (traffic) => TrafficHost.prototype.describe.call({ traffic, kids: { group: null }, lastEvent: 'nothing yet' });
const seeded = (seed) => stream(seed, 'traffic');

describe('Back Lane in the traffic\'s line (#1019)', () => {
  it('says what is on it, apart from the lane\'s, and what is waiting to come on', () => {
    const t = new Traffic({ places, params: quiet, random: seeded(4) });
    expect(describeOf(t)).toMatch(/^lane empty; Back Lane empty; A-road 0 vehicles;/);
    t.spawnBackLane('tor', 1);
    t.spawnBackLane('van', -1);
    t.spawnBackLane('utv', 1); // behind the Tor, which has only just left that end
    t.spawnPass('tractor');
    expect(describeOf(t)).toMatch(/^lane tractor; Back Lane tor, van, utv waiting to come on; A-road 0 vehicles;/);
  });

  it('says nothing of it on a farm without one', () => {
    const t = new Traffic({ places, params: quiet, random: seeded(4) });
    t.backRoad = null;
    expect(describeOf(t)).not.toContain('Back Lane');
  });
});

describe('a vehicle on Back Lane', () => {
  it('stands on the road as it is drawn, not in it', () => {
    const view = new TrafficView(new THREE.Scene(), () => 10, null, null, (x, z) => tarmacLift(net, x, z));
    const heightAt = (x, z) => {
      const body = { object: new THREE.Object3D(), spec: { offset: 0, layout: {} }, wheels: [], spun: 0, lit: 0 };
      view.place(body, { x, z, yaw: 0, speed: 0 }, 0, 0.016);
      return body.object.position.y;
    };
    for (const id of ['backLane', 'lane', 'aRoad']) {
      const road = net.road(id);
      expect(road.draw, id).toBe('mesh');
      expect(road.lift, id).toBeGreaterThan(0.04);
      const p = net.pointAt(id, road.length / 2);
      expect(heightAt(p.x, p.z) - 10, id).toBeCloseTo(road.lift, 6);
    }
    const p = net.pointAt('backLane', net.road('backLane').length / 2);
    expect(heightAt(p.x + p.tz * 30, p.z - p.tx * 30)).toBeCloseTo(10, 6); // and off it, on the ground
  });
});

describe('the caps on what is out at once', () => {
  it('never has more than three on Back Lane, held ones counted, and three there do not stop the lane\'s', () => {
    const t = new Traffic({ places, params: { ...quiet, backEvery: 1, passEvery: 1 }, random: seeded(11) });
    let most = 0;
    let lane = 0;
    for (let i = 0; i < 6000; i++) {
      t.update(0.1, { darkness: 0, blockers: [] });
      const back = t.backAll.length + t.backHeld.length;
      most = Math.max(most, back);
      const passing = t.vehicles.filter((v) => !v.backLane && !v.aRoad).length;
      if (back === 3) lane = Math.max(lane, passing);
      expect(back).toBeLessThanOrEqual(3);
      expect(passing).toBeLessThanOrEqual(3);
    }
    expect(most).toBe(3);
    expect(lane).toBe(3);
  });
});

describe('a seed\'s first visit', () => {
  /** As it was dealt before Back Lane came (#686, feffe283a^): the first vehicle on the lane, then the first visitor. */
  const before = (seed) => {
    const random = seeded(seed);
    const exponential = (mean) => -Math.log(1 - random() * 0.999) * mean;
    const { passEvery, firstVisit, visitEvery } = DEFAULT_TRAFFIC_PARAMS;
    return { nextPass: exponential(passEvery) * 0.5, nextVisit: firstVisit + exponential(visitEvery * 0.5) };
  };

  it('is when it was before there was a Back Lane, with one or without', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const t = new Traffic({ places, random: seeded(seed) });
      expect({ nextPass: t.nextPass, nextVisit: t.nextVisit }, `seed ${seed}`).toEqual(before(seed));
    }
  });

  it('draws for Back Lane last, and only where there is one', () => {
    let draws = 0;
    const counted = () => (draws++, 0.5);
    const t = new Traffic({ places, params: quiet, random: counted });
    expect(t.nextBack).toBeGreaterThan(0);
    const all = draws;
    draws = 0;
    const none = new Traffic({ places: { ...places, lanes: { road: (id) => (id === 'backLane' ? null : net.road(id)) } }, params: { ...quiet, backEvery: 1 }, random: counted });
    expect(draws).toBe(all - 1);
    expect(none.nextVisit).toBe(t.nextVisit);
    for (let i = 0; i < 100; i++) none.update(1, { darkness: 0, blockers: [] });
    expect(none.backAll).toEqual([]);
  });
});
