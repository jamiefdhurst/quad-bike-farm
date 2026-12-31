import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { BUDGETS, BUILT_IN_SPOTS, VIEW_SPOTS, VIEW_DISTANCES, KNOWN_OVER, MEASURE_ARGS, SPOTS, check, measureInPage, room, summary } from '../tools/frameBudget.mjs';
import * as THREE from 'three';
import { loadCompanionGltf } from './helpers/girlModels.js';
import { createRandom } from '../src/core/random.ts';
import { LAYOUT } from '../src/world/layout.ts';

const under = () => Object.fromEntries(Object.keys(BUDGETS).map((s) => [s, { calls: BUDGETS[s].calls - 10, triangles: BUDGETS[s].triangles - 1000 }]));

describe('the frame budget', () => {
  it('passes when every spot is under', () => {
    const r = check(under());
    expect(r.failures).toEqual([]);
    expect(r.missing).toEqual([]);
    expect(r.rows).toHaveLength(SPOTS.length + 1); // the spots and the movers
  });

  it('fails a spot over on calls or on triangles, naming it', () => {
    const m = under();
    m.yard = { calls: BUDGETS.yard.calls * 1.02, triangles: 0 };
    m.wood = { calls: 0, triangles: BUDGETS.wood.triangles * 1.02 };
    const r = check(m);
    expect(r.failures).toHaveLength(2);
    expect(r.failures[0]).toContain('yard');
    expect(r.failures[1]).toContain('wood');
  });

  it('says a spot is over but passes it within the noise of the count, as the village was on a branch that did not touch the game', () => {
    const budgets = { village: { calls: 940, triangles: 2.6e6 } };
    const r = check({ village: { calls: 907, triangles: 2601925 } }, budgets, []);
    expect(r.failures).toEqual([]);
    expect(r.rows[0]).toMatchObject({ within: true, over: ['2601925 triangles > 2600000'] });
    expect(summary({ village: { calls: 907, triangles: 2601925 } }, null, budgets, [])).toContain('over, within the noise');
    expect(check({ village: { calls: 907, triangles: 2.6e6 * 1.011 } }, budgets, []).failures).toHaveLength(1);
    expect(check({ village: { calls: 960, triangles: 2601925 } }, budgets, []).failures).toHaveLength(1);
  });

  it('reports a known overrun without failing on it', () => {
    const m = under();
    m.spawn = { calls: BUDGETS.spawn.calls * 2, triangles: 0 };
    const r = check(m, BUDGETS, ['spawn']);
    expect(r.failures).toEqual([]);
    expect(r.rows.find((x) => x.spot === 'spawn')).toMatchObject({ known: true });
    expect(r.rows.find((x) => x.spot === 'spawn').over).toHaveLength(1);
  });

  it('fails a known overrun once it is struck from the list', () => {
    const m = under();
    m.spawn = { calls: BUDGETS.spawn.calls * 2, triangles: 0 };
    expect(check(m, BUDGETS, []).failures).toHaveLength(1);
  });

  it('lists a spot that was not measured', () => {
    const m = under();
    delete m.village;
    expect(check(m).missing).toEqual(['village']);
  });

  it('keeps spawn at the budget it was given once the ruts and the loose things\' shadows stopped drawing for nothing (#1765): about 8% over 311 calls', () => {
    expect(BUDGETS.spawn).toEqual({ calls: 340, triangles: 2.03e6 });
  });

  it('has a budget for what is left out of the spots, which is not a spot to stand at (#597)', () => {
    expect(BUDGETS.movers.calls).toBeGreaterThan(0);
    expect(BUDGETS.movers.triangles).toBeGreaterThan(0);
    expect(SPOTS).not.toContain('movers');
  });

  it('fails the movers over their budget, as a spot is', () => {
    const m = under();
    m.movers = { calls: BUDGETS.movers.calls * 1.02, triangles: 0 };
    const r = check(m);
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toContain('movers');
  });

  it('lists the movers in the summary', () => {
    expect(summary(under())).toContain('| movers |');
  });

  it('only knows overruns for spots that have a budget', () => {
    for (const k of KNOWN_OVER) expect(BUDGETS[k]).toBeDefined();
  });

  it('prints each spot with the change from main', () => {
    const m = under();
    const main = { ...under(), yard: { calls: m.yard.calls - 100, triangles: m.yard.triangles } };
    const text = summary(m, main);
    expect(text).toContain('| yard |');
    expect(text).toContain('(+100)');
    expect(text).toContain('(same)');
    expect(text).not.toContain('No numbers from main');
  });

  it('shows the room left under each budget (#1899)', () => {
    const r = { calls: 900, triangles: 1.8e6, budget: { calls: 1000, triangles: 2e6 } };
    expect(room(r)).toBe('100 calls (10%), 0.20M (10%)');
    expect(room({ ...r, calls: 1100 })).toBe('-100 calls (-10%), 0.20M (10%)');
    expect(summary(under())).toContain('| Room left |');
  });

  it('says so without main\'s numbers, and flags what is over', () => {
    const m = under();
    m.hilltop = { calls: 1e5, triangles: 1 };
    const text = summary(m);
    expect(text).toContain('No numbers from main');
    expect(text).toContain('Over budget: hilltop');
  });
});

describe('counting the draws (#597)', () => {
  afterEach(() => vi.unstubAllGlobals());

  // A stand-in page: a scene whose renderer counts one call for each thing still attached to it, so what is taken out while it counts shows in the number.
  const node = (name, extra = {}) => {
    const o = { name, visible: true, parent: null, children: [], isMesh: true, geometry: { groups: [], attributes: { position: { count: 3 } } }, material: {}, ...extra };
    o.add = (c) => { c.parent?.remove(c); c.parent = o; o.children.push(c); };
    o.remove = (c) => { o.children = o.children.filter((x) => x !== c); c.parent = null; };
    return o;
  };

  const standIn = ({ pool = [], stock = 0, onFrame = () => {} } = {}) => {
    const scene = node('scene', { isMesh: false });
    const flock = node('flock');
    const wall = node('wall');
    // The dog sets its own `visible` every frame, so hiding it would not hold.
    const dog = node('dog', { visible: true });
    const halo = node('headlightHalo', { isSprite: true, isMesh: false });
    const lamp = node('lamp');
    lamp.add(halo);
    const girl = { root: node('girl') };
    const bus = node('bus');
    scene.add(flock);
    scene.add(wall);
    scene.add(dog);
    scene.add(lamp);
    scene.add(girl.root);
    scene.add(bus);
    const attached = (o) => { for (let p = o; p; p = p.parent) if (p === scene) return true; return false; };
    const all = [flock, wall, dog, halo, lamp, girl.root, bus];
    const trafficUpdate = () => {};
    const info = { autoReset: true, render: { frame: 0, calls: 0, triangles: 0 }, reset() { this.render.calls = 0; this.render.triangles = 0; } };
    const seen = [];
    const calls = { dressed: 0, baked: 0, stocked: 0, fresh: [], tileBudgets: [] };
    let toStock = stock;
    const g = {
      renderer: { info },
      camera: { position: {} },
      scene: { children: scene.children, remove: (o) => scene.remove(o), add: (o) => scene.add(o), traverse: (f) => all.forEach(f) },
      companions: [girl],
      units: [],
      pendingLooks: [1, 2],
      dressFinds() { calls.dressed++; this.pendingLooks.shift(); },
      bakeWear() { calls.baked++; },
      daylight: { p: { clockRate: 1 } },
      world: {
        farDetail: { update(p, dt, now, fresh) { calls.fresh.push(fresh); }, viewHeight: 0 },
        terrain: { tileSet: { update(x, z, budgetMs) { calls.tileBudgets.push(budgetMs); } } },
        sky: { fit: { ready: true } },
        layout: { yard: { x: 0, z: 0 } },
        groundHeightAt: () => 0,
      },
      trafficHost: {
        view: {
          update: trafficUpdate,
          shown: new Map([['v', { object: bus }]]),
          kidBikes: new Map(),
          rigs: {},
          kidRigs: [],
          parcels: [],
          pool: new Map(Array.isArray(pool[0]) ? pool.map((p, i) => [`k${i}`, p]) : [['a', pool]]), // one kind, or a list of kinds each with its idle bodies
          stockUp: () => { calls.stocked++; return toStock-- > 0; },
        },
      },
      player: { isRiding: false, position: { x: 0, y: 0, z: 0 }, moveTo() {}, yaw: 0, pitch: 0 },
      frameStats: { summary: () => ({ ms: 1, worstMs: 2 }), since: () => ({}) },
      guard: { slowest: () => [] },
      frameBreakdown: { summary: () => [] },
    };
    // The scene's children are the real list, for the game's own look-ups.
    g.scene.children = scene.children;
    Object.defineProperty(g.scene, 'children', { get: () => scene.children });
    vi.stubGlobal('window', { game: g });
    vi.stubGlobal('performance', { now: () => 0 });
    vi.stubGlobal('requestAnimationFrame', (f) => {
      onFrame(g, scene);
      dog.visible = true;
      info.render.frame++;
      info.render.calls += all.filter((o) => o.isMesh && attached(o)).length;
      seen.push({ clock: g.daylight.p.clockRate, fit: g.world.sky.fit.ready, update: g.trafficHost.view.update });
      queueMicrotask(f);
    });
    return { g, scene, all, seen, trafficUpdate, calls, dog, bus, girl, halo, lamp };
  };

  const args = { ...MEASURE_ARGS, spots: ['yard'], headings: [0], frames: 1, movers: false };

  it('counts without what moves, with the clock stopped and the shadow window snapped, and puts it all back', async () => {
    const { g, all, scene, trafficUpdate, halo, lamp } = standIn();
    const r = await measureInPage(args);
    expect(r.spots.yard.calls).toBe(2); // the wall and the lamp: the flock, the dog, the girl, the bus and the lamp's halo are out of the count
    expect(all.filter((o) => o !== halo).every((o) => o.parent === scene || o.parent === null || o.parent === lamp)).toBe(true);
    expect(all.every((o) => o.parent !== null)).toBe(true);
    expect(halo.parent).toBe(lamp);
    expect(g.daylight.p.clockRate).toBe(1);
    expect(g.trafficHost.view.update).toBe(trafficUpdate);
  });

  describe('spots by the layout\'s names (#665)', () => {
    it('stands you at a place the layout names and counts there, under that name', async () => {
      const { g } = standIn();
      g.world.layout.budgetSpots = { dairy: { x: 700, z: -250 } };
      const stood = [];
      g.player.moveTo = (p) => stood.push([p.x, p.z]);
      const r = await measureInPage({ ...args, spots: ['yard', 'dairy'] });
      expect(stood).toContainEqual([700, -250]);
      expect(r.spots.dairy.calls).toBe(2);
    });

    it('counts a far-view spot at each view distance, looking the way it says, and leaves the setting as it was', async () => {
      const { g } = standIn();
      g.world.layout.budgetSpots = { backLaneNorth: { x: 5, z: 6 } };
      g.world.layout.newFarm = true;
      g.graphics = { viewDistance: 1500 };
      const stood = [];
      const seenAt = [];
      g.player.moveTo = (p) => stood.push([p.x, p.z]);
      const was = g.world.farDetail.update;
      g.world.farDetail.update = (...a) => { seenAt.push([g.graphics.viewDistance, g.player.yaw]); return was?.apply(g.world.farDetail, a); };
      const r = await measureInPage({ ...args, spots: ['viewBackLane'], views: VIEW_SPOTS, viewDistances: VIEW_DISTANCES });
      expect(stood).toContainEqual([5, 6]);
      expect(r.spots.viewBackLane.calls).toBe(2);
      expect(seenAt.map((s) => s[0])).toEqual(expect.arrayContaining([1500, 3000]));
      expect(seenAt.every((s) => s[1] === Math.PI)).toBe(true);
      expect(g.graphics.viewDistance).toBe(1500);
    });

    it('says so, and measures nothing, for a name the layout does not have', async () => {
      standIn();
      const r = await measureInPage({ ...args, spots: ['yard', 'dairy'] });
      expect(r.spots.dairy).toBeUndefined();
      expect(r.notes.join()).toContain('dairy');
    });

    it('has, for every spot in BUDGETS, a way to find it: a built-in one or a name in the layout', () => {
      const two = LAYOUT;
      for (const s of SPOTS) expect(BUILT_IN_SPOTS.includes(s) || VIEW_SPOTS[s] || LAYOUT.budgetSpots?.[s] || two.budgetSpots?.[s], `no way to stand at the budget spot ${s}: add it to layout.budgetSpots`).toBeTruthy();
    });
  });

  it('keeps out a thing that turns itself visible every frame, which hiding it would not (the dog and the cat do)', async () => {
    const { dog } = standIn();
    const r = await measureInPage(args);
    expect(dog.visible).toBe(true);
    expect(r.spots.yard.calls).toBe(2);
  });

  it('stops the clock and freezes the traffic only while it counts', async () => {
    const { seen, trafficUpdate } = standIn();
    await measureInPage(args);
    const counting = seen.filter((s) => s.clock === 0);
    expect(counting.length).toBeGreaterThan(0);
    expect(counting.every((s) => s.update !== trafficUpdate)).toBe(true);
    expect(seen.some((s) => s.fit === false)).toBe(true);
  });

  it('times with everything moving as in play', async () => {
    const { all, scene, lamp } = standIn();
    const during = [];
    vi.stubGlobal('setTimeout', (f) => { during.push(all.every((o) => o.parent === scene || o.parent === lamp)); f(); });
    await measureInPage({ ...args, dwell: 1 });
    expect(during).toEqual([true]);
  });

  it('holds off the far detail\'s own look while it counts, so a car idling by the spot is not taken out of its merge mid-count (#1765)', async () => {
    // The game's world looks at the far detail every frame (every quarter second of the game's time, which on a slow machine is every frame). A look that
    // is not from scratch takes an idling car's shaking steering wheel out of its merge: one call more, as on CI's spawn (391 against 390).
    const wheel = node('steeringWheel');
    const looks = [];
    const { g, calls, all, scene } = standIn({ onFrame: (g) => g.world.farDetail.update({}, 0.25) });
    all.push(wheel);
    const real = g.world.farDetail.update;
    g.world.farDetail.update = function (p, dt, now = false, fresh = false) {
      looks.push(fresh);
      if (fresh) wheel.parent?.remove(wheel); // judged from scratch, everything has held still: the wheel is in the merge
      else if (!wheel.parent) scene.add(wheel); // it has moved since the last look: out of the merge, a call of its own
      return real.call(this, p, dt, now, fresh);
    };
    const mine = g.world.farDetail.update;
    const r = await measureInPage(args);
    expect(r.spots.yard.calls).toBe(2); // the wall and the lamp, the wheel still merged
    expect(calls.fresh.length).toBeGreaterThan(0);
    expect(g.world.farDetail.update).toBe(mine); // the game's look is back once it has counted
    g.world.farDetail.update({}, 0.25);
    expect(looks.at(-1)).toBe(false);
  });

  it('holds the rolling road\'s visit still while it counts and keeps her trailer out, whenever she was called (#2053)', async () => {
    // She is called once the game has run 20 s on her day, and her trailer put in the scene there and then: before a count it stood in it, and called
    // during one it was drawn in it, as on CI's hilltop (823 calls against 799).
    const counted = [];
    for (const calledOn of [1, 12]) { // the first frame (in the scene when the count begins), or one of the count's own (frames 11 to 14)
      const trailer = node('rolling-road-trailer');
      const { g, scene, all } = standIn({ onFrame: (g) => g.trafficHost.road.update(0.1) });
      all.push(trailer);
      const road = { frames: 0, model: trailer, update() { if (++this.frames === calledOn) scene.add(trailer); } };
      const update = road.update;
      g.trafficHost.road = road;
      const r = await measureInPage(args);
      counted.push(r.spots.yard.calls);
      expect(g.trafficHost.road.update).toBe(update); // her visit carries on once it has counted
      if (calledOn === 1) expect(trailer.parent).toBe(scene); // and her trailer is back where it was
    }
    expect(counted).toEqual([2, 2]); // the wall and the lamp
  });

  it('finishes what the page does a little at a time after Ready before it counts, and looks at the far detail from scratch', async () => {
    const { calls } = standIn({ stock: 3 });
    await measureInPage({ ...args, movers: true });
    expect(calls.dressed).toBe(2); // the barn finds' damage
    expect(calls.baked).toBe(1); // the wear
    expect(calls.stocked).toBe(4); // the traffic's bodies, until it has none left to make
    expect(calls.fresh.length).toBeGreaterThan(0);
    expect(calls.fresh.every((f) => f === true)).toBe(true);
    // The ground builds its tiles a few milliseconds a frame in play, so a slow machine would count fewer of the fine ones (#760): every one is built first.
    expect(calls.tileBudgets.length).toBe(calls.fresh.length);
    expect(calls.tileBudgets.every((b) => b === Infinity)).toBe(true);
  });

  describe('the movers', () => {
    const body = () => {
      const root = node('body', { isMesh: false, visible: false }); // an idle body is kept hidden: its own flag is not what counts
      const a = node('panel');
      const b = node('glass', { material: [{}, {}], geometry: { groups: [{}, {}], index: { count: 6 }, attributes: { position: { count: 4 } } } });
      const hidden = node('part', { visible: false });
      const instanced = node('bolts', { isInstancedMesh: true, count: 50, geometry: { groups: [], index: { count: 36 }, attributes: { position: { count: 8 } } } });
      root.add(a);
      root.add(b);
      root.add(hidden);
      root.add(instanced);
      return root;
    };

    it('adds up what is held out as if all of it were in view, an instanced mesh counting once, and one of each body, not its spares (#1827)', async () => {
      const { girl } = standIn({ pool: [[{ object: body() }, { object: body() }, { object: body() }], [{ object: body() }]] });
      girl.root.add(node('shirt'));
      const r = await measureInPage({ ...args, movers: true });
      // each body: a panel, two for the glass, one instanced mesh = 4 calls; one of each of two kinds = 8, the first kind's two spares left out. The flock, the dog, the girl (and her shirt), the lamp's halo: 1, 1, 2, 1.
      expect(r.spots.movers.calls).toBe(8 + 1 + 1 + 2 + 1);
      // triangles: a panel 1, the glass 2, the bolts 12 each of 50 = 600; so 603 a body
      expect(r.spots.movers.triangles).toBeGreaterThanOrEqual(2 * 603);
    });

    it('counts the rolling road\'s trailer, the same whether or not she has brought it into the scene (#2082)', async () => {
      const counted = [];
      for (const here of [false, true]) {
        const { g, scene, all } = standIn();
        const trailer = node('rolling-road-trailer', { isMesh: false });
        trailer.add(node('deck'));
        trailer.add(node('rollers', { material: [{}, {}], geometry: { groups: [{}, {}], attributes: { position: { count: 3 } } } }));
        all.push(trailer);
        if (here) scene.add(trailer);
        g.trafficHost.road = { model: trailer, update() {} };
        const r = await measureInPage({ ...args, movers: true });
        counted.push(r.spots.movers.calls);
      }
      // the flock, the dog, the girl, the lamp's halo (4), and the trailer's deck and its two-material rollers (3)
      expect(counted).toEqual([7, 7]);
    });

    it('is the same however often it is measured, and does not count the few vehicles out on the road', async () => {
      standIn({ pool: [{ object: body() }] });
      const a = await measureInPage({ ...args, movers: true });
      const b = await measureInPage({ ...args, movers: true });
      expect(b.spots.movers).toEqual(a.spots.movers);
    });

    it("leaves out the lamp halos of whatever is out on the road, a kid's quad or a visitor, wherever on it they hang (#1950)", async () => {
      const { all, bus, g, scene } = standIn();
      const before = await measureInPage({ ...args, movers: true });
      const quad = node('kidQuad', { isMesh: false });
      const light = node('light', { isMesh: false });
      const halos = [node('headlightHalo', { isSprite: true, isMesh: false }), node('taillightHalo', { isSprite: true, isMesh: false })];
      scene.add(quad);
      quad.add(light);
      light.add(halos[0]);
      bus.add(halos[1]);
      all.push(quad, light, ...halos);
      g.trafficHost.view.kidBikes.set('kid', { object: quad });
      expect((await measureInPage({ ...args, movers: true })).spots.movers).toEqual(before.spots.movers);
    });

    it('is the same whether or not a girl is blinking as it counts (#2011)', async () => {
      const { girl } = standIn();
      const lids = [node('eyelid', { visible: false }), node('eyelid', { visible: false })];
      lids.forEach((l) => girl.root.add(l));
      const open = await measureInPage({ ...args, movers: true });
      lids.forEach((l) => (l.visible = true));
      expect((await measureInPage({ ...args, movers: true })).spots.movers).toEqual(open.spots.movers);
    });

    it('is not worked out unless asked (perf.mjs does not want it)', async () => {
      standIn();
      const r = await measureInPage(args);
      expect(r.spots.movers).toBeUndefined();
    });
  });
});

describe('the budgets (#692)', () => {
  it('hold every spot of the farm: the five, Back Lane\'s hairpins, the A-road junction, the pit gate, the Moor and the far view', () => {
    for (const k of ['spawn', 'yard', 'village', 'wood', 'hilltop', 'hairpins', 'junction', 'pitGate', 'moorRidge', 'moorMiddle', 'viewHilltop', 'viewMoorRidge', 'viewBackLane', 'movers']) expect(BUDGETS[k], k).toBeDefined();
  });
  it('fail a spot that is over its budget, and call a spot the farm lacks missing', () => {
    const over = check({ hairpins: { calls: BUDGETS.hairpins.calls * 1.02, triangles: 1 } }, { hairpins: BUDGETS.hairpins }, []);
    expect(over.failures.length).toBe(1);
    expect(check({}, { junction: BUDGETS.junction }, []).missing).toEqual(['junction']);
  });
});

describe("the frame budget's declarations for src (#1891)", () => {
  it('declare every field of MEASURE_ARGS the tool gives, so src reads what is there', () => {
    const text = readFileSync('tools/frameBudget.d.mts', 'utf8');
    const declared = text.slice(text.indexOf('MEASURE_ARGS: {'), text.indexOf('};', text.indexOf('MEASURE_ARGS: {')));
    for (const key of Object.keys(MEASURE_ARGS)) expect(declared).toContain(`  ${key}: `);
    expect(declared.match(/^ {2}\w+: /gm)).toHaveLength(Object.keys(MEASURE_ARGS).length);
  });
});

// The post's call at the barn door (#1555). What it costs a frame is what it draws, held here from the real models, and that nothing is built in it: a change
// of uniform was fitted on the page as she set out, which held one frame for about half a second as the laptop.
describe('the post\'s call at the barn', () => {
  /** Her van, Bev in her thickest uniform, her satchel and the parcel in her hands, with the van's shadow: about 8% over what they measured. */
  const POST_CALL = { calls: 176, triangles: 196000 };
  const COLD = { temperature: 4, rain: 0 };
  const WEATHERS = [{ temperature: 22, rain: 0 }, { temperature: 12, rain: 0 }, COLD, { temperature: 22, rain: 0.6 }, { temperature: 22, rain: 0 }];

  /** The lane's view with every visitor built as behind the start card (the lane's own bodies stood in for, as none of them comes), and the post's van. */
  const called = async () => {
    const { TrafficView, wantedBodies } = await import('../src/visitors/trafficView.ts');
    const { Traffic, visitPlaces, VISITOR_KINDS, DEFAULT_TRAFFIC_PARAMS } = await import('../src/world/traffic.ts');
    const scene = new THREE.Scene();
    const view = new TrafficView(scene, () => 0, await loadCompanionGltf());
    const { colour, regs } = VISITOR_KINDS.post;
    const van = view.make('postCrag', colour, false, regs[0]);
    view.shelve(van);
    for (const b of wantedBodies()) view.masters.set(`${b.model}:${b.colour}:${b.reg ?? ''}`, van);
    while (view.buildNext());
    const visit = new Traffic({ places: visitPlaces(LAYOUT), params: DEFAULT_TRAFFIC_PARAMS, random: createRandom(3) }).startVisit('post', false, { parked: true });
    const step = (dt) => {
      visit.update(dt, { blockers: [], watchers: [], holdAtDoor: false });
      if (!visit.done) view.update(dt, { vehicles: [], visit }, 0);
      scene.updateMatrixWorld(true);
    };
    return { scene, view, van, visit, step };
  };

  it('builds nothing as she sets out, whatever the weather, nor through the whole call', async () => {
    const { scene, view, visit, step } = await called();
    const made = () => [new THREE.BufferGeometry().id, new THREE.MeshBasicMaterial().id, new THREE.Texture().id];
    const from = made();
    for (const weather of WEATHERS) {
      view.dressPostie(weather);
      expect(view.rigs.post.figure.wears.includes('jacket'), JSON.stringify(weather)).toBe(weather.temperature < 8 || weather.rain > 0);
      expect(made().map((id, i) => id - from[i]), `built for ${JSON.stringify(weather)}`).toEqual([1, 1, 1]); // the three this asks with
      made().forEach((id, i) => (from[i] = id));
    }
    expect(scene.children.filter((c) => c === view.rigs.post.rig.root)).toHaveLength(1);
    step(1 / 30);
    expect([...view.bevs.values()].filter((b) => b.rig.root.visible)).toEqual([view.rigs.post]); // the uniforms she isn't in are never drawn...
    for (const b of view.bevs.values()) if (b !== view.rigs.post) expect(b.rig.root.parent).toBe(scene); // ...but wait in the scene, so the first snow lies on them too
    for (let t = 0; !visit.done && t < 200; t += 1 / 30) step(1 / 30);
    expect(visit.tookParcel).toBe(true);
    expect(made().map((id, i) => id - from[i]), 'built in the call').toEqual([1, 1, 1]);
  }, 60000);

  it('builds nothing as the rolling road\'s tuner sets off either, whatever the weather (#1557)', async () => {
    const { scene, view } = await called();
    const made = () => [new THREE.BufferGeometry().id, new THREE.MeshBasicMaterial().id, new THREE.Texture().id];
    for (const weather of WEATHERS) {
      const from = made();
      view.dressTuner(weather);
      expect(view.rigs.tuner.figure.wears.includes('softshell'), JSON.stringify(weather)).toBe(weather.temperature < 8 || weather.rain > 0);
      expect(made().map((id, i) => id - from[i]), `built for ${JSON.stringify(weather)}`).toEqual([1, 1, 1]); // the three this asks with
    }
    for (const t of view.tuners.values()) expect(t.rig.root.parent).toBe(scene); // the one she isn't in waits there hidden, for the first snow
    expect([...view.tuners.values()].filter((t) => t.rig.root.visible)).toEqual([]);
  }, 60000);

  it('draws no more than its budget at any moment of it, van, shadows and all', async () => {
    const { view, van, visit, step } = await called();
    view.dressPostie(COLD);
    const most = { calls: 0, triangles: 0 };
    for (let t = 0; !visit.done && t < 200; t += 1 / 10) {
      step(1 / 10);
      const now = { calls: 0, triangles: 0 };
      const draws = (o) => {
        if (!o.visible && o.name !== 'postShadow') return; // hidden from you, and drawn for the sun
        if (o.isMesh && o.material.visible !== false) {
          const times = o.castShadow && o.name !== 'postShadow' ? 2 : 1; // once for you, once for the sun
          now.calls += times;
          now.triangles += (times * (o.geometry.index?.count ?? o.geometry.attributes.position.count)) / 3;
        }
        o.children.forEach(draws);
      };
      draws(van.object); // with her in it while she is sat at the wheel
      if (view.rigs.post.mode === 'foot') draws(view.rigs.post.rig.root);
      draws(view.rigs.post.figure.parcel);
      for (const k of ['calls', 'triangles']) most[k] = Math.max(most[k], now[k]);
    }
    expect(visit.tookParcel).toBe(true);
    expect(most.calls).toBeLessThanOrEqual(POST_CALL.calls);
    expect(most.triangles).toBeLessThanOrEqual(POST_CALL.triangles);
    expect(most.calls).toBeGreaterThan(POST_CALL.calls * 0.8); // and it is counting all of it
  }, 60000);
});
