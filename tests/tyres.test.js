import { describe, it, expect } from 'vitest';
import { TyreSet, dealTyres, newTyres, BRANDS, WHEEL_NAMES, DEFAULT_TYRE_PARAMS as P } from '../src/vehicle/tyres.ts';
import { DEFAULT_TUNE_PARAMS as T } from '../src/vehicle/tuneUp.ts';
import { describeVehicle } from '../src/debug/startReport.ts';
import { createRandom, stream } from '../src/core/random.ts';
import { byId } from './helpers/newAndUsed.js';
import { Faults, applyTyreFaults } from '../src/vehicle/faults.ts';

const many = (n, f) => Array.from({ length: n }, (_, i) => f(createRandom(i + 1)));
const fresh = (set = newTyres(T.stockPsi)) => new TyreSet(set, P, T);

describe('dealing tyres', () => {
  it('keeps pressures within limits, mostly near stock, sometimes with one wheel well out', () => {
    const deals = many(500, (r) => dealTyres(r, T.stockPsi));
    for (const d of deals) for (const v of d.psi) expect(v).toBeGreaterThanOrEqual(P.minPsi);
    for (const d of deals) for (const v of d.psi) expect(v).toBeLessThanOrEqual(P.maxPsi);
    const spread = (d) => Math.max(...d.psi) - Math.min(...d.psi);
    expect(deals.filter((d) => spread(d) > 1).length).toBeGreaterThan(40);
    expect(deals.filter((d) => spread(d) < 0.8).length).toBeGreaterThan(200);
    expect(deals.some((d) => d.psi.every((v) => v !== T.stockPsi))).toBe(true);
  });

  it('mismatches the brands most of the time and wears the rear more, sometimes to bald', () => {
    const deals = many(1000, (r) => dealTyres(r, T.stockPsi));
    const matched = deals.filter((d) => d.brand.front === d.brand.rear).length;
    expect(matched).toBeGreaterThan(300);
    expect(matched).toBeLessThan(500);
    for (const d of deals) {
      expect(Object.keys(BRANDS)).toContain(d.brand.front);
      expect(Object.keys(BRANDS)).toContain(d.brand.rear);
      expect(d.tread.front).toBeGreaterThanOrEqual(P.frontTreadLow);
      expect(d.tread.rear).toBeGreaterThanOrEqual(P.baldLow);
      expect(d.tread.rear).toBeLessThanOrEqual(1);
    }
    const bald = deals.filter((d) => d.tread.rear <= P.baldHigh).length;
    expect(bald).toBeGreaterThan(150);
    expect(bald).toBeLessThan(350);
    const mean = (f) => deals.reduce((a, d) => a + f(d), 0) / deals.length;
    expect(mean((d) => d.tread.rear)).toBeLessThan(mean((d) => d.tread.front));
  });

  it('repeats for a seed', () => {
    expect(dealTyres(createRandom(5), 4)).toEqual(dealTyres(createRandom(5), 4));
  });
});

describe('grip', () => {
  it('is 1 for a new, matched set at the stock pressure on grass', () => {
    const t = fresh();
    for (let i = 0; i < 4; i++) expect(t.grip(i, 0, 0)).toBeCloseTo(1, 5);
  });

  it('is better with softer tyres, more so in mud', () => {
    const soft = fresh({ ...newTyres(), psi: [3, 3, 3, 3] });
    const hard = fresh({ ...newTyres(), psi: [5, 5, 5, 5] });
    expect(soft.grip(0, 0, 0)).toBeGreaterThan(hard.grip(0, 0, 0));
    expect(soft.grip(0, 1, 0) / hard.grip(0, 1, 0)).toBeGreaterThan(soft.grip(0, 0, 0) / hard.grip(0, 0, 0));
  });

  it('loses little on the dry and a lot in mud with a bald rear, and only on the rear', () => {
    const t = fresh({ ...newTyres(), tread: { front: 1, rear: 0.2 } });
    expect(t.grip(2, 0, 0)).toBeGreaterThan(0.8);
    expect(t.grip(2, 1, 0)).toBeLessThan(0.7);
    expect(t.grip(0, 1, 0)).toBeCloseTo(BRANDS.trackmaster.mud, 5);
  });

  it('follows the brand: the digger wins in mud and loses on grass', () => {
    const mud = fresh({ ...newTyres(), brand: { front: 'mudclaw', rear: 'roadrunner' } });
    expect(mud.grip(0, 1, 0)).toBeGreaterThan(mud.grip(2, 1, 0));
    expect(mud.grip(0, 0, 0)).toBeLessThan(mud.grip(2, 0, 0));
  });

  it('counts puddles as mud', () => {
    const t = fresh({ ...newTyres(), tread: { front: 0.3, rear: 0.3 } });
    expect(t.grip(0, 0, 1)).toBeCloseTo(t.grip(0, 1, 0), 5);
  });
});

describe('the gauge and levelling', () => {
  it('reads every wheel, and a puncture lets one down', () => {
    const t = fresh({ ...newTyres(), psi: [3.8, 4.3, 4, 4.1] });
    expect(t.reading()).toEqual([3.8, 4.3, 4, 4.1]);
    const flat = t.reading(1, 1);
    expect(flat[1]).toBeCloseTo(4.3 * (1 - P.flatDrop));
    expect(flat[0]).toBe(3.8);
    expect(t.gauge()).toBe('FL 3.8  FR 4.3  RL 4.0  RR 4.1 psi');
    expect(WHEEL_NAMES.length).toBe(4);
  });

  it('levels all four to one pressure within the limits', () => {
    const t = fresh({ ...newTyres(), psi: [3.8, 4.3, 4, 4.1] });
    t.level(4.5);
    expect(t.psi).toEqual([4.5, 4.5, 4.5, 4.5]);
    t.level(100);
    expect(t.psi.every((v) => v === P.maxPsi)).toBe(true);
  });

  it('keeps the real pressure when the puncture only shows on the gauge', () => {
    const t = fresh();
    t.reading(0, 1);
    expect(t.psi[0]).toBe(T.stockPsi);
  });
});

describe('rolling and bounce', () => {
  it('rolls easier hard and bounces more soft', () => {
    const soft = fresh({ ...newTyres(), psi: [3, 3, 3, 3] });
    const hard = fresh({ ...newTyres(), psi: [5, 5, 5, 5] });
    expect(hard.rollingFactor).toBeLessThan(soft.rollingFactor);
    expect(soft.stiffness(0)).toBeLessThan(hard.stiffness(0));
    expect(fresh().rollingFactor).toBeCloseTo(1, 5);
    expect(fresh().stiffness(2)).toBeCloseTo(1, 5);
  });
});

describe('describing them', () => {
  it('names the brands and treads, and the console block shows them', () => {
    const t = fresh({ psi: [3.8, 4.3, 4, 4.1], brand: { front: 'mudclaw', rear: 'roadrunner' }, tread: { front: 0.82, rear: 0.3 } });
    expect(t.describe()).toBe('front Mudclaw, tread 0.82; rear Roadrunner, tread 0.30');
    const text = describeVehicle({
      name: 'Red quad', idle: 1000, top: 6000, redline: 5800, roughness: 0.05, litres: 5, tap: 'off', hours: 1, odo: 1, trip: 0, pod: null, wear: 0.1, faults: [], tinker: null, lastRider: null, quirks: [], wornGear: null, hand: null, tyres: t,
    });
    expect(text).toContain('tyres:    FL 3.8  FR 4.3  RL 4.0  RR 4.1 psi; front Mudclaw, tread 0.82; rear Roadrunner, tread 0.30');
  });
});

describe('the pump', () => {
  it('pumps and bleeds one wheel by a step, within the limits', () => {
    const t = fresh();
    expect(t.pump(1, 0.5)).toBeCloseTo(4.5);
    expect(t.psi).toEqual([4, 4.5, 4, 4]);
    for (let n = 0; n < 40; n++) t.pump(2, -0.5);
    expect(t.psi[2]).toBe(P.ventMinPsi);
    for (let n = 0; n < 40; n++) t.pump(2, 0.5);
    expect(t.psi[2]).toBe(P.maxPsi);
  });

  it('lists only the real wheels, with their sides', () => {
    expect(fresh().realWheels.map((w) => [w.name, w.side])).toEqual([['FL', 1], ['FR', -1], ['RL', 1], ['RR', -1]]);
    const bike = fresh();
    bike.useLayout([{ front: true, x: 0 }, { front: false, x: 0 }, { front: false, x: 0.3, outrigger: true }, { front: false, x: -0.3, outrigger: true }]);
    expect(bike.realWheels.map((w) => w.side)).toEqual([0, 0]);
  });

  it('does nothing at or above the rim pressure and pulls towards a let-down tyre', () => {
    const t = fresh();
    expect(t.steerPull).toBe(0);
    expect(t.driveFactor).toBe(1);
    t.psi[0] = 0.5; // front left
    expect(t.steerPull).toBeGreaterThan(0);
    expect(t.driveFactor).toBeLessThan(1);
    t.psi[0] = P.rimPsi;
    expect(t.steerPull).toBe(0);
    t.psi[1] = 0.5; // front right pulls the other way, so the two cancel
    t.psi[0] = 0.5;
    expect(t.steerPull).toBeCloseTo(0);
    const rear = fresh();
    rear.psi[2] = 0.5;
    const front = fresh();
    front.psi[0] = 0.5;
    expect(rear.steerPull).toBeCloseTo(front.steerPull / 2);
  });

  it('does not touch the dealt pressures', () => {
    for (const d of many(200, (r) => dealTyres(r, T.stockPsi))) for (const v of d.psi) expect(v).toBeGreaterThanOrEqual(P.minPsi);
  });
});

// Each kind of vehicle runs its own pressures (#2183): a car 28 front and 30 rear, the tractor 20 and 14, a quad 4 all round, and every
// figure given in psi of a quad's tyre is read as a share of the quads' stock, so a car's tyre a quarter soft does what a quad's does.
describe('each kind\'s own pressures (#2183)', () => {
  const KINDS = { farm300: [4, 4], shepherd: [22, 26], clipper: [10, 14], hartley: [20, 14], yak: [15, 18], tor: [28, 30], finch: [28, 30] };
  /** A set of `spec`'s tyres as the game fits them: dealt on the quads' scale, then put on its own stock. */
  const fitted = (spec, set = newTyres(T.stockPsi)) => {
    const t = new TyreSet(set, P, T);
    t.useStock(spec.tyrePsi ?? null);
    return t;
  };
  const still = { ...P, startBias: 0, startSpread: 0, oddOneChance: 0 }; // the deal with nothing off: where it is centred

  it('deals a car about 28 psi in its fronts and 30 in its rears, the tractor about 20 and 14, a quad 4 all round', () => {
    for (const [id, [front, rear]] of Object.entries(KINDS)) {
      const t = fitted(byId[id], dealTyres(createRandom(3), T.stockPsi, still));
      expect(t.psi, id).toEqual([front, front, rear, rear]);
      const deals = many(200, (r) => fitted(byId[id], dealTyres(r, T.stockPsi)));
      const mean = (i) => deals.reduce((a, d) => a + d.psi[i], 0) / deals.length;
      expect(mean(0) / front, id).toBeCloseTo(1, 1);
      expect(mean(3) / rear, id).toBeCloseTo(1, 1);
    }
  });

  it('gives each kind its stock front and rear', () => {
    for (const [id, [front, rear]] of Object.entries(KINDS)) {
      const t = fitted(byId[id]);
      expect([t.stockOf(0), t.stockOf(1), t.stockOf(2), t.stockOf(3)], id).toEqual([front, front, rear, rear]);
      expect(t.psi, `${id} new`).toEqual([front, front, rear, rear]);
    }
  });

  it('a car\'s and the tractor\'s tyre a quarter under stock loses the grip, rolling and stiffness a quad\'s does', () => {
    const quad = fitted(byId.farm300);
    quad.level(3);
    for (const id of ['tor', 'hartley']) {
      const [front, rear] = KINDS[id];
      const t = fitted(byId[id]);
      t.psi = [front * 0.75, front * 0.75, rear * 0.75, rear * 0.75];
      for (const i of [0, 3]) {
        expect(t.grip(i), `${id} grip`).toBeCloseTo(quad.grip(i), 10);
        expect(t.grip(i, 0.6), `${id} mud grip`).toBeCloseTo(quad.grip(i, 0.6), 10);
        expect(t.stiffness(i), `${id} stiffness`).toBeCloseTo(quad.stiffness(i), 10);
      }
      expect(t.rollingFactor, `${id} rolling`).toBeCloseTo(quad.rollingFactor, 10);
      expect(quad.grip(0)).toBeGreaterThan(1); // softer grips better: the quarter is felt
      // A quarter of stock left, it squashes off the rim as a quad's does at 1 psi.
      quad.psi = [1, 1, 1, 1]; // (level stops at the least a tyre is dealt)
      t.psi = [front / 4, front / 4, rear / 4, rear / 4];
      expect(t.rimLevel(0), `${id} rim`).toBeCloseTo(quad.rimLevel(0), 10);
      expect(t.driveFactor, `${id} drag`).toBeCloseTo(quad.driveFactor, 10);
      quad.level(3);
    }
  });

  it('a quad\'s every figure is as it was before, to the decimal', () => {
    // Read off main's code before #2183, with the same sets and calls.
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((s) => fitted(byId.farm300, dealTyres(createRandom(s), T.stockPsi)).psi)).toEqual([
      [3.7, 4.1000000000000005, 4.5, 4.5], [4.1000000000000005, 4.1000000000000005, 4.3, 4.5], [3.9000000000000004, 4.2, 3.9000000000000004, 4.4],
      [4.3, 4.2, 4.1000000000000005, 4.2], [4.4, 4, 4.3, 3.9000000000000004], [5.2, 4.2, 3.8000000000000003, 4.1000000000000005],
      [3.2, 3.9000000000000004, 3.7, 3.5], [3.8000000000000003, 3.5, 3.8000000000000003, 3.7],
    ]);
    const t = fitted(byId.farm300, { psi: [3, 1.2, 4.6, 5.5], brand: { front: 'mudclaw', rear: 'roadrunner' }, tread: { front: 0.7, rear: 0.4 } });
    expect([0, 1, 2, 3].map((i) => [t.grip(i), t.grip(i, 0.5), t.grip(i, 1, 0.2)])).toEqual([
      [0.941439, 1.0553085, 1.1616], [1.0373592, 1.1960163, 1.35168], [0.9298744000000001, 0.7710724, 0.628672], [0.8777860000000002, 0.712756, 0.56848],
    ]);
    expect(t.rollingFactor).toBe(1.051);
    expect([0, 1, 2, 3].map((i) => t.stiffness(i))).toEqual([0.9299999999999999, 0.804, 1.042, 1.105]);
    expect([0, 1, 2, 3].map((i) => t.rimLevel(i))).toEqual([0, 0.4545454545454546, 0, 0]);
    expect(t.steerPull).toBe(-0.027272727272727275);
    expect(t.driveFactor).toBe(0.8863636363636364);
    expect(t.gauge(1, 0.5)).toBe('FL 3.0  FR 0.8  RL 4.6  RR 5.5 psi');
    expect([t.pump(0, 0.5), t.pump(1, -0.5), t.pump(3, 3)]).toEqual([3.5, 0.7000000000000001, 7]);
    expect([t.topUp(1), t.topUp(2)]).toEqual([3, 4.6]);
    t.level(9);
    expect(t.psi).toEqual([7, 7, 7, 7]);
    t.level(4);
    expect(t.psi).toEqual([4, 4, 4, 4]);
  });

  it('rounds another kind\'s figures to what its gauge shows: a car\'s click is 2 psi, not 3.5', () => {
    const car = fitted(byId.tor);
    expect(car.click).toBe(2);
    expect(car.gaugeStep).toBe(0.5);
    for (const d of many(100, (r) => fitted(byId.tor, dealTyres(r, T.stockPsi)))) for (const v of d.psi) expect(v * 2).toBe(Math.round(v * 2));
    expect(fitted(byId.hartley).click).toBe(2);
    expect(fitted(byId.clipper).click).toBe(1);
    expect(fitted(byId.farm300).click).toBe(T.psiStep);
  });

  it('scales the least and most, the plug\'s pump and a slow leak to another kind\'s own stock', () => {
    const quad = fitted(byId.farm300);
    const car = fitted(byId.tor);
    quad.level(9);
    car.level(9);
    expect(quad.psi).toEqual([P.maxPsi, P.maxPsi, P.maxPsi, P.maxPsi]);
    expect(car.psi).toEqual([P.maxPsi * 7, P.maxPsi * 7, P.maxPsi * 7.5, P.maxPsi * 7.5]); // 49 and 52.5: as far over its own as a quad's 7
    quad.psi = [0, 0, 0, 0];
    car.psi = [0, 0, 0, 0];
    expect([quad.topUp(0), car.topUp(0), car.topUp(3)]).toEqual([P.plugPsi, P.plugPsi * 7, P.plugPsi * 7.5]); // the plug's little pump: 21 and 22.5
    expect([quad.pump(1, -10), car.pump(1, -50)]).toEqual([P.ventMinPsi, P.ventMinPsi * 7]); // let right down at the valve
    const f = new Faults(undefined, stream(1, 'test'));
    f.begin('tyreLeak');
    f.levels.tyreLeak = 1;
    const leaky = [fitted(byId.farm300), fitted(byId.tor)];
    for (let n = 0; n < 600; n++) for (const t of leaky) applyTyreFaults(t, f, 1);
    for (const i of [0, 3]) expect(leaky[1].psi[i] / leaky[1].stockOf(i), `car wheel ${i}`).toBeCloseTo(leaky[0].psi[i] / 4, 10);
    expect(leaky[0].psi[0]).toBeLessThan(4); // it did leak
  });

  it('pumps a car\'s tyre from a quarter down to stock in about the time a quad\'s takes, a whole psi or two a stroke', () => {
    /** Strokes from a quarter down to stock, and how long they take in a quad's strokes. */
    const fill = (t, i) => {
      t.psi[i] = t.stockOf(i) * 0.75;
      let n = 0;
      while (t.psi[i] < t.stockOf(i) - 1e-6 && n < 50) {
        t.pump(i, t.stroke(i));
        n++;
      }
      return n * t.strokePace(i);
    };
    const quad = fill(fitted(byId.farm300), 0);
    expect(quad).toBe(2);
    const car = fitted(byId.tor);
    expect([car.stroke(0), car.stroke(3)]).toEqual([2, 2]); // not the 3.5 a quad's half a psi scales to
    expect(fitted(byId.farm300).strokePace(0)).toBe(1);
    for (const i of [0, 3]) expect(Math.abs(fill(fitted(byId.tor), i) - quad), `car wheel ${i}`).toBeLessThanOrEqual(0.5);
    for (const i of [0, 3]) expect(Math.abs(fill(fitted(byId.hartley), i) - quad), `tractor wheel ${i}`).toBeLessThanOrEqual(0.5);
  });
});
