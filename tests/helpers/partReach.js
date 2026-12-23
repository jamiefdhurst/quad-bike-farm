import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import { Bench } from '../../src/workshop/bench.ts';
import { HandJobHost } from '../../src/workshop/handJobHost.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS } from '../../src/workshop/benchJobs.ts';
import { ToolKit } from '../../src/items/toolKit.ts';
import { Interaction } from '../../src/interaction/interaction.ts';
import { JOB_SPECS, jobSpec, WHEEL_JOB_KINDS, BRAKE_JOB_KINDS } from '../../src/workshop/handJob.ts';
import { floorUnder, lookAt, middleOf, offReport, placesToStand } from '../../src/workshop/partReach.ts';
import { SHED_JOBS } from '../../src/workshop/shedJobs.ts';
import { PIT_DEPTH } from '../../src/workshop/pitShape.ts';
import { barnRaw } from '../../src/world/barnPlan.ts';
import { settledWheels } from '../../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../../src/vehicle/vehicleParams.ts';
import { poseBonnet } from '../../src/vehicle/engineBay.ts';
import { poseSeat } from '../../src/vehicle/underSeat.ts';
import { poseUtvBed } from '../../src/vehicle/utvModel.ts';
import { addSpotlamps, setSpotlamps } from '../../src/vehicle/spotlampModel.ts';
import { addSnorkel } from '../../src/vehicle/snorkelModel.ts';
import { addSnowBlade, setSnowBlade } from '../../src/vehicle/snowBladeModel.ts';
import { PlasticMarks } from '../../src/vehicle/plasticMarks.ts';
import { Workshop } from '../../src/workshop/workshop.ts';
import { YardPick } from '../../src/workshop/yardPick.ts';
import { applyIdle } from '../../src/vehicle/quadVariation.ts';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/engineParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../../src/vehicle/fuelSystem.ts';
import { TyreSet } from '../../src/vehicle/tyres.ts';
import { faultKindsFor } from '../../src/vehicle/faults.ts';
import { ALL_SPECS, buildAllModels, fakeCanvas } from './vehicleModels.js';
import { IN_THE_AIR, inTheAir } from './partsInTheAir.js';

// Whether every part a vehicle's jobs by hand are on can be found and pointed at (#1878): the vehicle's real model at the bench in a
// stand-in game whose Interaction is the game's own, every job it has gone through a step at a time, and at each step its part measured
// as #2117's report measures one (partReach.ts), from somewhere you can stand; and the same for the toolbox standing open in the yard. The
// tests that use it (reachSuite) are split by family of vehicle so that none takes long: tests/handJobReachQuads.test.js and
// tests/handJobReachOthers.test.js, which between them have every vehicle.

/** You, as the player's params have you: your reach to anything and your eye above your feet (player/playerParams.ts). */
const YOU = { interactRange: 3.2, eyeHeight: 1.62 };
/** How near the part a drawn mesh met on the look's line is still the part, or what it sits on (a marker on a carb's face). */
const ON_IT = 0.06;
/** The inspection pit's opening, as the barn's plan has it (its width across, halfZ). */
const PIT = barnRaw().shed.value.pit;

/**
 * Vehicles `ids` built (tests/helpers/vehicleModels.js buildAllModels), with the barn finds' tarps to put on them: the old bike's, and the
 * rusty quad, which is a Farm 300 underneath (as tests/benchHand.test.js has it), as no other test builds it whole. Call from a beforeAll.
 */
export async function vehiclesFor(ids) {
  const built = await buildAllModels(ids);
  if (ids.includes('rusty')) {
    const farm300 = (await buildAllModels(['farm300']))[0];
    built.push({ ...farm300, id: 'rusty' });
  }
  const { buildTarp } = await import('../../src/vehicle/rustyLook.ts');
  for (const b of built) b.tarp = JOB_SPECS[b.id]?.jobs.tarp ? buildTarp : null;
  return ids.map((id) => built.find((b) => b.id === id));
}

/**
 * The vehicle at the bench in a stand-in game, as tests/benchHand.test.js has it, with the real Interaction choosing what you look at and
 * the vehicle's own target, a box round it: `built` is one of vehiclesFor's. Its wheels stand where it settles on them, as a vehicle that
 * has run a frame has them (a model is built with them at its origin), and its bonnet is up, as it has to be for anything under it.
 */
export function standIn(built) {
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), getElementById: () => null, body: { classList: { add() {}, remove() {} } } });
  const { id, model, layout, spec } = built;
  model.scale.setScalar(spec?.scale ?? 1); // drawn at its size in the game (quad.ts buildQuadLook): the Asp is a small quad's model
  for (const p of settledWheels(layout, { ...DEFAULT_VEHICLE_PARAMS, ...spec?.vehicle }, spec?.scale ?? 1)) model.getObjectByName(p.name)?.position.set(p.x, p.y, p.z);
  poseBonnet(model, 1);
  // The kit the game puts on a vehicle that can have it (quad.ts buildQuadLook), for the jobs that fit it or take it off.
  const jobs = JOB_SPECS[id]?.jobs ?? {};
  if (jobs.spotlamps && !model.userData.spotGroup) addSpotlamps(model);
  if (jobs.snorkel && !model.getObjectByName('snorkelBase')) addSnorkel(model);
  if (jobs.snowBlade && !model.userData.snowBlade) addSnowBlade(model);
  model.updateMatrixWorld(true);
  const unit = {
    id, label: id, name: id, model: id, spec: { id },
    engine: { isRunning: false, state: 'off', wear: 0.4, fouling: 0.6, mixture: 0, rich: 0, oilRich: 0, params: { strokes: 4 } },
    quad: { model, speed: 0, faults: { plasticPiece: 0 }, position: new THREE.Vector3(), layout },
  };
  if (jobs.plasticTie) unit.quad.plasticMarks = new PlasticMarks(model, layout.wheels); // the first piece cracked, for the job that ties it
  const items = [];
  const interaction = new Interaction();
  const add = interaction.add.bind(interaction);
  interaction.add = (item) => (items.push(item), add(item));
  const kit = new ToolKit();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  scene.add(camera);
  const shelf = { count: () => 9, take() {} };
  const game = {
    scene, camera, interaction,
    hud: { toast: vi.fn() }, audioHub: { useCue: vi.fn() },
    player: { isRiding: false, position: new THREE.Vector3(), yaw: 0, pitch: 0, params: { ...YOU } },
    input: { isDown: () => false, wasPressed: () => false },
    spares: shelf, companions: [], notice: vi.fn(), notebook: { note: vi.fn() }, girlBenchFinished: vi.fn(), farmJobs: { serviceJobNoted: vi.fn() },
    toolBoard: { kit, models: {}, sync: vi.fn(), benchWhyNot: (slots) => kit.whyNot(slots, true) },
    world: { layout: { bench: { x: 0, z: 0, yaw: 0, length: 2, height: 0.9 } }, heightAt: () => 0 },
    power: { batteryOut: vi.fn(), batteryIn: vi.fn() },
  };
  const bench = Object.assign(Object.create(Bench.prototype), {
    game, params: { ...DEFAULT_BENCH_PARAMS }, unit, job: null, row: 0, held: null, partModel: null, laid: null, hidden: [], services: new Map(),
    render: () => {}, canBegin: () => true, stillFound: () => false, close: vi.fn(function () { this.unit = null; this.job = null; }),
  });
  bench.hand = new HandJobHost(game, bench);
  // The vehicle's own target: a box round what is drawn, as quad.ts puts one round every vehicle, below the parts in priority.
  const box = drawnBox(model);
  const size = box.getSize(new THREE.Vector3());
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ visible: false }));
  model.worldToLocal(proxy.position.copy(box.getCenter(new THREE.Vector3())));
  model.add(proxy);
  if (built.tarp && !model.getObjectByName('tarp')) (model.getObjectByName('bodyRoot') ?? model).add(built.tarp(model));
  model.updateMatrixWorld(true);
  unit.quad.proxy = proxy;
  const vehicle = interaction.add({ unit, target: proxy, prompt: () => `Ride the ${id}`, feedback: 'own', interact: () => {} });
  return { id, model, layout, unit, game, bench, host: bench.hand, kit, items, interaction, vehicle, itemFor: (key) => items.find((i) => i.target === bench.hand.proxies[key]) };
}

/** Whether `o` is drawn: a visible mesh whose material shows (not an unseen target, nor a headlamp's beam, light added over the scene). */
function isDrawn(o) {
  return !!o.isMesh && o.visible && (Array.isArray(o.material) ? o.material : [o.material]).some((m) => m?.visible && m.blending !== THREE.AdditiveBlending);
}

/** The box round what is drawn of `model` and shown, in world space. */
function drawnBox(model) {
  const box = new THREE.Box3();
  const b = new THREE.Box3();
  const walk = (o) => {
    if (!o.visible) return;
    if (isDrawn(o)) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    }
    for (const c of o.children) walk(c);
  };
  model.updateMatrixWorld(true);
  walk(model);
  return box;
}

/** Every job by hand `id` has, as [kind, wheel name or null]: a wheel's, a brake's or the crash damage's once on each wheel it has. */
export function jobsOn(id, layout) {
  const spec = JOB_SPECS[id];
  if (!spec) return [];
  return Object.keys(spec.jobs).flatMap((kind) => {
    const onWheel = WHEEL_JOB_KINDS.includes(kind) || BRAKE_JOB_KINDS.includes(kind) || kind === 'crash';
    return onWheel ? layout.wheels.map((w) => [kind, w.name]) : [[kind, null]];
  });
}

/**
 * The vehicle as the game draws it each frame while the job is on (quad.ts): a pair of spotlamps or the snow blade shown as far as the job
 * has fitted it (setSpotlamps, setSnowBlade read what the host's sync left), the blade on to begin with for the job that takes it off.
 */
function drawFrame(s) {
  const kind = s.host.hand?.kind;
  if (s.model.userData.spotGroup) setSpotlamps(s.model, false, 0);
  if (s.model.userData.snowBlade) setSnowBlade(s.model, { fitted: kind === 'snowBladeOff', footHeight: 0.3, yaw: () => 0 });
  s.model.updateMatrixWorld(true);
}

/** Starts job `kind` by hand on the vehicle (on `wheel` for a wheel's), with every step it has, as the host starts one. False with no spec. */
export function startJob(s, kind, wheel = null) {
  let spec = wheel ? jobSpec(s.id, kind, { wheel }) : jobSpec(s.id, kind);
  if (!spec) return false;
  // The tyres' valves only on the wheels it has, as the host's tuneSpec has them (a bike's two).
  const has = new Set(s.layout.wheels.map((w) => w.name.replace(/^wheel_/, '')));
  const only = Object.entries(spec.steps).filter(([, a]) => !(a && /^valve_/.test(a.on) && !has.has(a.on.slice(6)))).map(([id]) => id);
  if (only.length < Object.keys(spec.steps).length) spec = jobSpec(s.id, kind, { only });
  // The seat on (measureJob takes it off for a part under it), and a barn find's tarp on only for the job that takes it off.
  poseSeat(s.model, 0);
  const tarp = s.model.getObjectByName('tarp');
  if (tarp) tarp.visible = kind === 'tarp';
  s.model.updateMatrixWorld(true);
  s.host.start(s.unit, new BenchJob(kind, s.bench.params, s.game.spares), spec);
  drawFrame(s);
  return true;
}

/** The radius of the unseen ball each part's target is (handJobHost.ts proxyShape), in the world: a vehicle drawn smaller has smaller balls. */
export function ballRadius(s) {
  return s.host.proxyShape.parameters.radius * s.model.getWorldScale(new THREE.Vector3()).x;
}

/**
 * How far `at` is from the nearest surface drawn under `roots` (the vehicle, and the scene a wheel off lies in), leaving out the meshes in
 * `skip` (the targets), up to `cap` metres, or 0 inside one of the part's `own` meshes that shuts it in: a target further than its own
 * radius from anything drawn is a ball in the air beside its part, not on it (#1878).
 */
export function offDrawn(roots, at, skip, own = new Set(), cap = 0.2) {
  let best = cap;
  const box = new THREE.Box3();
  const tri = new THREE.Triangle();
  const near = new THREE.Vector3();
  const walk = (o) => {
    if (!o.visible || skip.has(o) || best === 0) return;
    if (isDrawn(o) && o.geometry?.attributes.position) {
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (own.has(o) && box.containsPoint(at) && inside(o, at)) best = 0; // in its own solid part (a seat, a battery): on it
      else if (box.distanceToPoint(at) < best) {
        const pos = g.attributes.position;
        const index = g.index;
        const count = index ? index.count : pos.count;
        const corner = (i, v) => v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
        for (let i = 0; i + 2 < count; i += 3) {
          corner(i, tri.a);
          corner(i + 1, tri.b);
          corner(i + 2, tri.c);
          best = Math.min(best, tri.closestPointToPoint(at, near).distanceTo(at));
        }
      }
    }
    for (const c of o.children) walk(c);
  };
  for (const root of roots) walk(root);
  return best;
}

/** What `node` and everything under it is: a part's own meshes. */
function ownOf(node) {
  const own = new Set();
  node?.traverse((o) => own.add(o));
  return own;
}

/** Whether `at` is shut in by mesh `m`: a look from it every way along the axes meets it (its faces counted from either side). */
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((a) => new THREE.Vector3(...a));
function inside(m, at) {
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  const sides = mats.map((mat) => mat.side);
  for (const mat of mats) mat.side = THREE.DoubleSide;
  const ray = new THREE.Raycaster(at, AXES[0], 0, 5);
  let shut = true;
  for (const a of AXES) {
    ray.set(at, a);
    if (!ray.intersectObject(m, false).length) {
      shut = false;
      break;
    }
  }
  mats.forEach((mat, i) => (mat.side = sides[i]));
  return shut;
}

/** The middle of part `key`'s target in world space, or null when it has none on the model. */
function ballAt(s, key) {
  const p = s.host.proxies[key];
  return p?.parent ? p.getWorldPosition(new THREE.Vector3()) : null;
}

/** A mesh's name, or its nearest named parent's: what is in the way, in words. */
function named(o) {
  for (let p = o; p; p = p.parent) if (p.name) return p.name;
  return 'something unnamed';
}

/**
 * What you'd see in the way of the step's part `key` from `eye`, looking at `at`, once the game has drawn the job as it does with you stood
 * there (HandJobHost.glow and seeThrough), so what it draws over the bodywork and what it cuts away are not in the way: the vehicle's drawn
 * meshes the look meets before the part's own, or, for a spot that draws nothing of its own (a marker, a screw on a carb), before a few
 * centimetres short of it. Not for a whole part (a tarp), which is its own shape.
 */
function inTheWay(s, key, eye, at, drawn) {
  const { host, model, game } = s;
  if (!drawn) return [];
  game.camera.position.copy(eye);
  game.camera.updateMatrixWorld(true);
  host.glow(0);
  host.seeThrough(1);
  const own = new Set();
  host.nodes[key]?.traverse((o) => own.add(o));
  if (key === 'plug' && host.plug) host.plug.traverse((o) => own.add(o)); // the plug in its seat is the plug
  const proxies = new Set(Object.values(host.proxies));
  const over = (m) => {
    const mat = Array.isArray(m.material) ? null : m.material;
    return host.faded.has(m) || (host.xrayed.has(m) && mat?.depthTest === false && !own.has(m));
  };
  const meshes = [];
  const walk = (o) => {
    if (!o.visible || proxies.has(o)) return;
    if (isDrawn(o) && !over(o)) meshes.push(o);
    for (const c of o.children) walk(c);
  };
  walk(model);
  const ray = new THREE.Raycaster(eye, at.clone().sub(eye).normalize(), 0, eye.distanceTo(at) + ON_IT);
  const hits = ray.intersectObjects(meshes, false);
  const first = hits.findIndex((h) => own.has(h.object));
  const before = (first < 0 ? hits.filter((h) => h.distance < eye.distanceTo(at) - ON_IT) : hits.slice(0, first)).map((h) => h.object);
  host.unfade();
  host.unglow();
  return [...new Set(before.map(named))];
}

/**
 * Where you stand down in the inspection pit (workshop/pitShape.ts) with `model` over it, as the pit's own jobs are done (shedJobs.ts
 * `piece: 'pit'`): along the vehicle's middle, within the pit's width less your own, eye at the pit's floor plus your eye height, within
 * `reach` of `at`, nearest first.
 */
export function pitPlaces(model, at, reach) {
  const floor = floorUnder(model) - PIT_DEPTH;
  const across = PIT.halfZ - 0.3; // your half width (the capsule) in from its sides
  const out = [];
  for (let z = -2.5; z <= 2.5; z += 0.1) {
    for (const x of [-across, 0, across]) {
      const feet = model.localToWorld(new THREE.Vector3(x, 0, z)).setY(floor);
      const eye = feet.clone().setY(floor + YOU.eyeHeight);
      if (eye.distanceTo(at) <= reach) out.push({ feet, eye, pit: true });
    }
  }
  return out.sort((p, q) => p.eye.distanceTo(at) - q.eye.distanceTo(at));
}

/**
 * Step part `key` measured, the job as it stands at its step: whether it is on the model (with the seat taken off for one under it),
 * whether a look dead on at what you look at on it (middleOf), from eye height where you can stand within its reach (nearest first),
 * gives the part through the game's own choosing, and what is in the way of that look (inTheWay). Where no place's look gives it, what
 * the nearest place's lands on.
 */
function measureStep(s, key, stepId) {
  const { host, model } = s;
  const hand = host.hand;
  const line = { key, step: stepId, name: hand.parts[key]?.name ?? key, onModel: !!host.nodes[key], reached: null, landsOn: null, blocked: [], stand: null };
  if (hand.parts[key]?.fixture) return { ...line, fixture: true }; // the parts washer stands in the barn, not on the vehicle
  let item = s.itemFor(key);
  if ((!line.onModel || !item?.isAvailable()) && (model.userData.seatLift || s.id === 'yak')) {
    // A part under the seat or the Yak's bed: built the first time it comes off or tips up, and in sight only while it is. You'd lift it.
    if (model.userData.seatLift) poseSeat(model, 1);
    else poseUtvBed(model, { tip: 1, gate: 0 });
    model.updateMatrixWorld(true);
    host.findParts();
    model.updateMatrixWorld(true);
    line.onModel = !!host.nodes[key];
    line.seatOff = true;
    item = s.itemFor(key);
  }
  if (!line.onModel || !item) return line;
  line.reached = false;
  if (!item.isAvailable()) {
    line.landsOn = 'nothing: it is not there to be looked at';
    return line;
  }
  const set = host.targetSet();
  const part = set.parts.find((p) => p.key === key);
  const at = middleOf(part, set.parts);
  const world = { ...host.reachWorld(model), range: YOU.interactRange, eyeHeight: YOU.eyeHeight };
  const reach = item.range?.() ?? world.range;
  const places = placesToStand(at, model, { reach, eyeHeight: world.eyeHeight });
  if (SHED_JOBS[hand.job.kind]?.piece === 'pit') places.push(...pitPlaces(model, at, reach));
  if (!places.length) line.landsOn = 'nothing: nowhere to stand within reach';
  // A target is on what it is for, or by it: no further from anything drawn than its own radius (a whole part is its own shape; a part
  // off the vehicle is pointed at where it goes, and a wheel off lies on the floor in the scene).
  if (!hand.parts[key]?.whole && !host.off[key] && !hand.act?.back) line.off = offDrawn([model, s.game.scene], ballAt(s, key), new Set(Object.values(host.proxies)), ownOf(host.nodes[key]));
  // The first place whose look gives the part with nothing in the way of seeing it; else the first whose look gives it, and what is in its way.
  const drawn = !hand.parts[key]?.whole;
  for (const [i, place] of places.entries()) {
    const got = lookAt(place.eye, at, world);
    if (got === item) {
      const blocked = inTheWay(s, key, place.eye, at, drawn);
      if (!line.reached) Object.assign(line, { reached: true, stand: place, blocked });
      if (!blocked.length) Object.assign(line, { stand: place, blocked });
      if (!blocked.length) break;
      continue;
    }
    if (i > 0) continue;
    const other = Object.keys(host.proxies).find((k) => s.itemFor(k) === got);
    line.landsOn = !got ? 'nothing' : got === s.vehicle ? 'the vehicle' : `the ${hand.parts[other]?.name ?? other ?? 'something else'}`;
  }
  return line;
}

/**
 * Pairs of the job's parts offered at once (neither taken off while the other is worked) whose balls are nearer than one radius apart, so
 * each is more than half inside the other, as the job starts.
 */
function overlapsOf(s) {
  const hand = s.host.hand;
  const used = Object.keys(hand.parts).filter((k) => hand.uses(k));
  const steps = hand.job.def.steps.map((st) => hand.spec.steps[st.id]).filter(Boolean);
  const offAt = (k, i) => {
    let off = false;
    for (let j = 0; j < i; j++) {
      if (steps[j].on !== k) continue;
      if (steps[j].off) off = true;
      if (steps[j].back) off = false;
    }
    return off;
  };
  const worked = (k) => steps.flatMap((st, i) => (st.on === k ? [i] : []));
  const together = (a, b) => worked(a).some((i) => !offAt(b, i)) && worked(b).some((i) => !offAt(a, i));
  const r = ballRadius(s);
  const out = [];
  for (let i = 0; i < used.length; i++) {
    for (let j = i + 1; j < used.length; j++) {
      const [a, b] = [used[i], used[j]];
      const pa = ballAt(s, a);
      const pb = ballAt(s, b);
      if (!pa || !pb || !together(a, b)) continue;
      const d = pa.distanceTo(pb);
      if (d < r) out.push({ a, b, d });
    }
  }
  return out;
}

/**
 * The job on now gone through a step at a time and measured (#1878): `overlaps` as it starts (overlapsOf), and a line for each step's part
 * at its step (measureStep), each step then done as the host would have it done (stepDone: a cover off, the wheel on the floor), the seat
 * off or on where a step says, and a car's next plug begun.
 */
export function measureJob(s, label) {
  const { host, model } = s;
  const hand = host.hand;
  const out = { label, parts: [], overlaps: overlapsOf(s), radius: ballRadius(s) };
  for (let n = 0; hand.step && n < 80; n++) {
    const step = hand.step;
    const act = hand.act;
    if (act?.on) out.parts.push(measureStep(s, act.on, step.id));
    host.stepDone(step);
    const events = [];
    hand.job.advance(events);
    if (act?.opens !== undefined) poseSeat(model, act.opens ? 1 : 0);
    hand.skip(events);
    if (events.some((e) => e.type === 'round')) host.nextRound();
    host.sync();
    drawFrame(s);
    host.findParts();
    model.updateMatrixWorld(true);
  }
  out.finished = !hand.step; // every step gone through, so none is left unmeasured
  return out;
}

/**
 * Every job on vehicle `built` measured in turn: [{ label, parts, overlaps, finished }], with any job that threw as { label, error } and
 * one with no job by hand to start as { label, skipped }.
 */
export function measureVehicle(built) {
  const s = standIn(built);
  const out = [];
  for (const [kind, wheel] of jobsOn(built.id, built.layout)) {
    const label = `${built.id} ${kind}${wheel ? ` (${wheel})` : ''}`;
    try {
      if (!startJob(s, kind, wheel)) out.push({ label, skipped: true });
      else out.push(measureJob(s, label));
    } catch (e) {
      out.push({ label, error: String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ') });
    } finally {
      s.host.stop();
    }
  }
  return out;
}

/**
 * Vehicle `built` with the toolbox standing open by it and no job on (#1616), as tests/yardPick.test.js has it but with the real
 * Interaction and the wheels where it settles on them: every part the box offers a job on is a target at once. The seat is off, the Yak's
 * bed tipped and a bonnet up, so the parts under them are offered too.
 */
export function yardStandIn(built) {
  const s = standIn(built);
  const { model, spec } = built;
  const engine = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
  const vehicle = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
  applyIdle(engine, vehicle, spec.idleRange[0]);
  const kinds = faultKindsFor({ gearbox: spec.tractor || spec.manual ? {} : null, manual: !!spec.manual, tractor: !!spec.tractor, car: !!spec.car, utv: !!spec.utv, chainDrive: !!spec.chainDrive, engine, fuel: spec.fuel ?? {} });
  Object.assign(s.unit, { label: spec.name, spec, smoke: { params: { warmDensity: 0.2 } } });
  Object.assign(s.unit.engine, { params: engine, dayTemp: 12, dayDamp: 0.5, bore: 0, silencerOff: false, silencerBlown: 0, dieselSoak: 0 });
  Object.assign(s.unit.quad, {
    params: vehicle, tyres: new TyreSet(), liftSeat: null, tipBed: null, physics: { applyParams: vi.fn() },
    fuel: { params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel }, airLock: 0, hasWater: false, diesel: 0, bowlDiesel: 0 },
    faults: { ...s.unit.quad.faults, started: {}, levels: {}, caps: {}, canHave: (k) => kinds.has(k), fix: vi.fn(() => false) }, filter: { isClean: true, state: 'clean' },
  });
  s.kit.put('socketSet', 'box');
  s.bench.unit = null; // in the yard, not on the bench
  const toolbox = { held: false, carried: false, model: { position: new THREE.Vector3(1.2, 0, 0) } };
  Object.assign(s.game, {
    bench: s.bench, units: [s.unit], toolbox, handsFull: false, shed: null, podRack: null, utvTainted: () => false, openWheel: () => {},
    tools: { putToolboxDown: vi.fn() }, spares: { count: () => 9, has: () => true, take: vi.fn(), give: vi.fn() },
  });
  Object.assign(s.game.player, { lookEnabled: true, moveEnabled: true });
  Object.assign(s.game.toolBoard, { standingOpen: true, panelWhyNot: () => null });
  if (model.userData.seatLift) poseSeat(model, 1);
  if (built.id === 'yak') poseUtvBed(model, { tip: 1, gate: 0 });
  drawFrame(s);
  s.game.workshop = new Workshop(s.game);
  s.game.workshop.pressureWhyNot = () => null; // the compressor's line in reach (with the foot pump instead the parts are the same, #2121)
  s.pick = s.game.yardPick = new YardPick(s.game);
  s.pick.update(1);
  model.updateMatrixWorld(true);
  return s;
}

/**
 * Every part the open box offers on `s` (yardStandIn) measured as a job's step part is: whether a look dead on at it from somewhere you can
 * stand within its reach gives it, what the nearest place's lands on where none does, and which two balls overlap by more than half.
 */
export function measureYard(s, label) {
  const { host, model, pick } = s;
  const set = host.targetSet();
  const world = { ...host.reachWorld(model), range: YOU.interactRange, eyeHeight: YOU.eyeHeight };
  const parts = [];
  for (const [i, g] of pick.groups.entries()) {
    const item = s.items.find((it) => it.target === pick.proxies[i]);
    const part = set.parts[i];
    const line = { key: g.part, name: g.name, onModel: !!g.node, reached: false, landsOn: null, blocked: [] };
    const skip = new Set([...pick.proxies, ...Object.values(host.proxies)]);
    if (!part?.whole) line.off = offDrawn([model], pick.proxies[i].getWorldPosition(new THREE.Vector3()), skip, ownOf(g.node));
    const at = middleOf(part, set.parts);
    const places = placesToStand(at, model, { reach: item.range?.() ?? world.range, eyeHeight: world.eyeHeight });
    if (!places.length) line.landsOn = 'nothing: nowhere to stand within reach';
    for (const [n, place] of places.entries()) {
      const got = lookAt(place.eye, at, world);
      if (got === item) {
        line.reached = true;
        break;
      }
      if (n > 0) continue;
      const other = pick.proxies.findIndex((p) => s.items.find((it) => it.target === p) === got);
      line.landsOn = !got ? 'nothing' : got === s.vehicle ? 'the vehicle' : `the ${pick.groups[other]?.name ?? 'something else'}`;
    }
    parts.push(line);
  }
  const overlaps = [];
  const r = pick.proxyGeometry.parameters.radius * model.getWorldScale(new THREE.Vector3()).x;
  const at = pick.proxies.map((p) => p.getWorldPosition(new THREE.Vector3()));
  for (let i = 0; i < at.length; i++) {
    for (let j = i + 1; j < at.length; j++) {
      const d = at[i].distanceTo(at[j]);
      if (d < r) overlaps.push({ a: pick.groups[i].part, b: pick.groups[j].part, d });
    }
  }
  return { label, parts, overlaps, radius: r };
}

/**
 * The failures in `results`, one line each, the same part on the same job once: a part not reached dead on, bodywork in the way of the look
 * at it, a part a step is on that isn't on the model, two parts' balls overlapping by more than half, or a target further from anything
 * drawn than it is wide that isn't on the list of those that were (partsInTheAir.js).
 */
export function failures(results) {
  const out = new Set();
  for (const r of results) {
    if (r.error || r.skipped) {
      out.add(`${r.label}: ${r.error ? `threw ${r.error}` : 'has no job by hand to start'}`);
      continue;
    }
    if (r.finished === false) out.add(`${r.label}: never got to its end, so its last steps are unmeasured`);
    for (const p of r.parts) {
      if (p.fixture) continue;
      if (!p.onModel) out.add(`${r.label}: the ${p.name} (${p.key}) is not on the model`);
      else if (!p.reached) out.add(`${r.label}: the ${p.name} (${p.key}): a look lands on ${p.landsOn}`);
      if (p.blocked.length) out.add(`${r.label}: the ${p.name} (${p.key}): in the way, ${p.blocked.join(', ')}`);
      if (p.off > r.radius && !inTheAir(r.label.split(' ')[0], p.key)) out.add(`${r.label}: the ${p.name} (${p.key}): its target is ${(p.off * 100).toFixed(1)} cm from anything drawn`);
    }
    for (const o of r.overlaps) out.add(`${r.label}: the ${o.a} and the ${o.b} overlap, ${(o.d * 100).toFixed(1)} cm apart`);
  }
  return [...out];
}

/** The parts of vehicle `id` on the list of those in the air (partsInTheAir.js) whose target in `results` is now on what it is for, or not measured. */
export function backOnTheirParts(id, results) {
  const off = new Set();
  for (const r of results) for (const p of r.parts ?? []) if (p.off > r.radius) off.add(p.key);
  return Object.entries(IN_THE_AIR).filter(([key, ids]) => ids.includes(id) && !off.has(key)).map(([key]) => `${id}: the ${key} is on its part now, so comes off the list`);
}

/** The quads, the rusty one with them (tests/handJobReachQuads.test.js); every other vehicle is in tests/handJobReachOthers.test.js. */
export const REACH_QUADS = ['farm300', 'bruin', 'hornet', 'rb300', 'adder', 'asp', 't185', 'ursa', 'rusty'];

/** Every vehicle that isn't one of REACH_QUADS, a new one included as it is added. */
export function reachOthers() {
  return ALL_SPECS.map((s) => s.id).filter((id) => !REACH_QUADS.includes(id));
}

/**
 * The tests over vehicles `ids` (#1878), titled `family`: every job by hand at the bench, and the toolbox open in the yard, each part
 * reached, clear and apart, and a look 3 degrees off any part the box offers never on the vehicle (#2118). Each builds its vehicles once.
 */
export function reachSuite(family, ids) {
  describe(`every part a job is on can be found and pointed at, on ${family} (#1878)`, () => {
    const seen = new Map(); // each vehicle's measures, at the bench and in the yard, for the last test

    it('at the bench, every job: each step\'s part on the model, a look dead on at it from somewhere you can stand within reach gives it with nothing in the way, its target on or by what it is for, and no two of the job\'s parts\' targets more than half inside each other', async () => {
      const built = await vehiclesFor(ids);
      for (const b of built) {
        const results = measureVehicle(b);
        seen.set(b.id, results);
        expect(results.length, `${b.id}'s jobs`).toBe(jobsOn(b.id, b.layout).length);
        expect(results.flatMap((r) => r.parts ?? []).length, `${b.id}'s parts`).toBeGreaterThan(results.length);
        expect(failures(results), b.id).toEqual([]);
      }
    });

    it('with the toolbox open in the yard and no job on: every part it offers reached dead on, none more than half inside another, and a look 3 degrees off one never on the vehicle', async () => {
      const built = await vehiclesFor(ids);
      for (const b of built) {
        const s = yardStandIn(b);
        const result = measureYard(s, `${b.id} in the yard`);
        seen.set(b.id, [...(seen.get(b.id) ?? []), result]);
        expect(result.parts.length, `${b.id}'s parts in the yard`).toBeGreaterThan(10);
        const set = s.host.targetSet();
        const off = offReport(set.parts, s.host.reachWorld(set.model), 3).filter((l) => l.misses['the vehicle']).map((l) => `${b.id}: a look 3 degrees off the ${l.name} lands on the vehicle`);
        expect([...failures([result]), ...off], b.id).toEqual([]);
      }
    });

    it('the list of targets in the air (partsInTheAir.js) only shrinks: each part on it is still off what it is for, at the bench or in the yard', async () => {
      const built = await vehiclesFor(ids);
      for (const b of built) {
        const results = seen.get(b.id)?.some((r) => r.label.endsWith('in the yard')) ? seen.get(b.id) : [...measureVehicle(b), measureYard(yardStandIn(b), `${b.id} in the yard`)];
        expect(backOnTheirParts(b.id, results), b.id).toEqual([]);
      }
    });
  });
}
