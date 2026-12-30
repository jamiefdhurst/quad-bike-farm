import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { buildAllModels, fakeCanvas } from './helpers/vehicleModels.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { chances } from '../src/core/random.ts';
import { poseBarPod, poseThumbThrottle } from '../src/vehicle/farm300Controls.ts';
import { poseParkBrake } from '../src/vehicle/quadModel.ts';

// The Hornet's and the Adder's controls built again from photos, the kick that starts them and the mini moto (#2338), and the Adder's one seat (#2367).

let quads;
let mods;
beforeAll(async () => {
  quads = Object.fromEntries((await buildAllModels(['hornet', 'adder', 'tz65'])).map(({ id, model }) => [id, model]));
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.ts')), ...(await import('../src/engine/engineModel.ts')), ...(await import('../src/engine/engineParams.ts')),
    ...(await import('../src/vehicle/vehicleParams.ts')), ...(await import('../src/vehicle/quadSpecs.ts')), ...(await import('../src/vehicle/fuelSystem.ts')),
    ...(await import('../src/vehicle/controls.ts')), ...(await import('../src/npc/startingAttempt.ts')), ...(await import('../src/npc/companionControlHands.ts')),
    ...(await import('../src/npc/controlHands.ts')), ...(await import('../src/vehicle/engineSwap.ts')), ...(await import('../src/npc/requests.ts')),
    ...(await import('../src/npc/companion.ts')), ...(await import('../src/interaction/unitPrompt.ts')), ...(await import('../src/faq/facts.ts')),
    ...(await import('../src/farm/farmState.ts')), ...(await import('../src/npc/companionVoice.ts')), ...(await import('../src/vehicle/miniMotoModel.ts')),
  };
}, 60000);

const specOf = (id) => [...mods.QUAD_SPECS, ...mods.EXTRA_SPECS].find((s) => s.id === id);

/** One of them as the game builds it, on flat ground, warm, with its tap on, its key on and its battery flat. */
function parked(id) {
  const spec = specOf(id);
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0));
  const world = { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0, farDetail: { wake: () => {}, stir: () => {} } };
  const scene = new THREE.Scene();
  const engine = new mods.EngineModel({ ...mods.DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0 });
  const q = new mods.Quad({
    luck: chances(1, 'test'), scene, physics, RAPIER, world, spawn: { x: 0, y: 0.6, z: 0, yaw: 0 }, engine,
    params: { ...mods.DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style, solo: spec.solo,
    chokeStyle: spec.chokeStyle, barLights: spec.barLights || false, tapStyle: spec.tapStyle,
    ...(spec.miniMoto && { build: () => mods.buildMiniMotoModel({ bodyColor: spec.bodyColor }), layout: mods.MOTO_LAYOUT, groundOffset: mods.MOTO_GROUND_OFFSET, proxy: mods.MOTO_PROXY }), // as quadUnit.ts does
    controlsParams: { ...mods.DEFAULT_CONTROLS_PARAMS }, fuelParams: { ...mods.DEFAULT_FUEL_PARAMS, ...spec.fuel, startTap: 'on' },
  });
  if (!q.model.parent) scene.add(q.model);
  engine.setTemperature(1);
  engine.battery = 0;
  engine.setIgnition(true);
  const pedal = q.model.getObjectByName('kickStart');
  const foot = q.model.getObjectByName('kickFoot');
  const swung = { least: 0, most: 0, folded: 0 };
  const step = () => {
    q.fixedUpdate(1 / 60);
    engine.update(1 / 60, { ...q.engineControls(), fuel: 1 });
    q.update(1 / 60, 1, null);
    swung.least = Math.min(swung.least, pedal.rotation.x);
    swung.most = Math.max(swung.most, pedal.rotation.x);
    swung.folded = Math.min(swung.folded, foot.rotation.y);
  };
  return { q, engine, pedal, foot, swung, step };
}

const keys = (held) => new Proxy({ wasPressed: () => false, isDown: (k) => held.has(k), takeWheelSteps: () => 0 }, { get: (t, k) => (k in t ? t[k] : () => 0) });

const swing = (m, at) => { m.getObjectByName('chokeLever').rotation.x = 0.5 - at * 1.45; };
const pull = (m, at) => { const c = m.getObjectByName('chokeLever'); c.position.y = c.userData.baseY - at * (c.userData.travel ?? 0.045); };
const EVERY = {
  gripLeft: null, gripRight: null, // a hand's, which don't move
  lightsRocker: (m, at) => poseBarPod(m, { lights: at ? 'low' : 'off' }),
  engineStop: (m, at) => m.userData.dash.update({ ignition: !!at, running: false, keyOn: !!at, rpm: 0, speedMph: 0 }),
  thumbThrottle: (m, at) => poseThumbThrottle(m, at),
  parkBrakeLever: (m, at) => poseParkBrake(m, at),
  fuelTap: (m, at) => { m.getObjectByName('fuelTap').rotation.x = at * Math.PI; },
};
const CONTROLS_ON = {
  hornet: { ...EVERY, switchKey: EVERY.engineStop, chokeLever: pull },
  adder: { ...EVERY, chokeLever: swing },
};

describe.each(['hornet', 'adder'])('the controls of the %s, built again from photos', (id) => {
  const corners = (o) => {
    quads[id].updateMatrixWorld(true);
    const all = [];
    o.traverse((m) => { if (m.isMesh) for (let i = 0; i < m.geometry.attributes.position.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld)); });
    return all;
  };

  it('moves every one of them that moves, by 2.5 mm or more somewhere on it, and puts it back', () => {
    const m = quads[id];
    for (const [name, work] of Object.entries(CONTROLS_ON[id])) {
      const o = m.getObjectByName(name);
      expect(o, name).toBeTruthy();
      if (!work) continue;
      work(m, 0);
      const rest = corners(o);
      work(m, 1);
      const worked = corners(o);
      expect(Math.max(...rest.map((p, i) => p.distanceTo(worked[i]))), name).toBeGreaterThan(0.0025);
      work(m, 0);
      expect(Math.max(...corners(o).map((p, i) => p.distanceTo(rest[i]))), `${name} back`).toBeLessThan(1e-6);
    }
    poseBarPod(m, {});
  });

  it('shows you each of those on the bars from the seat', () => {
    const m = quads[id];
    m.updateMatrixWorld(true);
    const solid = [];
    m.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    const eye = m.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    const bars = m.getObjectByName('handlebars');
    const names = Object.keys(CONTROLS_ON[id]).filter((name) => bars.getObjectByName(name));
    expect(names.length).toBe(7);
    const hidden = names.filter((name) => {
      const mine = new Set();
      bars.getObjectByName(name).traverse((o) => { if (o.isMesh) mine.add(o); });
      return corners(bars.getObjectByName(name)).filter((p, i) => {
        if (i % 3) return false;
        ray.set(eye, p.clone().sub(eye).normalize());
        ray.far = eye.distanceTo(p) + 0.003;
        return mine.has(ray.intersectObjects(solid, false)[0]?.object);
      }).length < 4;
    });
    expect(hidden).toEqual([]);
  });

  it('prints the plate in the middle on its housing, and has the key or the tether\'s cap let into it, not standing off in the air', () => {
    const m = quads[id];
    m.updateMatrixWorld(true);
    const dash = m.getObjectByName('dash');
    const [box] = dash.children.filter((o) => o.isMesh && !o.material.map);
    const inDash = (o) => corners(o).map((p) => dash.worldToLocal(p));
    const front = Math.min(...inDash(box).map((p) => p.z)); // the rider's side is -z
    const print = dash.children.find((o) => o.isMesh && o.material.map);
    const off = front - Math.max(...inDash(print).map((p) => p.z));
    expect(off).toBeGreaterThan(0.0002);
    expect(off).toBeLessThan(0.0012);
    const part = inDash(m.getObjectByName(id === 'hornet' ? 'switchKey' : 'tetherCord')).filter((p) => Math.abs(p.x) < 0.014 && Math.abs(p.y) < 0.034);
    expect(Math.max(...part.map((p) => p.z))).toBeGreaterThan(front - 0.0002);
  });

  it('runs every cable and hose on its bars from inside one part to inside another, no cut end to be seen', async () => {
    const m = quads[id];
    const mats = {};
    const MAT = new Proxy(mats, { get: (_, k) => (mats[k] ??= new THREE.MeshStandardMaterial()) });
    const lens = new THREE.MeshStandardMaterial();
    const place = { u: [0, 1], v: [0, 1] };
    const bars = id === 'hornet'
      ? (await import('../src/vehicle/hornetBars.ts')).buildHornetBars(MAT, lens, { silver: lens, print: lens, pad: place, oil: place })
      : (await import('../src/vehicle/adderBars.ts')).buildAdderBars(MAT, lens);
    m.updateMatrixWorld(true);
    m.getObjectByName('handlebars').matrixWorld.decompose(bars.position, bars.quaternion, bars.scale);
    bars.updateMatrixWorld(true);
    const [tubes, solids] = [[], []];
    bars.traverse((o) => { if (o.isMesh && o.material === mats.rubber && !/^grip/.test(o.name) && tubeEnds(o).length === 2) { o.name ||= 'a hose'; tubes.push(o); } });
    m.traverseVisible((o) => { if (o.isMesh && !o.material.transparent) solids.push(o); });
    expect(tubes.length).toBeGreaterThan(2);
    expect(openTubeEnds(tubes, solids)).toEqual([]);
  });
});

describe.each(['hornet', 'adder', 'tz65'])('the %s starts on its kickstart', (id) => {
  it('is a kick on the cord\'s key, by its prompt and its page, with no cord in the model', () => {
    const { pullStart, kickStart } = specOf(id).engine;
    expect([pullStart, kickStart]).toEqual([true, true]);
    const names = [];
    quads[id].traverse((o) => names.push(o.name));
    expect(names.filter((n) => /recoil|pullHandle|cord(?!$)|^cord/i.test(n) && n !== 'tetherCord')).toEqual([]);
    expect(names).toContain('kickStart');
    expect(Object.fromEntries(mods.vehicleFacts(specOf(id))).Starting).toBe(id === 'tz65' ? 'A kickstart (O)' : 'The key and the starter, a kickstart (O)');
  });

  it('starts for you: hold O and let go, and the pedal swings down with its foot turned out, and home again', () => {
    const { q, engine, pedal, foot, swung, step } = parked(id);
    engine.battery = 1; // (a flat one won't keep a spark at idle)
    const held = new Set();
    q.remoteInput = keys(held); // stood beside it
    step();
    expect(pedal.rotation.x).toBeCloseTo(0);
    held.add('KeyO');
    for (let i = 0; i < 42; i++) step();
    expect(engine.isRunning).toBe(false);
    expect(pedal.rotation.x).toBeGreaterThan(0.1); // drawn up a little first
    held.clear();
    for (let i = 0; i < 120; i++) step();
    expect(engine.isRunning).toBe(true);
    expect(engine.caughtBy).toBe('pull');
    expect(swung.least).toBeLessThan(-2.2); // right down
    expect(swung.folded).toBeLessThan(-1.0);
    expect(pedal.rotation.x).toBeCloseTo(0, 1);
    expect(foot.rotation.y).toBeCloseTo(0, 1);
  });

  it('starts for a girl on a flat battery, her right foot on the pedal and no hand on a cord', () => {
    const { q, engine, swung, step } = parked(id);
    const a = new mods.StartingAttempt(q, { random: () => 0.5, params: { ...mods.DEFAULT_STARTING_PARAMS, pullWhenFlat: 1 } });
    const hands = new mods.ControlHands(mods.DEFAULT_CONTROL_HANDS_PARAMS, () => 0.5);
    const seen = new Set();
    for (let i = 0; i < 60 * 25 && !engine.isRunning; i++) {
      const events = a.update(1 / 60);
      hands.update(1 / 60, { attempt: a, events, choke: q.choke, kick: q.engine.params.kickStart });
      for (const m of [hands.hand, hands.foot]) if (m) seen.add(m.control);
      step();
    }
    expect(engine.isRunning).toBe(true);
    expect(swung.least).toBeLessThan(-0.5);
    expect(seen).toContain('kick');
    expect(seen).not.toContain('cord');
    expect(mods.CONTROLS.kick.limb).toBe('foot');
  });

  it('swings right down to the footpeg, and neither the arm nor the turned-out foot goes through anything on the way', () => {
    const model = quads[id];
    const pedal = model.getObjectByName('kickStart');
    const foot = model.getObjectByName('kickFoot');
    const own = new Set();
    pedal.traverse((o) => own.add(o));
    const others = [];
    model.traverseVisible((o) => { if (o.isMesh && !own.has(o) && !/beam|halo|glow/i.test(o.name)) others.push(o); });
    const corners = (o) => { const p = o.geometry.attributes.position; const ix = o.geometry.index; return Array.from({ length: ix ? ix.count : p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld)); };
    const reach = new THREE.Box3();
    const fixed = [];
    const at = new THREE.Vector3();
    const ray = new THREE.Raycaster();
    const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    model.updateMatrixWorld(true);
    pedal.getWorldPosition(at);
    reach.setFromCenterAndSize(at, new THREE.Vector3(0.5, 0.5, 0.5));
    for (const o of others) { // what is near the pedal, as loose triangles, so each step is quick
      const c = corners(o);
      const near = [];
      for (let i = 0; i < c.length; i += 3) if (reach.intersectsTriangle(new THREE.Triangle(c[i], c[i + 1], c[i + 2]))) near.push(c[i], c[i + 1], c[i + 2]);
      if (near.length) fixed.push(Object.assign(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(near), both), { name: o.name || 'unnamed' }));
    }
    const cut = (tris, meshes, away) => {
      const names = [];
      for (let i = 0; i < tris.length; i += 3) {
        for (let e = 0; e < 3; e++) {
          const a = tris[i + e];
          const way = tris[i + ((e + 1) % 3)].clone().sub(a);
          const far = way.length();
          if (far < 1e-5) continue;
          ray.set(a, way.divideScalar(far));
          ray.far = far;
          for (const h of ray.intersectObjects(meshes, false)) if (h.point.distanceTo(at) > away) names.push(h.object.name);
        }
      }
      return names;
    };
    const through = new Set();
    let lowest = 9;
    for (let k = -1; k <= 24; k++) {
      pedal.rotation.x = k < 0 ? 0.12 : (pedal.userData.sweep * k) / 24;
      foot.rotation.y = k === 0 ? 0 : foot.userData.fold;
      model.updateMatrixWorld(true);
      const swinging = [];
      pedal.traverse((o) => { if (o.isMesh) swinging.push(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(corners(o)), both)); });
      for (const m of swinging) for (const n of cut(corners(m), fixed, 0.045)) through.add(`${n} at ${k}`); // its shaft goes into the engine
      for (const m of fixed) if (cut(corners(m), swinging, 0.045).length) through.add(`${m.name} into it at ${k}`);
      lowest = Math.min(lowest, foot.getWorldPosition(new THREE.Vector3()).y);
    }
    const peg = model.getObjectByName('pegRight').getWorldPosition(new THREE.Vector3()).y;
    pedal.rotation.x = 0;
    foot.rotation.y = 0;
    model.updateMatrixWorld(true);
    expect([...through]).toEqual([]);
    expect(Math.abs(lowest - peg)).toBeLessThan(0.03);
  }, 60000);

  it('keeps her boot on the pedal all the way down and back up', async () => {
    const { q, engine, pedal, swung, step } = parked(id);
    const { buildAllGirls } = await import('./helpers/girlModels.js');
    for (const { rig } of await buildAllGirls()) {
      const a = new mods.StartingAttempt(q, { random: () => 0.5, params: { ...mods.DEFAULT_STARTING_PARAMS, pullWhenFlat: 1 } });
      const root = rig.root ?? rig.group;
      const her = Object.create(mods.controlHandsMethods, Object.getOwnPropertyDescriptors({ quad: q, rig, root, attempt: a, chance: () => () => 0.5, fsm: { is: (s) => s === 'starting' }, attend: () => {} }));
      const spot = mods.Companion.prototype.startPoint.call({ world: { heightAt: () => 0 }, params: { startPullWhenFlat: 1 }, root, scene: null, nearSide: () => 1 }, q);
      root.position.copy(spot.position);
      root.rotation.y = spot.facing;
      root.updateMatrixWorld(true);
      swung.least = 0;
      let worst = 0;
      let watched = 0;
      const rest = rig.bones.RightFoot.parent.parent.quaternion.clone();
      for (let i = 0; i < 60 * 12 && swung.least > -2.2 || Math.abs(pedal.rotation.x) > 0.2; i++) {
        a.update(1 / 60);
        step();
        rig.bones.RightFoot.parent.parent.quaternion.copy(rest);
        her.poseControlHands(1 / 60);
        if (pedal.rotation.x > -0.2) continue;
        watched++;
        const boot = rig.bones.RightFoot.getWorldPosition(new THREE.Vector3());
        const on = her.controlPoint(q, 'kick', new THREE.Vector3());
        worst = Math.max(worst, Math.abs(boot.distanceTo(on) - Math.hypot(0.085, 0.11)));
      }
      expect(watched).toBeGreaterThan(20);
      expect(worst).toBeLessThan(0.02);
      engine.setIgnition(false); // stopped for the next girl, who turns it on herself
      for (let i = 0; i < 180; i++) step();
      engine.battery = 0;
    }
  }, 120000);

  it('has her stand on the pedal\'s side of it, facing it', () => {
    const at = mods.pullCordAt({ model: quads[id], engine: { params: { pullStart: true, kickStart: true }, starterDead: true } }, true);
    expect(at.x).toBeLessThan(-0.1); // its right
  });

  it('loads a save from when it had a cord, its starting faults and all, and still starts on the kick', () => {
    const { q, engine } = parked(id);
    const unit = { id, spec: specOf(id), engine, quad: q, faults: {} };
    engine.batteryOut = true;
    engine.battery = 0.1;
    const saved = JSON.parse(JSON.stringify(mods.captureVehicle(unit)));
    const next = parked(id);
    mods.restoreVehicle({ id, spec: specOf(id), engine: next.engine, quad: next.q, faults: {} }, saved);
    expect(next.engine.batteryOut).toBe(true);
    expect([next.engine.params.pullStart, next.engine.params.kickStart]).toEqual([true, true]);
    expect(next.engine.pull(0.6)).toBeGreaterThan(0);
  });

  it('keeps its own kick with another quad\'s engine in, and with one kept in a save from when it had a cord', () => {
    const own = specOf(id).engine;
    const from = (was) => ({ from: 'asp', label: 'pink quad', params: { ...mods.DEFAULT_ENGINE_PARAMS, ...own, kickStart: was, maxRpm: 9000 }, audio: {} });
    const unit = () => ({ id, spec: specOf(id), engine: { params: { ...mods.DEFAULT_ENGINE_PARAMS, ...own }, temperature: 0 }, audio: { params: {} }, quad: { params: {}, faults: { leave: () => {} } } });
    const fitted = unit();
    mods.fitEngine(fitted, from(false), 1, { swapBotchedRoughness: 0, botchedLevel: 0 });
    expect([fitted.engine.params.kickStart, fitted.engine.params.maxRpm]).toEqual([true, 9000]);
    const kept = unit();
    mods.restoreSwap(kept, from(undefined));
    expect([kept.engine.params.kickStart, kept.engine.params.maxRpm]).toEqual([true, 9000]);
  });
});

describe('nobody rides behind you on the Adder', () => {
  it('has no place, pad, strap or foot marks on it, and its page says one seat', () => {
    const names = [];
    quads.adder.traverse((o) => names.push(o.name));
    expect(names.filter((n) => /pillion(?!Camera)|grabStrap/i.test(n))).toEqual([]);
    expect(quads.hornet.getObjectByName('pillionAnchor')).toBeTruthy(); // the Hornet's stays
    expect(parked('adder').q.hasPillion).toBe(false);
    expect(Object.fromEntries(mods.vehicleFacts(specOf('adder'))).Seats).toBe('One');
  });

  it('lets neither girl on it, whether you ask, she chooses, or you ride off', () => {
    const { q } = parked('adder');
    const her = {
      seatOff: () => false, avoidsFriendOn: () => false, refusesStorm: () => false, motMind: () => 'fine', takenByOther: () => false, friendDriving: () => null, quad: q,
      voice: { say: vi.fn() }, fsm: { transition: vi.fn() },
    };
    for (const girl of ['amy', 'jess']) {
      const c = { ...her, character: { id: girl } };
      expect(mods.Companion.prototype.canRidePillion.call(c, q)).toBe(false);
      mods.Companion.prototype.requestMount.call(c, q);
      expect(c.fsm.transition).not.toHaveBeenCalled();
      expect(c.voice.say).not.toHaveBeenCalled();
      // You ride off on it for long enough that she would ask to come: she stays where she is and nothing is said.
      const r = new mods.Requests({ ...mods.DEFAULT_REQUEST_PARAMS }, () => 0);
      const you = { x: 0, z: 0 };
      const ride = (ridden) => r.joiner(mods.DEFAULT_REQUEST_PARAMS.joinDelay, { ridden, girls: [{ id: girl, x: 2, z: 2, free: true }], you });
      expect(ride({ id: 'adder', hasPillion: q.hasPillion, pillion: null })).toBe(null);
      expect(ride({ id: 'adder', hasPillion: q.hasPillion, pillion: null })).toBe(null);
    }
  });
});

describe('what she says of a pull', () => {
  it('says nothing of a cord when it is a kickstart, and still does when it is a cord', () => {
    for (const [kickStart, said] of [[true, []], [false, ['startPull']]]) {
      const say = vi.fn();
      mods.CompanionVoice.prototype.watchStarting.call({ say, companion: { startEvents: ['pull'], character: { id: 'jess' }, quad: { engine: { params: { kickStart } } } }, view: { units: [] } });
      expect(say.mock.calls.map((c) => c[0])).toEqual(said);
    }
  });
});
