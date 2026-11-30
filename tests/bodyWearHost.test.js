import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game.js';
import { BodyAge } from '../src/vehicle/bodyAge.js';
import { DEFAULT_MARKET_PARAMS } from '../src/farm/classifieds.js';
import { DEFAULT_BODY_AGE_PARAMS as P } from '../src/vehicle/bodyAge.js';

// A stand-in vehicle and host: just what `updateBodyWear`, `sellable` and `showCondition` read (#123).
const vehicle = (id, base, extra = {}) => ({
  id,
  model: id,
  spec: { id, bodyWear: base },
  bodyAge: new BodyAge(base),
  engine: { wear: 0 },
  quad: { usage: { hours: 100 }, position: new THREE.Vector3(id === 'tz65' ? 50 : 0, 0, 0), faults: { started: {}, tyre: -1, rodWheel: -1, rimWheel: -1 } },
  mud: { coat: { look: { wear: base } }, state: { body: 0, wheels: 0 } },
  ...extra,
});
const host = (units) => ({
  units,
  weather: { rain: 1, warmth: 0 },
  world: { covered: (x) => x > 10 }, // the tz65 stands under a roof
  bodyAgeParams: P,
  stockedIds: units.map((u) => u.id),
  marketParams: DEFAULT_MARKET_PARAMS,
  villageHost: {},
  farm: { day: 3 },
  market: { sellWhyNot: () => null },
});

describe('the game reading a body worn with use (#123)', () => {
  it('draws the grown wear on the wear layer, out in the rain and not under a roof, and leaves a barn find alone', () => {
    const out = vehicle('farm300', 0.3);
    const under = vehicle('tz65', 0.3);
    const find = vehicle('rb300', 0.3, { barnFind: {} });
    const h = host([out, under, find]);
    find.mud.coat.look.wear = 0.95;
    Game.prototype.updateBodyWear.call(h, 0.5); // under a second: nothing yet
    expect(out.mud.coat.look.wear).toBe(0.3);
    Game.prototype.updateBodyWear.call(h, 0.6);
    expect(out.bodyAge.wear).toBeGreaterThan(0.3);
    expect(out.mud.coat.look.wear).toBe(out.bodyAge.wear);
    expect(under.bodyAge.wear).toBe(0.3);
    expect(find.mud.coat.look.wear).toBe(0.95);
  });

  it('offers less for a body that has worn, and the show judge sees the grown wear', () => {
    const u = vehicle('farm300', 0.2);
    const before = Game.prototype.sellable.call(host([u]))[0].offer.price;
    expect(Game.prototype.showCondition.call({}, u).bodyWear).toBe(0.2);
    u.bodyAge.set(0.9);
    expect(Game.prototype.sellable.call(host([u]))[0].offer.price).toBeLessThan(before);
    expect(Game.prototype.showCondition.call({}, u).bodyWear).toBe(0.9);
  });
});
