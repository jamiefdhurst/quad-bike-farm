import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Workshop } from '../../src/workshop/workshop.ts';
import { TAP_DONE } from '../../src/workshop/handJobHost.ts';
import { YardPick } from '../../src/workshop/yardPick.ts';
import { ToolBoard } from '../../src/workshop/toolBoard.ts';
import { Toolbox } from '../../src/items/toolbox.ts';
import { TOOLS } from '../../src/items/toolKit.ts';
import { DEFAULT_LOST_PARAMS } from '../../src/items/lostThings.ts';
import { LAYOUT } from '../../src/world/layout.ts';
import { Shed } from '../../src/farm/shed.ts';
import { buildWasher } from '../../src/workshop/shedModels.ts';
import { SHED_JOBS } from '../../src/workshop/shedJobs.ts';
import { YARD_JOBS, YARD_JOB_BY_ID } from '../../src/workshop/yardJobs.ts';
import { BarnFind, jobsFor } from '../../src/vehicle/barnFind.ts';
import { Bonnet, SEAT_PARAMS, SEAT_WORDS, Seat, bonnetActs, hasBonnet, hasLiftSeat } from '../../src/vehicle/bonnet.ts';
import { poseSeat } from '../../src/vehicle/underSeat.ts';
import { poseBonnet } from '../../src/vehicle/engineBay.ts';
import { poseUtvBed } from '../../src/vehicle/utvModel.ts';
import { setSpotlamps } from '../../src/vehicle/spotlampModel.ts';
import { setSnowBlade } from '../../src/vehicle/snowBladeModel.ts';
import { JOB_SPECS } from '../../src/workshop/handJob.ts';
import { applyIdle } from '../../src/vehicle/quadVariation.ts';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/engineParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../../src/vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../../src/vehicle/fuelSystem.ts';
import { TyreSet } from '../../src/vehicle/tyres.ts';
import { faultKindsFor } from '../../src/vehicle/faults.ts';
import { DEFAULT_CHARGER_PARAMS } from '../../src/workshop/charger.ts';
import { showSilencer } from '../../src/workshop/kitYardSteps.ts';
import { aimsAt, lookAt, middleOf, placesToStand } from '../../src/workshop/partReach.ts';
import { pitPlaces, standIn, vehiclesFor } from './partReach.js';
import { HAND_JOB_STOPS } from './handJobStops.js';
import { fakeCanvas } from './vehicleModels.js';
import { Spares, DEFAULT_SPARES_PARAMS, ALL_PART_IDS } from '../../src/workshop/spares.ts';
import { NewParts } from '../../src/workshop/newParts.ts';
import { buildSparesModel } from '../../src/workshop/sparesModel.ts';
import { buildTyreRackModel } from '../../src/workshop/tyreRackModel.ts';

// A player's stand-in (#2125): it plays a job by hand as you would, going only by what the game shows. The guide under the crosshair says
// which step, which part and which tool; the stand-in fetches that tool from where it is (the tool board over the bench, the open
// toolbox's trays or its well), finds the part whose prompt offers the guide's step, stands where #2117's report says a look reaches it,
// looks at it through the game's own Interaction, and presses E, or holds it until what the game shows changes (the step moves on, the
// guide says to let go, a setting clicks) and lets go. It never reads the job's table for an answer: where the guide's words aren't enough
// to find the part or the tool, that is what it reports.
//
// The vehicle is #1878's stand-in (partReach.js standIn: its real model, the game's own Interaction, the bench's job by hand), with the
// real tool board, the real toolbox, the toolbox's jobs on the parts (Workshop, YardPick), a seat that lifts off and a bonnet that lifts.

/** You, as the player's params have you (player/playerParams.ts). */
const YOU = { interactRange: 3.2, eyeHeight: 1.62 };
/** A frame of play, in seconds: a hold is counted in these. */
const FRAME = 1 / 20;
/** Longest the stand-in holds E on one step before it calls it a step that never ends, in game seconds. */
const LONGEST_HOLD = 40;
/** How many times E on a part that did nothing is tried, with a wait between, before it calls it a step that never ends. */
const TRIES = 4;
/** How long it waits after a press for what the press started (a seat lifting off) before pressing again, in game seconds. */
const SETTLE = 3;

/** Whether a prompt (prompt.ts's shapes) says what E does, and its words. */
function promptWords(p) {
  if (!p) return { words: '', act: false, hold: false };
  if (typeof p === 'string') return { words: p, act: true, hold: false };
  if (p.action) return { words: p.action, act: true, hold: !!p.hold, keys: p.keys };
  return { words: p.info ?? p.text ?? '', act: false, hold: false, keys: p.keys };
}

/** A spares shelf with nine of everything on it, so every job by hand has its part to fetch (#2189). */
function shelf() {
  const sp = new Spares({ ...DEFAULT_SPARES_PARAMS }, () => 0.5);
  for (const id of ALL_PART_IDS) sp.counts[id] = 9;
  return sp;
}

/** The parts rack and the tyre rack, built as the barn has them, standing 4 m behind the vehicle and facing it, the tyre rack beside the other. */
function racks() {
  const had = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas() };
  try {
    const parts = buildSparesModel();
    parts.position.set(-1, 0, -4);
    const tyres = buildTyreRackModel();
    tyres.position.set(2.5, 0, -4.4);
    const tyreTarget = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 1), new THREE.MeshBasicMaterial({ visible: false }));
    tyreTarget.position.set(2.5, 1.3, -4);
    for (const r of [parts, tyres, tyreTarget]) r.updateMatrixWorld(true);
    return { parts, tyres, tyreTarget, unseen: tyreTarget.material };
  } finally {
    globalThis.document = had;
  }
}

/**
 * Vehicle `built` (one of partReach.js vehiclesFor's) in the stand-in game, at the bench or (`yard`) with the toolbox put down open by it.
 * Built on #1878's stand-in; the vehicle stands where that has it, the bench, the tool board and the toolbox where the farm's layout has them.
 */
export function playStandIn(built, { yard = false } = {}) {
  const s = standIn(built);
  const { model, spec } = built;
  const { game, unit } = s;
  const engine = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
  const vehicle = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
  applyIdle(engine, vehicle, spec.idleRange[0]);
  const kinds = faultKindsFor({ gearbox: spec.tractor || spec.manual ? {} : null, manual: !!spec.manual, tractor: !!spec.tractor, car: !!spec.car, utv: !!spec.utv, chainDrive: !!spec.chainDrive, engine, fuel: spec.fuel ?? {} });
  Object.assign(unit, { label: spec.name, spec, smoke: { params: { warmDensity: 0.2 } } });
  Object.assign(unit.engine, { params: engine, dayTemp: 12, dayDamp: 0.5, bore: 0, scuff: 0, silencerOff: false, silencerBlown: 0, dieselSoak: 0, heat: 0, soak: 0 });
  Object.assign(unit.quad, {
    params: vehicle, tyres: new TyreSet(), physics: { applyParams: vi.fn() }, tipBed: null,
    liftSeat: hasLiftSeat(spec) && model.userData.seatLift ? new Seat() : null,
    bonnet: hasBonnet(spec) ? new Bonnet(undefined, bonnetActs(spec)) : null,
    fuel: { params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel }, airLock: 0, hasWater: false, diesel: 0, bowlDiesel: 0 },
    faults: { ...unit.quad.faults, started: {}, levels: {}, caps: {}, tyre: -1, canHave: (k) => kinds.has(k), has: () => false, fix: vi.fn(() => false), leave: vi.fn(), tiePlastic: vi.fn(), plasticPieces: [], kept: {} },
    filter: { isClean: true, state: 'clean' },
    // What a finished job does to the vehicle reads these (benchJobs.ts finishJob): kit fitted, the bulbs' and blades' wear.
    snorkel: { fitted: false, canFit: true, fit: vi.fn() }, motWear: { horn: 0, renew: vi.fn() },
  });
  unit.quad.tyres.tread = { front: 0, rear: 0 }; // worn down, so new tyres are wanted and the rack has the job's own size to fetch (#2189)
  unit.audio = { params: {} }; // the engine's own sound, carried out with it (engineSwap.ts)
  // A pair of spotlamps and the snow blade, as the quad keeps them (quad.ts), for the jobs that fit them or take them off.
  const kit = JOB_SPECS[s.id]?.jobs ?? {};
  if (kit.spotlamps) unit.quad.spotlamps = { fitted: false, level: 0, canFit: true, fit: vi.fn(function () { this.fitted = true; }) };
  if (kit.snowBlade) unit.quad.snowBlade = { fitted: false, canFit: true, footHeight: 0.3, yaw: () => 0, fit: vi.fn(function () { this.fitted = true; }), remove: vi.fn(function () { this.fitted = false; }) };
  // The farm has bought the shed kit, so every job the bench can do by hand is offered: the parts washer stands beside the vehicle, as
  // tests/benchHand.test.js stands it; the compressor's hose doesn't reach this far, so the tyres take the foot pump.
  const shed = new Shed();
  for (const piece of ['compressor', 'washer', 'pit']) shed.give(piece);
  const washer = buildWasher().group;
  washer.position.set(2.65, 0, 0);
  game.scene.add(washer);
  const toasts = [];
  const keys = new Set();
  const wheels = [];
  let battery = null; // the battery in your hands: { unitId }
  Object.assign(game, {
    world: { layout: LAYOUT, heightAt: () => 0 },
    hud: { toast: vi.fn((text) => toasts.push(String(text))) },
    input: { isDown: (code) => keys.has(code), wasPressed: () => false },
    grassCoverAt: () => 0, lost: { p: { ...DEFAULT_LOST_PARAMS } }, farm: { day: 3 }, shed, shedParams: { hoseReach: 13 },
    units: [unit], podRack: null, stickyStarter: { tap: vi.fn() }, utvTainted: () => false, tools: { putToolboxDown: vi.fn() },
    spares: shelf(),
    power: { batteryOut: vi.fn((u) => (battery = { unitId: u.id })), batteryIn: vi.fn(() => (battery = null)), heldBattery: () => battery, batteryOf: () => null },
    batteries: { get: () => s.looseBattery ?? null }, charger: { params: { ...DEFAULT_CHARGER_PARAMS } }, // one out, lying by it (readyFor)
    openWheel: (title, options) => wheels.push({ title, options }),
  });
  Object.assign(game.player, { lookEnabled: true, moveEnabled: true, getViewRay: (ray) => ray.copy(s.view) });
  game.toolbox = new Toolbox({ scene: game.scene, world: game.world, position: new THREE.Vector3(LAYOUT.toolbox.x, 0, LAYOUT.toolbox.z), yaw: LAYOUT.toolbox.yaw });
  Object.defineProperty(game, 'handsFull', { configurable: true, get: () => !!game.toolBoard?.held || game.toolbox.held || !!battery || !!game.spares.inHand });
  game.toolBoard = new ToolBoard(game);
  game.bench = s.bench;
  s.bench.stillFound = (u) => !!u.barnFind && !u.barnFind.ready;
  game.workshop = new Workshop(game);
  game.yardPick = new YardPick(game);
  // The spares shelf's racks (#2189), stood a few metres off with their faces to the vehicle, where each new part is fetched from.
  s.racks = racks();
  for (const r of [s.racks.parts, s.racks.tyres, s.racks.tyreTarget]) game.scene.add(r);
  game.newParts = new NewParts(game, s.racks, game.spares);
  Object.assign(s, { log: [], toasts, keys, wheels, view: new THREE.Ray(), yard, board: game.toolBoard, box: game.toolbox, ws: game.workshop, pick: game.yardPick, carry: () => battery, holdBattery: (u) => (battery = u ? { unitId: u.id } : null) });
  if (yard) {
    wornForTheBox(s);
    putBoxBy(s);
  }
  return s;
}

/**
 * The vehicle as you'd bring it to the toolbox: with everything wrong that the box's jobs mend, so each of them is offered and goes by hand
 * rather than saying there is nothing to do (the fuel spoilt with water and red diesel in it, the filter dirty, the cable, the carb, the belt
 * and the chain gone, a puncture, a nipped-up engine, air in a diesel's line), and the pods in the toolbox for a vehicle with a mount.
 */
export function wornForTheBox(s) {
  const { unit, game } = s;
  const q = unit.quad;
  const diesel = !!unit.engine.params.runsOnDiesel;
  Object.assign(q.fuel, { diesel: diesel ? 0 : 0.2, hasWater: true, airLock: 1, drainSediment: () => 0.2 });
  game.utvTainted = (u) => !!u.engine.params.runsOnDiesel;
  q.canAirLock = diesel;
  q.bleed = () => true;
  q.filter = { isClean: false, state: 'dirty', clean: vi.fn() };
  for (const k of ['cable', 'carb', 'belt', 'chain', 'puncture']) {
    q.faults.started[k] = true;
    q.faults.caps[k] = 1;
    q.faults.levels[k] = 0.6;
  }
  unit.engine.scuff = 0.1;
  unit.engine.freeSeized = () => true;
  let pod = null;
  s.setPod = (kind) => (pod = kind);
  game.pods = { analogue: {}, digital: {} };
  game.podRack = { podOn: () => pod, inToolbox: () => !pod, fit: (kind) => (pod = kind), takeOff: () => (pod = null) };
  Object.assign(q, { pod: null, fitPod: vi.fn(() => true), removePod: vi.fn() });
}

/** The toolbox down open at your feet by the vehicle, as E on it with the box in your hands puts it (Workshop.putDownBy). */
export function putBoxBy(s) {
  s.bench.unit = null;
  s.box.putDown(new THREE.Vector3(1.4, 0, 0.6), 0);
  s.game.player.position.set(1.4, 0, 0.6);
  s.ws.putDownBy(s.unit);
  settle(s, 1);
}

/** One frame of the game round the job: the tool board and box, the seat and bonnet moving, the job by hand, the yard's offers. */
export function frame(s, dt = FRAME) {
  const q = s.unit.quad;
  if (q.liftSeat) {
    q.liftSeat.update(dt);
    poseSeat(q.model, q.liftSeat.lift);
  }
  if (q.bonnet) {
    q.bonnet.update(dt);
    poseBonnet(q.model, q.bonnet.lift);
  }
  q.model.updateMatrixWorld(true);
  s.board.update(dt);
  s.bench.update(dt);
  if (s.yard) s.pick.update(dt);
  showKit(s);
  s.game.scene.updateMatrixWorld(true); // as drawing the frame does: the toolbox's trays and the tools in them where they now are
  q.model.updateMatrixWorld(true);
}

/** The spotlamps and the snow blade drawn as far as they are on (quad.ts each frame): what a step did to them shows before you look again. */
function showKit(s) {
  const q = s.unit.quad;
  if (q.spotlamps) setSpotlamps(q.model, q.spotlamps.fitted, q.spotlamps.level);
  if (q.snowBlade) setSnowBlade(q.model, q.snowBlade, 0, 0);
}

/** E at the back of a quad takes its seat off (vehicle/bonnet.ts Seat), and you wait while it comes off and is set down. */
function seatOff(s) {
  s.unit.quad.liftSeat.toggle();
  s.log.push('took the seat off');
  settle(s, SEAT_PARAMS.seconds + 0.2);
}

/** `seconds` of frames. */
export function settle(s, seconds) {
  for (let t = 0; t < seconds; t += FRAME) frame(s);
}

/** Stands with your eye at `eye` looking at `at`, and asks the game what the look is on (Interaction.update, through partReach.ts lookAt). */
function look(s, eye, at) {
  s.game.player.position.set(eye.x, eye.y - YOU.eyeHeight, eye.z);
  s.game.camera.position.copy(eye);
  s.game.camera.lookAt(at);
  s.game.camera.updateMatrixWorld(true);
  s.view.set(eye.clone(), at.clone().sub(eye).normalize());
  return lookAt(eye, at, { items: s.items, range: YOU.interactRange }, s.game.interaction);
}

/**
 * Looks at `item` from somewhere you can stand, as #2117's report has it: the middle of what you look at on it (a job's part, or the
 * toolbox's) or of its target, from the places round it nearest first, through the game's own choosing. Returns the place whose look gives
 * it, or { missed: what the nearest look landed on }.
 */
function lookAtItem(s, item, { around = s.unit.quad.model, extra = [], aim = null } = {}) {
  const set = s.host.targetSet();
  const parts = aim ? [aim] : set?.parts ?? [];
  const part = parts.find((p) => p.item === item) ?? null;
  const box = new THREE.Box3().setFromObject(item.target).getCenter(new THREE.Vector3());
  const at = (part && !aim && middleOf(part, parts)) || box;
  const reach = item.range?.() ?? YOU.interactRange;
  // On the floor under the vehicle as the report has it, or the yard's for the toolbox lying on it.
  const floor = around === s.unit.quad.model ? undefined : 0;
  const places = [...placesToStand(at, around, { reach, eyeHeight: YOU.eyeHeight, floor }), ...extra.flatMap((f) => f(at, reach))];
  let missed = 'nowhere to stand within reach';
  for (const [i, place] of places.entries()) {
    // At its middle first, then across it as #2117's report looks (partReach.ts aimsAt), as you'd move the crosshair over it.
    const aims = part ? [at, ...aimsAt(part, place.eye, parts).slice(1)] : [at];
    for (const [k, to] of aims.entries()) {
      const got = look(s, place.eye, to);
      if (got === item) return { place, at: to };
      if (i === 0 && k === 0) missed = nameOf(s, got);
    }
  }
  return { missed };
}

/** What a look landed on, in words: what its prompt says, the vehicle, or nothing. */
function nameOf(s, item) {
  if (!item) return 'nothing';
  if (item === s.vehicle) return 'the vehicle';
  return `"${promptWords(item.prompt()).words}"`;
}

/** The things you can use now whose prompt says `test`'s words. */
function offering(s, test) {
  return s.items.filter((i) => (!i.isAvailable || i.isAvailable()) && test(promptWords(i.prompt())));
}

/** The tool by the name a prompt or the guide gives it ("plug spanner"). */
function toolNamed(name) {
  return TOOLS.find((t) => t.name === name) ?? null;
}

/** Looks at a thing on the tool board or in the toolbox and presses E on it: a tool taken or hung back. True when E went to it. */
function pressOnKit(s, item) {
  const boardStand = s.board.stand;
  const onBoard = boardStand && item.target.parent && (item.target.parent === s.board.board || isUnder(item.target, s.board.board));
  let got;
  if (onBoard) {
    const eye = new THREE.Vector3(boardStand.x, YOU.eyeHeight, boardStand.z);
    const at = new THREE.Box3().setFromObject(item.target).getCenter(new THREE.Vector3());
    got = look(s, eye, at) === item ? { at } : { missed: 'the tool board' };
  } else got = lookAtItem(s, item, { around: s.box.model });
  if (!got.at) return `a look at it lands on ${got.missed}`;
  item.interact();
  return true;
}

function isUnder(o, root) {
  for (let p = o; p; p = p.parent) if (p === root) return true;
  return false;
}

/** Puts the tool in your hands away: on its outline on the board at the bench, in the toolbox in the yard or if it lives there. */
export function putAway(s) {
  const id = s.board.kit.held();
  if (!id) return true;
  const tool = TOOLS.find((t) => t.id === id);
  const toBoard = !s.yard && (tool.home === 'board' || s.board.hanging); // at the bench the box's own hang on the board too (#2188)
  const [item] = offering(s, (w) => w.act && (toBoard ? w.words === `Hang the ${tool.name} on its outline` : w.words === `Put the ${tool.name} in the toolbox`));
  if (item && pressOnKit(s, item) === true) {
    s.log.push(`${toBoard ? `hung the ${tool.name} on the tool board` : `put the ${tool.name} in the toolbox`}`);
    return !s.board.kit.held();
  }
  s.board.putDown(); // G: down at your feet
  s.log.push(`put the ${tool.name} down`);
  return !s.board.kit.held();
}

/**
 * Takes the tool the guide names from where it is: down off the tool board, out of the toolbox's trays, or out of its well (a wheel of
 * them where there are several, its slice picked by name). Null when it is in your hands, else why it can't be got.
 */
export function takeTool(s, name) {
  const tool = toolNamed(name);
  if (!tool) return `the guide names "${name}", which is no tool`;
  if (s.board.kit.held() === tool.id) return null;
  if (!putAway(s)) return 'the tool in your hands could not be put down';
  frame(s); // where everything is drawn now
  const items = offering(s, (w) => w.act && (w.words === `Take the ${name} down` || w.words === `Take the ${name} out of the toolbox` || w.words === 'Take a tool out of the toolbox'));
  const own = items.find((i) => promptWords(i.prompt()).words !== 'Take a tool out of the toolbox') ?? items[0];
  if (!own) return `nothing offers the ${name}: it is ${s.board.kit.place(tool.id) ?? 'nowhere'}`;
  s.wheels.length = 0;
  const pressed = pressOnKit(s, own);
  if (pressed !== true) return `no look from where you can stand reaches the ${name}: ${pressed}`;
  const wheel = s.wheels.pop();
  if (wheel) wheel.options.find((o) => o.label === `The ${name}`)?.run();
  s.game.player.lookEnabled = true;
  s.game.player.moveEnabled = true;
  if (s.board.kit.held() !== tool.id) return `E on the ${name} didn't put it in your hands`;
  s.log.push(`took the ${name} ${/down$/.test(promptWords(own.prompt()).words) || isUnder(own.target, s.board.board) ? 'off the tool board' : 'out of the toolbox'}`);
  return null;
}

/**
 * Fetches the new part a step says to (#2189): looks at what offers to take it on the racks, from a step in front of it, and presses E. Null
 * when it is in your hands, else why not.
 */
export function fetchPart(s) {
  frame(s);
  const [item] = offering(s, (w) => w.act && /^Take (a new|\d+ new) /.test(w.words));
  if (!item) return `nothing on the racks offers a new part: ${offering(s, (w) => !w.act && /^(Fetch|No) /.test(w.words)).map((i) => promptWords(i.prompt()).words).join('; ')}`;
  const at = new THREE.Box3().setFromObject(item.target).getCenter(new THREE.Vector3());
  const eye = new THREE.Vector3(at.x, YOU.eyeHeight, at.z + 1.1); // stood in front of the rack, which faces the vehicle (+z)
  const landed = look(s, eye, at);
  if (landed !== item) return `a look at the rack lands on ${nameOf(s, landed)}`;
  const words = promptWords(item.prompt()).words;
  item.interact();
  if (!s.game.spares.inHand) return `E on "${words}" put nothing in your hands`;
  s.log.push(`${words.toLowerCase()} off the rack`);
  return null;
}

/** The guide under the crosshair, read: the job, the step's words, the part (its name and where), the tool, any fixture. Null with none. */
export function readGuide(s) {
  const status = s.host.status();
  if (!status) return null;
  const [job, line = '', ...rest] = status.split('\n');
  // "<the step's words>: the <part>, <where it is>[, with the <tool>]", and "A girl will pass it you" under it when a tool is wanted. The
  // step's words can have a colon of their own ("snug, not tight") and where it is can too ("under the bumper: the big chrome can"), so
  // each place the part could start is a reading, the first first; the one a part's prompt offers is the one you'd take.
  const passed = rest[0]?.startsWith('A girl will pass it you');
  const withAt = line.lastIndexOf(', with the ');
  const tool = passed && withAt >= 0 ? line.slice(withAt + ', with the '.length) : null;
  const readings = [];
  for (let at = line.indexOf(': the '); at >= 0; at = line.indexOf(': the ', at + 1)) readings.push({ text: line.slice(0, at), part: line.slice(at + ': the '.length).split(', ')[0] });
  return { job, text: readings[0]?.text ?? line, part: readings[0]?.part ?? null, readings, tool, status };
}

/** Where the job by hand is: its round, its step, whether it is done, and whether something is held up. A change is progress. */
function where(s) {
  const hand = s.host.hand;
  return hand ? `${hand.round}:${hand.job.index}:${hand.job.done}:${!!s.bench.held}` : 'off';
}

/**
 * Plays the job by hand now on, from the step it is at to done, as a player would (the file's head). Returns { done } or { done: false,
 * step, cause, why }, the cause one of: 'the tool can\'t be got', 'no look reaches the part', 'the part isn\'t on the model', 'no part offers
 * the step', 'the step never ends', 'it stopped'.
 */
export function playJob(s, pit = false) {
  const hand = s.host.hand;
  if (!hand) return { done: false, step: 'the start', cause: 'it stopped', why: s.toasts.at(-1) ?? 'no job by hand began' };
  const extra = pit ? [(at, reach) => pitPlaces(s.unit.quad.model, at, reach)] : [];
  let tries = 0;
  let last = '';
  for (let n = 0; n < 200; n++) {
    if (!s.host.hand) {
      // Botched is done badly: the stand-in plays every step as it should, so a flaw means a step it couldn't do right.
      const flaws = hand.job.flaws.map((f) => `${f.step} ${f.how}`).join(', ');
      if (hand.done && hand.job.botched) return { done: false, step: last, cause: 'it stopped', why: `it finished botched (${flaws})` };
      return hand.done ? { done: true } : { done: false, step: last, cause: 'it stopped', why: s.toasts.at(-1) ?? 'the job went off' };
    }
    const g = readGuide(s);
    const stepName = `step ${hand.job.index + 1}${hand.rounds > 1 ? ` of round ${hand.round + 1}` : ''}, "${g?.text ?? '?'}"`;
    last = stepName;
    const stop = (cause, why) => ({ done: false, step: stepName, cause, why });
    if (!g?.part) return stop('no part offers the step', `the guide says "${g?.status ?? 'nothing'}"`);
    let item;
    if (s.bench.held) {
      // The old part held up: E where it came from lays it down (on the bench, in your pocket, in the parts washer).
      [item] = offering(s, (w) => w.act && w.keys?.some?.((k) => k[0] === 'B'));
      if (!item) return stop('no part offers the step', 'something is held up and nothing offers to lay it down');
    } else {
      // A new part in your hands (#2189) is laid ready by its part or fitted before the step's tool is fetched: your hands hold one thing.
      const carrying = !!s.game.spares.inHand;
      const why = carrying ? null : g.tool ? takeTool(s, g.tool) : putAway(s) ? null : 'the tool in your hands could not be put down';
      if (why) return stop('the tool can\'t be got', why);
      // The step's part says to fetch a new one off the spares shelf: the tool goes back, and the part is fetched off its rack.
      if (!carrying && offering(s, (w) => !w.act && /^Fetch /.test(w.words)).length) {
        const got = putAway(s) ? fetchPart(s) : 'the tool in your hands could not be put down';
        if (got) return stop('the part can\'t be got', got);
        continue;
      }
      for (const r of g.readings) {
        const offers = offering(s, (w) => w.words.startsWith(r.text) || (w.act && w.words.startsWith('Lay the ') && w.words.endsWith(` ready by the ${r.part}`)));
        item = offers.find((i) => promptWords(i.prompt()).words.includes(`the ${r.part}`)) ?? offers[0];
        if (item) Object.assign(g, r);
        if (item) break;
      }
      const seat = s.unit.quad.liftSeat;
      if (!item && seat && !seat.off && / under the seat/.test(g.status)) {
        // The guide says the part is under the seat: E on the seat takes it off, as its own E does (vehicle/bonnet.ts Seat), and look again.
        seatOff(s);
        continue;
      }
      if (!item) {
        const named = s.host.targetSet()?.parts.find((p) => p.name === g.part);
        return named && !named.node ? stop('the part isn\'t on the model', `the ${g.part} isn't on the model`) : stop('no part offers the step', `nothing you can look at says "${g.text}"`);
      }
    }
    const seen = lookAtItem(s, item, { extra });
    if (!seen.at) return stop('no look reaches the part', `a look at the ${g.part} lands on ${seen.missed}`);
    const before = where(s);
    const said = s.toasts.length;
    const p = promptWords(item.prompt());
    s.keys.add('KeyE');
    item.interact();
    if (p.hold && s.host.hand && where(s) === before) {
      const status = s.host.status();
      for (let t = 0; t < LONGEST_HOLD && s.host.hand; t += FRAME) {
        item.hold?.(FRAME);
        frame(s);
        if (where(s) !== before || s.host.status() !== status) break;
      }
    }
    s.keys.delete('KeyE');
    frame(s);
    for (let t = 0; t < SETTLE && s.host.hand && where(s) === before; t += FRAME) frame(s);
    if (s.host.hand && where(s) === before && promptWords(item.prompt()).keys?.some((k) => k[1] === TAP_DONE)) {
      // A setting turned and let go waits to be told it is done (#2186): the prompt says a tap of E does, so tap it.
      s.keys.add('KeyE');
      item.interact();
      s.keys.delete('KeyE');
      frame(s);
    }
    if (where(s) !== before || !s.host.hand) {
      tries = 0;
      continue;
    }
    if (++tries >= TRIES) return stop('the step never ends', s.toasts.length > said ? `E says "${s.toasts.at(-1)}"` : p.hold ? `held ${LONGEST_HOLD} s and nothing moved on` : 'E does nothing');
    settle(s, 5); // a step that waits (the oil settling) is tried again
  }
  return { done: false, step: last, cause: 'the step never ends', why: 'two hundred presses and it isn\'t done' };
}

/** The vehicle as a job finds it: the seat on, a bonnet up, the Yak's bed tipped, a barn find's tarp on only for the job that takes it off. */
export function readyFor(s, kind) {
  const q = s.unit.quad;
  putAway(s);
  if (q.liftSeat) q.liftSeat.set(false);
  if (q.bonnet) q.bonnet.set(true);
  if (q.spotlamps) q.spotlamps.fitted = false;
  if (q.snowBlade) q.snowBlade.fitted = kind === 'snowBladeOff';
  if (s.id === 'yak') poseUtvBed(q.model, { tip: 1, gate: 0 });
  const tarp = q.model.getObjectByName('tarp');
  if (tarp) tarp.visible = kind === 'tarp';
  s.unit.engine.silencerOff = kind === 'silencerOn';
  showSilencer(q.model, kind !== 'silencerOn'); // off the model while it is off, as the job leaves it (#1615)
  // The battery out for the job that fits it: in your hands at the bench; in the yard put down by the vehicle, as E on a part wants your
  // hands free and the toolbox fits one lying within reach (Workshop.batteryByHand).
  s.unit.engine.batteryOut = kind === 'chargeOff';
  s.holdBattery(kind === 'chargeOff' && !s.yard ? s.unit : null);
  s.looseBattery = kind === 'chargeOff' && s.yard ? { where: 'loose', worldPosition: () => s.unit.quad.position.clone().add(new THREE.Vector3(0.8, 0, -0.6)) } : null;
  s.toasts.length = 0;
  frame(s);
}

/**
 * The jobs the bench's menu lists for the vehicle that it starts by hand (Bench.kindsFor, with each row that swaps with the vehicle's state
 * both ways, and a barn find's own as its plan could have them), in the menu's order.
 */
export function benchKinds(s) {
  const { bench, unit } = s;
  const out = new Set();
  const list = () => bench.kindsFor(unit).forEach((k) => out.add(k));
  list();
  const was = { blade: unit.quad.snowBlade, rack: s.game.podRack };
  Object.assign(unit.engine, { batteryOut: true, silencerOff: true });
  if (was.blade) was.blade.fitted = true;
  s.game.podRack = { podOn: () => 'analogue' };
  list();
  Object.assign(unit.engine, { batteryOut: false, silencerOff: false });
  if (was.blade) was.blade.fitted = false;
  s.game.podRack = was.rack;
  if (s.id === 'rusty' || s.id === 'plover') {
    unit.barnFind = new BarnFind({ donor: unit.spec, jobs: jobsFor(unit.spec) });
    list();
    unit.barnFind = null;
  }
  return [...out].filter((k) => bench.hand.specFor(unit, k));
}

/** Begins job `kind` from the bench's menu, as E on its row does, and plays it to done (playJob). */
export function playAtBench(s, kind) {
  readyFor(s, kind);
  s.bench.unit = s.unit;
  s.bench.job = null;
  s.bench.begin(kind);
  if (s.bench.unit) s.bench.close();
  settle(s, 0.6); // the job under way, the box shut on the bench and its tools on the board (#2188)
  return playJob(s, SHED_JOBS[kind]?.piece === 'pit');
}

/**
 * The toolbox's jobs the vehicle's parts offer with the box open by it: [{ job, group }], in the table's order. Read as the jobs find it
 * (readyFor: a car's bonnet up, the Yak's bed tipped), as the parts under them offer nothing until they are in sight.
 */
export function yardOffers(s, ready = null) {
  readyFor(s, ready);
  s.pick.look = 0;
  s.pick.update(1);
  return YARD_JOBS.flatMap((job) => {
    const group = s.pick.groups.find((g) => g.jobs.includes(job));
    return group ? [{ job, group }] : [];
  });
}

/**
 * Starts the toolbox's `job` from its part as you would: looks at the part offering it and presses E, picking its slice where a wheel opens.
 * A tool it says to fetch from the board and put in the box is fetched and put there, and it is started again. Then plays it (playJob).
 * Returns { quick } for one done the quick way, with nothing to do by hand.
 */
export function playInYard(s, job, ready = null) {
  readyFor(s, ready); // `ready` as a bench job's kind: 'chargeOff' with the battery out in your hands, 'silencerOn' with it off
  s.setPod(job.id === 'podOff' ? 'analogue' : null); // a pod on for taking off, none for fitting one
  for (let fetched = 0; fetched < 4; fetched++) {
    s.pick.look = 0;
    s.pick.update(1);
    const i = s.pick.groups.findIndex((g) => g.jobs.includes(job));
    if (i < 0) return { done: false, step: 'the start', cause: 'no part offers the step', why: `no part offers "${s.ws.yardLabel(s.unit, job)}"` };
    const group = s.pick.groups[i];
    const item = s.items.find((it) => it.target === s.pick.proxies[i]);
    // Its target's middle first, then across the part it is on as you'd move the crosshair over it (a spot part only at its spot).
    const seen = lookAtItem(s, item, { aim: { key: group.part, name: group.name, node: group.node, item, spot: !!group.at?.spot } });
    if (!seen.at) return { done: false, step: 'the start', cause: 'no look reaches the part', why: `a look at the ${group.name} lands on ${seen.missed}` };
    s.toasts.length = 0;
    s.wheels.length = 0;
    item.interact();
    const wheel = s.wheels.pop();
    if (wheel) {
      const slice = wheel.options.find((o) => o.label === s.ws.yardLabel(s.unit, job));
      if (!slice) return { done: false, step: 'the start', cause: 'no part offers the step', why: `the wheel on the ${s.pick.groups[i].name} has no "${s.ws.yardLabel(s.unit, job)}"` };
      slice.run();
      s.game.player.lookEnabled = true;
      s.game.player.moveEnabled = true;
    }
    if (s.host.hand) {
      settle(s, 0.6);
      return playJob(s);
    }
    const said = s.toasts.at(-1) ?? '';
    if (said === SEAT_WORDS.first && s.unit.quad.liftSeat && !s.unit.quad.liftSeat.off) {
      seatOff(s);
      continue;
    }
    // What the toolbox says to fetch: "It wants the X: fetch it from the tool board and put it in the box", "The X is on the tool board:
    // fetch it to ...", "This wants the X, and it isn't in the toolbox: on the board over the bench", or the carb's cross-head screwdriver.
    const FETCH = [/^It wants the (.+): fetch it from the tool board and put it in the box$/, /^The (.+) is on the tool board/, /^This wants the (.+), and it isn't in the toolbox: on the board/, /want the (.+): fetch it from the tool board and put it in the box$/];
    const fetch = s.toasts.map((t) => FETCH.map((re) => re.exec(t)).find(Boolean)).find(Boolean);
    // Not begun by hand: the old quick way where the vehicle has no job by hand for it, else the job refused, with what it said.
    const quick = s.pick.partFor(s.unit, job).some((p) => p.quick);
    if (!fetch && quick) return { quick: true, said: said || null };
    if (!fetch) return { done: false, step: 'the start', cause: 'it stopped', why: said ? `E says "${said}"` : 'E on its part began nothing' };
    const why = takeTool(s, fetch[1]) ?? (putAway(s) ? null : `the ${fetch[1]} could not be put in the toolbox`);
    if (why) return { done: false, step: 'the start', cause: 'the tool can\'t be got', why };
  }
  return { done: false, step: 'the start', cause: 'the tool can\'t be got', why: 'it kept asking for a tool from the board' };
}

/** One job played, with whatever it threw caught as its stop, and the job by hand stopped after it, so the next starts clean. */
function tryJob(s, play) {
  try {
    return play();
  } catch (e) {
    return { done: false, step: 'somewhere', cause: 'it threw', why: String(e?.message ?? e) };
  } finally {
    s.host.stop();
  }
}

/**
 * Every job by hand on `built` played to the end (#2125): each the bench's menu starts by hand, on the vehicle at the bench, then each the
 * open toolbox's parts offer, on the vehicle in the yard. Returns { id, bench, yard, quick, stops }: how many of each were played, the
 * toolbox's jobs that went the old quick way (nothing to do by hand: #1880's), and a line for each that stopped, keyed by
 * "<vehicle> <job>" ("farm300 plug", "farm300 yard plugChange").
 */
export function playEveryJob(built) {
  const stops = {};
  const s = playStandIn(built);
  const kinds = benchKinds(s);
  for (const kind of kinds) {
    const r = tryJob(s, () => playAtBench(s, kind));
    if (!r.done) stops[`${built.id} ${kind}`] = r;
  }
  const y = playStandIn(built, { yard: true });
  // Each the parts offer, then the battery's and the silencer's other way (in, and back on) wherever the first was offered, with it out
  // or off: one with no part to start on is a stop, not left out.
  const plays = yardOffers(y).map(({ job }) => ({ job, key: job.id, ready: null }));
  for (const [id, ready, key] of [['battery', 'chargeOff', 'battery:in'], ['silencer', 'silencerOn', 'silencer:on']]) {
    if (plays.some(({ job }) => job.id === id)) plays.push({ job: YARD_JOB_BY_ID[id], key, ready });
  }
  const quick = [];
  const play = ({ job, key, ready }) => {
    const r = tryJob(y, () => playInYard(y, job, ready));
    if (r.quick) quick.push(key);
    else if (!r.done) stops[`${built.id} yard ${key}`] = r;
    return r;
  };
  plays.forEach(play);
  // Back to stock, offered once something is off it: one adjustment a click off, then put back by hand.
  const row = plays.find(({ job }) => job.row && job.dir > 0);
  if (row && play(row).done) {
    const reset = yardOffers(y).find(({ job }) => job.id === 'reset');
    if (reset) plays.push({ job: reset.job, key: 'reset', ready: null });
    if (reset) play(plays.at(-1));
    else stops[`${built.id} yard reset`] = { step: 'the start', cause: 'no part offers the step', why: `nothing offers "Put it back to stock" after ${row.job.label}` };
  }
  return { id: built.id, bench: kinds.length, yard: plays.length, quick, stops };
}

/**
 * The test for `family` (#2125): builds each vehicle of `ids` once and plays every job by hand on it (playEveryJob), then holds the stops
 * to the list (handJobStops.js) both ways and prints them grouped by cause with the counts. Split by family as #1878's reach tests are.
 */
export function playSuite(family, ids) {
  describe(`every job by hand on ${family} played to the end as a player would (#2125)`, () => {
    vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });
    const played = [];
    let built = [];
    beforeAll(async () => {
      built = await vehiclesFor(ids);
    });

    for (const id of ids) {
      it(`${id}: every job the bench starts by hand, and every one the open toolbox offers`, () => {
        const b = built.find((v) => v.id === id);
        const p = playEveryJob(b);
        played.push(p);
        expect(p.bench, `${id}'s jobs at the bench`).toBeGreaterThan(20);
        expect(p.yard, `${id}'s jobs from the toolbox`).toBeGreaterThan(5);
      });
    }

    it('stops only where the list says, and each job on the list still stops there', () => {
      expect(played.map((p) => p.id).sort()).toEqual([...ids].sort());
      const stops = Object.assign({}, ...played.map((p) => p.stops));
      const listed = Object.fromEntries(Object.entries(HAND_JOB_STOPS).filter(([key]) => ids.includes(key.split(' ')[0])));
      const count = (f) => played.reduce((n, p) => n + f(p), 0);
      console.log([
        `${family}: ${played.length} vehicles, ${count((p) => p.bench)} jobs at the bench and ${count((p) => p.yard)} from the toolbox played`,
        `(${count((p) => p.quick.length)} of those the old quick way, nothing by hand: ${played.filter((p) => p.quick.length).map((p) => `${p.id} ${p.quick.join(', ')}`).join('; ') || 'none'}),`,
        `${Object.keys(stops).length} stopped, by cause:`,
        stopsByCause(stops),
      ].join('\n'));
      const unlisted = Object.entries(stops).filter(([key, r]) => listed[key]?.cause !== r.cause).map(([key, r]) => `${key}: ${r.step}: ${r.cause}: ${r.why}`);
      const finished = Object.keys(listed).filter((key) => !stops[key]).map((key) => `${key} now finishes: take it off the list`);
      // Both ways in one, so a run shows each: a stop not on the list (handJobStops.js), or for another cause; a job on it that finished.
      expect({ unlisted, finished }).toEqual({ unlisted: [], finished: [] });
    });
  });
}

/** The stops ({ key: { step, cause, why } }) grouped by cause, as printed for the issue: each cause, then "<vehicle> <job>, <step>: <why>". */
export function stopsByCause(stops) {
  const by = new Map();
  for (const [key, { step, cause, why }] of Object.entries(stops)) {
    if (!by.has(cause)) by.set(cause, []);
    by.get(cause).push(`- ${key}, ${step}: ${why}`);
  }
  return [...by].map(([cause, lines]) => `${cause} (${lines.length}):\n${lines.join('\n')}`).join('\n\n') || 'none';
}
