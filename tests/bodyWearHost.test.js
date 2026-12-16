import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game.js';
import { FarmMarket } from '../src/farm/farmMarket.ts'; // the game's sellable is a call to it (#1890)
import { bodyWearFeature } from '../src/vehicle/bodyWearFeature.ts';
import { standInGame } from './helpers/standInGame.js';
import { BodyAge } from '../src/vehicle/bodyAge.js';
import { DEFAULT_MARKET_PARAMS } from '../src/farm/classifieds.ts';
import { DEFAULT_BODY_AGE_PARAMS as P } from '../src/vehicle/bodyAge.js';

// A stand-in vehicle and host: just what `sellable` and `showCondition` read (#123), and the body wear's feature on a stand-in game (#1890).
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
    const { units, weather, world, bodyAgeParams } = host([out, under, find]);
    const h = bodyWearFeature.setup(standInGame(bodyWearFeature, { units, weather, world, bodyAgeParams }));
    find.mud.coat.look.wear = 0.95;
    bodyWearFeature.update(h, { dt: 0.5 }); // under a second: nothing yet
    expect(out.mud.coat.look.wear).toBe(0.3);
    bodyWearFeature.update(h, { dt: 0.6 });
    expect(out.bodyAge.wear).toBeGreaterThan(0.3);
    expect(out.mud.coat.look.wear).toBe(out.bodyAge.wear);
    expect(under.bodyAge.wear).toBe(0.3);
    expect(find.mud.coat.look.wear).toBe(0.95);
  });

  it('offers less for a body that has worn, and the show judge sees the grown wear', () => {
    const u = vehicle('farm300', 0.2);
    const before = new FarmMarket(host([u]), () => 0).sellable()[0].offer.price;
    expect(Game.prototype.showCondition.call({}, u).bodyWear).toBe(0.2);
    u.bodyAge.set(0.9);
    expect(new FarmMarket(host([u]), () => 0).sellable()[0].offer.price).toBeLessThan(before);
    expect(Game.prototype.showCondition.call({}, u).bodyWear).toBe(0.9);
  });
});
