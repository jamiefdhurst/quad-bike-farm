import { describe, it, expect } from 'vitest';
import { MoverWatchHost } from '../src/npc/moverWatchHost.ts';
import { MoverWatch, distanceToPath, watchSpot, DEFAULT_MOVER_WATCH_PARAMS } from '../src/npc/moverWatch.ts';
import { bringPath } from '../src/farm/collection.ts';
import { deliveryStop, RIG } from '../src/world/deliveryRoute.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

// A stand-in game (as tests/villageHost.test.js does): the mover's two hosts, two girls and what the watch host reads of them.
function girl(id, { free = true, at = { x: 0, z: 0 }, ridden = 0, owner = false } = {}) {
  const said = [];
  const holds = new Map();
  let state = 'idle';
  return {
    character: { id },
    name: id,
    root: { position: { ...at } },
    params: { moverWatchWeight: 1, moverDoubt: 0 },
    opinion: { seconds: (unitId, kind) => (kind === 'hill' ? ridden : 0) },
    owner,
    said,
    holds,
    availability: () => ({ free: free && !holds.size }),
    hold: (k, why) => holds.set(k, why),
    release: (k) => holds.delete(k),
    walkTo(point) {
      state = 'walking';
      this.target = point;
    },
    arrive() {
      this.root.position.x = this.target.x;
      this.root.position.z = this.target.z;
      state = 'idle';
    },
    fsm: { is: (...s) => s.includes(state) },
    voice: { say: (key) => said.push(key) },
  };
}

function game({ girls, mover = {}, collector = {} }) {
  const circle = { x: 0, z: 0, r: 8 };
  const stop = deliveryStop(circle).stop;
  const trailer = { x: stop.x - RIG.ball - RIG.drawbar, z: stop.z, yaw: Math.PI / 2 };
  const marketSaid = [];
  return {
    companions: girls,
    world: { heightAt: () => 0 },
    ownership: { ownerOf: (id) => girls.find((g) => g.owner)?.character.id ?? null },
    marketTalk: { said: (s) => marketSaid.push(s) },
    marketSaid,
    trafficHost: {
      mover: { visit: null, record: null, state: 'away', unit: null, trailer, circle, ...mover },
      collector: { visit: null, job: null, phase: null, unit: null, trailer, circle, path: null, ...collector },
    },
  };
}

const unit = { id: 'bruin', spec: {} };

describe('the girls watching the mover in the game (#1349)', () => {
  it('reads a delivery stopped or unloading as arriving, a collection fetching, bringing or loading as leaving, and nothing else', () => {
    const g = game({ girls: [girl('amy')] });
    const host = new MoverWatchHost(g, new MoverWatch(undefined, luck));
    const m = g.trafficHost.mover;
    const c = g.trafficHost.collector;
    expect(host.work()).toBe(null);
    Object.assign(m, { visit: {}, record: { specId: 'bruin' }, unit });
    for (const state of ['stopped', 'unloading']) expect(host.work({ ...(m.state = state) })?.arriving).toBe(true);
    for (const state of ['coming', 'leaving']) expect(host.work({ ...(m.state = state) })).toBe(null);
    Object.assign(m, { visit: null });
    Object.assign(c, { visit: {}, job: { id: 'bruin' }, unit });
    for (const phase of ['fetch', 'bring', 'load']) expect(host.work({ ...(c.phase = phase) })?.arriving).toBe(false);
    for (const phase of ['wait', 'loaded', null]) expect(host.work({ ...(c.phase = phase) })).toBe(null);
  });

  it('brings a free girl in the yard over, not a busy one, and she says a line about the new one', () => {
    const amy = girl('amy', { at: { x: 5, z: 5 } });
    const jess = girl('jess', { free: false, at: { x: 5, z: 5 } });
    const g = game({ girls: [amy, jess], mover: { visit: {}, record: { specId: 'bruin' }, state: 'unloading', unit } });
    const host = new MoverWatchHost(g, new MoverWatch(undefined, () => 0.99));
    const offers = host.offers();
    expect(offers.map((o) => o.girl)).toEqual(['amy']);
    host.take(offers[0]);
    expect(amy.holds.has('moverWatch')).toBe(true);
    host.update();
    expect(amy.said).toEqual([]);
    amy.arrive();
    host.update();
    expect(amy.said).toEqual(['moverNew']);
    expect(g.marketSaid).toEqual(['moneyArrived']); // no "it has turned up" on top of hers
    g.trafficHost.mover.state = 'leaving';
    host.update();
    expect(amy.holds.size).toBe(0);
  });

  it('is fond of one going that was hers or that she rode a minute or more, and glad to see the back of the rest', () => {
    const lineOf = (opts) => {
      const amy = girl('amy', opts);
      const g = game({ girls: [amy], collector: { visit: {}, job: { id: 'bruin' }, phase: 'load', unit } });
      const host = new MoverWatchHost(g, new MoverWatch(undefined, luck));
      host.take({ girl: 'amy' });
      amy.arrive();
      host.update();
      return amy.said[0];
    };
    expect(lineOf({ owner: true })).toBe('moverFond');
    expect(lineOf({ ridden: DEFAULT_MOVER_WATCH_PARAMS.fondAfter })).toBe('moverFond');
    expect(lineOf({ ridden: DEFAULT_MOVER_WATCH_PARAMS.fondAfter - 1 })).toBe('moverGlad');
  });

  it('stands her clear of the way a sold vehicle is brought round to the tail', () => {
    const circle = { x: 0, z: 0, r: 8 };
    const { stop, pump } = deliveryStop(circle);
    const trailer = { x: stop.x - RIG.ball - RIG.drawbar, z: stop.z, yaw: Math.PI / 2 };
    const behind = { x: trailer.x - 4.5, z: trailer.z };
    const p = DEFAULT_MOVER_WATCH_PARAMS;
    for (const from of [{ x: 60, z: -20 }, { x: 40, z: 0 }, { x: -30, z: 10 }, { x: 0, z: -40 }, { x: 0, z: 0 }]) {
      const path = bringPath(from, behind, trailer.yaw, circle);
      for (const index of [0, 1]) expect(distanceToPath(watchSpot(trailer, pump, index, p, path), path)).toBeGreaterThanOrEqual(p.clearOfPath);
    }
  });
});
