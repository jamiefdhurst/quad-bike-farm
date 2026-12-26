import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { SnowChains, DEFAULT_SNOW_CHAIN_PARAMS as P, coldFactor, chainWheels } from '../src/vehicle/snowChains.ts';
import { surfaceFeel, DEFAULT_SURFACE_PARAMS as S } from '../src/world/surfaces.ts';
import { TyreSet } from '../src/vehicle/tyres.ts';
import { TOR_LAYOUT, CRAG_LAYOUT } from '../src/vehicle/cabModel.ts';
import { buildCabModel } from '../src/vehicle/cabBuild.ts';
import { addSnowChains, setSnowChains, snowChainTarget, CHAIN_BAG_SPOTS } from '../src/vehicle/snowChainsModel.ts';
import { fakeCanvas, triangles } from './helpers/vehicleModels.js';
import { TRIANGLE_BUDGETS } from '../src/vehicle/detail/budgets.ts';

// Snow chains for the Tor and the Crag (#142): fitting at a wheel, slower when cold; grip in snow and off it; wear only off the snow; the look.

describe('snow chains and the ground', () => {
  const grip = (snow, chains, tarmac = 0) => surfaceFeel(S, tarmac, 0, 0, snow, 0, 0, chains).grip;

  it('grip much closer to bare ground under full snow than a bare tyre does', () => {
    const bare = grip(0, 0);
    expect(grip(1, 0)).toBeCloseTo(S.snowGrip * bare, 5);
    expect(grip(1, 1)).toBeGreaterThan(grip(1, 0) + 0.25);
    expect(grip(1, 1) / bare).toBeGreaterThan(0.9);
  });

  it('grip a little less on tarmac and on bare ground than no chain does', () => {
    expect(grip(0, 1, 1)).toBeLessThan(grip(0, 0, 1));
    expect(grip(0, 1, 1)).toBeGreaterThan(0.8 * grip(0, 0, 1));
    expect(grip(0, 1)).toBeLessThan(grip(0, 0));
  });

  it('give a worn set less of its gain in snow', () => {
    const c = new SnowChains(true);
    c.fit(0);
    const fresh = grip(1, c.share(0));
    c.wear[0] = 1;
    expect(c.share(0)).toBeCloseTo(P.wornGain, 5);
    expect(grip(1, c.share(0))).toBeLessThan(fresh);
    expect(grip(1, c.share(0))).toBeGreaterThan(grip(1, 0));
    expect(c.share(1)).toBe(0); // no chain on that wheel
  });
});

describe('fitting and taking off a chain', () => {
  it('takes its time with warm hands, and the job flips the wheel when it is done', () => {
    const c = new SnowChains(true);
    let r;
    let t = 0;
    while ((r = c.work(2, 0.1, 10)) === true) t += 0.1;
    expect(r).toBe('done');
    expect(t).toBeGreaterThan(P.fitSeconds - 0.3);
    expect(t).toBeLessThan(P.fitSeconds + 0.2);
    expect(c.fitted).toEqual([false, false, true, false]);
    t = 0;
    while (c.work(2, 0.1, 10) === true) t += 0.1;
    expect(t).toBeLessThan(P.offSeconds + 0.2);
    expect(c.fitted[2]).toBe(false);
  });

  it('is slower with cold hands, down to the slowest at the cold end', () => {
    expect(coldFactor(10)).toBe(1);
    expect(coldFactor(P.coldFrom)).toBe(1);
    expect(coldFactor(P.coldAt)).toBeCloseTo(P.coldSlow, 5);
    expect(coldFactor(-20)).toBeCloseTo(P.coldSlow, 5);
    expect(coldFactor((P.coldFrom + P.coldAt) / 2)).toBeCloseTo(1 + (P.coldSlow - 1) / 2, 5);
    const c = new SnowChains(true);
    expect(c.jobSeconds(0, -4)).toBeCloseTo(P.fitSeconds * P.coldSlow, 5);
  });

  it('loses a half-done job when the vehicle moves off, and does nothing on a vehicle that can\'t have them', () => {
    const c = new SnowChains(true);
    c.work(0, 5, 10);
    expect(c.progress[0]).toBeGreaterThan(0.3);
    c.drop();
    expect(c.progress[0]).toBe(0);
    const no = new SnowChains(false);
    expect(no.work(0, 100, 10)).toBe(false);
    expect(no.fit(0)).toBe(false);
    expect(no.capture()).toBe(null);
  });

  it('names the wheels that have one on', () => {
    const c = new SnowChains(true);
    expect(chainWheels(c)).toBe('none');
    c.fit(0);
    c.fit(3);
    expect(chainWheels(c)).toBe('front left, rear right');
    c.setAll(true);
    expect(chainWheels(c)).toBe('all four');
    expect(c.inBag).toBe(0);
  });
});

describe('wear', () => {
  it('wears a chain only while driven off the snow, and the tyre under it faster there', () => {
    const c = new SnowChains(true);
    c.fit(0);
    expect(c.roll(0, 1000, 1)).toBe(1); // on the snow
    expect(c.wear[0]).toBe(0);
    expect(c.roll(0, 1000, 0)).toBe(P.tyreWear); // on the road
    expect(c.wear[0]).toBeCloseTo(1000 * P.wearPerMetre, 8);
    expect(c.roll(1, 1000, 0)).toBe(1); // no chain on that wheel: nothing to wear
    expect(c.wear[1]).toBe(0);
  });

  it('wears the tyre as rolling further with a chain on off the snow, and as far as it rolled on the snow or without one', () => {
    const c = new SnowChains(true);
    c.fit(0);
    expect(c.tyreMetres(0, 10, 0)).toBeCloseTo(10 * P.tyreWear, 8);
    expect(c.tyreMetres(0, 10, 1)).toBe(10);
    expect(c.tyreMetres(1, 10, 0)).toBe(10);
    expect(new SnowChains(false).tyreMetres(0, 10, 0)).toBe(10);
  });

  it('takes the tread off a chained tyre faster than a bare one on the road', () => {
    const bare = new TyreSet();
    const chained = new TyreSet();
    const c = new SnowChains(true);
    c.fit(0);
    for (let k = 0; k < 100; k++) {
      bare.wearWheel(0, { metres: 10, tarmac: 1 });
      chained.wearWheel(0, { metres: 10 * c.roll(0, 10, 0), tarmac: 1 });
    }
    expect(1 - chained.tread.front).toBeCloseTo((1 - bare.tread.front) * P.tyreWear, 6);
  });

  it('keeps which are on and how worn each is, and makes them new with "Put it right"', () => {
    const c = new SnowChains(true);
    c.fit(1);
    c.wear[1] = 0.4;
    const d = new SnowChains(true);
    d.restore(JSON.parse(JSON.stringify(c.capture())));
    expect(d.fitted).toEqual([false, true, false, false]);
    expect(d.wear[1]).toBeCloseTo(0.4);
    d.restore({ fitted: ['yes', 1], wear: [NaN, 7] }); // junk loads as none on, and in range
    expect(d.fitted.slice(0, 2)).toEqual([false, false]);
    expect(d.wear.slice(0, 2)).toEqual([0, 1]);
    d.renew();
    expect(d.wear).toEqual([0, 0, 0, 0]);
  });
});

describe('the look', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  for (const variant of ['tor', 'crag']) {
    it(`puts a hidden chain in each of the ${variant}'s wheels, with the hook and tensioner on the outer side, and the bag in the back`, () => {
      const model = buildCabModel({ variant });
      expect(addSnowChains(model)).toBeTruthy();
      const { chains, bag } = model.userData.snowChains;
      expect(chains.length).toBe(4);
      for (const [i, name] of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].entries()) {
        const wheel = model.getObjectByName(name);
        const chain = chains[i];
        expect(chain.parent.name).toBe('spin'); // it turns with the tyre
        expect(chain.visible).toBe(false);
        // A ladder: eight cross chains and two side chains, hundreds of links.
        const links = chain.children.filter((c) => c.isMesh && !c.name); // the hook and the tensioner are named
        expect(links.length).toBe(10);
        const tris = links.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0);
        expect(tris).toBeGreaterThan(3000);
        // The hook and the tensioner stand on the outer side of the tyre.
        const side = Math.sign((variant === 'crag' ? CRAG_LAYOUT : TOR_LAYOUT).wheels[i].x);
        for (const part of ['chainHook', 'chainTensioner']) expect(Math.sign(chain.getObjectByName(part).position.x)).toBe(side);
        expect(snowChainTarget(model, i).parent).toBe(wheel);
      }
      // The cross chains stand off the tread in the middle (the slack) and never sink into the tyre.
      const box = new THREE.Box3().setFromObject(chains[0].children[0]);
      expect(Math.max(box.max.y, -box.min.y, box.max.z, -box.min.z)).toBeGreaterThan(0.38);
      const spot = CHAIN_BAG_SPOTS[variant];
      expect(bag.position.x).toBeCloseTo(spot.x);
      expect(bag.position.y).toBeLessThan(spot.y + 0.09); // lying on it, a little sunk in
      // It lies on what is under it, in the body's frame: a ray down through each end of it meets the hump or the wheel box at its foot.
      expect(bag.parent.name).toBe('bodyRoot');
      model.updateMatrixWorld(true);
      const body = model.getObjectByName('bodyRoot');
      const under = [];
      body.traverse((o) => o.isMesh && !bag.getObjectById(o.id) && o.material.visible !== false && under.push(o));
      for (const dz of [-0.15, 0, 0.15]) {
        const from = body.localToWorld(new THREE.Vector3(spot.x, spot.y + 0.5, spot.z + dz));
        const hit = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0)).intersectObjects(under, false)[0];
        expect(hit, `nothing under the bag at ${dz}`).toBeTruthy();
        expect(body.worldToLocal(hit.point.clone()).y).toBeCloseTo(spot.y, 1);
      }
    });
  }

  it('shows the chains that are on, and the bag goes flat as the sets come out', () => {
    const model = buildCabModel({ variant: 'tor' });
    addSnowChains(model);
    const c = new SnowChains(true);
    setSnowChains(model, c);
    const body = model.userData.snowChains.bag.children[0];
    const full = body.scale.y;
    c.fit(0);
    c.fit(3);
    setSnowChains(model, c);
    expect(model.userData.snowChains.chains.map((g) => g.visible)).toEqual([true, false, false, true]);
    expect(body.scale.y).toBeLessThan(full);
    c.setAll(true);
    setSnowChains(model, c);
    expect(body.scale.y).toBeLessThan(0.4);
  });

  it('is only for the Tor and the Crag', () => {
    expect(addSnowChains(new THREE.Group())).toBe(null);
  });

  it('keeps the Tor and the Crag inside their triangle budget with all four on', () => {
    for (const variant of ['tor', 'crag']) {
      const model = buildCabModel({ variant });
      addSnowChains(model);
      if (variant === 'crag') model.getObjectByName('engineBay').removeFromParent(); // not drawn with the bonnet shut, as it is to drive; with the bonnet up as well it is about 13,000 over (#2329)
      expect(triangles(model)).toBeLessThan(TRIANGLE_BUDGETS.big);
    }
  });
});
