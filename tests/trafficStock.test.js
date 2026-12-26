import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { SliceClone } from '../src/world/sliceClone.ts';
import { Traffic, visitPlaces, DEFAULT_TRAFFIC_PARAMS, TRAFFIC_PARAM_RANGES } from '../src/world/traffic.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { createRandom } from '../src/core/random.ts';
import { Kids, DEFAULT_KIDS_PARAMS } from '../src/world/kids.ts';

// #1783: the lane's bodies are built whole only behind a card; in play the stock makes copies of them a few milliseconds a frame.

let TrafficView;
let wantedBodies;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  ({ TrafficView, wantedBodies } = await import('../src/visitors/trafficView.ts'));
});
afterEach(() => vi.restoreAllMocks());

/**
 * A clock that moves on with the work: 0.05 ms for each node copied (three.js's `copy`) and a little for each reading, so a budget is spent after
 * a known amount of work, the same on any machine, and a step that ignored it would show.
 */
const workClock = () => {
  let reads = 0;
  let copied = 0;
  const copy = THREE.Object3D.prototype.copy;
  vi.spyOn(THREE.Object3D.prototype, 'copy').mockImplementation(function (source, recursive) {
    copied++;
    return copy.call(this, source, recursive);
  });
  const at = () => copied * 0.05 + reads * 0.001;
  return { now: () => (reads++, at()), get t() { return at(); } };
};

const keyOf = (b) => `${b.model}:${b.colour}:${b.reg ?? ''}`;

describe('the traffic stock (#1783)', () => {
  it('builds nothing whole in play', () => {
    const view = new TrafficView(new THREE.Scene(), () => 0, null);
    expect(view.stockUp({ whole: false, budgetMs: 4 })).toBe(true); // more to do, but not here
    expect(view.masters.size).toBe(0);
    expect(view.pool.size).toBe(0);
  });

  it('stops a step given 4 ms inside it, carries on next frame, and has every wanted body in the end', () => {
    const scene = new THREE.Scene();
    const view = new TrafficView(scene, () => 0, null);
    while (view.buildNext()); // behind the card: every master, whole
    expect(view.masters.size).toBe(wantedBodies().length);
    expect(scene.children.length).toBe(0); // masters are never in the scene
    const clock = workClock();
    let steps = 0;
    let midBody = 0;
    for (;;) {
      const from = clock.t;
      const more = view.stockUp({ whole: false, budgetMs: 4, now: clock.now });
      steps++;
      expect(clock.t - from).toBeLessThanOrEqual(4 + 0.06); // the budget, and the last node it was copying
      if (view.copying) midBody++;
      if (!more) break;
      expect(steps).toBeLessThan(2000);
    }
    expect(midBody).toBeGreaterThan(0); // a body's copy was carried over to the next frame
    for (const b of wantedBodies()) expect(view.pool.get(keyOf(b))?.length, keyOf(b)).toBe(DEFAULT_TRAFFIC_PARAMS.spares);
    expect(view.finished).toBe(true);
    // A pool emptied by takes makes the stock copy another, again in steps, and the ones taken are in the scene.
    const w = wantedBodies()[0];
    const taken = Array.from({ length: DEFAULT_TRAFFIC_PARAMS.spares }, () => view.take(w.model, w.colour, w.driver, w.reg));
    for (const body of taken) expect(scene.children).toContain(body.object);
    expect(view.pool.get(keyOf(w)).length).toBe(0);
    while (view.stockUp({ whole: false, budgetMs: 4, now: clock.now }));
    expect(view.pool.get(keyOf(w)).length).toBe(1);
  });

  it('takes a copy whole (a few ms) when two of a kind are out at once, never a new build', () => {
    const view = new TrafficView(new THREE.Scene(), () => 0, null);
    const w = wantedBodies().find((b) => b.model === 'tor');
    while (!view.masters.has(keyOf(w))) view.buildNext();
    const make = vi.spyOn(view, 'make');
    const a = view.take(w.model, w.colour, w.driver, w.reg);
    const b = view.take(w.model, w.colour, w.driver, w.reg);
    expect(make).not.toHaveBeenCalled();
    expect(a.object).not.toBe(b.object);
    expect(a.wheels.map((x) => x.object.name)).toEqual(view.masters.get(keyOf(w)).wheels.map((x) => x.object.name));
  });
});

describe('a body copied a few nodes at a time', () => {
  it('is the same model, shares its geometry and materials, and points at its own nodes', async () => {
    const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
    const { object } = buildVehicleBody('visitingCrag', 0x2f3b45, 'N481 RRD');
    const clone = new SliceClone(object);
    const clock = workClock();
    let steps = 0;
    while (!clone.step(clock.t + 1, clock.now)) steps++;
    expect(steps).toBeGreaterThan(3);
    const src = [];
    const out = [];
    object.traverse((o) => src.push(o));
    clone.copy.traverse((o) => out.push(o));
    expect(out.map((o) => `${o.type}:${o.name}`)).toEqual(src.map((o) => `${o.type}:${o.name}`));
    const mine = new Set(src);
    out.forEach((o, i) => {
      expect(mine.has(o)).toBe(false);
      expect(o.position.toArray()).toEqual(src[i].position.toArray());
      if (o.isMesh) {
        expect(o.geometry).toBe(src[i].geometry);
        expect(o.material).toBe(src[i].material);
      }
    });
    // Nothing in the copy's userData reaches back into the source's nodes; its materials are the same ones.
    const reach = (v, depth = 0) => {
      if (!v || typeof v !== 'object' || depth > 4 || v.isMaterial || v.isTexture || v.isBufferGeometry) return;
      if (v.isObject3D) return expect(mine.has(v)).toBe(false);
      for (const x of Array.isArray(v) ? v : Object.values(v)) reach(x, depth + 1);
    };
    for (const o of out) reach(o.userData);
    expect(clone.copy.userData.lensMaterial).toBe(object.userData.lensMaterial);
    // Each copy's userData is its own: what one body writes there (merged away, a door's edge) is not its master's or another copy's.
    out.forEach((o, i) => expect(o.userData).not.toBe(src[i].userData));
    const second = new SliceClone(object).finish();
    const meshes = (root) => { const m = []; root.traverse((o) => o.isMesh && m.push(o)); return m; };
    meshes(clone.copy)[0].userData.mergedAway = true;
    expect(meshes(object)[0].userData.mergedAway).toBeUndefined();
    expect(meshes(second)[0].userData.mergedAway).toBeUndefined();
    const withList = src.findIndex((o) => Object.values(o.userData).some((v) => Array.isArray(v) || v?.isVector3));
    if (withList >= 0) for (const [k, v] of Object.entries(src[withList].userData)) if (Array.isArray(v) || v?.isVector3) expect(out[withList].userData[k]).not.toBe(v);
  });
});

describe('the traffic waits for its bodies (#1783)', () => {
  const places = visitPlaces(LAYOUT);
  const P = { ...DEFAULT_TRAFFIC_PARAMS, passEvery: 5, aRoadEvery: 5, backEvery: 5, visitEvery: 5, firstVisit: 0 };
  const run = (t, seconds) => {
    for (let i = 0; i < seconds * 10; i++) t.update(0.1, { darkness: 0, blockers: [] });
  };

  it('deals nothing from its timers until its body is built, but the console still sends one', () => {
    let built = false;
    const asked = [];
    const t = new Traffic({ places, params: P, random: createRandom(5) });
    t.ready = (need) => (asked.push(need), built);
    run(t, 60);
    expect(t.vehicles.length + t.backHeld.length).toBe(0);
    expect(t.visit).toBeNull();
    expect(asked.some((n) => n.visitor)).toBe(true); // a visitor waits for her rig too
    expect(t.spawnPass()).not.toBeNull();
    expect(t.startVisit()).not.toBeNull();
    built = true;
    run(t, 60);
    expect(t.vehicles.length).toBeGreaterThan(1);
  });

  it('sends the kids out only once their bikes and riders are built', () => {
    const k = new Kids({ places, random: createRandom(3) });
    const asked = [];
    k.ready = (need) => (asked.push(need), false);
    expect(k.start(2, { waitReady: true })).toBeNull();
    expect(asked[0]).toMatchObject({ model: 'moto', kid: 0 });
    expect(k.start(2)).not.toBeNull(); // the console's, which does not wait
  });

  it('keeps the kids at home from their own timer while their bikes are unbuilt', () => {
    const k = new Kids({ places, params: { ...DEFAULT_KIDS_PARAMS, kidsEvery: 30, firstKids: 1 }, random: createRandom(3) });
    k.ready = () => false;
    for (let i = 0; i < 6000 && !k.group; i++) k.update(0.1, { darkness: 0, fine: true, watchers: [], blockers: [] });
    expect(k.group).toBeNull();
    k.ready = () => true;
    for (let i = 0; i < 6000 && !k.group; i++) k.update(0.1, { darkness: 0, fine: true, watchers: [], blockers: [] });
    expect(k.group).not.toBeNull();
  });
});

describe('the lane\'s spares made behind the card (#1827)', () => {
  /** A view with every master built and its stock made up as behind the card: paused frames, a whole thing and copies each. */
  const stocked = (params = { ...DEFAULT_TRAFFIC_PARAMS }) => {
    const view = new TrafficView(new THREE.Scene(), () => 0, null, null, () => 0, undefined, params);
    while (view.stockUp({ whole: true, budgetMs: 12 }));
    return view;
  };

  it('has a range in the traffic\'s tuning', () => {
    const [min, max, step] = TRAFFIC_PARAM_RANGES.spares;
    expect(min).toBeGreaterThanOrEqual(1);
    expect(DEFAULT_TRAFFIC_PARAMS.spares).toBeGreaterThanOrEqual(min);
    expect(DEFAULT_TRAFFIC_PARAMS.spares).toBeLessThanOrEqual(max);
    expect(step).toBe(1);
  });

  it('stocks every body to `spares` behind the card, and copies none in doing so', () => {
    for (const spares of [1, 3]) {
      const view = stocked({ ...DEFAULT_TRAFFIC_PARAMS, spares });
      expect(view.done).toBe(true);
      for (const b of wantedBodies()) expect(view.pool.get(keyOf(b))?.length, keyOf(b)).toBe(spares);
      expect(view.copiedInPlay).toBe(0);
    }
  });

  it('takes up to `spares` - 1 of a body at once leaving one idle, and the stock then has no copy to make', () => {
    const view = stocked();
    const clone = vi.spyOn(SliceClone.prototype, 'step');
    const w = wantedBodies().find((b) => b.model === 'tor');
    const out = [];
    for (let i = 0; i < DEFAULT_TRAFFIC_PARAMS.spares - 1; i++) out.push(view.take(w.model, w.colour, w.driver, w.reg));
    expect(view.pool.get(keyOf(w)).length).toBe(1);
    expect(view.stockUp({ whole: false, budgetMs: 4 })).toBe(false); // nothing to do in play
    expect(view.copying).toBeNull();
    expect(clone).not.toHaveBeenCalled();
    expect(view.copiedInPlay).toBe(0);
    for (const b of out) view.release(b);
    expect(view.pool.get(keyOf(w)).length).toBe(DEFAULT_TRAFFIC_PARAMS.spares);
  });

  it('counts the most of each body out at once, and the copies made in play when a pool runs short', () => {
    const view = stocked({ ...DEFAULT_TRAFFIC_PARAMS, spares: 1 });
    const w = wantedBodies().find((b) => b.model === 'tor');
    const a = view.take(w.model, w.colour, w.driver, w.reg); // the one spare: the pool is short now, as busy as ever seen
    expect(view.copiedInPlay).toBe(0);
    while (view.stockUp({ whole: false, budgetMs: 4 })); // so it copies another, a few milliseconds a frame, as before
    expect(view.copiedInPlay).toBe(1);
    const b = view.take(w.model, w.colour, w.driver, w.reg);
    const c = view.take(w.model, w.colour, w.driver, w.reg); // none idle: copied whole in this frame
    expect(view.copiedInPlay).toBe(2);
    expect(view.most.get(keyOf(w))).toBe(3);
    for (const body of [a, b, c]) view.release(body);
    expect(view.out.get(keyOf(w))).toBe(0);
    expect(view.most.get(keyOf(w))).toBe(3); // the mark stays
    expect(view.mostOut()[0]).toEqual([keyOf(w), 3]);
    expect(view.describeSpares()).toMatch(/1 each of \d+ bodies; most out at once 3 \(tor:.*copied in play 2$/);
  });

  it('makes more when the tuning asks for more, and throws none away when it asks for fewer', () => {
    const params = { ...DEFAULT_TRAFFIC_PARAMS, spares: 1 };
    const view = stocked(params);
    params.spares = 2;
    while (view.stockUp({ whole: true, budgetMs: 12 }));
    for (const b of wantedBodies()) expect(view.pool.get(keyOf(b))?.length).toBe(2);
    params.spares = 1;
    expect(view.stockUp({ whole: false, budgetMs: 4 })).toBe(false);
    for (const b of wantedBodies()) expect(view.pool.get(keyOf(b))?.length).toBe(2);
  });
});

describe('a copy that builds nothing (#1827)', () => {
  /** Counts geometries and materials made while `fn` runs, by the flag three.js sets in each one's constructor, as tools/builtInPlay.mjs does. */
  const made = (fn) => {
    const counts = { isBufferGeometry: 0, isMaterial: 0 };
    for (const k of Object.keys(counts)) {
      Object.defineProperty(Object.prototype, k, {
        configurable: true,
        set(v) {
          counts[k]++;
          Object.defineProperty(this, k, { value: v, writable: true, configurable: true, enumerable: true });
        },
      });
    }
    try {
      fn();
    } finally {
      for (const k of Object.keys(counts)) delete Object.prototype[k];
    }
    return counts;
  };

  it('makes no geometry or material copying a body, a sprite or a line', async () => {
    const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
    const { object } = buildVehicleBody('visitingCrag', 0x2f3b45, 'N481 RRD');
    object.add(new THREE.Sprite(new THREE.SpriteMaterial()), new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial()));
    let copy;
    expect(made(() => (copy = new SliceClone(object).finish()))).toEqual({ isBufferGeometry: 0, isMaterial: 0 });
    const kinds = (root) => { const k = []; root.traverse((o) => k.push(`${o.type}:${o.geometry?.uuid ?? ''}:${o.material?.uuid ?? ''}`)); return k; };
    expect(kinds(copy)).toEqual(kinds(object));
  });
});
