import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { visitPlaces, DEFAULT_TRAFFIC_PARAMS } from '../src/world/traffic.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { Market } from '../src/farm/classifieds.ts';
import { stockRpm, isRoadDay } from '../src/farm/rollingRoad.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { EngineModel } from '../src/engine/engineModel.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { CRAG_SPEC } from '../src/vehicle/quadSpecs.ts';
import { VanDriver } from '../src/world/vanEngine.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { RIG } from '../src/world/rollingRoadSite.ts';
import { findStepOff } from '../src/vehicle/dismount.ts';
import { stream } from '../src/core/random.ts';

// The rolling road as the player meets it: when the tuner turns up, what the screen's prompt says (an E action, or a plain reason), what a run
// costs and does, what is kept, and when she goes. A stand-in game and traffic host, since game.ts is never built in tests.

let RollingRoadHost;
let TrafficHost;
let PLAYER_CAPSULE;
let POST_PACKED;
beforeAll(async () => {
  const el = () => ({ style: {}, className: '', innerHTML: '', children: [], appendChild() {}, replaceChildren(...c) { this.children = c; }, querySelector: () => el() });
  vi.stubGlobal('document', { createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : el()), body: { appendChild() {} } });
  ({ RollingRoadHost } = await import('../src/visitors/rollingRoadHost.ts'));
  ({ TrafficHost } = await import('../src/visitors/trafficHost.ts'));
  ({ PLAYER_CAPSULE } = await import('../src/player/player.ts'));
  ({ POST_PACKED } = await import('../src/visitors/rollingRoadModel.ts'));
  await RAPIER.init();
});

const red = QUAD_SPECS.find((s) => s.id === 'farm300');
const FULL = stockRpm(red);

function setup({ purse = 100, day = 1, hour = 12 } = {}) {
  const items = [];
  const toasts = [];
  const removed = [];
  const scene = [];
  const market = new Market();
  market.purse = purse;
  const quad = {
    position: { x: 0, y: 0, z: 0 },
    yaw: 0,
    speed: 0,
    manual: false,
    drivetrain: { gear: 0 },
    engine: { rpm: 1100, power: 1, isRunning: true },
    pto: { throttle: 0, load: 0 },
    parkBrake: false,
  };
  const unit = { id: 'farm300', model: 'farm300', spec: red, quad };
  const game = {
    seed: 1,
    farmSeed: 7,
    farm: { day },
    scene: { add: (o) => scene.push(o), remove: (o) => scene.splice(scene.indexOf(o), 1) },
    interaction: { add: (i) => items.push(i) },
    world: { layout: LAYOUT, heightAt: () => 0, groundHeightAt: () => 0 },
    physics: { createCollider: (d) => ({ d }), removeCollider: (c) => removed.push(c) },
    RAPIER: { ColliderDesc: { convexHull: () => ({ setFriction() { return this; } }) } },
    market,
    units: [unit],
    companions: [],
    daylight: { hour, darkness: 0 },
    hud: { toast: (t) => toasts.push(t) },
    player: { isRiding: false, position: { x: -90, y: 0, z: 90 } },
  };
  const traffic = { places: visitPlaces(LAYOUT), params: { ...DEFAULT_TRAFFIC_PARAMS }, view: { shown: new Map(), dressTuner: vi.fn(), ready: () => true }, later: [], remark: vi.fn(), lastEvent: '', g: game };
  const host = new RollingRoadHost(game, traffic);
  const ctx = { darkness: 0, blockers: [], swingSeconds: 1.8, gate: { isOpen: true, set: () => true }, gates: undefined };
  const step = (n = 1, dt = 0.1) => {
    for (let i = 0; i < n; i++) {
      // The engine follows the throttle the run holds, as it would against the rollers.
      quad.engine.rpm = 1100 + (FULL - 1100) * quad.pto.throttle;
      host.update(dt, ctx);
    }
  };
  const until = (done, limit = 4000) => {
    for (let i = 0; i < limit && !done(); i++) step();
    return done();
  };
  const item = items[0];
  const park = () => {
    const c = host.site.cradle;
    Object.assign(quad.position, { x: c.x, z: c.z });
    quad.yaw = c.yaw;
  };
  return { host, game, traffic, quad, unit, item, toasts, removed, scene, step, until, park, ctx };
}

function arrive(t) {
  expect(t.host.call()).toBe(true);
  expect(t.until(() => t.host.state === 'set')).toBe(true);
  t.step(30);
}

describe('her day', () => {
  it('turns up on a road day once the morning is in and the farm is a little way in', () => {
    const t = setup();
    t.step(100);
    expect(t.host.state).toBe('away'); // not in the first seconds
    t.step(150);
    expect(t.host.state).not.toBe('away');
    expect(t.host.visit?.kind).toBe('tuner');
  });
  it('waits for her own uniforms to be made before she turns up by herself, but not when she is called (#1557)', () => {
    const t = setup();
    t.traffic.view.ready = () => false;
    t.step(400);
    expect(t.host.state).toBe('away');
    t.traffic.view.ready = () => true;
    t.step(2);
    expect(t.host.state).not.toBe('away');
    const called = setup();
    called.traffic.view.ready = () => false;
    expect(called.host.debugCall()).toBe(true);
  });
  it('does not turn up before her hour or after it', () => {
    for (const hour of [7, 19]) {
      const t = setup({ hour });
      t.step(400);
      expect(t.host.state, `at ${hour}`).toBe('away');
    }
  });
  it('does not turn up on a day that is not one', () => {
    const day = [2, 3, 4, 5, 6, 7, 8].find((d) => !isRoadDay(d, 7));
    const t = setup({ day });
    expect(t.host.isToday).toBe(false);
    t.step(400);
    expect(t.host.state).toBe('away');
  });
  it('can be turned off', () => {
    const t = setup();
    t.host.params.everyDays = 0;
    t.step(200);
    expect(t.host.state).toBe('away');
  });
  it('is called by the console whatever the day, and only once at a time', () => {
    const t = setup({ day: 2, hour: 7 });
    expect(t.host.debugCall()).toBe(true);
    expect(t.host.debugCall()).toBe(false);
  });
  it('sets up where she stops: the ramp comes down and the deck and ramp become solid', () => {
    const t = setup();
    arrive(t);
    expect(t.host.state).toBe('set');
    expect(t.host.colliders).toHaveLength(3); // the deck, the ramp and the block at the front
    expect(t.host.rampK).toBe(1);
    expect(t.traffic.remark).toHaveBeenCalledWith('roadComing', expect.anything(), expect.any(Number));
  });
});

describe('the screen on the post', () => {
  it('is only there to use while she is set up and you are on foot', () => {
    const t = setup();
    expect(t.item.isAvailable()).toBe(false);
    arrive(t);
    expect(t.item.isAvailable()).toBe(true);
    t.game.player.isRiding = true;
    expect(t.item.isAvailable()).toBe(false);
  });
  it('says what is missing, in the order you would fix it, as plain reasons with no key', () => {
    const t = setup();
    arrive(t);
    expect(t.item.prompt()).toEqual({ info: 'Ride a quad onto the rollers first' });
    t.park();
    t.quad.engine.isRunning = false;
    expect(t.item.prompt()).toEqual({ info: "Start the quad's engine first" });
    t.quad.engine.isRunning = true;
    t.quad.manual = true;
    t.quad.drivetrain.gear = 2;
    expect(t.item.prompt()).toEqual({ info: 'Put it in neutral first' });
    t.quad.drivetrain.gear = 0;
    t.game.market.purse = 3;
    expect(t.item.prompt()).toEqual({ info: 'You are £12 short' });
  });
  it('offers the run as an E action with the quad and the price', () => {
    const t = setup();
    arrive(t);
    t.park();
    expect(t.item.prompt()).toEqual({ action: 'Run the Farm 300 on the rolling road for £15' });
  });
  it('does not take a quad that is rolling, crosswise or off to one side', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.quad.speed = 3;
    expect(t.host.onTheRollers()).toBeNull();
    t.quad.speed = 0;
    t.quad.yaw += Math.PI / 2;
    expect(t.host.onTheRollers()).toBeNull();
    t.quad.yaw = t.host.site.cradle.yaw;
    t.quad.position.z += 3;
    expect(t.host.onTheRollers()).toBeNull();
  });
  it('makes the click of the strap and shows the rest', () => {
    const t = setup();
    expect(t.item.feedback).toBe('latch');
  });
});

describe('a run', () => {
  it('takes the money, holds the quad and its throttle, and leaves the engine as it found it', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.item.interact();
    expect(t.game.market.purse).toBe(85);
    expect(t.quad.parkBrake).toBe(true);
    t.step(30);
    expect(t.quad.pto.throttle).toBeGreaterThan(0);
    expect(t.quad.pto.load).toBeGreaterThan(0);
    expect(t.host.run.active).toBe(true);
    expect(t.item.prompt()).toEqual({ info: 'A run is on' });
    t.until(() => !t.host.run);
    expect(t.quad.parkBrake).toBe(false);
    expect(t.quad.pto).toEqual({ throttle: 0, load: 0 });
  });
  it('leaves her exhaust alone while she is set up with her engine off, a quad on the rollers and a run on (#1782)', () => {
    const t = setup();
    arrive(t);
    t.step(100); // her last puffs from driving in are gone
    expect(t.host.van.engine.state).toBe('off');
    const simulate = vi.spyOn(t.host.smoke, 'simulate');
    const ground = vi.spyOn(t.game.world, 'groundHeightAt');
    t.park();
    t.item.interact();
    t.step(30);
    expect(t.host.run.active).toBe(true);
    expect(simulate).not.toHaveBeenCalled();
    expect(ground).not.toHaveBeenCalled();
  });
  it('writes the result down, hands over the slip and puts it on the sheet', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.item.interact();
    t.until(() => !t.host.run);
    const last = t.host.log.last('farm300');
    expect(last.bhp).toBeGreaterThan(red.stockBhp - 1);
    expect(last.bhp).toBeLessThan(red.stockBhp + 1);
    expect(t.host.slip.isShown).toBe(true);
    expect(t.host.sheet.group.visible).toBe(true);
  });
  it('has the girls say something about the figure, and cheer a good one', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.quad.engine.power = 1.15; // a keen engine
    t.item.interact();
    t.until(() => !t.host.run);
    expect(t.traffic.later.length).toBeGreaterThan(0);
    const spoken = [];
    t.traffic.remark = (key) => spoken.push(key);
    for (const l of t.traffic.later) l.run();
    expect(spoken).toContain('roadUp');
  });
  it('says down when the engine is sick', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.quad.engine.power = 0.7;
    t.item.interact();
    t.until(() => !t.host.run);
    const spoken = [];
    t.traffic.remark = (key) => spoken.push(key);
    for (const l of t.traffic.later) l.run();
    expect(spoken).toContain('roadDown');
    expect(t.host.log.last('farm300').diff).toBeLessThan(-1);
  });
  it('gives the money back and drops the run if the engine cuts out', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.item.interact();
    t.step(30);
    t.quad.engine.isRunning = false;
    t.step(2);
    expect(t.host.run).toBeNull();
    expect(t.game.market.purse).toBe(100);
    expect(t.host.log.last('farm300')).toBeNull();
    expect(t.toasts.some((m) => /cut out/.test(m) && /money is back/.test(m))).toBe(true);
    expect(t.quad.parkBrake).toBe(false);
  });
  it('gives the money back if the quad leaves the rollers', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.item.interact();
    t.step(10);
    t.quad.position.z += 5;
    t.step(2);
    expect(t.host.run).toBeNull();
    expect(t.game.market.purse).toBe(100);
    expect(t.toasts.some((m) => /left the rollers/.test(m))).toBe(true);
  });
  it('is refused with the tin short, and nothing is taken', () => {
    const t = setup({ purse: 5 });
    arrive(t);
    t.park();
    t.item.interact();
    expect(t.host.run).toBeNull();
    expect(t.game.market.purse).toBe(5);
    expect(t.quad.parkBrake).toBe(false);
  });
  it('costs nothing from the console, but still wants a quad on the rollers', () => {
    const t = setup({ purse: 0 });
    arrive(t);
    expect(t.host.debugRun()).toBe(false);
    t.park();
    expect(t.host.debugRun()).toBe(true);
    expect(t.game.market.purse).toBe(0);
  });
  it('lets the girls argue once two quads are on the sheet and the new one is strongest', () => {
    const t = setup();
    t.host.log.add('bruin', 1, { bhp: 12, rpm: 5000, torque: 10, diff: 0, curve: [] });
    arrive(t);
    t.park();
    t.item.interact();
    t.until(() => !t.host.run);
    expect(t.traffic.later.length).toBeGreaterThanOrEqual(2); // a line about the figure, and the argument
  });
});

describe('packing up', () => {
  it('waits while a quad is on the deck or a run is on, then raises the ramp, takes the deck away and goes', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.game.daylight.hour = 18;
    t.step(50);
    expect(t.host.state).toBe('set'); // the quad is still on the rollers
    t.quad.position.x += 40;
    expect(t.until(() => t.host.state === 'away')).toBe(true);
    expect(t.removed).toHaveLength(3);
    expect(t.item.isAvailable()).toBe(false);
    expect(t.host.visit).toBeNull();
    expect(t.scene.some((o) => o.name === 'rolling-road-trailer')).toBe(false); // the trailer goes with her
  });
  it('goes when sent home, and not before she is set up', () => {
    const t = setup();
    expect(t.host.debugSendHome()).toBe(false);
    arrive(t);
    expect(t.host.debugSendHome()).toBe(true);
    expect(t.until(() => t.host.state === 'away')).toBe(true);
  });
  it('does not leave in the middle of a run', () => {
    const t = setup();
    arrive(t);
    t.park();
    t.item.interact();
    t.step(20);
    t.game.daylight.hour = 19;
    t.step(30);
    expect(t.host.state).toBe('set');
    t.until(() => !t.host.run);
    t.quad.position.x += 40;
    expect(t.until(() => t.host.state === 'away')).toBe(true);
  });
});

describe('what the farm keeps', () => {
  it('saves the runs and loads them again, and the sheet comes back with them', () => {
    const a = setup();
    arrive(a);
    a.park();
    a.item.interact();
    a.until(() => !a.host.run);
    const saved = JSON.parse(JSON.stringify(a.host.toJSON()));
    const b = setup();
    expect(b.host.sheet.group.visible).toBe(false);
    b.host.restore(saved);
    expect(b.host.log.last('farm300').bhp).toBe(a.host.log.last('farm300').bhp);
    expect(b.host.sheet.group.visible).toBe(true);
  });
  it('loads an old save with none of it', () => {
    const t = setup();
    t.host.restore(undefined);
    expect(t.host.log.ids()).toEqual([]);
    expect(t.host.sheet.group.visible).toBe(false);
  });
  it('can have the sheet taken down', () => {
    const t = setup();
    t.host.log.add('farm300', 1, { bhp: 18, rpm: 4800, torque: 20, diff: 0, curve: [] });
    t.host.refreshSheet();
    t.host.debugClearSheet();
    expect(t.host.log.ids()).toEqual([]);
    expect(t.host.sheet.group.visible).toBe(false);
  });
  it('describes itself for the panel', () => {
    const t = setup();
    expect(t.host.describe()).toMatch(/today is a rolling road day/);
    arrive(t);
    expect(t.host.describe()).toMatch(/set/);
  });
});

describe('her Crag and her (#1507)', () => {
  // The van's sound and engine as the host drives them: its one-shots and key recorded, its engine the real model.
  const listen = (t) => {
    const played = [];
    const keys = [];
    t.host.van.play = (k) => played.push(k);
    const ignition = t.host.van.ignition.bind(t.host.van);
    t.host.van.ignition = (on) => {
      keys.push(on);
      ignition(on);
    };
    return { played, keys };
  };
  it('is dressed for the day as she sets off, and her Crag comes on the real engine, warm and running', () => {
    const t = setup();
    expect(t.host.call()).toBe(true);
    expect(t.traffic.view.dressTuner).toHaveBeenCalledWith({ temperature: 12, rain: 0 });
    expect(t.host.van.on).toBe(true);
    expect(t.host.van.engine.isRunning).toBe(true);
    expect(t.host.van.engine.params).toMatchObject(CRAG_SPEC.engine); // the Crag's own engine
  });
  it('steps out of the cab with the driver\'s door opened and shut round her, the handbrake on and the engine off', () => {
    const t = setup();
    const { played, keys } = listen(t);
    t.host.call();
    const doors = [];
    expect(t.until(() => {
      if (t.host.visit?.doors.driver > 0) doors.push(t.host.visit.doors.driver);
      return played.includes('doorShut');
    })).toBe(true);
    expect(Math.max(...doors)).toBeGreaterThan(0.9); // the door swung open
    expect(t.host.visit.driver.mode).toBe('foot');
    expect(t.host.visit.doors.driver).toBe(0); // and shut once she had stepped back clear of it (#1707)
    expect(played).toEqual(['handbrakeOn', 'doorOpen', 'doorShut']);
    expect(keys).toEqual([false]);
  });
  it('climbs back in when she goes, the door round her, then starts the engine and lets the handbrake off', () => {
    const t = setup();
    const { played, keys } = listen(t);
    arrive(t);
    t.host.debugSendHome();
    const acts = new Set();
    expect(t.until(() => {
      if (t.host.visit?.driver.action) acts.add(t.host.visit.driver.action.kind);
      return t.host.visit?.drive.speed > 1;
    })).toBe(true);
    t.traffic.later.forEach((l) => l.run());
    expect(acts.has('climbIn')).toBe(true);
    expect(played.slice(-3)).toEqual(['doorOpen', 'doorShut', 'handbrakeOff']);
    expect(keys).toEqual([false, true]);
    expect(t.host.visit.driver.mode).toBe('seat');
  });
  it('smokes from her Crag\'s tailpipe while its engine runs, and harder pulling the trailer away', () => {
    const t = setup();
    t.host.call();
    expect(t.host.smoke).toBeTruthy();
    const smoke = t.host.smoke;
    const puffs = () => smoke.life.filter((l) => l >= 0).length;
    const run = (towing) => {
      // Her Crag's engine worked as her van's sound works it (audio/vanAudio.ts `update`), from a stop.
      const engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...CRAG_SPEC.engine }, { random: stream(1, 'test') });
      engine.runWarm(0.9);
      const driver = new VanDriver();
      let spawned = 0;
      const was = smoke.spawn.bind(smoke);
      smoke.spawn = (alpha, ...rest) => {
        spawned += alpha;
        was(alpha, ...rest);
      };
      const drive = { speed: 0 };
      const tip = { getWorldPosition: (v) => v.set(0, 0.4, 0), getWorldQuaternion: (q) => q.identity() };
      for (let i = 0; i < 80; i++) {
        drive.speed = Math.min(4, i * 0.06); // pulling away from a stop
        engine.update(1 / 60, { ...driver.update(1 / 60, drive.speed, towing), speed: drive.speed, diesel: 1 });
        smoke.update(1 / 60, engine, tip, { x: 0, y: 0, z: 0 });
      }
      smoke.spawn = was;
      return spawned;
    };
    const alone = run(false);
    const towing = run(true);
    expect(alone).toBeGreaterThan(0);
    expect(puffs()).toBeGreaterThan(0);
    expect(towing).toBeGreaterThan(alone * 1.2);
  });
  it('sounds her Crag through the traffic host on its own engine, with no drone for it', () => {
    const t = setup();
    t.host.call();
    const items = [];
    const vanSound = vi.fn();
    const stub = {
      g: { world: { groundHeightAt: () => 0 }, camera: { position: { x: 0, y: 0, z: 0 } } },
      traffic: { vehicles: [], visit: null },
      postSound: () => {},
      vanSound,
      road: t.host,
      mover: { visit: null },
      collector: { visit: null },
      audio: { update: (list) => items.push(...list) },
    };
    t.host.visit.drive.speed = 5; // moving, as the drone used to sound only then
    TrafficHost.prototype.sound.call(stub, 0.1);
    expect(items.map((i) => i.id)).not.toContain('rig');
    expect(vanSound).toHaveBeenCalledWith(0.1, t.host.van, t.host.visit, t.host.grid, true);
  });
  it('puts smoke out of the Crag\'s tailpipe only while its engine runs: none while she is set up, then as she starts it and goes', () => {
    const t = setup();
    t.host.call();
    // Her Crag as the view draws it: a body with its exhaust tip, and its engine worked as the traffic host works it (vanSound), the van's voice silent.
    const object = new THREE.Group();
    const tip = new THREE.Object3D();
    tip.name = 'exhaustTip';
    tip.position.set(-0.5, 0.4, -2);
    object.add(tip);
    t.traffic.view.shown.set(t.host.visit, { object });
    t.host.van.voice = { update() {}, path: null };
    const traffic = { g: t.game, surfaceAt: () => ({ dirt: 1 }), places: t.traffic.places };
    let puffs = 0;
    const spawn = t.host.smoke.spawn.bind(t.host.smoke);
    t.host.smoke.spawn = (...a) => {
      puffs++;
      spawn(...a);
    };
    const tick = (n) => {
      for (let i = 0; i < n; i++) {
        if (t.host.visit) TrafficHost.prototype.vanSound.call(traffic, 0.1, t.host.van, t.host.visit, t.host.grid, true);
        t.step();
        if (t.host.visit) t.traffic.view.shown.set(t.host.visit, { object });
      }
    };
    expect(t.until(() => {
      tick(1);
      return t.host.state === 'set';
    })).toBe(true);
    expect(puffs).toBeGreaterThan(0); // on its way in
    tick(30);
    puffs = 0;
    tick(100);
    expect(t.host.van.engine.isRunning).toBe(false);
    expect(puffs).toBe(0); // set up, the engine off
    t.host.debugSendHome();
    expect(t.until(() => {
      tick(1);
      t.traffic.later.splice(0).forEach((l) => l.run());
      return t.host.visit?.drive.speed > 2;
    })).toBe(true);
    // The key turned as she sat down, and it always catches within the van's `startSeconds` (it can take a few turns over, as it moves off).
    const caught = t.until(() => {
      tick(1);
      return t.host.van.engine.isRunning;
    }, t.host.van.p.startSeconds * 10 + 5);
    expect(caught).toBe(true);
    tick(10);
    expect(puffs).toBeGreaterThan(0);
  });
});

describe('the post travels on the deck (#1693)', () => {
  const post = (t) => t.host.model.userData.post;
  it('is on the deck while she tows it in, on the ground beside it once she has set up, and back on the deck as she tows it away', () => {
    const t = setup();
    t.host.call();
    const p = post(t);
    expect(p.userData.packed).toBe(true);
    expect([p.position.x, p.position.y, p.position.z]).toEqual([POST_PACKED.x, RIG.deckHeight, POST_PACKED.z]); // standing on the deck
    expect(Math.abs(p.position.x)).toBeLessThan(RIG.deckHalfWide - 0.15); // its base plate (0.3 m) on the deck, not over its edge
    expect(Math.abs(p.position.z)).toBeLessThan(RIG.deckHalf - 0.15);
    expect(p.userData.lead.visible).toBe(false); // the lead reeled in
    t.until(() => t.host.state === 'set');
    expect(p.userData.packed).toBe(false);
    expect([p.position.x, p.position.y, p.position.z]).toEqual([RIG.postX, 0, RIG.postZ]); // on the ground where it always stood
    expect(Math.abs(p.position.x)).toBeGreaterThan(RIG.deckHalfWide); // beside the deck
    expect(p.userData.lead.visible).toBe(true);
    t.host.debugSendHome();
    t.until(() => t.host.state === 'leaving');
    expect(p.userData.packed).toBe(true);
    expect(p.position.y).toBe(RIG.deckHeight);
  });
});

describe('getting a quad off the rollers (#1693)', () => {
  // The rig in a real Rapier world: flat ground and the host's own deck, ramp and front block, built where she stops; a quad on the
  // game's own physics driven up the ramp onto the cradle, the stand-in quad the host reads following it.
  const DT = 1 / 60;
  function rig() {
    const t = setup();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(80, 0.5, 80).setTranslation(0, -0.5, 0).setFriction(1));
    Object.assign(t.game, { physics: world, RAPIER });
    arrive(t);
    const s = t.host.site;
    const tr = s.trailer;
    const along = (pos) => (pos.x - tr.x) * Math.sin(tr.yaw) + (pos.z - tr.z) * Math.cos(tr.yaw);
    const start = { x: s.rampFoot.x - Math.sin(tr.yaw) * 4, z: s.rampFoot.z - Math.cos(tr.yaw) * 4 };
    const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: start.x, y: 0.6, z: start.z, yaw: tr.yaw });
    const sync = () => {
      const p = phys.body.translation();
      Object.assign(t.quad.position, { x: p.x, y: p.y, z: p.z });
      t.quad.speed = Math.abs(phys.forwardSpeed);
      const q = phys.body.rotation();
      t.quad.yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    };
    // One frame: the controls, the physics and the host. A held parking brake brakes the wheels, as the game's quad does.
    const frame = (driveForce, brake = 0) => {
      phys.applyControls({ driveForce: t.quad.parkBrake ? 0 : driveForce, brake: t.quad.parkBrake ? 30 : brake, steer: 0, dt: DT });
      phys.update(DT);
      world.step();
      sync();
      t.quad.engine.rpm = 1100 + (FULL - 1100) * t.quad.pto.throttle;
      t.host.update(DT, t.ctx);
    };
    const onto = () => {
      for (let i = 0; i < 1200 && along(t.quad.position) < RIG.cradleZ - 0.1; i++) frame(Math.abs(phys.forwardSpeed) < 1.2 ? 500 : 0);
      for (let i = 0; i < 180; i++) frame(0, 30);
    };
    return { t, world, ground, phys, s, along, frame, onto, sync };
  }
  const offBehind = (r) => {
    const p = r.t.quad.position;
    return r.along(p) < -RIG.deckHalf - RIG.rampLength - 0.5 && p.y < 0.5; // past the ramp's foot and down on the ground
  };

  it('drives up the ramp and stops on the cradle', () => {
    const r = rig();
    r.onto();
    expect(r.t.host.onTheRollers()).toBe(r.t.unit);
    expect(r.t.quad.position.y).toBeGreaterThan(RIG.deckHeight); // up on the deck
  });

  it('reverses off the deck and down the ramp to the ground', () => {
    const r = rig();
    r.onto();
    for (let i = 0; i < 300 && !offBehind(r); i++) r.frame(-500);
    expect(offBehind(r)).toBe(true);
  });

  it('reverses off the same way once it has had a run', () => {
    const r = rig();
    r.onto();
    expect(r.t.host.debugRun()).toBe(true);
    for (let i = 0; i < 3000 && r.t.host.run; i++) r.frame(0);
    expect(r.t.host.run).toBeNull();
    expect(r.t.host.log.last('farm300')).toBeTruthy(); // the run finished and was written down
    expect(r.t.quad.parkBrake).toBe(false); // the strap and chock off again
    for (let i = 0; i < 300 && !offBehind(r); i++) r.frame(-500);
    expect(offBehind(r)).toBe(true);
  });

  it('lets you step off a quad on the rollers onto the deck beside it, and push one with no reverse off down the ramp', () => {
    const r = rig();
    r.onto();
    const tr = r.s.trailer;
    const yaw = tr.yaw;
    const env = { physics: r.world, RAPIER, terrainHandle: r.ground.handle, heightAt: () => 0, capsule: PLAYER_CAPSULE };
    const p = r.phys.body.translation();
    const vehicle = {
      chassis: r.phys.layout.chassis,
      scale: 1,
      // chassis space: +x to the rider's left, +z forward
      toWorld: (lx, lz) => ({ x: p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw) }),
      standY: p.y,
      body: r.phys.body,
    };
    const spot = findStepOff(env, vehicle);
    expect(spot).not.toBeNull();
    expect(spot.y).toBeCloseTo(RIG.deckHeight + 0.05, 2); // on the deck, not in it
    // On the ground's height alone, as it was, every spot is inside the deck, the ramp or the front block.
    expect(findStepOff({ ...env, physics: { castRay: () => null, intersectionWithShape: (...a) => r.world.intersectionWithShape(...a) } }, vehicle)).toBeNull();
    // Pushed from beside it (it rolls backwards: vehicle/controls.js pushDirection), it goes off the deck and down to the ground.
    for (let i = 0; i < 900 && !offBehind(r); i++) {
      r.phys.pushAlong(-1, DT);
      r.frame(0);
    }
    expect(offBehind(r)).toBe(true);
  });
});
